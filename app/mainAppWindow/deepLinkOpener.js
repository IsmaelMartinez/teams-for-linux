const { DeferredDeepLink } = require("./deferredDeepLink");


/**
 * Opens Teams deep links on one surface: the root window's webContents, or,
 * with multiple accounts, the active profile's view (ADR-020). In-page
 * routing is preferred over a full navigation, and a link that would need the
 * full navigation during a call waits for the call to end.
 *
 * The surface is resolved once per link and kept for the whole call,
 * including a deferred release, so a link never follows a profile switch made
 * while it waited. Never log a link: it carries the recipient or meeting.
 *
 * @param {object} deps
 * @param {{navigateInPage: Function, focusCompose: Function}} deps.router
 * @param {() => Electron.WebContents} deps.resolveTarget - Surface for a new
 *   link; must fall back to the root window itself
 * @param {() => {url: string, chromeUserAgent: string}} deps.getConfig
 * @param {() => boolean} deps.isCallActive
 * @param {number} deps.deferDelayMs - Wait after a call ends before a held link opens
 * @param {() => boolean} [deps.isMultiAccount] - Whether multi-account is on.
 *   The rechecks after the probe and the destroyed-target drop exist for
 *   profile views; with it off the sequence is the single window's, as before.
 * @param {(webContents: object) => boolean} [deps.isLeftBlank] - Multi-account:
 *   whether a webContents is the root window, blank because Profile 0 was removed
 * @param {(webContents: object) => void} [deps.onTargeted] - Told each time a
 *   link takes a webContents, so an older link still loading there can yield
 * @param {(webContents: object) => string} [deps.getTeamsUrl] - The Teams URL
 *   configured for a webContents' profile (profiles can name their own host);
 *   the router accepts its origin. Defaults to the global `url`.
 * @param {() => (((webContents: object) => unknown)|null)} [deps.getActivator] -
 *   Multi-account only: brings a webContents' profile to the front. The user
 *   can switch profile while a link waits for a call or for the in-page probe,
 *   so its view is brought forward and focused right before the link is shown.
 * @returns {{open: (url: string, target?: Electron.WebContents) => Promise<void>,
 *   deferred: DeferredDeepLink}}
 */
function createDeepLinkOpener({
  router,
  resolveTarget,
  getConfig,
  isCallActive,
  deferDelayMs,
  getActivator = () => null,
  getTeamsUrl = () => getConfig().app.url,
  onTargeted = () => {},
  isMultiAccount = () => false,
  isLeftBlank = () => false,
}) {
  const isGone = (target) => !target || target.isDestroyed() || isLeftBlank(target);
  // Bumped per `open` call: after its await, only the newest call may fall back.
  let generation = 0;

  const deferred = new DeferredDeepLink(
    (url, target) =>
      open(url, target).catch(() => console.debug("[DEEPLINK] deferred navigation failed")),
    deferDelayMs
  );

  /**
   * @param {string} url - Deep link URL resolved from the launch argument
   * @param {Electron.WebContents} [pinnedTarget] - Surface fixed by an earlier
   *   step (a deferred release, or the caller that already resolved it)
   */
  async function open(url, pinnedTarget) {
    // The newest link wins, whichever way it ends up opening: one held from
    // earlier must not open over it, and the full navigation below can outlast
    // the release delay before `did-navigate` would get to cancel it.
    deferred.cancel();
    const mine = ++generation;

    const multi = isMultiAccount();
    const target = pinnedTarget ?? resolveTarget();
    if (multi && isGone(target)) {
      console.debug("[DEEPLINK] target closed before the link could open, dropped");
      return;
    }
    onTargeted(target);
    const config = getConfig();
    const teamsUrl = getTeamsUrl(target);

    // The user can switch profile while the SPA is probed (up to ~750 ms), which
    // hides `target`. Bring it forward again right before anything the user is
    // meant to see: activating the active profile is a no-op, and with the flag
    // off there is no activator.
    const bringForward = () => {
      const activate = getActivator();
      if (activate) {
        activate(target);
        target.focus();
      }
    };

    const routed = await router.navigateInPage(target, url, teamsUrl);

    // Multi-account: a newer link, or the profile's removal, during the probe
    // ends this one before it touches anything (also when it routed).
    if (multi) {
      if (mine !== generation) {
        console.debug("[DEEPLINK] superseded by a newer link, skipped");
        return;
      }
      if (isGone(target)) {
        console.debug("[DEEPLINK] target closed before the link could open, dropped");
        return;
      }
    }

    if (routed) {
      console.debug("[DEEPLINK] routed in page");
      bringForward();
      const { focused, afterMs } = await router.focusCompose(target, url, teamsUrl);
      const outcome = focused ? `focused after ${afterMs} ms` : "not found";
      console.debug(`[DEEPLINK] compose box ${outcome}`);
      return;
    }

    // A released link is not held off by the second-instance cooldown, so a
    // newer one can arrive during the probe; it owns the fallback then.
    if (mine !== generation) {
      console.debug("[DEEPLINK] superseded by a newer link, fallback skipped");
      return;
    }

    // Any active call defers, not only one in `target`: a call elsewhere is
    // rare enough that holding the link is cheaper than tracking calls per surface.
    if (isCallActive()) {
      // Only the URL is kept, never logged: it carries the recipient or meeting.
      console.info("[DEEPLINK] in-page routing unavailable during a call, deferring to the call end");
      deferred.defer(url, target);
      return;
    }

    console.debug("[DEEPLINK] in-page routing unavailable, reloading");
    bringForward();
    await target.loadURL(url, { userAgent: config.platform.chromeUserAgent });
  }

  return { open, deferred };
}

module.exports = { createDeepLinkOpener };
