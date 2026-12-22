"use strict";

/**
 * Screen wake lock for the document that holds the call
 * (`screenSharing.lockInhibitionMethod: "WakeLockSentinel"`).
 *
 * The browser releases the lock whenever the document becomes hidden: minimise,
 * hide to tray, or switching to another profile's view. So the wish is kept
 * apart from the lock, and the lock is requested again each time the document
 * becomes visible while the call lasts.
 */
class WakeLock {
  #wanted = false;
  #lock = null;
  #listening = false;
  // One change at a time: two overlapping requests would leave the first lock
  // held with nothing left to release it.
  #pending = Promise.resolve();

  enable() {
    this.#wanted = true;
    if (!this.#listening) {
      this.#listening = true;
      document.addEventListener("visibilitychange", () => this.#update());
    }
    return this.#update();
  }

  disable() {
    this.#wanted = false;
    return this.#update();
  }

  #update() {
    this.#pending = this.#pending.then(() => this.#apply());
    return this.#pending;
  }

  async #apply() {
    try {
      if (!this.#wanted) {
        const lock = this.#lock;
        this.#lock = null;
        await lock?.release();
        return;
      }
      // A hidden document cannot hold a lock; visibilitychange asks again.
      if (document.visibilityState !== "visible") return;
      if (this.#lock && !this.#lock.released) return;
      this.#lock = await navigator.wakeLock.request("screen");
      console.debug("Wake Lock is active");
    } catch (err) {
      console.error(`Wake Lock error ${err.name}, ${err.message}`);
    }
  }
}

module.exports = new WakeLock();
