const {
  app,
  Menu,
  MenuItem,
  clipboard,
  dialog,
  nativeImage,
  ipcMain,
  shell,
  nativeTheme,
  webContents,
} = require("electron");
const fs = require("node:fs"),
  path = require("node:path");
const { fileURLToPath } = require("node:url");
const appMenu = require("./appMenu");
const buildProfilesMenu = require("./profilesMenu");
const {
  collectPartitionsToClear,
  clearStorageForPartitions,
} = require("../utils/storagePartitions");
const Tray = require("./tray");
const { markQuitting, clearQuitting } = require("../utils/quitGuard");
const TrayIconChooser = require("../browser/tools/trayIconChooser");
const themeIcon = require("./themeIcon");
const { SpellCheckProvider } = require("../spellCheckProvider");
const DocumentationWindow = require("../documentationWindow");
const GpuInfoWindow = require("../gpuInfoWindow");
const JoinMeetingDialog = require("../joinMeetingDialog");
const MeetingNavigation = require("./meetingNavigation");
const AddProfileDialog = require("../profileDialogs/addProfile");
const ManageProfileDialog = require("../profileDialogs/manageProfile");
const autoUpdaterModule = require("../autoUpdater");
const {
  writeMigratedConfig,
  MIGRATED_FILE,
} = require("../config/migrateFile");
const { collectDiagnostics, formatDiagnostics } = require("../diagnostics");
const configOptions = require("../config/options");
const { isMeetingJoinUrl } = require("../mainAppWindow/secondaryWindow");

let _Menus_onSpellCheckerLanguageChanged = new WeakMap();
class Menus {
  #meetingNavigation;
  #profileChangeHandler = null;
  #switcherOpenAddHandler = null;
  #switcherOpenManageHandler = null;

  #multiAccountOn() {
    return Boolean(
      this.profilesManager &&
        this.configGroup.startupConfig.multiAccount?.enabled
    );
  }

  constructor(
    window,
    configGroup,
    iconPath,
    connectionManager,
    profilesManager = null,
    getTeamsWebContents = () => window.webContents,
    getActivator = () => null,
    getTeamsUrl = () => configGroup.startupConfig.app.url
  ) {
    this.window = window;
    // Join Meeting and Return to Teams act on the surface this returns: the
    // root window by default, the active profile's view with multi-account.
    this.#meetingNavigation = new MeetingNavigation({
      getTarget: () => {
        const target = getTeamsWebContents();
        return target && !target.isDestroyed() ? target : window.webContents;
      },
      getConfig: () => this.configGroup.startupConfig,
      getActivator,
      getTeamsUrl,
      isMultiAccount: () => this.#multiAccountOn(),
      showWindow: () => {
        this.window.show();
        this.window.focus();
      },
      showError: (title, message) => dialog.showErrorBox(title, message),
    });
    this.iconPath = iconPath;
    this.configGroup = configGroup;
    this.connectionManager = connectionManager;
    this.profilesManager = profilesManager;
    this.allowQuit = false;
    // Set by mainAppWindow: resolves false when an app tab with unsaved work is kept.
    this.confirmTabsClosed = null;
    this.documentationWindow = new DocumentationWindow();
    this.gpuInfoWindow = new GpuInfoWindow();
    this.joinMeetingDialog = new JoinMeetingDialog(
      this.window,
      this.configGroup.startupConfig.urlHandling.meetupJoinRegEx
    );
    // Only allocate the Add-profile / Manage-profiles dialogs when multi-
    // account is enabled. The Profiles menu entries that trigger them are
    // themselves gated on the same flag, so with the flag off these objects
    // are never reachable from the UI.
    const multiAccountReady =
      this.profilesManager &&
      this.configGroup.startupConfig.multiAccount?.enabled;
    this.addProfileDialog = multiAccountReady
      ? new AddProfileDialog(this.window, this.profilesManager)
      : null;
    this.manageProfileDialog = multiAccountReady
      ? new ManageProfileDialog(this.window, this.profilesManager)
      : null;
    this.initialize();
  }

  get onSpellCheckerLanguageChanged() {
    return _Menus_onSpellCheckerLanguageChanged.get(this);
  }

  set onSpellCheckerLanguageChanged(value) {
    if (typeof value === "function") {
      _Menus_onSpellCheckerLanguageChanged.set(this, value);
    }
  }

  async quit(clearStorage = false) {
    this.allowQuit = true;
    markQuitting();

    clearStorage =
      clearStorage &&
      dialog.showMessageBoxSync(this.window, {
        buttons: ["Yes", "No"],
        title: "Quit",
        normalizeAccessKeys: true,
        defaultId: 1,
        cancelId: 1,
        message:
          "Are you sure you want to clear the storage before quitting? If you have storage.clearData set in the config, it will use that configuration.",
        type: "question",
      }) === 0;

    if (clearStorage) {
      // App tabs with unsaved work are asked first: once storage is cleared,
      // a Stay could not give the user their sign-in or data back.
      if (this.confirmTabsClosed && !(await this.confirmTabsClosed())) {
        this.cancelQuit();
        return;
      }
      // startupConfig, not configGroup: AppConfiguration keeps the parsed
      // config behind a getter, so reading an option straight off the instance
      // is always undefined and silently clears everything (#2860).
      const clearOptions = this.configGroup.startupConfig.storage.clearData;
      // Every profile owns its own partition, so clearing only the startup one
      // left each profile's cookies and tokens on disk (#2862).
      await clearStorageForPartitions(
        collectPartitionsToClear(
          this.configGroup.startupConfig.app.partition,
          this.profilesManager
        ),
        clearOptions,
        "on quit"
      );
    }

    this.window.close();
  }

  open() {
    if (!this.window.isVisible()) {
      this.window.show();
    }

    this.window.focus();
  }

  about() {
    const appInfo = [];
    appInfo.push(`teams-for-linux@${app.getVersion()}\n`);
    for (const prop in process.versions) {
      if (
        prop === "node" ||
        prop === "v8" ||
        prop === "electron" ||
        prop === "chrome"
      ) {
        appInfo.push(`${prop}: ${process.versions[prop]}`);
      }
    }
    dialog.showMessageBoxSync(this.window, {
      buttons: ["OK"],
      title: "About",
      normalizeAccessKeys: true,
      defaultId: 0,
      cancelId: 0,
      message: appInfo.join("\n"),
      type: "info",
    });
  }

  reload(show = true) {
    if (show) {
      this.window.show();
    }

    this.connectionManager.refresh(true);
  }

  debug() {
    this.window.openDevTools();
  }

  hide() {
    this.window.hide();
  }

  // Attach the menu appropriate for the menubar/multi-account configuration.
  // With `menubar: "hidden"` AND multi-account on, a menu stays ATTACHED with
  // only the bar hidden — the menu is the registration site for the pinned-
  // profile switch accelerators (Ctrl+Alt+1…5, see profilesMenu.js), and
  // `removeMenu()` would kill them along with the bar. It holds ONLY the
  // Profiles submenu though: attaching the full menu would also arm the rest
  // of its accelerators (Ctrl+Q, Ctrl+R, …) where a hidden menubar previously
  // had none (#2821). Falls back to `removeMenu()` if the Profiles menu
  // cannot be built (no profilesManager).
  #attachMenu(menu) {
    if (
      this.configGroup.startupConfig.window.menubar === "hidden" &&
      this.#multiAccountOn()
    ) {
      const template = [buildProfilesMenu(this)].filter(Boolean);
      if (template.length === 0) {
        this.window.removeMenu();
        return;
      }
      this.window.setMenu(Menu.buildFromTemplate(template));
      return;
    }
    this.window.setMenu(Menu.buildFromTemplate([menu]));
  }

  initialize() {
    const menu = appMenu(this);

    // With multi-account OFF the pre-feature `removeMenu()` behaviour is
    // untouched; otherwise #attachMenu picks the full or profiles-only menu.
    if (
      this.configGroup.startupConfig.window.menubar === "hidden" &&
      !this.#multiAccountOn()
    ) {
      this.window.removeMenu();
    } else {
      this.#attachMenu(menu);
      if (this.configGroup.startupConfig.window.menubar === "hidden") {
        this.window.setMenuBarVisibility(false);
      }
    }

    this.initializeEventHandlers();

    // Phase 1c.2: rebuild the menu when ProfilesManager state changes
    // (add/remove/switch/update) so the Profiles submenu and the active-
    // profile checkmark stay in sync. Listener subscription is gated on
    // the multi-account flag — with the flag off, ProfilesManager events
    // would never fire and the Profiles submenu is not in the template.
    if (
      this.profilesManager &&
      this.configGroup.startupConfig.multiAccount?.enabled
    ) {
      this.#profileChangeHandler = () => this.updateMenu();
      this.profilesManager.on("add", this.#profileChangeHandler);
      this.profilesManager.on("remove", this.#profileChangeHandler);
      this.profilesManager.on("switch", this.#profileChangeHandler);
      this.profilesManager.on("update", this.#profileChangeHandler);

      // The switcher pill (owned by ProfileViewManager) opens the Add / Manage
      // dialogs via IPC rather than holding its own dialog instances — these
      // reuse the exact same dialogs the Profiles menu uses. Both handlers
      // verify the sender is the switcher pill itself (the only legitimate
      // caller) so the untrusted Teams renderer can't pop these dialogs.
      this.#switcherOpenAddHandler = (event) => {
        if (isSwitcherPillSender(event)) this.addProfile();
      };
      this.#switcherOpenManageHandler = (event) => {
        if (isSwitcherPillSender(event)) this.manageProfiles();
      };
      // Switcher pill "Add profile…" link opens the existing Add-profile dialog.
      ipcMain.on("profile-switcher-open-add", this.#switcherOpenAddHandler);
      // Switcher pill "Manage profiles…" link opens the existing Manage dialog.
      ipcMain.on("profile-switcher-open-manage", this.#switcherOpenManageHandler);

      // Detach the listeners when the window is destroyed so the
      // long-lived ProfilesManager (a process-wide singleton) does not
      // hold references into a stale Menus instance if the window is
      // ever recreated. `once` because the window is destroyed exactly
      // once. Mirrors `ProfileViewManager.initialize`'s `mainWindow.once(
      // 'closed', () => this.dispose())` pattern from PR #2483.
      this.window.once("closed", () => {
        if (this.#profileChangeHandler) {
          this.profilesManager.off("add", this.#profileChangeHandler);
          this.profilesManager.off("remove", this.#profileChangeHandler);
          this.profilesManager.off("switch", this.#profileChangeHandler);
          this.profilesManager.off("update", this.#profileChangeHandler);
          this.#profileChangeHandler = null;
        }
        if (this.#switcherOpenAddHandler) {
          ipcMain.removeListener(
            "profile-switcher-open-add",
            this.#switcherOpenAddHandler
          );
          ipcMain.removeListener(
            "profile-switcher-open-manage",
            this.#switcherOpenManageHandler
          );
          this.#switcherOpenAddHandler = null;
          this.#switcherOpenManageHandler = null;
        }
      });
    }

    if (this.configGroup.startupConfig.tray.enabled) {
      this.tray = new Tray(
        this.window,
        menu.submenu,
        this.iconPath,
        this.configGroup.startupConfig
      );
      this.tray.initialize();
      this.#followThemeForTrayIcon();
    }
    this.spellCheckProvider = new SpellCheckProvider(this.window);
  }

  initializeEventHandlers() {
    app.on("before-quit", () => this.onBeforeQuit());
    this.window.on("close", (event) => this.onClose(event));
    this.window.webContents.on("context-menu", assignContextMenuHandler(this));
  }

  onBeforeQuit() {
    console.debug("before-quit");
    this.allowQuit = true;
  }

  // Whether closing the main window now ends the app instead of hiding it.
  quitsOnClose() {
    return Boolean(this.allowQuit || this.configGroup.startupConfig.window.closeOnCross);
  }

  // A quit was cancelled before the window closed (an app tab with unsaved
  // work was kept), so the next close hides to the tray again.
  cancelQuit() {
    this.allowQuit = false;
    clearQuitting();
  }

  onClose(event) {
    // An earlier handler kept the window open (app tabs asking about unsaved
    // work); the tray stays until the close really goes ahead.
    if (event.defaultPrevented) return;
    if (!this.allowQuit && !this.configGroup.startupConfig.window.closeOnCross) {
      console.debug("window close");
      event.preventDefault();
      if (this.configGroup.startupConfig.window.minimizeOnClose) {
        this.window.minimize();
      } else {
        this.hide();
      }
    } else {
      // Closing here ends the app (window.closeOnCross, or a Quit already under
      // way), so mark quitting before logging or closing to allow page unload
      // and suppress IPC log forwarding to disposing frames.
      markQuitting();
      console.debug("window close");
      this.tray?.close();
      this.window.webContents.session.flushStorageData();
    }
  }

  chooseAppIcon() {
    const result = dialog.showOpenDialogSync(this.window, {
      title: "Choose App Icon",
      filters: [{ name: "Images", extensions: ["png"] }],
      properties: ["openFile"],
    });
    if (result && result.length > 0) {
      const selectedPath = result[0];
      const image = nativeImage.createFromPath(selectedPath);
      if (image.isEmpty()) {
        dialog.showMessageBoxSync(this.window, {
          type: "error",
          title: "Choose App Icon",
          message: "That file could not be read as an image.",
          detail: selectedPath,
        });
        return;
      }
      this.configGroup.startupConfig.tray.icon = selectedPath;
      this.configGroup.legacyConfigStore.set("tray.icon", selectedPath);
      this.tray?.setBaseIconPath(this.#trayIconPath());
      this.#updateWindowIcon(selectedPath);
      if (themeIcon.supported()) {
        this.#askThemeIcon(image);
      }
      this.updateMenu();
    }
  }

  #askThemeIcon(image) {
    const opts = this.#themeIconOptions();
    const choice = dialog.showMessageBoxSync(this.window, {
      type: "question",
      title: "App Icon",
      message: "Also use it for the taskbar and launcher?",
      detail:
        "This copies the icon into your icon theme under ~/.local/share/icons. " +
        "It shows on the next start, on some desktops after you log in again. " +
        "You can change this later under App Icon.",
      buttons: ["Yes", "No"],
      defaultId: 0,
      cancelId: 1,
    });
    if (choice === 0) {
      themeIcon.install(image, opts);
    } else {
      themeIcon.remove(opts);
    }
  }

  toggleThemeIcon() {
    const opts = this.#themeIconOptions();
    if (themeIcon.installed(opts)) {
      themeIcon.remove(opts);
    } else {
      const image = nativeImage.createFromPath(this.configGroup.startupConfig.tray.icon);
      if (image.isEmpty()) {
        dialog.showMessageBoxSync(this.window, {
          type: "error",
          title: "App Icon",
          message: "The chosen icon could not be read as an image.",
          detail: "Choose it again under App Icon, then tick this box.",
        });
      } else {
        this.#installThemeIcon(image);
      }
    }
    this.updateMenu();
  }

  #themeIconOptions() {
    return { windowClass: this.configGroup.startupConfig.window.class };
  }

  #installThemeIcon(image) {
    if (!themeIcon.install(image, this.#themeIconOptions())) return;
    dialog.showMessageBoxSync(this.window, {
      type: "info",
      title: "App Icon",
      message: "The taskbar and launcher pick up the icon on the next start.",
      detail: "Some desktops only refresh it after you log in again.",
    });
  }

  resetAppIcon() {
    this.configGroup.startupConfig.tray.icon = "";
    this.configGroup.legacyConfigStore.set("tray.icon", "");
    const iconChooser = new TrayIconChooser(this.configGroup.startupConfig);
    const iconPath = iconChooser.getFile();
    this.tray?.setBaseIconPath(this.#trayIconPath());
    this.#updateWindowIcon(iconPath);
    themeIcon.remove(this.#themeIconOptions());
    this.updateMenu();
  }

  #trayIconPath() {
    return new TrayIconChooser(this.configGroup.startupConfig).getTrayFile(
      nativeTheme.shouldUseDarkColors,
    );
  }

  // Keeps the plain tray icon on the desktop theme, and tells the renderer to
  // redraw the badged one (trayIconRenderer.js).
  #followThemeForTrayIcon() {
    if (!this.configGroup.startupConfig.tray.iconDark?.trim()) return;
    nativeTheme.on("updated", () => {
      this.tray?.setBaseIconPath(this.#trayIconPath(), { keepBadge: true });
      // Main to renderer: the badge is drawn on a canvas, which main lacks.
      // Every page, because with multiple accounts each profile view draws
      // its own badge.
      for (const contents of webContents.getAllWebContents()) {
        contents.send("tray-theme-changed", nativeTheme.shouldUseDarkColors);
      }
    });
  }

  #updateWindowIcon(iconPath) {
    this.window.setIcon(TrayIconChooser.windowImage(iconPath));
    if (!app.dock) return;
    // The tray asset is 16px on macOS but the dock needs >=128px, so the
    // default is resolved separately here, exactly as startup does it.
    const custom = this.configGroup.startupConfig.tray.icon?.trim();
    const dockIconPath = custom
      ? custom
      : path.join(this.configGroup.startupConfig.appPath, "assets/icons/icon-256x256.png");
    const dockIcon = nativeImage.createFromPath(dockIconPath);
    app.dock.setIcon(
      dockIcon.getSize().width < 128
        ? dockIcon.resize({ width: 128, height: 128 })
        : dockIcon,
    );
  }

  saveSettings() {
    // Receive Teams settings from renderer to save to file
    ipcMain.once("get-teams-settings", saveSettingsInternal);
    this.window.webContents.send("get-teams-settings");
  }

  async showMigratedConfig() {
    const result = writeMigratedConfig(this.configGroup.configPath);
    const TITLE = "Updated Config";

    // Everything below prints option NAMES only. A config file carries broker
    // URLs, certificate paths and service URLs, and this text goes on screen
    // and into the log.
    const plain = {
      "no-config": "There is no config.json yet, so there is nothing to update.",
      "nothing-to-migrate": "Your config already uses the current option names.",
      "invalid-json":
        "config.json is not a readable JSON object, so it cannot be updated. Fix the file and try again.",
    };
    if (plain[result.status]) {
      await dialog.showMessageBox(this.window, {
        type: "info",
        title: TITLE,
        message: plain[result.status],
      });
      return;
    }

    if (result.status === "blocked") {
      await dialog.showMessageBox(this.window, {
        type: "warning",
        title: TITLE,
        message: "Nothing could be updated automatically.",
        detail: [
          "These options have new names, but the namespace they move into is",
          "already set to something that is not a group of settings:",
          ...result.skipped.map((name) => `  • ${name}`),
        ].join("\n"),
      });
      return;
    }

    if (result.status === "write-failed") {
      await dialog.showMessageBox(this.window, {
        type: "error",
        title: TITLE,
        message: "The updated config could not be written.",
        detail: result.error,
      });
      return;
    }

    const count = result.renamed.length;
    const detail = [
      `${count} ${count === 1 ? "option has" : "options have"} a new name:`,
      ...result.renamed.map((name) => `  • ${name}`),
      "",
      "Your config.json is untouched. Review the copy, then rename it over",
      "config.json when you are happy with it.",
      ...(result.skipped.length
        ? ["", "Left alone, because their namespace is already set to something else:",
           ...result.skipped.map((name) => `  • ${name}`)]
        : []),
      ...(result.warnings.length
        ? ["", "The copy needs a look first:", ...result.warnings.map((w) => `  • ${w}`)]
        : []),
    ].join("\n");

    const { response } = await dialog.showMessageBox(this.window, {
      type: result.warnings.length ? "warning" : "info",
      title: TITLE,
      // The directory too, so someone whose desktop has no handler for .json
      // can still find the file after "Open It" does nothing.
      message: `Written to ${MIGRATED_FILE} in ${result.dir}`,
      detail,
      buttons: ["Open It", "Close"],
      defaultId: 0,
      cancelId: 1,
    });
    if (response !== 0) return;

    // Electron resolves with a non-empty error string when the OS has no
    // handler; matching app/downloadManager, log only that it failed, since
    // the string can carry the path.
    const openError = await shell.openPath(result.file);
    if (openError) {
      console.warn("[Config] Could not open the updated config", { failed: true });
    }
  }

  restoreSettings() {
    // Acknowledge settings restoration completion from renderer
    ipcMain.once("set-teams-settings", restoreSettingsInternal);
    const settingsPath = path.join(
      app.getPath("userData"),
      "teams_settings.json"
    );
    if (fs.existsSync(settingsPath)) {
      this.window.webContents.send(
        "set-teams-settings",
        JSON.parse(fs.readFileSync(settingsPath))
      );
    } else {
      dialog.showMessageBoxSync(this.window, {
        message: "Settings file not found. Using default settings.",
        title: "Restore settings",
        type: "warning",
      });
    }
  }

  // Opens config.json in the user's default editor. The file usually does not
  // exist — startup logs "No config file found ... using default values" — and
  // shell.openPath on a missing path just returns an error string, so an empty
  // stub is written first. That also gives the user something to edit rather
  // than an empty buffer they have to save into the right place themselves.
  async openConfigFile() {
    const configFile = this.configGroup.configFilePath;
    try {
      if (!fs.existsSync(configFile)) {
        fs.mkdirSync(path.dirname(configFile), { recursive: true });
        fs.writeFileSync(configFile, "{}\n");
      }
    } catch (err) {
      this.#reportOpenFailure("config file", configFile, err.message);
      return;
    }
    await this.#openPath("config file", configFile);
  }

  async openConfigFolder() {
    await this.#openPath("config folder", this.configGroup.configPath);
  }

  async openThemesFolder() {
    const directory = path.join(this.configGroup.configPath, "themes");
    try {
      fs.mkdirSync(directory, { recursive: true });
      const error = await shell.openPath(directory);
      if (error) throw new Error("Could not open themes folder");
    } catch {
      console.warn("[Themes] Could not open themes folder");
      dialog.showErrorBox("Themes", "Could not open the themes folder.");
    }
  }

  async selectTheme(selection) {
    try {
      const changed = this.configGroup.setThemeSelection(selection);
      this.updateMenu();
      // An enabled config watcher already relaunches after this write.
      if (!changed || this.configGroup.isWatchingConfigFile) return;
      const { response } = await dialog.showMessageBox(this.window, {
        type: "info",
        title: "Theme saved",
        message: "Restart Teams for Linux to apply the selected theme.",
        buttons: ["Restart now", "Later"],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) {
        // app.exit skips the close handlers, so the app tabs are asked here.
        if (this.confirmTabsClosed && !(await this.confirmTabsClosed())) return;
        app.relaunch();
        app.exit(0);
      }
    } catch {
      this.updateMenu();
      console.warn("[Themes] Could not save theme selection");
      dialog.showErrorBox("Themes", "Could not save the theme selection. Check that config.json is valid and writable.");
    }
  }

  // shell.openPath resolves to an empty string on success and to the reason as
  // a string on failure — it does not reject — so the result has to be checked.
  async #openPath(what, target) {
    let reason;
    try {
      reason = await shell.openPath(target);
    } catch (err) {
      reason = err.message;
    }
    if (reason) {
      this.#reportOpenFailure(what, target, reason);
    }
  }

  #reportOpenFailure(what, target, reason) {
    console.error(`Failed to open ${what} at ${target}: ${reason}`);
    dialog.showMessageBoxSync(this.window, {
      message: `Could not open the ${what}.\n\n${target}\n\n${reason}`,
      title: "Open config",
      type: "error",
    });
  }

  addProfile() {
    this.addProfileDialog?.show();
  }

  manageProfiles() {
    this.manageProfileDialog?.show();
  }

  // Switch the active profile via ProfilesManager. The emitter then fires
  // `switch` and the menu rebuilds via the listener wired in initialize().
  // ProfileViewManager's own listener (in app/mainAppWindow/profileViewManager.js)
  // handles the actual WebContentsView visibility swap.
  switchProfile(id) {
    try {
      this.profilesManager.switch(id);
    } catch (error) {
      console.error("[Menus] switchProfile failed", {
        id,
        message: error.message,
      });
    }
  }

  updateMenu() {
    const menu = appMenu(this);
    this.#attachMenu(menu);
    // Re-assert the hidden bar: profile events rebuild the menu constantly
    // (add/update/switch/remove), and without this the rebuild would silently
    // restore a bar the user configured away. Gated on the flag so flag-off
    // behaviour stays byte-identical to pre-feature (where updateMenu also
    // re-attached the menu unconditionally).
    if (
      this.configGroup.startupConfig.window.menubar === "hidden" &&
      this.#multiAccountOn()
    ) {
      this.window.setMenuBarVisibility(false);
    }
    this.tray?.setContextMenu(menu.submenu);

    // Notify renderer process of config changes that affect renderer behavior
    // This allows menu toggles to take effect immediately without restart
    const { notifications, tray } = this.configGroup.startupConfig;
    this.window.webContents.send("config-changed", {
      notifications: {
        enabled: notifications.enabled,
        sound: {
          enabled: notifications.sound.enabled,
          onlyWhenAvailable: notifications.sound.onlyWhenAvailable,
        },
        windowFlash: notifications.windowFlash,
        badgeCountEnabled: notifications.badgeCountEnabled,
        urgency: notifications.urgency,
      },
      tray: { icon: tray.icon },
    });
  }

  toggleDisableNotifications() {
    this.configGroup.startupConfig.notifications.enabled =
      !this.configGroup.startupConfig.notifications.enabled;
    this.configGroup.legacyConfigStore.set("notifications.enabled",
      this.configGroup.startupConfig.notifications.enabled
    );
    this.updateMenu();
  }

  toggleDisableNotificationSound() {
    this.configGroup.startupConfig.notifications.sound.enabled =
      !this.configGroup.startupConfig.notifications.sound.enabled;
    this.configGroup.legacyConfigStore.set("notifications.sound.enabled",
      this.configGroup.startupConfig.notifications.sound.enabled
    );
    this.updateMenu();
  }

  toggleDisableNotificationSoundIfNotAvailable() {
    this.configGroup.startupConfig.notifications.sound.onlyWhenAvailable =
      !this.configGroup.startupConfig.notifications.sound.onlyWhenAvailable;
    this.configGroup.legacyConfigStore.set("notifications.sound.onlyWhenAvailable",
      this.configGroup.startupConfig.notifications.sound.onlyWhenAvailable
    );
    this.updateMenu();
  }

  toggleDisableNotificationWindowFlash() {
    this.configGroup.startupConfig.notifications.windowFlash =
      !this.configGroup.startupConfig.notifications.windowFlash;
    this.configGroup.legacyConfigStore.set("notifications.windowFlash",
      this.configGroup.startupConfig.notifications.windowFlash
    );
    this.updateMenu();
  }

  toggleDisableBadgeCount() {
    this.configGroup.startupConfig.notifications.badgeCountEnabled =
      !this.configGroup.startupConfig.notifications.badgeCountEnabled;
    this.configGroup.legacyConfigStore.set("notifications.badgeCountEnabled",
      this.configGroup.startupConfig.notifications.badgeCountEnabled
    );
    this.updateMenu();
  }

  setNotificationUrgency(value) {
    this.configGroup.startupConfig.notifications.urgency = value;
    this.configGroup.legacyConfigStore.set("notifications.urgency", value);
    this.updateMenu();
  }

  forcePip() {
    const script = `document.querySelectorAll('div[data-type="screen-sharing"] video').forEach(v => {v.removeAttribute("disablepictureinpicture"); v.requestPictureInPicture();})`;
    this.window.webContents.executeJavaScript(script, true);
  }

  forceVideoControls() {
    const script = `document.querySelectorAll('video').forEach(v => {v.removeAttribute("disablepictureinpicture"); v.toggleAttribute("controls");})`;
    this.window.webContents.executeJavaScript(script, true);
  }

  async joinMeeting() {
    let clipboardText = '';
    try {
      // Electron 44 moved the clipboard module onto the W3C Clipboard API, so
      // readText() resolves rather than returns.
      clipboardText = await clipboard.readText();
    } catch (error) {
      console.error('Error reading clipboard:', error);
    }

    this.joinMeetingDialog.show(clipboardText, (meetingUrl) => {
      this.joinMeetingWithUrl(meetingUrl);
    });
  }

  joinMeetingWithUrl(meetingUrl) {
    return this.#meetingNavigation.join(meetingUrl);
  }

  forgetMeetingOnRoot() {
    this.#meetingNavigation.forget(this.window.webContents);
  }

  returnToTeams() {
    return this.#meetingNavigation.returnToTeams();
  }

  showDocumentation() {
    this.documentationWindow.show();
  }

  showGpuInfo() {
    this.gpuInfoWindow.show();
  }

  // The user's own config.json, for the diagnostics report. A missing or
  // unreadable file is a fact worth reporting, not an error to surface here.
  #readConfigFileForDiagnostics() {
    try {
      return JSON.parse(fs.readFileSync(this.configGroup.configFilePath, "utf8"));
    } catch {
      return null;
    }
  }

  /**
   * Debug > Copy Diagnostics: puts a report for bug reports on the clipboard.
   * The report holds versions, session and GPU facts, memory use and the
   * names of the options set, never their free-text values (app/diagnostics).
   */
  async copyDiagnostics() {
    try {
      const facts = await collectDiagnostics({
        app,
        config: this.configGroup.startupConfig,
        configFile: this.#readConfigFileForDiagnostics(),
        configOptions,
        profileCount: this.#multiAccountOn() ? this.profilesManager.list().length : null,
      });
      clipboard.writeText(formatDiagnostics(facts));
    } catch (err) {
      console.error("[Diagnostics] Could not build the report", { message: err.message });
      dialog.showErrorBox("Diagnostics", "Could not build the diagnostics report.");
      return;
    }
    // The report is already on the clipboard; a failed notice is not worth surfacing.
    await dialog.showMessageBox(this.window, {
      type: "info",
      buttons: ["OK"],
      title: "Diagnostics",
      message: "Diagnostics copied to the clipboard.",
      detail:
        "Paste them into your bug report. They list versions, your desktop session, GPU and memory use, and the names of the options you set. Text values from your config file are left out, but please read the report before you post it.",
    }).catch(() => {});
  }

  setQuickChatManager(quickChatManager) {
    this.quickChatManager = quickChatManager;
  }

  setSecondaryWindow(secondaryWindow) {
    this.secondaryWindow = secondaryWindow;
  }

  openSecondaryWindow() {
    this.secondaryWindow?.open();
  }

  // The spelling and edit entries, acting on `window` instead of the main one.
  attachContextMenu(window) {
    window.webContents.on("context-menu", (event, params) =>
      assignContextMenuHandler({
        window,
        spellCheckProvider: this.spellCheckProvider,
        onSpellCheckerLanguageChanged: this.onSpellCheckerLanguageChanged,
      })(event, params)
    );
  }

  showQuickChat() {
    if (this.quickChatManager?.isEnabled()) {
      this.quickChatManager.toggle();
    }
  }

  checkForUpdates() {
    autoUpdaterModule.checkForUpdates();
  }
}

// The switcher pill is the only legitimate sender of the profile-switcher-*
// open-dialog channels. Verify the sender actually loaded our local
// switcher.html — `file:` protocol AND an exact absolute-path match — rather
// than trusting a pathname suffix, so a remote page served at
// `…/profileSwitcher/switcher.html` cannot pop the dialogs (#2661 review).
const SWITCHER_HTML_PATH = path.join(
  __dirname,
  "..",
  "profileSwitcher",
  "switcher.html"
);

function isSwitcherPillSender(event) {
  const senderUrl = event.sender?.getURL?.() || "";
  if (!senderUrl.startsWith("file:")) return false;
  try {
    return fileURLToPath(senderUrl) === SWITCHER_HTML_PATH;
  } catch {
    return false;
  }
}

function saveSettingsInternal(_event, arg) {
  fs.writeFileSync(
    path.join(app.getPath("userData"), "teams_settings.json"),
    JSON.stringify(arg)
  );
  dialog.showMessageBoxSync(this.window, {
    message: "Settings have been saved successfully!",
    title: "Save settings",
    type: "info",
  });
}

function restoreSettingsInternal(_event, arg) {
  if (arg) {
    dialog.showMessageBoxSync(this.window, {
      message: "Settings have been restored successfully!",
      title: "Restore settings",
      type: "info",
    });
  }
}

function assignContextMenuHandler(menus) {
  return (_event, params) => {
    const menu = new Menu();

    assignReplaceWordHandler(params, menu, menus);
    assignAddToDictionaryHandler(params, menu, menus);

    if (menu.items.length > 0) {
      menu.popup();
    }
  };
}

function assignReplaceWordHandler(params, menu, menus) {
  for (const suggestion of params.dictionarySuggestions) {
    menu.append(
      new MenuItem({
        label: suggestion,
        click: () => menus.window.webContents.replaceMisspelling(suggestion),
      })
    );
  }
}

function assignAddToDictionaryHandler(params, menu, menus) {
  if (params.misspelledWord) {
    menu.append(
      new MenuItem({
        label: "Add to dictionary",
        click: () =>
          menus.window.webContents.session.addWordToSpellCheckerDictionary(
            params.misspelledWord
          ),
      })
    );

    menu.append(
      new MenuItem({
        type: "separator",
      })
    );
  }

  addTextEditMenuItems(params, menu, menus);
}

function addTextEditMenuItems(params, menu, menus) {
  if (params.isEditable) {
    buildEditContextMenu(menu, menus);
  } else if (params.linkURL !== "") {
    menu.append(
      new MenuItem({
        label: "Copy",
        click: () => clipboard.writeText(params.linkURL),
      })
    );
    if (menus.secondaryWindow && isMeetingJoinUrl(params.linkURL)) {
      menu.append(
        new MenuItem({
          label: "Join in secondary window",
          // Refused while a call runs there; show that window instead.
          click: () =>
            menus.secondaryWindow.openMeeting(params.linkURL) || menus.secondaryWindow.open(),
        })
      );
    }
  }
}

function buildEditContextMenu(menu, menus) {
  menu.append(
    new MenuItem({
      role: "cut",
    })
  );

  menu.append(
    new MenuItem({
      role: "copy",
    })
  );

  menu.append(
    new MenuItem({
      role: "paste",
    })
  );

  addSpellCheckMenuItems(menu, menus);
}

function addSpellCheckMenuItems(menu, menus) {
  menu.append(
    new MenuItem({
      type: "separator",
    })
  );

  menu.append(
    new MenuItem({
      label: "Writing Languages",
      submenu: createSpellCheckLanguagesMenu(menus),
    })
  );
}

function createSpellCheckLanguagesMenu(menus) {
  const activeLanguages =
    menus.window.webContents.session.getSpellCheckerLanguages();
  const splChkMenu = new Menu();
  for (const group of menus.spellCheckProvider.supportedListByGroup) {
    const subMenu = new Menu();
    splChkMenu.append(
      new MenuItem({
        label: group.key,
        submenu: subMenu,
      })
    );
    for (const language of group.list) {
      subMenu.append(createLanguageMenuItem(language, activeLanguages, menus));
    }
  }

  createSpellCheckLanguagesNoneMenuEntry(splChkMenu, menus);

  return splChkMenu;
}

function createSpellCheckLanguagesNoneMenuEntry(menu, menus) {
  menu.append(
    new MenuItem({
      type: "separator",
    })
  );
  menu.append(
    new MenuItem({
      label: "None",
      click: () => chooseLanguage(null, menus),
    })
  );
}

function createLanguageMenuItem(language, activeLanguages, menus) {
  return new MenuItem({
    label: language.language,
    type: "checkbox",
    id: language.code,
    checked: activeLanguages.includes(language.code),
    click: (menuItem) => chooseLanguage(menuItem, menus),
  });
}

function chooseLanguage(item, menus) {
  const activeLanguages =
    menus.window.webContents.session.getSpellCheckerLanguages();
  if (item) {
    if (item.checked) {
      addToList(activeLanguages, item.id);
    } else {
      removeFromList(activeLanguages, item.id);
    }
  }

  const changes = menus.spellCheckProvider.setLanguages(
    item ? activeLanguages : []
  );

  if (menus.onSpellCheckerLanguageChanged) {
    menus.onSpellCheckerLanguageChanged(changes);
  }
}

function removeFromList(list, item) {
  const itemIndex = list.findIndex((l) => l === item);
  if (itemIndex >= 0) {
    list.splice(itemIndex, 1);
  }

  return list;
}

function addToList(list, item) {
  const itemIndex = list.findIndex((l) => l === item);
  if (itemIndex < 0) {
    list.push(item);
  }

  return list;
}

exports = module.exports = Menus;
