# WebAuthn / FIDO2 Hardware Security Key Support

On Linux, Chromium's WebAuthn implementation lacks hardware support. This module intercepts WebAuthn calls (`navigator.credentials`) and routes them through `fido2-tools` or a real browser. macOS only uses the browser backend, for passkeys held in a password manager or on a phone; Electron's native WebAuthn there cannot reach either.

## Architecture

- `helpers.js`: Shared encoding utilities (base64url, clientDataJSON, input sanitization).
- `fido2Backend.js`: Spawns Yubico `fido2-tools` CLI processes for device discovery, credential creation, and assertion.
- `pinDialog.js`: PIN prompt using standard Electron UI patterns (BrowserWindow + contextBridge + HTML form).
- `touchPrompt.js`: "Waiting for your security key" prompt shown for the duration of the security-key call, with a Cancel that aborts it. Same BrowserWindow + contextBridge pattern as `pinDialog.js`. The same window doubles as the "Insert your security key" prompt (`view: "insert"`, text swapped in on `dom-ready`; a query string on the file URL stopped the window from ever showing on Wayland) while `index.js` polls `fido2-token -L` once a second for a key, before the PIN is asked for.
- `originAllowlist.js`: Builds the set of origins a ceremony may be served for, from the built-in Microsoft origins plus `auth.webauthn.extraOrigins`. Shared with the preload relay so both gates agree.
- `index.js`: Sets up `ipcMain` handlers, origin validation, and PIN callback wiring.
- `browserBackend.js`: The experimental `browser` backend (`auth.webauthn.backend: "browser"`). Hands an assertion to a real Chrome, Edge, Chromium, Brave or Vivaldi, which reaches a passkey on a phone over the QR / hybrid flow, or asks an extension in a persistent profile to answer (Bitwarden, 1Password). Electron cannot start either flow itself. See [Browser backend](#browser-backend-phone-and-password-manager-passkeys) below.
- `backendStatus.js`: Decides at window creation whether anything will answer a WebAuthn ceremony: the configured backend (Linux, `auth.webauthn.enabled` and either the three `fido2-tools` binaries on `PATH`, or a Chromium-based browser for `auth.webauthn.backend: "browser"`), or a FIDO security key plugged in (a hidraw report descriptor declaring usage page `0xF1D0`, read from `/sys/class/hidraw`), which Electron's native WebAuthn then handles. A key plugged in after the window was created is only noticed after restarting the app (a profile view created later checks again). The snap keeps hiding WebAuthn because its confinement cannot reach USB keys. When neither is present, it passes `--webauthn-no-backend` to the renderer, and the top of `preload.js` hides `PublicKeyCredential` and refuses public-key requests with `NotSupportedError` before any page script runs. Without that, Electron leaves `PublicKeyCredential` defined, Microsoft's sign-in offers a security key, and `navigator.credentials.get()` never settles. On macOS the renderer gate is not used: the browser backend is configured explicitly, and Electron's native WebAuthn stays untouched otherwise.

## Prerequisites

Install `fido2-tools` on your Linux system (the official deb and rpm packages list it as a recommended dependency, so most installs already have it):

```bash
# Debian/Ubuntu
sudo apt install fido2-tools

# Fedora
sudo dnf install fido2-tools

# Arch Linux
sudo pacman -S libfido2
```

The browser backend does not need `fido2-tools`; it needs Chrome, Edge, Chromium, Brave or Vivaldi. On macOS only the browser backend is available, so skip this section and configure it as described below.

## Configuration

Enable in `config.json`:

```json
{
  "auth": {
    "webauthn": {
      "enabled": true
    }
  }
}
```

Ceremonies are only served for the built-in Microsoft login origins. A federated
tenant whose key prompt is served by its own identity provider logs
`[WEBAUTHN] Blocked request { reason: 'origin-not-allowed' }`; add that origin to
`auth.webauthn.extraOrigins` (an array of exact `https` origins, no wildcards or
paths) and restart. The allowlist gates two places, `index.js` and the
postMessage relay in `app/browser/tools/webauthnOverride.js`; both build it from
`originAllowlist.js`, so neither can drift.

## Browser backend (phone and password-manager passkeys)

Electron on Linux has no WebAuthn transport of its own ([electron/electron#24573](https://github.com/electron/electron/issues/24573)), so the QR / hybrid flow to a phone never starts, and `fido2-tools` only reaches USB keys. On macOS, Electron's WebAuthn reaches neither a phone nor a password manager. A tenant that only accepts phishing-resistant methods therefore has no way to sign in. Chromium browsers do run the hybrid flow and can run a password-manager extension, so the `browser` backend lends the ceremony to one:

```json
{
  "auth": {
    "webauthn": {
      "enabled": true,
      "backend": "browser"
    }
  }
}
```

For each `credentials.get()`, `browserBackend.js`:

1. Starts the browser (`auth.webauthn.browserPath`, or the first of Chrome, Edge, Chromium, Brave, Vivaldi on `PATH`, see `findBrowser()` in `backendStatus.js`) with a throwaway profile in the temp directory, or with `auth.webauthn.browserProfile` when set, driven over `--remote-debugging-pipe`: the DevTools protocol runs over the child's fd 3/4, so there is no debugging port for other local processes to reach.
2. Opens a small app window on a static page of the requesting origin. On `login.microsoftonline.com` and `login.microsoft.com` that is `/error`, which is HTML, so content scripts and password-manager extensions run. `login.live.com` has no static HTML page, so it keeps the OpenID metadata JSON and only the browser's own dialog can answer there. The page has to be a real HTTPS load: a page served through the DevTools protocol (`Fetch.fulfillRequest`, at request or response stage) is refused with `WebAuthn is not supported on sites with TLS certificate errors`, and a 404 is replaced by Chromium's own error page, whose origin is opaque. The origin and `isSecureContext` are checked before the call.
3. With a persistent profile, waits for the extension's service worker and for the page's `navigator.credentials.get()` to be wrapped by a content script, reloading once if the registration raced the page. Calls `navigator.credentials.get()` with the page's own challenge, `rpId`, `allowCredentials`, `userVerification` and timeout. The browser shows its own dialog, including the QR code for a phone, or the extension shows its passkey prompt.
4. Returns the browser's assertion in the shape `fido2Backend.getAssertion()` returns. The `clientDataJSON` is the browser's own, so it carries the same origin a browser sign-in would.

The request skips the USB key wait, PIN and touch prompts. Closing the browser window cancels; one request runs at a time. A throwaway profile is deleted afterwards; a persistent profile is kept and must not be open in another browser window. Registration (`create`) is refused: passkeys are added in a browser, on the account's Security info page. Origins added with `auth.webauthn.extraOrigins` get their root page, which works only if it loads on that origin without a redirect.

### Password-manager passkeys

A passkey held in Bitwarden, 1Password or another Chromium extension needs a profile that survives the ceremony, so the extension is installed and signed in the next time:

```json
{
  "auth": {
    "webauthn": {
      "enabled": true,
      "backend": "browser",
      "browserPath": "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "browserProfile": "/Users/you/Library/Application Support/teams-for-linux/passkey-browser",
      "browserExtensionPath": "/Users/you/Library/Application Support/teams-for-linux/passkey-browser-extensions/bitwarden"
    }
  }
}
```

Paths must be absolute; replace `/Users/you` with your home directory (`/home/you` on Linux).

- `browserProfile` is created if missing and never deleted. Install the extension once in that profile and sign in.
- `browserExtensionPath` is for a side-loaded unpacked Chromium extension, passed as `--load-extension` on every start. A Chrome Web Store install lives in the profile and needs no path.
- On macOS this is the only WebAuthn path that reaches a password-manager passkey. Electron's native WebAuthn cannot use one.
- The profile keeps cookies and extension state, and the app's DevTools pipe can reach the extension while the vault is unlocked. Use a dedicated passkey-only profile, close any browser using it before signing in, and lock the vault when done.
- The backend waits for the extension service worker and for `navigator.credentials.get()` to be wrapped, not for a fixed delay. If Bitwarden answers "Something went wrong" because its background was still starting, it reloads once and retries.

Validated with Bitwarden 2026.11 on Chromium 157 and an Entra work account on macOS; the assertion was accepted. Chrome, Edge, Chromium, Brave and Vivaldi are supported, but only Chromium was tested with a password manager.

The log shows `[WEBAUTHN:browser] Started browser`, `Extension ready, reloading the page`, `Extension content script ready` (or `Extension was not ready, retrying once`), `[WEBAUTHN] Cancelled { reason }` (`window-closed`, `page-closed`, `page-navigated` or `app-quit`), `Assertion received { attachment, hasUserHandle, elapsedMs }` and `[WEBAUTHN] Succeeded { backend: 'browser' }`; no credential material, account, tenant or path data.

Tests: `tests/unit/webauthnBrowserBackend.test.js` covers the page URLs, the profile lock and the persistent-profile cleanup. `WEBAUTHN_BROWSER_IT=1 node --test tests/unit/webauthnBrowserBackend.test.js` also runs the backend against a headless browser and the real page, with a DevTools virtual authenticator, and verifies the signature. A virtual authenticator skips Chromium's TLS check, so that test cannot catch the certificate error above; only a real authenticator can.

## Reading a sign-in log

Every ceremony logs a `[WEBAUTHN]` line at each step, so `grep WEBAUTHN` over a session log shows the whole flow. Four fields matter when a sign-in fails but the ceremony itself reports success:

- `timeoutSec` on `Processing request` is how long the login page is prepared to wait. It is in seconds while every other timing here is in milliseconds, so compare it against `totalMs / 1000`: a ceremony that outlasts it was abandoned by the page, whatever our side reports.
- `pinMs` and `touchMs` on `Succeeded` split the wall-clock between the user typing a PIN and the key waiting to be touched. A large `touchMs` is someone not realising the key wants a touch, not a slow device, since each call is a fresh process paying the same fixed costs. The field is `touchMs` rather than `keyMs` because the log sanitizer redacts any field name containing "key".
- `elapsedMs` on the renderer's `credentials.get() succeeded` is the same window measured from the page's side, so a gap against `totalMs` is IPC or PIN-window overhead.
- `aborted` on that line, plus a `Page aborted credentials.get()` line, say whether the page gave up before we answered. `called without an AbortSignal` means the page never offered a way to cancel, so its own timeout is the only limit.

None of these carry credential material: no credential IDs, user handles, challenges, PINs or raw origins.

## Related

- Browser override: `app/browser/tools/webauthnOverride.js`
- Password-manager passkeys: [#2767](https://github.com/IsmaelMartinez/teams-for-linux/issues/2767)
- Issue: [#802](https://github.com/IsmaelMartinez/teams-for-linux/issues/802)
- Community validation: [#2332](https://github.com/IsmaelMartinez/teams-for-linux/issues/2332)
- Touch prompt: [#2631](https://github.com/IsmaelMartinez/teams-for-linux/issues/2631), [ADR-021](../../docs-site/docs/development/adr/021-webauthn-fido2-linux.md)
