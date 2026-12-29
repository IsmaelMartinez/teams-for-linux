// Teams registers a `beforeunload` handler while a call is active. Electron
// treats that as "cancel the close" unless the app handles `will-prevent-unload`,
// so the tray Quit closed nothing and left the call window running. Once the
// user has asked to quit, let every page unload. App tabs (app/appTabs) are
// the exception: they hold the user's own documents and drafts, and are asked
// to unload before the quit goes ahead, with Leave or Stay on unsaved work.
const { isAppTabContents } = require("../appTabs/registry");

let quitting = false;

function markQuitting() {
  quitting = true;
}

// The user kept an app tab with unsaved work, so the quit did not happen.
function clearQuitting() {
  quitting = false;
}

function isQuitting() {
  return quitting;
}

function allowUnloadWhenQuitting(event, contents) {
  if (quitting && !(contents && isAppTabContents(contents))) event.preventDefault();
}

// Hooks every webContents, including call pop-outs and profile views.
function install(app) {
  app.on("before-quit", markQuitting);
  app.on("web-contents-created", (_event, contents) => {
    contents.on("will-prevent-unload", (event) => allowUnloadWhenQuitting(event, contents));
  });
}

module.exports = { install, markQuitting, clearQuitting, isQuitting, allowUnloadWhenQuitting };
