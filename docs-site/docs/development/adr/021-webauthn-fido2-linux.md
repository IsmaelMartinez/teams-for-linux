---
id: 021-webauthn-fido2-linux
---

# ADR 021: WebAuthn / FIDO2 Hardware Security Keys on Linux

## Status

✅ Implemented (opt-in beta behind `auth.webauthn.enabled`)

Shipped in [PR #2357](https://github.com/IsmaelMartinez/teams-for-linux/pull/2357) (v2.10.0); [#2944](https://github.com/IsmaelMartinez/teams-for-linux/issues/2944) requests enabling it by default on Linux, and [#2714](https://github.com/IsmaelMartinez/teams-for-linux/issues/2714) (phone and QR passkey sign-in via hybrid transport) is blocked upstream.

## Context

Hardware security keys (YubiKey, SoloKeys, Nitrokey, Feitian, etc.) have been unusable on `teams-for-linux` for years, tracked in the long-running umbrella issue [#802](https://github.com/IsmaelMartinez/teams-for-linux/issues/802) and a steady stream of duplicates (#1407, #1546, #1338, #1824, #2011, #2038, #1875, #2152, #2332, #2409).

The root cause is upstream: Electron/Chromium on Linux does not ship a native FIDO2 authenticator backend. The WebAuthn JavaScript API surface (`navigator.credentials.create` / `.get`) is present in the renderer and the ceremony starts, but there is no OS-level platform authenticator implementation to complete it against a USB key. The tracking ticket is [electron/electron#24573](https://github.com/electron/electron/issues/24573), which remains open with no Linux implementation. macOS and Windows are unaffected because Chromium on those platforms delegates to the OS WebAuthn stack.

A previous attempt to ship a fix ([PR #2353](https://github.com/IsmaelMartinez/teams-for-linux/pull/2353)) was reverted by [PR #2356](https://github.com/IsmaelMartinez/teams-for-linux/pull/2356) after merge, because it had not been validated against real hardware with a real Microsoft tenant. Community testers (@rafajunio, @machadofelipe, @marcovr, @rlavriv) then iterated on a replacement ([PR #2357](https://github.com/IsmaelMartinez/teams-for-linux/pull/2357)) which has been end-to-end validated on YubiKey + Arch Linux + Microsoft 365 with `fido2-tools` 1.16.0.

## Decision

Ship hardware security key support on Linux via a two-layer `navigator.credentials` monkey-patch that shells out to the `fido2-tools` command-line suite (`fido2-cred`, `fido2-assert`, `fido2-token`) from the main process. Gate the feature behind `auth.webauthn.enabled` (default `false`) so nothing runs for users who do not opt in.

### Architecture

Layer 1 lives in the preload script at `app/browser/tools/webauthnOverride.js` and patches `navigator.credentials.create` and `navigator.credentials.get` in the main frame. Calls with `publicKey` options are serialised and routed to the main process via `ipcRenderer.invoke("webauthn:create"|"webauthn:get")`. Calls without `publicKey`, and `mediation: "conditional"` probes used for passkey autofill, fall through to the original implementation.

Layer 2 lives in the main process at `app/webauthn/index.js` and addresses the subframe case: Microsoft's login flow may trigger the WebAuthn ceremony from a child frame where the preload does not run. For subframes whose origin matches the Microsoft login allowlist, the main process injects a sibling override via `webFrameMain.executeJavaScript()`. The injected script relays requests to the parent frame using `window.parent.postMessage` with an origin-gated listener in the parent preload.

The main-process handler at `app/webauthn/handleWebauthnRequest()` validates the request origin against the allowlist (`login.microsoftonline.com`, `login.microsoft.com`, `login.live.com`), collects the PIN if `userVerification === "required"` (via a `contextIsolation: true` BrowserWindow so the PIN never enters page JS context), and delegates to `app/webauthn/fido2Backend.js` to spawn `fido2-cred` / `fido2-assert`. PIN is written to the child's stdin only after the stderr `Enter PIN for` prompt is detected, avoiding a race with libfido2's readpassphrase fallback logic. `auth.webauthn.extraOrigins` ([#2945](https://github.com/IsmaelMartinez/teams-for-linux/pull/2945), v2.20.0) unions extra login origins into this allowlist via `app/webauthn/originAllowlist.js`, so third-party IdPs and GovCloud login hosts can be added without a code change.

### Rationale

The `fido2-tools` suite is the reference userland implementation from the Yubico / OpenBSD libfido2 project and is packaged in all mainstream Linux distributions (`fido2-tools` on Debian/Ubuntu/Fedora, `libfido2` on Arch). Using it means we do not bundle a native FIDO2 stack of our own, we do not maintain a new native Node.js addon, and we inherit every security fix upstream libfido2 ships.

Monkey-patching `navigator.credentials` rather than intercepting at a lower layer is the only option available. Chromium's WebAuthn code path is a closed internal system; Electron does not expose a hook to register a custom authenticator. The JavaScript surface is the only place a user-land wrapper can interpose.

The opt-in default keeps the blast radius minimal. Users who do not set `auth.webauthn.enabled` see zero change: all gates (platform check, config check, `ipcRenderer` check, `navigator.credentials` check) return early before any patch runs.

Ferdium shipped a conceptually identical approach via `electron-webauthn-linux` (Apache 2.0, Copyright nicholascross), which served as the template for our adaptation. The Ferdium code is not a drop-in fit for our codebase but the shape of the solution translated cleanly.

### Addendum (2026-09): touch prompt

Issue #2631 asked for a "touch your security key now" prompt during the user-presence wait, since the PIN dialog closes and nothing else appears on screen while `fido2-assert` / `fido2-cred` block. [PR #2779](https://github.com/IsmaelMartinez/teams-for-linux/pull/2779) added `app/webauthn/touchPrompt.js`, a window shown around the security-key call and dismissed in a `finally` once the call settles, whichever way it resolves. Cancel is wired through an `AbortSignal` that `spawnFido2` reuses for the same detached-process-group kill the 60s timeout already used, so cancelling cannot leave a `fido2` child holding the device.

This deviates from the retired research note, which recommended building the prompt on the shared `app/_shared/securePrompt.js` helper; the shipped window instead follows `pinDialog.js` as its own standalone, always-on-top `BrowserWindow`, so folding it into the shared secure prompt remains open and belongs in the same migration the roadmap already tracks for the PIN dialog.

Hardware validation by [@spthiel on PR #2779](https://github.com/IsmaelMartinez/teams-for-linux/pull/2779#issuecomment-5163132960) confirmed the prompt appears with no visible gap after the PIN dialog closes, and that both Cancel and the timeout land on Microsoft's "We couldn't sign you in" page with no `fido2-assert` process left behind. The `auth.webauthn.enabled` off path remains open: Electron's native WebAuthn draws no UI on Linux, and it is not yet clear what Cancel would mean when the underlying Chromium call cannot be aborted.

### Addendum (2026-11): browser backend for phone passkeys

Issue #2714 asked for phone (QR / hybrid) passkeys. `fido2-tools` cannot help: it talks to USB HID devices, and the hybrid transport needs the caBLE tunnel and Bluetooth advertising that Chromium implements but Electron on Linux never starts. Draft [PR #3034](https://github.com/IsmaelMartinez/teams-for-linux/pull/3034) explored an external helper wrapping libwebauthn, which brings back the distribution and trust questions of the "External helper process" alternative below.

The `browser` backend (`app/webauthn/browserBackend.js`, opt-in via `auth.webauthn.backend: "browser"`) reuses the hybrid implementation already on the user's machine: a real Chrome, Edge, Chromium, Brave or Vivaldi, started per ceremony with a throwaway profile and driven over `--remote-debugging-pipe`, runs `navigator.credentials.get()` on a static page of the requesting origin and returns the assertion through the existing IPC path. Nothing is bundled, nothing listens on a port, and the code that talks to the phone is the browser's own.

Two constraints shaped it. The page must be a real HTTPS load of the requesting origin: Chromium refuses WebAuthn on a page synthesised through the DevTools protocol (`Fetch.fulfillRequest`) as a certificate error, so the backend loads Microsoft's public OpenID metadata JSON, which runs no script. And the clientDataJSON is the browser's, top-level, so a ceremony started inside a cross-origin iframe would be answered as if top-level; on the Microsoft sign-in tested (a tenant requiring phishing-resistant MFA, main-frame request on `login.microsoft.com`) Entra accepted it, and the session persisted across restarts.

Costs: a browser window appears during sign-in, a Chromium browser must be installed, and registration is not covered (passkeys are added in a browser). The virtual authenticator used by the integration test bypasses Chromium's TLS check, so the certificate constraint above is only covered by a real authenticator.

### Addendum (2026-12): tokens without ClientPin

Issue #3352: a token can advertise user verification without CTAP ClientPin (cable-uhid-bridge verifies on the phone), and `fido2-assert -v` then fails asking for a PIN before GetAssertion. Before a ceremony the handler reads `fido2-token -I` for the device it will use (`deviceHasClientPin`). For a get request on a token without ClientPin it asks for no PIN and runs `fido2-assert` with `-t uv=true -t pin=false`, on that same device. If `fido2-token -I` fails, the token is assumed to have a ClientPin. Registration is unchanged (`fido2-cred -M -v` asks for a PIN only when the key requires one). The touch prompt is skipped only for the cable-uhid-bridge token, recognised by its product name in `fido2-token -L`, because the bridge's own window is the prompt. Other keys keep it, including a UV-only key without ClientPin.

### Addendum (2026-12): choosing between several keys

Issue [#3430](https://github.com/IsmaelMartinez/teams-for-linux/issues/3430): the backend took the first key `fido2-token -L` listed, so sign-in failed when the account was registered on another one. With more than one key plugged in, `app/webauthn/keyPicker.js` now asks which to use before the PIN prompt; with one key nothing changes. The window shows the maker and product with the device path below, because the tools report nothing else that separates two keys of the same model. The chosen key is looked up again after the choice, so one unplugged meanwhile fails the request before its PIN is asked for.

## Erratum (2026-11-26)

The root cause above overstates the gap: Electron's native WebAuthn did work with user-verifying (biometric) USB keys on Linux over hidraw, with no PIN asked, as reported in [#3261](https://github.com/IsmaelMartinez/teams-for-linux/issues/3261). What is missing is any UI for PIN entry, phone flows and cancel. The renderer gate therefore keeps native WebAuthn when a FIDO device is plugged in and hides it only when nothing can answer.

## Alternatives Considered

### Wait for Chromium Linux WebAuthn

Preferred in principle, but electron/electron#24573 is still open with no Linux implementation. Electron 42 and 43 added `app.configureWebAuthn()` and a `select-webauthn-account` session event (electron/electron#51563), both macOS only, so the Linux gap is unchanged. Waiting is indefinite. Rejected.

### Native Node.js FIDO2 library

Evaluated `@vivokey/fido2`, `node-fido2-manager`, and `fido2-lib`. All of these either implement only the server side of FIDO2 (relying-party verification of assertions) or require native HID I/O that we would have to bundle as a compiled addon. `fido2-lib` is server-only. `node-fido2-manager` is a thin libfido2 binding that would make teams-for-linux responsible for distributing prebuilt binaries across four package formats (deb, rpm, AppImage, snap) for at least three architectures (x86_64, arm64, armv7l). Rejected: build/distribution burden is disproportionate to the benefit over shelling out to the distro-shipped `fido2-tools` binaries.

### Chromium virtual authenticator API

The virtual authenticator is a devtools testing facility, not a real platform authenticator. It cannot bridge to a real USB key. Rejected.

### External helper process in Rust or Go

A compiled sidecar would give us a tighter security boundary than spawning `fido2-tools` per ceremony, but would reproduce the same distribution burden as a native Node addon with the added overhead of a separate language toolchain. Rejected for v1; could revisit if `fido2-tools` proves flaky at scale.

## Consequences

### Positive

Users on Linux can finally sign in to Microsoft accounts that require a hardware security key, which is the default posture in many enterprise conditional-access policies. No change for users who do not opt in.

### Negative

Teams for Linux becomes responsible for a CLI-scraping integration that is sensitive to `fido2-tools` output format. Current implementation handles both libfido2 versions that echo input back on stdout (1.16.0+) and versions that do not, but new versions may introduce fresh quirks. See § "Known limitations" below.

Per-ceremony process spawn has latency cost (a few hundred milliseconds) compared to an in-process authenticator. Acceptable for an authentication flow, noticeable but tolerable for ambient passkey autofill (which we disable anyway by passing `mediation === "conditional"` through to the native path).

### Known limitations

- Two keys of the same model differ only by device path in the key picker, and the path can change when a key is replugged.
- Assertion echo-offset heuristic: libfido2 1.16.0+ echoes two lines of input back on stdout before the actual assertion data; older versions do not. We detect by checking whether line 1 matches the `rpId` we passed. This heuristic has been validated against 1.16.0 on Arch; behaviour on older libfido2 builds or future divergent builds is untested.
- PIN-prompt stderr pattern matching: we detect readiness for PIN input by scanning stderr for the literal string `Enter PIN for`. Localised libfido2 builds could emit a translated prompt and break detection.
- Touch prompt spans the whole call: `fido2-assert` / `fido2-cred` print the PIN prompt to stderr but emit nothing at the user-presence step, so the "touch your security key" window (`app/webauthn/touchPrompt.js`, #2631) covers the entire security-key call rather than firing at the instant the key's LED starts blinking. Cancel aborts the fido2 child rather than merely closing the window.
- No resident-key / passkey enrollment UI: we pass through whatever the caller asks for, but no in-app affordance exists for managing discoverable credentials.

## References

- [#802 umbrella tracking ticket](https://github.com/IsmaelMartinez/teams-for-linux/issues/802)
- [PR #2357 current implementation](https://github.com/IsmaelMartinez/teams-for-linux/pull/2357)
- [PR #2353 initial attempt, reverted](https://github.com/IsmaelMartinez/teams-for-linux/pull/2353)
- [PR #2356 revert](https://github.com/IsmaelMartinez/teams-for-linux/pull/2356)
- [electron/electron#24573 upstream tracking](https://github.com/electron/electron/issues/24573)
- [libfido2 / fido2-tools upstream](https://github.com/Yubico/libfido2)
- [Ferdium electron-webauthn-linux precedent](https://github.com/ferdium/ferdium-app/pull/2337)
- [#2631 touch prompt request](https://github.com/IsmaelMartinez/teams-for-linux/issues/2631)
- [PR #2779 touch prompt implementation](https://github.com/IsmaelMartinez/teams-for-linux/pull/2779)
- [WebAuthn Level 3 W3C spec](https://www.w3.org/TR/webauthn-3/)
- Local design notes: removed once the implementation shipped; see git history for `docs-site/docs/development/research/webauthn-fido2-implementation-plan.md`
- Touch prompt research notes: removed once the implementation shipped; see git history for `docs-site/docs/development/research/fido2-touch-prompt-research.md`
- Related ADR: [ADR 013: PII Log Sanitisation](./013-pii-log-sanitization.md) — governs the `[WEBAUTHN]` structured logging introduced in PR #2357
