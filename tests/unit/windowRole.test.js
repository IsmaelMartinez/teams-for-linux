'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const activityHub = require('../../app/browser/tools/activityHub');
const ActivityManager = require('../../app/browser/notifications/activityManager');

// ADR-032: a secondary window runs the same preload with a role passed through
// `additionalArguments`. Source-text assertions, as in preloadModules.test.js,
// because preload.js needs the Electron runtime.
describe('preload.js window role', () => {
	const source = readFileSync(join(__dirname, '..', '..', 'app', 'browser', 'preload.js'), 'utf8');

	it('is secondary only when the main process says so', () => {
		assert.match(source, /const IS_SECONDARY_WINDOW = process\.argv\.includes\("--tfl-window-role=secondary"\);/);
	});

	it('leaves exactly the once-per-app tools to the main window', () => {
		const mainOnly = [...source.matchAll(/name: "(\w+)", path: "[^"]+", mainOnly: true/g)].map((m) => m[1]);
		assert.deepStrictEqual(mainOnly.sort(), [
			'dockIconRenderer', 'integratedTitleBar', 'meetingStartDetector', 'mqttStatusMonitor', 'trayIconRenderer',
		]);
		assert.match(source, /if \(IS_SECONDARY_WINDOW && module\.mainOnly === true\) \{\s*skippedCount\+\+;\s*continue;/);
		assert.match(source, /if \(config\.tray\.useMutationTitleLogic && !IS_SECONDARY_WINDOW\)/);
	});

	it('suppresses notifications in a secondary window before any other check', () => {
		assert.match(
			source,
			/function CustomNotification\(title, options\) \{\s*(?:\/\/[^\n]*\n\s*)*if \(IS_SECONDARY_WINDOW\) \{\s*return createNotificationStub\(\);/
		);
	});

	it('listens for the wake lock before anything waits for the config', () => {
		const listener = source.indexOf('ipcRenderer.on("enable-wakelock"');
		assert.ok(listener > 0 && listener < source.indexOf('ipcRenderer.invoke("get-config")'));
	});

	it('reports incoming calls from the main window only', () => {
		assert.match(source, /new ActivityManager\(ipcRenderer, config, \{ forwardIncomingCalls: !IS_SECONDARY_WINDOW \}\)\.start\(\);/);
	});
});

describe('ActivityManager window role', () => {
	const { on, start } = activityHub;
	let registered;

	beforeEach(() => {
		registered = [];
		activityHub.on = (event) => registered.push(event);
		activityHub.start = () => {};
	});

	afterEach(() => Object.assign(activityHub, { on, start }));

	// The idle-state request never answers, so no poll timer is left behind.
	const ipcRenderer = { on: () => {}, invoke: () => new Promise(() => {}) };

	it('reports incoming calls and call state by default', () => {
		new ActivityManager(ipcRenderer, {}).start();
		assert.deepStrictEqual(registered, [
			'incoming-call-created', 'incoming-call-ended', 'call-connected', 'call-disconnected',
		]);
	});

	it('reports only call state when incoming calls are left to the main window', () => {
		new ActivityManager(ipcRenderer, {}, { forwardIncomingCalls: false }).start();
		assert.deepStrictEqual(registered, ['call-connected', 'call-disconnected']);
	});
});
