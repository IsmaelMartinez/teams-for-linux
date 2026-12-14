const { SIGN_IN_HOSTS, hasAnyDomainSuffix } = require("../helpers/teamsHosts");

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
 * Hosts an in-app link popup may run unsandboxed on, any subdomain depth: the
 * Azure DevOps app sign-in (#3284) and the Microsoft sign-in pages it
 * redirects through. ADR 035 rule 8 names this as its only exception.
 */
const IN_APP_SIGN_IN_HOSTS = Object.freeze([
  "azchatops.visualstudio.com",
  ...SIGN_IN_HOSTS,
]);

/**
 * Whether a URL is an https page on IN_APP_SIGN_IN_HOSTS.
 *
 * @param {string} url
 * @returns {boolean}
 */
function isInAppSignInUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === "https:" &&
    hasAnyDomainSuffix(parsed.hostname, IN_APP_SIGN_IN_HOSTS)
  );
}

/**
 * Window options for a link the user chose to open in the app (Ctrl+click).
 * Only a sign-in popup gets the opener's `sandbox: false`, so it can report
 * back to Teams; every other link keeps Electron's sandboxed default. Unlike
 * the Document PiP window it cannot stay on about:blank, so
 * lockInAppSignInWindow keeps it on IN_APP_SIGN_IN_HOSTS instead.
 *
 * @param {Electron.BrowserWindow} parent - the Teams window that opened it
 * @param {string} url - the URL the popup opens on
 */
function inAppLinkWindowOptions(parent, url) {
  const options = { modal: true, useContentSize: true, parent };
  if (isInAppSignInUrl(url)) {
    options.webPreferences = { ...OPENER_MATCHED_WEB_PREFERENCES };
  }
  return options;
}

/**
 * In-memory partition for in-app links that are not sign-in pages. No
 * `persist:` prefix, so nothing it stores outlives the app.
 */
const ISOLATED_LINK_PARTITION = "in-app-link";

/**
 * Window options for a Ctrl+click link that is neither a sign-in page nor a
 * trusted site. A `window.open()` popup always shares its opener's session
 * (Electron ignores a `partition` in `overrideBrowserWindowOptions`), and the
 * Teams session holds the Microsoft sign-in cookies, so a page the user lets in
 * could request authorization codes for that sign-in. The app denies the
 * popup and opens the URL itself, in a window on its own in-memory partition.
 *
 * @param {Electron.BrowserWindow} parent - the Teams window the link came from
 */
function isolatedLinkWindowOptions(parent) {
  return {
    modal: true,
    useContentSize: true,
    parent,
    webPreferences: {
      partition: ISOLATED_LINK_PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  };
}

/**
 * Keep an unsandboxed in-app sign-in popup on IN_APP_SIGN_IN_HOSTS: block
 * navigations and redirects anywhere else and deny its own popups. Call it from
 * `did-create-window`, after any other window-open policy, since the last
 * handler set wins.
 *
 * @param {Electron.WebContents} webContents - the popup's webContents
 */
function lockInAppSignInWindow(webContents) {
  const keepOnSignInHosts = (event, url) => {
    if (!isInAppSignInUrl(url)) {
      event.preventDefault();
    }
  };
  webContents.on("will-navigate", keepOnSignInHosts);
  webContents.on("will-redirect", keepOnSignInHosts);
  webContents.setWindowOpenHandler(() => ({ action: "deny" }));
}

module.exports = {
  OPENER_MATCHED_WEB_PREFERENCES,
  IN_APP_SIGN_IN_HOSTS,
  isInAppSignInUrl,
  inAppLinkWindowOptions,
  ISOLATED_LINK_PARTITION,
  isolatedLinkWindowOptions,
  lockInAppSignInWindow,
};
