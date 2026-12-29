'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { installIpcSecurity } = require('../../app/security/ipcSecurity');

const electronPath = require.resolve('electron');
const pickerPath = require.resolve('../../app/webauthn/keyPicker');
const pickerPageUrl = pathToFileURL(path.join(__dirname, '..', '..', 'app', 'webauthn', 'keyPicker.html')).href;

const CHANNEL = 'webauthn:key-chosen';
const KEYS = [
	{ path: '/dev/hidraw3', label: 'Acme Key' },
	{ path: '/dev/hidraw7', label: 'Acme Key' },
];

let ipcMain;
let windows;
let loadError;
let logged;
let originalInfo;

/** Stand-in for a BrowserWindow: only what keyPicker.js actually touches. */
class MockBrowserWindow extends EventEmitter {
	constructor(options) {
		super();
		this.options = options;
		this.shown = false;
		this.destroyed = false;
		this.webContents = new EventEmitter();
		this.webContents.scripts = [];
		this.webContents.executeJavaScript = async (code) => { this.webContents.scripts.push(code); };
		windows.push(this);
	}

	async loadFile(file) {
		this.loadedFile = file;
		if (loadError) throw loadError;
		this.webContents.emit('dom-ready');
		this.emit('ready-to-show');
	}

	show() { this.shown = true; }
	focus() {}
	isDestroyed() { return this.destroyed; }

	close() {
		if (this.destroyed) return;
		this.destroyed = true;
		this.emit('closed');
	}
}

beforeEach(() => {
	windows = [];
	loadError = undefined;
	logged = [];
	ipcMain = new EventEmitter();
	ipcMain.handle = () => {};
	// The real app wraps ipcMain before any module registers on it, so test
	// through the allowlist, not past it.
	installIpcSecurity(ipcMain, { error() {}, warn() {} });
	require.cache[electronPath] = {
		id: electronPath,
		filename: electronPath,
		loaded: true,
		exports: { ipcMain, BrowserWindow: MockBrowserWindow },
	};
	delete require.cache[pickerPath];
	originalInfo = console.info;
	console.info = (...args) => logged.push(args);
});

afterEach(() => {
	delete require.cache[electronPath];
	delete require.cache[pickerPath];
	console.info = originalInfo;
});

const chooseKey = (timeoutMs = 60_000) => require('../../app/webauthn/keyPicker').chooseKey(KEYS, timeoutMs);

const send = (win, index, url = pickerPageUrl) =>
	ipcMain.emit(CHANNEL, { sender: win.webContents, senderFrame: { url } }, index);

describe('WebAuthn key picker', () => {
	it('shows its own page, isolated and sandboxed, with the keys filled in', async () => {
		const choice = chooseKey();
		const [win] = windows;

		assert.strictEqual(path.basename(win.loadedFile), 'keyPicker.html');
		assert.strictEqual(path.basename(win.options.webPreferences.preload), 'keyPickerPreload.js');
		assert.strictEqual(win.options.webPreferences.contextIsolation, true);
		assert.strictEqual(win.options.webPreferences.sandbox, true);
		assert.strictEqual(win.options.webPreferences.nodeIntegration, false);
		assert.strictEqual(win.options.parent, null);
		assert.strictEqual(win.shown, true);
		assert.deepStrictEqual(win.webContents.scripts, [`showKeys(${JSON.stringify(KEYS)})`]);

		win.close();
		await choice;
	});

	it('resolves with the key the user picked and cleans up', async () => {
		const choice = chooseKey();
		send(windows[0], 1);

		assert.strictEqual(await choice, KEYS[1]);
		assert.strictEqual(windows[0].isDestroyed(), true);
		assert.strictEqual(ipcMain.listenerCount(CHANNEL), 0);
	});

	for (const [what, act] of [
		['Cancel', (win) => send(win, null)],
		['closing the window', (win) => win.close()],
		['an index that is not in the list', (win) => send(win, 5)],
	]) {
		it(`treats ${what} as a cancel`, async () => {
			const choice = chooseKey();
			act(windows[0]);

			assert.strictEqual(await choice, null);
			assert.strictEqual(ipcMain.listenerCount(CHANNEL), 0);
		});
	}

	it('ignores a choice from another window or from a web page', async () => {
		const first = chooseKey();
		const second = chooseKey();
		send(windows[1], 0);
		send(windows[0], 0, 'https://teams.microsoft.com/');

		assert.strictEqual(await second, KEYS[0]);
		assert.strictEqual(windows[0].isDestroyed(), false);

		send(windows[0], 1);
		assert.strictEqual(await first, KEYS[1]);
	});

	it('closes and rejects when nobody chooses in time', async (t) => {
		t.mock.timers.enable({ apis: ['setTimeout'] });
		const choice = chooseKey(20_000);
		t.mock.timers.tick(20_000);

		await assert.rejects(choice, /timed out waiting for a security key to be chosen/);
		assert.strictEqual(windows[0].isDestroyed(), true);
		assert.strictEqual(ipcMain.listenerCount(CHANNEL), 0);
	});

	it('rejects instead of hanging when the page fails to load', async () => {
		loadError = new Error('ERR_FILE_NOT_FOUND loading /home/someone/keyPicker.html');

		await assert.rejects(chooseKey(), { message: 'security key picker failed to load' });
		assert.strictEqual(windows[0].isDestroyed(), true);
	});

	it('logs neither the names nor the paths of the keys', async () => {
		const choice = chooseKey();
		send(windows[0], 0);
		await choice;

		assert.doesNotMatch(JSON.stringify(logged), /Acme|hidraw/);
	});
});
