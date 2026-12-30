const {
  shell,
  BrowserWindow,
  app,
  nativeTheme,
  dialog,
  webContents,
  webFrameMain,
  nativeImage,
  ipcMain,
  MessageChannelMain,
} = require("electron");
const { StreamSelector } = require("../screenSharing");
const login = require("../login");
const customCSS = require("../customCSS");
const Menus = require("../menus");
const { SpellCheckProvider } = require("../spellCheckProvider");
const { execFile } = require("node:child_process");
const TrayIconChooser = require("../browser/tools/trayIconChooser");
require("../appConfiguration");
const ConnectionManager = require("../connectionManager");
const ssoPasswordPrefill = require("../ssoPasswordPrefill");
const BrowserWindowManager = require("../mainAppWindow/browserWindowManager");
const deepLinkRouter = require("./deepLinkRouter");
const { createDeepLinkOpener } = require("./deepLinkOpener");
const { createDeepLinkTarget } = require("./deepLinkTarget");
const { createCallRegistry } = require("./callRegistry");
const { SecondaryWindow, isSecondaryWindowEnabled } = require("./secondaryWindow");
const { createMediaReports } = require("./mediaReports");
const attachSecondaryWindowMenu = require("../menus/secondaryWindowMenu");
const { createLaunchLinkHold } = require("./launchLinkHold");
const { resolveLaunchUrl } = require("./protocolLink");
const { isHttpsUrl } = require("../profilesManager");
const { selectRequestedProfile } = require("../profilesManager/profileIdArg");
const os = require("node:os");
const path = require("node:path");
const { installProfileWindowOpenHandler, lockProfileLinkPopup } = require("./profileWindowOpenPolicy");
const {
  buildInAppHosts,
  isAboutBlank,
  isInAppPopup,
  isInAppHostUrl,
  classifyInAppPopup,
} = require("./inAppWindowPolicy");
const { reloadIfSignedOut } = require("./signOutReload");
const { createAuthRecovery } = require("./authRecovery");
const { isSafeExternalUrl, schemeOf } = require("../helpers/externalUrl");
const { promptBeforeUnload } = require("../helpers/leavePrompt");
// Host lists and matchers (including the Microsoft Cloud App Security proxy
// handling) live in helpers/teamsHosts.js.
const {
  isTeamsContentUrl,
  isAuthLoginUrl,
  isAuthCookieDomain,
} = require("../helpers/teamsHosts");
const { keepMsalEncryptionCookiePersistent } = require("./msalCookiePersistence");
const { isUrlPreviewRequest } = require("./urlPreviewBlock");
const { openHiddenAuthWindow } = require("./hiddenAuthWindow");
const { AppTabsManager } = require("../appTabs");
const { setAppTabHosts, registerInAppContents, isInAppContents } = require("../appTabs/registry");
const { createNavigationGuard } = require("../security/navigationGuard");
const {
  inAppLinkWindowOptions,
  isInAppSignInUrl,
  lockInAppSignInWindow,
} = require("./openerWebPreferences");
const {
  isDocumentPictureInPictureRequest,
  documentPictureInPictureWindows,
  registerBackToCall,
  lockDocumentPictureInPictureWindow,
} = require("./documentPictureInPicture");
const {
  isMeetingPopout,
  isMeetingPopoutRequest,
  meetingPopoutResponse,
  setUpMeetingPopout,
} = require("./meetingPopout");

const DEFAULT_SCREEN_SHARING_THUMBNAIL_CONFIG = {
  enabled: true,
  alwaysOnTop: true,
};

let iconChooser;
let appTabs = null;
let intune;
let isControlPressed = false;
// ProfilesManager handle threaded through onAppReady so the Menus
// instance can build the Profiles submenu and react to its events.
let profilesManagerRef = null;
// Counter for tracking about:blank navigation attempts to handle authentication flows.
// Teams sometimes navigates to about:blank during SSO/auth redirects, and we need to
// intercept these and handle them in a hidden window to complete the auth process.
let aboutBlankRequestCount = 0;
// Hosts whose popups open as in-app windows (urlHandling.inAppHosts), built
// once at startup. Empty by default, so Teams popups keep their handling.
let inAppHosts = new Set();
let config;
let window = null;
let appConfig = null;
let customBackgroundService = null;
let streamSelector;
let screenSharingService = null;
let connectionManager = null;
let menus = null;
let browserWindowManager = null;
// Set only with secondaryWindow.enabled (ADR-032).
let secondaryWindow = null;
let mediaReports = null;
let callWindowChangedHook = null;
let callWasInSecondary = false;
let navigationGuard = null;
// Page title of the profile view currently shown over the root window, or
// null while Profile 0 is (see setTitleOverride).
let titleOverride = null;

const isMac = os.platform() === "darwin";

function setupScreenSharing(selectedSource) {
  screenSharingService.setSelectedSource(selectedSource);
  createScreenSharePreviewWindow();
}

// Install the profile-view window-open policy on a webContents (a profile
// view or one of its descendants). Teams deep links load into
// `loadTargetWebContents` — the originating profile view — never the root
// window, which is a different profile. Profile views previously had no
// handler at all; see profileWindowOpenPolicy.js for what is deliberately
// still left on Electron's default and why. Popups on untrusted sites open in
// the default browser instead of sharing the profile's session.
function bindWindowOpenHandler(targetWebContents, loadTargetWebContents, activate) {
  installProfileWindowOpenHandler(targetWebContents, {
    ...(isMeetingPopout(targetWebContents) && {
      openLink: (url) => openLinkFromPopout(url, loadTargetWebContents),
    }),
    config,
    loadTargetWebContents,
    activate,
    allowsLoad: (url) => navigationGuard.allowsLoad(url),
    interceptAuthPopup: (url) => interceptProfileAuthPopup(loadTargetWebContents, url),
    isTrustedLink: sharesTeamsSession,
    openExternally: (url) => openInBrowser({ url }),
    onBlocked: showBlockedNavigationDialog,
  });
}

// A direct Microsoft login popup from a profile whose session recently
// failed (the same correlation as the root window's onNewWindow) recovers
// THAT profile in-app and is denied. `owner` is the profile view the popup
// came from, or one it was opened from. Anything else keeps the policy's
// default.
function interceptProfileAuthPopup(owner, url) {
  if (!isAuthLoginUrl(url)) return false;
  const surface = authRecovery.resolveSurface(owner);
  if (!authRecovery.shouldInterceptPopup(surface)) return false;
  authRecovery.triggerPopupRecovery(surface, "Direct login popup intercepted");
  return true;
}

// Watch a Teams webContents (the root window or a profile view) for
// main-frame navigations away from the trusted sites (navigationGuard.js).
function bindNavigationGuard(targetWebContents) {
  navigationGuard.attach(targetWebContents);
}

const MAX_BLOCKED_DIALOGS = 5;
const blockedDialogOrigins = new Set();

// Tell the user which site the navigation lock stopped, once per origin and at
// most five times per session. The origin is shown on screen only, never logged.
// Not awaited: the navigation was already cancelled, and a dialog the user
// leaves open must not hold anything up.
function showBlockedNavigationDialog(origin) {
  if (blockedDialogOrigins.has(origin) || blockedDialogOrigins.size >= MAX_BLOCKED_DIALOGS) return;
  blockedDialogOrigins.add(origin);
  if (!window || window.isDestroyed()) return;
  try {
    dialog
      .showMessageBox(window, {
        type: "info",
        title: "Navigation blocked",
        message: "The Teams window tried to open a site that is not trusted, and the navigation was blocked.",
        detail:
          `${origin}\n\nIf this is your sign-in site, add it to urlHandling.navigationLock.extraOrigins ` +
          "in config.json and restart the app.",
        buttons: ["OK"],
      })
      .catch(() => {});
  } catch {
    console.warn("[NAV_LOCK] Could not show the blocked navigation dialog");
  }
}

// Register the in-app screen-share picker on a given session. `setDisplayMediaRequestHandler`
// fires only for the session it is bound to, so multi-account profile views (running against
// their own partition session) need their own binding. See #2529.
function bindDisplayMediaHandler(targetSession) {
  targetSession.setDisplayMediaRequestHandler((request, callback) => {
    // The secondary window shares the root session, and the main window may be
    // hidden while it asks.
    const requester = request.frame && webContents.fromFrame(request.frame);
    const parent = secondaryWindow?.owns(requester) ? BrowserWindow.fromWebContents(requester) : window;
    streamSelector.show((source) => {
      if (source) {
        handleScreenSourceSelection(source, callback);
      } else {
        // User canceled - use setImmediate and try-catch to allow retry
        setImmediate(() => {
          try {
            callback({});
          } catch {
            console.debug("[SCREEN_SHARE] User canceled screen selection");
          }
        });
      }
    }, parent);
  });
}

function handleScreenSourceSelection(source, callback) {
  try {
    // Use the picker's source directly instead of re-querying
    // desktopCapturer.getSources(). On Wayland/PipeWire every getSources()
    // call opens a fresh portal session with new source IDs, so an ID from
    // the picker's enumeration never matched a second enumeration and
    // sharing always failed. See #2713 (and #2207 for the original attempt).
    setupScreenSharing(source);
  } catch (error) {
    console.error("[SCREEN_SHARE] Failed to setup screen sharing:", {
      error: error.message,
      sourceId: source?.id,
    });
    setImmediate(() => {
      try {
        callback({});
      } catch {
        console.debug("[SCREEN_SHARE] Failed to complete screen selection callback");
      }
    });
    return;
  }

  // Kept out of the try above so a throwing callback is not mistaken for a
  // setup failure and answered with a second callback.
  try {
    callback({ video: { id: source.id, name: source.name || "" } });
  } catch {
    console.debug("[SCREEN_SHARE] Failed to complete screen selection callback");
  }
}

function createScreenSharePreviewWindow() {
  const startTime = Date.now();

  let thumbnailConfig =
    config?.screenSharing?.thumbnail ?? DEFAULT_SCREEN_SHARING_THUMBNAIL_CONFIG;

  const previewWindow = screenSharingService.getPreviewWindow();
  const activeSource = screenSharingService.getSelectedSource();

  console.debug("[SCREEN_SHARE_DIAG] Preview window creation requested", {
    enabled: thumbnailConfig.enabled,
    alwaysOnTop: thumbnailConfig.alwaysOnTop || false,
    existingWindow: previewWindow && !previewWindow.isDestroyed(),
    activeSource: activeSource,
    timestamp: new Date().toISOString()
  });

  if (!thumbnailConfig.enabled) {
    console.debug("[SCREEN_SHARE_DIAG] Preview window disabled in configuration");
    return;
  }

  // Don't create duplicate windows - this is critical for preventing echo
  if (previewWindow && !previewWindow.isDestroyed()) {
    console.warn("[SCREEN_SHARE_DIAG] Preview window already exists, focusing existing", {
      riskLevel: "MEDIUM - multiple preview windows could cause audio issues",
      action: "focusing existing window instead of creating new",
      windowId: previewWindow.id
    });
    previewWindow.focus();
    return;
  }

  console.debug("[SCREEN_SHARE_DIAG] Creating new preview window", {
    dimensions: "320x180",
    alwaysOnTop: thumbnailConfig.alwaysOnTop || false,
    partition: "persist:teams-for-linux-session"
  });

  const newPreviewWindow = new BrowserWindow({
    width: 320,
    height: 180,
    minWidth: 200,
    minHeight: 120,
    show: false,
    resizable: true,
    alwaysOnTop: thumbnailConfig.alwaysOnTop || false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(
        __dirname,
        "..",
        "screenSharing",
        "previewWindowPreload.js"
      ),
      partition: "persist:teams-for-linux-session",
    },
  });

  screenSharingService.setPreviewWindow(newPreviewWindow);

  const windowId = newPreviewWindow.id;
  console.debug("[SCREEN_SHARE_DIAG] Preview BrowserWindow created", {
    windowId: windowId,
    creationTimeMs: Date.now() - startTime,
    alwaysOnTop: thumbnailConfig.alwaysOnTop || false
  });

  newPreviewWindow.loadFile(
    path.join(__dirname, "..", "screenSharing", "previewWindow.html")
  );

  newPreviewWindow.once("ready-to-show", () => {
    console.debug("[SCREEN_SHARE_DIAG] Preview window ready, showing now", {
      windowId: windowId,
      totalCreationTimeMs: Date.now() - startTime,
      focused: newPreviewWindow.isFocused(),
      visible: newPreviewWindow.isVisible()
    });
    newPreviewWindow.show();
  });

  newPreviewWindow.on("focus", () => {
    console.debug("[SCREEN_SHARE_DIAG] Preview window gained focus", {
      windowId: windowId,
      potentialIssue: "Focus on preview might interfere with main Teams window"
    });
  });

  newPreviewWindow.on("blur", () => {
    console.debug("[SCREEN_SHARE_DIAG] Preview window lost focus", {
      windowId: windowId
    });
  });

  newPreviewWindow.on("closed", () => {
    const closedSource = screenSharingService.getSelectedSource();
    console.debug("[SCREEN_SHARE_DIAG] Preview window closed", {
      windowId: windowId,
      hadActiveSource: !!closedSource,
      closedSource: closedSource
    });
    screenSharingService.setPreviewWindow(null);
    screenSharingService.setSelectedSource(null);
  });
}

// Azure AD / MSAL / SharePoint auth cookie names
const AUTH_COOKIE_NAMES = new Set([
  'ESTSAUTH',
  'ESTSAUTHPERSISTENT',
  'ESTSAUTHLIGHT',
  'SignInStateCookie',
  'AADSSO',
  'buid',
  'fpc',
  'x-ms-gateway-slice',
  'stsservicecookie',
  'CCState',
  'FedAuth',
  'rtFa',
  'msal.cache.encryption',
]);

// Auth cookies preserved during force-clean recovery so the Microsoft
// account chooser stays prefilled after session expiry (issue #2364).
const PRESERVE_ON_RECOVERY = new Set(['ESTSAUTHPERSISTENT']);

/**
 * Checks session cookies for Microsoft auth domains and removes expired
 * or removable auth cookies. When forceCleanAll is true, removes all auth
 * cookies except those in PRESERVE_ON_RECOVERY (e.g. ESTSAUTHPERSISTENT)
 * so the next interactive login can still show the remembered-account banner.
 * @returns {{ cleaned: number, total: number, expired: number }}
 */
async function cleanExpiredAuthCookies(windowSession, forceCleanAll = false) {
  try {
    const allCookies = await windowSession.cookies.get({});
    const nowSeconds = Date.now() / 1000;

    const authCookies = allCookies.filter(cookie => {
      return isAuthCookieDomain(cookie.domain) && AUTH_COOKIE_NAMES.has(cookie.name);
    });

    const expired = authCookies.filter(c => c.expirationDate && c.expirationDate < nowSeconds);
    const cookiesToRemove = forceCleanAll
      ? authCookies.filter(c => !PRESERVE_ON_RECOVERY.has(c.name))
      : expired;

    if (cookiesToRemove.length === 0) {
      console.debug('[AUTH_RECOVERY] Cookie check:', { total: authCookies.length, expired: expired.length });
      return { cleaned: 0, total: authCookies.length, expired: expired.length };
    }

    console.info('[AUTH_RECOVERY] Cleaning auth cookies:', {
      mode: forceCleanAll ? 'force-all' : 'expired-only',
      removing: cookiesToRemove.length,
      total: authCookies.length,
    });

    const results = await Promise.all(cookiesToRemove.map(async (cookie) => {
      try {
        const protocol = cookie.secure ? 'https' : 'http';
        const domain = cookie.domain.startsWith('.') ? cookie.domain.substring(1) : cookie.domain;
        const url = `${protocol}://${domain}${cookie.path || '/'}`;
        await windowSession.cookies.remove(url, cookie.name);
        return true;
      } catch (err) {
        console.warn('[AUTH_RECOVERY] Failed to remove cookie:', { name: cookie.name, error: err.message });
        return false;
      }
    }));
    const removedCount = results.filter(Boolean).length;

    console.info(`[AUTH_RECOVERY] Cleaned ${removedCount}/${cookiesToRemove.length} auth cookies`);
    return { cleaned: removedCount, total: authCookies.length, expired: expired.length };
  } catch (error) {
    console.error('[AUTH_RECOVERY] Cookie check failed:', error.message);
    return { cleaned: 0, total: 0, expired: 0 };
  }
}

// In-app auth recovery (#2622, opt-in): detection, per-surface state and the
// clear-and-reload live in authRecovery.js. Without multi-account the only
// surface is the root window; with it, each profile view is its own surface
// and recovery only ever acts on the one whose session failed (ADR-020).

// Which renderers are in a call (the root window, a profile view, a popup).
// A registry rather than a flag: with profiles, one hang-up must not clear
// another profile's call. `callRegistry.active` is the old boolean.
const callRegistry = createCallRegistry({
  onIdle: () => {
    // The last call left by navigating or being destroyed, with no disconnect
    // event to follow: a link held for it can open now.
    if (deferredDeepLink.pending) deferredDeepLink.release();
    // Same for the screen-lock inhibition, or it would outlive the call.
    browserWindowManager?.releaseScreenLock();
  },
  onLeave: () => checkCallWindow(),
});
const authRecovery = createAuthRecovery({
  getConfig: () => config,
  getSettingsStore: () => appConfig?.settingsStore,
  getRootWebContents: () => window?.webContents ?? null,
  cleanAuthCookies: cleanExpiredAuthCookies,
  showMessageBox: (options) => dialog.showMessageBox(window, options),
  getActiveCallSenderIds: () => callRegistry.activeIds(),
  isRootLeftBlank: () => Boolean(rootBlankCheck?.()),
});

// The root window's login popups (onBeforeRequestHandler, onNewWindow) run
// on its session, so they correlate with and recover the root window only.
// Profile views have their own in bindWindowOpenHandler.
function shouldInterceptAuthPopup() {
  return authRecovery.shouldInterceptPopup(authRecovery.ROOT_SURFACE);
}

function triggerPopupRecovery(context) {
  authRecovery.triggerPopupRecovery(authRecovery.ROOT_SURFACE, context);
}

// A deep link the SPA declined during a call: the fallback reload would end
// the call, so the link waits for the call to end, as auth recovery does.
// Same teardown delay as the queued recovery.
const CALL_TEARDOWN_DELAY_MS = 5000;
// The surface an external link opens on: the root window's webContents unless
// multi-account injects the active profile's (`setDeepLinkTarget`).
const deepLinkTarget = createDeepLinkTarget(() => window.webContents);
const resolveDeepLinkTarget = deepLinkTarget.resolve;

// Brings a webContents' profile to the front (multi-account only; null with the
// flag off, where there is nothing to switch).
let deepLinkActivator = null;
const getDeepLinkActivator = () => deepLinkActivator;

// The Teams URL a webContents' profile is configured with (multi-account only;
// profiles can name their own host). Falls back to the global `url`.
let deepLinkUrlResolver = null;
// Told which webContents each link targets (multi-account only).
let deepLinkTargetedHook = null;
function getDeepLinkTeamsUrl(webContents) {
  try {
    return deepLinkUrlResolver?.(webContents) || config.app.url;
  } catch {
    console.debug('[DEEPLINK] profile URL lookup failed, using the configured URL');
    return config.app.url;
  }
}

const { open: openDeepLink, deferred: deferredDeepLink } = createDeepLinkOpener({
  router: deepLinkRouter,
  getActivator: getDeepLinkActivator,
  getTeamsUrl: getDeepLinkTeamsUrl,
  onTargeted: (webContents) => deepLinkTargetedHook?.(webContents),
  isMultiAccount: () => Boolean(config.multiAccount?.enabled),
  isLeftBlank: (webContents) => webContents === window?.webContents && Boolean(rootBlankCheck?.()),
  resolveTarget: resolveDeepLinkTarget,
  getConfig: () => config,
  // Any call in any profile holds the link: deliberately conservative.
  isCallActive: () => callRegistry.active,
  deferDelayMs: CALL_TEARDOWN_DELAY_MS,
});

// A fire-and-forget load into the Teams window. The load rejects when the page
// redirects it (ERR_ABORTED) or the navigation guard cancels a redirect
// (ERR_FAILED), and the process-wide unhandledRejection handler exits on
// anything it cannot classify, so the failure is handled here. Only the error
// code is logged: the message carries the URL.
function loadInWindow(url) {
  window.loadURL(url, { userAgent: config.platform.chromeUserAgent }).catch((error) => {
    console.debug("[WINDOW] Navigation interrupted", { code: error?.code ?? error?.errno });
  });
}

exports.onAppReady = async function onAppReady(configGroup, customBackground, sharingService, profilesManager = null, isTrustedPage = () => false) {
  appConfig = configGroup;
  config = configGroup.startupConfig;
  navigationGuard = createNavigationGuard({
    config,
    isTrustedPage,
    onBlocked: showBlockedNavigationDialog,
  });
  inAppHosts = buildInAppHosts(config.urlHandling?.inAppHosts);
  customBackgroundService = customBackground;
  screenSharingService = sharingService;
  profilesManagerRef = profilesManager;

  const intuneEnabled = config.auth?.intune?.enabled;
  const intuneUser = config.auth?.intune?.user ?? "";
  if (intuneEnabled) {
    intune = require("../intune");
    await intune.initSso(intuneUser);
  }

  if (config.tray.enabled) {
    iconChooser = new TrayIconChooser(config);

    if (isMac) {
      console.info("Setting Dock icon for macOS");

      // macOS requires >=128x128 for the dock; use the 256x256 asset by default.
      const DEFAULT_MACOS_DOCK_ICON = "assets/icons/icon-256x256.png";
      const dockIconPath = config.tray.icon && config.tray.icon.trim() !== ""
        ? config.tray.icon
        : path.join(config.appPath, DEFAULT_MACOS_DOCK_ICON);

      const icon = nativeImage.createFromPath(dockIconPath);
      const iconSize = icon.getSize();

      if (iconSize.width < 128) {
        console.warn(
          `Unable to set dock icon for macOS, icon size is less than 128x128, current size ${iconSize.width}x${iconSize.height}. Using resized icon.`
        );
        const resizedIcon = icon.resize({ width: 128, height: 128 });
        app.dock.setIcon(resizedIcon);
      } else {
        app.dock.setIcon(icon);
      }
    }
  }

  browserWindowManager = new BrowserWindowManager({
    config: config,
    iconChooser: iconChooser,
    // Lets the startup clear reach every profile partition (#2866).
    profilesManager: profilesManagerRef,
    isAnyCallActive: () => callRegistry.active,
  });

  window = await browserWindowManager.createWindow();
  streamSelector = new StreamSelector(window);

  // Restrict WebRTC ICE candidate gathering to the interface with the default
  // route, preventing secondary interfaces (e.g. an ethernet adapter with no
  // internet gateway) from being advertised, which causes asymmetric STUN
  // replies and drops calls to OnHold.
  if (config.network.webRTCIPHandlingPolicy) {
    console.info(`[WebRTC] IP handling policy applied`);
    window.webContents.setWebRTCIPHandlingPolicy(config.network.webRTCIPHandlingPolicy);
  }

  bindDisplayMediaHandler(window.webContents.session);

  // #2534: the Teams-side script pumps VideoFrames from the active
  // screen-share track through a MessagePort; the preview window reconstructs
  // the stream on the other end via MediaStreamTrackGenerator. This avoids a
  // second getUserMedia/portal call (which on Wayland needs a PipeWire token
  // we cannot reuse) and means one capture feeds both Teams and the preview.
  // The 'screen-sharing-started' / 'screen-sharing-stopped' channels are a
  // broadcast: ScreenSharingService updates internal state, MQTTMediaStatusService
  // publishes to the broker, and this listener wires the MessagePort. Adding
  // another ipcMain.on here is the established pattern, not a duplication.

  registerBackToCall({
    ipcMain,
    activate: (webContents) => deepLinkActivator?.(webContents),
    restore: (sender) => {
      if (secondaryWindow?.owns(sender)) secondaryWindow.open();
      else if (window && !window.isDestroyed()) restoreWindow();
    },
  });

  // Opens the screen-share preview window (if enabled) and connects the
  // Teams renderer to it with a direct MessagePort so a single capture
  // feeds both windows (#2534). One of several listeners on this broadcast
  // channel; see the rationale above.
  ipcMain.on("screen-sharing-started", (event) => {
    if (!window || window.isDestroyed()) return;
    createScreenSharePreviewWindow();
    const previewWindow = screenSharingService.getPreviewWindow();
    if (!previewWindow || previewWindow.isDestroyed()) {
      console.debug("[SCREEN_SHARE_DIAG] No preview window after creation (thumbnail disabled or already destroyed) - skipping port wiring");
      return;
    }
    const postPorts = () => {
      try {
        // The sharing renderer owns the capture and relays the snapshots, so
        // the port must go to it, not to the root window: a share started in
        // a multi-account profile view would otherwise leave the preview with
        // no frame source and paint black (#2979). postPorts can be deferred
        // to the preview window's did-finish-load, so the sender may be gone.
        const sender = event.sender;
        if (!sender || sender.isDestroyed()) {
          console.debug("[SCREEN_SHARE_DIAG] Sharing renderer gone before port wiring - skipping");
          return;
        }
        const { port1, port2 } = new MessageChannelMain();
        sender.postMessage("screen-share-port", null, [port1]);
        previewWindow.webContents.postMessage("screen-share-port", null, [port2]);
        console.debug("[SCREEN_SHARE_DIAG] Posted MessagePort to Teams renderer and preview window");
      } catch (error) {
        console.error("[SCREEN_SHARE_DIAG] Failed to post MessagePort", {
          error: error.message,
        });
      }
    };
    if (previewWindow.webContents.isLoading()) {
      previewWindow.webContents.once("did-finish-load", postPorts);
    } else {
      postPorts();
    }
  });

  connectionManager = new ConnectionManager();

  if (iconChooser) {
    menus = new Menus(window, configGroup, iconChooser.getTrayFile(nativeTheme.shouldUseDarkColors), connectionManager, profilesManagerRef, resolveDeepLinkTarget, getDeepLinkActivator, getDeepLinkTeamsUrl);
    menus.onSpellCheckerLanguageChanged = onSpellCheckerLanguageChanged;
  }

  addEventHandlers();
  initSecondaryWindow();

  // Keep the msal.cache.encryption cookie
  // Run before loading Teams so the cookie gets caught right at the start
  keepMsalEncryptionCookiePersistent(window.webContents.session, config);

  // Clean expired auth cookies before loading Teams to prevent the
  // "We need you to sign in again" stale banner (#2296)
  await cleanExpiredAuthCookies(window.webContents.session);

  // Restore the last persisted auth-failure signal so login-popup
  // correlation survives app restarts (the broken session does).
  authRecovery.restoreFailureSignal();

  // Monitor renderer auth-failure signals. When Teams can't refresh tokens
  // silently (e.g., after overnight idle), it logs InteractionRequired. We
  // detect this, clear stale auth state, and reload to force a clean
  // interactive login. Call state is tracked per renderer (the sender), so a
  // call in one profile never holds back another profile's recovery.
  // Without multi-account every call counts on the root window, as the old
  // single flag did: whichever renderer reports it, the root's navigation
  // resets it. The secondary window's calls are its own, so that reloading the
  // root does not forget them.
  const callSender = (sender) =>
    config.multiAccount?.enabled || secondaryWindow?.owns(sender)
      ? (sender ?? window.webContents)
      : window.webContents;
  app.on('teams-call-connected', (sender) => {
    const caller = callSender(sender);
    const alreadyInCall = callRegistry.activeIds().includes(caller.id);
    callRegistry.connected(caller);
    checkCallWindow();
    authRecovery.onCallConnected(caller);
    // Teams reports the call again whenever its screen renders: once per call, or
    // a window the user closed would come back.
    if (config.secondaryWindow?.openOnCall && caller === window.webContents && !alreadyInCall) {
      secondaryWindow?.open({ focus: false });
    }
  });
  app.on('teams-call-disconnected', (sender) => {
    const caller = callSender(sender);
    callRegistry.disconnected(caller);
    checkCallWindow();
    const recovering = authRecovery.onCallDisconnected(caller);
    if (recovering) {
      // Recovery clears that surface's session and reloads it at the same
      // deadline; a link held for it would be replaced mid-load, so recovery
      // wins. A link held for another profile is unaffected. Without
      // multi-account every link targets the root window, so this is the
      // old unconditional cancel.
      deferredDeepLink.cancelIfFor(recovering);
    }
    if (deferredDeepLink.pending && !callRegistry.active) {
      // Only when no renderer is still in a call: a link held for a profile
      // that is still mid-call keeps waiting for that call.
      console.info('[DEEPLINK] Call ended, opening the deferred link');
      deferredDeepLink.release();
    }
  });
  // Page reload (including renderer crash recovery) resets renderer-side call
  // state: the registry drops the root's entry on the root's own did-navigate,
  // so a missed 'teams-call-disconnected' cannot leave it stuck, and
  // authRecovery.onNavigated drops the root's mid-call state and any queued
  // recovery. Each profile view does the same for itself
  // (authRecovery.addProfileView).
  window.webContents.on('did-navigate', (_event, url) => {
    authRecovery.onNavigated(authRecovery.ROOT_SURFACE, url);
    // The root window moved on: a link still waiting, or released and not yet
    // opened, for the root would land on top of wherever this navigation went.
    // One held for a profile's view is unaffected (and that profile's call
    // stays registered).
    deferredDeepLink.cancelIfFor(window.webContents);
  });
  window.webContents.on('console-message', (event) => {
    authRecovery.onSurfaceMessage(authRecovery.ROOT_SURFACE, event.message, event.sourceId);
  });

  login.handleLoginDialogTry(
    window,
    config.auth.basic.user,
    config.auth.basic.passwordCommand,
    config.auth?.basic?.hosts,
  );

  // With multi-account, a link whose profile is a view is held for that view's
  // first load and the root window starts on its usual page; a link a second
  // instance delivered during the awaits above wins over the launch argument.
  const url = launchLinkHold.startRoot(launchLinkRejected ? null : processArgs(process.argv));
  connectionManager.start(url, {
    window: window,
    config: config,
    isLeftBlank: () => Boolean(rootBlankCheck?.()),
  });

  applyAppConfiguration(config, window);
};

// A link that arrives during startup (the launch argument, or a second
// instance) before its profile's surface exists is held here with that
// profile's id; see `takeColdStartLink`.
const launchLinkHold = createLaunchLinkHold({
  isHttpsUrl,
  viewsReady: () => deepLinkTarget.isInstalled(),
  getRootProfileId: () => profilesManagerRef?.getLegacyProfile()?.id ?? null,
  hasProfile: (id) => profilesManagerRef.list().some((p) => p.id === id),
});

let launchLinkRejected = false;

/**
 * Multi-account: the launch arguments asked for a profile that does not exist,
 * so their link is not opened under another one.
 */
exports.rejectLaunchLink = function rejectLaunchLink() {
  launchLinkRejected = true;
};

// The profile a link arriving now belongs to; null with multi-account off.
function linkOwnerId() {
  if (!config?.multiAccount?.enabled) return null;
  return profilesManagerRef?.getActive()?.id ?? null;
}

/**
 * Multi-account: the profile selected for the launch arguments, recorded before
 * a second instance can select another.
 */
exports.setLaunchLinkOwner = launchLinkHold.setLaunchOwner;

/**
 * Hands over, once, the https link held back for a profile's view and that
 * profile's id, or null when there is none.
 *
 * @returns {{url: string, ownerId: string}|null}
 */
exports.takeColdStartLink = launchLinkHold.take;

/**
 * Stops holding links for a view that will never exist (multi-account is on
 * but its views could not be built), so they go to the root window as usual;
 * a link already held is opened there now.
 */
exports.releaseStartupHold = function releaseStartupHold() {
  const url = launchLinkHold.release();
  if (url && window && !window.isDestroyed()) {
    // The link targets Teams; an app tab on top would hide it.
    appTabs?.showTeams();
    openDeepLink(url, window.webContents).catch(() => {
      console.debug('[DEEPLINK] navigation failed');
    });
  }
};

/**
 * Multi-account: supplies the webContents external links open in (the active
 * profile's). The getter may return null; the root window is the fallback.
 *
 * @param {() => Electron.WebContents|null} getter
 */
exports.setDeepLinkTarget = deepLinkTarget.set;

/**
 * Multi-account: the Teams URL configured for a webContents' profile, which can
 * name its own host. The router accepts that origin when routing a link in page.
 *
 * @param {(webContents: Electron.WebContents) => string} resolve
 */
exports.setDeepLinkUrlResolver = function setDeepLinkUrlResolver(resolve) {
  deepLinkUrlResolver = typeof resolve === 'function' ? resolve : null;
};

/**
 * Multi-account: told which webContents each external link targets, so a launch
 * link still waiting for the network in that view yields to it.
 *
 * @param {(webContents: Electron.WebContents) => void} hook
 */
exports.setDeepLinkTargetedHook = function setDeepLinkTargetedHook(hook) {
  deepLinkTargetedHook = typeof hook === 'function' ? hook : null;
};

let rootBlankCheck = null;

/**
 * Multi-account: tells whether the root window is blank because Profile 0 was
 * removed, so its connection manager does not load Teams there again.
 *
 * @param {() => boolean} check
 */
exports.setRootBlankCheck = function setRootBlankCheck(check) {
  rootBlankCheck = check;
};

/** Multi-account: Return to Teams must not go back to a removed Profile 0. */
exports.forgetMeetingOnRoot = function forgetMeetingOnRoot() {
  menus?.forgetMeetingOnRoot();
};

/**
 * Multi-account: how to bring a webContents' profile to the front, used before
 * a deferred link or Return to Teams navigates a view that may be hidden by
 * then. Must not throw (see `createProfileActivator`).
 *
 * @param {(webContents: Electron.WebContents) => boolean} activate
 */
exports.setDeepLinkActivator = function setDeepLinkActivator(activate) {
  deepLinkActivator = typeof activate === 'function' ? activate : null;
};

function onSpellCheckerLanguageChanged(languages) {
  appConfig.legacyConfigStore.set("platform.spellCheckerLanguages", languages);
}

let allowFurtherRequests = true;

// Feed forwarded renderer window errors into auth-failure detection. Worker
// uncaught errors (e.g. "Uncaught Error: UPR:") arrive via the window-error
// IPC channel rather than console-message, so app/index.js calls this from
// that handler. `filename` is the originating script URL. `sender` is the
// IPC sender's webContents: with multi-account it decides which profile the
// signal belongs to, and a signal no profile owns is dropped.
exports.notifyRendererError = function (message, filename, sender) {
  authRecovery.onRendererError(message, filename, sender);
};

/**
 * Multi-account: attributes auth-recovery signals to profiles from here on.
 * Called once the ProfileViewManager exists, before it creates any view.
 *
 * @param {{resolveProfileId: Function, getStartUrl: Function, getProfileName: Function}} hooks
 */
exports.setAuthRecoveryProfiles = authRecovery.setProfiles;

// Auth-state exposure for the switcher pill (multi-account only): the listener
// receives (profileId, authState) whenever a surface's auth state changes.
exports.setAuthRecoveryAuthStateListener = authRecovery.setAuthStateListener;

/**
 * Multi-account: ProfileViewManager calls this for every profile view it
 * creates. Wires the view into the wake lock and auth recovery, and returns the cleaning of its
 * session's expired auth cookies (never rejects; nothing waits for it).
 *
 * @param {Electron.WebContents} webContents
 * @param {string} profileId
 * @returns {Promise<object>}
 */
exports.onProfileViewCreated = function (webContents, profileId) {
  browserWindowManager.addWakeLockHolder(webContents);
  return authRecovery.addProfileView(profileId, webContents);
};

exports.show = function () {
  window.show();
};

// Restore if minimised, show if hidden to tray, then focus. Used by the
// notification click handler when notifications.electron.clickAction is
// "restore" (issue #2647).
exports.restoreWindow = restoreWindow;

// The tray is created inside Menus during onAppReady; Phase 2's unread
// aggregator attaches to it afterwards. Null when trayIconEnabled is off.
exports.getTray = function () {
  return menus?.tray ?? null;
};

exports.getWindow = function () {
  return window;
};

exports.setCallProfileActivator = function (activate) {
  browserWindowManager?.setProfileActivator(activate, restoreWindow);
};

// Where call shortcuts (mute, leave, ...) go: the secondary window while only it
// holds a call, otherwise the main window.
exports.getCallWindow = getCallWindow;

function getCallWindow() {
  const inMain = window && callRegistry.activeIds().includes(window.webContents.id);
  return (!inMain && secondaryWindow?.windowInCall) || window;
}

// The webContents of the other window while it is in a call too, else null.
// Always null without a secondary window.
exports.getOtherCallWebContents = function (webContents) {
  if (!secondaryWindow || !window || window.isDestroyed()) return null;
  if (!secondaryWindow.owns(webContents)) return secondaryWindow.windowInCall?.webContents ?? null;
  return callRegistry.activeIds().includes(window.webContents.id) ? window.webContents : null;
};

// Whether the other window still has it on, so that one window turning it off is
// not the end of it. Always false without a secondary window.
exports.isCameraOnElsewhere = (webContents) => mediaReports?.isCameraOnElsewhere(webContents) === true;
exports.isSharingElsewhere = (webContents) => mediaReports?.isSharingElsewhere(webContents) === true;

// Run after every change to callRegistry.
function checkCallWindow() {
  if (!secondaryWindow) return;
  const inSecondary = getCallWindow() !== window;
  if (inSecondary === callWasInSecondary) return;
  callWasInSecondary = inSecondary;
  callWindowChangedHook?.();
}

// Called after getCallWindow starts to answer another window.
exports.setCallWindowChangedHook = function (hook) {
  callWindowChangedHook = hook;
};

exports.performIncomingCallAction = function (action) {
  const handled = browserWindowManager?.performIncomingCallAction(action) === true;
  // An accepted call opens in Teams; an app tab on top would hide it.
  if (handled && action !== "DECLINE") appTabs?.showTeams();
  return handled;
};

// Bring Teams in front of any open app tab, for Teams-targeted actions such
// as a notification click.
exports.showTeamsTab = function () {
  appTabs?.showTeams();
};

exports.bindDisplayMediaHandler = bindDisplayMediaHandler;
exports.bindWindowOpenHandler = bindWindowOpenHandler;
exports.bindNavigationGuard = bindNavigationGuard;
exports.injectScreenSharingLogic = injectScreenSharingLogic;
exports.setTitleOverride = setTitleOverride;

exports.setQuickChatManager = function (quickChatManager) {
  if (menus) {
    menus.setQuickChatManager(quickChatManager);
  }
};

// Opens a second launch's link, at most one per 5 s. Returns the surface it was
// opened on, or null when nothing was opened (no link, cooldown, or held).
function openSecondInstanceLink(url) {
  if (!url || !allowFurtherRequests) return null;
  allowFurtherRequests = false;
  setTimeout(() => {
    allowFurtherRequests = true;
  }, 5000);
  // `loadURL` rejects with ERR_ABORTED whenever Teams redirects the
  // navigation it started, and the main process exits on
  // unhandledRejection. The error is dropped rather than logged because it
  // carries the deep link, and with it the recipient or meeting.
  // Resolved here, once, and handed down: the link stays on this surface
  // even if the user switches profile while it waits.
  // Startup gap: the profile's surface is not ready, so the link is held
  // for its first load instead of landing on another profile.
  if (launchLinkHold.offer(url, linkOwnerId())) return null;
  const target = resolveDeepLinkTarget();
  // The link targets Teams; an app tab on top would hide it.
  appTabs?.showTeams();
  openDeepLink(url, target).catch(() => {
    console.debug("[DEEPLINK] navigation failed");
  });
  return target;
}

// No window yet: keep the link for its profile's first load.
function holdLinkForFirstLoad(args) {
  if (!linkOwnerId()) return;
  const url = resolveAllowedLink(args);
  if (url) launchLinkHold.offer(url, linkOwnerId());
}

exports.onAppSecondInstance = function onAppSecondInstance(event, args) {
  console.debug("second-instance started");
  // First, so a link in the same argv resolves to the requested profile. Not
  // subject to the link cooldown below.
  const profileRequest = selectRequestedProfile(args, {
    enabled: Boolean(config?.multiAccount?.enabled),
    profilesManager: profilesManagerRef,
  });
  if (window && !window.isDestroyed()) {
    event.preventDefault();
    // A rejected --profile-id takes its link with it: no load and no cooldown,
    // and a link already held stays held.
    const url = profileRequest === "rejected" ? null : processArgs(args);
    let target = openSecondInstanceLink(url);

    restoreWindow();
    // restoreWindow focuses the root window; a profile's view needs the
    // keyboard focus itself or typing after the link lands goes nowhere.
    // A requested profile's view needs it with or without a link.
    if (profileRequest === "selected") target ??= resolveDeepLinkTarget();
    if (target && target !== window.webContents && !target.isDestroyed()) {
      target.focus();
    }
  } else if (profileRequest !== "rejected") {
    holdLinkForFirstLoad(args);
  }
};

function applyAppConfiguration(config, window) {
  applySpellCheckerConfiguration(config.platform.spellCheckerLanguages, window);

  const certPath = config.auth.clientCertificate.path;
  if (certPath) {
    app.importCertificate(
      {
        certificate: certPath,
        password: config.auth.clientCertificate.password || "",
      },
      (result) => {
        console.info(
          `[CERT] Client certificate loaded, result: ${result}`
        );
      }
    );
  }
  window.webContents.setUserAgent(config.platform.chromeUserAgent);

  if (!config.window.minimized) {
    window.show();
  } else {
    window.hide();
  }

  if (config.development.webDebug) {
    window.openDevTools();
  }
}

function applySpellCheckerConfiguration(languages, window) {
  const spellCheckProvider = new SpellCheckProvider(window);
  if (
    spellCheckProvider.setLanguages(languages).length === 0 &&
    languages.length > 0
  ) {
    // If failed to set user supplied languages, fallback to system locale.
    const systemList = [app.getLocale()];
    if (app.getLocale() !== app.getSystemLocale()) {
      systemList.push(app.getSystemLocale());
    }
    spellCheckProvider.setLanguages(systemList);
  }
}

function onDidFinishLoad(webContents) {
  console.debug("did-finish-load");

  // Skip script injection on Chrome error pages (e.g. chrome-error://chromewebdata/)
  // which appear when navigation fails due to network errors like ERR_NAME_NOT_RESOLVED.
  // Injecting scripts into these pages causes crashes because APIs like
  // navigator.mediaDevices are unavailable.
  const currentUrl = webContents.getURL();
  if (!currentUrl.startsWith("https://")) {
    console.debug(`[CONNECTION] Skipping script injection on non-Teams page: ${currentUrl.split("?")[0]}`);
    return;
  }

  // Profile 0 was just removed and its page is on the way out.
  if (rootBlankCheck?.()) return;

  if (reloadIfSignedOut(webContents, config.app.url, config.platform.chromeUserAgent)) {
    return;
  }

  webContents.executeJavaScript(`
			openBrowserButton = document.querySelector('[data-tid=joinOnWeb]');
			openBrowserButton && openBrowserButton.click();
		`).catch(() => {});
  webContents.executeJavaScript(`
			tryAgainLink = document.getElementById('try-again-link');
			tryAgainLink && tryAgainLink.click()
		`).catch(() => {});

  injectScreenSharingLogic(webContents);

  customCSS.onDidFinishLoad(webContents, config, appConfig.customCSSPath);
  initSystemThemeFollow(config, webContents);
}

// Runs the screen-sharing script (audio stripping, preview relay, stop-button
// monitoring) in the given Teams webContents. Called for the root window here
// and for each multi-account profile view by ProfileViewManager, which
// otherwise shared with Teams' raw constraints (#2979).
function injectScreenSharingLogic(webContents) {
  const fs = require("node:fs");
  const scriptPath = path.join(
    __dirname,
    "..",
    "screenSharing",
    "injectedScreenSharing.js"
  );
  try {
    const script = fs.readFileSync(scriptPath, "utf8");
    const resolutionConfig = config?.screenSharing?.resolution ?? {
      enabled: false,
      mode: "remove",
    };
    const configScript = `globalThis.__tflScreenSharingResolution = ${JSON.stringify(resolutionConfig)};`;
    webContents.executeJavaScript(`${configScript}\n${script}`).catch((err) => {
      console.error("[SCREEN_SHARE] Failed to execute injected script:", err.message);
    });
  } catch (err) {
    console.error("Failed to load injected screen sharing script:", err);
  }
}

const themeFollowers = new WeakSet();

function initSystemThemeFollow(config, webContents) {
  if (!config.appearance.followSystemTheme) return;
  const sendTheme = () => {
    if (webContents.isDestroyed()) return;
    webContents.send("system-theme-changed", nativeTheme.shouldUseDarkColors);
  };
  // Runs on every load, but one listener per window is enough.
  if (!themeFollowers.has(webContents)) {
    themeFollowers.add(webContents);
    nativeTheme.on("updated", sendTheme);
    webContents.once("destroyed", () => nativeTheme.removeListener("updated", sendTheme));
  }
  setTimeout(sendTheme, 2500);
}

function onDidFrameFinishLoad(
  event,
  isMainFrame,
  frameProcessId,
  frameRoutingId
) {
  console.debug("did-frame-finish-load", event, isMainFrame);

  if (isMainFrame) {
    return; // We want to insert CSS only into the Teams V2 content iframe
  }

  const wf = webFrameMain.fromId(frameProcessId, frameRoutingId);
  customCSS.onDidFrameFinishLoad(wf, config, appConfig.customCSSPath);
}

function restoreWindow() {
  if (window.isMinimized()) {
    window.restore();
  } else if (!window.isVisible()) {
    window.show();
  }

  window.focus();
  // A second instance has no user activation, so window.focus() alone can be
  // refused as focus stealing; app.focus() raises the first visible window on
  // X11 (Wayland may only flash the icon, which is the platform's call).
  app.focus();
}

/**
 * Processes command line arguments to extract Teams URLs and protocol handlers,
 * and shows the window when one is found. The matching lives in
 * `resolveLaunchUrl` so it can be tested without Electron.
 *
 * @param {string[]} args - Command line arguments to process
 * @returns {string|null} Processed URL to navigate to, or null if no valid URL found
 */
function processArgs(args) {
  const url = resolveAllowedLink(args);
  if (url) window.show();
  return url;
}

// The app loads this link itself, which no navigation event announces, so the
// navigation lock is asked here (navigationGuard.js, allowsLoad).
function resolveAllowedLink(args) {
  const url = resolveLaunchUrl(args, config);
  return url && navigationGuard.allowsLoad(url) ? url : null;
}

// Microsoft telemetry / beacon hosts that are not required for Teams to
// function. Blocking these at webRequest cancels both the network traffic
// and the downstream sub-frame failure logs they would otherwise produce
// in restricted-network environments. Kept deliberately narrow: anything
// Teams needs to function (teams.cloud.microsoft, *.office.net,
// login.microsoftonline.com, *.trafficmanager.net) is excluded. Start
// with this initial set and expand as new hosts are confirmed safe to
// drop; any new entry must also satisfy `MS_TELEMETRY_FAST_PATH` below
// or the fast-path string must be updated.
const MS_TELEMETRY_HOSTS = [
  'events.data.microsoft.com',
  'browser.events.data.msn.com',
];

// Substring guard cheap-checked before the URL parse below. Every entry
// in `MS_TELEMETRY_HOSTS` must contain this substring so the fast path
// never produces a false negative.
const MS_TELEMETRY_FAST_PATH = 'events.data.';

function isMicrosoftTelemetryHost(url) {
  // Fast path: avoid `new URL(...)` on every HTTPS request. The handler
  // fires for every request matched by `{ urls: ["https://*/*"] }`, so
  // skipping the parse for the overwhelmingly common non-telemetry case
  // is measurable on chat-heavy sessions.
  if (!url?.includes(MS_TELEMETRY_FAST_PATH)) return false;
  try {
    const hostname = new URL(url).hostname;
    return MS_TELEMETRY_HOSTS.some(
      (h) => hostname === h || hostname.endsWith('.' + h)
    );
  } catch {
    return false;
  }
}

function onBeforeRequestHandler(details, callback) {
  if (isMicrosoftTelemetryHost(details.url)
    || (config.platform?.disableUrlPreviews && isUrlPreviewRequest(details.url))) {
    callback({ cancel: true });
    return;
  }

  const customBackgroundRedirect =
    customBackgroundService.beforeRequestHandlerRedirectUrl(details);

  if (customBackgroundRedirect) {
    callback(customBackgroundRedirect);
  } else if (aboutBlankRequestCount < 1) {
    callback({});
  } else if (isInAppRequest(details)) {
    // App tabs and listed windows share the Teams session. Their requests are
    // never Teams' silent sign-in, and diverting one would both break the app
    // page and let Teams' own request through undiverted.
    callback({});
  } else if (details.resourceType === "mainFrame") {
    // A top-level navigation is never the about:blank popup's own request, so
    // it must not be diverted into the hidden child window below. Diverting it
    // cancels the navigation (ERR_BLOCKED_BY_CLIENT) and leaves a blank page,
    // e.g. the guest / number-matching MFA sign-in where the main frame
    // navigates to the authorize URL right after an about:blank popup bumped
    // the counter (#2591). A new top-level navigation also makes any pending
    // interceptions stale, so reset the counter to 0 rather than decrementing
    // it: that way a leftover count cannot divert the new page's sub-resources.
    aboutBlankRequestCount = 0;
    callback({});
  } else if (isAuthLoginUrl(details.url) && shouldInterceptAuthPopup()) {
    // The hidden-window handling below exists for SILENT token refresh. An
    // interactive login can never complete in a window that is hidden and
    // destroyed on ready-to-show — which is why clicking the stale "sign in
    // again" banner appears to do nothing: the click opens an about:blank
    // popup whose login navigation lands here and dies invisibly (it never
    // reaches the isAuthLoginUrl check in onNewWindow, because the URL is
    // still about:blank at window-open time). When the navigation correlates
    // with a broken session (see shouldInterceptAuthPopup), run in-app
    // recovery instead. Reset the counter: recovery reloads the page, so any
    // pending interceptions are stale (#2591 rationale).
    aboutBlankRequestCount = 0;
    triggerPopupRecovery('Login navigation from about:blank popup intercepted');
    callback({ cancel: true });
  } else {
    // Open request in hidden child window for authentication
    openHiddenAuthWindow(
      () => new BrowserWindow({ parent: window, show: false }),
      details.url
    );

    aboutBlankRequestCount -= 1;
    callback({ cancel: true });
  }
}

/**
 * Strips report-only CSP headers for non-Teams domains (#2326).
 *
 * With contextIsolation disabled the shared V8 context erroneously
 * enforces report-only policies as blocking, breaking SSO flows
 * that rely on dynamic code or nonce-less scripts (e.g. Symantec VIP).
 * Report-only headers are safe to strip since they should never block.
 */
function stripCspForAuthPages(responseHeaders, url) {
  if (isTeamsContentUrl(url)) return;

  for (const key of Object.keys(responseHeaders)) {
    if (key.toLowerCase() === 'content-security-policy-report-only') {
      // The host is not logged: it can name a tenant's identity provider.
      console.debug('[CSP] Stripping report-only header from a non-Teams page');
      delete responseHeaders[key];
    }
  }
}

function onHeadersReceivedHandler(details, callback) {
  customBackgroundService.onHeadersReceivedHandler(details);

  stripCspForAuthPages(details.responseHeaders, details.url);

  callback({
    responseHeaders: details.responseHeaders,
  });
}

function onBeforeSendHeadersHandler(detail, callback) {
  if (intune?.isSsoUrl(detail.url)) {
    intune.addSsoCookie(detail, callback);
  } else {
    customBackgroundService.addCustomBackgroundHeaders(detail, callback);

    callback({
      requestHeaders: detail.requestHeaders,
    });
  }
}

// Breadcrumb for diagnosing which shape of popup the "sign in again" banner
// opens (about:blank-then-navigate vs a direct login URL) — the two take
// different paths in onNewWindow and only the direct form can be intercepted
// for recovery. Auth-related popups only, origin only: no path, query, or
// user-specific data is logged.
function logAuthPopupBreadcrumb(url) {
  const isBlank = url.startsWith("about:blank");
  if (!isBlank && !isAuthLoginUrl(url)) return;
  let origin = "about:blank";
  if (!isBlank) {
    try {
      origin = new URL(url).origin;
    } catch {
      origin = "unparseable";
    }
  }
  console.info('[WINDOW_OPEN] Auth-related popup', { origin });
}

// A Teams link clicked in `opener` opens there, except that a meeting link from
// the main window goes to the secondary one when it takes it.
function openTeamsLink(url, opener, fromPopout) {
  if (!config.urlHandling.openMeetupJoinInApp || !navigationGuard.allowsLoad(url)) return;
  if (opener !== window) {
    // A full load would end the call there: route in the page, or wait for its end.
    if (secondaryWindow.windowInCall) {
      openDeepLink(url, opener.webContents).catch(() => console.debug("[SECONDARY_WINDOW] Link not opened"));
    } else {
      secondaryWindow.navigate(url);
    }
  } else if (!secondaryWindow?.openMeeting(url)) {
    if (fromPopout) openLinkFromPopout(url, opener.webContents);
    else loadInWindow(url);
  }
}

// A meeting pop-out belongs to the page running the call, which a load could end.
function openLinkFromPopout(url, callPage) {
  openDeepLink(url, callPage).catch(() => console.debug("[MEETING_POPOUT] Link not opened"));
}

function getWindowIcon() {
  return iconChooser && TrayIconChooser.windowImage(iconChooser.getFile());
}

// `opener` is the window whose page asked: the main one or the secondary one,
// also for a link in one of its meeting pop-outs.
function onNewWindow(details, opener, fromPopout = false) {
  // Must precede the about:blank handling below (auth breadcrumb and deny):
  // the Document PiP replacement opens an about:blank popup that Teams renders
  // its call controls into.
  if (isDocumentPictureInPictureRequest(details, config)) {
    return documentPictureInPictureWindows.windowOpenResponse(details);
  }
  if (isMeetingPopoutRequest(details, config)) {
    return meetingPopoutResponse(getWindowIcon());
  }

  // Must also precede the about:blank deny below: an Outlook "pop out"
  // compose opens about:blank and renders into it through window.opener.
  // Returning here also keeps listed pop-outs from bumping
  // aboutBlankRequestCount, which drives the silent sign-in recovery in
  // onBeforeRequestHandler: a counted pop-out would divert the next request.
  // With appTabs.enabled, a listed page opens as a tab instead of a window.
  // The tabs live in the main window, so a link from the secondary window
  // (ADR-032) opens as a window beside the call instead.
  const inApp = classifyInAppPopup(inAppHosts, details.url, opener.webContents.mainFrame.origin, {
    tabs: Boolean(appTabs) && opener === window,
  });
  if (inApp === "tab") {
    appTabs.open(details.url);
    return { action: "deny" };
  }
  if (inApp === "child-window") {
    // Teams windows are unsandboxed and in-app popups are sandboxed, and on
    // Electron 45 that mismatch drops window.opener (openerWebPreferences.js).
    // An about:blank pop-out, such as Outlook's compose window when Outlook is
    // app.url, would open blank, so it is denied rather than unsandboxed.
    // Pop-outs from a listed window or a tab are sandboxed like their opener.
    if (isAboutBlank(details.url)) {
      console.info("[IN_APP_WINDOWS] Denied an about:blank pop-out from a Teams window");
      return { action: "deny" };
    }
    return inAppPopupResponse();
  }

  logAuthPopupBreadcrumb(details.url);

  if (new RegExp(config.urlHandling.meetupJoinRegEx).test(details.url)) {
    openTeamsLink(details.url, opener, fromPopout);
    return { action: "deny" };
  } else if (
    details.url === "about:blank" ||
    details.url === "about:blank#blocked"
  ) {
    aboutBlankRequestCount += 1;
    return { action: "deny" };
  } else if (isAuthLoginUrl(details.url) && shouldInterceptAuthPopup()) {
    // Teams is opening a direct-URL Microsoft login popup from a session
    // that recently emitted auth-failure signals (see
    // shouldInterceptAuthPopup). Opening login.microsoftonline.com in an
    // external browser completes auth there but Electron never receives the
    // result, so trigger in-app recovery instead: clear stale auth state and
    // reload Teams for a fresh interactive sign-in within the app. (The
    // stale-banner popup is usually about:blank-shaped and is handled in
    // onBeforeRequestHandler; this branch covers the direct-URL form.)
    // Login popups without a correlated failure signal (initial sign-in,
    // consent and step-up prompts, adding an account) keep the original
    // open-externally behaviour via secureOpenLink below.
    triggerPopupRecovery('Direct login popup intercepted');
    return { action: "deny" };
  }

  return secureOpenLink(details, opener);
}

// A custom app.title replaces the trailing "Microsoft Teams" in the window
// title (or is appended when Teams omits it) so multiple instances can be
// told apart in taskbars and Alt+Tab (#3035). The default leaves the page
// title untouched.
function formatWindowTitle(title) {
  const defaultTitle = "Microsoft Teams";
  if (!config.app.title || config.app.title === defaultTitle) return title;
  return title.endsWith(defaultTitle)
    ? title.slice(0, -defaultTitle.length) + config.app.title
    : `${title} - ${config.app.title}`;
}

function onPageTitleUpdated(event, title) {
  window.webContents.send("page-title", title);
  // While another profile's view is shown its title owns the window, so
  // Profile 0's background updates must not replace it (#3068).
  if (titleOverride !== null) {
    event.preventDefault();
    return;
  }
  // The default app.title leaves Electron mirroring document.title.
  const windowTitle = formatWindowTitle(title);
  if (windowTitle !== title) {
    event.preventDefault();
    window.setTitle(windowTitle);
  }
}

// Multi-account: ProfileViewManager passes the active profile view's page
// title, or null when Profile 0 (the root webContents) is shown again. A
// null while Profile 0 already owns the title leaves it alone.
function setTitleOverride(title) {
  if (title === null && titleOverride === null) return;
  titleOverride = title;
  if (!window || window.isDestroyed()) return;
  window.setTitle(formatWindowTitle(title ?? window.webContents.getTitle()));
}

function onNavigationChanged(webContents) {
  if (webContents.navigationHistory) {
    const canGoBack = webContents.navigationHistory.canGoBack();
    const canGoForward = webContents.navigationHistory.canGoForward();
    webContents.send("navigation-state-changed", canGoBack, canGoForward);
  }
}

function onWindowClosed() {
  console.debug("window closed");

  // Close preview window before quitting to prevent race conditions
  const previewWindow = screenSharingService?.getPreviewWindow();
  if (previewWindow && !previewWindow.isDestroyed()) {
    console.debug("[SCREEN_SHARE_DIAG] Closing preview window before app quit");
    previewWindow.close();
    screenSharingService.setPreviewWindow(null);
    screenSharingService.setSelectedSource(null);
  }

  window = null;
  app.quit();
}

// Keeps the unsandboxed PiP window and meeting pop-outs on about:blank
// (documentPictureInPicture.js, meetingPopout.js) and in-app sign-in popups on
// their sign-in hosts (openerWebPreferences.js).
function guardChildWindows(webContents, teamsWindow) {
  webContents.on("did-create-window", (child, details) => {
    if (isDocumentPictureInPictureRequest(details, config)) {
      lockDocumentPictureInPictureWindow(child.webContents);
    } else if (isMeetingPopoutRequest(details, config)) {
      setUpMeetingPopout(child.webContents, webContents);
      child.webContents.setWindowOpenHandler((request) => onNewWindow(request, teamsWindow, true));
      // With that policy it can open the same windows.
      guardChildWindows(child.webContents, teamsWindow);
    } else if (isInAppSignInUrl(details.url)) {
      lockInAppSignInWindow(child.webContents);
    } else {
      onDidCreateWindow(child, details, teamsWindow);
    }
  });
}

// What every window showing Teams on the root session needs: the main window
// and the secondary one. App-wide and per-session handlers are not here.
function bindTeamsWindow(teamsWindow) {
  const { webContents } = teamsWindow;
  webContents.setWindowOpenHandler((details) => onNewWindow(details, teamsWindow));
  bindNavigationGuard(webContents);
  guardChildWindows(webContents, teamsWindow);
  documentPictureInPictureWindows.watchOpener(webContents, config);
  webContents.on("did-finish-load", () => onDidFinishLoad(webContents));
  webContents.on("did-frame-finish-load", onDidFrameFinishLoad);
  webContents.on("before-input-event", (event, input) => onBeforeInput(event, input, webContents));
  webContents.on("did-navigate", () => onNavigationChanged(webContents));
  webContents.on("did-navigate-in-page", () => onNavigationChanged(webContents));
}

function initSecondaryWindow() {
  if (!isSecondaryWindowEnabled(config)) {
    if (config.secondaryWindow?.enabled) {
      console.warn("[SECONDARY_WINDOW] Not available with multiAccount.enabled");
    }
    return;
  }
  mediaReports = createMediaReports(ipcMain);
  screenSharingService.setSharingElsewhereCheck(mediaReports.isSharingElsewhere);
  // Only forgotten, not announced: what a reload of the main window leaves
  // behind is the same without a secondary window.
  const mainWebContents = window.webContents;
  mainWebContents.on("did-navigate", () => mediaReports.drop(mainWebContents));
  secondaryWindow = new SecondaryWindow({
    config,
    createWindow: () => browserWindowManager.createSecondaryWindow(),
    createConnectionManager: () => new ConnectionManager(),
    wire: (teamsWindow) => {
      const { webContents } = teamsWindow;
      if (config.network.webRTCIPHandlingPolicy) {
        webContents.setWebRTCIPHandlingPolicy(config.network.webRTCIPHandlingPolicy);
      }
      webContents.setUserAgent(config.platform.chromeUserAgent);
      bindTeamsWindow(teamsWindow);
      browserWindowManager.addWakeLockHolder(webContents);
      attachSecondaryWindowMenu(teamsWindow, secondaryWindow, config);
      menus?.attachContextMenu(teamsWindow);
    },
    isInCall: (id) => callRegistry.activeIds().includes(id),
    onPageLost: (webContents, wasInCall) => {
      if (wasInCall) {
        app.emit("teams-call-disconnected", webContents);
        browserWindowManager.releaseScreenLock();
      }
      const ended = mediaReports.drop(webContents);
      if (ended.screenSharing) screenSharingService.endSharing();
      else if (ended.preview) screenSharingService.closePreviewWindow();
      app.emit("teams-window-media-ended", ended);
    },
    confirmLeaveCall: (teamsWindow) =>
      dialog.showMessageBoxSync(teamsWindow, {
        type: "question",
        title: "Leave this page?",
        message: "Teams is still busy in this window, probably with a call. Leave anyway?",
        buttons: ["Leave", "Stay"],
        defaultId: 1,
        cancelId: 1,
      }) === 0,
  });
  menus?.setSecondaryWindow(secondaryWindow);
}

// In-app tabs (appTabs.enabled, ADR-038) for the hosts in urlHandling.inAppHosts,
// or null when they are off and listed hosts open as child windows instead.
function createAppTabs() {
  if (!config.appTabs?.enabled) return null;
  // Tabs use the root window's (Profile 0's) session, and profile views fill
  // the content area over the bar (ADR-038), so they wait for a follow-up.
  if (config.multiAccount?.enabled) {
    console.warn("[APP_TABS] appTabs is not supported with multiAccount yet, so listed hosts open as windows from the main account and in the browser from added profiles");
    return null;
  }
  if (inAppHosts.size === 0) {
    console.warn("[APP_TABS] appTabs.enabled is set but urlHandling.inAppHosts is empty, so no link opens as a tab");
    return null;
  }
  setAppTabHosts(inAppHosts);
  const tabs = new AppTabsManager(window, {
    hosts: inAppHosts,
    userAgent: config.platform?.chromeUserAgent,
    // Links leaving an app tab honour urlHandling.defaultHandler, as Teams' do.
    openExternal: (url) => openInBrowser({ url }),
    // Quitting asks tabs with unsaved work first; Stay undoes the quit.
    // Tabs and their popups stay on the listed hosts and the sign-in sites.
    isTrustedLink: isInAppTrustedUrl,
    onBlocked: showBlockedNavigationDialog,
    quitsOnClose: () => Boolean(menus?.quitsOnClose()),
    onQuitCancelled: () => menus?.cancelQuit(),
  });
  // Quit (Clear Storage) asks the app tabs before deleting anything.
  if (menus) menus.confirmTabsClosed = () => tabs.closeAllForQuit();
  return tabs;
}

function addEventHandlers() {
  customBackgroundService.initializeCustomBGServiceURL();

  // After resuming from sleep, check if auth cookies expired during suspend.
  // Electron on Linux lacks OS-level auth brokers (WAM/Keychain) that browsers
  // use to transparently refresh tokens, so we handle expiry ourselves.
  const { powerMonitor } = require("electron");
  // Every live session: the root window's and, with multi-account, each
  // profile view's.
  powerMonitor.on("resume", async () => {
    console.debug('[AUTH_RECOVERY] System resumed, checking auth cookies');
    await authRecovery.cleanAfterResume();
  });

  window.on("page-title-updated", onPageTitleUpdated);
  appTabs = createAppTabs();
  bindTeamsWindow(window);
  window.webContents.session.webRequest.onBeforeRequest(
    { urls: ["https://*/*"] },
    onBeforeRequestHandler
  );
  window.webContents.session.webRequest.onHeadersReceived(
    { urls: ["https://*/*"] },
    onHeadersReceivedHandler
  );
  window.webContents.session.webRequest.onBeforeSendHeaders(
    getWebRequestFilterFromURL(),
    onBeforeSendHeadersHandler
  );
  window.on("closed", onWindowClosed);

  // Pre-fill/advance the Microsoft/federated web login page (no-op unless one
  // of auth.webLogin.user / auth.webLogin.passwordCommand / auth.webLogin.verifyMethod is set).
  ssoPasswordPrefill.attach(window, config);
}

function getWebRequestFilterFromURL() {
  const filter = customBackgroundService.isCustomBackgroundHttpProtocol()
    ? { urls: ["http://*/*"] }
    : { urls: ["https://*/*"] };
  if (intune) {
    intune.setupUrlFilter(filter);
  }

  return filter;
}

function onBeforeInput(event, input, webContents) {
  isControlPressed = input.control;

  if (input.type !== "keyDown") {
    return;
  }
  const history = webContents.navigationHistory;
  if (!history) {
    return;
  }

  // Keyboard history navigation, independent of the Teams DOM. The injected
  // on-screen back/forward controls (navigationButtons.js) break whenever
  // Microsoft restructures the top bar (#2671); these accelerators are the
  // layout-independent fallback. Keys are platform-specific: on macOS,
  // Option(Alt)+Left/Right is the system word-navigation shortcut inside text
  // fields, so stealing it would break message editing — macOS uses the
  // standard Cmd+[ / Cmd+] instead, while other platforms use the
  // browser-standard Alt+Left / Alt+Right.
  const isMac = process.platform === "darwin";
  const modifierActive = isMac
    ? input.meta && !input.control && !input.alt && !input.shift
    : input.alt && !input.control && !input.meta && !input.shift;
  if (!modifierActive) {
    return;
  }

  const backKey = isMac ? "[" : "ArrowLeft";
  const forwardKey = isMac ? "]" : "ArrowRight";
  if (input.key === backKey && history.canGoBack()) {
    event.preventDefault();
    history.goBack();
  } else if (input.key === forwardKey && history.canGoForward()) {
    event.preventDefault();
    history.goForward();
  }
}

// In-app popups (urlHandling.inAppHosts, see inAppWindowPolicy.js) start
// hidden. At open time Electron does not say which frame called window.open,
// and the referrer is empty for an about:blank popup from an https page, so
// the window's own page vouches for it provisionally; the calling frame is
// confirmed in adoptInAppChildWindow before the window is shown.
function inAppPopupResponse() {
  return { action: "allow", overrideBrowserWindowOptions: { show: false } };
}

// Popups from a Teams window that the in-app policy allowed. Other allowed
// popups (Ctrl+click SSO, Picture-in-Picture) keep their own handling.
function onDidCreateWindow(child, details, teamsWindow) {
  if (!isInAppPopup(inAppHosts, details.url, teamsWindow.webContents.mainFrame.origin)) return;
  adoptInAppChildWindow(child, details, teamsWindow === window);
}

// `webContents.opener` names the frame that called window.open. An
// about:blank popup from a frame outside the in-app hosts, such as an iframe
// embedded in the page, is closed before it is ever shown. Accepted children
// share the opener's session but get no window-open handler of their own
// (handlers are per-webContents), so each gets the same policy: a link
// inside a pop-out opens in-app for an in-app host and in the browser
// otherwise, never in a stray Electron window. `fromMainWindow` says whether
// the chain started in the main window, the only one with app tabs.
function adoptInAppChildWindow(child, details, fromMainWindow) {
  const openerOrigin = child.webContents.opener?.origin ?? "";
  if (!isInAppPopup(inAppHosts, details.url, openerOrigin)) {
    console.warn("[IN_APP_WINDOWS] Closed a popup opened by a frame outside urlHandling.inAppHosts");
    child.destroy();
    return;
  }

  registerInAppContents(child.webContents);
  child.removeMenu();
  // Electron runs a redirect without asking the window-open handler, so a
  // listed window could otherwise leave for any site with the Teams sign-in.
  // An about:blank pop-out stays free to be written into by its opener.
  lockProfileLinkPopup(child.webContents, {
    isTrustedLink: isInAppTrustedUrl,
    onBlocked: showBlockedNavigationDialog,
  });
  child.webContents.setWindowOpenHandler((childDetails) => {
    // An about:blank pop-out keeps its opener's origin, so this is the
    // in-app host for Outlook's compose window too.
    const inApp = classifyInAppPopup(inAppHosts, childDetails.url, child.webContents.mainFrame.origin, {
      tabs: Boolean(appTabs) && fromMainWindow,
    });
    if (inApp === "tab") {
      appTabs.open(childDetails.url);
      return { action: "deny" };
    }
    if (inApp === "child-window") {
      return inAppPopupResponse();
    }
    if (/^https?:\/\//i.test(childDetails.url)) {
      openInBrowser(childDetails);
    }
    return { action: "deny" };
  });
  child.webContents.on("did-create-window", (grandchild, grandchildDetails) =>
    adoptInAppChildWindow(grandchild, grandchildDetails, fromMainWindow)
  );
  // An unsent draft in a pop-out (Outlook's compose) would otherwise make its
  // close do nothing: Electron cancels it silently without this prompt.
  promptBeforeUnload(child);
  child.show();
}

function secureOpenLink(details, opener) {
  console.debug('[LINK] Requesting to open external link');
  const action = getLinkAction(details.url, opener);

  if (action === 0) {
    openInBrowser(details);
  }

  const returnValue =
    action === 1
      ? {
          action: "allow",
          overrideBrowserWindowOptions: inAppLinkWindowOptions(opener, details.url),
        }
      : { action: "deny" };

  if (action === 1) {
    void removePopupWindowMenu(opener);
  }

  return returnValue;
}

// Sign-in hosts, Teams itself and the sites the user trusted through
// urlHandling.navigationLock.extraOrigins (or the other trusted-site options),
// which is where a federated identity provider outside Microsoft belongs.
function sharesTeamsSession(url) {
  return isInAppSignInUrl(url) || navigationGuard.isTrustedDestination(url);
}

// Whether a request comes from an app tab, its popup or a listed window.
function isInAppRequest(details) {
  const id = details?.webContentsId;
  return typeof id === "number" && isInAppContents(webContents.fromId(id));
}

// Where a listed window, an app tab or one of their popups may navigate: the
// listed hosts (urlHandling.inAppHosts) and the sites Teams itself may.
function isInAppTrustedUrl(url) {
  return isInAppHostUrl(inAppHosts, url) || sharesTeamsSession(url);
}

function openInBrowser(details) {
  // The page chooses this URL, and the OS runs whatever is registered for its
  // scheme, so only the schemes in helpers/externalUrl.js leave the app.
  const scheme = schemeOf(details.url) ?? "unparseable";
  if (!isSafeExternalUrl(details.url)) {
    console.warn("[LINK] Refused to open a link with an unsupported scheme", { scheme });
    return;
  }
  if (config.urlHandling.defaultHandler.trim() === "") {
    // A scheme with no handling app rejects; uncaught, that reaches the
    // process-wide unhandledRejection handler and exits the app.
    // Only the scheme is logged: the OS error message can echo the URL.
    shell.openExternal(details.url).catch(() => {
      console.error("[LINK] Could not open link externally", { scheme });
    });
  } else {
    execFile(
      config.urlHandling.defaultHandler.trim(),
      [details.url],
      openInBrowserErrorHandler
    );
  }
}

// execFile puts the whole command line, link included, in error.message, so
// only the exit code (or a code such as ENOENT) is logged.
function openInBrowserErrorHandler(error) {
  if (error) {
    console.error("[LINK] The configured URL handler failed", { code: error.code ?? "unknown" });
  }
}

// The origin only: no path or query string, which may carry tokens, and no
// user:password@ part, which can make a link look like another site.
function linkOriginForDialog(url) {
  try {
    const parsed = new URL(url);
    return parsed.origin === "null" ? `a ${parsed.protocol} link` : parsed.origin;
  } catch {
    return "an unreadable link";
  }
}

function getLinkAction(url, opener) {
  const action = isControlPressed
    ? dialog.showMessageBoxSync(opener, {
        type: "warning",
        buttons: ["Open in browser", "Open in Teams", "Deny"],
        title: "Open URL",
        normalizeAccessKeys: true,
        defaultId: 0,
        cancelId: 2,
        // A window.open child always shares the Teams session, so the page
        // runs with the Microsoft sign-in. Opening it in a separate session
        // broke single sign-on to third-party sites (GHSA-6qcf-jcxp-6pcq,
        // #3364), so the user decides, with that spelled out.
        message: `Open ${linkOriginForDialog(url)} in your browser or inside Teams for Linux?`,
        detail:
          "Inside Teams for Linux, the page opens with your Microsoft sign-in, the same one " +
          "Teams uses, so it can act as you. Only open links you trust there, such as your " +
          "organisation's sign-in page. If you are not sure, choose Open in browser.",
      })
    : 0;

  isControlPressed = false;
  return action;
}

async function removePopupWindowMenu(opener) {
  for (let i = 1; i <= 200; i++) {
    await sleep(10);
    if (opener.isDestroyed()) return;
    const childWindows = opener.getChildWindows();
    if (childWindows.length) {
      childWindows[0].removeMenu();
      break;
    }
  }
}

async function sleep(ms) {
  return await new Promise((r) => setTimeout(r, ms));
}
