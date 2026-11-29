'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');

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
});
