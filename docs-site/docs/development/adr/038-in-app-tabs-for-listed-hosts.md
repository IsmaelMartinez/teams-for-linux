---
id: 038-in-app-tabs-for-listed-hosts
---

# ADR 038: Opt-in In-App Tabs for Listed Hosts

## Status

🚧 Proposed (2026-12-04). Builds on the `urlHandling.inAppHosts` list proposed in [#3203](https://github.com/IsmaelMartinez/teams-for-linux/issues/3203). Shaped by the maintainer review of [PR #3314](https://github.com/IsmaelMartinez/teams-for-linux/pull/3314).

## Context

The Teams web app has an "Apps" launcher in its top bar (Outlook, Word, Excel, OneNote, OneDrive, SharePoint, the My Apps portal). Each entry is a `window.open` to another Microsoft 365 host. In the wrapper, `onNewWindow` in `app/mainAppWindow/index.js` sends every such URL through `secureOpenLink` to the default browser. The browser has no Teams session, so the user signs in again and their work apps are split between two programs. The same happens for links clicked inside those apps once they are open somewhere.

PR #3314 was a first implementation: a tab bar drawn over the Teams window with each app in a `WebContentsView` on the Teams session. The maintainer ran it and found that the tab bar works. Before it can land, it has to fit four things the project already has or expects:

- **Opt-in through `urlHandling.inAppHosts`.** #3203 proposes an empty-by-default list of exact hostnames whose popups stay in the app as child windows. The maintainer accepted that shape on the issue. PR #3314 instead used a fixed, built-in list of Microsoft domains matched by suffix and enabled for everyone. Two lists that answer "does this URL stay in the app?" would drift, and a built-in list changes behaviour for every existing user.
- **Multi-account ([ADR-020](020-multi-account-profile-switcher.md)).** PR #3314 always used the root window's session and drew its bar at the top of the window's content area. With `multiAccount.enabled`, a link opened from a profile view would open in the wrong account. The profile `WebContentsView`s fill the content area, so they cover the bar. The switcher pill is a separate topmost view, so the bar and the pill must not cover each other either. Profile views already have a window-open policy, `profileWindowOpenPolicy.js`, and new tab routing should go through it rather than around it.
- **The trust boundary ([ADR-035](035-renderer-trust-boundary.md)).** PR #3314 granted permissions by domain suffix, including `clipboard-read`. It allowed popups from any page in a tab, and a tab could navigate anywhere. A tab is a full browser surface on the Teams session, so what it may reach and do has to be as narrow as the user's list.
- **Memory.** Measured during the review, each open tab costs about 200 to 260 MB. Nothing limited the number of tabs or released hidden ones.

## Decision

Add **opt-in in-app tabs**: when enabled, a URL on a host the user listed in `urlHandling.inAppHosts` opens as a tab in a tab bar at the top of the main window. The tab runs in the session of the account that opened it. Everything else keeps today's behaviour.

### Phasing

The work lands in four steps:

1. **`urlHandling.inAppHosts` and its classifier** (child windows for listed hosts, #3203). Carried in PR #3314 from fabiosammy/teams-for-linux#1, with its author kept, as the maintainer asked once that PR stalled.
2. **Tabs on top of it, in PR #3314.** This covers:
   - the `tab` result and `appTabs.enabled` (done: the built-in Microsoft 365 host list is gone, and tabs open only for listed hosts)
   - the popup and permission limits below (done)
   - the user close that waits for `beforeunload` (done, with unit tests)
   - the navigation limits below, shared with the listed child windows (done)
   - tabs off while `multiAccount.enabled` is set: listed hosts then open as child windows from the main account and in the browser from added profiles, and a warning is logged (done)
3. **Multi-account, as a follow-up PR.** This covers tab ownership, the per-account session and the shared layout, as described under Multi-account.
4. **Sleep and keep-awake, as a follow-up PR.** This covers `appTabs.unloadHiddenAfterMinutes`, `appTabs.keepAwakeHosts`, the per-tab toggle and its store, as described under Memory. Until it lands, tabs stay loaded until the user closes them, and the README says so.

### Configuration

```json
{
  "urlHandling": {
    "inAppHosts": [
      "outlook.office.com",
      "outlook.cloud.microsoft",
      "m365.cloud.microsoft",
      "contoso.sharepoint.com",
      "contoso-my.sharepoint.com"
    ]
  },
  "appTabs": {
    "enabled": true,
    "unloadHiddenAfterMinutes": 15,
    "keepAwakeHosts": ["outlook.office.com", "outlook.cloud.microsoft"]
  }
}
```

- **`urlHandling.inAppHosts`** (default `[]`) is the single list of hosts that stay in the app. It is owned by #3203. Matching is exact and on the bare hostname, like `auth.webauthn.extraOrigins`. Malformed entries are dropped with a warning that gives only a count. There is no wildcard. SharePoint tenants are listed by name: an organisation-specific host is exactly the kind of decision this list makes the user take.
- **`appTabs.enabled`** (default `false`) decides how a listed host is presented:
  - Off: #3203's child windows. Tabs add nothing for users who only want Outlook pop-outs.
  - On: a tab.
  - With an empty `inAppHosts` it does nothing, and a startup warning says so.
- **`appTabs.unloadHiddenAfterMinutes`** (default `15`, `0` disables) puts tabs to sleep once they have been hidden for that long.
- **`appTabs.keepAwakeHosts`** (default `[]`) lists hosts whose tabs never go to sleep. It is the starting value only: the user can change it per tab from the bar (see Memory), and the bar's choices are remembered.
- All four options are `applyMode: "restart"`. They are documented through `npm run generate-config-docs`.

### Routing

One pure classifier, shared with #3203's `inAppWindowPolicy.js` and unit tested with no Electron imports, maps `(url, openerUrl, inAppHosts)` to one of four results:

- `tab`
- `child-window`: an `about:blank` popup written through `window.opener`, such as Outlook's pop-out compose. A tab cannot host an opener-bound popup without breaking `window.opener`, so this stays a child window as in #3203.
- `auth-popup`: today's path.
- `external`: `secureOpenLink`, honouring `urlHandling.defaultHandler`.

Where the classifier runs:

- **Root window.** `onNewWindow` calls it before `secureOpenLink`. A `tab` result opens a tab and returns `deny`. As the maintainer asked on #3203, listed popups never change `aboutBlankRequestCount`, which drives the silent sign-in recovery.
- **Profile views and their descendants.** `profileWindowOpenPolicy.js` gains the same `tab` branch, with the profile's id passed in. Its documented default stays as it is for everything the classifier does not claim. This record does not port the rest of the root behaviour to profile views, which ADR-020 ties to per-profile auth recovery (#2495).
- **Inside a tab.** A tab installs the same handler on itself and on any window it creates, so a link inside Outlook to a listed SharePoint host opens a new tab in the same account.

A URL that is already open in the account's tabs (same origin, path and query, ignoring the fragment) selects that tab instead of opening a second copy.

### Multi-account

- **Ownership and session.**
  - A tab belongs to the account whose webContents opened it, resolved with the existing sender-to-profile attribution (`resolveProfileId`, `senderProfileMap`).
  - A tab from the root window uses the root partition.
  - A tab from a profile view uses `persist:teams-profile-{uuid}`. A tab never runs on another account's session.
- **Which tabs show.** The bar shows only the active account's tabs plus its Teams tab. Switching accounts hides the old account's tabs and restores the new account's selected tab. Hidden tabs keep running and are subject to unloading. Removing a profile closes its tabs before its partition is cleared.
- **Shared layout.** `profileViewManager` becomes the one owner of the content-area layout. It exposes the rectangle below the tab bar, and both the active profile view and the tab views are placed in it.
  - A profile view is a `WebContentsView`, so it is offset with `setBounds`.
  - The root window's own webContents cannot be resized. It keeps the CSS inset that PR #3314 uses (a top margin on `<html>`, plus a transform so fixed elements stay inside), applied only while the bar is visible.
  - The switcher pill stays the topmost view and keeps its bottom-left anchor. The bar sits above every content view and below the pill, so neither covers the other. #2947's resize-after-maximize fix applies to both because they share one resize path.
- **Bar visibility.** The bar is hidden, with no inset, while the active account has no tabs.

### Security

These rules go further than PR #3314, as the review asked:

- **Navigation.**
  - A main-frame navigation in a tab or one of its popups (`will-navigate` and `will-redirect`) is cancelled unless its host is listed or is a site Teams itself may reach: the Microsoft sign-in hosts and `urlHandling.navigationLock.extraOrigins`. The user is told which site was blocked, in the same dialog as the Teams navigation lock. Listed child windows (#3203) and their popups use the same lock, `lockProfileLinkPopup`, which closes for them the gap #3359 closed for profile popups. Subframes are not restricted, because Office documents embed frames from hosts such as `*.officeapps.live.com`.
  - An `about:blank` pop-out is not restricted while it stays on `about:blank`, so its opener can still write into it (Outlook's pop-out compose).
  - A federated identity provider (ADFS, Okta and so on) is added to `urlHandling.navigationLock.extraOrigins` by the user, as for Teams' own sign-in. The dialog says so.
- **Popups.** A tab may open a popup only when the opening frame's origin is on a listed host. The origin is checked on `did-create-window` through `webContents.opener`, as #3203 does, because Electron does not report the calling frame at open time. Anything else is destroyed before it is shown, and its URL goes through the classifier.
- **Pop-outs from the main window.** The root window is unsandboxed and in-app popups are sandboxed, and on Electron 45 that mismatch drops `window.opener` (`openerWebPreferences.js`). An `about:blank` pop-out from the root window, such as Outlook's compose window when Outlook is `app.url`, would open blank, so it is denied rather than unsandboxed ([ADR-035](035-renderer-trust-boundary.md) allows unsandboxed popups only for sign-in). Pop-outs from a tab or a listed window work, because their opener is sandboxed too. Loading a non-Teams `app.url` in a sandboxed view could lift this later.
- **Permissions.**
  - A tab's requests are decided by the existing session permission handlers, marked by a registry of tab webContents. Only these are granted, and only when the requesting origin's host is exactly on `inAppHosts`: `notifications`, `media`, `clipboard-sanitized-write` and `fullscreen`.
  - `clipboard-read` is not granted. Keyboard paste (`Ctrl+V`) does not need it. Only buttons that read the clipboard through the async Clipboard API lose it, and those fall back to their own prompt.
  - Requests from other hosts in a tab, including embedded frames, are denied.
- **Pages.**
  - A tab has no preload.
  - It runs with `contextIsolation`, `sandbox`, and no `nodeIntegration`.
  - The bar is a local sandboxed page. Its preload exposes three IPC channels (`app-tabs-select`, `app-tabs-close`, `app-tabs-state`), which are allowlisted in `ipcValidator.js`, accepted only from the bar's own webContents, and documented through `npm run generate-ipc-docs`.
  - Tab URLs and titles are never logged.

### Memory

Sleep is decided per tab rather than by a fixed limit on the number of tabs. Which apps are worth keeping in memory depends on how each one is used: a mailbox or a document someone is co-editing has to stay live so new mail and changes arrive, while a personal OneNote notebook or a Word draft can be reloaded when it is next selected at no cost to the user.

- **Sleep.** A tab hidden for `unloadHiddenAfterMinutes` goes to sleep unless it is kept awake:
  - Its last URL, title and favicon are recorded, and `webContents.close({ waitForBeforeUnload: true })` releases its webContents. A page that objects, such as an Outlook draft, stays awake and is tried again after the next interval.
  - The tab stays in the bar, dimmed.
  - Selecting it creates a new view and loads the recorded URL, so it comes back signed in from the shared session.
  - The Teams tab and the selected tab never go to sleep.
- **Keep awake, per tab.** Each tab has a "Keep this tab awake" toggle in its context menu (right-click, or `Shift+F10` / the Menu key on a focused tab), and a kept-awake tab shows a small marker in the bar.
  - The choice is remembered per account and per host, so the next Outlook tab in that account is kept awake too. It is stored with `electron-store` under the profile's id, alongside other per-profile state, and seeded from `appTabs.keepAwakeHosts`. Removing a profile deletes its entries.
  - A kept-awake tab is never put to sleep, and its notifications and live updates keep working while it is hidden.
- **No hard cap.** There is no limit on the number of open tabs. Memory is bounded by what the user keeps awake: sleeping tabs cost only their entry in the bar.
- **Measurement.** Electron has no discard API, so unloading means closing and recreating the view. The e2e case records `process.getProcessMemoryInfo` before and after an unload.

### Behaviour kept from PR #3314

- The bar UI.
- Notification clicks, deep links and incoming-call actions switch back to the Teams tab.
- Keyboard shortcuts:
  - `Ctrl+W` closes a tab. A user close (the X, middle-click, `Ctrl+W`) uses `webContents.close({ waitForBeforeUnload: true })`. When the page objects, a `will-prevent-unload` handler asks Leave or Stay, and the tab leaves the bar only once its webContents is destroyed. The sleep close sets a flag on the tab first, so the prompt never shows for a hidden tab.
  - Quitting the app asks the same way. A `close` handler on the main window, ahead of the one that hides to the tray or starts the quit, holds a close that would end the app and asks each tab to unload in turn. Stay cancels the quit, so the tray and the window stay. Quit (Clear Storage) asks the tabs before clearing any partition, so a Stay never leaves the app running on deleted storage. "Restart now" after a theme change, which exits without closing the window, asks the tabs the same way. The quit guard lets other pages unload when quitting, but leaves app tabs to ask.
  - `F5` and `Ctrl+R` reload the tab, not Teams.
  - `Alt+←` and `Alt+→` go back and forward (`Cmd+[` and `Cmd+]` on macOS).
- Light and dark themes.
- Keyboard access to every control.

## Consequences

### Positive

The default experience does not change, because both `inAppHosts` and `appTabs.enabled` are empty or off. There is one host list for both the #3203 child windows and the tabs, so users and the code have one answer to "does this stay in the app?". The tabs reuse the account's own session, so listed apps open signed in with no credential handling in the wrapper. Multi-account users get tabs in the right account, and the layout no longer has two owners. A tab's reach is bounded by the user's list rather than by a list of Microsoft domains maintained in the code.

### Negative

- **Setup.** Users have to list hosts, including tenant-specific SharePoint hosts. Some will not know which host an app uses. The README needs a worked example and a hint that the address bar of the opened page shows it.
- **Sign-in edge cases.** Exact matching with a fixed set of sign-in hosts means a sign-in through an unlisted federated provider fails until it is listed. A redirect through an unlisted Microsoft host is blocked too, and the dialog names it. Both cases are visible and fixable from configuration, but they will produce issues.
- **Lost state on sleep.** Putting a tab to sleep loses in-page state that the app did not save, such as scroll position and an unsent message without a draft.
- **Teams page layout.** The CSS inset on the root window is the one place the wrapper restyles the Teams page's layout. Content sized with `100vh` can lose its bottom 34 px while the bar is visible.
- **Memory.** Every awake tab costs about 200 to 260 MB, and nothing stops a user from keeping many awake. The default (everything sleeps after 15 minutes unless the user chooses otherwise) keeps the common case small, and the keep-awake marker makes the cost visible in the bar.

### Neutral

- Session lifetime does not change. Sign-ins that the tenant issues as session-only cookies are not kept across a restart, in tabs or in the root window, and the wrapper does not persist them.
- Tenant Conditional Access may still require reauthentication for some apps (often the SharePoint family). That is tenant policy, which the wrapper must not bypass.
- The work lands after or together with #3203, because both depend on its option and classifier.

### Tests

- Unit tests:
  - The classifier: exact host matching, malformed entries, `about:blank` with a listed or unlisted opener, sign-in hosts.
  - Launch-key deduplication.
  - The permission decision for each permission and host.
  - The sleep timer: a hidden tab sleeps after the interval, a kept-awake, selected or Teams tab does not, and a `beforeunload` refusal keeps the tab awake until the next interval.
  - The keep-awake store: per account and per host, seeded from `appTabs.keepAwakeHosts`.
- E2E cases:
  - Opening a listed URL from the root window.
  - Opening a listed URL from a profile view, asserting the tab's partition.
  - An unlisted navigation inside a tab being blocked.
  - A tab going to sleep and reloading on select, and a kept-awake tab staying loaded past the interval.

## Alternatives Considered

### Built-in Microsoft domain list, on by default (PR #3314 as submitted)

This needs no configuration and covers every Microsoft 365 app. It was rejected in review: it changes behaviour for every user, duplicates #3203's list, and makes the app's code the owner of a list of hosts that every tenant would want to differ from.

### Child windows only (#3203 without tabs)

Already planned, and kept as the behaviour when `appTabs.enabled` is off. It does not cover the request this record answers, which is one window that holds Teams and the user's work apps. With several apps, separate windows bring back the window management the user wanted to avoid.

### One `WebContentsView` per app, hosted in a profile view

Each profile view would get its own bar. This was rejected because the bar, the pill and the root window would then need three layouts. The root account has no view of its own to host one.

### Suffix matching or wildcards in `inAppHosts`

This is shorter to configure (`*.sharepoint.com`). It was rejected for the same reason #3203 uses exact hosts: a wildcard on a multi-tenant suffix admits every other tenant's pages to the user's session and permissions.

### A hard cap on open tabs

Close the least recently used tab when an account reaches a fixed number of tabs. This is predictable, but it decides by count rather than by use: it can close the mailbox someone relies on for new mail while keeping a notebook they opened once. Per-tab sleep with a keep-awake choice bounds memory without closing anything the user asked to keep, and a sleeping tab costs almost nothing. A cap can still be added later as an option if per-tab sleep turns out not to be enough.

### One global sleep timer with no per-tab choice

Simpler, but a mailbox that sleeps stops delivering new-mail notifications while hidden, which defeats the reason to keep Outlook in the app.

## Related

- [ADR-020](020-multi-account-profile-switcher.md): Multi-account profile switcher, `profileViewManager`, `profileWindowOpenPolicy`
- [ADR-032](032-secondary-window-for-calls.md): Opt-in secondary window, which uses the same window-open policy for a non-main webContents
- [ADR-035](035-renderer-trust-boundary.md): Renderer trust boundary and session permission handlers
- [#3203](https://github.com/IsmaelMartinez/teams-for-linux/issues/3203): `urlHandling.inAppHosts` for Outlook pop-outs
- [PR #3314](https://github.com/IsmaelMartinez/teams-for-linux/pull/3314): the first implementation and its review
- [#2495](https://github.com/IsmaelMartinez/teams-for-linux/issues/2495): multi-account Phase 2 and 3, per-profile auth recovery
- [#2947](https://github.com/IsmaelMartinez/teams-for-linux/issues/2947): profile view resize after maximize or restore
- `app/mainAppWindow/index.js` (`onNewWindow`, `aboutBlankRequestCount`), `app/mainAppWindow/profileWindowOpenPolicy.js`, `app/mainAppWindow/profileViewManager.js`, `app/security/permissions.js`, `app/security/ipcValidator.js`, `app/appTabs/`
