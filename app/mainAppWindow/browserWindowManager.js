const {
  app,
  BrowserWindow,
  ipcMain,
  nativeTheme,
  powerSaveBlocker,
  session,
} = require("electron");
const path = require("node:path");
const { spawn } = require("node:child_process");
const webauthnBackend = require("../webauthn/backendStatus");
const windowStateKeeper = require("electron-window-state");
const { StreamSelector } = require("../screenSharing");
const TrayIconChooser = require("../browser/tools/trayIconChooser");
const IncomingCallToast = require("../incomingCallToast");
const {
  collectPartitionsToClear,
  clearStorageForPartitions,
} = require("../utils/storagePartitions");
const {
  isIntegratedTitleBar,
  titleBarWindowOptions,
  sanitizeOverlayUpdate,
} = require("./titleBar");

const MIN_WINDOW_WIDTH = 400;
const MIN_WINDOW_HEIGHT = 300;
// Leave a margin above the 180 seconds Teams allows for a queue's AgentAlertTime.
const INCOMING_CALL_TIMEOUT_MS = 200_000;

class BrowserWindowManager {
  // Last overlay report from each renderer, by webContents id. With several
  // accounts open, every profile view reports, so only the visible account's
  // report is applied, and switching accounts applies the new one's.
  #overlayReports = new Map();
  #wakeLockHolders = new Set();
  #activateProfile = null;
  #restoreWindow = null;
  #incomingCall = null;

  constructor(properties) {
    this.config = properties.config;
    this.iconChooser = properties.iconChooser;
    // Optional: only the startup clear reads it.
    this.profilesManager = properties.profilesManager ?? null;
    // Whether any renderer is in a call (callRegistry.js, wired in index.js).
    this.isAnyCallActive = properties.isAnyCallActive ?? (() => false);
    this.blockerId = null;
    this.window = null;
    this.incomingCallCommandProcess = null;
    this.incomingCallToast = null;
  }

  /**
   * Get screen lock inhibition method from config.
   * @returns {string} "Electron" or "WakeLockSentinel"
   */
  get screenLockInhibitionMethod() {
    return this.config?.screenSharing?.lockInhibitionMethod ?? "Electron";
  }

  async createWindow() {
    const windowState = windowStateKeeper({
      defaultWidth: 0,
      defaultHeight: 0,
    });

    if (this.config.storage.clearData) {
      // Every profile owns its own partition, so clearing only the startup one
      // left each profile's cookies and tokens on disk (#2866).
      await clearStorageForPartitions(
        collectPartitionsToClear(this.config.app.partition, this.profilesManager),
        this.config.storage.clearData,
        "on startup"
      );
    }

    this.window = this.createNewBrowserWindow(windowState);
    this.assignEventHandlers();

    windowState.manage(this.window);

    if (process.env.E2E_TESTING !== 'true') {
      this.window.eval = globalThis.eval = function () {
        throw new Error("Sorry, this app does not support window.eval().");
      };
    }

    this.incomingCallToast = this.createIncomingCallToast();

    return this.window;
  }

  /**
   * The toast is a hidden window that stays loaded for the whole session, and
   * a window costs a renderer process. `incomingCalls.toast` is off by default
   * and read once at startup, so the window is only built for users who turned
   * it on.
   * @returns {IncomingCallToast|null}
   */
  createIncomingCallToast() {
    if (!this.config.incomingCalls?.toast) return null;
    return new IncomingCallToast((action) => {
      this.performIncomingCallAction(action, { showWindow: true });
    });
  }

  /**
   * Converts an icon path to a nativeImage.
   * On Linux/KDE, the BrowserWindow icon must be a nativeImage for proper
   * display in the window list/panel (similar to tray icon fix in #2096).
   * @param {string} iconPath - Path to the icon file
   * @returns {Electron.NativeImage|undefined} The native image or undefined if no path
   */
  getIconImage(iconPath) {
    return iconPath ? TrayIconChooser.windowImage(iconPath) : undefined;
  }

  /**
   * The opt-in secondary window (secondaryWindow.js): same session and preload,
   * told its role so the once-per-app tools stay with the main window. It keeps
   * the system title bar, since the integrated one is driven by such a tool.
   */
  createSecondaryWindow() {
    const windowState = windowStateKeeper({
      defaultWidth: 1100,
      defaultHeight: 750,
      file: "secondary-window-state.json",
    });
    const options = this.windowOptions(windowState);
    options.webPreferences.additionalArguments = [
      ...options.webPreferences.additionalArguments,
      "--tfl-window-role=secondary",
    ];
    const window = new BrowserWindow(options);
    windowState.manage(window);
    return window;
  }

  createNewBrowserWindow(windowState) {
    return new BrowserWindow({
      ...this.windowOptions(windowState),
      ...titleBarWindowOptions(this.config, nativeTheme.shouldUseDarkColors),
    });
  }

  windowOptions(windowState) {
    return {
      title: "Teams for Linux",
      x: windowState.x,
      y: windowState.y,

      width: windowState.width,
      height: windowState.height,
      // electron-window-state accepts any positive size, so a window that was
      // saved at 1x1 came back at 1x1 with no edge left to drag (#2996).
      // Electron clamps both the restored size and later resizes to these.
      minWidth: MIN_WINDOW_WIDTH,
      minHeight: MIN_WINDOW_HEIGHT,
      backgroundColor: nativeTheme.shouldUseDarkColors ? "#302a75" : "#fff",

      show: false,
      autoHideMenuBar: this.config.window.menubar === "auto",
      icon: this.iconChooser ? this.getIconImage(this.iconChooser.getFile()) : undefined,
      frame: this.config.window.frame,

      webPreferences: {
        partition: this.config.app.partition,
        preload: path.join(__dirname, "..", "browser", "preload.js"),
        plugins: true,
        spellcheck: true,
        webviewTag: false,
        // SECURITY: Disabled for Teams DOM access, compensated by IPC validation
        contextIsolation: false,  // Required for ReactHandler DOM access
        nodeIntegration: false,   // Secure: preload scripts don't need this
        sandbox: false,           // Required for system API access
        // Read synchronously by the preload to hide WebAuthn from the page
        // when no security-key backend will answer (backendStatus.js).
        additionalArguments: webauthnBackend.rendererArguments(this.config),
      },
    };
  }

  assignEventHandlers() {
    // Handle screen sharing source selection from user
    ipcMain.on("select-source", this.assignSelectSourceHandler());
    this.addWakeLockHolder(this.window.webContents);
    // Handle incoming call notification created
    ipcMain.handle(
      "incoming-call-created",
      this.assignOnIncomingCallCreatedHandler()
    );
    // Handle incoming call notification ended
    ipcMain.handle(
      "incoming-call-ended",
      this.assignOnIncomingCallEndedHandler()
    );
    // Notify when a call is connected
    ipcMain.handle("call-connected", this.assignOnCallConnectedHandler());
    // Notify when a call is disconnected
    ipcMain.handle("call-disconnected", this.assignOnCallDisconnectedHandler());
    if (isIntegratedTitleBar(this.config)) {
      // Match the window controls to the Teams top bar's height and colour (integrated title bar)
      ipcMain.on("title-bar-overlay-update", this.assignTitleBarOverlayHandler());
      this.profilesManager?.on?.("switch", () => this.applyActiveTitleBarOverlay());
    }
  }

  assignTitleBarOverlayHandler() {
    return (event, payload) => {
      const update = sanitizeOverlayUpdate(payload);
      if (!update) {
        return;
      }
      const sender = event?.sender;
      if (sender && typeof sender.id === "number") {
        if (!this.#overlayReports.has(sender.id)) {
          sender.once?.("destroyed", () => this.#overlayReports.delete(sender.id));
        }
        this.#overlayReports.set(sender.id, { update, session: sender.session });
      }
      if (!sender || this.isActiveTitleBarSession(sender.session)) {
        this.setTitleBarOverlay(update);
      }
    };
  }

  // Without multi-account there is only the root window, so every report is
  // the visible one. With it, a report counts only if it comes from the
  // active profile's partition.
  isActiveTitleBarSession(senderSession) {
    if (!this.config.multiAccount?.enabled || !this.profilesManager) {
      return true;
    }
    const active = this.profilesManager.getActive?.();
    if (!active?.partition) {
      return true;
    }
    return senderSession === session.fromPartition(active.partition);
  }

  applyActiveTitleBarOverlay() {
    for (const { update, session: reportSession } of this.#overlayReports.values()) {
      if (this.isActiveTitleBarSession(reportSession)) {
        this.setTitleBarOverlay(update);
        return;
      }
    }
  }

  setTitleBarOverlay(update) {
    if (!this.window || this.window.isDestroyed()) {
      return;
    }
    try {
      this.window.setTitleBarOverlay(update);
    } catch (err) {
      console.warn("[TITLE_BAR] Could not update the window controls", { error: err.message });
    }
  }

  assignSelectSourceHandler() {
    return (event) => {
      const streamSelector = new StreamSelector(this.window);
      streamSelector.show((source) => {
        // On window close the sender is already gone when the picker cancels.
        if (event.sender.isDestroyed()) return;
        event.reply("select-source", source);
      });
    };
  }

  disableScreenLockElectron() {
    if (this.blockerId == null) {
      this.blockerId = powerSaveBlocker.start("prevent-display-sleep");
      console.debug(
        `Power save is disabled using ${this.screenLockInhibitionMethod} API.`
      );
      return true;
    }
    return false;
  }

  /**
   * Let a Teams surface (the root window, a profile's view) hold the wake lock.
   * Only a visible document can, and the call's own may be hidden behind another
   * profile. So during a call every surface is asked, and the one on screen holds
   * the lock (browser/tools/wakeLock.js).
   */
  addWakeLockHolder(webContents) {
    if (this.screenLockInhibitionMethod !== "WakeLockSentinel") return;
    this.#wakeLockHolders.add(webContents);
    webContents.once("destroyed", () => this.#wakeLockHolders.delete(webContents));
    // A new document knows nothing of a call that is already running.
    webContents.on("did-finish-load", () => {
      if (this.isAnyCallActive()) webContents.send("enable-wakelock");
    });
  }

  #sendToWakeLockHolders(channel) {
    for (const webContents of this.#wakeLockHolders) {
      if (!webContents.isDestroyed()) webContents.send(channel);
    }
  }

  disableScreenLockWakeLockSentinel() {
    this.#sendToWakeLockHolders("enable-wakelock");
    console.debug(
      `Power save is disabled using ${this.screenLockInhibitionMethod} API.`
    );
    return true;
  }

  enableScreenLockElectron() {
    if (this.blockerId != null && powerSaveBlocker.isStarted(this.blockerId)) {
      console.debug(
        `Power save is restored using ${this.screenLockInhibitionMethod} API`
      );
      powerSaveBlocker.stop(this.blockerId);
      this.blockerId = null;
      return true;
    }
    return false;
  }

  enableScreenLockWakeLockSentinel() {
    this.#sendToWakeLockHolders("disable-wakelock");
    console.debug(
      `Power save is restored using ${this.screenLockInhibitionMethod} API`
    );
    return true;
  }

  /**
   * Sanitizes a string argument for use in spawn() command arguments.
   * Ensures the value is a string, limits its length to prevent abuse, and
   * never lets it start with a hyphen-minus, so text from the page cannot be
   * read by the configured command as an option.
   */
  sanitizeCommandArg(value) {
    if (typeof value !== 'string') return '';
    // Limit argument length, then keep only letters, numbers, marks, spaces and
    // punctuation. This drops control characters and shell metacharacters
    // (backticks, $, |, ~, ^, =, +, <, >) in case the configured command is a
    // shell script that mishandles its arguments.
    const trimmed = value.substring(0, 500);
    const filtered = trimmed.replaceAll(/[^\p{L}\p{N}\p{M}\p{Zs}\p{P}]/gu, '');
    // Strip leading hyphens only after filtering, so a control character in
    // front of a dash cannot hide it from this check. A "--" separator is not
    // inserted instead because it would shift the positional arguments
    // ($1 $2 $3) that existing user scripts read.
    return filtered.replace(/^-+/, '');
  }

  assignOnIncomingCallCreatedHandler() {
    return async (e, data) => {
      this.#watchIncomingCall(e?.sender, data?.details?.callId);
      if (this.config.incomingCalls?.command) {
        if (this.incomingCallCommandProcess) this.handleOnIncomingCallEnded();
        const commandArgs = [
          ...this.config.incomingCalls.commandArgs,
          this.sanitizeCommandArg(data.caller),
          this.sanitizeCommandArg(data.text),
          this.sanitizeCommandArg(data.image),
        ];
        this.incomingCallCommandProcess = spawn(
          this.config.incomingCalls.command,
          commandArgs
        );
        this.incomingCallCommandProcess.on('error', (err) => {
          console.error('[IncomingCall] Failed to execute incoming call command', { code: err.code });
          this.incomingCallCommandProcess = null;
        });
      }
      try {
        this.incomingCallToast?.show(data);
      } catch {
        console.warn("[IncomingCall] Failed to show the incoming call notification");
      }
      app.emit('teams-incoming-call-started', data?.details);
    };
  }

  #watchIncomingCall(sender, callId) {
    // A queue can send another toast with more caller details. Only distinct
    // IDs tell us a new call arrived before the old one was dismissed.
    const previous = this.#incomingCall;
    if (previous?.callId && callId && previous.callId !== callId) {
      this.#endIncomingCall(previous.sender);
    } else {
      previous?.dispose();
    }

    const end = () => this.#endIncomingCall(sender);
    sender?.once?.("did-navigate", end);
    sender?.once?.("destroyed", end);
    // A missed dismissal otherwise leaves D-Bus and MQTT ringing indefinitely.
    const timer = setTimeout(end, INCOMING_CALL_TIMEOUT_MS);
    timer.unref();
    this.#incomingCall = {
      sender,
      callId,
      dispose() {
        clearTimeout(timer);
        sender?.removeListener?.("did-navigate", end);
        sender?.removeListener?.("destroyed", end);
      },
    };
  }

  #endIncomingCall(sender) {
    const ring = this.#incomingCall;
    if (!ring || (ring.sender && ring.sender !== sender)) return;
    ring.dispose();
    this.#incomingCall = null;
    // A closed toast must not prevent D-Bus and MQTT from seeing the end.
    try {
      this.handleOnIncomingCallEnded();
    } catch {
      console.warn("[IncomingCall] Failed to clean up the incoming call notification");
    }
    try {
      app.emit('teams-incoming-call-ended');
    } catch {
      console.warn("[IncomingCall] Failed to notify listeners that ringing ended");
    }
  }

  assignOnIncomingCallEndedHandler() {
    return async (e) => this.#endIncomingCall(e?.sender);
  }

  /**
   * Multi-account: how to bring the ringing profile to the front when its call
   * is accepted. Must not throw (see `createProfileActivator`).
   * @param {(webContents: Electron.WebContents, options: {focus: boolean}) => boolean} activate
   * @param {() => void} restoreWindow shows the window when it is minimised or
   *   in the tray. Only for a click on the toast: a headset or an automation
   *   that answers over D-Bus or MQTT has not asked for a window.
   */
  setProfileActivator(activate, restoreWindow) {
    this.#activateProfile = activate;
    this.#restoreWindow = restoreWindow;
  }

  performIncomingCallAction(action, { showWindow = false } = {}) {
    if (!["ACCEPT_AUDIO", "ACCEPT_VIDEO", "DECLINE"].includes(action) || !this.#incomingCall) return false;
    try {
      const target = this.#incomingCall.sender ?? this.window?.webContents;
      if (!target || target.isDestroyed()) return false;
      // The call opens in the view that rings, which may be hidden behind another profile.
      if (action !== "DECLINE") {
        this.#activateProfile?.(target, { focus: showWindow });
        if (showWindow) this.#restoreWindow?.();
      }
      target.send("incoming-call-action", action);
      return true;
    } catch (error) {
      console.warn("[IncomingCall] Failed to dispatch call action", { message: error.message });
      return false;
    }
  }

  handleOnIncomingCallEnded() {
    if (this.incomingCallCommandProcess) {
      this.incomingCallCommandProcess.kill("SIGTERM");
      this.incomingCallCommandProcess = null;
    }
    this.incomingCallToast?.hide();
  }

  assignOnCallConnectedHandler() {
    return async (event) => {
      this.#endIncomingCall(event?.sender);
      const result = this.screenLockInhibitionMethod === "Electron"
        ? this.disableScreenLockElectron()
        : this.disableScreenLockWakeLockSentinel();

      app.emit('teams-call-connected', event?.sender ?? null);
      return result;
    };
  }

  /**
   * Release the screen-lock inhibition of a call that ended. Also called
   * without a disconnect event, when the last call left by a reload or a
   * destroyed renderer: the blocker would otherwise stay until the app quits.
   *
   * There is one inhibition for the whole app, so it stays while any other
   * renderer is still in a call.
   */
  releaseScreenLock() {
    if (this.isAnyCallActive()) return false;
    if (this.screenLockInhibitionMethod === "Electron") {
      return this.enableScreenLockElectron();
    }
    return this.enableScreenLockWakeLockSentinel();
  }

  assignOnCallDisconnectedHandler() {
    return async (event) => {
      // Announce first: a listener drops this call from the registry that
      // releaseScreenLock asks whether another call is still active.
      try {
        app.emit('teams-call-disconnected', event?.sender ?? null);
      } finally {
        this.releaseScreenLock();
      }
    };
  }
}

module.exports = BrowserWindowManager;
