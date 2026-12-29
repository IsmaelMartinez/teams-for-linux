const { WebContentsView, ipcMain, shell } = require("electron");
const path = require("node:path");
const { launchKeyOf } = require("./launchKey");
const { isAboutBlank, isInAppHostUrl } = require("../mainAppWindow/inAppWindowPolicy");
const { lockProfileLinkPopup } = require("../mainAppWindow/profileWindowOpenPolicy");
const { registerAppTabContents, registerInAppContents } = require("./registry");
const { isSafeExternalUrl } = require("../helpers/externalUrl");
const { isAuthLoginUrl } = require("../helpers/teamsHosts");
const { confirmLeave, promptBeforeUnload } = require("../helpers/leavePrompt");

// Height of the tab bar across the top of the window, in CSS pixels. Keep in
// step with --bar-height in tabbar.css.
const TAB_BAR_HEIGHT = 34;

const TEAMS_TAB_ID = "teams";

// Teams' page fills the window and Electron cannot shrink a BrowserWindow's own
// webContents, so while the bar is shown the page makes room for it itself.
// The transform makes <html> the containing block for position:fixed
// descendants, so Teams' fixed overlays (menus, dialogs) move down with it.
const TEAMS_INSET_CSS = `
html {
  margin-top: ${TAB_BAR_HEIGHT}px !important;
  height: calc(100% - ${TAB_BAR_HEIGHT}px) !important;
  transform: translateZ(0) !important;
  overflow: hidden !important;
}`;

// History shortcuts, as for the Teams page (onBeforeInput in mainAppWindow):
// on macOS Option+Left/Right moves the caret by word in text fields, so macOS
// uses Cmd+[ / Cmd+] and other platforms the browser-standard Alt+Left/Right.
const IS_MAC = process.platform === "darwin";
const HISTORY_KEYS = IS_MAC
  ? { back: "[", forward: "]" }
  : { back: "ArrowLeft", forward: "ArrowRight" };

function isHistoryModifier(input) {
  return IS_MAC
    ? input.meta && !input.control && !input.alt && !input.shift
    : input.alt && !input.control && !input.meta && !input.shift;
}

/**
 * Which app tab shortcut a key press is, if any.
 * @param {Electron.Input} input
 * @returns {"reload"|"hard-reload"|"close"|"back"|"forward"|null}
 */
function tabShortcutOf(input) {
  if (input.type !== "keyDown") return null;
  const key = input.key.toLowerCase();
  const ctrl = (input.control || input.meta) && !input.alt;
  if (key === "f5" || (ctrl && key === "r")) {
    return input.shift ? "hard-reload" : "reload";
  }
  if (ctrl && !input.shift && key === "w") return "close";
  if (!isHistoryModifier(input)) return null;
  if (input.key === HISTORY_KEYS.back) return "back";
  if (input.key === HISTORY_KEYS.forward) return "forward";
  return null;
}

function defaultOpenExternal(url) {
  if (!isSafeExternalUrl(url)) return;
  shell.openExternal(url).catch(() => {
    console.error("[APP_TABS] Could not open link externally");
  });
}

/**
 * App tab bar: Microsoft 365 apps from the Teams app launcher (Outlook, Word,
 * ...) open as tabs inside the main window instead of the default browser.
 *
 * The bar is hidden until the first app tab opens, so with no tabs open Teams
 * looks exactly as before. Each app tab is a WebContentsView laid over the
 * Teams page below the bar. App tabs share the Teams session (same partition,
 * same cookies), so the Teams sign-in carries over. They get no preload and run
 * with contextIsolation and the sandbox on, like an ordinary browser tab. The
 * bar itself is a local page (tabbar.html), also sandboxed.
 */
class AppTabsManager {
  #window;
  #hosts;
  #userAgent;
  #tabs = []; // { id, launchKey, view, title, favicon }
  #activeId = TEAMS_TAB_ID;
  #barView = null;
  #insetCssKey = null;
  #nextId = 1;
  #listeners = [];
  #openExternal;
  #isTrustedLink;
  #onBlocked;
  #disposed = false;
  #quitsOnClose;
  #onQuitCancelled;
  #quitConfirmed = false;
  #closingForQuit = false;

  /**
   * @param {Electron.BrowserWindow} window - The main Teams window
   * @param {{ hosts?: Set<string>, userAgent?: string, openExternal?: (url: string) => void }} options
   *   hosts is urlHandling.inAppHosts (from buildInAppHosts): links to these
   *   hosts open as tabs, and only their pages may open popups from a tab.
   *   openExternal opens a link that leaves the app, honouring the configured
   *   URL handler (urlHandling.defaultHandler). Defaults to shell.openExternal.
   * @param {(url: string) => boolean} [options.isTrustedLink] - Where a tab
   *   or one of its popups may navigate or redirect; anywhere else is blocked.
   *   Defaults to the listed hosts and the Microsoft sign-in hosts.
   * @param {(origin: string) => void} [options.onBlocked] - Told the origin of
   *   a blocked navigation, to show the user.
   * @param {() => boolean} [options.quitsOnClose] - Whether closing the window
   *   now ends the app (a Quit, or window.closeOnCross) rather than hiding it.
   * @param {() => void} [options.onQuitCancelled] - Called when the user keeps
   *   a tab with unsaved work open, so the quit that was under way is undone.
   */
  constructor(
    window,
    { hosts, userAgent, openExternal, isTrustedLink, onBlocked, quitsOnClose, onQuitCancelled } = {}
  ) {
    this.#window = window;
    this.#hosts = hosts ?? new Set();
    this.#userAgent = userAgent;
    this.#openExternal = openExternal ?? defaultOpenExternal;
    this.#isTrustedLink = isTrustedLink ?? ((url) => isInAppHostUrl(this.#hosts, url) || isAuthLoginUrl(url));
    this.#onBlocked = onBlocked ?? (() => {});
    this.#quitsOnClose = quitsOnClose ?? (() => false);
    this.#onQuitCancelled = onQuitCancelled ?? (() => {});

    // Ahead of the other close handlers (Menus hides to the tray or starts
    // the quit), so tabs with unsaved work are asked before anything is torn
    // down and the user can still cancel.
    window.prependListener("close", this.#onWindowClose);
    this.#listeners.push(() => window.removeListener("close", this.#onWindowClose));

    const relayout = () => this.#layout();
    this.#listen(window, "resize", relayout);
    // Maximize/restore can change the size without a usable `resize` under
    // X11 (see ProfileViewManager); bounds-changed fires once it is in effect.
    this.#listen(window.contentView, "bounds-changed", relayout);
    // insertCSS does not survive a navigation, so a Teams reload re-applies it.
    this.#listen(window.webContents, "dom-ready", () => {
      this.#insetCssKey = null;
      void this.#applyTeamsInset();
    });

    // Select a tab from the bar: "teams" or an app tab id.
    ipcMain.on("app-tabs-select", this.#onSelect);
    // Close an app tab from its X in the bar.
    ipcMain.on("app-tabs-close", this.#onClose);
    // A Teams web notification was clicked: show Teams, not the app tab on top.
    ipcMain.on("notification-web-clicked", this.#onTeamsNotificationClick);

    window.once("closed", () => this.#dispose());
  }

  /**
   * Open a Microsoft 365 app as a tab, or switch to its tab if it is already
   * open.
   * @param {string} url
   */
  open(url) {
    const launchKey = launchKeyOf(url);
    const existing = this.#tabs.find((tab) => tab.launchKey === launchKey);
    if (existing) {
      this.select(existing.id);
      return;
    }

    console.info("[APP_TABS] Opening a Microsoft 365 app tab");
    const view = new WebContentsView({
      webPreferences: {
        session: this.#window.webContents.session,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: true,
      },
    });
    const tab = {
      id: `app-${this.#nextId++}`,
      launchKey,
      view,
      title: "Loading…",
      favicon: null,
    };
    this.#tabs.push(tab);

    const { webContents } = view;
    // Lets the permission handlers grant app tabs their narrow permission set.
    registerAppTabContents(webContents);
    this.#lockNavigation(webContents);
    this.#attachWindowOpenPolicy(webContents);
    webContents.on("before-input-event", (event, input) => this.#onTabInput(event, input, tab));
    webContents.on("page-title-updated", (_event, title) => {
      tab.title = title;
      this.#pushState();
    });
    webContents.on("page-favicon-updated", (_event, favicons) => {
      tab.favicon = favicons.find((icon) => icon.startsWith("https:")) ?? null;
      this.#pushState();
    });
    // Without a handler a page's beforeunload (an unsent draft, unsaved
    // changes) cancels a close or reload silently; ask the user instead.
    webContents.on("will-prevent-unload", (event) => this.#confirmLeave(event, tab));
    // A tab leaves the bar only once its page has actually closed, so a close
    // the user cancels at the prompt keeps it.
    webContents.once("destroyed", () => this.#removeTab(tab));

    view.setVisible(false);
    this.#window.contentView.addChildView(view);
    // A failed or aborted load must not become an unhandled rejection, which
    // is fatal in the main process.
    webContents
      .loadURL(url, this.#userAgent ? { userAgent: this.#userAgent } : undefined)
      .catch((error) => {
        console.debug("[APP_TABS] Load interrupted", { code: error?.code ?? error?.errno });
      });

    this.select(tab.id);
  }

  /**
   * Bring Teams to the front, for actions aimed at Teams (a notification
   * click, a Teams link) that would otherwise land behind an app tab.
   */
  showTeams() {
    if (this.#activeId !== TEAMS_TAB_ID) this.select(TEAMS_TAB_ID);
  }

  /** @param {string} id - "teams" or an app tab id */
  select(id) {
    if (id !== TEAMS_TAB_ID && !this.#tabs.some((tab) => tab.id === id)) return;
    this.#activeId = id;
    this.#layout();

    for (const tab of this.#tabs) {
      tab.view.setVisible(tab.id === id);
    }
    const active = this.#tabs.find((tab) => tab.id === id);
    if (active) {
      // addChildView on an attached view only raises it.
      this.#window.contentView.addChildView(active.view);
      active.view.webContents.focus();
    } else {
      this.#window.webContents.focus();
    }
    this.#raiseBar();
    this.#pushState();
  }

  /**
   * Ask an app tab to close. The page's beforeunload runs first; when it
   * objects (unsaved work) the user is asked to leave or stay, and the tab is
   * removed from the bar only once its contents are destroyed.
   * @param {string} id - An app tab id
   */
  close(id) {
    const tab = this.#tabs.find((candidate) => candidate.id === id);
    if (!tab) return;
    if (tab.view.webContents.isDestroyed()) {
      this.#removeTab(tab);
      return;
    }
    tab.view.webContents.close({ waitForBeforeUnload: true });
  }

  #confirmLeave(event, tab) {
    // Show the page the prompt is about, which may be a background tab, in a
    // window that may be hidden in the tray when Quit was chosen there.
    if (!this.#window.isVisible()) this.#window.show();
    if (this.#activeId !== tab.id) this.select(tab.id);
    // preventDefault ignores the page's beforeunload, letting the close or
    // reload go ahead.
    if (confirmLeave(this.#window)) {
      event.preventDefault();
    } else {
      tab.closeWaiter?.(false);
    }
  }

  // --- Quitting with tabs open ------------------------------------------

  #onWindowClose = (event) => {
    if (this.#quitConfirmed || this.#tabs.length === 0 || !this.#quitsOnClose()) return;
    // Hold the close until every tab has agreed to unload.
    event.preventDefault();
    // A second close while the tabs are being asked waits for that answer.
    if (this.#closingForQuit) return;
    void this.#closeTabsThenWindow();
  };

  async #closeTabsThenWindow() {
    this.#closingForQuit = true;
    let closed;
    try {
      closed = await this.closeAllForQuit();
    } finally {
      this.#closingForQuit = false;
    }
    if (!closed) {
      this.#onQuitCancelled();
      return;
    }
    if (!this.#window.isDestroyed()) this.#window.close();
  }

  /**
   * Ask every tab to unload, one at a time, before a quit. Resolves false as
   * soon as the user keeps one (Stay), leaving the rest open; true once all
   * are gone. Quit (Clear Storage) awaits this before deleting anything.
   * @returns {Promise<boolean>}
   */
  async closeAllForQuit() {
    // A snapshot: each tab that closes is removed from #tabs by #removeTab, so
    // iterating #tabs itself would skip the tab after every one that closes.
    const tabs = this.#tabs.slice();
    for (const tab of tabs) {
      if (!(await this.#closeAndWait(tab))) {
        console.info("[APP_TABS] Quit cancelled to keep a tab with unsaved work");
        return false;
      }
    }
    this.#quitConfirmed = true;
    return true;
  }

  /** Resolves true once the tab is gone, false if the user chose Stay. */
  #closeAndWait(tab) {
    if (tab.view.webContents.isDestroyed()) return Promise.resolve(true);
    return new Promise((resolve) => {
      tab.closeWaiter = (closed) => {
        tab.closeWaiter = null;
        resolve(closed);
      };
      tab.view.webContents.close({ waitForBeforeUnload: true });
    });
  }

  #removeTab(tab) {
    tab.closeWaiter?.(true);
    const index = this.#tabs.indexOf(tab);
    if (index === -1 || this.#disposed) return;
    this.#tabs.splice(index, 1);
    try {
      this.#window.contentView.removeChildView(tab.view);
    } catch {
      // The window is already gone.
    }

    if (this.#activeId === tab.id) {
      // Fall back to the tab on the left, as browsers do; Teams if none.
      const neighbour = this.#tabs[Math.max(0, index - 1)];
      this.#activeId = neighbour ? neighbour.id : TEAMS_TAB_ID;
    }
    this.select(this.#activeId);
  }

  // --- Bar and layout ---------------------------------------------------

  #barVisible() {
    return this.#tabs.length > 0;
  }

  #layout() {
    if (this.#window.isDestroyed()) return;
    const [width, height] = this.#window.getContentSize();
    const contentBounds = {
      x: 0,
      y: TAB_BAR_HEIGHT,
      width,
      height: Math.max(0, height - TAB_BAR_HEIGHT),
    };
    for (const tab of this.#tabs) tab.view.setBounds(contentBounds);

    if (this.#barVisible()) {
      this.#ensureBar();
      this.#barView.setBounds({ x: 0, y: 0, width, height: TAB_BAR_HEIGHT });
      this.#barView.setVisible(true);
    } else if (this.#barView) {
      this.#barView.setVisible(false);
    }
    void this.#applyTeamsInset();
  }

  #ensureBar() {
    if (this.#barView) return;
    const view = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    this.#barView = view;
    // The bar only ever shows tabbar.html: a link dropped on it must not turn
    // it into a web page that receives every tab's title.
    view.webContents.on("will-navigate", (event) => event.preventDefault());
    view.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    this.#window.contentView.addChildView(view);
    view.webContents.on("did-finish-load", () => this.#pushState());
    view.webContents.loadFile(path.join(__dirname, "tabbar.html")).catch(() => {
      console.error("[APP_TABS] Could not load the tab bar");
    });
  }

  #raiseBar() {
    if (this.#barView && this.#barVisible()) {
      this.#window.contentView.addChildView(this.#barView);
    }
  }

  async #applyTeamsInset() {
    const teams = this.#window.webContents;
    if (teams.isDestroyed()) return;
    try {
      if (this.#barVisible() && this.#insetCssKey === null) {
        this.#insetCssKey = "pending";
        this.#insetCssKey = await teams.insertCSS(TEAMS_INSET_CSS);
        // The last tab may have closed while the CSS was going in.
        if (!this.#barVisible()) await this.#applyTeamsInset();
      } else if (!this.#barVisible() && this.#insetCssKey && this.#insetCssKey !== "pending") {
        const key = this.#insetCssKey;
        this.#insetCssKey = null;
        await teams.removeInsertedCSS(key);
      }
    } catch {
      // The page was mid-navigation; dom-ready re-applies the inset.
      this.#insetCssKey = null;
    }
  }

  #pushState() {
    const bar = this.#barView?.webContents;
    if (!bar || bar.isDestroyed()) return;
    bar.send("app-tabs-state", {
      activeId: this.#activeId,
      tabs: [
        { id: TEAMS_TAB_ID, title: "Teams", closable: false },
        ...this.#tabs.map(({ id, title, favicon }) => ({ id, title, favicon, closable: true })),
      ],
    });
  }

  // --- Links opened from inside an app tab --------------------------------

  // Links to the listed hosts (urlHandling.inAppHosts) open as tabs too.
  // Sign-in popups (an app confirming the account, e.g. Word's OneDrive file
  // picker) and about:blank popups (Outlook's pop-out compose) open as their
  // own window: the app script needs the window.open handle back, and sharing
  // the session lets a sign-in popup complete silently. Everything else goes
  // to the browser.
  #attachWindowOpenPolicy(webContents) {
    webContents.setWindowOpenHandler((details) => {
      const url = details?.url ?? "";
      if (url === "about:blank#blocked") return { action: "deny" };
      if (isAuthLoginUrl(url) || isAboutBlank(url)) {
        return {
          action: "allow",
          overrideBrowserWindowOptions: { autoHideMenuBar: true, width: 1000, height: 760, show: false },
        };
      }
      if (isInAppHostUrl(this.#hosts, url)) {
        this.open(url);
        return { action: "deny" };
      }
      this.#openExternal(url);
      return { action: "deny" };
    });
    webContents.on("did-create-window", (child, details) => this.#adoptPopup(child, details));
  }

  // At open time Electron does not say which frame called window.open, so
  // the popup starts hidden and its opener is checked here: only a page on a
  // listed host may open one, never a frame embedded from elsewhere (or a
  // noopener link, which has no opener to report back to). A refused popup is
  // closed before it is shown, and a page URL it was opened on goes to the
  // browser. Accepted popups inherit the tab's safe webPreferences and get
  // the same policy.
  #adoptPopup(child, details) {
    const opener = child.webContents.opener;
    if (!opener || !isInAppHostUrl(this.#hosts, opener.origin)) {
      console.warn("[APP_TABS] Closed a popup opened by a frame outside urlHandling.inAppHosts");
      child.destroy();
      const url = details?.url ?? "";
      if (/^https?:\/\//i.test(url)) this.#openExternal(url);
      return;
    }
    registerInAppContents(child.webContents);
    this.#lockNavigation(child.webContents);
    this.#attachWindowOpenPolicy(child.webContents);
    // An unsent draft in a pop-out would otherwise make its close do nothing.
    promptBeforeUnload(child);
    child.show();
  }

  // The same navigation lock as the listed windows: a tab or popup cannot
  // navigate or be redirected off the trusted sites with the Teams sign-in.
  // An about:blank pop-out stays free to be written into by its opener.
  #lockNavigation(webContents) {
    lockProfileLinkPopup(webContents, { isTrustedLink: this.#isTrustedLink, onBlocked: this.#onBlocked });
  }

  // --- Keyboard ------------------------------------------------------------

  // Browser shortcuts act on the app tab that has focus. preventDefault also
  // stops the matching menu accelerator (Ctrl+R would reload Teams).
  #onTabInput(event, input, tab) {
    const shortcut = tabShortcutOf(input);
    if (!shortcut) return;
    event.preventDefault();
    const { webContents } = tab.view;
    const history = webContents.navigationHistory;
    switch (shortcut) {
      case "reload":
        webContents.reload();
        break;
      case "hard-reload":
        webContents.reloadIgnoringCache();
        break;
      case "close":
        this.close(tab.id);
        break;
      case "back":
        if (history.canGoBack()) history.goBack();
        break;
      case "forward":
        if (history.canGoForward()) history.goForward();
        break;
    }
  }

  // --- IPC and teardown --------------------------------------------------

  #fromBar(event) {
    return !!this.#barView && event.sender === this.#barView.webContents;
  }

  #onSelect = (event, id) => {
    if (this.#fromBar(event) && typeof id === "string") this.select(id);
  };

  #onClose = (event, id) => {
    if (this.#fromBar(event) && typeof id === "string") this.close(id);
  };

  #onTeamsNotificationClick = (event) => {
    if (event.sender === this.#window.webContents) this.showTeams();
  };

  #listen(emitter, eventName, handler) {
    emitter.on(eventName, handler);
    this.#listeners.push(() => emitter.removeListener(eventName, handler));
  }

  #dispose() {
    this.#disposed = true;
    ipcMain.removeListener("app-tabs-select", this.#onSelect);
    ipcMain.removeListener("app-tabs-close", this.#onClose);
    ipcMain.removeListener("notification-web-clicked", this.#onTeamsNotificationClick);
    for (const remove of this.#listeners) {
      try {
        remove();
      } catch {
        // Emitter already destroyed.
      }
    }
    for (const tab of this.#tabs) {
      if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close();
    }
    this.#tabs = [];
    if (this.#barView && !this.#barView.webContents.isDestroyed()) {
      this.#barView.webContents.close();
    }
  }
}

module.exports = { AppTabsManager, TAB_BAR_HEIGHT, tabShortcutOf };
