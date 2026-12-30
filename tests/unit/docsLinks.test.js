'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../..');
const DOCS_DIR = path.join(REPO_ROOT, 'docs-site', 'docs');
const BLOB_APP_REGEX = /blob\/main\/(app\/[^\s)#>"']+)/g;

function collectMarkdownFiles(dir) {
	const results = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...collectMarkdownFiles(fullPath));
		} else if (entry.isFile() && entry.name.endsWith('.md')) {
			results.push(fullPath);
		}
	}
	return results;
}

describe('docs-site/docs blob/main/app links', () => {
	it('every blob/main/app/... link resolves to an existing path in the repo', () => {
		const mdFiles = collectMarkdownFiles(DOCS_DIR);
		assert.ok(mdFiles.length > 0, 'Expected markdown files under docs-site/docs');

		const missing = [];
		for (const file of mdFiles) {
			const content = fs.readFileSync(file, 'utf8');
			let match;
			while ((match = BLOB_APP_REGEX.exec(content)) !== null) {
				const relPath = match[1];
				const targetPath = path.join(REPO_ROOT, relPath);
				if (!fs.existsSync(targetPath)) {
					missing.push(`${path.relative(REPO_ROOT, file)} -> ${relPath}`);
				}
			}
		}

		assert.deepStrictEqual(missing, [], `Broken links found:\n${missing.join('\n')}`);
	});
});
