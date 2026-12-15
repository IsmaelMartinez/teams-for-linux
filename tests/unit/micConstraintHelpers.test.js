"use strict";

// The media tools write into the constraints a page passes to getUserMedia and
// applyConstraints. They run in strict mode, where a write into a frozen
// object throws; the media call must still go ahead, with every override
// applied, as it did before.

const { test, describe, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  modifyConstraintsSafely,
  setConstraint,
} = require("../../app/browser/tools/_micConstraintHelpers");

function deepFreeze(value) {
  if (value && typeof value === "object") {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
}

describe("modifyConstraintsSafely", () => {
  test("changes ordinary constraints in place", () => {
    const constraints = { audio: {} };
    const result = modifyConstraintsSafely(
      (c) => setConstraint(c.audio, "autoGainControl", false),
      constraints,
    );
    assert.equal(result, constraints);
    assert.equal(constraints.audio.autoGainControl, false);
  });

  // Copilot on #3361: one read-only part must not cost the other overrides.
  test("applies every override to a copy when part of the constraints is frozen", () => {
    const constraints = {
      audio: { autoGainControl: true, advanced: [Object.freeze({ echoCancellation: true })] },
    };
    const result = modifyConstraintsSafely((c) => {
      setConstraint(c.audio, "echoCancellation", false);
      setConstraint(c.audio, "autoGainControl", false);
    }, constraints);
    assert.notEqual(result, constraints);
    assert.equal(result.audio.advanced[0].echoCancellation, false);
    assert.equal(result.audio.autoGainControl, false);
  });

  // Copilot on #3361: the browser reads inherited and non-enumerable
  // dictionary members, so the copy must keep a deviceId set either way.
  test("keeps inherited and non-enumerable members such as deviceId in the copy", () => {
    const inherited = Object.create(Object.freeze({ deviceId: { exact: "mic-from-prototype" } }));
    inherited.autoGainControl = true;
    const hidden = { autoGainControl: true };
    Object.defineProperty(hidden, "deviceId", { value: { exact: "mic-non-enumerable" }, enumerable: false });
    for (const [audio, expected] of [[inherited, "mic-from-prototype"], [hidden, "mic-non-enumerable"]]) {
      const constraints = Object.freeze({ audio: Object.freeze(audio), video: Object.freeze({ width: 640 }) });
      const result = modifyConstraintsSafely(
        (c) => setConstraint(c.audio, "autoGainControl", false),
        constraints,
      );
      assert.equal(result.audio.autoGainControl, false);
      assert.deepEqual(result.audio.deviceId, { exact: expected });
      assert.deepEqual(result.video, { width: 640 });
    }
  });

  test("passes the constraints on as given when even a copy cannot be changed", () => {
    const warn = console.warn;
    const warnings = [];
    console.warn = (...args) => warnings.push(args);
    try {
      const constraints = { audio: {} };
      const result = modifyConstraintsSafely(() => {
        throw new TypeError("nope");
      }, constraints);
      assert.equal(result, constraints);
      assert.deepEqual(warnings[0][1], { error: "TypeError" });
    } finally {
      console.warn = warn;
    }
  });
});

// Greptile on #3361: drive the patched methods themselves with stubbed browser
// APIs, and check the original receives the adjusted constraints.
describe("patched media methods with frozen constraints", () => {
  const saved = {};
  for (const name of ["navigator", "MediaStreamTrack"]) {
    saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
  }
  afterEach(() => {
    for (const [name, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });

  function stubBrowser() {
    const calls = { modern: [], legacy: [], apply: [] };
    const mediaDevices = {
      getUserMedia(constraints) {
        calls.modern.push(constraints);
        return Promise.resolve("stream");
      },
    };
    const navigatorStub = {
      mediaDevices,
      getUserMedia(constraints, success) {
        calls.legacy.push(constraints);
        success?.("stream");
      },
    };
    class MediaStreamTrack {
      constructor(kind) {
        this.kind = kind;
      }
      getSettings() {
        return {};
      }
      applyConstraints(constraints) {
        calls.apply.push(constraints);
        return Promise.resolve();
      }
    }
    Object.defineProperty(globalThis, "navigator", { value: navigatorStub, configurable: true, writable: true });
    Object.defineProperty(globalThis, "MediaStreamTrack", { value: MediaStreamTrack, configurable: true, writable: true });
    return { calls, navigatorStub, MediaStreamTrack };
  }

  function quiet(fn) {
    const saved = { debug: console.debug, info: console.info, warn: console.warn };
    console.debug = console.info = console.warn = () => {};
    try {
      return fn();
    } finally {
      Object.assign(console, saved);
    }
  }

  test("disableAutogain forwards frozen requests with auto gain off", async () => {
    const { calls, navigatorStub, MediaStreamTrack } = stubBrowser();
    await quiet(async () => {
      require("../../app/browser/tools/disableAutogain").init({ media: { microphone: { disableAutogain: true } } });
      await navigatorStub.mediaDevices.getUserMedia(deepFreeze({ audio: { autoGainControl: true } }));
      let legacyResult;
      navigatorStub.getUserMedia(deepFreeze({ audio: { autoGainControl: true } }), (s) => (legacyResult = s));
      await new MediaStreamTrack("audio").applyConstraints(deepFreeze({ autoGainControl: true }));
      assert.equal(legacyResult, "stream");
    });
    assert.equal(calls.modern[0].audio.autoGainControl, false);
    assert.equal(calls.legacy[0].audio.autoGainControl, false);
    // A track's applyConstraints has no audio key, which disableAutogain has
    // never touched; the call must still go through.
    assert.equal(calls.apply.length, 1);
  });

  test("overrideMicConstraints forwards frozen requests with the overrides", async () => {
    const { calls, navigatorStub, MediaStreamTrack } = stubBrowser();
    await quiet(async () => {
      require("../../app/browser/tools/overrideMicConstraints").init({
        media: { microphone: { overrideConstraints: { enabled: true, echoCancellation: false, noiseSuppression: false } } },
      });
      await navigatorStub.mediaDevices.getUserMedia(deepFreeze({ audio: { echoCancellation: true, noiseSuppression: true } }));
      await new MediaStreamTrack("audio").applyConstraints(deepFreeze({ echoCancellation: true }));
    });
    assert.equal(calls.modern[0].audio.echoCancellation, false);
    assert.equal(calls.modern[0].audio.noiseSuppression, false);
    assert.equal(calls.apply[0].echoCancellation, false);
  });

  test("cameraResolution forwards frozen requests with the resolution limits removed", async () => {
    const { calls, navigatorStub, MediaStreamTrack } = stubBrowser();
    await quiet(async () => {
      require("../../app/browser/tools/cameraResolution").init({
        media: { camera: { resolution: { enabled: true, mode: "remove" } } },
      });
      await navigatorStub.mediaDevices.getUserMedia(deepFreeze({ video: { width: 640, height: 360 } }));
      await new MediaStreamTrack("video").applyConstraints(deepFreeze({ width: 640, height: 360 }));
    });
    assert.equal(calls.modern.length, 1);
    assert.equal(calls.modern[0].video.width, undefined);
    assert.equal(calls.apply.length, 1);
    assert.equal(calls.apply[0].width, undefined);
  });
});
