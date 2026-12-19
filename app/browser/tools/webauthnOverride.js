"use strict";

// app/browser/tools/webauthnOverride.js

/**
 * WebAuthn Override Browser Tool
 *
 * Monkey-patches navigator.credentials.create() and .get() to route
 * WebAuthn requests through IPC to the main process, which uses
 * fido2-tools for hardware security key communication.
 *
 * Linux-only: on macOS/Windows, Electron's Chromium handles WebAuthn natively.
 */

// Same allowlist the main process enforces, built from the same config, so a
// ceremony relayed out of a login iframe is not blocked here after the main
// process would have allowed it (#2931).
const { buildAllowedOrigins } = require("../../webauthn/originAllowlist");
const { NATIVE_ARG, NO_BACKEND_ARG } =require("../../webauthn/backendStatus");

let neutralized = false;

/**
 * Hide WebAuthn from the page when the main process reports that no
 * security-key backend will answer (see app/webauthn/backendStatus.js).
 * Without it Microsoft's sign-in offers a security key and
 * navigator.credentials.get({ publicKey }) never settles. Called from the top
 * of preload.js, before any page script runs. Only public-key requests are
 * refused, so password credentials keep working. Same approach as
 * ms-wrappers' page-neutralize.js (MIT, 0xfcmartins/ms-wrappers).
 * @param {string[]} [argv] - renderer command line
 */
function neutralizeIfNoBackend(argv = process.argv) {
  if (neutralized || !argv.includes(NO_BACKEND_ARG)) return;
  const credentials = navigator.credentials;
  if (credentials?.get && credentials?.create) {
    const originalGet = credentials.get.bind(credentials);
    const originalCreate = credentials.create.bind(credentials);
    const notSupported = () =>
      Promise.reject(new DOMException("No security key backend in this app", "NotSupportedError"));
    credentials.get = (options) => (options?.publicKey ? notSupported() : originalGet(options));
    credentials.create = (options) => (options?.publicKey ? notSupported() : originalCreate(options));
  }
  delete globalThis.PublicKeyCredential;
  delete globalThis.AuthenticatorAssertionResponse;
  delete globalThis.AuthenticatorAttestationResponse;
  neutralized = true;
  console.info("[WEBAUTHN] No security key backend: WebAuthn hidden so sign-in offers another method");
}

function init(config, ipcRenderer) {
  if (process.platform !== "linux") {
    console.debug("[WEBAUTHN] Skipping: not Linux");
    return;
  }

  // fido2-tools missing: routing to IPC would fail anyway, and the page
  // should not be offered a key at all.
  if (neutralized) {
    console.debug("[WEBAUTHN] Skipping: no security key backend");
    return;
  }

  // A security key is plugged in and no fido2-tools backend answers (the main
  // process registers the IPC handlers only with fido2-tools), so leave
  // navigator.credentials to Chromium's native WebAuthn. process.argv is
  // synchronous and per renderer, so it also holds for profile views.
  if (process.argv.includes(NATIVE_ARG)) {
    console.debug("[WEBAUTHN] Skipping: native WebAuthn handles the security key");
    return;
  }

  if (!config?.auth?.webauthn?.enabled) {
    console.debug("[WEBAUTHN] Skipping: auth.webauthn.enabled is not true");
    return;
  }

  if (!ipcRenderer) {
    console.warn("[WEBAUTHN] Skipping: ipcRenderer not available");
    return;
  }

  if (!navigator.credentials?.create || !navigator.credentials?.get) {
    console.warn("[WEBAUTHN] Skipping: navigator.credentials.create/get not available");
    return;
  }

  console.info("[WEBAUTHN] Patching navigator.credentials (preload, main frame)");

  const originalCreate = navigator.credentials.create.bind(navigator.credentials);
  const originalGet = navigator.credentials.get.bind(navigator.credentials);

  navigator.credentials.create = async (options) => {
    if (!options?.publicKey) {
      return originalCreate(options);
    }

    console.info("[WEBAUTHN] Intercepting credentials.create()");

    try {
      const serialized = serializeCreateOptions(options.publicKey);
      const result = await ipcRenderer.invoke("webauthn:create", serialized);

      if (!result.success) {
        console.error("[WEBAUTHN] credentials.create() failed:", result.error);
        throw mapError(result.error);
      }

      console.info("[WEBAUTHN] credentials.create() succeeded");
      return reconstructCreateResponse(result.data);
    } catch (err) {
      console.error("[WEBAUTHN] credentials.create() error:", err.message);
      if (err instanceof DOMException) throw err;
      throw new DOMException(err.message, "NotAllowedError");
    }
  };

  // The spec's way to tell a page that conditional (autofill-style) passkey UI is
  // not available, so it does not start a conditional request on page load.
  if (globalThis.PublicKeyCredential?.isConditionalMediationAvailable) {
    PublicKeyCredential.isConditionalMediationAvailable = async () => false;
  }

  navigator.credentials.get = async (options) => {
    if (!options?.publicKey) {
      return originalGet(options);
    }

    // Backstop for pages that probe conditional mediation without checking
    // isConditionalMediationAvailable first. Refuse it instead of passing it to Chromium. Microsoft's
    // login page calls credentials.get({ mediation: "conditional" }) on page load.
    // Chromium answers that with its own passkey dialog and QR code (the system
    // cable-uhid-bridge window) before the user has typed a name. Failing it here
    // keeps the page's explicit passkey option as the only way to start one.
    if (options.mediation === "conditional") {
      console.debug("[WEBAUTHN] Refusing conditional mediation (no passkey UI on page load)");
      throw new DOMException("Conditional passkey sign-in is disabled", "NotAllowedError");
    }

    console.info("[WEBAUTHN] Intercepting credentials.get()");

    // Observe only, never act on it. Knowing whether the page gives up on a
    // ceremony (and after how long) is what separates "the user was slow to
    // touch the key" from "the sign-in failed for an unrelated reason". See
    // #2719. Wiring the signal through to cancel the call is a behaviour change
    // and belongs with the touch-prompt work, not here.
    const startedAt = Date.now();
    let onAbort = null;
    if (!options.signal) {
      console.info("[WEBAUTHN] credentials.get() called without an AbortSignal");
    } else if (options.signal.aborted) {
      console.info("[WEBAUTHN] credentials.get() called with an already-aborted signal");
    } else {
      onAbort = () => console.info("[WEBAUTHN] Page aborted credentials.get()", { elapsedMs: Date.now() - startedAt });
      options.signal.addEventListener("abort", onAbort, { once: true });
    }

    try {
      const serialized = serializeGetOptions(options.publicKey);
      const result = await ipcRenderer.invoke("webauthn:get", serialized);

      if (!result.success) {
        console.error("[WEBAUTHN] credentials.get() failed:", result.error, { elapsedMs: Date.now() - startedAt });
        throw mapError(result.error);
      }

      console.info("[WEBAUTHN] credentials.get() succeeded", {
        elapsedMs: Date.now() - startedAt,
        aborted: options.signal?.aborted ?? false,
      });
      return reconstructGetResponse(result.data);
    } catch (err) {
      console.error("[WEBAUTHN] credentials.get() error:", err.message, { elapsedMs: Date.now() - startedAt });
      if (err instanceof DOMException) throw err;
      throw new DOMException(err.message, "NotAllowedError");
    } finally {
      // Scope the listener to the call. Left attached it outlives the ceremony
      // and would log a stale "Page aborted" if the page aborts the signal
      // afterwards for unrelated reasons.
      if (onAbort) options.signal.removeEventListener("abort", onAbort);
    }
  };

  // Layer 2 relay: listen for postMessage from subframes that were injected
  // via executeJavaScript in the main process. This bridges the gap between
  // frames (no ipcRenderer) and the main process (needs IPC).
  const ALLOWED_RELAY_ORIGINS = buildAllowedOrigins(config?.auth?.webauthn?.extraOrigins);

  window.addEventListener("message", async (event) => {
    if (event.data?.type !== "webauthn-request") return;
    if (!ALLOWED_RELAY_ORIGINS.has(event.origin)) {
      console.warn("[WEBAUTHN] Blocked relay: origin not allowed. If this is your federated IdP sign-in page, add it to auth.webauthn.extraOrigins.");
      return;
    }
    const { id, channel, data } = event.data;
    if (channel !== "webauthn:create" && channel !== "webauthn:get") {
      console.warn("[WEBAUTHN] Blocked relay: unexpected channel");
      return;
    }
    console.info("[WEBAUTHN] Relaying subframe request", { channel });
    try {
      // event.origin is set by the browser, not by the frame, so it is the one
      // trustworthy record of which origin the ceremony belongs to. The main
      // process signs it instead of our own (outer) origin, and re-checks it
      // against the allowlist. See #2828.
      const result = await ipcRenderer.invoke(channel, { ...data, frameOrigin: event.origin });
      if (result.success) {
        event.source.postMessage({ type: "webauthn-response", id, result: result.data }, event.origin);
      } else {
        event.source.postMessage({ type: "webauthn-response", id, error: result.error }, event.origin);
      }
    } catch (err) {
      event.source.postMessage({ type: "webauthn-response", id, error: err.message }, event.origin);
    }
  });

  console.info("[WEBAUTHN] navigator.credentials patched for hardware security key support");
  console.info("[WEBAUTHN] postMessage relay registered for subframe support");
}

/**
 * Convert ArrayBuffer/Uint8Array fields to base64url for IPC transport.
 */
// NOTE: These browser-side base64url helpers intentionally duplicate the logic
// in app/webauthn/helpers.js because the renderer uses browser APIs (btoa/atob,
// ArrayBuffer) while the main process uses Node.js Buffer. Keep both in sync.
function bufferToBase64url(buffer) {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
  // Process in chunks to avoid "Maximum call stack size exceeded" with large buffers.
  const CHUNK_SIZE = 8192;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    binary += String.fromCodePoint(...bytes.subarray(i, i + CHUNK_SIZE));
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    // Bounded: base64 padding is never more than two "=" (S8786).
    .replace(/={1,2}$/, "");
}

/**
 * Convert base64url string to ArrayBuffer.
 */
function base64urlToBuffer(base64url) {
  let base64 = base64url.replaceAll("-", "+").replaceAll("_", "/");
  while (base64.length % 4 !== 0) {
    base64 += "=";
  }
  const binStr = atob(base64);
  const bytes = Uint8Array.from(binStr, (c) => c.codePointAt(0));
  return bytes.buffer;
}

function serializeCreateOptions(publicKey) {
  return {
    challenge: bufferToBase64url(publicKey.challenge),
    rpId: publicKey.rp?.id || "",
    rpName: publicKey.rp?.name || "",
    userId: bufferToBase64url(publicKey.user?.id),
    userName: publicKey.user?.name || "",
    userDisplayName: publicKey.user?.displayName || "",
    pubKeyCredParams: publicKey.pubKeyCredParams,
    timeout: publicKey.timeout ? Math.floor(publicKey.timeout / 1000) : 60,
    authenticatorSelection: publicKey.authenticatorSelection || {},
    attestation: publicKey.attestation || "none",
    excludeCredentials: (publicKey.excludeCredentials || []).map((c) => ({
      id: bufferToBase64url(c.id),
      type: c.type,
      transports: c.transports,
    })),
  };
}

function serializeGetOptions(publicKey) {
  return {
    challenge: bufferToBase64url(publicKey.challenge),
    rpId: publicKey.rpId || "",
    timeout: publicKey.timeout ? Math.floor(publicKey.timeout / 1000) : 60,
    userVerification: publicKey.userVerification || "preferred",
    allowCredentials: (publicKey.allowCredentials || []).map((c) => ({
      id: bufferToBase64url(c.id),
      type: c.type,
      transports: c.transports,
    })),
  };
}

/**
 * The native PublicKeyCredential constructor cannot be called directly. Start
 * with its prototype so instanceof checks pass, then add the response fields as
 * properties of the new object.
 */
function createWithPrototype(prototype, properties) {
  return Object.create(
    prototype,
    Object.getOwnPropertyDescriptors(properties),
  );
}

function createPublicKeyCredential(properties) {
  return createWithPrototype(PublicKeyCredential.prototype, properties);
}

function reconstructCreateResponse(data) {
  const rawId = base64urlToBuffer(data.rawId);
  return createPublicKeyCredential({
    id: data.credentialId,
    rawId: rawId,
    type: data.type,
    authenticatorAttachment: "cross-platform",
    // The response needs its real prototype too: Microsoft's bridge/fido
    // login page silently discards credentials whose response fails an
    // AuthenticatorResponse instanceof check (#2719).
    response: createWithPrototype(AuthenticatorAttestationResponse.prototype, {
      attestationObject: base64urlToBuffer(data.attestationObject),
      clientDataJSON: base64urlToBuffer(data.clientDataJson),
      getAuthenticatorData: () => base64urlToBuffer(data.authenticatorData),
      getTransports: () => data.transports || ["usb"],
      getPublicKey: () => null,
      getPublicKeyAlgorithm: () => data.publicKeyAlgorithm || -7,
    }),
    getClientExtensionResults: () => ({}),
    toJSON: () => ({
      id: data.credentialId,
      rawId: data.rawId,
      type: data.type,
      response: {
        attestationObject: data.attestationObject,
        clientDataJSON: data.clientDataJson,
      },
    }),
  });
}

function reconstructGetResponse(data) {
  const rawId = base64urlToBuffer(data.rawId);
  const authDataBuf = base64urlToBuffer(data.authenticatorData);
  const clientDataBuf = base64urlToBuffer(data.clientDataJson);
  const sigBuf = base64urlToBuffer(data.signature);
  const userHandleBuf = data.userHandle ? base64urlToBuffer(data.userHandle) : null;

  // Grafting the real prototype matters beyond duck typing: Microsoft's
  // bridge/fido login page (remembered-account sign-in) silently discards
  // credentials whose response fails an AuthenticatorAssertionResponse
  // instanceof check, with no error and no network follow-up (#2719).
  const response = createWithPrototype(AuthenticatorAssertionResponse.prototype, {
    authenticatorData: authDataBuf,
    clientDataJSON: clientDataBuf,
    signature: sigBuf,
    userHandle: userHandleBuf,
    // Some implementations check for these methods on AuthenticatorAssertionResponse
    getAuthenticatorData: () => authDataBuf,
  });

  const credential = createPublicKeyCredential({
    id: data.credentialId,
    rawId: rawId,
    type: data.type,
    authenticatorAttachment: "cross-platform",
    response,
    getClientExtensionResults: () => ({}),
    toJSON: () => ({
      id: data.credentialId,
      rawId: data.rawId,
      type: data.type,
      authenticatorAttachment: "cross-platform",
      clientExtensionResults: {},
      response: {
        authenticatorData: data.authenticatorData,
        clientDataJSON: data.clientDataJson,
        signature: data.signature,
        userHandle: data.userHandle || null,
      },
    }),
  });

  console.info("[WEBAUTHN] Reconstructed get response", {
    authDataBytes: authDataBuf.byteLength,
    sigBytes: sigBuf.byteLength,
    hasUserHandle: userHandleBuf !== null,
  });

  return credential;
}

/**
 * Map error strings to appropriate DOMExceptions.
 */
function mapError(errorMessage) {
  const msg = (errorMessage || "").toLowerCase();
  if (msg.includes("notallowederror") || msg.includes("no fido2")) {
    return new DOMException(errorMessage, "NotAllowedError");
  }
  if (msg.includes("invaliderror") || msg.includes("invalid")) {
    return new DOMException(errorMessage, "InvalidStateError");
  }
  if (msg.includes("securityerror")) {
    return new DOMException(errorMessage, "SecurityError");
  }
  return new DOMException(errorMessage, "NotAllowedError");
}

module.exports = { init, neutralizeIfNoBackend };
