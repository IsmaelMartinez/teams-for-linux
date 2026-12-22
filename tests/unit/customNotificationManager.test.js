'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');

// ADR-020 Phase 2: clicking a custom in-app toast brings forward the profile
// whose renderer raised it.

const electronPath = require.resolve('electron');
const toastPath = require.resolve('../../app/notificationSystem/NotificationToast');
const managerPath = require.resolve('../../app/notificationSystem');

let handlers;
let toasts;

class FakeToast {
  constructor() {
    this.webContents = { id: toasts.length + 100 };
    this.closed = false;
    toasts.push(this);
  }
  show() {}
  close() {
    this.closed = true;
  }
  getWebContents() {
    return this.webContents;
  }
}

function load() {
  handlers = new Map();
  toasts = [];
  require.cache[electronPath] = {
    id: electronPath,
    filename: electronPath,
    loaded: true,
    exports: { ipcMain: { on: (channel, fn) => handlers.set(channel, fn) } },
  };
  require.cache[toastPath] = {
    id: toastPath,
    filename: toastPath,
    loaded: true,
    exports: FakeToast,
  };
  delete require.cache[managerPath];
  return require(managerPath);
}

describe('CustomNotificationManager toast clicks', () => {
  let originalDebug;
  let originalInfo;
  let actions;
  let manager;
  let win;

  beforeEach((t) => {
    originalDebug = console.debug;
    originalInfo = console.info;
    console.debug = () => {};
    console.info = () => {};
    t.mock.method(console, 'error', (message, error) => { throw error; });

    const CustomNotificationManager = load();
    actions = [];
    win = { isDestroyed: () => false };
    manager = new CustomNotificationManager({}, {
      getWindow: () => win,
      restoreWindow: () => actions.push('restore'),
    });
    manager.initialize();
    handlers.get('notification-show-toast')({ sender: { id: 7 } }, { title: 'Hi' });
  });

  afterEach(() => {
    console.debug = originalDebug;
    console.info = originalInfo;
    delete require.cache[electronPath];
    delete require.cache[toastPath];
    delete require.cache[managerPath];
  });

  it('closes the clicked toast and activates its profile before restoring Teams', () => {
    manager.setProfileActivator((origin) => actions.push(`activate:${origin.id}`));
    handlers.get('notification-show-toast')({ sender: { id: 8 } }, { title: 'Hi again' });
    handlers.get('notification-toast-click')({ sender: toasts[0].webContents });

    assert.strictEqual(toasts[0].closed, true);
    assert.strictEqual(toasts[1].closed, false);
    assert.deepStrictEqual(actions, ['activate:7', 'restore']);
  });

  it('closes the toast and restores Teams with multi-account off', () => {
    handlers.get('notification-toast-click')({ sender: toasts[0].webContents });
    assert.strictEqual(toasts[0].closed, true);
    assert.deepStrictEqual(actions, ['restore']);
  });

  for (const state of ['missing', 'destroyed']) {
    it(`only closes the toast when the main window is ${state}`, () => {
      win = state === 'missing' ? null : { isDestroyed: () => true };
      manager.setProfileActivator(() => actions.push('activate'));
      handlers.get('notification-toast-click')({ sender: toasts[0].webContents });
      assert.strictEqual(toasts[0].closed, true);
      assert.deepStrictEqual(actions, []);
    });
  }

  it('ignores unrelated senders and clicks after the toast closes', () => {
    manager.setProfileActivator(() => actions.push('activate'));
    handlers.get('notification-toast-click')({ sender: { id: 7 } });
    assert.strictEqual(toasts[0].closed, false);
    toasts[0].close();
    handlers.get('notification-toast-click')({ sender: toasts[0].webContents });
    assert.deepStrictEqual(actions, []);
  });
});
