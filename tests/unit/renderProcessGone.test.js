'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { createRenderProcessGoneHandler } = require('../../app/utils/renderProcessGone');

function setup({ isTeamsPage = () => false } = {}) {
	const calls = { quit: 0, markQuitting: 0, errors: [], warnings: [] };
	const handler = createRenderProcessGoneHandler({
		app: { quit: () => calls.quit++ },
		quitGuard: { markQuitting: () => calls.markQuitting++ },
		isTeamsPage,
		logger: {
			error: (...args) => calls.errors.push(args),
			warn: (...args) => calls.warnings.push(args),
		},
	});
	return { handler, calls };
}

function fakeContents({ destroyed = false, type = 'window' } = {}) {
	return { isDestroyed: () => destroyed, getType: () => type, getURL: () => 'https://teams.example/?token=secret' };
}

const details = { reason: 'crashed', exitCode: 139 };

describe('render-process-gone handler', () => {
	it('quits when the Teams page dies', () => {
		const teams = fakeContents();
		const { handler, calls } = setup({ isTeamsPage: (wc) => wc === teams });
		handler({}, teams, details);
		assert.strictEqual(calls.quit, 1);
		assert.strictEqual(calls.markQuitting, 1);
		assert.match(calls.errors[0][0], /render-process-gone \{"reason":"crashed","exitCode":139\}/);
	});

	it('keeps the app running when a side window dies', () => {
		const { handler, calls } = setup();
		handler({}, fakeContents(), details);
		assert.strictEqual(calls.quit, 0);
		assert.strictEqual(calls.markQuitting, 0);
		assert.deepStrictEqual(calls.warnings[0][1], { reason: 'crashed', exitCode: 139, kind: 'window' });
	});

	it('quits when it cannot tell which page died', () => {
		for (const contents of [undefined, null, fakeContents({ destroyed: true })]) {
			const { handler, calls } = setup();
			handler({}, contents, details);
			assert.strictEqual(calls.quit, 1, `contents: ${contents}`);
		}
		const { handler, calls } = setup({ isTeamsPage: () => { throw new Error('boom'); } });
		handler({}, fakeContents(), details);
		assert.strictEqual(calls.quit, 1);
	});

	it('never logs the page URL', () => {
		const { handler, calls } = setup();
		handler({}, fakeContents(), { ...details, url: 'https://teams.example/?token=secret' });
		const teamsSetup = setup({ isTeamsPage: () => true });
		teamsSetup.handler({}, fakeContents(), { ...details, url: 'https://teams.example/?token=secret' });
		const logged = JSON.stringify([calls.warnings, teamsSetup.calls.errors]);
		assert.ok(!logged.includes('secret'), logged);
	});
});
