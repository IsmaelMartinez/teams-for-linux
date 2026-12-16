'use strict';

// App tabs and the popups they open share the Teams sign-in, so they must not
// navigate or be redirected to a site outside the listed hosts and the
// trusted sign-in sites (the gap #3359 closed for profile popups).
// AppTabsManager runs against stub Electron objects here.

const { describe, it, beforeEach, before, after } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

const electronPath = require.resolve('electron');
const managerPath = require.resolve('../../app/appTabs');

let views;

function fakeWebContents() {
	const wc = new EventEmitter();
	wc.session = {};
	wc.isDestroyed = () => false;
	wc.loadURL = () => Promise.resolve();
	wc.loadFile = () => Promise.resolve();
	wc.focus = () => {};
	wc.send = () => {};
	wc.setWindowOpenHandler = (handler) => { wc.openHandler = handler; };
	wc.insertCSS = () => Promise.resolve('css-key');
	wc.removeInsertedCSS = () => Promise.resolve();
	return wc;
}

class FakeView {
	constructor(options) {
		this.options = options;
		this.webContents = fakeWebContents();
		views.push(this);
	}
	setVisible() {}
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
	window.isVisible = () => true;
	return window;
}

// What Electron emits before a main-frame navigation or redirect.
function navigate(webContents, event, url) {
	let prevented = false;
	webContents.emit(event, { url, isMainFrame: true, preventDefault: () => { prevented = true; } });
	return prevented;
}

function appTabContents() {
	return views.find((view) => !view.options.webPreferences.preload).webContents;
}

describe('AppTabsManager navigation lock', () => {
	let AppTabsManager;
	let blocked;

	before(() => {
		require.cache[electronPath] = {
			id: electronPath,
			filename: electronPath,
			loaded: true,
			exports: {
				WebContentsView: FakeView,
				ipcMain: { on() {}, removeListener() {} },
				shell: { openExternal: () => Promise.resolve() },
				dialog: { showMessageBoxSync: () => 1 },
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
		blocked = [];
	});

	function openTab(options = {}) {
		const manager = new AppTabsManager(fakeWindow(), {
			hosts: new Set(['outlook.office.com']),
			openExternal: () => {},
			onBlocked: (origin) => blocked.push(origin),
			...options,
		});
		manager.open('https://outlook.office.com/mail/');
		return appTabContents();
	}

	it('blocks a tab leaving the listed hosts and reports the site', () => {
		const tab = openTab();
		assert.strictEqual(navigate(tab, 'will-navigate', 'https://evil.example/path?q=1'), true);
		assert.strictEqual(navigate(tab, 'will-redirect', 'https://other.example/'), true);
		assert.deepStrictEqual(blocked, ['https://evil.example', 'https://other.example']);
	});

	it('lets a tab move between listed hosts and the sign-in host by default', () => {
		const tab = openTab();
		assert.strictEqual(navigate(tab, 'will-navigate', 'https://outlook.office.com/calendar/'), false);
		assert.strictEqual(navigate(tab, 'will-redirect', 'https://login.microsoftonline.com/common/oauth2'), false);
		assert.deepStrictEqual(blocked, []);
	});

	it('asks the trust check it was given', () => {
		const tab = openTab({ isTrustedLink: (url) => url.startsWith('https://idp.contoso.com/') });
		assert.strictEqual(navigate(tab, 'will-redirect', 'https://idp.contoso.com/saml'), false);
		assert.strictEqual(navigate(tab, 'will-redirect', 'https://outlook.office.com/mail/'), true);
	});

	it('locks a popup the tab opened, but leaves an about:blank pop-out alone', () => {
		const tab = openTab();
		const child = { webContents: fakeWebContents(), show() {}, destroy() {} };
		child.webContents.opener = { origin: 'https://outlook.office.com' };
		tab.emit('did-create-window', child, { url: 'about:blank' });

		assert.strictEqual(navigate(child.webContents, 'will-navigate', 'about:blank'), false);
		assert.strictEqual(navigate(child.webContents, 'will-navigate', 'https://evil.example/'), true);
		assert.deepStrictEqual(blocked, ['https://evil.example']);
	});
});
