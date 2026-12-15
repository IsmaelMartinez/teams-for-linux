/**
 * Desktop Do Not Disturb state, read from the `Inhibited` property of
 * org.freedesktop.Notifications. It is a KDE Plasma extension, not part of the
 * notification spec, so every failure (no property, no bus, no reply) means
 * "not inhibited" and the sound plays as usual.
 */

const DESTINATION = "org.freedesktop.Notifications";
const PATH = "/org/freedesktop/Notifications";
const REPLY_TIMEOUT_MS = 2000;

class SystemDnd {
  #getBus;
  #platform;
  #replyTimeoutMs;
  #bus = null;

  /**
   * @param {object} [options]
   * @param {() => object} [options.getBus] - Returns a dbus-native session bus
   * @param {string} [options.platform] - Defaults to process.platform
   * @param {number} [options.replyTimeoutMs] - How long to wait for the reply
   */
  constructor({ getBus, platform, replyTimeoutMs } = {}) {
    this.#getBus =
      getBus ?? (() => require("@homebridge/dbus-native").sessionBus());
    this.#platform = platform ?? process.platform;
    this.#replyTimeoutMs = replyTimeoutMs ?? REPLY_TIMEOUT_MS;
  }

  /** @returns {Promise<boolean>} true only when the desktop reports DND on */
  async isInhibited() {
    if (this.#platform !== "linux") return false;
    try {
      this.#bus ??= this.#openBus();
      return await this.#read();
    } catch (error) {
      console.debug("[NOTIFICATIONS] System DND state unavailable", {
        message: error?.message ?? String(error),
      });
      return false;
    }
  }

  #openBus() {
    const bus = this.#getBus();
    // A failed connect arrives as an async error event; drop the bus so the
    // next call retries, and keep the event from reaching uncaughtException.
    const reset = () => {
      if (this.#bus === bus) this.#bus = null;
    };
    bus.connection?.on("error", reset);
    // A clean disconnect leaves an ended connection; reopen on the next call.
    bus.connection?.on("end", reset);
    return bus;
  }

  #read() {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("no reply from notification service")),
        this.#replyTimeoutMs,
      );
      this.#bus.invoke(
        {
          destination: DESTINATION,
          path: PATH,
          interface: "org.freedesktop.DBus.Properties",
          member: "Get",
          signature: "ss",
          body: [DESTINATION, "Inhibited"],
        },
        (error, result) => {
          clearTimeout(timer);
          if (error) {
            reject(new Error(Array.isArray(error) ? error.join(" ") : error.message));
            return;
          }
          // dbus-native marshals a variant as [signatureTree, [value]].
          const raw = Array.isArray(result) ? result[1]?.[0] : result;
          resolve(raw === true);
        },
      );
    });
  }
}

module.exports = SystemDnd;
