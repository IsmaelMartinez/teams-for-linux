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
function fakeWindow(afterSubmit, { signInEnabled = true, emailStep = false, nextReadyAfter = 0, speed = 5 } = {}) {
  const submissions = [];
  const nexts = [];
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
    password.getAttribute = () => null;
    // As on the Microsoft page: the field is there on the email step, unseen.
    password.checkVisibility = () => !onEmailStep;
    let onEmailStep = emailStep;
    const observers = new Set();
    // A page's timers and observers end with it.
    const timers = [];
    const keep = (timer) => { timers.push(timer); return timer; };
    const close = () => { timers.forEach(clearInterval); observers.clear(); };
    const pageNow = () => performance.now() * speed;
    const loadedAt = pageNow();
    const mutate = () => { for (const callback of [...observers]) callback(); };
    const button = {
      offsetParent: {},
      disabled: !signInEnabled,
      focus() {},
      // The observer clicks Next through a chain of mouse events.
      dispatchEvent(event) { if (event.type === 'click') this.click(); },
      click: () => {
        if (onEmailStep) {
          if (pageNow() - loadedAt < nextReadyAfter) return;
          nexts.push(password.value);
          onEmailStep = false;
          mutate();
          return;
        }
        submissions.push({ url, password: password.value });
        const next = afterSubmit(url);
        if (next) setImmediate(() => wc.go(next));
      },
    };
    const email = new HTMLInputElement();
    email.matches = () => true;
    const inputListeners = [];
    const typeEmail = (value) => {
      email.value = value;
      for (const listener of inputListeners) listener({ isTrusted: true, target: email });
    };
    const isForm = url.startsWith('https://login.') || url.startsWith('https://adfs.');
    const find = (sel) => {
      if (!isForm) return [];
      if (sel === 'input[type=password]') return [password];
      if (sel.includes('submit')) return [button];
      return sel.includes('loginfmt') && onEmailStep ? [email] : [];
    };
    const context = {
      HTMLInputElement,
      Event: class { constructor(type) { this.type = type; } },
      MouseEvent: class { constructor(type) { this.type = type; } },
      MutationObserver: class {
        #callback;
        constructor(callback) { this.#callback = callback; }
        observe() { observers.add(this.#callback); }
        disconnect() { observers.delete(this.#callback); }
      },
      document: {
        documentElement: {},
        addEventListener: (type, listener) => { if (type === 'input') inputListeners.push(listener); },
        querySelector: (sel) => find(sel)[0] ?? null,
        querySelectorAll: find,
      },
      // `speed` times faster than the real page.
      performance: { now: pageNow },
      setInterval: (fn, ms) => keep(setInterval(fn, ms / speed)),
      clearInterval,
      setTimeout: (fn, ms) => keep(setTimeout(fn, ms / speed)),
      clearTimeout,
    };
    context.window = context;
    vm.createContext(context);
    const enableSignIn = () => { button.disabled = false; mutate(); };
    return { url, close, enableSignIn, clickNext: () => button.click(), email, typeEmail, password, now: pageNow, watchers: () => observers.size, executeJavaScript: async (script) => vm.runInContext(script, context) };
  }

  const close = () => wc.mainFrame?.framesInSubtree[0].close();
  wc.go = (url) => {
    close();
    wc.mainFrame = { framesInSubtree: [page(url)] };
    wc.emit('did-navigate', {}, url);
    wc.emit('dom-ready');
  };
  return { window: { webContents: wc }, wc, close, submissions, nexts, go: wc.go, fills: () => fills };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Long enough for one more fill and click, to show that none follows.
const settle = () => wait(400);
async function until(condition) {
  const deadline = performance.now() + 10_000;
  while (!condition()) {
    if (performance.now() > deadline) throw new Error(`timed out waiting for ${condition}`);
    await wait(1);
  }
}

function setUp(t, { autoSubmit = true, afterSubmit = () => null, extraHosts, user, ...page } = {}) {
  t.mock.method(console, 'info', () => {});
  const clock = { now: 1_000_000 };
  t.mock.method(Date, 'now', () => clock.now);
  const fake = fakeWindow(afterSubmit, page);
  t.after(fake.close);
  attach(fake.window, {
    app: { url: 'https://teams.cloud.microsoft' },
    auth: { webLogin: { user, passwordCommand: 'echo secret', autoSubmit, extraHosts } },
  });
  return { ...fake, clock };
}

describe('ssoPasswordPrefill auto-submit', () => {
  it('submits a rejected password once, then leaves the page alone', async (t) => {
    let reloads = 0;
    // Bounded, so the endless loop this guards against still ends the test.
    const { go, submissions, fills } = setUp(t, { afterSubmit: () => (reloads++ < 5 ? LOGIN : null) });
    go(LOGIN);
    await until(() => submissions.length > 0);
    await settle();
    assert.deepStrictEqual(submissions, [{ url: LOGIN, password: 'secret' }]);
    assert.strictEqual(fills(), 1, 'the rejected password is not filled in again');
  });

  it('does not count a short stop on Teams as a new sign-in', async (t) => {
    const { go, submissions, clock } = setUp(t);
    go(LOGIN);
    await until(() => submissions.length === 1);
    go(TEAMS);
    clock.now += 5000;
    go(LOGIN);
    await settle();
    assert.strictEqual(submissions.length, 1);
  });

  it('counts only the time on Teams, not on a sign-in page it does not know', async (t) => {
    const other = 'https://idp.example.org/mfa';
    const { go, submissions, clock } = setUp(t);
    go(LOGIN);
    await until(() => submissions.length === 1);
    go(TEAMS);
    clock.now += 5000;
    go(other);
    clock.now += 3600_000;
    go(LOGIN);
    await settle();
    assert.strictEqual(submissions.length, 1);

    // A sign-in that starts on such a page after a stay on Teams is a new one.
    go(TEAMS);
    clock.now += 3600_000;
    go(other);
    go(LOGIN);
    await until(() => submissions.length === 2);
  });

  it('submits again once the session expires after a stay on Teams', async (t) => {
    const { go, wc, submissions, clock } = setUp(t, { afterSubmit: () => TEAMS });
    go(LOGIN);
    await until(() => wc.mainFrame.framesInSubtree[0].url === TEAMS);
    clock.now += 3600_000;
    go(LOGIN);
    await until(() => submissions.length > 1);
    assert.strictEqual(submissions.length, 2);
  });

  it('still submits when several scripts in one page become ready together', async (t) => {
    // Slower, so the first script is still watching when the second starts.
    const { go, wc, submissions } = setUp(t, { signInEnabled: false, speed: 2 });
    go(LOGIN);
    const [frame] = wc.mainFrame.framesInSubtree;
    await until(() => frame.watchers() === 1);
    // A sign-in frame inside the page starts a second fill script in it.
    wc.emit('did-frame-navigate', {}, 'https://login.live.com/Me.htm');
    await until(() => frame.watchers() === 2);
    await wait(500);
    frame.enableSignIn();
    await until(() => submissions.length > 0);
    await settle();
    assert.deepStrictEqual(submissions, [{ url: LOGIN, password: 'secret' }]);
  });

  it('leaves the field to the user after submitting, even if another script is still filling', async (t) => {
    // The page rejects the password in place, without a navigation.
    const { go, wc, submissions } = setUp(t, { signInEnabled: false });
    go(LOGIN);
    const [frame] = wc.mainFrame.framesInSubtree;
    await until(() => frame.password.value === 'secret');
    // The second script fills late, as after a slow password command.
    const run = frame.executeJavaScript;
    let held;
    frame.executeJavaScript = (script) => (script.includes('const PWD')
      ? new Promise((resolve) => { held = () => resolve(run(script)); })
      : run(script));
    wc.emit('did-frame-navigate', {}, 'https://login.live.com/Me.htm');
    await until(() => held);
    frame.enableSignIn();
    await until(() => submissions.length === 1);
    frame.password.value = 'typed';
    held();
    await settle();
    assert.strictEqual(frame.password.value, 'typed');
    assert.strictEqual(submissions.length, 1);
  });

  it('does not take Next on the email step for Sign in, nor click it too early', async (t) => {
    const { go, submissions, nexts } = setUp(t, { emailStep: true, user: 'a@example.org', nextReadyAfter: 400 });
    go(LOGIN);
    await until(() => submissions.length > 0);
    await settle();
    assert.deepStrictEqual(nexts, [''], 'the unseen password field is left alone');
    assert.deepStrictEqual(submissions, [{ url: LOGIN, password: 'secret' }]);
  });

  it('still fills the password when the user takes long over the email step', async (t) => {
    const { go, wc, fills } = setUp(t, { emailStep: true, autoSubmit: false, speed: 50 });
    go(LOGIN);
    await wait(500); // 25 seconds for the page, past the observer's 20
    assert.strictEqual(fills(), 0);
    wc.mainFrame.framesInSubtree[0].clickNext();
    await until(() => fills() === 1);
  });

  it('does not put the email back once the user has emptied it', async (t) => {
    const { go, wc } = setUp(t, { emailStep: true, autoSubmit: false, user: 'a@example.org' });
    go(LOGIN);
    const [{ email, typeEmail, now }] = wc.mainFrame.framesInSubtree;
    await until(() => email.value === 'a@example.org');
    const start = now();
    await until(() => now() - start > 2500);
    email.value = '';
    await until(() => email.value === 'a@example.org'); // the page's own reset, however late
    typeEmail('');
    await settle();
    assert.strictEqual(email.value, '');
  });

  it('does not click Next while the user types another email', async (t) => {
    const { go, wc, nexts } = setUp(t, { emailStep: true, user: 'a@example.org' });
    go(LOGIN);
    const [{ email, typeEmail }] = wc.mainFrame.framesInSubtree;
    await until(() => email.value === 'a@example.org');
    typeEmail('b');
    await settle();
    assert.strictEqual(email.value, 'b');
    assert.deepStrictEqual(nexts, []);
  });

  it('recognises a stay on Teams when extraHosts covers the Teams host too', async (t) => {
    const { go, submissions, clock } = setUp(t, { extraHosts: ['microsoft.com'], speed: 50 });
    go(LOGIN);
    await until(() => submissions.length === 1);
    go('https://teams.microsoft.com/v2/');
    clock.now += 3600_000;
    go(LOGIN);
    await until(() => submissions.length > 1);
    assert.strictEqual(submissions.length, 2);
  });

  it('submits once on each host of a federated sign-in', async (t) => {
    const adfs = 'https://adfs.example.org/ls';
    const { go, submissions } = setUp(t, {
      extraHosts: ['adfs.example.org'],
      afterSubmit: (url) => (url === LOGIN ? adfs : null),
    });
    go(LOGIN);
    await until(() => submissions.length === 2);
    await settle();
    assert.deepStrictEqual(submissions.map((s) => s.url), [LOGIN, adfs]);
  });

  it('fills on every page and never submits with autoSubmit off', async (t) => {
    const { go, submissions, fills } = setUp(t, { autoSubmit: false });
    go(LOGIN);
    await until(() => fills() === 1);
    go(LOGIN);
    await until(() => fills() === 2);
    await settle();
    assert.strictEqual(submissions.length, 0);
  });
});
