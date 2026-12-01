'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');

const {
  OPENER_MATCHED_WEB_PREFERENCES,
  inAppLinkWindowOptions,
} = require('../../app/mainAppWindow/openerWebPreferences');

const SECURE_UNSANDBOXED = { sandbox: false, contextIsolation: true, nodeIntegration: false };

describe('openerWebPreferences', () => {
  it('matches the unsandboxed opener and keeps isolation on, with no preload', () => {
    assert.deepStrictEqual({ ...OPENER_MATCHED_WEB_PREFERENCES }, SECURE_UNSANDBOXED);
    assert.ok(Object.isFrozen(OPENER_MATCHED_WEB_PREFERENCES));
  });

  // #3284: Ctrl+click app sign-in popups stayed blank on Electron 45 because
  // they were sandboxed unlike the Teams window and lost window.opener.
  it('opens in-app links as a modal child sandboxed like its opener', () => {
    const parent = {};
    const options = inAppLinkWindowOptions(parent);

    assert.strictEqual(options.parent, parent);
    assert.strictEqual(options.modal, true);
    assert.strictEqual(options.useContentSize, true);
    assert.deepStrictEqual(options.webPreferences, SECURE_UNSANDBOXED);
  });

  it('hands out a fresh webPreferences object each time', () => {
    const first = inAppLinkWindowOptions({});
    first.webPreferences.sandbox = true;

    assert.strictEqual(inAppLinkWindowOptions({}).webPreferences.sandbox, false);
    assert.notStrictEqual(first.webPreferences, OPENER_MATCHED_WEB_PREFERENCES);
  });
});
