'use strict';

const { describe, it, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const {
  openHiddenAuthWindow,
  HIDDEN_AUTH_WINDOW_TIMEOUT_MS,
  REJECTED_LOAD_GRACE_MS,
} = require('../../app/mainAppWindow/hiddenAuthWindow');
const { captureConsole } = require('./helpers/captureConsole');

// The hidden sign-in window has to go away however its load ends, and its
// failures must never reach the log with the sign-in URL in them.

const SECRET_URL = 'https://login.example.test/authorize?login_hint=jane@example.test&state=s3cret';

const logs = captureConsole();

function fakeWindow(loadResult = new Promise(() => {})) {
  const child = new EventEmitter();
  child.destroyed = 0;
  child.isDestroyed = () => child.destroyed > 0;
  child.destroy = () => {
    child.destroyed += 1;
    child.emit('closed');
  };
  child.loadURL = (url) => {
    child.loaded = url;
    return loadResult;
  };
  child.webContents = new EventEmitter();
  child.webContents.session = new EventEmitter();
  return child;
}

function open(loadResult) {
  const child = fakeWindow(loadResult);
  openHiddenAuthWindow(() => child, SECRET_URL);
  return child;
}

function download(child, sourceContents = child.webContents) {
  const item = { cancelled: false, cancel() { this.cancelled = true; } };
  child.webContents.session.emit('will-download', {}, item, sourceContents);
  return item;
}

function assertNoUrlLogged() {
  const text = JSON.stringify(logs);
  assert.ok(!text.includes('login.example.test'));
  assert.ok(!text.includes('jane@example.test'));
  assert.ok(!text.includes('s3cret'));
}

describe('openHiddenAuthWindow', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
  afterEach(() => mock.timers.reset());

  it('loads the requested URL in the window', () => {
    assert.strictEqual(open().loaded, SECRET_URL);
  });

  it('destroys the window on ready-to-show', () => {
    const child = open();
    child.emit('ready-to-show');
    assert.strictEqual(child.destroyed, 1);
  });

  it('destroys the window when the main frame fails to load', () => {
    const child = open();
    child.webContents.emit('did-fail-load', {}, -102, 'ERR_CONNECTION_REFUSED', SECRET_URL, true);
    assert.strictEqual(child.destroyed, 1);
  });

  it('keeps the window when only a subframe fails to load', () => {
    const child = open();
    child.webContents.emit('did-fail-load', {}, -102, 'ERR_CONNECTION_REFUSED', SECRET_URL, false);
    assert.strictEqual(child.destroyed, 0);
  });

  it('keeps the window when the main frame navigation is only superseded', () => {
    const child = open();
    child.webContents.emit('did-fail-load', {}, -3, 'ERR_ABORTED', SECRET_URL, true);
    assert.strictEqual(child.destroyed, 0);
  });

  it('destroys the window once the timeout passes, and not before', () => {
    const child = open();
    mock.timers.tick(HIDDEN_AUTH_WINDOW_TIMEOUT_MS - 1);
    assert.strictEqual(child.destroyed, 0);
    mock.timers.tick(1);
    assert.strictEqual(child.destroyed, 1);
  });

  it('destroys the window and logs only the code when the load rejects', async () => {
    const error = new Error(`ERR_FAILED (-2) loading '${SECRET_URL}'`);
    error.code = 'ERR_FAILED';
    const child = open(Promise.reject(error));
    await new Promise(setImmediate);
    assert.strictEqual(child.destroyed, 0);
    mock.timers.tick(REJECTED_LOAD_GRACE_MS);
    assert.strictEqual(child.destroyed, 1);
    assert.deepStrictEqual(logs.map((l) => l.args), [
      ['[AUTH] Hidden sign-in window load failed', { code: 'ERR_FAILED' }],
    ]);
    assertNoUrlLogged();
  });

  it('keeps the window when the load rejects only because it was superseded', async () => {
    const error = new Error(`ERR_ABORTED (-3) loading '${SECRET_URL}'`);
    error.code = 'ERR_ABORTED';
    const child = open(Promise.reject(error));
    await new Promise(setImmediate);
    assert.strictEqual(child.destroyed, 0);
    assertNoUrlLogged();
  });

  it('destroys the window only once when several exits fire', () => {
    const child = open();
    child.emit('ready-to-show');
    child.webContents.emit('did-fail-load', {}, -2, 'ERR_FAILED', SECRET_URL, true);
    mock.timers.tick(HIDDEN_AUTH_WINDOW_TIMEOUT_MS);
    assert.strictEqual(child.destroyed, 1);
  });

  it('does not destroy again after the window closed on its own', () => {
    const child = open();
    child.destroy();
    mock.timers.tick(HIDDEN_AUTH_WINDOW_TIMEOUT_MS);
    assert.strictEqual(child.destroyed, 1);
  });

  it('cancels a download started by the hidden window and closes it', () => {
    const child = open();
    assert.strictEqual(download(child).cancelled, true);
    assert.strictEqual(child.destroyed, 1);
  });

  it('cancels the download that follows a rejected load', async () => {
    const error = new Error(`ERR_FAILED (-2) loading '${SECRET_URL}'`);
    error.code = 'ERR_FAILED';
    const child = open(Promise.reject(error));
    await new Promise(setImmediate);
    assert.strictEqual(download(child).cancelled, true);
    assert.strictEqual(child.destroyed, 1);
  });

  it('does not wait for the grace period when the main frame failed first', async () => {
    const error = new Error(`ERR_CONNECTION_REFUSED (-102) loading '${SECRET_URL}'`);
    error.code = 'ERR_CONNECTION_REFUSED';
    const child = open(Promise.reject(error));
    child.webContents.emit('did-fail-load', {}, -102, 'ERR_CONNECTION_REFUSED', SECRET_URL, true);
    await new Promise(setImmediate);
    mock.timers.tick(HIDDEN_AUTH_WINDOW_TIMEOUT_MS);
    assert.strictEqual(child.destroyed, 1);
  });

  it('leaves a download from another window alone', () => {
    const child = open();
    assert.strictEqual(download(child, new EventEmitter()).cancelled, false);
  });

  it('stops listening for downloads once the window is gone', () => {
    const child = open();
    child.emit('ready-to-show');
    assert.strictEqual(child.webContents.session.listenerCount('will-download'), 0);
  });
});
