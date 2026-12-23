"use strict";

/**
 * DocumentPictureInPicture Browser Tool
 *
 * Replaces the page's `window.documentPictureInPicture` with a working
 * implementation so the Teams web "Call Monitor" (MC1462921) can show its
 * floating call controls while the user works elsewhere.
 *
 * Why this exists: Electron exposes the Document Picture-in-Picture API but has
 * no native host for the window it creates. `requestWindow()` resolves, then the
 * returned window fires `pagehide` about a millisecond later and is `closed`
 * before anything is drawn (verified on Electron 39 and 43 with a standalone
 * probe). Allowing the popup in the window-open handler does not change that.
 *
 * The replacement opens a same-origin `about:blank` popup with
 * `window.open()`. That returns a real `Window` whose document Teams can render
 * into exactly as it would into a native PiP window (it copies its stylesheets
 * and mounts its React tree there, with event handlers living in the opener).
 * The popup carries a frame name the main process picks at random each launch
 * and passes in as `config.documentPictureInPictureFrameName`, so it recognises
 * the popup in `onNewWindow` and opens it as a small always-on-top window
 * instead of denying it like other `about:blank` popups (see
 * app/mainAppWindow/documentPictureInPicture.js). Keep the name out of page
 * globals: a frame that learnt it could open the window too.
 *
 * Diagnostics: the tool logs (without any meeting or user data) when Teams
 * requests a PiP window and when it registers the `enterpictureinpicture`
 * media session action, which Chrome uses to open PiP automatically on tab
 * switch. Filter the console for `[DOCUMENT_PIP]` to see whether Teams uses
 * either path.
 */

const { addNativeListener } = require("../../helpers/nativeListener");

const LOG_PREFIX = "[DOCUMENT_PIP]";

// Chrome's own default when requestWindow() is called without a size.
const DEFAULT_WIDTH = 400;
const DEFAULT_HEIGHT = 300;
const MIN_SIZE = 100;
// The main process enforces the same cap (PIP_MAX_WIDTH / PIP_MAX_HEIGHT);
// clamping here keeps the requested and actual sizes in agreement.
const MAX_WIDTH = 800;
const MAX_HEIGHT = 600;

function toDimension(value, fallback, max) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number) || number <= 0) {
    return fallback;
  }
  return Math.min(max, Math.max(MIN_SIZE, number));
}

const BACK_BUTTON_LABEL = "Back to call";
const SVG_NS = "http://www.w3.org/2000/svg";
const ATTACH_INTERVAL_MS = 500;
// An arrow out of a window, pointing back to the main window.
const BACK_ICON_PATH =
  "M3.5 2A1.5 1.5 0 0 0 2 3.5v9A1.5 1.5 0 0 0 3.5 14h9a1.5 1.5 0 0 0 1.5-1.5v-4a.5.5 0 0 0-1 0v4a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5h4a.5.5 0 0 0 0-1zm6 0a.5.5 0 0 0 0 1h2.8L7.15 8.15a.5.5 0 1 0 .7.7L13 3.7v2.8a.5.5 0 0 0 1 0v-4a.5.5 0 0 0-.5-.5z";

/**
 * Build the "back to call" button for `doc`. It lives in a closed shadow root
 * so Teams' copied stylesheets cannot restyle it, and it is built node by
 * node because Teams enforces Trusted Types, so innerHTML throws.
 * @param {Document} doc - The PiP window's current document.
 * @param {(event: Event) => void} onClick
 * @returns {HTMLElement} The host element to append to the body.
 */
function createBackToCallButton(doc, onClick) {
  const host = doc.createElement("div");
  host.setAttribute("data-teams-for-linux", "back-to-call");
  const root = host.attachShadow({ mode: "closed" });

  const button = doc.createElement("button");
  button.type = "button";
  button.title = BACK_BUTTON_LABEL;
  button.setAttribute("aria-label", BACK_BUTTON_LABEL);
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("aria-hidden", "true");
  const path = doc.createElementNS(SVG_NS, "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", BACK_ICON_PATH);
  svg.append(path);
  button.append(svg);
  addNativeListener(button, "click", onClick);

  const style = doc.createElement("style");
  style.textContent = `
    button {
      position: fixed; right: 8px; bottom: 8px; z-index: 2147483647;
      display: flex; align-items: center; justify-content: center;
      width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%;
      background: rgba(32, 32, 32, 0.85); color: #fff; cursor: pointer;
    }
    button:hover, button:focus-visible { background: rgba(80, 80, 80, 0.95); }
  `;
  root.append(style, button);
  return host;
}

/**
 * Keep a "back to call" button in the PiP window. Chrome draws one in the
 * frame of its native PiP window ("back to tab"); the plain popup used here
 * has none, so the only way back to the call was closing the window. Closing
 * the PiP window is what Chrome's button does too: Teams sees `pagehide` and
 * returns the call to the main window. A page cannot raise, restore or show a
 * window in Electron, so the main process is asked to (`pip-back-to-call`).
 *
 * Teams rewrites the PiP window's document after it opens (document.open),
 * which removes every node and erases every event listener in it, so the
 * button is checked on a timer and rebuilt whenever it is missing, rather than
 * re-appended with its listener gone.
 * @param {Window} win - The opener window.
 * @param {Window} pip - The PiP window.
 * @param {Electron.IpcRenderer} ipcRenderer
 */
function addBackToCallButton(win, pip, ipcRenderer) {
  if (typeof win.setInterval !== "function") {
    return;
  }

  const backToCall = (event) => {
    // Unforgeable: page script cannot raise the window with a synthetic click.
    if (!event.isTrusted) {
      return;
    }
    console.info(`${LOG_PREFIX} Back to call`);
    ipcRenderer.send("pip-back-to-call");
    pip.close();
  };

  let host = null;
  let timer = null;
  const ensureButton = () => {
    if (pip.closed) {
      win.clearInterval(timer);
      return;
    }
    const doc = pip.document;
    if (!doc?.body || (host?.isConnected && host.ownerDocument === doc)) {
      return;
    }
    try {
      host = createBackToCallButton(doc, backToCall);
      doc.body.append(host);
    } catch (error) {
      // The call monitor works without the button; give up rather than
      // fail again on every tick.
      win.clearInterval(timer);
      console.warn(`${LOG_PREFIX} Could not add the back to call button`, error?.name);
    }
  };
  timer = win.setInterval(ensureButton, ATTACH_INTERVAL_MS);
  ensureButton();
}

/**
 * Build a `documentPictureInPicture` replacement bound to `win`.
 * @param {Window} win - The opener window (Teams' main window).
 * @param {string} frameName - The popup name the main process allows.
 * @param {Electron.IpcRenderer} ipcRenderer
 */
function createDocumentPictureInPicture(win, frameName, ipcRenderer) {
  const events = new EventTarget();
  let current = null;
  let onenter = null;

  const isOpen = () => current !== null && !current.closed;

  const api = {
    get window() {
      return isOpen() ? current : null;
    },

    get onenter() {
      return onenter;
    },

    set onenter(handler) {
      onenter = typeof handler === "function" ? handler : null;
    },

    async requestWindow(options = {}) {
      // Spec: a new request replaces the existing PiP window.
      if (isOpen()) {
        current.close();
      }
      const width = toDimension(options?.width, DEFAULT_WIDTH, MAX_WIDTH);
      const height = toDimension(options?.height, DEFAULT_HEIGHT, MAX_HEIGHT);
      console.info(`${LOG_PREFIX} Teams requested a Picture-in-Picture window`, { width, height });

      const pip = win.open("about:blank", frameName, `popup,width=${width},height=${height}`);
      if (!pip) {
        console.warn(`${LOG_PREFIX} Picture-in-Picture window was not opened`);
        throw new DOMException("Picture-in-Picture window could not be opened", "NotAllowedError");
      }

      current = pip;
      addBackToCallButton(win, pip, ipcRenderer);
      pip.addEventListener("pagehide", () => {
        if (current === pip) {
          current = null;
        }
      });

      const event = new Event("enter");
      Object.defineProperty(event, "window", { value: pip, enumerable: true });
      events.dispatchEvent(event);
      return pip;
    },

    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
  };

  events.addEventListener("enter", (event) => {
    onenter?.call(api, event);
  });

  // A native PiP window closes with its opener; without this a reload of Teams
  // would leave an orphaned, unresponsive call monitor on screen.
  win.addEventListener("pagehide", () => {
    if (isOpen()) {
      current.close();
    }
  });

  return api;
}

/**
 * Log when Teams registers or clears the `enterpictureinpicture` media session
 * action. Chrome fires that action itself when the user switches tabs; Electron
 * has no tabs, so this tells us whether Teams relies on it.
 * @param {Navigator} nav
 */
function watchMediaSessionAction(nav) {
  const mediaSession = nav?.mediaSession;
  const original = mediaSession?.setActionHandler;
  if (typeof original !== "function") {
    return;
  }
  mediaSession.setActionHandler = function (action, handler) {
    if (action === "enterpictureinpicture") {
      console.info(`${LOG_PREFIX} Teams ${handler ? "registered" : "cleared"} the enterpictureinpicture media session action`);
    }
    return original.call(this, action, handler);
  };
}

function init(config, ipcRenderer, win = globalThis) {
  if (!config?.media?.documentPictureInPicture) {
    return;
  }
  const frameName = config.documentPictureInPictureFrameName;
  if (!frameName) {
    console.warn(`${LOG_PREFIX} No frame name from the main process; leaving the native API in place`);
    return;
  }

  try {
    Object.defineProperty(win, "documentPictureInPicture", {
      value: createDocumentPictureInPicture(win, frameName, ipcRenderer),
      configurable: true,
      enumerable: true,
      writable: false,
    });
    watchMediaSessionAction(win.navigator);
    console.info(`${LOG_PREFIX} Document Picture-in-Picture enabled`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to initialize:`, error);
  }
}

module.exports = { init };
