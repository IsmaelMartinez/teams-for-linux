'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { RENAMES, toNestedConfigFile } = require('../../app/config/renames');
const options = require('../../app/config/options');

it('keeps every removed spelling out of the config schema while retaining each migration target', () => {
	for (const { flat, nested } of RENAMES) {
		const [namespace, ...leaf] = nested.split('.');
		assert.ok(!Object.hasOwn(options, flat), flat);
		assert.ok(Object.hasOwn(options[namespace].fields, leaf.join('.')), nested);
	}
	assert.strictEqual(new Set(RENAMES.map(({ flat }) => flat)).size, RENAMES.length);
	assert.strictEqual(new Set(RENAMES.map(({ nested }) => nested)).size, RENAMES.length);
});

describe('toNestedConfigFile', () => {
	const table = [
		{ flat: 'globalShortcuts', nested: 'shortcuts.global', type: 'array' },
		{ flat: 'clearStorageData', nested: 'storage.clearData' },
		{ flat: 'disableNotifications', nested: 'notifications.enabled', inverted: true },
	];

	it('moves a flat key onto its nested target and drops the old name', () => {
		const migrated = toNestedConfigFile({ clearStorageData: true }, table);
		assert.deepStrictEqual(migrated, { storage: { clearData: true } });
	});

	it('does not mutate the config it was given', () => {
		const original = { clearStorageData: true };
		toNestedConfigFile(original, table);
		assert.deepStrictEqual(original, { clearStorageData: true });
	});

	it('passes keys outside the table through untouched', () => {
		const migrated = toNestedConfigFile({ appTitle: 'Teams', mqtt: { enabled: true } }, table);
		assert.deepStrictEqual(migrated, { appTitle: 'Teams', mqtt: { enabled: true } });
	});

	it('negates an inverted boolean rather than copying it', () => {
		const migrated = toNestedConfigFile({ disableNotifications: true }, table);
		assert.deepStrictEqual(migrated, { notifications: { enabled: false } });
	});

	it('wraps a scalar for an array-typed rename, as yargs would have', () => {
		const migrated = toNestedConfigFile({ globalShortcuts: 'Ctrl+1' }, table);
		assert.deepStrictEqual(migrated, { shortcuts: { global: ['Ctrl+1'] } });
	});

	it('merges into a namespace the config already uses', () => {
		const migrated = toNestedConfigFile(
			{ clearStorageData: true, storage: { cacheManagement: { enabled: true } } },
			table,
		);
		assert.deepStrictEqual(migrated, {
			storage: { cacheManagement: { enabled: true }, clearData: true },
		});
	});

	it('keeps the nested value and drops the flat one when both are set', () => {
		const migrated = toNestedConfigFile(
			{ clearStorageData: true, storage: { clearData: false } },
			table,
		);
		assert.deepStrictEqual(migrated, { storage: { clearData: false } });
	});

	it('leaves the flat key alone when its namespace is occupied by a non-object', () => {
		const migrated = toNestedConfigFile({ clearStorageData: true, storage: 'nonsense' }, table);
		assert.deepStrictEqual(migrated, { clearStorageData: true, storage: 'nonsense' });
	});

	it('tolerates a missing or non-object config file', () => {
		assert.deepStrictEqual(toNestedConfigFile(undefined, table), {});
		assert.deepStrictEqual(toNestedConfigFile(null, table), {});
		assert.deepStrictEqual(toNestedConfigFile('nonsense', table), {});
	});

	// A flat name that is also someone's namespace makes migration depend on
	// table order: whichever entry runs second finds the namespace occupied by
	// a non-object and is skipped. No collision exists today; this keeps it so.
	it('has no flat name that is also a namespace segment', () => {
		const flatNames = new Set(RENAMES.map(({ flat }) => flat));
		for (const { nested } of RENAMES) {
			for (const segment of nested.split('.').slice(0, -1)) {
				assert.ok(
					!flatNames.has(segment),
					`"${segment}" is both a flat option and a namespace in ${nested}`,
				);
			}
		}
	});

	it('migrates away every flat name in the real table', () => {
		const flatOnly = Object.fromEntries(RENAMES.map(({ flat }) => [flat, 'x']));
		const migrated = toNestedConfigFile(flatOnly);
		for (const { flat } of RENAMES) {
			assert.ok(!Object.hasOwn(migrated, flat), `${flat} should have been migrated away`);
		}
	});
});

describe('toNestedConfigFile - inverted booleans', () => {
	const table = [
		{ flat: 'disableNotifications', nested: 'notifications.enabled', inverted: true },
	];

	it('negates a real boolean', () => {
		assert.deepStrictEqual(
			toNestedConfigFile({ disableNotifications: true }, table),
			{ notifications: { enabled: false } },
		);
	});

	// yargs turns "false" into boolean false for a declared boolean option, so
	// the flat name leaves notifications ON. Negating the raw string would
	// produce `enabled: false` and silently turn them off, and a boolean at a
	// boolean leaf raises no validator warning to catch it.
	it('reads the strings yargs would have coerced before negating', () => {
		assert.deepStrictEqual(
			toNestedConfigFile({ disableNotifications: 'false' }, table),
			{ notifications: { enabled: true } },
		);
		assert.deepStrictEqual(
			toNestedConfigFile({ disableNotifications: 'true' }, table),
			{ notifications: { enabled: false } },
		);
	});
});
