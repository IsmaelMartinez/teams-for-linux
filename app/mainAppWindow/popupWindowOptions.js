// Match the main window's `sandbox: false` so Electron 45+ keeps the
// opener relationship for Adaptive Card / app sign-in popups instead of
// spawning a separate process where `window.open()` returns `null` (#3284).
// Pin `contextIsolation` and `nodeIntegration` to their secure defaults.
const POPUP_WEB_PREFERENCES = Object.freeze({
  sandbox: false,
  contextIsolation: true,
  nodeIntegration: false,
});

function buildSecureOpenLinkResponse(action, parent) {
  if (action !== 1) {
    return { action: "deny" };
  }

  return {
    action: "allow",
    overrideBrowserWindowOptions: {
      modal: true,
      useContentSize: true,
      parent,
      webPreferences: { ...POPUP_WEB_PREFERENCES },
    },
  };
}

module.exports = {
  POPUP_WEB_PREFERENCES,
  buildSecureOpenLinkResponse,
};
