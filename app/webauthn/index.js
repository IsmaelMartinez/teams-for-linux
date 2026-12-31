// app/webauthn/index.js

/**
 * WebAuthn / FIDO2 Hardware Security Key Support
 *
 * Two-layer interception:
 * Layer 1 (preload): webauthnOverride.js patches navigator.credentials in the
 *   main frame via the preload script. This works because contextIsolation is false.
 * Layer 2 (frame injection): This module injects the override into subframes
 *   (iframes) where the preload doesn't run. Microsoft's login page loads in
 *   the main frame but the WebAuthn ceremony may be triggered from a child frame.
 *   We use did-frame-finish-load + webFrameMain.executeJavaScript() following
 *   the same pattern as customCSS/index.js.
 *
 * Linux-only: on macOS/Windows, Electron's Chromium handles WebAuthn natively.
 * Requires fido2-tools system package on Linux.
 */

const { app, BrowserWindow, ipcMain, webFrameMain } = require("electron");
const { setTimeout: sleep } = require("node:timers/promises");
const fido2Backend = require("./fido2Backend");
const browserBackend = require("./browserBackend");
const { backendName, findBrowser } = require("./backendStatus");
const { requestPinPreCollect, requestPinModal } = require("./pinDialog");
const { showTouchPrompt } = require("./touchPrompt");
const { chooseKey } = require("./keyPicker");
const { DEFAULT_ORIGINS, buildAllowedOrigins } = require("./originAllowlist");
const { hasAnyDomainSuffix } = require("../helpers/teamsHosts");
const log = require("./log");

// Defense-in-depth: only allow WebAuthn requests from known login origins.
// The IPC allowlist is the primary control; this is a secondary check.
//
// Federated tenants sign in on their own IdP host, which is never one of the
// Microsoft defaults, so the ceremony was blocked outright (#2931). Extended at
// initialize() from auth.webauthn.extraOrigins. The subframe relay in
// app/browser/tools/webauthnOverride.js builds the same set.
let allowedOrigins = new Set(DEFAULT_ORIGINS);

// A sign-in frame outside the allowlist keeps Chromium's own WebAuthn, which
// has no PIN or touch UI here, so the key prompt silently never appears
// (#3008). The hint is logged once per distinct origin, as the frame loads, so
// it lines up with the sign-in step it explains. The origin itself stays in
// memory: an IdP host identifies the tenant, and debug logs get shared.
const skippedOrigins = new Set();

// Teams loads its own frames from these Microsoft domains during and after
// sign-in (teams.cloud.microsoft, outlook.office.com, fpt.dfp.microsoft.com and
// others). None of them is a federated IdP page, the only kind the hint is
// for, so they get no hint (#3312). The Microsoft sign-in hosts are in the
// allowlist and never reach the hint.
const QUIET_SKIPPED_DOMAINS = ["microsoft.com", "microsoft", "office.com"];

// auth.webauthn.backend: "fido2" (USB keys through fido2-tools, the default) or
// "browser" (a real Chrome/Edge/Chromium/Brave/Vivaldi answers, which reaches a phone
// passkey over QR). Set once at initialize().
let backend = "fido2";
let browserPath = "";

// The browser ceremony in progress, if any. browserBackend runs one at a time,
// so one slot is enough for the quit handler to reach it.
let activeBrowserRequest = null;

/**
 * Abort the browser ceremony when the page that asked for it goes away: the
 * sender is destroyed, or its main frame starts loading another document.
 * Login iframes navigate during a normal sign-in, so only the main frame
 * counts, and same-document navigations (history.pushState, hash changes)
 * leave the page in place.
 * @param {Electron.WebContents} sender
 * @param {AbortController} controller
 * @returns {() => void} removes the listeners
 */
function abortWhenPageLeaves(sender, controller) {
  if (!sender || typeof sender.on !== "function") return () => {};
  if (sender.isDestroyed?.()) {
    controller.abort("page-closed");
    return () => {};
  }
  const onDestroyed = () => controller.abort("page-closed");
  const onNavigation = (details) => {
    if (details?.isMainFrame && !details.isSameDocument) controller.abort("page-navigated");
  };
  sender.once("destroyed", onDestroyed);
  sender.on("did-start-navigation", onNavigation);
  return () => {
    sender.removeListener("destroyed", onDestroyed);
    sender.removeListener("did-start-navigation", onNavigation);
  };
}

/**
 * On quit, abort the open browser ceremony and hold the quit until it has
 * closed the browser and removed the throwaway profile (bounded by the
 * backend's own close timeout), then quit again.
 * @param {Electron.Event} event
 */
function onBeforeQuit(event) {
  if (!activeBrowserRequest) return;
  event.preventDefault();
  const { controller, done } = activeBrowserRequest;
  controller.abort("app-quit");
  done.catch(() => {}).then(() => setImmediate(() => app.quit()));
}

/**
 * The browser backend's half of handleWebauthnRequest. The browser shows its
 * own dialog and QR code, so there is no device wait, PIN or touch prompt
 * here; closing the browser window cancels, and so does the page reloading,
 * navigating away or closing, or the app quitting.
 * @param {string} operation
 * @param {Electron.WebContents} sender - the page that asked
 * @param {string} origin - already checked against the allowlist
 * @param {object} options
 * @param {number} startedAt
 */
async function handleBrowserRequest(operation, sender, origin, options, startedAt) {
  if (operation === "create") {
    log.warn("[WEBAUTHN] Blocked request", { op: operation, reason: "browser-backend-get-only" });
    return {
      success: false,
      error: "NotSupportedError: the browser passkey backend does not register credentials. Add the passkey in a browser, on the account's Security info page.",
    };
  }
  const controller = new AbortController();
  const stopWatching = abortWhenPageLeaves(sender, controller);
  const done = browserBackend.getAssertion({ ...options, origin, abortSignal: controller.signal }, { browserPath });
  // A second request is refused by the backend as already open; it must not
  // take the slot of the ceremony that is.
  const request = activeBrowserRequest ? null : { controller, done };
  if (request) activeBrowserRequest = request;
  try {
    const data = await done;
    log.info("[WEBAUTHN] Succeeded", { op: operation, backend, totalMs: Date.now() - startedAt });
    return { success: true, data };
  } catch (err) {
    const totalMs = Date.now() - startedAt;
    if (err.message === fido2Backend.CANCELLED_MESSAGE) {
      // The page's own abort is not the user's cancel; say which it was.
      const reason = controller.signal.aborted ? controller.signal.reason : "window-closed";
      log.info("[WEBAUTHN] Cancelled", { op: operation, backend, reason, totalMs });
    } else {
      log.error("[WEBAUTHN] Failed", { op: operation, backend, errClass: log.classifyError(err), totalMs });
    }
    return { success: false, error: err.message };
  } finally {
    stopWatching();
    if (request && activeBrowserRequest === request) activeBrowserRequest = null;
  }
}

let initialized = false;

/**
 * Validate that the request origin is an allowed login origin.
 * @param {string} origin
 * @returns {boolean}
 */
function isAllowedOrigin(origin) {
  return allowedOrigins.has(origin);
}

/**
 * Collect PIN using a fallback chain of strategies.
 * Tries A (pre-collect) → C (modal-dialog). Strategy B (dom-inject) was
 * removed because collecting the PIN in the Teams page exposed it to page scripts.
 *
 * @param {Electron.WebContents} sender
 * @returns {Promise<string>}
 */
async function collectPin(sender) {
  const parentWindow = BrowserWindow.fromWebContents(sender);

  // Strategy A: standalone window, pre-collect
  try {
    return await requestPinPreCollect();
  } catch (error_) {
    log.warn("[WEBAUTHN:PIN] Strategy A failed", { errClass: log.classifyError(error_) });
    if (error_.message === "PIN entry cancelled") throw error_;
  }

  // Strategy B (dom-inject) was removed — PIN exposed to page JS context
  // with contextIsolation: false, making it readable by third-party scripts.

  // Strategy C: modal dialog (fallback)
  return requestPinModal(parentWindow);
}

/**
 * Pick the key a request runs on: the only one plugged in, or the one the user
 * chooses when there are several.
 *
 * @param {Array<{path: string, label: string}>} devices - at least one
 * @param {number} timeoutMs - how long the picker waits for a choice
 * @returns {Promise<string>} Device path
 */
async function selectDevice(devices, timeoutMs) {
  if (devices.length === 1) return devices[0].path;

  const chosen = await chooseKey(devices, timeoutMs);
  if (!chosen) throw new Error(fido2Backend.CANCELLED_MESSAGE);

  // The key may have been unplugged while the picker was open. Stop before
  // asking for its PIN. The label is compared too, because another key plugged
  // in meanwhile can be given the same path.
  const connected = await fido2Backend.discoverDevices();
  if (!connected.some(({ path, label }) => path === chosen.path && label === chosen.label)) {
    throw new Error(fido2Backend.NO_DEVICE_MESSAGE);
  }
  return chosen.path;
}

/**
 * Handle a webauthn:create or webauthn:get IPC request.
 * Shared logic for both channels to reduce duplication.
 *
 * For operations requiring userVerification, the PIN is collected upfront
 * (Strategy A) before spawning fido2-tools, avoiding the async stderr race.
 *
 * @param {string} operation - "create" or "get"
 * @param {Electron.IpcMainInvokeEvent} event
 * @param {object} options
 */
async function handleWebauthnRequest(operation, event, options) {
  let senderOrigin;
  try {
    senderOrigin = event.senderFrame?.origin || new URL(event.sender.getURL()).origin;
  } catch {
    log.warn("[WEBAUTHN] Blocked request", { op: operation, reason: "no-origin" });
    return { success: false, error: "SecurityError: could not determine origin" };
  }

  // A ceremony started inside a login iframe is relayed through the main frame's
  // preload, so the IPC sender is the outer frame. The key has to sign the origin
  // of the frame that actually called navigator.credentials, or the relying party
  // discards an assertion we consider successful (#2828). `frameOrigin` is the
  // browser's own MessageEvent.origin for that frame, and is held to the same
  // allowlist as the sender before anything signs it.
  const origin = options?.frameOrigin || senderOrigin;
  const relayed = origin !== senderOrigin;

  if (!isAllowedOrigin(senderOrigin) || !isAllowedOrigin(origin)) {
    log.warn("[WEBAUTHN] Blocked request", {
      op: operation,
      reason: "origin-not-allowed",
      originClass: log.classifyOrigin(origin),
      hint: "if this is your federated IdP sign-in page, add it to auth.webauthn.extraOrigins",
    });
    return { success: false, error: "SecurityError: origin not allowed" };
  }

  // timeoutSec is the timeout the relying party asked for. It is the number that
  // tells us whether a slow ceremony (PIN entry plus waiting for the touch) can
  // realistically outlast what the page is prepared to wait for. See #2719.
  log.info("[WEBAUTHN] Processing request", {
    op: operation,
    originClass: log.classifyOrigin(origin),
    relayed,
    timeoutSec: options?.timeout ?? null,
  });

  // Phase timings, so a log shows how the wall-clock split between the user
  // typing a PIN and the key waiting to be touched, rather than leaving it to be
  // inferred from timestamps.
  const startedAt = Date.now();
  // Named touchMs, not keyMs: the log sanitizer redacts any field whose name
  // contains "key", which would blank the one number this logging exists for.
  let pinMs = null;
  let touchMs = null;

  if (backend === "browser") return handleBrowserRequest(operation, event.sender, origin, options, startedAt);

  try {
    // UV may be required by the page without the token exposing CTAP ClientPin
    // (e.g. cable-uhid-bridge: uv on the phone, not a USB PIN). Discoverable
    // gets without allowCredentials still need ClientPin on most keys for
    // credential management listing.
    const uvRequired = operation === "create"
      ? options.authenticatorSelection?.userVerification === "required"
      : options.userVerification === "required";
    const discoverableGet = operation === "get" && (options.allowCredentials?.length ?? 0) === 0;

    // With no key plugged in, discovery used to fail the ceremony outright and
    // the page showed its own generic error, after the PIN had already been
    // asked for. Wait for the key under an "insert your security key" prompt
    // instead, and only then ask for the PIN. One Cancel aborts either prompt.
    const abortController = new AbortController();
    // The injected login frame gives up on the request after 120s, so the
    // wait stops well before that and leaves time for the PIN and the touch.
    const insertDeadline = Date.now() + 60_000;
    let insertPrompt = null;
    let devices = [];
    try {
      devices = await fido2Backend.discoverDevices();
      while (devices.length === 0) {
        if (Date.now() >= insertDeadline) throw new Error(fido2Backend.NO_DEVICE_MESSAGE);
        insertPrompt ??= showTouchPrompt(() => abortController.abort(), "insert");
        await sleep(1000, undefined, { signal: abortController.signal });
        devices = await fido2Backend.discoverDevices();
      }
      // A Cancel that lands while discovery itself is running never reaches
      // the sleep above, so check once more before asking for the PIN.
      abortController.signal.throwIfAborted();
    } catch (err) {
      throw err.name === "AbortError" ? new Error(fido2Backend.CANCELLED_MESSAGE) : err;
    } finally {
      insertPrompt?.dismiss();
    }

    // The picker shares the insert deadline, with a floor so that a long wait
    // for the keys still leaves time to read it.
    const devicePath = await selectDevice(devices, Math.max(insertDeadline - Date.now(), 20_000));

    const useClientPin = await fido2Backend.deviceHasClientPin(devicePath, abortController.signal);
    const needsPin = discoverableGet || (uvRequired && useClientPin);

    let preCollectedPin = null;
    if (needsPin) {
      log.info("[WEBAUTHN] Collecting PIN upfront", { uvRequired, discoverableGet, useClientPin });
      const pinStartedAt = Date.now();
      preCollectedPin = await collectPin(event.sender);
      pinMs = Date.now() - pinStartedAt;
      log.info("[WEBAUTHN] PIN collected, proceeding with fido2-tools");
    }

    // From here the fido2 tool blocks on the user-presence check with no
    // output of its own, so the prompt spans the whole call and is dismissed
    // in `finally` on success, failure, cancel, or the backend's 60s timeout.
    // The cable-uhid-bridge token (no ClientPin) answers on the phone instead,
    // and its own window (the bridge QR) is the place to cancel, so the Teams
    // prompt is skipped for it only. Other keys keep their prompt, including a
    // UV-only key without ClientPin, which has no window of its own.
    const bridgeAnswers = !useClientPin && await fido2Backend.isCableBridgeDevice(devicePath, abortController.signal);
    const prompt = bridgeAnswers
      ? { dismiss: () => {} }
      : showTouchPrompt(() => abortController.abort());
    const backendOptions = {
      ...options,
      // rpId (rp.id on create) is optional and defaults to the caller's
      // effective domain. Okta omits it, and an empty relying party line makes
      // fido2-assert fail with FIDO_ERR_INVALID_LENGTH (#3379).
      rpId: options.rpId || new URL(origin).hostname,
      origin,
      topOrigin: senderOrigin,
      preCollectedPin,
      useClientPin,
      // The key whose ClientPin setting was checked above, so the backend
      // runs the request on that same key and not on whichever is first then.
      device: devicePath,
      abortSignal: abortController.signal,
    };

    const touchStartedAt = Date.now();
    try {
      const result = operation === "create"
        ? await fido2Backend.createCredential(backendOptions)
        : await fido2Backend.getAssertion(backendOptions);
      touchMs = Date.now() - touchStartedAt;
      log.info("[WEBAUTHN] Succeeded", { op: operation, totalMs: Date.now() - startedAt, pinMs, touchMs });
      return { success: true, data: result };
    } catch (err) {
      touchMs = Date.now() - touchStartedAt;
      throw err;
    } finally {
      prompt.dismiss();
    }
  } catch (err) {
    const timings = { totalMs: Date.now() - startedAt, pinMs, touchMs };
    // A cancel is the user's own choice, not a failure of the key.
    if (err.message === fido2Backend.CANCELLED_MESSAGE) {
      log.info("[WEBAUTHN] Cancelled by user", { op: operation, ...timings });
    } else {
      log.error("[WEBAUTHN] Failed", { op: operation, errClass: log.classifyError(err), ...timings });
    }
    return { success: false, error: err.message };
  }
}

/**
 * Point at auth.webauthn.extraOrigins when a subframe is left without the
 * override. Opaque origins (about:blank, data:) are not sign-in pages, and
 * neither are Teams' own Microsoft frames (QUIET_SKIPPED_DOMAINS).
 * @param {string} frameOrigin
 */
function logSkippedFrame(frameOrigin) {
  if (!frameOrigin.startsWith("https://") || skippedOrigins.has(frameOrigin)) return;
  if (hasAnyDomainSuffix(new URL(frameOrigin).hostname, QUIET_SKIPPED_DOMAINS)) return;
  skippedOrigins.add(frameOrigin);
  log.info("[WEBAUTHN] Skipped a subframe outside the login allowlist", {
    hint: "if this is your sign-in page and the security key prompt never appears, add its origin to auth.webauthn.extraOrigins",
  });
}

/**
 * Inject the WebAuthn override into a subframe if it's a Microsoft login origin.
 * Called from did-frame-finish-load for non-main frames.
 *
 * The injected script patches navigator.credentials in the frame's context and
 * uses window.parent.postMessage to relay WebAuthn calls to the main frame,
 * where the preload's ipcRenderer forwards them to the main process.
 *
 * @param {Electron.WebFrameMain} wf - The subframe to inject into
 */
function injectIntoFrame(wf) {
  let frameOrigin;
  try {
    frameOrigin = new URL(wf.url).origin;
  } catch {
    return;
  }

  if (!isAllowedOrigin(frameOrigin)) {
    logSkippedFrame(frameOrigin);
    return;
  }

  log.info("[WEBAUTHN] Injecting override into login subframe", {
    originClass: log.classifyOrigin(frameOrigin),
  });

  // The injected script patches navigator.credentials in the frame and uses
  // postMessage to communicate with the parent frame (which has ipcRenderer).
  // The parent preload listens for these messages and relays them via IPC.
  wf.executeJavaScript(String.raw`
    (function() {
      if (window.__webauthnOverrideInjected) return;
      window.__webauthnOverrideInjected = true;

      if (!navigator.credentials || !navigator.credentials.create) return;

      const origCreate = navigator.credentials.create.bind(navigator.credentials);
      const origGet = navigator.credentials.get.bind(navigator.credentials);

      function bufToB64url(buf) {
        const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
        const CHUNK = 8192;
        let bin = "";
        for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
        return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replace(/={1,2}$/, "");
      }

      function b64urlToBuf(s) {
        let b = s.replace(/-/g, "+").replace(/_/g, "/");
        while (b.length % 4) b += "=";
        const d = atob(b);
        return Uint8Array.from(d, c => c.charCodeAt(0)).buffer;
      }

      function createWithPrototype(prototype, properties) {
        return Object.create(
          prototype,
          Object.getOwnPropertyDescriptors(properties)
        );
      }

      function createPublicKeyCredential(properties) {
        return createWithPrototype(PublicKeyCredential.prototype, properties);
      }

      function serCreate(pk) {
        return {
          challenge: bufToB64url(pk.challenge), rpId: pk.rp?.id || "", rpName: pk.rp?.name || "",
          userId: bufToB64url(pk.user?.id), userName: pk.user?.name || "",
          pubKeyCredParams: pk.pubKeyCredParams,
          timeout: pk.timeout ? Math.floor(pk.timeout/1000) : 60,
          authenticatorSelection: pk.authenticatorSelection || {},
          attestation: pk.attestation || "none",
          excludeCredentials: (pk.excludeCredentials || []).map(c => ({ id: bufToB64url(c.id), type: c.type, transports: c.transports }))
        };
      }

      function serGet(pk) {
        return {
          challenge: bufToB64url(pk.challenge), rpId: pk.rpId || "",
          timeout: pk.timeout ? Math.floor(pk.timeout/1000) : 60,
          userVerification: pk.userVerification || "preferred",
          allowCredentials: (pk.allowCredentials || []).map(c => ({ id: bufToB64url(c.id), type: c.type, transports: c.transports }))
        };
      }

      function ipcInvoke(channel, data) {
        return new Promise((resolve, reject) => {
          const id = crypto.randomUUID();
          function onMsg(e) {
            if (e.data?.type === "webauthn-response" && e.data.id === id) {
              window.removeEventListener("message", onMsg);
              if (e.data.error) reject(new DOMException(e.data.error, "NotAllowedError"));
              else resolve(e.data.result);
            }
          }
          window.addEventListener("message", onMsg);
          window.parent.postMessage({ type: "webauthn-request", id, channel, data }, "*");
          setTimeout(() => { window.removeEventListener("message", onMsg); reject(new DOMException("Timeout", "NotAllowedError")); }, 120000);
        });
      }

      navigator.credentials.create = async function(opts) {
        if (!opts?.publicKey) return origCreate(opts);
        console.info("[WEBAUTHN:frame] Intercepting credentials.create()");
        const r = await ipcInvoke("webauthn:create", serCreate(opts.publicKey));
        const raw = b64urlToBuf(r.rawId);
        return createPublicKeyCredential({ id: r.credentialId, rawId: raw, type: r.type, authenticatorAttachment: "cross-platform",
          response: createWithPrototype(AuthenticatorAttestationResponse.prototype, {
            attestationObject: b64urlToBuf(r.attestationObject), clientDataJSON: b64urlToBuf(r.clientDataJson),
            getAuthenticatorData: () => b64urlToBuf(r.authenticatorData), getTransports: () => r.transports || ["usb"],
            getPublicKey: () => null, getPublicKeyAlgorithm: () => r.publicKeyAlgorithm || -7 }),
          getClientExtensionResults: () => ({}),
          toJSON: () => ({ id: r.credentialId, rawId: r.rawId, type: r.type,
            response: { attestationObject: r.attestationObject, clientDataJSON: r.clientDataJson } }) });
      };

      // Same as the top-level override: tell the page conditional UI is unavailable.
      if (globalThis.PublicKeyCredential?.isConditionalMediationAvailable) {
        PublicKeyCredential.isConditionalMediationAvailable = async () => false;
      }

      navigator.credentials.get = async function(opts) {
        if (!opts?.publicKey) return origGet(opts);
        // Backstop, same as the top-level override: a conditional probe on page load must
        // not reach Chromium, whose passkey dialog shows the QR before a name is typed.
        if (opts.mediation === "conditional") throw new DOMException("Conditional passkey sign-in is disabled", "NotAllowedError");
        console.info("[WEBAUTHN:frame] Intercepting credentials.get()");
        const r = await ipcInvoke("webauthn:get", serGet(opts.publicKey));
        const raw = b64urlToBuf(r.rawId);
        const authData = b64urlToBuf(r.authenticatorData);
        // The real response prototype matters: the bridge/fido login page
        // silently discards assertions failing an instanceof check (#2719).
        return createPublicKeyCredential({ id: r.credentialId, rawId: raw, type: r.type, authenticatorAttachment: "cross-platform",
          response: createWithPrototype(AuthenticatorAssertionResponse.prototype, {
            authenticatorData: authData, clientDataJSON: b64urlToBuf(r.clientDataJson),
            signature: b64urlToBuf(r.signature), userHandle: r.userHandle ? b64urlToBuf(r.userHandle) : null,
            getAuthenticatorData: () => authData }),
          getClientExtensionResults: () => ({}),
          toJSON: () => ({ id: r.credentialId, rawId: r.rawId, type: r.type,
            authenticatorAttachment: "cross-platform", clientExtensionResults: {},
            response: { authenticatorData: r.authenticatorData, clientDataJSON: r.clientDataJson,
              signature: r.signature, userHandle: r.userHandle || null } }) });
      };

      console.info("[WEBAUTHN:frame] navigator.credentials patched in subframe");
    })();
  `).catch((err) => {
    log.error("[WEBAUTHN] Frame injection failed", { errClass: log.classifyError(err) });
  });
}

/**
 * Initialize WebAuthn IPC handlers and frame injection.
 * Should only be called on Linux when auth.webauthn.enabled is true.
 *
 * @param {Electron.BrowserWindow} [mainWindow] - Main window for frame injection
 * @param {object} [config] - App config; auth.webauthn.debug enables verbose logs
 *   and auth.webauthn.extraOrigins adds login origins beyond the Microsoft defaults
 */
async function initialize(mainWindow, config) {
  if (initialized) return;

  log.setDebug(config?.auth?.webauthn?.debug);
  allowedOrigins = buildAllowedOrigins(config?.auth?.webauthn?.extraOrigins);

  backend = backendName(config);
  browserPath = config?.auth?.webauthn?.browserPath || "";
  if (backend === "browser") {
    if (!findBrowser(browserPath)) {
      log.warn("[WEBAUTHN] Browser backend: no Chrome, Edge, Chromium, Brave or Vivaldi found (set auth.webauthn.browserPath)");
      log.warn("[WEBAUTHN] Passkey support will not be available");
      return;
    }
    log.info("[WEBAUTHN] Browser backend: browser found, registering IPC handlers");
    app.on("before-quit", onBeforeQuit);
  } else {
    const available = await fido2Backend.isAvailable();
    if (!available) {
      log.warn("[WEBAUTHN] fido2-tools not found. Install with: sudo apt install fido2-tools");
      log.warn("[WEBAUTHN] Hardware key support will not be available");
      return;
    }

    log.info("[WEBAUTHN] fido2-tools detected, registering IPC handlers");
  }

  // Handle credential creation requests from renderer
  ipcMain.handle("webauthn:create", (event, options) => handleWebauthnRequest("create", event, options));

  // Handle assertion requests from renderer
  ipcMain.handle("webauthn:get", (event, options) => handleWebauthnRequest("get", event, options));

  // Set up postMessage relay: listen for webauthn-request messages from subframes.
  // The preload adds this listener in the main frame's context.
  // This is wired up via a message listener in the preload (see webauthnOverride.js).

  // Inject override into login subframes as they load (Layer 2).
  if (mainWindow) {
    mainWindow.webContents.on("did-frame-finish-load", (_event, isMainFrame, frameProcessId, frameRoutingId) => {
      if (isMainFrame) return;
      try {
        const wf = webFrameMain.fromId(frameProcessId, frameRoutingId);
        if (wf) injectIntoFrame(wf);
      } catch (err) {
        log.debug("[WEBAUTHN] Could not inject into frame", { errClass: log.classifyError(err) });
      }
    });
    log.info("[WEBAUTHN] Frame injection listener registered");
  }

  initialized = true;
  log.info("[WEBAUTHN] Hardware security key support initialized", {
    backend,
    extraOrigins: allowedOrigins.size - DEFAULT_ORIGINS.length,
  });
}

module.exports = {
  initialize,
  // Exported for tests: the allowlist is the security gate, so it is asserted
  // on directly rather than through a replica.
  _applyExtraOrigins: (extraOrigins) => {
    allowedOrigins = buildAllowedOrigins(extraOrigins);
  },
  _isAllowedOrigin: isAllowedOrigin,
  _injectIntoFrame: injectIntoFrame,
};
