'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { existsSync, readFileSync, readdirSync, statSync } = require('node:fs');
const { join } = require('node:path');

// Regression guard for #3453: every blob/main/app/... link in the docs must
// point at a file that exists in the repository.

const REPO_ROOT = join(__dirname, '..', '..');
const DOCS_DIR = join(REPO_ROOT, 'docs-site', 'docs');
const BLOB_APP_LINK = /blob\/main\/(app\/[^\s)"'<>]+)/g;

function markdownFiles(dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return markdownFiles(path);
		return /\.md$/.test(name) ? [path] : [];
	});
}

describe('docs blob/main/app links', () => {
	it('point at files that exist in the repo', () => {
		const missing = [];
		for (const file of markdownFiles(DOCS_DIR)) {
			const text = readFileSync(file, 'utf8');
			for (const match of text.matchAll(BLOB_APP_LINK)) {
				const path = match[1].split('#')[0];
				if (!existsSync(join(REPO_ROOT, path))) {
					missing.push(`${file.slice(REPO_ROOT.length + 1)} -> ${path}`);
				}
			}
		}
		assert.deepStrictEqual(missing, []);
	});
});
