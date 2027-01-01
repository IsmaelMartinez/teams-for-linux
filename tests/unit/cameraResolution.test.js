"use strict";

const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const { init } = require("../../app/browser/tools/cameraResolution");

describe("cameraResolution override mode logging", () => {
  const savedGlobals = {};
  for (const name of ["navigator", "MediaStreamTrack"]) {
    savedGlobals[name] = Object.getOwnPropertyDescriptor(globalThis, name);
  }

  afterEach(() => {
    for (const [name, descriptor] of Object.entries(savedGlobals)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });

  function stubBrowser() {
    const mediaDevices = {
      getUserMedia() {
        return Promise.resolve("stream");
      },
    };
    const navigatorStub = {
      mediaDevices,
      getUserMedia(_constraints, success) {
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
      applyConstraints() {
        return Promise.resolve();
      }
    }
    Object.defineProperty(globalThis, "navigator", {
      value: navigatorStub,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "MediaStreamTrack", {
      value: MediaStreamTrack,
      configurable: true,
      writable: true,
    });
  }

  function captureLogs(fn) {
    const logs = { debug: [], info: [], warn: [], error: [] };
    const saved = {
      debug: console.debug,
      info: console.info,
      warn: console.warn,
      error: console.error,
    };
    for (const level of Object.keys(logs)) {
      console[level] = (...args) => logs[level].push(args.map(String).join(" "));
    }
    try {
      fn();
    } finally {
      Object.assign(console, saved);
    }
    return logs;
  }

  for (const [label, resolution] of [
    ["neither width nor height", { enabled: true, mode: "override" }],
    ["only width", { enabled: true, mode: "override", width: 1920 }],
    ["only height", { enabled: true, mode: "override", height: 1080 }],
  ]) {
    it(`warns and does not log undefined when override has ${label}`, () => {
      stubBrowser();
      const logs = captureLogs(() => {
        init({ media: { camera: { resolution } } });
      });

      assert.equal(logs.warn.length, 1);
      assert.match(logs.warn[0], /media\.camera\.resolution\.width/);
      assert.match(logs.warn[0], /media\.camera\.resolution\.height/);

      for (const [level, lines] of Object.entries(logs)) {
        for (const line of lines) {
          assert.doesNotMatch(
            line,
            /undefined/,
            `Expected no "undefined" in console.${level}: ${line}`
          );
        }
      }
    });
  }

  it("logs the configured size without warning when both width and height are set", () => {
    stubBrowser();
    const logs = captureLogs(() => {
      init({
        media: {
          camera: {
            resolution: { enabled: true, mode: "override", width: 1920, height: 1080 },
          },
        },
      });
    });

    assert.equal(logs.warn.length, 0);
    assert.ok(logs.info.some((line) => line.includes("1920x1080")));
    assert.ok(logs.debug.some((line) => line.includes("1920x1080")));
  });
});
