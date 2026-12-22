"use strict";

/**
 * DisableAutogain Browser Tool
 *
 * Automatically disables microphone auto gain control in Microsoft Teams web interface.
 * This tool intercepts getUserMedia calls and modifies audio constraints to prevent
 * automatic gain adjustment, providing users with manual control over microphone levels.
 *
 * Originally created by Joey Watts
 */

const {
  setLegacyChromeConstraint,
  setConstraint,
  modifyConstraintsSafely,
} = require("./_micConstraintHelpers");

const applyDisableAutogainPatch = function () {

  function disableAutogain(constraints) {
    console.debug("[DISABLE_AUTOGAIN] Automatically disabling auto gain control", constraints);
    if (constraints?.audio) {
      if (typeof constraints.audio !== "object") {
        constraints.audio = {};
      }
      if (constraints.audio.optional || constraints.audio.mandatory) {
        // Legacy Chrome constraint format
        setLegacyChromeConstraint(
          constraints.audio,
          "googAutoGainControl",
          false,
        );
        setLegacyChromeConstraint(
          constraints.audio,
          "googAutoGainControl2",
          false,
        );
      } else {
        // Modern MediaStream API format
        setConstraint(constraints.audio, "autoGainControl", false);
      }
    }
  }

  function patchFunction(object, name, createNewFunction) {
    if (name in object) {
      const original = object[name];
      object[name] = createNewFunction(original);
      console.debug(`[DISABLE_AUTOGAIN] Patched ${object.constructor?.name || 'object'}.${name}`);
    }
  }

  // Patch modern getUserMedia API
  patchFunction(navigator.mediaDevices, "getUserMedia", function (original) {
    return function getUserMedia(constraints) {
      constraints = modifyConstraintsSafely(disableAutogain, constraints);
      return original.call(this, constraints);
    };
  });

  function patchDeprecatedGetUserMedia(original) {
    return function getUserMedia(constraints, success, error) {
      constraints = modifyConstraintsSafely(disableAutogain, constraints);
      return original.call(this, constraints, success, error);
    };
  }

  // Patch legacy getUserMedia APIs
  patchFunction(navigator, "getUserMedia", patchDeprecatedGetUserMedia);
  patchFunction(navigator, "mozGetUserMedia", patchDeprecatedGetUserMedia);
  patchFunction(navigator, "webkitGetUserMedia", patchDeprecatedGetUserMedia);

  // Patch runtime constraint changes
  patchFunction(
    MediaStreamTrack.prototype,
    "applyConstraints",
    function (original) {
      return function applyConstraints(constraints) {
        constraints = modifyConstraintsSafely(disableAutogain, constraints);
        return original.call(this, constraints);
      };
    },
  );

  console.debug(
    "[DISABLE_AUTOGAIN] Successfully initialized - microphone auto gain control disabled"
  );
};

/**
 * Initialize the disableAutogain tool
 * @param {Object} config - Application configuration
 */
function init(config) {
  const enabled = config.media?.microphone?.disableAutogain;
  if (!enabled) {
    return;
  }

  try {
    applyDisableAutogainPatch();
    console.info("[DISABLE_AUTOGAIN] Microphone auto gain control has been disabled");
  } catch (error) {
    console.error("[DISABLE_AUTOGAIN] Failed to initialize:", error);
  }
}

module.exports = { init };