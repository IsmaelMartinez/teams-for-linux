# Browser Tools

Client-side scripts that are injected into the Microsoft Teams web interface to provide enhanced functionality and integrate with the desktop environment.

## Overview

These tools operate in the renderer process and interact directly with the Teams web application DOM and APIs. They are loaded via the preload script and initialized based on configuration settings.

## Available Tools

### Core Functionality

#### [activityHub.js](activityHub.js)
Monitors Teams activity and user presence for system integration.

#### [mutationTitle.js](mutationTitle.js)  
Uses MutationObserver to track title changes for unread message counting and tray icon updates.

#### [reactHandler.js](reactHandler.js)
Handles React application detection, version detection, and provides safe access to Teams internal React structures.

#### [settings.js](settings.js)
Manages application settings and configuration synchronization between main and renderer processes.

### Media & Communication

#### [disableAutogain.js](disableAutogain.js)
Disables microphone auto-gain control by intercepting `getUserMedia` calls and modifying audio constraints. Supports both modern (`autoGainControl`) and legacy (`googAutoGainControl`) MediaStream APIs.

**Configuration**: `media.microphone.disableAutogain: true`
**Use Case**: Professional audio setups, external mixers, manual gain control preference

#### [ignoreSystemMute.js](ignoreSystemMute.js)
Stops Teams' in-app mute button from following the operating system microphone mute on Linux. Chromium polls the OS capture source every second and reports its mute state to the page as a `MediaStreamTrack` mute event with `track.muted === true`; Teams mirrors that onto its own button. This tool intercepts `getUserMedia` and neutralises the OS-mute signal on the local capture track only, so remote participants' mute state stays visible and the system mute still cuts the transmitted audio.

**Configuration**: `media.microphone.ignoreSystemMute: true`
**Use Case**: Users who mute exclusively at the OS or hotkey level and want the Teams button to stay put

#### [audioDeviceRecovery.js](audioDeviceRecovery.js)
Keeps audio working on Linux when devices appear or disappear while Teams is running. Bluetooth headsets are the usual trigger: PipeWire/PulseAudio switch them from the A2DP (music) profile to HFP (call) when the microphone is opened and back when the call ends, and on Ubuntu 22.04/24.04 sound servers the headset microphone only exists in the call profile. Chromium only notices audio device changes on Linux through udev `sound` events, which Bluetooth devices never emit, so Teams keeps a stale list and keeps asking for a device that is gone. This works around [crbug.com/364179206](https://issues.chromium.org/issues/364179206); once Chromium takes device changes from the sound server, the polling should no longer be needed.

The tool polls `enumerateDevices()` every 5 seconds during a call or while the window has focus, when the window gets focus, and shortly after the microphone is opened or a call ends, and makes sure Teams gets a `devicechange` when the list differs. When a pinned microphone or speaker fails with a device error (`NotFoundError`, `OverconstrainedError`, `NotReadableError`, `AbortError`) it tries the same device for about 2.5 seconds, because a headset is only briefly missing mid profile switch, and then uses the system default. Successful requests are passed through untouched, and the original error is rethrown if the fallback fails too. The poller is skipped when `media.preventDeviceSwitching` is on.

**Configuration**: `media.audioDeviceRecovery.enabled: true` (Linux only, off by default)
**Use Case**: Bluetooth headsets that stop working after a call, headsets connected after launch not showing up until restart (#864, #2168, #2531)

#### [overrideMicConstraints.js](overrideMicConstraints.js)
Overrides the microphone audio constraints Teams requests via `getUserMedia`, letting users disable WebRTC APM processing (echo cancellation, noise suppression, auto gain control) or pin `channelCount` / `sampleRate` at the Chromium/WebRTC layer. This is the Linux equivalent of the "High fidelity music mode" Microsoft only exposes on Windows Teams.

**Configuration**:
```json
{
  "media": {
    "microphone": {
      "overrideConstraints": {
        "enabled": true,
        "echoCancellation": false,
        "noiseSuppression": false,
        "autoGainControl": false,
        "channelCount": 2,
        "sampleRate": 48000
      }
    }
  }
}
```

Omitting a key means "do not touch that constraint" — users who only want to disable noise suppression do not need to pin a sample rate their device cannot honour.

**Use Case**: Podcasters, streamers, and anyone routing hardware audio effects (vocoder voice effects, sound-pad effects from a RØDECaster Duo / Stream Deck) into meetings where WebRTC APM would otherwise gate them as non-speech noise.

#### [cameraResolution.js](cameraResolution.js)
Removes or overrides video resolution constraints that Microsoft Teams sets when accessing the camera. By default, Teams requests 720p which may not be the native or preferred resolution of the camera.

**Configuration**:
```json
{
  "media": {
    "camera": {
      "resolution": {
        "enabled": true,
        "mode": "remove"
      }
    }
  }
}
```

**Modes**:
- `remove` (default): Removes all resolution constraints, allowing the camera to use its native resolution
- `override`: Sets camera to a specific resolution specified by `width` and `height`

**Override Example**:
```json
{
  "media": {
    "camera": {
      "resolution": {
        "enabled": true,
        "mode": "override",
        "width": 1920,
        "height": 1080
      }
    }
  }
}
```

**Use Case**: Cameras that support higher resolutions than 720p, professional video setups, improving video quality in meetings

#### [cameraAspectRatio.js](cameraAspectRatio.js)
Fixes camera video stretching when moving Teams between monitors with different orientations (horizontal to vertical or vice versa). Intercepts `getUserMedia` calls to monitor video tracks and reapplies proper aspect ratio constraints to the MediaStreamTrack when window size changes are detected, ensuring remote participants don't see a stretched video feed.

**Configuration**:
```json
{
  "media": {
    "camera": {
      "autoAdjustAspectRatio": {
        "enabled": true
      }
    }
  }
}
```

**Use Case**: Multi-monitor setups with different orientations, prevents stretched/distorted camera feed when moving windows between portrait and landscape monitors

#### [callParticipants.js](callParticipants.js)
Reads the remote participants on the meeting stage and who is speaking, and sends them to the main process for the D-Bus `CallParticipantsChanged` signal. Each tile has `data-tid="voice-level-stream-outline"`; its `::before` is opaque while that person speaks. The display name is the tile's text, one entry per tile. Polls every 500 ms during a call and sends only changes. Names are never logged.

**Configuration**: `dbusControl.enabled: true` and `dbusControl.callParticipants: true` (Linux only)
**Use Case**: Local note takers and accessibility tools that attribute speech to participants

#### [wakeLock.js](wakeLock.js)
Prevents system sleep during meetings and active calls.

#### [documentPictureInPicture.js](documentPictureInPicture.js)
Replaces `window.documentPictureInPicture` so the Teams web Call Monitor ([MC1462921](https://mc.merill.net/message/MC1462921)) can show its floating call controls. Electron exposes the API, but the window from `requestWindow()` is closed about a millisecond after it resolves and is never drawn. The replacement opens a same-origin `about:blank` popup under a frame name the main process picks at random each launch and passes in through the config, so cross-origin frames inside Teams cannot open the window themselves. The main process ([../../mainAppWindow/documentPictureInPicture.js](../../mainAppWindow/documentPictureInPicture.js)) allows it as an always-on-top window. The page can open or resize it to at most 800×600, so page script cannot cover the screen with it, but the user can resize or maximize it, and later windows open at the size the user last chose until the app restarts. All other `about:blank` popups stay denied. Teams renders its compact meeting view into the popup's document, with the event handlers running in the main window, so the call itself never leaves the main window. Returning to the meeting, closing the popup or pressing its share button moves the view back to the main window, and sharing then runs as usual. The popup has no frame button for that, unlike Chrome's native PiP window ("back to tab"), so the tool adds a round "Back to call" button in its bottom-right corner that shows and focuses the main window, also when it is minimized or hidden to the tray, and closes the popup. A page focus request cannot do that in Electron, so the button sends `pip-back-to-call` to the main process, on a real user click only. Teams rewrites the popup's document after it opens, which removes the button and its click listener, so the tool checks every 500 ms and rebuilds it when it is missing. The tool logs `[DOCUMENT_PIP]` lines when Teams requests a window or registers the `enterpictureinpicture` media session action. These lines contain no meeting or user data.

**Configuration**: `media.documentPictureInPicture` (default `true`; set `false` to fall back to Electron's native, broken API)
**Limitations**: user activation from a click in the popup does not reach the main window, as it does with native PiP, so gesture-gated APIs called from popup buttons (clipboard writes, fullscreen) may be refused. Chrome opens PiP automatically on tab switch through the `enterpictureinpicture` media session action, and Electron has no equivalent trigger. Wayland compositors may not honour always-on-top.

#### [meetingPopout.js](meetingPopout.js) & [teamsWindowing.js](teamsWindowing.js)
Opens meetings, and the content shared in them, in windows of their own. Teams' web app contains the desktop app's code for this, switched off. The tool switches on Teams' own "Pop out" button for shared content and adds a "Meeting" button for the whole meeting, left of it. Teams opens and fills the windows itself, and the call keeps running in the main window's page. The main process ([../../mainAppWindow/meetingPopout.js](../../mainAppWindow/meetingPopout.js)) lets these windows through by a frame name prefix it picks at random each launch.

**Configuration**: `media.meetingPopout.meeting` and `media.meetingPopout.sharedContent` (both default `false`)
**Limitations**: the "Meeting" button is not translated. All windows belong to one page, so they close with it when it is reloaded. Teams shows its own title bar and notices in every window.

##### Teams internals used by the meeting pop-out

All of them are in `teamsWindowing.js`. At start, the tool gives Teams two minutes to have those the enabled options need. When one is missing or has no effect, it puts Teams' own settings back, removes its button and logs one line that starts with `[MEETING_POPOUT] Switched off until Teams is reloaded:` and names the cause. For an error thrown inside Teams, that is only the error's type, as its text can contain ids.

| Internal | Needed by | Used for | When it changes |
|----------|-----------|----------|-----------------|
| `coreSettings.get(category)` | both | Reading Teams' settings, to check that an override took effect | Off at start: `Teams no longer has: coreSettings.get` |
| `coreSettings.ruleEngine.providers`, the one named `LocalStorageProvider` | both | Overriding settings in every window. Teams' own source for this during development; nothing is written to local storage | Off at start: `... coreSettings LocalStorageProvider`, or `Teams ignores the settings` |
| Setting `calling.enableContentPopout` | content | Showing Teams' "Pop out" button | Off at start: `... calling.enableContentPopout` |
| Setting `core.fcmOverlayAllowList` | both | The views that may open in a new window: `stagecontent` for shared content, `calls` for the meeting, the latter only while popping out | Off at start: `... core.fcmOverlayAllowList`. If only a view's name changed: `Teams opened no window` |
| `activeWindowsService.getActiveWindow` / `setActiveWindow` | meeting | Which call the main window shows, and returning it to the view before (`windowHistory`) | Off at start, or on click: `Teams does not say which call is shown`. Without a view before, a click only logs `Not popping out: ...` |
| `entityCommanding.call.callById`, from the React component around the "More" button | meeting | Showing the call in a new window (`new`) or in the main one (`flush`) | Off when joining a meeting: `... entityCommanding.call.callById` |
| `#hangup-button` | meeting | Knowing that a window shows the call | No "Meeting" button, nothing logged |
| `#callingButtons-showMoreBtn`, `#popout-content-button`, `[data-overflow-item]` | meeting | Placing the "Meeting" button and copying its look | No "Meeting" button: `"More" not found in the meeting toolbar` |

To look at them, open the DevTools console in the main window and start from:

```js
const core = teamsForLinuxReactHandler._getTeams2CoreServices();
core.coreSettings.get("calling").enableContentPopout; // true while the tool is on
core.coreSettings.get("core").fcmOverlayAllowList;
core.activeWindowsService.getActiveWindow("main").activeEntities.mainEntity.type; // "calls" in a meeting
```

The unit tests fake Teams, so check changes in a real meeting, with a second participant who shares content:

1. "Meeting" opens the meeting in its own window and the main window shows the view before.
2. "Pop out", there or in the main window, opens the shared content in its own window, and the meeting window shows the people.
3. The content window stays open and keeps playing when the main window switches to a chat or the calendar.
4. F11 makes both windows fullscreen.
5. Closing the content window puts the content back into the meeting.
6. When the sharing ends, the content window says so and closes on "Dismiss".
7. Closing the meeting window returns the meeting to the main window. If Teams ignores that, the tool tries three times, then shows a notification.
8. Leaving from the meeting window closes it, and the main window stays where it is.
9. A Teams link clicked in either window opens in the main window and brings it forward, also when it was minimised.

### UI & Display

#### [theme.js](theme.js)
Manages application theming, including system theme synchronization and custom CSS injection.

#### [timestampCopyOverride.js](timestampCopyOverride.js)
Enhances timestamp copying functionality in Teams messages.

#### [trayIconChooser.js](trayIconChooser.js) & [trayIconRenderer.js](trayIconRenderer.js)
Handle tray icon selection, rendering, and badge count display based on Teams activity.

#### [zoom.js](zoom.js)
Manages zoom level controls and persistence across sessions.

#### [navigationButtons.js](navigationButtons.js)
Adds back and forward navigation buttons to the Teams interface, similar to the Microsoft official Teams app. Injects styled buttons next to the search region and handles navigation state updates.

### System Integration

#### [emulatePlatform.js](emulatePlatform.js)
Modifies platform detection to improve Teams web compatibility on Linux.

#### [shortcuts.js](shortcuts.js)
Implements custom keyboard shortcuts for in-app actions like zoom control and navigation.

#### [frameless.js](frameless.js)
Ensures proper functionality of the top bar in frameless mode (i.e. without native window title bar).

#### [integratedTitleBar.js](integratedTitleBar.js)
The renderer side of `window.titleBar: "integrated"` (client-side decorations). It keeps the controls in the Teams top bar clickable inside the drag region. It reports the bar's height and colour to the main process (`title-bar-overlay-update`). The native window controls are drawn on that colour at zero alpha, so they sit directly on the page while their hover background still matches it. When Teams' own buttons would sit under the window controls, it reserves space for them. On pages with no Teams top bar, such as sign-in, it adds a drag strip along the top and hides the page scrollbar. Needs `ipcRenderer`. The main-process half is `app/mainAppWindow/titleBar.js`.

#### Global Shortcuts System (Main Process)
System-wide keyboard shortcuts that work even when Teams is not focused. When triggered, the keyboard event is forwarded to Teams, which handles it with its built-in shortcuts. Configured via the `shortcuts.global` array in `config.json` (the flat `globalShortcuts` was removed in 2.36.0 and is ignored).

**Disabled by default** - opt-in by adding shortcuts to your config.

**How it works**: The main process registers global shortcuts and forwards keyboard events to Teams' window, allowing Teams' native shortcuts to work system-wide without needing to find buttons in the DOM.

**Common Teams Shortcuts**:
- `Ctrl+Shift+M` - Toggle mute/unmute
- `Ctrl+Shift+O` - Toggle video (Microsoft lists this for the desktop client only)
- `Ctrl+Shift+H` - Leave/hang up call
- `Ctrl+Shift+K` - Raise/lower hand
- `Ctrl+Shift+B` - Toggle background blur
- `Ctrl+Shift+E` - Start/stop screen sharing
- `Ctrl+Shift+D` - Decline call
- `Ctrl+Shift+C` - Toggle calendar
- `Ctrl+Shift+/` - Show keyboard shortcuts

**Configuration Example** (add to config.json to enable):
```json
{
  "shortcuts": {
    "global": [
      "Control+Shift+M",
      "Control+Shift+O"
    ]
  }
}
```

**Important Notes**:
- 🔑 **Use `Control` not `CommandOrControl`**: Teams uses Ctrl on all platforms, including macOS
- ⚠️ **QWERTY keyboard layout only**: Shortcuts are based on physical QWERTY key positions
- ⚠️ **macOS**: Non-QWERTY layouts (Dvorak, AZERTY, Colemak, etc.) are **not supported** due to [Electron bug #19747](https://github.com/electron/electron/issues/19747)
- On Linux/Windows: Works better but may have issues with layout changes during runtime

Set to empty array `[]` or omit from config to disable. See [Electron Accelerators](https://www.electronjs.org/docs/latest/tutorial/keyboard-shortcuts#accelerators) for key combinations and [Microsoft Teams Keyboard Shortcuts](https://support.microsoft.com/en-us/office/keyboard-shortcuts-for-microsoft-teams-2e8e2a70-e8d8-4a19-949b-4c36dd5292d2) for available Teams shortcuts.

#### [tokenCache.js](tokenCache.js)
Provides authentication token caching and management for improved login persistence.

#### [mqttStatusMonitor.js](mqttStatusMonitor.js)
Monitors Teams user status and sends updates to the main process via IPC for MQTT publishing to home automation systems. Uses a dual-layer detection strategy with MutationObserver for real-time DOM changes (debounced) and polling as a fallback. See the [MQTT module README](../../mqtt/README.md) for full documentation.

**Configuration**: Requires `mqtt.enabled: true` in config
**Requires**: `ipcRenderer` passed during initialization

#### [meetingStartDetector.js](meetingStartDetector.js)
Detection of a scheduled meeting starting (issue #2587). Primary path: Teams' command-reporting stream (via activityHub) carries the meeting-start banner/toast as structured, locale-independent data (intentLevel `LiveMeetingStatus`, toastType `MeetingStart`), deduplicated per callId/toastId. Fallback path: a MutationObserver scoped to toast/alert surfaces with configurable case-insensitive regex patterns (`mqtt.meetingStartDetection.patterns`). Either path notifies the main process via IPC so the `meeting-started` MQTT topic pulses. Matched toast text (which can contain a person's name) is never logged or published.

**Configuration**: Requires `mqtt.enabled: true` and `mqtt.meetingStartDetection.enabled: true` in config
**Requires**: `ipcRenderer` passed during initialization

## Architecture Patterns

### Initialization
All tools follow a consistent initialization pattern:
```javascript
function init(config, ipcRenderer) {
  if (!config.featureEnabled) {
    console.debug("[TOOL_NAME] Feature disabled in configuration");
    return;
  }
  // Tool implementation
}

module.exports = { init };
```

### Configuration-Driven
Tools are conditionally loaded based on configuration settings passed from the main process.

### Logging Standards
Tools use consistent logging patterns with tool-specific prefixes:
- `[DISABLE_AUTOGAIN]` for audio gain control
- `[CAMERA_RESOLUTION]` for camera resolution control
- `[CAMERA_ASPECT_RATIO]` for camera aspect ratio fixes
- `[TRAY_DIAG]` for tray diagnostics
- `[TOKEN_CACHE]` for authentication caching
- `[MEETING_POPOUT]` for the meeting pop-out

### Error Handling
Tools implement defensive programming practices since the Teams DOM can change without notice:
- Try-catch blocks around DOM operations
- Graceful degradation when APIs are unavailable
- Feature detection before attempting operations

## Adding New Tools

When creating new browser tools:

1. **Follow naming conventions**: Use camelCase for file names
2. **Implement standard init pattern**: Accept `config` and optional `ipcRenderer` parameters
3. **Add configuration option**: Update `app/config/index.js` with new settings
4. **Register in preload**: Add to modules array in `app/browser/preload.js`
5. **Document thoroughly**: Add to this README and relevant docs
6. **Use consistent logging**: Follow `[TOOL_NAME]` prefix pattern
7. **Handle errors gracefully**: Teams DOM can change unexpectedly

## Security Considerations

- Tools operate in renderer context with access to Teams web content
- Sensitive operations should use IPC communication with main process
- Validate all DOM queries as Teams interface can change
- Follow principle of least privilege for DOM access
