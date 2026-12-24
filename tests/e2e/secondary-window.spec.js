import { test, expect } from '@playwright/test';
import { startApp, findMainTeamsWindow, waitForLoginRedirect, closeAndCleanup } from './helpers/electronApp.js';

// Runs `body` with the secondary window open, as a meeting link from the main
// window opens it, and both windows on the sign-in page.
async function withSecondaryWindow(prefix, body) {
  const ctx = await startApp({ prefix, config: { secondaryWindow: { enabled: true } }, allowEval: true });
  try {
    const mainPage = findMainTeamsWindow(ctx.electronApp);
    await waitForLoginRedirect(mainPage);
    const secondaryPage = await openMeetingLink(ctx.electronApp, mainPage);
    await waitForLoginRedirect(secondaryPage);
    await body({ electronApp: ctx.electronApp, mainPage, secondaryPage });
  } finally {
    await closeAndCleanup(ctx);
  }
}

async function openMeetingLink(electronApp, mainPage) {
  const opened = electronApp.waitForEvent('window');
  await mainPage.evaluate(() => {
    globalThis.open('https://teams.microsoft.com/l/meetup-join/19%3ameeting_e2e%40thread.v2/0');
  });
  return opened;
}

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
    const mainUrl = mainPage.url();
    const secondaryPage = await openMeetingLink(ctx.electronApp, mainPage);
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

test('a link opened from the secondary window waits for its call to end', () => withSecondaryWindow('teams-e2e-secondary-link-', async ({ electronApp, secondaryPage }) => {
  const windowId = await (await electronApp.browserWindow(secondaryPage)).evaluate((w) => w.id);
  const emit = (event) => electronApp.evaluate(({ BrowserWindow, app }, { event, windowId }) => {
    app.emit(event, BrowserWindow.fromId(windowId).webContents);
  }, { event, windowId });
  await electronApp.evaluate(({ BrowserWindow }, windowId) => {
    globalThis.__loads = 0;
    BrowserWindow.fromId(windowId).webContents.on('did-start-navigation', (details) => {
      if (details.isMainFrame && !details.isSameDocument) globalThis.__loads += 1;
    });
  }, windowId);
  const loads = () => electronApp.evaluate(() => globalThis.__loads);

  await emit('teams-call-connected');
  await secondaryPage.evaluate(() => {
    globalThis.open('https://teams.microsoft.com/l/chat/0/0?users=someone@example.com');
  });
  await new Promise((resolve) => setTimeout(resolve, 3000));
  expect(await loads()).toBe(0);

  await emit('teams-call-disconnected');
  await expect.poll(loads, { timeout: 15000 }).toBeGreaterThan(0);
}));

test('the screen picker opens in the window that shares', () => withSecondaryWindow('teams-e2e-secondary-share-', async ({ electronApp, mainPage, secondaryPage }) => {
  // Whether each window shows the picker, after `page` asked to share.
  const pickersAfterShare = async (page) => {
    const asking = await electronApp.browserWindow(page);
    await asking.evaluate((w) => {
      w.webContents.executeJavaScript('navigator.mediaDevices.getDisplayMedia({ video: true }).catch(() => {}); 0', true);
    });
    const shown = async (p) => (await electronApp.browserWindow(p)).evaluate((w) =>
      w.contentView.children.some((view) => view.webContents?.getURL().endsWith('/screenSharing/index.html')));
    const both = async () => ({ main: await shown(mainPage), secondary: await shown(secondaryPage) });
    await expect.poll(async () => Object.values(await both()).includes(true)).toBe(true);
    const result = await both();
    // Cancel through the picker's own page: main refuses a made-up sender.
    await (await electronApp.browserWindow(result.main ? mainPage : secondaryPage)).evaluate((w) => {
      const picker = w.contentView.children.find((view) => view.webContents?.getURL().endsWith('/screenSharing/index.html'));
      picker.webContents.executeJavaScript('globalThis.api.closeView(); 0').catch(() => {});
    });
    await expect.poll(async () => Object.values(await both()).includes(true)).toBe(false);
    return result;
  };

  expect(await pickersAfterShare(secondaryPage)).toEqual({ main: false, secondary: true });
  expect(await pickersAfterShare(mainPage)).toEqual({ main: true, secondary: false });
}));

test('openOnCall opens the window once per call', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-secondary-oncall-',
    config: { secondaryWindow: { enabled: true, openOnCall: true } },
    allowEval: true,
  });
  try {
    const mainPage = findMainTeamsWindow(ctx.electronApp);
    await waitForLoginRedirect(mainPage);
    const main = await ctx.electronApp.browserWindow(mainPage);
    const mainId = await main.evaluate((w) => w.id);
    const emit = (event) => ctx.electronApp.evaluate(({ BrowserWindow, app }, { event, mainId }) => {
      app.emit(event, BrowserWindow.fromId(mainId).webContents);
    }, { event, mainId });
    const others = () => ctx.electronApp.evaluate(({ BrowserWindow }, mainId) =>
      BrowserWindow.getAllWindows().filter((w) => w.id !== mainId && w.isVisible()).length, mainId);
    const before = await others();

    await emit('teams-call-connected');
    await expect.poll(others).toBe(before + 1);
    await ctx.electronApp.evaluate(({ BrowserWindow }, mainId) => {
      BrowserWindow.getAllWindows().find((w) => w.id !== mainId && w.isVisible()).close();
    }, mainId);
    await expect.poll(others).toBe(before);

    // Teams can report the same call as connected more than once.
    await emit('teams-call-connected');
    await new Promise((resolve) => setTimeout(resolve, 2000));
    expect(await others()).toBe(before);

    await emit('teams-call-disconnected');
    await emit('teams-call-connected');
    await expect.poll(others).toBe(before + 1);
  } finally {
    await closeAndCleanup(ctx);
  }
});

// As the window's page reports it. The sign-in page the tests run on may not, so
// the frame names Teams.
const startShare = (electronApp, windowId) => electronApp.evaluate(({ ipcMain, BrowserWindow }, windowId) => {
  const senderFrame = { url: 'https://teams.cloud.microsoft/' };
  ipcMain.emit('screen-sharing-started', { sender: BrowserWindow.fromId(windowId).webContents, senderFrame }, null);
}, windowId);

const sharePreviews = (electronApp) => electronApp.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().endsWith('/previewWindow.html')).length);

// Closing, crashing and refreshing all drop the page before it can report that
// its call and its share ended.
for (const how of ['close', 'crash', 'refresh']) test(`${how} ends what the secondary window had on, and nothing of the main one`, () => withSecondaryWindow(`teams-e2e-secondary-lost-${how}-`, async ({ electronApp, mainPage, secondaryPage }) => {
  const idOf = async (page) => (await electronApp.browserWindow(page)).evaluate((w) => w.id);
  const mainId = await idOf(mainPage);
  const secondaryId = await idOf(secondaryPage);
  await electronApp.evaluate(({ BrowserWindow, app }, { mainId, secondaryId }) => {
    globalThis.__contents = { main: BrowserWindow.fromId(mainId).webContents, secondary: BrowserWindow.fromId(secondaryId).webContents };
    globalThis.__ended = [];
    app.on('teams-call-disconnected', (sender) => {
      globalThis.__ended.push(Object.keys(globalThis.__contents).find((name) => globalThis.__contents[name] === sender));
    });
  }, { mainId, secondaryId });
  const previews = () => sharePreviews(electronApp);
  const lose = () => electronApp.evaluate(({ BrowserWindow }, { how, secondaryId }) => {
    const secondary = BrowserWindow.fromId(secondaryId);
    if (how === 'crash') secondary.webContents.forcefullyCrashRenderer();
    else if (how === 'refresh') secondary.webContents.reload();
    else secondary.close();
  }, { how, secondaryId });
  const ended = () => electronApp.evaluate(() => globalThis.__ended);

  await electronApp.evaluate(({ app }) => {
    app.emit('teams-call-connected', globalThis.__contents.main);
    app.emit('teams-call-connected', globalThis.__contents.secondary);
  });
  await startShare(electronApp, secondaryId);
  await expect.poll(previews).toBe(1);
  await lose();
  await expect.poll(ended).toEqual(['secondary']);
  await expect.poll(previews).toBe(0);
}));

test('refreshing the secondary window leaves a share of the main one alone', () => withSecondaryWindow('teams-e2e-secondary-main-share-', async ({ electronApp, mainPage, secondaryPage }) => {
  const main = await electronApp.browserWindow(mainPage);
  const secondary = await electronApp.browserWindow(secondaryPage);
  const previews = () => sharePreviews(electronApp);
  const mainId = await main.evaluate((w) => w.id);
  await startShare(electronApp, mainId);
  await expect.poll(previews).toBe(1);
  await secondary.evaluate((w) => new Promise((resolve) => {
    w.webContents.once('did-navigate', resolve);
    w.webContents.reload();
  }));
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(await previews()).toBe(1);
}));

test('with both windows sharing, the preview closes only with the share it shows', () => withSecondaryWindow('teams-e2e-secondary-two-shares-', async ({ electronApp, mainPage, secondaryPage }) => {
  const idOf = async (page) => (await electronApp.browserWindow(page)).evaluate((w) => w.id);
  const mainId = await idOf(mainPage);
  const secondaryId = await idOf(secondaryPage);
  const stopShare = (windowId) => electronApp.evaluate(({ ipcMain, BrowserWindow }, windowId) => {
    const senderFrame = { url: 'https://teams.cloud.microsoft/' };
    ipcMain.emit('screen-sharing-stopped', { sender: BrowserWindow.fromId(windowId).webContents, senderFrame });
  }, windowId);
  const previews = () => sharePreviews(electronApp);

  // The preview shows the latest share, the secondary window's.
  await startShare(electronApp, mainId);
  await startShare(electronApp, secondaryId);
  await expect.poll(previews).toBe(1);
  await stopShare(mainId);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(await previews()).toBe(1);

  await startShare(electronApp, mainId);
  await stopShare(mainId);
  await expect.poll(previews).toBe(0);
}));
