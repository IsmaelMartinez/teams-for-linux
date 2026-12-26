'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const electronPath = require.resolve('electron');
const downloadManagerPath = require.resolve('../../app/downloadManager');

let notificationInstances;
let showItemInFolderCalls;
let openExternalCalls;
let openPathCalls;
let MockNotification;

function installElectronMock() {
	notificationInstances = [];
	showItemInFolderCalls = [];
	openExternalCalls = [];
	openPathCalls = [];

	MockNotification = class MockNotification extends EventEmitter {
		constructor(options) {
			super();
			this.options = options;
			this.shown = false;
			notificationInstances.push(this);
		}
		show() {
			this.shown = true;
		}
	};

	require.cache[electronPath] = {
		id: electronPath,
		filename: electronPath,
		loaded: true,
		exports: {
			Notification: MockNotification,
			shell: {
				showItemInFolder: (...args) => showItemInFolderCalls.push(args),
				openExternal: (...args) => { openExternalCalls.push(args); return Promise.resolve(); },
				openPath: (...args) => { openPathCalls.push(args); return Promise.resolve(''); },
			},
		},
	};

	delete require.cache[downloadManagerPath];
}

function cleanupElectronMock() {
	delete require.cache[electronPath];
	delete require.cache[downloadManagerPath];
	notificationInstances = undefined;
	showItemInFolderCalls = undefined;
	openExternalCalls = undefined;
	openPathCalls = undefined;
	MockNotification = undefined;
}

function makeFakeSession() {
	const emitter = new EventEmitter();
	emitter.on = emitter.on.bind(emitter);
	return emitter;
}

function makeFakeDownloadItem(filename, savePath, sizes = {}, url = '') {
	const emitter = new EventEmitter();
	let currentSavePath = savePath;
	emitter.getFilename = () => filename;
	emitter.getSavePath = () => currentSavePath;
	emitter.setSavePath = (next) => { currentSavePath = next; emitter._setSavePathCalls.push(next); };
	emitter._setSavePathCalls = [];
	emitter.getURL = () => url;
	emitter.getTotalBytes = () => sizes.totalBytes ?? 0;
	emitter.getReceivedBytes = () => sizes.receivedBytes ?? 0;
	emitter.setSizes = (next) => Object.assign(sizes, next);
	return emitter;
}

// `download.enabled` defaults to false (opt-in master switch). Most tests want
// the feature on; this helper layers `enabled: true` over any extra download
// sub-config the test provides, while preserving top-level fields like
// `disableNotifications`.
function enabledConfig(extra = {}) {
	const { download = {}, ...rest } = extra;
	return {
		...rest,
		download: { enabled: true, ...download },
	};
}

// Stand up a manager whose download.saveDirectory points at a throwaway temp
// dir (auto-removed), plus its fake session. `extraDownload` layers on more
// download sub-config. Returns the dir and session for the test to drive.
function makeSaveDirManager(t, extraDownload = {}) {
	const saveDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dm-save-'));
	t.after(() => fs.rmSync(saveDir, { recursive: true, force: true }));
	const DownloadManager = require(downloadManagerPath);
	const manager = new DownloadManager(
		enabledConfig({ download: { saveDirectory: saveDir, ...extraDownload } }),
	);
	const fakeSession = makeFakeSession();
	manager.initialize(fakeSession);
	return { saveDir, fakeSession };
}

function makeFakeMainAppWindow(initialTitle = 'Microsoft Teams') {
	const calls = [];
	let destroyed = false;
	let title = initialTitle;
	const window = {
		isDestroyed: () => destroyed,
		setProgressBar: (...args) => calls.push(args),
		getTitle: () => title,
		setTitle: (next) => { title = next; },
		_destroy: () => { destroyed = true; },
	};
	return {
		getWindow: () => window,
		_calls: calls,
		_window: window,
		get _title() { return title; },
		set _title(v) { title = v; },
	};
}

function makeFakeJobEmitter() {
	const calls = { starts: [], updates: [], finishes: [] };
	return {
		_calls: calls,
		start(opts) {
			const handle = {
				update(props) { calls.updates.push(props); },
				finish(props) { calls.finishes.push(props); },
			};
			calls.starts.push(opts);
			return handle;
		},
	};
}

function makeFakeLauncherEmitter() {
	const calls = [];
	return {
		_calls: calls,
		update(props) { calls.push(props); },
	};
}


describe('DownloadManager', () => {
	let originalConsoleDebug;
	let originalConsoleWarn;
	let originalConsoleError;

	beforeEach(() => {
		installElectronMock();
		originalConsoleDebug = console.debug;
		originalConsoleWarn = console.warn;
		originalConsoleError = console.error;
		console.debug = () => {};
		console.warn = () => {};
		console.error = () => {};
	});

	afterEach(() => {
		console.debug = originalConsoleDebug;
		console.warn = originalConsoleWarn;
		console.error = originalConsoleError;
		cleanupElectronMock();
	});

	it('shows a completion notification on completed downloads', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('report.pdf', '/home/user/Downloads/report.pdf');
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		assert.strictEqual(notificationInstances.length, 1);
		const notification = notificationInstances[0];
		assert.strictEqual(notification.shown, true);
		assert.strictEqual(notification.options.title, 'Download complete');
		assert.match(notification.options.body, /report\.pdf/);
	});

	it('opens the containing folder when the completion notification is clicked', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const savePath = '/home/user/Downloads/report.pdf';
		const item = makeFakeDownloadItem('report.pdf', savePath);
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		notificationInstances[0].emit('click');

		assert.deepStrictEqual(showItemInFolderCalls, [[savePath]]);
	});

	it('shows a failure notification when a download is interrupted', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('huge.iso', '/home/user/Downloads/huge.iso');
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'interrupted');

		assert.strictEqual(notificationInstances.length, 1);
		assert.strictEqual(notificationInstances[0].options.title, 'Download did not finish');
		assert.match(notificationInstances[0].options.body, /interrupted/i);
	});

	it('shows a failure notification when a download is cancelled', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('huge.iso', '/home/user/Downloads/huge.iso');
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'cancelled');

		assert.strictEqual(notificationInstances.length, 1);
		assert.match(notificationInstances[0].options.body, /cancelled/i);
	});

	it('does not notify when notifyOnDownloadComplete is false', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(
			enabledConfig({ download: { notifyOnDownloadComplete: false } }),
		);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('report.pdf', '/home/user/Downloads/report.pdf');
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		assert.strictEqual(notificationInstances.length, 0);
	});

	it('does not notify when notifications.enabled is false (global kill-switch)', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig({ notifications: { enabled: false } }));
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('report.pdf', '/home/user/Downloads/report.pdf');
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		assert.strictEqual(notificationInstances.length, 0);
	});

	it('uses the final filename from the DownloadItem at done-time, not at start', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('report.pdf', '/home/user/Downloads/report-final.pdf');
		fakeSession.emit('will-download', {}, item);

		// Simulate the renderer/host renaming the file before completion.
		item.getFilename = () => 'report-final.pdf';

		item.emit('done', {}, 'completed');

		assert.match(notificationInstances[0].options.body, /report-final\.pdf/);
	});

	it('keeps a strong reference to live notifications so click listeners survive GC', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('report.pdf', '/home/user/Downloads/report.pdf');
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		const notification = notificationInstances[0];
		// The manager must currently be retaining the notification — listenerCount
		// is the cheapest observable proxy: it tracks `close`/`click` listeners
		// the manager attached for tracking.
		assert.ok(notification.listenerCount('close') >= 1);
		assert.ok(notification.listenerCount('click') >= 1);

		notification.emit('click');
		// After click, the manager should release its strong reference. We can't
		// directly inspect a private Set, but the tracking listener removes
		// itself with `once`, so the close listener count should drop.
		assert.strictEqual(notification.listenerCount('close'), 0);
	});

	it('is idempotent across repeated initialize calls on the same session', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('report.pdf', '/home/user/Downloads/report.pdf');
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		assert.strictEqual(notificationInstances.length, 1);
	});

	it('handles missing session gracefully', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		assert.doesNotThrow(() => manager.initialize(null));
	});

	it('drives the taskbar progress bar from receivedBytes / totalBytes', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			'big.zip',
			'/home/user/Downloads/big.zip',
			{ totalBytes: 100, receivedBytes: 0 },
		);
		fakeSession.emit('will-download', {}, item);

		item.setSizes({ receivedBytes: 25 });
		item.emit('updated');
		item.setSizes({ receivedBytes: 50 });
		item.emit('updated');

		// Initial call on will-download is 0/100, then 0.25, then 0.50.
		const fractions = mainAppWindow._calls.map(c => c[0]);
		assert.deepStrictEqual(fractions, [0, 0.25, 0.5]);
	});

	it('uses indeterminate mode when total size is unknown', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			'unknown.bin',
			'/home/user/Downloads/unknown.bin',
			{ totalBytes: 0, receivedBytes: 0 },
		);
		fakeSession.emit('will-download', {}, item);

		const [first, options] = mainAppWindow._calls.at(-1);
		assert.strictEqual(first, 2);
		assert.deepStrictEqual(options, { mode: 'indeterminate' });
	});

	it('aggregates progress across concurrent downloads', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const a = makeFakeDownloadItem('a', '/p/a', { totalBytes: 100, receivedBytes: 0 });
		const b = makeFakeDownloadItem('b', '/p/b', { totalBytes: 300, receivedBytes: 0 });
		fakeSession.emit('will-download', {}, a);
		fakeSession.emit('will-download', {}, b);

		// 50/100 + 150/300 = 200/400 = 0.5 (byte-weighted).
		a.setSizes({ receivedBytes: 50 });
		b.setSizes({ receivedBytes: 150 });
		a.emit('updated');

		const lastFraction = mainAppWindow._calls.at(-1)[0];
		assert.strictEqual(lastFraction, 0.5);
	});

	it('clears the progress bar when all downloads finish', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			'big.zip',
			'/home/user/Downloads/big.zip',
			{ totalBytes: 100, receivedBytes: 100 },
		);
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		assert.strictEqual(mainAppWindow._calls.at(-1)[0], -1);
	});

	it('does not drive progress when showProgressBar is false', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const manager = new DownloadManager(
			enabledConfig({ download: { showProgressBar: false } }),
			mainAppWindow,
		);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			'big.zip',
			'/home/user/Downloads/big.zip',
			{ totalBytes: 100, receivedBytes: 0 },
		);
		fakeSession.emit('will-download', {}, item);
		item.setSizes({ receivedBytes: 50 });
		item.emit('updated');

		assert.strictEqual(mainAppWindow._calls.length, 0);
	});

	it("removes the 'updated' listener from the item once the download finishes", () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			'big.zip',
			'/home/user/Downloads/big.zip',
			{ totalBytes: 100, receivedBytes: 0 },
		);
		fakeSession.emit('will-download', {}, item);

		assert.strictEqual(item.listenerCount('updated'), 1);
		item.emit('done', {}, 'completed');
		assert.strictEqual(item.listenerCount('updated'), 0);
	});

	it('prefixes the window title with progress while a download is in flight', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow('Chats - Microsoft Teams');
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			'big.zip',
			'/p/big.zip',
			{ totalBytes: 1000, receivedBytes: 0 },
		);
		fakeSession.emit('will-download', {}, item);
		item.setSizes({ receivedBytes: 340 });
		item.emit('updated');

		assert.strictEqual(mainAppWindow._title, '[34%] Chats - Microsoft Teams');
	});

	it('uses an indeterminate marker in the title when total size is unknown', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow('Microsoft Teams');
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('unknown.bin', '/p/unknown.bin', { totalBytes: 0 });
		fakeSession.emit('will-download', {}, item);

		assert.strictEqual(mainAppWindow._title, '[downloading] Microsoft Teams');
	});

	it('strips its own prefix when re-applying so title does not stack', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow('Microsoft Teams');
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('big.zip', '/p/big.zip', { totalBytes: 100, receivedBytes: 10 });
		fakeSession.emit('will-download', {}, item);
		item.setSizes({ receivedBytes: 50 });
		item.emit('updated');
		item.setSizes({ receivedBytes: 90 });
		item.emit('updated');

		assert.strictEqual(mainAppWindow._title, '[90%] Microsoft Teams');
	});

	it('preserves a Teams-set page title when re-applying the prefix', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow('Microsoft Teams');
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('big.zip', '/p/big.zip', { totalBytes: 100, receivedBytes: 10 });
		fakeSession.emit('will-download', {}, item);

		// Simulate Teams updating the page title mid-download (which would
		// normally fire `page-title-updated` and overwrite our prefix).
		mainAppWindow._title = 'New chat - Microsoft Teams';
		item.setSizes({ receivedBytes: 50 });
		item.emit('updated');

		assert.strictEqual(mainAppWindow._title, '[50%] New chat - Microsoft Teams');
	});

	it('clears the title prefix when all downloads finish', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow('Microsoft Teams');
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('big.zip', '/p/big.zip', { totalBytes: 100, receivedBytes: 0 });
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		assert.strictEqual(mainAppWindow._title, 'Microsoft Teams');
	});

	it('leaves the window title untouched when showTitlePrefix is false', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow('Microsoft Teams');
		const manager = new DownloadManager(
			enabledConfig({ download: { showTitlePrefix: false } }),
			mainAppWindow,
		);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('big.zip', '/p/big.zip', { totalBytes: 100, receivedBytes: 25 });
		fakeSession.emit('will-download', {}, item);
		item.setSizes({ receivedBytes: 50 });
		item.emit('updated');
		item.emit('done', {}, 'completed');

		// Title is never prefixed, and the progress bar still receives updates
		// — the title-prefix flag does not gate the other progress channels.
		assert.strictEqual(mainAppWindow._title, 'Microsoft Teams');
		assert.ok(mainAppWindow._calls.length > 0);
	});

	it('survives a destroyed main window during progress updates', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			'big.zip',
			'/home/user/Downloads/big.zip',
			{ totalBytes: 100, receivedBytes: 50 },
		);
		fakeSession.emit('will-download', {}, item);

		mainAppWindow._window._destroy();
		assert.doesNotThrow(() => item.emit('updated'));
	});

	it('does nothing when download.enabled is not set (opt-in default)', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager({});
		const fakeSession = makeFakeSession();
		const onSpy = (...args) => fakeSession._onCalls.push(args);
		fakeSession._onCalls = [];
		fakeSession.on = onSpy;

		manager.initialize(fakeSession);

		// No 'will-download' listener was attached, so a download event would
		// be ignored.
		assert.strictEqual(fakeSession._onCalls.length, 0);
	});

	it('does nothing when download.enabled is explicitly false', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager({ download: { enabled: false } });
		const fakeSession = makeFakeSession();
		fakeSession._onCalls = [];
		fakeSession.on = (...args) => fakeSession._onCalls.push(args);

		manager.initialize(fakeSession);

		assert.strictEqual(fakeSession._onCalls.length, 0);
	});

	it('starts a JobView per download with filename + totalBytes', async () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const jobEmitter = makeFakeJobEmitter();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow, jobEmitter);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			'big.zip',
			'/p/big.zip',
			{ totalBytes: 10000, receivedBytes: 0 },
		);
		fakeSession.emit('will-download', {}, item);

		assert.strictEqual(jobEmitter._calls.starts.length, 1);
		assert.deepStrictEqual(jobEmitter._calls.starts[0], {
			filename: 'big.zip',
			totalBytes: 10000,
		});
	});

	it('updates the JobView on item.updated and finishes on done(completed)', async () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const jobEmitter = makeFakeJobEmitter();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow, jobEmitter);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			'big.zip',
			'/p/big.zip',
			{ totalBytes: 1000, receivedBytes: 0 },
		);
		fakeSession.emit('will-download', {}, item);
		item.setSizes({ receivedBytes: 250 });
		item.emit('updated');

		// Promise chain in the manager defers update; let the microtask run.
		await Promise.resolve();
		await Promise.resolve();

		assert.deepStrictEqual(jobEmitter._calls.updates.at(-1), {
			receivedBytes: 250,
			totalBytes: 1000,
		});

		item.emit('done', {}, 'completed');
		await Promise.resolve();
		await Promise.resolve();
		assert.deepStrictEqual(jobEmitter._calls.finishes.at(-1), { error: '' });
	});

	it("reports the JobView with a non-empty error on cancelled / interrupted", async () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const jobEmitter = makeFakeJobEmitter();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow, jobEmitter);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('big.zip', '/p/big.zip', { totalBytes: 100 });
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'cancelled');

		await Promise.resolve();
		await Promise.resolve();

		assert.match(jobEmitter._calls.finishes.at(-1).error, /cancelled/);
	});

	it('emits LauncherEntry progress aggregated across downloads', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const launcherEmitter = makeFakeLauncherEmitter();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow, null, launcherEmitter);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const a = makeFakeDownloadItem('a', '/p/a', { totalBytes: 100, receivedBytes: 0 });
		const b = makeFakeDownloadItem('b', '/p/b', { totalBytes: 300, receivedBytes: 0 });
		fakeSession.emit('will-download', {}, a);
		fakeSession.emit('will-download', {}, b);
		a.setSizes({ receivedBytes: 50 });
		b.setSizes({ receivedBytes: 150 });
		a.emit('updated');

		const last = launcherEmitter._calls.at(-1);
		assert.strictEqual(last.progressVisible, true);
		assert.strictEqual(last.progress, 0.5);
	});

	it('hides the LauncherEntry progress when all downloads finish', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const launcherEmitter = makeFakeLauncherEmitter();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow, null, launcherEmitter);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('big.zip', '/p/big.zip', { totalBytes: 100, receivedBytes: 0 });
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		assert.strictEqual(launcherEmitter._calls.at(-1).progressVisible, false);
	});

	it('hides LauncherEntry progress in indeterminate state (unknown total)', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow();
		const launcherEmitter = makeFakeLauncherEmitter();
		const manager = new DownloadManager(enabledConfig(), mainAppWindow, null, launcherEmitter);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('unknown.bin', '/p/unknown.bin', { totalBytes: 0 });
		fakeSession.emit('will-download', {}, item);

		assert.strictEqual(launcherEmitter._calls.at(-1).progressVisible, false);
	});

	it('shows per-download percentages in the title for concurrent downloads', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow('Microsoft Teams');
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const a = makeFakeDownloadItem('a', '/p/a', { totalBytes: 100, receivedBytes: 0 });
		const b = makeFakeDownloadItem('b', '/p/b', { totalBytes: 100, receivedBytes: 0 });
		fakeSession.emit('will-download', {}, a);
		fakeSession.emit('will-download', {}, b);
		a.setSizes({ receivedBytes: 34 });
		b.setSizes({ receivedBytes: 78 });
		a.emit('updated');

		assert.strictEqual(mainAppWindow._title, '[34%, 78%] Microsoft Teams');
	});

	it('mixes `downloading` and percent in the title when one item lacks a total', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow('Microsoft Teams');
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const a = makeFakeDownloadItem('a', '/p/a', { totalBytes: 100, receivedBytes: 50 });
		const b = makeFakeDownloadItem('b', '/p/b', { totalBytes: 0 });
		fakeSession.emit('will-download', {}, a);
		fakeSession.emit('will-download', {}, b);

		assert.strictEqual(mainAppWindow._title, '[50%, downloading] Microsoft Teams');
	});

	it('strips the multi-part prefix when re-applying so the title does not stack', () => {
		const DownloadManager = require(downloadManagerPath);
		const mainAppWindow = makeFakeMainAppWindow('Microsoft Teams');
		const manager = new DownloadManager(enabledConfig(), mainAppWindow);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const a = makeFakeDownloadItem('a', '/p/a', { totalBytes: 100, receivedBytes: 10 });
		const b = makeFakeDownloadItem('b', '/p/b', { totalBytes: 100, receivedBytes: 20 });
		fakeSession.emit('will-download', {}, a);
		fakeSession.emit('will-download', {}, b);
		a.setSizes({ receivedBytes: 50 });
		b.setSizes({ receivedBytes: 90 });
		a.emit('updated');

		assert.strictEqual(mainAppWindow._title, '[50%, 90%] Microsoft Teams');
	});

	// Boilerplate shared by the failure-notification tests: boot a manager on
	// a fresh session and run a single download of `url` to terminal `state`.
	function runFailedDownload({ filename, url, state, sizes, config }) {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(config ?? enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem(
			filename,
			`/p/${filename}`,
			sizes ?? { totalBytes: 0, receivedBytes: 0 },
			url,
		);
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, state);
		return item;
	}

	for (const state of ['completed', 'cancelled', 'interrupted']) {
		it(`logs a ${state} download without its filename`, () => {
			const lines = [];
			const capture = (...args) => lines.push(JSON.stringify(args));
			// afterEach restores the originals.
			console.debug = capture;
			console.warn = capture;
			console.error = capture;

			runFailedDownload({ filename: 'secret-merger.docx', url: '', state });

			assert.ok(lines.some((line) => line.includes(`Download ${state}`)));
			assert.deepStrictEqual(lines.filter((line) => line.includes('secret-merger')), []);
		});
	}

	it('shows a policy-block message when an M365 download interrupts with no bytes', () => {
		runFailedDownload({
			filename: 'restricted.docx',
			url: 'https://contoso.sharepoint.com/sites/x/restricted.docx',
			state: 'interrupted',
		});

		assert.strictEqual(notificationInstances.length, 1);
		assert.match(notificationInstances[0].options.title, /blocked by policy/i);
		assert.match(notificationInstances[0].options.body, /Microsoft 365|SharePoint|administrator/i);
	});

	it('opens the source link externally when the policy-block toast is clicked', () => {
		const url = 'https://contoso.sharepoint.com/sites/x/restricted.docx';
		runFailedDownload({ filename: 'restricted.docx', url, state: 'interrupted' });

		notificationInstances[0].emit('click');
		assert.deepStrictEqual(openExternalCalls, [[url]]);
	});

	it('uses the generic failure message for non-M365 interruptions', () => {
		runFailedDownload({
			filename: 'huge.iso',
			url: 'https://downloads.example.com/huge.iso',
			state: 'interrupted',
		});

		assert.strictEqual(notificationInstances[0].options.title, 'Download did not finish');
	});

	it('uses the plain cancelled message for a user-cancelled M365 download with no bytes', () => {
		runFailedDownload({
			filename: 'restricted.docx',
			url: 'https://contoso.sharepoint.com/sites/x/restricted.docx',
			state: 'cancelled',
		});

		assert.strictEqual(notificationInstances[0].options.title, 'Download did not finish');
		assert.match(notificationInstances[0].options.body, /Download cancelled/);
	});

	it('does not mark lookalike hosts as policy blocks', () => {
		runFailedDownload({
			filename: 'file.docx',
			url: 'https://evilmicrosoft.com/file.docx',
			state: 'interrupted',
		});

		assert.strictEqual(notificationInstances[0].options.title, 'Download did not finish');
	});

	it('applies saveDirectory even when notifications and progress are disabled', (t) => {
		const { saveDir, fakeSession } = makeSaveDirManager(t, {
			notifyOnDownloadComplete: false,
			showProgressBar: false,
		});

		const item = makeFakeDownloadItem('report.pdf', '', { totalBytes: 100 });
		fakeSession.emit('will-download', {}, item);

		assert.deepStrictEqual(item._setSavePathCalls, [path.join(saveDir, 'report.pdf')]);
	});

	// Drives one download through a manager configured with `saveDirectory` and
	// returns the save paths it set plus the warnings it logged.
	function savePathsFor(t, saveDirectory) {
		const warn = t.mock.method(console, 'warn', () => {});
		const mkdir = t.mock.method(fs, 'mkdirSync', () => {});
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig({ download: { saveDirectory } }));
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);
		const items = ['a.pdf', 'b.pdf'].map((name) => makeFakeDownloadItem(name, '', { totalBytes: 100 }));
		for (const item of items) fakeSession.emit('will-download', {}, item);
		return {
			paths: items.flatMap((item) => item._setSavePathCalls),
			created: mkdir.mock.calls.map((call) => call.arguments[0]),
			warnings: warn.mock.calls.map((call) => call.arguments.join(' ')),
		};
	}

	function setSnapHome(t, value) {
		const before = process.env.SNAP_REAL_HOME;
		t.after(() => {
			if (before === undefined) delete process.env.SNAP_REAL_HOME;
			else process.env.SNAP_REAL_HOME = before;
		});
		if (value === undefined) delete process.env.SNAP_REAL_HOME;
		else process.env.SNAP_REAL_HOME = value;
	}

	it('expands a leading ~ in saveDirectory to the home folder', (t) => {
		setSnapHome(t, undefined);
		const home = path.join(os.tmpdir(), 'dm-no-such-home');
		t.mock.method(os, 'homedir', () => home);

		const nested = savePathsFor(t, '~/Teams Files');
		const dir = path.join(home, 'Teams Files');
		assert.deepStrictEqual(nested.paths, [path.join(dir, 'a.pdf'), path.join(dir, 'b.pdf')]);
		assert.deepStrictEqual(nested.created, [dir, dir]);
		assert.deepStrictEqual(nested.warnings, []);
	});

	it('takes a bare ~ as the home folder itself', (t) => {
		setSnapHome(t, undefined);
		const home = path.join(os.tmpdir(), 'dm-no-such-home');
		t.mock.method(os, 'homedir', () => home);
		assert.deepStrictEqual(savePathsFor(t, '~').paths, [path.join(home, 'a.pdf'), path.join(home, 'b.pdf')]);
	});

	it('expands ~ to the real home folder inside a snap', (t) => {
		const real = path.join(os.tmpdir(), 'dm-no-such-real-home');
		setSnapHome(t, real);
		assert.strictEqual(savePathsFor(t, '~/Downloads').paths[0], path.join(real, 'Downloads', 'a.pdf'));
	});

	for (const value of ['Downloads', './Downloads', '~someone/Downloads']) {
		it(`ignores the relative saveDirectory ${value}, warning once without naming it`, (t) => {
			const { paths, created, warnings } = savePathsFor(t, value);
			assert.deepStrictEqual(paths, []);
			assert.deepStrictEqual(created, []);
			assert.strictEqual(warnings.length, 1);
			assert.match(warnings[0], /absolute path/);
			assert.ok(!warnings[0].includes(value));
		});
	}

	it('does not apply saveDirectory to an already externally-managed item', (t) => {
		const { fakeSession } = makeSaveDirManager(t);

		// Flag already set (owning feature registered first): the manager must
		// leave the save path untouched.
		const item = makeFakeDownloadItem('attachment.pdf', '/p/attachment.pdf', { totalBytes: 100 });
		item.teamsForLinuxExternallyManaged = true;
		fakeSession.emit('will-download', {}, item);

		assert.deepStrictEqual(item._setSavePathCalls, []);
	});

	it('skips notifications and openWhenDone for externally managed items', async () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig({ download: { openWhenDone: true } }));
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('attachment.pdf', '/p/attachment.pdf', { totalBytes: 100 });
		fakeSession.emit('will-download', {}, item);
		item.teamsForLinuxExternallyManaged = true;
		item.emit('done', {}, 'completed');

		await Promise.resolve();
		assert.strictEqual(notificationInstances.length, 0);
		assert.strictEqual(openPathCalls.length, 0);
	});

	it('does not treat a partially-downloaded M365 file as a policy block', () => {
		runFailedDownload({
			filename: 'big.pptx',
			url: 'https://contoso.sharepoint.com/big.pptx',
			state: 'interrupted',
			sizes: { totalBytes: 1000, receivedBytes: 400 },
		});

		assert.strictEqual(notificationInstances[0].options.title, 'Download did not finish');
	});

	it('does not set a save path when alwaysAskWhereToSave is true', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(
			enabledConfig({ download: { saveDirectory: '/home/user/TeamsFiles', alwaysAskWhereToSave: true } }),
		);
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('report.pdf', '', { totalBytes: 100 });
		fakeSession.emit('will-download', {}, item);

		assert.strictEqual(item._setSavePathCalls.length, 0);
	});

	it('does not set a save path when no saveDirectory configured', () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('report.pdf', '/home/user/Downloads/report.pdf', { totalBytes: 100 });
		fakeSession.emit('will-download', {}, item);

		assert.strictEqual(item._setSavePathCalls.length, 0);
	});

	it('opens the file when openWhenDone is true and the download completes', async () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig({ download: { openWhenDone: true } }));
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const savePath = '/home/user/Downloads/report.pdf';
		const item = makeFakeDownloadItem('report.pdf', savePath, { totalBytes: 100 });
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		await Promise.resolve();
		assert.deepStrictEqual(openPathCalls, [[savePath]]);
	});

	for (const [label, config] of [
		['notifyOnDownloadComplete is false', { download: { notifyOnDownloadComplete: false } }],
		['notifications.enabled is false', { notifications: { enabled: false } }],
	]) {
		for (const showProgressBar of [true, false]) {
			it(`opens the file without a toast when ${label} and showProgressBar is ${showProgressBar}`, async () => {
				const DownloadManager = require(downloadManagerPath);
				const manager = new DownloadManager(
					enabledConfig({ ...config, download: { ...config.download, openWhenDone: true, showProgressBar } }),
				);
				const fakeSession = makeFakeSession();
				manager.initialize(fakeSession);

				const savePath = '/home/user/Downloads/report.pdf';
				const item = makeFakeDownloadItem('report.pdf', savePath, { totalBytes: 100 });
				fakeSession.emit('will-download', {}, item);
				item.emit('done', {}, 'completed');

				await Promise.resolve();
				assert.deepStrictEqual(openPathCalls, [[savePath]]);
				assert.strictEqual(notificationInstances.length, 0);
			});
		}
	}

	it('does not open the file when openWhenDone is false (default)', async () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());
		const fakeSession = makeFakeSession();
		manager.initialize(fakeSession);

		const item = makeFakeDownloadItem('report.pdf', '/home/user/Downloads/report.pdf', { totalBytes: 100 });
		fakeSession.emit('will-download', {}, item);
		item.emit('done', {}, 'completed');

		await Promise.resolve();
		assert.strictEqual(openPathCalls.length, 0);
	});

	it('openExternal refuses non-http(s) schemes', async () => {
		const DownloadManager = require(downloadManagerPath);
		const manager = new DownloadManager(enabledConfig());

		const ok = await manager.openExternal('file:///etc/passwd');
		assert.strictEqual(ok, false);
		assert.strictEqual(openExternalCalls.length, 0);
	});
});
