"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");

const {
  ACK_WARNINGS_KEY,
  CONFIG_ERROR_TITLE,
  CONFIG_WARNING_TITLE,
  hashWarning,
  showConfigurationDialogs,
  scheduleConfigurationDialogs,
} = require("../../app/config/dialogs");

function createSettingsStore(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get: (key, fallback) => (data.has(key) ? data.get(key) : fallback),
    set: (key, value) => data.set(key, value),
  };
}

function createFakeDialog(checkboxResults = []) {
  const calls = [];
  let idx = 0;
  return {
    calls,
    showMessageBox: async (...args) => {
      calls.push(args);
      const checkboxChecked = checkboxResults[idx] ?? false;
      idx += 1;
      return { response: 0, checkboxChecked };
    },
  };
}

function createFakeNativeImage() {
  return {
    createFromPath: (imagePath) => ({ imagePath }),
  };
}

function createFakeWindow({ visible = true, destroyed = false } = {}) {
  const emitter = new EventEmitter();
  emitter.isVisible = () => visible;
  emitter.isDestroyed = () => destroyed;
  emitter.setVisible = (next) => {
    visible = next;
  };
  emitter.setDestroyed = (next) => {
    destroyed = next;
  };
  return emitter;
}

describe("configuration dialogs", () => {
  it("attaches error and warning dialogs to the main window with Teams for Linux in their titles", async () => {
    const parentWindow = createFakeWindow({ visible: true });
    const dialog = createFakeDialog([false, true]);
    const settingsStore = createSettingsStore();

    await showConfigurationDialogs({
      config: {
        appPath: "/app",
        error: "SyntaxError: Unexpected token",
        warnings: ["Deprecated option foo", "Deprecated option foo"],
      },
      settingsStore,
      dialog,
      nativeImage: createFakeNativeImage(),
      parentWindow,
    });

    assert.equal(dialog.calls.length, 2);

    const [errorParent, errorOpts] = dialog.calls[0];
    assert.equal(errorParent, parentWindow);
    assert.equal(errorOpts.title, CONFIG_ERROR_TITLE);
    assert.match(errorOpts.title, /Teams for Linux/);
    assert.match(errorOpts.message, /SyntaxError: Unexpected token/);

    const [warningParent, warningOpts] = dialog.calls[1];
    assert.equal(warningParent, parentWindow);
    assert.equal(warningOpts.title, CONFIG_WARNING_TITLE);
    assert.match(warningOpts.title, /Teams for Linux/);
    assert.equal(warningOpts.message, "Deprecated option foo");
    assert.equal(warningOpts.checkboxLabel, "Don't show this again");

    assert.deepEqual(settingsStore.get(ACK_WARNINGS_KEY), [
      hashWarning("Deprecated option foo"),
    ]);
  });

  it("skips previously acknowledged warnings", async () => {
    const parentWindow = createFakeWindow({ visible: true });
    const dialog = createFakeDialog();
    const settingsStore = createSettingsStore({
      [ACK_WARNINGS_KEY]: [hashWarning("Already seen")],
    });

    await showConfigurationDialogs({
      config: {
        appPath: "/app",
        warnings: ["Already seen"],
      },
      settingsStore,
      dialog,
      nativeImage: createFakeNativeImage(),
      parentWindow,
    });

    assert.equal(dialog.calls.length, 0);
  });

  it("falls back to a parentless dialog when the main window is unavailable or destroyed", async () => {
    const destroyedWindow = createFakeWindow({ visible: false, destroyed: true });
    const dialog = createFakeDialog();

    await showConfigurationDialogs({
      config: {
        appPath: "/app",
        warnings: ["Unknown key"],
      },
      settingsStore: createSettingsStore(),
      dialog,
      nativeImage: createFakeNativeImage(),
      parentWindow: destroyedWindow,
    });

    assert.equal(dialog.calls.length, 1);
    assert.equal(dialog.calls[0].length, 1);
    assert.equal(dialog.calls[0][0].title, CONFIG_WARNING_TITLE);
  });

  it("defers dialogs until a hidden main window is first shown", async () => {
    const hiddenWindow = createFakeWindow({ visible: false });
    const dialog = createFakeDialog();

    await scheduleConfigurationDialogs({
      config: {
        appPath: "/app",
        warnings: ["Renamed option"],
      },
      settingsStore: createSettingsStore(),
      dialog,
      nativeImage: createFakeNativeImage(),
      parentWindow: hiddenWindow,
    });

    assert.equal(dialog.calls.length, 0);

    hiddenWindow.setVisible(true);
    hiddenWindow.emit("show");
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(dialog.calls.length, 1);
    assert.equal(dialog.calls[0][0], hiddenWindow);
    assert.equal(dialog.calls[0][1].title, CONFIG_WARNING_TITLE);
  });

  it("shows dialogs immediately when the main window is already visible", async () => {
    const visibleWindow = createFakeWindow({ visible: true });
    const dialog = createFakeDialog();

    await scheduleConfigurationDialogs({
      config: {
        appPath: "/app",
        warnings: ["Renamed option"],
      },
      settingsStore: createSettingsStore(),
      dialog,
      nativeImage: createFakeNativeImage(),
      parentWindow: visibleWindow,
    });

    assert.equal(dialog.calls.length, 1);
    assert.equal(dialog.calls[0][0], visibleWindow);
  });

  it("schedules configuration dialogs after mainAppWindow.onAppReady in app/index.js", () => {
    const source = fs.readFileSync(
      path.join(__dirname, "../../app/index.js"),
      "utf8"
    );
    const onAppReadyIdx = source.indexOf("await mainAppWindow.onAppReady(");
    const dialogsIdx = source.indexOf("scheduleConfigurationDialogs(");
    assert.ok(onAppReadyIdx > -1, "mainAppWindow.onAppReady call not found");
    assert.ok(dialogsIdx > -1, "scheduleConfigurationDialogs call not found");
    assert.ok(
      dialogsIdx > onAppReadyIdx,
      "configuration dialogs must be scheduled after mainAppWindow.onAppReady"
    );
  });
});
