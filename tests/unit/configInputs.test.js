'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { applyCanonicalInputs, matchBoolean, remapChromiumSwitches } = require('../../app/config/inputs');
const options = require('../../app/config/options');

test('legacy inputs do not set runtime values or override canonical defaults', () => {
	const config = {};
	applyCanonicalInputs(config, { frame: false }, {
		cli: { disableGpu: true },
		env: { appTitle: 'old' },
	});
	assert.equal(config.window.frame, true);
	assert.equal(config.performance.disableGpu, false);
	assert.equal(config.app.title, options.app.default.title);
});

test('canonical values resolve per leaf with CLI > env > file > defaults', () => {
	const config = { window: { titleBar: 'integrated' } };
	applyCanonicalInputs(config, { window: { frame: true, menubar: 'hidden' } }, {
		cli: { window: { frame: false } },
		env: { window: { frame: true, minimized: true } },
	});
	assert.deepEqual(config.window, {
		...options.window.default,
		titleBar: 'integrated',
		frame: false,
		minimized: true,
		menubar: 'hidden',
	});
});

test('only the exact permanent Chromium flags map to nested options', () => {
	assert.deepEqual(
		remapChromiumSwitches([
			'--disable-gpu', '--disable-gpu-compositing', '--disableGpu',
			'--proxy-server', 'localhost:3128', '--auth-server-whitelist=example.invalid',
			'--', '--disable-gpu',
		]),
		[
			'--performance.disableGpu', '--disable-gpu-compositing', '--disableGpu',
			'--network.proxyServer', 'localhost:3128', '--auth.serverWhitelist=example.invalid',
			'--', '--disable-gpu',
		],
	);
});

test('a reread "true" or "false" keeps a boolean leaf boolean', () => {
	assert.equal(matchBoolean(true, 'false'), false);
	assert.equal(matchBoolean(false, 'true'), true);
	assert.equal(matchBoolean(true, false), false);
	assert.equal(matchBoolean('normal', 'false'), 'false');
	assert.equal(matchBoolean(undefined, 'false'), 'false');
});
