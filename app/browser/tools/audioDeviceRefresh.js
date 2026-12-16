"use strict";

/**
 * AudioDeviceRefresh Browser Tool (Linux)
 *
 * Makes Teams see an audio device that is plugged in while the app is running.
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
 */

const LOG_PREFIX = "[AUDIO_DEVICE_REFRESH]";
const POLL_INTERVAL_MS = 3000;
const STALE_READ_MS = 15000;

// Each call goes through a plain function, not a method of this object: the
// browser's timer functions throw "Illegal invocation" when called with another
// receiver, which made start() fail silently in the page.
const defaultTimers = {
  now: () => Date.now(),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (id) => clearInterval(id),
};

/**
 * Calls enumerateDevices() on every poll.
 */
class DeviceRefresher {
  #enumerate;
  #timers;
  #timer = null;
  #pendingSince = null;

  /**
   * @param {() => Promise<MediaDeviceInfo[]>} enumerate - the page's enumerateDevices
   * @param {{ now: () => number, setInterval: Function, clearInterval: Function }} [timers]
   */
  constructor(enumerate, timers = defaultTimers) {
    this.#enumerate = enumerate;
    this.#timers = timers;
  }

  get running() {
    return this.#timer !== null;
  }

  /** Start polling. The first poll runs at once. */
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
    try {
      await this.#enumerate();
    } catch (error) {
      console.debug(`${LOG_PREFIX} enumerateDevices failed:`, error.message);
    } finally {
      if (this.#pendingSince === startedAt) this.#pendingSince = null;
    }
  }
}

function init(_config) {
  // Linux only: the missed plug-in event is a Linux/Chromium audio issue.
  if (process.platform !== "linux") {
    return;
  }

  const mediaDevices = navigator.mediaDevices;
  if (!mediaDevices?.enumerateDevices) {
    return;
  }

  try {
    const refresher = new DeviceRefresher(() => mediaDevices.enumerateDevices());
    refresher.start();

    console.info(`${LOG_PREFIX} Initialized; polling audio devices every ${POLL_INTERVAL_MS} ms`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to initialize:`, error);
  }
}

module.exports = {
  init,
  DeviceRefresher,
  defaultTimers,
  POLL_INTERVAL_MS,
};
