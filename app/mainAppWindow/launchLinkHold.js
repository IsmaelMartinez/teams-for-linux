/**
 * A link that arrives during startup, before the surface it belongs on exists.
 *
 * With multi-account on, a link belongs to the profile selected for the argv it
 * came from: a WebContentsView, or the root window for Profile 0. There is one
 * pending link, held with that profile's id until its surface takes it, so a
 * later profile switch cannot move it to another account. A newer link replaces
 * it; a removed profile's link is dropped. Without an owner (multi-account off,
 * or no profile yet) nothing is ever held.
 *
 * @param {object} deps
 * @param {(url: string) => boolean} deps.isHttpsUrl - A view runs with the
 *   full preload, so only https links are held for one
 * @param {() => boolean} deps.viewsReady - True once the profile views are wired
 * @param {() => string|null} deps.getRootProfileId - Profile 0's id, if any
 * @param {(id: string) => boolean} deps.hasProfile
 * @returns {{offer: (url: string, ownerId: string|null) => boolean,
 *   setLaunchOwner: (ownerId: string|null) => void,
 *   startRoot: (argvUrl: string|null) => string|null,
 *   take: () => {url: string, ownerId: string}|null,
 *   release: () => string|null}}
 */
function createLaunchLinkHold({ isHttpsUrl, viewsReady, getRootProfileId, hasProfile }) {
  let pending = null;
  let launchOwnerId = null;
  let rootStarted = false;
  let released = false;

  const isRoot = (ownerId) => ownerId === getRootProfileId();

  function offer(url, ownerId) {
    pending = null;
    if (!ownerId) return false;
    const waiting = isRoot(ownerId)
      ? !rootStarted
      : !released && !viewsReady() && isHttpsUrl(url);
    if (waiting) pending = { url, ownerId };
    return waiting;
  }

  function takePending() {
    const link = pending;
    pending = null;
    return link && hasProfile(link.ownerId) ? link : null;
  }

  return {
    /**
     * Takes a link newer than any pending one. True when it is held; false
     * when the caller should open it now.
     */
    offer,

    /**
     * Records the profile selected for the launch argument, which is only
     * processed after startup awaits, when another may be active.
     */
    setLaunchOwner(ownerId) {
      launchOwnerId = ownerId;
    },

    /**
     * Called as the root window's first load starts, with the launch argument's
     * link. Returns the link that load should open, or null for the usual page.
     * A link already pending is newer than the argument, which is then dropped.
     */
    startRoot(argvUrl) {
      let direct = null;
      if (!pending && argvUrl && !offer(argvUrl, launchOwnerId)) direct = argvUrl;
      rootStarted = true;
      if (pending && isRoot(pending.ownerId)) return takePending()?.url ?? null;
      return direct;
    },

    /** Hands the pending link and its owner to the views, once. */
    take: takePending,

    /**
     * Gives up on the views: nothing is held for one from now on, so links fall
     * through to the root window. Returns the pending link, if any, for the
     * caller to open there instead.
     *
     * @returns {string|null}
     */
    release() {
      released = true;
      return takePending()?.url ?? null;
    },
  };
}

module.exports = { createLaunchLinkHold };
