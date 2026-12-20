'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const { createProcessCrashLog, describeProcessGone } = require('../../app/diagnostics/processCrashes');

function quietLogger() {
	const warnings = [];
	return { warnings, warn: (...args) => warnings.push(args) };
}

describe('describeProcessGone', () => {
	it('keeps the Chromium-defined fields', () => {
		assert.deepStrictEqual(
			describeProcessGone({ type: 'Utility', reason: 'crashed', exitCode: 139, serviceName: 'audio.mojom.AudioService', name: 'Audio Service' }),
			{ type: 'Utility', reason: 'crashed', exitCode: 139, name: 'Audio Service' },
		);
	});

	it('falls back to the service name, then to nothing', () => {
		assert.strictEqual(describeProcessGone({ type: 'Utility', reason: 'oom', serviceName: 'network.mojom.NetworkService' }).name, 'network.mojom.NetworkService');
		assert.strictEqual(describeProcessGone({ type: 'GPU', reason: 'crashed' }).name, null);
	});

	it('drops values that do not look like plain names', () => {
		const entry = describeProcessGone({ type: 'GPU', reason: 'crashed', exitCode: 'x', name: '/home/someone/app?token=abc' });
		assert.strictEqual(entry.name, null);
		assert.strictEqual(entry.exitCode, null);
		assert.deepStrictEqual(describeProcessGone(undefined), { type: 'unknown', reason: 'unknown', exitCode: null, name: null });
	});
});

describe('createProcessCrashLog', () => {
	it('logs and counts crashes by type, name and reason', () => {
		const logger = quietLogger();
		const log = createProcessCrashLog({ logger });
		assert.strictEqual(log.record({ type: 'GPU', reason: 'crashed', exitCode: 133 }), true);
		log.record({ type: 'GPU', reason: 'crashed', exitCode: 133 });
		log.record({ type: 'Utility', reason: 'oom', name: 'Audio Service' });
		assert.deepStrictEqual(log.summary(), [
			{ type: 'GPU', name: null, reason: 'crashed', count: 2 },
			{ type: 'Utility', name: 'Audio Service', reason: 'oom', count: 1 },
		]);
		assert.strictEqual(logger.warnings.length, 3);
		assert.deepStrictEqual(logger.warnings[0][1], { type: 'GPU', reason: 'crashed', exitCode: 133, name: null });
	});

	it('ignores processes that exit normally', () => {
		const logger = quietLogger();
		const log = createProcessCrashLog({ logger });
		assert.strictEqual(log.record({ type: 'Utility', reason: 'clean-exit', exitCode: 0 }), false);
		assert.deepStrictEqual(log.summary(), []);
		assert.strictEqual(logger.warnings.length, 0);
	});

	it('ignores helpers torn down while the app quits', () => {
		let quitting = false;
		const log = createProcessCrashLog({ logger: quietLogger(), isQuitting: () => quitting });
		log.record({ type: 'GPU', reason: 'crashed' });
		quitting = true;
		assert.strictEqual(log.record({ type: 'Utility', reason: 'killed', name: 'Network Service' }), false);
		assert.strictEqual(log.summary().length, 1);
	});

	it('records child-process-gone from the app', () => {
		const app = new EventEmitter();
		const log = createProcessCrashLog({ logger: quietLogger() });
		log.watch(app);
		app.emit('child-process-gone', {}, { type: 'GPU', reason: 'killed', exitCode: 9 });
		assert.deepStrictEqual(log.summary(), [{ type: 'GPU', name: null, reason: 'killed', count: 1 }]);
	});

	it('returns copies, so a caller cannot change the counts', () => {
		const log = createProcessCrashLog({ logger: quietLogger() });
		log.record({ type: 'GPU', reason: 'crashed' });
		log.summary()[0].count = 99;
		assert.strictEqual(log.summary()[0].count, 1);
	});
});
