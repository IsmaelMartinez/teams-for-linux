/**
 * Join Meeting and Return to Teams navigation.
 *
 * Both act on one Teams surface: the root window's webContents, or with
 * multiple accounts (ADR-020) the active profile's view. Joining remembers
 * which surface it left and from where, and Return to Teams puts that same
 * surface back, whichever profile is active by then.
 *
 * Never log a meeting URL: its query parameters may contain tokens.
 */
const { isTeamsHost } = require("../helpers/teamsHosts");

const PUBLIC_HOSTS = ["teams.microsoft.com", "teams.cloud.microsoft"];

class MeetingNavigation {
  #getTarget;
  #getConfig;
  #getActivator;
  #getTeamsUrl;
  #isMultiAccount;
  #showWindow;
  #showError;
  #preJoinUrl = null;
  #preJoinTarget = null;
  // Bumped by every Join, so a Return that was awaiting its load can tell
  // whether a newer Join replaced the snapshot it was about to clear.
  #snapshotVersion = 0;

  /**
   * @param {object} deps
   * @param {() => Electron.WebContents} deps.getTarget - Surface to navigate
   * @param {() => {url: string, chromeUserAgent: string, meetupJoinRegEx: string}} deps.getConfig
   * @param {() => (((webContents: object) => unknown)|null)} [deps.getActivator] -
   *   Multi-account only: brings a webContents' profile to the front
   * @param {(webContents: object) => string} [deps.getTeamsUrl] - The Teams URL
   *   configured for a surface's profile (profiles can name their own host);
   *   defaults to the global `url`
   * @param {() => boolean} [deps.isMultiAccount] - Whether multi-account is on.
   *   Everything that exists for profile views (a profile's own host, focusing
   *   the view, forgetting the snapshot after Return) is off without it, so a
   *   single window behaves exactly as it always did.
   * @param {() => void} deps.showWindow - Brings the app window to the front
   * @param {(title: string, message: string) => void} deps.showError
   */
  constructor({
    getTarget,
    getConfig,
    getActivator = () => null,
    getTeamsUrl = () => getConfig().app.url,
    isMultiAccount = () => false,
    showWindow,
    showError,
  }) {
    this.#getTarget = getTarget;
    this.#getConfig = getConfig;
    this.#getActivator = getActivator;
    this.#getTeamsUrl = getTeamsUrl;
    this.#isMultiAccount = isMultiAccount;
    this.#showWindow = showWindow;
    this.#showError = showError;
  }

  async join(meetingUrl) {
    try {
      // Validate the incoming URL up front so a parse failure or a
      // non-matching URL falls through to the outer catch rather than
      // ending up assigned raw inside the Teams window.
      const parsed = new URL(meetingUrl);
      if (!this.#isMeetingUrl(meetingUrl)) {
        throw new Error("Not a recognised meeting URL");
      }

      // One surface for the whole call, so the snapshot and the navigation
      // cannot land on different profiles.
      const target = this.#getTarget();

      // Snapshot the current Teams URL so the user can jump back after the
      // meeting ends (see #2322). Skip the snapshot if we're already on a
      // meeting URL (e.g. a prior takeover page) so repeat joins don't
      // overwrite the last known good Teams location. A snapshot taken on
      // another surface says nothing about this one, so it is dropped.
      const currentUrl = target.getURL();
      const ownHost = this.#ownHostOf(target);
      if (!this.#isMeetingUrl(currentUrl, ownHost)) {
        this.#preJoinUrl = currentUrl;
      } else if (this.#preJoinTarget !== target) {
        this.#preJoinUrl = null;
      }
      this.#preJoinTarget = target;
      this.#snapshotVersion += 1;

      // Navigate inside the loaded Teams SPA (same-origin) so the app shell
      // is preserved when the org allows authenticated join. Only rewrite
      // to the current origin when the current page is actually on a Teams
      // host; otherwise (login page, error page) navigate to the URL as-is.
      const destination = this.#isValidTeamsUrl(currentUrl, ownHost)
        ? new URL(currentUrl).origin + parsed.pathname + parsed.search + parsed.hash
        : parsed.href;
      const script = `window.location.assign(${JSON.stringify(destination)});`;
      this.#showWindow();
      // The window's own focus lands on the root webContents, which sits
      // behind a profile's view.
      if (this.#isMultiAccount()) target.focus();
      await target.executeJavaScript(script, true);
    } catch {
      // Avoid logging the error object: URL query parameters may contain tokens.
      console.error("[JOIN_MEETING] Failed to navigate to meeting URL");
      this.#showError("Error", "Failed to join meeting. Please check the URL.");
    }
  }

  /**
   * Drops the snapshot taken on a surface that outlives its account: the root
   * window stays when Profile 0 is removed, so isDestroyed() does not tell.
   */
  forget(webContents) {
    if (this.#preJoinTarget !== webContents) return;
    this.#preJoinUrl = null;
    this.#preJoinTarget = null;
  }

  async returnToTeams() {
    const config = this.#getConfig();
    try {
      // The surface that joined, if it is still there. If it is gone (its
      // profile was removed) the snapshot belongs to that account and is
      // ignored: the active surface goes to the configured Teams URL rather
      // than to another account's page.
      const joined = this.#preJoinTarget;
      const joinedGone = Boolean(joined) && joined.isDestroyed();
      const target = joined && !joinedGone ? joined : this.#getTarget();
      // The target profile's own Teams URL, which can be another host than the
      // global one; its origin is also what makes a snapshot a Teams page.
      const teamsUrl = this.#isMultiAccount() ? this.#getTeamsUrl(target) : config.app.url;
      const url =
        !joinedGone && this.#isValidTeamsUrl(this.#preJoinUrl, this.#ownHostOf(target))
          ? this.#preJoinUrl
          : teamsUrl;
      // The profile may have been switched away from since joining: bring it
      // back so the navigation is visible.
      this.#getActivator()?.(target);
      this.#showWindow();
      if (this.#isMultiAccount()) target.focus();
      const version = this.#snapshotVersion;
      await target.loadURL(url, { userAgent: config.platform.chromeUserAgent });
      // Multi-account: the snapshot has done its job. Keeping it would let a
      // later Return, after switching profile, reload this old page and pull
      // the user back to this profile. A failed load keeps it so Return can be
      // retried. Without multi-account the snapshot stays, as it always did.
      // Only if no Join landed during the load: its snapshot is newer.
      if (this.#isMultiAccount() && version === this.#snapshotVersion) {
        this.#preJoinUrl = null;
        this.#preJoinTarget = null;
      }
    } catch {
      console.error("[RETURN_TO_TEAMS] Navigation failed");
      this.#showError("Error", "Failed to return to Teams.");
    }
  }

  // The profile's own Teams URL, only when multi-account is on: it is what
  // lets a page on a profile's custom host count as a Teams page or a meeting.
  #ownHostOf(target) {
    return this.#isMultiAccount() ? this.#getTeamsUrl(target) : undefined;
  }

  // The pattern only knows the public Teams hosts, but Join rewrites a meeting
  // onto the profile's own host (GovCloud, say). A page on that host counts too,
  // judged by its path, query and fragment rebased onto a public host.
  #isMeetingUrl(url, teamsUrl) {
    if (!url || typeof url !== "string") return false;
    const pattern = this.#getConfig().urlHandling.meetupJoinRegEx;
    if (!pattern) return false;
    try {
      const regex = new RegExp(pattern);
      if (regex.test(url)) return true;
      if (typeof teamsUrl !== "string") return false;
      const { origin, pathname, search, hash } = new URL(url);
      if (origin !== new URL(teamsUrl).origin) return false;
      return PUBLIC_HOSTS.some((host) => regex.test(`https://${host}${pathname}${search}${hash}`));
    } catch {
      return false;
    }
  }

  // A Teams page: a known Teams host, or the origin of the profile's own
  // configured URL (a profile can sit on another host, such as GovCloud).
  #isValidTeamsUrl(url, teamsUrl) {
    if (!url || typeof url !== "string") return false;
    try {
      const { protocol, hostname, origin } = new URL(url);
      if (protocol !== "https:") return false;
      return (
        isTeamsHost(hostname) ||
        (typeof teamsUrl === "string" && origin === new URL(teamsUrl).origin)
      );
    } catch {
      return false;
    }
  }
}

module.exports = MeetingNavigation;
