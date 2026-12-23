/**
 * Window-open handling for the Document Picture-in-Picture replacement
 * (app/browser/tools/documentPictureInPicture.js, MC1462921 "Call Monitor").
 *
 * The browser tool opens its PiP window as an `about:blank` popup named
 * PIP_FRAME_NAME. The root window's `onNewWindow` denies every other
 * `about:blank` popup (they belong to the silent SSO flow), so this request
 * has to be recognised first and allowed as an always-on-top window.
 * Profile views allow `about:blank` already but get the same window options
 * so the call monitor looks and stacks the same in every profile.
 *
 * Pure (no Electron imports) so the decision is unit-testable.
 */

const { randomUUID } = require("node:crypto");
const { OPENER_MATCHED_WEB_PREFERENCES } = require("./openerWebPreferences");

// Random per launch and handed to the browser tool through the config, so only
// Teams' own scripts know it. With a fixed name, any cross-origin frame inside
// Teams (an app tab, for example) could open this always-on-top window and draw
// into it; the referrer cannot tell them apart, as Chromium sends none for an
// about:blank popup opened from an https page.
const PIP_FRAME_NAME = `teams-for-linux-document-pip-${randomUUID()}`;

/**
 * @param {{ url?: string, frameName?: string }} details - window-open details
 * @param {object} config - app configuration
 */
function isDocumentPictureInPictureRequest(details, config) {
  return (
    config?.media?.documentPictureInPicture === true &&
    details?.url === "about:blank" &&
    details?.frameName === PIP_FRAME_NAME
  );
}

// Largest size the page can give the PiP window, on open or later through
// window.resizeTo(): page script must never be able to cover the screen with an
// always-on-top window it draws into, for example with a fake sign-in prompt.
// It is not set as max size hints (maxWidth / maxHeight), because those also
// stop the user resizing and maximizing it. Must match MAX_WIDTH / MAX_HEIGHT
// in the browser tool.
const PIP_MAX_WIDTH = 800;
const PIP_MAX_HEIGHT = 600;
const PIP_DEFAULT_WIDTH = 400;
const PIP_DEFAULT_HEIGHT = 300;
const PIP_MIN_SIZE = 100;

function clampDimension(value, fallback, max) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number) || number <= 0) {
    return fallback;
  }
  return Math.min(max, Math.max(PIP_MIN_SIZE, number));
}

const sizeOf = ({ width, height }) => ({ width, height });
const sameSize = (a, b) => a?.width === b?.width && a?.height === b?.height;

function requestedSize(features) {
  const values = new Map();
  for (const entry of String(features ?? "").split(",")) {
    const [key, value] = entry.split("=");
    values.set(key.trim().toLowerCase(), value?.trim());
  }
  return {
    width: clampDimension(values.get("width"), PIP_DEFAULT_WIDTH, PIP_MAX_WIDTH),
    height: clampDimension(values.get("height"), PIP_DEFAULT_HEIGHT, PIP_MAX_HEIGHT),
  };
}

class DocumentPictureInPictureWindows {
  // Size the user last resized the window to, reused for the rest of the
  // launch: Teams opens a new window every time the meeting view is left.
  #userSize = null;

  /**
   * Window-open response for a request isDocumentPictureInPictureRequest
   * accepted. The size is always set here, overriding the popup's `features`,
   * so the page's request is clamped rather than trusted.
   * alwaysOnTop is a request to the window manager: GNOME and KDE on Wayland
   * may not keep the window above others.
   * @param {{ features?: string }} details - window-open details
   */
  windowOpenResponse(details) {
    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        ...(this.#userSize ?? requestedSize(details?.features)),
        alwaysOnTop: true,
        autoHideMenuBar: true,
        fullscreenable: false,
        // Must match the unsandboxed opener (openerWebPreferences.js); the
        // window is kept on about:blank by lockDocumentPictureInPictureWindow.
        webPreferences: { ...OPENER_MATCHED_WEB_PREFERENCES },
      },
    };
  }

  /**
   * Apply the page size cap to every PiP window `webContents` opens.
   * @param {Electron.WebContents} webContents - a webContents that may open the PiP window
   * @param {object} config - app configuration
   */
  watchOpener(webContents, config) {
    webContents.on("did-create-window", (window, details) => {
      if (isDocumentPictureInPictureRequest(details, config)) {
        this.#watchWindow(window);
      }
    });
  }

  #watchWindow(window) {
    let pageSize = sizeOf(window.getBounds());
    let pendingPageSize = null;
    let userSize = null;

    // Fired only for page-initiated moves and resizes, never the user's, before
    // Electron applies the bounds as window bounds: the "resize" that follows
    // is told apart from the user's by its size. Window bounds throughout, as
    // getContentSize() is stale inside "resize" on Wayland. A window the user
    // made larger keeps its size when the page moves it.
    window.webContents.on("content-bounds-updated", (event, bounds) => {
      const current = sizeOf(window.getBounds());
      const target = {
        width: Math.min(bounds.width, Math.max(PIP_MAX_WIDTH, current.width)),
        height: Math.min(bounds.height, Math.max(PIP_MAX_HEIGHT, current.height)),
      };
      if (!sameSize(target, current)) {
        pendingPageSize = target;
      }
      if (!sameSize(target, bounds)) {
        event.preventDefault();
        window.setBounds({ ...bounds, ...target });
      }
    });

    window.on("resize", () => {
      const normal = sizeOf(window.getNormalBounds());
      if (sameSize(pendingPageSize, window.getBounds())) {
        pendingPageSize = null;
        pageSize = normal;
      } else {
        userSize = sameSize(normal, pageSize) ? null : normal;
      }
    });

    // Teams closes the window from the page, which skips the "close" event and
    // leaves nothing to read the size from on "closed".
    window.once("closed", () => {
      if (userSize) {
        this.#userSize = userSize;
      }
    });
  }
}

// The PiP window runs unsandboxed to keep its opener link, so it must never
// leave about:blank: navigated to a URL it would become an unsandboxed renderer
// for that site with a live `window.opener` back to Teams. Teams only renders
// into the blank document, so blocking every navigation and popup costs
// nothing. Call it from `did-create-window` for PiP requests, after (or
// instead of) any other window-open policy, since the last handler set wins.
function lockDocumentPictureInPictureWindow(webContents) {
  webContents.on("will-navigate", (event) => event.preventDefault());
  webContents.setWindowOpenHandler(() => ({ action: "deny" }));
}

/**
 * The Call Monitor's back to call button. A page focus request does not raise,
 * restore or show a window in Electron, so the button asks main to.
 *
 * @param {object} deps
 * @param {Electron.IpcMain} deps.ipcMain
 * @param {(webContents: Electron.WebContents) => void} deps.activate - brings
 *   the sender's profile forward (multi-account)
 * @param {(webContents: Electron.WebContents) => void} deps.restore - shows and
 *   focuses the window the sender is in
 */
function registerBackToCall({ ipcMain, activate, restore }) {
  // The user clicked "back to call" in the Call Monitor window.
  ipcMain.on("pip-back-to-call", (event) => {
    activate(event.sender);
    restore(event.sender);
    // restore focuses the window; a profile's view needs the keyboard
    // focus itself.
    if (!event.sender.isDestroyed()) {
      event.sender.focus();
    }
  });
}

module.exports = {
  registerBackToCall,
  PIP_FRAME_NAME,
  PIP_MAX_WIDTH,
  PIP_MAX_HEIGHT,
  isDocumentPictureInPictureRequest,
  lockDocumentPictureInPictureWindow,
  DocumentPictureInPictureWindows,
  documentPictureInPictureWindows: new DocumentPictureInPictureWindows(),
};
