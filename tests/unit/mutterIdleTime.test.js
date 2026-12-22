'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');

const { EventEmitter } = require('node:events');

const MutterIdleTime = require('../../app/idle/mutterIdleTime');

function busReplying(...replies) {
	const calls = [];
	return {
		calls,
		invoke(message, callback) {
			calls.push(message);
			const reply = replies.length > 1 ? replies.shift() : replies[0];
			reply(callback);
		},
	};
}

const ok = (idleMs) => (callback) => callback(null, idleMs);
const fail = (error) => (callback) => callback(error);

// Mutter is the second opinion on idle time for sessions where the X server
// has no idle counter (XWayland). It must never break the powerMonitor path.
describe('MutterIdleTime.getIdleSeconds', () => {
	it('asks Mutter for the idle time and returns whole seconds', async () => {
		const bus = busReplying(ok(301999));
		const source = new MutterIdleTime({ getBus: () => bus, platform: 'linux' });

		assert.strictEqual(await source.getIdleSeconds(), 301);
		assert.deepStrictEqual(bus.calls[0], {
			destination: 'org.gnome.Mutter.IdleMonitor',
			path: '/org/gnome/Mutter/IdleMonitor/Core',
			interface: 'org.gnome.Mutter.IdleMonitor',
			member: 'GetIdletime',
		});
	});

	it('accepts a 64-bit reply delivered as a string', async () => {
		const bus = busReplying(ok('5000'));
		const source = new MutterIdleTime({ getBus: () => bus, platform: 'linux' });

		assert.strictEqual(await source.getIdleSeconds(), 5);
	});

	it('does not open a bus outside Linux', async () => {
		let opened = false;
		const source = new MutterIdleTime({
			getBus: () => {
				opened = true;
				return busReplying(ok(0));
			},
			platform: 'darwin',
		});

		assert.strictEqual(await source.getIdleSeconds(), null);
		assert.strictEqual(opened, false);
	});

	it('stops asking after Mutter is found to be missing', async () => {
		const bus = busReplying(fail(['org.freedesktop.DBus.Error.ServiceUnknown']));
		const source = new MutterIdleTime({ getBus: () => bus, platform: 'linux' });

		assert.strictEqual(await source.getIdleSeconds(), null);
		assert.strictEqual(await source.getIdleSeconds(), null);
		assert.strictEqual(bus.calls.length, 1);
	});

	it('returns null when the session bus cannot be opened', async () => {
		const source = new MutterIdleTime({
			getBus: () => {
				throw new Error('no session bus');
			},
			platform: 'linux',
		});

		assert.strictEqual(await source.getIdleSeconds(), null);
	});

	it('returns null when Mutter never replies', async () => {
		const bus = { invoke() {} };
		const source = new MutterIdleTime({
			getBus: () => bus,
			platform: 'linux',
			replyTimeoutMs: 10,
		});

		assert.strictEqual(await source.getIdleSeconds(), null);
	});

	it('rejects a reply that is not an idle time', async () => {
		const bus = busReplying(ok(undefined));
		const source = new MutterIdleTime({ getBus: () => bus, platform: 'linux' });

		assert.strictEqual(await source.getIdleSeconds(), null);
	});

	// dbus-native reports a failed connect (stale DBUS_SESSION_BUS_ADDRESS,
	// refused socket) as an async 'error' event on bus.connection. Unhandled, it
	// reaches the app's uncaughtException handler and exits the app.
	it('survives a bus connection error while a call is pending', async () => {
		const connection = new EventEmitter();
		let opened = 0;
		const bus = {
			connection,
			invoke() {
				setImmediate(() => connection.emit('error', new Error('connect ENOENT')));
			},
		};
		const source = new MutterIdleTime({
			getBus: () => {
				opened += 1;
				return bus;
			},
			platform: 'linux',
			replyTimeoutMs: 60000,
		});

		// Settles from the error event, not from the 60 s reply timeout
		assert.strictEqual(await source.getIdleSeconds(), null);
		assert.strictEqual(await source.getIdleSeconds(), null);
		assert.strictEqual(opened, 1);
	});

	it('survives a bus connection error between calls', async () => {
		const connection = new EventEmitter();
		const bus = { ...busReplying(ok(1000)), connection };
		let opened = 0;
		const source = new MutterIdleTime({
			getBus: () => {
				opened += 1;
				return bus;
			},
			platform: 'linux',
		});

		assert.strictEqual(await source.getIdleSeconds(), 1);
		assert.doesNotThrow(() => connection.emit('error', new Error('socket closed')));
		assert.strictEqual(await source.getIdleSeconds(), null);
		assert.strictEqual(opened, 1);
		assert.strictEqual(bus.calls.length, 1);
	});
});
