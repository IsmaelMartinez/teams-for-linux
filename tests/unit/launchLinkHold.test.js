const test = require("node:test");
const assert = require("node:assert");

const { createLaunchLinkHold } = require("../../app/mainAppWindow/launchLinkHold");

const link = (user) => `https://teams.cloud.microsoft/l/chat/0/0?users=${user}@b.invalid`;
const LINK = link("first");
const NEWER = link("newer");
const isHttpsUrl = (url) => typeof url === "string" && url.startsWith("https://");

// Profile 0 ("zero", the root window) plus the views "a" and "b". `state` is
// what startup changes underneath the hold.
function setup() {
  const state = { viewsReady: false, profiles: ["zero", "a", "b"] };
  const hold = createLaunchLinkHold({
    isHttpsUrl,
    viewsReady: () => state.viewsReady,
    getRootProfileId: () => (state.profiles.includes("zero") ? "zero" : null),
    hasProfile: (id) => state.profiles.includes(id),
  });
  return { hold, state };
}

test("the launch link of a view's profile is held for it, and handed over once", () => {
  const { hold } = setup();
  hold.setLaunchOwner("a");

  assert.strictEqual(hold.startRoot(LINK), null, "the root window keeps its usual page");
  assert.deepStrictEqual(hold.take(), { url: LINK, ownerId: "a" });
  assert.strictEqual(hold.take(), null);
});

test("the launch link of Profile 0 is the root window's first load", () => {
  const { hold } = setup();
  hold.setLaunchOwner("zero");

  assert.strictEqual(hold.startRoot(LINK), LINK);
  assert.strictEqual(hold.take(), null);
});

test("without an owner (multi-account off) nothing is held and the launch link is untouched", () => {
  const { hold } = setup();
  hold.setLaunchOwner(null);

  assert.strictEqual(hold.offer(NEWER, null), false);
  assert.strictEqual(hold.startRoot(LINK), LINK);
  assert.strictEqual(hold.take(), null);
  assert.strictEqual(setup().hold.startRoot("http://dev.invalid/"), "http://dev.invalid/");
  assert.strictEqual(setup().hold.startRoot(null), null);
});

test("a link that is not https is never held for a view", () => {
  const { hold } = setup();

  assert.strictEqual(hold.offer("http://evil.invalid/", "a"), false);
  assert.strictEqual(hold.take(), null);
});

test("a pending link keeps its profile through startup, whatever is selected later", () => {
  const { hold } = setup();
  hold.setLaunchOwner("a");

  // "--profile-id=b" or "=zero" without a link offers nothing.
  assert.strictEqual(hold.startRoot(LINK), null);
  assert.deepStrictEqual(hold.take(), { url: LINK, ownerId: "a" });
});

test("the late launch link belongs to the profile recorded at selection", () => {
  const { hold } = setup();
  hold.setLaunchOwner("zero"); // a second instance then selects another profile

  assert.strictEqual(hold.startRoot(LINK), LINK);
  assert.strictEqual(hold.take(), null);
});

test("the late launch link never replaces a newer pending one", () => {
  for (const [older, newer] of [["a", "b"], ["a", "zero"], ["zero", "a"], ["zero", "zero"]]) {
    const { hold } = setup();
    hold.setLaunchOwner(older);
    hold.offer(NEWER, newer);

    const root = hold.startRoot(LINK);
    const view = hold.take();

    assert.strictEqual(root, newer === "zero" ? NEWER : null, `${older} then ${newer}`);
    assert.deepStrictEqual(view, newer === "zero" ? null : { url: NEWER, ownerId: newer });
  }
});

test("one link is pending at most: a newer one replaces it across the root and the views", () => {
  for (const [older, newer] of [["zero", "a"], ["a", "zero"], ["a", "b"]]) {
    const { hold } = setup();
    hold.offer(LINK, older);
    hold.offer(NEWER, newer);

    const loaded = [hold.startRoot(null), hold.take()?.url ?? null].filter(Boolean);

    assert.deepStrictEqual(loaded, [NEWER], `${older} then ${newer}`);
  }
});

test("a newer link opened right away also retires the pending one", () => {
  const { hold, state } = setup();
  hold.offer(LINK, "a");
  state.viewsReady = true;

  assert.strictEqual(hold.offer(NEWER, "b"), false);
  assert.strictEqual(hold.take(), null);
});

test("Profile 0's links are held only until the root window's first load starts", () => {
  const { hold } = setup();

  assert.strictEqual(hold.offer(LINK, "zero"), true);
  assert.strictEqual(hold.startRoot(null), LINK);
  assert.strictEqual(hold.offer(NEWER, "zero"), false);
});

test("views' links are held only until the views are ready", () => {
  const { hold, state } = setup();
  state.viewsReady = true;
  hold.setLaunchOwner("a");

  assert.strictEqual(hold.offer(LINK, "a"), false);
  assert.strictEqual(hold.startRoot(LINK), LINK);
});

test("a removed profile's link is dropped, whether a view or the root would take it", () => {
  for (const owner of ["a", "zero"]) {
    const { hold, state } = setup();
    hold.offer(LINK, owner);
    state.profiles = state.profiles.filter((id) => id !== owner);

    assert.strictEqual(hold.startRoot(null), null, owner);
    assert.strictEqual(hold.take(), null, owner);
    assert.strictEqual(hold.release(), null, owner);
  }
});

test("release gives the pending link to the root window and stops holding for views", () => {
  const { hold } = setup();
  hold.offer(LINK, "a");

  assert.strictEqual(hold.release(), LINK);
  assert.strictEqual(hold.offer(NEWER, "a"), false);
  assert.strictEqual(hold.take(), null);
});

test("release drops the link of a removed profile", () => {
  const { hold, state } = setup();
  hold.offer(LINK, "a");
  state.profiles = ["zero", "b"];

  assert.strictEqual(hold.release(), null);
});
