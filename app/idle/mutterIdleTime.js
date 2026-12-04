/**
 * Idle time from GNOME's compositor (org.gnome.Mutter.IdleMonitor).
 *
 * Electron's powerMonitor reads the idle time from the X server's
 * MIT-SCREEN-SAVER extension when the app runs on X11. Under XWayland that
 * extension can be missing, and then the idle time is always 0 and the system
 * never looks idle. Mutter knows the real idle time of the session, and its
 * GetIdletime method is one of the few idle calls the snap sandbox allows, so
 * it is used as a second opinion when powerMonitor says "active".
 *
 * The first failed call (no Mutter, no session bus, call denied, no reply)
 * turns the source off for the rest of the run, so desktops without Mutter pay
 * for one D-Bus call only.
 */

const DESTINATION = "org.gnome.Mutter.IdleMonitor";
const PATH = "/org/gnome/Mutter/IdleMonitor/Core";
const INTERFACE = "org.gnome.Mutter.IdleMonitor";
const MEMBER = "GetIdletime";
const REPLY_TIMEOUT_MS = 2000;

class MutterIdleTime {
  #getBus;
  #platform;
  #replyTimeoutMs;
  #bus = null;
  #disabled = false;
  #rejectPending = null;

  /**
   * @param {object} [options]
   * @param {() => object} [options.getBus] - Returns a dbus-native session bus
   * @param {string} [options.platform] - Defaults to process.platform
   * @param {number} [options.replyTimeoutMs] - How long to wait for Mutter
   */
  constructor({ getBus, platform, replyTimeoutMs } = {}) {
    this.#getBus =
      getBus ?? (() => require("@homebridge/dbus-native").sessionBus());
    this.#platform = platform ?? process.platform;
    this.#replyTimeoutMs = replyTimeoutMs ?? REPLY_TIMEOUT_MS;
  }

  /**
   * @returns {Promise<number|null>} Idle time in whole seconds, or null when
   *   Mutter cannot be asked.
   */
  async getIdleSeconds() {
    if (this.#disabled || this.#platform !== "linux") return null;

    try {
      this.#bus ??= this.#openBus();
      const idleMs = Number(await this.#invoke());
      if (!Number.isFinite(idleMs) || idleMs < 0) {
        throw new TypeError("unexpected GetIdletime reply");
      }
      return Math.floor(idleMs / 1000);
    } catch (error) {
      this.#disabled = true;
      this.#bus = null;
      console.debug("[IDLE] Mutter idle time unavailable, not asking again", {
        message: error?.message ?? String(error),
      });
      return null;
    }
  }

  #openBus() {
    const bus = this.#getBus();
    // A failed connect arrives as an async error event, which the catch in
    // getIdleSeconds never sees; without the listener it would take the app
    // down through the uncaughtException handler.
    bus.connection?.on("error", (error) => {
      this.#disabled = true;
      this.#bus = null;
      if (this.#rejectPending) {
        // getIdleSeconds logs this one when the pending call rejects
        this.#rejectPending(error);
      } else {
        console.debug("[IDLE] Session bus connection failed, not asking Mutter again", {
          message: error?.message ?? String(error),
        });
      }
    });
    return bus;
  }

  #invoke() {
    return new Promise((resolve, reject) => {
      const settle = (fn, value) => {
        clearTimeout(timer);
        this.#rejectPending = null;
        fn(value);
      };
      const timer = setTimeout(
        () => settle(reject, new Error("no reply from Mutter")),
        this.#replyTimeoutMs,
      );
      this.#rejectPending = (error) =>
        settle(reject, new Error(error?.message || "session bus connection failed"));
      this.#bus.invoke(
        {
          destination: DESTINATION,
          path: PATH,
          interface: INTERFACE,
          member: MEMBER,
        },
        (error, idleMs) => {
          if (error) {
            // dbus-native reports method errors as an array of reply args
            const message = Array.isArray(error) ? error.join(" ") : error.message;
            settle(reject, new Error(message || "GetIdletime failed"));
          } else {
            settle(resolve, idleMs);
          }
        },
      );
    });
  }
}

module.exports = MutterIdleTime;
