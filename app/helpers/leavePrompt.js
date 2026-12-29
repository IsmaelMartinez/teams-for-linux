const { dialog } = require("electron");

/**
 * Ask whether to leave a page whose beforeunload objected (an unsent draft,
 * unsaved changes). Without a will-prevent-unload handler Electron cancels
 * the close or reload silently, so the window looks stuck.
 *
 * @param {Electron.BrowserWindow} parent - window the prompt belongs to
 * @returns {boolean} true to leave (discard), false to stay
 */
function confirmLeave(parent) {
  const choice = dialog.showMessageBoxSync(parent, {
    type: "question",
    buttons: ["Leave", "Stay"],
    defaultId: 1,
    cancelId: 1,
    title: "Leave page?",
    message: "Leave this page?",
    detail: "Changes you made may not be saved.",
  });
  return choice === 0;
}

/**
 * Prompt before a popup window with unsaved work is closed or reloaded, such
 * as Outlook's pop-out compose. Leave lets the close go ahead; Stay keeps it.
 *
 * @param {Electron.BrowserWindow} window - the popup window
 */
function promptBeforeUnload(window) {
  window.webContents.on("will-prevent-unload", (event) => {
    // While quitting, utils/quitGuard.js has already let the page unload, and
    // a Stay could not keep it.
    if (event.defaultPrevented) return;
    // preventDefault ignores the page's beforeunload.
    if (confirmLeave(window)) event.preventDefault();
  });
}

module.exports = { confirmLeave, promptBeforeUnload };
