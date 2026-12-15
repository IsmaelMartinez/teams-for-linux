const { test } = require("node:test");
const assert = require("node:assert/strict");
const { tabShortcutOf } = require("../../app/appTabs");

const key = (k, mods = {}) => ({ type: "keyDown", key: k, control: false, meta: false, alt: false, shift: false, ...mods });
const isMac = process.platform === "darwin";

test("reload, hard reload and close", () => {
  assert.equal(tabShortcutOf(key(isMac ? "r" : "r", isMac ? { meta: true } : { control: true })), "reload");
  assert.equal(tabShortcutOf(key("R", { control: true, shift: true })), "hard-reload");
  assert.equal(tabShortcutOf(key("F5")), "reload");
  assert.equal(tabShortcutOf(key("w", { control: true })), "close");
  assert.equal(tabShortcutOf(key("w", { control: true, shift: true })), null);
  assert.equal(tabShortcutOf(key("r", { control: true, alt: true })), null);
});

test("history uses the platform shortcut and leaves word movement alone", () => {
  if (isMac) {
    assert.equal(tabShortcutOf(key("[", { meta: true })), "back");
    assert.equal(tabShortcutOf(key("]", { meta: true })), "forward");
    assert.equal(tabShortcutOf(key("ArrowLeft", { alt: true })), null);
  } else {
    assert.equal(tabShortcutOf(key("ArrowLeft", { alt: true })), "back");
    assert.equal(tabShortcutOf(key("ArrowRight", { alt: true })), "forward");
    assert.equal(tabShortcutOf(key("ArrowLeft", { alt: true, shift: true })), null);
    assert.equal(tabShortcutOf(key("ArrowLeft", { control: true })), null);
  }
});

test("ordinary typing and key releases are not shortcuts", () => {
  assert.equal(tabShortcutOf(key("r")), null);
  assert.equal(tabShortcutOf({ ...key("F5"), type: "keyUp" }), null);
});
