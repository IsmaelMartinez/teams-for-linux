# Threat model: Teams for Linux

## What this project does and where untrusted input enters

Teams for Linux is an unofficial Electron desktop client that loads the Microsoft Teams web app and adds desktop integration: notifications, tray, screen sharing, multiple accounts, custom backgrounds and stickers, security keys, MQTT and D-Bus control. It handles a signed-in work or school account, so the assets are the user's Microsoft session, their microphone, camera and screen, their files, and code execution as the user.

The Teams window and every profile view run with `contextIsolation: false` and `sandbox: false`, with `nodeIntegration: false`. The features that read Teams' React internals need this. It is a deliberate trade-off, explained with its compensating controls in `docs-site/docs/development/security-architecture.md` and `docs-site/docs/development/adr/035-renderer-trust-boundary.md`. Read both first.

Treat all of these as attacker-controlled:

- **Script in the Teams window or a profile view.** This is the main attacker. Assume it runs from the start of the page and can patch any built-in, because the page and the preload share one JavaScript world.
- **Chat content**: messages, links, display names, meeting invitations, notification titles, bodies and images, file names.
- **Pages the user reaches from Teams**: links opened inside the app, sign-in pages, popups, embedded frames, and a page the main window is navigated to.
- **`msteams:` and `https:` links** passed to the app on its command line or through the protocol handler.
- **Network responses** to requests the app makes itself: sticker imports, custom background services, Microsoft Graph, update metadata.
- **MQTT messages**, when the user has enabled MQTT.

## Components that matter most

1. `app/browser/preload.js` and `app/browser/tools/`: anything that lets page script obtain `ipcRenderer`, an Electron object or a Node.js function.
2. `app/security/`: the IPC channel allowlist and sender checks, permission handlers, navigation guard and webview guard.
3. IPC handlers in the main process that act on renderer arguments. `docs-site/docs/development/ipc-api-generated.md` lists every channel.
4. `app/mainAppWindow/`: window-open policy, popup preferences, deep links, the incoming-call command, and `profileViewManager.js`, which must be as strict as the main window.
5. Credentials and sign-in: `app/login/`, `app/ssoPasswordPrefill/`, `app/webauthn/`, `app/intune/`, `app/certificate/`, `app/clientCertificate/`, `app/graphApi/`, `app/config/rendererConfig.js`.
6. File and process access: `app/customStickers/`, `app/customCSS/`, `app/customBackground/`, `app/downloadManager/`, and every `spawn` or `exec` call.
7. `app/mqtt/` and `app/dbus/`: input handling, and what they publish.

Less important but in scope: `scripts/`, `build/` and `.github/workflows/`, where the question is whether an outsider can influence a release.

Out of scope: `docs-site/` (a static documentation site), `tests/`, `app/customBackground/example/`, vulnerabilities in Microsoft Teams or other Microsoft services, and vulnerabilities in Electron, Chromium or npm packages that this app does not make reachable. Linux is the primary platform; macOS and Windows builds are in scope.

## How to exercise it

The checkout is at `/src`, with dependencies and the Electron binary installed.

- **Unit tests:** `npm run test:unit`. One test in `tests/unit/cacheManager.test.js` ("continues cleaning siblings when one entry cannot be removed") fails when run as root, because root ignores the file permissions it relies on. That is expected here.
- **The real app without a network:** most specs in `tests/e2e/` wait for Teams or the Microsoft sign-in page, so they fail offline. Instead, serve a page on localhost and make it the configured URL. The app loads it in the main window with the real preload attached:
  1. Create an empty directory containing `config.json` with `{"app": {"url": "http://localhost:8080/"}}`, and serve your test page on port 8080.
  2. Run `E2E_USER_DATA_DIR=<that directory> xvfb-run -a node_modules/.bin/electron ./app/index.js --no-sandbox`.
  3. Script in your page is then the main attacker described above. The app treats the configured URL as a trusted page, as it does Teams. To test an untrusted page, use a different origin, such as another port.
- **Driving it from a test:** `tests/e2e/helpers/electronApp.js` shows how to launch it with Playwright. `E2E_TESTING=true` disables the main window's `eval` defence, so do not rely on it when demonstrating a finding.
- **Specs that pass offline:** `tests/e2e/custom-toast-layout.spec.js` and `tests/e2e/customThemes.spec.js`, run with `CI=1 xvfb-run -a npx playwright test <file>`.
- `tests/unit/preloadIpcLeak.test.js`, `preloadModules.test.js`, `ipcValidator.test.js`, `permissions.test.js` and `navigationGuard.test.js` show the attacks already defended against.

Errors about D-Bus and the GPU process are normal in a container.

## How we rate severity

Rate by what the attacker gains in the default configuration. State any option that must be turned on, and lower the rating by one level if it is off by default.

- **Critical:** code execution as the user, or theft of the Microsoft session or stored credentials, from chat content or a link, with at most one ordinary click and no separate flaw in Teams.
- **High:**
  - Script in the Teams window gains code execution, `ipcRenderer`, arbitrary file read or write, or credentials the page does not already hold.
  - Script in the Teams window captures the screen without the user choosing a source.
  - An untrusted page or frame gets the microphone, camera, screen or a privileged IPC channel.
  - One profile can read another profile's session or data.
  - A network attacker can read or change the app's traffic in the default configuration.
- **Medium:**
  - A documented control is bypassed without reaching the outcomes above.
  - Limited file writes, or server-side request forgery from the user's machine.
  - Personal data or secrets written to logs.
  - Another local user, not the account owner, gains access to the app's data or controls it.
- **Low:** denial of service, crashes, interface spoofing that needs unusual interaction, and hardening gaps with no demonstrated impact.

Script in the Teams window can already read the page's own tokens and act as the user within Teams. Reading them again is not a finding; gaining something beyond the page is.

## Known and accepted

Do not report these on their own. Do report a way to turn one into an outcome listed above.

- `contextIsolation: false` and `sandbox: false` on the Teams window and profile views, and the absence of a Content Security Policy set by the app.
- The navigation lock (`urlHandling.navigationLock.enabled`) is off by default, so the preload stays attached if the main window is navigated to another site. What such a page can reach beyond the credential-free `get-config` and the other channels in `anySenderChannels` is in scope.
- A link the user chooses to open inside the app shares the Teams session. The dialog says so.
- Anyone who can change the user's configuration, environment or command line can act as the user. Configuration is trusted, including the commands it names.
- A process already running as the same user can read the profile directory, including tokens. Encryption there guards against casual reading only.
- D-Bus control has no per-caller access control, and anyone who can publish to the MQTT command topic can use its documented commands. Both are off by default. Input that does more than the documented commands is in scope.
- `deb`, `rpm`, AppImage and tarball packages have no operating-system confinement.
