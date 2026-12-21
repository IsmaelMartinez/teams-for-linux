# Incoming Call Toast

This module manages the display and functionality of the incoming call toast notification. It is responsible for rendering the toast, handling user interactions (accept/reject call), and integrating with the application's call handling logic.

For configuration options related to incoming call toast and commands, please refer to the [Configuration Documentation](../../docs-site/docs/configuration.md).

The toast window is hidden until a call rings and stays loaded for the whole session, which costs a renderer process. `BrowserWindowManager.createIncomingCallToast()` therefore builds it only when `incomingCalls.toast` is on; with the default (`false`) no window exists.
