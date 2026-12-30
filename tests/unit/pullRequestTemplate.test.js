'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const templatePath = join(__dirname, '..', '..', '.github', 'PULL_REQUEST_TEMPLATE.md');

describe('pull request template', () => {
  it('shows every checklist item outside HTML comments', () => {
    const template = readFileSync(templatePath, 'utf8');
    const visible = template.replace(/<!--[\s\S]*?-->/g, '');
    const checkboxes = visible.match(/^- \[ \] /gm) || [];
    assert.strictEqual(checkboxes.length, 10);
  });
});
