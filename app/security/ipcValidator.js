/**
 * IPC Security Validation Module
 * 
 * Provides security validation for IPC channels as a compensating control
 * for disabled contextIsolation and sandbox features.
 */

const path = require('node:path');
const { fileURLToPath } = require('node:url');
const { isTrustedUrl } = require('./permissions');

// Allowlist of legitimate IPC channels used by Teams for Linux
const allowedChannels = new Set([
  // Core application channels
  'config-file-changed',
  'config-changed',
  'get-config',
  'get-system-idle-state',

  // Zoom and display controls
  'get-zoom-level',
  'save-zoom-level',
  // Integrated title bar: renderer reports the Teams top bar's height and colour
  'title-bar-overlay-update',
  
  // Screen sharing and desktop capture (sorted alphabetically)
  'cancel-desktop-media',
  'choose-desktop-media',
  'close-view',
  'desktop-capturer-get-sources',
  'get-screen-sharing-displays',
  'get-screen-sharing-status',
  'resize-preview-window',
  // main → renderer only (webContents.postMessage); not gated by this validator,
  // listed here so the allowlist stays authoritative per AGENTS.md.
  'screen-share-port',
  'screen-sharing-started',
  'screen-sharing-stopped',
  'select-source',
  'selected-source',
  'source-selected',
  'stop-screen-sharing-from-thumbnail',
  
  // Notifications and user interaction
  'play-notification-sound',
  'show-notification',
  // main -> renderer only (webContents.send to the renderer that created the
  // notification). Not gated by this validator, which wraps ipcMain
  // handle/on/once only; listed so the allowlist stays authoritative. No
  // ipcMain handler exists for either, so these entries grant a renderer nothing.
  'notification-closed',
  'notification-clicked',
  'notification-show-toast',
  'notification-toast-click',
  // Handled per toast on its own webContents.ipc, not ipcMain.
  'notification-toast-ready',
  // Multi-account: a user click on a `web`-method toast, reported by the
  // raising renderer so main can bring that profile forward (sender-resolved).
  'notification-web-clicked',
  // Call Monitor: a user click on its back to call button.
  'pip-back-to-call',
  'user-status-changed',
  'set-badge-count',
  'tray-update',
  'dock-icon-update',

  // Call management (sorted alphabetically)
  'call-connected',
  'call-disconnected',
  'incoming-call-action',
  'incoming-call-created',
  'incoming-call-ended',
  'incoming-call-toast-ready',

  // Media status (camera/microphone)
  'camera-state-changed',
  'microphone-state-changed',

  // Scheduled-meeting-start toast detection for MQTT (#2587)
  'meeting-started',

  // Call participants and who is speaking, for the opt-in D-Bus Control API
  'call-participants-changed',
  
  // Authentication and forms
  'submitForm',
  
  // Settings management
  'get-teams-settings',
  'set-teams-settings',
  
  // Custom stickers
  'get-sticker-list',
  'import-sticker-url',
  'delete-sticker',
  
  // Navigation controls
  'navigate-back',
  'navigate-forward',
  'get-navigation-state',
  'navigation-state-changed',

  // Microsoft Graph API integration
  'graph-api-get-user-profile',
  'graph-api-get-calendar-events',
  'graph-api-get-calendar-view',
  'graph-api-create-calendar-event',
  'graph-api-get-mail-messages',
  'graph-api-search-people',
  'graph-api-send-chat-message',

  // Join meeting dialog
  'join-meeting-submit',
  'join-meeting-cancel',

  // Quick Chat modal
  'quick-chat:hide',

  // Renderer-side error forwarding (registered in app/browser/preload.js)
  'unhandled-rejection',
  'window-error',

  // Multi-account profile switcher (ADR-020 Phase 1).
  // Handlers are registered only when `multiAccount.enabled === true`;
  // listing them here keeps the allowlist authoritative for the channels
  // the feature uses end-to-end.
  'profile-list',
  'profile-get-active',
  'profile-switch',
  'profile-add',
  'profile-update',
  'profile-remove',

  // Add-profile dialog (Phase 1c.2). Same `ipcMain.on` shape as
  // `join-meeting-*`; submit forwards the form record to
  // `ProfilesManager.add()`, cancel destroys the dialog.
  'add-profile-submit',
  'add-profile-cancel',

  // WebAuthn / FIDO2 security key support
  'webauthn:create',
  'webauthn:get',
  'webauthn:touch-cancel',
  'webauthn:key-chosen',

  // Shared secure-prompt dialog (WebAuthn and client-certificate PINs)
  'secure-prompt:submit',
  'secure-prompt:cancel',

  // Manage-profiles dialog (Phase 1c.2). Inline rename forwards to
  // `ProfilesManager.update()`; remove triggers a native confirmation
  // before calling `ProfilesManager.remove()`. Close dismisses the
  // dialog. State pushes flow main → renderer over `manage-profile-state`
  // (no allowlist needed for that direction).
  'manage-profile-rename',
  // Pin/unpin toggle (Phase 1c.2 shortcuts). Forwards to
  // `ProfilesManager.update(id, { pinned })`; main enforces the max-5 cap
  // (the Ctrl+Alt+1…5 shortcut slots) and rejects past it.
  'manage-profile-pin',
  // Per-profile notification/sound toggles (Phase 2). Forwards to
  // `ProfilesManager.update(id, { disableNotifications, muted })`.
  'manage-profile-notifications',
  'manage-profile-remove',
  'manage-profile-close',

  // Bottom-left switcher pill (Phase 1c.2). The pill reuses the
  // `profile-list` / `profile-get-active` / `profile-switch` channels above
  // for its data; these are the pill-specific additions. open-add/open-manage
  // open the existing dialogs (handled in `Menus`); set-expanded grows the view
  // to full-window while the dropdown is open (handled in `ProfileViewManager`).
  // State flows main → renderer over `profile-switcher-state` (send direction,
  // not gated; listed for an authoritative allowlist per AGENTS.md). All are
  // registered only when `multiAccount.enabled === true`.
  'profile-switcher-open-add',
  'profile-switcher-open-manage',
  'profile-switcher-set-expanded',
  'profile-switcher-state',
  // main → renderer: per-profile unread counts for the pill's dot and row
  // badges (ADR-020 Phase 2). Own channel so badge ticks never re-read the
  // settings store the full state push needs.
  'profile-switcher-unread',
  // main → renderer: per-profile auth state for the pill's sign-in marker
  // (ADR-020; auth recovery #3263 follow-up). Push-only, like the unread
  // channel; non-'ok' entries only.
  'profile-switcher-auth-state',

  // Per-profile notification flags (ADR-020 Phase 2). A Teams renderer pulls
  // its own profile's { disableNotifications, muted } (resolved from the
  // sender); main pushes `profile-notification-flags` (send direction,
  // listed for completeness) when that profile is updated.
  'profile-get-notification-flags',
  'profile-notification-flags',

  // Aggregate tray badge (ADR-020 Phase 2). The renderer's reply to main's
  // render-aggregate-badge request: the summed unread count composited onto
  // the tray icon by trayIconRenderer's canvas path. Matched by requestId
  // and sender identity in main; registered only when multi-account is on.
  'aggregate-badge-rendered',
  // main → renderer only (webContents.send); not gated by this validator,
  // listed so the allowlist stays authoritative per AGENTS.md.
  'render-aggregate-badge',

  // App tab bar (app/appTabs): Microsoft 365 apps from the Teams app launcher
  // open as tabs. select/close come from the bar page only; app-tabs-state is
  // main → renderer (send direction, listed for an authoritative allowlist).
  'app-tabs-select',
  'app-tabs-close',
  'app-tabs-state'
]);

const DANGEROUS_PROPS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_SANITIZE_DEPTH = 10;

/**
 * Recursively sanitizes an object to remove prototype pollution vectors.
 * @param {any} obj - The object to sanitize
 * @param {number} depth - Current recursion depth (prevents stack overflow on circular refs)
 */
function sanitizePayload(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > MAX_SANITIZE_DEPTH) {
    return;
  }

  for (const prop of DANGEROUS_PROPS) {
    if (Object.hasOwn(obj, prop)) {
      delete obj[prop];
    }
  }

  for (const key of Object.keys(obj)) {
    if (obj[key] && typeof obj[key] === 'object') {
      sanitizePayload(obj[key], depth + 1);
    }
  }
}

/**
 * Validates an IPC channel request
 * @param {string} channel - The IPC channel name
 * @param {any} payload - The payload being sent
 * @returns {boolean} - True if request is valid, false if blocked
 */
function validateIpcChannel(channel, payload = null) {
  // Check channel allowlist
  if (!allowedChannels.has(channel)) {
    console.warn(`[IPC Security] Blocked unauthorized channel: ${channel}`);
    return false;
  }

  // Recursive payload sanitization to prevent prototype pollution
  sanitizePayload(payload);

  return true;
}

// Every allowlisted channel falls in exactly one of three classes, decided from
// the frame that sent the message (isSenderAllowed):
//   1. appPageOnlyChannels: only the app's own local pages.
//   2. anySenderChannels: any page, an explicit short list.
//   3. everything else: the app's local pages and trusted web pages (Teams, the
//      Microsoft sign-in hosts, the configured URL and the profile URLs).
// The preload runs on every page the Teams window shows, including federated
// sign-in pages whose hosts cannot be known in advance, so a channel that
// should not answer such a page must stay out of class 2 (ADR-035).

// Class 1. Channels only local app pages may use, never a web page in the Teams
// window. The screen-share picker (app/screenSharing/index.html): capturing the
// screen or picking a source (GHSA-3vg9-cwq9-p773). The profile switcher, the
// profile dialogs and Quick Chat (app/profileSwitcher, app/profileDialogs,
// app/quickChat): adding a profile would let a page persist a URL that loads
// with the preload on every start and is trusted for device permissions, and
// the Graph channels send messages as the user (GHSA-58j7-22f8-6xqp). The last
// group is sent only by the app's own dialogs, prompts and toasts (security-key
// PIN and touch prompts and key picker, the secure prompt, the HTTP login form, the
// join-meeting dialog, Quick Chat, the incoming-call and notification toasts,
// the screen-share preview window and the profile switcher pill); neither a
// Teams page nor the Teams preload sends any of them.
const appPageOnlyChannels = new Set([
  'close-view',
  'desktop-capturer-get-sources',
  'get-screen-sharing-displays',
  'selected-source',
  'source-selected',
  'profile-list',
  'profile-get-active',
  'profile-switch',
  'profile-add',
  'profile-update',
  'profile-remove',
  'add-profile-submit',
  'add-profile-cancel',
  'manage-profile-rename',
  'manage-profile-pin',
  'manage-profile-notifications',
  'manage-profile-remove',
  'manage-profile-close',
  'graph-api-get-user-profile',
  'graph-api-get-calendar-events',
  'graph-api-get-calendar-view',
  'graph-api-create-calendar-event',
  'graph-api-get-mail-messages',
  'graph-api-search-people',
  'graph-api-send-chat-message',
  'webauthn:touch-cancel',
  'webauthn:key-chosen',
  'secure-prompt:submit',
  'secure-prompt:cancel',
  'submitForm',
  'join-meeting-submit',
  'join-meeting-cancel',
  'quick-chat:hide',
  'incoming-call-action',
  'incoming-call-toast-ready',
  'get-screen-sharing-status',
  'resize-preview-window',
  'notification-toast-click',
  'profile-switcher-open-add',
  'profile-switcher-open-manage',
  'profile-switcher-set-expanded',
  'app-tabs-select',
  'app-tabs-close',
]);

// Class 2. Channels any page may use. A test pins this exact list, so adding to
// it is a deliberate act.
const anySenderChannels = new Set([
  // The preload cannot initialise without it on any page, including a federated
  // sign-in page that needs the WebAuthn override. Credential-free by
  // construction (toRendererConfig), though it answers any page.
  'get-config',
  // Read-only number. Keeps the user's zoom on sign-in pages, which is an
  // accessibility matter.
  'get-zoom-level',
  // Its handler (assignTitleBarOverlayHandler) accepts only a bounded integer
  // height and two hex colours, and only changes the window-control colours.
  // Without it the controls can be unreadable over a third-party sign-in page.
  'title-bar-overlay-update',
  // app/webauthn/index.js enforces its own origin allowlist, which includes
  // user-configured identity provider origins that the general rule does not know.
  'webauthn:create',
  'webauthn:get',
]);

const APP_ROOT = path.join(__dirname, '..');

// Class 3 without any configured origin: Teams, the Microsoft sign-in hosts and
// the app's own local pages. The default when installIpcSecurity is given no
// predicate.
const NO_CONFIGURED_ORIGINS = new Set();
const isStaticallyTrustedPage = (url) => isTrustedUrl(url, NO_CONFIGURED_ORIGINS);

function isAppPageUrl(url) {
  if (!url.startsWith('file:')) return false;
  try {
    return fileURLToPath(url).startsWith(APP_ROOT + path.sep);
  } catch {
    return false;
  }
}

/**
 * Check that the frame sending an IPC message may use the channel (see the
 * three classes above).
 *
 * @param {string} channel
 * @param {{ senderFrame?: { url?: string } | null } | undefined} event
 * @param {(url: string) => boolean} [isTrustedPage] - the class 3 rule; the
 *   default is the static one, so a caller that passes nothing is never more
 *   permissive
 * @returns {boolean}
 */
function isSenderAllowed(channel, event, isTrustedPage = isStaticallyTrustedPage) {
  // A call with no event at all is an in-process `ipcMain.emit` (the config
  // watcher emits `config-file-changed` that way). A renderer message always
  // carries an event, so a page cannot forge this.
  if (event === undefined) return true;
  if (anySenderChannels.has(channel)) return true;
  // senderFrame is a getter that throws once the frame is disposed, so it is
  // read inside the try: a gone frame is simply refused.
  try {
    const url = event?.senderFrame?.url;
    if (typeof url !== 'string') return false;
    if (appPageOnlyChannels.has(channel)) return isAppPageUrl(url);
    return isTrustedPage(url) === true;
  } catch {
    return false;
  }
}

module.exports = {
  validateIpcChannel,
  isSenderAllowed,
  allowedChannels,
  appPageOnlyChannels,
  anySenderChannels,
};