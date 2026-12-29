const { WebContentsView, session, ipcMain } = require("electron");
const path = require("node:path");
const SenderProfileMap = require("./senderProfileMap");
const { reloadIfSignedOut } = require("./signOutReload");
const { isHttpsUrl } = require("../profilesManager");
const ConnectionManager = require("../connectionManager");
const { keepMsalEncryptionCookiePersistent } = require("./msalCookiePersistence");
const { bindProfileRequestHandlers } = require("./profileRequestHandlers");
const webauthnBackend = require("../webauthn/backendStatus");
const { isTeamsHost } = require("../helpers/teamsHosts");
const {
  isDocumentPictureInPictureRequest,
  lockDocumentPictureInPictureWindow,
} = require("./documentPictureInPicture");
const { isMeetingPopoutRequest, setUpMeetingPopout } = require("./meetingPopout");
const {
  isInAppSignInUrl,
  lockInAppSignInWindow,
} = require("./openerWebPreferences");

const LEGACY_PARTITION = "persist:teams-4-linux";

// The switcher renders as a small avatar pill anchored in the BOTTOM-LEFT
// corner (Teams' left rail is empty there, so nothing is covered — unlike the
// top band which holds global search / back-forward / the account menu, #2661).
// At rest the WebContentsView is just this square in the corner; profile views
// are never inset. Exported for the e2e bounds assertions.
const SWITCHER_PILL_SIZE = 56;

// When the pill's dropdown is open the view grows to cover the FULL content
// area so its scrim dims the whole app (a click anywhere outside the dropdown
// dismisses it) and the dropdown — anchored above the pill — is not clipped.

// Hostnames the bootstrap-on-navigate listener treats as "Teams was
// successfully reached" — i.e. the post-login destinations. We
// deliberately exclude `login.microsoftonline.com` and other pre-auth
// URLs so navigating to the login page (which sets its own cookies on
// the partition) does not falsely trigger bootstrap.
function isTeamsNavigationUrl(url) {
  if (!url || typeof url !== "string") return false;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && isTeamsHost(hostname);
  } catch {
    return false;
  }
}

// Cookie names that only appear on the partition after the user has
// successfully completed the Microsoft auth flow (vs. pre-auth tracking
// cookies like `MUID`/`MSCC` that get set on first visit to a Teams
// hostname). Mirrors the smaller "is the user signed in" subset of the
// `AUTH_COOKIE_NAMES` set in `app/mainAppWindow/index.js`. Kept inline
// (rather than imported) to avoid circular requires; if a third caller
// ever needs the same check we'll extract a shared constants module.
const AUTH_COOKIE_NAMES = new Set([
  "ESTSAUTH",
  "ESTSAUTHPERSISTENT",
  "ESTSAUTHLIGHT",
  "SignInStateCookie",
  "FedAuth",
  "rtFa",
]);

function hasAuthCookie(cookies) {
  return (
    Array.isArray(cookies) && cookies.some((c) => AUTH_COOKIE_NAMES.has(c.name))
  );
}

// Ending the page of a removed Profile 0 (#signOutRootWindow).
const BLANK_RETRIES = 2;
const BLANK_RETRY_DELAY_MS = 100;

/**
 * Delete what a removed profile leaves on disk. `clearStorageData` keeps the
 * HTTP cache, so that is cleared separately.
 * @param {Electron.Session} profileSession
 * @returns {Promise<void>[]}
 */
function clearProfileSession(profileSession) {
  return [profileSession.clearStorageData(), profileSession.clearCache()];
}

/**
 * ProfileViewManager — Phase 1c.1 of the multi-account profile switcher
 * (ADR-020). Owns the per-profile `WebContentsView` overlays that sit on
 * top of the main `BrowserWindow`'s content area.
 *
 * Architecture: Profile 0 (the legacy `persist:teams-4-linux` partition)
 * lives on the root window's `webContents` — it is the existing main
 * window we have today. Switching to Profile 0 hides every overlay so
 * the underlying root window is visible. Adding a new profile creates a
 * `WebContentsView` against `persist:teams-profile-{uuid}`; switching to
 * that profile shows the matching overlay over the root window.
 *
 * No view is created for legacy-partition profiles; the root window
 * already serves that role. This avoids running Teams twice in the same
 * partition and keeps the scope of 1c.1 surgical (no rerouting of the
 * existing auth-recovery or `msteams://` deep-link handlers, both of
 * which operate on `window.webContents`).
 *
 * Subscribes to `profilesManager` lifecycle events so that profile
 * mutations from any source (main-side bootstrap, IPC from a future
 * switcher UI, or a unit-style direct call) keep the view set in sync.
 */
class ProfileViewManager {
  #window;
  #profilesManager;
  #config;
  #bindDisplayMediaHandler;
  #bindWindowOpenHandler;
  #bindNavigationGuard;
  #onViewDidFinishLoad;
  #setTitleOverride;
  #onViewCreated;
  #customBackground;
  #views = new Map();
  // Phase 2 foundation: webContents → profile attribution for main-process
  // IPC handlers (tray/badge/notification aggregation consumes this next).
  #registry;
  // profileId → { wcId, partition, startOrigins }, captured at view creation so
  // teardown never depends on the WebContents still being reachable (a page can
  // destroy its own webContents, e.g. an auth flow calling window.close()).
  #viewMeta = new Map();
  // profileId → Map<webContents.id, webContents> of live popups / webview
  // guests spawned by that profile's view (recursively). Drained — and the
  // windows closed — when the profile is removed, so no surface keeps running
  // an account the user just deleted, and no id resolves to a gone profile.
  #descendants = new Map();
  // The same for the root window (Profile 0), whose id is mutable, so they are
  // not keyed by profile: Map<webContents.id, webContents>.
  #rootDescendants = new Map();
  // From the removal of Profile 0 until Teams is loaded on the root window again
  // (#signOutRootWindow); it must not be while the storage is being cleared.
  #rootIsBlank = false;
  #rootIsClearing = false;
  #handlers = null;
  #resizeHandler = null;
  // Held so dispose() (which runs on `closed`) can detach without touching the
  // destroyed window's `contentView` accessor.
  #boundsSource = null;
  #focusHandler = null;
  #navigationHandler = null;
  #bootstrapInFlight = false;
  #launchLink = null;
  #createConnectionManager;
  // webContents id -> how many deep links have targeted that view
  #linkGenerations = new Map();
  #initialized = false;
  // The switcher pill (a single persistent WebContentsView held separately from
  // #views so #hideAllOverlays never detaches it).
  #chromeView = null;
  #chromeExpanded = false; // dropdown open (transient)
  #setExpandedHandler = null;
  // Fired only when a view dies outside removal (removal has its own event).
  #viewGoneListeners = new Set();
  // Last per-profile unread snapshot, replayed when the pill (re)loads.
  #switcherUnread = {};
  // Per-profile auth state (only non-'ok' entries), pushed to the pill the
  // same way unread is: authRecovery notifies through updateSwitcherAuthState.
  #switcherAuthState = {};

  /**
   * @param {Electron.BrowserWindow} window  Main app window
   * @param {ProfilesManager} profilesManager
   * @param {object} config  Loaded app config (need `chromeUserAgent`,
   *                         `url`, and config gate `multiAccount.enabled`)
   * @param {(session: Electron.Session) => void} bindDisplayMediaHandler
   *   Binds the in-app screen-share picker to a session. Called for each
   *   profile view's partition session so multi-account screen-share
   *   matches Profile 0's behaviour (#2529).
   * @param {(target: Electron.WebContents, loadTarget: Electron.WebContents, activate: () => void) => void} [bindWindowOpenHandler]
   *   Installs the profile-view window-open policy on `target` (a profile
   *   view or one of its descendants); Teams deep links load into
   *   `loadTarget`, the originating profile view, and `activate` then makes
   *   that profile the visible one. Profile views previously had no handler
   *   at all; see mainAppWindow/profileWindowOpenPolicy.js.
   * @param {(webContents: Electron.WebContents) => void} [onViewDidFinishLoad]
   *   Called on every `did-finish-load` of each profile view, mirroring the
   *   root window's listener. Main uses it to inject the screen-sharing
   *   script, which otherwise only reaches Profile 0 (#2979).
   * @param {(title: string|null) => void} [setTitleOverride]
   *   Sets the window title from the active profile view's page title, or
   *   hands it back to the root window (Profile 0) with null. Electron only
   *   mirrors the root webContents' title onto the window (#3068).
   * @param {(webContents: Electron.WebContents) => void} [bindNavigationGuard]
   *   Watches each profile view's main-frame navigations away from the trusted
   *   sites, as for the root window (security/navigationGuard.js).
   * @param {(webContents: Electron.WebContents, profileId: string) => unknown} [onViewCreated]
   *   Called once per profile view, before its first load: main wires the view
   *   into auth recovery and cleans its session's expired auth cookies (#2296).
   * @param {CustomBackground|null} [customBackground]
   *   The root window's instance, already initialised, so every profile gets
   *   its backgrounds from the same service.
   */
  constructor(
    window,
    profilesManager,
    config,
    bindDisplayMediaHandler,
    bindWindowOpenHandler = () => {},
    onViewDidFinishLoad = () => {},
    setTitleOverride = () => {},
    createConnectionManager = () => new ConnectionManager(),
    bindNavigationGuard = () => {},
    onViewCreated = () => {},
    customBackground = null
  ) {
    this.#bindNavigationGuard = bindNavigationGuard;
    this.#window = window;
    this.#profilesManager = profilesManager;
    this.#config = config;
    this.#bindDisplayMediaHandler = bindDisplayMediaHandler;
    this.#bindWindowOpenHandler = bindWindowOpenHandler;
    this.#onViewDidFinishLoad = onViewDidFinishLoad;
    this.#setTitleOverride = setTitleOverride;
    this.#createConnectionManager = createConnectionManager;
    this.#onViewCreated = onViewCreated;
    this.#customBackground = customBackground;
    this.#registry = new SenderProfileMap(profilesManager);
  }

  initialize() {
    if (this.#initialized) return;
    this.#initialized = true;

    // The root window hosts Profile 0 (legacy partition). Its popups and
    // webview guests attribute to whatever Profile 0 is at lookup time.
    this.#registry.setRootWebContentsId(this.#window.webContents.id);
    this.#watchDescendants(this.#window.webContents, {
      root: true,
      loadTarget: this.#window.webContents,
      activate: () => this.#activate(this.#profilesManager.getLegacyProfile()?.id),
    });
    // Seed the cached root profile id; afterwards the add/remove handlers
    // keep it current, so resolution never touches the settings store
    // (electron-store re-reads its JSON file on every access — too costly
    // for the per-badge-tick hot path Phase 2 puts lookups on).
    this.#registry.setRootProfileId(
      this.#profilesManager.getLegacyProfile()?.id ?? null
    );

    this.#handlers = {
      add: (profile) => this.#onAdd(profile),
      update: (profile) => this.#onUpdate(profile),
      switch: (profile, options) => this.#onSwitch(profile, options),
      remove: (result) => this.#onRemove(result),
    };
    this.#profilesManager.on("add", this.#handlers.add);
    this.#profilesManager.on("update", this.#handlers.update);
    this.#profilesManager.on("switch", this.#handlers.switch);
    this.#profilesManager.on("remove", this.#handlers.remove);

    this.#resizeHandler = () => this.#applyBoundsToAll();
    this.#window.on("resize", this.#resizeHandler);

    // Maximize/restore/fullscreen change the content size without a `resize`
    // the views reliably act on under X11 (#2947), and the window-state events
    // themselves still report the old content size. The contentView's
    // `bounds-changed` fires once the new size is in effect.
    this.#boundsSource = this.#window.contentView;
    this.#boundsSource.on("bounds-changed", this.#resizeHandler);

    // When the window regains focus (e.g. after a keyboard layout switch on
    // X11), keyboard focus otherwise falls back to the root webContents,
    // which is Profile 0, while another profile is shown (#3064). Leave it
    // alone while the switcher dropdown is open: it closes on blur.
    this.#focusHandler = () => {
      if (!this.#chromeExpanded) this.#focusActive();
    };
    this.#window.on("focus", this.#focusHandler);

    // Only act on events from our own pill's webContents. Returns once the
    // bounds are applied so the renderer can await before revealing the
    // dropdown (avoids a first-open clip while the view is still pill-sized).
    this.#setExpandedHandler = (event, expanded) => {
      if (!this.#chromeView || event.sender !== this.#chromeView.webContents) {
        return;
      }
      this.#chromeExpanded = !!expanded;
      this.#applyChromeBounds();
      this.#raiseChrome();
      // A load while the dropdown was open skipped its focus (see
      // #createView), so hand focus back to the active profile on close.
      // Only while the window is focused, so a blur-driven close does not
      // pull focus back into the app.
      if (!this.#chromeExpanded && this.#window.isFocused()) this.#focusActive();
    };
    // Grow the view to full-window while the dropdown is open (so the scrim
    // covers the app and the dropdown isn't clipped), shrink back to the
    // corner pill on close; the renderer toggles this on dropdown open/close.
    ipcMain.handle("profile-switcher-set-expanded", this.#setExpandedHandler);

    // Bootstrap-on-navigate: a fresh-install user launches with the
    // legacy partition empty, so the startup bootstrap sees no cookies
    // and skips. Once they complete the in-window login, the partition
    // gains cookies but Profile 0 has not been registered, so the
    // Profiles → Switch to submenu sits empty. Re-running the bootstrap
    // on every navigation that lands on a Teams URL closes that gap:
    // the moment the user reaches Teams post-login, Profile 0 gets
    // registered, the menu rebuilds via ProfilesManager's `add` event,
    // and the user sees their account in Switch-to without restarting.
    //
    // Filtering by destination URL matters — `login.microsoftonline.com`
    // and other pre-auth pages set their own cookies on the partition,
    // which would falsely trip the cookies-only bootstrap heuristic. We
    // only act on landings on a Teams hostname, which is where a real
    // post-login session ends up.
    //
    // Cost is one URL parse per top-level navigation, plus one cookie
    // read per Teams-URL landing. Once Profile 0 exists,
    // `bootstrapProfileZeroIfNeeded` short-circuits on its guard and
    // the cookie read is skipped.
    this.#navigationHandler = (_event, url) => {
      if (!isTeamsNavigationUrl(url)) return;
      this.bootstrapProfileZeroIfNeeded().catch((error) => {
        console.warn(
          "[ProfileViewManager] Bootstrap-on-navigate failed",
          { message: error.message }
        );
      });
    };
    this.#window.webContents.on("did-navigate", this.#navigationHandler);

    // Tear down on window close so the WebContentsView instances and the
    // ProfilesManager listeners do not outlive the window. `once` because
    // the window is destroyed after the event fires.
    this.#window.once("closed", () => this.dispose());

    // Materialize views for any pre-existing non-legacy profiles. Hide
    // them all initially; the active profile is shown below if applicable.
    for (const profile of this.#profilesManager.list()) {
      if (profile.partition !== LEGACY_PARTITION) {
        this.#createView(profile);
      }
    }

    const active = this.#profilesManager.getActive();
    if (active) this.#showActive(active);

    // Create the switcher pill LAST so it sits above the active profile view.
    // From here on, every #showActive re-raises it (adding a profile view
    // would otherwise paint over it).
    this.#createChromeView();
    // A link whose profile has no view any more is dropped.
    this.#launchLink = null;
  }

  /** Return the live WebContents for the currently selected Teams profile. */
  getActiveWebContents() {
    const active = this.#profilesManager.getActive();
    if (!active || active.partition === LEGACY_PARTITION) {
      return this.#window?.webContents && !this.#window.webContents.isDestroyed()
        ? this.#window.webContents
        : null;
    }
    const view = this.#views.get(active.id);
    const webContents = view?.webContents;
    if (webContents && !webContents.isDestroyed()) return webContents;
    return null;
  }

  /**
   * Bootstrap Profile 0 from the legacy `persist:teams-4-linux` partition
   * if (a) no profiles exist yet and (b) the legacy partition has cookies.
   * The cookies-only heuristic catches every realistic warm-Teams session
   * while keeping the check to a single async call (ADR-020 § "First-run
   * bootstrap"; design decision logged in plans/feature-phase1c-multi-account.md).
   *
   * Idempotent and re-entrancy-safe. Two guards protect concurrent
   * callers — `did-navigate` can fire several times in rapid succession
   * during a login redirect chain, and the `await` on `cookies.get()`
   * yields the event loop between the `hasLegacyProfile` check and the
   * `bootstrapLegacyProfile()` call, so a sync-only guard is not enough:
   *
   *   1. `hasLegacyProfile` short-circuits on the cheap synchronous case
   *      (Profile 0 already registered) so we don't even queue the
   *      cookie read.
   *   2. `#bootstrapInFlight` short-circuits on the async case (one
   *      caller has passed the sync guard and is awaiting cookies; any
   *      other caller that arrives before the await resolves bails out).
   *
   * Both callers (the one-shot from `onAppReady` and the `did-navigate`
   * listener wired in `initialize()`) are wrapped by these guards.
   */
  async bootstrapProfileZeroIfNeeded() {
    // Profile 0 was just removed, and its login cookies may still be there.
    if (this.#rootIsBlank) return null;

    // Sync guard: skip if a legacy-partition profile already exists.
    // Checking for the legacy partition specifically (rather than "any
    // profile exists") means a user who already added other profiles
    // before Profile 0 was captured still gets it registered on the next
    // navigation — important because the old "no profiles" guard could
    // leave the legacy login permanently orphaned after a fresh-install
    // user added their second account first.
    const hasLegacyProfile = this.#profilesManager
      .list()
      .some((p) => p.partition === LEGACY_PARTITION);
    if (hasLegacyProfile) return null;

    // Async guard: another caller is between the cookie await and the
    // bootstrap call. Skip rather than racing — they'll add Profile 0
    // and the next did-navigate (if any) will see hasLegacyProfile.
    if (this.#bootstrapInFlight) return null;
    this.#bootstrapInFlight = true;

    try {
      let cookies;
      try {
        cookies = await session
          .fromPartition(LEGACY_PARTITION)
          .cookies.get({});
      } catch (error) {
        console.warn(
          "[ProfileViewManager] Failed to read legacy cookies; skipping bootstrap",
          { message: error.message }
        );
        return null;
      }

      if (this.#rootIsBlank) return null; // removed during the read

      if (!hasAuthCookie(cookies)) {
        console.debug(
          "[ProfileViewManager] Legacy partition has no auth cookies; bootstrap skipped"
        );
        return null;
      }

      const profile = this.#profilesManager.bootstrapLegacyProfile();
      console.info("[ProfileViewManager] Bootstrapped Profile 0", {
        id: profile.id,
      });
      return profile;
    } finally {
      this.#bootstrapInFlight = false;
    }
  }

  dispose() {
    if (!this.#initialized) return;
    if (this.#handlers) {
      this.#profilesManager.off("add", this.#handlers.add);
      this.#profilesManager.off("update", this.#handlers.update);
      this.#profilesManager.off("switch", this.#handlers.switch);
      this.#profilesManager.off("remove", this.#handlers.remove);
      this.#handlers = null;
    }
    if (this.#setExpandedHandler) {
      ipcMain.removeHandler("profile-switcher-set-expanded");
      this.#setExpandedHandler = null;
    }
    if (this.#resizeHandler) {
      this.#window.removeListener("resize", this.#resizeHandler);
      this.#boundsSource.removeListener("bounds-changed", this.#resizeHandler);
      this.#boundsSource = null;
      this.#resizeHandler = null;
    }
    if (this.#focusHandler) {
      this.#window.removeListener("focus", this.#focusHandler);
      this.#focusHandler = null;
    }
    if (this.#navigationHandler) {
      this.#window.webContents.removeListener(
        "did-navigate",
        this.#navigationHandler
      );
      this.#navigationHandler = null;
    }
    for (const profileId of this.#views.keys()) {
      this.#destroyView(profileId);
    }
    if (this.#chromeView) {
      try {
        this.#window.contentView.removeChildView(this.#chromeView);
      } catch {
        // Already detached; ignore.
      }
      if (!this.#chromeView.webContents.isDestroyed()) {
        this.#chromeView.webContents.close();
      }
      this.#chromeView = null;
    }
    this.#registry.clear();
    this.#viewMeta.clear();
    this.#descendants.clear();
    this.#rootDescendants.clear();
    this.#viewGoneListeners.clear();
    this.#initialized = false;
  }

  // --- Profile attribution (Phase 2 foundation) ------------------------

  /**
   * Resolve a webContents to the id of the profile that owns it: a profile
   * view, the root window's Profile 0, or any popup / webview guest either
   * of them spawned (tracked recursively). Returns null for unattributed
   * senders: the switcher pill, dialog windows, and the root window or its
   * descendants while Profile 0 does not exist (pre-bootstrap, or after its
   * removal). Null means "unattributed", never "safe to ignore".
   * @param {Electron.WebContents} webContents
   * @returns {string|null}
   */
  resolveProfileId(webContents) {
    if (!webContents || typeof webContents.id !== "number") return null;
    return this.#registry.resolveProfileId(webContents.id);
  }

  /**
   * Root window or a registered profile view — never a popup or webview
   * guest: only the main Teams SPA's title carries the real unread count
   * (a popup's scrapes to 0 and must not overwrite it).
   * @param {Electron.IpcMainEvent|Electron.IpcMainInvokeEvent} event
   */
  isPrimaryProfileSurface(event) {
    const senderId = event?.sender?.id;
    if (typeof senderId !== "number") return false;
    if (senderId === this.#window.webContents.id) return true;
    // Live #views, not #viewMeta — meta is retained after a self-destroy
    // and would keep a dead sender "primary".
    for (const view of this.#views.values()) {
      if (view.webContents?.id === senderId) return true;
    }
    return false;
  }

  /** A view died outside removal (removal has ProfilesManager's "remove"). */
  onProfileViewGone(callback) {
    this.#viewGoneListeners.add(callback);
  }

  /**
   * Resolve an IPC event straight to the sender's full profile record.
   * Null under the same contract as {@link resolveProfileId}, plus when the
   * mapped profile record no longer exists in the store.
   * @param {Electron.IpcMainEvent|Electron.IpcMainInvokeEvent} event
   * @returns {object|null}
   */
  getProfileFor(event) {
    return this.#registry.getProfileFor(event);
  }

  // --- Event handlers --------------------------------------------------

  #onAdd(profile) {
    // Profile 0 (legacy partition) lives on the root window; no overlay
    // needed — but its arrival (first-run bootstrap) is what makes root-
    // window senders attributable. Other profiles get a WebContentsView.
    // Either way the pill must re-render to show the new profile.
    if (profile.partition === LEGACY_PARTITION) {
      this.#registry.setRootProfileId(profile.id);
    } else {
      this.#createView(profile);
    }
    this.#pushSwitcherState();
  }

  #onUpdate(profile) {
    // A changed URL does not reload the view, so the old origin stays.
    this.#viewMeta.get(profile.id)?.startOrigins.add(this.#originFor(profile));
    this.#pushSwitcherState();
  }

  #onSwitch(profile, options) {
    this.#showActive(profile, options);
    this.#pushSwitcherState();
  }

  #onRemove({ removedId, activeId }) {
    // Read before the root profile id is re-derived below.
    if (this.resolveProfileId(this.#window.webContents) === removedId) {
      void this.#signOutRootWindow();
    } else {
      this.#destroyView(removedId, { clearStorage: true });
    }
    // Re-derive the cached root profile id: removing Profile 0 must make
    // root-window senders unattributed again. One settings read on a rare
    // event, keeping the lookup path I/O-free.
    this.#registry.setRootProfileId(
      this.#profilesManager.getLegacyProfile()?.id ?? null
    );
    if (activeId) {
      const next = this.#profilesManager
        .list()
        .find((p) => p.id === activeId);
      if (next) this.#showActive(next);
    } else {
      this.#hideAllOverlays();
      this.#raiseChrome();
      this.#setTitleOverride(null);
      this.#loadBlankRootIfShown();
    }
    // The removed profile's auth state goes with it: no row to mark anymore.
    delete this.#switcherAuthState[removedId];
    this.#pushSwitcherState();
    this.#pushSwitcherAuthState();
  }

  // Profile 0 has no view to destroy: it lives on the root window, which stays.
  // So removing it ends its page and clears its storage. The page goes first,
  // because a running Teams could write its tokens back after the clear. The
  // root window then stays blank behind the active profile: loading Teams there
  // would let an automatic sign-in bring the account straight back.
  async #signOutRootWindow() {
    const { webContents } = this.#window;
    this.#rootIsBlank = true;
    this.#rootIsClearing = true;
    // `app.partition` can put the root window on another session than the one
    // the bootstrap reads its cookies from.
    const sessions = new Set([
      webContents.session,
      session.fromPartition(LEGACY_PARTITION),
    ]);
    for (const child of this.#rootDescendants.values()) {
      if (!child.isDestroyed()) child.close();
    }
    // Teams objects to unloading during a call. The removal is already
    // confirmed, and closing a profile view does not ask either.
    const allowUnload = (event) => event.preventDefault();
    webContents.on("will-prevent-unload", allowUnload);
    // Another navigation can interrupt the load, and Teams would keep running.
    const pageHasEnded = () => webContents.isDestroyed() || webContents.getURL() === "about:blank";
    await this.#loadFirstPage(webContents, "about:blank");
    for (let retry = 0; retry < BLANK_RETRIES && !pageHasEnded(); retry += 1) {
      // Until that navigation is through, a new load fails at once.
      await new Promise((resolve) => setTimeout(resolve, BLANK_RETRY_DELAY_MS));
      // The window can close during the wait.
      if (!pageHasEnded()) await this.#loadFirstPage(webContents, "about:blank");
    }
    if (!pageHasEnded()) {
      console.warn("[ProfileViewManager] Profile 0's page did not end before its storage was cleared");
    }
    if (!webContents.isDestroyed()) {
      webContents.removeListener("will-prevent-unload", allowUnload);
      // Going back would load the removed account's Teams again.
      webContents.navigationHistory.clear();
      // The root window takes the focus when it navigates.
      if (!this.#chromeExpanded && this.#window.isFocused()) this.#focusActive();
    }
    // All of them: Teams must not load while one is still being cleared.
    const results = await Promise.allSettled(
      Array.from(sessions, clearProfileSession).flat()
    );
    for (const { reason } of results.filter((r) => r.status === "rejected")) {
      console.warn("[ProfileViewManager] Clearing the data of Profile 0 failed", {
        message: reason?.message,
      });
    }
    this.#rootIsClearing = false;
    this.#loadBlankRootIfShown();
  }

  /** Whether the root window is blank because Profile 0 was removed. */
  isRootBlank() {
    return this.#rootIsBlank;
  }

  // With no live view over it, a blank root window needs Teams again.
  #loadBlankRootIfShown() {
    if (!this.#rootIsBlank || this.#rootIsClearing || this.#window.isDestroyed()) return;
    if (this.#views.has(this.#profilesManager.getActive()?.id)) return;
    this.#rootIsBlank = false;
    void this.#loadFirstPage(this.#window.webContents, this.#config.app.url);
  }

  // --- View lifecycle --------------------------------------------------

  #createView(profile) {
    const view = new WebContentsView({
      webPreferences: {
        partition: profile.partition,
        preload: path.join(__dirname, "..", "browser", "preload.js"),
        plugins: true,
        spellcheck: true,
        webviewTag: false,
        // Every profile view stays attached (hidden while inactive, #3057),
        // so a background profile's navigation must not take keyboard focus
        // from the visible one. #showActive focuses the active view instead.
        focusOnNavigation: false,
        // SECURITY: matches the root window's webPreferences
        // (browserWindowManager.js). Required for Teams DOM access via
        // ReactHandler; compensated by IPC validation.
        contextIsolation: false,
        nodeIntegration: false,
        sandbox: false,
        // Same WebAuthn backend flag as the root window (backendStatus.js).
        additionalArguments: webauthnBackend.rendererArguments(this.#config),
      },
    });

    // Rebind the in-app screen-share picker on this profile's session.
    // `setDisplayMediaRequestHandler` is per-session and the root window's
    // binding does not carry across to profile partitions (#2529).
    this.#bindDisplayMediaHandler(view.webContents.session);
    // msal.cache.encryption must stay persistent on every profile session or
    // the account signs in again after each restart (#3183).
    keepMsalEncryptionCookiePersistent(view.webContents.session, this.#config);
    const startOrigins = new Set([this.#originFor(profile)]);
    bindProfileRequestHandlers(
      view.webContents.session,
      this.#config,
      this.#customBackground,
      startOrigins
    );
    this.#bindWindowOpenHandler(view.webContents, view.webContents, () =>
      this.#activate(profileId)
    );
    this.#bindNavigationGuard(view.webContents);
    // The root window injects the screen-sharing script on every
    // did-finish-load of its own webContents; profile views need the same,
    // or a share from a second profile runs with Teams' raw constraints
    // (audio kept, no preview relay) (#2979).
    view.webContents.on("did-finish-load", () => {
      if (
        reloadIfSignedOut(
          view.webContents,
          this.#urlFor(profile),
          this.#config.platform.chromeUserAgent
        )
      ) {
        return;
      }
      this.#onViewDidFinishLoad(view.webContents);
    });
    // Only the active profile's title reaches the window (#3068).
    view.webContents.on("page-title-updated", (_event, title) => {
      if (this.#profilesManager.getActive()?.id === profileId) {
        this.#setTitleOverride(title);
      }
    });

    const wcId = view.webContents.id;
    const profileId = profile.id;
    this.#views.set(profileId, view);
    this.#viewMeta.set(profileId, {
      wcId,
      partition: profile.partition,
      startOrigins,
    });
    this.#registry.register(wcId, profileId);
    // Full symmetric cleanup when the webContents dies outside profile
    // removal (a page can destroy its own webContents): drop the view AND
    // the attribution mapping, so a later remove/dispose of this profile
    // doesn't tear down through a dead view. Idempotent with #destroyView.
    // #viewMeta is deliberately retained: the profile record still exists,
    // and a later remove must clear the partition's storage (ADR-020 remove
    // contract) even though the view is gone.
    view.webContents.once("destroyed", () => {
      // Every view stays attached (#3057), so detach the dead one too.
      try {
        this.#window.contentView.removeChildView(view);
      } catch {
        // Window already gone; nothing to detach from.
      }
      // On the removal path #destroyView has already dropped the view from
      // #views before close() — the delete returns false and the listeners
      // stay silent (removal is observable via ProfilesManager's "remove").
      // Only a SELF-destroyed view (still tracked here) notifies.
      const wasTracked = this.#views.delete(profileId);
      this.#registry.unregister(wcId);
      this.#teardownDescendants(profileId);
      // Profile 0 now shows through, so hand the title back to it (#3068).
      if (this.#profilesManager.getActive()?.id === profileId) {
        this.#setTitleOverride(null);
        this.#loadBlankRootIfShown();
      }
      if (!wasTracked) return;
      for (const callback of this.#viewGoneListeners) {
        try {
          callback(profileId);
        } catch (error) {
          console.warn("[ProfileViewManager] view-gone listener failed", {
            message: error.message,
          });
        }
      }
    });
    // Attribute anything this view spawns to its profile. A popup shares the
    // view's partition but not its preload: Electron 45 gives it none, with a
    // sandbox and context isolation (ADR-035); a <webview> guest has its own,
    // but it lives inside this profile's surface, so its IPC still belongs to
    // this profile.
    this.#watchDescendants(view.webContents, {
      profileId,
      loadTarget: view.webContents,
      activate: () => this.#activate(profileId),
    });
    this.#applyBounds(view);

    // Attach now and keep attached, hidden until shown. On Linux, a view
    // that loads Teams while detached and is attached later paints but never
    // receives input (Electron 42.11+/43, reproduced under Xvfb with real
    // X11 input); toggling visibility on an attached view does not hit it
    // (#3057). Re-raise the pill so the new view does not cover it.
    view.setVisible(false);
    this.#window.contentView.addChildView(view);
    this.#raiseChrome();
    // focusOnNavigation is off, so give the active profile focus once its
    // page has loaded (startup, reloads), unless the switcher dropdown is
    // open: it closes on blur.
    view.webContents.on("did-finish-load", () => {
      if (
        !this.#chromeExpanded &&
        this.#profilesManager.getActive()?.id === profileId
      ) {
        view.webContents.focus();
      }
    });

    // Main wires the view into auth recovery and starts cleaning its session's
    // expired auth cookies. Not waited for: Chromium never sends an expired
    // cookie, and holding the first load would open a gap in which a deep link
    // aimed at this view could be overwritten by it.
    void this.#onViewCreated(view.webContents, profileId);
    const launchUrl = this.#launchUrlFor(profile.id);
    if (launchUrl) {
      this.#loadLaunchLink(view.webContents, launchUrl);
    } else {
      void this.#loadFirstPage(view.webContents, this.#urlFor(profile));
    }
  }

  // A launch link used to go through the root window's ConnectionManager,
  // which waits for the network, tolerates the launcher's ERR_ABORTED redirect
  // and retries a real failure when the network returns (resume, did-fail-load).
  // The view takes the same path, one manager per view (started once, so
  // retries never stack), stopped when the view is destroyed. The manager only
  // needs a window-like shell around the view's webContents.
  #loadLaunchLink(webContents, url) {
    const connection = this.#createConnectionManager();
    const { id } = webContents;
    const handedOver = this.#linkGenerations.get(id) ?? 0;
    webContents.once("destroyed", () => {
      connection.cleanup();
      this.#linkGenerations.delete(id);
    });
    connection.start(url, {
      // A newer link that opened in this view while the manager waited for the
      // network must not be undone by this older one.
      isStale: () => (this.#linkGenerations.get(id) ?? 0) !== handedOver,
      window: {
        webContents,
        isDestroyed: () => webContents.isDestroyed(),
        setTitle: () => {},
        reload: () => webContents.reload(),
        loadURL: (target, options) => webContents.loadURL(target, options),
      },
      config: this.#config,
    });
  }

  // Fire-and-forget first load of an ordinary profile page. Teams' launcher
  // page redirects in the page, which can reject loadURL with ERR_ABORTED, the
  // navigation guard can cancel a navigation (ERR_FAILED), and the process-wide unhandledRejection handler exits on anything it cannot
  // classify. So the failure is handled here: only the error code is logged,
  // never the error or the URL. No retry: a profile's start page is reloaded by
  // the user or by the sign-in flow, unlike a launch link, which is spent.
  async #loadFirstPage(webContents, url) {
    try {
      await webContents.loadURL(url, { userAgent: this.#config.platform.chromeUserAgent });
    } catch (error) {
      console.debug("[ProfileViewManager] First load interrupted", {
        code: error?.code ?? error?.errno,
      });
    }
  }

  /**
   * Holds a launch link for its profile's first load, so an app started with a
   * link opens it in that profile, active or not, rather than on the root
   * window. Must be called before `initialize()`, which drops the link when it
   * ends.
   *
   * @param {string} url - An https URL
   * @param {string} profileId - The profile the link belongs to
   */
  setLaunchUrl(url, profileId) {
    this.#launchLink = isHttpsUrl(url) ? { url, profileId } : null;
  }

  // The launch link, when this is its profile's view and one is waiting. Never
  // logged: it carries the target.
  #launchUrlFor(profileId) {
    return this.#launchLink?.profileId === profileId ? this.#launchLink.url : null;
  }

  /**
   * Records that a deep link now targets `webContents`, so a launch link still
   * waiting for the network in that view is older than it and is dropped.
   *
   * @param {Electron.WebContents} webContents
   */
  noteDeepLink(webContents) {
    const id = webContents?.id;
    if (typeof id !== "number") return;
    this.#linkGenerations.set(id, (this.#linkGenerations.get(id) ?? 0) + 1);
  }

  /**
   * The Teams URL a webContents' profile is configured with: its own stored
   * https `url`, else the global one. The root window is always the global one.
   *
   * @param {Electron.WebContents} webContents
   * @returns {string}
   */
  getStartUrl(webContents) {
    if (webContents === this.#window?.webContents) return this.#config.app.url;
    const profileId = this.resolveProfileId(webContents);
    const profile = this.#profilesManager.list().find((p) => p.id === profileId);
    return profile ? this.#urlFor(profile) : this.#config.app.url;
  }

  // A URL saved before https was enforced would otherwise load with the full
  // preload (GHSA-58j7-22f8-6xqp); fall back to the Teams URL instead.
  #urlFor(profile) {
    if (!profile.url) return this.#config.app.url;
    if (isHttpsUrl(profile.url)) return profile.url;
    console.warn("[ProfileViewManager] Ignoring a stored profile URL that is not https");
    return this.#config.app.url;
  }

  #originFor(profile) {
    return URL.parse(this.#urlFor(profile))?.origin;
  }

  // Make `profileId` the visible profile (no-op if it already is, or if it
  // no longer exists). Used when a deep link loads into a profile view that
  // may currently be in the background.
  #activate(profileId) {
    if (!profileId) return;
    if (this.#profilesManager.getActive()?.id === profileId) return;
    try {
      this.#profilesManager.switch(profileId);
    } catch (error) {
      console.warn("[ProfileViewManager] activate after deep link failed", {
        message: error.message,
      });
    }
  }

  // Listen for popups and webview guests spawned by `webContents` and
  // attribute them to the same owner. `owner` is { profileId } for a profile
  // view or { root: true } for the root window (Profile 0, whose id is
  // mutable so descendants resolve through the map's root profile id).
  #watchDescendants(webContents, owner) {
    webContents.on("did-create-window", (child, details) => {
      // The root window sets up its own (mainAppWindow/index.js).
      if (!owner.root && isMeetingPopoutRequest(details, this.#config)) {
        setUpMeetingPopout(child.webContents, webContents);
      }
      this.#trackDescendant(child?.webContents, owner, details);
    });
    webContents.on("did-attach-webview", (_event, guest) =>
      this.#trackDescendant(guest, owner)
    );
  }

  // Attribute a child window / webview guest to its owner for its lifetime,
  // give it the same window-open policy (deep links still load into the
  // ORIGINATING view, not the popup), and recurse so grandchildren are
  // covered — `setWindowOpenHandler` and these events are per-webContents,
  // not inherited. Id captured up front — same reasoning as the view itself.
  #trackDescendant(webContents, owner, details) {
    if (!webContents || typeof webContents.id !== "number") return;
    // Requested by Profile 0's page just before its removal ended it.
    if (owner.root && this.#rootIsBlank) {
      webContents.close();
      return;
    }
    const id = webContents.id;
    if (owner.root) {
      this.#registry.registerRootDescendant(id);
      this.#rootDescendants.set(id, webContents);
      webContents.once("destroyed", () => {
        this.#registry.unregisterRootDescendant(id);
        this.#rootDescendants.delete(id);
      });
    } else {
      this.#registry.register(id, owner.profileId);
      let siblings = this.#descendants.get(owner.profileId);
      if (!siblings) {
        siblings = new Map();
        this.#descendants.set(owner.profileId, siblings);
      }
      siblings.set(id, webContents);
      webContents.once("destroyed", () => {
        this.#registry.unregister(id);
        this.#descendants.get(owner.profileId)?.delete(id);
      });
    }
    // The unsandboxed PiP window must stay on about:blank and open nothing, so
    // it gets the lock instead of the profile policy (which allows any URL).
    if (isDocumentPictureInPictureRequest(details, this.#config)) {
      lockDocumentPictureInPictureWindow(webContents);
      return;
    }
    // Likewise the unsandboxed in-app sign-in popup must stay on its sign-in
    // hosts and open nothing. Only the root window's Ctrl+click links create
    // one; profile views keep Electron's default popups.
    if (owner.root && isInAppSignInUrl(details?.url)) {
      lockInAppSignInWindow(webContents);
      return;
    }
    // The root window's meeting pop-outs keep the policy it gave them
    // (mainAppWindow/index.js).
    if (!owner.root || !isMeetingPopoutRequest(details, this.#config)) {
      this.#bindWindowOpenHandler(webContents, owner.loadTarget, owner.activate);
    }
    this.#watchDescendants(webContents, owner);
  }

  // Remove a profile's descendants from attribution and close any that are
  // still alive: a popup left running after its profile is removed would keep
  // an authenticated surface for a deleted account (and its partition is
  // about to be cleared underneath it).
  #teardownDescendants(profileId) {
    const siblings = this.#descendants.get(profileId);
    if (!siblings) return;
    this.#descendants.delete(profileId);
    for (const [id, wc] of siblings) {
      this.#registry.unregister(id);
      if (wc && !wc.isDestroyed?.()) {
        try {
          wc.close();
        } catch {
          // Already going away; ignore.
        }
      }
    }
  }

  #destroyView(profileId, { clearStorage = false } = {}) {
    // Keyed on the creation-time meta, not the live view: if the view's
    // webContents destroyed itself earlier (see #createView), the view entry
    // is already gone but the removal contract below must still run.
    const view = this.#views.get(profileId);
    const meta = this.#viewMeta.get(profileId);
    this.#views.delete(profileId);
    this.#viewMeta.delete(profileId);
    if (!view && !meta) return;
    if (meta) this.#registry.unregister(meta.wcId);
    this.#teardownDescendants(profileId);

    if (view) {
      try {
        this.#window.contentView.removeChildView(view);
      } catch {
        // View may not be currently attached; ignore.
      }
    }

    // Clear the partition's storage so a re-added profile with the same
    // name does not see the previous tenant's data. ADR-020 § "Remove a
    // profile" requires this destructive clear; UI confirmation is the
    // caller's responsibility (Phase 1c.2 dialog). Resolved from the cached
    // partition string, never through the view's webContents — that may be
    // gone if the page destroyed it. Only on removal: dispose() runs on every
    // window close, and clearing there signed every secondary profile out on
    // each restart (#3183).
    if (clearStorage && meta?.partition) {
      for (const cleared of clearProfileSession(session.fromPartition(meta.partition))) {
        cleared.catch((error) =>
          console.warn(
            "[ProfileViewManager] Clearing the data of a removed profile failed",
            { profileId, message: error.message }
          )
        );
      }
    }

    const wc = view?.webContents;
    if (wc && !wc.isDestroyed()) {
      wc.close();
    }
  }

  #showActive(profile, { focus = true } = {}) {
    // Focusing a webContents also raises a background or minimised window on
    // X11. Without it the window's own focus event focuses the active view.
    const takeFocus = focus || this.#window.isFocused();
    if (profile.partition === LEGACY_PARTITION) {
      // Profile 0 is the root window; just hide all overlays. The pill
      // stays put (it's not in #views) and is re-raised below.
      this.#hideAllOverlays();
      this.#raiseChrome();
      if (takeFocus) this.#window.webContents.focus();
      this.#setTitleOverride(null);
      return;
    }
    this.#hideAllOverlays();
    const view = this.#views.get(profile.id);
    if (!view) {
      console.warn(
        "[ProfileViewManager] No view for active profile; nothing to show",
        { profileId: profile.id }
      );
      this.#raiseChrome();
      this.#setTitleOverride(null);
      this.#loadBlankRootIfShown();
      return;
    }
    this.#applyBounds(view);
    view.setVisible(true);
    // addChildView on an already attached view only moves it to the top.
    this.#window.contentView.addChildView(view);
    // Re-raise the pill so it stays above the active content.
    this.#raiseChrome();
    if (takeFocus) view.webContents.focus();
    this.#setTitleOverride(view.webContents.getTitle());
  }

  #focusActive() {
    const active = this.#profilesManager.getActive();
    if (!active) return;
    const wc =
      active.partition === LEGACY_PARTITION
        ? this.#window.webContents
        : this.#views.get(active.id)?.webContents;
    if (wc && !wc.isDestroyed()) wc.focus();
  }

  // Hide rather than detach: see #createView (#3057).
  #hideAllOverlays() {
    for (const view of this.#views.values()) {
      view.setVisible(false);
    }
  }

  // --- Bounds ----------------------------------------------------------

  #applyBoundsToAll() {
    for (const view of this.#views.values()) this.#applyBounds(view);
    this.#applyChromeBounds();
  }

  #applyBounds(view) {
    // Profile views fill the whole content area — the switcher is a small
    // bottom-left pill overlay, so nothing is inset.
    const [width, height] = this.#window.getContentSize();
    view.setBounds({ x: 0, y: 0, width, height });
  }

  // --- Switcher pill ---------------------------------------------------

  #createChromeView() {
    // The pill renders our own vanilla HTML/CSS and never touches Teams'
    // DOM, so it can be fully hardened (contextIsolation + sandbox), unlike
    // the profile views which need ReactHandler access.
    const view = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, "..", "profileSwitcher", "preload.js"),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    this.#chromeView = view;
    // Transparent so only the pill (and, while open, the scrim + dropdown)
    // paint; the rest of the view lets the Teams content show through.
    view.setBackgroundColor("#00000000");
    this.#applyChromeBounds();
    this.#window.contentView.addChildView(view);
    view.webContents.loadFile(
      path.join(__dirname, "..", "profileSwitcher", "switcher.html")
    );
    // Push the initial profile state once the renderer is ready. The renderer
    // also pulls state itself on load (via profile-list / profile-get-active),
    // so this is belt-and-suspenders against push/load ordering.
    // Every load, not just the first: unread and auth state are push-only (the
    // pill never pulls them), so a reloaded pill would otherwise lose them.
    view.webContents.on("did-finish-load", () => {
      this.#pushSwitcherState();
      this.#pushSwitcherUnread();
      this.#pushSwitcherAuthState();
    });
  }

  #applyChromeBounds() {
    if (!this.#chromeView) return;
    const [width, height] = this.#window.getContentSize();
    // Dropdown open: cover the whole content area (full-app scrim +
    // click-anywhere dismiss; the upward dropdown is not clipped).
    if (this.#chromeExpanded) {
      this.#chromeView.setBounds({ x: 0, y: 0, width, height });
      return;
    }
    // At rest: a small square flush to the window's bottom-left corner. The
    // pill itself is drawn a few px inside it (see switcher.css).
    const size = Math.min(SWITCHER_PILL_SIZE, width, height);
    this.#chromeView.setBounds({
      x: 0,
      y: Math.max(0, height - size),
      width: size,
      height: size,
    });
  }

  // Re-assert the pill as the topmost child. addChildView on an already
  // attached view moves it to the top of the z-order.
  #raiseChrome() {
    if (!this.#chromeView) return;
    try {
      this.#window.contentView.addChildView(this.#chromeView);
    } catch {
      // View may be mid-teardown; ignore.
    }
  }

  /**
   * Push per-profile unread counts to the pill on its own channel — the full
   * state push re-reads the settings store, which must stay off the
   * per-badge-tick path.
   * @param {Record<string, number>} unread
   */
  updateSwitcherUnread(unread) {
    this.#switcherUnread = unread ?? {};
    this.#pushSwitcherUnread();
  }

  /**
   * Records a profile's auth state from authRecovery and pushes it to the
   * pill (ADR-020). 'ok' clears the entry, so the payload only ever carries
   * profiles that need attention; anything else is passed through as-is.
   * @param {string} profileId
   * @param {string} authState
   */
  updateSwitcherAuthState(profileId, authState) {
    if (!profileId) return;
    if (!authState || authState === "ok") {
      delete this.#switcherAuthState[profileId];
    } else {
      this.#switcherAuthState[profileId] = authState;
    }
    this.#pushSwitcherAuthState();
  }

  #pushSwitcherUnread() {
    if (!this.#chromeView || this.#chromeView.webContents.isDestroyed()) {
      return;
    }
    this.#chromeView.webContents.send("profile-switcher-unread", {
      unreadByProfileId: this.#switcherUnread,
    });
  }

  #pushSwitcherAuthState() {
    if (!this.#chromeView || this.#chromeView.webContents.isDestroyed()) {
      return;
    }
    this.#chromeView.webContents.send("profile-switcher-auth-state", {
      authStateByProfileId: this.#switcherAuthState,
    });
  }

  #pushSwitcherState() {
    if (!this.#chromeView || this.#chromeView.webContents.isDestroyed()) {
      return;
    }
    const active = this.#profilesManager.getActive();
    this.#chromeView.webContents.send("profile-switcher-state", {
      profiles: this.#profilesManager.list(),
      activeId: active ? active.id : null,
      // The Ctrl+Alt+1…5 pinned-profile chords live on the per-window menu
      // (win.setMenu), which does not exist on macOS — don't advertise a
      // shortcut that can never fire there.
      shortcutsAvailable: process.platform !== "darwin",
    });
  }
}

module.exports = ProfileViewManager;
module.exports.SWITCHER_PILL_SIZE = SWITCHER_PILL_SIZE;
