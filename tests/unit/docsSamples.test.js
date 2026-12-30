'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { readFileSync, readdirSync, statSync } = require('node:fs');
const { join } = require('node:path');

const { validateConfigFile } = require('../../app/config/validator');
const options = require('../../app/config/options');

// Regression guard for #3304: documented samples must match the real config
// schema, and the JSON form of --logConfig must not come back (yargs passes
// it to the app as a string, so the log level never changes).

const DOCS_DIR = join(__dirname, '..', '..', 'docs-site', 'docs');
const ISSUE_TEMPLATE_DIR = join(__dirname, '..', '..', '.github', 'ISSUE_TEMPLATE');

function markdownFiles(dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return markdownFiles(path);
		return /\.mdx?$/.test(name) ? [path] : [];
	});
}

describe('docs samples', () => {
	it('installation.md basic configuration sample validates without warnings', () => {
		const source = readFileSync(join(DOCS_DIR, 'installation.md'), 'utf8');
		const match = source.match(/Example basic configuration:\s*```json\n([\s\S]*?)\n```/);
		assert.ok(match, 'expected a JSON block after "Example basic configuration"');
		const sample = JSON.parse(match[1]);
		assert.deepStrictEqual(validateConfigFile(sample, options), []);
	});

	it('the default of every option validates without warnings', () => {
		const config = Object.fromEntries(
			Object.entries(options).map(([name, def]) => [name, def.default]),
		);
		assert.deepStrictEqual(validateConfigFile(config, options), []);
	});

	it('no docs page uses the JSON form of --logConfig', () => {
		const offenders = markdownFiles(DOCS_DIR).filter((file) =>
			readFileSync(file, 'utf8').includes("--logConfig='{"),
		);
		assert.deepStrictEqual(offenders, []);
	});

	it('no issue template uses the JSON form of --logConfig', () => {
		const templates = readdirSync(ISSUE_TEMPLATE_DIR).filter((name) => name.endsWith('.yml'));
		assert.ok(templates.length > 0, 'expected issue templates to check');
		const offenders = templates.filter((name) =>
			readFileSync(join(ISSUE_TEMPLATE_DIR, name), 'utf8').includes("--logConfig='{"),
		);
		assert.deepStrictEqual(offenders, []);
	});
});
