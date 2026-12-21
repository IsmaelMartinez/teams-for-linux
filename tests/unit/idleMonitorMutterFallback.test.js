'use strict';

const { describe, it, before, after, afterEach } = require('node:test');
const assert = require('node:assert');

const electronPath = require.resolve('electron');
const monitorPath = require.resolve('../../app/idle/monitor');

// Loads IdleMonitor against a fake Electron and returns a function that
// answers the "get-system-idle-state" IPC call the renderer makes.
function loadMonitor({ powerState, powerIdleTime, mutterIdleSeconds, timeout = 300 }) {
	let handler;
	let mutterCalls = 0;
	require.cache[electronPath] = {
		id: electronPath,
		filename: electronPath,
		loaded: true,
		exports: {
			ipcMain: { handle: (channel, fn) => { handler = fn; } },
			powerMonitor: {
				getSystemIdleState: () => powerState,
				getSystemIdleTime: () => powerIdleTime,
			},
		},
	};
	delete require.cache[monitorPath];
	const IdleMonitor = require(monitorPath);
	const mutter = {
		getIdleSeconds: async () => {
			mutterCalls += 1;
			return mutterIdleSeconds;
		},
	};
	const monitor = new IdleMonitor({ idleDetection: { timeout, checkInterval: { detectIdle: 10, detectActive: 2 } } }, () => 1, mutter);
	const exitListeners = process.listeners('exit');
	monitor.initialize();
	// initialize() adds an 'exit' listener per instance; drop it again
	for (const listener of process.listeners('exit')) {
		if (!exitListeners.includes(listener)) process.removeListener('exit', listener);
	}
	return { getState: () => handler(), mutterCalls: () => mutterCalls };
}

// Under XWayland the X server can lack an idle counter, so powerMonitor says
// "active" forever, Teams keeps the user active and mobile gets no
// notifications. Mutter's idle time has to be able to overrule that.
describe('IdleMonitor with Mutter idle time', () => {
	const originalDebug = console.debug;

	before(() => {
		console.debug = () => {};
	});

	after(() => {
		console.debug = originalDebug;
	});

	afterEach(() => {
		delete require.cache[electronPath];
		delete require.cache[monitorPath];
	});

	it('reports idle when powerMonitor is stuck on active but Mutter is past the timeout', async () => {
		const { getState } = loadMonitor({ powerState: 'active', powerIdleTime: 0, mutterIdleSeconds: 300 });

		const state = await getState();
		assert.strictEqual(state.system, 'idle');
		assert.strictEqual(state.userIdle, 1);
	});

	it('stays active while Mutter is below the timeout', async () => {
		const { getState } = loadMonitor({ powerState: 'active', powerIdleTime: 0, mutterIdleSeconds: 299 });

		assert.strictEqual((await getState()).system, 'active');
	});

	it('stays active when Mutter cannot be asked', async () => {
		const { getState } = loadMonitor({ powerState: 'active', powerIdleTime: 12, mutterIdleSeconds: null });

		assert.strictEqual((await getState()).system, 'active');
	});

	it('does not ask Mutter when powerMonitor already reports idle or locked', async () => {
		for (const powerState of ['idle', 'locked']) {
			const { getState, mutterCalls } = loadMonitor({ powerState, powerIdleTime: 400, mutterIdleSeconds: 0 });

			assert.strictEqual((await getState()).system, powerState);
			assert.strictEqual(mutterCalls(), 0);
		}
	});
});
