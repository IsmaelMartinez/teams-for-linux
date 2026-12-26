'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { attach, isLoginUrl } = require('../../app/ssoPasswordPrefill/index');

// isLoginUrl is the gate that decides where the pre-fill injects a password,
// so its host- and scheme-matching is security-relevant and covered here.
describe('ssoPasswordPrefill.isLoginUrl', () => {
  it('matches the built-in Microsoft login hosts over HTTPS', () => {
    assert.strictEqual(isLoginUrl('https://login.microsoftonline.com/common/oauth2/authorize'), true);
    assert.strictEqual(isLoginUrl('https://login.microsoft.com/'), true);
    assert.strictEqual(isLoginUrl('https://login.live.com/'), true);
  });

  it('matches subdomains of a login host', () => {
    assert.strictEqual(isLoginUrl('https://eu.login.microsoftonline.com/'), true);
  });

  it('rejects http:// even on a recognised login host (no cleartext secrets)', () => {
    assert.strictEqual(isLoginUrl('http://login.microsoftonline.com/common'), false);
  });

  it('rejects non-http(s) schemes', () => {
    assert.strictEqual(isLoginUrl('file:///login.microsoftonline.com'), false);
    assert.strictEqual(isLoginUrl('ftp://login.microsoftonline.com/'), false);
  });

  it('rejects unrelated hosts', () => {
    assert.strictEqual(isLoginUrl('https://teams.microsoft.com/'), false);
    assert.strictEqual(isLoginUrl('https://example.com/'), false);
  });

  it('rejects look-alike hosts that only suffix a login domain', () => {
    assert.strictEqual(isLoginUrl('https://login.microsoftonline.com.evil.com/'), false);
    assert.strictEqual(isLoginUrl('https://notlogin.microsoftonline.com/'), false);
  });

  it('honours extraHosts, but still requires HTTPS', () => {
    assert.strictEqual(isLoginUrl('https://adfs.example.org/', ['example.org']), true);
    assert.strictEqual(isLoginUrl('https://example.org/', ['example.org']), true);
    assert.strictEqual(isLoginUrl('http://adfs.example.org/', ['example.org']), false);
    // Without the extra host configured, the federated host is not matched.
    assert.strictEqual(isLoginUrl('https://adfs.example.org/'), false);
  });

  it('returns false for malformed or missing URLs', () => {
    assert.strictEqual(isLoginUrl('not a url'), false);
    assert.strictEqual(isLoginUrl(''), false);
    assert.strictEqual(isLoginUrl(undefined), false);
    assert.strictEqual(isLoginUrl(null), false);
  });
});

const LOGIN = 'https://login.microsoftonline.com/common/login';
const TEAMS = 'https://teams.cloud.microsoft/v2/';

// A window whose pages run the real injected scripts. Every login page shows a
// password form; clicking its button counts as a submission and, as the
// Microsoft page does, loads whatever `afterSubmit` answers.
function fakeWindow(afterSubmit) {
  const submissions = [];
  let fills = 0;
  const wc = new EventEmitter();

  function page(url) {
    class HTMLInputElement {
      #value = '';
      get value() { return this.#value; }
      set value(v) { this.#value = v; fills += 1; }
      offsetParent = {};
      focus() {}
      dispatchEvent() {}
    }
    const password = new HTMLInputElement();
    const button = {
      offsetParent: {},
      click: () => {
        submissions.push({ url, password: password.value });
        const next = afterSubmit(url);
        if (next) setImmediate(() => wc.go(next));
      },
    };
    const isForm = url.startsWith('https://login.') || url.startsWith('https://adfs.');
    const context = {
      HTMLInputElement,
      Event: class {},
      MutationObserver: class { observe() {} disconnect() {} },
      document: {
        documentElement: {},
        querySelector: (sel) => (isForm && sel.includes('submit') ? button : null),
        querySelectorAll: (sel) => (isForm && sel === 'input[type=password]' ? [password] : []),
      },
      setInterval: (fn) => setInterval(fn, 1),
      clearInterval,
      setTimeout: () => 0,
      clearTimeout: () => {},
    };
    context.window = context;
    vm.createContext(context);
    return { url, executeJavaScript: async (script) => vm.runInContext(script, context) };
  }

  wc.go = (url) => {
    wc.mainFrame = { framesInSubtree: [page(url)] };
    wc.emit('did-navigate', {}, url);
    wc.emit('dom-ready');
  };
  return { window: { webContents: wc }, submissions, go: wc.go, fills: () => fills };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

function setUp(t, { autoSubmit = true, afterSubmit = () => null, extraHosts } = {}) {
  t.mock.method(console, 'info', () => {});
  const clock = { now: 1_000_000 };
  t.mock.method(Date, 'now', () => clock.now);
  const fake = fakeWindow(afterSubmit);
  attach(fake.window, {
    app: { url: 'https://teams.cloud.microsoft' },
    auth: { webLogin: { passwordCommand: 'echo secret', autoSubmit, extraHosts } },
  });
  return { ...fake, clock };
}

describe('ssoPasswordPrefill auto-submit', () => {
  it('submits a rejected password once, then leaves the page alone', async (t) => {
    let reloads = 0;
    // Bounded, so the endless loop this guards against still ends the test.
    const { go, submissions, fills } = setUp(t, { afterSubmit: () => (reloads++ < 5 ? LOGIN : null) });
    go(LOGIN);
    await settle();
    assert.deepStrictEqual(submissions, [{ url: LOGIN, password: 'secret' }]);
    const before = fills();
    go(LOGIN);
    await settle();
    assert.strictEqual(submissions.length, 1);
    assert.strictEqual(fills(), before, 'the rejected password is not filled in again');
  });

  it('does not count a short stop on Teams as a new sign-in', async (t) => {
    const { go, submissions, clock } = setUp(t);
    go(LOGIN);
    await settle();
    go(TEAMS);
    clock.now += 5000;
    go(LOGIN);
    await settle();
    assert.strictEqual(submissions.length, 1);
  });

  it('submits again once the session expires after a stay on Teams', async (t) => {
    const { go, submissions, clock } = setUp(t, { afterSubmit: () => TEAMS });
    go(LOGIN);
    await settle();
    clock.now += 3600_000;
    go(LOGIN);
    await settle();
    assert.strictEqual(submissions.length, 2);
  });

  it('submits once on each host of a federated sign-in', async (t) => {
    const adfs = 'https://adfs.example.org/ls';
    const { go, submissions } = setUp(t, {
      extraHosts: ['adfs.example.org'],
      afterSubmit: (url) => (url === LOGIN ? adfs : null),
    });
    go(LOGIN);
    await settle();
    await settle();
    assert.deepStrictEqual(submissions.map((s) => s.url), [LOGIN, adfs]);
  });

  it('fills on every page and never submits with autoSubmit off', async (t) => {
    const { go, submissions, fills } = setUp(t, { autoSubmit: false });
    go(LOGIN);
    await settle();
    const first = fills();
    go(LOGIN);
    await settle();
    assert.ok(first > 0 && fills() > first);
    assert.strictEqual(submissions.length, 0);
  });
});
