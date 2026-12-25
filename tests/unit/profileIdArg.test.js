const { test, describe } = require("node:test");
const assert = require("node:assert");

const ProfilesManager = require("../../app/profilesManager");
const { parseProfileIdArg, selectRequestedProfile } = require("../../app/profilesManager/profileIdArg");
const { createLaunchLinkHold } = require("../../app/mainAppWindow/launchLinkHold");
const { resolveLaunchUrl } = require("../../app/mainAppWindow/protocolLink");
const defaults = require("../../app/config/defaults");
const options = require("../../app/config/options");

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const OTHER = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const LINK = "https://teams.cloud.microsoft/l/chat/0/0?users=a@b.invalid";

describe("parseProfileIdArg", () => {
  const cases = [
    ["absent", ["app", LINK], { present: false, id: null }],
    ["valid", ["app", `--profile-id=${ID}`], { present: true, id: ID }],
    ["upper case", [`--profile-id=${ID.toUpperCase()}`], { present: true, id: ID }],
    ["malformed", ["--profile-id=work"], { present: true, id: null }],
    ["trailing junk", [`--profile-id=${ID}x`], { present: true, id: null }],
    ["empty", ["--profile-id="], { present: true, id: null }],
    ["space form", ["--profile-id", ID], { present: true, id: null }],
    ["repeated, last wins", [`--profile-id=${OTHER}`, `--profile-id=${ID}`], { present: true, id: ID }],
    ["repeated, last malformed", [`--profile-id=${ID}`, "--profile-id=x"], { present: true, id: null }],
    ["after --", ["--", `--profile-id=${ID}`], { present: false, id: null }],
    ["another option", [`--profile-idx=${ID}`], { present: false, id: null }],
  ];
  for (const [name, args, expected] of cases) {
    test(name, () => assert.deepStrictEqual(parseProfileIdArg(args), expected));
  }
});

// A real ProfilesManager over an in-memory store, with profiles A and B and B
// active. `writes` counts changes to the stored state.
function profiles() {
  const data = new Map();
  let writes = 0;
  const manager = new ProfilesManager({
    get: (key) => structuredClone(data.get(key)),
    set: (key, value) => {
      writes += 1;
      data.set(key, structuredClone(value));
    },
  });
  const zero = manager.bootstrapLegacyProfile();
  const a = manager.add({ name: "A" });
  const b = manager.add({ name: "B" });
  manager.switch(b.id);
  const before = writes;
  return { manager, zero, a, b, writes: () => writes - before };
}

function captureWarnings(t) {
  const lines = [];
  t.mock.method(console, "warn", (...parts) => lines.push(parts.join(" ")));
  return lines;
}

describe("selectRequestedProfile", () => {
  test("makes the named profile active and logs nothing", (t) => {
    const lines = captureWarnings(t);
    const { manager, a } = profiles();

    const selected = selectRequestedProfile([`--profile-id=${a.id}`], { enabled: true, profilesManager: manager });

    assert.strictEqual(selected, "selected");
    assert.strictEqual(manager.getActive().id, a.id);
    assert.deepStrictEqual(lines, []);
  });

  // Each is a launcher asking for a profile that cannot be given, so the caller
  // must not open its link under whichever profile is active.
  for (const [name, args, secret] of [
    ["unknown", [`--profile-id=${OTHER}`], OTHER],
    ["malformed", ["--profile-id=Secret Tenant"], "Secret Tenant"],
    ["empty", ["--profile-id="], null],
    ["bare", ["--profile-id"], null],
    ["space-separated", ["--profile-id", OTHER], OTHER],
  ]) {
    test(`rejects an ${name} id with one line that does not repeat it`, (t) => {
      const lines = captureWarnings(t);
      const { manager, b, writes } = profiles();

      const selected = selectRequestedProfile([...args, LINK], { enabled: true, profilesManager: manager });

      assert.strictEqual(selected, "rejected");
      assert.strictEqual(manager.getActive().id, b.id);
      assert.strictEqual(writes(), 0);
      assert.strictEqual(lines.length, 1);
      assert.match(lines[0], /link given with it is not opened/);
      assert.ok(!lines[0].includes(LINK));
      assert.ok(!secret || !lines[0].includes(secret));
    });
  }

  test("rejects any id before the first profile exists", (t) => {
    captureWarnings(t);
    const manager = new ProfilesManager({ get: () => undefined, set: () => {} });

    const selected = selectRequestedProfile([`--profile-id=${ID}`], { enabled: true, profilesManager: manager });

    assert.strictEqual(selected, "rejected");
  });

  test("is a no-op with multi-account off, with one line without the id", (t) => {
    const lines = captureWarnings(t);
    const { manager, a, writes } = profiles();

    for (const id of [a.id, OTHER]) {
      const selected = selectRequestedProfile([`--profile-id=${id}`, LINK], { enabled: false, profilesManager: manager });

      assert.strictEqual(selected, "none");
    }

    assert.strictEqual(writes(), 0);
    assert.strictEqual(lines.length, 2);
    assert.ok(!lines[0].includes(a.id));
  });

  test("says and does nothing without the flag, on or off", (t) => {
    const lines = captureWarnings(t);
    const { manager, writes } = profiles();

    for (const enabled of [true, false]) {
      assert.strictEqual(selectRequestedProfile(["app", LINK], { enabled, profilesManager: manager }), "none");
    }

    assert.strictEqual(writes(), 0);
    assert.deepStrictEqual(lines, []);
  });
});

// The same pieces mainAppWindow combines; the wiring itself is covered by
// tests/e2e/multi-account-enabled.spec.js.
describe("--profile-id with a link in the same argv", () => {
  const launchConfig = {
    msTeamsProtocols: options.msTeamsProtocols.default,
    urlHandling: { meetupJoinRegEx: defaults.meetupJoinRegEx },
    app: { url: "https://teams.cloud.microsoft" },
  };

  test("the link still resolves, and is held for the requested profile's view during startup", () => {
    const { manager, zero, a, b } = profiles();
    manager.switch(zero.id);
    const hold = createLaunchLinkHold({
      isHttpsUrl: ProfilesManager.isHttpsUrl,
      viewsReady: () => false,
      getRootProfileId: () => zero.id,
      hasProfile: (id) => manager.list().some((p) => p.id === id),
    });
    const argv = ["app", `--profile-id=${a.id}`, LINK];

    selectRequestedProfile(argv, { enabled: true, profilesManager: manager });
    const url = resolveLaunchUrl(argv, launchConfig);

    assert.strictEqual(url, LINK);
    assert.strictEqual(hold.offer(url, manager.getActive().id), true);
    assert.deepStrictEqual(hold.take(), { url: LINK, ownerId: a.id });
    assert.strictEqual(manager.getActive().id, a.id);
    assert.notStrictEqual(manager.getActive().id, b.id);
  });
});
