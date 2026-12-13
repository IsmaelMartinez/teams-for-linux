const { Notification, nativeImage, ipcMain } = require("electron");
const crypto = require("node:crypto");
const path = require("node:path");
const SystemDnd = require("./systemDnd");

const ICON_FETCH_TIMEOUT_MS = 1000;
const MAX_ICON_BYTES = 5 * 1024 * 1024;

// Electron does not always emit close, so live notifications are capped like
// the renderer's NotificationBridge, dropping the oldest first.
const MAX_TRACKED_NOTIFICATIONS = 50;

const USER_STATUS = {
  UNKNOWN: -1,
  AVAILABLE: 1,
};

class NotificationService {
  #soundPlayer;
  #config;
  #mainWindow;
  #getUserStatus;
  #notificationSounds;
  // Electron's Notification is only weakly held by V8. Once the JS object is
  // collected the native notification loses its delegate, so a click from the
  // GNOME or KDE notification list, after the banner has gone, does nothing
  // (issue #3121). Keyed by notificationId, in insertion order.
  #liveNotifications = new Map();

  #systemDnd;

  constructor(soundPlayer, config, mainWindow, getUserStatus, systemDnd = new SystemDnd()) {
    this.#systemDnd = systemDnd;
    this.#soundPlayer = soundPlayer;
    this.#config = config;
    this.#mainWindow = mainWindow;
    this.#getUserStatus = getUserStatus;

    this.#notificationSounds = [
      {
        type: "new-message",
        file: path.join(config.appPath, "assets/sounds/new_message.wav"),
      },
      {
        type: "meeting-started",
        file: path.join(config.appPath, "assets/sounds/meeting_started.wav"),
      },
    ];
  }

  // Multi-account: brings the clicked notification's profile forward. Set
  // once the profile view manager exists; unset with the flag off.
  #activateProfile = null;

  setProfileActivator(activate) {
    this.#activateProfile = activate;
  }

  initialize() {
    // Play notification sound for Teams messages and calls
    ipcMain.handle("play-notification-sound", this.#handlePlayNotificationSound.bind(this));
    // Show system notification for Teams activity
    ipcMain.handle("show-notification", this.#handleShowNotification.bind(this));
  }

  async #handleShowNotification(event, options) {
    const notificationId = options?.notificationId || crypto.randomUUID();
    return this.#showNotification({ ...options, notificationId }, event?.sender);
  }

  async #handlePlayNotificationSound(_event, options) {
    // preload's playNotificationSound only rejects non-object values, so a
    // renderer calling it with no argument reaches us as undefined. Every use
    // below dereferences options, so normalise at the IPC boundary. A default
    // parameter would not cover the null case, which preload also lets through.
    return this.#playNotificationSound(options || {});
  }

  async #showNotification(options, sender) {
    const startTime = Date.now();
    console.debug("[NOTIFICATIONS] Native notification request received", {
      titleLength: options.title?.length || 0,
      bodyLength: options.body?.length || 0,
      hasIcon: !!options.icon,
      type: options.type,
      urgency: this.#config.defaultNotificationUrgency,
      timestamp: new Date().toISOString(),
      suggestion: "Monitor totalTimeMs for notification display delays"
    });

    try {
      const iconPromise = this.#loadIcon(options.icon).catch(() => null);

      // Play notification sound if configured (await to catch any errors).
      // `silent` comes from a profile muted in multi-account mode.
      if (!options.silent) {
        await this.#playNotificationSound({
          type: options.type,
          audio: "default",
        });
      }

      const icon = await iconPromise;
      const notificationConfig = {
        title: options.title,
        body: options.body,
        urgency: this.#config.defaultNotificationUrgency,
        timeoutType: options.timeoutType === "never" ? "never" : "default",
        silent: options.silent === true,
      };

      if (icon) notificationConfig.icon = icon;

      const notification = new Notification(notificationConfig);

      // Relay lifecycle events to the renderer that created the notification.
      // event.sender is the only correct target: with multiAccount each profile
      // runs in its own WebContentsView on its own session partition
      // (mainAppWindow/profileViewManager.js), so the root window's webContents
      // is the wrong renderer and would push one account's ids into another
      // account's partition. The payload is the opaque notification id and
      // nothing else; never widen it to title or body.
      const relay = (channel) => {
        if (!sender || sender.isDestroyed()) return;
        sender.send(channel, options.notificationId);
      };

      notification.on("click", () => {
        // Electron destroys the native notification after a click.
        this.#liveNotifications.delete(options.notificationId);
        // notifications.electron.clickAction controls window behaviour on click
        // (issue #2647). Defaults to "show" so existing behaviour is unchanged.
        const clickAction = this.#config.notifications?.electron?.clickAction ?? "show";
        console.debug(`[NOTIFICATIONS] Notification clicked, clickAction=${clickAction}`);
        // "none" suppresses the relay too: letting Teams navigate marks the
        // conversation read and sends a read receipt, which an option
        // documented as doing nothing must not do behind a hidden window.
        if (clickAction === "none") return;
        // Neither show() nor restoreWindow() null-check, so a click arriving
        // during shutdown would throw out of this emitter and take the relay
        // with it.
        const win = this.#mainWindow.getWindow();
        if (!win || win.isDestroyed()) return;
        // Before showing, so the window comes up on the right profile.
        this.#activateProfile?.(sender);
        if (clickAction === "restore") {
          // restore if minimised, show if in the tray, then focus. Whether the
          // focus is honoured is window-manager dependent on Linux.
          this.#mainWindow.restoreWindow();
        } else {
          this.#mainWindow.show();
        }
        // Show first, relay second: backgroundThrottling is on by default, so
        // route work Teams defers to requestAnimationFrame would sit queued
        // while the page is still hidden (issue #2768).
        relay("notification-clicked");
      });

      notification.on("close", () => {
        this.#liveNotifications.delete(options.notificationId);
        console.debug("[NOTIFICATIONS] Notification dismissed by system");
        relay("notification-closed");
      });

      this.#keepAlive(options.notificationId, notification);
      notification.show();

      const totalTime = Date.now() - startTime;
      console.debug("[NOTIFICATIONS] Native notification displayed successfully", {
        totalTimeMs: totalTime,
        urgency: this.#config.defaultNotificationUrgency,
        performanceNote: totalTime > 500 ? "Slow notification display detected" : "Normal notification speed"
      });

    } catch (error) {
      console.error("[NOTIFICATIONS] Failed to show native notification", {
        error: error.message,
        elapsedMs: Date.now() - startTime,
        suggestion: "Check if notification permissions are granted or icon data is valid"
      });
    }
  }

  #keepAlive(id, notification) {
    this.#liveNotifications.set(id, notification);
    if (this.#liveNotifications.size > MAX_TRACKED_NOTIFICATIONS) {
      this.#liveNotifications.delete(this.#liveNotifications.keys().next().value);
    }
  }

  async #loadIcon(icon) {
    if (typeof icon !== "string" || !icon) return null;

    if (icon.startsWith("data:")) {
      return this.#nonEmptyImage(nativeImage.createFromDataURL(icon));
    }

    const win = this.#mainWindow.getWindow();
    const url = this.#parseHttpsUrl(icon);
    const pageUrl = this.#parseHttpsUrl(win?.webContents?.getURL?.());
    if (!url || !pageUrl || url.origin !== pageUrl.origin) return null;

    const session = win?.webContents?.session;
    if (!session?.fetch) return null;

    return this.#loadRemoteIcon(session, url);
  }

  async #loadRemoteIcon(session, url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ICON_FETCH_TIMEOUT_MS);
    try {
      const response = await session.fetch(url.href, {
        credentials: "include",
        redirect: "error",
        signal: controller.signal,
      });
      if (!response.ok) return null;

      const declaredSize = Number(response.headers.get("content-length"));
      if (declaredSize > MAX_ICON_BYTES) return null;

      const bytes = await this.#readIconBody(response.body);
      if (!bytes) return null;

      return this.#nonEmptyImage(nativeImage.createFromBuffer(bytes));
    } catch {
      console.warn("[NOTIFICATIONS] Could not load remote notification icon");
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async #readIconBody(body) {
    const reader = body?.getReader();
    if (!reader) return null;

    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);

      size += value.byteLength;
      if (size > MAX_ICON_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value));
    }
  }

  #parseHttpsUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url : null;
    } catch {
      return null;
    }
  }

  #nonEmptyImage(image) {
    return image.isEmpty() ? null : image;
  }

  async #playNotificationSound(options) {
    // options can carry the notification title and body (the web path forwards
    // them over play-notification-sound), so log only the sound-relevant fields.
    console.debug(
      `[NOTIFICATIONS] Sound requested => type: ${options.type}, audio: ${options.audio}`
    );

    // Player failed to load or notification sound disabled in config
    if (!this.#soundPlayer || this.#config.disableNotificationSound) {
      console.debug("Notification sounds are disabled");
      return;
    }

    const userStatus = this.#getUserStatus();

    // Notification sound disabled if not available set in config and user status is not "Available" (or is unknown)
    if (
      this.#config.disableNotificationSoundIfNotAvailable &&
      userStatus !== USER_STATUS.AVAILABLE &&
      userStatus !== USER_STATUS.UNKNOWN
    ) {
      console.debug("Notification sounds are disabled when user is not active");
      return;
    }

    // Opt-in: the desktop hides popups in Do Not Disturb, but the sound is
    // played by the app itself.
    if (
      this.#config.notifications?.sound?.respectSystemDnd &&
      (await this.#systemDnd.isInhibited())
    ) {
      console.debug("Notification sounds are disabled by system Do Not Disturb");
      return;
    }

    const sound = this.#notificationSounds.find((ns) => {
      return ns.type === options.type;
    });

    if (sound) {
      console.debug(`Playing file: ${sound.file}`);
      await this.#soundPlayer.play(sound.file);
      return;
    }

    console.debug(`[NOTIFICATIONS] No sound configured for type: ${options.type}`);
  }
}

module.exports = NotificationService;
