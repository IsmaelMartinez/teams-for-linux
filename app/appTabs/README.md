# App Tabs

Microsoft 365 apps opened from the Teams app launcher (Outlook, Word, Excel, OneDrive/SharePoint, Planner, To Do, Loop, ...) open as tabs in a bar across the top of the main window, instead of in the default browser.

- **[index.js](index.js)**: `AppTabsManager`. Owns one `WebContentsView` per app tab plus the tab bar view, lays them out below the bar, and insets the Teams page by the bar's height while the bar is shown. The bar is hidden while no app tab is open, so Teams looks unchanged until the first one opens.
- **[m365Urls.js](m365Urls.js)**: Which links count as Microsoft 365 apps, and the key that makes a second click on the same app switch to its open tab.
- **[tabbar.html](tabbar.html)**, **[tabbar.css](tabbar.css)**, **[tabbar.js](tabbar.js)**: The tab bar page. Follows the system light/dark theme.
- **[preload.js](preload.js)**: The bar's narrow IPC bridge (`app-tabs-select`, `app-tabs-close`, `app-tabs-state`).

## Security

App tabs share the Teams session so the sign-in carries over, but get no preload and run with `contextIsolation` and the sandbox on, like an ordinary browser tab. Inside a tab, further Microsoft 365 links open as tabs, `about:blank` popups (such as Outlook's pop-out compose) open as their own window, and anything else goes to the default browser. The bar is a local, sandboxed page; its channels are accepted only from local app pages and only from the bar's own `webContents`.

## Known limitations

- The Teams inset is CSS on Teams' page (`margin-top` on `<html>`). Teams content sized with `100vh` can lose its bottom edge by the bar's height while the bar is shown.
- With multi-account profiles enabled, a non-default profile's view covers the bar.
- Microsoft sign-in cookies that the tenant issues as session-only (no "Stay signed in") are not kept across an app restart, so apps whose sign-in depends on them, such as SharePoint, OneDrive and OneNote, ask again after a restart. This is deliberate: persisting them would bypass the tenant's sign-in policy.
