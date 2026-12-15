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
 * window. Any other popup is also kept on trusted sites after it opens
 * (lockProfileLinkPopup), since a redirect never reaches this handler; a
 * federated identity provider outside Microsoft has to be listed in
 * `urlHandling.navigationLock.extraOrigins` (or `auth.webLogin.extraHosts`)
 * for such a popup to reach it.
 *
 * Pure (no Electron imports): `loadInView` is injected so the branch is
 * unit-testable; `installProfileWindowOpenHandler` is the thin binder that
 * targets a real webContents.
 */
const {
  isDocumentPictureInPictureRequest,
  documentPictureInPictureWindows,
} = require("./documentPictureInPicture");
const { loadsDocument, describeUrl } = require("../security/navigationGuard");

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
 *           onBlocked?: (origin: string) => void }} deps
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
 * profile's session. Main-frame navigations and redirects to any document
 * (http(s), blob:, data:, ...) that `isTrustedLink` refuses are prevented and
 * reported through `onBlocked` with the site's origin. Installed on every
 * allowed popup except those that start on about:blank, which Teams' own code
 * creates and steers.
 *
 * @param {Electron.WebContents} webContents - the popup's webContents
 * @param {{ isTrustedLink: (url: string) => boolean,
 *           onBlocked?: (origin: string) => void }} deps
 */
function lockProfileLinkPopup(webContents, { isTrustedLink, onBlocked = () => {} }) {
  const keepOnTrustedSites = (details) => {
    if (!details?.isMainFrame || typeof details.url !== "string") return;
    // Every scheme that puts a document in the popup is judged, blob: and
    // data: included; a link the operating system opens (mailto:, msteams:)
    // leaves the popup where it is and is not this lock's concern.
    if (!loadsDocument(details.url)) return;
    if (isTrustedLink(details.url)) return;
    details.preventDefault();
    console.warn("[ProfileWindowOpenPolicy] Blocked a popup leaving the trusted sites");
    try {
      onBlocked(describeUrl(details.url).origin);
    } catch {
      // Reporting is best effort; the navigation is already blocked.
    }
  };
  webContents.on("will-navigate", keepOnTrustedSites);
  webContents.on("will-redirect", keepOnTrustedSites);
}

// about:blank popups are the one exception to the lock: Teams' own code
// creates them and decides where they go.
function startsBlank(url) {
  return typeof url !== "string" || url === "" || url.startsWith("about:blank");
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
        navigateDeepLink(loadTargetWebContents, url, config.chromeUserAgent);
        activate?.();
      },
    })
  );
  documentPictureInPictureWindows.watchOpener(targetWebContents, config);
  // Only wired with a trust check, the same one the handler above asked.
  if (isTrustedLink) {
    targetWebContents.on("did-create-window", (child, details) => {
      if (!startsBlank(details?.url) && child?.webContents) {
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
