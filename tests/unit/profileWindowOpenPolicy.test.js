'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const {
  createProfileWindowOpenHandler,
  installProfileWindowOpenHandler,
  lockProfileLinkPopup,
} = require('../../app/mainAppWindow/profileWindowOpenPolicy');
const defaults = require('../../app/config/defaults');

// ADR-020 Phase 2: window-open policy for profile views and their
// descendants. Pure factory + a thin installer, both asserted directly.

const MEETUP_RE = '^https://teams\\.microsoft\\.com/l/meetup-join/';

// Stands in for main's sharesTeamsSession: sign-in hosts, Teams and trusted sites.
const TRUSTED = [
  'https://login.microsoftonline.com/',
  'https://login.microsoftonline.us/',
  'https://teams.microsoft.com/',
  'https://idp.example.org/',
];
const isTrustedLink = (url) => TRUSTED.some((prefix) => url.startsWith(prefix));

function build(overrides = {}) {
  const loads = [];
  const external = [];
  const handler = createProfileWindowOpenHandler({
    config: {
      meetupJoinRegEx: MEETUP_RE,
      onNewWindowOpenMeetupJoinUrlInApp: true,
      ...overrides.config,
    },
    loadInView: (url) => loads.push(url),
    isTrustedLink,
    openExternally: (url) => external.push(url),
  });
  return { handler, loads, external };
}

describe('createProfileWindowOpenHandler', () => {
  it('loads a meeting-join link in the originating view and denies the popup', () => {
    const { handler, loads } = build();
    const url = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc';
    assert.deepStrictEqual(handler({ url }), { action: 'deny' });
    assert.deepStrictEqual(loads, [url]);
  });

  it('denies a meeting-join popup without loading when in-app join is off', () => {
    const { handler, loads } = build({
      config: { onNewWindowOpenMeetupJoinUrlInApp: false },
    });
    const url = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc';
    assert.deepStrictEqual(handler({ url }), { action: 'deny' });
    assert.deepStrictEqual(loads, []);
  });

  it("leaves about:blank, sign-in and trusted popups on Electron's default allow", () => {
    const { handler, loads, external } = build();
    for (const url of [
      'about:blank',
      'about:blank#blocked',
      'https://login.microsoftonline.com/common/oauth2',
      'https://login.microsoftonline.us/common/oauth2',
      'https://teams.microsoft.com/v2/',
      'https://idp.example.org/adfs/ls/',
    ]) {
      assert.deepStrictEqual(handler({ url }), { action: 'allow' }, url);
    }
    assert.deepStrictEqual(loads, []);
    assert.deepStrictEqual(external, []);
  });

  // GHSA-6qcf-jcxp-6pcq: a popup shares the profile's session, which holds its
  // Microsoft sign-in cookies, so an untrusted page goes to the browser instead.
  it('opens a popup on an untrusted site in the default browser and denies it', () => {
    const { handler, loads, external } = build();
    for (const url of [
      'https://example.com/doc',
      'http://evil.localhost:8000/attack',
      'https://adfs.untrusted.example/adfs/ls/',
    ]) {
      assert.deepStrictEqual(handler({ url }), { action: 'deny' }, url);
    }
    assert.deepStrictEqual(external, [
      'https://example.com/doc',
      'http://evil.localhost:8000/attack',
      'https://adfs.untrusted.example/adfs/ls/',
    ]);
    assert.deepStrictEqual(loads, []);
  });

  it('trusts nothing when no trust check is wired', () => {
    const external = [];
    const handler = createProfileWindowOpenHandler({
      config: { meetupJoinRegEx: MEETUP_RE },
      loadInView: () => {},
      openExternally: (url) => external.push(url),
    });
    assert.deepStrictEqual(handler({ url: 'https://example.com/' }), { action: 'deny' });
    assert.deepStrictEqual(handler({ url: 'about:blank' }), { action: 'allow' });
    assert.deepStrictEqual(external, ['https://example.com/']);
  });

  it('the default meetupJoinRegEx also captures other Teams deep links (chat, channel) — documented blast radius', () => {
    const { handler, loads } = build({
      config: { meetupJoinRegEx: defaults.meetupJoinRegEx },
    });
    const chat = 'https://teams.microsoft.com/l/chat/0/0?users=someone';
    assert.deepStrictEqual(handler({ url: chat }), { action: 'deny' });
    assert.deepStrictEqual(loads, [chat]);
  });

  it('degrades a malformed meetupJoinRegEx to no interception instead of throwing (user-configurable value)', () => {
    const { handler, loads } = build({ config: { meetupJoinRegEx: '[' } });
    // Before this policy existed, profile views had no handler at all — a
    // bad pattern must reproduce that default (allow), never throw inside
    // the window-open handler (an uncaught main-process exception is fatal).
    assert.deepStrictEqual(
      handler({ url: 'https://teams.microsoft.com/l/meetup-join/x' }),
      { action: 'allow' }
    );
    assert.deepStrictEqual(loads, []);
  });

  it('tolerates a missing meetupJoinRegEx and malformed details', () => {
    const { handler, loads } = build({ config: { meetupJoinRegEx: '' } });
    assert.deepStrictEqual(handler({}), { action: 'allow' });
    assert.deepStrictEqual(handler(null), { action: 'allow' });
    assert.strictEqual(loads.length, 0);
  });
});

describe('createProfileWindowOpenHandler auth-popup interception', () => {
  const LOGIN = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?x=1';

  it('denies a popup the interceptor takes and allows one it declines', () => {
    const asked = [];
    let take = true;
    const handler = createProfileWindowOpenHandler({
      config: { meetupJoinRegEx: MEETUP_RE, onNewWindowOpenMeetupJoinUrlInApp: true },
      loadInView: () => {},
      interceptAuthPopup: (url) => {
        asked.push(url);
        return take;
      },
      isTrustedLink,
    });
    assert.deepStrictEqual(handler({ url: LOGIN }), { action: 'deny' });
    take = false;
    assert.deepStrictEqual(handler({ url: LOGIN }), { action: 'allow' });
    assert.deepStrictEqual(asked, [LOGIN, LOGIN]);
  });

  it('never asks about a deep link, which keeps its own handling', () => {
    const asked = [];
    const loads = [];
    const handler = createProfileWindowOpenHandler({
      config: { meetupJoinRegEx: MEETUP_RE, onNewWindowOpenMeetupJoinUrlInApp: true },
      loadInView: (url) => loads.push(url),
      interceptAuthPopup: (url) => asked.push(url) > 0,
    });
    const url = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc';
    assert.deepStrictEqual(handler({ url }), { action: 'deny' });
    assert.deepStrictEqual(loads, [url]);
    assert.deepStrictEqual(asked, []);
  });

  it('installProfileWindowOpenHandler passes the interceptor through', () => {
    let installed;
    const target = {
      setWindowOpenHandler: (h) => {
        installed = h;
      },
      on: () => {},
      isDestroyed: () => false,
    };
    installProfileWindowOpenHandler(target, {
      config: { meetupJoinRegEx: MEETUP_RE },
      interceptAuthPopup: () => true,
    });
    assert.deepStrictEqual(installed({ url: LOGIN }), { action: 'deny' });
  });
});

describe('installProfileWindowOpenHandler', () => {
  function fakeWc() {
    return {
      loads: [],
      destroyed: false,
      handler: null,
      setWindowOpenHandler(fn) {
        this.handler = fn;
      },
      on() {},
      loadURL(url, opts) {
        this.loads.push({ url, opts });
        return Promise.resolve(); // real Electron loadURL returns a promise
      },
      isDestroyed() {
        return this.destroyed;
      },
    };
  }
  const config = {
    meetupJoinRegEx: MEETUP_RE,
    onNewWindowOpenMeetupJoinUrlInApp: true,
    chromeUserAgent: 'UA/1',
  };
  const meeting = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc';

  it('installs on the target but loads deep links into the ORIGINATING view, then activates it', () => {
    const popup = fakeWc();
    const profileView = fakeWc();
    let activated = 0;
    installProfileWindowOpenHandler(popup, {
      config,
      loadTargetWebContents: profileView,
      activate: () => activated++,
    });
    assert.deepStrictEqual(popup.handler({ url: meeting }), { action: 'deny' });
    assert.deepStrictEqual(popup.loads, []);
    assert.deepStrictEqual(profileView.loads, [
      { url: meeting, opts: { userAgent: 'UA/1' } },
    ]);
    assert.strictEqual(activated, 1);
  });

  it('defaults the load target to the target itself', () => {
    const view = fakeWc();
    installProfileWindowOpenHandler(view, { config });
    view.handler({ url: meeting });
    assert.strictEqual(view.loads.length, 1);
  });

  it('catches a rejecting loadURL (ERR_ABORTED is normal use) and still activates', async () => {
    const popup = fakeWc();
    const profileView = fakeWc();
    let rejected;
    profileView.loadURL = () => {
      rejected = Promise.reject(
        Object.assign(new Error('ERR_ABORTED (-3) loading url'), {
          code: 'ERR_ABORTED',
        })
      );
      return rejected;
    };
    let activated = 0;
    installProfileWindowOpenHandler(popup, {
      config,
      loadTargetWebContents: profileView,
      activate: () => activated++,
    });
    popup.handler({ url: meeting });
    assert.strictEqual(activated, 1);
    // Give the microtask queue a turn: if the rejection were unhandled, the
    // node:test runner would fail this file with an unhandledRejection.
    await new Promise((resolve) => setImmediate(resolve));
    await rejected.catch(() => {});
  });

  it('asks the navigation lock, and neither loads nor activates when it refuses the link', () => {
    const popup = fakeWc();
    const profileView = fakeWc();
    const asked = [];
    let activated = 0;
    installProfileWindowOpenHandler(popup, {
      config,
      loadTargetWebContents: profileView,
      activate: () => activated++,
      allowsLoad: (url) => {
        asked.push(url);
        return false;
      },
    });
    assert.deepStrictEqual(popup.handler({ url: meeting }), { action: 'deny' });
    assert.deepStrictEqual(asked, [meeting]);
    assert.deepStrictEqual(profileView.loads, []);
    assert.strictEqual(activated, 0);
  });

  it('does not load into (or activate for) a destroyed originating view', () => {
    const popup = fakeWc();
    const profileView = fakeWc();
    profileView.destroyed = true;
    let activated = 0;
    installProfileWindowOpenHandler(popup, {
      config,
      loadTargetWebContents: profileView,
      activate: () => activated++,
    });
    assert.deepStrictEqual(popup.handler({ url: meeting }), { action: 'deny' });
    assert.deepStrictEqual(profileView.loads, []);
    assert.strictEqual(activated, 0);
  });
});

// A trusted start URL is not enough: the popup's own redirects never reach the
// window-open handler, and an OAuth request on the sign-in host can name a
// callback on any site.
describe('lockProfileLinkPopup', () => {
  function fakeWebContents() {
    const listeners = {};
    return {
      on: (event, fn) => {
        (listeners[event] ??= []).push(fn);
      },
      emit(event, details) {
        for (const fn of listeners[event] ?? []) fn(details);
      },
      listeners,
    };
  }
  function navigation(url, isMainFrame = true) {
    const details = { url, isMainFrame, prevented: false };
    details.preventDefault = () => {
      details.prevented = true;
    };
    return details;
  }

  // Copilot on #3359: blob: and data: documents are judged too.
  it('blocks blob: and data: documents that are not trusted', () => {
    const wc = fakeWebContents();
    const blocked = [];
    const warn = console.warn;
    console.warn = () => {};
    try {
      lockProfileLinkPopup(wc, { isTrustedLink, onBlocked: (o) => blocked.push(o) });
      for (const url of ['blob:https://attacker.example/0b1c', 'data:text/html,x', 'not a url']) {
        const details = navigation(url);
        wc.emit('will-navigate', details);
        assert.strictEqual(details.prevented, true, url);
      }
      assert.deepStrictEqual(blocked, ['https://attacker.example', 'data:', 'unparseable']);
    } finally {
      console.warn = warn;
    }
  });

  for (const event of ['will-navigate', 'will-redirect']) {
    it(`blocks a ${event} to an untrusted site and reports its origin`, () => {
      const wc = fakeWebContents();
      const blocked = [];
      const warn = console.warn;
      console.warn = () => {};
      try {
        lockProfileLinkPopup(wc, { isTrustedLink, onBlocked: (o) => blocked.push(o) });
        const toAttacker = navigation('https://attacker.example/cb?code=SECRET');
        wc.emit(event, toAttacker);
        assert.strictEqual(toAttacker.prevented, true);
        assert.deepStrictEqual(blocked, ['https://attacker.example']);
      } finally {
        console.warn = warn;
      }
    });
  }

  it('lets trusted sites, sub-frames and links the system opens through', () => {
    const wc = fakeWebContents();
    lockProfileLinkPopup(wc, { isTrustedLink });
    for (const details of [
      navigation('https://login.microsoftonline.com/common/oauth2'),
      navigation('https://idp.example.org/adfs/ls/'),
      navigation('https://attacker.example/frame', false),
      navigation('mailto:someone@example.com'),
      navigation('msteams:/l/chat/0/0'),
    ]) {
      wc.emit('will-redirect', details);
      assert.strictEqual(details.prevented, false, details.url);
    }
  });

  it('is installed on popups that start on a URL, not on about:blank ones', () => {
    let onCreate;
    const target = {
      setWindowOpenHandler: () => {},
      on: (event, fn) => {
        if (event === 'did-create-window') onCreate = fn;
      },
    };
    installProfileWindowOpenHandler(target, {
      config: { meetupJoinRegEx: MEETUP_RE },
      isTrustedLink,
    });
    const linkPopup = fakeWebContents();
    const blobPopup = fakeWebContents();
    const blankPopup = fakeWebContents();
    onCreate({ webContents: linkPopup }, { url: 'https://login.microsoftonline.com/x' });
    onCreate({ webContents: blobPopup }, { url: 'blob:https://teams.microsoft.com/0b1c' });
    onCreate({ webContents: blankPopup }, { url: 'about:blank' });
    assert.strictEqual(linkPopup.listeners['will-redirect']?.length, 1);
    assert.strictEqual(linkPopup.listeners['will-navigate']?.length, 1);
    // Copilot on #3359: a trusted blob: popup is locked as well.
    assert.strictEqual(blobPopup.listeners['will-navigate']?.length, 1);
    assert.strictEqual(blankPopup.listeners['will-redirect'], undefined);
  });
});
