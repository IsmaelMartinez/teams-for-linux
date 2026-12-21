// Historical flat names from ADR-025. Used only for warning and for writing a
// migrated copy of config.json; these names no longer configure the app.
const { isPlainObject } = require("./validator");

/** @type {{flat: string, nested: string, inverted?: boolean, type?: string}[]} */
const RENAMES = [
  // Batch 1 (2.17.0)
  { flat: "globalShortcuts", nested: "shortcuts.global", type: "array" },
  {
    flat: "disableGlobalShortcuts",
    nested: "shortcuts.disableWhileFocused",
    type: "array",
  },
  { flat: "clearStorageData", nested: "storage.clearData" },

  // Batch 2 (2.21.0). Every remaining rename whose target namespace is
  // brand new, taken in one pass because they share the batch 1 mechanics
  // exactly.
  //
  // customBackground
  { flat: "isCustomBackgroundEnabled", nested: "customBackground.enabled" },
  { flat: "customBGServiceBaseUrl", nested: "customBackground.serviceBaseUrl" },
  {
    flat: "customBGServiceConfigFetchInterval",
    nested: "customBackground.configFetchInterval",
  },
  // urlHandling
  { flat: "defaultURLHandler", nested: "urlHandling.defaultHandler" },
  { flat: "meetupJoinRegEx", nested: "urlHandling.meetupJoinRegEx" },
  {
    flat: "onNewWindowOpenMeetupJoinUrlInApp",
    nested: "urlHandling.openMeetupJoinInApp",
  },
  // incomingCalls
  { flat: "enableIncomingCallToast", nested: "incomingCalls.toast" },
  { flat: "incomingCallCommand", nested: "incomingCalls.command" },
  {
    flat: "incomingCallCommandArgs",
    nested: "incomingCalls.commandArgs",
    type: "array",
  },
  // appearance
  { flat: "customCSSName", nested: "appearance.cssName" },
  { flat: "customCSSLocation", nested: "appearance.cssLocation" },
  { flat: "followSystemTheme", nested: "appearance.followSystemTheme" },
  // platform
  { flat: "chromeUserAgent", nested: "platform.chromeUserAgent" },
  {
    flat: "emulateWinChromiumPlatform",
    nested: "platform.emulateWindowsChromium",
  },
  {
    flat: "spellCheckerLanguages",
    nested: "platform.spellCheckerLanguages",
    type: "array",
  },
  { flat: "disableTimestampOnCopy", nested: "platform.disableTimestampOnCopy" },
  // app
  { flat: "appTitle", nested: "app.title" },
  { flat: "url", nested: "app.url" },
  { flat: "partition", nested: "app.partition" },
  // window
  { flat: "frame", nested: "window.frame" },
  { flat: "menubar", nested: "window.menubar" },
  { flat: "minimized", nested: "window.minimized" },
  { flat: "closeAppOnCross", nested: "window.closeOnCross" },
  { flat: "minimizeOnClose", nested: "window.minimizeOnClose" },
  { flat: "alwaysOnTop", nested: "window.alwaysOnTop" },
  { flat: "class", nested: "window.class" },
  // tray
  { flat: "trayIconEnabled", nested: "tray.enabled" },
  { flat: "appIcon", nested: "tray.icon" },
  { flat: "appIconType", nested: "tray.iconType" },
  { flat: "useMutationTitleLogic", nested: "tray.useMutationTitleLogic" },
  // performance
  { flat: "disableGpu", nested: "performance.disableGpu" },
  {
    flat: "electronCLIFlags",
    nested: "performance.electronCLIFlags",
    type: "array",
  },
  // development
  { flat: "webDebug", nested: "development.webDebug" },
  { flat: "watchConfigFile", nested: "development.watchConfigFile" },

  // Batch 3 (2.29.0). The renames into the namespaces that already shipped
  // unrelated leaves. They waited on gate A in issue #2842 (yargs replacing an
  // object option wholesale, so moving one leaf in dropped its siblings'
  // defaults), which mergeDefaults.js fixed in #3011.
  //
  // notifications
  {
    flat: "disableNotifications",
    nested: "notifications.enabled",
    inverted: true,
  },
  {
    flat: "disableNotificationSound",
    nested: "notifications.sound.enabled",
    inverted: true,
  },
  {
    flat: "disableNotificationSoundIfNotAvailable",
    nested: "notifications.sound.onlyWhenAvailable",
  },
  {
    flat: "disableNotificationWindowFlash",
    nested: "notifications.windowFlash",
    inverted: true,
  },
  {
    flat: "disableBadgeCount",
    nested: "notifications.badgeCountEnabled",
    inverted: true,
  },
  { flat: "notificationMethod", nested: "notifications.method" },
  { flat: "defaultNotificationUrgency", nested: "notifications.urgency" },
  // idleDetection
  { flat: "awayOnSystemIdle", nested: "idleDetection.setAwayOnIdle" },
  { flat: "appIdleTimeout", nested: "idleDetection.timeout" },
  {
    flat: "appIdleTimeoutCheckInterval",
    nested: "idleDetection.checkInterval.detectIdle",
  },
  {
    flat: "appActiveCheckInterval",
    nested: "idleDetection.checkInterval.detectActive",
  },
  // auth
  { flat: "authServerWhitelist", nested: "auth.serverWhitelist" },
  { flat: "ssoBasicAuthUser", nested: "auth.basic.user" },
  { flat: "ssoBasicAuthPasswordCommand", nested: "auth.basic.passwordCommand" },
  { flat: "clientCertPath", nested: "auth.clientCertificate.path" },
  { flat: "clientCertPassword", nested: "auth.clientCertificate.password" },
  {
    flat: "customCACertsFingerprints",
    nested: "auth.customCACertificateFingerprints",
    type: "array",
  },
  // network
  { flat: "proxyServer", nested: "network.proxyServer" },
];

function toBoolean(value) {
  if (value === "false") return false;
  if (value === "true") return true;
  return Boolean(value);
}

// Mirrors the coercion yargs would have applied to the flat option: an array
// option given a scalar is wrapped, and an inverted boolean is negated.
function coerce(value, inverted, type) {
  if (inverted) return !toBoolean(value);
  if (type === "array" && !Array.isArray(value)) return [value];
  return value;
}

function toNestedConfigFile(configFile, renames = RENAMES) {
  if (!isPlainObject(configFile)) return {};

  const result = structuredClone(configFile);

  for (const { flat, nested, inverted, type } of renames) {
    // Object.hasOwn, matching validator.js, so an inherited key cannot match.
    if (!Object.hasOwn(result, flat)) continue;

    const parts = nested.split(".");
    const leaf = parts.pop();

    let node = result;
    let reachable = true;
    for (const part of parts) {
      if (!Object.hasOwn(node, part)) node[part] = {};
      else if (!isPlainObject(node[part])) {
        reachable = false;
        break;
      }
      node = node[part];
    }

    // A namespace occupied by a non-object is the user's to fix; leave the
    // flat key rather than clobber it.
    if (!reachable) continue;

    if (!Object.hasOwn(node, leaf)) {
      node[leaf] = coerce(result[flat], inverted, type);
    }
    delete result[flat];
  }

  return result;
}

module.exports = { RENAMES, toNestedConfigFile };
