"use strict";

/**
 * The content shared in a meeting, in a window of its own.
 *
 * Teams' web app contains everything its desktop app has for this, switched
 * off. This tool switches on Teams' own "Pop out" button. Teams opens and fills
 * the window itself, and the call keeps running in the page it was joined in.
 *
 * That takes undocumented parts of Teams, all in teamsWindowing.js. They are
 * checked before anything is changed, and when one is missing or does not do
 * what it should, the tool switches itself off until the next reload and Teams
 * works as without it. The log then says why: filter for [MEETING_POPOUT].
 */

const teams = require("./teamsWindowing");

const LOG_PREFIX = "[MEETING_POPOUT]";
// A cold start of Teams on slow hardware, as in timestampCopyOverride.js.
const START_TIMEOUT_MS = 120_000;
const SETTINGS_TIMEOUT_MS = 5_000;
// Teams' own ids for its windows.
const WINDOW_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** A reason that is safe to log, unlike the text of Teams' own errors. */
class PopoutError extends Error {}

const reasonOf = (error) => (error instanceof PopoutError ? error.message : error?.name);

async function waitFor(win, condition, timeout, interval = 100) {
  for (let waited = 0; ; waited += interval) {
    const result = condition();
    if (result || waited >= timeout) return result;
    await new Promise((resolve) => win.setTimeout(resolve, interval));
  }
}

/** Teams adds its parts one by one, so only the last look counts. */
async function waitForTeams(win) {
  let missing;
  const isReady = () => {
    missing = teams.findMissing();
    return missing?.length === 0;
  };
  await waitFor(win, isReady, START_TIMEOUT_MS, 1000);
  if (!missing) throw new PopoutError("Teams did not start, or nobody is signed in");
  if (missing.length > 0) throw new PopoutError(`Teams no longer has: ${missing.join(", ")}`);
}

/**
 * Gives the windows Teams opens for its views the frame name prefix the main
 * process lets through (app/mainAppWindow/meetingPopout.js).
 */
function nameTeamsWindows(win, framePrefix) {
  const open = win.open;
  win.open = (url, name, ...rest) => {
    const isTeamsWindow = WINDOW_ID.test(name) && /^about:blank(\?|$)/.test(url);
    return open.call(win, url, isTeamsWindow ? framePrefix + name : name, ...rest);
  };
  return () => (win.open = open);
}

async function start(win, framePrefix) {
  let settings;
  let restoreOpen;
  try {
    await waitForTeams(win);
    restoreOpen = nameTeamsWindows(win, framePrefix);
    settings = new teams.SettingsOverride();
    settings.set({ contentButton: true, windowViews: ["stagecontent"] });
    if (!(await waitFor(win, () => settings.isApplied(), SETTINGS_TIMEOUT_MS))) {
      throw new PopoutError("Teams ignores the settings");
    }
    console.info(`${LOG_PREFIX} Ready`);
  } catch (error) {
    console.warn(`${LOG_PREFIX} Switched off until Teams is reloaded: ${reasonOf(error)}`);
    restoreOpen?.();
    try {
      settings?.set({});
    } catch (restoreError) {
      console.warn(`${LOG_PREFIX} Could not restore Teams' settings: ${reasonOf(restoreError)}`);
    }
  }
}

function init(config, win = globalThis) {
  if (!config?.media?.meetingPopout?.sharedContent) return null;
  if (!config.meetingPopoutFramePrefix) {
    console.warn(`${LOG_PREFIX} No frame name prefix from the main process, staying off`);
    return null;
  }
  return start(win, config.meetingPopoutFramePrefix);
}

module.exports = { init };
