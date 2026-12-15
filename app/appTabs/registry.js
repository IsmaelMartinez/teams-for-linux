/**
 * Which webContents are app tabs, and what they may do.
 *
 * Shared with the session permission handlers (security/permissions.js): app
 * tabs share the Teams session, whose handlers otherwise trust only Teams and
 * sign-in pages. Pure (no Electron imports) so it is unit-testable.
 */
const { isM365AppUrl } = require("./m365Urls");

const appTabContents = new WeakSet();

// What a Microsoft 365 app needs in a tab: Outlook reminders, paste in Office,
// camera and microphone (Clipchamp, Stream), full-screen presentations. Not
// screen capture, device APIs or opening external apps.
const APP_TAB_PERMISSIONS = new Set([
  "notifications",
  "media",
  "clipboard-read",
  "clipboard-sanitized-write",
  "fullscreen",
]);

function registerAppTabContents(webContents) {
  if (webContents) appTabContents.add(webContents);
}

function isAppTabContents(webContents) {
  return Boolean(webContents) && appTabContents.has(webContents);
}

/**
 * @param {string} permission
 * @param {string} requestingUrl - the requester's URL or origin
 * @returns {boolean} whether an app tab may use the permission
 */
function isAppTabPermissionAllowed(permission, requestingUrl) {
  return (
    APP_TAB_PERMISSIONS.has(permission) &&
    typeof requestingUrl === "string" &&
    isM365AppUrl(requestingUrl)
  );
}

module.exports = { registerAppTabContents, isAppTabContents, isAppTabPermissionAllowed };
