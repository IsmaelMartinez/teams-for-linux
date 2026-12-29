const { test } = require("node:test");
const assert = require("node:assert/strict");
const { launchKeyOf } = require("../../app/appTabs/launchKey");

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
