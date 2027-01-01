# Configuration Options

This document details all available configuration options for the Teams for Linux application. These options can be set via command-line arguments or in a `config.json` file located in the application's configuration directory.

:::note
For a complete, always-up-to-date list of every option generated directly from the code, see the [Configuration Options Reference](configuration-generated.md), or use the interactive [Configuration Explorer](configuration-explorer.mdx) to search the options and build a `config.json`. This guide adds examples, file locations, and platform notes on top of those.
:::

{/* toc */}

## Table of Contents

- [Quick Start](#quick-start)
- [Configuration Locations](#configuration-locations)
- [Configuration Options Reference](#configuration-options-reference)
  - [Application Core](#application-core)
  - [Window & UI Behavior](#window--ui-behavior)
  - [Theming & Appearance](#theming--appearance)
  - [Tray Icon](#tray-icon)
  - [Notification System](#notification-system)
  - [Incoming Call Handling](#incoming-call-handling)
  - [Downloads](#downloads)
  - [Idle & Activity Detection](#idle--activity-detection)
  - [Authentication & SSO](#authentication--sso)
  - [Network & Proxy](#network--proxy)
  - [Screen Sharing](#screen-sharing)
  - [Media Settings](#media-settings)
  - [Virtual Backgrounds](#virtual-backgrounds)
  - [Chat Interaction](#chat-interaction)
  - [URL & Protocol Handling](#url--protocol-handling)
  - [Keyboard Shortcuts](#keyboard-shortcuts)
  - [D-Bus Integration](#d-bus-integration)
  - [MQTT Integration](#mqtt-integration)
  - [Microsoft Graph API](#microsoft-graph-api)
  - [Quick Chat](#quick-chat)
  - [Performance & Hardware](#performance--hardware)
  - [Wayland](#wayland)
  - [Cache & Storage](#cache--storage)
  - [Development & Debug](#development--debug)
  - [Advanced Platform Options](#advanced-platform-options)
- [Usage Examples & Guides](#usage-examples--guides)
  - [Basic Setup Examples](#basic-setup-examples)
  - [System-wide Configuration](#system-wide-configuration)
  - [Electron CLI Flags](#electron-cli-flags)
  - [Incoming Call Command](#incoming-call-command)
  - [Cache Management](#cache-management)
  - [Tray Icon Behavior by Desktop Environment](#tray-icon-behavior-by-desktop-environment)

## Quick Start

### Command Line Example
```bash
teams-for-linux --app.partition nopersist
```

### Basic Config File
Create a `config.json` file with your desired settings:

```json
{
  "window": {
    "closeOnCross": true
  },
  "notifications": {
    "enabled": true
  },
  "appearance": {
    "cssName": "compactDark"
  }
}
```

## Configuration Locations

Place your `config.json` file in the appropriate location based on your installation type:

- **Linux (deb, rpm, AppImage, tar.gz)**: `~/.config/teams-for-linux/config.json`
- **Snap**: `~/snap/teams-for-linux/current/.config/teams-for-linux/config.json`
- **Flatpak**: `~/.var/app/com.github.IsmaelMartinez.teams_for_linux/config/teams-for-linux/config.json`
- **Windows**: `%APPDATA%\teams-for-linux\config.json`
- **macOS**: `~/Library/Application Support/teams-for-linux/config.json`

> [!NOTE]
> [yargs](https://www.npmjs.com/package/yargs) supports multiple configuration methods—refer to their documentation if you prefer using a configuration file over command-line arguments.

## Startup Validation

At startup the app validates your `config.json` against the option schema and logs any problems as `[CONFIG]` warnings. This is **warn-only**: an invalid entry is reported and then ignored, never blocking startup or changing existing behaviour. It catches the common mistakes:

- **Unknown options** — typos or options from a different app version.
- **Wrong types** — for example a string where a number is expected.
- **Invalid `choices`** — a value outside an option's allowed set.

Nested keys of object options (such as `mqtt.homeAssistant.enabled`) are checked the same way. Warnings name only the offending key, the expected type, and any allowed values — never your configured values, which may contain URLs, tokens, or email addresses.

:::note
Each option's **Apply** mode (whether a change takes effect immediately or after a restart) is listed in the [auto-generated reference](configuration-generated.md) and the [config explorer](configuration-explorer.mdx).
:::

## Configuration Options Reference

### Renamed options

Starting with 2.36.0, Teams for Linux ignores the old flat names listed in the
[ADR-025 migration table](development/adr/025-config-option-naming-convention.md).
These settings now use their nested names only. For example, replace
`"disableNotifications": true` with `"notifications": { "enabled": false }`.

Use **Settings > Show Updated Config…** to generate a migrated copy of your
user config. Review the copy and put it in place of your `config.json` before
restarting. The app does not rewrite your original. If you also use a system-wide
config file, command-line flags, or environment variables, migrate those separately.
The startup warning marks names found in `/etc/teams-for-linux/config.json` as
coming from the system-wide config file; ask whoever manages that file to rename them.

Use dots in CLI flags (`--app.partition nopersist`) and double underscores in
environment variables (`APP__PARTITION=nopersist`). CLI settings override the
environment, which overrides the file. The native Chromium switches
`--disable-gpu`, `--proxy-server` and `--auth-server-whitelist` still work.

### Application Core

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `app.url` | `string` | `"https://teams.cloud.microsoft"` | Microsoft Teams URL |
| `app.title` | `string` | `"Microsoft Teams"` | Replaces 'Microsoft Teams' in the window title (when changed from the default) and is used as the tray tooltip |
| `app.partition` | `string` | `"persist:teams-4-linux"` | BrowserWindow webpreferences partition |

### Window & UI Behavior

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `window.frame` | `boolean` | `true` | Specify false to create a Frameless Window |
| `window.titleBar` | `string` | `"system"` | Title bar style. Choices: `system`, `integrated`. `integrated` hides the desktop title bar and draws the minimise, maximise and close buttons over the Teams top bar, like the official Windows client. See [Integrated title bar](#integrated-title-bar) |
| `window.menubar` | `string` | `"auto"` | Menu bar behaviour. Choices: `auto`, `visible`, `hidden` |
| `window.minimized` | `boolean` | `false` | Start the application minimized |
| `window.minimizeOnClose` | `boolean` | `false` | Minimize the window when clicking the close (X) cross instead of hiding it to the tray (ignored when `window.closeOnCross` is true) |
| `window.closeOnCross` | `boolean` | `false` | Close the app when clicking the close (X) cross |
| `window.alwaysOnTop` | `boolean` | `true` | Keep the pop-out window always on top of other windows |
| `window.class` | `string` | `null` | Custom value for the WM_CLASS property |

#### Integrated title bar

Set `window.titleBar` to `"integrated"` for a title bar like the official Teams client on Windows. The app then uses client-side decorations: it hides the desktop's title bar and draws native minimise, maximise and close buttons at the right end of the Teams top bar. The buttons have no background of their own, so they sit directly on the Teams top bar. They take their height from the bar, and their glyphs switch between light and dark to follow the Teams theme. You move the window by dragging an empty part of the top bar. Double-clicking it maximises the window.

```json
{
  "window": {
    "titleBar": "integrated"
  }
}
```

The change takes effect after a restart. It applies on Linux (Wayland and X11) and Windows. On macOS, and when `window.frame` is `false`, it has no effect. On the Microsoft sign-in pages, which have no Teams top bar, a thin strip along the top of the window works as the drag handle, and the page scrollbar is hidden so it does not run up under the window buttons. Those pages still scroll with the mouse wheel, touchpad or keyboard.

There is no menu bar in this mode. Electron does not create one when the title bar is hidden, so pressing Alt does not show it, whatever `window.menubar` is set to. `window.menubar` still decides whether the menu's keyboard shortcuts work (Ctrl+R to refresh, Ctrl+Q to quit, and so on): they do with `"auto"` (the default) or `"visible"`, but `"hidden"` removes the menu and its shortcuts with it. The full menu stays available from the tray icon, unless `tray.enabled` is `false`.

### Theming & Appearance

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `appearance.cssName` | `string` | `""` | Packaged CSS theme (`compactDark`, `compactLight`, `tweaks`, `condensedDark`, `condensedLight`) or discovered user theme (`custom:<id>`) |
| `appearance.cssLocation` | `string` | `""` | Custom CSS styles file location |
| `appearance.followSystemTheme` | `boolean` | `false` | Follow the operating-system dark/light theme preference. Set `true` to drive Teams's theme from the OS preference. |

#### Selecting a CSS Theme

Open the application's **Settings → Theme** menu to select **Default**, a **Built-in** theme, or a discovered **Custom** theme. The menu displays human-readable theme names and saves your choice in `config.json`, preserving unrelated settings. Theme changes require a restart; the app offers to restart after saving, or you can restart later.

CSS themes style the Teams web interface, including its iframe content. They do not change Teams' own dark/light preference. Choose the appropriate appearance in Teams itself, or use `appearance.followSystemTheme` to follow your desktop preference.

#### Installing a User Theme

Place each theme in its own folder under `themes` inside the application's [configuration directory](#configuration-locations). Use **Settings → Theme → Open themes folder** to open that directory in your file manager.

```text
themes/
  my-theme/
    theme.json
    theme.css
```

The minimum `theme.json` is:

```json
{
  "id": "my-theme",
  "name": "My Theme",
  "css": "theme.css"
}
```

The `id` identifies the theme across restarts, `name` is the label shown in the menu, and `css` is the relative path to its CSS file. IDs must start with a letter or digit and contain only letters, digits, dots, underscores, or hyphens. Keep the `id` stable when renaming a theme or its folder. Optional string fields `author`, `version`, and `description` provide additional metadata. Metadata files are limited to 64 KiB.

A minimal `theme.css` could contain:

```css
:root {
  scrollbar-color: #657080 #20252c;
}
```

Restart the app after installing, removing, or updating a theme. Discovery reads only immediate theme folders; there is no filesystem watcher or online theme service. Once discovered, **My Theme** appears under **Custom**, and selecting it saves `appearance.cssName` as `custom:my-theme`. Switching themes does not require manually editing the configuration file.

For Flatpak, the directory is:

```text
~/.var/app/com.github.IsmaelMartinez.teams_for_linux/config/teams-for-linux/themes/
```

#### Theme Validation and Compatibility

Themes are local CSS files only; no JavaScript or executable theme code is loaded. Metadata must be valid JSON with `id`, `name`, and `css`. The CSS file must exist inside its theme folder. Absolute paths, parent-directory traversal, and symlinks escaping the theme folder are rejected.

Theme CSS may load remote resources through `@import` and `url()`, so only install themes from trusted sources.

Invalid themes are ignored with concise warnings and never prevent startup. Built-in IDs are reserved. If several custom folders use the same ID, the first valid folder in sorted folder-name order wins. If a selected custom theme is missing or invalid, the app warns and uses the default appearance while retaining the saved selection, so reinstalling the theme restores it on the next restart.

Existing built-in names such as `compactDark` continue to work without migration. `appearance.cssName` takes precedence over `appearance.cssLocation`; a missing selected custom theme falls back to Default rather than loading a different stylesheet from `cssLocation`.

Direct CSS files remain supported through `appearance.cssLocation`. When a location is configured, **Custom CSS file** in the Theme menu lets you reuse that stylesheet. Choosing a built-in or discovered theme preserves the location for reuse; choosing **Default** clears both theme settings. The flat `customCSSName` and `customCSSLocation` names were removed in 2.36.0 and are ignored; see [Renamed options](#renamed-options).

### Tray Icon

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `tray.enabled` | `boolean` | `true` | Enable tray icon |
| `tray.icon` | `string` | `""` | Custom app icon (PNG) for the tray, the window icon on Windows and Linux, and the dock on macOS. Also settable from the App Icon menu, which on Linux can also copy it into the user icon theme (~/.local/share/icons) so the taskbar and launcher follow; those files outlive the package and are not written under Snap or Flatpak |
| `tray.iconType` | `string` | `"default"` | Type of tray icon. Choices: `default`, `light`, `dark` |
| `tray.useMutationTitleLogic` | `boolean` | `true` | Use MutationObserver to update counter from title |
| `notifications.badgeCountEnabled` | `boolean` | `true` | Show the badge counter on the taskbar/dock icon |

#### Presence status on the tray icon

`media.showStatusOnDockIcon` overlays the user's Teams status on the app icon:
on macOS that is the Dock, and on the platforms that have no Dock it is the tray
icon, in the bottom-right corner the way the Windows client shows it. Green is
available, red busy, dark red with a white bar do not disturb, yellow away or be
right back. While the dot is drawn the unread badge moves to the bottom-left so
the two never overlap; with the setting off, the badge keeps its usual corner,
and until a status has been read the icon stays as it was, with no dot at all.

The status comes from the same monitor the MQTT and D-Bus integrations use, which
reads it off the Teams UI, so the two are enabled independently: with only
`media.showStatusOnDockIcon` set, the monitor runs and the icon follows it, and
nothing is published anywhere.

This is best effort. Teams exposes no presence API the app can use, and Teams can
change its UI without notice, so until the monitor is updated the dot can go
missing or show the wrong status.

### Notification System

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `notifications.enabled` | `boolean` | `true` | Show notifications; set `false` to disable all notifications |
| `notifications.sound.enabled` | `boolean` | `true` | Play the chat/meeting start notification sound |
| `notifications.sound.onlyWhenAvailable` | `boolean` | `false` | Play the notification sound only while status is Available |
| `notifications.windowFlash` | `boolean` | `true` | Flash the window when there is a notification |
| `notifications.method` | `string` | `"web"` | Notification method. Choices: `web`, `electron`, `custom` |
| `customNotification` | `object` | `{ toastDuration: 5000, width: 360, height: 110, position: "bottomRight", margin: 0, ... }` | Configuration for custom in-app toast notifications (used when `notifications.method` is `custom`): duration, size, screen corner, margin, colours and font sizes. See [Custom Notifications Setup](#custom-notifications-setup) |
| `notifications.urgency` | `string` | `"normal"` | Default urgency for new notifications. Choices: `low`, `normal`, `critical` |
| `notifications.timeoutType` | `string` | `"default"` | How long notifications stay in the system notification center (Linux/Windows only). Choices: `default` (auto-clear per system policy) or `never` (persist until the user dismisses, useful on GNOME and other desktops that auto-remove notifications). Mirrors Electron's Notification `timeoutType`. May not be honoured by every notification daemon. |
| `notifications.electron.clickAction` | `string` | `"show"` | What clicking a notification does to the main window (`notifications.method: "electron"` only). Choices: `show` (reveal the window, current behaviour), `restore` (also un-minimise and focus, which helps on GNOME where a plain show does not raise the window) or `none` (do nothing). On Linux whether focus is honoured depends on the window manager. |

### Incoming Call Handling

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `incomingCalls.toast` | `boolean` | `false` | Enable incoming call toast |
| `incomingCalls.command` | `string` | `null` | Command or executable to run when an incoming call is detected |
| `incomingCalls.commandArgs` | `array` | `[]` | Arguments to pass to the incoming call command |

> [!NOTE]
> See [Incoming Call Command](#incoming-call-command) for detailed usage examples.

### Downloads

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `download.enabled` | `boolean` | `false` | Master switch for the download feedback feature. Opt-in while in early development; set to `true` to enable the manager. The sub-flags only take effect when `enabled` is `true`. |
| `download.notifyOnDownloadComplete` | `boolean` | `true` | Show a system notification when a file download finishes (click opens the containing folder). Set to `false` to suppress. |
| `download.showProgressBar` | `boolean` | `true` | Drive in-flight feedback through `BrowserWindow.setProgressBar` (macOS / Windows; effectively no-op on Linux), a `com.canonical.Unity.LauncherEntry` D-Bus broadcast that Ubuntu Dock and Dash-to-Dock subscribe to (GNOME / Ubuntu users), and an `org.kde.JobViewServer` per-download view rendered in KDE Plasma's notification widget. The window-title prefix is a separate sub-flag (`showTitlePrefix`). |
| `download.showTitlePrefix` | `boolean` | `true` | Also prefix the main window title with `[34%]` (or `[downloading]`) while a download is in flight. Every WM/DE renders the window title in its taskbar tooltip / Alt-Tab, so this is a portable fallback for environments where the other channels are unavailable. Set to `false` on KDE / Ubuntu where the JobView / LauncherEntry already shows progress and the title churn is redundant. |
| `download.saveDirectory` | `string` | `""` | Absolute path to always save allowed downloads into, without prompting. A leading `~/` is your home folder; any other relative path is ignored with a warning in the log. An empty string uses the OS default download directory. Ignored when `download.alwaysAskWhereToSave` is `true`. |
| `download.alwaysAskWhereToSave` | `boolean` | `false` | Show the native Save As dialog for every download. Takes precedence over `download.saveDirectory`. |
| `download.openWhenDone` | `boolean` | `false` | Open each completed download in the OS default handler, the same as double-clicking it in a file manager. |

### Idle & Activity Detection

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `idleDetection.setAwayOnIdle` | `boolean` | `false` | Sets user status as away when system goes idle |
| `idleDetection.timeout` | `number` | `300` | Duration in seconds before app considers system as idle |
| `idleDetection.checkInterval.detectIdle` | `number` | `10` | Poll interval in seconds while active, to check if the idle timeout is reached |
| `idleDetection.checkInterval.detectActive` | `number` | `2` | Poll interval in seconds while idle, to check if the system is active again |

On GNOME, the app also reads the session idle time from the compositor (Mutter). This covers sessions where the app runs under XWayland and Electron cannot see any idle time, which would otherwise keep you shown as active and hold back Teams notifications on your phone.

#### Force Idle State (Wayland/Hyprland Workaround)

For systems where Electron's `powerMonitor` doesn't work correctly (e.g., Wayland/Hyprland), you can force the idle state using a state file:

```json
{
  "idleDetection": {
    "forceState": false,
    "stateFile": "/tmp/teams-for-linux-idle-state-$USER"
  }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `idleDetection.forceState` | `boolean` | `false` | Enable state file-based idle state control |
| `idleDetection.stateFile` | `string` | `/tmp/teams-for-linux-idle-state-$USER` | Path to state file (supports `$USER` expansion) |

**Usage:**

When `idleDetection.forceState` is `true`, the app reads the state file to determine idle state:

```bash
# Force idle state
echo inactive > /tmp/teams-for-linux-idle-state-$USER

# Force active state
echo active > /tmp/teams-for-linux-idle-state-$USER

# Remove file to use automatic detection
rm /tmp/teams-for-linux-idle-state-$USER
```

The state file is automatically cleaned up when the app exits.

:::note `idleDetection.setAwayOnIdle` is not needed
`active` and `inactive` in the state file are passed on to Teams whether or not
`idleDetection.setAwayOnIdle` is on. That option matters when the file is absent and the app
detects a locked screen: Teams is told you are idle when it is `true`, and active when it is `false`.
:::

#### Driving the state file automatically (Wayland)

Under Wayland, `powerMonitor` cannot see user input, so nothing populates the state file on its
own. Any idle daemon that can run a command on timeout and on resume will do. On a compositor
implementing `ext-idle-notify-v1` (KWin, sway, Hyprland, and most wlroots compositors), `swayidle`
works well as a user service:

`~/.config/systemd/user/teams-idle-watcher.service`

```ini
[Unit]
Description=Teams for Linux presence idle watcher (swayidle -> state file)
PartOf=graphical-session.target
After=graphical-session.target

[Service]
Type=simple
Environment=STATEFILE=/tmp/teams-for-linux-idle-state-%u
ExecStartPre=/bin/sh -c 'echo active > "$STATEFILE"'
ExecStart=/usr/bin/swayidle -w \
  timeout 300 'echo inactive > "$STATEFILE"' \
  resume 'echo active > "$STATEFILE"' \
  before-sleep 'echo inactive > "$STATEFILE"'
Restart=on-failure
RestartSec=5

[Install]
WantedBy=graphical-session.target
```

Enable it with `systemctl --user enable --now teams-idle-watcher.service`.

Three things are worth knowing before you rely on this:

**The daemon's timeout is the idle delay, not `idleDetection.timeout`.** When the state file says
`inactive` the app reports idle straight away and never consults `powerMonitor`, so
`idleDetection.timeout` has no effect on this path. Set the delay you want in the `timeout` line above.
`idleDetection.timeout` still applies when the state file is absent and detection falls back to
`powerMonitor`.

**The app deletes the state file when it exits.** `swayidle` only writes on a transition, so after
restarting Teams for Linux the file stays missing until the next idle or resume. The
`ExecStartPre` line above re-seeds it, which means restarting the watcher alongside the app
restores a known state.

**A stale `inactive` pins you idle.** If the watcher stops while the file still reads `inactive`,
the app keeps reporting idle indefinitely with nothing to correct it. Removing the file returns
you to automatic detection.

Content other than `active` or `inactive` is logged as a warning and ignored, falling through to
`powerMonitor`.

### Authentication & SSO

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auth.serverWhitelist` | `string` | `"*"` | Set auth-server-whitelist value |
| `auth.customCACertificateFingerprints` | `array` | `[]` | Array of custom CA Certs Fingerprints to allow SSL unrecognized signer or self signed certificate |

#### Basic Authentication

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auth.basic.user` | `string` | `""` | User to use for SSO basic auth |
| `auth.basic.passwordCommand` | `string` | `""` | Command whose first stdout line is the password for SSO basic auth |
| `auth.basic.hosts` | `array` | `[]` | Hostnames (or parent domains) allowed to receive these credentials or the login dialog, for example your ADFS host. Empty answers any HTTPS server that asks |

The credentials answer an HTTP authentication challenge (Basic or NTLM), and any request the Teams page makes can raise one. Set `auth.basic.hosts` to the servers that should receive them, so no other server is answered:

```json
{
  "auth": {
    "basic": {
      "user": "DOMAIN\\user",
      "passwordCommand": "pass show corp/sso",
      "hosts": ["adfs.example.com"]
    }
  }
}
```

A proxy that asks for authentication is always answered, and a server reached over cleartext HTTP never is.

#### Web Login Password Pre-fill

If your organisation expires the Teams session frequently (short-lived tokens, sign-in-frequency policies), you land on the Microsoft/federated **web** login page most launches. Microsoft remembers your account (email) but never the password, so you retype it every time.

Set `auth.webLogin.passwordCommand` to a command that prints your password (first line of stdout); the app pre-fills it into the password field on the login page. It runs in a shell, so use your own password manager — the app itself stores no secret. Set `auth.webLogin.user` to also pre-fill the email/username field when it is blank (useful when the account isn't remembered and you land on the "Enter your email" step).

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auth.webLogin.user` | `string` | `""` | Email/username pre-filled into the account field when it is empty. Empty disables it. |
| `auth.webLogin.passwordCommand` | `string` | `""` | Command whose first stdout line is pre-filled into the web login password field. Empty disables the feature. |
| `auth.webLogin.extraHosts` | `array` | `[]` | Extra host suffixes to treat as login pages, in addition to the built-in Microsoft hosts (`login.microsoftonline.com`, `login.microsoft.com`, `login.live.com`). Add your federated IdP host if sign-in happens off the Microsoft hosts. |
| `auth.webLogin.autoSubmit` | `boolean` | `false` | Automatically advance each step: click Next after the email and Sign in after the password. The password is submitted once per sign-in; if the page asks for it again, the rest is left to you. Off by default so you review and submit yourself. |
| `auth.webLogin.verifyMethod` | `string` | `""` | On the "Verify your identity" (MFA) page, click the option whose label starts with this text, e.g. `Text` for SMS. Empty disables it. Best-effort text match. |
| `auth.webLogin.rememberPassword` | `boolean` | `false` | Keep the password you type in memory until you sign out or the app quits, and fill it in when the same account is asked for it again. Anyone at your unlocked desktop can use the filled-in page. The app never writes it to disk. Not used when `auth.webLogin.passwordCommand` is set. |

```json
{
  "auth": {
    "webLogin": {
      "user": "you@example.org",
      "passwordCommand": "pass show work/teams",
      "autoSubmit": true,
      "verifyMethod": "Text"
    }
  }
}
```

With the example above, the app fills the email and clicks Next, fills the password and clicks Sign in, then on the MFA "Verify your identity" page clicks the **Text** (SMS) option — leaving you only to enter the texted code. Drop `auth.webLogin.autoSubmit`/`auth.webLogin.verifyMethod` if you prefer to click through the steps yourself.

If the password command returns an outdated password, `auth.webLogin.autoSubmit` submits it once and then leaves the page to you, without filling the password in again. Each start of the app is a new sign-in, so update the stored password before restarting: some organisations lock an account after a number of failed sign-ins.

This is separate from **Basic Authentication** above: `auth.basic.passwordCommand` feeds the native HTTP Basic/NTLM dialog, whereas `auth.webLogin.passwordCommand` fills the browser login form. The password is passed only to the login page (never logged or persisted) and only on the configured login hosts. If your sign-in page is a company-branded `login.microsoftonline.com` page (a logo/background on the standard Microsoft page), the defaults already cover it; only add `auth.webLogin.extraHosts` if the password page is served from a different hostname.

#### InTune SSO

InTune SSO uses a nested `auth.intune` configuration:

```json
{
  "auth": {
    "intune": {
      "enabled": false,
      "user": ""
    }
  }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auth.intune.enabled` | `boolean` | `false` | Enable Single-Sign-On using Microsoft InTune |
| `auth.intune.user` | `string` | `""` | User (e-mail) to use for InTune SSO |

**Removed Options (migrate before upgrading):**

| Old Option | New Option | Notes |
|------------|------------|-------|
| `ssoInTuneEnabled` | `auth.intune.enabled` | Renamed + moved |
| `ssoInTuneAuthUser` | `auth.intune.user` | Renamed + moved |

#### Third-Party SSO and CSP

Report-only Content Security Policy headers are automatically stripped for all non-Teams domains. This is necessary because Electron's `contextIsolation: false` setting (required for Teams DOM access) erroneously enforces report-only CSP as blocking, which breaks third-party SSO providers like Symantec VIP. No configuration is needed.

#### Okta FastPass and other local sign-in apps

Okta FastPass talks to the Okta Verify app on your machine over `localhost`. Teams for Linux only grants that to Teams and Microsoft sign-in pages, so an Okta sign-in page shows "Okta FastPass requires network permission". List the sign-in origin to allow it.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auth.allowLoopbackFor` | `array` | `[]` | Exact https origins allowed to reach apps on this machine over localhost. Grants only that permission, never camera, microphone, notifications or opening other apps. No wildcards, paths or plain http. Restart to apply |

```json
{
  "auth": {
    "allowLoopbackFor": ["https://yourorg.okta.com"]
  }
}
```

#### WebAuthn / FIDO2 Security Keys

Hardware security key authentication (YubiKey, SoloKeys, etc.) for Microsoft Entra ID login. On Linux, Electron's Chromium lacks native WebAuthn hardware support, so this module intercepts `navigator.credentials` calls and routes them to `fido2-tools`. On macOS and Windows, Electron handles WebAuthn natively and this feature is not needed.

Requires the `fido2-tools` system package: `sudo apt install fido2-tools` (Debian/Ubuntu) or `sudo dnf install fido2-tools` (Fedora) or `sudo pacman -S libfido2` (Arch). The official deb and rpm packages list it as a recommended dependency, so it is installed automatically unless weak dependencies are disabled.

```json
{
  "auth": {
    "webauthn": {
      "enabled": true
    }
  }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auth.webauthn.enabled` | `boolean` | `false` | Enable FIDO2 hardware security key support for WebAuthn authentication on Linux |
| `auth.webauthn.debug` | `boolean` | `false` | Enable verbose WebAuthn diagnostic logging (useful for beta testers troubleshooting key registration) |
| `auth.webauthn.extraOrigins` | `array` | `[]` | Extra sign-in origins allowed to use hardware keys, in addition to the built-in Microsoft login origins |
| `auth.webauthn.backend` | `string` | `"fido2"` | `fido2` (USB keys through `fido2-tools`) or `browser` (experimental: a Chrome, Edge, Chromium, Brave or Vivaldi window answers, which reaches a passkey on a phone) |
| `auth.webauthn.browserPath` | `string` | `""` | Browser for the `browser` backend: an absolute path or a command on `PATH`; empty = the first of Chrome, Edge, Chromium, Brave, Vivaldi found |

Interception is limited to the Microsoft login origins (`https://login.microsoftonline.com`, `https://login.microsoft.com`, `https://login.live.com`). If your tenant is federated and the key prompt is served by your own identity provider, the ceremony is blocked and the log shows `[WEBAUTHN] Blocked request { reason: 'origin-not-allowed' }`, or, when the identity provider runs in an embedded frame, `[WEBAUTHN] Skipped a subframe outside the login allowlist` and no key prompt at all. The log never names the origin, since it identifies your tenant. To find it, sign in at teams.microsoft.com in a regular browser with its developer tools open, and note the scheme and host of the request that loads the page asking for your key (the address bar shows only the outer page when that step is embedded). Add that origin to `auth.webauthn.extraOrigins` and restart:

```json
{
  "auth": {
    "webauthn": {
      "enabled": true,
      "extraOrigins": ["https://sso.example.com"]
    }
  }
}
```

Entries are exact `https` origins: scheme, host and, where the identity provider is not on 443, its port (`https://sso.example.com:8443`). Wildcards, paths and `http` entries are ignored, so a subdomain of a listed origin is not covered and has to be listed in its own right.

##### Passkey on a phone (experimental)

Electron on Linux cannot show the QR code that lets a phone answer a passkey request, so a tenant that accepts only passkeys or security keys cannot be signed in to with a phone passkey. With `"backend": "browser"`, the request is handed to a real Chrome, Edge, Chromium, Brave or Vivaldi: a small browser window opens with an empty throwaway profile, shows the browser's own passkey dialog and QR code, and closes once the phone has answered. `fido2-tools` is not needed for this backend. Closing the window cancels. Passkeys are not registered this way; add them in a browser, on your account's Security info page.

```json
{
  "auth": {
    "webauthn": {
      "enabled": true,
      "backend": "browser",
      "browserPath": "microsoft-edge-stable"
    }
  }
}
```

Leave `browserPath` empty to use the first browser found. The phone needs Bluetooth on both sides, as in a browser sign-in. Nothing is kept between sign-ins, so each one shows a fresh QR code to scan.

Tested with the AppImage. The deb and rpm packages are not sandboxed either, so they behave the same. It is not expected to work in the Snap or Flatpak: the Snap's strict confinement does not let the app start a browser installed on the host, and the Flatpak would need permission to run commands outside its sandbox, which Flathub rarely grants. See the [module README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/webauthn/README.md#browser-backend-phone-passkeys) for how it works.

#### Certificates

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auth.clientCertificate.path` | `string` | `""` | Custom Client Certs for corporate authentication (certificate must be in pkcs12 format) |
| `auth.clientCertificate.password` | `string` | `""` | Custom Client Certs password for corporate authentication |

#### Smartcard / Client Certificate PIN (Linux)

When a client certificate lives on a smartcard or other PKCS#11 token, NSS needs the token PIN before it can present the certificate. On Linux, Chromium delegates that PIN prompt to the application, so without a handler the certificate is never presented and sign-in fails silently. Enabling this shows a PIN dialog when a token needs unlocking. The feature is Linux only and off by default; macOS and Windows provide native PIN prompts. Changing it requires a restart. See issue #2639.

```json
{
  "auth": {
    "clientCertificate": {
      "pinDialog": {
        "enabled": true
      }
    }
  }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auth.clientCertificate.pinDialog.enabled` | `boolean` | `false` | Show a PIN dialog for smartcard / PKCS#11 client certificates on Linux. No effect on macOS or Windows. |

Configuring the PKCS#11 module itself is your responsibility. A typical OpenSC setup registers the card with the NSS database Chromium uses (paths vary by distro):

```bash
sudo apt install opensc                       # or distro equivalent
modutil -dbdir sql:$HOME/.pki/nssdb -add opensc -libfile /usr/lib/x86_64-linux-gnu/opensc-pkcs11.so
```

The token name and requesting hostname appear in the dialog but are never logged, and the entered PIN is never logged or written to disk.

#### Cookies

Some localStorage tokens get encrypted by a Session cookie 'msal.cache.encryption'. Electron drops this cookie on process exits, so the encrypted tokens can't be decrypted anymore. This forces a fresh login on every start and clears all local settings, like selected camera, microphone, meeting backgrounds or "Keep my current status when I'm active outside of Teams on the web". This sets an expiration date for the cookie to promote it from a session cookie, so it survives restarts.

This is on by default. Microsoft mints the cookie as session-scoped deliberately, so keeping it means the token-decryption key stays on disk for longer than Microsoft intended. If you prefer that tradeoff the other way around, set `enabled` to `false` and sign in again after each restart.

```json
{
  "auth": {
    "keepMsalCacheEncryptionCookie": {
      "enabled": false,
      "days": 400
    }
  }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auth.keepMsalCacheEncryptionCookie.enabled` | `boolean` | `true` | Sets an expiration date for the 'msal.cache.encryption' cookie to keep it after restarts. |
| `auth.keepMsalCacheEncryptionCookie.days` | `number` | `400` | Sets the amount of days the 'msal.cache.encryption' cookie should be kept for. Between 1 and 400. |

### Multi-Account Profile Switcher (Experimental)

> **Status:** Phase 1 shipped. With the flag enabled you get a bottom-left **account switcher pill** (dropdown with every profile + Add/Manage), a **Profiles** menu (Add / Switch / Manage / Remove profiles), `Ctrl+Alt+1…5` shortcuts for pinned profiles (pin via **Manage profiles…**, up to 5; Linux/Windows), `Ctrl+Alt+PageDown` / `Ctrl+Alt+PageUp` to cycle through profiles (Linux/Windows), the [`--profile-id`](multiple-instances.md#open-a-given-profile---profile-id) command-line flag, first-run migration of your existing session into a default "My account" profile, and per-profile session isolation — each profile runs against its own `persist:teams-profile-{uuid}` partition so cookies, tokens, and storage never cross tenants. See [ADR-020](development/adr/020-multi-account-profile-switcher) for the full design and later phases.

Opt-in configuration for the single-window multi-tenant account switcher:

```json
{
  "multiAccount": {
    "enabled": false
  }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `multiAccount.enabled` | `boolean` | `false` | Opt-in flag for the multi-account profile switcher. See [ADR-020](development/adr/020-multi-account-profile-switcher) for the full design. |

**Mutual exclusion with Intune SSO:** If `multiAccount.enabled` is `true` at startup and `auth.intune.enabled` is also `true`, the app logs a warning, appends it to `config.warnings`, and disables multi-account for the session. The Linux D-Bus Microsoft Identity Broker has undocumented behavior around concurrent enrollments for different UPNs on one machine, so Phase 1 treats Intune as single-profile-only. Users who need both can track follow-up discussion on the ADR.

### Network & Proxy

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `network.proxyServer` | `string` | `null` | Proxy server: `address:port` for an HTTP proxy, or `socks5://address:port` for a SOCKS5 proxy (see below) |
| `network.webRTCIPHandlingPolicy` | `string` | `null` | Controls which network interfaces WebRTC uses for ICE candidate gathering. Choices: `default`, `default_public_and_private_interfaces`, `default_public_interface_only`, `disable_non_proxied_udp` |
| `network.disableQuic` | `boolean` | `true` | Append Chromium's `--disable-quic` switch at startup. Defaults to `true` to work around issue [#2518](https://github.com/IsmaelMartinez/teams-for-linux/issues/2518) (concurrent SharePoint downloads abort with `ERR_QUIC_PROTOCOL_ERROR` on the shared QUIC session). Set to `false` to re-enable QUIC if a future Chromium release fixes the underlying transport bug. |

*   `default` - Exposes user's public and local IPs. This is the default behavior. When this policy is used, WebRTC has the right to enumerate all interfaces and bind them to discover public interfaces.

*   `default_public_interface_only` - Exposes user's public IP, but does not expose user's local IP. When this policy is used, WebRTC should only use the default route used by http. This doesn't expose any local addresses.

*   `default_public_and_private_interfaces` - Exposes user's public and local IPs. When this policy is used, WebRTC should only use the default route used by http. This also exposes the associated default private address. Default route is the route chosen by the OS on a multi-homed endpoint.

*   `disable_non_proxied_udp` - Does not expose public or local IPs. When this policy is used, WebRTC should only use TCP to contact peers or servers unless the proxy server supports UDP.

:::note
**`network.webRTCIPHandlingPolicy`** is useful on systems with multiple network interfaces (e.g. WiFi for internet and a secondary Ethernet adapter with no internet gateway). Without this option, WebRTC advertises all interfaces as ICE candidates, which can cause asymmetric STUN routing and drop calls to **OnHold**. Setting it to `default_public_interface_only` restricts ICE gathering to the interface holding the default route only.
:::

```json
"network": {
	"webRTCIPHandlingPolicy": "default_public_interface_only"
}
```

To use a SOCKS5 proxy, put the scheme in front of the address. Without a scheme, the address is used as an HTTP proxy.

```json
"network": {
	"proxyServer": "socks5://127.0.0.1:1080"
}
```

:::note
With a SOCKS5 proxy, host names are resolved by the proxy. A username and password in the address are not supported. SOCKS5 only carries TCP here, so call audio and video sent over UDP can bypass the proxy; see `disable_non_proxied_udp` above.
:::

### Screen Sharing

Screen sharing settings are organized under the `screenSharing` configuration object:

```json
{
  "screenSharing": {
    "thumbnail": {
      "enabled": true,
      "alwaysOnTop": true
    },
    "resolution": {
      "enabled": false,
      "mode": "remove",
      "width": 3440,
      "height": 1440
    },
    "lockInhibitionMethod": "Electron"
  }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `screenSharing.thumbnail.enabled` | `boolean` | `true` | Automatically show thumbnail window when screen sharing |
| `screenSharing.thumbnail.alwaysOnTop` | `boolean` | `true` | Keep thumbnail window always on top |
| `screenSharing.resolution.enabled` | `boolean` | `false` | Enable screen sharing resolution control |
| `screenSharing.resolution.mode` | `string` | `"remove"` | `remove` removes Teams' resolution constraints so capture can use the source's native resolution. `override` requests the configured width and height as a ceiling. |
| `screenSharing.resolution.width` | `number` | - | Target width used with `override` |
| `screenSharing.resolution.height` | `number` | - | Target height used with `override` |
| `screenSharing.lockInhibitionMethod` | `string` | `"Electron"` | Screen lock inhibition method. Choices: `Electron`, `WakeLockSentinel` |

Screen sharing resolution control is disabled by default. When `enabled` is `false`, the app leaves Teams' resolution constraints unchanged, including constraints applied later during the sharing session. With `mode: "remove"`, the app removes Teams' screen-share resolution limits, allowing the compositor/capture backend to use the native resolution of the selected screen or window. With `mode: "override"`, set `width` and `height` to request a maximum sharing resolution, which can reduce CPU, bandwidth, and encoder load on high-resolution displays. Both enabled modes also protect the active share from later Teams `applyConstraints()` changes.

For example, to cap a 3440x1440 display at 2560x1080:

```json
{
  "screenSharing": {
    "resolution": {
      "enabled": true,
      "mode": "override",
      "width": 2560,
      "height": 1080
    }
  }
}
```

To request removal of Teams' resolution constraints (native resolution) instead:

```json
{
  "screenSharing": {
    "resolution": {
      "enabled": true,
      "mode": "remove"
    }
  }
}
```

**Removed Options (migrate before upgrading):**

| Old Option | New Option | Notes |
|------------|------------|-------|
| `screenSharingThumbnail` | `screenSharing.thumbnail` | Moved to nested structure |
| `screenLockInhibitionMethod` | `screenSharing.lockInhibitionMethod` | Moved to nested structure |

### Media Settings

Media settings are organized under the `media` configuration object with subgroups for microphone, camera, and video settings.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `media.microphone.disableAutogain` | `boolean` | `false` | Disable microphone auto gain control - prevents Teams from automatically adjusting microphone volume levels. Useful for professional audio setups or when manual gain control is preferred |
| `media.microphone.speakingIndicator` | `boolean` | `false` | Enable visual overlay showing microphone state during calls (speaking/silent/muted). When enabled, also provides WebRTC-based call state detection. Note: when `mqtt.enabled` is true, the WebRTC call detection activates automatically even without this option, ensuring reliable `in-call` topic publishing |
| `media.microphone.ignoreSystemMute` | `boolean` | `false` | Stop Teams' mute button from following the operating system microphone mute on Linux. Chromium polls the OS capture source and reports its mute to the page as a `MediaStreamTrack` mute event, which Teams mirrors onto its own button. Enable this to keep the Teams button where you left it and rely solely on your system/hotkey mute, which still cuts the transmitted audio. Only the local capture track is affected; remote participants' mute state stays visible |
| `media.microphone.overrideConstraints.enabled` | `boolean` | `false` | Enable overriding the microphone audio constraints Teams requests via `getUserMedia`. Lets users disable WebRTC APM processing (echo cancellation, noise suppression, auto gain control) or pin `channelCount` / `sampleRate` at the Chromium/WebRTC layer — the Linux equivalent of "High fidelity music mode" (Windows-only in the official Teams client). Only the keys you set are overridden; omitted keys are left untouched. |
| `media.microphone.overrideConstraints.echoCancellation` | `boolean` | - | When set, overrides `getUserMedia`'s `echoCancellation` constraint. Omit to leave it untouched. |
| `media.microphone.overrideConstraints.noiseSuppression` | `boolean` | - | When set, overrides `getUserMedia`'s `noiseSuppression` constraint. Omit to leave it untouched. |
| `media.microphone.overrideConstraints.autoGainControl` | `boolean` | - | When set, overrides `getUserMedia`'s `autoGainControl` constraint. (Same surface as `disableAutogain`; this key takes precedence when both are set.) Omit to leave it untouched. |
| `media.microphone.overrideConstraints.channelCount` | `number` | - | When set, pins the microphone channel count (typically `1` or `2`). Omit to leave it untouched. Browsers may silently downgrade if the device does not support the requested count. |
| `media.microphone.overrideConstraints.sampleRate` | `number` | - | When set, pins the microphone sample rate in Hz (e.g., `48000`). Omit to leave it untouched. Browsers may silently downgrade if the device does not support the requested rate. |
| `media.camera.resolution.enabled` | `boolean` | `false` | Enable camera resolution control |
| `media.camera.resolution.mode` | `string` | `"remove"` | Resolution mode: `"remove"` removes Teams' constraints allowing native camera resolution, `"override"` sets specific width/height |
| `media.camera.resolution.width` | `number` | - | Target width when mode is `"override"` |
| `media.camera.resolution.height` | `number` | - | Target height when mode is `"override"` |
| `media.camera.autoAdjustAspectRatio.enabled` | `boolean` | `false` | Fixes camera video stretching when moving Teams between monitors with different orientations by reapplying proper aspect ratio constraints |
| `media.video.menuEnabled` | `boolean` | `false` | Enable menu entry for controlling video elements (PiP mode, video controls) |
| `media.preventDeviceSwitching` | `boolean` | `false` | Prevent Teams from switching audio and video devices automatically, by blocking the browser's device change notifications |
| `media.documentPictureInPicture` | `boolean` | `true` | Let the Teams web Call Monitor ([MC1462921](https://mc.merill.net/message/MC1462921)) show its floating call controls in an always-on-top window. Teams can open or resize it to at most 800×600; you can resize or maximize it freely, and it reopens at the size you last chose until the app restarts. Electron's own Document Picture-in-Picture window closes as soon as it opens, so this replaces the API with a popup the app allows. A round button in the window's bottom-right corner closes it and takes you back to the call in the main window. Set to `false` to fall back to Electron's native API, which leaves the Call Monitor broken. Wayland compositors may not keep the window on top |
| `media.meetingPopout.sharedContent` | `boolean` | `false` | Show Teams' own "Pop out" button, which the web app hides. It opens the content someone shares in a meeting in a window of its own and leaves the meeting window to the people. In a narrow window, Teams moves the button into the "More" menu. The window stays open when the main window switches to a chat; F11 makes it fullscreen. Relies on undocumented parts of Teams: when they change, the feature switches itself off and the content stays in the meeting ([troubleshooting](troubleshooting.md#issue-pop-out-button-for-shared-content-is-missing)) |
| `media.audioDeviceRecovery.enabled` | `boolean` | `false` | Linux only. Keeps audio working when devices appear or disappear while Teams is running, which Bluetooth headsets do every time PipeWire/PulseAudio switch them between the music (A2DP) and call (HFP) profiles. Checks the device list during calls and while the window has focus, and notifies Teams of changes (Chromium never does this on Linux for Bluetooth devices), waits a moment for a selected microphone or speaker that is missing mid-switch, and uses the system default if it does not come back. The poller is skipped when `media.preventDeviceSwitching` is on |

**Example Media Configuration:**
```json
{
  "media": {
    "microphone": { "disableAutogain": false },
    "camera": {
      "resolution": { "enabled": false, "mode": "remove" },
      "autoAdjustAspectRatio": { "enabled": false }
    },
    "video": { "menuEnabled": false }
  }
}
```

**Removed Options (migrate before upgrading):**

| Old Option | New Option | Notes |
|------------|------------|-------|
| `disableAutogain` | `media.microphone.disableAutogain` | Moved to nested structure |
| `videoMenu` | `media.video.menuEnabled` | Renamed + moved to nested structure |

> [!NOTE]
> **Camera resolution overrides:** Using camera resolution override mode can cause laggy or stuttering camera video, resolution drops, or blocking on some systems. If you experience this, try disabling auto brightness adjustment (in your teams camera settings) to reduce or fix the issue. Adjusting GPU-related options (for example `performance.disableGpu` under [Performance & Hardware](#performance--hardware) or [Electron CLI Flags](#electron-cli-flags)) also helps if you would like to retain auto brightness.


### Virtual Backgrounds

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `customBackground.enabled` | `boolean` | `false` | Enable custom background feature |
| `customBackground.serviceBaseUrl` | `string` | `"http://localhost"` | Base URL of the server which provides custom background images |
| `customBackground.configFetchInterval` | `number` | `0` | No longer has any effect, `config.json` is not downloaded any more |

### Custom Stickers

A floating sticker panel that lists image files from a local folder and pastes the selected one into the focused chat compose box. Off by default. See [`app/customStickers/README.md`](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/customStickers/README.md) for details.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `customStickers.enabled` | `boolean` | `false` | Master flag for the custom stickers feature |
| `customStickers.folder` | `string` | `""` | Absolute path to the sticker folder. Empty string uses `<userData>/stickers/`, which is created on first run if missing |
| `customStickers.formats` | `array` | `["png", "jpg", "jpeg", "gif", "webp"]` | File extensions the scanner accepts (lowercase, no leading dot). The scanner reads the configured folder plus one level of subdirectories, so stickers organised under `<folder>/<group>/` are visible. |
| `customStickers.urlImport.enabled` | `boolean` | `true` | Allow importing stickers from HTTPS URLs via the panel header input or by dropping a URL on the panel |
| `customStickers.urlImport.allowedContentTypes` | `array` | `["image/png", "image/jpeg", "image/gif", "image/webp"]` | Response content-types the wrapper will accept and save when importing from a URL |
| `customStickers.urlImport.maxBytes` | `number` | `5242880` | Per-file size cap (in bytes) for URL imports. Responses larger than this are rejected |

### Chat Interaction

Behaviour of the chat itself, on top of what the Teams web app does. These options are experimental and unsupported: they rely on Teams' page markup and can stop working whenever Teams changes it.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `chat.replyOnDoubleClick` | `boolean` | `false` | Reply to a chat message by double-clicking the empty space beside it. Works in one-to-one and group chats, not in channels, and compact message density leaves little space to click. Double clicks on the message text itself still select a word, as they do without this option. Off by default. |

### URL & Protocol Handling

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `urlHandling.defaultHandler` | `string` | `""` | Default application to open HTTP URLs |
| `urlHandling.meetupJoinRegEx` | `string` | `^https://teams\\.(?:microsoft\\.com\|live\\.com\|cloud\\.microsoft)/(v2/\\?meetingjoin=\|meet/\|l/(?:app\|call\|channel\|chat\|entity\|file\|meet(?:ing\|up-join)\|message\|task\|team)/)` | Regex for Teams meetup-join and related links |
| `msTeamsProtocols` | `object` | `{ v1: "^msteams:/(?:meet/\|l/(?:app\|call\|channel\|chat\|entity\|file\|meet(?:ing\|up-join)\|message\|task\|team)/)", v2: "^msteams://teams\\.(?:microsoft\\.com\|live\\.com\|cloud\\.microsoft)/(?:meet/\|l/(?:app\|call\|channel\|chat\|entity\|file\|meet(?:ing\|up-join)\|message\|task\|team)/)" }` | Regular expressions for Microsoft Teams protocol links (v1 = legacy `msteams:` scheme, v2 = host-based `msteams://` scheme) |
| `urlHandling.openMeetupJoinInApp` | `boolean` | `true` | Open `urlHandling.meetupJoinRegEx` URLs in the app instead of default browser |
| `urlHandling.registerProtocols` | `boolean` | `true` | Register the app for `msteams:` and `web+msteams:` links at startup, which also makes it the default handler. Set to `false` to not register it at all, for example when [another instance should open the links](multiple-instances.md#choosing-which-instance-opens-teams-links). Links handed to the app still open |
| `urlHandling.navigationLock.enabled` | `boolean` | `false` | Block the Teams window and each profile view from navigating or being redirected to a site outside the trusted ones (Teams, the Microsoft sign-in hosts, your configured and profile URLs, `urlHandling.navigationLock.extraOrigins`, `auth.webauthn.extraOrigins` and the `auth.webLogin.extraHosts` hosts). A dialog names each blocked site. While off, the first navigation to each such site is only noted in the log |
| `urlHandling.navigationLock.extraOrigins` | `array` | `[]` | Extra sign-in origins the navigation lock lets the window reach, such as a federated identity provider. Exact https origins (`https://sso.example.com`); wildcards, paths and http entries are ignored. The Teams window uses it while the lock is on; `urlHandling.inAppHosts` windows and app tabs always do |
| `urlHandling.inAppHosts` | `array` | `[]` | Hostnames whose popups open as in-app windows sharing the session instead of in the default browser: popups to these hosts, and `about:blank` popups their pages open. For another web app loaded through `app.url`, see [Outlook on the web](#outlook-on-the-web) |

The navigation lock keeps the privileged Teams preload from running on a page you did not choose. If a sign-in site is blocked, the dialog shows its origin: add it to `urlHandling.navigationLock.extraOrigins` in `config.json` and restart.

#### Outlook on the web

The app can run Outlook on the web as a separate instance, with its own data directory, window class and FIDO2 sign-in:

```json
{
  "app": {
    "title": "Outlook",
    "url": "https://outlook.office.com/mail/",
    "partition": "persist:outlook"
  },
  "window": { "class": "outlook-for-linux" },
  "auth": { "webauthn": { "enabled": true } },
  "urlHandling": {
    "inAppHosts": ["outlook.office.com", "outlook.cloud.microsoft"]
  }
}
```

Start it with `--user-data-dir=$HOME/.config/outlook-for-linux` so it keeps its own `config.json` beside your Teams one. Without `urlHandling.inAppHosts`, Outlook's pop-outs (open in new window) are denied or sent to the default browser, which has no session.

Pop-out compose does not work from the main window when Outlook is `app.url`, and is denied: the main window is unsandboxed and its popups are sandboxed, so the popup would lose its link back to Outlook and open blank. Write the message in the main window instead, or pop it out from an Outlook window or tab opened through `urlHandling.inAppHosts`, where it works.

A listed window, and any popup it opens, stays on the listed hosts and the sites Teams itself may reach. A navigation anywhere else is blocked and the dialog names the site; add a sign-in site to `urlHandling.navigationLock.extraOrigins`.

An unsent draft in a pop-out closes without a prompt when you quit the app, or when you close the tab or window the pop-out came from. Outlook on the web saves the draft as you write, so it is normally in Drafts, but the latest changes can be lost. Send or save it first.

#### In-app tabs

With `appTabs.enabled`, links to the hosts in `urlHandling.inAppHosts`, such as the apps in the Teams app launcher, open as tabs in a bar at the top of the main window instead of as separate windows. Tabs share the Teams sign-in. Hosts match exactly, so list each one you use, including your SharePoint tenant's:

```json
{
  "urlHandling": {
    "inAppHosts": [
      "outlook.office.com",
      "outlook.cloud.microsoft",
      "m365.cloud.microsoft",
      "contoso.sharepoint.com",
      "contoso-my.sharepoint.com"
    ]
  },
  "appTabs": { "enabled": true }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `appTabs.enabled` | `boolean` | `false` | Open links to `urlHandling.inAppHosts` as tabs in the main window instead of separate windows. Does nothing while the list is empty, or while `multiAccount.enabled` is set. With `secondaryWindow.enabled`, links from the secondary window still open as windows. See [ADR-038](development/adr/038-in-app-tabs-for-listed-hosts) |

**If a link opens in your browser instead of a tab,** its site is not on the list. Add the site name from the browser's address bar, the part between `https://` and the next `/` (for example `contoso.sharepoint.com`), to `urlHandling.inAppHosts`, and restart the app.

### Keyboard Shortcuts

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `shortcuts.global` | `array` | `[]` | Global keyboard shortcuts that work system-wide (opt-in, disabled by default). See [Global Shortcuts](#global-shortcuts) |
| `shortcuts.disableWhileFocused` | `array` | `[]` | Array of global shortcuts to disable while app is in focus |

### D-Bus Integration

The optional Linux session-bus interface exposes Teams controls and observed presence, call, and media state. Changes require an application restart.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `dbusControl.enabled` | `boolean` | `false` | Enable the local D-Bus interface |
| `dbusControl.busName` | `string` | `""` | Service name for this instance. Empty uses the Flatpak app ID or `com.github.IsmaelMartinez.teams_for_linux`. Invalid names disable the service. |
| `dbusControl.callParticipants` | `boolean` | `false` | Also publish the names of remote call participants and who is speaking (`CallParticipantsChanged`). Names are visible to every process on your session bus. Experimental: it reads Teams call markup, which can change without notice |
| `dbusControl.calendarExport.enabled` | `boolean` | `false` | Let the [`GetCalendar` method](development/dbus-control.md#calendar-events) return your calendar events. Off by default, because every process on your session bus can then read your calendar; also needs `dbusControl.enabled` and `graphApi.enabled` |

For separately launched profiles, set a different `busName` in each profile's `config.json`, such as `com.github.IsmaelMartinez.teams_for_linux.Work` and `com.github.IsmaelMartinez.teams_for_linux.Personal`. The object path and interface remain the same. See the [D-Bus control guide](development/dbus-control.md) for examples, name requirements, and sandbox limitations.

### MQTT Integration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `mqtt.enabled` | `boolean` | `false` | Enable/disable MQTT integration (status publishing and command reception) |
| `mqtt.brokerUrl` | `string` | `""` | MQTT broker URL (e.g., `mqtt://192.168.1.100:1883` or `mqtts://broker:8883` for TLS) |
| `mqtt.username` | `string` | `""` | MQTT username for authentication (optional) |
| `mqtt.password` | `string` | `""` | MQTT password for authentication (optional) |
| `mqtt.clientId` | `string` | `"teams-for-linux"` | Unique MQTT client identifier |
| `mqtt.topicPrefix` | `string` | `"teams"` | Topic prefix for all MQTT messages |
| `mqtt.statusTopic` | `string` | `"status"` | Topic name for status messages (outbound, combined with topicPrefix) |
| `mqtt.commandTopic` | `string` | `""` | Topic name for receiving commands (inbound). Leave empty to disable (status-only mode). Set to `"command"` to enable bidirectional mode. |
| `mqtt.statusCheckInterval` | `number` | `10000` | Polling interval in milliseconds for status detection fallback |
| `mqtt.homeAssistant.enabled` | `boolean` | `false` | Enable Home Assistant MQTT auto-discovery (publishes discovery configs so HA creates entities automatically) |
| `mqtt.homeAssistant.discoveryPrefix` | `string` | `"homeassistant"` | MQTT discovery topic prefix used by Home Assistant |
| `mqtt.homeAssistant.deviceName` | `string` | `"Teams for Linux"` | Device name shown in Home Assistant |
| `mqtt.mediaTopics` | `object` | see the [MQTT guide](mqtt-integration.md#media-topics) | Custom subtopic names for the call, camera, microphone and screen-sharing topics |
| `mqtt.incomingCallCaller.enabled` | `boolean` | `false` | Publish the ringing call's caller (name, number, call queue) to the incoming-call/caller topic, and carry it in the D-Bus caller signal. Off by default because it sends callers' personal details to the broker and the session bus |
| `mqtt.calendarExport.enabled` | `boolean` | `false` | Let the `get-calendar` command publish your calendar events to the broker. Off by default, so `get-calendar` commands are refused until you set it to `true`; also needs `graphApi.enabled` and a command topic |
| `mqtt.meetingStartDetection.enabled` | `boolean` | `false` | Detect a scheduled meeting starting and publish it as a pulse to the meeting-started topic and the D-Bus meeting-started signal (experimental) |
| `mqtt.meetingStartDetection.patterns` | `array` | `["meeting started", "started the meeting"]` | Case-insensitive regular expressions for the DOM fallback; the defaults only cover English Teams |
| `mqtt.meetingStartDetection.resetSeconds` | `number` | `10` | Seconds after which the meeting-started topic resets to false if you never join; joining resets it at once |

**Example MQTT Configuration:**
```json
{
  "mqtt": {
    "enabled": true,
    "brokerUrl": "mqtt://192.168.1.100:1883",
    "username": "teams-user",
    "password": "secret",
    "clientId": "teams-for-linux",
    "topicPrefix": "teams",
    "statusTopic": "status",
    "commandTopic": "command",
    "statusCheckInterval": 10000,
    "homeAssistant": {
      "enabled": true,
      "discoveryPrefix": "homeassistant",
      "deviceName": "Teams for Linux"
    }
  }
}
```

**Published topics:** the generated [automation contract reference](automation-contract-generated.md#topics) lists every topic MQTT publishes, with its payload, retained flag and the option that gates it, and [MQTT Integration](mqtt-integration.md#published-topics) explains them.

> [!NOTE]
> By default, MQTT operates in **status-only mode** (publishes status to `\{topicPrefix\}/\{statusTopic\}` but doesn't receive commands). To enable **bidirectional mode**, set `commandTopic` to a topic name like `"command"`. Commands will then be received on `\{topicPrefix\}/\{commandTopic\}`. See the **[MQTT Integration Guide](mqtt-integration.md)** for complete documentation, command examples, home automation, and troubleshooting.

### Microsoft Graph API

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `graphApi.enabled` | `boolean` | `false` | Enable the Microsoft Graph API integration, used by Quick Chat, by the MQTT `get-calendar` command (once `mqtt.calendarExport.enabled` is on) and by the D-Bus `GetCalendar` method (once `dbusControl.calendarExport.enabled` is on) |

```json title="Example Configuration"
{
  "graphApi": {
    "enabled": true
  }
}
```

> [!NOTE]
> This feature uses Teams' existing authentication to access Microsoft Graph API endpoints. No additional login required. Currently supports reading user profile, calendar events, and mail messages.

### Quick Chat

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `quickChat.enabled` | `boolean` | `false` | Enable Quick Chat feature for quick contact search and chat access |
| `quickChat.shortcut` | `string` | none | Keyboard shortcut to toggle the Quick Chat modal (e.g., `"CommandOrControl+Alt+Q"`) |

```json title="Example Configuration"
{
  "quickChat": {
    "enabled": true,
    "shortcut": "CommandOrControl+Alt+Q"
  },
  "graphApi": {
    "enabled": true
  }
}
```

> [!NOTE]
> Quick Chat requires Graph API to be enabled (`graphApi.enabled: true`) for contact search and inline messaging. The modal allows you to search for contacts, click to compose a message, and send it directly without leaving your current context. The keyboard shortcut uses Electron accelerator format. No shortcut is registered by default; you must provide one explicitly.

### Secondary Window

A second Teams window on the same account, so a call can stay in one window while you chat in the other. Off by default.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `secondaryWindow.enabled` | `boolean` | `false` | Add a "Secondary Window" menu entry. Meeting links that Teams opens as a new window also go there |
| `secondaryWindow.openOnCall` | `boolean` | `false` | Also open the secondary window when a call connects in the main window |
| `secondaryWindow.shortcut` | `string` | none | Keyboard shortcut that opens or focuses it from the main window (e.g., `"CommandOrControl+Shift+N"`). Needs the window menu, so it does nothing with `window.menubar: "hidden"` |

> [!NOTE]
> With `tray.enabled: false` the menus are not built, so there is no menu entry and no shortcut. `openOnCall` and meeting links still open the window.

```json title="Example Configuration"
{
  "secondaryWindow": {
    "enabled": true,
    "openOnCall": true
  }
}
```

> [!NOTE]
> A running call cannot move between windows: it stays where you joined it. Teams handles a meeting link clicked in a chat itself, so it joins in the window you click it in; to have the call in the secondary window, open that window first and join from there. The Join button inside Teams joins in the window you press it in. Notifications, the tray icon and incoming-call alerts come from the main window only. While the secondary window is open, Teams runs twice and uses roughly twice the memory. Not available together with `multiAccount.enabled`.

### Performance & Hardware

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `performance.disableGpu` | `boolean` | `false` | Disable GPU and hardware acceleration |
| `performance.electronCLIFlags` | `array` | `[]` | Electron CLI flags |

### Wayland

Wayland display server settings are organized under the `wayland` configuration object:

```json
{
  "wayland": {
    "xwaylandOptimizations": false
  }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `wayland.xwaylandOptimizations` | `boolean` | `false` | Enable XWayland-specific optimizations: keeps GPU enabled and skips fake media UI flag under XWayland. May fix camera issues but can break screen sharing on some systems |

### Cache & Storage

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `cacheManagement` | `object` | `{ enabled: false, maxCacheSizeMB: 600, cacheCheckIntervalMs: 3600000 }` | Cache management configuration |
| `storage.clearData` | `boolean` \| `object` | `null` | Clear storage data on start. `true` clears everything; an object is passed through as Electron [`ClearStorageDataOptions`](https://www.electronjs.org/docs/latest/api/session#sesclearstoragedataoptions), for example `{"storages": ["cookies"]}` |

> [!NOTE]
> See [Cache Management](#cache-management) for detailed configuration and usage examples.

### Development & Debug

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `development.webDebug` | `boolean` | `false` | Enable debug at start |
| `logConfig` | `object` | `{ transports: { console: { level: "info" }, file: { level: false }, ipc: { level: false } } }` | Electron-log configuration |
| `development.watchConfigFile` | `boolean` | `false` | Watch for changes in config file and reload the app |

### Advanced Platform Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `platform.chromeUserAgent` | `string` | `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/<version> Safari/537.36` | Google Chrome User Agent |
| `platform.emulateWindowsChromium` | `boolean` | `false` | Use windows platform information in chromium (helpful if MFA app doesn't support Linux) |
| `platform.spellCheckerLanguages` | `array` | `[]` | Array of languages to use with Electron's spell checker |
| `platform.disableTimestampOnCopy` | `boolean` | `false` | Controls whether timestamps are included when copying messages |
| `platform.disableUrlPreviews` | `boolean` | `false` | Keep pasted links as plain URLs: blocks the Teams URL preview lookup that replaces them with the page title and adds a preview card |

:::note Wayland GPU Handling
When running under Wayland, GPU acceleration is **automatically disabled by default** to prevent blank window issues. To enable GPU acceleration on Wayland, you can explicitly override this behavior using either:

**Configuration file** (`config.json`):
```json
{
  "performance": {
    "disableGpu": false
  }
}
```

**Command-line argument**:
```bash
teams-for-linux --performance.disableGpu=false
```

If you don't set this option at all (via config file or CLI), GPU will be disabled automatically on Wayland. This smart default ensures the app works out of the box while allowing power users to optimize performance.
:::

:::note XWayland Optimizations
When running under XWayland (Wayland session with `--ozone-platform=x11`; from the first release that includes [ADR-034](development/adr/034-native-wayland-default.md) the flag must be passed explicitly, since the deb, rpm and AppImage no longer ship it; earlier releases ship it), the app treats it the same as native Wayland by default. If you experience **camera issues** under XWayland (e.g., camera crash on second launch), you can enable XWayland-specific optimizations:

```json
{
  "wayland": {
    "xwaylandOptimizations": true
  }
}
```

When enabled, this flag:
- Keeps GPU acceleration enabled under XWayland (instead of auto-disabling)
- Skips the `--use-fake-ui-for-media-stream` Chromium flag under XWayland

> **Warning:** Enabling this may break screen sharing on XWayland for some systems. Only enable it if you are experiencing camera problems.

**Related issues:** [#2169](https://github.com/IsmaelMartinez/teams-for-linux/issues/2169), [#2217](https://github.com/IsmaelMartinez/teams-for-linux/issues/2217)
:::

## Usage Examples & Guides

### Basic Setup Examples

#### Minimal Configuration
```json
{
  "window": {
    "closeOnCross": true
  }
}
```

#### Dark Theme with Notifications Disabled
```json
{
  "appearance": {
    "cssName": "compactDark",
    "followSystemTheme": true
  },
  "notifications": {
    "enabled": false
  }
}
```

#### Enterprise Setup
```json
{
  "auth": {
    "intune": {
      "enabled": true,
      "user": "user@company.com"
    },
    "clientCertificate": {
      "path": "/path/to/cert.p12",
      "password": "password"
    }
  },
  "network": {
    "proxyServer": "proxy.company.com:8080"
  }
}
```

#### Professional Audio Setup
```json
{
  "media": {
    "microphone": {
      "disableAutogain": true
    }
  }
}
```

> [!NOTE]
> The `media.microphone.disableAutogain` option prevents Teams from automatically adjusting your microphone volume. This is particularly useful for users with professional audio equipment, external mixers, or specific hardware configurations where manual gain control is preferred.

#### Video Menu Setup
```json
{
  "media": {
    "video": {
      "menuEnabled": true
    }
  }
}
```

> [!NOTE]
> The `media.video.menuEnabled` option enables a Video menu entry for controlling video elements such as Picture-in-Picture mode for shared screens and toggling video controls.

#### Custom Notifications Setup
```json
{
  "notifications": {
    "method": "custom"
  },
  "customNotification": {
    "toastDuration": 5000
  }
}
```

A larger, Teams-purple toast in the top-right corner:

```json
{
  "notifications": {
    "method": "custom"
  },
  "customNotification": {
    "width": 440,
    "height": 150,
    "position": "topRight",
    "margin": 12,
    "backgroundColor": "#5B5FC7",
    "hoverBackgroundColor": "#4F52B2",
    "textColor": "#F1F1FF",
    "titleFontSize": 16,
    "bodyFontSize": 15
  }
}
```

> [!NOTE]
> The `custom` notification method displays in-app toast notifications instead of OS-level notifications. This is useful when:
> - Your notification daemon is unreliable or not running
> - You experience application freezes with web/electron notifications
> - OS notifications don't work consistently on your desktop environment
>
> **Configuration options** (set only the ones you want to change; the rest keep their defaults):
> - `toastDuration`: Time in milliseconds before toast auto-dismisses (default: 5000ms)
> - `width` / `height`: Toast size in pixels (default: 360 × 110; limits 200–1000 × 80–600). A taller toast shows more lines of the message.
> - `position`: Screen corner, one of `bottomRight` (default), `topRight`, `bottomLeft`, `topLeft`
> - `margin`: Gap in pixels from the screen edges (default: 0). Raise it if the toast covers a panel or dock, which can happen on multi-monitor setups where the reported work area includes the panel. The toast is always kept inside the screen's work area: a margin larger than the space left only moves it as far as the opposite edge.
> - `backgroundColor`, `hoverBackgroundColor`, `titleColor`, `textColor`: Any CSS colour (defaults: `#2D2D2D`, `#3A3A3A`, `#FFFFFF`, `#D1D1D1`). Invalid values are ignored.
> - `titleFontSize` / `bodyFontSize`: Font sizes in pixels (defaults: 14 and 13)
>
> Clicking a toast focuses the main Teams window.

### System-wide Configuration

Teams for Linux supports system-wide configuration files for enterprise and multi-user environments.

#### Configuration Precedence
1. **System-wide config**: `/etc/teams-for-linux/config.json`
2. **User config**: User's config directory (e.g., `~/.config/teams-for-linux/config.json`)
3. **Default values**: Built-in application defaults

> [!NOTE]
> User configurations take precedence over system-wide configurations. This allows administrators to set organization-wide defaults while still allowing individual users to customize their settings.
>
> The files merge per setting: a user file that sets one field inside an object option such as `mqtt` or `network` keeps every other field from the system file and the built-in defaults. Lists such as `performance.electronCLIFlags` are replaced, not combined.

#### Example System-wide Config

Create `/etc/teams-for-linux/config.json` to set organization-wide defaults:

```json
{
  "window": {
    "closeOnCross": false
  },
  "notifications": {
    "enabled": true
  },
  "screenSharing": {
    "thumbnail": {
      "enabled": true
    }
  },
  "appearance": {
    "cssName": "compactDark"
  },
  "auth": {
    "intune": {
      "enabled": true
    }
  },
  "network": {
    "proxyServer": "proxy.company.com:8080"
  }
}
```

**Related GitHub Issues:** [Issue #1773](https://github.com/IsmaelMartinez/teams-for-linux/issues/1773)

### Electron CLI Flags

The configuration file can include Electron CLI flags that will be added when the application starts.

```json
{
  "performance": {
    "electronCLIFlags": [
      "disable-software-rasterizer"
    ]
  }
}
```

> [!NOTE]
> For options that require a value, provide them as an array where the first element is the flag and the second is its value. If no value is needed, you can use a simple string.

> [!WARNING]
> The `ozone-platform` flag **cannot** be set via `performance.electronCLIFlags` because it must be applied before the Electron process starts (before any JavaScript executes). From the first release that includes [ADR-034](development/adr/034-native-wayland-default.md), the deb, rpm and AppImage ship no `--ozone-platform` flag and Chromium picks the backend per session (earlier releases force X11); the snap still ships `--ozone-platform=x11`. To force a backend, pass `--ozone-platform=x11` or `--ozone-platform=wayland` as a command-line argument when launching the app, or edit the `Exec=` line in your `.desktop` file. See [Troubleshooting: Wayland / Display Issues](troubleshooting.md#wayland--display-issues) for details.

#### Custom Feature Flags (enable-features / disable-features)

Teams for Linux automatically sets Chromium feature flags for optimal functionality. These defaults are applied only if you don't provide your own flags.

**Default Settings:**
- `--disable-features=HardwareMediaKeyHandling` - Prevents conflicts with Teams media controls. On Linux the default is `--disable-features=HardwareMediaKeyHandling,UsePortalAccentColor`, which also stops Electron from applying the XDG portal accent color (that can select a sandbox light GTK theme instead of the host theme).

**Using Custom Feature Flags:**

If you need custom feature flags, provide them when launching the app. The application respects your flags and will not override them. A `--disable-features` list you pass replaces the default entirely.

```bash
# Example: Adding your own features on Wayland
teams-for-linux --enable-features=MyCustomFeature

# Example: Disabling features
teams-for-linux --disable-features=HardwareMediaKeyHandling,UnwantedFeature

# Linux: your list replaces the default, so keep both required tokens
teams-for-linux --disable-features=HardwareMediaKeyHandling,UsePortalAccentColor,UnwantedFeature
```

> [!WARNING]
> A custom `--disable-features` list needs the following entries.
> - **Always include:** `HardwareMediaKeyHandling` in `--disable-features`
> - **On Linux:** Also include `UsePortalAccentColor` in `--disable-features`
>
> Missing required features will trigger a warning but won't prevent the app from starting.

**Complete example with custom and required features:**

```bash
# Wayland users with custom needs
teams-for-linux --enable-features=MyFeature \
                --disable-features=HardwareMediaKeyHandling,UsePortalAccentColor,OtherFeature
```

### Incoming Call Command

To use the incoming call command feature, a command or executable needs to be configured.

```json
{
  "incomingCalls": {
    "command": "/home/user/incomingCallScript.sh",
    "commandArgs": ["-f", "1234"]
  }
}
```

This will execute the following on an incoming call:

```bash
/home/user/incomingCallScript.sh -f 1234 NAME_OF_CALLER SUBTEXT IMAGE_OF_CALLER
```

> [!NOTE]
> - Only `incomingCalls.command` is necessary, `incomingCalls.commandArgs` is completely optional
> - The caller, subtext and image arguments come from the Teams page, so they never start with a dash and cannot be read by the command as an option
> - This feature has no connection to the incoming call toast feature. These two features can be used separately

### Cache Management

> [!NOTE]
> As of version 2.6.4, the Cache Manager is **disabled by default**. While it was designed to prevent daily logout issues caused by cache overflow (issue #1756), user feedback (issues #1868, #1840 and others) indicated it caused more problems than it solved for most users. You can enable it if you experience cache-related authentication issues.

The cache management feature automatically cleans cache files when they grow too large and cause token corruption:

```json
{
  "cacheManagement": {
    "enabled": false,
    "maxCacheSizeMB": 600,
    "cacheCheckIntervalMs": 3600000
  }
}
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | `boolean` | `false` | Enable/disable automatic cache management |
| `maxCacheSizeMB` | `number` | `600` | Maximum cache size in MB before cleanup |
| `cacheCheckIntervalMs` | `number` | `3600000` | How often to check cache size in milliseconds (1 hour) |

#### What Gets Cleaned vs Preserved

<details>
<summary>Click to expand cleanup details</summary>

**Cleaned:**
- Cache directories (main Cache, GPUCache, Code Cache)
- Partition-specific cached data for your configured partition (e.g. `Partitions/teams-4-linux/{Cache,GPUCache,Code Cache}`) and for every multi-account profile
- Temporary WAL/journal files that are known to cause token corruption

**Preserved:**
- IndexedDB and WebStorage for the Teams partition (these contain authentication tokens and session state)
- Authentication tokens and login credentials
- User preferences and settings
- Other essential persistent storage

</details>

#### Manual Cache Cleanup

Enable debug logging to monitor cache activities:

```bash
teams-for-linux --logConfig.transports.console.level=debug
```

**Option 1: Safe cleanup (won't sign you out)**

This mirrors what the app's automatic cleaner does:

```bash
# Stop Teams for Linux first
pkill -f "teams-for-linux"

# Remove top-level caches
rm -rf ~/.config/teams-for-linux/Cache/*
rm -rf ~/.config/teams-for-linux/GPUCache/*
rm -rf ~/.config/teams-for-linux/"Code Cache"/*

# Remove partition-specific caches (default partition name is teams-4-linux)
rm -rf ~/.config/teams-for-linux/Partitions/teams-4-linux/Cache/*
rm -rf ~/.config/teams-for-linux/Partitions/teams-4-linux/GPUCache/*
rm -rf ~/.config/teams-for-linux/Partitions/teams-4-linux/"Code Cache"/*

# Remove problematic temporary files
rm -f ~/.config/teams-for-linux/DIPS-wal
rm -f ~/.config/teams-for-linux/SharedStorage-wal
rm -f ~/.config/teams-for-linux/Cookies-journal
```

**Option 2: Full reset (clears storage and signs you out)**

Use the in-app menu to clear stored site data and quit:

- Choose **Quit (Clear Storage)** in the app or tray menu (on macOS, the tray menu) and answer **Yes**.

The app closes after deleting cookies and saved site data for every account and every site, or only what a `storage.clearData` object selects, if one is set.

> [!WARNING]
> You'll be logged out of every account and will need to sign in again. Answering **No** only closes the app without clearing storage. Use this only if you suspect corrupted site data or repeated auth failures.

### Tray Icon Behavior by Desktop Environment

The tray icon functionality varies depending on your Linux desktop environment:

#### Visual Badge Support
- **Unity (Ubuntu 12.04-18.04)**: ✅ Shows visual launcher badges with unread count
- **KDE Plasma**: ✅ Shows taskbar badge overlays with unread count
- **GNOME**: ✅ Limited support via extensions
- **Cinnamon/MATE**: ❌ No visual badges - **unread count shown in tooltip only**
- **XFCE**: ❌ Limited badge support
- **macOS**: ✅ Dock badges (full support)
- **Windows**: ✅ Taskbar overlay badges (full support)

#### Cinnamon Users

If you're using Linux Mint Cinnamon or other Cinnamon-based distributions:

- **Hover over the tray icon** to see unread count in tooltip: "Teams for Linux (5)"
- **Click the tray icon** to show/focus the Teams window
- **Window flashing** indicates new notifications
- **Right-click** for context menu options

> [!NOTE]
> A visual icon overlay solution for Cinnamon is planned to draw notification counts directly on the tray icon image.

### Global Shortcuts

:::note Opt-In Feature
Global shortcuts are **disabled by default**. Add shortcuts to your config to enable this feature.
:::

System-wide keyboard shortcuts that work even when Teams is not focused. When triggered, the shortcut is forwarded to Teams which handles it with its built-in shortcuts.

#### Configuration Example

```json
{
  "shortcuts": {
    "global": [
      "Control+Shift+M",
      "Control+Shift+O"
    ]
  }
}
```

#### Common Teams Shortcuts

- `Ctrl+Shift+M` - Toggle mute/unmute
- `Ctrl+Shift+O` - Toggle video (Microsoft lists this for the desktop client only)
- `Ctrl+Shift+K` - Raise/lower hand
- `Ctrl+Shift+B` - Toggle background blur
- `Ctrl+Shift+E` - Start/stop screen sharing
- `Ctrl+Shift+D` - Decline call
- `Ctrl+Shift+C` - Toggle calendar

See [Microsoft Teams Keyboard Shortcuts](https://support.microsoft.com/en-us/office/keyboard-shortcuts-for-microsoft-teams-2e8e2a70-e8d8-4a19-949b-4c36dd5292d2) for the full list.

#### Important Notes

- **Use `Control` not `CommandOrControl`**: Teams uses Ctrl on all platforms, including macOS
- **QWERTY keyboard layout only**: Shortcuts are based on physical QWERTY key positions
- **macOS limitation**: Non-QWERTY layouts (Dvorak, AZERTY, Colemak, etc.) are not supported due to [Electron bug #19747](https://github.com/electron/electron/issues/19747)
- **Linux/Windows**: Works better but may have issues with layout changes during runtime

See [Electron Accelerators](https://www.electronjs.org/docs/latest/tutorial/keyboard-shortcuts#accelerators) for available key combinations.
