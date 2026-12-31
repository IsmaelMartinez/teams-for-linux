# Main App Window

Manages the primary BrowserWindow that hosts the Teams web interface.

## Components

- **[index.js](index.js)**: Entry point and window lifecycle management
- **[authRecovery.js](authRecovery.js)**: In-app auth recovery (`auth.reauthRecovery.enabled`): detection, per-surface state (root window or one profile view), the mid-call prompt and the clear-and-reload. See [Auth Recovery](#auth-recovery)
- **[browserWindowManager.js](browserWindowManager.js)**: Window creation, configuration, and event handling. Also inhibits the screen lock during calls: while `callRegistry` has any call, the Electron blocker is held, or in `WakeLockSentinel` mode every Teams surface is asked for a wake lock and the visible one holds it
- **[deepLinkRouter.js](deepLinkRouter.js)**: In-page routing for Teams deep links, on whichever webContents it is given
- **[deepLinkOpener.js](deepLinkOpener.js)**: Opens one deep link on one webContents: in-page route, else full navigation, else deferred while a call is active
- **[deepLinkTarget.js](deepLinkTarget.js)**: Which webContents external links open in: the root window, or the active profile's view when multi-account injects a getter
- **[mediaReports.js](mediaReports.js)**: Which window has the camera on or is sharing, so that what the secondary window had on ends when its page closes, crashes or reloads
- **[secondaryWindow.js](secondaryWindow.js)**: The opt-in second Teams window on the same session (`secondaryWindow.enabled`, [ADR-032](../../docs-site/docs/development/adr/032-secondary-window-for-calls.md)): lifecycle and which links open in it. `bindTeamsWindow` in `index.js` attaches the handlers both windows share
- **[callRegistry.js](callRegistry.js)**: Which renderers are in a call (a set of webContents ids; "a call is active" means non-empty)
- **[launchLinkHold.js](launchLinkHold.js)**: Holds the one link that arrives during startup, with its profile's id, for that profile's first load
- **[deferredDeepLink.js](deferredDeepLink.js)**: The one-slot holder for a link waiting out a call
- **[msalCookiePersistence.js](msalCookiePersistence.js)**: Promotes the `msal.cache.encryption` session cookie to a persistent one so sign-in survives restarts. Installed once per session on the root window and on every multi-account profile view (#3183)
- **[hiddenAuthWindow.js](hiddenAuthWindow.js)**: The hidden child window that carries the silent token refresh requests Teams makes from about:blank popups. Closes on first paint, a main-frame load failure, a rejected load or a 30 second timeout, cancels any download it starts, and logs only error codes, never the URL
- **[protocolLink.js](protocolLink.js)**: Protocol schemes the app registers (unless `urlHandling.registerProtocols` is off), `web+msteams:` normalisation and resolving launch arguments to the URL to open
- **[inAppWindowPolicy.js](inAppWindowPolicy.js)**: Which popups `urlHandling.inAppHosts` keeps as in-app windows, for other web apps loaded through `app.url` (Outlook pop-outs)

## Responsibilities

- Window state management (minimize, maximize, close)
- Web contents configuration and security settings
- Integration with Teams web interface
- Call event handling and screen sharing coordination
- Deep link handling for `msteams:` and `web+msteams:` protocol links and HTTPS Teams links.
  Teams' launcher page picks between the two schemes server side, so the app registers both
  and `resolveLaunchUrl` (behind `processArgs`) drops the `web+` prefix before matching.

## Incoming calls

`BrowserWindowManager` tracks the latest ringing renderer. A dismissal, call
connection, full navigation or destruction of that renderer ends the ring.
A different call ID ends the previous ring before the next one starts.
If either ID is missing, the new toast counts as an update, as it does when
Teams supplies more caller details for the same call. The ring expires 200
seconds after the last toast. Each end stops the configured command, hides
the toast and emits `teams-incoming-call-ended` for D-Bus and MQTT.

## Deep Link Routing

`onAppSecondInstance` navigates the window to a resolved deep link, which
replaces the document and cold-boots the SPA. Launcher links avoid that:
`deepLinkRouter` assigns the equivalent `#/l/...` or `#/meet/...` route to the main frame
instead, guarded by a check on the main frame (the configured origin, or any
known Teams host). The SPA rewrites the fragment or retitles the document when
it handles the route, and anything left unconsumed falls back to the full
navigation — except during a call, where the reload would end it: the link then
waits in `deferredDeepLink` for `teams-call-disconnected`, like a queued auth
recovery. That slot holds one link and the newest navigation wins: a later link
(however it ends up opening), any `did-navigate`, or a queued auth recovery
cancels it, up to the moment it opens. After an in-page route to a chat or a
message, `focusCompose` puts the caret in the compose box (best effort,
selector cascade, only once the view has stopped mutating so the caret never
lands in the chat being left, takes focus back from the highlighted message, backs
off when the user points elsewhere, types into another field or navigates with
the keyboard): the SPA opens the
conversation but leaves focus wherever it was.

### Which webContents a link opens in

Without multi-account, always the root window's webContents. With
`multiAccount.enabled`, `app/index.js` calls `setDeepLinkTarget(getControlWebContents)`
so a link opens in the **active profile's** webContents: the root window for
Profile 0, the profile's `WebContentsView` for any other. A getter that
answers null, a destroyed webContents or throws falls back to the root window.
This covers a second instance (`msteams:` / https links, browser redirector
extensions), the Join Meeting dialog and menu entry (see `app/menus`), and the
launch link at cold start.

- The target is resolved **once per link** and kept for the whole of
  `openDeepLink`, including a deferred release: switching profile while a link
  waits does not move it. If that webContents is destroyed by release time
  (the profile was removed) the link is dropped and a debug line (no URL) says
  so; it never falls back to another profile.
- The call deferral stays global: any active call holds a full-navigation
  fallback, even one in another profile. "Active" is `callRegistry`: each
  profile's call is its own entry, removed on that sender's disconnect, its own
  `did-navigate` or its destroy, so one profile hanging up does not release a
  link while another is still in a call. A `did-navigate` in the link's own
  target cancels the held link; the root window's `did-navigate` cancels it
  only if it is held for the root (and clears the root's call entry).
- The router's host check uses the Teams URL configured for the *target's*
  profile (`ProfileViewManager.getStartUrl`, via `setDeepLinkUrlResolver`), so a
  profile on another host (such as GovCloud) still routes in page. Without
  multi-account it is the global `url`.
- The user can switch profile while a link waits for a call or for the in-page
  probe (up to ~750 ms), so after the probe the opener rechecks that the link
  is still the newest and its target alive, then brings the target forward
  (`setDeepLinkActivator`, the notification-click activator; a no-op for the
  already-active profile) and focuses it right before the fallback load or the
  compose focus.
- Cold start and startup: with multi-account on, a link (the launch argument,
  or a second instance during startup) belongs to the profile selected for the
  argv it came from. While that profile's surface is not ready, `launchLinkHold`
  keeps it, one at most, with the profile's id: a newer link replaces it, a
  later `--profile-id` without a link changes only the visible profile, and a
  removed profile's link is dropped. Profile 0's becomes the root window's
  first load. Another profile's https link is handed to
  `ProfileViewManager.setLaunchUrl` as that view's first load, even if the view
  is in the background by then. That load goes
  through a per-view `ConnectionManager` (the root window's mechanism: waits for
  the network, treats the launcher's `ERR_ABORTED` redirect as success, retries
  a real failure on resume or `did-fail-load`, stopped when the view is
  destroyed, and dropped if a newer link opened in the view while it waited for the network: `noteDeepLink` bumps a per-view counter that the manager's `isStale` hook checks before loading); an ordinary profile start page is loaded once, without retry. The root window
  (Profile 0, hidden behind the view) starts on its usual page. With the flag
  off, nothing is held. If the views cannot be built (no
  main window), `releaseStartupHold` stops the hold so later links reach the
  root window.
- After a second-instance link the target's webContents is focused as well as
  the window, so typing after the link lands in the active profile.
- `--profile-id=<uuid>` (`profilesManager/profileIdArg.js`) switches profile
  before the link in the same argv is resolved: in `app/index.js` for a cold
  start, in `onAppSecondInstance` for a running app, outside the 5 s link
  cooldown. If multi-account is on and the flag names no profile, the link in
  that argv is dropped, at cold start and later, without starting the cooldown
  or disturbing a held link.

## Auth Recovery

`authRecovery.js` holds the opt-in in-app recovery (`auth.reauthRecovery.enabled`):
a trusted MSAL `InteractionRequired` signal clears the session's auth
localStorage keys and auth cookies and reloads it; a worker `UPR:` error only
feeds the login-popup correlation; during a call the user is asked instead
(sign in now, after the call, not now). `index.js` only wires it.

State is kept per **surface**: the root window (Profile 0, and the only
surface without multi-account) or one multi-account profile view. Cooldown,
failure-signal timestamp, popup dedupe, the mid-call prompt and the queued
recovery all belong to one surface, and recovery clears and reloads only that
surface's webContents and session.

- **Attribution.** The root window's and every profile view's
  `console-message` feed detection directly. The `window-error` and
  `unhandled-rejection` IPC handlers in `app/index.js` pass `event.sender`
  through `notifyRendererError`, mapped with `ProfileViewManager.resolveProfileId`.
  A popup belongs to the profile that opened it (it shares that profile's
  partition). A sender no profile owns (the switcher pill, a dialog, a popup
  of the root window before Profile 0 exists) is dropped, never credited to
  another profile. Without multi-account every renderer belongs to the root
  window, as before.
- **Calls.** `callRegistry.js` keeps the in-call senders; a surface is in a call
  when one of them (`activeIds()`) resolves to it. A call in profile A neither blocks profile
  B's silent recovery nor is ended by it; a recovery queued for "after the
  call" runs once no renderer of that surface is in a call, and a profile's
  own reload clears its call and its queued recovery. Without multi-account
  every call is registered against the root window (`callSender`), so the
  root's own navigation clears it, as with the old single flag. When it runs, it cancels
  a deep link held for the same surface (`cancelIfFor`); a link held for
  another profile still opens once no call is left.
- **A call that starts before a recovery runs.** Recovery runs after a delay
  (5 s after a signal or a call's end, the next tick after a banner click) and
  after an async clean, so the surface's call state is checked again before
  the clean and right before the reload. A new call gets the mid-call prompt
  instead, and a recovery already queued for "after the call" waits for that
  call too. Only "Sign in now" reloads during a call. As with `loadInWindow`,
  a rejected reload (ERR_ABORTED from a superseding navigation, or ERR_FAILED
  when the navigation lock cancels a redirect) is logged by code only and
  never reaches the process-wide unhandled-rejection handler.
- **Login popups.** The root window's about:blank and direct login popups
  (`onBeforeRequestHandler`, `onNewWindow`) correlate with and recover the
  root window. A profile view's direct login popup goes through
  `profileWindowOpenPolicy.js` and is taken only when that profile has a
  recent failure signal; it recovers that profile. A profile view's
  about:blank login popup is left alone: it opens as a real window the user
  can sign in from.
- **Persisted signal.** Only the root window persists its failure signal
  (`authRecovery.lastFailureSignalAt` in the settings store, unchanged).
  Profile views keep theirs in memory, since a popup they do not intercept
  still signs in inside the app. A removed profile, or a view that destroyed
  its own webContents, takes its state with it.
- **Auth state for the switcher (ADR-020).** Each surface's auth state
  (`ok` / `recovering` / `needs-sign-in`) is tracked while the feature is on:
  a recovery sets `recovering`, a committed navigation to a Microsoft
  sign-in page (or to a host in `auth.webLogin.extraHosts`) sets
  `needs-sign-in`, and the next Teams navigation (or the
  profile's own start URL) clears it back to `ok`. `index.js` exposes it via
  `setAuthRecoveryAuthStateListener`; with multi-account on,
  `ProfileViewManager.updateSwitcherAuthState` forwards it to the switcher
  pill, which marks the row and lights the pill dot for a hidden profile on
  the sign-in page. With `auth.reauthRecovery.enabled` off no state is
  tracked, and with multi-account off no listener is installed.
- **Mid-call prompt.** Parented to the root window; with multi-account it
  names the profile ("Teams needs you to sign in again to Work."). Profile
  names and ids are never logged; logs only carry `{ isRoot }` with
  multi-account on, and are unchanged without it.
- **Cookie hygiene (always on, #2296).** Expired auth cookies are cleaned from
  the root window's session before Teams loads, from each profile view's
  session as the view is created (`ProfileViewManager`'s trailing
  `onViewCreated` constructor argument; the first load does not wait for it,
  since Chromium never sends an expired cookie), and from every live session
  after a resume from sleep. The resume cleans run concurrently, and one that
  fails is logged by error code and does not stop the others.
