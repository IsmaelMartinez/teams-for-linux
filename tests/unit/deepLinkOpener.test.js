const test = require("node:test");
const assert = require("node:assert");
const { EventEmitter } = require("node:events");

const { createDeepLinkOpener } = require("../../app/mainAppWindow/deepLinkOpener");
const { createDeepLinkTarget } = require("../../app/mainAppWindow/deepLinkTarget");

const DELAY = 5000;
const LINK = "https://teams.cloud.microsoft/l/chat/0/0?users=a@b.com";
const CONFIG = { app: { url: "https://teams.cloud.microsoft" }, platform: { chromeUserAgent: "UA" } };

class FakeWebContents extends EventEmitter {
  constructor(name) {
    super();
    this.name = name;
    this.loads = [];
    this.destroyed = false;
  }
  isDestroyed() {
    return this.destroyed;
  }
  loadURL(url, options) {
    this.events?.push(`load ${this.name}`);
    this.loads.push({ url, options });
    return Promise.resolve();
  }
  destroy() {
    this.destroyed = true;
  }
  focus() {
    this.events?.push(`focus ${this.name}`);
  }
}

// Mirrors how app wires it: the root window's webContents unless multi-account
// injected a getter for the active profile.
function build(t, { routedBy = () => false, activator = null, getTeamsUrl, onTargeted, isLeftBlank, multi = true } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(console, "debug", () => {});
  t.mock.method(console, "info", () => {});
  const root = new FakeWebContents("root");
  const targets = createDeepLinkTarget(() => root);
  const state = { callActive: false };
  const routed = [];
  const teamsUrls = [];
  const router = {
    navigateInPage: async (webContents, url, teamsUrl) => {
      routed.push(webContents);
      teamsUrls.push(["navigate", teamsUrl]);
      return routedBy(webContents, url);
    },
    focusCompose: async (_webContents, _url, teamsUrl) => {
      teamsUrls.push(["compose", teamsUrl]);
      return { focused: true, afterMs: 0 };
    },
  };
  const opener = createDeepLinkOpener({
    router,
    resolveTarget: targets.resolve,
    getConfig: () => CONFIG,
    isCallActive: () => state.callActive,
    deferDelayMs: DELAY,
    getActivator: () => activator,
    ...(getTeamsUrl ? { getTeamsUrl } : {}),
    ...(onTargeted ? { onTargeted } : {}),
    ...(isLeftBlank ? { isLeftBlank } : {}),
    isMultiAccount: () => multi,
  });
  return { root, targets, state, routed, teamsUrls, opener, tick: (ms) => t.mock.timers.tick(ms) };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test("flag off: a link the SPA declines is loaded into the root window", async (t) => {
  const { root, opener } = build(t);

  await opener.open(LINK);

  assert.deepStrictEqual(root.loads, [{ url: LINK, options: { userAgent: "UA" } }]);
});

test("flag on, profile 2 active: the link is routed and loaded in that view, not the root", async (t) => {
  const { root, targets, routed, opener } = build(t);
  const view = new FakeWebContents("profile-2");
  targets.set(() => view);

  await opener.open(LINK);

  assert.deepStrictEqual(routed, [view]);
  assert.deepStrictEqual(view.loads, [{ url: LINK, options: { userAgent: "UA" } }]);
  assert.deepStrictEqual(root.loads, []);
});

test("a link the active view's SPA consumes in page loads nothing anywhere", async (t) => {
  const { root, targets, opener } = build(t, { routedBy: () => true });
  const view = new FakeWebContents("profile-2");
  targets.set(() => view);

  await opener.open(LINK);

  assert.deepStrictEqual(view.loads, []);
  assert.deepStrictEqual(root.loads, []);
});

test("a null active target falls back to the root window", async (t) => {
  const { root, targets, opener } = build(t);
  targets.set(() => null);

  await opener.open(LINK);

  assert.strictEqual(root.loads.length, 1);
});

test("a destroyed active target falls back to the root window", async (t) => {
  const { root, targets, opener } = build(t);
  const gone = new FakeWebContents("gone");
  gone.destroy();
  targets.set(() => gone);

  await opener.open(LINK);

  assert.strictEqual(root.loads.length, 1);
  assert.deepStrictEqual(gone.loads, []);
});

test("a call defers the link on the view it was aimed at, and a profile switch does not move it", async (t) => {
  const { root, targets, state, opener, tick } = build(t);
  const viewA = new FakeWebContents("profile-a");
  const viewB = new FakeWebContents("profile-b");
  let active = viewA;
  targets.set(() => active);
  state.callActive = true;

  await opener.open(LINK);
  assert.strictEqual(opener.deferred.pending, true);
  assert.deepStrictEqual(viewA.loads, [], "nothing loads during the call");

  active = viewB; // the user switches profile while the link waits
  state.callActive = false;
  opener.deferred.release();
  tick(DELAY);
  await settle();

  assert.deepStrictEqual(viewA.loads, [{ url: LINK, options: { userAgent: "UA" } }]);
  assert.deepStrictEqual(viewB.loads, []);
  assert.deepStrictEqual(root.loads, []);
});

test("a target destroyed before the deferred release drops the link", async (t) => {
  const { root, targets, state, opener, tick } = build(t);
  const view = new FakeWebContents("profile-a");
  targets.set(() => view);
  state.callActive = true;
  await opener.open(LINK);

  view.destroy(); // the profile was removed during the call
  state.callActive = false;
  opener.deferred.release();
  tick(DELAY);
  await settle();

  assert.deepStrictEqual(view.loads, []);
  assert.deepStrictEqual(root.loads, [], "the link is dropped, not redirected to the root window");
  assert.strictEqual(opener.deferred.pending, false);
});

test("a navigation in the target cancels the link deferred for it", async (t) => {
  const { targets, state, opener, tick } = build(t);
  const view = new FakeWebContents("profile-a");
  targets.set(() => view);
  state.callActive = true;
  await opener.open(LINK);

  view.emit("did-navigate");
  state.callActive = false;
  opener.deferred.release();
  tick(DELAY);
  await settle();

  assert.strictEqual(opener.deferred.pending, false);
  assert.deepStrictEqual(view.loads, []);
});

test("a navigation in a different profile's view leaves the deferred link alone", async (t) => {
  const { targets, state, opener, tick } = build(t);
  const viewA = new FakeWebContents("profile-a");
  const viewB = new FakeWebContents("profile-b");
  targets.set(() => viewA);
  state.callActive = true;
  await opener.open(LINK);

  viewB.emit("did-navigate");
  state.callActive = false;
  opener.deferred.release();
  tick(DELAY);
  await settle();

  assert.strictEqual(viewA.loads.length, 1);
});

test("a newer link supersedes one held for another profile", async (t) => {
  const { targets, state, opener, tick } = build(t);
  const viewA = new FakeWebContents("profile-a");
  const viewB = new FakeWebContents("profile-b");
  let active = viewA;
  targets.set(() => active);
  state.callActive = true;
  await opener.open("https://teams.cloud.microsoft/l/chat/0/0?users=old@b.com");

  active = viewB;
  await opener.open(LINK);
  state.callActive = false;
  opener.deferred.release();
  tick(DELAY);
  await settle();

  assert.deepStrictEqual(viewA.loads, []);
  assert.deepStrictEqual(viewB.loads, [{ url: LINK, options: { userAgent: "UA" } }]);
});

test("a target destroyed while in-page routing awaited drops the fallback instead of throwing", async (t) => {
  const { root, targets, opener } = build(t, {
    routedBy: (webContents) => {
      webContents.destroy();
      return false;
    },
  });
  const view = new FakeWebContents("profile-a");
  targets.set(() => view);

  await opener.open(LINK);

  assert.deepStrictEqual(view.loads, []);
  assert.deepStrictEqual(root.loads, []);
});

test("an explicit target is used as given, even if the active profile has changed since", async (t) => {
  const { root, targets, opener } = build(t);
  const pinned = new FakeWebContents("pinned");
  targets.set(() => new FakeWebContents("other"));

  await opener.open(LINK, pinned);

  assert.strictEqual(pinned.loads.length, 1);
  assert.deepStrictEqual(root.loads, []);
});

test("no debug line carries the link", async (t) => {
  const lines = [];
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sink = (...args) => lines.push(args.join(" "));
  t.mock.method(console, "debug", sink);
  t.mock.method(console, "info", sink);
  const root = new FakeWebContents("root");
  const opener = createDeepLinkOpener({
    router: { navigateInPage: async () => false, focusCompose: async () => ({}) },
    resolveTarget: () => root,
    getConfig: () => CONFIG,
    isCallActive: () => true,
    deferDelayMs: DELAY,
  });
  await opener.open(LINK);
  root.destroy();
  opener.deferred.release();
  t.mock.timers.tick(DELAY);
  await settle();

  assert.ok(lines.length > 0);
  for (const line of lines) {
    assert.ok(!line.includes("a@b.com") && !line.includes("teams.cloud"), line);
  }
});

test("a link released after a call brings its profile forward and focuses it before loading", async (t) => {
  const events = [];
  const { targets, state, opener, tick } = build(t, {
    activator: (webContents) => events.push(`activate ${webContents.name}`),
  });
  const view = new FakeWebContents("profile-a");
  view.events = events;
  targets.set(() => view);
  state.callActive = true;
  await opener.open(LINK);

  state.callActive = false;
  opener.deferred.release();
  tick(DELAY);
  await settle();

  assert.deepStrictEqual(events, ["activate profile-a", "focus profile-a", "load profile-a"]);
});

test("an immediate link activates too, which is a no-op for the already-active profile", async (t) => {
  const events = [];
  const { targets, opener } = build(t, {
    activator: (webContents) => events.push(`activate ${webContents.name}`),
  });
  const view = new FakeWebContents("profile-a");
  view.events = events;
  targets.set(() => view);

  await opener.open(LINK);

  assert.deepStrictEqual(events, ["activate profile-a", "focus profile-a", "load profile-a"]);
});

test("without an activator (multi-account off) a released link neither switches nor focuses", async (t) => {
  const events = [];
  const { root, state, opener, tick } = build(t);
  root.events = events;
  state.callActive = true;
  await opener.open(LINK);

  state.callActive = false;
  opener.deferred.release();
  tick(DELAY);
  await settle();

  assert.deepStrictEqual(events, ["load root"]);
});

test("a released link whose target is gone is not activated", async (t) => {
  const events = [];
  const { targets, state, opener, tick } = build(t, {
    activator: (webContents) => events.push(`activate ${webContents.name}`),
  });
  const view = new FakeWebContents("profile-a");
  targets.set(() => view);
  state.callActive = true;
  await opener.open(LINK);

  view.destroy();
  state.callActive = false;
  opener.deferred.release();
  tick(DELAY);
  await settle();

  assert.deepStrictEqual(events, []);
});

// The in-page probe can take ~750 ms; a profile switch in that window hides the
// pinned target, so it is brought forward again right before the link is shown.
test("a profile switch during the routing probe: the fallback brings the pinned target forward before loading", async (t) => {
  const events = [];
  let active = "A";
  const viewA = new FakeWebContents("profile-a");
  viewA.events = events;
  const { targets, opener } = build(t, {
    routedBy: () => {
      active = "B"; // the user switches while the probe runs
      return false;
    },
    activator: (webContents) => {
      events.push(`activate ${webContents.name} (active was ${active})`);
      active = "A";
    },
  });
  targets.set(() => viewA);

  await opener.open(LINK);

  assert.deepStrictEqual(events, [
    "activate profile-a (active was B)",
    "focus profile-a",
    "load profile-a",
  ]);
});

test("a profile switch during the probe of a link that routes in page: the target is brought forward before compose focus", async (t) => {
  const events = [];
  const view = new FakeWebContents("profile-a");
  view.events = events;
  const { targets, opener } = build(t, {
    routedBy: () => true,
    activator: (webContents) => events.push(`activate ${webContents.name}`),
  });
  targets.set(() => view);

  await opener.open(LINK);

  assert.deepStrictEqual(events, ["activate profile-a", "focus profile-a"]);
  assert.deepStrictEqual(view.loads, []);
});

async function supersededDuringProbe(t, routes) {
  const events = [];
  const view = new FakeWebContents("profile-a");
  view.events = events;
  let opener;
  const built = build(t, {
    routedBy: (_webContents, url) => {
      if (url !== LINK) return false; // the newer link declines and, in a call, defers
      opener.open("https://teams.cloud.microsoft/l/chat/0/0?users=new@b.com"); // arrives mid-probe
      return routes;
    },
    activator: (webContents) => events.push(`activate ${webContents.name}`),
  });
  opener = built.opener;
  built.targets.set(() => view);
  built.state.callActive = true; // the newer link defers, so only the first link's path is observed

  await opener.open(LINK);
  await settle();

  assert.deepStrictEqual(events, [], `routes=${routes}`);
  assert.deepStrictEqual(view.loads, []);
}

test("a link superseded during the probe does not activate or load when it declined", (t) =>
  supersededDuringProbe(t, false));

test("a link superseded during the probe does not activate or focus when it routed", (t) =>
  supersededDuringProbe(t, true));

test("a link is dropped when Profile 0 is removed from the root window during the probe", async (t) => {
  let blank = false;
  const { root, opener } = build(t, {
    routedBy: () => { blank = true; return false; },
    isLeftBlank: (webContents) => blank && webContents.name === "root",
  });

  await opener.open(LINK);

  assert.deepStrictEqual(root.loads, []);
});

test("a target destroyed during the probe is not activated even when the link routed", async (t) => {
  const events = [];
  const view = new FakeWebContents("profile-a");
  const { targets, opener } = build(t, {
    routedBy: (webContents) => {
      webContents.destroy();
      return true;
    },
    activator: (webContents) => events.push(`activate ${webContents.name}`),
  });
  targets.set(() => view);

  await opener.open(LINK);

  assert.deepStrictEqual(events, []);
});

const GOV_URL = "https://gov.teams.microsoft.us";

test("the router is given the target profile's own Teams URL, so a profile on another host routes in page", async (t) => {
  const { targets, teamsUrls, opener } = build(t, {
    routedBy: () => true,
    getTeamsUrl: (webContents) => (webContents.name === "gov" ? GOV_URL : CONFIG.app.url),
  });
  targets.set(() => new FakeWebContents("gov"));

  await opener.open(LINK);

  assert.deepStrictEqual(teamsUrls, [
    ["navigate", GOV_URL],
    ["compose", GOV_URL],
  ]);
});

test("each link is probed with the URL of the profile it is aimed at, not the global one", async (t) => {
  const { targets, teamsUrls, opener } = build(t, {
    getTeamsUrl: (webContents) => `https://${webContents.name}.example`,
  });
  let active = new FakeWebContents("a");
  targets.set(() => active);

  await opener.open(LINK);
  active = new FakeWebContents("b");
  await opener.open(LINK);

  assert.deepStrictEqual(teamsUrls, [
    ["navigate", "https://a.example"],
    ["navigate", "https://b.example"],
  ]);
});

test("without a per-profile lookup (multi-account off) the router gets the global URL", async (t) => {
  const { teamsUrls, opener } = build(t, { routedBy: () => true });

  await opener.open(LINK);

  assert.deepStrictEqual(teamsUrls, [
    ["navigate", CONFIG.app.url],
    ["compose", CONFIG.app.url],
  ]);
});

test("each link tells the observer which webContents it targets, so an older load there can yield", async (t) => {
  const told = [];
  const { targets, state, opener, tick } = build(t, { onTargeted: (webContents) => told.push(webContents.name) });
  const view = new FakeWebContents("profile-a");
  targets.set(() => view);

  await opener.open(LINK);
  state.callActive = true;
  await opener.open(LINK);
  state.callActive = false;
  opener.deferred.release();
  tick(DELAY);
  await settle();

  assert.deepStrictEqual(told, ["profile-a", "profile-a", "profile-a"]);
});

test("a link whose target is already gone does not tell the observer", async (t) => {
  const told = [];
  const { targets, opener } = build(t, { onTargeted: (webContents) => told.push(webContents.name) });
  const gone = new FakeWebContents("gone");
  gone.destroy();
  targets.set(() => gone);

  await opener.open(LINK, gone);

  assert.deepStrictEqual(told, []);
});

// Multi-account off: the single window's sequence, exactly as on main.
test("flag off: a link that routes in page is not dropped by the post-probe rechecks", async (t) => {
  const events = [];
  let opener;
  const built = build(t, {
    multi: false,
    routedBy: (webContents, url) => {
      if (url === LINK) opener.open("https://teams.cloud.microsoft/l/chat/0/0?users=new@b.com"); // newer link mid-probe
      return url === LINK;
    },
  });
  opener = built.opener;
  built.root.events = events;

  await opener.open(LINK);
  await settle();

  assert.deepStrictEqual(events.filter((e) => e.startsWith("focus")), [], "no focus without multi-account");
  // main did not recheck the generation for a routed link; it reached compose focus
  assert.ok(built.teamsUrls.some(([kind]) => kind === "compose"));
});

test("flag off: a destroyed root is not pre-checked, the load is simply attempted", async (t) => {
  const { root, opener } = build(t, { multi: false });
  root.destroy();

  await opener.open(LINK);

  assert.strictEqual(root.loads.length, 1);
});

test("flag off: a superseded link still skips its fallback, as on main", async (t) => {
  let opener;
  const built = build(t, {
    multi: false,
    routedBy: (_wc, url) => {
      if (url === LINK) opener.open("https://teams.cloud.microsoft/l/chat/0/0?users=new@b.com");
      return false;
    },
  });
  opener = built.opener;

  await opener.open(LINK);
  await settle();

  assert.strictEqual(built.root.loads.length, 1, "only the newer link loads");
  assert.ok(built.root.loads[0].url.includes("new@b.com"));
});
