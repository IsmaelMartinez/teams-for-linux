---
title: "Module Index"
sidebar_position: 4
type: reference
last_updated: 2026-05-26
tags: [architecture, modules, reference]
---

# Module Architecture Index

Comprehensive index of all application modules in the `app/` directory. Teams for Linux follows a modular architecture where functionality is organized into focused, single-responsibility modules.

:::tip
All module READMEs are available in the GitHub repository. Click the documentation links to view detailed information about each module.
:::

## Core Modules

These modules form the foundation of the application and are essential for basic operation.

| Module | Path | Purpose | Documentation |
|--------|------|---------|---------------|
| **Startup** | `app/startup/` | Command line switches & initialization flags | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/startup/README.md) |
| **Main App Window** | `app/mainAppWindow/` | Primary BrowserWindow that hosts Teams web interface | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/mainAppWindow/README.md) |
| **App Configuration** | `app/appConfiguration/` | Application-wide configuration management | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/appConfiguration/README.md) |
| **Browser** | `app/browser/` | Preload scripts & client-side injected scripts | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/browser/README.md) |

## Feature Modules

User-facing features and integrations.

| Module | Path | Purpose | Documentation |
|--------|------|---------|---------------|
| **Auto Updater** | `app/autoUpdater/` | In-app auto-update for AppImage distributions | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/autoUpdater/README.md) |
| **MQTT** | `app/mqtt/` | MQTT broker integration for status publishing, media state (microphone, camera, in-call, screen-sharing), and Home Assistant auto-discovery | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/mqtt/README.md), [User Guide](../mqtt-integration.md) |
| **Screen Sharing** | `app/screenSharing/` | Native screen/window selection and preview | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/screenSharing/README.md), [User Guide](../screen-sharing.md) |
| **Custom Background** | `app/customBackground/` | Virtual background management | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/customBackground/example/README.md), [User Guide](../custom-backgrounds.md) |
| **Custom CSS** | `app/customCSS/` | Custom styling and themes | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/customCSS/README.md) |
| **Notifications** | `app/notifications/` | Native desktop notifications & sound playback | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/notifications/README.md) |
| **Notification System** | `app/notificationSystem/` | Custom in-app toast notifications | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/notificationSystem/README.md) |
| **Incoming Call Toast** | `app/incomingCallToast/` | Call notification toasts | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/incomingCallToast/README.md) |
| **Download Manager** | `app/downloadManager/` | Surfaces file download lifecycle as system notifications ([#2512](https://github.com/IsmaelMartinez/teams-for-linux/issues/2512)) | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/downloadManager/README.md) |
| **InTune SSO** | `app/intune/` | Microsoft InTune single sign-on integration | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/intune/README.md), [User Guide](../intune-sso.md) |
| **Global Shortcuts** | `app/globalShortcuts/` | System-wide keyboard shortcuts | No README yet |
| **Graph API** | `app/graphApi/` | Microsoft Graph API integration for calendar and mail | [ADR-030](./adr/030-graph-api-teams-session-token.md), [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/graphApi/README.md) |
| **Speaking Indicator** | `app/browser/tools/speakingIndicator.js` | Visual overlay showing microphone state during calls (speaking/silent/muted) via RTCPeerConnection.getStats(). Also provides WebRTC-based call state fallback for reliable MQTT in-call detection ([#2358](https://github.com/IsmaelMartinez/teams-for-linux/issues/2358)). | [PR #2299](https://github.com/IsmaelMartinez/teams-for-linux/pull/2299) |
| **Document Picture-in-Picture** | `app/browser/tools/documentPictureInPicture.js`, `app/mainAppWindow/documentPictureInPicture.js` | Replaces Electron's non-functional `documentPictureInPicture` with an always-on-top popup so the Teams Call Monitor (MC1462921) can show floating call controls. On by default; `media.documentPictureInPicture: false` turns it off | [Tools README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/browser/tools/README.md) |
| **Meeting Pop-out** | `app/browser/tools/meetingPopout.js`, `app/browser/tools/teamsWindowing.js`, `app/mainAppWindow/meetingPopout.js` | Opens the content shared in a meeting in a window of its own through code the Teams web app contains but switches off. Off by default (`media.meetingPopout.sharedContent`); lists the Teams internals it uses | [Tools README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/browser/tools/README.md) |
| **Reply on Double Click** | `app/browser/tools/replyOnDoubleClick.js` | Replies to a message when the space outside its bubble is double-clicked, for sent and received messages alike. Off by default (`chat.replyOnDoubleClick`) | [Tools README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/browser/tools/README.md) |
| **Quick Chat** | `app/quickChat/` | Quick Chat modal with People API search and inline messaging via Graph API | [ADR-014](./adr/014-quick-chat-deep-link-approach.md), [ADR-015](./adr/015-quick-chat-inline-messaging.md) |
| **WebAuthn / FIDO2** | `app/webauthn/` | Hardware security key support for Linux via fido2-tools interception of navigator.credentials | [ADR-021](./adr/021-webauthn-fido2-linux.md) |
| **Client Certificate PIN** | `app/clientCertificate/` | Linux smartcard/NSS client-certificate PIN dialog built on the shared secure prompt ([#2639](https://github.com/IsmaelMartinez/teams-for-linux/issues/2639)) | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/clientCertificate/README.md) |
| **Profiles Manager** | `app/profilesManager/` | Multi-account profile storage, switching, and lifecycle management | [ADR-020](./adr/020-multi-account-profile-switcher.md) |
| **Profile Switcher** | `app/profileSwitcher/` | In-app account pill for switching between profile views (ADR-020 Phase 1) | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/profileSwitcher/README.md) |
| **Profile Unread** | `app/profileUnread/` | Aggregates per-profile unread counts into one tray badge (ADR-020 Phase 2) | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/profileUnread/README.md) |
| **Custom Stickers** | `app/customStickers/` | Opt-in sticker folder and URL import, sent into the compose box as a paste event | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/customStickers/README.md) |
| **Profile Dialogs** | `app/profileDialogs/` | Add-profile, manage-profiles, and switch-profile UI dialogs | [ADR-020](./adr/020-multi-account-profile-switcher.md) |
| **Profile Unread** | `app/profileUnread/` | Aggregates unread across profiles into one tray badge, dock count and tooltip | [ADR-020](./adr/020-multi-account-profile-switcher.md), [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/profileUnread/README.md) |
| **Profile Notifications** | `app/profileNotifications/` | Per-profile `disableNotifications` and `muted`, enforced in each profile's renderer | [ADR-020](./adr/020-multi-account-profile-switcher.md), [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/profileNotifications/README.md) |
| **Profile Activation** | `app/profileActivation/` | Clicking a notification switches to the profile that raised it | [ADR-020](./adr/020-multi-account-profile-switcher.md), [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/profileActivation/README.md) |
| **Join Meeting Dialog** | `app/joinMeetingDialog/` | Join Meeting dialog for deep-link navigation handling | — |

## System Integration Modules

OS-level integrations and platform-specific functionality.

| Module | Path | Purpose | Documentation |
|--------|------|---------|---------------|
| **Idle Monitor** | `app/idle/` | System idle state monitoring & status correlation | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/idle/README.md) |
| **Login** | `app/login/` | Authentication and login flow management | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/login/README.md) |
| **SSO Password Pre-fill** | `app/ssoPasswordPrefill/` | Opt-in pre-fill of the Microsoft/federated **web** sign-in form: account, password from a command, optional auto-advance and MFA method ([#2794](https://github.com/IsmaelMartinez/teams-for-linux/issues/2794)). Distinct from `app/login/`, which drives the native HTTP Basic/NTLM dialog. | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/ssoPasswordPrefill/README.md) |
| **Menus** | `app/menus/` | Application menu bar and context menus | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/menus/README.md) |
| **Spell Check Provider** | `app/spellCheckProvider/` | Text spelling correction integration | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/spellCheckProvider/README.md) |

## Utility & Infrastructure Modules

Supporting infrastructure, utilities, and cross-cutting concerns.

| Module | Path | Purpose | Documentation |
|--------|------|---------|---------------|
| **Shared** | `app/_shared/` | Cross-module shared utilities and constants | — |
| **Audio** | `app/audio/` | Sound playback via system audio commands (`paplay`, `aplay`, `afplay`) | — |
| **Utils** | `app/utils/` | Shared utilities (window positioning, log sanitization) | — |
| **Helpers** | `app/helpers/` | Shared utility functions and common logic | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/helpers/README.md) |
| **Cache Manager** | `app/cacheManager/` | Application cache handling | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/cacheManager/README.md) |
| **Config** | `app/config/` | Configuration file loading and parsing | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/config/README.md) |
| **Connection Manager** | `app/connectionManager/` | Network connectivity and connection state | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/connectionManager/README.md) |
| **Partitions** | `app/partitions/` | Electron partition management for sessions | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/partitions/README.md) |
| **Background Portal** | `app/backgroundPortal/` | Flatpak background-running request and status over `org.freedesktop.portal.Background` | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/backgroundPortal/README.md) |
| **Security** | `app/security/` | IPC allowlist and sender pinning, webview guard, session permission policy ([ADR-035](adr/035-renderer-trust-boundary.md)) | [Security Architecture](security-architecture.md) |
| **Control** | `app/control/` | Transport-neutral named Teams actions and observed state for optional adapters ([ADR-033](adr/033-dbus-control-api.md)) | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/control/README.md) |
| **D-Bus** | `app/dbus/` | Opt-in Linux session-bus adapter for the control service | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/dbus/README.md), [D-Bus control guide](dbus-control.md) |
| **Certificate** | `app/certificate/` | Custom certificate handling | [User Guide](../certificate.md) |

## UI Components

Special-purpose windows and UI elements.

| Module | Path | Purpose | Documentation |
|--------|------|---------|---------------|
| **Documentation Window** | `app/documentationWindow/` | In-app documentation viewer | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/documentationWindow/README.md) |
| **GPU Info Window** | `app/gpuInfoWindow/` | GPU information display window | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/gpuInfoWindow/README.md) |
| **Diagnostics** | `app/diagnostics/` | Builds the Debug → Copy Diagnostics report for bug reports | [README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/diagnostics/README.md) |
| **Screen Picker** | `app/screenPicker/` | Screen/window selection interface | No README yet |

## Assets

| Path | Purpose |
|------|---------|
| `app/assets/` | Icons, sounds, and static resources ([README](https://github.com/IsmaelMartinez/teams-for-linux/blob/main/app/assets/README.md)) |

## Module Development Guidelines

### Creating New Modules

When adding a new module to the application:

1. **Create a dedicated directory** under `app/` with a descriptive name
2. **Add a README.md** documenting:
   - Module purpose and responsibilities
   - Public API and IPC channels (if any)
   - Dependencies on other modules
   - Usage examples
3. **Follow single responsibility principle** - one module, one clear purpose
4. **Use dependency injection** - accept dependencies as constructor/function parameters
5. **Document IPC channels** - add descriptive comments above IPC registrations
6. **Update IPC allowlist** - add new channels to `app/security/ipcValidator.js`
7. **Generate IPC docs** - run `npm run generate-ipc-docs` after adding IPC channels
8. **Add to this index** - update the appropriate category in this document

### Module Structure Best Practices

```
app/myModule/
├── README.md              # Module documentation
├── index.js               # Public interface / entry point
├── service.js             # Service class (if applicable)
├── preload.js             # Preload script (if needs IPC)
└── tests/                 # Unit tests (future)
    └── myModule.spec.js
```

### IPC Channel Guidelines

- **Naming convention**: `module-name:action` (e.g., `screen-sharing:get-sources`)
- **Add descriptive comments** above `ipcMain.handle()` or `ipcMain.on()` calls
- **Register in allowlist**: Add to `app/security/ipcValidator.js`
- **Generate documentation**: Run `npm run generate-ipc-docs`
- **Document in module README**: List all IPC channels with descriptions

See [IPC API Documentation](ipc-api.md) for all available IPC channels.

## Architecture Patterns

### Module Dependencies

Modules are organized in a hierarchical dependency structure:

```mermaid
graph TD
    A[app/index.js] --> B[Startup]
    A --> C[Main App Window]
    A --> D[App Configuration]

    C --> E[Screen Sharing]
    C --> F[Notifications]
    C --> G[MQTT]

    E --> H[Browser/Injected Scripts]
    F --> H
    G --> H

    D --> I[Config Loader]

    J[Helpers] --> C
    J --> E
    J --> F
```

### Communication Patterns

- **IPC (Inter-Process Communication)**: Main process ↔ Renderer process
- **Event Emitters**: Within main process for loose coupling
- **Dependency Injection**: Pass dependencies explicitly, avoid global state
- **Configuration-First**: Modules read from centralized config object

## Related Documentation

- **Contributing Guide**: [Development Guidelines](contributing.md)
- **IPC API Reference**: [IPC Channel Documentation](ipc-api.md)
- **Configuration Options**: [Configuration Reference](../configuration.md)
- **Architecture Decisions**: [ADR Index](adr/README.md)

## Questions?

- **"Where should I add new functionality?"** → Check if an existing module fits, otherwise create a new focused module
- **"How do I communicate between modules?"** → Use dependency injection and IPC for renderer↔main communication
- **"Which modules are most important to understand?"** → Start with Core Modules, then explore Feature Modules
- **"How do I add a new IPC channel?"** → See [Module Development Guidelines](#module-development-guidelines) above
