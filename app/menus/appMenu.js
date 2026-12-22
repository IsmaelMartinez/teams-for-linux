const { shell } = require("electron");
const buildProfilesMenu = require("./profilesMenu");
const buildThemesMenu = require("./themesMenu");
const themeIcon = require("./themeIcon");
const { isSecondaryWindowEnabled } = require("../mainAppWindow/secondaryWindow");

exports = module.exports = (Menus) => ({
  label: "Teams for Linux",
  submenu: [
    {
      label: "Open",
      accelerator: "ctrl+O",
      click: () => Menus.open(),
    },
    {
      label: "Join Meeting",
      accelerator: "ctrl+J",
      click: () => Menus.joinMeeting(),
    },
    {
      label: "Return to Teams",
      click: () => Menus.returnToTeams(),
    },
    ...(Menus.configGroup.startupConfig.quickChat?.enabled
      ? [
          {
            label: "Quick Chat",
            accelerator: Menus.configGroup.startupConfig.quickChat?.shortcut || undefined,
            click: () => Menus.showQuickChat(),
          },
        ]
      : []),
    ...(isSecondaryWindowEnabled(Menus.configGroup.startupConfig)
      ? [
          {
            label: "Secondary Window",
            accelerator: Menus.configGroup.startupConfig.secondaryWindow.shortcut || undefined,
            click: () => Menus.openSecondaryWindow(),
          },
        ]
      : []),
    {
      label: "Refresh",
      accelerator: "ctrl+R",
      click: () => Menus.reload(),
    },
    ...(process.env.APPIMAGE
      ? [
          {
            label: "Check for Updates",
            click: () => Menus.checkForUpdates(),
          },
        ]
      : []),
    {
      label: "Hide",
      accelerator: "ctrl+H",
      click: () => Menus.hide(),
    },
    {
      label: "Debug",
      submenu: [
        {
          label: "Open DevTools",
          accelerator: "ctrl+D",
          click: () => Menus.debug(),
        },
        {
          label: "Open GPU Info",
          click: () => Menus.showGpuInfo(),
        },
        {
          label: "Copy Diagnostics",
          click: () => Menus.copyDiagnostics(),
        },
      ],
    },
    {
      type: "separator",
    },
    getSettingsMenu(Menus),
    getAppIconMenu(Menus),
    getPreferencesMenu(),
    getNotificationsMenu(Menus),
    ...(Menus.configGroup.startupConfig.multiAccount?.enabled
      ? [buildProfilesMenu(Menus)].filter(Boolean)
      : []),
    {
      type: "separator",
    },
    {
      label: "About",
      click: () => Menus.about(),
    },
    getHelpMenu(Menus),
    ...(Menus.configGroup.startupConfig.media?.video?.menuEnabled
      ? [
          {
            type: "separator",
          },
          getVideoMenu(Menus),
        ]
      : []),
    {
      type: "separator",
    },
    {
      label: "Quit (Clear Storage)",
      click: () => Menus.quit(true),
    },
    {
      label: "Quit",
      accelerator: "ctrl+Q",
      click: () => Menus.quit(),
    },
  ],
});

function getSettingsMenu(Menus) {
  return {
    label: "Settings",
    submenu: [
      buildThemesMenu(Menus),
      { type: "separator" },
      {
        label: "Save",
        click: () => Menus.saveSettings(),
      },
      {
        label: "Restore",
        click: () => Menus.restoreSettings(),
      },
      {
        type: "separator",
      },
      // The startup warning names the deprecated options; this turns that into
      // something the user can act on in one click (ADR-025, #2913).
      //
      // Caught rather than left to float: app/index.js exits the process on any
      // non-network unhandled rejection, so a failing dialog here would take
      // the app down. The reason is not logged, since it can carry local paths.
      {
        label: "Show Updated Config…",
        click: () =>
          Menus.showMigratedConfig().catch(() =>
            console.error("[Config] Could not show the updated config", {
              failed: true,
            }),
          ),
      },
      // Most config options are restart-only, so the file is the interface.
      // Its directory differs per packaging format (deb, snap, flatpak,
      // source), which is not something anyone should have to look up.
      {
        label: "Open config file",
        click: () => Menus.openConfigFile(),
      },
      {
        label: "Open config folder",
        click: () => Menus.openConfigFolder(),
      },
    ],
  };
}

function getAppIconMenu(Menus) {
  const hasCustomIcon = !!Menus.configGroup.startupConfig.tray.icon?.trim();
  return {
    label: "App Icon",
    submenu: [
      {
        label: "Choose App Icon…",
        click: () => Menus.chooseAppIcon(),
      },
      {
        label: "Also use it for the taskbar and launcher",
        type: "checkbox",
        visible: themeIcon.supported(),
        enabled: hasCustomIcon,
        checked:
          hasCustomIcon &&
          themeIcon.installed({ windowClass: Menus.configGroup.startupConfig.window.class }),
        click: () => Menus.toggleThemeIcon(),
      },
      {
        label: "Reset to default",
        enabled: hasCustomIcon,
        click: () => Menus.resetAppIcon(),
      },
    ],
  };
}

function getPreferencesMenu() {
  return {
    label: "Zoom",
    submenu: [
      { role: "resetZoom" },
      { role: "zoomIn" },
      { role: "zoomOut" },
      { role: "togglefullscreen" },
    ],
  };
}

function getNotificationsMenu(Menus) {
  return {
    label: "Notifications",
    submenu: [
      {
        label: "Disable All Notifications",
        type: "checkbox",
        checked: (Menus.configGroup.startupConfig.notifications.enabled === false),
        click: () => Menus.toggleDisableNotifications(),
      },
      {
        label: "Disable Notifications Sound",
        type: "checkbox",
        checked: (Menus.configGroup.startupConfig.notifications.sound.enabled === false),
        click: () => Menus.toggleDisableNotificationSound(),
      },
      {
        label: "Disable Sound when Not Available (e.g: busy, in a call)",
        type: "checkbox",
        checked:
          Menus.configGroup.startupConfig
            .notifications.sound.onlyWhenAvailable,
        click: () => Menus.toggleDisableNotificationSoundIfNotAvailable(),
      },
      {
        label: "Disables Window Flash on New Notifications",
        type: "checkbox",
        checked: (Menus.configGroup.startupConfig.notifications.windowFlash === false),
        click: () => Menus.toggleDisableNotificationWindowFlash(),
      },
      {
        label: "Disable Badge Count",
        type: "checkbox",
        checked: (Menus.configGroup.startupConfig.notifications.badgeCountEnabled === false),
        click: () => Menus.toggleDisableBadgeCount(),
      },
      {
        label: "Urgency",
        submenu: [
          {
            label: "Low",
            type: "checkbox",
            checked:
              Menus.configGroup.startupConfig.notifications.urgency ===
              "low",
            click: () => Menus.setNotificationUrgency("low"),
          },
          {
            label: "Normal",
            type: "checkbox",
            checked:
              Menus.configGroup.startupConfig.notifications.urgency ===
              "normal",
            click: () => Menus.setNotificationUrgency("normal"),
          },
          {
            label: "Critical",
            type: "checkbox",
            checked:
              Menus.configGroup.startupConfig.notifications.urgency ===
              "critical",
            click: () => Menus.setNotificationUrgency("critical"),
          },
        ],
      },
    ],
  };
}

function getHelpMenu(Menus) {
  return {
    label: "Help",
    submenu: [
      {
        label: "Teams for Linux Documentation",
        click: () => Menus.showDocumentation(),
      },
      {
        type: "separator",
      },
      {
        label: "Online Documentation",
        click: () =>
          shell.openExternal("https://support.office.com/en-us/teams"),
      },
      {
        label: "Github Project",
        click: () =>
          shell.openExternal(
            "https://github.com/IsmaelMartinez/teams-for-linux"
          ),
      },
      {
        label: "Microsoft Teams Support",
        click: () =>
          shell.openExternal(
            "https://answers.microsoft.com/en-us/msteams/forum"
          ),
      },
    ],
  };
}

function getVideoMenu(Menus) {
  return {
    label: "Video",
    submenu: [
      {
        label: "Force enable PiP mode for shared screen",
        click: () => {
          Menus.forcePip();
        },
      },
      {
        label: "Force toggle controls for all video elements",
        click: () => {
          Menus.forceVideoControls();
        },
      },
    ],
  };
}
