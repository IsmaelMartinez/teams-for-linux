'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');

const electronPath = require.resolve('electron');
const pvmPath = require.resolve('../../app/mainAppWindow/profileViewManager');
const mapPath = require.resolve('../../app/mainAppWindow/senderProfileMap');

// ADR-020 Phase 2 foundation: assert ProfileViewManager actually WIRES the
// SenderProfileMap (root id + root profile at initialize, register on view
// creation, cleanup on self-destroyed webContents / profile removal, clear on
// dispose) and that teardown survives a view whose page destroyed its own
// webContents. The pure map is covered in senderProfileMap.test.js. Electron
// is mocked via the repo's require.cache pattern (see downloadManager.test.js).

let nextWcId;
let createdViews;
let partitionSessions; // partition → { clearCalls, cacheClearCalls }
let ipcHandlers; // channel → ipcMain.handle handler

class FakeWebContents {
  constructor() {
    this.id = nextWcId++;
    const cookieListeners = [];
    const requestFilters = {};
    this.session = {
      clearStorageData: async () => {},
      clearCache: async () => { this.cacheCleared = true; },
      webRequest: {
        filters: requestFilters,
        onBeforeRequest(filter) {
          requestFilters.beforeRequest = filter;
        },
        onHeadersReceived(filter, listener) {
          requestFilters.headersReceived = filter;
          this.headersListener = listener;
        },
      },
      cookies: {
        listeners: cookieListeners,
        on(event, cb) {
          cookieListeners.push({ event, cb });
        },
      },
    };
    this.navigationHistory = { clear: () => { this.historyCleared = true; } };
    this._once = {};
    this._on = {};
    this._destroyed = false;
  }
  loadURL(...args) {
    (this.loads ||= []).push(args);
    return Promise.resolve();
  }
  getURL() {
    return this.url || 'https://teams.cloud.microsoft/';
  }
  async loadFile() {}
  on(event, cb) {
    (this._on[event] ||= []).push(cb);
  }
  emit(event, ...args) {
    for (const cb of this._on[event] || []) cb(...args);
  }
  once(event, cb) {
    (this._once[event] ||= []).push(cb);
  }
  emitOnce(event) {
    if (event === 'destroyed') this._destroyed = true;
    for (const cb of this._once[event] || []) cb();
    this._once[event] = [];
  }
  removeListener() {}
  send() {}
  getTitle() {
    return this.title ?? '';
  }
  focus() {
    this.focusCalls = (this.focusCalls || 0) + 1;
  }
  isDestroyed() {
    return this._destroyed;
  }
  close() {
    this.closed = true;
    // Model Electron: closing a webContents destroys it, so the production
    // 'destroyed' listener runs on the removal path too. Synchronous here —
    // stricter than Electron's async delivery, which catches reentrancy.
    this.emitOnce('destroyed');
  }
}

class FakeWebContentsView {
  constructor() {
    this.webContents = new FakeWebContents();
    createdViews.push(this);
  }
  setBounds(bounds) {
    this.bounds = bounds;
  }
  setBackgroundColor() {}
  setVisible(visible) {
    this.visible = visible;
  }
  // Mirror Electron's observed behaviour when a page destroys its own
  // webContents: the `destroyed` handlers fire and afterwards the view's
  // `webContents` accessor no longer returns a usable object. Any production
  // code that reads `view.webContents.<x>` after this throws, like it would
  // in the real app.
  destroyWebContents() {
    const wc = this.webContents;
    wc.emitOnce('destroyed');
    this.webContents = undefined;
    return wc;
  }
}

function installElectronMock() {
  require.cache[electronPath] = {
    id: electronPath,
    filename: electronPath,
    loaded: true,
    exports: {
      WebContentsView: FakeWebContentsView,
      powerMonitor: { on() {}, removeListener() {} },
      net: {},
      session: {
        fromPartition: (partition) => {
          const entry = (partitionSessions[partition] ||= { clearCalls: 0, cacheClearCalls: 0 });
          return {
            cookies: { get: async () => [] },
            clearStorageData: async () => {
              entry.clearCalls++;
            },
            clearCache: async () => {
              entry.cacheClearCalls++;
            },
          };
        },
      },
      ipcMain: {
        handle(channel, handler) {
          ipcHandlers[channel] = handler;
        },
        on() {},
        removeHandler() {},
        removeListener() {},
      },
    },
  };
}

function fakeWindow() {
  return {
    webContents: new FakeWebContents(),
    listeners: {},
    on(event, cb) {
      (this.listeners[event] ||= []).push(cb);
    },
    emit(event) {
      for (const cb of this.listeners[event] || []) cb();
    },
    once() {},
    removeListener(event, cb) {
      this.listeners[event] = (this.listeners[event] || []).filter((l) => l !== cb);
    },
    focused: true,
    isFocused() {
      return this.focused;
    },
    contentSize: [1200, 800],
    getContentSize() {
      return this.contentSize;
    },
    isDestroyed: () => false,
    contentView: {
      listeners: {},
      on(event, cb) {
        (this.listeners[event] ||= []).push(cb);
      },
      removeListener(event, cb) {
        this.listeners[event] = (this.listeners[event] || []).filter((l) => l !== cb);
      },
      emit(event) {
        for (const cb of this.listeners[event] || []) cb();
      },
      attached: new Set(),
      removed: [],
      addChildView(view) {
        this.attached.add(view);
      },
      removeChildView(view) {
        this.attached.delete(view);
        this.removed.push(view);
      },
    },
  };
}

const LEGACY = { id: 'profile-0', partition: 'persist:teams-4-linux', name: 'My account' };
const PROFILE_A = { id: 'profile-a', partition: 'persist:teams-profile-a', name: 'A' };
const PROFILE_B = { id: 'profile-b', partition: 'persist:teams-profile-b', name: 'B' };

function fakeProfilesManager(profiles) {
  const handlers = {};
  return {
    on(event, handler) {
      (handlers[event] ||= []).push(handler);
    },
    off() {},
    emit(event, ...args) {
      for (const h of handlers[event] || []) h(...args);
    },
    list: () => profiles,
    activeId: profiles[0]?.id ?? null,
    getActive() {
      return profiles.find((p) => p.id === this.activeId) ?? null;
    },
    switch(id, options) {
      this.activeId = id;
      this.emit('switch', profiles.find((p) => p.id === id), options);
    },
    getLegacyProfile: () =>
      profiles.find((p) => p.partition === LEGACY.partition) ?? null,
  };
}

let ProfileViewManager;

beforeEach(() => {
  nextWcId = 100;
  createdViews = [];
  partitionSessions = {};
  ipcHandlers = {};
  installElectronMock();
  delete require.cache[pvmPath];
  delete require.cache[mapPath];
  ProfileViewManager = require(pvmPath);
});

afterEach(() => {
  delete require.cache[pvmPath];
  delete require.cache[mapPath];
  delete require.cache[electronPath];
});

function build(profiles, bindWindowOpenHandler) {
  const win = fakeWindow();
  const pm = fakeProfilesManager(profiles);
  const pvm = new ProfileViewManager(
    win,
    pm,
    { app: { url: 'https://teams.cloud.microsoft' }, platform: {}, storage: {} },
    () => {},
    bindWindowOpenHandler
  );
  pvm.initialize();
  return { win, pm, pvm };
}

describe('ProfileViewManager window-state bounds (#2947)', () => {
  const nextTick = () => new Promise((resolve) => setTimeout(resolve, 10));

  function pillOf(win) {
    return createdViews.find((v) => v !== createdViews[0] && win.contentView.attached.has(v));
  }

  it('re-lays-out profile views and the pill when the contentView bounds change', () => {
    const { win, pm } = build([LEGACY, PROFILE_A]);
    pm.switch(PROFILE_A.id);
    const view = createdViews[0];
    const pill = pillOf(win);
    win.contentSize = [1920, 1080];
    win.contentView.emit('bounds-changed');
    assert.deepStrictEqual(view.bounds, { x: 0, y: 0, width: 1920, height: 1080 });
    assert.deepStrictEqual(pill.bounds, { x: 0, y: 1024, width: 56, height: 56 });
  });

  // X11: the maximize event and any zero-delay tick still see the old size and
  // no `resize` follows; only the contentView's bounds-changed carries the new one.
  it('picks up a content size that only changes after the state event and a tick', async () => {
    const { win, pm } = build([LEGACY, PROFILE_A]);
    pm.switch(PROFILE_A.id);
    const view = createdViews[0];
    win.emit('maximize');
    await nextTick();
    win.contentSize = [1920, 1080];
    win.contentView.emit('bounds-changed');
    assert.deepStrictEqual(view.bounds, { x: 0, y: 0, width: 1920, height: 1080 });
  });

  it('dispose removes the resize and bounds-changed listeners', () => {
    const { win, pm, pvm } = build([LEGACY, PROFILE_A]);
    pm.switch(PROFILE_A.id);
    pvm.dispose();
    assert.strictEqual((win.listeners.resize || []).length, 0);
    assert.strictEqual((win.contentView.listeners['bounds-changed'] || []).length, 0);
  });
});

describe('ProfileViewManager sender attribution wiring', () => {
  it('returns root contents for legacy and active view contents for another profile', () => {
    const { win, pm, pvm } = build([LEGACY, PROFILE_A]);
    assert.strictEqual(pvm.getActiveWebContents(), win.webContents);
    pm.switch(PROFILE_A.id);
    assert.strictEqual(pvm.getActiveWebContents(), createdViews[0].webContents);
  });

  it('fails closed when the selected non-legacy renderer is destroyed', () => {
    const { pm, pvm } = build([LEGACY, PROFILE_A]);
    pm.switch(PROFILE_A.id);
    createdViews[0].destroyWebContents();
    assert.strictEqual(pvm.getActiveWebContents(), null);
  });

  it('returns null when neither selected profile contents nor root is live', () => {
    const { win, pvm } = build([LEGACY]);
    win.webContents._destroyed = true;
    assert.strictEqual(pvm.getActiveWebContents(), null);
  });

  it('resolves the root window to the legacy profile after initialize', () => {
    const { win, pvm } = build([LEGACY, PROFILE_A]);
    assert.strictEqual(pvm.resolveProfileId(win.webContents), 'profile-0');
  });

  it('resolves the root window to null pre-bootstrap, then to Profile 0 when the bootstrap add fires', () => {
    const profiles = [PROFILE_A];
    const { win, pm, pvm } = build(profiles);
    assert.strictEqual(pvm.resolveProfileId(win.webContents), null);
    const viewsBefore = createdViews.length;
    profiles.push(LEGACY);
    pm.emit('add', LEGACY);
    assert.strictEqual(pvm.resolveProfileId(win.webContents), 'profile-0');
    // The legacy profile lives on the root window — no overlay materializes.
    assert.strictEqual(createdViews.length, viewsBefore);
  });

  it('getProfileFor covers the root path: null pre-bootstrap, full record after', () => {
    const profiles = [PROFILE_A];
    const { win, pm, pvm } = build(profiles);
    const event = { sender: { id: win.webContents.id } };
    assert.strictEqual(pvm.getProfileFor(event), null);
    profiles.push(LEGACY);
    pm.emit('add', LEGACY);
    assert.deepStrictEqual(pvm.getProfileFor(event), LEGACY);
  });

  it('root attribution goes quiet again when Profile 0 is removed', () => {
    const profiles = [LEGACY, PROFILE_A];
    const { win, pm, pvm } = build(profiles);
    profiles.splice(profiles.indexOf(LEGACY), 1);
    pm.emit('remove', { removedId: 'profile-0', activeId: 'profile-a' });
    assert.strictEqual(pvm.resolveProfileId(win.webContents), null);
  });

  // Profile 0 lives on the root window, so there is no view to destroy.
  async function removeProfileZero({ duringBlank, activeId = 'profile-a', clear, before } = {}) {
    const profiles = [LEGACY, PROFILE_A];
    const { win, pm, pvm } = build(profiles);
    pm.activeId = activeId;
    const order = [];
    const root = win.webContents;
    root.loadURL = async (url) => {
      order.push(url);
      if (url === 'about:blank') await duringBlank?.(root);
      root.url = url;
    };
    root.session.clearStorageData = async () => {
      order.push('clear root session');
      await clear?.();
    };
    const popup = { webContents: new FakeWebContents() };
    root.emit('did-create-window', popup);
    profiles.splice(profiles.indexOf(LEGACY), 1);
    before?.();
    assert.strictEqual(pvm.isRootBlank(), false);
    pm.emit('remove', { removedId: 'profile-0', activeId });
    assert.strictEqual(pvm.isRootBlank(), true, 'from the start, not only once cleared');
    await new Promise((resolve) => setImmediate(resolve));
    return { order, popup, root, pvm, view: createdViews[0] };
  }

  it('removing Profile 0 ends its page, then clears its storage, and loads nothing behind the active profile', async () => {
    const { order, root } = await removeProfileZero();
    assert.deepStrictEqual(order, ['about:blank', 'clear root session']);
    assert.strictEqual(root.historyCleared, true, 'no way back to its page');
    assert.strictEqual(partitionSessions[LEGACY.partition].clearCalls, 1);
    assert.strictEqual(partitionSessions[LEGACY.partition].cacheClearCalls, 1);
    assert.strictEqual(root.cacheCleared, true);
    assert.strictEqual(partitionSessions[PROFILE_A.partition]?.clearCalls ?? 0, 0);
    assert.strictEqual(partitionSessions[PROFILE_A.partition]?.cacheClearCalls ?? 0, 0);
  });

  it('removing Profile 0 gives the focus its page load took back to the active profile', async () => {
    let before;
    const { view } = await removeProfileZero({
      // Past the synchronous switch to the active profile, which focuses it too.
      duringBlank: async () => { await null; before = createdViews[0].webContents.focusCalls ?? 0; },
    });
    assert.strictEqual(view.webContents.focusCalls, before + 1);
  });

  it('loads Teams in the blank root window once no profile covers it', async () => {
    const teams = 'https://teams.cloud.microsoft';
    const none = await removeProfileZero({ activeId: null });
    assert.deepStrictEqual(none.order, ['about:blank', 'clear root session', teams]);

    createdViews = [];
    const { order, view, pvm } = await removeProfileZero();
    assert.strictEqual(pvm.isRootBlank(), true);
    view.destroyWebContents();
    assert.deepStrictEqual(order, ['about:blank', 'clear root session', teams]);
    assert.strictEqual(pvm.isRootBlank(), false);

    for (const when of ['before', 'clear']) {
      createdViews = [];
      const died = await removeProfileZero({ [when]: () => createdViews[0].destroyWebContents() });
      assert.deepStrictEqual(died.order, ['about:blank', 'clear root session', teams], `view died: ${when}`);
    }
  });

  it('removing Profile 0 clears its storage even if the window dies meanwhile', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const { order } = await removeProfileZero({
      duringBlank: (root) => { root._destroyed = true; throw new Error('destroyed'); },
      clear: () => { throw new Error('nope'); },
    });
    assert.deepStrictEqual(order, ['about:blank', 'clear root session']);
    assert.strictEqual(partitionSessions[LEGACY.partition].clearCalls, 1);
  });

  it('waits before ending the page of Profile 0 again if another navigation interrupted it', async (t) => {
    t.mock.method(console, 'debug', () => {});
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let interrupted = false;
    const { order } = await removeProfileZero({
      duringBlank: () => {
        if (interrupted) return;
        interrupted = true;
        throw Object.assign(new Error('aborted'), { code: 'ERR_ABORTED' });
      },
    });
    assert.deepStrictEqual(order, ['about:blank'], 'a load right away would fail too');
    t.mock.timers.tick(100);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepStrictEqual(order, ['about:blank', 'about:blank', 'clear root session']);
  });

  it('clears the storage of Profile 0 and warns if its page never ends', async (t) => {
    t.mock.method(console, 'debug', () => {});
    const warn = t.mock.method(console, 'warn', () => {});
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { order } = await removeProfileZero({
      duringBlank: () => { throw Object.assign(new Error('failed'), { code: 'ERR_FAILED' }); },
    });
    for (let i = 0; i < 2; i += 1) {
      t.mock.timers.tick(100);
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.deepStrictEqual(order, ['about:blank', 'about:blank', 'about:blank', 'clear root session']);
    assert.strictEqual(warn.mock.callCount(), 1);
  });

  it('does not register Profile 0 again while it is being removed', async (t) => {
    const { session } = require('electron');
    let answer;
    t.mock.method(session, 'fromPartition', () => ({
      cookies: { get: () => new Promise((resolve) => { answer = () => resolve([{ name: 'ESTSAUTH' }]); }) },
      clearStorageData: async () => {},
      clearCache: async () => {},
    }));
    const profiles = [PROFILE_A];
    const { pm, pvm } = build(profiles);
    pm.activeId = PROFILE_A.id;
    pm.bootstrapLegacyProfile = () => { profiles.push(LEGACY); return LEGACY; };

    // Still reading the cookies when the removal comes.
    const reading = pvm.bootstrapProfileZeroIfNeeded();
    profiles.push(LEGACY);
    pm.emit('add', LEGACY);
    profiles.pop();
    pm.emit('remove', { removedId: LEGACY.id, activeId: PROFILE_A.id });
    assert.strictEqual(pvm.isRootBlank(), true);
    answer();
    assert.strictEqual(await reading, null);

    // A Teams page that interrupts the removal.
    answer = null;
    assert.strictEqual(await pvm.bootstrapProfileZeroIfNeeded(), null);
    assert.strictEqual(answer, null, 'the cookies are not even read');
    assert.deepStrictEqual(profiles, [PROFILE_A]);
  });

  it('waits for every storage to be cleared before Teams loads again', async (t) => {
    t.mock.method(console, 'warn', () => {});
    let finish;
    const { order } = await removeProfileZero({
      activeId: null,
      before: () => {
        const { session } = require('electron');
        t.mock.method(session, 'fromPartition', () => ({
          clearStorageData: async () => { throw new Error('nope'); },
          clearCache: async () => {},
        }));
      },
      clear: () => new Promise((resolve) => { finish = resolve; }),
    });
    assert.deepStrictEqual(order, ['about:blank', 'clear root session']);
    finish();
    await new Promise((resolve) => setImmediate(resolve));
    assert.strictEqual(order.at(-1), 'https://teams.cloud.microsoft');
  });

  it('removing Profile 0 closes the popups its page opened', async () => {
    const { popup } = await removeProfileZero();
    assert.strictEqual(popup.webContents.closed, true);
  });

  it('closes a popup of Profile 0 that only opens once its removal has started', async () => {
    const late = { webContents: new FakeWebContents() };
    await removeProfileZero({ duringBlank: (root) => root.emit('did-create-window', late) });
    assert.strictEqual(late.webContents.closed, true);

    // Teams is loaded in the root window again: its popups are welcome.
    createdViews = [];
    const { root, pvm } = await removeProfileZero({ activeId: null });
    assert.strictEqual(pvm.isRootBlank(), false);
    const popup = { webContents: new FakeWebContents() };
    root.emit('did-create-window', popup);
    assert.notStrictEqual(popup.webContents.closed, true);
  });

  it('removing Profile 0 does not let its page refuse to unload', async () => {
    let prevented = false;
    await removeProfileZero({
      duringBlank: (root) => root.emit('will-prevent-unload', { preventDefault: () => { prevented = true; } }),
    });
    assert.strictEqual(prevented, true);
  });

  it('removing another profile leaves the root window and its storage alone', async () => {
    const { win, pm } = build([LEGACY, PROFILE_A]);
    pm.emit('remove', { removedId: 'profile-a', activeId: 'profile-0' });
    await new Promise((resolve) => setImmediate(resolve));
    assert.strictEqual(win.webContents.loads, undefined);
    assert.strictEqual(partitionSessions[LEGACY.partition]?.clearCalls ?? 0, 0);
    assert.strictEqual(partitionSessions[LEGACY.partition]?.cacheClearCalls ?? 0, 0);
    assert.deepStrictEqual(partitionSessions[PROFILE_A.partition], { clearCalls: 1, cacheClearCalls: 1 });
  });

  it('registers materialized profile views and resolves their webContents', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    // Views created at initialize: PROFILE_A's view + the switcher pill.
    const profileView = createdViews[0];
    assert.strictEqual(pvm.resolveProfileId(profileView.webContents), 'profile-a');
  });

  it('does not attribute the switcher pill (or unknown senders) to any profile', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const pillView = createdViews[createdViews.length - 1];
    assert.strictEqual(pvm.resolveProfileId(pillView.webContents), null);
    assert.strictEqual(pvm.resolveProfileId({ id: 9999 }), null);
    assert.strictEqual(pvm.resolveProfileId(null), null);
  });

  it('getProfileFor returns the full record for a profile-view sender', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const profileView = createdViews[0];
    assert.deepStrictEqual(
      pvm.getProfileFor({ sender: { id: profileView.webContents.id } }),
      PROFILE_A
    );
  });

  it('unregisters when the view webContents destroys itself (no profile removal)', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const wc = createdViews[0].destroyWebContents();
    assert.strictEqual(pvm.resolveProfileId(wc), null);
  });

  it('removing a profile whose webContents already died does not throw and still clears its partition storage', () => {
    const { pm, pvm } = build([LEGACY, PROFILE_A]);
    const wc = createdViews[0].destroyWebContents();
    assert.doesNotThrow(() =>
      pm.emit('remove', { removedId: 'profile-a', activeId: 'profile-0' })
    );
    assert.strictEqual(pvm.resolveProfileId(wc), null);
    // ADR-020 remove contract: the partition's storage is cleared via the
    // cached partition string, not via the dead webContents.
    assert.strictEqual(
      partitionSessions['persist:teams-profile-a'].clearCalls,
      1
    );
  });

  // #3183: dispose() runs on every window close, so clearing there signed
  // every secondary profile out on each restart.
  it('dispose keeps profile storage; only removing a profile clears it', () => {
    const { pm, pvm } = build([LEGACY, PROFILE_A, PROFILE_B]);
    pm.emit('remove', { removedId: 'profile-b', activeId: 'profile-0' });
    pvm.dispose();
    assert.strictEqual(partitionSessions['persist:teams-profile-a']?.clearCalls ?? 0, 0);
    assert.strictEqual(partitionSessions['persist:teams-profile-b'].clearCalls, 1);
  });

  it('keeps msal.cache.encryption persistent on each profile view session (#3183)', () => {
    build([LEGACY, PROFILE_A, PROFILE_B]);
    // createdViews also holds the switcher chrome view, which hosts no account.
    const counts = createdViews.map(
      (view) => view.webContents.session.cookies.listeners.filter((l) => l.event === 'changed').length
    );
    assert.strictEqual(counts.filter((n) => n === 1).length, 2, 'one listener per profile view');
    assert.ok(counts.every((n) => n <= 1), 'never wired twice');
  });

  it('dispose after a self-destroyed view does not throw and completes cleanup', () => {
    const { win, pvm } = build([LEGACY, PROFILE_A]);
    createdViews[0].destroyWebContents();
    assert.doesNotThrow(() => pvm.dispose());
    assert.strictEqual(pvm.resolveProfileId(win.webContents), null);
  });

  it('unregisters on profile remove', () => {
    const { pm, pvm } = build([LEGACY, PROFILE_A]);
    const profileView = createdViews[0];
    pm.emit('remove', { removedId: 'profile-a', activeId: 'profile-0' });
    assert.strictEqual(pvm.resolveProfileId(profileView.webContents), null);
  });

  it('installs the window-open policy on each profile view (not on the pill), loading into itself', () => {
    const bound = [];
    build([LEGACY, PROFILE_A, PROFILE_B], (target, loadTarget) =>
      bound.push([target, loadTarget])
    );
    const [viewA, viewB] = createdViews;
    const pillView = createdViews[createdViews.length - 1];
    assert.deepStrictEqual(bound, [
      [viewA.webContents, viewA.webContents],
      [viewB.webContents, viewB.webContents],
    ]);
    assert.ok(!bound.some(([t]) => t === pillView.webContents));
  });

  it('attributes a child window opened by a profile view to that profile, until it is destroyed', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const child = { webContents: new FakeWebContents() };
    createdViews[0].webContents.emit('did-create-window', child);
    assert.strictEqual(pvm.resolveProfileId(child.webContents), 'profile-a');
    child.webContents.emitOnce('destroyed');
    assert.strictEqual(pvm.resolveProfileId(child.webContents), null);
  });

  it('attributes a <webview> guest attached in a profile view to that profile, until it is destroyed', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const guest = new FakeWebContents();
    createdViews[0].webContents.emit('did-attach-webview', {}, guest);
    assert.strictEqual(pvm.resolveProfileId(guest), 'profile-a');
    guest.emitOnce('destroyed');
    assert.strictEqual(pvm.resolveProfileId(guest), null);
  });

  it('attributes grandchildren: a popup of a popup, and a popup of a webview guest', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const child = { webContents: new FakeWebContents() };
    createdViews[0].webContents.emit('did-create-window', child);
    const grandchild = { webContents: new FakeWebContents() };
    child.webContents.emit('did-create-window', grandchild);
    assert.strictEqual(pvm.resolveProfileId(grandchild.webContents), 'profile-a');

    const guest = new FakeWebContents();
    createdViews[0].webContents.emit('did-attach-webview', {}, guest);
    const guestPopup = { webContents: new FakeWebContents() };
    guest.emit('did-create-window', guestPopup);
    assert.strictEqual(pvm.resolveProfileId(guestPopup.webContents), 'profile-a');
  });

  it('installs the window-open policy on descendants with the ORIGINATING view as load target', () => {
    const bound = [];
    build([LEGACY, PROFILE_A], (target, loadTarget) => bound.push([target, loadTarget]));
    const view = createdViews[0];
    const child = { webContents: new FakeWebContents() };
    view.webContents.emit('did-create-window', child);
    const grandchild = { webContents: new FakeWebContents() };
    child.webContents.emit('did-create-window', grandchild);
    assert.deepStrictEqual(bound.slice(1), [
      [child.webContents, view.webContents],
      [grandchild.webContents, view.webContents],
    ]);
  });

  it('locks the Document PiP window instead of giving it the profile policy', () => {
    const { PIP_FRAME_NAME } = require('../../app/mainAppWindow/documentPictureInPicture');
    const bound = [];
    const win = fakeWindow();
    const pvm = new ProfileViewManager(
      win,
      fakeProfilesManager([LEGACY, PROFILE_A]),
      { app: { url: 'https://teams.cloud.microsoft' }, platform: {}, storage: {}, media: { documentPictureInPicture: true } },
      () => {},
      (target) => bound.push(target)
    );
    pvm.initialize();
    const view = createdViews[0];
    const pip = { webContents: new FakeWebContents() };
    pip.webContents.setWindowOpenHandler = (fn) => { pip.openHandler = fn; };
    view.webContents.emit('did-create-window', pip, { url: 'about:blank', frameName: PIP_FRAME_NAME });
    assert.ok(!bound.includes(pip.webContents), 'PiP window must not get the profile policy');
    assert.deepStrictEqual(pip.openHandler({ url: 'https://example.com/' }), { action: 'deny' });
    assert.strictEqual(pip.webContents._on['will-navigate'].length, 1);
    // Still attributed to its profile.
    assert.strictEqual(pvm.resolveProfileId(pip.webContents), 'profile-a');
    // Any other popup keeps the profile policy.
    const other = { webContents: new FakeWebContents() };
    view.webContents.emit('did-create-window', other, { url: 'about:blank', frameName: '' });
    assert.ok(bound.includes(other.webContents));
  });

  it('keeps a meeting pop-out on about:blank, with the profile policy for its links', () => {
    const { MEETING_POPOUT_FRAME_PREFIX } = require('../../app/mainAppWindow/meetingPopout');
    const bound = [];
    const win = fakeWindow();
    const pvm = new ProfileViewManager(
      win,
      fakeProfilesManager([LEGACY, PROFILE_A]),
      { app: { url: 'https://teams.cloud.microsoft' }, platform: {}, storage: {}, media: { meetingPopout: { sharedContent: true } } },
      () => {},
      (target) => bound.push(target)
    );
    pvm.initialize();
    const view = createdViews[0];
    const throttling = [];
    view.webContents.setBackgroundThrottling = (value) => throttling.push(value);
    const popout = { webContents: new FakeWebContents() };
    view.webContents.emit('did-create-window', popout, {
      url: 'about:blank?minWidth=1',
      frameName: `${MEETING_POPOUT_FRAME_PREFIX}x`,
    });
    assert.strictEqual(popout.webContents._on['will-navigate'].length, 1);
    assert.ok(bound.includes(popout.webContents));
    assert.deepStrictEqual(throttling, [false]);

    // The root window's keeps the policy that window gave it.
    const rootPopout = { webContents: new FakeWebContents() };
    win.webContents.emit('did-create-window', rootPopout, {
      url: 'about:blank?minWidth=1',
      frameName: `${MEETING_POPOUT_FRAME_PREFIX}y`,
    });
    assert.ok(!bound.includes(rootPopout.webContents));
    assert.strictEqual(pvm.resolveProfileId(rootPopout.webContents), 'profile-0');
  });

  it('a deep link loaded from a background profile activates that profile', () => {
    let activateFn = null;
    const { pm } = build([LEGACY, PROFILE_A], (_t, _l, activate) => {
      activateFn = activate;
    });
    assert.strictEqual(pm.getActive().id, 'profile-0');
    activateFn();
    assert.strictEqual(pm.getActive().id, 'profile-a');
    // Idempotent once active.
    activateFn();
    assert.strictEqual(pm.getActive().id, 'profile-a');
  });

  it('removing a profile unregisters AND closes its live descendants (not just on dispose)', () => {
    const { pm, pvm } = build([LEGACY, PROFILE_A]);
    const view = createdViews[0];
    const child = { webContents: new FakeWebContents() };
    view.webContents.emit('did-create-window', child);
    const grandchild = { webContents: new FakeWebContents() };
    child.webContents.emit('did-create-window', grandchild);
    pm.emit('remove', { removedId: 'profile-a', activeId: 'profile-0' });
    assert.strictEqual(pvm.resolveProfileId(child.webContents), null);
    assert.strictEqual(pvm.resolveProfileId(grandchild.webContents), null);
    assert.strictEqual(child.webContents.closed, true);
    assert.strictEqual(grandchild.webContents.closed, true);
  });

  it('a view that destroys itself takes its descendants out of attribution too', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const view = createdViews[0];
    const child = { webContents: new FakeWebContents() };
    view.webContents.emit('did-create-window', child);
    view.destroyWebContents();
    assert.strictEqual(pvm.resolveProfileId(child.webContents), null);
    assert.strictEqual(child.webContents.closed, true);
  });

  it("attributes the root window's descendants to Profile 0 — null pre-bootstrap, the id after", () => {
    const profiles = [PROFILE_A];
    const { win, pm, pvm } = build(profiles);
    const popup = { webContents: new FakeWebContents() };
    win.webContents.emit('did-create-window', popup);
    assert.strictEqual(pvm.resolveProfileId(popup.webContents), null);
    profiles.push(LEGACY);
    pm.emit('add', LEGACY);
    assert.strictEqual(pvm.resolveProfileId(popup.webContents), 'profile-0');
    popup.webContents.emitOnce('destroyed');
    assert.strictEqual(pvm.resolveProfileId(popup.webContents), null);
  });

  it('descendant attribution is dropped on dispose', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const child = { webContents: new FakeWebContents() };
    createdViews[0].webContents.emit('did-create-window', child);
    pvm.dispose();
    assert.strictEqual(pvm.resolveProfileId(child.webContents), null);
  });

  it('isPrimaryProfileSurface: true for root and profile views, false for pill, descendants, and dead views', () => {
    const { win, pvm } = build([LEGACY, PROFILE_A]);
    const profileView = createdViews[0];
    const pillView = createdViews[createdViews.length - 1];
    const popup = { webContents: new FakeWebContents() };
    profileView.webContents.emit('did-create-window', popup);

    const eventFor = (wc) => ({ sender: { id: wc.id } });
    assert.strictEqual(pvm.isPrimaryProfileSurface(eventFor(win.webContents)), true);
    assert.strictEqual(pvm.isPrimaryProfileSurface(eventFor(profileView.webContents)), true);
    assert.strictEqual(pvm.isPrimaryProfileSurface(eventFor(pillView.webContents)), false);
    // The popup attributes to the profile but is NOT a primary surface.
    assert.strictEqual(pvm.resolveProfileId(popup.webContents), 'profile-a');
    assert.strictEqual(pvm.isPrimaryProfileSurface(eventFor(popup.webContents)), false);
    assert.strictEqual(pvm.isPrimaryProfileSurface({}), false);
    // A self-destroyed view keeps its #viewMeta (for removal's storage
    // clear) but must NOT stay primary — a stale primary would let its
    // stashed pre-attach update replay into an unremovable bucket.
    const deadWc = profileView.destroyWebContents();
    assert.strictEqual(pvm.isPrimaryProfileSurface(eventFor(deadWc)), false);
  });

  it('onProfileViewGone fires when a view self-destroys, not on profile removal', () => {
    const { pm, pvm } = build([LEGACY, PROFILE_A, PROFILE_B]);
    const gone = [];
    pvm.onProfileViewGone((profileId) => gone.push(profileId));
    createdViews[0].destroyWebContents(); // PROFILE_A's view dies on its own
    assert.deepStrictEqual(gone, ['profile-a']);
    // Removal closes the view's webContents, which DOES fire 'destroyed'
    // (the fake models that) — but the removal path must stay silent here:
    // it is already observable via ProfilesManager's "remove" event.
    pm.emit('remove', { removedId: 'profile-b', activeId: 'profile-0' });
    assert.strictEqual(createdViews[1].webContents.closed, true);
    assert.deepStrictEqual(gone, ['profile-a']);
  });

  it('dispose clears all attribution including the root window', () => {
    const { win, pvm } = build([LEGACY, PROFILE_A]);
    const profileView = createdViews[0];
    const profileWc = profileView.webContents;
    pvm.dispose();
    assert.strictEqual(pvm.resolveProfileId(win.webContents), null);
    assert.strictEqual(pvm.resolveProfileId(profileWc), null);
  });
});

describe('ProfileViewManager per-view load hook (#2979)', () => {
  it('runs the load hook on every did-finish-load of each profile view, never for the pill', () => {
    const loaded = [];
    const pvm = new ProfileViewManager(
      fakeWindow(),
      fakeProfilesManager([LEGACY, PROFILE_A, PROFILE_B]),
      { app: { url: 'https://teams.cloud.microsoft' }, platform: {}, storage: {} },
      () => {},
      () => {},
      (webContents) => loaded.push(webContents)
    );
    pvm.initialize();
    const [viewA, viewB] = createdViews;
    const pillView = createdViews[createdViews.length - 1];

    viewA.webContents.emit('did-finish-load');
    viewB.webContents.emit('did-finish-load');
    // A reload fires did-finish-load again and must re-run the hook, as the
    // root window's own did-finish-load listener does.
    viewA.webContents.emit('did-finish-load');
    pillView.webContents.emit('did-finish-load');

    assert.deepStrictEqual(loaded, [
      viewA.webContents,
      viewB.webContents,
      viewA.webContents,
    ]);
  });

  it('loads the profile URL again instead of the load hook when a view lands on the signed-out page', () => {
    const loaded = [];
    const pvm = new ProfileViewManager(
      fakeWindow(),
      fakeProfilesManager([LEGACY, PROFILE_A]),
      { app: { url: 'https://teams.cloud.microsoft' }, platform: { chromeUserAgent: 'UA' }, storage: {} },
      () => {},
      () => {},
      (webContents) => loaded.push(webContents)
    );
    pvm.initialize();
    const [viewA] = createdViews;

    viewA.webContents.url = 'https://login.microsoftonline.com/common/oauth2/v2.0/logout?x=1';
    viewA.webContents.emit('did-finish-load');

    assert.deepStrictEqual(loaded, []);
    assert.deepStrictEqual(viewA.webContents.loads.at(-1), [
      PROFILE_A.url || 'https://teams.cloud.microsoft',
      { userAgent: 'UA' },
    ]);
  });
});

// GHSA-58j7-22f8-6xqp: a profile URL stored before https was enforced must
// not load with the full preload.
describe('ProfileViewManager ignores stored non-https profile URLs', () => {
  it('loads the Teams URL instead, on first load and on the signed-out reload', () => {
    const stale = { ...PROFILE_A, url: 'http://evil.example/' };
    const custom = { ...PROFILE_B, url: 'https://tenant.example/' };
    const pvm = new ProfileViewManager(
      fakeWindow(),
      fakeProfilesManager([LEGACY, stale, custom]),
      { app: { url: 'https://teams.cloud.microsoft' }, platform: { chromeUserAgent: 'UA' }, storage: {} },
      () => {},
      () => {}
    );
    pvm.initialize();
    const [viewA, viewB] = createdViews;

    assert.strictEqual(viewA.webContents.loads[0][0], 'https://teams.cloud.microsoft');
    assert.strictEqual(viewB.webContents.loads[0][0], 'https://tenant.example/');

    viewA.webContents.url = 'https://login.microsoftonline.com/common/oauth2/v2.0/logout?x=1';
    viewA.webContents.emit('did-finish-load');
    assert.strictEqual(viewA.webContents.loads.at(-1)[0], 'https://teams.cloud.microsoft');
  });
});

// #3057: on Linux a profile view that loads while detached and is attached
// later paints but never receives input. Views are therefore attached at
// creation and a switch only toggles visibility; nothing is detached.
describe('ProfileViewManager keeps profile views attached (#3057)', () => {
  it('attaches every profile view at creation, visible only when active', () => {
    const { win } = build([PROFILE_A, PROFILE_B]);
    const [viewA, viewB] = createdViews;
    assert.ok(win.contentView.attached.has(viewA));
    assert.ok(win.contentView.attached.has(viewB));
    assert.strictEqual(viewA.visible, true);
    assert.strictEqual(viewB.visible, false);
  });

  it('switches by toggling visibility and focusing, never by detaching', () => {
    const { win, pm } = build([LEGACY, PROFILE_A, PROFILE_B]);
    const [viewA, viewB] = createdViews;

    pm.switch('profile-b');
    assert.strictEqual(viewB.visible, true);
    assert.strictEqual(viewA.visible, false);
    assert.ok(viewB.webContents.focusCalls >= 1);

    pm.switch('profile-0');
    assert.strictEqual(viewA.visible, false);
    assert.strictEqual(viewB.visible, false);
    assert.ok(win.webContents.focusCalls >= 1);

    pm.switch('profile-a');
    assert.strictEqual(viewA.visible, true);
    assert.deepStrictEqual(win.contentView.removed, []);
  });

  it('switches without taking focus when asked to, unless the window already has it', () => {
    const { win, pm } = build([LEGACY, PROFILE_A, PROFILE_B]);
    const viewB = createdViews[1];
    const focused = () => (viewB.webContents.focusCalls || 0) + (win.webContents.focusCalls || 0);

    win.focused = false;
    const before = focused();
    pm.switch('profile-b', { focus: false });
    assert.strictEqual(viewB.visible, true);
    pm.switch('profile-0', { focus: false });
    assert.strictEqual(viewB.visible, false);
    assert.strictEqual(focused(), before);

    win.focused = true;
    pm.switch('profile-b', { focus: false });
    assert.strictEqual(focused(), before + 1);
  });

  it('focuses the active view when its page loads, but not a background one', () => {
    build([PROFILE_A, PROFILE_B]);
    const [viewA, viewB] = createdViews;
    const before = viewA.webContents.focusCalls || 0;
    viewA.webContents.emit('did-finish-load');
    viewB.webContents.emit('did-finish-load');
    assert.strictEqual(viewA.webContents.focusCalls, before + 1);
    assert.strictEqual(viewB.webContents.focusCalls || 0, 0);
  });

  // #3064: a window focus-in (e.g. a keyboard layout switch on X11) must not
  // leave keyboard focus on the root webContents (Profile 0).
  it('refocuses the active profile when the window regains focus, unless the switcher is open', () => {
    const { win, pm } = build([LEGACY, PROFILE_A, PROFILE_B]);
    const [, viewB] = createdViews;
    const chrome = createdViews.at(-1);
    pm.switch('profile-b');
    const before = viewB.webContents.focusCalls;

    win.emit('focus');
    assert.strictEqual(viewB.webContents.focusCalls, before + 1);

    ipcHandlers['profile-switcher-set-expanded']({ sender: chrome.webContents }, true);
    win.emit('focus');
    assert.strictEqual(viewB.webContents.focusCalls, before + 1);
  });

  it('refocuses the active view when the switcher closes, only while the window is focused', () => {
    const { win } = build([PROFILE_A, PROFILE_B]);
    const [viewA] = createdViews;
    const chrome = createdViews.at(-1);
    const setExpanded = ipcHandlers['profile-switcher-set-expanded'];
    const event = { sender: chrome.webContents };

    setExpanded(event, true);
    const before = viewA.webContents.focusCalls || 0;
    viewA.webContents.emit('did-finish-load');
    assert.strictEqual(viewA.webContents.focusCalls || 0, before);

    setExpanded(event, false);
    assert.strictEqual(viewA.webContents.focusCalls, before + 1);

    win.focused = false;
    setExpanded(event, true);
    setExpanded(event, false);
    assert.strictEqual(viewA.webContents.focusCalls, before + 1);
  });

  it('detaches a profile view whose page destroyed its own webContents', () => {
    const { win } = build([PROFILE_A, PROFILE_B]);
    const [, viewB] = createdViews;
    viewB.destroyWebContents();
    assert.ok(!win.contentView.attached.has(viewB));
  });

  it('turns off focus-on-navigation so a background profile cannot take focus', () => {
    const source = require('node:fs').readFileSync(pvmPath, 'utf8');
    assert.match(source, /focusOnNavigation:\s*false/);
  });
});

// #3068: Electron only mirrors the root webContents (Profile 0) onto the
// window title, so the active profile view's title has to be pushed instead.
describe('ProfileViewManager switcher unread push (ADR-020 Phase 2)', () => {
  function recordSends(wc) {
    const sent = [];
    wc.send = (channel, payload) => sent.push({ channel, payload });
    return sent;
  }

  it('pushes per-profile unread to the pill on its own channel', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const chrome = createdViews.at(-1);
    const sent = recordSends(chrome.webContents);
    pvm.updateSwitcherUnread({ 'profile-a': 4 });
    assert.deepStrictEqual(sent, [
      {
        channel: 'profile-switcher-unread',
        payload: { unreadByProfileId: { 'profile-a': 4 } },
      },
    ]);
  });

  it('replays the last snapshot alongside the state push on every pill load', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const chrome = createdViews.at(-1);
    pvm.updateSwitcherUnread({ 'profile-a': 2 });
    pvm.updateSwitcherAuthState('profile-a', 'needs-sign-in');
    const sent = recordSends(chrome.webContents);
    chrome.webContents.emit('did-finish-load');
    chrome.webContents.emit('did-finish-load'); // a reload must not lose the dots
    assert.deepStrictEqual(
      sent.map((m) => m.channel),
      [
        'profile-switcher-state',
        'profile-switcher-unread',
        'profile-switcher-auth-state',
        'profile-switcher-state',
        'profile-switcher-unread',
        'profile-switcher-auth-state',
      ]
    );
    assert.deepStrictEqual(sent[4].payload, {
      unreadByProfileId: { 'profile-a': 2 },
    });
    assert.deepStrictEqual(sent[5].payload, {
      authStateByProfileId: { 'profile-a': 'needs-sign-in' },
    });
  });

  it('skips the push once the pill is destroyed', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const chrome = createdViews.at(-1);
    const sent = recordSends(chrome.webContents);
    chrome.webContents._destroyed = true;
    pvm.updateSwitcherUnread({ 'profile-a': 1 });
    assert.deepStrictEqual(sent, []);
  });
});

// Auth recovery (app/mainAppWindow/authRecovery.js) exposes per-surface auth
// state; ProfileViewManager keeps the snapshot and pushes it to the pill on
// its own channel, mirroring the unread push (#3263 follow-up). Only the
// entries that are not 'ok' are kept, so the payload stays minimal.
describe('ProfileViewManager switcher auth-state push (ADR-020)', () => {
  function recordSends(wc) {
    const sent = [];
    wc.send = (channel, payload) => sent.push({ channel, payload });
    return sent;
  }

  it('pushes per-profile auth state to the pill on its own channel', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const chrome = createdViews.at(-1);
    const sent = recordSends(chrome.webContents);
    pvm.updateSwitcherAuthState('profile-a', 'needs-sign-in');
    assert.deepStrictEqual(sent, [
      {
        channel: 'profile-switcher-auth-state',
        payload: { authStateByProfileId: { 'profile-a': 'needs-sign-in' } },
      },
    ]);
  });

  it('clears the entry when the state returns to ok', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const chrome = createdViews.at(-1);
    pvm.updateSwitcherAuthState('profile-a', 'needs-sign-in');
    const sent = recordSends(chrome.webContents);
    pvm.updateSwitcherAuthState('profile-a', 'ok');
    assert.deepStrictEqual(sent, [
      {
        channel: 'profile-switcher-auth-state',
        payload: { authStateByProfileId: {} },
      },
    ]);
  });

  it('prunes the entry when the profile is removed', () => {
    const { pm, pvm } = build([LEGACY, PROFILE_A]);
    const chrome = createdViews.at(-1);
    pvm.updateSwitcherAuthState('profile-a', 'needs-sign-in');
    const sent = recordSends(chrome.webContents);
    pm.emit('remove', { removedId: 'profile-a', activeId: 'profile-0' });
    assert.deepStrictEqual(
      sent.filter((m) => m.channel === 'profile-switcher-auth-state'),
      [
        {
          channel: 'profile-switcher-auth-state',
          payload: { authStateByProfileId: {} },
        },
      ]
    );
  });

  it('skips the push once the pill is destroyed', () => {
    const { pvm } = build([LEGACY, PROFILE_A]);
    const chrome = createdViews.at(-1);
    const sent = recordSends(chrome.webContents);
    chrome.webContents._destroyed = true;
    pvm.updateSwitcherAuthState('profile-a', 'needs-sign-in');
    assert.deepStrictEqual(sent, []);
  });
});

describe('ProfileViewManager profile session request handlers', () => {
  it('redirects custom backgrounds on every profile view session, not the root one', () => {
    const win = fakeWindow();
    new ProfileViewManager(
      win,
      fakeProfilesManager([LEGACY, PROFILE_A, PROFILE_B]),
      { app: { url: 'https://teams.cloud.microsoft' }, platform: {}, storage: {} },
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { isCustomBackgroundEnabled: () => true }
    ).initialize();
    const views = createdViews.filter((v) => v.webContents.session.webRequest.filters.beforeRequest);

    assert.strictEqual(views.length, 2);
    for (const view of views) {
      assert.ok(view.webContents.session.webRequest.filters.headersReceived);
    }
    assert.deepStrictEqual(win.webContents.session.webRequest.filters, {});
  });

  it('extends the CSP of the profile start URL, and of a new one after an update', () => {
    const profile = { ...PROFILE_A, url: 'https://gov.teams.microsoft.us/' };
    const pm = fakeProfilesManager([LEGACY, profile]);
    new ProfileViewManager(
      fakeWindow(),
      pm,
      { app: { url: 'https://teams.cloud.microsoft' }, platform: {}, storage: {} },
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { isCustomBackgroundEnabled: () => true, onHeadersReceivedHandler: () => {} }
    ).initialize();
    const { webRequest } = createdViews[0].webContents.session;
    // An edited response is handed back with its headers, any other as {}.
    const isEdited = (url) => {
      let response;
      webRequest.headersListener({ url, responseHeaders: {} }, (r) => { response = r; });
      return 'responseHeaders' in response;
    };

    assert.strictEqual(isEdited('https://gov.teams.microsoft.us/v2/'), true);
    assert.strictEqual(isEdited('https://custom.example.test/'), false);

    pm.emit('update', { ...profile, url: 'https://custom.example.test/' });
    assert.strictEqual(isEdited('https://custom.example.test/'), true);
    assert.strictEqual(isEdited('https://gov.teams.microsoft.us/v2/'), true);
  });
});

describe('ProfileViewManager window title follows the active profile (#3068)', () => {
  it('sets the title from the active view, ignores background profiles, hands back to Profile 0', () => {
    const titles = [];
    const win = fakeWindow();
    const pm = fakeProfilesManager([LEGACY, PROFILE_A, PROFILE_B]);
    new ProfileViewManager(
      win,
      pm,
      { app: { url: 'https://teams.cloud.microsoft' }, platform: {}, storage: {} },
      () => {},
      () => {},
      () => {},
      (title) => titles.push(title)
    ).initialize();
    const [viewA, viewB] = createdViews;
    viewB.webContents.title = 'Chat | B | Microsoft Teams';
    titles.length = 0;

    pm.switch('profile-b');
    assert.deepStrictEqual(titles, ['Chat | B | Microsoft Teams']);

    viewB.webContents.emit('page-title-updated', {}, '(1) Chat | B | Microsoft Teams');
    // Profile 0 (root) and profile A keep updating in the background.
    win.webContents.emit('page-title-updated', {}, 'Chat | Profile 0 | Microsoft Teams');
    viewA.webContents.emit('page-title-updated', {}, 'Chat | A | Microsoft Teams');
    assert.deepStrictEqual(titles, [
      'Chat | B | Microsoft Teams',
      '(1) Chat | B | Microsoft Teams',
    ]);

    pm.switch('profile-0');
    assert.strictEqual(titles.at(-1), null);
  });

  it('hands the title back when the active view destroys itself, not for a background one', () => {
    const titles = [];
    const pm = fakeProfilesManager([LEGACY, PROFILE_A, PROFILE_B]);
    new ProfileViewManager(
      fakeWindow(),
      pm,
      { app: { url: 'https://teams.cloud.microsoft' }, platform: {}, storage: {} },
      () => {},
      () => {},
      () => {},
      (title) => titles.push(title)
    ).initialize();
    const [viewA, viewB] = createdViews;
    pm.switch('profile-b');
    titles.length = 0;

    viewA.destroyWebContents();
    assert.deepStrictEqual(titles, []);
    viewB.destroyWebContents();
    assert.deepStrictEqual(titles, [null]);
  });
});

// A link the app was launched with belongs to the active profile (ADR-020):
// its view takes the link as its first load instead of the root window, through
// the same ConnectionManager the root window uses, so it waits for the network,
// tolerates the launcher's redirect and retries a real failure.
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('ProfileViewManager launch link', () => {
  const LINK = 'https://teams.cloud.microsoft/l/chat/0/0?users=a@b.com';
  let managers;

  // The real ConnectionManager, with only the connectivity sweep answered.
  const onlineManager = () => {
    const ConnectionManager = require('../../app/connectionManager');
    const manager = new ConnectionManager();
    manager.isOnline = async () => true;
    managers.push(manager);
    return manager;
  };

  // Electron: a view has no URL until it navigates, then reports the page it is
  // on or, after a failed load, the one that failed; reload() repeats that URL.
  const originalGetURL = FakeWebContents.prototype.getURL;
  const originalReload = FakeWebContents.prototype.reload;
  beforeEach(() => {
    managers = [];
    FakeWebContents.prototype.getURL = function getURL() {
      return this.loads?.at(-1)?.[0] ?? '';
    };
    FakeWebContents.prototype.reload = function reload() {
      (this.loads ||= []).push([this.getURL()]);
    };
  });
  afterEach(() => {
    for (const manager of managers) manager.cleanup();
    FakeWebContents.prototype.getURL = originalGetURL;
    FakeWebContents.prototype.reload = originalReload;
  });

  function buildWithLaunch(profiles, activeId, link, profilesList = profiles, ownerId = activeId) {
    const pm = fakeProfilesManager(profilesList);
    pm.activeId = activeId;
    const pvm = new ProfileViewManager(
      fakeWindow(),
      pm,
      { app: { url: 'https://teams.cloud.microsoft' }, platform: { chromeUserAgent: 'UA' }, storage: {} },
      () => {},
      () => {},
      () => {},
      () => {},
      onlineManager
    );
    pvm.setLaunchUrl(link, ownerId);
    pvm.initialize();
    return { pvm, pm };
  }

  it('loads the link in its own profile view even when another profile is active', async () => {
    buildWithLaunch([LEGACY, PROFILE_A, PROFILE_B], 'profile-b', LINK, undefined, 'profile-a');
    await settle();
    const [viewA, viewB] = createdViews;

    assert.strictEqual(viewA.webContents.loads[0][0], LINK);
    assert.strictEqual(viewB.webContents.loads[0][0], 'https://teams.cloud.microsoft');
  });

  it('drops a link whose profile has no view, rather than load it in another', async () => {
    buildWithLaunch([LEGACY, PROFILE_A, PROFILE_B], 'profile-b', LINK, undefined, 'profile-removed');
    await settle();

    const [viewA, viewB] = createdViews;
    for (const view of [viewA, viewB]) {
      assert.strictEqual(view.webContents.loads[0][0], 'https://teams.cloud.microsoft');
    }
  });

  it('loads the link in the active profile view and the profile page in the others', async () => {
    buildWithLaunch([LEGACY, PROFILE_A, PROFILE_B], 'profile-b', LINK);
    await settle();
    const [viewA, viewB] = createdViews;

    assert.strictEqual(viewB.webContents.loads[0][0], LINK);
    assert.strictEqual(viewA.webContents.loads[0][0], 'https://teams.cloud.microsoft');
  });

  it('does not take the link for a background profile when the active one is Profile 0', async () => {
    buildWithLaunch([LEGACY, PROFILE_A], 'profile-0', LINK);
    await settle();

    assert.strictEqual(createdViews[0].webContents.loads[0][0], 'https://teams.cloud.microsoft');
  });

  it('ignores a link that is not https, which a view with the full preload must not load', async () => {
    buildWithLaunch([LEGACY, PROFILE_A], 'profile-a', 'http://evil.example/');
    await settle();

    assert.strictEqual(createdViews[0].webContents.loads[0][0], 'https://teams.cloud.microsoft');
  });

  it('drops a link the active view did not take, so a later profile does not inherit it', async () => {
    const profiles = [LEGACY];
    const { pm } = buildWithLaunch(profiles, 'profile-0', LINK);

    profiles.push(PROFILE_A);
    pm.activeId = 'profile-a';
    pm.emit('add', PROFILE_A);
    await settle();

    assert.strictEqual(createdViews.at(-1).webContents.loads[0][0], 'https://teams.cloud.microsoft');
  });

  describe('failure handling', () => {
    let unhandled;
    let lines;

    beforeEach((t) => {
      unhandled = [];
      const onUnhandled = (reason) => unhandled.push(reason);
      process.on('unhandledRejection', onUnhandled);
      t.after(() => process.off('unhandledRejection', onUnhandled));
      lines = [];
      const sink = (...args) => lines.push(JSON.stringify(args));
      for (const level of ['debug', 'info', 'warn', 'error']) t.mock.method(console, level, sink);
      t.mock.timers.enable({ apis: ['setTimeout'] });
    });

    // Rejects the first `failures` loads with `code`, then lets loads succeed.
    function failFirstLoads(t, code, failures = 1) {
      const original = FakeWebContents.prototype.loadURL;
      let calls = 0;
      FakeWebContents.prototype.loadURL = function loadURL(...args) {
        (this.loads ||= []).push(args);
        calls += 1;
        if (calls > failures) return Promise.resolve();
        const error = new Error(`${code} loading '${args[0]}'`);
        error.code = code;
        return Promise.reject(error);
      };
      t.after(() => {
        FakeWebContents.prototype.loadURL = original;
      });
    }

    it('treats the launcher redirect (ERR_ABORTED) as success: no retry, no unhandled rejection', async (t) => {
      failFirstLoads(t, 'ERR_ABORTED');
      buildWithLaunch([LEGACY, PROFILE_A], 'profile-a', LINK);
      await settle();
      t.mock.timers.tick(60000);
      await settle();

      assert.deepStrictEqual(unhandled, []);
      assert.strictEqual(createdViews[0].webContents.loads.length, 1);
    });

    it('retries a real network failure with the same link once the network is back', async (t) => {
      failFirstLoads(t, 'ERR_INTERNET_DISCONNECTED');
      buildWithLaunch([LEGACY, PROFILE_A], 'profile-a', LINK);
      await settle();
      assert.strictEqual(createdViews[0].webContents.loads.length, 1);

      t.mock.timers.tick(1000); // the manager's debounced refresh
      await settle();

      assert.deepStrictEqual(unhandled, []);
      const { loads } = createdViews[0].webContents;
      assert.strictEqual(loads.length, 2);
      assert.strictEqual(loads[1][0], LINK, 'the retry opens the link, not the profile page');
    });

    it('logs only the error code for a failed launch-link load, never its URL or path', async (t) => {
      failFirstLoads(t, 'ERR_INTERNET_DISCONNECTED');
      buildWithLaunch([LEGACY, PROFILE_A], 'profile-a', 'https://teams.cloud.microsoft/l/meetup-join/19%3ameeting_abc/0?context=x');
      await settle();

      assert.ok(lines.some((line) => line.includes('ERR_INTERNET_DISCONNECTED')), 'the failure is logged');
      for (const line of lines) {
        assert.ok(!line.includes('meetup-join') && !line.includes('meeting_abc'), line);
      }
    });

    it('keeps recovering after a newer link: its failed load is retried by a reload, manager intact', async (t) => {
      const { pvm } = buildWithLaunch([LEGACY, PROFILE_A], 'profile-a', LINK);
      const [viewA] = createdViews;
      await settle();
      assert.strictEqual(viewA.webContents.loads.length, 1, 'the launch link loaded');
      const cleanup = t.mock.method(managers[0], 'cleanup');

      pvm.noteDeepLink(viewA.webContents); // a later external link takes the view
      viewA.webContents.emit('did-fail-load', {}, -106, 'ERR_INTERNET_DISCONNECTED', 'x', true);
      t.mock.timers.tick(1000); // the manager's debounced refresh
      await settle();

      assert.strictEqual(viewA.webContents.loads.length, 2, 'the page is reloaded');
      assert.strictEqual(cleanup.mock.callCount(), 0, 'the manager is not retired');
    });

    describe('a newer link during the connectivity sweep', () => {
      // The sweep is held open so a newer link can arrive while it waits.
      function buildWithSlowSweep() {
        let finishSweep;
        const slowManager = () => {
          const ConnectionManager = require('../../app/connectionManager');
          const manager = new ConnectionManager();
          manager.isOnline = () => new Promise((resolve) => (finishSweep = resolve));
          managers.push(manager);
          return manager;
        };
        const pm = fakeProfilesManager([LEGACY, PROFILE_A, PROFILE_B]);
        pm.activeId = 'profile-a';
        const pvm = new ProfileViewManager(
          fakeWindow(),
          pm,
          { app: { url: 'https://teams.cloud.microsoft' }, platform: { chromeUserAgent: 'UA' }, storage: {} },
          () => {},
          () => {},
          () => {},
          () => {},
          slowManager
        );
        pvm.setLaunchUrl(LINK, 'profile-a');
        pvm.initialize();
        return { pvm, finishSweep: (online = true) => finishSweep(online) };
      }

      it('is not undone by the older launch link, and the manager is stopped', async (t) => {
        const { pvm, finishSweep } = buildWithSlowSweep();
        const [viewA] = createdViews;
        await settle();
        const cleanup = t.mock.method(managers[0], 'cleanup');

        pvm.noteDeepLink(viewA.webContents); // a second-instance link opens here
        finishSweep();
        await settle();

        assert.strictEqual(viewA.webContents.loads, undefined, 'the older link never loads');
        assert.strictEqual(cleanup.mock.callCount(), 1);
      });

      it('still loads the launch link when nothing newer arrived, or only another view got one', async () => {
        const { pvm, finishSweep } = buildWithSlowSweep();
        const [viewA, viewB] = createdViews;
        await settle();

        pvm.noteDeepLink(viewB.webContents);
        finishSweep();
        await settle();

        assert.strictEqual(viewA.webContents.loads[0][0], LINK);
      });
    });

    it('stops retrying when the view is destroyed', async (t) => {
      failFirstLoads(t, 'ERR_INTERNET_DISCONNECTED', 5);
      buildWithLaunch([LEGACY, PROFILE_A], 'profile-a', LINK);
      await settle();

      const [manager] = managers;
      const cleanup = t.mock.method(manager, 'cleanup');
      createdViews[0].webContents.emitOnce('destroyed');
      t.mock.timers.tick(60000);
      await settle();

      assert.strictEqual(cleanup.mock.callCount(), 1, 'the manager is stopped, not left to notice');
      assert.strictEqual(createdViews[0].webContents.loads.length, 1);
    });

    it('does not stack retries: one manager per launch link, none for an ordinary first load', async (t) => {
      failFirstLoads(t, 'ERR_INTERNET_DISCONNECTED', 1);
      buildWithLaunch([LEGACY, PROFILE_A, PROFILE_B], 'profile-a', LINK);
      await settle();

      assert.strictEqual(managers.length, 1);
    });

    it('absorbs a failed ordinary profile first load without logging it or retrying', async (t) => {
      failFirstLoads(t, 'ERR_ABORTED');
      buildWithLaunch([LEGACY, PROFILE_A], 'profile-a', null);
      await settle();
      t.mock.timers.tick(60000);
      await settle();

      assert.deepStrictEqual(unhandled, []);
      assert.strictEqual(createdViews[0].webContents.loads.length, 1);
      for (const line of lines) {
        assert.ok(!line.includes('a@b.com') && !line.includes('/l/chat'), line);
      }
    });
  });
});

describe('ProfileViewManager.getStartUrl', () => {
  const GOV = { ...PROFILE_A, url: 'https://gov.teams.microsoft.us' };

  it('answers the profile\'s own https URL, else the global one, and the global one for the root window', () => {
    const stale = { ...PROFILE_B, url: 'http://evil.example/' };
    // The root window always loads the global URL, whatever Profile 0 stores.
    const legacy = { ...LEGACY, url: 'https://tenant.example/' };
    const { win, pvm } = build([legacy, GOV, stale]);
    const [govView, staleView] = createdViews;

    assert.strictEqual(pvm.getStartUrl(govView.webContents), 'https://gov.teams.microsoft.us');
    assert.strictEqual(pvm.getStartUrl(staleView.webContents), 'https://teams.cloud.microsoft');
    assert.strictEqual(pvm.getStartUrl(win.webContents), 'https://teams.cloud.microsoft');
    assert.strictEqual(pvm.getStartUrl({ id: 99999 }), 'https://teams.cloud.microsoft');
    assert.strictEqual(pvm.getStartUrl(null), 'https://teams.cloud.microsoft');
  });
});

// Per-profile auth recovery: main wires each view in as it is created and
// cleans its session's expired auth cookies (#2296). The first load does not
// wait for that clean, so nothing opens a gap a deep link could fall into.
describe('ProfileViewManager view-created hook (auth recovery)', () => {
  function buildWithHook(profiles, onViewCreated) {
    const pm = fakeProfilesManager(profiles);
    pm.activeId = profiles.at(-1).id;
    const pvm = new ProfileViewManager(
      fakeWindow(),
      pm,
      { app: { url: 'https://teams.cloud.microsoft' }, platform: { chromeUserAgent: 'UA' }, storage: {} },
      () => {},
      () => {},
      () => {},
      () => {},
      undefined, // the default ConnectionManager
      undefined, // no navigation guard
      onViewCreated
    );
    pvm.initialize();
    return { pm, pvm };
  }

  it('is called once per profile view, before its first load, never for the pill', () => {
    const calls = [];
    buildWithHook([LEGACY, PROFILE_A, PROFILE_B], (wc, id) => {
      calls.push([wc, id, wc.loads?.length ?? 0]);
    });
    const [viewA, viewB] = createdViews;
    assert.deepStrictEqual(calls, [
      [viewA.webContents, 'profile-a', 0],
      [viewB.webContents, 'profile-b', 0],
    ]);
  });

  it('does not hold the first load on a pending hook', () => {
    buildWithHook([LEGACY, PROFILE_A], () => new Promise(() => {}));
    const [viewA] = createdViews;
    assert.deepStrictEqual(viewA.webContents.loads, [['https://teams.cloud.microsoft', { userAgent: 'UA' }]]);
  });

  it('defaults to no hook and no connection-manager factory', () => {
    const pvm = new ProfileViewManager(
      fakeWindow(),
      fakeProfilesManager([LEGACY, PROFILE_A]),
      { app: { url: 'https://teams.cloud.microsoft' }, platform: { chromeUserAgent: 'UA' }, storage: {} },
      () => {}
    );
    pvm.initialize();
    assert.strictEqual(createdViews[0].webContents.loads.length, 1);
  });
});
