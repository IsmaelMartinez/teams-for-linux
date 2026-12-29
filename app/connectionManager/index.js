const { net, powerMonitor } = require("electron");

// Debounce window for rapid network change events before refreshing
const REFRESH_DEBOUNCE_MS = 1000;

let _ConnectionManager_window = new WeakMap();
let _ConnectionManager_config = new WeakMap();
let _ConnectionManager_currentUrl = new WeakMap();
let _ConnectionManager_isRefreshing = new WeakMap();
let _ConnectionManager_refreshTimeout = new WeakMap();
let _ConnectionManager_boundRefresh = new WeakMap();
let _ConnectionManager_boundDidFailLoad = new WeakMap();
// Set by a main-frame network failure; cleared when refresh() attempts a load.
// While unset, a page that is already loaded is left alone: Teams keeps
// working from its local cache when the network drops, and a suspend/resume
// no longer replaces a healthy page with a blank one (#2611).
let _ConnectionManager_needsReload = new WeakMap();
// Optional `start()` hook: true when something newer than the URL being started
// has taken over the page, so its initial load must not go ahead (see refresh()).
let _ConnectionManager_isStale = new WeakMap();
// Optional `start()` hook: true while the page was emptied on purpose, so
// neither a resume nor a user reload may load Teams into it.
let _ConnectionManager_isLeftBlank = new WeakMap();

class ConnectionManager {
  // Set once service workers have been cleared after an ERR_FAILED, so a failure
  // that has some other cause cannot clear them on every retry. Not reset by
  // start(): one clear per run is enough to replace a broken worker.
  #clearedServiceWorkers = false;

  get window() {
    return _ConnectionManager_window.get(this);
  }

  get config() {
    return _ConnectionManager_config.get(this);
  }

  get currentUrl() {
    return _ConnectionManager_currentUrl.get(this);
  }

  start(url, options) {
    // Cleanup existing listeners before updating properties
    // This ensures we clean up the old window's listeners, not the new one's
    this.cleanup();

    _ConnectionManager_window.set(this, options.window);
    _ConnectionManager_config.set(this, options.config);
    _ConnectionManager_currentUrl.set(this, url || this.config.app.url);
    _ConnectionManager_isRefreshing.set(this, false);
    _ConnectionManager_refreshTimeout.set(this, null);
    _ConnectionManager_needsReload.set(this, false);
    _ConnectionManager_isStale.set(this, options.isStale);
    _ConnectionManager_isLeftBlank.set(this, options.isLeftBlank);

    // Bind methods to preserve 'this' context
    const boundRefresh = this.debouncedRefresh.bind(this);
    const boundDidFailLoad = assignOnDidFailLoadEventHandler(this);
    _ConnectionManager_boundRefresh.set(this, boundRefresh);
    _ConnectionManager_boundDidFailLoad.set(this, boundDidFailLoad);

    powerMonitor.on("resume", boundRefresh);
    this.window.webContents.on("did-fail-load", boundDidFailLoad);

    void this.refresh();
  }

  cleanup() {
    const boundRefresh = _ConnectionManager_boundRefresh.get(this);
    const boundDidFailLoad = _ConnectionManager_boundDidFailLoad.get(this);

    if (boundRefresh) {
      powerMonitor.removeListener("resume", boundRefresh);
    }

    if (boundDidFailLoad && this.isWindowAvailable() && this.window.webContents) {
      this.window.webContents.removeListener("did-fail-load", boundDidFailLoad);
    }

    // Clear any pending debounce timeout
    const timeout = _ConnectionManager_refreshTimeout.get(this);
    if (timeout) {
      clearTimeout(timeout);
      _ConnectionManager_refreshTimeout.set(this, null);
    }
  }

  debouncedRefresh() {
    const existingTimeout = _ConnectionManager_refreshTimeout.get(this);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
    }

    const timeout = setTimeout(() => {
      _ConnectionManager_refreshTimeout.set(this, null);
      void this.refresh();
    }, REFRESH_DEBOUNCE_MS);

    _ConnectionManager_refreshTimeout.set(this, timeout);
  }

  isWindowAvailable() {
    return this.window && !this.window.isDestroyed();
  }

  #isLeftBlank() {
    if (!_ConnectionManager_isLeftBlank.get(this)?.()) return false;
    console.debug("[CONNECTION] Page is blank on purpose, load skipped");
    return true;
  }

  // `force` is for an explicit user reload (menu, Ctrl+R): it bypasses the
  // healthy-page check below.
  async refresh(force = false) {
    if (!this.isWindowAvailable()) {
      console.warn("Window is not available. Cannot refresh.");
      return;
    }

    if (this.#isLeftBlank()) return;

    // Prevent concurrent refresh operations
    const isRefreshing = _ConnectionManager_isRefreshing.get(this);
    if (isRefreshing) {
      console.debug("Refresh already in progress, skipping...");
      return;
    }

    try {
      _ConnectionManager_isRefreshing.set(this, true);

      const currentUrl = this.window?.webContents?.getURL() || "";
      const hasUrl = currentUrl?.startsWith("https://");
      if (hasUrl && !force && !_ConnectionManager_needsReload.get(this)) {
        console.debug("[CONNECTION] Page is loaded and healthy, skipping reload");
        return;
      }
      this.window?.setTitle("Waiting for network...");
      console.debug("Waiting for network...");
      // Timed so a "network never came up" wait is visible at info/error level.
      const waitStartedAt = Date.now();
      const waitedSeconds = () => ((Date.now() - waitStartedAt) / 1000).toFixed(1);
      const connected = await this.isOnline();

      // Re-check window availability after async isOnline() call,
      // as the window may have been destroyed during the network check
      if (!this.isWindowAvailable()) {
        console.warn("[CONNECTION] Window was destroyed during network check. Aborting refresh.");
        return;
      }

      if (!connected) {
        // needsReload is left as it was, so a later resume or retry still
        // reloads a page that failed.
        this.window?.setTitle("No internet connection");
        console.error(`[CONNECTION] No internet connection after ${waitedSeconds()}s`);
        return;
      }

      // It may have been emptied during the wait.
      if (this.#isLeftBlank()) return;

      // The connectivity sweep can take a while; a newer link may have opened in
      // this page meanwhile, and loading the older URL now would undo it. Only
      // the initial load of the URL started here is at stake: with a page
      // already loaded (`hasUrl`) the retry is a reload of whatever is current,
      // newer link included, which is what recovery should do.
      if (!hasUrl && _ConnectionManager_isStale.get(this)?.()) {
        console.debug("[CONNECTION] Superseded by a newer link, load skipped");
        this.cleanup();
        return;
      }

      _ConnectionManager_needsReload.set(this, false);
      await this.load(hasUrl);
    } catch (err) {
      // Callers do not wait for this, and an unhandled rejection exits the app.
      console.error(`[CONNECTION] Refresh failed (code: ${err.code ?? err.name})`);
    } finally {
      _ConnectionManager_isRefreshing.set(this, false);
    }
  }

  async load(hasUrl) {
    // Timed so the default log shows how long Teams took to load on a slow link.
    const startedAt = Date.now();
    const elapsedSeconds = () => ((Date.now() - startedAt) / 1000).toFixed(1);
    try {
      if (hasUrl) {
        console.debug("Reloading current page...");
        this.window.reload();
      } else {
        console.info("[CONNECTION] Loading initial URL...");
        await this.window.loadURL(this.currentUrl, {
          userAgent: this.config.platform.chromeUserAgent,
        });
        // Navigation time only — lazy chunks can still be loading after this.
        console.info(`[CONNECTION] Teams navigation finished in ${elapsedSeconds()}s`);
      }
    } catch (err) {
      // Teams' launcher page (msteams:// call and chat links) redirects in the
      // page, which rejects loadURL with ERR_ABORTED although the new page is
      // loading. Retrying would reload over the redirect, dropping the link and
      // leaving "Waiting for network..." as the title (#3152).
      if (err.code === "ERR_ABORTED") {
        console.info(`[CONNECTION] Teams redirected the initial load after ${elapsedSeconds()}s`);
        return;
      }
      // Only the code: the message embeds the URL, whose path carries meeting ids.
      console.error(`[CONNECTION] Failed to load page after ${elapsedSeconds()}s (code: ${err.code ?? err.errno})`);
      _ConnectionManager_needsReload.set(this, true);
      this.debouncedRefresh();
    }
  }

  // A service worker saved by an earlier Teams session intercepts every
  // navigation, so when it breaks, each load and reload fails with the generic
  // ERR_FAILED and retrying only hands the request back to the same worker.
  // Unregistering the workers once lets the next load reach the network, and
  // Teams registers a fresh worker after it loads. Cookies, IndexedDB and local
  // storage are kept, so the user stays signed in.
  async clearServiceWorkersAndRetry() {
    if (this.#clearedServiceWorkers) return;
    this.#clearedServiceWorkers = true;
    console.warn("[CONNECTION] Main frame failed with ERR_FAILED; clearing service workers and retrying");
    try {
      await this.window.webContents.session.clearStorageData({ storages: ["serviceworkers"] });
    } catch (err) {
      console.error(`[CONNECTION] Failed to clear service workers: ${err.message}`);
      return;
    }
    _ConnectionManager_needsReload.set(this, true);
    this.debouncedRefresh();
  }

  async isOnline() {
    const onlineCheckMethods = [
      {
        // Perform an actual HTTPS request, similar to loading the Teams app.
        method: "https",
        tries: 10,
        networkTest: async (timeoutMs) => {
          return await isOnlineHttps(this.config.app.url, timeoutMs);
        },
      },
      {
        // Sometimes too optimistic, might be false-positive where an HTTP proxy is
        // mandatory but not reachable yet.
        method: "dns",
        tries: 5,
        networkTest: async (timeoutMs) => {
          const testDomain = new URL(this.config.app.url).hostname;
          return await isOnlineDns(testDomain, timeoutMs);
        },
      },
      {
        // Sounds good but be careful, too optimistic in my experience; and at the contrary,
        // might also be false negative where no DNS is available for internet domains, but
        // an HTTP proxy is actually available and working.
        method: "native",
        tries: 5,
        networkTest: async () => {
          return net.isOnline();
        },
      },
      {
        // That's more an escape gate in case all methods are broken, it disables
        // the network test (assumes we're online).
        method: "none",
        tries: 1,
        networkTest: async () => {
          console.warn("Network test is disabled, assuming online.");
          return true;
        },
      },
    ];

    const deadline = Date.now() + ONLINE_CHECK_BUDGET_MS;
    for (const onlineCheckMethod of onlineCheckMethods) {
      for (let i = 1; i <= onlineCheckMethod.tries; i++) {
        // Checking the budget before each probe rather than after it also
        // catches a deadline that passed during the retry sleep, and clamping
        // the probe to what is left stops a single hung probe from running past
        // the budget by up to PROBE_TIMEOUT_MS.
        const remainingMs = deadline - Date.now();
        if (remainingMs <= 0) {
          console.warn(
            `[CONNECTION] Connectivity check exceeded ${ONLINE_CHECK_BUDGET_MS}ms, assuming online`,
          );
          return true;
        }
        const online = await onlineCheckMethod.networkTest(
          Math.min(PROBE_TIMEOUT_MS, remainingMs),
        );
        if (online) {
          return true;
        }
        await sleep(RETRY_SLEEP_MS);
      }
    }
    return false;
  }
}

const { NETWORK_ERROR_PATTERNS } = require("../config/defaults");

// Network errors that should trigger an automatic reconnection attempt.
// These cover disconnections, network changes, and proxy/tunnel failures.
const RECOVERABLE_NETWORK_ERRORS = new Set(NETWORK_ERROR_PATTERNS);

function assignOnDidFailLoadEventHandler(cm) {
  return (event, code, description, validatedURL, isMainFrame) => {
    if (isMainFrame) {
      console.error(`[CONNECTION] Main frame failed to load: ${description} (code: ${code})`);
      if (RECOVERABLE_NETWORK_ERRORS.has(description)) {
        console.debug(`Network error detected: ${description}, scheduling debounced refresh...`);
        _ConnectionManager_needsReload.set(cm, true);
        cm.debouncedRefresh();
      } else if (description === "ERR_FAILED") {
        void cm.clearServiceWorkersAndRetry();
      }
    } else {
      // Sub-frame failures are expected in restricted networks (e.g. Teams
      // telemetry iframes blocked, Loop endpoints unreachable). Not
      // actionable for end users; keep at debug for diagnosis when needed.
      console.debug(`[CONNECTION] Sub-frame failed to load: ${description} (code: ${code})`);
    }
  };
}

function sleep(timeout) {
  return new Promise((r) => setTimeout(r, timeout));
}

// Electron's net.request / net.resolveHost have no application-level timeout. A
// stale socket left over from system suspend can leave a probe pending without
// ever firing 'response' or 'error', which wedges the whole connectivity check:
// the awaited refresh() never settles, its `finally` never clears the
// isRefreshing guard, and every subsequent retry is skipped, so the app sits on
// "Waiting for network..." until it is killed (#2611). Bound each probe so it
// always settles; a timed-out probe resolves false and isOnline() falls through
// to the next method (and the retry loop gives a recovering network time).
const PROBE_TIMEOUT_MS = 5000;

// PROBE_TIMEOUT_MS bounds one probe; this bounds the whole sweep. The tries in
// the isOnline() table add up to 20 probes, so when every probe hangs to its
// timeout the user watches "Waiting for network..." for about 85 seconds before
// the escape gate gives up and assumes online. Probes that fail fast (no route,
// connection refused) only cost the 500ms retry sleep, totalling ~10s, so a
// 20 second budget leaves the ordinary offline path untouched and only clips the
// hung-socket case from #2611. Nothing is lost by stopping early: the escape
// gate at the end of the table assumes online regardless, so the sweep loads the
// page and did-fail-load schedules a retry if the network really is still down.
// isOnline() checks this before each probe and clamps the probe to whatever is
// left, so the sweep settles within the budget plus at most one retry sleep.
const ONLINE_CHECK_BUDGET_MS = 20000;

// Pause between tries, giving a recovering network time to come back.
const RETRY_SLEEP_MS = 500;

// Bound a connectivity probe so it always settles. run(finish) performs the
// probe and calls the idempotent finish(true|false) when it resolves; finish
// also clears the timeout. If the probe has not settled within timeoutMs
// (PROBE_TIMEOUT_MS unless isOnline() has less budget than that left),
// the optional cleanup returned by run() runs (e.g. abort an in-flight request)
// and the probe resolves false. A synchronous throw from run() (net.request on a
// malformed URL, a net-stack init failure) is treated as offline, so the probe
// always resolves a boolean and isOnline() falls through rather than rejecting
// and wedging refresh().
function probeWithTimeout(run, timeoutMs = PROBE_TIMEOUT_MS) {
  return new Promise((resolve) => {
    let settled = false;
    let timer;
    let cleanup;
    const finish = (online) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(online);
    };
    timer = setTimeout(() => {
      try {
        cleanup?.();
      } catch {
        /* nothing to clean up, or request already settled */
      }
      finish(false);
    }, timeoutMs);
    try {
      cleanup = run(finish);
    } catch {
      finish(false);
    }
  });
}

function isOnlineHttps(testUrl, timeoutMs) {
  return probeWithTimeout((finish) => {
    const req = net.request({ url: testUrl, method: "HEAD" });
    req.on("response", () => finish(true));
    req.on("error", () => finish(false));
    req.end();
    // On timeout, abort the in-flight request before resolving false.
    return () => req.abort();
  }, timeoutMs);
}

function isOnlineDns(testDomain, timeoutMs) {
  return probeWithTimeout((finish) => {
    net
      .resolveHost(testDomain)
      .then(() => finish(true))
      .catch(() => finish(false));
  }, timeoutMs);
}

module.exports = ConnectionManager;
