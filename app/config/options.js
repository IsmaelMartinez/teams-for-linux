// Configuration option definitions for Teams for Linux.
//
// This is the single source of truth for the wrapper's config schema. It is
// consumed at runtime by the yargs parser in ./index.js, and by the docs/schema
// generator in scripts/generateConfigDocs.js. Each entry carries a `default`,
// a `describe` string, and a `type`. Keep it a plain data module with no
// imports so the generator can require it outside Electron.
//
// Two additional metadata dimensions are carried on each entry:
//
// - `applyMode`: how a change to the option takes effect. "live" means the
//   change is applied immediately at runtime via the config-changed delta
//   (see app/menus/index.js); "restart" means the value is read at boot and
//   requires an app relaunch. New options default to "restart" — promote to
//   "live" only when a verified runtime re-read path exists.
// - `fields` (object-typed options only): nested-leaf metadata. A flat map
//   from the leaf's dot-path relative to the option (e.g. "thumbnail.enabled")
//   to `{ type, describe }` (plus `choices` where the leaf has a fixed value
//   set). Leaf defaults are not duplicated here — the generator derives them
//   by resolving each dot-path against the option's `default` object.
//
// After changing an option here, run `npm run generate-config-docs` and commit
// the regenerated docs-site/docs/configuration-generated.md and
// docs-site/static/config-schema.json (CI enforces they stay in sync).

// defaults.js is a pure data module (no Electron imports), so requiring it here
// keeps options.js loadable by the generator outside Electron.
const defaults = require("./defaults");

module.exports = {
      dbusControl: {
        default: { enabled: false, busName: "", callParticipants: false },
        describe: "Opt-in Linux user session D-Bus control and observed Teams state. Requires restart.",
        type: "object",
        fields: {
          enabled: {
            type: "boolean",
            describe: "Enable the Linux D-Bus service and its local status monitors.",
          },
          busName: {
            type: "string",
            describe: "Well-known D-Bus service name for this instance. Empty uses FLATPAK_ID or com.github.IsmaelMartinez.teams_for_linux. Use distinct names for separately launched profiles; invalid names disable the service.",
          },
          callParticipants: {
            type: "boolean",
            describe: "Also publish the names of remote call participants on the stage and who is speaking (CallParticipantsChanged). Names are visible to every process on your session bus. Reads Teams call markup, which can change without notice (experimental).",
          },
        },
        applyMode: "restart",
      },
      appActiveCheckInterval: {
        default: 2,
        describe:
          "A numeric value in seconds as poll interval to check if the system is active from being idle",
        type: "number",
        applyMode: "restart",
        deprecated: "use idleDetection.checkInterval.detectActive instead",
      },
      screenSharing: {
        default: {
          thumbnail: {
            enabled: true,
            alwaysOnTop: true,
          },
          resolution: {
            enabled: false,
            mode: "remove",
          },
          lockInhibitionMethod: "Electron",
        },
        describe:
          "Screen sharing configuration. thumbnail: controls the preview window shown during active sharing. lockInhibitionMethod: screen lock inhibition method (Electron/WakeLockSentinel).",
        type: "object",
        fields: {
          "thumbnail.enabled": {
            type: "boolean",
            describe:
              "Automatically show the preview thumbnail window when screen sharing starts.",
          },
          "thumbnail.alwaysOnTop": {
            type: "boolean",
            describe: "Keep the screen sharing thumbnail window always on top.",
          },
          "resolution.enabled": {
            type: "boolean",
            describe:
              "Enable screen sharing resolution control. When false, Teams' resolution constraints are left unchanged.",
          },
          "resolution.mode": {
            type: "string",
            describe:
              "Resolution mode: remove disables Teams' screen sharing limits so capture can use its native resolution; override requests the configured width and height as a ceiling.",
            choices: ["remove", "override"],
          },
          "resolution.width": {
            type: "number",
            describe: "Target screen sharing width when mode is override; used with height as the maximum requested resolution.",
          },
          "resolution.height": {
            type: "number",
            describe: "Target screen sharing height when mode is override; used with width as the maximum requested resolution.",
          },
          "lockInhibitionMethod": {
            type: "string",
            describe: "Screen lock inhibition method used while sharing.",
            choices: ["Electron", "WakeLockSentinel"],
          },
        },
        applyMode: "restart",
      },
      appIcon: {
        default: "",
        describe:
          "Custom app icon (PNG) for the tray, the window icon on Windows and Linux, and the dock on macOS. Also settable from the App Icon menu, which on Linux can also copy it into the user icon theme (~/.local/share/icons) so the taskbar and launcher follow; those files outlive the package and are not written under Snap or Flatpak",
        type: "string",
        applyMode: "live",
        deprecated: "use tray.icon instead",
      },
      appIconType: {
        default: "default",
        describe: "Type of tray icon to be used",
        type: "string",
        choices: ["default", "light", "dark"],
        applyMode: "restart",
        deprecated: "use tray.iconType instead",
      },
      appIdleTimeout: {
        default: 300,
        describe:
          "A numeric value in seconds as duration before app considers the system as idle",
        type: "number",
        applyMode: "restart",
        deprecated: "use idleDetection.timeout instead",
      },
      appIdleTimeoutCheckInterval: {
        default: 10,
        describe:
          "A numeric value in seconds as poll interval to check if the appIdleTimeout is reached",
        type: "number",
        applyMode: "restart",
        deprecated: "use idleDetection.checkInterval.detectIdle instead",
      },
      appTitle: {
        default: "Microsoft Teams",
        describe: "Replaces 'Microsoft Teams' in the window title (when changed from the default) and is used as the tray tooltip",
        type: "string",
        applyMode: "restart",
        deprecated: "use app.title instead",
      },
      alwaysOnTop: {
        default: true,
        describe: "Keep the pop-out window always on top of other windows.",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use window.alwaysOnTop instead",
      },
      authServerWhitelist: {
        default: "*",
        describe: "Set auth-server-whitelist value",
        type: "string",
        applyMode: "restart",
        deprecated: "use auth.serverWhitelist instead",
      },
      awayOnSystemIdle: {
        default: false,
        describe: "Sets the user status as away when system goes idle",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use idleDetection.setAwayOnIdle instead",
      },
      idleDetection: {
        default: {
          forceState: false,
          stateFile: "/tmp/teams-for-linux-idle-state-$USER",
          setAwayOnIdle: false,
          timeout: 300,
          checkInterval: {
            detectIdle: 10,
            detectActive: 2,
          },
        },
        describe: "Idle detection configuration. forceState: enables state file-based idle control (workaround for Wayland/Hyprland). stateFile: path to state file with $USER expansion support. setAwayOnIdle, timeout and checkInterval replace the deprecated awayOnSystemIdle, appIdleTimeout, appIdleTimeoutCheckInterval and appActiveCheckInterval options.",
        type: "object",
        fields: {
          "setAwayOnIdle": {
            type: "boolean",
            describe: "Sets the user status as away when system goes idle",
          },
          "timeout": {
            type: "number",
            describe: "A numeric value in seconds as duration before app considers the system as idle",
          },
          "checkInterval.detectIdle": {
            type: "number",
            describe: "Poll interval in seconds while active, watching for the system to go idle (when idleDetection.timeout is reached)",
          },
          "checkInterval.detectActive": {
            type: "number",
            describe: "Poll interval in seconds while idle, watching for the system to become active again",
          },
          "forceState": {
            type: "boolean",
            describe:
              "Enable state file-based idle state control (workaround for Wayland/Hyprland).",
          },
          "stateFile": {
            type: "string",
            describe: "Path to the idle state file (supports $USER expansion).",
          },
        },
        applyMode: "restart",
      },
      chromeUserAgent: {
        default: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`,
        describe: "Google Chrome User Agent",
        type: "string",
        applyMode: "restart",
        deprecated: "use platform.chromeUserAgent instead",
      },
      customBGServiceBaseUrl: {
        default: "http://localhost",
        describe:
          "Base URL of the server which provides custom background images",
        type: "string",
        applyMode: "restart",
        deprecated: "use customBackground.serviceBaseUrl instead",
      },
      customBGServiceConfigFetchInterval: {
        default: 0,
        describe:
          "A numeric value in seconds as poll interval to download background service config download",
        type: "number",
        applyMode: "restart",
        deprecated: "use customBackground.configFetchInterval instead",
      },
      customCACertsFingerprints: {
        default: [],
        describe:
          "Array of custom CA Certs Fingerprints to allow SSL unrecognized signer or self signed certificate",
        type: "array",
        applyMode: "restart",
        deprecated: "use auth.customCACertificateFingerprints instead",
      },
      customCSSName: {
        default: "",
        describe:
          'Packaged CSS theme name (compactDark, compactLight, tweaks, condensedDark, condensedLight), or custom:<id> for a discovered user theme. An empty name uses customCSSLocation when configured.',
        type: "string",
        applyMode: "restart",
        deprecated: "use appearance.cssName instead",
      },
      customCSSLocation: {
        default: "",
        describe: "custom CSS styles file location",
        type: "string",
        applyMode: "restart",
        deprecated: "use appearance.cssLocation instead",
      },
      customStickers: {
        default: {
          enabled: false,
          folder: "",
          formats: ["png", "jpg", "jpeg", "gif", "webp"],
          urlImport: {
            enabled: true,
            allowedContentTypes: [
              "image/png",
              "image/jpeg",
              "image/gif",
              "image/webp",
            ],
            maxBytes: 5242880,
          },
        },
        describe:
          "Custom stickers feature. enabled: master flag (off by default). folder: absolute path to the sticker folder; empty string uses <userData>/stickers/ (auto-created). formats: file extensions to scan (lowercase, no leading dot). The scanner reads the configured folder plus one level of subdirectories so packs imported under <folder>/<pack>/ are visible. urlImport: HTTPS URL import (drop or paste a URL onto the sticker panel); allowedContentTypes restricts what the wrapper will save; maxBytes caps individual file size.",
        type: "object",
        fields: {
          "enabled": {
            type: "boolean",
            describe: "Master flag for the custom stickers feature.",
          },
          "folder": {
            type: "string",
            describe:
              "Absolute path to the sticker folder; empty string uses <userData>/stickers/, created on first run if missing.",
          },
          "formats": {
            type: "array",
            describe:
              "File extensions the scanner accepts (lowercase, no leading dot); the scanner reads the configured folder plus one level of subdirectories.",
          },
          "urlImport.enabled": {
            type: "boolean",
            describe:
              "Allow importing stickers from HTTPS URLs via the panel header input or by dropping a URL on the panel.",
          },
          "urlImport.allowedContentTypes": {
            type: "array",
            describe:
              "Response content-types the wrapper will accept and save when importing from a URL.",
          },
          "urlImport.maxBytes": {
            type: "number",
            describe:
              "Per-file size cap in bytes for URL imports; larger responses are rejected.",
          },
        },
        applyMode: "restart",
      },
      disableTimestampOnCopy: {
        default: false,
        describe:
          "Controls whether timestamps are included when copying messages in chats",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use platform.disableTimestampOnCopy instead",
      },
      class: {
        default: null,
        describe: "A custom value for the WM_CLASS property",
        type: "string",
        applyMode: "restart",
        deprecated: "use window.class instead",
      },
      cacheManagement: {
        default: {
          enabled: false,
          maxCacheSizeMB: 600,
          cacheCheckIntervalMs: 3600000,
        },
        describe:
          "Cache management configuration to prevent daily logout issues",
        type: "object",
        fields: {
          "enabled": {
            type: "boolean",
            describe:
              "Enable automatic cache management to prevent daily logout issues.",
          },
          "maxCacheSizeMB": {
            type: "number",
            describe: "Maximum cache size in MB before cleanup runs.",
          },
          "cacheCheckIntervalMs": {
            type: "number",
            describe: "How often the cache size is checked, in milliseconds.",
          },
        },
        applyMode: "restart",
      },
      clearStorageData: {
        default: null,
        describe:
          "Flag to clear storage data. Expects an object of the type https://www.electronjs.org/docs/latest/api/session#sesclearstoragedataoptions",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use storage.clearData instead",
      },
      clientCertPath: {
        default: "",
        describe:
          "Custom Client Certs for corporate authentication (certificate must be in pkcs12 format)",
        type: "string",
        applyMode: "restart",
        deprecated: "use auth.clientCertificate.path instead",
      },
      clientCertPassword: {
        default: "",
        describe:
          "Custom Client Certs password for corporate authentication (certificate must be in pkcs12 format)",
        type: "string",
        applyMode: "restart",
        deprecated: "use auth.clientCertificate.password instead",
      },
      closeAppOnCross: {
        default: false,
        describe: "Close the app when clicking the close (X) cross",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use window.closeOnCross instead",
      },
      defaultNotificationUrgency: {
        default: "normal",
        describe: "Default urgency for new notifications (low/normal/critical)",
        type: "string",
        choices: ["low", "normal", "critical"],
        applyMode: "live",
        deprecated: "use notifications.urgency instead",
      },
      defaultURLHandler: {
        default: "",
        describe: "Default application to be used to open the HTTP URLs",
        type: "string",
        applyMode: "restart",
        deprecated: "use urlHandling.defaultHandler instead",
      },
      disableGpu: {
        default: false,
        describe:
          "A flag to disable GPU and hardware acceleration (can be useful if the window remains blank)",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use performance.disableGpu instead",
      },
      download: {
        default: {
          enabled: false,
          notifyOnDownloadComplete: true,
          showProgressBar: true,
          showTitlePrefix: true,
          saveDirectory: "",
          alwaysAskWhereToSave: false,
          openWhenDone: false,
        },
        describe:
          "Download manager configuration. enabled: master switch for the entire feature, defaults to false while the feature is in early development — set true to opt in. notifyOnDownloadComplete: show a system notification when a file download finishes (click opens the containing folder). showProgressBar: drive the taskbar progress bar and KDE JobView / Unity LauncherEntry signals while downloads are in flight. showTitlePrefix: also prefix the window title with [N%] as a portable fallback for environments where the other progress signals aren't rendered; set to false to keep the title untouched when KDE / Ubuntu already show progress elsewhere. saveDirectory: absolute path to always save allowed downloads into without prompting (empty string uses the OS default download directory). alwaysAskWhereToSave: show the native Save As dialog for every download (takes precedence over saveDirectory). openWhenDone: open each completed download in the OS default handler. When a download is interrupted by a Microsoft 365 / SharePoint / tenant policy the failure notification explains the likely cause and clicking it opens the file's link in your browser. All sub-flags only take effect when enabled is true.",
        type: "object",
        fields: {
          "enabled": {
            type: "boolean",
            describe:
              "Master switch for the download feedback feature; sub-flags only take effect when this is true.",
          },
          "notifyOnDownloadComplete": {
            type: "boolean",
            describe:
              "Show a system notification when a file download finishes (click opens the containing folder).",
          },
          "showProgressBar": {
            type: "boolean",
            describe:
              "Drive the taskbar progress bar and KDE JobView / Unity LauncherEntry signals while downloads are in flight.",
          },
          "showTitlePrefix": {
            type: "boolean",
            describe:
              "Prefix the main window title with download progress as a portable fallback where other progress signals are not rendered.",
          },
          // saveDirectory / alwaysAskWhereToSave / openWhenDone are documented
          // in the option's `describe` above rather than as per-leaf entries —
          // their boolean shape duplicates the media.fields block and trips
          // SonarCloud's copy-paste detector on new code.
        },
        applyMode: "restart",
      },
      disableNotifications: {
        default: false,
        describe: "A flag to disable all notifications",
        type: "boolean",
        applyMode: "live",
        deprecated: "use notifications.enabled instead",
      },
      disableNotificationSound: {
        default: false,
        describe: "Disable chat/meeting start notification sound",
        type: "boolean",
        applyMode: "live",
        deprecated: "use notifications.sound.enabled instead",
      },
      disableNotificationSoundIfNotAvailable: {
        default: false,
        describe:
          "Disables notification sound unless status is Available (e.g. while in a call, busy, etc.)",
        type: "boolean",
        applyMode: "live",
        deprecated: "use notifications.sound.onlyWhenAvailable instead",
      },
      disableNotificationWindowFlash: {
        default: false,
        describe:
          "A flag indicates whether to disable window flashing when there is a notification",
        type: "boolean",
        applyMode: "live",
        deprecated: "use notifications.windowFlash instead",
      },
      notifications: {
        default: {
          timeoutType: "default",
          electron: {
            clickAction: "show",
          },
          // Inverted renames (ADR-025): each default is the negation of its
          // flat disable* default, so an untouched config behaves the same.
          enabled: true,
          sound: {
            enabled: true,
            onlyWhenAvailable: false,
          },
          windowFlash: true,
          badgeCountEnabled: true,
          method: "web",
          urgency: "normal",
        },
        describe:
          "Notification behaviour. timeoutType: how long notifications stay in the system notification center (Linux/Windows only). Choices: `default` (auto-clear per system policy) or `never` (persist until the user dismisses, useful on GNOME and other desktops that auto-remove notifications). Mirrors Electron's Notification timeoutType. May not be honoured by every notification daemon. electron.clickAction: what clicking a notification does when notificationMethod is `electron`. Choices: `show` (reveal the window and let Teams open the conversation the notification came from, the default), `restore` (also un-minimise and focus, which helps on GNOME where a plain show does not raise the window) or `none` (do nothing, and do not open the conversation either). enabled, sound, windowFlash, badgeCountEnabled, method and urgency replace the deprecated disableNotifications, disableNotificationSound, disableNotificationSoundIfNotAvailable, disableNotificationWindowFlash, disableBadgeCount, notificationMethod and defaultNotificationUrgency options; the disable* booleans other than disableNotificationSoundIfNotAvailable are inverted, so `disableNotifications: true` becomes `enabled: false`.",
        type: "object",
        fields: {
          "timeoutType": {
            type: "string",
            describe:
              "How long notifications stay in the system notification center (Linux/Windows only); may not be honoured by every notification daemon.",
            choices: ["default", "never"],
          },
          "electron.clickAction": {
            type: "string",
            describe:
              "What clicking an Electron notification does (notificationMethod `electron` only): `show` reveals the window and lets Teams open the sending conversation (default), `restore` also un-minimises and focuses it (helps on GNOME), `none` does nothing at all.",
            choices: ["show", "restore", "none"],
          },
          "enabled": {
            type: "boolean",
            describe: "Show notifications; set false to disable all notifications",
          },
          "sound.enabled": {
            type: "boolean",
            describe: "Play the chat/meeting start notification sound",
          },
          "sound.onlyWhenAvailable": {
            type: "boolean",
            describe: "Play the notification sound only while status is Available (not while in a call, busy, etc.)",
          },
          "windowFlash": {
            type: "boolean",
            describe: "Flash the window when there is a notification",
          },
          "badgeCountEnabled": {
            type: "boolean",
            describe: "Show the badge counter on the taskbar/dock icon",
          },
          "method": {
            type: "string",
            describe: "Notification method to be used by the application (web/electron/custom)",
            choices: ["web", "electron", "custom"],
          },
          "urgency": {
            type: "string",
            describe: "Default urgency for new notifications (low/normal/critical)",
            choices: ["low", "normal", "critical"],
          },
        },
        applyMode: "restart",
      },
      disableBadgeCount: {
        default: false,
        describe:
          "A flag indicates whether to disable the badge counter on the taskbar/dock icon",
        type: "boolean",
        applyMode: "live",
        deprecated: "use notifications.badgeCountEnabled instead",
      },
      disableGlobalShortcuts: {
        default: [],
        describe:
          "Array of global shortcuts to disable while the app is in focus. See https://www.electronjs.org/docs/latest/tutorial/keyboard-shortcuts#accelerators for available accelerators to use",
        type: "array",
        applyMode: "restart",
        deprecated: "use shortcuts.disableWhileFocused instead",
      },
      globalShortcuts: {
        default: [],
        describe:
          "Global keyboard shortcuts that work system-wide. Disabled by default (opt-in). See configuration docs for details and limitations",
        type: "array",
        applyMode: "restart",
        deprecated: "use shortcuts.global instead",
      },
      electronCLIFlags: {
        default: [],
        describe: "Electron CLI flags",
        type: "array",
        applyMode: "restart",
        deprecated: "use performance.electronCLIFlags instead",
      },
      emulateWinChromiumPlatform: {
        default: false,
        describe:
          "Use windows platform information in chromium. This is helpful if MFA app does not support Linux.",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use platform.emulateWindowsChromium instead",
      },
      enableIncomingCallToast: {
        default: false,
        describe: "Enable incoming call toast",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use incomingCalls.toast instead",
      },
      followSystemTheme: {
        default: false,
        describe:
          "Follow the operating-system dark/light theme preference. Default is false; set true to drive Teams's theme from the OS preference.",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use appearance.followSystemTheme instead",
      },
      frame: {
        default: true,
        describe: "Specify false to create a Frameless Window. Default is true",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use window.frame instead",
      },
      incomingCallCommand: {
        default: null,
        describe:
          'Command to execute on an incoming call. (caution: "~" in path is not supported)',
        type: "string",
        applyMode: "restart",
        deprecated: "use incomingCalls.command instead",
      },
      incomingCallCommandArgs: {
        default: [],
        describe: "Arguments for the incoming call command.",
        type: "array",
        applyMode: "restart",
        deprecated: "use incomingCalls.commandArgs instead",
      },
      isCustomBackgroundEnabled: {
        default: false,
        describe: "A flag indicates whether to enable custom background or not",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use customBackground.enabled instead",
      },
      logConfig: {
        default: {
          transports: {
            console: {
              level: "info",
            },
            file: {
              level: false,
            },
            ipc: {
              level: false,
            },
          },
        },
        describe:
          "Electron-log configuration. See logger.js for configurable values. To disable it provide a Falsy value.",
        type: "object",
        fields: {
          "transports.console.level": {
            type: "string|boolean",
            describe:
              "electron-log level for the console transport (error/warn/info/verbose/debug/silly); set to false to disable console logging.",
          },
          "transports.file.level": {
            type: "string|boolean",
            describe:
              "electron-log level for the file transport (error/warn/info/verbose/debug/silly); false (the default) disables file logging.",
          },
          "transports.ipc.level": {
            type: "string|boolean",
            describe:
              "electron-log level for the IPC transport (error/warn/info/verbose/debug/silly); false (the default) disables forwarding main-process logs to renderer DevTools.",
          },
        },
        applyMode: "restart",
      },
      meetupJoinRegEx: {
        default: defaults.meetupJoinRegEx,
        describe: "Regex for Teams meetup-join and related links",
        type: "string",
        applyMode: "restart",
        deprecated: "use urlHandling.meetupJoinRegEx instead",
      },
      menubar: {
        default: "auto",
        describe: "A value controls the menu bar behaviour",
        type: "string",
        choices: ["auto", "visible", "hidden"],
        applyMode: "restart",
        deprecated: "use window.menubar instead",
      },
      minimized: {
        default: false,
        describe: "Start the application minimized",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use window.minimized instead",
      },
      minimizeOnClose: {
        default: false,
        describe:
          "Minimize the window when clicking the close (X) cross instead of hiding it to the tray (ignored when closeAppOnCross is true)",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use window.minimizeOnClose instead",
      },
      notificationMethod: {
        default: "web",
        describe:
          "Notification method to be used by the application (web/electron/custom)",
        type: "string",
        choices: ["web", "electron", "custom"],
        applyMode: "restart",
        deprecated: "use notifications.method instead",
      },
      customNotification: {
        default: {
          toastDuration: 5000,
          width: 360,
          height: 110,
          position: "bottomRight",
          margin: 0,
          backgroundColor: "#2D2D2D",
          hoverBackgroundColor: "#3A3A3A",
          titleColor: "#FFFFFF",
          textColor: "#D1D1D1",
          titleFontSize: 14,
          bodyFontSize: 13,
        },
        describe:
          "Custom in-app notification system configuration",
        type: "object",
        fields: {
          "toastDuration": {
            type: "number",
            describe:
              "Time in milliseconds before a custom toast notification auto-dismisses.",
          },
          "width": {
            type: "number",
            describe: "Toast width in pixels (200 to 1000).",
          },
          "height": {
            type: "number",
            describe:
              "Toast height in pixels (80 to 600). A taller toast shows more lines of the message.",
          },
          "position": {
            type: "string",
            choices: ["bottomRight", "topRight", "bottomLeft", "topLeft"],
            describe: "Screen corner the toast appears in.",
          },
          "margin": {
            type: "number",
            describe:
              "Gap in pixels between the toast and the screen edges (0 to 500). Raise it if the toast covers a panel or dock.",
          },
          "backgroundColor": {
            type: "string",
            describe: "Toast background, any CSS colour (e.g. \"#5B5FC7\").",
          },
          "hoverBackgroundColor": {
            type: "string",
            describe: "Toast background while the pointer is over it, any CSS colour.",
          },
          "titleColor": {
            type: "string",
            describe: "Title text colour, any CSS colour.",
          },
          "textColor": {
            type: "string",
            describe: "Message text colour, any CSS colour.",
          },
          "titleFontSize": {
            type: "number",
            describe: "Title font size in pixels (8 to 40).",
          },
          "bodyFontSize": {
            type: "number",
            describe: "Message font size in pixels (8 to 40).",
          },
        },
        applyMode: "restart",
      },
      onNewWindowOpenMeetupJoinUrlInApp: {
        default: true,
        describe:
          "Open meetupJoinRegEx URLs in the app instead of the default browser",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use urlHandling.openMeetupJoinInApp instead",
      },
      partition: {
        default: "persist:teams-4-linux",
        describe: "BrowserWindow webpreferences partition",
        type: "string",
        applyMode: "restart",
        deprecated: "use app.partition instead",
      },
      proxyServer: {
        default: null,
        describe: "Proxy Server with format address:port",
        type: "string",
        applyMode: "restart",
        deprecated: "use network.proxyServer instead",
      },
      network: {
	default: {
		webRTCIPHandlingPolicy: null,
		disableQuic: true,
		proxyServer: null,
	},
      	describe:
	  "Network configuration. " +
    	  "webRTCIPHandlingPolicy: WebRTC IP handling policy to control which network interfaces are used for ICE candidates. " +
    	  "Use 'default_public_interface_only' to prevent WebRTC from advertising interfaces that have no internet route " +
    	  "(e.g. a secondary ethernet adapter), which can cause calls to drop to OnHold due to asymmetric STUN routing. " +
    	  "Valid values: 'default', 'default_public_and_private_interfaces', 'default_public_interface_only', 'disable_non_proxied_udp'. " +
    	  "Disabled by default (opt-in). " +
    	  "disableQuic: Append Chromium's --disable-quic switch at startup. Defaults to true to work around issue #2518 " +
    	  "(concurrent SharePoint downloads abort with ERR_QUIC_PROTOCOL_ERROR on the shared QUIC session). Set to false " +
    	  "to re-enable QUIC if a future Chromium release fixes the underlying transport bug. " +
    	  "proxyServer: proxy server with format address:port, replacing the deprecated proxyServer option.",
	type: "object",
        fields: {
          "webRTCIPHandlingPolicy": {
            type: "string",
            describe:
              "WebRTC IP handling policy controlling which network interfaces are used for ICE candidate gathering.",
            choices: [
              "default",
              "default_public_and_private_interfaces",
              "default_public_interface_only",
              "disable_non_proxied_udp",
            ],
          },
          "disableQuic": {
            type: "boolean",
            describe:
              "Append Chromium's --disable-quic switch at startup to work around QUIC protocol errors (issue #2518).",
          },
          "proxyServer": {
            type: "string",
            describe: "Proxy Server with format address:port",
          },
        },
        applyMode: "restart",
      },
      spellCheckerLanguages: {
        default: [],
        describe:
          "Array of languages to use with Electron's spell checker (experimental)",
        type: "array",
        applyMode: "restart",
        deprecated: "use platform.spellCheckerLanguages instead",
      },
      ssoBasicAuthUser: {
        default: "",
        describe: "User to use for SSO basic auth.",
        type: "string",
        applyMode: "restart",
        deprecated: "use auth.basic.user instead",
      },
      ssoBasicAuthPasswordCommand: {
        default: "",
        describe: "Command to execute to retrieve password for SSO basic auth.",
        type: "string",
        applyMode: "restart",
        deprecated: "use auth.basic.passwordCommand instead",
      },
      trayIconEnabled: {
        default: true,
        describe: "Enable tray icon",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use tray.enabled instead",
      },
      msTeamsProtocols: {
        default: {
          v1: "^msteams:/(?:meet/|l/(?:app|call|channel|chat|entity|file|meet(?:ing|up-join)|message|task|team)/)",
          v2: String.raw`^msteams://teams\.(?:microsoft\.com|live\.com|cloud\.microsoft)/(?:meet/|l/(?:app|call|channel|chat|entity|file|meet(?:ing|up-join)|message|task|team)/)`,
        },
        describe:
          "Regular expressions for Microsoft Teams protocol links (v1 and v2).",
        type: "object",
        fields: {
          "v1": {
            type: "string",
            describe:
              "Regular expression matching legacy msteams: scheme protocol links.",
          },
          "v2": {
            type: "string",
            describe:
              "Regular expression matching host-based msteams:// scheme protocol links.",
          },
        },
        applyMode: "restart",
      },
      url: {
        default: "https://teams.cloud.microsoft",
        describe: "Microsoft Teams URL",
        type: "string",
        applyMode: "restart",
        deprecated: "use app.url instead",
      },
      useMutationTitleLogic: {
        default: true,
        describe: "Use MutationObserver to update counter from title",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use tray.useMutationTitleLogic instead",
      },
      watchConfigFile: {
        default: false,
        describe: "Watch for changes in the config file and reload the app",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use development.watchConfigFile instead",
      },
      webDebug: {
        default: false,
        describe: "Enable debug at start",
        type: "boolean",
        applyMode: "restart",
        deprecated: "use development.webDebug instead",
      },
      media: {
        default: {
          microphone: {
            disableAutogain: false,
            speakingIndicator: false,
            ignoreSystemMute: false,
            overrideConstraints: { enabled: false },
          },
          camera: {
            resolution: { enabled: false, mode: "remove" },
            autoAdjustAspectRatio: { enabled: false },
          },
          video: { menuEnabled: false },
          showStatusOnDockIcon: false,
          macPerformanceMode: true,
          preventDeviceSwitching: false,
          documentPictureInPicture: true,
        },
        describe:
          "Media settings for microphone, camera, and video. showStatusOnDockIcon: overlay the user presence status on the app icon (the Dock on macOS, the tray icon elsewhere). macPerformanceMode: on macOS, force-enable native hardware/rendering optimizations (Metal ANGLE, GPU rasterization, hardware WebRTC codecs) at startup; defaults to true, set false to opt out without disabling the GPU entirely. preventDeviceSwitching: prevent automatic audio/video device switching by blocking device change notifications. documentPictureInPicture: replace Electron's non-functional Document Picture-in-Picture API so Teams can show its floating call controls (Call Monitor) in a small always-on-top window; defaults to true, set false to fall back to Electron's native (broken) API.",
        type: "object",
        fields: {
          "microphone.disableAutogain": {
            type: "boolean",
            describe:
              "Disable microphone auto gain control so Teams does not automatically adjust microphone volume levels.",
          },
          "microphone.speakingIndicator": {
            type: "boolean",
            describe:
              "Enable a visual overlay showing microphone state during calls (speaking/silent/muted) with WebRTC-based call state detection.",
          },
          "microphone.ignoreSystemMute": {
            type: "boolean",
            describe:
              "Stop Teams' mute button from following the operating system microphone mute on Linux. Chromium reports the OS capture-source mute to the page as a track mute event and Teams mirrors it onto its own button; enable this to keep the Teams button where you left it and rely solely on your system/hotkey mute (which still cuts the transmitted audio). Remote participants' mute state is unaffected.",
          },
          "microphone.overrideConstraints.enabled": {
            type: "boolean",
            describe:
              "Enable overriding the microphone audio constraints Teams requests via getUserMedia; only the keys you set are overridden.",
          },
          "microphone.overrideConstraints.echoCancellation": {
            type: "boolean",
            describe:
              "When set, overrides getUserMedia's echoCancellation constraint; omit to leave it untouched.",
          },
          "microphone.overrideConstraints.noiseSuppression": {
            type: "boolean",
            describe:
              "When set, overrides getUserMedia's noiseSuppression constraint; omit to leave it untouched.",
          },
          "microphone.overrideConstraints.autoGainControl": {
            type: "boolean",
            describe:
              "When set, overrides getUserMedia's autoGainControl constraint (takes precedence over disableAutogain); omit to leave it untouched.",
          },
          "microphone.overrideConstraints.channelCount": {
            type: "number",
            describe:
              "When set, pins the microphone channel count (typically 1 or 2); omit to leave it untouched.",
          },
          "microphone.overrideConstraints.sampleRate": {
            type: "number",
            describe:
              "When set, pins the microphone sample rate in Hz (e.g. 48000); omit to leave it untouched.",
          },
          "camera.resolution.enabled": {
            type: "boolean",
            describe: "Enable camera resolution control.",
          },
          "camera.resolution.mode": {
            type: "string",
            describe:
              "Resolution mode: remove strips Teams' constraints to allow native camera resolution, override sets a specific width/height.",
            choices: ["remove", "override"],
          },
          "camera.resolution.width": {
            type: "number",
            describe: "Target camera width when mode is override.",
          },
          "camera.resolution.height": {
            type: "number",
            describe: "Target camera height when mode is override.",
          },
          "camera.autoAdjustAspectRatio.enabled": {
            type: "boolean",
            describe:
              "Reapply proper aspect ratio constraints to fix camera video stretching when moving Teams between monitors with different orientations.",
          },
          "video.menuEnabled": {
            type: "boolean",
            describe:
              "Enable the menu entry for controlling video elements (PiP mode, video controls).",
          },
          "showStatusOnDockIcon": {
            type: "boolean",
            describe:
              "Overlay the user presence status on the app icon: the Dock on macOS, the tray icon on the platforms that have no Dock. While the dot is drawn the unread badge moves to the other corner.",
          },
          "macPerformanceMode": {
            type: "boolean",
            describe:
              "On macOS, force-enable native hardware/rendering optimizations (Metal ANGLE, GPU rasterization, hardware WebRTC codecs) at startup; set false to opt out without disabling the GPU entirely.",
          },
          // preventDeviceSwitching and documentPictureInPicture are documented
          // in the option's `describe` above; see the note in the
          // download.fields block on why they aren't per-leaf entries.
        },
        applyMode: "restart",
      },
      mqtt: {
        default: {
          enabled: false,
          brokerUrl: "",
          username: "",
          password: "",
          clientId: "teams-for-linux",
          topicPrefix: "teams",
          statusTopic: "status",
          commandTopic: "",
          statusCheckInterval: 10000,
          homeAssistant: {
            enabled: false,
            discoveryPrefix: "homeassistant",
            deviceName: "Teams for Linux",
          },
          mediaTopics: {
            inCall: "in-call",
            incomingCall: "incoming-call",
            meetingStarted: "meeting-started",
            camera: "camera",
            microphone: "microphone",
            microphoneControl: "microphone/control",
            screenSharing: "screen-sharing",
          },
          incomingCallCaller: {
            enabled: false,
          },
          calendarExport: {
            enabled: false,
          },
          meetingStartDetection: {
            enabled: false,
            patterns: ["meeting started", "started the meeting"],
            resetSeconds: 10,
          },
        },
        describe: "MQTT configuration for publishing Teams status and call state and receiving action commands. The get-calendar command publishes your calendar events once mqtt.calendarExport.enabled and graphApi.enabled are on and a command topic is set.",
        type: "object",
        fields: {
          "enabled": {
            type: "boolean",
            describe:
              "Enable the MQTT integration (status publishing and command reception).",
          },
          "brokerUrl": {
            type: "string",
            describe:
              "MQTT broker URL, e.g. mqtt://host:1883 or mqtts://host:8883 for TLS.",
          },
          "username": {
            type: "string",
            describe: "MQTT username for authentication (optional).",
          },
          "password": {
            type: "string",
            describe: "MQTT password for authentication (optional).",
          },
          "clientId": {
            type: "string",
            describe: "Unique MQTT client identifier.",
          },
          "topicPrefix": {
            type: "string",
            describe: "Topic prefix for all MQTT messages.",
          },
          "statusTopic": {
            type: "string",
            describe:
              "Topic name for outbound status messages, combined with topicPrefix.",
          },
          "commandTopic": {
            type: "string",
            describe:
              "Topic name for receiving inbound commands; leave empty to disable (status-only mode).",
          },
          "statusCheckInterval": {
            type: "number",
            describe:
              "Polling interval in milliseconds for the status detection fallback.",
          },
          "homeAssistant.enabled": {
            type: "boolean",
            describe:
              "Enable Home Assistant MQTT auto-discovery so entities are created automatically.",
          },
          "homeAssistant.discoveryPrefix": {
            type: "string",
            describe: "MQTT discovery topic prefix used by Home Assistant.",
          },
          "homeAssistant.deviceName": {
            type: "string",
            describe: "Device name shown in Home Assistant.",
          },
          "incomingCallCaller.enabled": {
            type: "boolean",
            describe:
              "Publish the ringing call's caller (name, number, call queue) as JSON to the incoming-call/caller topic, and carry it in the D-Bus incoming-call caller signal and state. Off by default because it sends callers' personal details to the broker and the session bus.",
          },
          "calendarExport.enabled": {
            type: "boolean",
            describe:
              "Let the get-calendar command publish your calendar events to the broker. Off by default, so get-calendar commands are refused until you turn it on; also needs graphApi.enabled and a command topic.",
          },
          "meetingStartDetection.enabled": {
            type: "boolean",
            describe:
              "Enable detection of a scheduled meeting starting (Teams' meeting-start banner/toast), published as a pulse to the meeting-started topic and the D-Bus meeting-started signal and state (experimental, see issue #2587).",
          },
          "meetingStartDetection.patterns": {
            type: "array",
            describe:
              "Case-insensitive regular expressions for the DOM fallback (shared by MQTT and D-Bus meeting-start detection), matched against banner/toast text. Primary detection uses Teams' internal command stream and needs no patterns; the defaults only cover English Teams, override for other UI languages.",
          },
          "meetingStartDetection.resetSeconds": {
            type: "number",
            describe:
              "Seconds after which the meeting-started topic and D-Bus state reset to false if you never join. Joining the call resets it immediately, whichever comes first.",
          },
        },
        applyMode: "restart",
      },
      quickChat: {
        default: {
          enabled: false,
        },
        describe: "Quick Chat configuration for quick access to chat contacts and inline messaging via Graph API",
        type: "object",
        fields: {
          "enabled": {
            type: "boolean",
            describe:
              "Enable the Quick Chat feature for quick contact search and chat access.",
          },
          "shortcut": {
            type: "string",
            describe:
              "Keyboard shortcut to toggle the Quick Chat modal (e.g. CommandOrControl+Alt+Q); unset by default.",
          },
        },
        applyMode: "restart",
      },
      graphApi: {
        default: {
          enabled: false,
        },
        describe: "Microsoft Graph API integration, used by Quick Chat (contact search and sending messages) and by the MQTT get-calendar command, which publishes your calendar events to the broker once mqtt.calendarExport.enabled is on.",
        type: "object",
        fields: {
          "enabled": {
            type: "boolean",
            describe:
              "Enable the Microsoft Graph API integration used by Quick Chat and by the MQTT get-calendar command (calendar events are published to the broker once mqtt.calendarExport.enabled is on).",
          },
        },
        applyMode: "restart",
      },
      auth: {
        default: {
          intune: {
            enabled: false,
            user: "",
          },
          webauthn: {
            enabled: false,
            debug: false,
            extraOrigins: [],
            backend: "fido2",
            browserPath: "",
            browserProfile: "",
            browserExtensionPath: "",
          },
          allowLoopbackFor: [],
          reauthRecovery: {
            enabled: false,
          },
          clientCertificate: {
            pinDialog: {
              enabled: false,
            },
            path: "",
            password: "",
          },
          serverWhitelist: "*",
          basic: {
            user: "",
            passwordCommand: "",
            hosts: [],
          },
          customCACertificateFingerprints: [],
          webLogin: {
            user: "",
            passwordCommand: "",
            extraHosts: [],
            autoSubmit: false,
            verifyMethod: "",
          },
          keepMsalCacheEncryptionCookie: {
            enabled: true,
            days: 400
          }
        },
        describe: "Authentication configuration. auth.allowLoopbackFor lists exact https sign-in origins (e.g. https://yourorg.okta.com for Okta FastPass) allowed to reach apps on this machine over localhost; it grants only that permission and is empty by default. auth.webauthn.enabled turns on the selected WebAuthn backend. auth.webauthn.debug enables verbose diagnostic logs, intended for beta testers only. auth.webauthn.extraOrigins adds exact https sign-in origins allowed to use hardware keys, for federated tenants whose FIDO2 prompt is served off the Microsoft login hosts. auth.webauthn.backend 'browser' (experimental) hands sign-in requests to a real Chrome, Edge, Chromium, Brave or Vivaldi instead of fido2-tools, which reaches a passkey on a phone (QR code) or lets a password-manager extension answer; it is the only backend on macOS. auth.webauthn.browserPath picks the browser, auth.webauthn.browserProfile reuses a persistent profile with the extension installed, and auth.webauthn.browserExtensionPath loads a side-loaded unpacked extension on every start. auth.reauthRecovery.enabled opts into the in-app re-authentication recovery feature and is off by default; while off, renderer auth-failure signals are ignored and Teams' own stale 'sign in again' banner is left untouched (you re-authenticate by relaunching, as before this feature existed). When on, a reliable MSAL InteractionRequired signal automatically clears stale auth state and reloads to force a fresh interactive login, and clicking the stale 'sign in again' banner is intercepted to recover in-app instead of opening the login popup externally. Uncaught Teams worker 'UPR' errors are noisy and fire on healthy sessions, so they never trigger an automatic reload on their own; they only help recognise a genuinely broken session for the banner interception. Interception only happens when the session has emitted a trusted auth-failure signal within the last hour, so login popups from healthy flows (initial sign-in, consent and step-up prompts, adding an account) are never diverted. During an active call, recovery is never run silently (it would end the call): the user is asked whether to sign in now, after the call, or not at all. auth.clientCertificate.pinDialog.enabled (Linux only) shows a PIN dialog for smartcard / PKCS#11 client certificates and is off by default. auth.webLogin.* pre-fills the Microsoft/federated web sign-in page so you don't retype credentials each launch: auth.webLogin.user pre-fills the email/account field, auth.webLogin.passwordCommand runs a shell command (e.g. 'pass show teams') and pre-fills its first stdout line into the password field (the app stores no secret), auth.webLogin.autoSubmit clicks through the steps, auth.webLogin.verifyMethod clicks the matching option on the MFA 'Verify your identity' page (e.g. 'Text'), and auth.webLogin.extraHosts adds login hosts beyond the Microsoft defaults. All off/empty by default. Distinct from auth.basic.*, which drive the native HTTP Basic/NTLM dialog, not the web form. auth.serverWhitelist, auth.basic.user, auth.basic.passwordCommand, auth.clientCertificate.path, auth.clientCertificate.password and auth.customCACertificateFingerprints replace the deprecated authServerWhitelist, ssoBasicAuthUser, ssoBasicAuthPasswordCommand, clientCertPath, clientCertPassword and customCACertsFingerprints options.",
        type: "object",
        fields: {
          "intune.enabled": {
            type: "boolean",
            describe: "Enable Single-Sign-On using Microsoft Intune.",
          },
          "intune.user": {
            type: "string",
            describe: "User (e-mail) to use for Intune SSO.",
          },
          "webauthn.enabled": {
            type: "boolean",
            describe:
              "Enable the WebAuthn backend selected by auth.webauthn.backend. On Linux this covers fido2-tools and the browser backend; on macOS only the browser backend is used.",
          },
          "webauthn.debug": {
            type: "boolean",
            describe:
              "Enable verbose WebAuthn diagnostic logging, intended for beta testers troubleshooting key registration.",
          },
          "webauthn.backend": {
            type: "string",
            choices: ["fido2", "browser"],
            describe:
              "Which backend answers security key and passkey requests: 'fido2' (default on Linux, USB keys through fido2-tools) or 'browser' (experimental: a real Chrome, Edge, Chromium, Brave or Vivaldi window opens for the request, and shows its own dialog, including the QR code for a passkey on a phone, or lets an extension in a persistent profile answer; sign-in only, passkeys are registered in a browser). macOS only supports 'browser'.",
          },
          "webauthn.browserPath": {
            type: "string",
            describe:
              "Browser for auth.webauthn.backend 'browser': an absolute path or a command on PATH. Empty (default) = the first of google-chrome-stable, google-chrome, microsoft-edge-stable, microsoft-edge, chromium, chromium-browser, brave-browser, vivaldi-stable, vivaldi found on PATH. On macOS set an absolute path, for example /Applications/Chromium.app/Contents/MacOS/Chromium.",
          },
          "webauthn.browserProfile": {
            type: "string",
            describe:
              "Persistent browser profile for auth.webauthn.backend 'browser', as an absolute path. Empty (default) = a throwaway profile that is deleted after each sign-in. Set this to reuse a profile where a password-manager extension (Bitwarden, 1Password) is installed and signed in, so the extension answers the passkey request. The profile keeps cookies and extension state, so use a dedicated passkey-only profile and close any browser using it before signing in.",
          },
          "webauthn.browserExtensionPath": {
            type: "string",
            describe:
              "Optional unpacked Chromium extension for auth.webauthn.backend 'browser', as an absolute path. It is passed as --load-extension on every sign-in, for a side-loaded password manager (the Bitwarden dist-chrome zip) that a store install would not need. Empty (default) = no extra extension.",
          },
          "webauthn.extraOrigins": {
            type: "array",
            describe:
              "Extra sign-in origins allowed to use hardware security keys, in addition to the built-in Microsoft login origins (https://login.microsoftonline.com, https://login.microsoft.com, https://login.live.com). Add your federated IdP origin if the FIDO2 prompt happens off the Microsoft hosts. Exact https origins only: scheme, host and, where the IdP is not on 443, its port (e.g. 'https://sso.example.com' or 'https://sso.example.com:8443'). Wildcards, paths and http entries are ignored.",
          },
          "allowLoopbackFor": {
            type: "array",
            describe:
              "Exact https sign-in origins allowed to reach apps on this machine over localhost (Chromium local network access), e.g. https://yourorg.okta.com for Okta FastPass talking to Okta Verify. Grants only that permission, never camera, microphone, notifications or opening other apps. Empty by default (denied). Wildcards, paths and plaintext http are ignored.",
          },
          "reauthRecovery.enabled": {
            type: "boolean",
            describe:
              "Opt into in-app recovery from stale sessions by intercepting the stale 'sign in again' login popup and recovering in-app.",
          },
          "clientCertificate.pinDialog.enabled": {
            type: "boolean",
            describe:
              "Show a PIN dialog for smartcard / PKCS#11 client certificates on Linux (issue #2639); off by default. Has no effect on macOS or Windows, which provide native PIN prompts.",
          },
          "clientCertificate.path": {
            type: "string",
            describe: "Custom Client Certs for corporate authentication (certificate must be in pkcs12 format)",
          },
          "clientCertificate.password": {
            type: "string",
            describe: "Custom Client Certs password for corporate authentication (certificate must be in pkcs12 format)",
          },
          "serverWhitelist": {
            type: "string",
            describe: "Set auth-server-whitelist value",
          },
          "basic.user": {
            type: "string",
            describe: "User to use for SSO basic auth.",
          },
          "basic.passwordCommand": {
            type: "string",
            describe: "Command to execute to retrieve password for SSO basic auth.",
          },
          "basic.hosts": {
            type: "array",
            describe:
              "Hostnames (or parent domains) allowed to receive the basic auth credentials or the login dialog, for example your ADFS host. Empty answers any HTTPS server that asks. Proxy challenges are always answered, and cleartext HTTP servers never are.",
          },
          "customCACertificateFingerprints": {
            type: "array",
            describe: "Array of custom CA Certs Fingerprints to allow SSL unrecognized signer or self signed certificate",
          },
          "webLogin.user": {
            type: "string",
            describe:
              "Email/username pre-filled into the account field of the web sign-in page when it is empty. Empty disables it.",
          },
          "webLogin.passwordCommand": {
            type: "string",
            describe:
              "Command whose first stdout line is pre-filled into the web sign-in password field. Runs in a shell; use your own password manager (e.g. 'pass show teams'). Empty disables it. The app stores no secret.",
          },
          "webLogin.extraHosts": {
            type: "array",
            describe:
              "Extra hostnames (or parent domains) to treat as sign-in pages, in addition to the built-in Microsoft login hosts (login.microsoftonline.com, login.microsoft.com, login.live.com). Add your federated IdP host if sign-in happens off the Microsoft hosts.",
          },
          "webLogin.autoSubmit": {
            type: "boolean",
            describe:
              "Automatically advance the web sign-in: click Next after the email and Sign in after the password. Off by default so you review and submit yourself.",
          },
          "webLogin.verifyMethod": {
            type: "string",
            describe:
              "On the 'Verify your identity' (MFA) page, click the option whose label starts with this text, e.g. 'Text' for SMS. Empty disables it. Best-effort text match against the Microsoft method list.",
          },
          "keepMsalCacheEncryptionCookie.enabled": {
            type: "boolean",
            describe: "Sets an expiration date for the 'msal.cache.encryption' cookie to keep it after restarts (issue #2681); on by default. Set to false to keep the cookie session-scoped, at the cost of signing in again after every restart"
          },
          "keepMsalCacheEncryptionCookie.days": {
            type: "number",
            describe: "Sets the amount of days the 'msal.cache.encryption' cookie should be kept; defaults to 400"
          },
        },
        applyMode: "restart",
      },
      multiAccount: {
        default: {
          enabled: false,
        },
        describe:
          "Multi-account profile switcher configuration (see ADR-020). enabled: opt-in flag for the single-window multi-tenant switcher. Mutually exclusive with auth.intune.enabled; when both are true a startup warning is logged and multi-account is disabled for the session.",
        type: "object",
        fields: {
          "enabled": {
            type: "boolean",
            describe:
              "Opt-in flag for the single-window multi-account profile switcher; mutually exclusive with auth.intune.enabled.",
          },
        },
        applyMode: "restart",
      },
      wayland: {
        default: {
          xwaylandOptimizations: false,
        },
        describe: "Wayland display server configuration. xwaylandOptimizations: keeps GPU enabled and skips fake media UI flag under XWayland (may fix camera issues but can break screen sharing)",
        type: "object",
        fields: {
          "xwaylandOptimizations": {
            type: "boolean",
            describe:
              "Keep GPU enabled and skip the fake media UI flag under XWayland; may fix camera issues but can break screen sharing.",
          },
        },
        applyMode: "restart",
      },
      shortcuts: {
        default: {
          global: [],
          disableWhileFocused: [],
        },
        describe:
          "Keyboard shortcut configuration. " +
          "global: global keyboard shortcuts that work system-wide, disabled by default (opt-in). " +
          "disableWhileFocused: global shortcuts to disable while the app is in focus. " +
          "Replaces the deprecated globalShortcuts and disableGlobalShortcuts options.",
        type: "object",
        fields: {
          "global": {
            type: "array",
            describe:
              "Global keyboard shortcuts that work system-wide. Disabled by default (opt-in). See configuration docs for details and limitations",
          },
          "disableWhileFocused": {
            type: "array",
            describe:
              "Array of global shortcuts to disable while the app is in focus. See https://www.electronjs.org/docs/latest/tutorial/keyboard-shortcuts#accelerators for available accelerators to use",
          },
        },
        applyMode: "restart",
      },
      storage: {
        default: {
          clearData: null,
        },
        describe:
          "Storage configuration. " +
          "clearData: flag to clear storage data, expects an object of the type " +
          "https://www.electronjs.org/docs/latest/api/session#sesclearstoragedataoptions. " +
          "Replaces the deprecated clearStorageData option.",
        type: "object",
        fields: {
          "clearData": {
            // Union because the value is either a flag (clear everything) or a
            // clearStorageDataOptions object; both work, only the warn-only
            // validator reads this. The deprecated flat clearStorageData keeps
            // its plain "boolean" because that one IS handed to yargs, and an
            // unrecognised type string silently disables boolean CLI parsing:
            // --clearStorageData would yield null instead of true.
            type: "boolean|object",
            describe:
              "Flag to clear storage data. Expects an object of the type https://www.electronjs.org/docs/latest/api/session#sesclearstoragedataoptions",
          },
        },
        applyMode: "restart",
      },
      customBackground: {
        default: {
          enabled: false,
          serviceBaseUrl: "http://localhost",
          configFetchInterval: 0,
        },
        describe:
          "Custom background image configuration. Replaces the deprecated isCustomBackgroundEnabled, customBGServiceBaseUrl and customBGServiceConfigFetchInterval options.",
        type: "object",
        fields: {
          "enabled": {
            type: "boolean",
            describe: "A flag indicates whether to enable custom background or not",
          },
          "serviceBaseUrl": {
            type: "string",
            describe: "Base URL of the server which provides custom background images",
          },
          "configFetchInterval": {
            type: "number",
            describe: "A numeric value in seconds as poll interval to download background service config download",
          },
        },
        applyMode: "restart",
      },
      urlHandling: {
        default: {
          defaultHandler: "",
          meetupJoinRegEx: defaults.meetupJoinRegEx,
          openMeetupJoinInApp: true,
          navigationLock: {
            enabled: false,
            extraOrigins: [],
          },
        },
        describe:
          "How the app decides which URLs it opens itself and which it hands to the desktop. Replaces the deprecated defaultURLHandler, meetupJoinRegEx and onNewWindowOpenMeetupJoinUrlInApp options. urlHandling.navigationLock keeps the Teams window on the sites you trust: with enabled set to true, a navigation or redirect to any other site is blocked and a dialog names it; while it is off, such a navigation is only noted once in the log.",
        type: "object",
        fields: {
          "defaultHandler": {
            type: "string",
            describe: "Default application to be used to open the HTTP URLs",
          },
          "meetupJoinRegEx": {
            type: "string",
            describe: "Regex for Teams meetup-join and related links",
          },
          "openMeetupJoinInApp": {
            type: "boolean",
            describe: "Open meetupJoinRegEx URLs in the app instead of the default browser",
          },
          "navigationLock.enabled": {
            type: "boolean",
            describe:
              "Block the Teams window, and each multi-account profile view, from navigating to or being redirected to a site outside the trusted ones: Teams, the Microsoft sign-in hosts, your configured URL and profile URLs, the origins in navigationLock.extraOrigins and auth.webauthn.extraOrigins, and the hosts in auth.webLogin.extraHosts. A dialog names each blocked site. Off by default; while off, the first navigation to each such site is only noted in the log.",
          },
          "navigationLock.extraOrigins": {
            type: "array",
            describe:
              "Extra sign-in origins the navigation lock lets the Teams window reach, for example your federated identity provider. Exact https origins only: scheme, host and, where the site is not on 443, its port (e.g. 'https://sso.example.com'). Wildcards, paths and http entries are ignored. Only used when navigationLock.enabled is true.",
          },
        },
        applyMode: "restart",
      },
      incomingCalls: {
        default: {
          toast: false,
          command: null,
          commandArgs: [],
        },
        describe:
          "Incoming call notification and external command configuration. Replaces the deprecated enableIncomingCallToast, incomingCallCommand and incomingCallCommandArgs options.",
        type: "object",
        fields: {
          "toast": {
            type: "boolean",
            describe: "Enable incoming call toast",
          },
          "command": {
            type: "string",
            describe: "Command to execute on an incoming call. (caution: \"~\" in path is not supported)",
          },
          "commandArgs": {
            type: "array",
            describe: "Arguments for the incoming call command.",
          },
        },
        applyMode: "restart",
      },
      appearance: {
        default: {
          cssName: "",
          cssLocation: "",
          followSystemTheme: false,
        },
        describe:
          "Custom CSS and theme configuration. Replaces the deprecated customCSSName, customCSSLocation and followSystemTheme options.",
        type: "object",
        fields: {
          "cssName": {
            type: "string",
            describe: "Packaged CSS theme name (compactDark, compactLight, tweaks, condensedDark, condensedLight), or custom:<id> for a discovered user theme. An empty name uses appearance.cssLocation when configured.",
          },
          "cssLocation": {
            type: "string",
            describe: "custom CSS styles file location",
          },
          "followSystemTheme": {
            type: "boolean",
            describe: "Follow the operating-system dark/light theme preference. Default is false; set true to drive Teams's theme from the OS preference.",
          },
        },
        applyMode: "restart",
      },
      platform: {
        default: {
          // Same template literal as the flat chromeUserAgent above, not a
          // copy of its evaluated value: process.versions.chrome is undefined
          // outside Electron, so a frozen string would ship Chrome/undefined.
          chromeUserAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`,
          emulateWindowsChromium: false,
          spellCheckerLanguages: [],
          disableTimestampOnCopy: false,
          disableUrlPreviews: false,
        },
        describe:
          "Platform emulation and OS integration configuration. Replaces the deprecated chromeUserAgent, emulateWinChromiumPlatform, spellCheckerLanguages and disableTimestampOnCopy options.",
        type: "object",
        fields: {
          "chromeUserAgent": {
            type: "string",
            describe: "Google Chrome User Agent",
          },
          "emulateWindowsChromium": {
            type: "boolean",
            describe: "Use windows platform information in chromium. This is helpful if MFA app does not support Linux.",
          },
          "spellCheckerLanguages": {
            type: "array",
            describe: "Array of languages to use with Electron's spell checker (experimental)",
          },
          "disableTimestampOnCopy": {
            type: "boolean",
            describe: "Controls whether timestamps are included when copying messages in chats",
          },
          "disableUrlPreviews": {
            type: "boolean",
            describe: "Keep pasted links as plain URLs: block the Teams URL preview lookup that replaces them with the page title and adds a preview card",
          },
        },
        applyMode: "restart",
      },
      app: {
        default: {
          title: "Microsoft Teams",
          url: "https://teams.cloud.microsoft",
          partition: "persist:teams-4-linux",
        },
        describe:
          "Core application identity and the Teams URL it loads. Replaces the deprecated appTitle, url and partition options.",
        type: "object",
        fields: {
          "title": {
            type: "string",
            describe: "Replaces 'Microsoft Teams' in the window title (when changed from the default) and is used as the tray tooltip",
          },
          "url": {
            type: "string",
            describe: "Microsoft Teams URL",
          },
          "partition": {
            type: "string",
            describe: "BrowserWindow webpreferences partition",
          },
        },
        applyMode: "restart",
      },
      window: {
        default: {
          frame: true,
          titleBar: "system",
          menubar: "auto",
          minimized: false,
          closeOnCross: false,
          minimizeOnClose: false,
          alwaysOnTop: true,
          class: null,
        },
        describe:
          "Main window geometry, decoration and close behaviour. Replaces the deprecated frame, menubar, minimized, closeAppOnCross, minimizeOnClose, alwaysOnTop and class options.",
        type: "object",
        fields: {
          "frame": {
            type: "boolean",
            describe: "Specify false to create a Frameless Window. Default is true",
          },
          "titleBar": {
            type: "string",
            choices: ["system", "integrated"],
            describe: "Title bar style. \"system\" uses the desktop's title bar; \"integrated\" hides it and draws the window controls over the Teams top bar, like the official Windows client (Linux and Windows; ignored on macOS and when frame is false)",
          },
          "menubar": {
            type: "string",
            choices: ["auto", "visible", "hidden"],
            describe: "A value controls the menu bar behaviour",
          },
          "minimized": {
            type: "boolean",
            describe: "Start the application minimized",
          },
          "closeOnCross": {
            type: "boolean",
            describe: "Close the app when clicking the close (X) cross",
          },
          "minimizeOnClose": {
            type: "boolean",
            describe: "Minimize the window when clicking the close (X) cross instead of hiding it to the tray (ignored when closeAppOnCross is true)",
          },
          "alwaysOnTop": {
            type: "boolean",
            describe: "Keep the pop-out window always on top of other windows.",
          },
          "class": {
            type: "string",
            describe: "A custom value for the WM_CLASS property",
          },
        },
        applyMode: "restart",
      },
      tray: {
        default: {
          enabled: true,
          icon: "",
          iconType: "default",
          useMutationTitleLogic: true,
        },
        describe:
          "Tray icon configuration. Replaces the deprecated trayIconEnabled, appIcon, appIconType and useMutationTitleLogic options.",
        type: "object",
        fields: {
          "enabled": {
            type: "boolean",
            describe: "Enable tray icon",
          },
          "icon": {
            type: "string",
            describe: "Custom app icon (PNG) for the tray, the window icon on Windows and Linux, and the dock on macOS. Also settable from the App Icon menu, which on Linux can also copy it into the user icon theme (~/.local/share/icons) so the taskbar and launcher follow; those files outlive the package and are not written under Snap or Flatpak",
          },
          "iconType": {
            type: "string",
            choices: ["default", "light", "dark"],
            describe: "Type of tray icon to be used",
          },
          "useMutationTitleLogic": {
            type: "boolean",
            describe: "Use MutationObserver to update counter from title",
          },
        },
        applyMode: "restart",
      },
      performance: {
        default: {
          disableGpu: false,
          electronCLIFlags: [],
        },
        describe:
          "GPU and Chromium startup flag configuration. Replaces the deprecated disableGpu and electronCLIFlags options.",
        type: "object",
        fields: {
          "disableGpu": {
            type: "boolean",
            describe: "A flag to disable GPU and hardware acceleration (can be useful if the window remains blank)",
          },
          "electronCLIFlags": {
            type: "array",
            describe: "Electron CLI flags",
          },
        },
        applyMode: "restart",
      },
      development: {
        default: {
          webDebug: false,
          watchConfigFile: false,
        },
        describe:
          "Debugging and development aids. Replaces the deprecated webDebug and watchConfigFile options.",
        type: "object",
        fields: {
          "webDebug": {
            type: "boolean",
            describe: "Enable debug at start",
          },
          "watchConfigFile": {
            type: "boolean",
            describe: "Watch for changes in the config file and reload the app",
          },
        },
        applyMode: "restart",
      },
};
