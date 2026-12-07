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
	wc.setWindowOpenHandler = () => {};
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

	beforeEach(() => {
		views = [];
		dialogAnswer = 1;
		dialogCalls = [];
		window = fakeWindow();
		manager = new AppTabsManager(window, { openExternal: () => {} });
	});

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
});
