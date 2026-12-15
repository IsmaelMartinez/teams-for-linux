"use strict";

/**
 * Shared constraint manipulation helpers used by both `disableAutogain.js`
 * and `overrideMicConstraints.js`. Both modules monkey-patch
 * `getUserMedia` and `applyConstraints` and need to write into the
 * legacy-Chrome and modern WebRTC constraint shapes.
 *
 * Keep this file dependency-free.
 */

function setLegacyChromeConstraint(constraint, name, value) {
  if (constraint.mandatory && name in constraint.mandatory) {
    constraint.mandatory[name] = value;
    return;
  }
  if (constraint.optional) {
    const element = constraint.optional.find((opt) => name in opt);
    if (element) {
      element[name] = value;
      return;
    }
  }
  // `mandatory` options throw errors for unknown keys, so avoid that by
  // setting it under optional.
  if (!constraint.optional) {
    constraint.optional = [];
  }
  constraint.optional.push({ [name]: value });
}

function setConstraint(constraint, name, value) {
  if (constraint.advanced) {
    const element = constraint.advanced.find((opt) => name in opt);
    if (element) {
      element[name] = value;
      return;
    }
  }
  constraint[name] = value;
}

/**
 * A writable deep copy of a constraints value. The browser reads a constraints
 * dictionary member wherever it lives, own or inherited, enumerable or not
 * (a `deviceId` on a prototype still selects the device), so every such
 * member is copied as an own, writable property. structuredClone would drop
 * the inherited and non-enumerable ones.
 *
 * @param {unknown} value
 * @returns {unknown}
 */
function copyConstraints(value) {
  if (Array.isArray(value)) return value.map(copyConstraints);
  if (value === null || typeof value !== "object") return value;
  const keys = new Set(Object.getOwnPropertyNames(value));
  for (const key in value) keys.add(key);
  const copy = {};
  for (const key of keys) {
    copy[key] = copyConstraints(value[key]);
  }
  return copy;
}

/**
 * Apply `modify` to the constraints a page passed in and return the
 * constraints to hand on. A page can pass a frozen object (or one with frozen
 * parts): in strict mode writing into it throws, where sloppy mode skipped the
 * write. Then the change is made on a writable copy instead, so every
 * override still applies, and the copy is returned. If even that fails, the
 * constraints go on as given rather than failing getUserMedia or
 * applyConstraints.
 *
 * @param {(constraints: object) => void} modify
 * @param {object} constraints
 * @returns {object} the constraints to pass to the original method
 */
function modifyConstraintsSafely(modify, constraints) {
  try {
    modify(constraints);
    return constraints;
  } catch {
    // Read-only somewhere: retry on a copy below.
  }
  try {
    const copy = copyConstraints(constraints);
    modify(copy);
    return copy;
  } catch (error) {
    console.warn("[MEDIA_CONSTRAINTS] Could not adjust constraints, using them as given", {
      error: error?.name ?? "unknown",
    });
    return constraints;
  }
}

module.exports = { setLegacyChromeConstraint, setConstraint, modifyConstraintsSafely };
