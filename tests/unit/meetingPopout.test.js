'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

// Teams and the page are faked; what they really do is covered by the manual
// checks in app/browser/tools/README.md.
const nativeListener = require('../../app/helpers/nativeListener');
nativeListener.addNativeListener = (target, type, handler) => { target[`on${type}`] = handler; };
const reactHandlerPath = require.resolve('../../app/browser/tools/reactHandler');
let core;
require.cache[reactHandlerPath] = {
  id: reactHandlerPath,
  filename: reactHandlerPath,
  loaded: true,
  exports: { _getTeams2CoreServices: () => core },
};
const activityHub = require('../../app/browser/tools/activityHub');
const tool = require('../../app/browser/tools/meetingPopout');
const main = require('../../app/mainAppWindow/meetingPopout');
const { createProfileWindowOpenHandler } = require('../../app/mainAppWindow/profileWindowOpenPolicy');

const PREFIX = main.MEETING_POPOUT_FRAME_PREFIX;
const WINDOW_ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const config = (options = { meeting: true, sharedContent: true }) => ({
  media: { meetingPopout: options },
  meetingPopoutFramePrefix: PREFIX,
});

/** Teams' settings: the parts the tool uses, with the provider merge Teams does. */
function fakeSettings({ ignoresProviders = false } = {}) {
  const own = {
    calling: { enableContentPopout: false },
    core: { fcmOverlayAllowList: ['pages'] },
  };
  let current = own;
  const provider = {
    providerName: 'LocalStorageProvider',
    getSettings: () => ({ core: { developerSetting: 1 } }),
    notifySettingsChanged(update) {
      // As Teams does during a call.
      if (!update.ignoreClientState || ignoresProviders) return;
      const values = provider.getSettings();
      assert.strictEqual(values.core.developerSetting, 1, "Teams' own overrides stay");
      delete values.core.developerSetting;
      current = {
        calling: { ...own.calling, ...values.calling },
        core: { ...own.core, ...values.core },
      };
    },
  };
  const coreSettings = {
    get: (category) => current[category],
    ruleEngine: { providers: { 0: [{ providerName: 'HostProvider' }], 4: [provider] } },
  };
  return { coreSettings, provider, current: () => current, own };
}

function fakeCore(options) {
  const settings = fakeSettings(options);
  const windows = {
    main: {
      activeEntities: { mainEntity: { type: 'calls', id: 'call-1' } },
      windowHistory: [
        { activeEntities: { mainEntity: { type: 'channels', id: 'c' } } },
        { activeEntities: { mainEntity: { type: 'prejoin-meeting', id: 'm' } } },
      ],
    },
  };
  const commands = [];
  return {
    settings,
    windows,
    commands,
    entityCommanding: {
      call: {
        callById: async (id, { stateTransition }) => {
          commands.push([id, stateTransition]);
          if (stateTransition === 'flush') windows.main.activeEntities = { mainEntity: { type: 'calls', id } };
        },
      },
    },
    core: {
      coreSettings: settings.coreSettings,
      activeWindowsService: {
        getActiveWindow: (name) => windows[name],
        setActiveWindow: (name, value) => { windows[name] = value; },
      },
    },
  };
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.dataset = {};
    this.siblings = null;
  }
  checkVisibility() { return true; }
  closest() { return null; }
  cloneNode() { return new FakeElement('clone'); }
  querySelectorAll() { return []; }
  getAttributeNames() { return []; }
  setAttribute() {}
  get ownerDocument() {
    return { createTreeWalker: () => ({ nextNode: () => false }) };
  }
  get nextElementSibling() { return this.siblings?.[this.siblings.indexOf(this) + 1] ?? null; }
  before(element) {
    element.siblings = this.siblings;
    this.siblings.splice(this.siblings.indexOf(this), 0, element);
  }
  remove() {
    this.siblings.splice(this.siblings.indexOf(this), 1);
    this.siblings = null;
  }
}
globalThis.NodeFilter ??= { SHOW_TEXT: 4 };

let teams;

/** A document with a meeting toolbar of the given buttons. */
function fakeDocument(ids) {
  const toolbar = [];
  const fill = (next) => {
    toolbar.length = 0;
    for (const id of next) {
      const element = new FakeElement(id);
      // React's link from an element to its component and that one's parents.
      element.__reactFiber$x = {
        return: { memoizedProps: { value: { get entityCommanding() { return teams.entityCommanding; } } } },
      };
      element.siblings = toolbar;
      toolbar.push(element);
    }
  };
  fill(ids);
  return {
    toolbar,
    fill,
    querySelector: (selector) =>
      toolbar.find(({ id }) => (selector === '[data-tfl-meeting-popout]' ? id === 'clone' : selector === `#${id}`)) ?? null,
  };
}

class FakePopup extends EventTarget {
  closed = false;
  document = fakeDocument(['hangup-button']);
  close() {
    if (this.closed) return;
    this.closed = true;
    this.dispatchEvent(new Event('pagehide'));
  }
}

const TOOLBAR = ['chat-button', 'popout-content-button', 'callingButtons-showMoreBtn', 'hangup-button'];

class FakeWindow extends EventTarget {
  opened = [];
  notified = [];
  constructor() {
    super();
    const { notified } = this;
    this.Notification = class { constructor(title) { notified.push(title); } };
  }
  timers = new Set();
  document = fakeDocument(TOOLBAR);
  documentPictureInPicture = { requestWindow: async () => 'call monitor' };
  // Waiting costs no real time.
  setTimeout(callback) { setImmediate(callback); }
  setInterval(callback) { this.timers.add(callback); return callback; }
  clearInterval(callback) { this.timers.delete(callback); }
  open = (url, name) => {
    const popup = new FakePopup();
    this.opened.push({ url, name, popup });
    return popup;
  };
  tick() { for (const callback of this.timers) callback(); }
  get button() { return this.document.querySelector('[data-tfl-meeting-popout]'); }
  order() { return this.document.toolbar.map(({ id }) => id); }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('meetingPopout', () => {
  let win;
  let warnings;
  const saved = {};

  beforeEach(() => {
    win = new FakeWindow();
    teams = fakeCore();
    core = teams.core;
    // Teams opens its window when told to show the call in a new one.
    const { callById } = teams.entityCommanding.call;
    teams.entityCommanding.call.callById = async (id, command) => {
      await callById(id, command);
      if (command.stateTransition === 'new') win.open('about:blank?minHeight=1', WINDOW_ID);
    };
    warnings = [];
    saved.warn = console.warn;
    saved.info = console.info;
    console.warn = (...args) => warnings.push(args.join(' '));
    console.info = () => {};
  });

  afterEach(() => {
    console.warn = saved.warn;
    console.info = saved.info;
  });

  const start = async (options) => {
    await tool.init(config(options), win);
    win.tick();
  };
  const popOut = async () => {
    win.button.onclick({ stopPropagation() {} });
    await settle();
  };
  const assertOff = (reason) => {
    assert.strictEqual(warnings.length, 1, warnings.join('\n'));
    assert.match(warnings[0], /^\[MEETING_POPOUT\] Switched off until Teams is reloaded: /);
    assert.match(warnings[0], reason);
    assert.strictEqual(win.button, null, 'no button');
    assert.deepStrictEqual(teams.settings.current().core, teams.settings.own.core, "Teams' own settings");
    assert.deepStrictEqual(teams.settings.current().calling, teams.settings.own.calling);
  };

  it('touches nothing when off, as it is by default', () => {
    const { open } = win;
    const { getSettings } = teams.settings.provider;
    assert.deepStrictEqual(require('../../app/config/options').media.default.meetingPopout, {
      meeting: false,
      sharedContent: false,
    });
    assert.strictEqual(tool.init(config({ meeting: false, sharedContent: false }), win), null);
    assert.strictEqual(tool.init({}, win), null);
    assert.strictEqual(win.open, open);
    assert.strictEqual(teams.settings.provider.getSettings, getSettings);
  });

  it("switches on Teams' content button and adds its own left of it", async () => {
    await start();
    assert.strictEqual(teams.settings.current().calling.enableContentPopout, true);
    assert.deepStrictEqual(teams.settings.current().core.fcmOverlayAllowList, ['pages', 'stagecontent']);
    assert.deepStrictEqual(win.order(), ['chat-button', 'clone', ...TOOLBAR.slice(1)]);
    win.document.fill(TOOLBAR.filter((id) => id !== 'popout-content-button'));
    win.tick();
    assert.deepStrictEqual(win.order(), ['chat-button', 'clone', ...TOOLBAR.slice(2)]);
    win.document.fill(['chat-button']);
    win.tick();
    assert.strictEqual(win.button, null, 'no button outside a call');
  });

  it('switches on only the part that is wanted', async () => {
    await start({ meeting: false, sharedContent: true });
    assert.strictEqual(win.button, null);
    assert.strictEqual(teams.settings.current().calling.enableContentPopout, true);

    win = new FakeWindow();
    teams = fakeCore();
    core = teams.core;
    await start({ meeting: true, sharedContent: false });
    assert.ok(win.button);
    assert.deepStrictEqual(teams.settings.current(), teams.settings.own);
  });

  it('pops the meeting out and returns the main window to the view before', async () => {
    await start();
    await popOut();
    assert.deepStrictEqual(teams.commands, [['call-1', 'new']]);
    assert.strictEqual(win.opened[0].name, PREFIX + WINDOW_ID);
    assert.strictEqual(teams.windows.main.activeEntities.mainEntity.type, 'channels');
    assert.deepStrictEqual(teams.settings.current().core.fcmOverlayAllowList, ['pages', 'stagecontent']);
    await assert.rejects(win.documentPictureInPicture.requestWindow(), { name: 'NotAllowedError' });
    assert.deepStrictEqual(warnings, []);
  });

  it('returns the meeting when its window is closed, but not after leaving it', async () => {
    await start();
    await popOut();
    win.tick();
    win.opened[0].popup.close();
    await settle();
    assert.deepStrictEqual(teams.commands.at(-1), ['call-1', 'flush']);
    assert.strictEqual(await win.documentPictureInPicture.requestWindow(), 'call monitor');

    win.tick();
    await popOut();
    win.opened[1].popup.document.fill([]);
    win.tick();
    win.opened[1].popup.close();
    await settle();
    assert.deepStrictEqual(teams.commands.at(-1), ['call-1', 'new']);
  });

  describe('after its window is closed', () => {
    const returns = () => teams.commands.filter(([, transition]) => transition === 'flush').length;
    // Teams runs the command but the main window does not show the call.
    const closeWithoutReturn = async () => {
      await start();
      await popOut();
      win.tick();
      win.document.fill(['chat-button']);
      win.opened[0].popup.close();
    };

    it('tries again when the meeting does not return', async () => {
      await closeWithoutReturn();
      const { callById } = teams.entityCommanding.call;
      teams.entityCommanding.call.callById = async (...args) => {
        await callById(...args);
        if (returns() === 2) win.document.fill(TOOLBAR);
      };
      await settle();
      assert.strictEqual(returns(), 2);
      assert.deepStrictEqual(win.notified, []);
      assert.deepStrictEqual(warnings, []);
    });

    it('tells the user when it never returns', async () => {
      await closeWithoutReturn();
      await settle();
      assert.strictEqual(returns(), 3);
      assert.deepStrictEqual(win.notified, ['Your meeting is not shown']);
      assert.match(warnings[0], /did not return/);
    });

    it('stays quiet when the call has just ended', async () => {
      await closeWithoutReturn();
      activityHub.emit('call-disconnected');
      await settle();
      assert.strictEqual(returns(), 0);
      assert.deepStrictEqual(win.notified, []);

      win = new FakeWindow();
      teams = fakeCore();
      core = teams.core;
      const { callById } = teams.entityCommanding.call;
      teams.entityCommanding.call.callById = async (...args) => {
        await callById(...args);
        if (args[1].stateTransition === 'new') win.open('about:blank', WINDOW_ID);
      };
      await start();
      await popOut();
      activityHub.emit('call-disconnected');
      win.opened[0].popup.close();
      await settle();
      assert.strictEqual(returns(), 0);
    });
  });

  it('keeps the meeting in the main window when the new one is closed at once', async () => {
    await start();
    const { callById } = teams.entityCommanding.call;
    teams.entityCommanding.call.callById = async (...args) => {
      await callById(...args);
      if (args[1].stateTransition === 'new') win.opened[0].popup.close();
    };
    await popOut();
    win.tick();
    assert.strictEqual(teams.windows.main.activeEntities.mainEntity.type, 'calls');
    assert.deepStrictEqual(teams.commands.map(([, transition]) => transition), ['new', 'flush']);
    assert.deepStrictEqual(win.notified, []);
    assert.deepStrictEqual(warnings, []);
    assert.ok(win.button, 'can be popped out again');
  });

  it('checks only the parts the enabled option needs', async () => {
    delete core.activeWindowsService;
    await start({ meeting: false, sharedContent: true });
    assert.deepStrictEqual(warnings, []);
    assert.strictEqual(teams.settings.current().calling.enableContentPopout, true);

    win = new FakeWindow();
    teams = fakeCore();
    core = teams.core;
    delete teams.settings.own.calling.enableContentPopout;
    await start({ meeting: true, sharedContent: false });
    assert.deepStrictEqual(warnings, []);
    assert.ok(win.button);
  });

  it('waits for the parts Teams adds late', async () => {
    const { get } = core.coreSettings;
    let calls = 0;
    core.coreSettings.get = (category) => (++calls > 6 ? get(category) : undefined);
    await start();
    assert.ok(win.button);
    assert.deepStrictEqual(warnings, []);
  });

  it('stays on but does nothing when there is no view to return the main window to', async () => {
    await start();
    teams.windows.main.windowHistory = [];
    await popOut();
    assert.deepStrictEqual(teams.commands, []);
    assert.match(warnings[0], /Not popping out/);
    assert.ok(win.button);
    assert.strictEqual(teams.settings.current().calling.enableContentPopout, true);
  });

  it('leaves other windows alone', async () => {
    await start();
    win.open('https://example.com', WINDOW_ID);
    win.open('about:blank', 'auth');
    assert.deepStrictEqual(win.opened.map(({ name }) => name), [WINDOW_ID, 'auth']);
  });

  describe('switches itself off', () => {
    const changes = {
      'coreSettings LocalStorageProvider': () => { teams.settings.provider.providerName = 'renamed'; },
      'calling.enableContentPopout': () => { delete teams.settings.own.calling.enableContentPopout; },
      'core.fcmOverlayAllowList': () => { teams.settings.own.core.fcmOverlayAllowList = 'pages'; },
      'activeWindowsService.getActiveWindow': () => { delete core.activeWindowsService.getActiveWindow; },
      'activeWindowsService.setActiveWindow': () => { delete core.activeWindowsService.setActiveWindow; },
    };
    for (const [name, change] of Object.entries(changes)) {
      it(`when ${name} is gone, naming it`, async () => {
        const { open } = win;
        change();
        await start();
        assertOff(new RegExp(`Teams no longer has: ${name.replaceAll('.', '\\.')}$`));
        assert.strictEqual(win.open, open);
      });
    }

    it('when the call commands are gone, before showing a button', async () => {
      delete teams.entityCommanding.call.callById;
      await start();
      assertOff(/Teams no longer has: entityCommanding\.call\.callById$/);
    });

    it('when Teams never starts', async () => {
      core = null;
      await start();
      assertOff(/did not start/);
    });

    it('when Teams ignores the settings', async () => {
      teams = fakeCore({ ignoresProviders: true });
      core = teams.core;
      await start();
      assertOff(/ignores the settings/);
    });

    it('when no window opens, leaving the meeting where it is', async () => {
      await start();
      teams.entityCommanding.call.callById = async () => {};
      await popOut();
      assertOff(/opened no window/);
      assert.strictEqual(teams.windows.main.activeEntities.mainEntity.type, 'calls');
      win.tick();
      assert.strictEqual(win.button, null, 'stays off');
    });

    it("when the command fails, without logging the text of Teams' error", async () => {
      for (const callById of [
        () => { throw new TypeError('19:thread-id'); },
        async () => { throw new TypeError('19:thread-id'); },
      ]) {
        win = new FakeWindow();
        teams = fakeCore();
        core = teams.core;
        warnings.length = 0;
        await start();
        teams.entityCommanding.call.callById = callById;
        await popOut();
        assertOff(/: TypeError$/);
      }
    });

    it('when the command never settles', async () => {
      await start();
      teams.entityCommanding.call.callById = () => new Promise(() => {});
      await popOut();
      assertOff(/opened no window/);
    });

    it('but keeps the window when the meeting neither appears in it nor returns', async () => {
      await start();
      const { open } = win;
      win.open = (...args) => {
        const popup = open(...args);
        popup.document.fill([]);
        win.document.fill([]);
        return popup;
      };
      await popOut();
      assertOff(/did not appear/);
      assert.strictEqual(win.opened[0].popup.closed, false);
    });

    it('when the meeting does not appear in the window, bringing it back', async () => {
      await start();
      const { open } = win;
      win.open = (...args) => {
        const popup = open(...args);
        popup.document.fill([]);
        return popup;
      };
      await popOut();
      assertOff(/did not appear/);
      assert.strictEqual(win.opened[0].popup.closed, true);
      assert.deepStrictEqual(teams.commands.at(-1), ['call-1', 'flush']);
      win.tick();
      win.tick();
      assert.strictEqual(win.button, null, 'stays off');
      assert.strictEqual(win.timers.size, 0);
    });

    it('when the toolbar throws', async () => {
      await start();
      win.document.querySelector = (selector) => {
        if (selector === '#callingButtons-showMoreBtn') throw new RangeError();
        return selector === '#hangup-button' ? {} : null;
      };
      win.tick();
      win.tick();
      assert.match(warnings[0], /RangeError/);
      assert.strictEqual(win.timers.size, 0);
    });
  });

  it('only leaves its button out, with a warning, when "More" is gone', async () => {
    win.document.fill(['popout-content-button', 'hangup-button']);
    await start();
    assert.deepStrictEqual(warnings, [], 'not while the toolbar is being drawn');
    for (let i = 0; i < 30; i++) win.tick();
    assert.strictEqual(win.button, null);
    assert.strictEqual(warnings.length, 1);
    assert.match(warnings[0], /"More" not found/);
    assert.strictEqual(teams.settings.current().calling.enableContentPopout, true);
  });
});

describe('meeting pop-out windows (main process)', () => {
  const details = { url: 'about:blank?minHeight=1', frameName: PREFIX + WINDOW_ID };

  it('recognises only its own windows, and only while enabled', () => {
    assert.strictEqual(main.isMeetingPopoutRequest(details, config()), true);
    assert.strictEqual(main.isMeetingPopoutRequest({ ...details, url: 'about:blank' }, config({ meeting: true })), true);
    assert.strictEqual(main.isMeetingPopoutRequest(details, config({ meeting: false, sharedContent: false })), false);
    assert.strictEqual(main.isMeetingPopoutRequest(details, {}), false);
    assert.strictEqual(main.isMeetingPopoutRequest({ ...details, frameName: WINDOW_ID }, config()), false);
    assert.strictEqual(main.isMeetingPopoutRequest({ ...details, url: 'https://example.com' }, config()), false);
    assert.strictEqual(main.isMeetingPopoutRequest({ ...details, url: 'about:blankx' }, config()), false);
    assert.strictEqual(main.isMeetingPopoutRequest(undefined, config()), false);
  });

  it('opens them with the pinned preferences (ADR 035, rule 8)', () => {
    const { action, overrideBrowserWindowOptions } = main.meetingPopoutResponse('icon');
    assert.strictEqual(action, 'allow');
    assert.strictEqual(overrideBrowserWindowOptions.icon, 'icon');
    assert.deepStrictEqual(overrideBrowserWindowOptions.webPreferences, {
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    });
    assert.ok(!('icon' in main.meetingPopoutResponse().overrideBrowserWindowOptions));
  });

  it('is allowed in profile views too', () => {
    const handler = createProfileWindowOpenHandler({ config: config(), loadInView: () => {} });
    assert.deepStrictEqual(handler(details), main.meetingPopoutResponse());
  });

  it('keeps them on about:blank, and the opener awake while any is open', () => {
    const throttling = [];
    const opener = Object.assign(new EventEmitter(), {
      setBackgroundThrottling: (value) => throttling.push(value),
      isDestroyed: () => false,
    });
    const [first, second] = [new EventEmitter(), new EventEmitter()];
    assert.strictEqual(main.isMeetingPopout(first), false);
    main.setUpMeetingPopout(first, opener);
    assert.strictEqual(main.isMeetingPopout(first), true);
    main.setUpMeetingPopout(second, opener);
    let prevented = false;
    first.emit('will-navigate', { preventDefault: () => { prevented = true; } });
    assert.strictEqual(prevented, true);
    const closed = [];
    first.close = () => closed.push('first');
    second.close = () => closed.push('second');
    first.emit('destroyed');
    assert.deepStrictEqual(throttling, [false]);
    opener.emit('did-navigate');
    assert.deepStrictEqual(closed, ['second'], 'a reload of Teams closes those still open');
    second.emit('destroyed');
    assert.deepStrictEqual(throttling, [false, true]);
  });
});
