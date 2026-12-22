import { test, expect } from '@playwright/test';
import { startApp, findMainTeamsWindow, waitForLoginRedirect, closeAndCleanup } from './helpers/electronApp.js';

// ADR-032. Runs against the sign-in page, so the call is stood in for by the
// app event the renderer's report ends up as.
for (const how of ['close', 'crash']) test(`the secondary window shares the session and holds its own call until ${how}`, async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-secondary-',
    config: { secondaryWindow: { enabled: true } },
    allowEval: true,
  });

  try {
    const mainPage = findMainTeamsWindow(ctx.electronApp);
    expect(mainPage).toBeTruthy();
    await waitForLoginRedirect(mainPage);

    await ctx.electronApp.evaluate(({ BrowserWindow, app }) => {
      globalThis.__mainId = BrowserWindow.getAllWindows().find((w) => /login\.microsoft/.test(w.webContents.getURL())).id;
      globalThis.__ended = [];
      app.on('teams-call-disconnected', (sender) => globalThis.__ended.push(sender));
    });
    // A meeting link from the main window opens the secondary one. (The menu
    // entry cannot be clicked from here: Electron cannot read a window's menu
    // back on Linux.)
    const opened = ctx.electronApp.waitForEvent('window');
    const mainUrl = mainPage.url();
    await mainPage.evaluate(() => {
      globalThis.open('https://teams.microsoft.com/l/meetup-join/19%3ameeting_e2e%40thread.v2/0');
    });
    const secondaryPage = await opened;
    await secondaryPage.waitForLoadState('domcontentloaded');
    expect(mainPage.url()).toBe(mainUrl);

    const state = await ctx.electronApp.evaluate(({ BrowserWindow, app }, how) => {
      const main = BrowserWindow.fromId(globalThis.__mainId);
      const secondary = BrowserWindow.getAllWindows().find((w) => w !== main && w.isVisible());
      globalThis.__secondary = secondary.webContents;
      const sameSession = secondary.webContents.session === main.webContents.session;
      app.emit('teams-call-connected', secondary.webContents);
      if (how === 'crash') secondary.webContents.forcefullyCrashRenderer();
      else secondary.close();
      return { sameSession };
    }, how);
    expect(state.sameSession).toBe(true);

    await expect
      .poll(() =>
        ctx.electronApp.evaluate(({ BrowserWindow }) => ({
          mainAlive: !BrowserWindow.fromId(globalThis.__mainId)?.isDestroyed(),
          callEnded: globalThis.__ended.length === 1 && globalThis.__ended[0] === globalThis.__secondary,
        }))
      )
      .toEqual({ mainAlive: true, callEnded: true });
  } finally {
    await closeAndCleanup(ctx);
  }
});
