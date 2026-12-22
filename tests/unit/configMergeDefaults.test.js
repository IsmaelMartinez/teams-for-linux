'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { deepMerge, applyObjectDefaults, mergeConfigFiles } = require('../../app/config/mergeDefaults');
const { readPath } = require('../../app/config/inputs');
const options = require('../../app/config/options');

describe('config mergeDefaults - deepMerge', () => {
	it('merges plain objects recursively with the override winning', () => {
		const base = { a: 1, nested: { x: 1, y: 2 } };
		const result = deepMerge(base, { nested: { y: 3 } });
		assert.deepStrictEqual(result, { a: 1, nested: { x: 1, y: 3 } });
	});

	it('replaces arrays instead of concatenating them', () => {
		assert.deepStrictEqual(deepMerge({ list: [1, 2] }, { list: [3] }), { list: [3] });
	});

	it('lets an explicit false or null override a truthy default', () => {
		assert.deepStrictEqual(
			deepMerge({ on: true, value: 'x' }, { on: false, value: null }),
			{ on: false, value: null },
		);
	});

	it('ignores a __proto__ key instead of swapping the prototype', () => {
		const result = deepMerge({ a: 1 }, JSON.parse('{"__proto__":{"polluted":true}}'));
		assert.strictEqual(Object.getPrototypeOf(result), Object.prototype);
		assert.strictEqual(result.polluted, undefined);
	});

	it('does not share an override array with the result', () => {
		const override = { list: [1] };
		const result = deepMerge({ list: [] }, override);
		result.list.push(2);
		assert.deepStrictEqual(override.list, [1]);
	});

	it('returns a non-object override as is', () => {
		assert.strictEqual(deepMerge({ a: 1 }, 'oops'), 'oops');
	});

	it('does not mutate either input', () => {
		const base = { nested: { x: 1 } };
		const override = { nested: { y: 2 } };
		const result = deepMerge(base, override);
		result.nested.x = 99;
		assert.deepStrictEqual(base, { nested: { x: 1 } });
		assert.deepStrictEqual(override, { nested: { y: 2 } });
	});
});

describe('config mergeDefaults - applyObjectDefaults', () => {
	it('keeps network.disableQuic when only webRTCIPHandlingPolicy is set', () => {
		const config = { network: { webRTCIPHandlingPolicy: 'default_public_interface_only' } };
		applyObjectDefaults(config, options);
		assert.strictEqual(config.network.disableQuic, true);
	});

	it('fills mqtt topic defaults for a partial mqtt block', () => {
		const config = { mqtt: { enabled: true, brokerUrl: 'mqtt://x' } };
		applyObjectDefaults(config, options);
		assert.strictEqual(config.mqtt.topicPrefix, 'teams');
		assert.strictEqual(config.mqtt.statusTopic, 'status');
		assert.strictEqual(config.mqtt.brokerUrl, 'mqtt://x');
	});

	it('keeps msTeamsProtocols.v2 when only v1 is set', () => {
		const config = { msTeamsProtocols: { v1: '^msteams:/l/' } };
		applyObjectDefaults(config, options);
		assert.strictEqual(config.msTeamsProtocols.v1, '^msteams:/l/');
		assert.strictEqual(config.msTeamsProtocols.v2, options.msTeamsProtocols.default.v2);
	});

	it('coerces a dotted CLI boolean string against a boolean default', () => {
		// Parsed like the CLI value, so the fixture carries no static type.
		const config = JSON.parse('{"network":{"disableQuic":"false"}}');
		applyObjectDefaults(config, options);
		assert.strictEqual(config.network.disableQuic, false);
	});

	it('coerces an optional boolean leaf that has no default, using its field type', () => {
		const config = JSON.parse('{"media":{"microphone":{"overrideConstraints":{"echoCancellation":"false"}}}}');
		applyObjectDefaults(config, options);
		assert.strictEqual(config.media.microphone.overrideConstraints.echoCancellation, false);
	});

	it('coerces storage.clearData "false" and "true", whose field type is boolean|object', () => {
		const off = JSON.parse('{"storage":{"clearData":"false"}}');
		applyObjectDefaults(off, options);
		assert.strictEqual(off.storage.clearData, false);
		const on = JSON.parse('{"storage":{"clearData":"true"}}');
		applyObjectDefaults(on, options);
		assert.strictEqual(on.storage.clearData, true);
	});

	it('keeps a storage.clearData options object as is', () => {
		const config = { storage: { clearData: { storages: ['cookies'] } } };
		applyObjectDefaults(config, options);
		assert.deepStrictEqual(config.storage.clearData, { storages: ['cookies'] });
	});

	it('leaves a string default alone when the value is "false"', () => {
		const config = { mqtt: { topicPrefix: 'false' } };
		applyObjectDefaults(config, options);
		assert.strictEqual(config.mqtt.topicPrefix, 'false');
	});

	it('updates the kebab-case alias yargs creates alongside the option', () => {
		const partial = { enabled: true };
		const config = { cacheManagement: partial, 'cache-management': partial };
		applyObjectDefaults(config, options);
		assert.strictEqual(config['cache-management'], config.cacheManagement);
		assert.strictEqual(config.cacheManagement.maxCacheSizeMB, 600);
	});

	it('does not touch an option whose value is not a plain object', () => {
		const config = { mqtt: 'oops' };
		applyObjectDefaults(config, options);
		assert.strictEqual(config.mqtt, 'oops');
	});
});

describe('config mergeDefaults - mergeConfigFiles', () => {
	it('merges canonical leaves without removing unrelated system settings', () => {
		const system = { urlHandling: { defaultHandler: 'system-browser', openMeetupJoinInApp: true } };
		const user = { urlHandling: { defaultHandler: 'user-browser' } };
		assert.deepStrictEqual(mergeConfigFiles(system, user), {
			urlHandling: { defaultHandler: 'user-browser', openMeetupJoinInApp: true },
		});
	});

	it('keeps a system value the user did not touch', () => {
		const system = { urlHandling: { defaultHandler: 'system-browser' }, mqtt: { topicPrefix: 'corp' } };
		const user = { mqtt: { enabled: true } };
		const merged = mergeConfigFiles(system, user);
		assert.strictEqual(merged.urlHandling.defaultHandler, 'system-browser');
		assert.deepStrictEqual(merged.mqtt, { topicPrefix: 'corp', enabled: true });
	});

	it('treats a null or array config root as empty instead of throwing', () => {
		assert.deepStrictEqual(mergeConfigFiles({ appTitle: 'corp' }, null), { appTitle: 'corp' });
		assert.deepStrictEqual(mergeConfigFiles([], { appTitle: 'mine' }), { appTitle: 'mine' });
	});

	it('does not mutate the system config', () => {
		const system = { urlHandling: { defaultHandler: 'system-browser' } };
		mergeConfigFiles(system, { defaultURLHandler: 'user-browser' });
		assert.deepStrictEqual(system, { urlHandling: { defaultHandler: 'system-browser' } });
	});
});

// Drives the real loader so dropping the applyObjectDefaults or deepMerge
// wiring in app/config/index.js fails here, not just the helper tests above.
describe('config loader - object defaults', () => {
	const electronPath = require.resolve('electron');
	const loggerPath = require.resolve('../../app/config/logger');
	const loaderPath = require.resolve('../../app/config');
	let configDir;
	let argv;
	const extraDirs = [];

	// Each call gets its own directory: the loader require()s config.json, so a
	// reused path would hand back the cached contents of an earlier case.
	function load(contents) {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tfl-config-'));
		extraDirs.push(dir);
		fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(contents));
		return argv(dir, '0.0.0');
	}

	before(() => {
		require.cache[electronPath] = {
			id: electronPath, filename: electronPath, loaded: true,
			exports: { ipcMain: { emit: () => {} } },
		};
		require.cache[loggerPath] = {
			id: loggerPath, filename: loggerPath, loaded: true,
			exports: { init: () => {} },
		};
		delete require.cache[loaderPath];
		argv = require('../../app/config');
		configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tfl-config-'));
		fs.writeFileSync(
			path.join(configDir, 'config.json'),
			JSON.stringify({ network: { webRTCIPHandlingPolicy: 'default_public_interface_only' } }),
		);
	});

	after(() => {
		delete require.cache[electronPath];
		delete require.cache[loggerPath];
		delete require.cache[loaderPath];
		for (const dir of [configDir, ...extraDirs]) fs.rmSync(dir, { recursive: true, force: true });
	});

	// ADR-025 batch 3 moves options into namespaces that already ship leaves the
	// app reads. Setting one renamed leaf must project onto the flat key and
	// leave every sibling at its declared default (gate A in #2842).
	const cases = [
		{
			file: { network: { proxyServer: 'proxy:8080' } },
			resolved: ['network.proxyServer', 'proxy:8080'],
			sibling: ['network.disableQuic', true],
		},
		{
			file: { auth: { clientCertificate: { path: '/c.p12' } } },
			resolved: ['auth.clientCertificate.path', '/c.p12'],
			sibling: ['auth.keepMsalCacheEncryptionCookie.enabled', true],
		},
		{
			file: { auth: { clientCertificate: { path: '/c.p12' } } },
			resolved: ['auth.clientCertificate.path', '/c.p12'],
			sibling: ['auth.clientCertificate.pinDialog.enabled', false],
		},
		{
			file: { auth: { customCACertificateFingerprints: 'sha256/x' } },
			resolved: ['auth.customCACertificateFingerprints', ['sha256/x']],
			sibling: ['auth.keepMsalCacheEncryptionCookie.days', 400],
		},
		{
			file: { notifications: { enabled: false } },
			resolved: ['notifications.enabled', false],
			sibling: ['notifications.electron.clickAction', 'show'],
		},
		{
			file: { notifications: { sound: { enabled: false } } },
			resolved: ['notifications.sound.enabled', false],
			sibling: ['notifications.timeoutType', 'default'],
		},
		{
			file: { idleDetection: { setAwayOnIdle: true } },
			resolved: ['idleDetection.setAwayOnIdle', true],
			sibling: ['idleDetection.stateFile', options.idleDetection.default.stateFile],
		},
		{
			file: { idleDetection: { checkInterval: { detectActive: 5 } } },
			resolved: ['idleDetection.checkInterval.detectActive', 5],
			sibling: ['idleDetection.forceState', false],
		},
	];

	for (const { file, resolved: [name, value], sibling: [siblingPath, siblingValue] } of cases) {
		it(`${JSON.stringify(file)} sets ${name} and keeps ${siblingPath}`, () => {
			const config = load(file);
			assert.deepStrictEqual(readPath(config, name), value);
			assert.deepStrictEqual(readPath(config, siblingPath), siblingValue);
		});
	}

	// An untouched config must behave as before the rename: the inverted
	// defaults are the ones a naive copy would get wrong.
	it('resolves the nested notification defaults unchanged from an unrelated config', () => {
		const config = load({ network: { disableQuic: false } });
		assert.strictEqual(config.notifications.enabled, true);
		assert.strictEqual(config.notifications.sound.enabled, true);
		assert.strictEqual(config.notifications.windowFlash, true);
		assert.strictEqual(config.notifications.badgeCountEnabled, true);
		assert.strictEqual(config.network.proxyServer, null);
	});

	it('keeps network.disableQuic when config.json sets only another network leaf', () => {
		const config = argv(configDir, '0.0.0');
		assert.strictEqual(config.network.webRTCIPHandlingPolicy, 'default_public_interface_only');
		assert.strictEqual(config.network.disableQuic, true);
	});

	// An unset or "false" storage.clearData must not clear sign-ins: the field
	// type is a "boolean|object" union that yargs leaves as a string.
	it('reads --storage.clearData=false and STORAGE__CLEAR_DATA=false as false', () => {
		const savedArgv = process.argv;
		try {
			process.argv = [savedArgv[0], 'app', '--storage.clearData=false'];
			assert.strictEqual(load({}).storage.clearData, false);
		} finally {
			process.argv = savedArgv;
		}
		const savedEnv = process.env.STORAGE__CLEAR_DATA;
		try {
			process.env.STORAGE__CLEAR_DATA = 'false';
			assert.strictEqual(load({}).storage.clearData, false);
		} finally {
			if (savedEnv === undefined) delete process.env.STORAGE__CLEAR_DATA;
			else process.env.STORAGE__CLEAR_DATA = savedEnv;
		}
	});
});
