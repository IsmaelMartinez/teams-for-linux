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
 *   - The meeting pop-outs (meetingPopout.js): allowed as in the root window.
 *
 *   - A direct Microsoft login popup, only when `interceptAuthPopup` takes it:
 *     auth recovery (authRecovery.js) does so when the originating profile's
 *     own session recently reported an auth failure, recovers THAT profile
 *     and the popup is denied. Healthy-session login popups are not taken,
 *     and neither is a login host the recovery list does not know (sovereign
 *     clouds, federated IdPs): those keep the default below.
 *
 *   - A popup on a site the profile view does not trust (anything but the
 *     sign-in hosts, Teams and the trusted-site options, such as
 *     `urlHandling.navigationLock.extraOrigins`): denied, and the link opens
 *     in the default browser, as a plain click does in the root window. A
 *     popup always shares its opener's session, which holds the profile's
 *     Microsoft sign-in cookies, so an untrusted page must not get one
 *     (GHSA-6qcf-jcxp-6pcq). The root window's Ctrl+click in-app override is
 *     not ported: it reads input state tracked only on the root window.
 *
 * Everything else stays on Electron's default `allow`: sign-in and trusted
 * popups, and about:blank, which in a profile view opens as a real window the
 * user can sign in from, unlike the root window's, which dies in a hidden
 * window. A popup that starts on a URL is also kept on trusted sites after it
 * opens (lockProfileLinkPopup), since a redirect never reaches this handler; a
 * federated identity provider outside Microsoft has to be listed in
 * `urlHandling.navigationLock.extraOrigins` (or `auth.webLogin.extraHosts`) for
 * such a popup to reach it.
 *
 * Pure (no Electron imports): `loadInView` is injected so the branch is
 * unit-testable; `installProfileWindowOpenHandler` is the thin binder that
 * targets a real webContents.
 */
const {
  isDocumentPictureInPictureRequest,
  documentPictureInPictureWindows,
} = require("./documentPictureInPicture");
const { isMeetingPopoutRequest, meetingPopoutResponse } = require("./meetingPopout");

function createProfileWindowOpenHandler({
  config,
  loadInView,
  interceptAuthPopup,
  isTrustedLink = () => false,
  openExternally = () => {},
}) {
  // Compiled once, not per window.open. `meetupJoinRegEx` is user-configurable
  // and the config validator only checks it is a string — a malformed pattern
  // must degrade to "no deep-link interception" (the pre-policy default),
  // never throw inside the window-open handler (an uncaught main-process
  // exception is fatal, app/index.js).
  let deepLinkRe = null;
  if (config.urlHandling?.meetupJoinRegEx) {
    try {
      deepLinkRe = new RegExp(config.urlHandling?.meetupJoinRegEx);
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
    if (isMeetingPopoutRequest(details, config)) {
      return meetingPopoutResponse();
    }
    const url = typeof details?.url === "string" ? details.url : "";
    if (deepLinkRe?.test(url)) {
      if (config.urlHandling.openMeetupJoinInApp) {
        loadInView(url);
      }
      return { action: "deny" };
    }
    if (interceptAuthPopup?.(url)) {
      return { action: "deny" };
    }
    if (url === "" || url.startsWith("about:blank") || isTrustedLink(url)) {
      return { action: "allow" };
    }
    openExternally(url);
    return { action: "deny" };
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
 *           interceptAuthPopup?: (url: string) => boolean,
 *           isTrustedLink?: (url: string) => boolean,
 *           openExternally?: (url: string) => void,
 *           onBlocked?: (origin: string) => void,
 *           openLink?: (url: string) => void }} deps - `openLink` replaces the
 *   navigation for a window that belongs to a call, which that could end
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

/**
 * Keep a popup that started on a URL off untrusted sites. Electron runs a
 * redirect inside the popup without asking the window-open handler, so a
 * trusted start URL is not enough: an OAuth request on the Microsoft sign-in
 * host can name a callback on any site, which would then run with the
 * profile's session. Main-frame navigations and redirects to an http(s) site
 * that `isTrustedLink` refuses are prevented and reported through `onBlocked`
 * with the site's origin. A popup that starts on about:blank is left alone:
 * Teams' own code creates those and decides where they go.
 *
 * @param {Electron.WebContents} webContents - the popup's webContents
 * @param {{ isTrustedLink: (url: string) => boolean,
 *           onBlocked?: (origin: string) => void }} deps
 */
function lockProfileLinkPopup(webContents, { isTrustedLink, onBlocked = () => {} }) {
  const keepOnTrustedSites = (details) => {
    if (!details?.isMainFrame || typeof details.url !== "string") return;
    let parsed;
    try {
      parsed = new URL(details.url);
    } catch {
      return;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return;
    if (isTrustedLink(details.url)) return;
    details.preventDefault();
    console.warn("[ProfileWindowOpenPolicy] Blocked a popup leaving the trusted sites");
    try {
      onBlocked(parsed.origin);
    } catch {
      // Reporting is best effort; the navigation is already blocked.
    }
  };
  webContents.on("will-navigate", keepOnTrustedSites);
  webContents.on("will-redirect", keepOnTrustedSites);
}

function startsOnUrl(url) {
  return typeof url === "string" && /^https?:/i.test(url);
}

function installProfileWindowOpenHandler(
  targetWebContents,
  {
    config,
    loadTargetWebContents = targetWebContents,
    activate,
    allowsLoad = () => true,
    interceptAuthPopup,
    isTrustedLink,
    openExternally,
    onBlocked,
    openLink = (url) =>
      navigateDeepLink(loadTargetWebContents, url, config.platform?.chromeUserAgent),
  }
) {
  targetWebContents.setWindowOpenHandler(
    createProfileWindowOpenHandler({
      config,
      interceptAuthPopup,
      isTrustedLink,
      openExternally,
      loadInView: (url) => {
        if (loadTargetWebContents.isDestroyed?.()) return;
        // loadURL raises no will-navigate, so the navigation lock is asked
        // before the link is loaded (security/navigationGuard.js).
        if (!allowsLoad(url)) return;
        // Deliberately not awaited: the window-open handler is synchronous,
        // and activation must not depend on the navigation resolving.
        void openLink(url);
        activate?.();
      },
    })
  );
  documentPictureInPictureWindows.watchOpener(targetWebContents, config);
  // Only wired with a trust check, the same one the handler above asked.
  if (isTrustedLink) {
    targetWebContents.on("did-create-window", (child, details) => {
      if (startsOnUrl(details?.url) && child?.webContents) {
        lockProfileLinkPopup(child.webContents, { isTrustedLink, onBlocked });
      }
    });
  }
}

module.exports = {
  createProfileWindowOpenHandler,
  installProfileWindowOpenHandler,
  lockProfileLinkPopup,
};
