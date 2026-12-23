'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');

const wakeLockPath = require.resolve('../../app/browser/tools/wakeLock');

describe('wakeLock', () => {
	const saved = {};
	let doc;
	let locks;
	let wakeLock;

	beforeEach(() => {
		for (const name of ['document', 'navigator']) {
			saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
		}
		locks = [];
		doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
		const request = async () => {
			const lock = { released: false, release: async () => { lock.released = true; } };
			locks.push(lock);
			return lock;
		};
		Object.defineProperty(globalThis, 'document', { value: doc, configurable: true });
		Object.defineProperty(globalThis, 'navigator', { value: { wakeLock: { request } }, configurable: true });
		delete require.cache[wakeLockPath];
		wakeLock = require(wakeLockPath);
	});

	afterEach(() => {
		for (const [name, descriptor] of Object.entries(saved)) {
			if (descriptor) Object.defineProperty(globalThis, name, descriptor);
			else delete globalThis[name];
		}
		delete require.cache[wakeLockPath];
	});

	// What the browser does: a hidden document loses its lock.
	async function setVisibility(state) {
		doc.visibilityState = state;
		if (state === 'hidden') for (const lock of locks) lock.released = true;
		doc.dispatchEvent(new Event('visibilitychange'));
		await new Promise(setImmediate);
	}

	const held = () => locks.filter((lock) => !lock.released).length;

	it('takes the lock again when the document is shown during a call', async () => {
		await wakeLock.enable();
		await setVisibility('hidden');
		assert.strictEqual(held(), 0);
		await setVisibility('visible');
		assert.strictEqual(held(), 1);
	});

	it('takes the lock once shown when the call started while hidden', async () => {
		doc.visibilityState = 'hidden';
		await wakeLock.enable();
		assert.strictEqual(locks.length, 0);
		await setVisibility('visible');
		assert.strictEqual(held(), 1);
	});

	it('does not take the lock again after the call ended', async () => {
		await wakeLock.enable();
		await wakeLock.disable();
		await setVisibility('hidden');
		await setVisibility('visible');
		assert.strictEqual(held(), 0);
	});

	it('leaves no lock behind when requests overlap', async () => {
		// The first request is still unanswered when the others arrive.
		let answer;
		const answered = new Promise((resolve) => { answer = resolve; });
		const { request } = navigator.wakeLock;
		navigator.wakeLock.request = async (type) => {
			const lock = await request(type);
			await answered;
			return lock;
		};
		const first = wakeLock.enable();
		await new Promise(setImmediate);
		assert.strictEqual(locks.length, 1);
		const rest = [wakeLock.enable(), wakeLock.disable()];
		answer();
		await Promise.all([first, ...rest]);
		assert.strictEqual(held(), 0);
	});
});
