# MQTT Module

This module provides bidirectional MQTT integration for Teams for Linux, allowing you to:
- **Publish** your Teams status to an MQTT broker for home automation
- **Receive** action commands from MQTT to control Teams (toggle mute, video, etc.)

## Features

### Status Publishing (Outbound)
- Publishes Teams status changes to MQTT broker
- JSON payload with status, timestamp, and client information
- Automatic reconnection handling
- Retained messages for persistent status
- Status change detection to avoid duplicate publishes

### Command Reception (Inbound)
- Receives action commands from MQTT broker
- Executes Teams keyboard shortcuts (toggle mute, video, raise hand, etc.)
- Security features: action whitelist, JSON validation
- Configurable MQTT connection settings

## Configuration

The MQTT module is configured through the main application configuration. Add the following to your `config.json`:

```json
{
  "mqtt": {
    "enabled": true,
    "brokerUrl": "mqtt://your-mqtt-broker:1883",
    "username": "your-username",
    "password": "your-password",
    "clientId": "teams-for-linux",
    "topicPrefix": "teams",
    "statusTopic": "status",
    "commandTopic": "command",
    "homeAssistant": {
      "enabled": true,
      "discoveryPrefix": "homeassistant",
      "deviceName": "Teams for Linux"
    }
  }
}
```

### Configuration Options

- **enabled**: `boolean` - Enable/disable MQTT integration (default: false)
- **brokerUrl**: `string` - MQTT broker URL (e.g., `mqtt://192.168.1.100:1883`)
- **username**: `string` - MQTT username (optional)
- **password**: `string` - MQTT password (optional)
- **clientId**: `string` - Unique client identifier (default: "teams-for-linux")
- **topicPrefix**: `string` - Topic prefix for all messages (default: "teams")
- **statusTopic**: `string` - Topic name for status messages (default: "status")
- **commandTopic**: `string` - Topic name for receiving commands (default: "" - disabled). Set to "command" to enable bidirectional mode.
- **statusCheckInterval**: `number` - Polling fallback interval in milliseconds for status detection (default: 10000)
- **mediaTopics**: `object` - Custom subtopic names for the call, camera, microphone and screen-sharing topics (see the [MQTT guide](../../docs-site/docs/mqtt-integration.md#media-topics))
- **homeAssistant.enabled**: `boolean` - Enable Home Assistant MQTT auto-discovery (default: false)
- **homeAssistant.discoveryPrefix**: `string` - HA discovery topic prefix (default: "homeassistant")
- **homeAssistant.deviceName**: `string` - Device name shown in Home Assistant (default: "Teams for Linux")
- **incomingCallCaller.enabled**: `boolean` - Publish the ringing call's caller (name, number, call queue) as JSON to `{topicPrefix}/incoming-call/caller` (default: false, since it sends callers' personal details to the broker — see issue #3019)
- **calendarExport.enabled**: `boolean` - Let the `get-calendar` command publish your calendar events to the broker (default: false, since it sends your calendar to the broker; also needs `graphApi.enabled` and a command topic). While false, `get-calendar` commands are refused.
- **meetingStartDetection.enabled**: `boolean` - Enable detection of a scheduled meeting starting, published as a pulse to `{topicPrefix}/meeting-started` (default: false, experimental — see issue #2587). Both the primary and DOM-fallback detection paths are described in [app/browser/tools/README.md](../browser/tools/README.md); an earlier calendar-polling design was dropped in favor of this approach and lives in [git history](https://github.com/IsmaelMartinez/teams-for-linux/commits/main/docs-site/docs/development/plan/mqtt-incoming-call-plan.md) under `docs-site/docs/development/plan/mqtt-incoming-call-plan.md`.
- **meetingStartDetection.patterns**: `string[]` - Case-insensitive regular expressions for the DOM fallback path (default: `["meeting started", "started the meeting"]`; English-only — override for other Teams UI languages). Primary detection uses Teams' internal command stream and ignores these.
- **meetingStartDetection.resetSeconds**: `number` - Seconds before the meeting-started topic auto-resets to `false` (default: 10)

## MQTT Topics

### Status Publishing (Outbound)
Status updates are published to: `{topicPrefix}/{statusTopic}`

Example: `teams/status`

### Command Reception (Inbound)
Commands are received from: `{topicPrefix}/{commandTopic}`

Example: `teams/command`

## Message Format

### Status Messages (Outbound)

Status messages are published as JSON with the following structure:

```json
{
  "status": "available",
  "statusCode": 1,
  "timestamp": "2023-01-15T10:30:00.000Z",
  "clientId": "teams-for-linux"
}
```

#### Status Values

- `unknown` (code: -1) - Status unknown
- `available` (code: 1) - Available
- `busy` (code: 2) - Busy
- `do_not_disturb` (code: 3) - Do Not Disturb
- `away` (code: 4) - Away
- `be_right_back` (code: 5) - Be Right Back

### Command Messages (Inbound)

Command messages should be sent as JSON with the following structure:

```json
{
  "action": "toggle-mute",
  "timestamp": "2023-01-15T10:30:00.000Z",
  "requestId": "optional-request-id"
}
```

#### Supported Actions

- `toggle-mute` - Toggle microphone mute (Ctrl+Shift+M)
- `mute` and `unmute` - Set the microphone state; they send the same shortcut only when the tracked state would change (`force` is described in the [MQTT guide](../../docs-site/docs/mqtt-integration.md#state-aware-mute-and-unmute))
- `toggle-video` - Toggle video on/off (Ctrl+Shift+O)
- `toggle-hand-raise` - Toggle hand raise in meeting (Ctrl+Shift+K)
- `leave` - Leave/hang up the active call (Ctrl+Shift+H)
- `get-calendar` - Publish calendar events between `startDate` and `endDate` to `{topicPrefix}/calendar`; needs `graphApi.enabled`, `calendarExport.enabled` and a command topic (no shortcut). The dates are ISO 8601 strings (`2025-11-27` or `2025-11-27T10:00`, with optional seconds, fraction and `Z` or offset), the start before the end, at most 366 days apart
- `accept-audio` and `accept-video` - Answer the ringing call with audio only or with video (no shortcut)
- `decline` - Decline the ringing call (no shortcut)
- `set-status` - Set your presence to `status`: `available`, `busy`, `do_not_disturb`, `away`, `be_right_back` or `offline` (no shortcut)
- `reset-status` - Clear a presence set with `set-status` (no shortcut)

Command messages are ignored when the broker delivers them as retained messages (on connect or reconnect) or when they are longer than 2048 bytes, and only the arguments declared for the command are read (`app/mqtt/index.js`, `handleMessage` and `handleCommand`). `app/mqtt/calendarCommand.js` handles `get-calendar`, and `app/mqtt/controlCommands.js` hands the call and presence actions to the control service D-Bus also uses (`app/control/teamsControlService.js`). A plain `mqtt://` broker that is not on this machine logs a one-time warning that the connection is not encrypted.

The generated [automation contract reference](../../docs-site/docs/automation-contract-generated.md) lists every topic, payload and command, and the AsyncAPI document it links describes the MQTT side.

#### Command Security

Commands are validated with the following security measures:
- **Action whitelist**: Only the supported actions listed above are allowed
- **JSON validation**: Commands must be valid JSON
- **Localhost recommended**: For maximum security, use a localhost MQTT broker (`mqtt://localhost:1883`)

#### Sending Commands

Using `mosquitto_pub`:

```bash
# Toggle mute
mosquitto_pub -h localhost -t "teams/command" -m '{"action":"toggle-mute"}' -q 1

# Toggle video
mosquitto_pub -h localhost -t "teams/command" -m '{"action":"toggle-video"}' -q 1

# Toggle hand raise
mosquitto_pub -h localhost -t "teams/command" -m '{"action":"toggle-hand-raise"}' -q 1

# Leave call
mosquitto_pub -h localhost -t "teams/command" -m '{"action":"leave"}' -q 1
```

## Home Assistant Auto-Discovery

When `mqtt.homeAssistant.enabled` is `true`, Teams for Linux publishes MQTT discovery messages that automatically create the following entities in Home Assistant:

The entities (sensors for status and microphone; binary sensors for in-call, incoming call, meeting started, screen sharing and camera; buttons for the keyboard-shortcut, call and reset-status commands; and a select for presence) are listed in the generated [automation contract reference](../../docs-site/docs/automation-contract-generated.md#home-assistant-entities). Buttons and the select are only created when `commandTopic` is set.

All entities are grouped under a single **Teams for Linux** device in Home Assistant and respect the `availability_topic` (`{topicPrefix}/connected`) — entities show as unavailable when Teams for Linux is not running.

Discovery configurations are published with `retain: true` and re-published on every broker connection, so entities survive broker restarts.

## Testing

### Testing Status Publishing

To test status publishing, use mosquitto to subscribe to the status topic:

```bash
# Start mosquitto broker (if not already running)
mosquitto -v

# In another terminal, subscribe to status topic
mosquitto_sub -h localhost -t "teams/status" -v

# Change your Teams status and watch for updates
```

### Testing Command Reception

To test command reception, publish test commands:

```bash
# Test toggle mute
mosquitto_pub -h localhost -t "teams/command" -m '{"action":"toggle-mute"}' -q 1

# Test toggle video
mosquitto_pub -h localhost -t "teams/command" -m '{"action":"toggle-video"}' -q 1

# Test with timestamp and requestId
mosquitto_pub -h localhost -t "teams/command" -m '{"action":"toggle-hand-raise","timestamp":"2025-01-15T10:30:00Z","requestId":"test-123"}' -q 1
```

**Expected behavior:**
- Teams should execute the corresponding keyboard shortcut
- Application logs should show: `[MQTT] Received valid command: <action>`
- Application logs should show: `[MQTT] Executed command '<action>' -> <shortcut>`

## Troubleshooting

### Status Publishing Issues

1. **Connection Issues**: Check broker URL, credentials, and network connectivity
2. **No Status Updates**: Verify MQTT is enabled and Teams status is changing
3. **Authentication Errors**: Validate username/password configuration
4. **Topic Not Receiving**: Check topic configuration and broker permissions

### Command Reception Issues

1. **Commands Not Working**:
   - Verify MQTT is enabled in config
   - Check that you're subscribed to the command topic (`teams/command`)
   - Check application logs for validation errors
   - Ensure JSON is valid (use a JSON validator)

2. **Invalid Action Errors**:
   - Verify action is in the whitelist (see "Supported Actions" above)
   - Check spelling and case sensitivity (use lowercase with hyphens)

3. **Window Not Available**:
   - Ensure Teams for Linux window is open
   - Check logs for "window not available" messages

Enable debug logging to see MQTT activity in the application logs.

## Architecture

The MQTT module consists of:

- **MQTTClient** (`app/mqtt/index.js`) - Main MQTT client managing bidirectional communication
  - Publishes status updates to broker
  - Subscribes to command topic
  - Validates and processes incoming commands
  - Emits command events to main process
- **StatusMonitor** (`app/browser/tools/mqttStatusMonitor.js`) - Browser-side status detection using MutationObserver + polling
- **Command Execution** (`app/index.js`) - Main process command handler that sends each action to its keyboard shortcut, the control service or the calendar export
- **IPC Integration** - Communication between browser and main process via `user-status-changed` channel

## Implementation Notes

### Status Detection Strategy

The status monitor uses a dual-layer approach for robust detection:

1. **MutationObserver (Primary)** - Watches for real-time DOM changes with 300ms debouncing
   - Monitors status-related attributes: `class`, `aria-label`, `title`, `data-testid`
   - Debounced to prevent excessive checks during UI animations
   - Provides instant updates when Teams status changes

2. **Polling (Fallback)** - Periodic checks as backup (default: 10 seconds, configurable)
   - Ensures status is detected even if DOM events are missed
   - Configurable via `mqtt.statusCheckInterval` in config

### Command Processing Flow

1. **MQTT Broker** receives command from external source (mosquitto_pub, automation systems, etc.)
2. **MQTTClient** receives message on command topic
3. **Validation** checks JSON format and action whitelist
4. **Event Emission** MQTTClient emits 'command' event
5. **Main Process** maps action to Teams keyboard shortcut
6. **Execution** sends keyboard event to Teams window via `sendKeyboardEventToWindow`

### Security Features

- **Action Whitelist**: Only predefined actions are allowed
- **JSON Validation**: Commands must be valid JSON objects
- **Localhost Recommendation**: Users should use localhost broker for maximum security

### Additional Features

- Only publishes status changes (deduplication prevents MQTT spam)
- Retains last message for persistence (new subscribers get current status)
- Automatically reconnects on connection loss
- Gracefully handles Teams UI changes with multiple detection strategies
- Command validation with detailed error logging
