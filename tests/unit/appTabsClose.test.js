'use strict';

// Closing an app tab must let the page object (an unsent Outlook draft, an
// unsaved document): the close waits for beforeunload, the user is asked to
// leave or stay, and the tab leaves the bar only once its webContents is
// destroyed. AppTabsManager runs against stub Electron objects here.

const { describe, it, beforeEach, before, after } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

const electronPath = require.resolve('electron');
const managerPath = require.resolve('../../app/appTabs');

let views;
let dialogAnswer;
let dialogCalls;

function fakeWebContents() {
	const wc = new EventEmitter();
	let destroyed = false;
	wc.closeCalls = [];
	wc.sent = [];
	wc.session = {};
	wc.navigationHistory = { canGoBack: () => false, canGoForward: () => false, goBack() {}, goForward() {} };
	wc.isDestroyed = () => destroyed;
	wc.close = (options) => wc.closeCalls.push(options);
	wc.loadURL = () => Promise.resolve();
	wc.loadFile = () => Promise.resolve();
	wc.focus = () => {};
	wc.send = (channel, payload) => wc.sent.push({ channel, payload });
	wc.setWindowOpenHandler = (handler) => { wc.openHandler = handler; };
	wc.reload = () => {};
	wc.reloadIgnoringCache = () => {};
	wc.insertCSS = () => Promise.resolve('css-key');
	wc.removeInsertedCSS = () => Promise.resolve();
	// What Electron does once the page has really closed.
	wc.simulateDestroyed = () => {
		destroyed = true;
		wc.emit('destroyed');
	};
	return wc;
}

class FakeView {
	constructor(options) {
		this.options = options;
		this.webContents = fakeWebContents();
		this.visible = true;
		views.push(this);
	}
	setVisible(visible) {
		this.visible = visible;
	}
	setBounds() {}
}

function fakeWindow() {
	const window = new EventEmitter();
	window.webContents = fakeWebContents();
	window.contentView = new EventEmitter();
	window.contentView.addChildView = () => {};
	window.contentView.removeChildView = () => {};
	window.getContentSize = () => [1200, 800];
	window.isDestroyed = () => false;
	window.visible = true;
	window.isVisible = () => window.visible;
	window.show = () => { window.visible = true; };
	window.closeCalls = 0;
	window.close = () => { window.closeCalls += 1; };
	return window;
}

function barState() {
	const bar = views.find((view) => view.options.webPreferences.preload);
	const states = bar.webContents.sent.filter((message) => message.channel === 'app-tabs-state');
	return states.at(-1).payload;
}

function tabIds() {
	return barState().tabs.map((tab) => tab.id);
}

describe('AppTabsManager tab close', () => {
	let AppTabsManager;
	let window;
	let manager;

	before(() => {
		require.cache[electronPath] = {
			id: electronPath,
			filename: electronPath,
			loaded: true,
			exports: {
				WebContentsView: FakeView,
				ipcMain: { on() {}, removeListener() {} },
				shell: { openExternal: () => Promise.resolve() },
				dialog: {
					showMessageBoxSync: (parent, options) => {
						dialogCalls.push({ parent, options });
						return dialogAnswer;
					},
				},
			},
		};
		delete require.cache[managerPath];
		({ AppTabsManager } = require(managerPath));
	});

	after(() => {
		delete require.cache[electronPath];
		delete require.cache[managerPath];
	});

	let quitsOnClose;
	let quitCancelled;

	beforeEach(() => {
		views = [];
		dialogAnswer = 1;
		dialogCalls = [];
		quitsOnClose = false;
		quitCancelled = 0;
		window = fakeWindow();
		manager = new AppTabsManager(window, {
			openExternal: () => {},
			quitsOnClose: () => quitsOnClose,
			onQuitCancelled: () => { quitCancelled += 1; },
		});
	});

	// What BrowserWindow does when it is asked to close.
	function emitWindowClose() {
		let prevented = false;
		window.emit('close', { preventDefault: () => { prevented = true; } });
		return prevented;
	}

	const flush = () => new Promise((resolve) => setImmediate(resolve));

	function openTab(url) {
		manager.open(url);
		return views.filter((view) => !view.options.webPreferences.preload).at(-1);
	}

	it('asks the page to run beforeunload instead of closing it outright', () => {
		const outlook = openTab('https://outlook.office.com/mail/');
		manager.close('app-1');
		assert.deepStrictEqual(outlook.webContents.closeCalls, [{ waitForBeforeUnload: true }]);
	});

	it('keeps the tab in the bar until its webContents is destroyed', () => {
		const outlook = openTab('https://outlook.office.com/mail/');
		manager.close('app-1');
		assert.deepStrictEqual(tabIds(), ['teams', 'app-1']);

		outlook.webContents.simulateDestroyed();
		assert.deepStrictEqual(tabIds(), ['teams']);
		assert.strictEqual(barState().activeId, 'teams');
	});

	it('lets the close go ahead when the user chooses Leave', () => {
		const outlook = openTab('https://outlook.office.com/mail/');
		dialogAnswer = 0;
		let prevented = false;
		outlook.webContents.emit('will-prevent-unload', { preventDefault: () => { prevented = true; } });

		assert.strictEqual(dialogCalls.length, 1);
		assert.strictEqual(dialogCalls[0].parent, window);
		assert.deepStrictEqual(dialogCalls[0].options.buttons, ['Leave', 'Stay']);
		assert.strictEqual(prevented, true);
	});

	// Outlook's pop-out compose: without a prompt, Electron cancels the close
	// of a popup with an unsent draft silently and the window looks stuck.
	it('asks before closing a pop-out with unsaved work, in the pop-out', () => {
		const listed = new AppTabsManager(fakeWindow(), {
			hosts: new Set(['outlook.office.com']),
			openExternal: () => {},
		});
		listed.open('https://outlook.office.com/mail/');
		const tab = views.filter((view) => !view.options.webPreferences.preload).at(-1);
		const popup = { webContents: fakeWebContents(), show() {}, destroy() {} };
		popup.webContents.opener = { origin: 'https://outlook.office.com' };
		tab.webContents.emit('did-create-window', popup, { url: 'about:blank' });

		const unload = () => {
			let prevented = false;
			popup.webContents.emit('will-prevent-unload', { preventDefault: () => { prevented = true; } });
			return prevented;
		};
		dialogAnswer = 1;
		assert.strictEqual(unload(), false);
		dialogAnswer = 0;
		assert.strictEqual(unload(), true);
		assert.strictEqual(dialogCalls.length, 2);
		assert.strictEqual(dialogCalls[0].parent, popup);

		// While quitting, quitGuard has already let the page unload: no prompt.
		popup.webContents.emit('will-prevent-unload', { defaultPrevented: true, preventDefault() {} });
		assert.strictEqual(dialogCalls.length, 2);
	});

	it('keeps the tab and its page when the user chooses Stay', () => {
		const outlook = openTab('https://outlook.office.com/mail/');
		manager.close('app-1');
		dialogAnswer = 1;
		let prevented = false;
		outlook.webContents.emit('will-prevent-unload', { preventDefault: () => { prevented = true; } });

		assert.strictEqual(prevented, false);
		assert.strictEqual(outlook.webContents.isDestroyed(), false);
		assert.deepStrictEqual(tabIds(), ['teams', 'app-1']);
	});

	it('brings a background tab to the front before asking', () => {
		const outlook = openTab('https://outlook.office.com/mail/');
		openTab('https://contoso.sharepoint.com/sites/team');
		assert.strictEqual(barState().activeId, 'app-2');

		outlook.webContents.emit('will-prevent-unload', { preventDefault() {} });
		assert.strictEqual(barState().activeId, 'app-1');
		assert.strictEqual(outlook.visible, true);
	});

	it('falls back to the tab on the left once the active tab has closed', () => {
		openTab('https://outlook.office.com/mail/');
		const sharepoint = openTab('https://contoso.sharepoint.com/sites/team');
		manager.close('app-2');
		sharepoint.webContents.simulateDestroyed();
		assert.deepStrictEqual(tabIds(), ['teams', 'app-1']);
		assert.strictEqual(barState().activeId, 'app-1');
	});

	describe('when the window closes', () => {
		it('lets a close that only hides to the tray through', () => {
			openTab('https://outlook.office.com/mail/');
			assert.strictEqual(emitWindowClose(), false);
		});

		it('lets a quit with no tabs open through', () => {
			quitsOnClose = true;
			assert.strictEqual(emitWindowClose(), false);
		});

		it('asks every tab to unload before letting a quit go ahead', async () => {
			const outlook = openTab('https://outlook.office.com/mail/');
			const sharepoint = openTab('https://contoso.sharepoint.com/sites/team');
			quitsOnClose = true;

			assert.strictEqual(emitWindowClose(), true);
			assert.deepStrictEqual(outlook.webContents.closeCalls, [{ waitForBeforeUnload: true }]);
			outlook.webContents.simulateDestroyed();
			await flush();
			assert.deepStrictEqual(sharepoint.webContents.closeCalls, [{ waitForBeforeUnload: true }]);
			assert.strictEqual(window.closeCalls, 0);

			sharepoint.webContents.simulateDestroyed();
			await flush();
			assert.strictEqual(window.closeCalls, 1);
			// The repeated close is let through.
			assert.strictEqual(emitWindowClose(), false);
			assert.strictEqual(quitCancelled, 0);
		});

		it('cancels the quit and shows the window when the user chooses Stay', async () => {
			const outlook = openTab('https://outlook.office.com/mail/');
			quitsOnClose = true;
			window.visible = false;

			assert.strictEqual(emitWindowClose(), true);
			dialogAnswer = 1;
			outlook.webContents.emit('will-prevent-unload', { preventDefault() {} });
			await flush();

			assert.strictEqual(window.visible, true);
			assert.strictEqual(quitCancelled, 1);
			assert.strictEqual(window.closeCalls, 0);
			assert.deepStrictEqual(tabIds(), ['teams', 'app-1']);
		});

		it('asks each tab once when the window is closed again while it waits', async () => {
			const outlook = openTab('https://outlook.office.com/mail/');
			quitsOnClose = true;

			assert.strictEqual(emitWindowClose(), true);
			assert.strictEqual(emitWindowClose(), true);
			assert.strictEqual(outlook.webContents.closeCalls.length, 1);

			outlook.webContents.simulateDestroyed();
			await flush();
			assert.strictEqual(window.closeCalls, 1);
		});

		it('closeAllForQuit resolves true once every tab is gone, without closing the window', async () => {
			const outlook = openTab('https://outlook.office.com/mail/');
			const result = manager.closeAllForQuit();
			outlook.webContents.simulateDestroyed();
			assert.strictEqual(await result, true);
			assert.strictEqual(window.closeCalls, 0);
			assert.strictEqual(quitCancelled, 0);
		});

		it('closeAllForQuit resolves false on Stay and leaves the remaining tabs alone', async () => {
			const outlook = openTab('https://outlook.office.com/mail/');
			const sharepoint = openTab('https://contoso.sharepoint.com/sites/team');
			const result = manager.closeAllForQuit();
			dialogAnswer = 1;
			outlook.webContents.emit('will-prevent-unload', { preventDefault() {} });
			assert.strictEqual(await result, false);
			assert.deepStrictEqual(sharepoint.webContents.closeCalls, []);
			assert.deepStrictEqual(tabIds(), ['teams', 'app-1', 'app-2']);
			// The caller (Menus.quit) undoes the quit, not the manager.
			assert.strictEqual(quitCancelled, 0);
		});
	});

	describe('the tab bar and popups', () => {
		it('keeps the bar on its own page when a link is dropped on it', () => {
			openTab('https://outlook.office.com/mail/');
			const bar = views.find((view) => view.options.webPreferences.preload);
			let prevented = false;
			bar.webContents.emit('will-navigate', { preventDefault: () => { prevented = true; } });
			assert.strictEqual(prevented, true);
			assert.deepStrictEqual(bar.webContents.openHandler({ url: 'https://example.com/' }), { action: 'deny' });
		});

		it('refuses an about:blank#blocked popup from a tab', () => {
			const outlook = openTab('https://outlook.office.com/mail/');
			assert.deepStrictEqual(outlook.webContents.openHandler({ url: 'about:blank#blocked' }), { action: 'deny' });
		});
	});
});
