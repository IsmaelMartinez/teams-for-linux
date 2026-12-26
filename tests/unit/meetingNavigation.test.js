const test = require("node:test");
const assert = require("node:assert");

const MeetingNavigation = require("../../app/menus/meetingNavigation");

const CONFIG = {
  app: { url: "https://teams.cloud.microsoft" },
  platform: { chromeUserAgent: "UA" },
  urlHandling: { meetupJoinRegEx: String.raw`^https://teams\.(?:microsoft\.com|live\.com|cloud\.microsoft)/(meet/|l/meetup-join/)` },
};
const MEETING = "https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc/0?context=%7B%7D";

class FakeWebContents {
  constructor(url) {
    this.url = url;
    this.scripts = [];
    this.loads = [];
    this.destroyed = false;
  }
  getURL() {
    return this.url;
  }
  isDestroyed() {
    return this.destroyed;
  }
  async executeJavaScript(script) {
    this.scripts.push(script);
  }
  async loadURL(url, options) {
    this.events?.push("load");
    this.loads.push({ url, options });
  }
  focus() {
    this.events?.push("focus");
  }
}

function build(t, initialTarget, getActivator = () => null, getTeamsUrl, multi = true) {
  t.mock.method(console, "error", () => {});
  const state = { target: initialTarget, shown: 0, errors: [] };
  const nav = new MeetingNavigation({
    getTarget: () => state.target,
    getConfig: () => CONFIG,
    getActivator,
    ...(getTeamsUrl ? { getTeamsUrl } : {}),
    isMultiAccount: () => multi,
    showWindow: () => {
      state.shown += 1;
    },
    showError: (title, message) => state.errors.push([title, message]),
  });
  return { nav, state };
}

test("Join Meeting navigates the target it is given, in the Teams origin", async (t) => {
  const view = new FakeWebContents("https://teams.cloud.microsoft/v2/");
  const { nav, state } = build(t, view);

  await nav.join(MEETING);

  assert.strictEqual(view.scripts.length, 1);
  assert.match(view.scripts[0], /teams\.cloud\.microsoft\/l\/meetup-join\/19%3ameeting_abc\/0/);
  assert.strictEqual(state.shown, 1);
  assert.deepStrictEqual(state.errors, []);
});

test("Join Meeting acts on the active view, not the root window", async (t) => {
  const root = new FakeWebContents("https://teams.cloud.microsoft/root");
  const view = new FakeWebContents("https://teams.cloud.microsoft/profile-2");
  const { nav } = build(t, view);

  await nav.join(MEETING);

  assert.strictEqual(view.scripts.length, 1);
  assert.strictEqual(root.scripts.length, 0);
});

test("the Return-to-Teams snapshot is the active view's page, and Return loads it back there", async (t) => {
  const root = new FakeWebContents("https://teams.cloud.microsoft/root-page");
  const view = new FakeWebContents("https://teams.cloud.microsoft/v2/profile-2-page");
  const { nav, state } = build(t, view);

  await nav.join(MEETING);
  await nav.returnToTeams();

  assert.deepStrictEqual(view.loads, [
    { url: "https://teams.cloud.microsoft/v2/profile-2-page", options: { userAgent: "UA" } },
  ]);
  assert.deepStrictEqual(root.loads, []);
  assert.strictEqual(state.shown, 2);
});

test("Return to Teams goes back to the surface that joined, after a profile switch", async (t) => {
  const viewA = new FakeWebContents("https://teams.cloud.microsoft/a");
  const viewB = new FakeWebContents("https://teams.cloud.microsoft/b");
  const { nav, state } = build(t, viewA);

  await nav.join(MEETING);
  state.target = viewB;
  await nav.returnToTeams();

  assert.strictEqual(viewA.loads.length, 1);
  assert.strictEqual(viewA.loads[0].url, "https://teams.cloud.microsoft/a");
  assert.deepStrictEqual(viewB.loads, []);
});

test("Return to Teams does not apply a removed profile's snapshot to the active one", async (t) => {
  const viewA = new FakeWebContents("https://teams.cloud.microsoft/a");
  const viewB = new FakeWebContents("https://teams.cloud.microsoft/b");
  const { nav, state } = build(t, viewA);

  await nav.join(MEETING);
  viewA.destroyed = true; // profile A was removed
  state.target = viewB;
  await nav.returnToTeams();

  assert.deepStrictEqual(viewB.loads, [{ url: CONFIG.app.url, options: { userAgent: "UA" } }]);
  assert.ok(!viewB.loads.some((load) => load.url.endsWith("/a")), "A's page never reaches B");

  await nav.returnToTeams();
  assert.strictEqual(viewB.loads[1].url, CONFIG.app.url, "the discarded snapshot stays gone");
});

test("Return to Teams leaves the root window alone once Profile 0 was removed from it", async (t) => {
  const root = new FakeWebContents("https://teams.cloud.microsoft/a");
  const view = new FakeWebContents("https://teams.cloud.microsoft/b");
  const { nav, state } = build(t, root);

  await nav.join(MEETING);
  nav.forget(root); // its window stays, unlike a profile view
  state.target = view;
  await nav.returnToTeams();
  assert.deepStrictEqual(root.loads, []);
  assert.strictEqual(view.loads[0].url, CONFIG.app.url);

  // Another surface's snapshot is not affected.
  await nav.join(MEETING);
  nav.forget(root);
  await nav.returnToTeams();
  assert.strictEqual(view.loads[1].url, "https://teams.cloud.microsoft/b");
});

test("a second join from a meeting page keeps the first snapshot, as before", async (t) => {
  const view = new FakeWebContents("https://teams.cloud.microsoft/chat");
  const { nav } = build(t, view);

  await nav.join(MEETING);
  view.url = MEETING;
  await nav.join(MEETING);
  await nav.returnToTeams();

  assert.strictEqual(view.loads[0].url, "https://teams.cloud.microsoft/chat");
});

test("joining on another surface from a meeting page does not reuse the first surface's snapshot", async (t) => {
  const viewA = new FakeWebContents("https://teams.cloud.microsoft/a-chat");
  const viewB = new FakeWebContents(MEETING);
  const { nav, state } = build(t, viewA);

  await nav.join(MEETING);
  state.target = viewB;
  await nav.join(MEETING);
  await nav.returnToTeams();

  assert.deepStrictEqual(viewA.loads, []);
  assert.strictEqual(viewB.loads[0].url, CONFIG.app.url, "falls back to the configured Teams URL");
});

test("an invalid meeting URL reports an error and touches no surface", async (t) => {
  const view = new FakeWebContents("https://teams.cloud.microsoft/");
  const { nav, state } = build(t, view);

  await nav.join("https://example.com/not-a-meeting");

  assert.deepStrictEqual(view.scripts, []);
  assert.strictEqual(state.errors.length, 1);
});

test("Return to Teams without a snapshot loads the configured URL", async (t) => {
  const view = new FakeWebContents("https://teams.cloud.microsoft/");
  const { nav } = build(t, view);

  await nav.returnToTeams();

  assert.deepStrictEqual(view.loads, [{ url: CONFIG.app.url, options: { userAgent: "UA" } }]);
});

test("Join Meeting focuses the target, since the window's own focus lands on the root behind it", async (t) => {
  const events = [];
  const view = new FakeWebContents("https://teams.cloud.microsoft/v2/");
  view.events = events;
  const { nav } = build(t, view);
  const execute = view.executeJavaScript.bind(view);
  view.executeJavaScript = async (script) => {
    events.push("navigate");
    return execute(script);
  };

  await nav.join(MEETING);

  assert.deepStrictEqual(events, ["focus", "navigate"]);
});

test("Return to Teams brings the joined profile forward, then focuses and loads it", async (t) => {
  const events = [];
  const viewA = new FakeWebContents("https://teams.cloud.microsoft/a");
  viewA.events = events;
  const viewB = new FakeWebContents("https://teams.cloud.microsoft/b");
  const { nav, state } = build(t, viewA, () => (webContents) =>
    events.push(webContents === viewA ? "activate A" : "activate other")
  );

  await nav.join(MEETING);
  events.length = 0;
  state.target = viewB; // the user switched to B after joining
  await nav.returnToTeams();

  assert.deepStrictEqual(events, ["activate A", "focus", "load"]);
});

test("Return to Teams without an activator (multi-account off) just focuses and loads", async (t) => {
  const events = [];
  const view = new FakeWebContents("https://teams.cloud.microsoft/a");
  view.events = events;
  const { nav } = build(t, view);

  await nav.returnToTeams();

  assert.deepStrictEqual(events, ["focus", "load"]);
});

const GOV = "https://gov.teams.microsoft.us";
const govUrl = (webContents) => (new URL(webContents.url).origin === GOV ? GOV : CONFIG.app.url);

test("Return to Teams without a snapshot loads the target profile's own Teams URL", async (t) => {
  const view = new FakeWebContents(`${GOV}/v2/`);
  const { nav } = build(t, view, () => null, govUrl);

  await nav.returnToTeams();

  assert.strictEqual(view.loads[0].url, GOV);
});

test("a snapshot on the profile's own host counts as a Teams page, so Return restores it", async (t) => {
  const view = new FakeWebContents(`${GOV}/v2/chat-page`);
  const { nav } = build(t, view, () => null, govUrl);

  await nav.join(MEETING);
  await nav.returnToTeams();

  assert.strictEqual(view.loads[0].url, `${GOV}/v2/chat-page`);
});

test("Join Meeting rewrites onto the profile's own host", async (t) => {
  const view = new FakeWebContents(`${GOV}/v2/`);
  const { nav } = build(t, view, () => null, govUrl);

  await nav.join(MEETING);

  assert.match(view.scripts[0], /gov\.teams\.microsoft\.us\/l\/meetup-join/);
});

test("a snapshot from another host is not a Teams page for this profile and falls back to its URL", async (t) => {
  const view = new FakeWebContents("https://login.microsoftonline.com/common");
  const { nav } = build(t, view, () => null, govUrl);

  await nav.join(MEETING);
  await nav.returnToTeams();

  assert.strictEqual(view.loads[0].url, CONFIG.app.url);
});

test("a removed profile's Return falls back to the active profile's own URL", async (t) => {
  const viewA = new FakeWebContents("https://teams.cloud.microsoft/a");
  const gov = new FakeWebContents(`${GOV}/v2/`);
  const { nav, state } = build(t, viewA, () => null, govUrl);

  await nav.join(MEETING);
  viewA.destroyed = true;
  state.target = gov;
  await nav.returnToTeams();

  assert.strictEqual(gov.loads[0].url, GOV);
});

test("a second join on a custom-host profile keeps the first snapshot, so Return goes to the pre-join page", async (t) => {
  const view = new FakeWebContents(`${GOV}/v2/chat-page`);
  const { nav } = build(t, view, () => null, govUrl);

  await nav.join(MEETING);
  // Join rewrote the meeting onto the profile's own host and the page followed.
  view.url = `${GOV}/l/meetup-join/19%3ameeting_abc/0?context=%7B%7D`;
  await nav.join(MEETING);
  await nav.returnToTeams();

  assert.strictEqual(view.loads[0].url, `${GOV}/v2/chat-page`, "never the meeting page");
});

test("a custom-host page that is not a meeting still becomes the snapshot", async (t) => {
  const view = new FakeWebContents(`${GOV}/v2/first`);
  const { nav } = build(t, view, () => null, govUrl);

  await nav.join(MEETING);
  view.url = `${GOV}/v2/second`;
  await nav.join(MEETING);
  await nav.returnToTeams();

  assert.strictEqual(view.loads[0].url, `${GOV}/v2/second`);
});

test("a meeting path on some other host is not taken for this profile's meeting", async (t) => {
  const view = new FakeWebContents(`${GOV}/v2/first`);
  const { nav } = build(t, view, () => null, () => GOV);

  await nav.join(MEETING);
  view.url = "https://elsewhere.example/l/meetup-join/19%3ameeting_abc/0";
  await nav.join(MEETING);
  await nav.returnToTeams();

  // The elsewhere page replaced the snapshot (it is no meeting of this profile)
  // and is no Teams page, so Return falls back to the profile's home.
  assert.strictEqual(view.loads[0].url, GOV);
});

// Return to Teams consumes its snapshot (multi-account): a later Return, after
// switching profile, must not pull the user back to the profile that joined.
test("Join A, Return, switch to B, Return: B gets its own URL and A is not activated", async (t) => {
  const activated = [];
  const viewA = new FakeWebContents("https://teams.cloud.microsoft/a-page");
  const viewB = new FakeWebContents("https://teams.cloud.microsoft/b-page");
  const urls = new Map([[viewA, "https://a.example"], [viewB, "https://b.example"]]);
  const { nav, state } = build(t, viewA, () => (wc) => activated.push(wc), (wc) => urls.get(wc));

  await nav.join(MEETING);
  await nav.returnToTeams();
  assert.deepStrictEqual(viewA.loads.map((l) => l.url), ["https://teams.cloud.microsoft/a-page"]);

  activated.length = 0;
  state.target = viewB;
  await nav.returnToTeams();

  assert.deepStrictEqual(viewB.loads.map((l) => l.url), ["https://b.example"]);
  assert.strictEqual(viewA.loads.length, 1, "A is not reloaded");
  assert.ok(!activated.includes(viewA), "A is not activated");
});

test("a failed Return keeps the snapshot so it can be retried", async (t) => {
  const view = new FakeWebContents("https://teams.cloud.microsoft/page");
  const { nav } = build(t, view);
  await nav.join(MEETING);
  const realLoad = view.loadURL.bind(view);
  view.loadURL = async () => {
    throw new Error("ERR_FAILED");
  };
  await nav.returnToTeams();
  view.loadURL = realLoad;

  await nav.returnToTeams();

  assert.strictEqual(view.loads[0].url, "https://teams.cloud.microsoft/page");
});

// Multi-account off: main's behaviour for each thing the profiles work added.
test("flag off: Return keeps its snapshot, so a second Return reloads the same page", async (t) => {
  const view = new FakeWebContents("https://teams.cloud.microsoft/page");
  const { nav } = build(t, view, () => null, undefined, false);

  await nav.join(MEETING);
  await nav.returnToTeams();
  await nav.returnToTeams();

  assert.deepStrictEqual(view.loads.map((l) => l.url), [
    "https://teams.cloud.microsoft/page",
    "https://teams.cloud.microsoft/page",
  ]);
});

test("flag off: neither Join nor Return focuses the webContents", async (t) => {
  const events = [];
  const view = new FakeWebContents("https://teams.cloud.microsoft/page");
  view.events = events;
  const { nav } = build(t, view, () => null, undefined, false);

  await nav.join(MEETING);
  await nav.returnToTeams();

  assert.ok(!events.includes("focus"), events.join());
});

test("flag off: the configured URL's own host is not a Teams page", async (t) => {
  const view = new FakeWebContents(`${GOV}/v2/page`);
  const { nav } = build(t, view, () => null, () => GOV, false);

  await nav.join(MEETING);
  await nav.returnToTeams();

  // As on main: a non-Teams host is no snapshot, so Return goes to config.url.
  assert.strictEqual(view.loads[0].url, CONFIG.app.url);
  assert.ok(!/gov\.teams/.test(view.scripts[0] ?? ""), "Join does not rewrite onto that host");
});

test("flag off: a meeting page on the configured host is not recognised as a meeting", async (t) => {
  const view = new FakeWebContents(`${GOV}/v2/first`);
  const { nav } = build(t, view, () => null, () => GOV, false);

  await nav.join(MEETING);
  view.url = `${GOV}/l/meetup-join/19%3ameeting_abc/0`;
  await nav.join(MEETING);
  await nav.returnToTeams();

  // main only knows the public pattern, so this page replaced the snapshot; it
  // is not a Teams page either, so Return falls back to config.url.
  assert.strictEqual(view.loads[0].url, CONFIG.app.url);
});

test("a Join landing while Return's load is pending keeps its newer snapshot", async (t) => {
  const viewA = new FakeWebContents("https://teams.cloud.microsoft/a-page");
  const viewB = new FakeWebContents("https://teams.cloud.microsoft/b-page");
  const { nav, state } = build(t, viewA);
  await nav.join(MEETING);

  let finishLoad;
  viewA.loadURL = (url, options) => {
    viewA.loads.push({ url, options });
    return new Promise((resolve) => (finishLoad = resolve));
  };
  const returning = nav.returnToTeams(); // A's Return, load pending
  await new Promise((resolve) => setImmediate(resolve));

  state.target = viewB; // the user switches and joins another meeting
  await nav.join(MEETING);
  finishLoad();
  await returning;
  await nav.returnToTeams();

  assert.deepStrictEqual(viewB.loads.map((l) => l.url), ["https://teams.cloud.microsoft/b-page"]);
});
