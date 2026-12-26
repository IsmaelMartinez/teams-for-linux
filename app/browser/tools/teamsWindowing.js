"use strict";

/**
 * Everything the meeting pop-out (meetingPopout.js) uses of Teams' own,
 * undocumented code. Nothing else in that feature reaches into Teams, so when a
 * Teams update breaks it, the cause is one of the entries of INTERNALS below or
 * one of the SELECTORS. Both are listed with what they are for and how to check
 * them in "Teams internals used by the meeting pop-out" in ./README.md.
 *
 * All but findCallCommands() goes through ReactHandler's core services, as in
 * activityHub.js, timestampCopyOverride.js and graphApi.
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

// Needed by both options, unless `for` names one.
const INTERNALS = {
  "coreSettings.get": { exists: (core) => isFunction(core.coreSettings?.get) },
  "coreSettings LocalStorageProvider": {
    exists: (core) => {
      const provider = findOverrideProvider(core);
      return isFunction(provider?.getSettings) && isFunction(provider.notifySettingsChanged);
    },
  },
  "core.fcmOverlayAllowList": {
    exists: (core) => Array.isArray(core.coreSettings?.get?.("core")?.fcmOverlayAllowList),
  },
  "calling.enableContentPopout": {
    for: "sharedContent",
    exists: (core) => typeof core.coreSettings?.get?.("calling")?.enableContentPopout === "boolean",
  },
  "activeWindowsService.getActiveWindow": {
    for: "meeting",
    exists: (core) => isFunction(core.activeWindowsService?.getActiveWindow),
  },
  "activeWindowsService.setActiveWindow": {
    for: "meeting",
    exists: (core) => isFunction(core.activeWindowsService?.setActiveWindow),
  },
};

const SELECTORS = {
  // There while in a call, and only then.
  leaveButton: "#hangup-button",
  moreButton: "#callingButtons-showMoreBtn",
  contentButton: "#popout-content-button",
  toolbarItem: "[data-overflow-item]",
};

const getCore = () => ReactHandler._getTeams2CoreServices();

/** A reason that is safe to log, unlike the text of Teams' own errors. */
class PopoutError extends Error {}

/**
 * Names of the INTERNALS the enabled options need but Teams lacks, or null
 * while Teams has not started.
 * @param {{ meeting: boolean, sharedContent: boolean }} options
 */
function findMissing(options) {
  const core = getCore();
  return (
    core &&
    Object.entries(INTERNALS)
      .filter(([, internal]) => (!internal.for || options[internal.for]) && !internal.exists(core))
      .map(([name]) => name)
  );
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

/** The id of the call the main window shows, or null. */
function getShownCall() {
  const entity = getCore().activeWindowsService.getActiveWindow("main")?.activeEntities?.mainEntity;
  return entity?.type === "calls" && entity.id ? entity.id : null;
}

/**
 * Teams' commands for showing calls, from the React component around `element`.
 * The core services have the same commands, but without the signed-in user they
 * open a window that stays empty.
 */
function findCallCommands(element) {
  const key = Object.keys(element).find((name) => name.startsWith("__reactFiber$"));
  for (let fiber = element[key]; fiber; fiber = fiber.return) {
    const props = fiber.memoizedProps;
    const call = props?.entityCommanding?.call ?? props?.value?.entityCommanding?.call;
    if (isFunction(call?.callById)) return call;
  }
  throw new PopoutError("Teams no longer has: entityCommanding.call.callById");
}

/** Shows a call in a window of its own ("new") or in the main window ("flush"). */
function showCall(commands, callId, stateTransition) {
  return commands.callById(callId, {
    stateTransition,
    visibilityState: "show",
    correlation: { source: "callingScreen" },
  });
}

/** What the main window showed before the call, or undefined. */
function findPreviousView() {
  return getCore()
    .activeWindowsService.getActiveWindow("main")
    ?.windowHistory?.findLast?.(
      ({ activeEntities }) => activeEntities?.mainEntity && !/call|meeting/i.test(activeEntities.mainEntity.type)
    )?.activeEntities;
}

function showInMainWindow(activeEntities) {
  const { activeWindowsService } = getCore();
  const main = activeWindowsService.getActiveWindow("main");
  activeWindowsService.setActiveWindow("main", { ...main, activeEntities });
}

module.exports = {
  PopoutError,
  SELECTORS,
  SettingsOverride,
  findCallCommands,
  findMissing,
  findPreviousView,
  getShownCall,
  showCall,
  showInMainWindow,
};
