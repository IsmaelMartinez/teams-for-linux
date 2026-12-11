# Main App Window

Manages the primary BrowserWindow that hosts the Teams web interface.

## Components

- **[index.js](index.js)**: Entry point and window lifecycle management
- **[browserWindowManager.js](browserWindowManager.js)**: Window creation, configuration, and event handling
- **[deepLinkRouter.js](deepLinkRouter.js)**: In-page routing for Teams deep links, on whichever webContents it is given
- **[deepLinkOpener.js](deepLinkOpener.js)**: Opens one deep link on one webContents: in-page route, else full navigation, else deferred while a call is active
- **[deepLinkTarget.js](deepLinkTarget.js)**: Which webContents external links open in: the root window, or the active profile's view when multi-account injects a getter
- **[callRegistry.js](callRegistry.js)**: Which renderers are in a call (a set of webContents ids; "a call is active" means non-empty)
- **[launchLinkHold.js](launchLinkHold.js)**: Holds a link that arrives before the active profile's view is ready, for that view's first load
- **[deferredDeepLink.js](deferredDeepLink.js)**: The one-slot holder for a link waiting out a call
- **[msalCookiePersistence.js](msalCookiePersistence.js)**: Promotes the `msal.cache.encryption` session cookie to a persistent one so sign-in survives restarts. Installed once per session on the root window and on every multi-account profile view (#3183)
- **[hiddenAuthWindow.js](hiddenAuthWindow.js)**: The hidden child window that carries the silent token refresh requests Teams makes from about:blank popups. Closes on first paint, a main-frame load failure, a rejected load or a 30 second timeout, cancels any download it starts, and logs only error codes, never the URL
- **[protocolLink.js](protocolLink.js)**: Protocol schemes the app registers, `web+msteams:` normalisation and resolving launch arguments to the URL to open

## Responsibilities

- Window state management (minimize, maximize, close)
- Web contents configuration and security settings
- Integration with Teams web interface
- Call event handling and screen sharing coordination
- Deep link handling for `msteams:` and `web+msteams:` protocol links and HTTPS Teams links.
  Teams' launcher page picks between the two schemes server side, so the app registers both
  and `resolveLaunchUrl` (behind `processArgs`) drops the `web+` prefix before matching.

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
- Cold start and startup: while multi-account is on, the stored active profile
  lives in a view and that view is not wired up yet, an https link (the launch
  argument, or a second instance during startup) is held by `launchLinkHold`
  rather than sent to the root window, and handed to
  `ProfileViewManager.setLaunchUrl` as that view's first load. That load goes
  through a per-view `ConnectionManager` (the root window's mechanism: waits for
  the network, treats the launcher's `ERR_ABORTED` redirect as success, retries
  a real failure on resume or `did-fail-load`, stopped when the view is
  destroyed, and dropped if a newer link opened in the view while it waited for the network: `noteDeepLink` bumps a per-view counter that the manager's `isStale` hook checks before loading); an ordinary profile start page is loaded once, without retry. The root window
  (Profile 0, hidden behind the view) starts on its usual page. With the flag
  off, or Profile 0 active, nothing is held. If the views cannot be built (no
  main window), `releaseStartupHold` stops the hold so later links reach the
  root window.
- After a second-instance link the target's webContents is focused as well as
  the window, so typing after the link lands in the active profile.
