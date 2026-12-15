"use strict";

// The media tools write into the constraints object the page passes in. Since
// they run in strict mode, a write into a frozen object throws; the helper must
// keep that from failing the getUserMedia or applyConstraints call.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  modifyConstraintsSafely,
  setConstraint,
} = require("../../app/browser/tools/_micConstraintHelpers");

function silenced(fn) {
  const warn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);
  try {
    fn();
  } finally {
    console.warn = warn;
  }
  return warnings;
}

test("applies the change to ordinary constraints", () => {
  const constraints = { audio: {} };
  const warnings = silenced(() =>
    modifyConstraintsSafely((c) => setConstraint(c.audio, "autoGainControl", false), constraints),
  );
  assert.equal(constraints.audio.autoGainControl, false);
  assert.deepEqual(warnings, []);
});

test("leaves frozen constraints as they are instead of throwing", () => {
  const constraints = Object.freeze({ audio: Object.freeze({ echoCancellation: true }) });
  const warnings = silenced(() =>
    assert.doesNotThrow(() =>
      modifyConstraintsSafely((c) => setConstraint(c.audio, "echoCancellation", false), constraints),
    ),
  );
  assert.equal(constraints.audio.echoCancellation, true);
  assert.equal(warnings.length, 1);
  assert.deepEqual(warnings[0][1], { error: "TypeError" });
});
