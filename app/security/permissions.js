const path = require("node:path");
const { fileURLToPath } = require("node:url");
const { isPermissionTrustedHost } = require("../helpers/teamsHosts");
const { isSafeExternalUrl, schemeOf } = require("../helpers/externalUrl");
const { isMeetingPopout } = require("../mainAppWindow/meetingPopout");
const { isAppTabContents, isAppTabPermissionAllowed } = require("../appTabs/registry");
const { normalizeOrigin } = require("../webauthn/originAllowlist");

const APP_ROOT = path.join(__dirname, "..");

// Without these handlers Electron grants every permission request, so any
// page opened in an app window (a popup from a profile view, a link opened
// in-app, a navigation away from Teams) could use the microphone, camera or
// notifications without a prompt (GHSA-58j7-22f8-6xqp).
//
// A request is granted when the requester itself is trusted. A cross-origin
// frame inside a trusted page (Whiteboard, Loop, SharePoint embedded by Teams)
// only inherits the permissions Chromium already gates per frame with
// Permissions Policy; the rest (notifications, device APIs, file system) need
// a trusted requester. Opening external apps is narrower: a trusted requester
// may open only the schemes in helpers/externalUrl.js, and any other main
// frame only mail and phone links.

const FRAME_POLICY_GATED = new Set([
  "media",
  "display-capture",
  "clipboard-read",
  "clipboard-sanitized-write",
  "fullscreen",
]);

// Chromium asks before a public page may call 127.0.0.1 (Local Network
// Access). Okta FastPass needs it to reach Okta Verify. Only the origins a user
// lists in auth.allowLoopbackFor get it, and nothing else.
const LOOPBACK_PERMISSIONS = new Set(["loopback-network", "local-network-access"]);

// Names the option, never the origin: a sign-in host identifies the tenant.
const LOOPBACK_HINT = "Add the sign-in origin to auth.allowLoopbackFor to let it reach local apps such as Okta Verify";

// Schemes any main frame may hand to the system without a trusted requester.
const OPEN_EXTERNAL_ANY_PAGE = new Set(["mailto:", "tel:"]);

const MAX_LOGGED_DENIALS = 100;

function originOf(url) {
  try {
    const { origin } = new URL(url);
    return origin === "null" ? null : origin;
  } catch {
    return null;
  }
}

/**
 * Whether a page or requester URL may use device permissions.
 * @param {string} url - a page URL or an origin
 * @param {Set<string>} trustedOrigins - the configured URL and profile URL origins
 * @returns {boolean}
 */
function isTrustedUrl(url, trustedOrigins) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (trustedOrigins.has(parsed.origin)) return true;
  // The app's own local pages (picker, dialogs, toasts), as in isSenderAllowed.
  if (parsed.protocol === "file:") {
    try {
      return fileURLToPath(parsed).startsWith(APP_ROOT + path.sep);
    } catch {
      return false;
    }
  }
  if (parsed.protocol !== "https:") return false;
  return isPermissionTrustedHost(parsed.hostname);
}

/**
 * Pure decision used by both handlers.
 * An app tab (appTabs/registry.js) also grants a Microsoft 365 requester the
 * app tab permission set; nothing else is widened for it.
 *
 * @param {{ permission: string, isMainFrame?: boolean, topLevelUrl?: string, requestingUrl?: string, externalURL?: string, fromAppTab?: boolean }} request
 * @param {Set<string>} trustedOrigins
 * @param {Set<string>} [loopbackOrigins] - origins allowed loopback access only
 * @returns {boolean}
 */
function isPermissionAllowed(
  { permission, isMainFrame, topLevelUrl, requestingUrl, externalURL, fromAppTab },
  trustedOrigins,
  loopbackOrigins = new Set(),
) {
  const trustedRequester = typeof requestingUrl === "string" && isTrustedUrl(requestingUrl, trustedOrigins);
  if (permission === "openExternal") {
    if (trustedRequester) return isSafeExternalUrl(externalURL);
    return Boolean(isMainFrame) && OPEN_EXTERNAL_ANY_PAGE.has(schemeOf(externalURL));
  }
  if (trustedRequester) return true;
  if (fromAppTab && isAppTabPermissionAllowed(permission, requestingUrl)) return true;
  if (LOOPBACK_PERMISSIONS.has(permission)) return loopbackOrigins.has(originOf(requestingUrl));
  return (
    FRAME_POLICY_GATED.has(permission) &&
    typeof topLevelUrl === "string" &&
    isTrustedUrl(topLevelUrl, trustedOrigins)
  );
}

// Local pages report a bare `file:///` origin, which says nothing about which
// file asked; their requestingUrl carries the path isTrustedUrl checks against
// the app directory. Web pages keep the origin, which for the about:blank PiP
// window is the inherited Teams origin.
function requesterOf(details, origin) {
  const url = details?.requestingUrl;
  return typeof url === "string" && url.startsWith("file:") ? url : origin;
}

// Logged instead of the origin, which can name a tenant's identity provider.
function schemeLabel(url) {
  return schemeOf(url)?.slice(0, -1) ?? "unknown";
}

// A fullscreen request names only the page's URL, about:blank for a meeting
// pop-out, although Teams draws it and it can show nothing else.
const isPopoutFullscreen = (webContents, permission) =>
  permission === "fullscreen" && isMeetingPopout(webContents);

function topLevelUrlOf(webContents) {
  try {
    return webContents?.getURL();
  } catch {
    return undefined;
  }
}

/**
 * Reduce auth.allowLoopbackFor to exact https origins. Malformed entries
 * are dropped with a warning that gives their count, never their values, since
 * an identity provider host identifies the tenant.
 * @param {unknown} entries
 * @returns {Set<string>}
 */
function buildLoopbackOrigins(entries) {
  const origins = new Set();
  if (!Array.isArray(entries)) return origins;
  let rejected = 0;
  for (const entry of entries) {
    const origin = normalizeOrigin(entry);
    if (origin) origins.add(origin);
    else rejected += 1;
  }
  if (rejected > 0) {
    console.warn("[PERMISSIONS] Ignored malformed auth.allowLoopbackFor entries", {
      rejected,
      expected: "exact https origin, e.g. https://yourorg.okta.com",
    });
  }
  return origins;
}

/**
 * Install permission handlers on the default session and on every session
 * created later (profile partitions).
 * @param {object} config - app config; `url` is trusted alongside the Teams hosts,
 *   and `auth.allowLoopbackFor` lists origins allowed to reach local apps
 * @param {Electron.App} app
 * @param {Electron.Session} defaultSession
 * @param {() => string[]} [getProfileUrls] - custom profile URLs, read per request
 */
function installPermissionHandlers(config, app, defaultSession, getProfileUrls = () => []) {
  const trustedOrigins = () =>
    new Set([config.app.url, ...getProfileUrls()].map(originOf).filter(Boolean));
  const loopbackOrigins = buildLoopbackOrigins(config.auth?.allowLoopbackFor);
  const loggedDenials = new Set();

  const decide = (webContents, permission, details, requestingUrl) => {
    const allowed = isPopoutFullscreen(webContents, permission) || isPermissionAllowed(
      {
        permission,
        isMainFrame: details?.isMainFrame,
        topLevelUrl: topLevelUrlOf(webContents),
        requestingUrl,
        externalURL: details?.externalURL,
        fromAppTab: isAppTabContents(webContents),
      },
      trustedOrigins(),
      loopbackOrigins,
    );
    // A refused link is about the link, not the page: a trusted page is
    // refused too when the link's scheme is not one the app opens.
    const refusedLink = permission === "openExternal";
    const linkScheme = refusedLink ? schemeLabel(details?.externalURL) : "";
    const key = `${permission}|${originOf(requestingUrl) ?? "unknown"}|${linkScheme}`;
    if (!allowed && loggedDenials.size < MAX_LOGGED_DENIALS && !loggedDenials.has(key)) {
      loggedDenials.add(key);
      if (refusedLink) {
        console.warn("[PERMISSIONS] Refused to open an external link", { scheme: linkScheme });
      } else {
        console.warn("[PERMISSIONS] Denied permission for an untrusted origin", {
          permission,
          scheme: schemeLabel(requestingUrl),
          ...(LOOPBACK_PERMISSIONS.has(permission) && { hint: LOOPBACK_HINT }),
        });
      }
    }
    return allowed;
  };

  const applyTo = (targetSession) => {
    try {
      // For the about:blank Document PiP window requestingUrl is about:blank,
      // while securityOrigin carries the inherited Teams origin.
      targetSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
        const origin = details?.securityOrigin || details?.requestingUrl;
        callback(decide(webContents, permission, details, requesterOf(details, origin)));
      });
      targetSession.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) =>
        decide(webContents, permission, details, requesterOf(details, requestingOrigin)),
      );
    } catch (error) {
      console.error("[PERMISSIONS] Could not install permission handlers", { message: error.message });
    }
  };

  if (defaultSession) applyTo(defaultSession);
  app.on("session-created", applyTo);
}

module.exports = { installPermissionHandlers, isPermissionAllowed, isTrustedUrl, buildLoopbackOrigins };
