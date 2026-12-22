'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { EventEmitter } = require('node:events');
const vm = require('node:vm');

const {
  OPENER_MATCHED_WEB_PREFERENCES,
  IN_APP_SIGN_IN_HOSTS,
  isInAppSignInUrl,
  inAppLinkWindowOptions,
  lockInAppSignInWindow,
} = require('../../app/mainAppWindow/openerWebPreferences');
const { SIGN_IN_HOSTS } = require('../../app/helpers/teamsHosts');

const SECURE_UNSANDBOXED = { sandbox: false, contextIsolation: true, nodeIntegration: false };
const SIGN_IN_URL = 'https://eu.azchatops.visualstudio.com/signin?x=1';
const OTHER_URL = 'https://example.com/page';

describe('openerWebPreferences', () => {
  it('matches the unsandboxed opener and keeps isolation on, with no preload', () => {
    assert.deepStrictEqual({ ...OPENER_MATCHED_WEB_PREFERENCES }, SECURE_UNSANDBOXED);
    assert.ok(Object.isFrozen(OPENER_MATCHED_WEB_PREFERENCES));
  });

  it('allows the chat-ops app host and the Microsoft sign-in hosts only', () => {
    assert.deepStrictEqual([...IN_APP_SIGN_IN_HOSTS], ['azchatops.visualstudio.com', ...SIGN_IN_HOSTS]);
    assert.ok(Object.isFrozen(IN_APP_SIGN_IN_HOSTS));
  });

  it('recognises https sign-in URLs, at any subdomain depth', () => {
    assert.ok(isInAppSignInUrl(SIGN_IN_URL));
    assert.ok(isInAppSignInUrl('https://azchatops.visualstudio.com/'));
    assert.ok(isInAppSignInUrl('https://login.microsoftonline.com/common/oauth2'));
  });

  it('rejects other hosts, look-alikes, MCAS proxies, plain http and junk', () => {
    for (const url of [
      OTHER_URL,
      'https://dev.azure.com/org',
      'https://azchatops.visualstudio.com.evil.example/',
      'https://evilazchatops.visualstudio.com/',
      'https://login.microsoftonline.com.mcas.ms/',
      'http://azchatops.visualstudio.com/',
      'about:blank',
      'not a url',
      undefined,
    ]) {
      assert.strictEqual(isInAppSignInUrl(url), false, String(url));
    }
  });

  // #3284: Ctrl+click app sign-in popups stayed blank on Electron 45 because
  // they were sandboxed unlike the Teams window and lost window.opener.
  it('opens a sign-in link as a modal child sandboxed like its opener', () => {
    const parent = {};
    const options = inAppLinkWindowOptions(parent, SIGN_IN_URL);

    assert.strictEqual(options.parent, parent);
    assert.strictEqual(options.modal, true);
    assert.strictEqual(options.useContentSize, true);
    assert.deepStrictEqual(options.webPreferences, SECURE_UNSANDBOXED);
  });

  it('leaves every other in-app link on the sandboxed default', () => {
    const parent = {};
    const options = inAppLinkWindowOptions(parent, OTHER_URL);

    assert.deepStrictEqual(options, { modal: true, useContentSize: true, parent });
  });

  it('hands out a fresh webPreferences object each time', () => {
    const first = inAppLinkWindowOptions({}, SIGN_IN_URL);
    first.webPreferences.sandbox = true;

    assert.strictEqual(inAppLinkWindowOptions({}, SIGN_IN_URL).webPreferences.sandbox, false);
    assert.notStrictEqual(first.webPreferences, OPENER_MATCHED_WEB_PREFERENCES);
  });
});

describe('lockInAppSignInWindow', () => {
  function lockedWebContents() {
    const webContents = new EventEmitter();
    webContents.setWindowOpenHandler = (handler) => {
      webContents.openHandler = handler;
    };
    lockInAppSignInWindow(webContents);
    return webContents;
  }

  function isBlocked(webContents, eventName, url) {
    let prevented = false;
    webContents.emit(eventName, { preventDefault: () => { prevented = true; } }, url);
    return prevented;
  }

  for (const eventName of ['will-navigate', 'will-redirect']) {
    it(`keeps ${eventName} on the sign-in hosts`, () => {
      const webContents = lockedWebContents();

      assert.strictEqual(isBlocked(webContents, eventName, 'https://login.microsoftonline.com/x'), false);
      assert.strictEqual(isBlocked(webContents, eventName, SIGN_IN_URL), false);
      assert.strictEqual(isBlocked(webContents, eventName, OTHER_URL), true);
    });
  }

  it('denies every popup the sign-in window opens', () => {
    const webContents = lockedWebContents();

    assert.deepStrictEqual(webContents.openHandler({ url: SIGN_IN_URL }), { action: 'deny' });
  });
});

// Source-text assertions, as app/mainAppWindow/index.js requires the electron
// runtime: without this wiring the helpers above protect nothing.
describe('mainAppWindow wiring of in-app sign-in popups', () => {
  const source = readFileSync(join(__dirname, '..', '..', 'app', 'mainAppWindow', 'index.js'), 'utf8');

  it('secureOpenLink passes the link URL to inAppLinkWindowOptions', () => {
    const fn = source.match(/function secureOpenLink\(details, opener\) \{[\s\S]*?\n\}/)?.[0];
    assert.ok(fn, 'secureOpenLink(details, opener) not found');
    assert.match(fn, /overrideBrowserWindowOptions: inAppLinkWindowOptions\(opener, details\.url\)/);
  });

  // GHSA-6qcf: the page shares the Teams session, so the dialog has to say so.
  it('warns that an allowed link opens with the Microsoft sign-in', () => {
    const fn = source.match(/function getLinkAction\(url, opener\) \{[\s\S]*?\n\}/)?.[0];
    assert.ok(fn, 'getLinkAction(url, opener) not found');
    assert.match(fn, /message: `Open \$\{linkOriginForDialog\(url\)\} in your browser or inside Teams for Linux\?`/);
    assert.match(source, /const action = getLinkAction\(details\.url, opener\);/);
    assert.match(fn, /opens with your Microsoft sign-in/);
    assert.match(fn, /Only open links you trust there/);
    assert.match(fn, /buttons: \["Open in browser", "Open in Teams", "Deny"\],/);
    assert.match(fn, /defaultId: 0,\s*cancelId: 2,/);
    assert.match(fn, /If you are not sure, choose Open in browser\./);
  });

  it('maps the Ctrl+click dialog buttons to the browser, the app and nothing', () => {
    const fn = source.match(/function getLinkAction\(url, opener\) \{[\s\S]*?\n\}/)?.[0];
    assert.ok(fn, 'getLinkAction(url, opener) not found');
    const cases = [
      { control: true, button: 0, shown: 1, action: 0 },
      { control: true, button: 1, shown: 1, action: 1 },
      { control: true, button: 2, shown: 1, action: 2 },
      { control: false, button: 1, shown: 0, action: 0 },
    ];
    for (const { control, button, shown, action } of cases) {
      const context = {
        window: {},
        shown: 0,
        dialog: { showMessageBoxSync: () => { context.shown++; return button; } },
        linkOriginForDialog: () => 'https://example.com',
      };
      vm.runInNewContext(
        `let isControlPressed = ${control};\n${fn}\nthis.action = getLinkAction('https://example.com/page');\nthis.stillPressed = isControlPressed;`,
        context,
      );
      assert.equal(context.shown, shown);
      assert.equal(context.action, action, `control ${control}, button ${button}`);
      assert.equal(context.stillPressed, false);
    }
  });

  it('locks sign-in popups from did-create-window', () => {
    const handler = source.match(/on\("did-create-window", \(child, details\) => \{[\s\S]*?\n {2}\}\);/)?.[0];
    assert.ok(handler, 'did-create-window handler not found');
    assert.match(handler, /isInAppSignInUrl\(details\.url\)\) \{\s*lockInAppSignInWindow\(child\.webContents\);/);
  });

  // With multiAccount on, the profile manager's did-create-window listener runs
  // last and would replace the lock's deny handler with the profile policy.
  it('keeps the lock when the profile manager tracks the popup', () => {
    const manager = readFileSync(join(__dirname, '..', '..', 'app', 'mainAppWindow', 'profileViewManager.js'), 'utf8');
    const fn = manager.match(/#trackDescendant\(webContents, owner, details\) \{[\s\S]*?\n {2}\}/)?.[0];
    assert.ok(fn, '#trackDescendant not found');
    const lock = fn.search(/if \(owner\.root && isInAppSignInUrl\(details\?\.url\)\) \{\s*lockInAppSignInWindow\(webContents\);\s*return;/);
    assert.ok(lock > -1, 'sign-in popups are not locked');
    assert.ok(lock < fn.indexOf('this.#bindWindowOpenHandler('), 'the lock must come before the profile policy');
  });
});
