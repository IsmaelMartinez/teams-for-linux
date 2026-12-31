/**
 * Unit tests for web+msteams: launch argument handling.
 *
 * Run with: node --test tests/unit/protocolLink.test.js
 *
 * Teams' launcher page uses `web+msteams:` instead of `msteams:` when a
 * server-side flag is on. The app has to register the scheme and treat the link
 * like its `msteams:` form. The link tests go through `resolveLaunchUrl`, the
 * handler behind `processArgs`, with the real option defaults.
 */

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const {
  PROTOCOL_SCHEMES,
  registerProtocolClients,
  stripWebPrefix,
  resolveLaunchUrl,
} = require("../../app/mainAppWindow/protocolLink");
const options = require("../../app/config/options");
const { applyObjectDefaults } = require("../../app/config/mergeDefaults");
const pkg = require("../../package.json");

const config = {
  msTeamsProtocols: options.msTeamsProtocols.default,
  urlHandling: options.urlHandling.default,
  app: options.app.default,
};

const LAUNCHER_QUERY =
  "launchAgent=join_launcher&type=meet&directDl=true&msLaunch=true&enableMobilePage=true&suppressPrompt=true&fqdn=teams.microsoft.com";

const CONSOLE_METHODS = ["debug", "log", "info", "warn", "error"];
const consoleMocks = [];

test.before(() => {
  for (const method of CONSOLE_METHODS) {
    consoleMocks.push(test.mock.method(console, method, () => {}));
  }
});

// [web+ link, expected URL, description]
const webLinks = [
  [
    `web+msteams:/meet/abc123?p=pass&${LAUNCHER_QUERY}`,
    `${config.app.url}/meet/abc123?p=pass&${LAUNCHER_QUERY}`,
    "v1 short meet link as sent by the launcher",
  ],
  [
    "web+msteams:/l/meetup-join/19:meeting_abc/0",
    `${config.app.url}/l/meetup-join/19:meeting_abc/0`,
    "v1 meetup-join link",
  ],
  [
    "web+msteams://teams.live.com/meet/abc123?p=pass",
    "https://teams.live.com/meet/abc123?p=pass",
    "v2 short meet link on teams.live.com",
  ],
  [
    "web+msteams://teams.microsoft.com/l/meetup-join/19:meeting_abc/0",
    "https://teams.microsoft.com/l/meetup-join/19:meeting_abc/0",
    "v2 meetup-join link on teams.microsoft.com",
  ],
];

for (const [link, expected, description] of webLinks) {
  test(`resolveLaunchUrl opens a web+msteams ${description}`, () => {
    assert.strictEqual(resolveLaunchUrl([link], config), expected);
  });

  test(`resolveLaunchUrl resolves the web+msteams and msteams forms alike: ${description}`, () => {
    assert.strictEqual(
      resolveLaunchUrl([link], config),
      resolveLaunchUrl([link.replace("web+", "")], config)
    );
  });
}

test("resolveLaunchUrl ignores the case of the web+msteams scheme", () => {
  assert.strictEqual(
    resolveLaunchUrl(["WEB+msteams:/meet/abc123"], config),
    `${config.app.url}/meet/abc123`
  );
});

test("resolveLaunchUrl finds the link among other launch arguments", () => {
  const args = ["/opt/teams-for-linux/teams-for-linux", "--ozone-platform=x11", "web+msteams:/meet/abc123"];
  assert.strictEqual(resolveLaunchUrl(args, config), `${config.app.url}/meet/abc123`);
});

test("resolveLaunchUrl still opens plain msteams v1 and v2 links", () => {
  assert.strictEqual(resolveLaunchUrl(["msteams:/meet/abc123"], config), `${config.app.url}/meet/abc123`);
  assert.strictEqual(
    resolveLaunchUrl(["msteams://teams.microsoft.com/meet/abc123"], config),
    "https://teams.microsoft.com/meet/abc123"
  );
});

test("resolveLaunchUrl still opens an https Teams link as is", () => {
  const link = "https://teams.microsoft.com/meet/abc123?p=pass";
  assert.strictEqual(resolveLaunchUrl([link], config), link);
});

test("resolveLaunchUrl returns null when no argument is a Teams link", () => {
  const args = [
    "/opt/teams-for-linux/teams-for-linux",
    "--ozone-platform=x11",
    "web+other:/meet/abc123",
    "web+msteams:/other/path",
    "https://example.com/meet/abc123",
  ];
  assert.strictEqual(resolveLaunchUrl(args, config), null);
  assert.strictEqual(resolveLaunchUrl([], config), null);
});

test("resolveLaunchUrl opens the first Teams link when there are several", () => {
  const args = ["web+msteams:/meet/first", "msteams:/meet/second"];
  assert.strictEqual(resolveLaunchUrl(args, config), `${config.app.url}/meet/first`);
});

// The launch link carries the meeting or the recipient, and the shared log
// sanitizer only strips the query string, not identifiers in the path.
test("resolveLaunchUrl does not log the launch arguments", () => {
  for (const mock of consoleMocks) {
    mock.mock.resetCalls();
  }
  const secrets = ["9512345678901", "meeting_secret", "someone@example.com"];
  const args = [
    "web+msteams:/meet/9512345678901?p=pass",
    "msteams://teams.live.com/l/meetup-join/19:meeting_secret/0",
    "msteams:/l/chat/0/0?users=someone@example.com",
    "https://teams.microsoft.com/l/meetup-join/19:meeting_secret/0",
  ];
  for (const arg of args) {
    resolveLaunchUrl([arg], config);
  }
  const logged = JSON.stringify(consoleMocks.flatMap((mock) => mock.mock.calls.map((call) => call.arguments)));
  for (const secret of secrets) {
    assert.ok(!logged.includes(secret), `a log call contains ${secret}`);
  }
});

test("processArgs hands launch arguments to resolveLaunchUrl", () => {
  const source = fs.readFileSync(path.join(__dirname, "../../app/mainAppWindow/index.js"), "utf8");
  assert.match(source, /resolveLaunchUrl\(args, config\)/);
});

test("stripWebPrefix turns a web+msteams link into the msteams form", () => {
  assert.strictEqual(stripWebPrefix("web+msteams:/meet/abc123"), "msteams:/meet/abc123");
  assert.strictEqual(
    stripWebPrefix("web+msteams://teams.live.com/meet/abc123"),
    "msteams://teams.live.com/meet/abc123"
  );
});

test("stripWebPrefix leaves other arguments untouched", () => {
  const untouched = [
    "msteams:/meet/abc123",
    "msteams://teams.microsoft.com/meet/abc123",
    "https://teams.microsoft.com/meet/abc123",
    "https://example.com/?next=web+msteams:/meet/abc123",
    "web+other:/meet/abc123",
    "web+msteams",
    "--ozone-platform=x11",
    "",
  ];
  for (const arg of untouched) {
    assert.strictEqual(stripWebPrefix(arg), arg);
  }
});

test("stripWebPrefix passes non-string values through", () => {
  assert.strictEqual(stripWebPrefix(undefined), undefined);
  assert.strictEqual(stripWebPrefix(null), null);
});

test("the packaged protocol schemes match the schemes registered at runtime", () => {
  assert.deepStrictEqual(pkg.build.protocols.schemes, PROTOCOL_SCHEMES);
});

test("both launcher schemes are registered", () => {
  assert.ok(PROTOCOL_SCHEMES.includes("msteams"));
  assert.ok(PROTOCOL_SCHEMES.includes("web+msteams"));
});

// Registers with a stub app and returns the schemes it was made default for.
function registeredSchemes(urlHandling, alreadyDefault = []) {
  const parsed = { urlHandling };
  applyObjectDefaults(parsed, options);
  const registered = [];
  const app = {
    isDefaultProtocolClient: (scheme) => alreadyDefault.includes(scheme),
    setAsDefaultProtocolClient: (scheme, execPath) => registered.push([scheme, execPath]),
  };
  registerProtocolClients(app, parsed, "/path/to/app");
  return registered;
}

test("registerProtocolClients registers every scheme by default", () => {
  const expected = PROTOCOL_SCHEMES.map((scheme) => [scheme, "/path/to/app"]);
  assert.deepStrictEqual(registeredSchemes({}), expected);
});

test("registerProtocolClients skips a scheme the app already handles", () => {
  assert.deepStrictEqual(registeredSchemes({}, ["msteams"]), [["web+msteams", "/path/to/app"]]);
});

test("registerProtocolClients registers nothing when urlHandling.registerProtocols is off", () => {
  assert.deepStrictEqual(registeredSchemes({ registerProtocols: false }), []);
  // `--urlHandling.registerProtocols=false` arrives as a string.
  assert.deepStrictEqual(registeredSchemes({ registerProtocols: "false" }), []);
});

test("startup registers the schemes through registerProtocolClients only", () => {
  const source = fs.readFileSync(path.join(__dirname, "../../app/index.js"), "utf8");
  assert.match(source, /registerProtocolClients\(app, config, process\.execPath\)/);
  assert.doesNotMatch(source, /setAsDefaultProtocolClient/);
});
