"use strict";

const activityHub = require("../tools/activityHub");
const wakeLock = require("../tools/wakeLock");

class ActivityManager {
  // Private and passed to the handlers below as an argument: anything on
  // `this` is reachable from page script (GHSA-58j7-22f8-6xqp).
  #ipcRenderer;
  #forwardIncomingCalls;

  /**
   * @param {object} [options]
   * @param {boolean} [options.forwardIncomingCalls=true] - Only the main window
   *   reports incoming calls (ADR-032): the payload does not always carry a
   *   call id, so the main process could not tell one ring reported by two
   *   windows from two rings. Call state is reported from every window.
   */
  constructor(ipcRenderer, config, { forwardIncomingCalls = true } = {}) {
    this.#ipcRenderer = ipcRenderer;
    this.#forwardIncomingCalls = forwardIncomingCalls;
    this.config = config;
    this.myStatus = -1;
  }

  start() {
    setActivityHandlers(this.#ipcRenderer, this.#forwardIncomingCalls);
    setEventHandlers(this.#ipcRenderer);
    activityHub.start();
    this.watchSystemIdleState();
  }

  watchSystemIdleState() {
    this.#ipcRenderer.invoke("get-system-idle-state").then((state) => {
      let timeOut;
      if (this.config.idleDetection.setAwayOnIdle) {
        timeOut = this.setStatusAwayWhenScreenLocked(state);
      } else {
        timeOut = this.keepStatusAvailableWhenScreenLocked(state);
      }
      setTimeout(() => this.watchSystemIdleState(), timeOut);
    });
  }

  setStatusAwayWhenScreenLocked(state) {
    activityHub.setMachineState(state.system === "active" ? 1 : 2);
    const timeOut =
      (state.system === "active"
        ? this.config.idleDetection.checkInterval.detectIdle
        : this.config.idleDetection.checkInterval.detectActive) * 1000;

    if (state.system === "active" && state.userIdle === 1) {
      activityHub.setUserStatus(1);
    } else if (state.system !== "active" && state.userCurrent === 1) {
      activityHub.setUserStatus(3);
    }
    return timeOut;
  }

  keepStatusAvailableWhenScreenLocked(state) {
    if (state.system === "active" || state.system === "locked") {
      activityHub.setMachineState(1);
      return this.config.idleDetection.checkInterval.detectIdle * 1000;
    }
    activityHub.setMachineState(2);
    return this.config.idleDetection.checkInterval.detectActive * 1000;
  }
}

function setEventHandlers(ipcRenderer) {
  ipcRenderer.on("enable-wakelock", () => wakeLock.enable());
  ipcRenderer.on("disable-wakelock", () => wakeLock.disable());

  ipcRenderer.on('incoming-call-action', (event, action) => {
    const actionWrapper = document.querySelector('[data-testid="calling-actions"],[data-testid="msn-actions"]');
    if (actionWrapper) {
      const buttons = actionWrapper.querySelectorAll("button");
      if (buttons.length > 0) {
        switch (action) {
          case 'ACCEPT_AUDIO':
            if (buttons.length === 3) {
              buttons[1].click();
            }
            break;

          case 'ACCEPT_VIDEO':
            buttons[0].click();
            break;

          case 'DECLINE':
            buttons[buttons.length - 1].click();
            break;

          default:
            break;
        }
      }
    }
  });
}

function setActivityHandlers(ipcRenderer, forwardIncomingCalls) {
  if (forwardIncomingCalls) {
    activityHub.on("incoming-call-created", incomingCallCreatedHandler(ipcRenderer));
    activityHub.on("incoming-call-ended", incomingCallEndedHandler(ipcRenderer));
  }
  activityHub.on("call-connected", callConnectedHandler(ipcRenderer));
  activityHub.on("call-disconnected", callDisconnectedHandler(ipcRenderer));
}

function incomingCallCreatedHandler(ipcRenderer) {
  return async (data) => {
    ipcRenderer.invoke("incoming-call-created", data);
  };
}

function incomingCallEndedHandler(ipcRenderer) {
  return async () => {
    ipcRenderer.invoke("incoming-call-ended");
  };
}

function callConnectedHandler(ipcRenderer) {
  return async () => {
    ipcRenderer.invoke("call-connected");
  };
}

function callDisconnectedHandler(ipcRenderer) {
  return async () => {
    ipcRenderer.invoke("call-disconnected");
  };
}

module.exports = exports = ActivityManager;
