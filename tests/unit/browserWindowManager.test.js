'use strict';

const { describe, it, before, after, afterEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

const electronPath = require.resolve('electron');
const managerPath = require.resolve('../../app/mainAppWindow/browserWindowManager');
const toastPath = require.resolve('../../app/incomingCallToast');

let createdOptions;
let BrowserWindowManager;
let appEvents;
let onAppEvent = null;
const blockerCalls = [];
const toastCalls = [];
const powerSaveBlockerMock = {
	start: (type) => { blockerCalls.push(['start', type]); return 7; },
	isStarted: () => true,
	stop: (id) => { blockerCalls.push(['stop', id]); },
};

before(() => {
	appEvents = [];
	require.cache[toastPath] = { id: toastPath, filename: toastPath, loaded: true, exports: class {
		constructor(actionListener) { this.actionListener = actionListener; }
		show(data) { toastCalls.push(['show', data]); }
		hide() { toastCalls.push(['hide']); }
	} };
	class MockBrowserWindow {
		constructor(options) {
			createdOptions = options;
		}
	}
	require.cache[electronPath] = {
		id: electronPath,
		filename: electronPath,
		loaded: true,
		exports: {
			app: { emit: (...args) => { appEvents.push(args); onAppEvent?.(...args); } },
			BrowserWindow: MockBrowserWindow,
			ipcMain: {},
			nativeImage: {},
			nativeTheme: { shouldUseDarkColors: false },
			powerSaveBlocker: powerSaveBlockerMock,
			session: {},
			WebContentsView: class {},
		},
	};
	delete require.cache[managerPath];
	BrowserWindowManager = require(managerPath);
});

after(() => {
	delete require.cache[electronPath];
	delete require.cache[toastPath];
	delete require.cache[managerPath];
});

describe('BrowserWindowManager.createNewBrowserWindow', () => {
	it('sets a minimum size so a tiny restored size cannot stick (#2996)', () => {
		const manager = new BrowserWindowManager({ config: { window: { menubar: 'auto' }, app: { partition: 'persist:teams-4-linux' } } });
		manager.createNewBrowserWindow({ x: 0, y: 0, width: 1, height: 1 });

		assert.strictEqual(createdOptions.width, 1);
		assert.strictEqual(createdOptions.height, 1);
		assert.ok(createdOptions.minWidth >= 400, `minWidth was ${createdOptions.minWidth}`);
		assert.ok(createdOptions.minHeight >= 300, `minHeight was ${createdOptions.minHeight}`);
	});
});

describe('BrowserWindowManager screen lock', () => {
	it('releases the Electron blocker when the call ends without a disconnect event', async () => {
		blockerCalls.length = 0;
		const manager = new BrowserWindowManager({ config: {} });
		await manager.assignOnCallConnectedHandler()({ sender: {} });
		assert.deepEqual(blockerCalls, [['start', 'prevent-display-sleep']]);
		manager.releaseScreenLock();
		assert.deepEqual(blockerCalls.at(-1), ['stop', 7]);
	});

	// Same wiring as app/mainAppWindow/index.js: the app events feed the registry.
	function managerWithRegistry(config = {}) {
		const { createCallRegistry } = require('../../app/mainAppWindow/callRegistry');
		let manager;
		const registry = createCallRegistry({ onIdle: () => manager.releaseScreenLock() });
		manager = new BrowserWindowManager({ config, isAnyCallActive: () => registry.active });
		onAppEvent = (name, sender) => {
			if (name === 'teams-call-connected') registry.connected(sender);
			if (name === 'teams-call-disconnected') registry.disconnected(sender);
		};
		return manager;
	}

	function renderer(id) {
		const sent = [];
		return Object.assign(new EventEmitter(), { id, sent, isDestroyed: () => false, send: (channel) => sent.push(channel) });
	}

	afterEach(() => { onAppEvent = null; });

	for (const [how, end] of [
		['hangs up', (manager, sender) => manager.assignOnCallDisconnectedHandler()({ sender })],
		['reloads', (_manager, sender) => sender.emit('did-navigate')],
	]) {
		it(`keeps the Electron blocker when one of two calls ${how}`, async () => {
			blockerCalls.length = 0;
			const manager = managerWithRegistry();
			const a = renderer(1);
			const b = renderer(2);
			await manager.assignOnCallConnectedHandler()({ sender: a });
			await manager.assignOnCallConnectedHandler()({ sender: b });
			await end(manager, a);
			assert.deepEqual(blockerCalls, [['start', 'prevent-display-sleep']]);
			await end(manager, b);
			assert.deepEqual(blockerCalls, [['start', 'prevent-display-sleep'], ['stop', 7]]);
		});
	}

	function wakeLockManager() {
		const manager = managerWithRegistry({ screenSharing: { lockInhibitionMethod: 'WakeLockSentinel' } });
		const root = renderer(1);
		const profile = renderer(2);
		manager.addWakeLockHolder(root);
		manager.addWakeLockHolder(profile);
		return { manager, root, profile };
	}

	// Whichever is on screen holds the lock, so a profile switch keeps it.
	it('asks every Teams surface for the wake lock while any has a call', async () => {
		const { manager, root, profile } = wakeLockManager();
		await manager.assignOnCallConnectedHandler()({ sender: profile });
		for (const { sent } of [root, profile]) assert.deepEqual(sent, ['enable-wakelock']);
		await manager.assignOnCallDisconnectedHandler()({ sender: profile });
		for (const { sent } of [root, profile]) assert.deepEqual(sent, ['enable-wakelock', 'disable-wakelock']);
	});

	it('keeps the wake lock until the last of two calls ends', async () => {
		const { manager, root, profile } = wakeLockManager();
		await manager.assignOnCallConnectedHandler()({ sender: root });
		await manager.assignOnCallConnectedHandler()({ sender: profile });
		await manager.assignOnCallDisconnectedHandler()({ sender: root });
		assert.ok(!profile.sent.includes('disable-wakelock'));
		await manager.assignOnCallDisconnectedHandler()({ sender: profile });
		assert.equal(profile.sent.at(-1), 'disable-wakelock');
	});

	it('asks again after a surface loads a new document during a call', async () => {
		const { manager, root, profile } = wakeLockManager();
		root.emit('did-finish-load');
		assert.deepEqual(root.sent, []);
		await manager.assignOnCallConnectedHandler()({ sender: profile });
		root.emit('did-finish-load');
		assert.deepEqual(root.sent, ['enable-wakelock', 'enable-wakelock']);
	});


});

describe('BrowserWindowManager screen lock with the call registry', () => {
	for (const eventName of ['did-navigate', 'destroyed']) {
		it(`releases the blocker when the call sender fires ${eventName}`, async () => {
			const { createCallRegistry } = require('../../app/mainAppWindow/callRegistry');
			blockerCalls.length = 0;
			const manager = new BrowserWindowManager({ config: {} });
			// Same wiring as app/mainAppWindow/index.js
			const registry = createCallRegistry({ onIdle: () => manager.releaseScreenLock() });
			const listeners = {};
			const sender = {
				id: 1,
				on: (name, fn) => { listeners[name] = fn; },
				once: (name, fn) => { listeners[name] = fn; },
				removeListener: () => {},
			};
			await manager.assignOnCallConnectedHandler()({ sender });
			registry.connected(sender);
			assert.deepEqual(blockerCalls, [['start', 'prevent-display-sleep']]);
			listeners[eventName]();
			assert.deepEqual(blockerCalls.at(-1), ['stop', 7]);
		});
	}
});

describe('BrowserWindowManager incoming call routing', () => {
	it('preserves the reporting renderer on call connected/disconnected events', async () => {
		const manager = new BrowserWindowManager({ config: {} });
		const sender = {};
		manager.disableScreenLockElectron = () => true;
		manager.disableScreenLockWakeLockSentinel = () => true;
		manager.enableScreenLockElectron = () => true;
		manager.enableScreenLockWakeLockSentinel = () => true;
		await manager.assignOnCallConnectedHandler()({ sender });
		assert.deepEqual(appEvents.at(-1), ['teams-call-connected', sender]);
		await manager.assignOnCallDisconnectedHandler()({ sender });
		assert.deepEqual(appEvents.at(-1), ['teams-call-disconnected', sender]);
	});

	it('routes allowed actions to the renderer that reported the ring', async () => {
		const manager = new BrowserWindowManager({ config: {} });
		const senderSent = [];
		const rootSent = [];
		const sender = { isDestroyed: () => false, send: (...args) => senderSent.push(args) };
		manager.window = { webContents: { isDestroyed: () => false, send: (...args) => rootSent.push(args) } };
		await manager.assignOnIncomingCallCreatedHandler()({ sender }, {});
		assert.equal(manager.performIncomingCallAction('ACCEPT_AUDIO'), true);
		assert.deepEqual(senderSent, [['incoming-call-action', 'ACCEPT_AUDIO']]);
		assert.deepEqual(rootSent, []);
		assert.equal(manager.performIncomingCallAction('FOO'), false);
		assert.deepEqual(senderSent, [['incoming-call-action', 'ACCEPT_AUDIO']]);
		assert.deepEqual(rootSent, []);
	});

	it('routes actions to the most recently ringing renderer only', async () => {
		const manager = new BrowserWindowManager({ config: {} });
		const sentA = [];
		const sentB = [];
		const senderA = Object.assign(new EventEmitter(), { isDestroyed: () => false, send: (...args) => sentA.push(args) });
		const senderB = { isDestroyed: () => false, send: (...args) => sentB.push(args) };
		await manager.assignOnIncomingCallCreatedHandler()({ sender: senderA }, {});
		await manager.assignOnIncomingCallCreatedHandler()({ sender: senderB }, {});
		assert.equal(senderA.listenerCount('did-navigate'), 0);
		assert.equal(senderA.listenerCount('destroyed'), 0);
		assert.equal(manager.performIncomingCallAction('DECLINE'), true);
		assert.deepEqual(sentA, []);
		assert.deepEqual(sentB, [['incoming-call-action', 'DECLINE']]);
	});

	it('returns false without an incoming call even when the root renderer is live', () => {
		const manager = new BrowserWindowManager({ config: {} });
		const rootSent = [];
		manager.window = { webContents: { isDestroyed: () => false, send: (...args) => rootSent.push(args) } };
		assert.equal(manager.performIncomingCallAction('ACCEPT_AUDIO'), false);
		assert.deepEqual(rootSent, []);
	});

	it('returns false without sending when both ringing sender and root renderer are missing or destroyed', async () => {
		const manager = new BrowserWindowManager({ config: {} });
		manager.window = null;
		await manager.assignOnIncomingCallCreatedHandler()({}, {});
		assert.equal(manager.performIncomingCallAction('DECLINE'), false);

		const deadSenderSent = [];
		const deadSender = { isDestroyed: () => true, send: (...args) => deadSenderSent.push(args) };
		await manager.assignOnIncomingCallCreatedHandler()({ sender: deadSender }, {});
		assert.equal(manager.performIncomingCallAction('DECLINE'), false);
		assert.deepEqual(deadSenderSent, []);

		const rootSent = [];
		manager.window = { webContents: { isDestroyed: () => true, send: (...args) => rootSent.push(args) } };
		assert.equal(manager.performIncomingCallAction('DECLINE'), false);
		assert.deepEqual(rootSent, []);
	});

	it('does not let a different renderer end the latest ring; matching end clears it', async () => {
		const manager = new BrowserWindowManager({ config: {} });
		const sent = [];
		const sender = { isDestroyed: () => false, send: (...args) => sent.push(args) };
		const other = { isDestroyed: () => false };
		await manager.assignOnIncomingCallCreatedHandler()({ sender }, {});
		const eventsBeforeUnrelatedEnd = appEvents.length;
		let cleanups = 0;
		manager.handleOnIncomingCallEnded = () => { cleanups += 1; };
		await manager.assignOnIncomingCallEndedHandler()({ sender: other });
		assert.equal(appEvents.length, eventsBeforeUnrelatedEnd, 'an unrelated end must not announce the current ring ended');
		assert.equal(cleanups, 0, 'an unrelated end must not hide the current toast');
		assert.equal(manager.performIncomingCallAction('DECLINE'), true);
		await manager.assignOnIncomingCallEndedHandler()({ sender });
		assert.equal(cleanups, 1);
		assert.equal(manager.performIncomingCallAction('DECLINE'), false);
		assert.deepEqual(appEvents.at(-1), ['teams-incoming-call-ended']);
	});

	for (const event of ['did-navigate', 'destroyed']) {
		it(`ends the ring once when the ringing renderer fires ${event}`, async () => {
			const manager = new BrowserWindowManager({ config: {} });
			const sender = new EventEmitter();
			await manager.assignOnIncomingCallCreatedHandler()({ sender }, {});
			const start = appEvents.length;
			sender.emit(event);
			assert.deepEqual(appEvents.slice(start), [['teams-incoming-call-ended']]);
			assert.equal(sender.listenerCount('did-navigate'), 0);
			assert.equal(sender.listenerCount('destroyed'), 0);

			// Teams can still deliver a late dismissal.
			await manager.assignOnIncomingCallEndedHandler()({ sender });
			assert.equal(appEvents.length, start + 1);
		});
	}

	it('clears the ring only when the ringing account connects', async () => {
		const manager = new BrowserWindowManager({ config: {} });
		const sender = new EventEmitter();
		await manager.assignOnIncomingCallCreatedHandler()({ sender }, {});
		const connect = manager.assignOnCallConnectedHandler();
		const other = new EventEmitter();
		const start = appEvents.length;
		await connect({ sender: other });
		await connect({ sender });
		assert.deepEqual(appEvents.slice(start), [
			['teams-call-connected', other],
			['teams-incoming-call-ended'],
			['teams-call-connected', sender],
		]);
	});

	it('announces a new ring before timeout only when both call IDs are known and differ', async () => {
		const manager = new BrowserWindowManager({ config: {} });
		const sender = new EventEmitter();
		const ring = manager.assignOnIncomingCallCreatedHandler();
		await ring({ sender }, {});
		const start = appEvents.length;
		await ring({ sender }, { details: { callId: 'first' } });
		await ring({ sender }, { details: { callId: 'first', name: 'Caller' } });
		await ring({ sender }, { details: { callId: 'second' } });
		assert.deepEqual(appEvents.slice(start), [
			['teams-incoming-call-started', { callId: 'first' }],
			['teams-incoming-call-started', { callId: 'first', name: 'Caller' }],
			['teams-incoming-call-ended'],
			['teams-incoming-call-started', { callId: 'second' }],
		]);
	});

	it('still announces expiry and stops the command if the toast window has closed', async (t) => {
		t.mock.timers.enable({ apis: ['setTimeout'] });
		const manager = new BrowserWindowManager({ config: { incomingCalls: { toast: true } } });
		manager.incomingCallToast = { show() {}, hide() { throw new Error('Object has been destroyed'); } };
		await manager.assignOnIncomingCallCreatedHandler()({ sender: new EventEmitter() }, {});
		const kill = t.mock.fn();
		manager.incomingCallCommandProcess = { kill };
		t.mock.timers.tick(200_000);
		assert.deepEqual(kill.mock.calls.map((call) => call.arguments), [['SIGTERM']]);
		assert.deepEqual(appEvents.at(-1), ['teams-incoming-call-ended']);

		// The next ring still needs to reach automation clients.
		manager.incomingCallToast.show = () => { throw new Error('Object has been destroyed'); };
		await manager.assignOnIncomingCallCreatedHandler()({ sender: new EventEmitter() }, {});
		assert.equal(appEvents.at(-1)[0], 'teams-incoming-call-started');
	});

	it('keeps a long queue call actionable until 200 seconds after the latest toast', async (t) => {
		t.mock.timers.enable({ apis: ['setTimeout'] });
		const manager = new BrowserWindowManager({ config: { incomingCalls: { toast: true } } });
		manager.incomingCallToast = { show() {}, hide: t.mock.fn() };
		const sender = Object.assign(new EventEmitter(), { isDestroyed: () => false, send: t.mock.fn() });
		const ring = manager.assignOnIncomingCallCreatedHandler();
		await ring({ sender }, {});
		t.mock.timers.tick(60_000);
		// A call queue can send a second toast with the caller's name.
		await ring({ sender }, { details: { name: 'Caller' } });
		t.mock.timers.tick(199_999);
		assert.equal(manager.performIncomingCallAction('ACCEPT_AUDIO'), true);
		t.mock.timers.tick(1);
		assert.equal(manager.performIncomingCallAction('ACCEPT_AUDIO'), false);
		assert.equal(sender.send.mock.callCount(), 1);
		assert.equal(manager.incomingCallToast.hide.mock.callCount(), 1);
		assert.deepEqual(appEvents.at(-1), ['teams-incoming-call-ended']);
	});

	it('never redirects a destroyed ringing renderer to another account and catches dispatch errors', async () => {
		const manager = new BrowserWindowManager({ config: {} });
		const sent = [];
		const dead = { isDestroyed: () => true };
		const root = { isDestroyed: () => false, send: (...args) => sent.push(args) };
		manager.window = { webContents: root };
		await manager.assignOnIncomingCallCreatedHandler()({ sender: dead }, {});
		assert.equal(manager.performIncomingCallAction('ACCEPT_VIDEO'), false);
		assert.deepEqual(sent, []);
		manager.window = { webContents: { isDestroyed: () => false, send() { throw Error('gone'); } } };
		await manager.assignOnIncomingCallCreatedHandler()({}, {});
		assert.equal(manager.performIncomingCallAction('DECLINE'), false);
	});

});

describe('BrowserWindowManager incoming call toast window', () => {
	it('builds no toast window while incomingCalls.toast is off', async () => {
		for (const config of [{}, { incomingCalls: {} }, { incomingCalls: { toast: false } }]) {
			const manager = new BrowserWindowManager({ config });
			manager.incomingCallToast = manager.createIncomingCallToast();
			assert.equal(manager.incomingCallToast, null);
			// A ring and its end must still go through without a toast to drive.
			await manager.assignOnIncomingCallCreatedHandler()({ sender: {} }, {});
			manager.handleOnIncomingCallEnded();
		}
	});

	it('builds the toast, shows it on a ring and hides it when the ring ends', async () => {
		toastCalls.length = 0;
		const manager = new BrowserWindowManager({ config: { incomingCalls: { toast: true } } });
		manager.incomingCallToast = manager.createIncomingCallToast();
		assert.ok(manager.incomingCallToast);

		const data = { caller: 'someone' };
		await manager.assignOnIncomingCallCreatedHandler()({ sender: {} }, data);
		manager.handleOnIncomingCallEnded();
		assert.deepEqual(toastCalls, [['show', data], ['hide']]);
	});

	it('sends a toast click to the account that is ringing, not to the root window', async () => {
		const profileSent = [];
		const rootSent = [];
		const manager = new BrowserWindowManager({ config: { incomingCalls: { toast: true } } });
		manager.window = { webContents: { isDestroyed: () => false, send: (...args) => rootSent.push(args) } };
		manager.incomingCallToast = manager.createIncomingCallToast();

		const sender = { isDestroyed: () => false, send: (...args) => profileSent.push(args) };
		await manager.assignOnIncomingCallCreatedHandler()({ sender }, {});
		manager.incomingCallToast.actionListener('DECLINE');
		assert.deepEqual(profileSent, [['incoming-call-action', 'DECLINE']]);
		assert.deepEqual(rootSent, []);
	});

	it('brings the ringing account to the front before it accepts, and not when it declines', async () => {
		const steps = [];
		const manager = new BrowserWindowManager({ config: { incomingCalls: { toast: true } } });
		manager.incomingCallToast = manager.createIncomingCallToast();
		manager.setProfileActivator?.((target, { focus }) => steps.push(['activate', target, focus]), () => steps.push(['show']));
		const sender = { isDestroyed: () => false, send: (_channel, action) => steps.push([action]) };
		await manager.assignOnIncomingCallCreatedHandler()({ sender }, {});

		manager.incomingCallToast.actionListener('DECLINE');
		manager.incomingCallToast.actionListener('ACCEPT_AUDIO');
		assert.deepEqual(steps, [['DECLINE'], ['activate', sender, true], ['show'], ['ACCEPT_AUDIO']]);

		// A headset answering over D-Bus switches the account but does not raise the window.
		steps.length = 0;
		manager.performIncomingCallAction('ACCEPT_AUDIO');
		assert.deepEqual(steps, [['activate', sender, false], ['ACCEPT_AUDIO']]);
	});
});

describe('BrowserWindowManager integrated title bar overlay', () => {
	const integrated = { window: { frame: true, titleBar: 'integrated' } };
	const update = (height) => ({ height, color: '#1f1f1f', symbolColor: '#ffffff' });

	function setup(config, profilesManager) {
		const electron = require.cache[electronPath].exports;
		const sessions = new Map();
		electron.session.fromPartition = (partition) => {
			if (!sessions.has(partition)) sessions.set(partition, { partition });
			return sessions.get(partition);
		};
		const manager = new BrowserWindowManager({ config, profilesManager });
		const applied = [];
		manager.window = { isDestroyed: () => false, setTitleBarOverlay: (u) => applied.push(u.height) };
		const sender = (id, partition) => ({ id, session: electron.session.fromPartition(partition), once() {} });
		return { manager, applied, sender, handler: manager.assignTitleBarOverlayHandler() };
	}

	it('applies every report when multi-account is off', () => {
		const { applied, sender, handler } = setup(integrated, null);
		handler({ sender: sender(1, 'persist:teams-4-linux') }, update(48));
		assert.deepStrictEqual(applied, [48]);
	});

	it('ignores reports from hidden accounts and applies the new account on switch', () => {
		let active = { id: 'a', partition: 'persist:a' };
		const profilesManager = { getActive: () => active, on() {} };
		const { manager, applied, sender, handler } = setup({ ...integrated, multiAccount: { enabled: true } }, profilesManager);

		handler({ sender: sender(1, 'persist:a') }, update(48));
		handler({ sender: sender(2, 'persist:b') }, update(40));
		assert.deepStrictEqual(applied, [48], 'the hidden account must not change the visible buttons');

		active = { id: 'b', partition: 'persist:b' };
		manager.applyActiveTitleBarOverlay();
		assert.deepStrictEqual(applied, [48, 40]);
	});

	it('rejects malformed reports', () => {
		const { applied, sender, handler } = setup(integrated, null);
		handler({ sender: sender(1, 'persist:teams-4-linux') }, { height: 'x' });
		assert.deepStrictEqual(applied, []);
	});
});

describe('BrowserWindowManager.sanitizeCommandArg', () => {
	const cases = [
		['strips leading hyphens from an option-like value', '--flag', 'flag'],
		['strips a single leading hyphen', '-x', 'x'],
		['turns a hyphen-only value into an empty string', '---', ''],
		['keeps an inner hyphen', 'a-b', 'a-b'],
		['strips a hyphen that a control character was hiding', '\0-x', 'x'],
		['keeps a hyphen after a leading space, which is not an option', ' -x', ' -x'],
	];

	for (const [name, input, expected] of cases) {
		it(name, () => {
			const manager = new BrowserWindowManager({ config: {} });
			assert.strictEqual(manager.sanitizeCommandArg(input), expected);
		});
	}
});
