const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  registerAppTabContents,
  isAppTabContents,
  isAppTabPermissionAllowed,
} = require("../../app/appTabs/registry");
const { isPermissionAllowed } = require("../../app/security/permissions");

const trusted = new Set(["https://teams.cloud.microsoft"]);

test("only registered webContents count as app tabs", () => {
  const tab = {};
  registerAppTabContents(tab);
  assert.equal(isAppTabContents(tab), true);
  assert.equal(isAppTabContents({}), false);
  assert.equal(isAppTabContents(null), false);
});

test("an app tab's Microsoft 365 page gets the app tab permission set", () => {
  for (const permission of ["notifications", "media", "clipboard-read", "clipboard-sanitized-write", "fullscreen"]) {
    assert.equal(
      isPermissionAllowed({ permission, requestingUrl: "https://outlook.office.com", fromAppTab: true }, trusted),
      true,
      permission
    );
  }
});

test("app tab permissions stay narrow", () => {
  // Not outside an app tab.
  assert.equal(
    isPermissionAllowed({ permission: "notifications", requestingUrl: "https://outlook.office.com" }, trusted),
    false
  );
  // Not for a non-Microsoft page that loaded inside an app tab.
  assert.equal(
    isPermissionAllowed({ permission: "media", requestingUrl: "https://example.com", fromAppTab: true }, trusted),
    false
  );
  // Not beyond the set: screen capture, devices, external apps.
  for (const permission of ["display-capture", "hid", "usb", "serial", "openExternal"]) {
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
