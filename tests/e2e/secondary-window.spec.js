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

test('a link opened from the secondary window waits for its call to end', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-secondary-link-',
    config: { secondaryWindow: { enabled: true } },
    allowEval: true,
  });

  try {
    const mainPage = findMainTeamsWindow(ctx.electronApp);
    await waitForLoginRedirect(mainPage);
    const opened = ctx.electronApp.waitForEvent('window');
    await mainPage.evaluate(() => {
      globalThis.open('https://teams.microsoft.com/l/meetup-join/19%3ameeting_e2e%40thread.v2/0');
    });
    const secondaryPage = await opened;
    await waitForLoginRedirect(secondaryPage);

    const windowId = await (await ctx.electronApp.browserWindow(secondaryPage)).evaluate((w) => w.id);
    const emit = (event) => ctx.electronApp.evaluate(({ BrowserWindow, app }, { event, windowId }) => {
      app.emit(event, BrowserWindow.fromId(windowId).webContents);
    }, { event, windowId });
    await ctx.electronApp.evaluate(({ BrowserWindow }, windowId) => {
      globalThis.__loads = 0;
      BrowserWindow.fromId(windowId).webContents.on('did-start-navigation', (details) => {
        if (details.isMainFrame && !details.isSameDocument) globalThis.__loads += 1;
      });
    }, windowId);
    const loads = () => ctx.electronApp.evaluate(() => globalThis.__loads);

    await emit('teams-call-connected');
    await secondaryPage.evaluate(() => {
      globalThis.open('https://teams.microsoft.com/l/chat/0/0?users=someone@example.com');
    });
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(await loads()).toBe(0);

    await emit('teams-call-disconnected');
    await expect.poll(loads, { timeout: 15000 }).toBeGreaterThan(0);
  } finally {
    await closeAndCleanup(ctx);
  }
});

test('the screen picker opens in the window that shares', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-secondary-share-',
    config: { secondaryWindow: { enabled: true } },
    allowEval: true,
  });

  try {
    const mainPage = findMainTeamsWindow(ctx.electronApp);
    await waitForLoginRedirect(mainPage);
    const opened = ctx.electronApp.waitForEvent('window');
    await mainPage.evaluate(() => {
      globalThis.open('https://teams.microsoft.com/l/meetup-join/19%3ameeting_e2e%40thread.v2/0');
    });
    const secondaryPage = await opened;
    await waitForLoginRedirect(secondaryPage);

    // Whether each window shows the picker, after `page` asked to share.
    const pickersAfterShare = async (page) => {
      const asking = await ctx.electronApp.browserWindow(page);
      await asking.evaluate((w) => {
        w.webContents.executeJavaScript('navigator.mediaDevices.getDisplayMedia({ video: true }).catch(() => {}); 0', true);
      });
      const shown = async (p) => (await ctx.electronApp.browserWindow(p)).evaluate((w) =>
        w.contentView.children.some((view) => view.webContents?.getURL().endsWith('/screenSharing/index.html')));
      const both = async () => ({ main: await shown(mainPage), secondary: await shown(secondaryPage) });
      await expect.poll(async () => Object.values(await both()).includes(true)).toBe(true);
      const result = await both();
      // Cancel through the picker's own page: main refuses a made-up sender.
      await (await ctx.electronApp.browserWindow(result.main ? mainPage : secondaryPage)).evaluate((w) => {
        const picker = w.contentView.children.find((view) => view.webContents?.getURL().endsWith('/screenSharing/index.html'));
        picker.webContents.executeJavaScript('globalThis.api.closeView(); 0').catch(() => {});
      });
      await expect.poll(async () => Object.values(await both()).includes(true)).toBe(false);
      return result;
    };

    expect(await pickersAfterShare(secondaryPage)).toEqual({ main: false, secondary: true });
    expect(await pickersAfterShare(mainPage)).toEqual({ main: true, secondary: false });
  } finally {
    await closeAndCleanup(ctx);
  }
});
