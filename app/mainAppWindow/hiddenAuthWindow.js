// Teams opens about:blank popups for silent token refresh, and the requests
// that follow are diverted into a hidden child window. Nothing else owns that
// window, so every way its load can end has to close it here.

// Long enough for a slow identity provider to answer a silent refresh, short
// enough that a hung server cannot keep a hidden window for the whole session.
// It matches the other bounded network waits in the app (graphApi, customStickers).
const HIDDEN_AUTH_WINDOW_TIMEOUT_MS = 30000;

// A response that becomes a download rejects the load with ERR_FAILED about a
// millisecond before the download starts. Destroying the window at once would
// leave a download with no owner, which cannot be told from the Teams
// window's, so a rejected load closes the window after this short grace.
const REJECTED_LOAD_GRACE_MS = 2000;

// A navigation that is superseded (for example by a redirect in the page)
// fails with ERR_ABORTED while the refresh is still in progress, so it is not
// treated as the end of the load.
const ERR_ABORTED_CODE = -3;
const ERR_ABORTED_NAME = "ERR_ABORTED";

/**
 * Loads `url` in a hidden child window and destroys the window when the load
 * paints, fails on the main frame, rejects, or runs out of time. Downloads the
 * hidden window starts are cancelled: nobody can answer a save dialog there.
 *
 * Only the error code is logged. Electron's load errors carry the full URL,
 * which for sign-in requests includes login hints and state. Electron still
 * prints its own warning with the URL to stderr for a failed main-frame load,
 * which the app cannot suppress.
 *
 * @param {() => Electron.BrowserWindow} createWindow - Builds the hidden window.
 * @param {string} url - The request to load.
 */
function openHiddenAuthWindow(createWindow, url) {
  const child = createWindow();
  const { webContents } = child;
  const { session } = webContents;
  let timer = null;

  // The hidden window has no partition, so it uses the default session.
  // Matching on the item's webContents leaves any other window's download on
  // that session alone.
  const cancelOwnDownloads = (_event, item, sourceContents) => {
    if (sourceContents !== webContents) return;
    item.cancel();
    destroy();
  };

  const release = () => {
    clearTimeout(timer);
    session.removeListener("will-download", cancelOwnDownloads);
  };

  const destroy = () => {
    release();
    if (!child.isDestroyed()) child.destroy();
  };

  session.on("will-download", cancelOwnDownloads);
  child.once("closed", release);
  child.once("ready-to-show", destroy);
  webContents.on("did-fail-load", (_event, errorCode, _description, _url, isMainFrame) => {
    if (isMainFrame && errorCode !== ERR_ABORTED_CODE) destroy();
  });
  timer = setTimeout(destroy, HIDDEN_AUTH_WINDOW_TIMEOUT_MS);

  child.loadURL(url).catch((error) => {
    console.debug("[AUTH] Hidden sign-in window load failed", {
      code: error?.code ?? error?.errno,
    });
    if (error?.code === ERR_ABORTED_NAME || child.isDestroyed()) return;
    clearTimeout(timer);
    timer = setTimeout(destroy, REJECTED_LOAD_GRACE_MS);
  });
}

module.exports = {
  openHiddenAuthWindow,
  HIDDEN_AUTH_WINDOW_TIMEOUT_MS,
  REJECTED_LOAD_GRACE_MS,
};
