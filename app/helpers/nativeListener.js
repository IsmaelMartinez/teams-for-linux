"use strict";

// Page script shares the preload's JavaScript world, so it can replace
// EventTarget.prototype.addEventListener, capture a handler registered
// through it and call that handler with a forged `{ isTrusted: true }`. The
// natives are captured here, and preload.js requires this module at load
// time, before any page script runs. Tools are loaded later (after the
// configuration arrives), so they must register through this helper rather
// than capture the natives themselves.
const nativeAddEventListener = EventTarget.prototype.addEventListener;
const reflectApply = Reflect.apply;

function addNativeListener(target, type, handler) {
  reflectApply(nativeAddEventListener, target, [type, handler]);
}

module.exports = { addNativeListener };
