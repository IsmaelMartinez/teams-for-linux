'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const SystemDnd = require('../../app/notifications/systemDnd');

const make = (reply, extra = {}) => {
	const calls = [];
	const dnd = new SystemDnd({
		platform: 'linux',
		replyTimeoutMs: 20,
		getBus: () => ({
			invoke: (msg, cb) => {
				calls.push(msg);
				if (reply) reply(cb);
			},
		}),
		...extra,
	});
	return { dnd, calls };
};

describe('SystemDnd', () => {
	it('reads Inhibited from org.freedesktop.Notifications', async () => {
		const { dnd, calls } = make((cb) => cb(null, [[{ type: 'b' }], [true]]));
		assert.strictEqual(await dnd.isInhibited(), true);
		assert.strictEqual(calls[0].member, 'Get');
		assert.deepStrictEqual(calls[0].body, [
			'org.freedesktop.Notifications',
			'Inhibited',
		]);
	});

	it('reports false when DND is off', async () => {
		const { dnd } = make((cb) => cb(null, [[{ type: 'b' }], [false]]));
		assert.strictEqual(await dnd.isInhibited(), false);
	});

	it('reports false when the property is missing', async () => {
		const { dnd } = make((cb) => cb(['org.freedesktop.DBus.Error.UnknownProperty']));
		assert.strictEqual(await dnd.isInhibited(), false);
	});

	it('reports false when nobody answers', async () => {
		const { dnd } = make(null);
		assert.strictEqual(await dnd.isInhibited(), false);
	});

	it('reports false off Linux without touching the bus', async () => {
		const { dnd, calls } = make(null, { platform: 'darwin' });
		assert.strictEqual(await dnd.isInhibited(), false);
		assert.strictEqual(calls.length, 0);
	});

	for (const event of ['error', 'end']) {
		it(`opens a new bus after the connection emits ${event}`, async () => {
			const { EventEmitter } = require('node:events');
			const connections = [];
			const dnd = new SystemDnd({
				platform: 'linux',
				replyTimeoutMs: 20,
				getBus: () => {
					const connection = new EventEmitter();
					connections.push(connection);
					return {
						connection,
						invoke: (msg, cb) => cb(null, [[{ type: 'b' }], [true]]),
					};
				},
			});
			await dnd.isInhibited();
			await dnd.isInhibited();
			assert.strictEqual(connections.length, 1);
			connections[0].emit(event);
			await dnd.isInhibited();
			assert.strictEqual(connections.length, 2);
		});
	}
});
