/**
 * The opt-in secondary window (ADR-032, `secondaryWindow.enabled`): a second
 * Teams document on the main window's session, so a call can stay in one window
 * while the other is used for chat. At most one exists. It opens on demand and
 * closing it only closes it.
 *
 * This file owns the window's lifecycle. What a Teams window needs attached
 * (window-open policy, navigation lock, screen sharing, ...) comes in through
 * `wire`, so index.js applies the same handlers to both windows.
 */

const { isTeamsHost } = require("../helpers/teamsHosts");

// `urlHandling.meetupJoinRegEx` also matches chat, channel and file links.
// Those belong with the rest of Teams, so only links that join a meeting go to
// the secondary window. The host is checked here because not every caller has:
// the page loads with the Microsoft sign-in.
function isMeetingJoinUrl(url) {
  try {
    const { protocol, hostname, pathname, searchParams } = new URL(url);
    if (protocol !== "https:" || !isTeamsHost(hostname)) return false;
    return /^\/(?:meet|l\/meetup-join|l\/meeting)\//.test(pathname) || searchParams.has("meetingjoin");
  } catch {
    return false;
  }
}

/** Multi-account is out of scope for now: which profile would it belong to? */
function isSecondaryWindowEnabled(config) {
  return Boolean(config.secondaryWindow?.enabled && !config.multiAccount?.enabled);
}

class SecondaryWindow {
  #config;
  #createWindow;
  #createConnectionManager;
  #connectionManager = null;
  #starts = 0;
  #wire;
  #isInCall;
  #onPageLost;
  #confirmLeaveCall;
  #window = null;
  #webContents = null;
  // Every renderer this window ever had: the last events of a closed one still
  // have to be told apart from the main window's.
  #owned = new WeakSet();

  /**
   * @param {object} deps
   * @param {object} deps.config
   * @param {() => Electron.BrowserWindow} deps.createWindow
   * @param {() => object} deps.createConnectionManager - A ConnectionManager for
   *   this window's use alone
   * @param {(window: Electron.BrowserWindow) => void} deps.wire - Attaches the
   *   Teams handlers to a new window, before it loads anything
   * @param {(webContentsId: number) => boolean} deps.isInCall
   * @param {(webContents: Electron.WebContents, wasInCall: boolean) => void} deps.onPageLost -
   *   The window closed, its renderer crashed or its page was replaced, so
   *   nothing reported the end of its call, share or camera
   * @param {(window: Electron.BrowserWindow) => boolean} deps.confirmLeaveCall -
   *   Asked when the page objects to unloading, which Teams does during a call
   */
  constructor({ config, createWindow, createConnectionManager, wire, isInCall, onPageLost, confirmLeaveCall }) {
    this.#config = config;
    this.#createWindow = createWindow;
    this.#createConnectionManager = createConnectionManager;
    this.#wire = wire;
    this.#isInCall = isInCall;
    this.#onPageLost = onPageLost;
    this.#confirmLeaveCall = confirmLeaveCall;
  }

  owns(webContents) {
    return this.#owned.has(webContents);
  }

  /** The window while it holds a call, else null. */
  get windowInCall() {
    return this.#window && this.#isInCall(this.#webContents.id) ? this.#window : null;
  }

  /**
   * Open the window, or bring the open one forward.
   * @param {{ url?: string, focus?: boolean }} [options] - `focus: false`
   *   leaves the keyboard where it is, for an open the user did not ask for
   */
  open({ url, focus = true } = {}) {
    if (this.#window) {
      if (url) this.#load(url);
    } else {
      this.#create(url);
    }
    if (!focus) {
      this.#window.showInactive();
      return;
    }
    if (this.#window.isMinimized()) this.#window.restore();
    this.#window.show();
    this.#window.focus();
  }

  /**
   * Open a meeting link here. Refused while this window is in a call, which
   * the navigation would end; the caller then treats it as before.
   * @returns {boolean} whether the link was taken
   */
  openMeeting(url) {
    if (!isMeetingJoinUrl(url)) return false;
    if (this.windowInCall) return false;
    this.open({ url });
    return true;
  }

  /** Follow a link clicked in this window, as the main window does with its own. */
  navigate(url) {
    if (this.#window) this.#load(url);
  }

  reload() {
    this.#connectionManager?.refresh(true);
  }

  #create(url) {
    const window = this.#createWindow();
    const { webContents } = window;
    const { id } = webContents;
    this.#window = window;
    this.#webContents = webContents;
    this.#owned.add(webContents);

    // Registered before the call registry's own listener, which forgets the call.
    // A crashed renderer keeps its webContents, so it needs its own listener.
    const pageLost = () => this.#onPageLost(webContents, this.#isInCall(id));
    webContents.once("destroyed", pageLost);
    webContents.on("render-process-gone", pageLost);
    webContents.on("did-navigate", pageLost);
    // Without an answer Electron cancels the close and the window seems stuck.
    // While quitting, utils/quitGuard.js has already let the page unload.
    webContents.on("will-prevent-unload", (event) => {
      if (!event.defaultPrevented && this.#confirmLeaveCall(window)) event.preventDefault();
    });
    window.once("closed", () => {
      this.#connectionManager.cleanup();
      this.#connectionManager = null;
      this.#window = null;
      this.#webContents = null;
    });

    this.#wire(window);
    this.#start(url);
  }

  // Wait for the network, load `url` and retry failures. A new manager each
  // time: one still waiting with an older URL finds itself replaced and gives
  // up, without taking the network recovery of the newer page with it.
  #start(url) {
    this.#connectionManager?.cleanup();
    this.#connectionManager = this.#createConnectionManager();
    this.#starts += 1;
    const start = this.#starts;
    this.#connectionManager.start(url, {
      window: this.#window,
      config: this.#config,
      isStale: () => start < this.#starts,
    });
  }

  #load(url) {
    if (!this.#webContents.getURL()) {
      this.#start(url);
      return;
    }
    // The page redirecting the load rejects it (ERR_ABORTED). Only the code is
    // logged: the message carries the URL.
    this.#window
      .loadURL(url, { userAgent: this.#config.platform.chromeUserAgent })
      .catch((error) => {
        console.debug("[SECONDARY_WINDOW] Navigation interrupted", { code: error?.code ?? error?.errno });
      });
  }
}

module.exports = { SecondaryWindow, isMeetingJoinUrl, isSecondaryWindowEnabled };
