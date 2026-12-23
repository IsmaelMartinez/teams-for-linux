'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const DBusControlService = require('../../app/dbus/controlService');
const { CalendarExportError } = require('../../app/control/calendarExport');
const TeamsControlService = require('../../app/control/teamsControlService');

const DEFAULT_NAME = 'com.github.IsmaelMartinez.teams_for_linux';
const OBJECT_PATH = '/com/github/IsmaelMartinez/teams_for_linux';
const INTERFACE_NAME = `${DEFAULT_NAME}.Control`;
const STATE = {
	presenceStatus: 'busy', presenceStatusCode: 2, inCall: true, incomingCall: false,
	incomingCallCaller: null, cameraEnabled: true, microphoneState: 'muted',
	microphoneControlState: 'muted', screenSharing: false, meetingStarted: false,
};

function fixture(options = {}) {
	const connection = new EventEmitter();
	connection.end = options.end || (() => {});
	connection.messages = [];
	connection.message = (message) => connection.messages.push(message);
	const bus = {
		serial: 1,
		connection,
		sessionBusCalls: 0,
		exports: [],
		names: [],
		releases: [],
		sessionBus() {
			return this;
		},
		exportInterface(implementation, path, descriptor) {
			if (options.exportError) throw options.exportError;
			this.exports.push({ implementation, path, descriptor });
		},
		requestName(name, flags, callback) {
			this.names.push({ name, flags, callback });
			if (options.requestError) throw options.requestError;
			if (options.autoReply !== false) {
				callback(options.callbackError || null, options.result ?? 1);
			}
		},
		releaseName(name, callback) {
			this.releases.push(name);
			if (options.releaseError) throw options.releaseError;
			callback?.();
		},
	};
	const dbus = {
		sessionBus() {
			if (options.sessionBusError) throw options.sessionBusError;
			bus.sessionBusCalls += 1;
			return bus;
		},
	};
	const logs = { info: [], warn: [] };
	const logger = {
		info: (message) => logs.info.push(message),
		warn: (...args) => logs.warn.push(args.length === 1 ? args[0] : args),
	};
	const calls = [];
	const control = new EventEmitter();
	control.getState = options.getState || (() => options.state ?? STATE);
	Object.assign(control, Object.fromEntries(['acceptAudio', 'acceptVideo', 'declineCall', 'toggleMute', 'mute', 'unmute', 'toggleVideo', 'toggleHandRaise', 'leaveCall', 'setStatus', 'resetStatus'].map((method) => [
		method,
		(...args) => {
			calls.push([method, ...args]);
			return options.controlResult ?? true;
		},
	])));
	bus.sentSignals = [];
	bus.sendSignal = (...args) => {
		if (options.signalError) throw options.signalError;
		bus.sentSignals.push(args);
	};
	const service = new DBusControlService(control, {
		dbus,
		busName: options.busName,
		calendarExport: options.calendarExport,
		env: options.env || {},
		platform: options.platform || 'linux',
		logger,
		startupTimeout: options.startupTimeout ?? 1000,
	});
	return { bus, calls, logs, service };
}

describe('DBusControlService', () => {
	it('uses session bus, exact descriptor and default name with DO_NOT_QUEUE', () => {
		const { bus, service } = fixture();
		service.start();
		assert.equal(bus.sessionBusCalls, 1);
		assert.equal(bus.names.length, 1);
		assert.deepEqual(bus.names[0], { name: DEFAULT_NAME, flags: 0x4, callback: bus.names[0].callback });
		assert.equal(bus.exports[0].path, OBJECT_PATH);
		assert.deepEqual(bus.exports[0].descriptor, {
			name: INTERFACE_NAME,
			methods: {
				AcceptAudio: ['', 'b'],
				AcceptVideo: ['', 'b'],
				DeclineCall: ['', 'b'],
				ToggleMute: ['', 'b'], Mute: ['b', 'b'], Unmute: ['b', 'b'],
				ToggleVideo: ['', 'b'], ToggleHandRaise: ['', 'b'], LeaveCall: ['', 'b'],
				SetStatus: ['s', 'b'],
				ResetStatus: ['', 'b'],
				GetState: ['', 's'],
				GetCalendar: ['ss', 's'],
			},
			signals: {
				StateChanged: ['s', 'stateJson'], PresenceChanged: ['si', 'status', 'statusCode'],
				InCallChanged: ['b', 'inCall'], IncomingCallChanged: ['b', 'incomingCall'],
				IncomingCallCallerChanged: ['s', 'callerJson'], CameraChanged: ['b', 'enabled'],
				MicrophoneChanged: ['s', 'state'], MicrophoneControlChanged: ['s', 'state'],
				ScreenSharingChanged: ['b', 'sharing'], MeetingStartedChanged: ['b', 'started'],
				CallParticipantsChanged: ['s', 'participantsJson'],
			},
			properties: {},
		});
	});

	it('uses FLATPAK_ID as the requested bus name', () => {
		const { bus, service } = fixture({ env: { FLATPAK_ID: 'org.example.Teams' } });
		service.start();
		assert.equal(bus.names[0].name, 'org.example.Teams');
	});

	it('uses the configured name for ownership and release without changing the API', () => {
		const name = `${DEFAULT_NAME}.Work`;
		const { bus, service } = fixture({ busName: name, env: { FLATPAK_ID: 'org.example.Teams' } });
		service.start();
		assert.equal(bus.names[0].name, name);
		assert.equal(bus.names[0].flags, 0x4);
		assert.equal(bus.exports[0].path, OBJECT_PATH);
		assert.equal(bus.exports[0].descriptor.name, INTERFACE_NAME);
		assert.deepEqual(JSON.parse(bus.exports[0].implementation.GetState()), STATE);
		service.control.emit('state-changed', STATE);
		assert.ok(bus.sentSignals.length > 0);
		for (const [path, iface] of bus.sentSignals) {
			assert.equal(path, OBJECT_PATH);
			assert.equal(iface, INTERFACE_NAME);
		}
		service.stop();
		assert.deepEqual(bus.releases, [name]);
	});

	it('preserves native and Flatpak defaults for an unset or empty name', () => {
		for (const busName of [undefined, null, '']) {
			for (const env of [{}, { FLATPAK_ID: 'org.example.Teams' }]) {
				const { bus, service } = fixture({ busName, env });
				service.start();
				assert.equal(bus.names[0].name, env.FLATPAK_ID || DEFAULT_NAME);
				service.stop();
			}
		}
	});

	it('accepts well-known bus names including hyphens, underscores and the length limit', () => {
		for (const busName of ['org.example.Teams.work-1', 'org._profile.-work', `a.${'b'.repeat(253)}`]) {
			const { bus, service } = fixture({ busName });
			service.start();
			assert.equal(bus.names[0].name, busName);
			service.stop();
		}
	});

	it('rejects invalid or unique names without connecting, falling back or logging their values', () => {
		for (const busName of [
			':1.42', 'single', '.org.example', 'org..example', 'org.example.',
			'1org.example', 'org.1example', 'org.example/work', 'org.example work',
			'org.exámple', 'org.example\n', 'org.example\0', `a.${'b'.repeat(254)}`,
			false, 42, [], {},
		]) {
			const { bus, service, logs } = fixture({ busName });
			assert.doesNotThrow(() => service.start());
			assert.equal(bus.sessionBusCalls, 0);
			assert.equal(service.active, false);
			assert.deepEqual(logs.warn, ['[DBUS_CONTROL] Invalid bus name; service disabled']);
		}
	});

	for (const result of [1, 4]) {
		it(`exports methods when requestName reports owner result ${result}`, () => {
			const { bus, service } = fixture({ result });
			service.start();
			assert.equal(bus.exports.length, 1);
			assert.equal(service.active, true);
		});
	}

	it('delegates every command with exact arguments and boolean return values', () => {
		const { bus, calls, service } = fixture();
		service.start();
		const { implementation } = bus.exports[0];
		assert.equal(implementation.AcceptAudio(), true);
		assert.equal(implementation.AcceptVideo(), true);
		assert.equal(implementation.DeclineCall(), true);
		for (const method of ['ToggleMute', 'ToggleVideo', 'ToggleHandRaise', 'LeaveCall']) assert.equal(implementation[method](), true);
		assert.equal(implementation.SetStatus('busy'), true);
		assert.equal(implementation.ResetStatus(), true);
		assert.equal(implementation.Mute(true), true);
		assert.equal(implementation.Unmute(false), true);
		assert.deepEqual(calls, [
			['acceptAudio'], ['acceptVideo'], ['declineCall'],
			['toggleMute'], ['toggleVideo'], ['toggleHandRaise'], ['leaveCall'], ['setStatus', 'busy'], ['resetStatus'], ['mute', true], ['unmute', false],
		]);
	});

	it('requires actual booleans for forced mute methods and propagates false without dispatch', () => {
		const { bus, calls, service } = fixture(); service.start();
		const api = bus.exports[0].implementation;
		for (const value of [undefined, null, 0, 1, 'true']) {
			assert.equal(api.Mute(value), false); assert.equal(api.Unmute(value), false);
		}
		assert.equal(api.Mute(true), true); assert.equal(api.Unmute(false), true);
		assert.deepEqual(calls, [['mute', true], ['unmute', false]]);
	});

	it('returns a JSON state snapshot, and returns a safe error snapshot on failure', () => {
		const { bus, service } = fixture(); service.start();
		const api = bus.exports[0].implementation;
		const result = api.GetState(); assert.equal(typeof result, 'string'); assert.deepEqual(JSON.parse(result), STATE);
		service.control.getState = () => { throw Error('private'); };
		assert.deepEqual(JSON.parse(api.GetState()), { error: 'State unavailable' });
	});

	it('returns the calendar as JSON to the caller only', async () => {
		const { bus, service } = fixture({ calendarExport: true });
		const requests = [];
		service.control.getCalendar = async (...args) => { requests.push(args); return { value: [{ subject: 'Planning' }] }; };
		service.start();
		// dbus-native appends the message to the arguments.
		const reply = await bus.exports[0].implementation.GetCalendar('2026-01-05', '2026-01-06', { sender: ':1.42' });
		assert.deepEqual(JSON.parse(reply), { value: [{ subject: 'Planning' }] });
		assert.deepEqual(requests, [['2026-01-05', '2026-01-06']]);
		assert.deepEqual(bus.sentSignals, []);
	});

	it('refuses GetCalendar without the opt-in, before asking for anything', async () => {
		for (const calendarExport of [undefined, false, 'true']) {
			const { bus, service } = fixture({ calendarExport });
			service.control.getCalendar = () => assert.fail('must not be called');
			service.start();
			await assert.rejects(bus.exports[0].implementation.GetCalendar('2026-01-05', '2026-01-06'), {
				dbusName: 'org.freedesktop.DBus.Error.AccessDenied', message: 'dbusControl.calendarExport.enabled is off',
			});
		}
	});

	it('answers a failed GetCalendar with a named error, and never with an unknown message', async () => {
		const { bus, logs, service } = fixture({ calendarExport: true }); service.start();
		for (const [error, dbusName, message] of [
			[new CalendarExportError('invalid-range', 'bad dates'), 'org.freedesktop.DBus.Error.InvalidArgs', 'bad dates'],
			[new CalendarExportError('unavailable', 'no answer', 'unknown'), `${INTERFACE_NAME}.Error.GraphUnavailable`, 'no answer'],
			[new CalendarExportError('failed', 'refused', 403), `${INTERFACE_NAME}.Error.GraphFailed`, 'refused'],
			[new Error('SECRET'), 'org.freedesktop.DBus.Error.Failed', 'Calendar request failed'],
		]) {
			service.control.getCalendar = async () => { throw error; };
			await assert.rejects(bus.exports[0].implementation.GetCalendar('2026-01-05', '2026-01-06'), { dbusName, message });
		}
		assert.equal(logs.warn.length, 4);
		assert.ok(!JSON.stringify(logs).includes('SECRET'));
		assert.ok(!JSON.stringify(logs).includes('2026-01'));
	});

	it('names the errors of the real control service', async () => {
		const { bus, service } = fixture({ calendarExport: true });
		let client = null;
		service.control = new TeamsControlService({ getGraphApiClient: () => client });
		service.start();
		const { GetCalendar } = bus.exports[0].implementation;
		await assert.rejects(GetCalendar('2026-02-30', '2026-03-05'), { dbusName: 'org.freedesktop.DBus.Error.InvalidArgs' });
		await assert.rejects(GetCalendar('2026-01-05', '2026-01-06'), { dbusName: `${INTERFACE_NAME}.Error.GraphUnavailable` });
		client = { getCalendarView: async () => ({ success: false, status: 403 }) };
		await assert.rejects(GetCalendar('2026-01-05', '2026-01-06'), { dbusName: `${INTERFACE_NAME}.Error.GraphFailed` });
	});

	it('refuses GetCalendar after stop', async () => {
		const { bus, service } = fixture({ calendarExport: true }); service.start();
		service.control.getCalendar = () => assert.fail('must not be called');
		service.stop();
		await assert.rejects(bus.exports[0].implementation.GetCalendar('2026-01-05', '2026-01-06'), { message: 'Service stopped' });
	});

	it('omits an arbitrary shortcut API and a calendar signal, and ignores the former environment setting', () => {
		const { bus, service } = fixture({ env: { TEAMS_FOR_LINUX_DBUS_CALENDAR_ALLOWED_SENDERS: ':1.42' } });
		service.start();
		const { descriptor, implementation } = bus.exports[0];
		assert.equal(Object.hasOwn(descriptor.methods, 'SendShortcut'), false);
		assert.equal(Object.hasOwn(implementation, 'SendShortcut'), false);
		assert.equal(Object.hasOwn(descriptor.signals, 'CalendarReceived'), false);
		assert.equal(service.calendarAllowedSenders, undefined);
		service.stop();
	});

	it('publishes typed state signals only for changed fields and serializes copied snapshots', () => {
		const { bus, service } = fixture(); service.start();
		const snapshot = { ...STATE, incomingCall: true, incomingCallCaller: { name: 'Ada' }, screenSharing: true, meetingStarted: true };
		service.control.emit('state-changed', snapshot);
		assert.deepEqual(bus.sentSignals.map(([, , name, signature]) => [name, signature]), [
			['StateChanged', 's'], ['PresenceChanged', 'si'], ['InCallChanged', 'b'], ['IncomingCallChanged', 'b'],
			['CameraChanged', 'b'], ['MicrophoneChanged', 's'], ['MicrophoneControlChanged', 's'],
			['ScreenSharingChanged', 'b'], ['MeetingStartedChanged', 'b'], ['IncomingCallCallerChanged', 's'],
			['CallParticipantsChanged', 's'],
		]);
		for (const [path, iface, , , args] of bus.sentSignals) { assert.equal(path, OBJECT_PATH); assert.equal(iface, INTERFACE_NAME); assert.ok(Array.isArray(args)); }
		assert.deepEqual(JSON.parse(bus.sentSignals[0][4][0]), snapshot);
		bus.sentSignals.length = 0;
		snapshot.incomingCallCaller.name = 'mutated';
		service.control.emit('state-changed', { ...STATE, incomingCall: true, incomingCallCaller: { name: 'Ada' }, screenSharing: true, meetingStarted: true });
		assert.deepEqual(bus.sentSignals.map(([, , name]) => name), ['StateChanged']);
		assert.deepEqual(service.lastState.incomingCallCaller, { name: 'Ada' });
	});

	it('contains sendSignal errors and removes listeners across stop/restart', async () => {
		const { bus, service, logs } = fixture(); service.start();
		const stateListeners = service.control.listenerCount('state-changed');
		bus.sendSignal = () => { throw Error('bus down'); };
		assert.doesNotThrow(() => service.control.emit('state-changed', STATE));
		assert.ok(logs.warn.length);
		service.stop(); assert.equal(service.control.listenerCount('state-changed'), stateListeners - 1);
		service.start(); assert.equal(service.control.listenerCount('state-changed'), stateListeners);
		service.stop();
	});

	it('does not expose inherited Object prototype handlers', () => {
		const { bus, service } = fixture();
		service.start();
		const implementation = bus.exports[0].implementation;
		assert.equal(Object.getPrototypeOf(implementation), null);
		for (const handler of ['toString', 'constructor', '__defineGetter__']) {
			assert.equal(Object.hasOwn(implementation, handler), false);
		}
	});

	it('returns false for non-boolean delegate results and catches delegate errors without logging input', () => {
		const { bus, service } = fixture({ controlResult: 1 });
		service.start();
		assert.equal(bus.exports[0].implementation.AcceptAudio(), false);
		service.control.toggleMute = () => { throw Error('failure'); };
		assert.equal(bus.exports[0].implementation.ToggleMute(), false);
	});

	it('keeps sessionBus and requestName throws nonfatal', () => {
		const sessionFailure = fixture({ sessionBusError: Error('offline') });
		sessionFailure.service.start();
		assert.equal(sessionFailure.service.bus, null);
		assert.ok(sessionFailure.logs.warn.length);
		const requestFailure = fixture({ requestError: Error('request failed') });
		requestFailure.service.start();
		assert.equal(requestFailure.service.bus, null);
		assert.ok(requestFailure.logs.warn.length);
	});

	it('handles request callback errors and name conflicts nonfatally', () => {
		for (const options of [{ callbackError: Error('callback') }, { result: 2 }, { result: 3 }, { result: 0 }]) {
			const { bus, service, logs } = fixture(options);
			service.start();
			assert.equal(service.active, false);
			assert.equal(bus.exports.length, 0);
			assert.ok(logs.warn.length);
		}
	});

	it('handles export failure and connection error/end without crashing', () => {
		const failedExport = fixture({ exportError: Error('export') });
		failedExport.service.start();
		assert.equal(failedExport.service.active, false);
		assert.equal(failedExport.bus.releases.length, 1);
		for (const event of ['error', 'end']) {
			const { bus, service, logs } = fixture({ autoReply: false });
			service.start();
			bus.connection.emit(event, Error('connection gone'));
			assert.equal(service.bus, null);
			assert.ok(logs.warn.length);
		}
	});

	it('stop releases owned name, ends connection best-effort and is idempotent', () => {
		let endCount = 0;
		const { bus, service } = fixture({ end: () => { endCount += 1; } });
		service.start();
		service.stop();
		service.stop();
		assert.deepEqual(bus.releases, [DEFAULT_NAME]);
		assert.equal(endCount, 1);
		assert.equal(service.active, false);
	});

	it('stop without name ownership does not call releaseName', () => {
		const { bus, service } = fixture({ autoReply: false });
		service.start();
		service.stop();
		assert.deepEqual(bus.releases, []);
	});

	it('exported method returns false after stop without calling control', () => {
		const { bus, calls, service } = fixture();
		service.start();
		const implementation = bus.exports[0].implementation;
		service.stop();
		assert.equal(implementation.AcceptAudio(), false);
		assert.deepEqual(calls, []);
	});

	it('contains releaseName and connection.end failures', () => {
		const { service, logs } = fixture({ releaseError: Error('release'), end: () => { throw Error('end'); } });
		service.start();
		service.stop();
		assert.equal(service.bus, null);
		assert.equal(logs.warn.length, 2);
	});

	it('start twice creates one connection, ignores late name replies and connection errors after stop', () => {
		const { bus, service, logs } = fixture({ autoReply: false });
		service.start();
		service.start();
		assert.equal(bus.names.length, 1);
		const lateReply = bus.names[0].callback;
		service.stop();
		lateReply(null, 1);
		assert.doesNotThrow(() => bus.connection.emit('error', Error('late connection error')));
		assert.equal(bus.exports.length, 0);
		assert.equal(service.active, false);
		assert.equal(logs.warn.some((message) => message.includes('late connection error')), false);
	});

	it('ignores stale replies from a previous connection after restart', () => {
		const connections = [];
		const dbus = { sessionBus: () => {
			const connection = new EventEmitter();
			connection.end = () => {};
			const bus = { connection, implementation: null, exportInterface(implementation) {
				this.implementation = implementation;
			}, requestName(name, flags, callback) {
				this.callback = callback;
			}, releaseName() {} };
			connections.push(bus);
			return bus;
		} };
		const service = new DBusControlService({ acceptAudio: () => true }, { dbus, platform: 'linux', logger: { info() {}, warn() {} } });
		service.start();
		connections[0].callback(null, 1);
		const oldImplementation = connections[0].implementation;
		service.stop();
		service.start();
		connections[1].callback(null, 1);
		assert.equal(service.active, true);
		const newImplementation = connections[1].implementation;
		assert.equal(oldImplementation.AcceptAudio(), false);
		assert.equal(newImplementation.AcceptAudio(), true);
		service.stop();
	});

	it('times out startup and ignores subsequent name callback', async () => {
		const { bus, service } = fixture({ autoReply: false, startupTimeout: 5 });
		service.start();
		const lateReply = bus.names[0].callback;
		await new Promise((resolve) => setTimeout(resolve, 20));
		lateReply(null, 1);
		assert.equal(service.bus, null);
		assert.equal(bus.exports.length, 0);
	});

	it('does not load or connect to D-Bus on non-Linux platforms', () => {
		const service = new DBusControlService({}, { platform: 'darwin', logger: { info() {}, warn() {} } });
		assert.doesNotThrow(() => service.start());
		assert.equal(service.bus, null);
	});
});
