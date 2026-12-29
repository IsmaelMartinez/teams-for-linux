import path from 'node:path';
import { test, expect } from '@playwright/test';
import { startApp, findMainTeamsWindow, waitForLoginRedirect, closeAndCleanup } from './helpers/electronApp.js';

const POPOUT_MODULE = path.resolve('app/mainAppWindow/meetingPopout.js');

// Runs against the sign-in page, so the pop-out and the call are stood in for.
for (const from of ['main', 'secondary']) test(`a link in a pop-out of the ${from} window brings that window forward`, async () => {
  const ctx = await startApp({
    prefix: `teams-e2e-popout-${from}-`,
    config: { media: { meetingPopout: { sharedContent: true } }, secondaryWindow: { enabled: from === 'secondary' } },
    allowEval: true,
  });
  const { electronApp } = ctx;
  const open = async (page, ...args) => {
    const opened = electronApp.waitForEvent('window');
    await page.evaluate((args) => { globalThis.open(...args); }, args);
    return opened;
  };

  try {
    let callPage = findMainTeamsWindow(electronApp);
    await waitForLoginRedirect(callPage);
    if (from === 'secondary') {
      callPage = await open(callPage, 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_e2e%40thread.v2/0');
      await waitForLoginRedirect(callPage);
    }
    const prefix = await electronApp.evaluate(
      (_electron, file) => process.mainModule.require(file).MEETING_POPOUT_FRAME_PREFIX,
      POPOUT_MODULE
    );
    const popout = await open(callPage, 'about:blank', `${prefix}e2e`);

    const window = await electronApp.browserWindow(callPage);
    await window.evaluate((w) => {
      process.mainModule.require('electron').app.emit('teams-call-connected', w.webContents);
      w.hide();
    });
    const url = callPage.url();
    await popout.evaluate(() => { globalThis.open('https://teams.microsoft.com/l/chat/0/0?users=someone@example.com'); });

    await expect.poll(() => window.evaluate((w) => w.isVisible())).toBe(true);
    expect(callPage.url()).toBe(url);
  } finally {
    await closeAndCleanup(ctx);
  }
});
