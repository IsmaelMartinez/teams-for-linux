'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

const { createMediaReports } = require('../../app/mainAppWindow/mediaReports');

const NOTHING = { camera: false, screenSharing: false, preview: false };

describe('mediaReports', () => {
	const main = { name: 'main' };
	const secondary = { name: 'secondary' };
	let ipc;
	let reports;
	const camera = (sender, on) => ipc.emit('camera-state-changed', { sender }, on);
	const start = (sender) => ipc.emit('screen-sharing-started', { sender }, null);
	const stop = (sender) => ipc.emit('screen-sharing-stopped', { sender });

	beforeEach(() => {
		ipc = new EventEmitter();
		reports = createMediaReports(ipc);
	});

	it('ends what the dropped window had on, once', () => {
		camera(secondary, true);
		start(secondary);
		assert.deepStrictEqual(reports.drop(secondary), { camera: true, screenSharing: true, preview: true });
		assert.deepStrictEqual(reports.drop(secondary), NOTHING);
	});

	it('ends nothing the window had already turned off, or that only the other has on', () => {
		camera(secondary, true);
		camera(secondary, false);
		start(secondary);
		stop(secondary);
		camera(main, true);
		start(main);
		assert.deepStrictEqual(reports.drop(secondary), NOTHING);
	});

	it('tells whether another window has them on, before or after the own report', () => {
		start(main);
		start(secondary);
		camera(secondary, true);
		assert.strictEqual(reports.isSharingElsewhere(secondary), true);
		assert.strictEqual(reports.isCameraOnElsewhere(secondary), false);
		assert.strictEqual(reports.isCameraOnElsewhere(main), true);
		stop(secondary);
		assert.strictEqual(reports.isSharingElsewhere(secondary), true);
		assert.strictEqual(reports.isSharingElsewhere(main), false);
	});

	it('keeps the camera and the sharing on while the other window has them on too', () => {
		for (const sender of [main, secondary]) {
			camera(sender, true);
			start(sender);
		}
		assert.deepStrictEqual(reports.drop(secondary), { ...NOTHING, preview: true });
		start(secondary);
		start(main);
		assert.deepStrictEqual(reports.drop(secondary), NOTHING, 'the preview shows the main share');
	});
});
