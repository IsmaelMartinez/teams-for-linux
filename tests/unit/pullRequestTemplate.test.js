'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const templatePath = join(__dirname, '..', '..', '.github', 'PULL_REQUEST_TEMPLATE.md');

// Drop every <!-- ... --> block by scanning for the markers, so a checklist
// item left inside a comment never counts as visible.
function stripHtmlComments(text) {
  let visible = '';
  let index = 0;
  while (index < text.length) {
    const start = text.indexOf('<!--', index);
    if (start === -1) {
      visible += text.slice(index);
      break;
    }
    visible += text.slice(index, start);
    const end = text.indexOf('-->', start + 4);
    if (end === -1) {
      break;
    }
    index = end + 3;
  }
  return visible;
}

describe('pull request template', () => {
  it('shows every checklist item outside HTML comments', () => {
    const template = readFileSync(templatePath, 'utf8');
    const visible = stripHtmlComments(template);
    const checkboxes = visible.match(/^- \[ \] /gm) || [];
    assert.strictEqual(checkboxes.length, 10);
  });
});
