const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  setAppTabHosts,
  registerAppTabContents,
  isAppTabContents,
  isAppTabPermissionAllowed,
  registerInAppContents,
  isInAppContents,
} = require("../../app/appTabs/registry");
const { buildInAppHosts } = require("../../app/mainAppWindow/inAppWindowPolicy");
const { isPermissionAllowed } = require("../../app/security/permissions");

const trusted = new Set(["https://teams.cloud.microsoft"]);

beforeEach(() => {
  setAppTabHosts(buildInAppHosts(["outlook.office.com", "contoso.sharepoint.com"]));
});

test("only registered webContents count as app tabs", () => {
  const tab = {};
  registerAppTabContents(tab);
  assert.equal(isAppTabContents(tab), true);
  assert.equal(isAppTabContents({}), false);
  assert.equal(isAppTabContents(null), false);
});

test("app tabs and in-app popups are in-app; only tabs are app tabs", () => {
  const tab = {};
  const popup = {};
  registerAppTabContents(tab);
  registerInAppContents(popup);
  assert.equal(isInAppContents(tab), true);
  assert.equal(isInAppContents(popup), true);
  assert.equal(isAppTabContents(popup), false);
  assert.equal(isInAppContents({}), false);
  assert.equal(isInAppContents(undefined), false);
});

test("a page on a listed host in an app tab gets the app tab permission set", () => {
  for (const permission of ["notifications", "media", "clipboard-sanitized-write", "fullscreen"]) {
    for (const requestingUrl of ["https://outlook.office.com", "https://contoso.sharepoint.com/sites/x"]) {
      assert.equal(
        isPermissionAllowed({ permission, requestingUrl, fromAppTab: true }, trusted),
        true,
        `${permission} ${requestingUrl}`
      );
    }
  }
});

test("app tab permissions stay narrow", () => {
  // Not outside an app tab.
  assert.equal(
    isPermissionAllowed({ permission: "notifications", requestingUrl: "https://outlook.office.com" }, trusted),
    false
  );
  // Not for a page on an unlisted host, including other Microsoft hosts and
  // frames embedded in a listed page.
  for (const requestingUrl of [
    "https://example.com",
    "https://contoso-my.sharepoint.com",
    "https://word-edit.officeapps.live.com",
    "http://outlook.office.com",
  ]) {
    assert.equal(
      isPermissionAllowed({ permission: "media", requestingUrl, fromAppTab: true }, trusted),
      false,
      requestingUrl
    );
  }
  // Not beyond the set: reading the clipboard, screen capture, devices, external apps.
  for (const permission of ["clipboard-read", "display-capture", "hid", "usb", "serial", "openExternal"]) {
    assert.equal(isAppTabPermissionAllowed(permission, "https://outlook.office.com"), false, permission);
  }
  assert.equal(
    isPermissionAllowed(
      { permission: "openExternal", requestingUrl: "https://outlook.office.com", externalURL: "https://example.com", isMainFrame: false, fromAppTab: true },
      trusted
    ),
    false
  );
});

test("nothing is allowed while no hosts are set", () => {
  setAppTabHosts(new Set());
  assert.equal(isAppTabPermissionAllowed("notifications", "https://outlook.office.com"), false);
  setAppTabHosts(undefined);
  assert.equal(isAppTabPermissionAllowed("notifications", "https://outlook.office.com"), false);
});
