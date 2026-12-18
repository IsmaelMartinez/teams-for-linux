"use strict";

/**
 * AudioDeviceRecovery Browser Tool
 *
 * Keeps Teams working when the set of audio devices changes underneath it.
 * On Linux that happens most often with Bluetooth headsets: PipeWire and
 * PulseAudio switch a headset from the A2DP (music) profile to HFP/HSP
 * (call) when the microphone is opened, and back again when the call ends.
 * On the sound servers shipped by Ubuntu 22.04/24.04 (PulseAudio, PipeWire
 * 1.0) the headset microphone only exists while the call profile is active,
 * so the device Teams selected during a call vanishes as soon as it hangs
 * up. Hot-plugging or re-pairing a headset has the same effect in reverse.
 *
 * Chromium only learns about audio device changes on Linux through udev
 * "sound" subsystem events, which Bluetooth (and any purely PipeWire/
 * PulseAudio) devices never emit. As a result:
 *
 *   - `devicechange` never fires, so Teams keeps a stale device list until
 *     the app is restarted (issues #864, #2168, #2531).
 *   - Teams keeps asking for the vanished device by id, and `getUserMedia`
 *     rejects with NotFoundError / OverconstrainedError / NotReadableError.
 *     The call then joins with no microphone at all.
 *   - `setSinkId` for the vanished speaker rejects with NotFoundError and
 *     ringtones and call audio go nowhere.
 *
 * Wired headsets hit the same gap: udev reports a plug-in about 150 ms
 * before PipeWire publishes the device, so Chromium's immediate re-read
 * finds no change. This is crbug.com/364179206. Once Chromium takes device
 * changes from the sound server (PulseAudio/PipeWire) instead, the polling
 * below should no longer be needed; the retry may still help mid switch.
 *
 * This tool closes those gaps from the renderer:
 *
 *   1. It polls `enumerateDevices()` and dispatches a synthetic
 *      `devicechange` on `navigator.mediaDevices` when the list differs from
 *      the last one seen, so Teams refreshes its device picker the way it
 *      does on Windows and macOS. An enumeration covers every device, so it
 *      only polls during a call or while the window has focus, and looks at
 *      once when the window gets focus: that catches a headset connected
 *      before the call, when the user comes back to Teams to join it.
 *   2. It wraps `getUserMedia`: when a request that pins an audio device by
 *      id fails with a device error, the same device is tried again for a
 *      short while, because mid profile switch a headset is only missing
 *      for a moment. If it stays away the request is made without the id, so
 *      the call gets the system default microphone.
 *   3. It wraps `HTMLMediaElement.setSinkId` (and `AudioContext.setSinkId`
 *      where present) the same way: wait for the sink, then use the default.
 *
 * Only the failure paths change behaviour; a request that succeeds is passed
 * through untouched, and the original error is rethrown if the fallback
 * fails as well.
 */

const activityHub = require("./activityHub");

const LOG_PREFIX = "[AUDIO_DEVICE_RECOVERY]";
const DEFAULT_POLL_INTERVAL_MS = 5000;

// A profile switch removes the headset's devices and adds them again. Waits
// between attempts at the same device before settling for the default one:
// falling back at once would put the call on the laptop's mic and speakers.
const RETRY_DELAYS_MS = [300, 700, 1500];

// Opening or closing the microphone is what makes the sound server switch
// profile, so look again soon after instead of waiting for the next poll.
const RECHECK_DELAYS_MS = [500, 1500, 3000];

// Chromium fires a real `devicechange` when an enumeration differs from its
// own last one. Wait this long for it before sending a synthetic event.
const NATIVE_EVENT_GRACE_MS = 250;

// getUserMedia / setSinkId error names that mean "this particular device is
// not usable right now" rather than "the user said no".
const DEVICE_ERROR_NAMES = new Set([
  "NotFoundError",
  "OverconstrainedError",
  "NotReadableError",
  "AbortError",
]);

const state = {
  lastSignature: null,
  timer: null,
  nativeEvents: 0,
  recheckTimers: [],
  inCall: false,
};

// Latest setSinkId call per element, so a slow retry never overrides a
// speaker chosen in the meantime.
const sinkRequests = new WeakMap();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isDeviceError(error) {
  if (!error || !DEVICE_ERROR_NAMES.has(error.name)) {
    return false;
  }
  // Another constraint (a sample rate, a camera size) failed, not the device.
  return !error.constraint || error.constraint === "deviceId";
}

/**
 * Runs `attempt` again after each delay until it succeeds. Rejects with the
 * last error once the delays run out, at once on an error that is not about
 * the device, or when `isStale` says the request no longer matters.
 */
async function retryDevice(attempt, firstError, isStale = () => false) {
  let lastError = firstError;
  for (const delay of RETRY_DELAYS_MS) {
    await sleep(delay);
    if (isStale()) {
      throw lastError;
    }
    try {
      return await attempt();
    } catch (error) {
      lastError = error;
      if (!isDeviceError(error)) {
        throw error;
      }
    }
  }
  throw lastError;
}

/**
 * Deep-copies a constraints object well enough for getUserMedia (plain
 * objects, arrays and primitives only), so the retry is not affected by
 * other tools mutating the original in place.
 */
function cloneConstraints(value) {
  if (Array.isArray(value)) {
    return value.map(cloneConstraints);
  }
  if (value && typeof value === "object") {
    const copy = {};
    for (const [key, entry] of Object.entries(value)) {
      copy[key] = cloneConstraints(entry);
    }
    return copy;
  }
  return value;
}

/** True when the audio constraints pin a specific capture device. */
function hasAudioDeviceId(constraints) {
  const audio = constraints?.audio;
  if (!audio || typeof audio !== "object") {
    return false;
  }
  if (audio.deviceId !== undefined) {
    return true;
  }
  if (Array.isArray(audio.advanced) && audio.advanced.some((c) => c && c.deviceId !== undefined)) {
    return true;
  }
  // Legacy Chrome constraint shape still used by parts of Teams.
  if (audio.mandatory && audio.mandatory.sourceId !== undefined) {
    return true;
  }
  return Array.isArray(audio.optional) && audio.optional.some((c) => c && c.sourceId !== undefined);
}

/** Removes `key` from each entry and drops entries that held nothing else. */
function withoutKey(entries, key) {
  return entries
    .map((entry) => {
      if (!entry || entry[key] === undefined) {
        return entry;
      }
      const copy = { ...entry };
      delete copy[key];
      return copy;
    })
    .filter((entry) => !entry || Object.keys(entry).length > 0);
}

/**
 * Returns a copy of `constraints` with every audio device pin removed, so
 * the browser picks the system default microphone. Other audio constraints
 * (echo cancellation, sample rate, ...) are kept.
 */
function stripAudioDeviceId(constraints) {
  const copy = cloneConstraints(constraints);
  const audio = copy.audio;
  delete audio.deviceId;
  delete audio.groupId;
  if (Array.isArray(audio.advanced)) {
    audio.advanced = withoutKey(audio.advanced, "deviceId");
  }
  if (audio.mandatory) {
    delete audio.mandatory.sourceId;
  }
  if (Array.isArray(audio.optional)) {
    audio.optional = withoutKey(audio.optional, "sourceId");
  }
  return copy;
}

function deviceSignature(devices) {
  return devices
    .map((d) => `${d.kind}|${d.deviceId}|${d.label}`)
    .sort()
    .join("\n");
}

function dispatchDeviceChange() {
  try {
    navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
  } catch (error) {
    console.debug(`${LOG_PREFIX} Could not dispatch devicechange:`, error.message);
  }
}

/**
 * Re-enumerates devices and, when the list differs from the last snapshot,
 * notifies Teams with a synthetic `devicechange`. Set `notify` to false to
 * just refresh the snapshot (used after a genuine browser event).
 */
async function checkForDeviceChanges(notify = true) {
  const nativeEventsBefore = state.nativeEvents;
  let devices;
  try {
    devices = await navigator.mediaDevices.enumerateDevices();
  } catch (error) {
    console.debug(`${LOG_PREFIX} enumerateDevices failed:`, error.message);
    return false;
  }
  const signature = deviceSignature(devices);
  const changed = state.lastSignature !== null && signature !== state.lastSignature;
  state.lastSignature = signature;
  if (changed && notify) {
    console.info(`${LOG_PREFIX} Audio device list changed, notifying Teams`, {
      audioinput: devices.filter((d) => d.kind === "audioinput").length,
      audiooutput: devices.filter((d) => d.kind === "audiooutput").length,
    });
    if (state.nativeEvents === nativeEventsBefore) {
      await sleep(NATIVE_EVENT_GRACE_MS);
    }
    if (state.nativeEvents === nativeEventsBefore) {
      dispatchDeviceChange();
    }
  }
  return changed;
}

/** Looks for changes a few times shortly after the microphone was opened or the call ended. */
function scheduleRechecks() {
  if (!state.timer) {
    return; // Watcher off (media.preventDeviceSwitching).
  }
  state.recheckTimers.forEach(clearTimeout);
  state.recheckTimers = RECHECK_DELAYS_MS.map((delay) =>
    setTimeout(() => checkForDeviceChanges(true), delay)
  );
}

function startDeviceWatcher(intervalMs) {
  if (state.timer) {
    return;
  }
  // A genuine devicechange (e.g. a USB headset, which udev does report)
  // already reached Teams; just resync the snapshot so it is not re-sent.
  navigator.mediaDevices.addEventListener("devicechange", (event) => {
    if (event?.isTrusted) {
      state.nativeEvents += 1;
      void checkForDeviceChanges(false);
    }
  });
  activityHub.on("call-connected", () => {
    state.inCall = true;
    void checkForDeviceChanges(true);
  });
  activityHub.on("call-disconnected", () => {
    state.inCall = false;
    scheduleRechecks(); // The headset goes back to its music profile now.
  });
  globalThis.addEventListener("focus", () => checkForDeviceChanges(true));
  void checkForDeviceChanges(false);
  state.timer = setInterval(() => {
    if (state.inCall || document.hasFocus()) {
      void checkForDeviceChanges(true);
    }
  }, intervalMs);
}

function patchFunction(object, name, createNewFunction) {
  if (object && typeof object[name] === "function") {
    const original = object[name];
    object[name] = createNewFunction(original);
    console.debug(`${LOG_PREFIX} Patched ${object.constructor?.name || "object"}.${name}`);
    return true;
  }
  return false;
}

async function openMicrophone(open, constraints, fallback) {
  let deviceError;
  try {
    return await open(constraints);
  } catch (error) {
    if (!isDeviceError(error)) {
      throw error;
    }
    deviceError = error;
  }

  // Inner wrappers may have changed `constraints`; they set the same values
  // again, so passing it on each attempt is safe.
  try {
    const stream = await retryDevice(() => open(constraints), deviceError);
    console.info(`${LOG_PREFIX} Requested microphone came back, using it`);
    return stream;
  } catch (error) {
    if (!isDeviceError(error)) {
      throw error;
    }
  }

  console.warn(
    `${LOG_PREFIX} Requested microphone is unavailable, retrying with the system default`,
    { error: deviceError.name }
  );
  try {
    return await open(fallback);
  } catch {
    throw deviceError;
  }
}

function patchGetUserMedia() {
  patchFunction(navigator.mediaDevices, "getUserMedia", function (original) {
    return async function getUserMedia(constraints) {
      const open = (c) => original.call(this, c);
      // With a camera in the same request a device error may be about the
      // camera, so only audio-only requests wait and fall back.
      const stream = hasAudioDeviceId(constraints) && !constraints.video
        ? await openMicrophone(open, constraints, stripAudioDeviceId(constraints))
        : await open(constraints);
      if (constraints?.audio) {
        scheduleRechecks();
      }
      return stream;
    };
  });
}

function makeSetSinkIdWrapper(original) {
  return async function setSinkId(sinkId) {
    const request = {};
    sinkRequests.set(this, request);
    const isStale = () => sinkRequests.get(this) !== request;
    const apply = (id) => original.call(this, id);

    let deviceError;
    try {
      return await apply(sinkId);
    } catch (error) {
      if (!sinkId || !isDeviceError(error)) {
        throw error;
      }
      deviceError = error;
    }

    try {
      await retryDevice(() => apply(sinkId), deviceError, isStale);
      console.info(`${LOG_PREFIX} Requested speaker came back, using it`);
      return;
    } catch (error) {
      if (isStale() || !isDeviceError(error)) {
        throw error;
      }
    }

    console.warn(
      `${LOG_PREFIX} Requested speaker is unavailable, falling back to the system default`,
      { error: deviceError.name }
    );
    try {
      await apply("");
    } catch {
      throw deviceError;
    }
    scheduleRechecks();
  };
}

function patchSetSinkId() {
  if (typeof HTMLMediaElement !== "undefined") {
    patchFunction(HTMLMediaElement.prototype, "setSinkId", makeSetSinkIdWrapper);
  }
  if (typeof AudioContext !== "undefined") {
    patchFunction(AudioContext.prototype, "setSinkId", makeSetSinkIdWrapper);
  }
}

function init(config) {
  const options = config?.media?.audioDeviceRecovery;
  if (!options?.enabled) {
    return;
  }
  if (typeof process !== "undefined" && process.platform !== "linux") {
    // Chromium's own device monitoring is reliable on Windows and macOS.
    return;
  }
  if (!navigator.mediaDevices) {
    console.warn(`${LOG_PREFIX} navigator.mediaDevices unavailable, tool disabled`);
    return;
  }

  try {
    patchGetUserMedia();
    patchSetSinkId();
    if (config.media?.preventDeviceSwitching) {
      console.info(`${LOG_PREFIX} Device watcher disabled by media.preventDeviceSwitching`);
    } else {
      startDeviceWatcher(DEFAULT_POLL_INTERVAL_MS);
    }
    console.info(`${LOG_PREFIX} Audio device recovery active`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to initialize:`, error);
  }
}

module.exports = {
  init,
  // Exposed for unit tests.
  _internal: {
    hasAudioDeviceId,
    stripAudioDeviceId,
    deviceSignature,
    isDeviceError,
    checkForDeviceChanges,
    state,
  },
};
