// app/webauthn/browserBackend.js

/**
 * Browser backend: a real Chromium browser answers the WebAuthn ceremony.
 *
 * Electron on Linux cannot reach a phone passkey (the QR / hybrid flow,
 * electron/electron#24573), and fido2-tools only talks to USB keys. Chrome, Edge,
 * Chromium, Brave and Vivaldi do reach the phone, so for an assertion this backend:
 *
 * 1. starts the browser with a throwaway empty profile, or with a persistent
 *    one when auth.webauthn.browserProfile is set, driven over
 *    --remote-debugging-pipe (a private pipe, no network port);
 * 2. opens a static HTML page on the requesting origin, so page scripts and
 *    extensions can run. Microsoft's sign-in hosts have /error for this; an
 *    extension in a persistent profile (Bitwarden, 1Password) answers the
 *    ceremony in place of the browser's own dialog. login.live.com has no
 *    static HTML page, so it keeps the JSON metadata and cannot use an
 *    extension. The page has to be a real HTTPS load: a page made up through
 *    the DevTools protocol counts as a certificate error, and WebAuthn
 *    refuses it;
 * 3. calls navigator.credentials.get() there with the page's own challenge
 *    and options. The browser shows its own dialog, with the QR code, and the
 *    phone signs, or the extension supplies the passkey;
 * 4. returns the assertion in the shape fido2Backend.getAssertion() returns.
 *
 * The clientDataJSON is the browser's own, so it names the same origin a
 * browser sign-in would. Registration (create) is not offered: passkeys are
 * registered in a browser, on the account's Security info page.
 *
 * No Electron imports, so it is unit-testable.
 */

const { spawn } = require("node:child_process");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: sleep } = require("node:timers/promises");
const { findBrowser } = require("./backendStatus");
const { CANCELLED_MESSAGE } = require("./fido2Backend");
const log = require("./log");

// Static same-origin pages per login host (keys equal the sign-in origins in
// helpers/teamsHosts.js; a unit test pins that). The Entra hosts use /error
// because it is HTML, so content scripts run and a password-manager extension
// can answer; the OpenID metadata is JSON and extensions do not inject into it.
// login.live.com has no static HTML page, so it keeps the metadata and only
// the browser's own dialog can answer there. The two /error pages answer 200
// with no redirect (checked 2026-12-08). A 404 is no use: Chromium swaps in
// its own error page, whose origin is opaque.
const CEREMONY_PAGES = {
  "https://login.microsoftonline.com": "/error",
  "https://login.microsoft.com": "/error",
  "https://login.live.com": "/.well-known/openid-configuration",
};

const BUSY_MESSAGE = "NotAllowedError: a passkey request is already open in the browser window";

let busy = false;

/**
 * The page to run the ceremony in, for an exact https origin (scheme, host,
 * optional port; no credentials or path). Other origins
 * (auth.webauthn.extraOrigins) get their root page; getAssertion() checks the
 * origin after loading. The URL becomes a browser command-line argument, so
 * anything that is not a plain https origin is refused here.
 * @param {string} origin
 * @returns {string}
 * @throws {Error} SecurityError for anything but an exact https origin
 */
function ceremonyPageUrl(origin) {
  let url;
  try {
    url = new URL(origin);
  } catch {
    url = null;
  }
  if (!url || url.protocol !== "https:" || url.origin !== origin) {
    throw new Error("SecurityError: the browser passkey backend only serves exact https origins");
  }
  return new URL(CEREMONY_PAGES[url.origin] ?? "/", url.origin).href;
}

/**
 * The script run in the browser page. Options are embedded as JSON, never
 * concatenated as code.
 * @param {object} options - serialized get options from the renderer
 * @returns {string}
 */
function buildGetScript(options) {
  const request = {
    challenge: options.challenge,
    rpId: options.rpId || undefined,
    userVerification: options.userVerification || "preferred",
    timeoutMs: (options.timeout || 60) * 1000,
    allowCredentials: (options.allowCredentials || []).map((c) => ({
      id: c.id,
      type: c.type || "public-key",
      ...(c.transports ? { transports: c.transports } : {}),
    })),
  };
  return String.raw`(async () => {
  const req = ${JSON.stringify(request)};
  const dec = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const enc = (b) => {
    const bytes = new Uint8Array(b);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  try {
    const publicKey = {
      challenge: dec(req.challenge),
      userVerification: req.userVerification,
      timeout: req.timeoutMs,
      allowCredentials: req.allowCredentials.map((c) => ({ ...c, id: dec(c.id) })),
    };
    if (req.rpId) publicKey.rpId = req.rpId;
    const cred = await navigator.credentials.get({ publicKey });
    const r = cred.response;
    return {
      ok: true,
      credentialId: cred.id,
      rawId: enc(cred.rawId),
      type: cred.type,
      attachment: cred.authenticatorAttachment,
      authenticatorData: enc(r.authenticatorData),
      clientDataJson: enc(r.clientDataJSON),
      signature: enc(r.signature),
      userHandle: r.userHandle ? enc(r.userHandle) : null,
    };
  } catch (e) {
    return { ok: false, name: e.name, message: e.message };
  }
})()`;
}

/**
 * Chrome DevTools Protocol over --remote-debugging-pipe: the browser reads
 * commands on fd 3 and writes replies and events on fd 4, NUL-separated JSON.
 */
class CdpPipe extends EventEmitter {
  #out;
  #nextId = 0;
  #pending = new Map();
  #buffer = "";

  constructor(child) {
    super();
    this.#out = child.stdio[3];
    child.stdio[4].on("data", (chunk) => this.#onData(chunk));
    // A write after the browser died must not crash the main process.
    this.#out.on("error", () => {});
    child.once("exit", () => {
      for (const { reject } of this.#pending.values()) reject(new Error("NotAllowedError: the browser closed"));
      this.#pending.clear();
      this.emit("closed");
    });
  }

  #onData(chunk) {
    this.#buffer += chunk.toString("utf8");
    let end;
    while ((end = this.#buffer.indexOf("\0")) !== -1) {
      const raw = this.#buffer.slice(0, end);
      this.#buffer = this.#buffer.slice(end + 1);
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        continue;
      }
      if (msg.id && this.#pending.has(msg.id)) {
        const { resolve, reject, method } = this.#pending.get(msg.id);
        this.#pending.delete(msg.id);
        if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
        else resolve(msg.result ?? {});
      } else if (msg.method) {
        this.emit("event", msg);
      }
    }
  }

  call(method, params = {}, sessionId = undefined, timeoutMs = 20_000) {
    const id = ++this.#nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new Error(`NotAllowedError: the browser did not answer ${method} (timeout)`));
      }, timeoutMs);
      this.#pending.set(id, {
        method,
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.#out.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0");
    });
  }
}

/**
 * Wait for the browser's first page target and attach to it.
 * @param {CdpPipe} cdp
 * @returns {Promise<string>} session id
 */
async function attachToPage(cdp) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const { targetInfos = [] } = await cdp.call("Target.getTargets", {}, undefined, 30_000);
    const page = targetInfos.find((t) => t.type === "page");
    if (page) {
      const { sessionId } = await cdp.call("Target.attachToTarget", { targetId: page.targetId, flatten: true });
      return sessionId;
    }
    await sleep(200);
  }
  throw new Error("NotAllowedError: the browser opened no page (timeout)");
}

/**
 * Wait until the page has loaded on the expected origin, as a secure context.
 * @param {CdpPipe} cdp
 * @param {string} sessionId
 * @param {string} origin
 */
async function waitForOrigin(cdp, sessionId, origin) {
  const deadline = Date.now() + 30_000;
  let last = null;
  while (Date.now() < deadline) {
    try {
      const { result } = await cdp.call("Runtime.evaluate", {
        expression: "JSON.stringify([document.readyState, location.origin, isSecureContext])",
        returnByValue: true,
      }, sessionId);
      last = JSON.parse(result.value);
      if (last[0] === "complete" && last[1] === origin && last[2] === true) return;
      // Loaded somewhere else (a redirect): waiting won't fix it.
      if (last[0] === "complete" && last[1] !== "null" && last[1] !== origin) break;
    } catch {
      // The page is still navigating: the evaluate lands in a context about to go away.
    }
    await sleep(250);
  }
  log.warn("[WEBAUTHN:browser] Page not on the requesting origin", {
    state: last?.[0] ?? null,
    secure: last?.[2] ?? null,
    sameOrigin: last ? last[1] === origin : null,
  });
  throw new Error("NotSupportedError: the browser could not open a page on the sign-in origin");
}

// Chromium leaves a SingletonLock symlink in a user-data-dir while it runs.
// The target ends in -<pid>; a stale lock from a crash is safe to ignore,
// Chromium replaces it. A live one means another process owns the profile and
// a second Chromium would hand the command line to it, so the debugging pipe
// would never connect.
function profileLockPid(profile) {
  try {
    const target = fs.readlinkSync(path.join(profile, "SingletonLock"));
    const match = /-(\d+)$/.exec(target);
    return match ? Number(match[1]) : null;
  } catch {
    return null;
  }
}

function profileIsInUse(profile) {
  const pid = profileLockPid(profile);
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}

const PROFILE_BUSY_MESSAGE =
  "NotAllowedError: the browser profile for the passkey backend is already open; close that browser window and retry";

/**
 * Wait for a Chromium extension's MV3 service worker. A persistent profile is
 * there for a password-manager extension, and Bitwarden answers the first
 * request with "Something went wrong" when its background has not started.
 * @param {CdpPipe} cdp
 * @param {number} [timeoutMs]
 * @returns {Promise<boolean>}
 */
/**
 * Poll until check() returns true or the timeout expires. Recursive on
 * purpose: SonarCloud flags await inside a loop (S9382), and this keeps the
 * wait serialized without a busy loop.
 * @param {() => Promise<boolean>} check
 * @param {number} timeoutMs
 * @param {number} [intervalMs]
 * @returns {Promise<boolean>}
 */
async function pollUntil(check, timeoutMs, intervalMs = 250) {
  const deadline = Date.now() + timeoutMs;
  const tick = async () => {
    if (await check()) return true;
    if (Date.now() >= deadline) return false;
    await sleep(intervalMs);
    return tick();
  };
  return tick();
}

function waitForExtensionWorker(cdp, timeoutMs = 15_000) {
  return pollUntil(async () => {
    try {
      const { targetInfos = [] } = await cdp.call("Target.getTargets", {}, undefined, 5_000);
      return targetInfos.some((t) => t.type === "service_worker" && t.url.startsWith("chrome-extension://"));
    } catch {
      // The browser is still starting; try again.
      return false;
    }
  }, timeoutMs);
}

/**
 * Whether navigator.credentials.get has been wrapped in the page. A
 * password-manager extension hooks WebAuthn that way, so a JS function here
 * means its content script is in place. The sign-in error page has no WebAuthn
 * code of its own, so the stock native function means the extension's dynamic
 * content script has not been injected yet.
 * @param {CdpPipe} cdp
 * @param {string} sessionId
 * @returns {Promise<boolean>}
 */
async function credentialsArePatched(cdp, sessionId) {
  try {
    const { result } = await cdp.call("Runtime.evaluate", {
      expression: "navigator.credentials?.get?.toString?.() || ''",
      returnByValue: true,
    }, sessionId);
    return Boolean(result?.value) && !result.value.includes("[native code]");
  } catch {
    return false;
  }
}

/**
 * Wait for the extension's passkey content script. The background registers
 * it after it starts, and dynamic content scripts only apply to the next
 * document, so this is checked after each reload.
 * @param {CdpPipe} cdp
 * @param {string} sessionId
 * @param {number} [timeoutMs]
 * @returns {Promise<boolean>}
 */
function waitForExtensionContentScript(cdp, sessionId, timeoutMs = 10_000) {
  return pollUntil(() => credentialsArePatched(cdp, sessionId), timeoutMs);
}

/**
 * Resolve the browser profile. A persistent profile is created if missing and
 * kept; otherwise a throwaway directory is created under tmpDir.
 * @param {string} browserProfile
 * @param {string} tmpDir
 * @returns {{ profile: string, persistent: boolean }}
 */
function resolveBrowserProfile(browserProfile, tmpDir) {
  if (!browserProfile) {
    return { profile: fs.mkdtempSync(path.join(tmpDir, "tfl-passkey-")), persistent: false };
  }
  const profile = path.resolve(browserProfile);
  fs.mkdirSync(profile, { recursive: true, mode: 0o700 });
  if (profileIsInUse(profile)) throw new Error(PROFILE_BUSY_MESSAGE);
  return { profile, persistent: true };
}

/**
 * Resolve a side-loaded extension. --load-extension takes a directory, not a
 * packed .crx, and unlike a Chrome Web Store install it is not remembered in
 * the profile, so it has to be named on every start.
 * @param {string} browserExtensionPath
 * @returns {string}
 */
function resolveBrowserExtension(browserExtensionPath) {
  if (!browserExtensionPath) return "";
  const extensionPath = path.resolve(browserExtensionPath);
  if (!fs.existsSync(path.join(extensionPath, "manifest.json"))) {
    throw new Error("NotSupportedError: auth.webauthn.browserExtensionPath is not an unpacked Chromium extension");
  }
  return extensionPath;
}

function buildBrowserArgs({ profile, extensionPath, headless, pageUrl }) {
  return [
    "--remote-debugging-pipe",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-sync",
    "--password-store=basic",
    "--window-size=560,640",
    ...(extensionPath ? [`--load-extension=${extensionPath}`] : []),
    ...(headless ? ["--headless=new"] : []),
    `--app=${pageUrl}`,
  ];
}

async function focusPage(cdp, sessionId) {
  await cdp.call("Page.bringToFront", {}, sessionId);
  // WebAuthn refuses a document without focus; the window may not have it yet.
  await cdp.call("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
}

async function reloadPage(cdp, sessionId, origin) {
  await cdp.call("Page.reload", {}, sessionId);
  await waitForOrigin(cdp, sessionId, origin);
  await focusPage(cdp, sessionId);
}

/**
 * The page loaded before the extension's background was ready, so the content
 * script may have hooked nothing. Reload once the service worker is up, then
 * once more if the dynamic content-script registration raced the page.
 * @param {CdpPipe} cdp
 * @param {string} sessionId
 * @param {string} origin
 */
async function prepareExtension(cdp, sessionId, origin) {
  const extensionReady = await waitForExtensionWorker(cdp);
  if (extensionReady) {
    log.info("[WEBAUTHN:browser] Extension ready, reloading the page");
    await reloadPage(cdp, sessionId, origin);
  } else {
    log.warn("[WEBAUTHN:browser] No extension service worker in the persistent profile");
  }
  if (await waitForExtensionContentScript(cdp, sessionId, 5_000)) {
    log.info("[WEBAUTHN:browser] Extension content script ready");
    return;
  }
  log.warn("[WEBAUTHN:browser] Extension content script not detected, reloading once more");
  await reloadPage(cdp, sessionId, origin);
  if (!(await waitForExtensionContentScript(cdp, sessionId, 5_000))) {
    log.warn("[WEBAUTHN:browser] Extension content script still not detected");
  }
}

async function askBrowser(cdp, sessionId, options) {
  const timeoutMs = (options.timeout || 60) * 1000 + 30_000;
  const reply = await cdp.call("Runtime.evaluate", {
    expression: buildGetScript(options),
    awaitPromise: true,
    userGesture: true,
    returnByValue: true,
  }, sessionId, timeoutMs);
  const value = reply.result?.value;
  if (!value) throw new Error("NotAllowedError: no answer from the browser page");
  return value;
}

/**
 * Run the page side of the ceremony: attach, wait for the sign-in origin,
 * prepare the extension when the profile is persistent, ask the browser, and
 * retry once when Bitwarden's background was still starting.
 * @param {CdpPipe} cdp
 * @param {object} options
 * @param {{ persistentProfile: boolean, beforeGet: Function|null }} env
 * @returns {Promise<object>}
 */
async function runBrowserCeremony(cdp, options, { persistentProfile, beforeGet }) {
  const sessionId = await attachToPage(cdp);
  await waitForOrigin(cdp, sessionId, options.origin);
  await focusPage(cdp, sessionId);
  if (persistentProfile) await prepareExtension(cdp, sessionId, options.origin);
  if (beforeGet) await beforeGet(cdp, sessionId);
  let value = await askBrowser(cdp, sessionId, options);
  // Bitwarden's service worker can still be starting after the page reload;
  // its first answer is this message, and one retry is enough.
  if (persistentProfile && !value.ok && /something went wrong/i.test(value.message || "")) {
    log.info("[WEBAUTHN:browser] Extension was not ready, retrying once");
    await sleep(1_000);
    await reloadPage(cdp, sessionId, options.origin);
    value = await askBrowser(cdp, sessionId, options);
  }
  if (!value.ok) throw new Error(`${value.name || "NotAllowedError"}: ${value.message || "passkey request failed"}`);
  return value;
}

async function closeBrowser(child, cdp, closed) {
  if (!child || !closed || child.exitCode !== null || child.signalCode !== null) return;
  try {
    cdp.call("Browser.close", {}, undefined, 3_000).catch(() => {});
    const exited = await Promise.race([closed.then(() => true), sleep(5_000).then(() => false)]);
    if (!exited) child.kill("SIGKILL");
  } catch (err) {
    log.warn("[WEBAUTHN:browser] Could not close the browser", { errClass: log.classifyError(err) });
  }
}

function removeTemporaryProfile(profile) {
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch (err) {
    log.warn("[WEBAUTHN:browser] Could not remove the temporary profile", { errClass: log.classifyError(err) });
  }
}

/**
 * Get an assertion through a real browser.
 *
 * @param {object} options - serialized get options (see fido2Backend.getAssertion), plus
 * @param {string} options.origin - origin of the frame that called navigator.credentials.get()
 * @param {AbortSignal} [options.abortSignal] - aborts the ceremony and closes the browser
 * @param {object} [env]
 * @param {string} [env.browserPath] - auth.webauthn.browserPath
 * @param {string} [env.browserProfile] - auth.webauthn.browserProfile; empty means a
 *   throwaway profile that is removed afterwards
 * @param {string} [env.browserExtensionPath] - auth.webauthn.browserExtensionPath;
 *   an unpacked Chromium extension loaded with --load-extension on every start
 * @param {boolean} [env.headless] - tests only
 * @param {(cdp: CdpPipe, sessionId: string) => Promise<void>} [env.beforeGet] - tests only
 * @returns {Promise<object>} assertion, same shape as fido2Backend.getAssertion()
 */
async function getAssertion(options, {
  browserPath = "",
  browserProfile = "",
  browserExtensionPath = "",
  headless = false,
  beforeGet = null,
  tmpDir = os.tmpdir(),
} = {}) {
  if (busy) throw new Error(BUSY_MESSAGE);
  const browser = findBrowser(browserPath);
  if (!browser) throw new Error("NotSupportedError: no Chrome, Edge, Chromium, Brave or Vivaldi found for the browser passkey backend");
  // The caller checks the origin against the login allowlist; it is checked
  // again here because it becomes part of the browser's command line.
  const pageUrl = ceremonyPageUrl(options.origin);
  options.abortSignal?.throwIfAborted?.();
  const extensionPath = resolveBrowserExtension(browserExtensionPath);
  const { profile, persistent } = resolveBrowserProfile(browserProfile, tmpDir);

  busy = true;
  let child = null;
  let cdp = null;
  let closed = null;
  const startedAt = Date.now();
  try {
    child = spawn(browser, buildBrowserArgs({ profile, extensionPath, headless, pageUrl }), {
      stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
    });
    cdp = new CdpPipe(child);
    closed = new Promise((resolve) => child.once("exit", resolve));
    const spawnFailed = new Promise((_, reject) =>
      child.once("error", () => reject(new Error("NotSupportedError: the browser for the passkey backend did not start"))));
    const aborted = new Promise((_, reject) => {
      options.abortSignal?.addEventListener("abort", () => reject(new Error(CANCELLED_MESSAGE)), { once: true });
    });
    // Closing the browser window is the user's cancel.
    const windowClosed = closed.then(() => { throw new Error(CANCELLED_MESSAGE); });
    // Only one of these settles the race; the others may reject later (the
    // window closing in `finally` does, every time) and must not surface as
    // unhandled rejections in the main process.
    for (const p of [spawnFailed, aborted, windowClosed]) p.catch(() => {});

    log.info("[WEBAUTHN:browser] Started browser", {
      browser: path.basename(browser),
      knownPage: options.origin in CEREMONY_PAGES,
      persistentProfile: persistent,
      hasExtension: Boolean(extensionPath),
      credCount: options.allowCredentials?.length || 0,
    });

    const ceremony = runBrowserCeremony(cdp, options, { persistentProfile: persistent, beforeGet });
    ceremony.catch(() => {});
    const value = await Promise.race([ceremony, aborted, windowClosed, spawnFailed]);
    log.info("[WEBAUTHN:browser] Assertion received", {
      attachment: value.attachment ?? null,
      hasUserHandle: !!value.userHandle,
      elapsedMs: Date.now() - startedAt,
    });
    return {
      credentialId: value.credentialId,
      rawId: value.rawId,
      authenticatorData: value.authenticatorData,
      clientDataJson: value.clientDataJson,
      signature: value.signature,
      userHandle: value.userHandle,
      type: value.type || "public-key",
    };
  } finally {
    // Each step guarded on its own, and `busy` reset last whatever failed:
    // a request left marked open would refuse every later sign-in.
    await closeBrowser(child, cdp, closed);
    if (!persistent) removeTemporaryProfile(profile);
    busy = false;
  }
}

module.exports = { getAssertion, ceremonyPageUrl, BUSY_MESSAGE };
module.exports._buildGetScript = buildGetScript;
module.exports._CEREMONY_PAGES = CEREMONY_PAGES;
module.exports._profileIsInUse = profileIsInUse;
