"use strict";

const os = require("node:os");
const zoom = require("./zoom");

let _Shortcuts_config = new WeakMap();
let _Shortcuts_initialized = new WeakMap();
class Shortcuts {
  constructor() {
    _Shortcuts_initialized.set(this, false);
  }
  init(config) {
    if (this.initialized) {
      return;
    }
    _Shortcuts_config.set(this, config);
    _Shortcuts_initialized.set(this, true);
    initInternal();
  }

  get config() {
    return _Shortcuts_config.get(this);
  }

  get initialized() {
    return _Shortcuts_initialized.get(this);
  }
}

const isMac = os.platform() === "darwin";

const KEY_MAPS = {
  "CTRL_+": () => zoom.increaseZoomLevel(),
  "CTRL_=": () => zoom.increaseZoomLevel(),
  "CTRL_-": () => zoom.decreaseZoomLevel(),
  CTRL__: () => zoom.decreaseZoomLevel(),
  CTRL_0: () => zoom.resetZoomLevel(),
  // Alt (Option) Left / Right is used to jump words in Mac, so diabling the history navigation for Mac here
  ...(isMac
    ? {}
    : {
        ALT_ArrowLeft: () => globalThis.history.back(),
        ALT_ArrowRight: () => globalThis.history.forward(),
      }),
};

function initInternal() {
  whenWindowReady(addEventListeners);
}

const MAX_READY_RETRIES = 30;

function whenWindowReady(callback, attempt = 0) {
  if (globalThis.window) {
    callback();
  } else if (attempt >= MAX_READY_RETRIES) {
    console.warn('[SHORTCUTS] Window not available after', MAX_READY_RETRIES, 'attempts, giving up');
  } else {
    setTimeout(() => whenWindowReady(callback, attempt + 1), 1000);
  }
}

function addEventListeners() {
  globalThis.addEventListener("keydown", keyDownEventHandler, false);
  globalThis.addEventListener("wheel", wheelEventHandler, { passive: false });
  whenIframeReady((iframe) => {
    iframe.contentDocument.addEventListener(
      "keydown",
      keyDownEventHandler,
      false,
    );
    iframe.contentDocument.addEventListener("wheel", wheelEventHandler, {
      passive: false,
    });
  });
}

function whenIframeReady(callback, attempt = 0) {
  const iframe = globalThis.document.getElementsByTagName("iframe")[0];
  // `iframe.contentDocument` is null while the embedded document is still
  // loading, and for cross-origin iframes (Teams uses these for Loop,
  // meetings, and other embedded surfaces). Wait for a same-origin document
  // to appear before invoking the callback; cross-origin iframes simply
  // exhaust the retry budget and bail at debug level. Access is wrapped in
  // try/catch because older browser versions throw a `SecurityError` on
  // cross-origin access rather than returning null.
  let contentDocument = null;
  if (iframe) {
    try {
      contentDocument = iframe.contentDocument;
    } catch {
      contentDocument = null;
    }
  }
  if (iframe && contentDocument) {
    callback(iframe);
  } else if (attempt >= MAX_READY_RETRIES) {
    console.debug('[SHORTCUTS] Iframe not available after', MAX_READY_RETRIES, 'attempts, giving up');
  } else {
    setTimeout(() => whenIframeReady(callback, attempt + 1), 1000);
  }
}

function keyDownEventHandler(event) {
  const keyName = event.key;
  if (keyName === "Control" || keyName === "Alt") {
    return;
  }

  fireEvent(event, keyName);
}

function wheelEventHandler(event) {
  if (event.ctrlKey) {
    event.preventDefault();
    if (event.deltaY > 0) {
      zoom.decreaseZoomLevel();
    } else if (event.deltaY < 0) {
      zoom.increaseZoomLevel();
    }
  }
}

function getKeyName(event, keyName) {
  return `${event.ctrlKey ? "CTRL_" : ""}${event.altKey ? "ALT_" : ""}${keyName}`;
}

function fireEvent(event, keyName) {
  const handler = KEY_MAPS[getKeyName(event, keyName)];
  if (typeof handler === "function") {
    event.preventDefault();
    handler();
  }
}

module.exports = new Shortcuts();
