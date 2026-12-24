'use strict';

const { it } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const vm = require('node:vm');
const { isSecondaryWindowEnabled } = require('../../app/mainAppWindow/secondaryWindow');
const { isControlAction, runControlAction } = require('../../app/mqtt/controlCommands');

const electronPath = require.resolve('electron');
const mediaPath = require.resolve('../../app/mqtt/mediaStatusService');

// initializeMqtt from app/index.js with the real media status service.
function setup(t, config) {
	const saved = [electronPath, mediaPath].map((path) => [path, require.cache[path]]);
	const app = new EventEmitter();
	const ipcMain = new EventEmitter();
	require.cache[electronPath] = { id: electronPath, filename: electronPath, loaded: true, exports: { app, ipcMain } };
	delete require.cache[mediaPath];
	const MQTTMediaStatusService = require(mediaPath);
	t.after(() => {
		for (const [path, entry] of saved) {
			if (entry) require.cache[path] = entry;
			else delete require.cache[path];
		}
	});

	const makeWindow = () => ({ isDestroyed: () => false, webContents: {} });
	const main = makeWindow();
	const secondary = makeWindow();
	const sent = [];
	const calls = { window: main };
	const client = Object.assign(new EventEmitter(), { initialize() {}, async publish() {} });
	const source = fs.readFileSync(require.resolve('../../app/index.js'), 'utf8');
	const start = source.indexOf('function handleShortcutCommand(');
	const end = source.indexOf('function loadMenuToggleSettings(', start);
	assert.ok(start >= 0 && end > start);
	const context = {
		app, MQTTMediaStatusService, isControlAction, runControlAction, isSecondaryWindowEnabled,
		config: { mqtt: { topicPrefix: 'teams' }, ...config },
		console: { info() {}, warn() {}, debug() {}, error() {} },
		microphoneControlState: 'unknown', mqttClient: null, mqttMediaStatusService: null, graphApiClient: null,
		getControlWebContents() {}, createCalendarCommandHandler: () => () => {},
		mainAppWindow: { getCallWindow: () => calls.window, getOtherCallWebContents: () => null },
		MQTTClient: function () { return client; },
		TeamsControlService: class {},
		sendKeyboardEventToWindow: (window) => sent.push(window),
	};
	vm.runInNewContext(`${source.slice(start, end)}\ninitializeMqtt();`, context);

	const flush = () => new Promise((resolve) => setImmediate(resolve));
	return {
		main, secondary, sent, calls,
		async mic(window, state) { ipcMain.emit('microphone-state-changed', { sender: window.webContents }, state); await flush(); },
		async hangUp(window) { app.emit('teams-call-disconnected', window.webContents); await flush(); },
		async command(action, extra) { client.emit('command', { action, shortcut: 'Ctrl+Shift+M', ...extra }); await flush(); },
	};
}

const withSecondary = { secondaryWindow: { enabled: true } };

it('mute checks the microphone of the window it toggles when both are in a call', async (t) => {
	const s = setup(t, withSecondary);
	await s.mic(s.main, 'muted');
	await s.mic(s.secondary, 'speaking');
	await s.command('mute');
	assert.equal(s.sent.length, 0, 'the main call is muted already');
	await s.command('unmute');
	assert.deepEqual(s.sent, [s.main]);
});

it('mute follows the call into the secondary window', async (t) => {
	const s = setup(t, withSecondary);
	await s.mic(s.main, 'muted');
	await s.mic(s.secondary, 'speaking');
	s.calls.window = s.secondary;
	await s.command('mute');
	assert.deepEqual(s.sent, [s.secondary]);
});

it('the end of one call leaves the microphone state of the other', async (t) => {
	const s = setup(t, withSecondary);
	await s.mic(s.main, 'speaking');
	await s.mic(s.secondary, 'muted');
	await s.hangUp(s.secondary);
	await s.command('mute');
	assert.deepEqual(s.sent, [s.main]);
	await s.hangUp(s.main);
	await s.command('mute');
	assert.equal(s.sent.length, 1, 'no call, nothing to mute');
});

it('without a report from that window, mute needs force', async (t) => {
	const s = setup(t, withSecondary);
	await s.mic(s.secondary, 'speaking');
	await s.command('mute');
	assert.equal(s.sent.length, 0);
	await s.command('mute', { force: true });
	assert.deepEqual(s.sent, [s.main]);
});

// A profile's view reports its microphone, but the root window gets the shortcut.
for (const config of [{}, { multiAccount: { enabled: true }, ...withSecondary }]) {
	it(`without a secondary window the last report counts, whoever sent it (${JSON.stringify(config)})`, async (t) => {
		const s = setup(t, config);
		await s.mic({ webContents: {} }, 'speaking');
		await s.command('mute');
		assert.deepEqual(s.sent, [s.main]);
	});
}
