'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');

const { DeviceRefresher, defaultTimers, POLL_INTERVAL_MS } = require('../../app/browser/tools/audioDeviceRefresh');

// Fake timers and clock, so polling can be driven one tick at a time.
function makeTimers() {
  let next = 1;
  let now = 0;
  const intervals = new Map();
  return {
    now: () => now,
    advance(ms) {
      now += ms;
    },
    setInterval: (fn) => {
      const id = next++;
      intervals.set(id, fn);
      return id;
    },
    clearInterval: (id) => intervals.delete(id),
    tickAll() {
      for (const fn of [...intervals.values()]) fn();
    },
    get activeIntervals() {
      return intervals.size;
    },
  };
}

// Lets queued promise callbacks (enumerateDevices resolution) run.
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('DeviceRefresher', () => {
  it('does not poll until started', () => {
    const timers = makeTimers();
    let calls = 0;
    const refresher = new DeviceRefresher(async () => (calls += 1), timers);
    assert.strictEqual(refresher.running, false);
    assert.strictEqual(timers.activeIntervals, 0);
    assert.strictEqual(calls, 0);
  });

  it('reads the devices at once and then on every tick', async () => {
    const timers = makeTimers();
    let calls = 0;
    const refresher = new DeviceRefresher(async () => (calls += 1), timers);
    refresher.start();
    await flush();
    assert.strictEqual(calls, 1);
    timers.tickAll();
    await flush();
    timers.tickAll();
    await flush();
    assert.strictEqual(calls, 3);
  });

  it('starts one timer, and a second start does not add another', async () => {
    const timers = makeTimers();
    const refresher = new DeviceRefresher(async () => [], timers);
    refresher.start();
    refresher.start();
    await flush();
    assert.strictEqual(timers.activeIntervals, 1);
    assert.strictEqual(refresher.running, true);
  });

  it('stop clears the timer', () => {
    const timers = makeTimers();
    const refresher = new DeviceRefresher(async () => [], timers);
    refresher.start();
    refresher.stop();
    assert.strictEqual(refresher.running, false);
    assert.strictEqual(timers.activeIntervals, 0);
  });

  it('keeps polling after a read that never settles', async () => {
    const timers = makeTimers();
    let calls = 0;
    const refresher = new DeviceRefresher(() => {
      calls += 1;
      // The first read never settles, as seen in the page at plug-in time.
      if (calls === 1) return new Promise(() => {});
      return Promise.resolve([]);
    }, timers);
    refresher.start();
    await flush();
    // Within the stale window, a pending read still blocks a new one.
    timers.tickAll();
    await flush();
    assert.strictEqual(calls, 1);
    // After the stale window, polling resumes.
    timers.advance(20000);
    timers.tickAll();
    await flush();
    assert.strictEqual(calls, 2);
    timers.tickAll();
    await flush();
    assert.strictEqual(calls, 3);
  });

  it('survives an enumerateDevices failure without throwing', async () => {
    const timers = makeTimers();
    const refresher = new DeviceRefresher(async () => {
      throw new Error('denied');
    }, timers);
    refresher.start();
    timers.tickAll();
    await flush();
    assert.strictEqual(refresher.running, true);
  });

  it('exposes the poll interval', () => {
    assert.strictEqual(POLL_INTERVAL_MS, 3000);
  });
});

describe('defaultTimers', () => {
  it('calls the global timer functions without the timers object as receiver', () => {
    // Browser timer functions throw "Illegal invocation" for any other receiver.
    const original = { setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval };
    const receivers = [];
    globalThis.setInterval = function stub() {
      receivers.push(this);
      return 42;
    };
    globalThis.clearInterval = function stub() {
      receivers.push(this);
    };
    try {
      const id = defaultTimers.setInterval(() => {}, 3000);
      defaultTimers.clearInterval(id);
      assert.strictEqual(id, 42);
      assert.ok(receivers.every((r) => r !== defaultTimers), 'called as a method of defaultTimers');
    } finally {
      globalThis.setInterval = original.setInterval;
      globalThis.clearInterval = original.clearInterval;
    }
  });
});
