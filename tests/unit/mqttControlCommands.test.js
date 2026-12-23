'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { isControlAction, runControlAction } = require('../../app/mqtt/controlCommands');
const TeamsControlService = require('../../app/control/teamsControlService');
const { shared, mqtt } = require('../../app/control/contract');
const { MQTTClient } = require('../../app/mqtt');
const { captureConsole } = require('./helpers/captureConsole');

captureConsole();

const EXPECTED_CALLS = {
	'accept-audio': ['acceptAudio'],
	'accept-video': ['acceptVideo'],
	'decline': ['declineCall'],
	'set-status': ['setStatus', 'busy'],
	'reset-status': ['resetStatus'],
};

function fakeControl(result = true) {
	const calls = [];
	const record = (name) => (...args) => { calls.push([name, ...args]); return result; };
	const control = Object.fromEntries(Object.values(EXPECTED_CALLS).map(([name]) => [name, record(name)]));
	return { control, calls };
}

// The real control service, recording what it would do to Teams.
function realControl() {
	const scripts = [];
	const callActions = [];
	const webContents = {
		isDestroyed: () => false,
		executeJavaScript: async (script) => { scripts.push(script); return true; },
	};
	const control = new TeamsControlService({
		getShortcutWebContents: () => webContents,
		performIncomingCallAction: (action) => { callActions.push(action); return true; },
	});
	return { control, scripts, callActions };
}

/** Parse a raw message with the MQTT client and return the command it emits, or null. */
function receive(message) {
	const client = new MQTTClient({ mqtt: {} });
	let received = null;
	client.on('command', (command) => { received = command; });
	client.handleCommand(JSON.stringify(message));
	return received;
}

describe('MQTT control actions', () => {
	for (const [action, call] of Object.entries(EXPECTED_CALLS)) {
		it(`${action} calls ${call[0]}`, () => {
			const { control, calls } = fakeControl();
			assert.equal(isControlAction(action), true);
			assert.equal(runControlAction(control, receive({ action, status: 'busy' })), true);
			assert.deepEqual(calls, [call]);
		});

		it(`${action} reports false when the service does not dispatch it`, () => {
			assert.equal(runControlAction(fakeControl(false).control, { action, status: 'busy' }), false);
		});
	}

	it('leaves every other action to its own handler', () => {
		for (const action of ['toggle-mute', 'mute', 'leave', 'get-calendar', 'toString', '__proto__']) {
			assert.equal(isControlAction(action), false, action);
		}
	});

	it('covers every call and presence action the contract lists', () => {
		const declared = mqtt.actions
			.filter(({ command }) => ['incoming-call', 'presence'].includes(shared.commands[command].effect))
			.map(({ action }) => action);
		assert.deepEqual(declared, Object.keys(EXPECTED_CALLS));
	});
});

describe('MQTT control actions on the control service', () => {
	it('dispatches the call actions', () => {
		const { control, callActions } = realControl();
		for (const action of ['accept-audio', 'accept-video', 'decline']) {
			assert.equal(runControlAction(control, receive({ action })), true, action);
		}
		assert.deepEqual(callActions, ['ACCEPT_AUDIO', 'ACCEPT_VIDEO', 'DECLINE']);
	});

	it('accepts every status the contract lets you set', () => {
		const { control, scripts } = realControl();
		for (const status of shared.presence.settable) {
			assert.equal(runControlAction(control, receive({ action: 'set-status', status })), true, status);
		}
		assert.equal(scripts.length, shared.presence.settable.length);
	});

	it('refuses a missing, unknown or non-string status without touching Teams', () => {
		const { control, scripts } = realControl();
		for (const status of [undefined, '', 'unknown', 'Busy', 'toString', 2, null, ['busy'], { status: 'busy' }]) {
			assert.equal(runControlAction(control, receive({ action: 'set-status', status })), false, String(status));
		}
		assert.deepEqual(scripts, []);
	});
});
