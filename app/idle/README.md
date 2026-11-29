# Idle Monitor Module

Monitors system idle state and correlates it with Teams user presence status.

## IdleMonitor Class

Tracks system idle state via Electron's powerMonitor API and maintains user status correlation.

On Linux, when powerMonitor reports the system as active, the monitor also asks GNOME's compositor for the session idle time (`org.gnome.Mutter.IdleMonitor.GetIdletime`, see `mutterIdleTime.js`) and reports `idle` once that passes the timeout. Under XWayland the X server can lack the idle counter powerMonitor reads, so without this the system never looks idle and Teams keeps the user active, which also holds back notifications on mobile. Desktops without Mutter are asked once and then left alone.

**Dependencies:**
- `config` - Application configuration object
- `getUserStatus` - Function that returns current Teams user status

**IPC Channels:**
- `get-system-idle-state` - Returns system idle state and user status correlation

**Usage:**
```javascript
const getUserStatus = () => userStatus;
const idleMonitor = new IdleMonitor(config, getUserStatus);
idleMonitor.initialize();
```

**Configuration:**
- `config.appIdleTimeout` - Seconds before system considered idle
- `config.appIdleTimeoutCheckInterval` - Poll interval while active, watching for idle onset (seconds)
- `config.appActiveCheckInterval` - Poll interval while idle, watching for the return to activity (seconds)

**Response Format:**
```javascript
{
  system: "active" | "idle" | "locked",  // Current system state
  userIdle: -1 | number,                 // User status when went idle
  userCurrent: number                    // Current user status
}
```
