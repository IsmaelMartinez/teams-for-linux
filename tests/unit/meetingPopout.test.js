'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

// Teams and the page are faked; what they really do is covered by the manual
// checks in app/browser/tools/README.md.
const reactHandlerPath = require.resolve('../../app/browser/tools/reactHandler');
let core;
require.cache[reactHandlerPath] = {
  id: reactHandlerPath,
  filename: reactHandlerPath,
  loaded: true,
  exports: { _getTeams2CoreServices: () => core },
};
const tool = require('../../app/browser/tools/meetingPopout');
const main = require('../../app/mainAppWindow/meetingPopout');
const { createProfileWindowOpenHandler } = require('../../app/mainAppWindow/profileWindowOpenPolicy');

const PREFIX = main.MEETING_POPOUT_FRAME_PREFIX;
const WINDOW_ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const config = (sharedContent = true) => ({
  media: { meetingPopout: { sharedContent } },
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

describe('meetingPopout', () => {
  let win;
  let settings;
  let warnings;
  const saved = {};

  const useTeams = (options) => {
    settings = fakeSettings(options);
    core = { coreSettings: settings.coreSettings };
  };

  beforeEach(() => {
    win = {
      opened: [],
      // Waiting costs no real time.
      setTimeout: (callback) => setImmediate(callback),
      open(url, name) { this.opened.push(name); },
    };
    useTeams();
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

  it('touches nothing when off, as it is by default', () => {
    const { open } = win;
    const { getSettings } = settings.provider;
    assert.deepStrictEqual(require('../../app/config/options').media.default.meetingPopout, { sharedContent: false });
    assert.strictEqual(tool.init(config(false), win), null);
    assert.strictEqual(tool.init({}, win), null);
    assert.strictEqual(win.open, open);
    assert.strictEqual(settings.provider.getSettings, getSettings);
  });

  it('stays off without a frame name prefix', () => {
    assert.strictEqual(tool.init({ media: { meetingPopout: { sharedContent: true } } }, win), null);
    assert.match(warnings[0], /staying off/);
  });

  it("switches on Teams' content button and names only the windows of its views", async () => {
    await tool.init(config(), win);
    assert.strictEqual(settings.current().calling.enableContentPopout, true);
    assert.deepStrictEqual(settings.current().core.fcmOverlayAllowList, ['pages', 'stagecontent']);
    win.open('about:blank?minHeight=1', WINDOW_ID);
    win.open('https://example.com', WINDOW_ID);
    win.open('about:blank', 'auth');
    win.open('about:blank');
    assert.deepStrictEqual(win.opened, [PREFIX + WINDOW_ID, WINDOW_ID, 'auth', undefined]);
    assert.deepStrictEqual(warnings, []);
  });

  it('waits for the parts Teams adds late', async () => {
    const { get } = core.coreSettings;
    let calls = 0;
    core.coreSettings.get = (category) => (++calls > 6 ? get(category) : undefined);
    await tool.init(config(), win);
    assert.strictEqual(settings.current().calling.enableContentPopout, true);
    assert.deepStrictEqual(warnings, []);
  });

  describe('switches itself off', () => {
    const assertOff = async (reason) => {
      const { open } = win;
      await tool.init(config(), win);
      assert.strictEqual(warnings.length, 1, warnings.join('\n'));
      assert.match(warnings[0], /^\[MEETING_POPOUT\] Switched off until Teams is reloaded: /);
      assert.match(warnings[0], reason);
      assert.deepStrictEqual(settings.current(), settings.own, "Teams' own settings");
      assert.strictEqual(win.open, open);
    };
    const changes = {
      'coreSettings.get': () => { delete core.coreSettings.get; },
      'coreSettings LocalStorageProvider': () => { settings.provider.providerName = 'renamed'; },
      'calling.enableContentPopout': () => { delete settings.own.calling.enableContentPopout; },
      'core.fcmOverlayAllowList': () => { settings.own.core.fcmOverlayAllowList = 'pages'; },
    };
    for (const [name, change] of Object.entries(changes)) {
      it(`when ${name} is gone, naming it`, async () => {
        change();
        await assertOff(new RegExp(`Teams no longer has: ${name.replaceAll('.', '\\.')}`));
      });
    }

    it('when Teams never starts', async () => {
      core = null;
      await assertOff(/did not start/);
    });

    it('when Teams ignores the settings', async () => {
      useTeams({ ignoresProviders: true });
      await assertOff(/ignores the settings$/);
    });

    it("when Teams throws, without logging the text of its error", async () => {
      settings.provider.notifySettingsChanged = () => { throw new TypeError('19:thread-id'); };
      const { open } = win;
      await tool.init(config(), win);
      assert.match(warnings[0], /: TypeError$/);
      assert.ok(!warnings.join().includes('19:'));
      assert.strictEqual(win.open, open);
    });
  });
});

describe('meeting pop-out windows (main process)', () => {
  const details = { url: 'about:blank?minHeight=1', frameName: PREFIX + WINDOW_ID };

  it('recognises only its own windows, and only while enabled', () => {
    assert.strictEqual(main.isMeetingPopoutRequest(details, config()), true);
    assert.strictEqual(main.isMeetingPopoutRequest({ ...details, url: 'about:blank' }, config()), true);
    assert.strictEqual(main.isMeetingPopoutRequest(details, config(false)), false);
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
