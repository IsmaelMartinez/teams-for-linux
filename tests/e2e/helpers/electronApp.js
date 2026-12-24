import { spawn } from 'node:child_process';
import { _electron as electron } from 'playwright';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Shared scaffolding for the multi-account E2E specs (and any future
// flag-toggle test). Keeps the launch/discover/cleanup boilerplate in
// one place so each spec can stay focused on its assertions.

const TEAMS_HOSTNAMES = new Set([
  'teams.cloud.microsoft',
  'teams.microsoft.com',
  'teams.live.com',
  'login.microsoftonline.com',
]);

export const PROFILE_IPC_CHANNELS = [
  'profile-list',
  'profile-get-active',
  'profile-switch',
  'profile-add',
  'profile-update',
  'profile-remove',
];

// Switcher pill `ipcMain.on` channels (registered when the flag is on). These
// live on the EventEmitter, not `_invokeHandlers`, so they need `listenerCount`
// rather than the `getRegisteredHandlers` probe.
export const SWITCHER_EVENT_CHANNELS = [
  'profile-switcher-open-add',
  'profile-switcher-open-manage',
];

// Switcher pill `ipcMain.handle` channels (registered when the flag is on),
// probed via `getRegisteredHandlers` like the `profile-*` channels.
export const SWITCHER_HANDLE_CHANNELS = ['profile-switcher-set-expanded'];

// Mirrors SWITCHER_PILL_SIZE in app/mainAppWindow/profileViewManager.js.
export const SWITCHER_PILL_SIZE = 56;

/**
 * Launch the app with an isolated userData dir and the supplied config.
 *
 * Pass `allowEval: true` only when the test needs `electronApp.evaluate`;
 * it sets `E2E_TESTING=true`, which disables the main window's
 * `globalThis.eval` defense (`browserWindowManager.js`). Default is
 * `false` so a launch from this helper stays environmentally identical to
 * a real user launch unless the test opts in.
 *
 * `profiles` seeds settings.json with `{ list, activeId }`, `appArgs` are passed
 * to the app, and `startupHook` loads helpers/startupHook.cjs ahead of it with
 * `env` added to the environment.
 *
 * @param {{ prefix: string, config?: object, allowEval?: boolean, profiles?: object,
 *   appArgs?: string[], startupHook?: boolean, env?: object }} options
 * @returns {Promise<{ electronApp: import('playwright').ElectronApplication, userDataDir: string }>}
 */
export async function startApp({
  prefix,
  config,
  allowEval = false,
  profiles,
  appArgs = [],
  startupHook = false,
  env: extraEnv = {},
}) {
  const userDataDir = mkdtempSync(join(tmpdir(), prefix));
  if (config) {
    writeFileSync(join(userDataDir, 'config.json'), JSON.stringify(config));
  }
  if (profiles) {
    writeFileSync(join(userDataDir, 'settings.json'), JSON.stringify({ app: { profiles } }));
  }
  const env = {
    ...process.env,
    ...extraEnv,
    E2E_USER_DATA_DIR: userDataDir,
  };
  if (allowEval) {
    env.E2E_TESTING = 'true';
  }
  const electronApp = await electron.launch({
    args: [
      ...(startupHook ? ['-r', join(process.cwd(), 'tests', 'e2e', 'helpers', 'startupHook.cjs')] : []),
      './app/index.js',
      ...(process.env.CI ? ['--no-sandbox'] : []),
      ...appArgs,
    ],
    env,
    timeout: 30000,
  });
  await electronApp.firstWindow({ timeout: 30000 });
  // Give the app a moment to create all windows and start loading.
  await new Promise((resolve) => setTimeout(resolve, 4000));
  return { electronApp, userDataDir };
}

/**
 * Launch a real second copy of the app against a running one's userData dir.
 * It hands its argv to the first through Electron's single-instance lock and
 * exits, so what the app receives is what a `.desktop` launcher would send.
 */
export async function launchSecondInstance({ electronApp, userDataDir }, appArgs) {
  const executable = await electronApp.evaluate(() => process.execPath);
  const child = spawn(
    executable,
    ['./app/index.js', ...(process.env.CI ? ['--no-sandbox'] : []), ...appArgs],
    { env: { ...process.env, E2E_USER_DATA_DIR: userDataDir }, stdio: 'ignore' }
  );
  const timer = setTimeout(() => child.kill('SIGKILL'), 20000);
  try {
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', resolve);
    });
    if (code !== 0) throw new Error(`second instance exited with ${code}`);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Find the main Teams window in an electronApp by hostname match. Returns
 * undefined if no window has navigated to a Teams or Microsoft login URL.
 */
export function findMainTeamsWindow(electronApp) {
  return electronApp.windows().find((w) => {
    const url = w.url();
    try {
      return TEAMS_HOSTNAMES.has(new URL(url).hostname);
    } catch {
      return false;
    }
  });
}

/**
 * Wait until the main window has redirected to login.microsoftonline.com.
 * Mirrors the assertion every multi-account spec needs.
 */
export async function waitForLoginRedirect(mainWindow) {
  await mainWindow.waitForLoadState('load', { timeout: 30000 });
  await mainWindow.waitForURL(
    (url) => {
      try {
        return new URL(url).hostname === 'login.microsoftonline.com';
      } catch {
        return false;
      }
    },
    { timeout: 30000 }
  );
}

/**
 * Probe whether the supplied IPC channels have a registered
 * `ipcMain.handle` handler. Returns `{ [channel]: boolean }` or
 * `{ error }` if introspection failed (e.g. Electron rename of the
 * internal map).
 */
export async function getRegisteredHandlers(electronApp, channels) {
  return await electronApp.evaluate(
    ({ ipcMain }, channelList) => {
      const map = ipcMain._invokeHandlers;
      if (!map || typeof map.has !== 'function') {
        return { error: 'unable to introspect ipcMain._invokeHandlers' };
      }
      return Object.fromEntries(channelList.map((c) => [c, map.has(c)]));
    },
    channels
  );
}

/**
 * Probe `ipcMain.listenerCount` for the supplied `ipcMain.on` channels.
 * Returns `{ [channel]: number }`.
 */
export async function getEventHandlerCounts(electronApp, channels) {
  return await electronApp.evaluate(
    ({ ipcMain }, channelList) =>
      Object.fromEntries(
        channelList.map((c) => [c, ipcMain.listenerCount(c)])
      ),
    channels
  );
}

/**
 * Inspect the main window's `contentView` children (the profile views + the
 * switcher chrome strip). Returns `{ count, bounds }` where `bounds` is the
 * array of each child's `getBounds()` in z-order (last = topmost), or
 * `{ error }` if the main window can't be found.
 */
export async function getContentViewChildBounds(electronApp) {
  return await electronApp.evaluate(({ BrowserWindow }) => {
    const hosts = new Set([
      'teams.cloud.microsoft',
      'teams.microsoft.com',
      'teams.live.com',
      'login.microsoftonline.com',
    ]);
    const isMain = (w) => {
      try {
        return hosts.has(new URL(w.webContents.getURL()).hostname);
      } catch {
        return false;
      }
    };
    const all = BrowserWindow.getAllWindows();
    const win = all.find(isMain) || all[0];
    if (!win) return { error: 'no main window' };
    const children = win.contentView.children || [];
    const [contentWidth, contentHeight] = win.getContentSize();
    return {
      count: children.length,
      contentWidth,
      contentHeight,
      bounds: children.map((c) => c.getBounds()),
      visible: children.map((c) => c.getVisible()),
      urls: children.map((c) => {
        try {
          return c.webContents ? c.webContents.getURL() : null;
        } catch {
          return null;
        }
      }),
    };
  });
}

/**
 * Invoke an `ipcMain.handle` channel's handler directly (bypassing a
 * renderer) for tests. Returns `{ result }` or `{ error }`.
 */
export async function invokeHandler(electronApp, channel, args = []) {
  return await electronApp.evaluate(
    ({ ipcMain }, { channel, args, senderUrl }) => {
      const handler = ipcMain._invokeHandlers?.get?.(channel);
      if (!handler) return { error: `${channel} handler missing` };
      return Promise.resolve(
        handler({ senderFrame: { url: senderUrl } }, ...args)
      ).then((result) => ({
        result,
      }));
    },
    { channel, args, senderUrl: APP_PAGE_URL }
  );
}

// Pinned channels (profile-*, Graph) accept only the app's own pages, so a
// direct handler call poses as the profile switcher pill, their real caller.
// Resolved from the working directory like the `./app/index.js` launch path:
// Playwright compiles these helpers to CommonJS, so import.meta is unavailable.
export const APP_PAGE_URL = pathToFileURL(
  join(process.cwd(), 'app', 'profileSwitcher', 'switcher.html')
).href;

// Every other channel accepts only the app's pages and trusted web pages, read
// from the sender frame. A real renderer message always carries that frame; an
// event a test fabricates in the main process has to pose as the Teams page
// that would have sent it, or the sender check refuses it.
export const TEAMS_PAGE_URL = 'https://teams.microsoft.com/v2/';

/**
 * Best-effort shutdown of the electronApp + temp userData dir. Mirrors
 * the cleanup pattern used by `tests/e2e/smoke.spec.js`: graceful close
 * with a 5-second timeout, then SIGKILL fallback, then rmSync.
 */
export async function closeAndCleanup({ electronApp, userDataDir }) {
  if (electronApp) {
    try {
      const closePromise = electronApp.close();
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Close timeout')), 5000)
      );
      await Promise.race([closePromise, timeoutPromise]);
    } catch (error) {
      console.debug('Process cleanup:', error.message);
      try {
        const pid = electronApp.process()?.pid;
        if (pid) {
          process.kill(pid, 'SIGKILL');
        }
      } catch {
        // Ignore
      }
    }
  }
  if (userDataDir) {
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch (e) {
      console.warn(
        `Could not remove temp directory ${userDataDir}: ${e.message}`
      );
    }
  }
}
