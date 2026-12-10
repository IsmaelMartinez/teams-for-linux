/**
 * Window-open policy for profile `WebContentsView`s and their descendants
 * (ADR-020 Phase 2).
 *
 * Profile views historically installed NO `setWindowOpenHandler` at all — only
 * the root window has one (`onNewWindow` in mainAppWindow/index.js) — so every
 * `window.open()` from a profile view took Electron's default path: a bare new
 * BrowserWindow inheriting the view's partition (and, on Electron 45, no
 * preload: the popup is sandboxed and context-isolated). This policy ports
 * the ONE part of the root behaviour that is provably safe per view:
 *
 *   - Teams deep links matching `meetupJoinRegEx` (meeting joins, but the
 *     default pattern also covers `/l/chat/`, `/l/channel/`, `/l/team/`, …):
 *     denied as a popup and, when `onNewWindowOpenMeetupJoinUrlInApp` is set,
 *     loaded IN THE ORIGINATING PROFILE VIEW — never in the root window, which
 *     is a different profile (#2867's window.open shape).
 *
 *   - The Document Picture-in-Picture popup (documentPictureInPicture.js):
 *     allowed with the same always-on-top window options as the root window.
 *
 *   - Ordinary web links (a link-shaped open — `target=_blank` or a bare
 *     `window.open(url)` — of http/https to anything that is neither a Teams
 *     host nor a Microsoft sign-in host): denied as a popup and handed to
 *     `openExternal` — the same browser the root window uses — so they open
 *     where the user is already signed in instead of in a bare app window.
 *
 * Everything else (Teams pages, Microsoft sign-in hosts including the
 * government ones, about:blank, other schemes, and any popup-shaped open)
 * stays on Electron's default `allow`, so in-app sign-in popups keep working.
 * Popup-shaped means `window.open` with window features (Electron reports
 * disposition `new-window`): that is how sign-in popups open, including
 * federated IdPs (ADFS, Okta, …) on customer hosts no host list can name, and
 * sign-in must finish in the profile's session, not the browser's.
 *
 * The root window's Ctrl+click in-app override and auth-popup recovery are
 * NOT ported yet: the Ctrl override reads input state tracked only on the
 * root window, and the deny path is coupled to root-only auth recovery. They land together with
 * per-profile auth recovery (tracked on #2495 with #2867).
 *
 * Pure (no Electron imports): `loadInView` and `openExternal` are injected so
 * the branch is unit-testable; `installProfileWindowOpenHandler` is the thin
 * binder that targets a real webContents.
 */
const {
  isDocumentPictureInPictureRequest,
  documentPictureInPictureWindows,
} = require("./documentPictureInPicture");
const { isInAppSignInUrl } = require("./openerWebPreferences");
const {
  GOV_SIGN_IN_HOST,
  GOV_TEAMS_DOMAIN,
  hasAnyDomainSuffix,
  stripMcasSuffix,
  isAuthLoginUrl,
  isTeamsContentUrl,
} = require("../helpers/teamsHosts");

// A web link that is not a Teams page and not a Microsoft sign-in page.
// Those two stay in the profile so in-app sign-in popups keep working.
function isOrdinaryWebLink(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  return !(
    isInAppSignInUrl(url) ||
    isAuthLoginUrl(url) ||
    isTeamsContentUrl(url) ||
    hasAnyDomainSuffix(stripMcasSuffix(parsed.hostname), [GOV_SIGN_IN_HOST, GOV_TEAMS_DOMAIN])
  );
}

// `window.open` with window features (width/height, popup) — the shape of a
// sign-in popup. Link clicks and bare `window.open(url)` arrive as tabs.
function isPopupShaped(details) {
return details?.disposition === "new-window" && Boolean(details?.features);
}

function createProfileWindowOpenHandler({ config, loadInView, openExternal }) {
  // Compiled once, not per window.open. `meetupJoinRegEx` is user-configurable
  // and the config validator only checks it is a string — a malformed pattern
  // must degrade to "no deep-link interception" (the pre-policy default),
  // never throw inside the window-open handler (an uncaught main-process
  // exception is fatal, app/index.js).
  let deepLinkRe = null;
  if (config.meetupJoinRegEx) {
    try {
      deepLinkRe = new RegExp(config.meetupJoinRegEx);
    } catch {
      console.warn(
        "[ProfileWindowOpenPolicy] Invalid meetupJoinRegEx; deep-link interception disabled for profile views"
      );
    }
  }
  return (details) => {
    if (isDocumentPictureInPictureRequest(details, config)) {
      return documentPictureInPictureWindows.windowOpenResponse(details);
    }
    const url = typeof details?.url === "string" ? details.url : "";
    if (deepLinkRe?.test(url)) {
      if (config.onNewWindowOpenMeetupJoinUrlInApp) {
        loadInView(url);
      }
      return { action: "deny" };
    }
    if (openExternal && !isPopupShaped(details) && isOrdinaryWebLink(url)) {
      openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  };
}

/**
 * Install the policy on `targetWebContents`. Deep links always load into
 * `loadTargetWebContents` — the ORIGINATING PROFILE VIEW — even when the
 * target is one of its descendants (a popup or webview guest), so a meeting
 * link clicked inside an auth popup lands in the profile, not in the popup.
 * `activate` is then called so that profile becomes the visible one: the link
 * may have come from a popup belonging to a BACKGROUND profile, and silently
 * navigating a hidden view would leave the user staring at the wrong tenant.
 *
 * @param {Electron.WebContents} targetWebContents
 * @param {{ config: object, loadTargetWebContents?: Electron.WebContents,
 *           activate?: () => void, allowsLoad?: (url: string) => boolean,
 *           openExternal?: (url: string) => void }} deps
 */
// Fire-and-forget navigation into the originating profile view. The SPA
// taking over the route rejects the load with ERR_ABORTED in normal use
// (#2950), and the process-wide unhandledRejection handler exits on anything
// it cannot classify — so the failure is handled HERE and the function never
// rejects; callers do not await it.
async function navigateDeepLink(webContents, url, userAgent) {
  try {
    await webContents.loadURL(url, { userAgent });
  } catch (error) {
    console.debug(
      "[ProfileWindowOpenPolicy] Deep-link navigation interrupted",
      { code: error?.code ?? error?.errno }
    );
  }
}

function installProfileWindowOpenHandler(
  targetWebContents,
  { config, loadTargetWebContents = targetWebContents, activate, allowsLoad = () => true, openExternal }
) {
  targetWebContents.setWindowOpenHandler(
    createProfileWindowOpenHandler({
      config,
      openExternal,
      loadInView: (url) => {
        if (loadTargetWebContents.isDestroyed?.()) return;
        // loadURL raises no will-navigate, so the navigation lock is asked
        // before the link is loaded (security/navigationGuard.js).
        if (!allowsLoad(url)) return;
        // Deliberately not awaited: the window-open handler is synchronous,
        // and activation must not depend on the navigation resolving.
        navigateDeepLink(loadTargetWebContents, url, config.chromeUserAgent);
        activate?.();
      },
    })
  );
  documentPictureInPictureWindows.watchOpener(targetWebContents, config);
}

module.exports = {
  createProfileWindowOpenHandler,
  installProfileWindowOpenHandler,
};
