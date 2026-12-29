"use strict";

/**
 * Meetings, and the content shared in them, in windows of their own.
 *
 * Teams' web app contains everything its desktop app has for this, switched
 * off. This tool switches on Teams' own "Pop out" button for shared content and
 * adds a "Meeting" button for the whole meeting. Teams opens and fills the
 * windows itself and the call keeps running in the main window's page, so
 * nothing is moved between renderers.
 *
 * That takes undocumented parts of Teams, all in teamsWindowing.js. They are
 * checked before anything is changed, and whenever one is missing or does not
 * do what it should, the tool switches itself off until the next reload and
 * Teams works as without it. The log then says why: filter for [MEETING_POPOUT].
 */

const { addNativeListener } = require("../../helpers/nativeListener");
const activityHub = require("./activityHub");
const teams = require("./teamsWindowing");

const { PopoutError } = teams;

const LOG_PREFIX = "[MEETING_POPOUT]";
const POLL_MS = 500;
// A cold start of Teams on slow hardware, as in timestampCopyOverride.js.
const START_TIMEOUT_MS = 120_000;
const SETTINGS_TIMEOUT_MS = 5_000;
const WINDOW_TIMEOUT_MS = 10_000;
const TOOLBAR_TICKS = 20;
const RETURN_DELAY_MS = 300;
const RETURN_TIMEOUT_MS = 4_000;
const RETURN_ATTEMPTS = 3;
// Teams' own ids for its windows.
const WINDOW_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Counterparts of Teams' content button: its tooltip is "Open content in new window".
const LABEL = "Meeting";
const TITLE = "Open meeting in new window";
const NOT_RETURNED = {
  title: "Your meeting is not shown",
  body: "It did not return to the main window. If it is still running, join it again to see it.",
};
const SVG_NS = "http://www.w3.org/2000/svg";
// The icon of Teams' content button.
const ICON_PATH =
  "M14 3a3 3 0 0 1 3 3v6a3 3 0 0 1-2.13 2.87A3 3 0 0 1 12 17H7.5A4.5 4.5 0 0 1 3 12.5V8a3 3 0 0 1 2.13-2.87A3 3 0 0 1 8 3zM5 6.27A2 2 0 0 0 4 8v4.5A3.5 3.5 0 0 0 7.5 16H12a2 2 0 0 0 1.73-1H8a3 3 0 0 1-3-3zM8 4a2 2 0 0 0-2 2v6c0 1.1.9 2 2 2h6a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm5.5 2c.28 0 .5.22.5.5v4a.5.5 0 0 1-1 0V7.7l-4.15 4.15a.5.5 0 1 1-.7-.7L12.29 7H9.5a.5.5 0 0 1 0-1z";

class MeetingPopout {
  #win;
  #options;
  #framePrefix;
  #settings = null;
  #timer = null;
  #off = false;
  #popups = new Set();
  #meeting = null; // { popup, returnToMain, inCall }
  #poppingOut = false;
  #ticksWithoutMore = 0;

  constructor(win, options, framePrefix) {
    this.#win = win;
    this.#options = options;
    this.#framePrefix = framePrefix;
  }

  async start() {
    try {
      // Teams adds its parts one by one, so only the last look counts.
      let missing;
      const isReady = () => {
        missing = teams.findMissing(this.#options);
        return missing?.length === 0;
      };
      await this.#waitFor(isReady, START_TIMEOUT_MS, 1000);
      if (!missing) throw new PopoutError("Teams did not start, or nobody is signed in");
      if (missing.length > 0) throw new PopoutError(`Teams no longer has: ${missing.join(", ")}`);
      this.#nameTeamsWindows();
      this.#settings = new teams.SettingsOverride();
      await this.#applySettings();
      if (this.#options.meeting) {
        this.#suppressCallMonitor();
        activityHub.on("call-disconnected", () => {
          if (this.#meeting) this.#meeting.inCall = false;
        });
        this.#timer = this.#win.setInterval(() => this.#tick(), POLL_MS);
      }
      console.info(`${LOG_PREFIX} Ready`, this.#options);
    } catch (error) {
      this.#switchOff(reasonOf(error));
    }
  }

  async #waitFor(condition, timeout, interval = 100) {
    for (let waited = 0; ; waited += interval) {
      const result = condition();
      if (result || waited >= timeout) return result;
      await new Promise((resolve) => this.#win.setTimeout(resolve, interval));
    }
  }

  /** Calls only while popping one out: otherwise Teams would open other calls in windows too. */
  async #applySettings({ calls = false } = {}) {
    const { sharedContent } = this.#options;
    this.#settings.set({
      contentButton: sharedContent,
      windowViews: [...(sharedContent ? ["stagecontent"] : []), ...(calls ? ["calls"] : [])],
    });
    if (!(await this.#waitFor(() => this.#settings.isApplied(), SETTINGS_TIMEOUT_MS))) {
      throw new PopoutError("Teams ignores the settings");
    }
  }

  /**
   * Gives the windows Teams opens for its views the frame name prefix the main
   * process lets through (app/mainAppWindow/meetingPopout.js).
   */
  #nameTeamsWindows() {
    const win = this.#win;
    const open = win.open;
    win.open = (url, name, ...rest) => {
      if (this.#off || !WINDOW_ID.test(name) || !/^about:blank(\?|$)/.test(url)) {
        return open.call(win, url, name, ...rest);
      }
      for (const popup of this.#popups) if (popup.closed) this.#popups.delete(popup);
      const popup = open.call(win, url, this.#framePrefix + name, ...rest);
      if (popup) this.#popups.add(popup);
      return popup;
    };
  }

  /** Teams' small call window is redundant while the meeting has one of its own. */
  #suppressCallMonitor() {
    const pip = this.#win.documentPictureInPicture;
    const requestWindow = pip?.requestWindow;
    if (typeof requestWindow !== "function") return;
    pip.requestWindow = async (options) => {
      if (this.#meeting) throw new DOMException("The meeting has its own window", "NotAllowedError");
      return requestWindow.call(pip, options);
    };
  }

  #tick() {
    try {
      if (this.#meeting && !this.#poppingOut) this.#meeting.inCall = isInCall(this.#meeting.popup.document);
      if (!this.#off) this.#placeButton();
      else if (!this.#meeting) this.#win.clearInterval(this.#timer);
    } catch (error) {
      this.#switchOff(reasonOf(error));
    }
  }

  /** Left of Teams' content button, or of "More" while there is no such button. */
  #placeButton() {
    const doc = this.#win.document;
    const existing = doc.querySelector("[data-tfl-meeting-popout]");
    if (this.#meeting || this.#poppingOut || !isInCall(doc)) {
      existing?.remove();
      return;
    }
    const more = doc.querySelector(teams.SELECTORS.moreButton);
    if (!more) {
      // Teams draws the toolbar piece by piece, so only a lasting absence counts.
      if (++this.#ticksWithoutMore === TOOLBAR_TICKS) {
        console.warn(`${LOG_PREFIX} No button: "More" not found in the meeting toolbar`);
      }
      existing?.remove();
      return;
    }
    this.#ticksWithoutMore = 0;
    const content = doc.querySelector(teams.SELECTORS.contentButton);
    const neighbour = content?.checkVisibility() ? content : more;
    const next = neighbour.closest(teams.SELECTORS.toolbarItem) ?? neighbour;
    if (existing?.nextElementSibling === next) return;
    existing?.remove();
    const commands = teams.findCallCommands(more);
    next.before(createButton(more, () => this.#popOut(commands)));
  }

  async #popOut(commands) {
    if (this.#poppingOut || this.#meeting || this.#off) return;
    this.#poppingOut = true;
    try {
      const callId = teams.getShownCall();
      if (!callId) throw new PopoutError("Teams does not say which call is shown");
      const previousView = teams.findPreviousView();
      if (!previousView) {
        console.warn(`${LOG_PREFIX} Not popping out: the main window has shown nothing but the meeting`);
        return;
      }
      const before = new Set(this.#popups);
      await this.#applySettings({ calls: true });
      let failure;
      // Not awaited: should Teams never answer, the missing window tells.
      Promise.resolve(teams.showCall(commands, callId, "new")).catch((error) => (failure = error));
      const popup = await this.#waitFor(
        () => failure || [...this.#popups].find((other) => !before.has(other)),
        WINDOW_TIMEOUT_MS
      );
      if (failure) throw failure;
      if (!popup) throw new PopoutError("Teams opened no window");
      // Before the main window leaves the call, which is when Teams asks for
      // its small call window.
      const meeting = this.#trackMeeting(popup, () => returnCall(commands, callId));
      // Teams leaves the new window empty for as long as the main one shows the call.
      if (!popup.closed) teams.showInMainWindow(previousView);
      await this.#waitFor(() => popup.closed || isInCall(popup.document), WINDOW_TIMEOUT_MS);
      if (!popup.closed && !isInCall(popup.document)) {
        await this.#bringBack(meeting);
        throw new PopoutError("The meeting did not appear in its window");
      }
      await this.#applySettings();
    } catch (error) {
      this.#switchOff(reasonOf(error));
    } finally {
      this.#poppingOut = false;
    }
  }

  #trackMeeting(popup, returnToMain) {
    const meeting = { popup, returnToMain, inCall: true };
    this.#meeting = meeting;
    const onClosed = () => {
      this.#meeting = null;
      // Teams has already emptied the window here, hence the polled state.
      if (meeting.inCall) void this.#ensureReturned(meeting);
    };
    // It can be closed before it is found here, and then gives no event any more.
    if (popup.closed) onClosed();
    else popup.addEventListener("pagehide", onClosed);
    return meeting;
  }

  /**
   * Teams may ignore the command, which would leave the call running with no
   * window showing it. It also ignores it for a call that has just ended.
   */
  async #ensureReturned(meeting) {
    let ended = false;
    const handle = activityHub.on("call-disconnected", () => (ended = true));
    const isSettled = () => ended || isInCall(this.#win.document);
    try {
      // Lets Teams finish removing the window first.
      await new Promise((resolve) => this.#win.setTimeout(resolve, RETURN_DELAY_MS));
      if (ended) return;
      for (let attempt = 0; attempt < RETURN_ATTEMPTS; attempt++) {
        meeting.returnToMain();
        if (await this.#waitFor(isSettled, RETURN_TIMEOUT_MS)) return;
      }
    } finally {
      activityHub.off("call-disconnected", handle);
    }
    console.warn(`${LOG_PREFIX} The meeting did not return to the main window`);
    const notice = new this.#win.Notification(NOT_RETURNED.title, { body: NOT_RETURNED.body });
    notice.onclick = () => this.#win.focus();
  }

  /** Closing the window while it still has the call would end the call, so it stays if that fails. */
  async #bringBack(meeting) {
    meeting.returnToMain();
    if (!(await this.#waitFor(() => isInCall(this.#win.document), WINDOW_TIMEOUT_MS))) return;
    meeting.inCall = false;
    meeting.popup.close();
  }

  /** Leaves an open meeting window, and the timer it needs, alone: closing it still returns the meeting. */
  #switchOff(reason) {
    if (this.#off) return;
    this.#off = true;
    console.warn(`${LOG_PREFIX} Switched off until Teams is reloaded: ${reason}`);
    this.#win.document.querySelector("[data-tfl-meeting-popout]")?.remove();
    try {
      this.#settings?.set({});
    } catch (error) {
      console.warn(`${LOG_PREFIX} Could not restore Teams' settings: ${reasonOf(error)}`);
    }
  }
}

const reasonOf = (error) => (error instanceof PopoutError ? error.message : error?.name);
const isInCall = (doc) => Boolean(doc?.querySelector(teams.SELECTORS.leaveButton));

async function returnCall(commands, callId) {
  try {
    await teams.showCall(commands, callId, "flush");
  } catch (error) {
    console.warn(`${LOG_PREFIX} Could not return the meeting to the main window: ${reasonOf(error)}`);
  }
}

/** A copy of Teams' "More" button, for its look, with an icon and label of ours. */
function createButton(model, onClick) {
  const doc = model.ownerDocument;
  const button = model.cloneNode(true);
  for (const name of button.getAttributeNames()) {
    if (name !== "class" && name !== "type") button.removeAttribute(name);
  }
  button.dataset.tflMeetingPopout = "";
  button.title = TITLE;
  button.setAttribute("aria-label", TITLE);

  const [icon, ...otherIcons] = button.querySelectorAll("svg");
  for (const other of otherIcons) other.remove();
  if (icon) {
    // Its classes hide it: Teams swaps an outlined and a filled icon on hover.
    icon.removeAttribute("class");
    icon.setAttribute("viewBox", "0 0 20 20");
    const path = doc.createElementNS(SVG_NS, "path");
    path.setAttribute("fill", "currentColor");
    path.setAttribute("d", ICON_PATH);
    icon.replaceChildren(path);
  }
  const texts = doc.createTreeWalker(button, NodeFilter.SHOW_TEXT);
  if (texts.nextNode()) texts.currentNode.data = LABEL;

  addNativeListener(button, "click", (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}

function init(config, win = globalThis) {
  const { meeting = false, sharedContent = false } = config?.media?.meetingPopout ?? {};
  if (!meeting && !sharedContent) return null;
  if (!config.meetingPopoutFramePrefix) {
    console.warn(`${LOG_PREFIX} No frame name prefix from the main process, staying off`);
    return null;
  }
  return new MeetingPopout(win, { meeting, sharedContent }, config.meetingPopoutFramePrefix).start();
}

module.exports = { init };
