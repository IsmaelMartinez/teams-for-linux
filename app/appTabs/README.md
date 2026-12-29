# App Tabs

Links to the hosts listed in `urlHandling.inAppHosts` (for example Outlook, Word or a SharePoint tenant opened from the Teams app launcher) open as tabs in a bar across the top of the main window, instead of in the default browser. Off by default: set `appTabs.enabled` to `true` and list the hosts. With tabs off, listed hosts open as in-app child windows ([inAppWindowPolicy.js](../mainAppWindow/inAppWindowPolicy.js)). Design: [ADR-038](../../docs-site/docs/development/adr/038-in-app-tabs-for-listed-hosts.md).

```json
{
  "urlHandling": {
    "inAppHosts": ["outlook.office.com", "outlook.cloud.microsoft", "m365.cloud.microsoft", "contoso.sharepoint.com", "contoso-my.sharepoint.com"]
  },
  "appTabs": { "enabled": true }
}
```

- **[index.js](index.js)**: `AppTabsManager`. Owns one `WebContentsView` per app tab plus the tab bar view, lays them out below the bar, and insets the Teams page by the bar's height while the bar is shown. The bar is hidden while no app tab is open, so Teams looks unchanged until the first one opens.
- **[launchKey.js](launchKey.js)**: The key that makes a second click on the same link switch to its open tab. The key keeps the query, so two different documents always get their own tab.
- **[registry.js](registry.js)**: Which webContents are app tabs, the listed hosts, and the narrow permission set their pages get (used by `security/permissions.js`).
- **[tabbar.html](tabbar.html)**, **[tabbar.css](tabbar.css)**, **[tabbar.js](tabbar.js)**: The tab bar page. Follows the system light/dark theme.
- **[preload.js](preload.js)**: The bar's narrow IPC bridge (`app-tabs-select`, `app-tabs-close`, `app-tabs-state`).

## Behaviour

- Teams-targeted actions bring Teams in front of any app tab: notification clicks, Teams deep links and accepting an incoming call.
- Keyboard: in an app tab, Ctrl+R / F5 reloads the tab (Shift bypasses the cache), Alt+Left / Alt+Right (Cmd+[ / Cmd+] on macOS, where Option+arrows move by word) go back and forward, and Ctrl+W closes it. In the bar, Tab reaches each tab and its close button; Delete on a focused tab closes it. Middle-click closes a tab.
- Closing a tab lets the page object first: when it has unsaved work (an Outlook draft, an unsaved document) a Leave / Stay prompt appears, and the tab leaves the bar only once its page has closed. A reload in a tab with unsaved work asks the same way, and so does closing a pop-out (Outlook's pop-out compose with an unsent draft). An unsent draft in a pop-out closes without a prompt when you quit the app, or when you close the tab or window the pop-out came from. Outlook on the web saves the draft as you write, so it is normally in Drafts, but the latest changes can be lost. Send or save it first.
- Quitting the app (Quit from the tray or menu, or the window's X with `window.closeOnCross`) asks each tab to unload first, with the same Leave / Stay prompt. Stay cancels the quit and keeps the app and its tray icon. Quit (Clear Storage) asks before anything is deleted, so Stay there keeps the sign-in and data too. "Restart now" after choosing a theme asks the same way, and Stay skips the restart. Closing the window to the tray leaves the tabs running.
- Links leaving an app tab use `urlHandling.defaultHandler` when it is set, as links from Teams do.

## Security

App tabs share the Teams session so the sign-in carries over, but get no preload and run with `contextIsolation` and the sandbox on, like an ordinary browser tab. Inside a tab, links to listed hosts open as tabs, and anything else goes to the default browser. A tab and its popups cannot navigate or be redirected to a site that is neither listed nor one Teams itself may reach (the Microsoft sign-in hosts and `urlHandling.navigationLock.extraOrigins`): the navigation is cancelled and the blocked site is shown, as for Teams. Sign-in and `about:blank` popups (such as Outlook's pop-out compose) open as their own window, but only when the frame that opened them is on a listed host: a popup from an embedded frame on any other host is closed before it is shown. App tabs share the session's permission handlers; a page on a listed host in an app tab is additionally granted notifications, camera/microphone, clipboard write and full screen, and nothing else (no clipboard read, screen capture, device APIs or external apps). Keyboard paste still works; a button that reads the clipboard through the async Clipboard API does not. The bar is a local, sandboxed page; its channels are accepted only from local app pages and only from the bar's own `webContents`.

## Known limitations

- The Teams inset is CSS on Teams' page (`margin-top` on `<html>`). Teams content sized with `100vh` can lose its bottom edge by the bar's height while the bar is shown.
- Tabs live in the main window. With `secondaryWindow.enabled`, a listed link clicked in the secondary window opens as a separate window beside the call instead.
- Tabs are off while `multiAccount.enabled` is set. Listed hosts then open as separate windows from the main account, and in the default browser from added profiles, whose window-open policy does not use `urlHandling.inAppHosts`. Per-account tabs are a planned follow-up ([ADR-038](../../docs-site/docs/development/adr/038-in-app-tabs-for-listed-hosts.md)).
- Matching is exact, so an app that redirects to another host must have that host listed too for its own popups and permissions to work in a tab (for example `m365.cloud.microsoft` and the app's own host).
- Tabs stay loaded until they are closed, at roughly 200 to 260 MB each. Putting hidden tabs to sleep, with a per-tab keep-awake choice, is a planned follow-up ([ADR-038](../../docs-site/docs/development/adr/038-in-app-tabs-for-listed-hosts.md)).
- Microsoft sign-in cookies that the tenant issues as session-only (no "Stay signed in") are not kept across an app restart, so apps whose sign-in depends on them, such as SharePoint, OneDrive and OneNote, ask again after a restart. This is deliberate: persisting them would bypass the tenant's sign-in policy.
