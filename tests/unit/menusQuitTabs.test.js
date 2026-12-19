"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert");

// Quit (Clear Storage) asks the app tabs before deleting anything, through the
// confirmTabsClosed hook that mainAppWindow sets once at startup. A Stay must
// leave that hook in place, or the next Quit (Clear Storage) clears storage
// under a tab that still has unsaved work.
//
// Menus is driven through its prototype on a plain object, so none of its
// windows or menus are built. Electron is a stub whose every property is a
// callable no-op, apart from the dialog, which answers Yes to the clear-storage
// question. The auto-updater is stubbed because electron-updater reads the app
// version when it loads.

const electronPath = require.resolve("electron");
const autoUpdaterPath = require.resolve("../../app/autoUpdater");
const menusPath = require.resolve("../../app/menus");

const anything = {
  get: (target, key) => (key in target ? target[key] : new Proxy(function () {}, anything)),
  apply: () => new Proxy(function () {}, anything),
};

let Menus;

function stub(path, exports) {
  require.cache[path] = { id: path, filename: path, loaded: true, exports };
}

before(() => {
  stub(
    electronPath,
    new Proxy({ dialog: { showMessageBoxSync: () => 0 } }, anything),
  );
  stub(autoUpdaterPath, {});
  delete require.cache[menusPath];
  Menus = require("../../app/menus");
});

after(() => {
  delete require.cache[electronPath];
  delete require.cache[autoUpdaterPath];
  delete require.cache[menusPath];
});

function fakeMenus(confirmTabsClosed) {
  const menus = Object.create(Menus.prototype);
  menus.window = { closed: 0, close() { this.closed += 1; } };
  menus.configGroup = { startupConfig: { window: {} } };
  menus.profilesManager = null;
  menus.allowQuit = false;
  menus.confirmTabsClosed = confirmTabsClosed;
  return menus;
}

describe("Menus quit with app tabs", () => {
  it("asks the tabs again on a second Quit (Clear Storage) after a Stay", async () => {
    let asked = 0;
    const menus = fakeMenus(async () => {
      asked += 1;
      return false; // Stay
    });

    await menus.quit(true);
    await menus.quit(true);

    assert.strictEqual(asked, 2, "the second quit skipped the tab check");
    assert.strictEqual(menus.window.closed, 0, "a Stay must not close the window");
    assert.strictEqual(menus.allowQuit, false);
  });

  it("closes the window once the tabs agree", async () => {
    const menus = fakeMenus(async () => true);

    await menus.quit(false);

    assert.strictEqual(menus.window.closed, 1);
    assert.strictEqual(menus.allowQuit, true);
  });

  it("cancelQuit keeps the tab check for the next quit", () => {
    const hook = async () => true;
    const menus = fakeMenus(hook);
    menus.allowQuit = true;

    menus.cancelQuit();

    assert.strictEqual(menus.allowQuit, false);
    assert.strictEqual(menus.confirmTabsClosed, hook);
  });
});
