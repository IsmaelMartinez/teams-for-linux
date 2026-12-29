'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { attach, isLoginUrl } = require('../../app/ssoPasswordPrefill/index');

const electronPath = require.resolve('electron');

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
function fakeWindow(afterSubmit, { signInEnabled = true, emailStep = false, nextReadyAfter = 0, speed = 5, account = () => 'me@example.org' } = {}) {
  const submissions = [];
  const nexts = [];
  let fills = 0;
  const wc = new EventEmitter();
  wc.session = {};

  function page(url, navigate = (next) => wc.go(next)) {
    class HTMLInputElement {
      #value = '';
      get value() { return this.#value; }
      set value(v) { this.#value = v; fills += 1; }
      // A key press by the user, which no script's value setter accounts for.
      key(v) { this.#value = v; }
      matches() { return false; }
      offsetParent = {};
      focus() {}
      dispatchEvent() {}
    }
    const password = new HTMLInputElement();
    password.getAttribute = () => null;
    password.type = 'password';
    const listeners = new Map();
    const listenersOf = (type) => listeners.get(type) ?? listeners.set(type, new Set()).get(type);
    const fire = (type, event) => { for (const listener of [...listenersOf(type)]) listener({ type, ...event }); };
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
      closest: () => button,
      click: () => {
        fire('click', { target: button });
        if (onEmailStep) {
          if (pageNow() - loadedAt < nextReadyAfter) return;
          nexts.push(password.value);
          onEmailStep = false;
          mutate();
          return;
        }
        submissions.push({ url, password: password.value });
        const next = afterSubmit(url);
        if (next) setImmediate(() => navigate(next));
      },
    };
    const email = new HTMLInputElement();
    email.matches = () => true;
    const typeEmail = (value) => {
      email.value = value;
      fire('input', { isTrusted: true, target: email });
    };
    const typePassword = (value) => {
      password.key(value);
      fire('input', { isTrusted: true, target: password });
    };
    const pressEnter = () => {
      fire('keydown', { key: 'Enter', target: password });
      button.click();
    };
    const isForm = !/logout|signout/.test(url) && (url.startsWith('https://login.') || url.startsWith('https://adfs.'));
    const find = (sel) => {
      if (!isForm) return [];
      if (sel === 'input[type=password]') return [password];
      if (sel === '#displayName') return [{ textContent: account() }];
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
        addEventListener: (type, listener) => listenersOf(type).add(listener),
        removeEventListener: (type, listener) => listenersOf(type).delete(listener),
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
    return { url, close, enableSignIn, clickNext: () => button.click(), clickSignIn: () => button.click(), pressEnter, email, typeEmail, password, typePassword, now: pageNow, watchers: () => observers.size, executeJavaScript: async (script) => vm.runInContext(script, context) };
  }

  const close = () => wc.mainFrame?.framesInSubtree.forEach((f) => f.close());
  wc.go = (url) => {
    close();
    wc.mainFrame = { framesInSubtree: [page(url)] };
    wc.emit('did-navigate', {}, url);
    wc.emit('dom-ready');
  };
  // Loads `url` in an iframe of the current page, which itself stays put. The
  // frame keeps its frameTreeNodeId from one document to the next.
  let documents = 0;
  wc.frameGo = (url, frameTreeNodeId = 7) => {
    const main = wc.mainFrame.framesInSubtree[0];
    const others = wc.mainFrame.framesInSubtree.slice(1);
    others.find((f) => f.frameTreeNodeId === frameTreeNodeId)?.close();
    documents += 1;
    const frame = { ...page(url, (next) => wc.frameGo(next, frameTreeNodeId)), frameTreeNodeId, processId: 1, routingId: documents };
    wc.mainFrame = { framesInSubtree: [main, ...others.filter((f) => f.frameTreeNodeId !== frameTreeNodeId), frame] };
    wc.emit('did-frame-navigate', {}, url, 200, 'OK', false, frame.processId, frame.routingId);
    return frame;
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

function setUp(t, { autoSubmit = true, afterSubmit = () => null, extraHosts, user, passwordCommand = 'echo secret', rememberPassword, ...page } = {}) {
  t.mock.method(console, 'info', () => {});
  const clock = { now: 1_000_000 };
  t.mock.method(Date, 'now', () => clock.now);
  const fake = fakeWindow(afterSubmit, page);
  t.after(fake.close);
  const app = new EventEmitter();
  require.cache[electronPath] = { id: electronPath, filename: electronPath, loaded: true, exports: { app } };
  t.after(() => delete require.cache[electronPath]);
  attach(fake.window, {
    app: { url: 'https://teams.cloud.microsoft' },
    auth: { webLogin: { user, passwordCommand, autoSubmit, extraHosts, rememberPassword } },
  });
  return { ...fake, clock, app };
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

describe('ssoPasswordPrefill rememberPassword', () => {
  const frameOf = (wc) => wc.mainFrame.framesInSubtree[0];

  function setUpRemember(t, options) {
    const answers = { next: TEAMS, account: 'Me@Example.org' };
    const fake = setUp(t, {
      autoSubmit: false,
      passwordCommand: '',
      rememberPassword: true,
      afterSubmit: () => answers.next,
      account: () => answers.account,
      ...options,
    });
    const logged = () => JSON.stringify(console.info.mock.calls.map((call) => call.arguments));
    const open = async () => {
      fake.go(LOGIN);
      // The step is seen and the submit watch is in place.
      await wait(20);
      return frameOf(fake.wc);
    };
    // The user types a password and sends it.
    const signIn = async (password, send = 'pressEnter') => {
      const page = await open();
      page.typePassword(password);
      const sent = fake.submissions.length;
      page[send]();
      await until(() => fake.submissions.length > sent && frameOf(fake.wc) !== page);
      await wait(20);
    };
    return { ...fake, answers, logged, open, signIn };
  }

  for (const send of ['pressEnter', 'clickSignIn']) {
    it(`fills in what the user sent with ${send}, without submitting it`, async (t) => {
      const { open, signIn, submissions, logged } = setUpRemember(t);
      await signIn('s3cr"et\\', send);
      const page = await open();
      await until(() => page.password.value === 's3cr"et\\');
      await settle();
      assert.strictEqual(submissions.length, 1);
      assert.ok(!logged().includes('s3cr'), 'the password is never logged');
    });
  }

  it('fills nothing before the user has signed in once', async (t) => {
    const { open, fills } = setUpRemember(t);
    await open();
    await settle();
    assert.strictEqual(fills(), 0);
  });

  it('keeps it for the account it was typed for only', async (t) => {
    const { open, signIn, answers, fills } = setUpRemember(t);
    await signIn('secret');
    answers.account = 'other@example.org';
    await open();
    await settle();
    assert.strictEqual(fills(), 0);
    answers.account = 'me@example.org';
    const page = await open();
    await until(() => page.password.value === 'secret');
  });

  it('does not keep a password the page asks for again', async (t) => {
    const { open, signIn, answers, wc, fills } = setUpRemember(t);
    answers.next = LOGIN;
    await signIn('wrong');
    await settle();
    assert.strictEqual(fills(), 0);
    wc.go(TEAMS);
    await open();
    await settle();
    assert.strictEqual(fills(), 0);
  });

  it('does not click Sign in if the user starts typing just before', async (t) => {
    const { open, signIn, submissions } = setUpRemember(t, { autoSubmit: true });
    await signIn('secret');
    const page = await open();
    const run = page.executeJavaScript;
    let clickTried = false;
    page.executeJavaScript = (script) => {
      // The click script, which runs once the fill has reported ready.
      if (script.includes('window.__ssoPrefill.submitted = true')) {
        page.typePassword('new');
        clickTried = true;
      }
      return run(script);
    };
    await until(() => clickTried);
    await settle();
    assert.strictEqual(submissions.length, 1);
    assert.strictEqual(page.password.value, 'new');
  });

  // Signs in inside an iframe of the Teams page, up to the submission.
  async function signInInFrame(wc, submissions) {
    wc.go(TEAMS);
    const frame = wc.frameGo(LOGIN);
    await wait(20);
    frame.typePassword('secret');
    frame.pressEnter();
    await until(() => submissions.length === 1);
    await wait(20);
  }

  it('keeps a password whose sign-in finishes inside an iframe', async (t) => {
    const { wc, submissions, answers } = setUpRemember(t);
    answers.next = TEAMS;
    await signInInFrame(wc, submissions);
    const again = wc.frameGo(LOGIN);
    await until(() => again.password.value === 'secret');
    assert.strictEqual(again.password.value, 'secret');
  });

  it('is not convinced by another iframe loading Teams', async (t) => {
    const { wc, submissions, answers, fills } = setUpRemember(t);
    answers.next = null;
    await signInInFrame(wc, submissions);
    wc.frameGo(TEAMS, 8);
    wc.frameGo(LOGIN);
    await settle();
    assert.strictEqual(fills(), 0);
  });

  const SIGNED_OUT = 'https://login.microsoftonline.com/common/oauth2/v2.0/logoutsession';

  for (const [how, url] of [
    ['the signed-out page', SIGNED_OUT],
    ['a sign-out on login.microsoft.com', 'https://login.microsoft.com/common/oauth2/v2.0/logout'],
    ['a sign-out on login.live.com', 'https://login.live.com/oidc_logout.srf'],
    ['a federated sign-out on an extra host', 'https://adfs.example.org/adfs/ls/?wa=wsignout1.0'],
    ['the window being blanked', 'about:blank'],
  ]) {
    it(`forgets it on ${how}`, async (t) => {
      const { open, signIn, wc, fills } = setUpRemember(t, { extraHosts: ['example.org'] });
      await signIn('secret');
      wc.go(url);
      await open();
      await settle();
      assert.strictEqual(fills(), 0);
    });
  }

  it('forgets it on a sign-out inside an iframe', async (t) => {
    const { open, signIn, wc, fills } = setUpRemember(t, { extraHosts: ['example.org'] });
    await signIn('secret');
    wc.frameGo('https://adfs.example.org/adfs/ls/?wa=wsignout1.0');
    await open();
    await settle();
    assert.strictEqual(fills(), 0);
  });

  // Another page of the app, such as the second window or an in-app tab.
  function otherPage(app, session) {
    const contents = new EventEmitter();
    contents.session = session;
    app.emit('web-contents-created', {}, contents);
    return contents;
  }

  for (const [where, event] of [
    ['another window of the same session', 'did-navigate'],
    ['an iframe in another window of the same session', 'did-frame-navigate'],
  ]) {
    it(`forgets it on a sign-out in ${where}`, async (t) => {
      const { open, signIn, wc, app, fills } = setUpRemember(t);
      await signIn('secret');
      otherPage(app, wc.session).emit(event, {}, SIGNED_OUT);
      await open();
      await settle();
      assert.strictEqual(fills(), 0);
    });
  }

  it('cancels an in-flight fill and auto-submit when another window signs out', async (t) => {
    const { signIn, wc, app, submissions } = setUpRemember(t, { autoSubmit: true });
    await signIn('secret');
    wc.go(LOGIN);
    const page = frameOf(wc);
    const run = page.executeJavaScript;
    let signedOut = false;
    page.executeJavaScript = async (script) => {
      const result = await run(script);
      // Sign out in another window right as the fill reports ready.
      if (result === 'ready' && !signedOut) {
        signedOut = true;
        otherPage(app, wc.session).emit('did-navigate', {}, SIGNED_OUT);
      }
      return result;
    };
    await until(() => signedOut);
    await settle();
    assert.strictEqual(submissions.length, 1);
    assert.strictEqual(page.password.value, '');
  });

  it('stops a running fill script when another window signs out', async (t) => {
    const { open, signIn, wc, app } = setUpRemember(t);
    await signIn('secret');
    const page = await open();
    await until(() => page.password.value === 'secret');
    otherPage(app, wc.session).emit('did-navigate', {}, SIGNED_OUT);
    await settle();
    assert.strictEqual(page.password.value, '');
  });

  it('stops watching other pages once the window is destroyed', (t) => {
    const { wc, app } = setUpRemember(t);
    const { session } = wc;
    // As Electron does: a destroyed window's contents cannot be read.
    Object.defineProperty(wc, 'session', { get: () => { throw new TypeError('Object has been destroyed'); } });
    wc.emit('destroyed');
    assert.doesNotThrow(() => otherPage(app, session));
    assert.strictEqual(app.listenerCount('web-contents-created'), 0);
  });

  for (const [what, url, sameSession] of [
    ['a sign-out in another session', SIGNED_OUT, false],
    ['a blank pop-out', 'about:blank', true],
    ['a logout path outside the login hosts', 'https://teams.cloud.microsoft/v2/logout', true],
  ]) {
    it(`keeps it on ${what}`, async (t) => {
      const { open, signIn, wc, app } = setUpRemember(t);
      await signIn('secret');
      otherPage(app, sameSession ? wc.session : {}).emit('did-navigate', {}, url);
      const page = await open();
      await until(() => page.password.value === 'secret');
      assert.strictEqual(page.password.value, 'secret');
    });
  }

  it('does not submit it again after a sign-out, with autoSubmit', async (t) => {
    const { open, signIn, wc, submissions, clock } = setUpRemember(t, { autoSubmit: true });
    await signIn('secret');
    // A stay on Teams, which would allow the next sign-in to submit by itself.
    clock.now += 120_000;
    wc.go(SIGNED_OUT);
    await open();
    await settle();
    assert.strictEqual(submissions.length, 1);
  });

  it('forgets a remembered password once it is rejected', async (t) => {
    const { open, signIn, answers, fills, wc } = setUpRemember(t);
    await signIn('old');
    const page = await open();
    await until(() => page.password.value === 'old');
    answers.next = LOGIN;
    const before = fills();
    page.clickSignIn();
    await until(() => frameOf(wc) !== page);
    await settle();
    assert.strictEqual(fills(), before);
  });

  it('submits it once by itself with autoSubmit', async (t) => {
    const { open, signIn, submissions, clock, wc } = setUpRemember(t, { autoSubmit: true });
    await signIn('secret');
    await open();
    await until(() => submissions.length === 2 && frameOf(wc).url === TEAMS);
    assert.strictEqual(submissions[1].password, 'secret');

    // Asked again right away: filled in, but left to the user.
    clock.now += 5000;
    const page = await open();
    await until(() => page.password.value === 'secret');
    await settle();
    assert.strictEqual(submissions.length, 2);
  });

  it('leaves a field the user is typing in alone', async (t) => {
    const { open, signIn } = setUpRemember(t);
    await signIn('secret');
    const page = await open();
    await until(() => page.password.value === 'secret');
    page.typePassword('something else');
    await settle();
    assert.strictEqual(page.password.value, 'something else');
  });

  it('is left out when a password command is set', async (t) => {
    const { open, signIn, logged } = setUpRemember(t, { passwordCommand: 'echo from-command' });
    await signIn('typed');
    const page = await open();
    await until(() => page.password.value === 'from-command');
    assert.ok(!logged().includes('Password remembered'));
  });
});
