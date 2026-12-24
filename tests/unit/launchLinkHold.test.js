const test = require("node:test");
const assert = require("node:assert");

const { createLaunchLinkHold } = require("../../app/mainAppWindow/launchLinkHold");

const LINK = "https://teams.cloud.microsoft/l/chat/0/0?users=a@b.com";
const isHttpsUrl = (url) => typeof url === "string" && url.startsWith("https://");

test("holds a link while the active profile's view is not ready, and hands it over once", () => {
  const hold = createLaunchLinkHold({ shouldHold: () => true, isHttpsUrl });

  assert.strictEqual(hold.offer(LINK), true);
  assert.strictEqual(hold.take(), LINK);
  assert.strictEqual(hold.take(), null);
});

test("holds nothing when the view is ready or multi-account is off", () => {
  const hold = createLaunchLinkHold({ shouldHold: () => false, isHttpsUrl });

  assert.strictEqual(hold.offer(LINK), false);
  assert.strictEqual(hold.take(), null);
});

test("holds nothing that is not https, or absent", () => {
  const hold = createLaunchLinkHold({ shouldHold: () => true, isHttpsUrl });

  assert.strictEqual(hold.offer("http://evil.example/"), false);
  assert.strictEqual(hold.offer(null), false);
  assert.strictEqual(hold.take(), null);
});

test("the newest link wins, and readiness is asked at each offer", () => {
  let ready = false;
  const hold = createLaunchLinkHold({ shouldHold: () => !ready, isHttpsUrl });

  hold.offer("https://teams.cloud.microsoft/l/chat/0/0?users=old@b.com");
  hold.offer(LINK);
  ready = true;
  assert.strictEqual(hold.offer("https://teams.cloud.microsoft/l/chat/0/0?users=late@b.com"), false);
  assert.strictEqual(hold.take(), LINK);
});

test("an older link (the launch argument) never replaces a newer held one", () => {
  const hold = createLaunchLinkHold({ shouldHold: () => true, isHttpsUrl });
  const second = "https://teams.cloud.microsoft/l/chat/0/0?users=second@b.com";

  hold.offer(second); // a second instance during the startup awaits
  assert.strictEqual(hold.offerOlder(LINK), true, "still belongs to the view, not the root window");

  assert.strictEqual(hold.take(), second);
});

test("an older link is held when nothing newer is, and ignored when the view is ready", () => {
  let ready = false;
  const hold = createLaunchLinkHold({ shouldHold: () => !ready, isHttpsUrl });

  assert.strictEqual(hold.offerOlder(LINK), true);
  assert.strictEqual(hold.take(), LINK);
  ready = true;
  assert.strictEqual(hold.offerOlder(LINK), false);
  assert.strictEqual(hold.offerOlder("http://evil.example/"), false);
  assert.strictEqual(hold.take(), null);
});

test("release stops holding, returns what was held, and later links fall through", () => {
  const hold = createLaunchLinkHold({ shouldHold: () => true, isHttpsUrl });
  hold.offer(LINK);

  assert.strictEqual(hold.release(), LINK);
  assert.strictEqual(hold.offer(LINK), false, "a later link is no longer held");
  assert.strictEqual(hold.offerOlder(LINK), false);
  assert.strictEqual(hold.take(), null);
});

test("release with nothing held returns null and still stops holding", () => {
  const hold = createLaunchLinkHold({ shouldHold: () => true, isHttpsUrl });

  assert.strictEqual(hold.release(), null);
  assert.strictEqual(hold.offer(LINK), false);
});

test("holds a link for the root window only until its first load starts, and hands it over once", () => {
  const hold = createLaunchLinkHold({ shouldHold: () => false, isHttpsUrl });

  assert.strictEqual(hold.offerRoot(null), false);
  assert.strictEqual(hold.offerRoot(LINK), true);
  assert.strictEqual(hold.takeRoot(), LINK);
  assert.strictEqual(hold.takeRoot(), null);
  assert.strictEqual(hold.offerRoot(LINK), false);
});
