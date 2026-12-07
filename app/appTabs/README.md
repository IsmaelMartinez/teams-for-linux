# App Tabs

Microsoft 365 apps opened from the Teams app launcher (Outlook, Word, Excel, OneDrive/SharePoint, Planner, To Do, Loop, ...) open as tabs in a bar across the top of the main window, instead of in the default browser.

- **[index.js](index.js)**: `AppTabsManager`. Owns one `WebContentsView` per app tab plus the tab bar view, lays them out below the bar, and insets the Teams page by the bar's height while the bar is shown. The bar is hidden while no app tab is open, so Teams looks unchanged until the first one opens.
- **[m365Urls.js](m365Urls.js)**: Which links count as Microsoft 365 apps, and the key that makes a second click on the same link switch to its open tab. The key keeps the query, so two different documents always get their own tab.
- **[registry.js](registry.js)**: Which webContents are app tabs, and the narrow permission set they get (used by `security/permissions.js`).
- **[tabbar.html](tabbar.html)**, **[tabbar.css](tabbar.css)**, **[tabbar.js](tabbar.js)**: The tab bar page. Follows the system light/dark theme.
- **[preload.js](preload.js)**: The bar's narrow IPC bridge (`app-tabs-select`, `app-tabs-close`, `app-tabs-state`).

## Behaviour

- Teams-targeted actions bring Teams in front of any app tab: notification clicks, Teams deep links and accepting an incoming call.
- Keyboard: in an app tab, Ctrl+R / F5 reloads the tab (Shift bypasses the cache), Alt+Left / Alt+Right (Cmd+[ / Cmd+] on macOS, where Option+arrows move by word) go back and forward, and Ctrl+W closes it. In the bar, Tab reaches each tab and its close button; Delete on a focused tab closes it. Middle-click closes a tab.
- Closing a tab lets the page object first: when it has unsaved work (an Outlook draft, an unsaved document) a Leave / Stay prompt appears, and the tab leaves the bar only once its page has closed. A reload in a tab with unsaved work asks the same way.
- Quitting the app (Quit from the tray or menu, or the window's X with `closeAppOnCross`) asks each tab to unload first, with the same Leave / Stay prompt. Stay cancels the quit and keeps the app and its tray icon. Quit (Clear Storage) asks before anything is deleted, so Stay there keeps the sign-in and data too. Closing the window to the tray leaves the tabs running.
- Links leaving an app tab use `urlHandling.defaultHandler` when it is set, as links from Teams do.

## Security

App tabs share the Teams session so the sign-in carries over, but get no preload and run with `contextIsolation` and the sandbox on, like an ordinary browser tab. Inside a tab, further Microsoft 365 links open as tabs, `about:blank` popups (such as Outlook's pop-out compose) open as their own window, and anything else goes to the default browser. App tabs share the session's permission handlers; a Microsoft 365 page in an app tab is additionally granted notifications, camera/microphone, clipboard and full screen, and nothing else (no screen capture, device APIs or external apps). The bar is a local, sandboxed page; its channels are accepted only from local app pages and only from the bar's own `webContents`.

## Known limitations

- The Teams inset is CSS on Teams' page (`margin-top` on `<html>`). Teams content sized with `100vh` can lose its bottom edge by the bar's height while the bar is shown.
- With multi-account profiles enabled, a non-default profile's view covers the bar.
- Tabs stay loaded until they are closed, at roughly 200 to 260 MB each. Putting hidden tabs to sleep, with a per-tab keep-awake choice, is a planned follow-up ([ADR-038](../../docs-site/docs/development/adr/038-in-app-tabs-for-listed-hosts.md)).
- Microsoft sign-in cookies that the tenant issues as session-only (no "Stay signed in") are not kept across an app restart, so apps whose sign-in depends on them, such as SharePoint, OneDrive and OneNote, ask again after a restart. This is deliberate: persisting them would bypass the tenant's sign-in policy.
