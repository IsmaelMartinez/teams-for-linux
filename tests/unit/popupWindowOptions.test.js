"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  POPUP_WEB_PREFERENCES,
  buildSecureOpenLinkResponse,
} = require("../../app/mainAppWindow/popupWindowOptions");

describe("buildSecureOpenLinkResponse", () => {
  it("denies popup when action is not 1", () => {
    const parent = { id: "main-window" };
    assert.deepStrictEqual(buildSecureOpenLinkResponse(0, parent), {
      action: "deny",
    });
    assert.deepStrictEqual(buildSecureOpenLinkResponse(2, parent), {
      action: "deny",
    });
  });

  it("allows popup with sandbox: false matching opener and secure isolation defaults", () => {
    const parent = { id: "main-window" };
    const response = buildSecureOpenLinkResponse(1, parent);

    assert.equal(response.action, "allow");
    assert.deepStrictEqual(response.overrideBrowserWindowOptions, {
      modal: true,
      useContentSize: true,
      parent,
      webPreferences: {
        sandbox: false,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
  });

  it("returns a fresh webPreferences object on each call", () => {
    const first = buildSecureOpenLinkResponse(1, {});
    const second = buildSecureOpenLinkResponse(1, {});

    assert.notStrictEqual(
      first.overrideBrowserWindowOptions.webPreferences,
      second.overrideBrowserWindowOptions.webPreferences
    );
    assert.notStrictEqual(
      first.overrideBrowserWindowOptions.webPreferences,
      POPUP_WEB_PREFERENCES
    );
  });
});
