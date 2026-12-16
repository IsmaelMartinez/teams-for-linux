"use strict";

/**
 * AudioDeviceRefresh Browser Tool (Linux)
 *
 * Makes Teams see an audio device that is plugged in while the app is running,
 * and selects a newly plugged headset in Teams for speaker and microphone.
 *
 * Why this exists: on Linux, Chromium reads the audio device list only when
 * udev reports a sound device, and reads it at once. With PipeWire the new
 * device is published about 150 ms after the udev event, so Chromium sees no
 * change and never fires `devicechange` for a plug-in (crbug.com/364179206,
 * see #864, #2168, #2531). Unplugging works because PipeWire removes the
 * device before udev reports it.
 *
 * Chromium fires `devicechange` whenever any enumerateDevices() call finds a
 * different list. This tool calls enumerateDevices() every POLL_INTERVAL_MS,
 * so Chromium's own event reaches Teams within one poll after a plug-in.
 *
 * Teams keeps its active speaker and microphone in memory. Writing its
 * localStorage keys does not change them, so a new headset is selected by
 * driving Teams' own Settings > Devices pickers. This is skipped while a call
 * is active, and retried after the call ends.
 */

const LOG_PREFIX = "[AUDIO_DEVICE_REFRESH]";
const POLL_INTERVAL_MS = 3000;
const STALE_READ_MS = 15000;

// Teams test IDs used by the Settings > Devices flow.
const TEAMS_UI = {
  moreOptions: "more-options-header",
  settingsMenu: "settings-button-menu",
  devicesTab: "devices",
  speakerDropdown: "speaker-settings-dropdown",
  microphoneDropdown: "microphone-settings-dropdown",
};

// Each call goes through a plain function, not a method of this object: the
// browser's timer functions throw "Illegal invocation" when called with another
// receiver, which made start() fail silently in the page.
const defaultTimers = {
  now: () => Date.now(),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (id) => clearInterval(id),
};

const SELECTED_MIC_SUFFIX = "react-web-client.calling_selected_microphone_device";
const SELECTED_SPEAKER_SUFFIX = "react-web-client.calling_selected_speaker_device";

/**
 * A headset is one physical device with an input and an output, which share a
 * groupId. Returns the input and output of a headset that has at least one of
 * its two devices new since the previous list, or null. The other side is
 * matched against the whole current list, so a microphone seen in one poll and
 * its speaker in the next still makes a pair. Single-output devices (a monitor,
 * HDMI) and the "default" aliases are left out, so they are never selected.
 * @param {{kind: string, deviceId: string, groupId: string}[]} previous
 * @param {{kind: string, deviceId: string, groupId: string}[]} current
 * @returns {{input: object, output: object} | null}
 */
function newHeadsetPair(previous, current) {
  const known = new Set(previous.map((d) => `${d.kind}|${d.deviceId}`));
  const isNew = (d) => !known.has(`${d.kind}|${d.deviceId}`);
  const devices = current.filter(
    (d) =>
      (d.kind === "audioinput" || d.kind === "audiooutput") &&
      d.deviceId !== "default" &&
      d.groupId,
  );
  for (const input of devices.filter((d) => d.kind === "audioinput")) {
    const output = devices.find((d) => d.kind === "audiooutput" && d.groupId === input.groupId);
    if (output && (isNew(input) || isNew(output))) return { input, output };
  }
  return null;
}

/**
 * Whether a plugged-in headset is selected automatically. Users who set
 * media.preventDeviceSwitching keep Teams' current devices, so nothing is
 * selected for them. Polling still runs for them.
 * @param {object} config - the app config
 * @returns {boolean}
 */
function shouldSelectHeadset(config) {
  return config?.media?.preventDeviceSwitching !== true;
}

// How many times a selection that failed is tried again before giving up on
// that headset. A deferred selection (a call started) does not count.
const MAX_SELECTION_ATTEMPTS = 3;

/**
 * Keeps the saved selection Teams reads at startup in step with a headset.
 * Teams stores it under keys ending in the calling suffixes, with the tenant
 * and user IDs in front, so the keys are found by suffix.
 * @param {Storage} storage - localStorage
 * @param {{deviceId: string}} input - the headset microphone
 * @param {{deviceId: string}} output - the headset speaker
 */
function selectHeadset(storage, input, output) {
  const keys = [];
  for (let i = 0; i < storage.length; i += 1) keys.push(storage.key(i));
  for (const key of keys) {
    if (key.endsWith(SELECTED_MIC_SUFFIX)) {
      storage.setItem(key, JSON.stringify({ microphone: `microphone:${input.deviceId}` }));
    } else if (key.endsWith(SELECTED_SPEAKER_SUFFIX)) {
      storage.setItem(key, JSON.stringify({ speaker: `speaker:${output.deviceId}` }));
    }
  }
}

/**
 * Leaves Settings by opening Chat in the app bar. On the Devices page "Go back"
 * is disabled and Escape does not close Settings. Chat is found by its English
 * label, so on a translated Teams this fails, and so does the check that
 * Settings closed. Returns the status unless Settings is still open.
 * @param {object} ui - the page actions, see liveTeamsUi() and the tests
 * @param {"done" | "failed" | "deferred"} status
 * @returns {Promise<"done" | "failed" | "deferred">}
 */
async function leaveSettings(ui, status) {
  const opened = ui.openChat();
  await ui.wait(1000);
  if (!opened || ui.hasElement(TEAMS_UI.speakerDropdown)) return "failed";
  return status;
}

/**
 * Selects a headset in Teams' Settings > Devices, for the speaker and the
 * microphone, by picking the option whose label matches the device.
 * Checks isCallActive after each wait and before changing a picker, so no
 * picker is changed while a call is active; Settings is left and the
 * selection is "deferred" in that case.
 * @param {object} ui - the page actions, see liveTeamsUi() and the tests
 * @param {{input: {label: string}, output: {label: string}}} pair
 * @param {() => boolean} [isCallActive]
 * @returns {Promise<"done" | "failed" | "deferred">}
 */
async function selectHeadsetInSettings(ui, pair, isCallActive = () => false) {
  // Teams may still be loading when a headset appears. Without its controls
  // there is nothing to click, so this is a wait, not a failed attempt, and the
  // headset is tried again on a later poll.
  if (!ui.hasElement(TEAMS_UI.moreOptions)) return "deferred";
  if (!ui.click(TEAMS_UI.moreOptions)) return "failed";
  await ui.wait(800);
  if (!ui.click(TEAMS_UI.settingsMenu)) return "failed";
  await ui.wait(1500);
  if (!ui.click(TEAMS_UI.devicesTab)) return "failed";
  await ui.wait(1500);

  let ok = true;
  const picks = [
    [TEAMS_UI.speakerDropdown, pair.output.label],
    [TEAMS_UI.microphoneDropdown, pair.input.label],
  ];
  for (const [dropdown, label] of picks) {
    if (isCallActive()) return leaveSettings(ui, "deferred");
    if (!label || !ui.click(dropdown)) {
      ok = false;
      continue;
    }
    await ui.wait(800);
    if (isCallActive()) return leaveSettings(ui, "deferred");
    const option = ui.findOption(label);
    if (option) ui.clickOption(option);
    else ok = false;
    await ui.wait(1500);
  }

  return leaveSettings(ui, ok ? "done" : "failed");
}

/**
 * Page actions for selectHeadsetInSettings, on the live document.
 */
function liveTeamsUi(doc = document) {
  const byTid = (tid) => doc.querySelector(`[data-tid="${tid}"]`);
  return {
    click(tid) {
      const el = byTid(tid);
      if (!el) return false;
      el.click();
      return true;
    },
    hasElement: (tid) => !!byTid(tid),
    findOption(label) {
      return [...doc.querySelectorAll('[role="option"]')].find((o) => o.textContent.trim() === label) ?? null;
    },
    clickOption: (option) => option.click(),
    openChat() {
      const chat = [...doc.querySelectorAll('[data-tid="app-bar-wrapper"] button')].find(
        (b) => b.getAttribute("aria-label") === "Chat",
      );
      if (chat) chat.click();
      return !!chat;
    },
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}

/**
 * Tracks the page's RTCPeerConnections, so a call is known to be active while
 * one is connecting or connected. Must run before Teams creates any connection.
 * @param {object} win - the window whose RTCPeerConnection is wrapped
 * @returns {{ isCallActive: () => boolean }}
 */
function trackCalls(win) {
  const Original = win.RTCPeerConnection;
  const open = new Set();
  if (typeof Original === "function") {
    win.RTCPeerConnection = class TrackedPeerConnection extends Original {
      constructor(...args) {
        super(...args);
        open.add(this);
        this.addEventListener("connectionstatechange", () => {
          if (this.connectionState === "closed" || this.connectionState === "failed") open.delete(this);
        });
      }

      close() {
        open.delete(this);
        return super.close();
      }
    };
  }
  return {
    isCallActive: () => [...open].some((pc) => pc.connectionState === "connecting" || pc.connectionState === "connected"),
  };
}

/**
 * Polls enumerateDevices() so Chromium notices device changes, and selects a
 * headset that appears between two polls. Selection waits while a call is
 * active, and is retried on later polls until it succeeds or the headset is
 * unplugged.
 */
class DeviceRefresher {
  #enumerate;
  #timers;
  #onHeadset;
  #isCallActive;
  #timer = null;
  #lastDevices = null;
  #pending = null;
  #applying = false;
  #pendingSince = null;
  #generation = 0;
  #attempts = 0;

  /**
   * @param {() => Promise<MediaDeviceInfo[]>} enumerate - the page's enumerateDevices
   * @param {{ now: () => number, setInterval: Function, clearInterval: Function }} [timers]
   * @param {{ onHeadset?: (pair: object) => Promise<boolean> | boolean, isCallActive?: () => boolean }} [options]
   */
  constructor(enumerate, timers = defaultTimers, options = {}) {
    this.#enumerate = enumerate;
    this.#timers = timers;
    this.#onHeadset = options.onHeadset;
    this.#isCallActive = options.isCallActive ?? (() => false);
  }

  get running() {
    return this.#timer !== null;
  }

  /** Start polling. The first poll runs at once and sets the baseline. */
  start() {
    if (this.#timer !== null) return;
    this.#timer = this.#timers.setInterval(() => this.#tick(), POLL_INTERVAL_MS);
    void this.#tick();
  }

  stop() {
    if (this.#timer === null) return;
    this.#timers.clearInterval(this.#timer);
    this.#timer = null;
  }

  async #tick() {
    const startedAt = this.#timers.now();
    // A read that never settles must not stop every later poll, so a pending
    // read only blocks the next tick for STALE_READ_MS.
    if (this.#pendingSince !== null && startedAt - this.#pendingSince < STALE_READ_MS) return;
    this.#pendingSince = startedAt;
    // A poll only starts when no read is pending or the pending one is stale, so
    // a newer poll means this read is no longer the one holding the marker.
    const generation = ++this.#generation;
    try {
      this.#observe(await this.#enumerate());
    } catch (error) {
      console.debug(`${LOG_PREFIX} enumerateDevices failed:`, error.message);
    } finally {
      if (generation === this.#generation) this.#pendingSince = null;
    }
    await this.#applyPending();
  }

  #observe(devices) {
    const current = devices.map((d) => ({
      kind: d.kind,
      deviceId: d.deviceId,
      groupId: d.groupId,
      label: d.label,
    }));
    if (this.#lastDevices !== null) {
      const pair = newHeadsetPair(this.#lastDevices, current);
      if (pair) {
        console.info(`${LOG_PREFIX} Headset plugged in, selecting it in Teams`);
        this.#pending = pair;
        this.#attempts = 0;
      }
    }
    // A headset that is unplugged before it was selected is no longer wanted.
    if (this.#pending && !current.some((d) => d.kind === "audioinput" && d.deviceId === this.#pending.input.deviceId)) {
      this.#pending = null;
    }
    this.#lastDevices = current;
  }

  async #applyPending() {
    if (!this.#pending || !this.#onHeadset || this.#applying) return;
    if (this.#isCallActive()) return;
    const pair = this.#pending;
    this.#applying = true;
    let status = "failed";
    try {
      status = await this.#onHeadset(pair);
    } catch (error) {
      console.debug(`${LOG_PREFIX} selecting the headset failed:`, error.message);
    } finally {
      this.#applying = false;
    }
    if (this.#pending !== pair || status === "deferred") return;
    if (status === "done") {
      this.#pending = null;
      return;
    }
    this.#attempts += 1;
    if (this.#attempts >= MAX_SELECTION_ATTEMPTS) {
      console.warn(`${LOG_PREFIX} Could not select the headset in Teams after ${this.#attempts} attempts`);
      this.#pending = null;
    }
  }
}

function init(config) {
  // Linux only: the missed plug-in event is a Linux/Chromium audio issue.
  if (process.platform !== "linux") {
    return;
  }

  const mediaDevices = navigator.mediaDevices;
  if (!mediaDevices?.enumerateDevices) {
    return;
  }

  try {
    const calls = trackCalls(window);
    const autoSelect = shouldSelectHeadset(config);
    const refresher = new DeviceRefresher(() => mediaDevices.enumerateDevices(), undefined, {
      isCallActive: () => calls.isCallActive(),
      onHeadset: autoSelect
        ? async (pair) => {
            selectHeadset(localStorage, pair.input, pair.output);
            return selectHeadsetInSettings(liveTeamsUi(), pair, () => calls.isCallActive());
          }
        : undefined,
    });
    refresher.start();

    console.info(`${LOG_PREFIX} Initialized; polling audio devices every ${POLL_INTERVAL_MS} ms`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to initialize:`, error);
  }
}

module.exports = {
  init,
  DeviceRefresher,
  newHeadsetPair,
  selectHeadset,
  selectHeadsetInSettings,
  shouldSelectHeadset,
  trackCalls,
  defaultTimers,
  POLL_INTERVAL_MS,
  MAX_SELECTION_ATTEMPTS,
};
