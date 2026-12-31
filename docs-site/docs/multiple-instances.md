# Multiple Instances (Profiles)

Teams for Linux supports multiple accounts two ways: an **in-app account switcher** that keeps every account in a single window, or **separate isolated instances** that each run as their own process. Either way, sessions, settings, and data stay fully isolated per account.

## Two Ways to Run Multiple Accounts

- **In-app account switcher** (single window, experimental) — enable `multiAccount.enabled` and switch between accounts inside one Teams for Linux window via the **Profiles** menu. Each account is isolated in its own session partition. This is the newer approach introduced in [ADR-020](development/adr/020-multi-account-profile-switcher); see [In-App Account Switcher](#in-app-account-switcher-experimental) below.
- **Separate isolated instances** (multiple windows/processes) — launch a separate process per account, each with its own `--user-data-dir`, icon, and window class. This is the established approach and is documented in the rest of this page.

:::tip When to use which
Use the **in-app switcher** if you want all your accounts in one window with quick switching. Use **separate instances** if you want fully independent windows — distinct taskbar icons, separate window-manager identities, or different per-profile command-line flags.
:::

## In-App Account Switcher (Experimental)

Enable the switcher in your `config.json`:

```json
{
  "multiAccount": {
    "enabled": true
  }
}
```

With the flag on, a **Profiles** menu appears in the application menu:

- **Add profile…** — create a new account profile (name, optional custom URL, optional avatar initials and color).
- **Switch to** — jump between profiles; each runs in its own isolated session (`persist:teams-profile-{uuid}`), so cookies, tokens, and storage never cross tenants.
- **Manage profiles…** — rename or remove existing profiles, and turn each profile's **Notifications** and **Sound** on or off. A profile with notifications off still counts its unread in the tray badge and the switcher.
- **Next profile** / **Previous profile** (`Ctrl+Alt+PageDown` / `Ctrl+Alt+PageUp`) — step through all profiles, pinned or not, in list order, wrapping at the ends. Disabled with fewer than two profiles.

On first launch after enabling the flag, your existing session is migrated into a default **"My account"** profile, so you stay logged in with no re-authentication.

:::note
This feature is under active development. The tray badge and dock count aggregate across profiles (total unread, tooltip lists the top profiles), and a red dot on the switcher pill marks unread in another profile, with per-profile counts in its dropdown. With in-app sign-in recovery (`auth.reauthRecovery.enabled`), a blue dot on the pill and a **Sign-in needed** badge on its row mark a profile that landed on the sign-in page (including hosts in `auth.webLogin.extraHosts`, for tenants whose sign-in goes straight to their own provider). Clicking a notification switches to the profile it came from. Links opened from outside the app (an `msteams:` link, a browser redirector extension, a link given to a second launch) and **Join Meeting** (`Ctrl+J` or the tray) open in the profile you are currently using, not in Profile 0; the same goes for a link the app is launched with. **Return to Teams** switches back to the profile that joined (or, if that profile was removed, reloads the Teams home page in the active one). With in-app sign-in recovery (`auth.reauthRecovery.enabled`), a profile whose session expires is cleared and reloaded on its own; the other profiles, and any call in them, are left alone, and the mid-call prompt names the profile that needs you to sign in again. Expired sign-in cookies are cleaned for every profile at startup and after the computer wakes from sleep. A link a profile opens in a new window goes to your default browser, as in Profile 0, unless it is a Microsoft sign-in page or a site you trust in `urlHandling.navigationLock.extraOrigins` (add a third-party sign-in provider there if its sign-in window ends up in the browser, or if a **Navigation blocked** dialog names it). A window that opened on a link also cannot move on to a site you do not trust. Switch via the **bottom-left avatar pill**, the **Profiles** menu, or — after pinning a profile in **Manage profiles…** — the `Ctrl+Alt+1…5` keyboard shortcuts (up to 5 pinned profiles, slotted in list order; active while the app is focused; Linux/Windows). The cycle chords work under the same conditions; on macOS use the menu items or the pill. The switcher is mutually exclusive with Intune SSO (`auth.intune.enabled`) — see [Configuration](configuration.md#multi-account-profile-switcher-experimental). For the full design and roadmap, see [ADR-020](development/adr/020-multi-account-profile-switcher).
:::

### Open a Given Profile (`--profile-id`)

`--profile-id=<id>` opens the app on that profile. If the app is already running, it switches to the profile and brings the window forward. A Teams link on the same command line opens in that profile.

The id is stored with the profile in `settings.json`, in the app's config directory. With `jq`:

```bash
jq -r '.app.profiles.list[] | "\(.id)  \(.name)"' ~/.config/teams-for-linux/settings.json
```

For Snap and Flatpak, use the config directory listed in [Troubleshooting](troubleshooting.md). Without `jq`, open the file and look for `"id"` next to each `"name"` under `app.profiles.list`.

A launcher for one profile:

```ini
[Desktop Entry]
Name=Teams (Acme)
Exec=teams-for-linux --profile-id=0f8fad5b-d9cb-469f-a165-70867728950e %U
Icon=teams-for-linux
Terminal=false
Type=Application
Categories=Network;InstantMessaging;
StartupWMClass=teams-for-linux
```

- Write it with `=`. The space-separated form (`--profile-id <id>`) is ignored.
- It is a command-line flag only, not a `config.json` option. If given twice, the last one counts.
- An id that matches no profile (including a malformed one or the space-separated form) does not switch profile, and a link on the same command line is not opened, so it cannot open under another account. It is noted once in the log, and never creates a profile. Removing and re-adding a profile gives it a new id, so update its launchers.
- With `multiAccount.enabled` off the flag is ignored, noted once in the log, and a link opens as usual.
- An app started with `--profile-id` returns to that profile when it restarts itself (for example after a config file change), because it restarts with the same arguments.
- All launchers share one running app, so they also share its window, tray icon and window class. For separate windows, use separate instances instead.

## Separate Isolated Instances (Command Line)

The rest of this page covers the separate-instances approach: one process per account, each with its own icon, window class, and data directory — perfect for work and personal accounts you want as fully independent windows.

## Quick Start Examples

### Work Profile
```bash
./teams-for-linux \
  --tray.icon=/path/to/work-icon.png \
  --window.class=teams-work \
  --user-data-dir=/home/user/.config/teams-profile-work
```

### Personal Profile
```bash
./teams-for-linux \
  --tray.icon=/path/to/personal-icon.png \
  --window.class=teams-personal \
  --user-data-dir=/home/user/.config/teams-profile-personal
```

:::tip
Replace the `user-data-dir` with the full path where you want to store the profile data.
:::

## Command Line Options

The options below use the nested names from the [configuration reference](configuration.md). From 2.36.0 the older flat spellings (`--appIcon`, `--appTitle`, `--class`, `--url`) are ignored, and the app names them in a Configuration Warning at startup, so update any `.desktop` files or scripts that still use them (see [Renamed options](configuration.md#renamed-options)).

### `--tray.icon`

Set a custom tray and window icon for each profile:

```bash
--tray.icon=/path/to/icon.png
```

This changes the visual icon used in the title bar and system tray/dock, making it easy to distinguish between different profiles.

### `--app.title`

Label each profile's window and tray tooltip:

```bash
--app.title="Teams - Work"
```

Any value other than the default replaces "Microsoft Teams" at the end of the window title (for example `Chat | Teams - Work`), so taskbars and Alt+Tab show which profile a window belongs to. The same setting is `app.title` in `config.json`.

### `--window.class`

Set the internal application name used by Electron:

```bash
--window.class=teams-work
```

This affects:
- Window manager identification
- Task switcher appearance
- Application grouping in dock/taskbar
- System-level application recognition

### `--user-data-dir`

Specify a custom directory for storing profile data:

```bash
--user-data-dir=/home/user/.config/teams-profile-work
```

Each profile stores separately:
- Login sessions and authentication tokens
- Configuration settings
- Cache data
- Custom backgrounds
- Notification preferences

## Configuration Per Profile

Each profile can have its own `config.json` file in its respective user data directory:

```
/home/user/.config/teams-profile-work/config.json
/home/user/.config/teams-profile-personal/config.json
```

### Example Work Profile Config
```json
{
  "app": {
    "title": "Teams - Work"
  },
  "tray": {
    "iconType": "dark"
  },
  "notifications": {
    "sound": { "enabled": true }
  },
  "appearance": {
    "cssName": "compactDark"
  },
  "window": {
    "closeOnCross": false
  }
}
```

### Example Personal Profile Config
```json
{
  "app": {
    "title": "Teams - Personal"
  },
  "tray": {
    "iconType": "light"
  },
  "notifications": {
    "sound": { "enabled": false }
  },
  "appearance": {
    "cssName": "compactLight"
  },
  "window": {
    "closeOnCross": true
  }
}
```

## Desktop Integration

### Creating Desktop Shortcuts

#### Work Profile Desktop Entry
```ini
[Desktop Entry]
Name=Teams for Linux (Work)
Comment=Microsoft Teams for Linux - Work Profile
Exec=/path/to/teams-for-linux --window.class=teams-work --user-data-dir=/home/user/.config/teams-profile-work --tray.icon=/home/user/.local/share/icons/teams-work.png %U
Icon=teams-work
Terminal=false
Type=Application
MimeType=x-scheme-handler/msteams;x-scheme-handler/web+msteams;
Categories=Network;InstantMessaging;
StartupWMClass=teams-work
```

#### Personal Profile Desktop Entry
```ini
[Desktop Entry]
Name=Teams for Linux (Personal)
Comment=Microsoft Teams for Linux - Personal Profile
Exec=/path/to/teams-for-linux --window.class=teams-personal --user-data-dir=/home/user/.config/teams-profile-personal --tray.icon=/home/user/.local/share/icons/teams-personal.png %U
Icon=teams-personal
Terminal=false
Type=Application
MimeType=x-scheme-handler/msteams;x-scheme-handler/web+msteams;
Categories=Network;InstantMessaging;
StartupWMClass=teams-personal
```

### Choosing Which Instance Opens Teams Links

At startup, each instance registers itself for `msteams:` and `web+msteams:` links, the ones a browser uses to open a meeting in the app. Registering also makes it the default handler, so by default the links go to the instance started last.

To send them to one instance, set `urlHandling.registerProtocols` to `false` in the `config.json` of every other instance:

```json
{
  "urlHandling": {
    "registerProtocols": false
  }
}
```

Or add `--urlHandling.registerProtocols=false` to their command lines. Those instances then no longer register themselves, and still open any link they are given.

Turning the option off does not undo an earlier registration. Restart the other instances with it off, then restart the one that should open the links, so that it becomes the default again.

On Linux, an instance registers the desktop entry named after its `--window.class`: `teams-work.desktop` for `--window.class=teams-work`. Without a custom class, it registers the packaged entry, which opens the default profile. For an instance's own entry to receive links:

- Save it under that name in `~/.local/share/applications/`.
- Keep `%U` at the end of `Exec=`. It passes the link to the app.
- Keep the `MimeType=` line. It lists the instance as an available handler even when the app does not register itself. After adding it, run `update-desktop-database ~/.local/share/applications`.

You can also turn the option off in every instance and choose the default yourself:

```bash
xdg-mime default teams-work.desktop x-scheme-handler/msteams x-scheme-handler/web+msteams
```

To see the current default:

```bash
xdg-mime query default x-scheme-handler/msteams
```

### Shell Scripts for Easy Launch

#### `teams-work.sh`
```bash
#!/bin/bash
/path/to/teams-for-linux \
  --window.class=teams-work \
  --user-data-dir="$HOME/.config/teams-profile-work" \
  --tray.icon="$HOME/.local/share/icons/teams-work.png" \
  "$@"
```

#### `teams-personal.sh`
```bash
#!/bin/bash
/path/to/teams-for-linux \
  --window.class=teams-personal \
  --user-data-dir="$HOME/.config/teams-profile-personal" \
  --tray.icon="$HOME/.local/share/icons/teams-personal.png" \
  "$@"
```

## Advanced Use Cases

### Organization-Specific Profiles

For users managing multiple organizations:

```bash
# Organization A
./teams-for-linux \
  --window.class=teams-org-a \
  --user-data-dir="$HOME/.config/teams-org-a" \
  --app.title="Teams - Org A"

# Organization B  
./teams-for-linux \
  --window.class=teams-org-b \
  --user-data-dir="$HOME/.config/teams-org-b" \
  --app.title="Teams - Org B"
```

### Development vs Production

For developers working with different Teams environments:

```bash
# Production environment
./teams-for-linux \
  --window.class=teams-prod \
  --user-data-dir="$HOME/.config/teams-production" \
  --app.url="https://teams.cloud.microsoft"

# Development/Test environment
./teams-for-linux \
  --window.class=teams-dev \
  --user-data-dir="$HOME/.config/teams-development" \
  --app.url="https://teams-dev.company.com"
```

## Best Practices

### Directory Organization
```
$HOME/.config/
├── teams-profile-work/
│   ├── config.json
│   ├── Cache/
│   └── Partitions/
├── teams-profile-personal/
│   ├── config.json
│   ├── Cache/
│   └── Partitions/
└── teams-for-linux/           # Default profile
    ├── config.json
    └── ...
```

### Icon Management
- Use distinct icons for each profile (different colors, badges, etc.)
- Store icons in `$HOME/.local/share/icons/` for persistence
- Use SVG format when possible for better scaling
- Consider using the same base icon with different overlays

### Naming Conventions
- Use descriptive class names: `teams-work`, `teams-personal`, `teams-client-name`
- Include purpose in directory names: `teams-profile-work`, `teams-profile-personal`
- Use consistent naming across desktop files, scripts, and directories

## Troubleshooting

### Profiles Not Isolated
- **Check user-data-dir**: Ensure each profile uses a different directory
- **Verify class names**: Different `--window.class` values help window managers distinguish instances
- **Clear conflicting cache**: Remove cache if profiles seem to share data

### Teams Links Open in the Wrong Profile
- **Check which instances register**: By default the instance started last takes the links, see [Choosing Which Instance Opens Teams Links](#choosing-which-instance-opens-teams-links)

### Icons Not Showing
- **Check file paths**: Ensure icon files exist and are readable
- **Restart window manager**: Some changes require restarting the desktop environment
- **Icon cache**: Clear icon cache with `gtk-update-icon-cache` if needed

### Configuration Not Applied
- **Verify config location**: Ensure `config.json` is in the correct profile directory
- **JSON syntax**: Validate JSON syntax using `jq` or online validators
- **File permissions**: Ensure config files are readable by the application

## Community Tools

- [teams-for-linux-multiclient](https://github.com/JamesStuder/teams-for-linux-multiclient) (KDE Plasma 6): runs one isolated instance per tenant with its own window class and `--user-data-dir`, and replaces the per-instance tray icons with a single icon that shows the combined unread count and a submenu per instance. Not maintained by this project.

## Related Documentation

- [Configuration Options](configuration.md) - All available configuration options
- [Troubleshooting](troubleshooting.md) - General troubleshooting guide