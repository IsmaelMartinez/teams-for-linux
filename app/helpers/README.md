# Helpers

This directory contains various utility functions and helper modules used across different parts of the application. These functions are designed to perform common tasks, encapsulate reusable logic, and simplify code in other modules.
`index.js` exposes `HTTPHelper` (URL joining).

`teamsHosts.js` exports `isTeamsHost(hostname)`, `stripMcasSuffix(hostname)` and the `TEAMS_HOSTS` list: whether a hostname is one of the hosts the Teams SPA is served from, an immediate subdomain of one, or its `.mcas.ms, .mcas-gov.us, mcas-gov.ms ` (Defender for Cloud Apps) proxies. It has no Electron dependency, so both the main process (`mainAppWindow/deepLinkRouter.js`) and the preload script use it.

`externalUrl.js` exports `isSafeExternalUrl(url)` and `schemeOf(url)`: the list of URL schemes the app will hand to the operating system for a page (web, mail, phone, SIP and Teams links). Both the new-window link handler in `mainAppWindow/index.js` and the permission handlers in `security/permissions.js` use it, so the two paths cannot drift apart.

`leavePrompt.js` exports `confirmLeave(parent)` and `promptBeforeUnload(window)`: the Leave / Stay prompt for a page whose `beforeunload` objects to a close or reload. Without a `will-prevent-unload` handler Electron cancels the close silently, so a pop-out with an unsent Outlook draft could not be closed. App tabs, their pop-outs and the in-app child windows from `urlHandling.inAppHosts` use it.

`composeBox.js` exports `COMPOSE_SELECTORS` and `findCompose(doc, selectors)`: the selector cascade that locates the chat compose box, shared by the custom stickers tool (renderer) and `deepLinkRouter.focusCompose`, which serialises `findCompose` into the page. It is self-contained for that reason.
