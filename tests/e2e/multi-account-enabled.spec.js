import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  startApp,
  findMainTeamsWindow,
  waitForLoginRedirect,
  getRegisteredHandlers,
  getEventHandlerCounts,
  getContentViewChildBounds,
  invokeHandler,
  APP_PAGE_URL,
  TEAMS_PAGE_URL,
  closeAndCleanup,
  launchSecondInstance,
  PROFILE_IPC_CHANNELS,
  SWITCHER_EVENT_CHANNELS,
  SWITCHER_HANDLE_CHANNELS,
  SWITCHER_PILL_SIZE,
} from './helpers/electronApp.js';

// Phase 1c.1 regression test for the flag-on path: with no profiles yet
// configured, the app must reach Microsoft login the same way it does
// with the flag off. This catches the case where ProfileViewManager
// initialization or the bootstrap check breaks the startup sequence.
test('multi-account enabled, no profiles yet = same redirect to Microsoft login', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-enabled-',
    config: { multiAccount: { enabled: true } },
    // Need `electronApp.evaluate` to introspect ipcMain._invokeHandlers
    // and to call the profile-list handler directly.
    allowEval: true,
  });

  try {
    expect(ctx.electronApp.windows().length).toBeGreaterThan(0);

    const mainWindow = findMainTeamsWindow(ctx.electronApp);
    expect(mainWindow).toBeTruthy();
    await waitForLoginRedirect(mainWindow);

    // With the flag on, all six profile-* handlers should be registered.
    const registered = await getRegisteredHandlers(
      ctx.electronApp,
      PROFILE_IPC_CHANNELS
    );
    expect(registered).not.toHaveProperty('error');
    for (const channel of PROFILE_IPC_CHANNELS) {
      expect(
        registered[channel],
        `expected ${channel} handler to be present when multiAccount.enabled is true`
      ).toBe(true);
    }

    // With no prior cookies on persist:teams-4-linux, the bootstrap
    // heuristic should skip — `app.profiles` stays empty.
    const profiles = await invokeHandler(ctx.electronApp, 'profile-list');
    expect(profiles).toHaveProperty('result');
    expect(profiles.result).toEqual([]);

    // Phase 1c.2: the switcher pill is created when the flag is on. Its
    // open-add / open-manage listeners and the set-expanded invoke handler
    // should all be registered.
    const eventCounts = await getEventHandlerCounts(
      ctx.electronApp,
      SWITCHER_EVENT_CHANNELS
    );
    for (const channel of SWITCHER_EVENT_CHANNELS) {
      expect(
        eventCounts[channel],
        `expected ${channel} listener to be present when multiAccount.enabled is true`
      ).toBeGreaterThan(0);
    }
    const switcherHandlers = await getRegisteredHandlers(
      ctx.electronApp,
      SWITCHER_HANDLE_CHANNELS
    );
    for (const channel of SWITCHER_HANDLE_CHANNELS) {
      expect(switcherHandlers[channel], `expected ${channel} handler`).toBe(
        true
      );
    }

    // With no profiles yet, the only contentView child is the switcher pill,
    // a small square flush to the window's bottom-left corner, and it actually
    // loaded the switcher renderer.
    const view = await getContentViewChildBounds(ctx.electronApp);
    expect(view).not.toHaveProperty('error');
    expect(view.count).toBe(1);
    const pill = view.bounds[0];
    expect(pill.x).toBe(0);
    expect(pill.width).toBe(SWITCHER_PILL_SIZE);
    expect(pill.height).toBe(SWITCHER_PILL_SIZE);
    expect(pill.y).toBe(view.contentHeight - SWITCHER_PILL_SIZE);
    expect(view.urls[0]).toMatch(/profileSwitcher\/switcher\.html$/);
  } finally {
    await closeAndCleanup(ctx);
  }
});

// Phase 1c.2 shortcuts: pinning is capped at 5 (the Ctrl+Alt+1…5 slots) and
// pinned profiles get menu accelerators in Profiles → Switch to, slotted by
// list order. Unpinned profiles get no accelerator.
test('pinning caps at 5 and maps Ctrl+Alt accelerators onto pinned profiles', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-pin-',
    config: { multiAccount: { enabled: true } },
    allowEval: true,
  });

  try {
    const mainWindow = findMainTeamsWindow(ctx.electronApp);
    expect(mainWindow).toBeTruthy();
    await waitForLoginRedirect(mainWindow);

    // Create six profiles; pin the first five.
    const ids = [];
    for (let i = 1; i <= 6; i++) {
      const added = await invokeHandler(ctx.electronApp, 'profile-add', [
        { name: `Profile ${i}` },
      ]);
      expect(added).toHaveProperty('result');
      ids.push(added.result.id);
    }
    for (let i = 0; i < 5; i++) {
      const pinned = await invokeHandler(ctx.electronApp, 'profile-update', [
        ids[i],
        { pinned: true },
      ]);
      expect(pinned).toHaveProperty('result');
      expect(pinned.result.pinned).toBe(true);
    }

    // The sixth pin must be rejected by the main-side cap. (The accelerator
    // slot mapping itself is covered by tests/unit/profilesMenu.test.js —
    // the menu here is set per-window via window.setMenu, which
    // Menu.getApplicationMenu cannot introspect on Linux.)
    const sixth = await ctx.electronApp.evaluate(
      ({ ipcMain }, { id, senderUrl }) => {
        const handler = ipcMain._invokeHandlers?.get?.('profile-update');
        if (!handler) return { error: 'profile-update handler missing' };
        return Promise.resolve(
          handler({ senderFrame: { url: senderUrl } }, id, { pinned: true })
        )
          .then((result) => ({ result }))
          .catch((error) => ({ rejected: error.message }));
      },
      { id: ids[5], senderUrl: APP_PAGE_URL }
    );
    expect(sixth).toHaveProperty('rejected');
    expect(sixth.rejected).toMatch(/at most 5/i);

    // Unpinning one frees a slot — pinning the sixth then succeeds.
    const unpin = await invokeHandler(ctx.electronApp, 'profile-update', [
      ids[0],
      { pinned: false },
    ]);
    expect(unpin.result.pinned).toBe(false);
    const repin = await invokeHandler(ctx.electronApp, 'profile-update', [
      ids[5],
      { pinned: true },
    ]);
    expect(repin.result.pinned).toBe(true);
  } finally {
    await closeAndCleanup(ctx);
  }
});

// Two profiles through the real ProfilesManager → ProfileViewManager event
// path, switched to the second (mirrors the Add dialog, which adds then
// switches). Leaves the window as [A (hidden), B (active), pill].
async function startWithTwoProfiles(prefix, extraConfig = {}) {
  const ctx = await startApp({
    prefix,
    config: { multiAccount: { enabled: true }, ...extraConfig },
    allowEval: true,
  });
  // Callers enter their try/finally only after this returns, so a setup
  // failure must clean up here or the app and its temp dir leak.
  try {
    const mainWindow = findMainTeamsWindow(ctx.electronApp);
    expect(mainWindow).toBeTruthy();
    await waitForLoginRedirect(mainWindow);
    const a = await invokeHandler(ctx.electronApp, 'profile-add', [
      { name: 'Profile A' },
    ]);
    const b = await invokeHandler(ctx.electronApp, 'profile-add', [
      { name: 'Profile B' },
    ]);
    expect(a).toHaveProperty('result');
    expect(b).toHaveProperty('result');
    const switched = await invokeHandler(ctx.electronApp, 'profile-switch', [
      b.result.id,
    ]);
    expect(switched).toHaveProperty('result');
    return { ctx, a, b };
  } catch (error) {
    await closeAndCleanup(ctx);
    throw error;
  }
}

// Phase 1c.2: switching to a profile view must fill the content area and keep
// the switcher pill topmost (the #raiseChrome re-assert after addChildView).
test('switching to a profile view fills the window and keeps the pill topmost', async () => {
  const { ctx } = await startWithTwoProfiles('teams-e2e-switch-');

  try {
    const view = await getContentViewChildBounds(ctx.electronApp);
    expect(view).not.toHaveProperty('error');
    // Both profile views stay attached (#3057) with the pill on top; only
    // the active one, raised just below the pill, is visible.
    expect(view.count).toBe(3);
    expect(view.visible).toEqual([false, true, true]);

    // The pill is the LAST (topmost) child, still in the bottom-left corner.
    const pill = view.bounds[view.count - 1];
    expect(pill.x).toBe(0);
    expect(pill.width).toBe(SWITCHER_PILL_SIZE);
    expect(pill.height).toBe(SWITCHER_PILL_SIZE);
    expect(pill.y).toBe(view.contentHeight - SWITCHER_PILL_SIZE);
    expect(view.urls[view.count - 1]).toMatch(
      /profileSwitcher\/switcher\.html$/
    );

    // The active profile view fills the whole content area (no inset).
    const profileView = view.bounds[view.count - 2];
    expect(profileView.x).toBe(0);
    expect(profileView.y).toBe(0);
    expect(profileView.width).toBe(view.contentWidth);
    expect(profileView.height).toBe(view.contentHeight);
  } finally {
    await closeAndCleanup(ctx);
  }
});

// Phase 2: unread in a background profile reaches the switcher pill through
// the real pipeline — set-badge-count from that profile's view → aggregator →
// ProfileViewManager → profile-switcher-unread → pill DOM.
function setBackgroundBadge(electronApp, count) {
  return electronApp.evaluate(async ({ BrowserWindow, ipcMain }, { count, senderUrl }) => {
    const win = BrowserWindow.getAllWindows().find(
      (w) => w.contentView.children.length === 3
    );
    const background = win?.contentView.children.find((c) => !c.getVisible());
    const handler = ipcMain._invokeHandlers?.get?.('set-badge-count');
    if (!background || !handler) return { error: 'missing view or handler' };
    await handler({ sender: background.webContents, senderFrame: { url: senderUrl } }, count);
    return { ok: true };
  }, { count, senderUrl: TEAMS_PAGE_URL });
}

function readPill(electronApp) {
  return electronApp.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find(
      (w) => w.contentView.children.length === 3
    );
    const pill = win.contentView.children.at(-1);
    return pill.webContents.executeJavaScript(`(() => {
      renderList();
      return {
        dotHidden: document.getElementById('pill-unread').hidden,
        signinDotHidden: document.getElementById('pill-signin').hidden,
        badges: [...document.querySelectorAll('.profile-row')].map((row) => ({
          name: row.querySelector('.name').textContent,
          badge: row.querySelector('.unread-badge')?.textContent ?? null,
        })),
        signinBadges: [...document.querySelectorAll('.profile-row')].map((row) => ({
          name: row.querySelector('.name').textContent,
          signin: row.querySelector('.signin-badge')?.textContent ?? null,
        })),
      };
    })()`);
  });
}

test('unread in a background profile lights the pill dot and its row badge', async () => {
  const { ctx, a } = await startWithTwoProfiles('teams-e2e-unread-');

  try {
    expect(await setBackgroundBadge(ctx.electronApp, 3)).toEqual({ ok: true });
    await expect
      .poll(async () => (await readPill(ctx.electronApp)).dotHidden)
      .toBe(false);
    const lit = await readPill(ctx.electronApp);
    expect(lit.badges).toEqual([
      { name: a.result.name, badge: '3' },
      { name: 'Profile B', badge: null },
    ]);

    // Open the dropdown, focus a row, then let an unread push rebuild the
    // list: keyboard focus must stay on that profile's row.
    const inPill = (expr) =>
      ctx.electronApp.evaluate(async ({ BrowserWindow }, expr) => {
        const win = BrowserWindow.getAllWindows().find(
          (w) => w.contentView.children.length === 3
        );
        return win.contentView.children.at(-1).webContents.executeJavaScript(expr);
      }, expr);
    expect(
      await inPill(`(async () => {
        document.getElementById('pill').click();
        for (let i = 0; i < 100 && document.getElementById('dropdown').hidden; i++) {
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        document.querySelector('li:last-child .profile-row').focus();
        return document.activeElement.querySelector('.name')?.textContent ?? null;
      })()`)
    ).toBe('Profile B');
    expect(await setBackgroundBadge(ctx.electronApp, 7)).toEqual({ ok: true });
    await expect
      .poll(() =>
        inPill(`document.querySelector('li:first-child .unread-badge')?.textContent ?? null`)
      )
      .toBe('7');
    expect(
      await inPill(`document.activeElement.classList.contains('profile-row')
        ? document.activeElement.querySelector('.name').textContent
        : null`)
    ).toBe('Profile B');
    await inPill(`document.getElementById('scrim').click()`);

    // Reading the background profile clears both.
    expect(await setBackgroundBadge(ctx.electronApp, 0)).toEqual({ ok: true });
    await expect
      .poll(async () => (await readPill(ctx.electronApp)).dotHidden)
      .toBe(true);
  } finally {
    await closeAndCleanup(ctx);
  }
});

// Auth recovery follow-up: with auth.reauthRecovery.enabled on, a background
// profile whose view lands on the Microsoft sign-in page is flagged in the
// switcher — dot on the pill, badge on the row. The unauthenticated e2e
// profiles reach the login page for real; the Teams navigation that clears
// the state is synthesised on the view's webContents (a real one needs
// credentials).
function emitAuthNavigation(electronApp, url) {
  return electronApp.evaluate(async ({ BrowserWindow }, { url }) => {
    const win = BrowserWindow.getAllWindows().find(
      (w) => w.contentView.children.length === 3
    );
    const background = win?.contentView.children.find((c) => !c.getVisible());
    if (!background) return { error: 'missing background view' };
    background.webContents.emit('did-navigate', {}, url);
    return { ok: true };
  }, { url });
}

test('a background profile on the sign-in page lights the pill dot and its row badge', async () => {
  const { ctx, a } = await startWithTwoProfiles('teams-e2e-authstate-', {
    auth: { reauthRecovery: { enabled: true } },
  });

  try {
    // Profile A's view is hidden; its first load lands on the login page.
    await expect
      .poll(async () => (await readPill(ctx.electronApp)).signinDotHidden)
      .toBe(false);
    const marked = await readPill(ctx.electronApp);
    expect(marked.signinBadges[0]).toEqual({
      name: a.result.name,
      signin: 'Sign-in needed',
    });

    // A Teams navigation in that profile clears its marker again (the active
    // profile keeps its own; only other profiles drive the dot).
    expect(
      await emitAuthNavigation(ctx.electronApp, TEAMS_PAGE_URL)
    ).toEqual({ ok: true });
    await expect
      .poll(async () => (await readPill(ctx.electronApp)).signinDotHidden)
      .toBe(true);
    const cleared = await readPill(ctx.electronApp);
    expect(cleared.signinBadges[0]).toEqual({
      name: a.result.name,
      signin: null,
    });
  } finally {
    await closeAndCleanup(ctx);
  }
});

// Phase 2: per-profile notification flags are enforced inside each profile's
// own renderer — pulled on load, pushed on update — by the preload's
// Notification override and sound request.
function profileViewIds(electronApp) {
  return electronApp.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find(
      (w) => w.contentView.children.length > 0
    );
    return win.contentView.children
      .map((c) => c.webContents)
      .filter((wc) => wc && !wc.getURL().includes('profileSwitcher'))
      .map((wc) => wc.id);
  });
}

// Creates a notification in the given renderer and reports what the page got
// back and how many sound requests reached main.
function notifyIn(electronApp, webContentsId) {
  return electronApp.evaluate(async ({ webContents }, id) => {
    const wc = webContents.fromId(id);
    const before = globalThis.__soundCalls;
    const page = await wc.executeJavaScript(`(() => {
      const n = new Notification('Hello', { body: 'from e2e' });
      return {
        kind: Object.prototype.toString.call(n),
        silent: n.silent === true,
        // Teams drives every notification's lifecycle; an object without
        // these breaks its notifier for the rest of the session.
        lifecycle: typeof n.close === 'function' && typeof n.addEventListener === 'function',
      };
    })()`);
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { ...page, sounds: globalThis.__soundCalls - before };
  }, webContentsId);
}

test('per-profile notification flags are enforced in that profile renderer', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-notify-',
    config: { multiAccount: { enabled: true } },
    allowEval: true,
  });

  try {
    await waitForLoginRedirect(findMainTeamsWindow(ctx.electronApp));
    // Count sound requests instead of playing them.
    await ctx.electronApp.evaluate(({ ipcMain }) => {
      globalThis.__soundCalls = 0;
      ipcMain.removeHandler('play-notification-sound');
      ipcMain.handle('play-notification-sound', () => {
        globalThis.__soundCalls += 1;
      });
    });

    const a = await invokeHandler(ctx.electronApp, 'profile-add', [
      { name: 'Loud' },
    ]);
    const [viewA] = await profileViewIds(ctx.electronApp);
    await expect
      .poll(async () => (await notifyIn(ctx.electronApp, viewA)).kind, { timeout: 15000 })
      .toBe('[object Notification]');
    expect(await notifyIn(ctx.electronApp, viewA)).toEqual({
      kind: '[object Notification]',
      silent: false,
      lifecycle: true,
      sounds: 1,
    });

    // Push: muting the live profile silences its next toast.
    await invokeHandler(ctx.electronApp, 'profile-update', [
      a.result.id,
      { muted: true },
    ]);
    await expect
      .poll(async () => (await notifyIn(ctx.electronApp, viewA)).silent)
      .toBe(true);
    expect((await notifyIn(ctx.electronApp, viewA)).sounds).toBe(0);

    // Teams may reuse its options object, so the mute must never be written
    // into it — or it would outlive the mute. One call, so a navigation of
    // the page can't hide a regression.
    const callerObject = await ctx.electronApp.evaluate(
      async ({ webContents }, id) =>
        webContents.fromId(id).executeJavaScript(`(() => {
          const opts = { body: 'reused' };
          const n = new Notification('Again', opts);
          return { toastSilent: n.silent === true, written: 'silent' in opts };
        })()`),
      viewA
    );
    expect(callerObject).toEqual({ toastSilent: true, written: false });

    // Pull: a profile created with notifications off never shows a toast.
    await invokeHandler(ctx.electronApp, 'profile-add', [
      { name: 'Quiet', disableNotifications: true },
    ]);
    const viewB = (await profileViewIds(ctx.electronApp)).find((id) => id !== viewA);
    await expect
      .poll(async () => (await notifyIn(ctx.electronApp, viewB)).kind, { timeout: 15000 })
      .toBe('[object Object]');
    const quiet = await notifyIn(ctx.electronApp, viewB);
    expect(quiet.lifecycle).toBe(true);
    expect(quiet.sounds).toBe(0);
  } finally {
    await closeAndCleanup(ctx);
  }
});

// Manage dialog: toggling a flag mid-rename rebuilds the list. The typed name
// must not be lost: removing the focused input blurs it, which commits it.
test('toggling a notification switch mid-rename keeps the typed name', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-draft-',
    config: { multiAccount: { enabled: true } },
    allowEval: true,
  });

  try {
    await waitForLoginRedirect(findMainTeamsWindow(ctx.electronApp));
    await invokeHandler(ctx.electronApp, 'profile-add', [{ name: 'Work' }]);
    const draft = await ctx.electronApp.evaluate(async ({ BrowserWindow }) => {
      const main = BrowserWindow.getAllWindows().find((w) => w.contentView.children.length > 0);
      const pill = main.contentView.children
        .map((c) => c.webContents)
        .find((wc) => wc.getURL().includes('profileSwitcher'));
      const before = new Set(BrowserWindow.getAllWindows().map((w) => w.id));
      await pill.executeJavaScript('globalThis.profileSwitcherApi.openManageDialog()');
      let dialog;
      for (let i = 0; i < 100 && !dialog; i++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        dialog = BrowserWindow.getAllWindows().find((w) => !before.has(w.id));
      }
      if (!dialog) return { error: 'no dialog' };
      const page = (js) => dialog.webContents.executeJavaScript(js);
      for (let i = 0; i < 100; i++) {
        if (await page(`!!document.querySelector('.profile-name')`)) break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      await page(`(() => {
        document.querySelector('.profile-name').click();
        const input = document.querySelector('.profile-name-input');
        input.value = 'Work (renamed)';
        input.dispatchEvent(new Event('input'));
        document.querySelector('.profile-flag input').click();
      })()`);
      // Wait for the update's state push to rebuild the list.
      for (let i = 0; i < 100; i++) {
        if (await page(`!document.querySelector('.profile-flag input').checked`)) break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
      return page(`document.querySelector('.profile-name-input')?.value ??
        document.querySelector('.profile-name')?.textContent ?? null`);
    });
    expect(draft).toBe('Work (renamed)');
  } finally {
    await closeAndCleanup(ctx);
  }
});

// Phase 2: a click on a toast brings forward the profile that raised it. The
// OS toast itself can't be clicked from a test, so this drives the two halves
// of the `web` path: a reported click switches to the raising profile, and a
// synthetic click dispatched by page script is ignored.
test('a notification click switches to the profile that raised it', async () => {
  const { ctx, a } = await startWithTwoProfiles('teams-e2e-toast-click-');

  try {
    const activeId = async () =>
      (await invokeHandler(ctx.electronApp, 'profile-get-active', [])).result?.id;
    const inBackground = (js) =>
      ctx.electronApp.evaluate(async ({ BrowserWindow }, js) => {
        const win = BrowserWindow.getAllWindows().find(
          (w) => w.contentView.children.length === 3
        );
        const background = win.contentView.children.find((c) => !c.getVisible());
        return background.webContents.executeJavaScript(js);
      }, js);
    const notAProfileA = await activeId();
    expect(notAProfileA).not.toBe(a.result.id);

    // Page script dispatching a click must not steal the window.
    await expect
      .poll(() =>
        inBackground(`(() => {
          const n = new Notification('Hi', { body: 'x' });
          n.dispatchEvent(new Event('click'));
          return Object.prototype.toString.call(n);
        })()`)
      , { timeout: 15000 })
      .toBe('[object Notification]');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await activeId()).toBe(notAProfileA);

    // A page that patches addEventListener can't capture the preload's
    // listener and call it with a forged trusted event.
    const stolen = await inBackground(`(() => {
      const recorded = [];
      const original = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (type, fn, ...rest) {
        if (type === 'click') recorded.push(fn);
        return original.call(this, type, fn, ...rest);
      };
      try {
        new Notification('Hi', { body: 'y' });
        for (const fn of recorded) fn({ isTrusted: true });
        return recorded.length;
      } finally {
        EventTarget.prototype.addEventListener = original;
      }
    })()`);
    expect(stolen).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await activeId()).toBe(notAProfileA);

    // A user click, as the preload reports it, switches to profile A.
    await ctx.electronApp.evaluate(({ BrowserWindow, ipcMain }, senderUrl) => {
      const win = BrowserWindow.getAllWindows().find(
        (w) => w.contentView.children.length === 3
      );
      const background = win.contentView.children.find((c) => !c.getVisible());
      ipcMain.emit('notification-web-clicked', {
        sender: background.webContents,
        senderFrame: { url: senderUrl },
      });
    }, TEAMS_PAGE_URL);
    await expect.poll(activeId).toBe(a.result.id);
  } finally {
    await closeAndCleanup(ctx);
  }
});

// A link from outside the app (a second instance: the msteams: handler or a
// browser redirector) opens in the ACTIVE profile's view, not on the root
// window behind it (Profile 0).
test('a second-instance link navigates the active profile view, not the root window', async () => {
  const { ctx } = await startWithTwoProfiles('teams-e2e-deeplink-');

  try {
    const link = 'https://teams.microsoft.com/l/chat/0/0?users=e2e@example.invalid';
    // Record every main-frame navigation start per surface, then emit the
    // event Electron raises when a second copy of the app is launched.
    const result = await ctx.electronApp.evaluate(async ({ app, BrowserWindow }, link) => {
      const win = BrowserWindow.getAllWindows().find(
        (w) => w.contentView.children.length === 3
      );
      const active = win.contentView.children.find((c) => c.getVisible() && c !== win.contentView.children.at(-1));
      const surfaces = {
        root: win.webContents,
        active: active.webContents,
        background: win.contentView.children[0].webContents,
      };
      const started = { root: [], active: [], background: [] };
      for (const [name, wc] of Object.entries(surfaces)) {
        wc.on('did-start-navigation', (details) => {
          if (details.isMainFrame) started[name].push(details.url);
        });
      }
      globalThis.__deepLinkStarted = started;
      app.emit('second-instance', { preventDefault() {} }, ['teams-for-linux', link], process.cwd());
      return { activeIsBackground: surfaces.active === surfaces.background };
    }, link);
    expect(result.activeIsBackground).toBe(false);

    await expect
      .poll(
        () => ctx.electronApp.evaluate(() => globalThis.__deepLinkStarted.active),
        { timeout: 15000 }
      )
      .toContain(link);
    const started = await ctx.electronApp.evaluate(() => globalThis.__deepLinkStarted);
    expect(started.root.filter((url) => url.includes('/l/chat/'))).toEqual([]);
    expect(started.background.filter((url) => url.includes('/l/chat/'))).toEqual([]);
  } finally {
    await closeAndCleanup(ctx);
  }
});

// Per-profile auth recovery: an auth failure raised by a BACKGROUND profile's
// renderer clears and reloads that profile only. Before, every forwarded
// renderer error was credited to the root window, so Profile 0's tokens were
// wiped and the broken profile stayed broken. A sentinel in each surface's
// localStorage (named like an MSAL key, so recovery clears it) shows which
// one was cleared.
test('an auth failure in a background profile recovers that profile, not the root window', async () => {
  const { ctx } = await startWithTwoProfiles('teams-e2e-auth-recovery-', {
    auth: { reauthRecovery: { enabled: true } },
  });
  const SENTINEL = 'msal.e2e.sentinel';

  try {
    const setup = await ctx.electronApp.evaluate(async ({ BrowserWindow }, key) => {
      const win = BrowserWindow.getAllWindows().find(
        (w) => w.contentView.children.length === 3
      );
      const surfaces = {
        root: win.webContents,
        active: win.contentView.children[1].webContents,
        background: win.contentView.children[0].webContents,
      };
      // The views were just added: let every surface finish its redirect to
      // the sign-in page first, so only recovery navigates afterwards.
      const settled = (wc) =>
        !wc.isLoading() && wc.getURL().startsWith('https://login.microsoftonline.com/');
      for (let i = 0; i < 200 && !Object.values(surfaces).every(settled); i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const started = { root: [], active: [], background: [] };
      for (const [name, wc] of Object.entries(surfaces)) {
        await wc.executeJavaScript(`localStorage.setItem(${JSON.stringify(key)}, '1')`);
        wc.on('did-start-navigation', (details) => {
          if (details.isMainFrame) started[name].push(details.url);
        });
      }
      globalThis.__authSurfaces = surfaces;
      globalThis.__authStarted = started;
      return {
        backgroundHidden: !win.contentView.children[0].getVisible(),
        settled: Object.values(surfaces).every(settled),
      };
    }, SENTINEL);
    expect(setup).toEqual({ backgroundHidden: true, settled: true });

    // The window-error IPC the preload forwards for an uncaught error, sent
    // by the background profile's renderer. The IPC security layer checks the
    // sending frame (ipcValidator.isSenderAllowed), so the event carries the
    // view's main frame, as a real renderer message does.
    await ctx.electronApp.evaluate(({ ipcMain }) => {
      const background = globalThis.__authSurfaces.background;
      ipcMain.emit(
        'window-error',
        { sender: background, senderFrame: background.mainFrame },
        { message: 'InteractionRequired: e2e silent token refresh failed', filename: '' }
      );
    });

    // Recovery runs 5 s later and reloads the background profile on its
    // start page (the Teams URL).
    const toTeams = (urls) => urls.filter((url) => new URL(url).hostname.startsWith('teams.'));
    await expect
      .poll(
        async () => toTeams(await ctx.electronApp.evaluate(() => globalThis.__authStarted.background)).length,
        { timeout: 20000 }
      )
      .toBeGreaterThan(0);
    const started = await ctx.electronApp.evaluate(() => globalThis.__authStarted);
    expect(started.root).toEqual([]);
    expect(started.active).toEqual([]);

    const sentinels = await ctx.electronApp.evaluate(async (_electron, key) => {
      const read = (wc) => wc.executeJavaScript(`localStorage.getItem(${JSON.stringify(key)})`);
      return {
        root: await read(globalThis.__authSurfaces.root),
        active: await read(globalThis.__authSurfaces.active),
      };
    }, SENTINEL);
    expect(sentinels).toEqual({ root: '1', active: '1' });
  } finally {
    await closeAndCleanup(ctx);
  }
});

// ADR-020 Phase 3: --profile-id and the cycle menu items.

const CHAT_LINK = 'https://teams.microsoft.com/l/chat/0/0?users=e2e@example.invalid';

function seededProfile(digit, name, partition = `persist:teams-profile-${name}`) {
  const id = `${digit.repeat(8)}-0000-4000-8000-000000000000`;
  return { id, name, partition, avatarColor: '#444444', avatarInitials: 'E2', pinned: false };
}

const PROFILE_ZERO = seededProfile('1', 'zero', 'persist:teams-4-linux');
const PROFILE_A = seededProfile('2', 'a');
const PROFILE_B = seededProfile('3', 'b');

// Stored active profile: B, so reaching A or Profile 0 takes the flag.
const SEEDED = { list: [PROFILE_ZERO, PROFILE_A, PROFILE_B], activeId: PROFILE_B.id };

// Which surface (root window, profile A or B) each recorded chat-link load
// started on, the ones where the Teams start page was then loaded over it, and
// the active profile.
function readLinkState(electronApp) {
  return electronApp.evaluate(
    ({ BrowserWindow, ipcMain, session, webContents }, { profiles, senderUrl }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.contentView.children.length === 3);
      const surfaceOf = (id) => {
        if (id === win?.webContents.id) return 'zero';
        const wc = webContents.fromId(id);
        return profiles.find((p) => wc?.session === session.fromPartition(p.partition))?.name ?? null;
      };
      const handler = ipcMain._invokeHandlers.get('profile-get-active');
      return Promise.resolve(handler({ senderFrame: { url: senderUrl } })).then((active) => {
        const loads = (globalThis.__navigations ?? []).filter(
          (n) => n.url.includes('/l/chat/') || n.url === 'https://teams.cloud.microsoft/'
        );
        const linked = [...new Set(loads.filter((n) => n.url.includes('/l/chat/')).map((n) => n.id))];
        return {
          active: active?.name ?? null,
          linkLoadedOn: linked.map(surfaceOf),
          overwritten: linked
            .filter((id) => !loads.findLast((n) => n.id === id).url.includes('/l/chat/'))
            .map(surfaceOf),
        };
      });
    },
    { profiles: [PROFILE_A, PROFILE_B], senderUrl: APP_PAGE_URL }
  );
}

async function expectLinkState(electronApp, expected) {
  await expect
    .poll(() => readLinkState(electronApp), { timeout: 15000 })
    .toEqual(expected);
  // Nothing may follow it onto another surface.
  await new Promise((resolve) => setTimeout(resolve, 2000));
  expect(await readLinkState(electronApp)).toEqual(expected);
}

test('--profile-id at launch opens that profile and gives it the launch link', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-profileid-cold-',
    config: { multiAccount: { enabled: true } },
    allowEval: true,
    profiles: SEEDED,
    appArgs: [`--profile-id=${PROFILE_A.id}`, CHAT_LINK],
    startupHook: true,
  });

  try {
    await expectLinkState(ctx.electronApp, { active: 'a', linkLoadedOn: ['a'], overwritten: [] });
  } finally {
    await closeAndCleanup(ctx);
  }
});

for (const [at, profile] of [
  ['window-created', PROFILE_A],
  ['window-created', PROFILE_ZERO],
  ['cookie-read', PROFILE_A],
  ['cookie-read', PROFILE_ZERO],
]) {
  test(`a second launch during startup (${at}) lands its link in profile ${profile.name}`, async () => {
    const ctx = await startApp({
      prefix: 'teams-e2e-profileid-gap-',
      config: { multiAccount: { enabled: true } },
      allowEval: true,
      profiles: SEEDED,
      startupHook: true,
      env: {
        E2E_SECOND_LAUNCH_AT: at,
        E2E_SECOND_LAUNCH_ARGV: JSON.stringify([
          'teams-for-linux',
          `--profile-id=${profile.id}`,
          CHAT_LINK,
        ]),
      },
    });

    try {
      expect(await ctx.electronApp.evaluate(() => globalThis.__secondLaunches)).toBe(1);
      await expectLinkState(ctx.electronApp, {
        active: profile.name,
        linkLoadedOn: [profile.name],
        overwritten: [],
      });
    } finally {
      await closeAndCleanup(ctx);
    }
  });
}

// The pending link stays with its own profile: a later selection without a link
// moves only what is visible, and a later link replaces it.
const LATER_LINK = 'https://teams.microsoft.com/l/chat/0/0?users=later@example.invalid';

for (const at of ['window-created', 'cookie-read']) {
  for (const [first, later, laterLink] of [
    [PROFILE_A, PROFILE_B, false],
    [PROFILE_A, PROFILE_ZERO, false],
    [PROFILE_ZERO, PROFILE_A, false],
    [PROFILE_ZERO, PROFILE_A, true],
    [PROFILE_A, PROFILE_ZERO, true],
  ]) {
    const linkOwner = laterLink ? later : first;
    const what = laterLink ? 'and a link' : 'without a link';
    test(`launch link for ${first.name}, then ${later.name} ${what} (${at}): one link, in ${linkOwner.name}`, async () => {
      const ctx = await startApp({
        prefix: 'teams-e2e-profileid-owner-',
        config: { multiAccount: { enabled: true } },
        allowEval: true,
        profiles: SEEDED,
        appArgs: [`--profile-id=${first.id}`, CHAT_LINK],
        startupHook: true,
        env: {
          E2E_SECOND_LAUNCH_AT: at,
          E2E_SECOND_LAUNCH_ARGV: JSON.stringify([
            'teams-for-linux',
            `--profile-id=${later.id}`,
            ...(laterLink ? [LATER_LINK] : []),
          ]),
        },
      });

      try {
        expect(await ctx.electronApp.evaluate(() => globalThis.__secondLaunches)).toBe(1);
        await expectLinkState(ctx.electronApp, {
          active: later.name,
          linkLoadedOn: [linkOwner.name],
          overwritten: [],
        });
        const users = await ctx.electronApp.evaluate(() => [
          ...new Set(
            globalThis.__navigations
              // The sign-in redirect repeats the path without the query.
              .filter((n) => n.url.startsWith('https://teams.microsoft.com/l/chat/'))
              .map((n) => new URL(n.url).searchParams.get('users'))
          ),
        ]);
        expect(users).toEqual([laterLink ? 'later@example.invalid' : 'e2e@example.invalid']);
      } finally {
        await closeAndCleanup(ctx);
      }
    });
  }
}

// A launcher whose profile was removed: its link must not open under another.
const STALE_ID = '99999999-0000-4000-8000-000000000000';
const NO_LINK = { linkLoadedOn: [], overwritten: [] };

test('a launch link with a stale --profile-id is opened nowhere', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-profileid-stale-',
    config: { multiAccount: { enabled: true } },
    allowEval: true,
    profiles: SEEDED,
    appArgs: [`--profile-id=${STALE_ID}`, CHAT_LINK],
    startupHook: true,
  });

  try {
    await waitForLoginRedirect(findMainTeamsWindow(ctx.electronApp));
    await expectLinkState(ctx.electronApp, { active: 'b', ...NO_LINK });
  } finally {
    await closeAndCleanup(ctx);
  }
});

for (const at of ['window-created', 'cookie-read']) {
  test(`a stale --profile-id during startup (${at}) drops its link and leaves the pending one`, async () => {
    const ctx = await startApp({
      prefix: 'teams-e2e-profileid-stale-gap-',
      config: { multiAccount: { enabled: true } },
      allowEval: true,
      profiles: SEEDED,
      appArgs: [`--profile-id=${PROFILE_A.id}`, CHAT_LINK],
      startupHook: true,
      env: {
        E2E_SECOND_LAUNCH_AT: at,
        E2E_SECOND_LAUNCH_ARGV: JSON.stringify([
          'teams-for-linux',
          `--profile-id=${STALE_ID}`,
          LATER_LINK,
        ]),
      },
    });

    try {
      expect(await ctx.electronApp.evaluate(() => globalThis.__secondLaunches)).toBe(1);
      await expectLinkState(ctx.electronApp, { active: 'a', linkLoadedOn: ['a'], overwritten: [] });
      const later = await ctx.electronApp.evaluate(() =>
        globalThis.__navigations.filter((n) => n.url.includes('later@'))
      );
      expect(later).toEqual([]);
    } finally {
      await closeAndCleanup(ctx);
    }
  });
}

test('a running app drops the link of a stale --profile-id, without the link cooldown', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-profileid-stale-running-',
    config: { multiAccount: { enabled: true } },
    allowEval: true,
    profiles: SEEDED,
    startupHook: true,
  });

  try {
    await waitForLoginRedirect(findMainTeamsWindow(ctx.electronApp));
    await launchSecondInstance(ctx, [`--profile-id=${STALE_ID}`, CHAT_LINK]);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(await readLinkState(ctx.electronApp)).toEqual({ active: 'b', ...NO_LINK });

    // Well inside 5 s: the dropped link must not hold this one back.
    await launchSecondInstance(ctx, [CHAT_LINK]);
    await expectLinkState(ctx.electronApp, { active: 'b', linkLoadedOn: ['b'], overwritten: [] });
  } finally {
    await closeAndCleanup(ctx);
  }
});

test('a real second launch with --profile-id switches profile, with or without a link', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-profileid-running-',
    config: { multiAccount: { enabled: true } },
    allowEval: true,
    profiles: SEEDED,
    startupHook: true,
  });
  const activeName = async () => (await readLinkState(ctx.electronApp)).active;
  const activeViewFocused = () =>
    ctx.electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.contentView.children.length === 3);
      const views = win.contentView.children.slice(0, -1).filter((c) => c.getVisible());
      return views.map((v) => v.webContents.isFocused());
    });

  try {
    await waitForLoginRedirect(findMainTeamsWindow(ctx.electronApp));
    // Some window managers hand keyboard focus to the root webContents when the
    // window is focused, which Xvfb (no window manager) does not do by itself.
    await ctx.electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.contentView.children.length === 3);
      const focus = win.focus.bind(win);
      win.focus = () => {
        focus();
        win.webContents.focus();
      };
    });
    // The link first: Chromium reorders the argv the running app receives.
    await launchSecondInstance(ctx, [CHAT_LINK, `--profile-id=${PROFILE_A.id}`]);
    await expectLinkState(ctx.electronApp, { active: 'a', linkLoadedOn: ['a'], overwritten: [] });
    await expect.poll(activeViewFocused).toEqual([true]);

    // Inside the 5 s link cooldown, which must not hold the switch back.
    await launchSecondInstance(ctx, [`--profile-id=${PROFILE_A.id}`, CHAT_LINK]);
    await launchSecondInstance(ctx, [`--profile-id=${PROFILE_B.id}`]);
    await expect.poll(activeName).toBe('b');
    await expect.poll(activeViewFocused).toEqual([true]);

    // Unknown and space-separated values change nothing.
    await launchSecondInstance(ctx, ['--profile-id=99999999-0000-4000-8000-000000000000']);
    await launchSecondInstance(ctx, ['--profile-id', PROFILE_A.id]);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(await activeName()).toBe('b');
  } finally {
    await closeAndCleanup(ctx);
  }
});

test('the Next and Previous profile menu items cycle from the active profile', async () => {
  const ctx = await startApp({
    prefix: 'teams-e2e-cycle-',
    config: { multiAccount: { enabled: true } },
    allowEval: true,
    profiles: SEEDED,
  });

  try {
    await waitForLoginRedirect(findMainTeamsWindow(ctx.electronApp));
    // The menu is per window, with no getter: capture it as it is rebuilt.
    await ctx.electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.contentView.children.length === 3);
      const setMenu = win.setMenu.bind(win);
      win.setMenu = (menu) => {
        globalThis.__menu = menu;
        setMenu(menu);
      };
    });
    await invokeHandler(ctx.electronApp, 'profile-switch', [PROFILE_B.id]);

    const click = (label) =>
      ctx.electronApp.evaluate((_electron, label) => {
        const find = (items) => {
          for (const item of items) {
            if (item.label === label) return item;
            const nested = item.submenu && find(item.submenu.items);
            if (nested) return nested;
          }
          return null;
        };
        const item = find(globalThis.__menu.items);
        item.click();
        return { enabled: item.enabled, accelerator: item.accelerator };
      }, label);
    const activeName = async () =>
      (await invokeHandler(ctx.electronApp, 'profile-get-active')).result.name;

    // B is last: Next wraps to Profile 0 (the root window), Previous back.
    expect(await click('Next profile')).toEqual({
      enabled: true,
      accelerator: 'CommandOrControl+Alt+PageDown',
    });
    await expect.poll(activeName).toBe('zero');
    expect(await click('Previous profile')).toEqual({
      enabled: true,
      accelerator: 'CommandOrControl+Alt+PageUp',
    });
    await expect.poll(activeName).toBe('b');
    await click('Previous profile');
    await expect.poll(activeName).toBe('a');
  } finally {
    await closeAndCleanup(ctx);
  }
});

// A 1x1 PNG, so an image element can decode what the service returns.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

// Pages with a CSP like Teams': the background CDN is allowed, the configured
// service is not. The certificate is made on the spot, so no key is committed.
function createCspPageServer() {
  const dir = mkdtempSync(join(tmpdir(), 'teams-e2e-cert-'));
  try {
    const key = join(dir, 'key.pem');
    const cert = join(dir, 'cert.pem');
    execFileSync(
      'openssl',
      ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=e2e', '-keyout', key, '-out', cert],
      { stdio: 'ignore' }
    );
    return createHttpsServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
      res.writeHead(200, {
        'content-type': 'text/html',
        'content-security-policy': "default-src 'none'; img-src 'self' https://statics.teams.cdn.office.net",
      });
      res.end('<!doctype html><title>e2e</title>');
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Loads a Teams background image in a page of that session: 'load' or 'error'.
function loadBackground(electronApp, args) {
  return electronApp.evaluate(async ({ BrowserWindow, session }, { partition, host, name, hosts }) => {
    session
      .fromPartition(partition)
      .setCertificateVerifyProc(({ hostname }, done) => done(hosts.includes(hostname) ? 0 : -3));
    const win = new BrowserWindow({ show: false, webPreferences: { partition } });
    try {
      await win.loadURL(`https://${host}/`);
      return await win.webContents.executeJavaScript(`new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve('load');
        image.onerror = () => resolve('error');
        image.src = 'https://statics.teams.cdn.office.net/evergreen-assets/backgroundimages/${name}.jpg';
      })`);
    } finally {
      win.destroy();
    }
  }, args);
}

test('every profile session loads custom backgrounds from the configured service', async () => {
  const requested = [];
  const service = createServer((req, res) => {
    requested.push(req.url);
    res.writeHead(200, { 'content-type': 'image/png' });
    res.end(PIXEL);
  });
  const pages = createCspPageServer();
  for (const server of [service, pages]) {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  }
  // Both names resolve to the local page server. Only the first is a Teams host.
  const teamsHost = 'e2e.teams.cloud.microsoft';
  const otherHost = 'e2e.example.test';
  const hosts = [teamsHost, otherHost];
  const rules = hosts.map((host) => `MAP ${host} 127.0.0.1:${pages.address().port}`);

  let ctx;
  try {
    ctx = await startApp({
      prefix: 'teams-e2e-backgrounds-',
      config: {
        multiAccount: { enabled: true },
        // Preview blocking shares the request listener with the backgrounds.
        platform: { disableUrlPreviews: true },
        customBackground: {
          enabled: true,
          serviceBaseUrl: `http://127.0.0.1:${service.address().port}`,
        },
      },
      allowEval: true,
      profiles: SEEDED,
      appArgs: [`--host-resolver-rules=${rules.join(', ')}`],
    });

    // Profile 0 is the root window's session, A and B are profile views'.
    const loaded = {};
    for (const { name, partition } of SEEDED.list) {
      loaded[name] = await loadBackground(ctx.electronApp, { partition, host: teamsHost, name, hosts });
    }
    expect(loaded).toEqual({ zero: 'load', a: 'load', b: 'load' });
    expect(requested).toEqual(['/zero.jpg', '/a.jpg', '/b.jpg']);

    // A profile view leaves the CSP of any other page as sent.
    expect(
      await loadBackground(ctx.electronApp, {
        partition: PROFILE_B.partition,
        host: otherHost,
        name: 'other',
        hosts,
      })
    ).toBe('error');
    expect(requested).not.toContain('/other.jpg');

    for (const { partition } of [PROFILE_A, PROFILE_B]) {
      const preview = await ctx.electronApp.evaluate(
        ({ session }, partitionName) =>
          session
            .fromPartition(partitionName)
            .fetch('https://no-prod.asyncgw.teams.microsoft.com/urlp/v1/url/richInfo?url=x')
            .then((r) => r.text(), (e) => e.message),
        partition
      );
      expect(preview).toContain('ERR_BLOCKED_BY_CLIENT');
    }
  } finally {
    if (ctx) await closeAndCleanup(ctx);
    service.close();
    pages.close();
  }
});
