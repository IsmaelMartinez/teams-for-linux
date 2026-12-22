// Decides what to do when a page's renderer process dies.
//
// When the Teams page itself dies (the main window, or a profile view in
// multi-account mode) the window is left blank and unresponsive, so the app
// quits for a clean restart. Every other page is a side window: the incoming
// call toast, the call monitor, the screen picker, a dialog or a popup.
// Quitting for one of those closed the whole app, mid-call if a call was on,
// to recover from a window the user could simply close. Those are now logged
// and left alone.
//
// When in doubt the handler quits, as it did before: an unknown or destroyed
// webContents, or an error while checking, all count as the Teams page.

/**
 * @param {object} deps
 * @param {{quit: () => void}} deps.app
 * @param {{markQuitting: () => void}} deps.quitGuard
 * @param {(webContents: Electron.WebContents) => boolean} deps.isTeamsPage
 * @param {Pick<Console, "error" | "warn">} [deps.logger]
 * @returns {(event: unknown, webContents: Electron.WebContents, details: Electron.RenderProcessGoneDetails) => void}
 */
function createRenderProcessGoneHandler({ app, quitGuard, isTeamsPage, logger = console }) {
  return function onRenderProcessGone(_event, webContents, details) {
    // Only the reason and exit code are logged: details carries nothing else
    // today, and the page URL could hold a meeting link or a token.
    const summary = { reason: details?.reason, exitCode: details?.exitCode };
    if (isSideWindow(webContents, isTeamsPage)) {
      logger.warn("[Renderer] A side window's renderer is gone; leaving the app running", {
        ...summary,
        kind: safeType(webContents),
      });
      return;
    }
    quitGuard.markQuitting();
    logger.error(`render-process-gone ${JSON.stringify(summary)}`);
    app.quit();
  };
}

function isSideWindow(webContents, isTeamsPage) {
  try {
    if (!webContents || webContents.isDestroyed()) return false;
    return !isTeamsPage(webContents);
  } catch {
    return false;
  }
}

// "window", "browserView", "webview" and the like: what kind of page died.
function safeType(webContents) {
  try {
    return webContents.getType();
  } catch {
    return "unknown";
  }
}

module.exports = { createRenderProcessGoneHandler };
