# Browser Module

Handles browser-side code injection and communication with the Teams web interface.

## Structure

- **[preload.js](preload.js)**: Preload script for the Teams window; loads the tools below once on the trusted `DOMContentLoaded` and exposes the narrow `electronAPI` to the page (see [ADR-035](../../docs-site/docs/development/adr/035-renderer-trust-boundary.md))
- **[notifications/](notifications/)**: Activity monitoring and unread count management
- **[tools/](tools/)**: Client-side scripts injected into Teams interface

## Window Role

The main process can start the preload with `--tfl-window-role=secondary` in `webPreferences.additionalArguments` ([ADR-032](../../docs-site/docs/development/adr/032-secondary-window-for-calls.md)). Without it, the window is the main one or a profile view and nothing changes. A secondary window skips the `modules` entries flagged `mainOnly: true` (tray and dock badges, MQTT status, meeting-start detector, integrated title bar) and the title observer, never shows notifications, and reports its call state but not incoming calls.

## Key Features

- Notification count tracking and tray icon updates
- Custom CSS injection
- Browser API patching for enhanced functionality
- Activity monitoring for status updates
- Microphone auto-gain control disabling
- Screen sharing stream management
- Keyboard shortcuts and zoom controls
