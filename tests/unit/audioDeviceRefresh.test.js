'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');

const {
  DeviceRefresher,
  newHeadsetPair,
  selectHeadset,
  selectHeadsetInSettings,
  shouldSelectHeadset,
  trackCalls,
  defaultTimers,
  POLL_INTERVAL_MS,
  MAX_SELECTION_ATTEMPTS,
} = require('../../app/browser/tools/audioDeviceRefresh');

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

// A device list that can change, and counts how often it is read.
function fakeDevices(initial) {
  const state = { devices: initial, calls: 0 };
  return {
    state,
    enumerate: async () => {
      state.calls += 1;
      return state.devices.map((d) => ({ ...d }));
    },
  };
}

const builtIn = { kind: 'audiooutput', deviceId: 'builtin-out', groupId: 'g-b', label: 'Built-in Audio Analog Stereo' };
const headsetIn = { kind: 'audioinput', deviceId: 'h-in', groupId: 'g-h', label: 'Logitech H570e Stereo Analog Stereo' };
const headsetOut = { kind: 'audiooutput', deviceId: 'h-out', groupId: 'g-h', label: 'Logitech H570e Stereo Analog Stereo' };

describe('newHeadsetPair', () => {
  const hdmi = { kind: 'audiooutput', deviceId: 'hdmi', groupId: 'g-hdmi' };
  const defaultIn = { kind: 'audioinput', deviceId: 'default', groupId: 'g-h' };

  it('returns the input and output of a headset that was added', () => {
    const pair = newHeadsetPair([builtIn], [builtIn, headsetIn, headsetOut]);
    assert.deepStrictEqual(pair, { input: headsetIn, output: headsetOut });
  });

  it('ignores a single-output device such as an HDMI monitor', () => {
    assert.strictEqual(newHeadsetPair([builtIn], [builtIn, hdmi]), null);
  });

  it('ignores devices that were already there', () => {
    const all = [builtIn, headsetIn, headsetOut];
    assert.strictEqual(newHeadsetPair(all, all), null);
  });

  it('never picks the "default" alias', () => {
    assert.strictEqual(newHeadsetPair([builtIn], [builtIn, defaultIn, headsetOut]), null);
  });

  it('needs an input and an output from the same group', () => {
    const otherOut = { kind: 'audiooutput', deviceId: 'x', groupId: 'g-other' };
    assert.strictEqual(newHeadsetPair([builtIn], [builtIn, headsetIn, otherOut]), null);
  });

  it('finds the headset when its microphone was seen in an earlier poll', () => {
    // The mic appears first; the speaker is new in the next list.
    const pair = newHeadsetPair([builtIn, headsetIn], [builtIn, headsetIn, headsetOut]);
    assert.deepStrictEqual(pair, { input: headsetIn, output: headsetOut });
  });

  it('finds the headset when only its speaker is new', () => {
    const pair = newHeadsetPair([builtIn, headsetOut], [builtIn, headsetIn, headsetOut]);
    assert.deepStrictEqual(pair, { input: headsetIn, output: headsetOut });
  });
});

describe('shouldSelectHeadset', () => {
  it('selects by default', () => {
    assert.strictEqual(shouldSelectHeadset({}), true);
    assert.strictEqual(shouldSelectHeadset(undefined), true);
  });

  it('does not select when media.preventDeviceSwitching is on', () => {
    assert.strictEqual(shouldSelectHeadset({ media: { preventDeviceSwitching: true } }), false);
  });
});

describe('selectHeadset', () => {
  const MIC_KEY = 'tmp.t1.u1.react-web-client.calling_selected_microphone_device';
  const SPK_KEY = 'tmp.t1.u1.react-web-client.calling_selected_speaker_device';
  function fakeStorage(entries) {
    const map = new Map(Object.entries(entries));
    return {
      get length() {
        return map.size;
      },
      key: (i) => [...map.keys()][i] ?? null,
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, String(v)),
      map,
    };
  }

  it('writes the headset ids under the calling keys Teams reads', () => {
    const storage = fakeStorage({
      [MIC_KEY]: '{"microphone":"microphone:old"}',
      [SPK_KEY]: '{"speaker":"speaker:old"}',
      unrelated: 'keep',
    });
    selectHeadset(storage, { deviceId: 'h-in' }, { deviceId: 'h-out' });
    assert.strictEqual(storage.getItem(MIC_KEY), '{"microphone":"microphone:h-in"}');
    assert.strictEqual(storage.getItem(SPK_KEY), '{"speaker":"speaker:h-out"}');
    assert.strictEqual(storage.getItem('unrelated'), 'keep');
  });

  it('does nothing when Teams has no selection stored yet', () => {
    const storage = fakeStorage({ unrelated: 'keep' });
    selectHeadset(storage, { deviceId: 'h-in' }, { deviceId: 'h-out' });
    assert.deepStrictEqual([...storage.map.keys()], ['unrelated']);
  });
});

// A fake Teams Settings page. Each action is recorded, and the device pickers
// close after a pick, as they do in Teams.
function fakeTeamsUi({ options = ['Built-in Audio Analog Stereo', 'Logitech H570e Stereo Analog Stereo'] } = {}) {
  const state = { log: [], open: null, settingsOpen: false };
  const ui = {
    click(tid) {
      state.log.push(`click:${tid}`);
      if (tid === 'more-options-header') return true;
      if (tid === 'settings-button-menu') return true;
      if (tid === 'devices') {
        state.settingsOpen = true;
        return true;
      }
      if (tid === 'speaker-settings-dropdown' || tid === 'microphone-settings-dropdown') {
        if (!state.settingsOpen) return false;
        state.open = tid;
        return true;
      }
      return false;
    },
    hasElement: (tid) => tid === 'more-options-header' || (tid === 'speaker-settings-dropdown' && state.settingsOpen),
    findOption(label) {
      if (!state.open || !options.includes(label)) return null;
      return { label };
    },
    clickOption(option) {
      state.log.push(`pick:${state.open}=${option.label}`);
      state.open = null;
    },
    openChat() {
      state.log.push('openChat');
      state.settingsOpen = false;
      return true;
    },
    wait: async () => {},
  };
  return { ui, state };
}

describe('selectHeadsetInSettings', () => {
  const pair = { input: headsetIn, output: headsetOut };

  it('opens Devices, picks the headset as speaker and microphone, and leaves Settings', async () => {
    const { ui, state } = fakeTeamsUi();
    assert.strictEqual(await selectHeadsetInSettings(ui, pair), 'done');
    assert.deepStrictEqual(state.log.filter((e) => e.startsWith('pick')), [
      'pick:speaker-settings-dropdown=Logitech H570e Stereo Analog Stereo',
      'pick:microphone-settings-dropdown=Logitech H570e Stereo Analog Stereo',
    ]);
    assert.strictEqual(state.settingsOpen, false);
  });

  it('reports failure when the headset is not in a picker', async () => {
    const { ui } = fakeTeamsUi({ options: ['Built-in Audio Analog Stereo'] });
    assert.strictEqual(await selectHeadsetInSettings(ui, pair), 'failed');
  });

  it('stops without picking when Settings cannot be opened', async () => {
    const { ui, state } = fakeTeamsUi();
    ui.click = (tid) => {
      state.log.push(`click:${tid}`);
      return tid === 'more-options-header';
    };
    assert.strictEqual(await selectHeadsetInSettings(ui, pair), 'failed');
    assert.strictEqual(state.log.filter((e) => e.startsWith('pick')).length, 0);
  });

  it('waits without clicking when Teams has not loaded its Settings controls yet', async () => {
    const { ui, state } = fakeTeamsUi();
    ui.hasElement = () => false;
    assert.strictEqual(await selectHeadsetInSettings(ui, pair), 'deferred');
    assert.deepStrictEqual(state.log, []);
  });

  it('fails when Chat cannot be found, even if both pickers were set', async () => {
    // A translated Teams has no button labelled "Chat", so Settings stays open.
    const { ui, state } = fakeTeamsUi();
    ui.openChat = () => {
      state.log.push('openChat');
      return false;
    };
    assert.strictEqual(await selectHeadsetInSettings(ui, pair), 'failed');
  });

  it('defers without changing a picker when a call starts before the picks', async () => {
    const { ui, state } = fakeTeamsUi();
    let inCall = false;
    const waits = [];
    ui.wait = async () => {
      waits.push(1);
      inCall = true; // a call starts during the first wait on the Devices page
    };
    assert.strictEqual(await selectHeadsetInSettings(ui, pair, () => inCall), 'deferred');
    assert.strictEqual(state.log.filter((e) => e.startsWith('pick')).length, 0);
    assert.strictEqual(state.settingsOpen, false);
  });

  it('defers before the microphone is changed when a call starts after the speaker', async () => {
    const { ui, state } = fakeTeamsUi();
    let calls = 0;
    // Checks run before the speaker pick, after its wait, and before the mic pick:
    // the call starts for the third check, so only the speaker is set.
    const isCallActive = () => (calls += 1) > 2;
    assert.strictEqual(await selectHeadsetInSettings(ui, pair, isCallActive), 'deferred');
    assert.deepStrictEqual(state.log.filter((e) => e.startsWith('pick')), [
      'pick:speaker-settings-dropdown=Logitech H570e Stereo Analog Stereo',
    ]);
    assert.strictEqual(state.settingsOpen, false);
  });

  it('leaves Settings by opening Chat, after the picks', async () => {
    const { ui, state } = fakeTeamsUi();
    await selectHeadsetInSettings(ui, pair);
    const picks = state.log.findIndex((e) => e.startsWith('pick'));
    assert.ok(picks > -1);
    assert.strictEqual(state.log[state.log.length - 1], 'openChat');
    assert.strictEqual(state.settingsOpen, false);
  });
});

describe('trackCalls', () => {
  // A stand-in for the browser's RTCPeerConnection: a state the test can set.
  class FakePeerConnection {
    connectionState = 'new';
    listeners = [];
    addEventListener(type, fn) {
      this.listeners.push(fn);
    }
    set state(value) {
      this.connectionState = value;
      for (const fn of this.listeners) fn();
    }
    close() {
      this.connectionState = 'closed';
    }
  }

  it('reports a call while a connection is connecting or connected', () => {
    const win = { RTCPeerConnection: FakePeerConnection };
    const calls = trackCalls(win);
    assert.strictEqual(calls.isCallActive(), false);
    const pc = new win.RTCPeerConnection();
    pc.state = 'connecting';
    assert.strictEqual(calls.isCallActive(), true);
    pc.state = 'connected';
    assert.strictEqual(calls.isCallActive(), true);
    pc.state = 'failed';
    assert.strictEqual(calls.isCallActive(), false);
  });

  it('forgets a connection that is closed', () => {
    const win = { RTCPeerConnection: FakePeerConnection };
    const calls = trackCalls(win);
    const pc = new win.RTCPeerConnection();
    pc.state = 'connected';
    pc.close();
    assert.strictEqual(calls.isCallActive(), false);
  });

  it('keeps working when the browser has no RTCPeerConnection', () => {
    const calls = trackCalls({});
    assert.strictEqual(calls.isCallActive(), false);
  });
});

describe('DeviceRefresher', () => {
  it('does not poll until started', () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    const refresher = new DeviceRefresher(source.enumerate, timers);
    assert.strictEqual(refresher.running, false);
    assert.strictEqual(timers.activeIntervals, 0);
    assert.strictEqual(source.state.calls, 0);
  });

  it('reads the devices at once and then on every tick', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    const refresher = new DeviceRefresher(source.enumerate, timers);
    refresher.start();
    await flush();
    assert.strictEqual(source.state.calls, 1);
    timers.tickAll();
    await flush();
    timers.tickAll();
    await flush();
    assert.strictEqual(source.state.calls, 3);
  });

  it('starts one timer, and a second start does not add another', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    const refresher = new DeviceRefresher(source.enumerate, timers);
    refresher.start();
    refresher.start();
    await flush();
    assert.strictEqual(timers.activeIntervals, 1);
    assert.strictEqual(refresher.running, true);
  });

  it('stop clears the timer', () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    const refresher = new DeviceRefresher(source.enumerate, timers);
    refresher.start();
    refresher.stop();
    assert.strictEqual(refresher.running, false);
    assert.strictEqual(timers.activeIntervals, 0);
  });

  it('selects a headset that appears between two polls', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    const pairs = [];
    const refresher = new DeviceRefresher(source.enumerate, timers, {
      onHeadset: (pair) => {
        pairs.push(`${pair.input.deviceId}/${pair.output.deviceId}`);
        return 'done';
      },
    });
    refresher.start();
    await flush();
    source.state.devices = [builtIn, headsetIn, headsetOut];
    for (let i = 0; i < 3; i += 1) {
      timers.tickAll();
      await flush();
    }
    assert.deepStrictEqual(pairs, ['h-in/h-out']);
  });

  it('does not select a headset that was there at the first reading', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn, headsetIn, headsetOut]);
    let selected = 0;
    const refresher = new DeviceRefresher(source.enumerate, timers, { onHeadset: () => (selected += 1) });
    refresher.start();
    await flush();
    timers.tickAll();
    await flush();
    assert.strictEqual(selected, 0);
  });

  it('selects the headset again after it was unplugged and plugged back in', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn, headsetIn, headsetOut]);
    let selected = 0;
    const refresher = new DeviceRefresher(source.enumerate, timers, { onHeadset: () => ((selected += 1), 'done') });
    refresher.start();
    await flush();
    source.state.devices = [builtIn];
    timers.tickAll();
    await flush();
    source.state.devices = [builtIn, headsetIn, headsetOut];
    timers.tickAll();
    await flush();
    assert.strictEqual(selected, 1);
  });

  it('waits while a call is active and selects the headset after it ends', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    let inCall = true;
    const selected = [];
    const refresher = new DeviceRefresher(source.enumerate, timers, {
      isCallActive: () => inCall,
      onHeadset: (pair) => {
        selected.push(pair.input.deviceId);
        return 'done';
      },
    });
    refresher.start();
    await flush();
    source.state.devices = [builtIn, headsetIn, headsetOut];
    timers.tickAll();
    await flush();
    timers.tickAll();
    await flush();
    assert.deepStrictEqual(selected, []);
    inCall = false;
    timers.tickAll();
    await flush();
    assert.deepStrictEqual(selected, ['h-in']);
  });

  it('retries a selection that did not succeed on a later poll', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    let attempts = 0;
    const refresher = new DeviceRefresher(source.enumerate, timers, {
      onHeadset: () => {
        attempts += 1;
        return attempts >= 2 ? 'done' : 'failed';
      },
    });
    refresher.start();
    await flush();
    source.state.devices = [builtIn, headsetIn, headsetOut];
    timers.tickAll();
    await flush();
    timers.tickAll();
    await flush();
    timers.tickAll();
    await flush();
    assert.strictEqual(attempts, 2);
  });

  it('gives up on a headset after the maximum number of failed attempts', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    let attempts = 0;
    const refresher = new DeviceRefresher(source.enumerate, timers, {
      onHeadset: () => {
        attempts += 1;
        return 'failed';
      },
    });
    refresher.start();
    await flush();
    source.state.devices = [builtIn, headsetIn, headsetOut];
    for (let i = 0; i < MAX_SELECTION_ATTEMPTS + 3; i += 1) {
      timers.tickAll();
      await flush();
    }
    assert.strictEqual(attempts, MAX_SELECTION_ATTEMPTS);
  });

  it('keeps a headset that appears before Teams is ready until the selection runs', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    let ready = false;
    let attempts = 0;
    const refresher = new DeviceRefresher(source.enumerate, timers, {
      onHeadset: () => {
        attempts += 1;
        return ready ? 'done' : 'deferred';
      },
    });
    refresher.start();
    await flush();
    source.state.devices = [builtIn, headsetIn, headsetOut];
    for (let i = 0; i < MAX_SELECTION_ATTEMPTS + 2; i += 1) {
      timers.tickAll();
      await flush();
    }
    ready = true;
    timers.tickAll();
    await flush();
    assert.strictEqual(attempts, MAX_SELECTION_ATTEMPTS + 3);
    timers.tickAll();
    await flush();
    assert.strictEqual(attempts, MAX_SELECTION_ATTEMPTS + 3);
  });

  it('does not count a deferred selection against the attempt limit', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    let attempts = 0;
    const refresher = new DeviceRefresher(source.enumerate, timers, {
      onHeadset: () => {
        attempts += 1;
        return attempts <= MAX_SELECTION_ATTEMPTS + 1 ? 'deferred' : 'done';
      },
    });
    refresher.start();
    await flush();
    source.state.devices = [builtIn, headsetIn, headsetOut];
    for (let i = 0; i < MAX_SELECTION_ATTEMPTS + 2; i += 1) {
      timers.tickAll();
      await flush();
    }
    assert.strictEqual(attempts, MAX_SELECTION_ATTEMPTS + 2);
    assert.strictEqual(refresher.running, true);
  });

  it('drops a pending selection when the headset is unplugged before it was applied', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    let inCall = true;
    let selected = 0;
    const refresher = new DeviceRefresher(source.enumerate, timers, {
      isCallActive: () => inCall,
      onHeadset: () => ((selected += 1), true),
    });
    refresher.start();
    await flush();
    source.state.devices = [builtIn, headsetIn, headsetOut];
    timers.tickAll();
    await flush();
    source.state.devices = [builtIn];
    timers.tickAll();
    await flush();
    inCall = false;
    timers.tickAll();
    await flush();
    assert.strictEqual(selected, 0);
  });

  it('keeps polling after a read that never settles', async () => {
    const timers = makeTimers();
    const source = fakeDevices([builtIn]);
    let calls = 0;
    const refresher = new DeviceRefresher(
      () => {
        calls += 1;
        // The first read never settles, as seen in the page at plug-in time.
        if (calls === 1) return new Promise(() => {});
        return source.enumerate();
      },
      timers,
    );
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
