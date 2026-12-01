/**
 * webPreferences for popups that Teams scripts through `window.open()`.
 *
 * Such a popup must be sandboxed exactly like its opener. Teams windows and
 * profile views run with `sandbox: false`, while a popup created through
 * `overrideBrowserWindowOptions` otherwise gets Electron's default of
 * `sandbox: true`. With the two differing, Chromium has to start the popup in
 * a new renderer process and in a new browsing context group, so the opener
 * link is dropped and `window.open()` returns `null` (Electron 45; earlier
 * versions kept the opener). Teams then has no window to render into or to
 * receive a sign-in result from, and the popup stays blank (#3238, #3284).
 *
 * Only `sandbox` has to match; context isolation and node integration are
 * pinned to their secure values so a changed default can never hand the popup
 * more, and no preload is set.
 *
 * Pure (no Electron imports), so the options are unit-testable.
 */
const OPENER_MATCHED_WEB_PREFERENCES = Object.freeze({
  sandbox: false,
  contextIsolation: true,
  nodeIntegration: false,
});

/**
 * Window options for a link the user chose to open in the app (Ctrl+click).
 * Unlike the Document PiP window it cannot be locked to about:blank: app
 * sign-in popups have to navigate to their identity provider.
 *
 * @param {Electron.BrowserWindow} parent - the Teams window that opened it
 */
function inAppLinkWindowOptions(parent) {
  return {
    modal: true,
    useContentSize: true,
    parent,
    webPreferences: { ...OPENER_MATCHED_WEB_PREFERENCES },
  };
}

module.exports = {
  OPENER_MATCHED_WEB_PREFERENCES,
  inAppLinkWindowOptions,
};
