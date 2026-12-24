'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

const { SecondaryWindow, isMeetingJoinUrl, isSecondaryWindowEnabled } = require('../../app/mainAppWindow/secondaryWindow');

const MEETING = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_x/0';

describe('isMeetingJoinUrl', () => {
	const cases = {
		[MEETING]: true,
		'https://teams.cloud.microsoft/meet/123?p=abc': true,
		'https://teams.live.com/meet/123': true,
		'https://teams.microsoft.com/v2/?meetingjoin=true': true,
		'https://teams.microsoft.com/l/chat/0/0?users=a': false,
		'https://teams.microsoft.com/l/channel/x/General': false,
		'https://example.com/meet/123': false,
		'https://teams.microsoft.com.example.com/meet/123': false,
		'http://teams.microsoft.com/meet/123': false,
		'not a url': false,
	};
	for (const [url, expected] of Object.entries(cases)) {
		it(`${expected ? 'takes' : 'leaves'} ${url}`, () => assert.strictEqual(isMeetingJoinUrl(url), expected));
	}
});

describe('isSecondaryWindowEnabled', () => {
	it('is off by default and with multi-account', () => {
		assert.strictEqual(isSecondaryWindowEnabled({}), false);
		assert.strictEqual(isSecondaryWindowEnabled({ secondaryWindow: { enabled: true } }), true);
		assert.strictEqual(isSecondaryWindowEnabled({ secondaryWindow: { enabled: true }, multiAccount: { enabled: true } }), false);
	});
});

describe('SecondaryWindow', () => {
	let created;
	let started;
	let cleanups;
	let inCall;
	let lostCalls;
	let lostPages;
	let stale;
	let pageUrl;
	let leave;
	let secondary;

	function fakeWindow() {
		const window = Object.assign(new EventEmitter(), {
			webContents: Object.assign(new EventEmitter(), { id: 10 + created.length, getURL: () => pageUrl }),
			calls: [],
			loaded: [],
			isMinimized: () => false,
			loadURL: async (url) => { window.loaded.push(url); },
		});
		for (const name of ['show', 'showInactive', 'focus', 'restore']) window[name] = () => window.calls.push(name);
		window.destroy = () => {
			window.webContents.emit('destroyed');
			window.emit('closed');
		};
		created.push(window);
		return window;
	}

	beforeEach(() => {
		created = [];
		started = [];
		cleanups = 0;
		inCall = new Set();
		lostCalls = [];
		lostPages = 0;
		stale = [];
		pageUrl = 'https://teams.cloud.microsoft/';
		leave = false;
		secondary = new SecondaryWindow({
			config: { platform: { chromeUserAgent: 'ua' } },
			createWindow: fakeWindow,
			createConnectionManager: () => ({ start: (url, options) => { started.push(url); stale.push(options.isStale); }, cleanup: () => { cleanups++; }, refresh: () => {} }),
			wire: () => {},
			isInCall: (id) => inCall.has(id),
			onPageLost: (webContents, wasInCall) => { lostPages++; if (wasInCall) lostCalls.push(webContents); inCall.delete(webContents.id); },
			confirmLeaveCall: () => leave,
		});
	});

	it('keeps one window and creates a new one only after it closed', () => {
		secondary.open();
		secondary.open();
		assert.strictEqual(created.length, 1);
		assert.strictEqual(secondary.owns(created[0].webContents), true);
		created[0].destroy();
		assert.strictEqual(cleanups, 1);
		assert.strictEqual(secondary.owns(created[0].webContents), true, 'late events are still its own');
		assert.strictEqual(secondary.owns(new EventEmitter()), false);
		assert.strictEqual(secondary.owns(null), false);
		secondary.open();
		assert.strictEqual(created.length, 2);
	});

	it('does not take the focus when it opened by itself', () => {
		secondary.open({ focus: false });
		assert.deepStrictEqual(created[0].calls, ['showInactive']);
	});

	it('loads a meeting in a new or an open window, and leaves other links alone', () => {
		assert.strictEqual(secondary.openMeeting('https://teams.microsoft.com/l/chat/0/0'), false);
		assert.strictEqual(created.length, 0);
		assert.strictEqual(secondary.openMeeting(MEETING), true);
		assert.deepStrictEqual(started, [MEETING]);
		assert.strictEqual(secondary.openMeeting(MEETING), true);
		assert.deepStrictEqual(created[0].loaded, [MEETING]);
	});

	it('refuses a meeting that would end the call it holds', () => {
		secondary.open();
		inCall.add(created[0].webContents.id);
		assert.strictEqual(secondary.openMeeting(MEETING), false);
		assert.deepStrictEqual(created[0].loaded, []);
	});

	it('reports a call cut off by closing the window, and only then', () => {
		secondary.open();
		created[0].destroy();
		assert.deepStrictEqual(lostCalls, []);
		secondary.open();
		inCall.add(created[1].webContents.id);
		created[1].destroy();
		assert.deepStrictEqual(lostCalls, [created[1].webContents]);
	});

	it('reports a call lost to a renderer crash, once', () => {
		secondary.open();
		const { webContents } = created[0];
		inCall.add(webContents.id);
		webContents.emit('render-process-gone');
		assert.deepStrictEqual(lostCalls, [webContents]);
		created[0].destroy();
		assert.deepStrictEqual(lostCalls, [webContents]);
	});

	it('reports a page lost to a refresh, with the call it held', () => {
		secondary.open();
		const { webContents } = created[0];
		webContents.emit('did-navigate');
		assert.strictEqual(lostPages, 1);
		assert.deepStrictEqual(lostCalls, []);
		inCall.add(webContents.id);
		webContents.emit('did-navigate');
		assert.deepStrictEqual(lostCalls, [webContents]);
	});

	it('drops the first load when a newer link opened while it waited', () => {
		pageUrl = '';
		const newer = MEETING.replace('meeting_x', 'meeting_y');
		secondary.openMeeting(MEETING);
		assert.strictEqual(stale[0](), false);
		secondary.openMeeting(newer);
		assert.deepStrictEqual(started, [MEETING, newer]);
		assert.strictEqual(stale[0](), true);
		assert.strictEqual(stale[1](), false, 'the newer page keeps its network recovery');
	});

	it('names its window only while that holds a call', () => {
		assert.strictEqual(secondary.windowInCall, null);
		secondary.open();
		assert.strictEqual(secondary.windowInCall, null);
		inCall.add(created[0].webContents.id);
		assert.strictEqual(secondary.windowInCall, created[0]);
	});

	it('asks before unloading a busy page, unless the app is quitting', () => {
		secondary.open();
		const unload = (defaultPrevented = false) => {
			let prevented = defaultPrevented;
			let asked = false;
			created[0].webContents.emit('will-prevent-unload', {
				get defaultPrevented() { return prevented; },
				preventDefault: () => { asked = true; prevented = true; },
			});
			return { prevented, asked };
		};
		assert.strictEqual(unload().prevented, false);
		leave = true;
		assert.strictEqual(unload().prevented, true);
		assert.strictEqual(unload(true).asked, false);
	});
});
