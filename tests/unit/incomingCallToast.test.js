'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

const electronPath = require.resolve('electron');
const toastPath = require.resolve('../../app/incomingCallToast');

let windows;
let loadResult;

beforeEach(() => {
	windows = [];
	loadResult = () => Promise.resolve();
	require.cache[electronPath] = {
		id: electronPath,
		filename: electronPath,
		loaded: true,
		exports: {
			ipcMain: { on() {}, once() {} },
			BrowserWindow: class {
				constructor() {
					this.webContents = new EventEmitter();
					this.loads = 0;
					this.hidden = 0;
					this.destroyed = false;
					windows.push(this);
				}
				loadFile() { this.loads += 1; return loadResult(); }
				hide() { this.hidden += 1; }
				isDestroyed() { return this.destroyed; }
			},
		},
	};
	delete require.cache[toastPath];
});

afterEach(() => {
	delete require.cache[toastPath];
	delete require.cache[electronPath];
});

describe('IncomingCallToast', () => {
	it('hides and reloads the toast page when its renderer dies', () => {
		const IncomingCallToast = require(toastPath);
		new IncomingCallToast(() => {});
		const [win] = windows;
		assert.strictEqual(win.loads, 1);
		win.webContents.emit('render-process-gone', {}, { reason: 'oom' });
		assert.strictEqual(win.hidden, 1);
		assert.strictEqual(win.loads, 2);
	});

	it('does not let a failed reload reject unhandled', async () => {
		const IncomingCallToast = require(toastPath);
		new IncomingCallToast(() => {});
		let unhandled = null;
		const onUnhandled = (reason) => { unhandled = reason; };
		process.on('unhandledRejection', onUnhandled);
		try {
			loadResult = () => Promise.reject(new Error('ERR_ABORTED'));
			windows[0].webContents.emit('render-process-gone', {}, { reason: 'crashed' });
			await new Promise((resolve) => setTimeout(resolve, 20));
			assert.strictEqual(unhandled, null);
		} finally {
			process.off('unhandledRejection', onUnhandled);
		}
	});

	it('leaves a destroyed window alone', () => {
		const IncomingCallToast = require(toastPath);
		new IncomingCallToast(() => {});
		const [win] = windows;
		win.destroyed = true;
		win.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
		assert.strictEqual(win.loads, 1);
	});
});
