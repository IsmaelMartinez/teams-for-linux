'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');

const toolPath = require.resolve('../../app/browser/tools/audioDeviceRecovery');
const activityHubPath = require.resolve('../../app/browser/tools/activityHub');

function deviceError(name) {
  const error = new Error(name);
  error.name = name;
  return error;
}

// Minimal EventTarget-like stand-in for navigator.mediaDevices.
class FakeMediaDevices {
  constructor() {
    this.listeners = [];
    this.calls = [];
    this.devices = [];
    this.failFor = new Set();
  }
  addEventListener(type, fn) {
    if (type === 'devicechange') this.listeners.push(fn);
  }
  dispatchEvent(event) {
    for (const fn of this.listeners) fn(event);
    return true;
  }
  enumerateDevices() {
    return Promise.resolve(this.devices);
  }
  getUserMedia(constraints) {
    this.calls.push(constraints);
    const id = constraints?.audio?.deviceId;
    const wanted = typeof id === 'object' && id !== null ? id.exact ?? id.ideal : id;
    if (wanted && this.failFor.has(wanted)) {
      return Promise.reject(deviceError('OverconstrainedError'));
    }
    return Promise.resolve({ label: wanted || 'default' });
  }
}

class FakeMediaElement {
  constructor(missingSinks) {
    this.missingSinks = missingSinks;
    this.sinkIds = [];
  }
  setSinkId(id) {
    this.sinkIds.push(id);
    if (this.missingSinks.has(id)) return Promise.reject(deviceError('NotFoundError'));
    return Promise.resolve();
  }
}

const originalSetSinkId = FakeMediaElement.prototype.setSinkId;

let mediaDevices;
let pollTick;
let windowFocused;
let focusListeners;
let originalPlatform;
const originalDescriptors = {};

function setupGlobals({ platform = 'linux' } = {}) {
  mediaDevices = new FakeMediaDevices();
  Object.defineProperty(globalThis, 'navigator', {
    value: { mediaDevices },
    configurable: true,
    writable: true,
  });
  globalThis.HTMLMediaElement = FakeMediaElement;
  windowFocused = false;
  focusListeners = [];
  globalThis.document = { hasFocus: () => windowFocused };
  globalThis.addEventListener = (type, fn) => {
    if (type === 'focus') focusListeners.push(fn);
  };
  globalThis.Event = class Event {
    constructor(type) {
      this.type = type;
    }
  };
  originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { value: platform, configurable: true });
}

function loadTool() {
  delete require.cache[toolPath];
  return require(toolPath);
}

const enabledConfig = { media: { audioDeviceRecovery: { enabled: true } } };

describe('audioDeviceRecovery', () => {
  beforeEach(() => {
    for (const name of ['setInterval', 'setTimeout']) {
      originalDescriptors[name] = globalThis[name];
    }
    // Do not let the watcher leave a live timer behind in the test process.
    globalThis.setInterval = (fn) => {
      pollTick = fn;
      return { unref() {} };
    };
    // Run the retry and recheck delays without waiting for them.
    globalThis.setTimeout = (fn) => setImmediate(fn);
    setupGlobals();
  });

  afterEach(() => {
    const tool = require.cache[toolPath]?.exports;
    if (tool?._internal?.state) {
      tool._internal.state.timer = null;
      tool._internal.state.lastSignature = null;
    }
    // A fresh tool, hub and setSinkId per test, so wrappers and listeners do
    // not pile up.
    delete require.cache[toolPath];
    delete require.cache[activityHubPath];
    FakeMediaElement.prototype.setSinkId = originalSetSinkId;
    globalThis.setInterval = originalDescriptors.setInterval;
    globalThis.setTimeout = originalDescriptors.setTimeout;
    Object.defineProperty(process, 'platform', originalPlatform);
    delete globalThis.navigator;
    delete globalThis.HTMLMediaElement;
    delete globalThis.document;
    delete globalThis.addEventListener;
    delete globalThis.Event;
  });

  describe('constraint helpers', () => {
    it('detects a pinned audio device in modern, advanced and legacy shapes', () => {
      const { hasAudioDeviceId } = loadTool()._internal;
      assert.equal(hasAudioDeviceId({ audio: true }), false);
      assert.equal(hasAudioDeviceId({ audio: { echoCancellation: true } }), false);
      assert.equal(hasAudioDeviceId({ video: { deviceId: 'cam' } }), false);
      assert.equal(hasAudioDeviceId({ audio: { deviceId: 'abc' } }), true);
      assert.equal(hasAudioDeviceId({ audio: { deviceId: { exact: 'abc' } } }), true);
      assert.equal(hasAudioDeviceId({ audio: { advanced: [{ deviceId: 'abc' }] } }), true);
      assert.equal(hasAudioDeviceId({ audio: { mandatory: { sourceId: 'abc' } } }), true);
      assert.equal(hasAudioDeviceId({ audio: { optional: [{ sourceId: 'abc' }] } }), true);
    });

    it('strips the device pin but keeps every other constraint', () => {
      const { stripAudioDeviceId } = loadTool()._internal;
      const original = {
        audio: {
          deviceId: { exact: 'abc' },
          groupId: 'grp',
          echoCancellation: false,
          advanced: [{ deviceId: 'abc' }, { deviceId: 'abc', noiseSuppression: false }, { sampleRate: 48000 }],
          mandatory: { sourceId: 'abc', googEchoCancellation: false },
          optional: [{ sourceId: 'abc', googEchoCancellation: true }, { googNoiseSuppression: true }],
        },
        video: { deviceId: 'cam' },
      };
      const stripped = stripAudioDeviceId(original);
      assert.deepEqual(stripped, {
        audio: {
          echoCancellation: false,
          advanced: [{ noiseSuppression: false }, { sampleRate: 48000 }],
          mandatory: { googEchoCancellation: false },
          optional: [{ googEchoCancellation: true }, { googNoiseSuppression: true }],
        },
        video: { deviceId: 'cam' },
      });
      // The original request object is left untouched for the first attempt.
      assert.deepEqual(original.audio.deviceId, { exact: 'abc' });
    });

    it('only treats device-availability errors as recoverable', () => {
      const { isDeviceError } = loadTool()._internal;
      for (const name of ['NotFoundError', 'OverconstrainedError', 'NotReadableError', 'AbortError']) {
        assert.equal(isDeviceError(deviceError(name)), true, name);
      }
      assert.equal(isDeviceError(deviceError('NotAllowedError')), false);
      assert.equal(isDeviceError(deviceError('SecurityError')), false);
      assert.equal(isDeviceError(undefined), false);
    });
  });

  describe('init gating', () => {
    it('does nothing when disabled', () => {
      const before = mediaDevices.getUserMedia;
      loadTool().init({ media: { audioDeviceRecovery: { enabled: false } } });
      assert.equal(mediaDevices.getUserMedia, before);
      assert.equal(mediaDevices.listeners.length, 0);
    });

    it('does nothing off Linux', () => {
      Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
      const before = mediaDevices.getUserMedia;
      loadTool().init(enabledConfig);
      assert.equal(mediaDevices.getUserMedia, before);
    });

    it('skips the device watcher when preventDeviceSwitching is on', () => {
      const before = mediaDevices.getUserMedia;
      loadTool().init({ media: { audioDeviceRecovery: { enabled: true }, preventDeviceSwitching: true } });
      assert.notEqual(mediaDevices.getUserMedia, before, 'getUserMedia is still wrapped');
      assert.equal(mediaDevices.listeners.length, 0, 'no devicechange listener registered');
    });
  });

  describe('getUserMedia recovery', () => {
    it('passes a successful pinned request straight through', async () => {
      loadTool().init(enabledConfig);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: 'bt-mic' } } });
      assert.equal(stream.label, 'bt-mic');
      assert.equal(mediaDevices.calls.length, 1);
    });

    it('retries without the device id when the pinned microphone is gone', async () => {
      mediaDevices.failFor.add('bt-mic');
      loadTool().init(enabledConfig);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: 'bt-mic' }, noiseSuppression: false },
        video: false,
      });
      assert.equal(stream.label, 'default');
      // First attempt, three retries of the same device, then the default.
      assert.equal(mediaDevices.calls.length, 5);
      assert.deepEqual(mediaDevices.calls[4], { audio: { noiseSuppression: false }, video: false });
    });

    it('uses the pinned microphone when it returns during a profile switch', async () => {
      mediaDevices.failFor.add('bt-mic');
      loadTool().init(enabledConfig);
      const pending = navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: 'bt-mic' } } });
      mediaDevices.failFor.delete('bt-mic');
      assert.equal((await pending).label, 'bt-mic');
      assert.equal(mediaDevices.calls.length, 2);
    });

    it('does not retry a request that also asks for the camera', async () => {
      mediaDevices.failFor.add('bt-mic');
      loadTool().init(enabledConfig);
      await assert.rejects(
        navigator.mediaDevices.getUserMedia({ audio: { deviceId: 'bt-mic' }, video: true }),
        (error) => error.name === 'OverconstrainedError'
      );
      assert.equal(mediaDevices.calls.length, 1);
    });

    it('does not retry when another constraint failed', async () => {
      mediaDevices.getUserMedia = () => {
        mediaDevices.calls.push('call');
        return Promise.reject(Object.assign(deviceError('OverconstrainedError'), { constraint: 'width' }));
      };
      loadTool().init(enabledConfig);
      await assert.rejects(navigator.mediaDevices.getUserMedia({ audio: { deviceId: 'bt-mic' } }));
      assert.equal(mediaDevices.calls.length, 1);
    });

    it('rethrows the original error when the fallback fails too', async () => {
      mediaDevices.failFor.add('bt-mic');
      mediaDevices.getUserMedia = () => Promise.reject(deviceError('NotReadableError'));
      loadTool().init(enabledConfig);
      await assert.rejects(
        navigator.mediaDevices.getUserMedia({ audio: { deviceId: 'bt-mic' } }),
        (error) => error.name === 'NotReadableError'
      );
    });

    it('does not retry permission denials', async () => {
      mediaDevices.getUserMedia = () => {
        mediaDevices.calls.push('call');
        return Promise.reject(deviceError('NotAllowedError'));
      };
      loadTool().init(enabledConfig);
      await assert.rejects(
        navigator.mediaDevices.getUserMedia({ audio: { deviceId: 'bt-mic' } }),
        (error) => error.name === 'NotAllowedError'
      );
      assert.equal(mediaDevices.calls.length, 1);
    });

    it('does not retry requests that never pinned a device', async () => {
      mediaDevices.getUserMedia = () => {
        mediaDevices.calls.push('call');
        return Promise.reject(deviceError('NotFoundError'));
      };
      loadTool().init(enabledConfig);
      await assert.rejects(navigator.mediaDevices.getUserMedia({ audio: true }));
      assert.equal(mediaDevices.calls.length, 1);
    });
  });

  describe('setSinkId recovery', () => {
    it('falls back to the default output when the sink is missing', async () => {
      loadTool().init(enabledConfig);
      const element = new HTMLMediaElement(new Set(['bt-speaker']));
      await element.setSinkId('bt-speaker');
      assert.deepEqual(element.sinkIds, ['bt-speaker', 'bt-speaker', 'bt-speaker', 'bt-speaker', '']);
    });

    it('uses the requested sink when it returns during a profile switch', async () => {
      loadTool().init(enabledConfig);
      const missing = new Set(['bt-speaker']);
      const element = new HTMLMediaElement(missing);
      const pending = element.setSinkId('bt-speaker');
      missing.delete('bt-speaker');
      await pending;
      assert.deepEqual(element.sinkIds, ['bt-speaker', 'bt-speaker']);
    });

    it('does not override a speaker chosen while it was waiting', async () => {
      loadTool().init(enabledConfig);
      const element = new HTMLMediaElement(new Set(['bt-speaker']));
      const stale = element.setSinkId('bt-speaker');
      await element.setSinkId('usb');
      await assert.rejects(stale, (error) => error.name === 'NotFoundError');
      assert.deepEqual(element.sinkIds, ['bt-speaker', 'usb']);
    });

    it('leaves working sinks and default requests alone', async () => {
      loadTool().init(enabledConfig);
      const element = new HTMLMediaElement(new Set());
      await element.setSinkId('usb');
      await element.setSinkId('');
      assert.deepEqual(element.sinkIds, ['usb', '']);
    });
  });

  describe('device watcher', () => {
    it('polls only during a call or while the window has focus', async () => {
      const activityHub = require('../../app/browser/tools/activityHub');
      let enumerations = 0;
      mediaDevices.enumerateDevices = async () => {
        enumerations += 1;
        return [];
      };
      loadTool().init(enabledConfig);
      const during = (fn) => {
        enumerations = 0;
        fn();
        return enumerations;
      };
      assert.equal(during(pollTick), 0, 'idle in the background');
      assert.equal(during(() => focusListeners.forEach((fn) => fn())), 1, 'window gets focus');
      windowFocused = true;
      assert.equal(during(pollTick), 1, 'focused');
      windowFocused = false;
      activityHub.emit('call-connected');
      assert.equal(during(pollTick), 1, 'in a call');
      activityHub.emit('call-disconnected');
      assert.equal(during(pollTick), 0, 'after the call');
    });

    it('dispatches a synthetic devicechange only when the list changes', async () => {
      loadTool().init(enabledConfig);
      const received = [];
      mediaDevices.addEventListener('devicechange', (event) => received.push(event.type));
      const tool = require.cache[toolPath].exports;

      mediaDevices.devices = [{ kind: 'audioinput', deviceId: 'a', label: 'Built-in' }];
      await tool._internal.checkForDeviceChanges(false); // baseline snapshot
      await tool._internal.checkForDeviceChanges(true);
      assert.deepEqual(received, [], 'unchanged list is silent');

      mediaDevices.devices = [
        { kind: 'audioinput', deviceId: 'a', label: 'Built-in' },
        { kind: 'audioinput', deviceId: 'b', label: 'Headset' },
      ];
      await tool._internal.checkForDeviceChanges(true);
      assert.deepEqual(received, ['devicechange']);

      mediaDevices.devices = [{ kind: 'audioinput', deviceId: 'a', label: 'Built-in' }];
      await tool._internal.checkForDeviceChanges(true);
      assert.deepEqual(received, ['devicechange', 'devicechange'], 'removal is reported too');
    });

    it('does not add a synthetic event when Chromium sends its own', async () => {
      loadTool().init(enabledConfig);
      const { checkForDeviceChanges } = require.cache[toolPath].exports._internal;
      await checkForDeviceChanges(false);
      const received = [];
      mediaDevices.addEventListener('devicechange', (event) => received.push(event));
      mediaDevices.enumerateDevices = async () => {
        mediaDevices.enumerateDevices = async () => mediaDevices.devices;
        mediaDevices.dispatchEvent(Object.assign(new Event('devicechange'), { isTrusted: true }));
        return mediaDevices.devices;
      };
      mediaDevices.devices = [{ kind: 'audioinput', deviceId: 'b', label: 'Headset' }];
      await checkForDeviceChanges(true);
      assert.equal(received.length, 1);
    });

    it('resyncs silently after a genuine browser devicechange', async () => {
      loadTool().init(enabledConfig);
      const tool = require.cache[toolPath].exports;
      mediaDevices.devices = [{ kind: 'audioinput', deviceId: 'a', label: 'Built-in' }];
      await tool._internal.checkForDeviceChanges(false);
      mediaDevices.devices = [{ kind: 'audioinput', deviceId: 'b', label: 'USB' }];
      // The tool's own listener was registered by init(); fire the event.
      mediaDevices.dispatchEvent(Object.assign(new Event('devicechange'), { isTrusted: true }));
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(tool._internal.state.lastSignature, tool._internal.deviceSignature(mediaDevices.devices));
    });
  });
});
