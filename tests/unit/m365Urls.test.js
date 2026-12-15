const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isM365AppUrl } = require("../../app/appTabs/m365Urls");

test("Microsoft 365 app launcher URLs open in-app", () => {
  for (const url of [
    "https://outlook.office.com/mail/",
    "https://outlook.office365.com/calendar/",
    "https://m365.cloud.microsoft/launch/word",
    "https://www.office.com/launch/excel",
    "https://contoso-my.sharepoint.com/personal/x/_layouts/15/onedrive.aspx",
    "https://to-do.office.com/tasks/",
    "https://planner.cloud.microsoft/",
    "https://loop.cloud.microsoft/",
    "https://www.onenote.com/notebooks",
    "https://account.activedirectory.windowsazure.com/applications/signin/x",
    "https://launcher.myapps.microsoft.com/api/signin/x",
    "https://contoso.officeapps.live.com/x/_layouts/xlviewerinternal.aspx",
  ]) {
    assert.equal(isM365AppUrl(url), true, url);
  }
});

test("Teams, sign-in, look-alike and non-https URLs are not treated as M365 apps", () => {
  for (const url of [
    "https://teams.cloud.microsoft/v2/",
    "https://teams.microsoft.com/l/chat/0/0",
    "https://login.microsoftonline.com/common/oauth2/authorize",
    "https://login.live.com/oauth20_authorize.srf",
    "https://evil-office.com/",
    "https://office.com.evil.example/",
    "http://outlook.office.com/",
    "https://example.com/",
    "not a url",
    "",
  ]) {
    assert.equal(isM365AppUrl(url), false, url);
  }
});

const { launchKeyOf } = require("../../app/appTabs/m365Urls");

test("the same link opened twice reuses its tab; different files do not", () => {
  assert.equal(
    launchKeyOf("https://outlook.office.com/mail/?auth=2"),
    launchKeyOf("https://Outlook.Office.com/mail?auth=2#inbox")
  );
  assert.notEqual(
    launchKeyOf("https://m365.cloud.microsoft/launch/word"),
    launchKeyOf("https://m365.cloud.microsoft/launch/excel")
  );
  assert.notEqual(
    launchKeyOf("https://contoso-my.sharepoint.com/personal/x/_layouts/15/onedrive.aspx?id=/a.docx"),
    launchKeyOf("https://contoso-my.sharepoint.com/personal/x/_layouts/15/onedrive.aspx?id=/b.docx")
  );
  assert.equal(launchKeyOf("not a url"), null);
});
