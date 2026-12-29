'use strict';

const { describe, it, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert');

// On a slow link the initial Teams page load is the step users wait on, so its
// duration is logged at info level; the default log would otherwise not show
// how long Teams took to load, or how long a failed attempt ran before failing.
const electronPath = require.resolve('electron');
const connectionManagerPath = require.resolve('../../app/connectionManager');

function installElectronMock() {
	require.cache[electronPath] = {
		id: electronPath,
		filename: electronPath,
		loaded: true,
		exports: {
			ipcMain: { on() {}, removeListener() {} },
			powerMonitor: { on() {}, removeListener() {} },
			net: {},
		},
	};
}

// loadURL advances the mocked clock by loadMs before settling, standing in for
// a page load that takes that long.
function managerWithFakeWindow({ loadMs, loadError, isLeftBlank }) {
	const ConnectionManager = require('../../app/connectionManager');
	const manager = new ConnectionManager();
	let url = '';
	let reloads = 0;
	const titles = [];
	const loads = [];
	const window = {
		isDestroyed: () => false,
		setTitle: (title) => titles.push(title),
		reload() { reloads += 1; },
		async loadURL(target) {
			loads.push(target);
			mock.timers.tick(loadMs);
			if (loadError) throw loadError;
		},
		webContents: {
			on() {},
			removeListener() {},
			getURL: () => url,
		},
	};
	// start() kicks off a refresh; keep it from running the connectivity sweep.
	const realRefresh = manager.refresh;
	manager.refresh = () => {};
	manager.start('https://teams.cloud.microsoft', {
		window,
		isLeftBlank,
		config: { app: { url: 'https://teams.cloud.microsoft' }, platform: {} },
	});
	manager.refresh = realRefresh;
	manager.isOnline = async () => true;
	return { manager, setUrl: (value) => { url = value; }, reloadCount: () => reloads, titles, loads };
}

describe('ConnectionManager initial page load timing', () => {
	const original = {};
	let infos;
	let errors;
	let manager;

	beforeEach(() => {
		installElectronMock();
		delete require.cache[connectionManagerPath];
		mock.timers.enable({ apis: ['setTimeout', 'Date'] });
		infos = [];
		errors = [];
		for (const level of ['info', 'error', 'warn', 'debug']) original[level] = console[level];
		console.info = (...args) => infos.push(args.join(' '));
		console.error = (...args) => errors.push(args.join(' '));
		console.warn = () => {};
		console.debug = () => {};
	});

	afterEach(() => {
		manager?.cleanup();
		manager = undefined;
		mock.timers.reset();
		Object.assign(console, original);
		delete require.cache[electronPath];
		delete require.cache[connectionManagerPath];
	});

	it('logs the initial load and how long it took at info level', async () => {
		({ manager } = managerWithFakeWindow({ loadMs: 2500 }));
		await manager.load(false);
		assert.deepStrictEqual(infos, [
			'[CONNECTION] Loading initial URL...',
			'[CONNECTION] Teams navigation finished in 2.5s',
		]);
		assert.deepStrictEqual(errors, []);
	});

	it('reports the elapsed time of a failed load and still schedules the retry', async () => {
		// The message embeds the URL (and with it a meeting id); only the code may be logged.
		const loadError = new Error("ERR_CONNECTION_TIMED_OUT (-118) loading 'https://teams.cloud.microsoft/l/meetup-join/19%3ameeting_abc/0'");
		loadError.code = 'ERR_CONNECTION_TIMED_OUT';
		let setUrl;
		let reloadCount;
		({ manager, setUrl, reloadCount } = managerWithFakeWindow({ loadMs: 3000, loadError }));
		await manager.load(false);

		assert.strictEqual(errors.length, 1);
		assert.strictEqual(errors[0], '[CONNECTION] Failed to load page after 3.0s (code: ERR_CONNECTION_TIMED_OUT)');
		assert.ok(!errors[0].includes('meetup-join') && !errors[0].includes('meeting_abc'));
		assert.ok(!infos.some((line) => line.includes('Teams navigation finished in')), 'a failed load is not reported as finished');

		// With a page URL present, refresh() skips a healthy page, so it only
		// reloads here if the failure set needsReload; the reload only happens at
		// all if debouncedRefresh scheduled the retry.
		setUrl('https://teams.cloud.microsoft/v2/');
		mock.timers.tick(1000);
		await new Promise((r) => setImmediate(r));
		assert.strictEqual(reloadCount(), 1, 'the failed load should schedule one debounced reload');
	});

	it('does not retry when Teams redirects the initial load (ERR_ABORTED)', async () => {
		// The msteams:// launcher page redirects in the page; retrying would reload
		// over it and drop the deep link (#3152).
		const loadError = Object.assign(new Error("ERR_ABORTED (-3) loading 'https://teams.microsoft.com/l/call/0/0'"), { code: 'ERR_ABORTED', errno: -3 });
		let setUrl;
		let reloadCount;
		({ manager, setUrl, reloadCount } = managerWithFakeWindow({ loadMs: 1000, loadError }));
		await manager.load(false);

		assert.deepStrictEqual(errors, []);
		assert.deepStrictEqual(infos, [
			'[CONNECTION] Loading initial URL...',
			'[CONNECTION] Teams redirected the initial load after 1.0s',
		]);

		setUrl('https://teams.microsoft.com/v2/');
		mock.timers.tick(1000);
		await new Promise((r) => setImmediate(r));
		assert.strictEqual(reloadCount(), 0, 'a redirected load must not schedule a reload');
	});

	it('loads nothing into a page left blank on purpose, not even on a user reload', async () => {
		let titles;
		let loads;
		let setUrl;
		({ manager, titles, loads, setUrl } = managerWithFakeWindow({ loadMs: 0, isLeftBlank: () => true }));
		setUrl('about:blank');
		await manager.refresh();
		await manager.refresh(true);
		assert.deepStrictEqual(loads, []);
		assert.deepStrictEqual(titles, []);
	});

	it('gives up a load when the page is emptied during the wait for the network', async () => {
		let blank = false;
		let loads;
		({ manager, loads } = managerWithFakeWindow({ loadMs: 0, isLeftBlank: () => blank }));
		manager.isOnline = async () => { blank = true; return true; };
		await manager.refresh();
		assert.deepStrictEqual(loads, []);
		blank = false;
		manager.isOnline = async () => true;
		await manager.refresh();
		assert.deepStrictEqual(loads, ['https://teams.cloud.microsoft']);
	});

	// The process-wide unhandledRejection handler exits the app.
	it('logs a refresh that throws instead of rejecting, and can refresh again', async () => {
		const fake = managerWithFakeWindow({ loadMs: 0 });
		manager = fake.manager;
		manager.isOnline = async () => { throw new TypeError('https://teams.cloud.microsoft/private'); };
		await manager.refresh();
		assert.deepStrictEqual(errors, ['[CONNECTION] Refresh failed (code: TypeError)']);

		manager.isOnline = async () => true;
		await manager.refresh();
		assert.strictEqual(fake.loads.length, 1);
	});

	it('reports how long the connectivity check waited before giving up', async () => {
		({ manager } = managerWithFakeWindow({ loadMs: 0 }));
		manager.isOnline = async () => {
			mock.timers.tick(4000);
			return false;
		};
		await manager.refresh();

		assert.strictEqual(errors.length, 1);
		assert.match(errors[0], /^\[CONNECTION\] No internet connection after 4\.0s$/);
		assert.strictEqual(infos.length, 0, 'an offline wait is not reported as a navigation');
	});
});
