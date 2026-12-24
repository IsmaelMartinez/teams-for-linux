/**
 * A link that arrives before the active profile's view exists.
 *
 * With multi-account on and the stored active profile living in a
 * WebContentsView, a link must not land on the root window (Profile 0) just
 * because the view, and the deep-link target getter that points at it, are not
 * there yet: that covers the launch argument and any second instance during
 * startup. The link is held, newest wins, and handed to the view manager as
 * that view's first load. "Not ready" is the condition, not "flag off": with
 * the flag off, or Profile 0 active, nothing is ever held.
 *
 * The one root-window case is `offerRoot`: a second launch that asks for
 * Profile 0 with a link before the root window's first load has started, which
 * would otherwise load over it.
 *
 * @param {object} deps
 * @param {() => boolean} deps.shouldHold - True while multi-account is on, the
 *   active profile is a view, and that view is not wired up yet
 * @param {(url: string) => boolean} deps.isHttpsUrl - A view runs with the
 *   full preload, so only https links go there
 * @returns {{offer: (url: string) => boolean, offerOlder: (url: string) => boolean,
 *   release: () => string|null, take: () => string|null,
 *   offerRoot: (url: string) => boolean, takeRoot: () => string|null}}
 */
function createLaunchLinkHold({ shouldHold, isHttpsUrl }) {
  let held = null;
  let released = false;
  let rootLink = null;
  let rootStarted = false;

  return {
    /** Holds `url` when it belongs to the not-yet-ready view; true if held. */
    offer(url) {
      if (released || !isHttpsUrl(url) || !shouldHold()) return false;
      held = url;
      return true;
    },

    /**
     * Like `offer`, for a link older than anything already held (the launch
     * argument, processed after startup awaits during which a second instance
     * may have delivered a newer one): it never replaces a held link. True
     * when the link belongs to the not-yet-ready view, held or dropped as
     * older; false when it is for the root window as usual.
     */
    offerOlder(url) {
      if (released || !isHttpsUrl(url) || !shouldHold()) return false;
      held ??= url;
      return true;
    },

    /**
     * Gives up on the view: nothing is held from now on, so links fall through
     * to the root window. For when the view can never be built. Returns the
     * link that was held, if any, for the caller to open there instead.
     *
     * @returns {string|null}
     */
    release() {
      released = true;
      const url = held;
      held = null;
      return url;
    },

    /** Holds `url` for the root window's first load; false once it has started. */
    offerRoot(url) {
      if (rootStarted || !url) return false;
      rootLink = url;
      return true;
    },

    /** Called as the root window's first load starts: the link for it, if any. */
    takeRoot() {
      rootStarted = true;
      const url = rootLink;
      rootLink = null;
      return url;
    },

    /** Hands over the held link, once. */
    take() {
      const url = held;
      held = null;
      return url;
    },
  };
}

module.exports = { createLaunchLinkHold };
