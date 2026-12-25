"use strict";

/**
 * Everything the meeting pop-out (meetingPopout.js) uses of Teams' own,
 * undocumented code. Nothing else in that feature reaches into Teams, so when a
 * Teams update breaks it, the cause is one of the entries of INTERNALS below.
 * "Teams internals used by the meeting pop-out" in ./README.md says what each is
 * for and how to check it.
 *
 * Everything goes through ReactHandler's core services, as in activityHub.js,
 * timestampCopyOverride.js and graphApi.
 */

const ReactHandler = require("./reactHandler");

/**
 * Teams' own source for overriding settings during development, normally empty.
 * Its values win over the rollout configuration and policies, and Teams shares
 * it with the windows it opens; a provider of ours would reach only the main one.
 */
function findOverrideProvider(core) {
  return Object.values(core.coreSettings?.ruleEngine?.providers ?? {})
    .flat()
    .find((provider) => provider?.providerName === "LocalStorageProvider");
}

const isFunction = (value) => typeof value === "function";

const INTERNALS = {
  "coreSettings.get": (core) => isFunction(core.coreSettings?.get),
  "coreSettings LocalStorageProvider": (core) => {
    const provider = findOverrideProvider(core);
    return isFunction(provider?.getSettings) && isFunction(provider.notifySettingsChanged);
  },
  "calling.enableContentPopout": (core) =>
    typeof core.coreSettings?.get?.("calling")?.enableContentPopout === "boolean",
  "core.fcmOverlayAllowList": (core) =>
    Array.isArray(core.coreSettings?.get?.("core")?.fcmOverlayAllowList),
};

const getCore = () => ReactHandler._getTeams2CoreServices();

/** Names of the INTERNALS that are missing, or null while Teams has not started. */
function findMissing() {
  const core = getCore();
  return core && Object.keys(INTERNALS).filter((name) => !INTERNALS[name](core));
}

/**
 * Overrides settings through Teams' own provider for that. Nothing is stored,
 * and Teams gets its own values back once set() asks for nothing.
 */
class SettingsOverride {
  #provider;
  #values = {};
  #ownViews;

  constructor() {
    const core = getCore();
    this.#ownViews = core.coreSettings.get("core").fcmOverlayAllowList;
    this.#provider = findOverrideProvider(core);
    const getSettings = this.#provider.getSettings;
    this.#provider.getSettings = () => {
      const own = getSettings.call(this.#provider) ?? {};
      const merged = { ...own };
      for (const [category, values] of Object.entries(this.#values)) {
        merged[category] = { ...own[category], ...values };
      }
      return merged;
    };
  }

  /**
   * @param {{ contentButton?: boolean, windowViews?: string[] }} wanted - show
   *   Teams' "Pop out" button for shared content, and the views that "open in a
   *   new window" really opens in one (any other replaces the current view)
   */
  set({ contentButton = false, windowViews = [] }) {
    this.#values = {
      ...(contentButton && { calling: { enableContentPopout: true } }),
      ...(windowViews.length > 0 && {
        core: { fcmOverlayAllowList: [...new Set([...this.#ownViews, ...windowViews])] },
      }),
    };
    // Without ignoreClientState, Teams holds the change back until the call ends.
    this.#provider.notifySettingsChanged({ reason: "TeamsForLinuxMeetingPopout", ignoreClientState: true });
  }

  /** Whether Teams took over what set() asked for. */
  isApplied() {
    const { coreSettings } = getCore();
    const { calling, core } = this.#values;
    const views = coreSettings.get("core").fcmOverlayAllowList;
    return (
      (!calling || coreSettings.get("calling").enableContentPopout === true) &&
      (!core || core.fcmOverlayAllowList.every((view) => views.includes(view)))
    );
  }
}

module.exports = { SettingsOverride, findMissing };
