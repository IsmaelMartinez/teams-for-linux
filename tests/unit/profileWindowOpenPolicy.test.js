'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const {
  createProfileWindowOpenHandler,
  installProfileWindowOpenHandler,
} = require('../../app/mainAppWindow/profileWindowOpenPolicy');
const defaults = require('../../app/config/defaults');

// ADR-020 Phase 2: window-open policy for profile views and their
// descendants. Pure factory + a thin installer, both asserted directly.

const MEETUP_RE = '^https://teams\\.microsoft\\.com/l/meetup-join/';

function build(overrides = {}) {
  const loads = [];
  const opened = [];
  const handler = createProfileWindowOpenHandler({
    config: {
      meetupJoinRegEx: MEETUP_RE,
      onNewWindowOpenMeetupJoinUrlInApp: true,
      ...overrides.config,
    },
    loadInView: (url) => loads.push(url),
    openExternal: (url) => opened.push(url),
  });
  return { handler, loads, opened };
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

  it('opens ordinary web links in the external browser and denies the popup', () => {
    const { handler, loads, opened } = build();
    const urls = [
      'https://example.com/doc',
      'http://example.com/plain',
      'https://contoso.sharepoint.com/sites/x/doc.docx',
      'https://teams.microsoft.com.evil.example/phish',
    ];
    for (const url of urls) {
      assert.deepStrictEqual(handler({ url, disposition: 'foreground-tab' }), { action: 'deny' }, url);
    }
    assert.deepStrictEqual(opened, urls);
    assert.deepStrictEqual(loads, []);
  });

  it("keeps Teams pages, Microsoft sign-in and non-web popups on Electron's default allow", () => {
    const { handler, loads, opened } = build();
    for (const url of [
      'about:blank',
      'about:blank#blocked',
      'https://login.microsoftonline.com/common/oauth2',
      'https://login.microsoftonline.com.mcas.ms/common/oauth2',
      'https://login.live.com/oauth20_authorize.srf',
      'https://login.microsoftonline.us/common/oauth2',
      'https://teams.cloud.microsoft/v2/',
      'https://gov.teams.microsoft.us/',
      'file:///etc/passwd',
      'not a url',
    ]) {
      assert.deepStrictEqual(handler({ url }), { action: 'allow' }, url);
    }
    assert.deepStrictEqual(opened, []);
    assert.deepStrictEqual(loads, []);
  });

  it('keeps popup-shaped opens in-app so federated sign-in finishes in the profile session', () => {
    const { handler, loads, opened } = build();
    for (const url of [
      'https://adfs.example.org/adfs/ls/',
      'https://contoso.okta.com/app/office365/sso/wsfed/passive',
    ]) {
      assert.deepStrictEqual(handler({ url, disposition: 'new-window', features: 'popup,width=400,height=300' }), { action: 'allow' }, url);
    }
    assert.deepStrictEqual(opened, []);
    assert.deepStrictEqual(loads, []);
  });

  it('keeps the pre-policy allow for ordinary links when no openExternal is injected', () => {
    const handler = createProfileWindowOpenHandler({
      config: { meetupJoinRegEx: MEETUP_RE },
      loadInView: () => {},
    });
    assert.deepStrictEqual(handler({ url: 'https://example.com/doc' }), { action: 'allow' });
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

  it('passes ordinary links to the injected openExternal', () => {
    const view = fakeWc();
    const opened = [];
    installProfileWindowOpenHandler(view, { config, openExternal: (url) => opened.push(url) });
    assert.deepStrictEqual(view.handler({ url: 'https://example.com/doc' }), { action: 'deny' });
    assert.deepStrictEqual(opened, ['https://example.com/doc']);
    assert.deepStrictEqual(view.loads, []);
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
