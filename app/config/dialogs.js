"use strict";

const crypto = require("node:crypto");
const path = require("node:path");

// Content-based hash so any reworded or new warning re-surfaces — users can
// only dismiss the exact text they have read.
const ACK_WARNINGS_KEY = "warnings.acknowledged";
const CONFIG_ERROR_TITLE = "Teams for Linux - Configuration Error";
const CONFIG_WARNING_TITLE = "Teams for Linux - Configuration Warning";

function hashWarning(warning) {
  return crypto
    .createHash("sha256")
    .update(warning)
    .digest("hex")
    .slice(0, 16);
}

function showMessageBoxWithParent(dialog, parentWindow, options) {
  if (parentWindow && !parentWindow.isDestroyed()) {
    return dialog.showMessageBox(parentWindow, options);
  }
  return dialog.showMessageBox(options);
}

async function showConfigurationDialogs({
  config,
  settingsStore,
  dialog,
  nativeImage,
  parentWindow = null,
}) {
  if (config.error) {
    await showMessageBoxWithParent(dialog, parentWindow, {
      title: CONFIG_ERROR_TITLE,
      icon: nativeImage.createFromPath(
        path.join(config.appPath, "assets/icons/setting-error.256x256.png")
      ),
      message: `Error in config file '${config.error}'.\n Loading default configuration`,
    });
  }

  if (!config.warnings || config.warnings.length === 0) return;

  const acknowledged = new Set(settingsStore.get(ACK_WARNINGS_KEY, []));
  // Hash once per warning and dedupe by hash — identical text in
  // `config.warnings` would otherwise prompt twice.
  const pending = new Map();
  for (const warning of config.warnings) {
    const hash = hashWarning(warning);
    if (acknowledged.has(hash) || pending.has(hash)) continue;
    pending.set(hash, warning);
  }
  if (pending.size === 0) return;

  const icon = nativeImage.createFromPath(
    path.join(config.appPath, "assets/icons/alert-diamond.256x256.png")
  );

  let dirty = false;
  for (const [hash, warning] of pending) {
    const { checkboxChecked } = await showMessageBoxWithParent(
      dialog,
      parentWindow,
      {
        title: CONFIG_WARNING_TITLE,
        icon,
        message: warning,
        checkboxLabel: "Don't show this again",
      }
    );
    if (checkboxChecked) {
      acknowledged.add(hash);
      dirty = true;
    }
  }

  if (dirty) {
    settingsStore.set(ACK_WARNINGS_KEY, Array.from(acknowledged));
  }
}

/**
 * Show configuration error/warning dialogs attached to the main window once it
 * is open. When the app starts minimized/hidden to the tray, defer until the
 * main window is first shown so the dialogs appear as its children rather than
 * popping up detached over an unrelated desktop.
 */
function scheduleConfigurationDialogs({
  config,
  settingsStore,
  dialog,
  nativeImage,
  parentWindow = null,
  onError,
}) {
  const hasDialogs = Boolean(
    config.error || (config.warnings && config.warnings.length > 0)
  );
  if (!hasDialogs) return Promise.resolve();

  const run = () =>
    showConfigurationDialogs({
      config,
      settingsStore,
      dialog,
      nativeImage,
      parentWindow,
    }).catch((error) => {
      if (onError) onError(error);
    });

  if (parentWindow && !parentWindow.isDestroyed() && !parentWindow.isVisible()) {
    parentWindow.once("show", run);
    return Promise.resolve();
  }

  return run();
}

module.exports = {
  ACK_WARNINGS_KEY,
  CONFIG_ERROR_TITLE,
  CONFIG_WARNING_TITLE,
  hashWarning,
  showConfigurationDialogs,
  scheduleConfigurationDialogs,
};
