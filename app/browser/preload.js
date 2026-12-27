"use strict";
// Strict mode is a security boundary here, not style: EventEmitter calls
// listeners with `this` set to the raw ipcRenderer, and V8's stack-trace API
// (CallSite.getThis) hands that receiver to page script running inside any
// sloppy-mode frame. Every file that registers an ipcRenderer listener must be
// strict (GHSA-58j7-22f8-6xqp; enforced by tests/unit/preloadIpcLeak.test.js).

const { ipcRenderer } = require("electron");

// Loaded here so it captures the native addEventListener before page script
// runs; tools that guard handlers with isTrusted register through it.
require("../helpers/nativeListener");

// Must run before any page script probes window.PublicKeyCredential: with no
// security-key backend, Microsoft's sign-in would offer a key and then hang
// (see app/webauthn/backendStatus.js). A no-op unless the main process set
// the flag.
try {
  require("./tools/webauthnOverride").neutralizeIfNoBackend();
} catch (err) {
  console.error("[WEBAUTHN] Could not hide WebAuthn from the page", { errClass: err?.name });
}

// Which window this preload serves (ADR-032), from the
// `--tfl-window-role=secondary` entry in webPreferences.additionalArguments.
// Without it this is the main window (or a profile view, which runs the full
// set). A secondary window leaves the once-per-app tools, notifications and
// incoming calls to the main window. Read before any page script runs.
const IS_SECONDARY_WINDOW = process.argv.includes("--tfl-window-role=secondary");

// #2677: Electron removed the non-standard `File.path` from dropped files, so
// Teams (which uploads by native path) rejects them as "File is missing data".
// Restore it via webUtils.getPathForFile before Teams's drop handler reads it,
// scoped to Teams hosts so the SSO/auth pages this window also loads can't read
// local paths off dropped files.
//
// The same stripping hits pasted files: when a user copies an image file
// in their file manager and pastes into the compose box, Chromium surfaces it
// as a File on the paste event's clipboardData, and Teams uploads by path — so
// the paste fails the same way drag-drop used to. Restore the path on a
// capture-phase paste listener too. Raw image-bit paste (screenshots) arrives
// as a Blob with no path and is unaffected.
try {
  const { webUtils } = require("electron");
  const { isTeamsHost } = require("../helpers/teamsHosts");
  // Restore the non-standard `File.path` on every File in a FileList, in place.
  // No-op for blob-backed files (screenshots) since webUtils only resolves a
  // path for files that originated from the OS file list; those are left as-is.
  const restoreFilePaths = (files) => {
    if (!files?.length) {
      return;
    }
    for (const file of files) {
      if (file.path) {
        continue;
      }
      try {
        const path = webUtils.getPathForFile(file);
        if (path) {
          Object.defineProperty(file, "path", {
            value: path,
            writable: true,
            enumerable: true,
            configurable: true,
          });
        }
      } catch {
        // leave the file untouched if the path can't be resolved
      }
    }
  };
  globalThis.addEventListener(
    "drop",
    (event) => {
      if (!isTeamsHost(globalThis.location.hostname)) {
        return;
      }
      restoreFilePaths(event.dataTransfer?.files);
    },
    true,
  );
  globalThis.addEventListener(
    "paste",
    (event) => {
      if (!isTeamsHost(globalThis.location.hostname)) {
        return;
      }
      restoreFilePaths(event.clipboardData?.files);
    },
    true,
  );
} catch {
  // webUtils unavailable
}

// #2534: forward the MessagePort that main posts on 'screen-share-port' into
// the main world. Using window.postMessage with transfer is the supported way
// to hand a MessagePort across to the renderer; the port cannot be returned
// through a contextBridge-exposed function call. Posting to
// `window.location.origin` (rather than `"*"`) restricts the destination to
// this document and satisfies SonarCloud's S2819 cross-origin check.
ipcRenderer.on("screen-share-port", (event) => {
  if (event.ports?.length) {
    globalThis.postMessage("screen-share-port", globalThis.location.origin, event.ports);
  }
});

// Registered here, not with the browser modules, which wait for the config: a
// document loaded during a call is asked for the lock as soon as it has loaded.
const wakeLock = require("./tools/wakeLock");
ipcRenderer.on("enable-wakelock", () => wakeLock.enable());
ipcRenderer.on("disable-wakelock", () => wakeLock.disable());

// Note: IPC validation handled by main process, no need for duplicate validation here
globalThis.electronAPI = {
  desktopCapture: {
    chooseDesktopMedia: (sources, cb) => {
      ipcRenderer
        .invoke("choose-desktop-media", sources)
        .then((streamId) => cb(streamId))
        .catch(err => {
          console.error('Desktop media choice failed:', err);
          cb(null);
        });
      return Date.now();
    },
    cancelChooseDesktopMedia: () => ipcRenderer.send("cancel-desktop-media"),
  },
  sendScreenSharingStarted: (sourceId) => {
    if (sourceId === null || (typeof sourceId === 'string' && sourceId.length < 100)) {
      return ipcRenderer.send("screen-sharing-started", sourceId);
    }
    console.error('Invalid sourceId for screen sharing');
  },
  sendScreenSharingStopped: () => ipcRenderer.send("screen-sharing-stopped"),
  stopSharing: () => ipcRenderer.send("stop-screen-sharing-from-thumbnail"),
  sendSelectSource: () => ipcRenderer.send("select-source"),
  // Listener helpers return nothing and drop Electron's event: both the
  // return value of ipcRenderer.on/once and event.sender are the raw
  // ipcRenderer, which this non-isolated page must never see (GHSA-3vg9-cwq9-p773).
  onSelectSource: (callback) => {
    ipcRenderer.once("select-source", (_event, ...args) => callback(...args));
  },
  // No page needs the pop-outs' frame names, so they are not handed out. Defence in
  // depth only: the names guard against cross-origin frames, which cannot
  // reach electronAPI anyway (GHSA-58j7-22f8-6xqp).
  getConfig: async () => {
    const pageConfig = await ipcRenderer.invoke("get-config");
    delete pageConfig.documentPictureInPictureFrameName;
    delete pageConfig.meetingPopoutFramePrefix;
    return pageConfig;
  },

  showNotification: (options) => {
    if (!options || typeof options !== 'object') {
      return Promise.reject(new Error('Invalid notification options'));
    }
    return ipcRenderer.invoke("show-notification", options);
  },
  playNotificationSound: (options) => {
    if (options && typeof options !== 'object') {
      return Promise.reject(new Error('Invalid sound options'));
    }
    return ipcRenderer.invoke("play-notification-sound", options);
  },
  sendNotificationToast: (data) => {
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid notification toast data');
    }
    ipcRenderer.send("notification-show-toast", data);
  },

  setBadgeCount: (count) => {
    if (typeof count !== 'number' || count < 0 || count > 9999) {
      console.error('Invalid badge count:', count);
      return Promise.reject(new Error('Invalid badge count'));
    }
    return ipcRenderer.invoke("set-badge-count", count);
  },

  updateTray: (icon, flash) => {
    return ipcRenderer.send("tray-update", { icon, flash });
  },

  onSystemThemeChanged: (callback) => {
    if (typeof callback !== 'function') {
      console.error('Invalid callback for theme changed');
      return;
    }
    ipcRenderer.on("system-theme-changed", (_event, ...args) => callback(...args));
  },

  setUserStatus: (data) => {
    if (!data || typeof data !== 'object') {
      return Promise.reject(new Error('Invalid user status data'));
    }
    return ipcRenderer.invoke("user-status-changed", data);
  },

  navigateBack: () => ipcRenderer.send("navigate-back"),
  navigateForward: () => ipcRenderer.send("navigate-forward"),
  getNavigationState: () => ipcRenderer.invoke("get-navigation-state"),
  onNavigationStateChanged: (callback) => {
    if (typeof callback !== 'function') {
      console.error('Invalid callback for navigation state changed');
      return;
    }
    ipcRenderer.on("navigation-state-changed", (_event, ...args) => callback(...args));
  },

  openChatWithUser: (email) => {
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      console.error('Invalid email for chat deep link');
      return false;
    }
    // Use the current Teams base URL (could be teams.cloud.microsoft or teams.microsoft.com)
    const currentOrigin = globalThis.location.origin;
    const chatPath = `/l/chat/0/0?users=${encodeURIComponent(email)}`;
    const chatUrl = `${currentOrigin}${chatPath}`;
    console.debug('[CHAT_LINK] Navigating to chat via deep link');
    globalThis.location.href = chatUrl;
    return true;
  },

  sessionType: process.env.XDG_SESSION_TYPE || "x11",
};

// Config is fetched asynchronously; the Notification override below reads it via closure
let notificationConfig = null;
const ProfileNotificationFlags = require("./notifications/profileNotificationFlags");
const profileFlags = new ProfileNotificationFlags();
ipcRenderer.on("profile-notification-flags", (_event, flags) => {
  profileFlags.applyPush(flags);
});
ipcRenderer.invoke("get-config").then((config) => {
  notificationConfig = config;
  console.debug("Preload: Config loaded for notifications:", {
    notificationMethod: config?.notifications?.method,
    disableNotifications: (config?.notifications?.enabled === false)
  });
  // The handler exists only with the multi-account flag on.
  if (config?.multiAccount?.enabled) {
    return profileFlags.pull(() =>
      ipcRenderer.invoke("profile-get-notification-flags")
    );
  }
}).catch((err) => {
  console.error("Preload: Failed to load config for notifications:", err);
});

// Create a Notification-like stub so Teams can manage lifecycle without errors.
// Without addEventListener/close/dispatchEvent, Teams' internal state machine
// breaks after the first notification, causing subsequent ones to stop firing.
function createNotificationStub() {
  const stub = {
    onclick: null,
    onclose: null,
    onerror: null,
    onshow: null,
    close() { if (this.onclose) this.onclose(); },
    addEventListener(type, listener) {
      if (type === 'click') this.onclick = listener;
      else if (type === 'close') this.onclose = listener;
      else if (type === 'show') this.onshow = listener;
      else if (type === 'error') this.onerror = listener;
    },
    removeEventListener(type, listener) {
      if (type === 'click' && (!listener || this.onclick === listener)) this.onclick = null;
      else if (type === 'close' && (!listener || this.onclose === listener)) this.onclose = null;
      else if (type === 'show' && (!listener || this.onshow === listener)) this.onshow = null;
      else if (type === 'error' && (!listener || this.onerror === listener)) this.onerror = null;
    },
    dispatchEvent() { return true; },
  };
  // Fire the show event asynchronously like a real Notification
  setTimeout(() => { if (stub.onshow) stub.onshow(); }, 0);
  return stub;
}

function playNotificationSound(notifSound) {
  if (profileFlags.muted) return;
  // Skip renderer-side sound for "electron" method — the main process
  // notification service already plays the sound before showing the notification.
  const method = notificationConfig?.notifications?.method || "web";
  if (method === "electron") {
    return;
  }
  if (globalThis.electronAPI?.playNotificationSound) {
    try {
      console.debug("Requesting application to play sound");
      globalThis.electronAPI.playNotificationSound(notifSound);
    } catch (e) {
      console.debug("playNotificationSound failed", e);
    }
  }
}

// Captured before page script runs: the page shares this JavaScript world
// and could otherwise intercept the listener below and call it with a forged
// event.
const nativeAddEventListener = EventTarget.prototype.addEventListener;
const reflectApply = Reflect.apply;

// Multi-account: a click on a Chromium toast never reaches main, so report it
// and let main bring this profile forward. isTrusted is unforgeable, which
// keeps a page from switching profiles by dispatching a synthetic click.
function reportWebNotificationClicks(notification) {
  // The flag is read at click time, not here: config loads asynchronously,
  // and a toast raised before it arrived must still route when clicked.
  reflectApply(nativeAddEventListener, notification, [
    "click",
    (event) => {
      if (event.isTrusted && notificationConfig?.multiAccount?.enabled) {
        ipcRenderer.send("notification-web-clicked");
      }
    },
  ]);
}

function createWebNotification(classicNotification, title, options) {
  const notifSound = {
    type: options.type,
    audio: "default",
    title: title,
    body: options.body,
  };
  playNotificationSound(notifSound);

  // Return actual native notification object (critical for Teams to manage lifecycle)
  console.debug("Continues to default notification workflow");
  if (classicNotification) {
    try {
      const notification = new classicNotification(title, options);
      reportWebNotificationClicks(notification);
      return notification;
    } catch (err) {
      console.debug("Could not create native notification:", err);
      return null;
    }
  }
  return null;
}

// Bridges the main process's notification lifecycle onto the stubs above: close,
// so Teams knows when the system dismissed a notification, and click, so Teams'
// own handler can open the conversation the notification came from (issue #2768).
// Two ipcRenderer listeners for the whole renderer, not a pair per notification.
const NotificationBridge = require("./notifications/notificationBridge");
const notificationBridge = new NotificationBridge(ipcRenderer);

function createElectronNotification(options) {
  const notificationId = crypto.randomUUID();
  const stub = createNotificationStub();
  if (globalThis.electronAPI?.showNotification) {
    // Register before invoking: main can emit click or close as soon as it has
    // shown the notification. stub.close() from Teams and the notification-closed
    // IPC both route through the bridge, so whichever lands first fires onclose
    // exactly once. Without electronAPI the stub keeps its own close().
    notificationBridge.register(notificationId, stub);
    stub.close = () => notificationBridge.close(notificationId);
    globalThis.electronAPI
      .showNotification({ ...options, notificationId })
      .catch((e) => {
        console.debug("showNotification failed", e);
      });
  }
  return stub;
}

function createCustomNotification(title, options) {
  const notificationData = {
    id: crypto.randomUUID(),
    timestamp: Date.now(),
    title: title,
    body: options.body || '',
    icon: options.icon,
  };

  const notifSound = {
    type: options.type,
    audio: "default",
    title: title,
    body: options.body,
  };
  playNotificationSound(notifSound);

  try {
    if (globalThis.electronAPI?.sendNotificationToast) {
      globalThis.electronAPI.sendNotificationToast(notificationData);
    } else {
      console.warn("sendNotificationToast API not available");
    }
  } catch (e) {
    console.error("Failed to send custom notification:", e);
  }

  return createNotificationStub();
}

// Override window.Notification immediately before Teams loads
// Using factory function pattern instead of class to avoid "return in constructor" anti-pattern
(function() {
  const ICON_BASE64 =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAAdhwAAHYcBj+XxZQAAABl0RVh0U29mdHdhcmUAd3d3Lmlua3NjYXBlLm9yZ5vuPBoAAAZSSURBVHic7ZtbbBRVGMf/35nZ3RZoacPuQgqRGC6KRCUGTYWIiCRCqiGEFlEpRowYAvRFo4G2uMhu1Zj4YGMMJiRGUmhttYECvpjIRSJKguFiakBCuARpdy30QunuzsznQ3crdK8zO7tDZH8vnT3nfJfznducM6dAnvsbstL4uh1scwa6ZwmNpgCAJvhqwOnu/OptCufKB0sCsLnBP1OovAWgZQBKRmXfAHifJlHDR1tc57LtS24DwEy12wMeELYAkFOUDhPQ4K1zbgMRZ8ul3AWAmWq9gSYAr+gRI2C3t865OltBkLKhNB610sZtIGw0IProM0cG+ehPnx423SnkqAcMj3mcBWAzqEIh0GPeemenmX4BqcehKUQmPKOVBwCZCe8BeCNZoeXVx9yaItcQUAFgRiT5HIgPkKQ2tu+a3z1aJus9YN0Otrm6A10ASjNUddPvdroTLZHLX/21ihk7ARQlkO9n5rV7m8vb7kwUGTqVkold3Y8g88oDQIkz0D0rXkak8i1IXHkAKCKib5etOl55Z2LWA6AylZmlS2ixupZXH3NHWj6d3kxEtLOq6qRrRKdZziVCCJi2fGkax+jSFLkGyVt+NMVhKbQp+iPrASDmv83SJRFfi9EPvKhbEdGITNZXgT+1QGfZoNoLiPFJHIIs2eEoKAZRwjbpkbSJ8ZbBaQbcmh59yHoPaPXMDgHiYNJCzFCUIIJDfYnLEO3zeEiJJ23ArREZeWnVQZek2b9kYAmAsQaUpeSvC9dHmdegcS+gXsGYMaWYVPY4ZNkORQ0lUhEm1hoS5F0AMEenSxeiDyJS+RXIUuXjQgJClILEFAz0d+H6tVPD6bFzXKQ8vN569/n4ebxfr3kGdUSfRaTlrUEanhYGb/mTlWry1Tq3J8okSW0E0K/Daq8G0Rj9IZDLlh8FRfZimqbFyw6D8IGvzlmdbCfYvmt+NzOvRXpzARPR2o49cwPRhKxPggboAdHXBJ7tq3N9mM42eG9zeRszrwSQZBZFLxFVtu9+6vs7E3OyGUqGw1G4CCQ9CFDALuOyTXWeTTDbJ2Vvc3lbVdXJw2EptAlCVIB5JgCA6Bwz9msQjR27/2v5KFSx4sekEW5rWgiH3dixQTCkovK1Q0nLHPhusaXnkil7gCACGXRRGBXMIZYPgRcqPmYAeHj28NvpuKKJacsqioqbN/vR7b8BTrSExoWuEfMuWR23NWUABm8r0LTYIVBQcHfa0JAaU2YoGJtmJrIswuksAQjo6urRIcllTHhfkQZS94DVbx6Nm966ayEKC4eDoKqMytWHdDhgLiXji3QGYBiN8Pq9uAzqRpaNTdIETPpfBCAT8gGw2gGryQfAagesJh8Aqx2wmnwArHbAavIBsNoBq8kHwGoHrMbwgYjGPHKMr+8w4t7CcABeXpOVKzu55p/7fQhcua8DwOATAsAtyxxg3cf/5ton7BEg/GCVA+FgzKUtQyT4tJaK3x3hy0eEsEnrQWgDMGCKN2nArCA0dA2DA6cBAJTh9wNV1R0AjYANra0rVbljz3MBAFUZeQBg/rPvXtLU4AN6ZGy2wsjfMRnZVhRdQ4mJuaa9ufwXwMQXIbtkj//9Ph5EsNkKUTimFHb7WIwd5xxJN8KtwWC6RcMg1LQ3l38RTTDty9CUaU+3KMHbz2eiQ5bshuSCodBJAE+kKPYzaWJ9e8uTZ++yachiHLQCqYVD1EjMDr2yJARk2QFHQbER033uqa6FPT23pgviKpA2h5gmA5CYcRFEZ1goe/Y2zTsT17YRi4l4a8Ohb1RNqdYrV1hYgpLSqcaMMj7zbXW9Y0zY5M2QbJc8YCS86TQaIoGCgvEoHj/ZqMmgqimNqYsl8SET4XjUev1bwdhmtt64ENf76tzeTFSY/ipsU5wNAH4zW28cTvldrk8yVWJ6ADweUgjqKgaumq07CgNXQeIlM/67LCubIW/9pIsCvIiBmLu9JtAlsVjiq5twxQxlWdsNeuvd54nkeQAfN0snAydsqpi7feuEP8zSmdXtsK+u9JLf7VpAIB+A2xmoGgST164OLPB4Jpg6tHJ2i8nj8ZeFZd4MpjUA0n3juQlCs00RPrMrHiXn17g2fX7eUdRfshgaLyXQLAAPAYjuhkIAOsF0GkI90lfct7+xZkbaL/p58ujnX2ufCTgt/KXpAAAAAElFTkSuQmCC";

  const classicNotification = globalThis.Notification;

  // Factory function that creates notification objects (avoids "return in constructor" issue)
  function CustomNotification(title, options) {
    // The main window raises the notifications for both. The override stays in
    // place so Teams cannot fall back to the native Notification.
    if (IS_SECONDARY_WINDOW) {
      return createNotificationStub();
    }
    // Use config from closure scope (will be null initially, populated async)
    if (notificationConfig?.notifications?.enabled === false) {
      // Return dummy object to avoid Teams errors
      return { onclick: null, onclose: null, onerror: null };
    }
    // A full stub, not the bare object above: this profile can be switched
    // back on mid-session, and Teams stops notifying for good once its
    // lifecycle calls fail on a returned object.
    if (profileFlags.disableNotifications) {
      return createNotificationStub();
    }

    // A copy: Teams may reuse its options object, and a profile-derived
    // `silent` must not outlive the mute.
    options = { ...options };
    // Covers the OS sound of web toasts and, via main, electron toasts.
    if (profileFlags.muted) options.silent = true;
    options.icon = options.icon || ICON_BASE64;
    options.title = options.title || title;
    options.type = options.type || "new-message";
    // Default Ubuntu Unity DE auto-closes. Users on GNOME and similar can opt
    // into persistent notifications via `notifications.timeoutType: "never"`
    // (issue #2411). Mirrors Electron's Notification timeoutType.
    options.timeoutType =
      notificationConfig?.notifications?.timeoutType === "never"
        ? "never"
        : "default";
    options.requireInteraction = options.timeoutType === "never";

    // Default to "web" if config not loaded yet
    const method = notificationConfig?.notifications?.method || "web";

    // options.title already prefers the sender over the page title (see
    // above); web and custom need it too, or they show the open chat (#2768).
    if (method === "custom") {
      return createCustomNotification(options.title, options);
    }

    if (method === "web") {
      const notification = createWebNotification(classicNotification, options.title, options);
      return notification || { onclick: null, onclose: null, onerror: null };
    }

    return createElectronNotification(options);
  }

  CustomNotification.requestPermission = async function() {
    return "granted";
  };

  Object.defineProperty(CustomNotification, 'permission', {
    get: function() {
      return "granted";
    }
  });

  globalThis.Notification = CustomNotification;
  console.debug("Preload: CustomNotification factory initialized");
})();

// Page script shares this world and can dispatch its own DOMContentLoaded, so
// only the browser's event may run init, and only once: each run hands the raw
// ipcRenderer to the modules again (GHSA-58j7-22f8-6xqp). A flag rather than
// `once`, so a synthetic event fired first cannot use up the listener.
let browserModulesStarted = false;
document.addEventListener('DOMContentLoaded', async (event) => {
  if (!event.isTrusted || browserModulesStarted) return;
  browserModulesStarted = true;
  console.debug("Preload: DOMContentLoaded, initializing browser modules...");
  try {
    const config = await ipcRenderer.invoke("get-config");
    console.debug("Preload: Got config:", {
      trayIconEnabled: config?.tray?.enabled,
      useMutationTitleLogic: config?.tray?.useMutationTitleLogic
    });
    
    if (config.tray.useMutationTitleLogic && !IS_SECONDARY_WINDOW) {
      const mutationTitle = require("./tools/mutationTitle");
      mutationTitle.init(config);
    }
    
    // NOTE: the unread-count event is handled by trayIconRenderer.js; a second
    // listener here previously caused duplicate IPC traffic and rendering.

    // CRITICAL: `ipc: true` modules need ipcRenderer for IPC communication;
    // trayIconRenderer and mqttStatusMonitor must keep it (see AGENTS.md, #1902).
    // Every entry sets `ipc` itself: a missing own property would be read from
    // Object.prototype, which page script controls. The same goes for
    // `mainOnly`: tools that act once for the whole app or on the main window
    // itself, which a secondary window skips (ADR-032).
    const modules = [
      { name: "zoom", path: "./tools/zoom", mainOnly: false, ipc: false },
      { name: "shortcuts", path: "./tools/shortcuts", mainOnly: false, ipc: false },
      { name: "settings", path: "./tools/settings", mainOnly: false, ipc: true },
      { name: "theme", path: "./tools/theme", mainOnly: false, ipc: true },
      { name: "emulatePlatform", path: "./tools/emulatePlatform", mainOnly: false, ipc: false },
      { name: "webauthnOverride", path: "./tools/webauthnOverride", mainOnly: false, ipc: true },
      { name: "timestampCopyOverride", path: "./tools/timestampCopyOverride", mainOnly: false, ipc: false },
      { name: "trayIconRenderer", path: "./tools/trayIconRenderer", mainOnly: true, ipc: true },
      { name: "mqttStatusMonitor", path: "./tools/mqttStatusMonitor", mainOnly: true, ipc: true },
      { name: "meetingStartDetector", path: "./tools/meetingStartDetector", mainOnly: true, ipc: true },
      { name: "overrideMicConstraints", path: "./tools/overrideMicConstraints", mainOnly: false, ipc: false },
      { name: "disableAutogain", path: "./tools/disableAutogain", mainOnly: false, ipc: false },
      { name: "ignoreSystemMute", path: "./tools/ignoreSystemMute", mainOnly: false, ipc: false },
      { name: "speakingIndicator", path: "./tools/speakingIndicator", mainOnly: false, ipc: true },
      { name: "callParticipants", path: "./tools/callParticipants", mainOnly: false, ipc: true },
      { name: "cameraResolution", path: "./tools/cameraResolution", mainOnly: false, ipc: false },
      { name: "cameraAspectRatio", path: "./tools/cameraAspectRatio", mainOnly: false, ipc: false },
      { name: "navigationButtons", path: "./tools/navigationButtons", mainOnly: false, ipc: false },
      { name: "replyOnDoubleClick", path: "./tools/replyOnDoubleClick", mainOnly: false, ipc: false },
      { name: "framelessTweaks", path: "./tools/frameless", mainOnly: false, ipc: false },
      { name: "integratedTitleBar", path: "./tools/integratedTitleBar", mainOnly: true, ipc: true },
      { name: "customStickers", path: "./tools/customStickers", mainOnly: false, ipc: true },
      { name: "dockIconRenderer", path: "./tools/dockIconRenderer", mainOnly: true, ipc: true },
      { name: "preventDeviceSwitching", path: "./tools/preventDeviceSwitching", mainOnly: false, ipc: false },
      { name: "documentPictureInPicture", path: "./tools/documentPictureInPicture", mainOnly: false, ipc: true },
      { name: "meetingPopout", path: "./tools/meetingPopout", mainOnly: false, ipc: false },
      // Must stay last: it wraps getUserMedia around the other media tools so
      // its retry re-enters their constraint patches.
      { name: "audioDeviceRecovery", path: "./tools/audioDeviceRecovery", mainOnly: false, ipc: false }
    ];

    // An indexed loop over own properties, not for...of or Set.has: page script
    // runs before this event and can patch the shared Array and Set built-ins
    // to swap entries or flags while ipcRenderer is being handed out.
    let successCount = 0;
    let skippedCount = 0;
    for (let i = 0; i < modules.length; i++) {
      const module = modules[i];
      if (IS_SECONDARY_WINDOW && module.mainOnly === true) {
        skippedCount++;
        continue;
      }
      try {
        const moduleInstance = require(module.path);
        if (module.ipc === true) {
          moduleInstance.init(config, ipcRenderer);
        } else {
          moduleInstance.init(config);
        }
        successCount++;
      } catch (err) {
        console.error(`Preload: Failed to load ${module.name}:`, err.message);
      }
    }
    
    console.info(`Preload: ${successCount}/${modules.length - skippedCount} browser modules initialized successfully`);

    try {
      const ActivityManager = require("./notifications/activityManager");
      new ActivityManager(ipcRenderer, config, { forwardIncomingCalls: !IS_SECONDARY_WINDOW }).start();
    } catch (err) {
      console.error("Preload: ActivityManager failed to initialize:", err.message);
    }

    // Listen for config changes from the main process (e.g., when menu toggles are clicked)
    ipcRenderer.on("config-changed", (_event, configChanges) => {
      for (const target of [config, notificationConfig]) {
        if (!target) continue;
        if (configChanges.notifications) {
          const { sound, ...changes } = configChanges.notifications;
          target.notifications = {
            ...target.notifications,
            ...changes,
            sound: { ...target.notifications?.sound, ...sound },
          };
        }
        if (configChanges.tray) {
          target.tray = { ...target.tray, ...configChanges.tray };
        }
      }
    });

  } catch (error) {
    console.error("Preload: Failed to initialize browser modules:", error);
  }
});

// Forward unhandled promise rejections and window errors to main for diagnostics.
// Plain objects without a `.message` (and `undefined` rejections) previously stringified to
// the literals "[object Object]" / "undefined", which discarded all diagnostic content.
function serializeRejectionReason(reason) {
  // The whole body is wrapped in try/catch so a throwing `reason.message`
  // getter (or any other unexpected exception) degrades to a sentinel
  // string instead of propagating to the outer handler and dropping the
  // whole rejection payload.
  try {
    if (reason === undefined) return "<undefined>";
    if (reason === null) return "<null>";
    if (typeof reason === "string") return reason;
    if (typeof reason !== "object") return String(reason);
    if (typeof reason.message === "string" && reason.message.length > 0) return reason.message;
    const seen = new WeakSet();
    return JSON.stringify(reason, (_key, value) => {
      if (typeof value === "object" && value !== null) {
        if (seen.has(value)) return "[Circular]";
        seen.add(value);
      }
      return value;
    }) ?? "[unserializable rejection]";
  } catch {
    return "[unserializable rejection]";
  }
}

try {
  globalThis.addEventListener("unhandledrejection", (event) => {
    try {
      const reason = event?.reason;
      const errorData = {
        message: serializeRejectionReason(reason).substring(0, 1000),
        stack: reason?.stack ? String(reason.stack).substring(0, 5000) : null,
        timestamp: Date.now(),
      };

      ipcRenderer.send("unhandled-rejection", errorData);
    } catch (err) {
      console.debug("Unhandled rejection forwarding failed:", err);
      // Best-effort forwarding, never throw from preload
    }
  });

  globalThis.addEventListener("error", (event) => {
    try {
      const errorData = {
        message: event?.message ? String(event.message).substring(0, 1000) : '',
        filename: event?.filename ? String(event.filename).substring(0, 200) : '',
        lineno: typeof event?.lineno === 'number' ? event.lineno : 0,
        colno: typeof event?.colno === 'number' ? event.colno : 0,
        timestamp: Date.now(),
        errorStack: event?.error?.stack ? String(event.error.stack).substring(0, 5000) : null,
      };
      
      ipcRenderer.send("window-error", errorData);
    } catch (err) {
      console.debug("Window error forwarding failed:", err);
    }
  });
} catch (err) {
  console.debug("Error handler setup failed:", err);
}
