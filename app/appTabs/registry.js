/**
 * Which webContents are app tabs, which hosts they serve, and what they may do.
 *
 * Shared with the session permission handlers (security/permissions.js): app
 * tabs share the Teams session, whose handlers otherwise trust only Teams and
 * sign-in pages. Pure (no Electron imports) so it is unit-testable.
 */
const { isInAppHostUrl } = require("../mainAppWindow/inAppWindowPolicy");

const appTabContents = new WeakSet();
// Every page of the in-app apps: app tabs, their popups and the listed
// windows (urlHandling.inAppHosts). They share the Teams session, so Teams'
// session-wide request handling must be able to tell their traffic apart.
const inAppContents = new WeakSet();

// urlHandling.inAppHosts, set once at startup when tabs are on. Empty until
// then, so no request is ever allowed by the app tab rule.
let appTabHosts = new Set();

// What an app in a tab needs: Outlook reminders, copy in Office, camera and
// microphone (Clipchamp, Stream), full-screen presentations. Not screen
// capture, device APIs, opening external apps, or reading the clipboard:
// keyboard paste works without it, and only buttons that read the clipboard
// through the async Clipboard API lose it.
const APP_TAB_PERMISSIONS = new Set([
  "notifications",
  "media",
  "clipboard-sanitized-write",
  "fullscreen",
]);

/** @param {Set<string>} hosts - from buildInAppHosts */
function setAppTabHosts(hosts) {
  appTabHosts = hosts instanceof Set ? hosts : new Set();
}

function registerAppTabContents(webContents) {
  if (!webContents) return;
  appTabContents.add(webContents);
  inAppContents.add(webContents);
}

// An app tab's popup or a listed window: in-app, but not an app tab (no app
// tab permissions, and quitting does not wait for it).
function registerInAppContents(webContents) {
  if (webContents) inAppContents.add(webContents);
}

function isInAppContents(webContents) {
  return Boolean(webContents) && inAppContents.has(webContents);
}

function isAppTabContents(webContents) {
  return Boolean(webContents) && appTabContents.has(webContents);
}

/**
 * @param {string} permission
 * @param {string} requestingUrl - the requester's URL or origin
 * @returns {boolean} whether an app tab may use the permission: only for a
 *   requester exactly on urlHandling.inAppHosts, so a frame embedded from any
 *   other host is refused.
 */
function isAppTabPermissionAllowed(permission, requestingUrl) {
  return APP_TAB_PERMISSIONS.has(permission) && isInAppHostUrl(appTabHosts, requestingUrl);
}

module.exports = {
  setAppTabHosts,
  registerAppTabContents,
  isAppTabContents,
  registerInAppContents,
  isInAppContents,
  isAppTabPermissionAllowed,
};
