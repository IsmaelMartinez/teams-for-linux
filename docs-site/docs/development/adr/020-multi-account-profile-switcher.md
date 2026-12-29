---
id: 020-multi-account-profile-switcher
---

# ADR 020: Multi-Account Profile Switcher

## Status

✅ Implemented (Phase 1, v2.9.0 onwards)

Phase 1 landed incrementally starting in v2.9.0: the `multiAccount.enabled` flag and Intune mutex ([#2450](https://github.com/IsmaelMartinez/teams-for-linux/pull/2450)), the add-profile dialog with first-run bootstrap ([#2496](https://github.com/IsmaelMartinez/teams-for-linux/pull/2496)), the manage-profiles dialog with rename and remove ([#2510](https://github.com/IsmaelMartinez/teams-for-linux/pull/2510)), and the Profiles menu ([#2489](https://github.com/IsmaelMartinez/teams-for-linux/pull/2489)), followed by the switcher pill ([#2661](https://github.com/IsmaelMartinez/teams-for-linux/pull/2661)) in v2.14.0 and the `Ctrl+Alt+1…5` pinned-profile shortcuts ([#2787](https://github.com/IsmaelMartinez/teams-for-linux/pull/2787)) in v2.16.0. Phase 2 has started with the sender-to-profile attribution map ([#2865](https://github.com/IsmaelMartinez/teams-for-linux/pull/2865), v2.19.0), descendant attribution plus a window-open policy for profile views ([#2916](https://github.com/IsmaelMartinez/teams-for-linux/pull/2916)), and per-profile unread aggregation with the summed tray badge ([#2980](https://github.com/IsmaelMartinez/teams-for-linux/pull/2980)). Of Phase 3, the cycle shortcut and the `--profile-id` flag are implemented (see § "Phased Delivery"), and the pinned sidebar and drag-to-reorder were dropped. The work is tracked in [#2495](https://github.com/IsmaelMartinez/teams-for-linux/issues/2495), and [#2947](https://github.com/IsmaelMartinez/teams-for-linux/issues/2947), a Phase 1 bug where the secondary profile view was not resized after maximize/restore on XWayland, is fixed ([#3257](https://github.com/IsmaelMartinez/teams-for-linux/pull/3257)).

## Context

Community demand for hosting multiple Microsoft 365 tenants inside a single running app instance has been consistent for 7+ years across issues [#72](https://github.com/IsmaelMartinez/teams-for-linux/issues/72), [#438](https://github.com/IsmaelMartinez/teams-for-linux/issues/438), [#1656](https://github.com/IsmaelMartinez/teams-for-linux/issues/1656), and [#1830](https://github.com/IsmaelMartinez/teams-for-linux/issues/1830). Users — typically consultants, MSPs, and multi-org employees — need to be logged into 3–10 tenants during a working day, and want parity with the official Windows Teams client's top-right avatar account switcher.

**Investigation Date:** 2026-04-16

**Today's workaround** (documented in `docs-site/docs/multiple-instances.md`) is the `--user-data-dir` CLI flag, optionally combined with `customUserDir` and per-tenant `--class` / `--appIcon` values. This works but is clunky:

- One tray icon per tenant instead of one unified icon
- Manual `.desktop` entry creation for every new tenant
- No cross-tenant notifications (inactive instances only notify when focused)
- Higher total memory than a shared process
- No in-app UX — the user's mental model is "six separate apps"

**Distinction from ADR-010:** ADR-010 rejected **multiple `BrowserWindow`s for a single account** (pop-out chats, floating meetings). This ADR proposes **multiple accounts inside a single `BrowserWindow`** — a fundamentally different problem with a compatible solution. The maintainer anticipated this distinction in [#72](https://github.com/IsmaelMartinez/teams-for-linux/issues/72):

> "Ideally we use BrowserViews inside one single BrowserWindow (to avoid memory going up to the roof), and have some sort of tabs"

The `BrowserView` API has since been superseded by `WebContentsView` (Electron 30+), which is the current recommendation and aligns with the ongoing Electron 41 baseline.

## Decision

**Adopt a single-`BrowserWindow` + one-`WebContentsView`-per-profile architecture.** The application remains a single window with a single tray icon, a single instance lock, and all existing ADR-010 invariants preserved.

- **Feature-flag gated.** The entire feature is opt-in via `multiAccount.enabled` in `config.json` (default `false`). When disabled, behavior is byte-identical to pre-feature single-profile operation. See § "Feature Flag & Scope" for the full contract.
- Each profile is bound to `session.fromPartition('persist:teams-profile-{uuid}')`; the partition UUID is generated once at profile creation (`crypto.randomUUID()`) and is immutable for the view's lifetime. The `persist:` prefix is what tells Electron to persist cookies and storage for that partition — the method's optional `options` second argument is not needed for this persistence behavior.
- All profile views are instantiated up front as children of `mainWindow.contentView`. Switching toggles visibility via `view.setVisible()` and bounds updates, with `addChildView` only reordering (views are never detached on switch, see #3057) — **no `loadURL` on switch**, so sessions stay warm, drafts survive, and the Teams websocket is not reconnected.
- Profile metadata is stored under `app.profiles` in the existing `settingsStore` (electron-store), not in user-facing `config.json`. When the feature flag is flipped on for the first time, the legacy `persist:teams-4-linux` session becomes Profile 0 ("My account") with no login loss.

### Rationale

1. **Respects ADR-010's single-window invariant.** Still exactly one `BrowserWindow`, one tray icon, one instance lock. The feature is orthogonal to ADR-010's pop-out-chat rejection.

2. **Modern, supported Electron API.** `WebContentsView` was introduced in Electron 30 and is the current recommendation for in-window embedded web content, replacing the deprecated `BrowserView` and `<webview>` tag. It is stable in the Electron 41 baseline this project runs on.

3. **Proven production pattern.** ElectronIM (`manusa/electronim`, Apache-2.0) and Ferdium both ship this exact model. ElectronIM's `service-manager` is the closest reference implementation for teams-for-linux's architecture.

4. **Keeps sessions warm like the native Teams Windows client.** Switching is show/hide, not reload — matches Microsoft's own account-switcher UX so closely that users do not need a tutorial.

## Feature Flag & Scope

The feature is opt-in and defaults to off. This section defines the exact boundaries.

### `multiAccount.enabled` (default `false`)

New `config.json` key, following the project's existing nested-config convention (`auth.intune.*`, `screenSharing.*`, `graphApi.*`, `mqtt.*`):

```json
{
  "multiAccount": {
    "enabled": false
  }
}
```

**When `false`:**

- No switcher UI, no `Profiles` menu bar entry.
- Single `persist:teams-4-linux` partition — byte-identical to current behavior.
- No bootstrap, no migration — `app.profiles` stays empty in `settingsStore`.
- Every existing CLI flag and code path behaves exactly as before the feature shipped.

**When `true`:**

- On first startup after the flag flips, the bootstrap runs: if `persist:teams-4-linux` has cookies or localStorage, Profile 0 ("My account") is created pointing at that partition, no re-login required.
- The switcher UI, `Profiles` menu bar entry, and keyboard shortcuts activate.

The regression check for every Phase 1 PR is that launching with `multiAccount.enabled === false` produces byte-identical pre-feature behavior, verified via E2E smoke test.

### Mutual exclusion with `auth.intune.enabled`

If both `auth.intune.enabled === true` and `multiAccount.enabled === true` at startup, the app logs a warning and forces multi-account off for that session:

```
[MultiAccount] auth.intune.enabled is true; multi-account is not supported in this configuration and will be disabled for this session.
```

The Linux D-Bus Microsoft Identity Broker has undocumented behavior around concurrent enrollments for different UPNs on one machine. Rather than spike and risk a validation dead-end, Phase 1 treats Intune as single-profile-only. Users who need both can track a follow-up issue; a Phase 2+ spike can revisit if demand materializes.

### Per-profile vs. shared settings

In Phase 1, only four fields live on each `Profile` record in `settingsStore`; everything else is global.

**Per-profile:**

| Field | Type | Purpose |
|-------|------|---------|
| `disableNotifications` | boolean | Silence this profile's OS toasts. Its unread still counts toward the tray badge and the switcher pill: the switch means "don't interrupt me", not "hide that anything happened" |
| `muted` | boolean | Suppress this profile's notification sounds. The incoming-call ring is Teams' own page audio and is not covered yet |
| `pinned` | boolean | Assigns a `Ctrl+Alt+N` keyboard shortcut; up to 5 pinned profiles |
| `url` | string, optional | Per-profile URL override for GovCloud (`https://gov.teams.microsoft.us/`) or dev endpoints; falls back to the global `url` config |

**Shared across all profiles (from `config.json` / CLI switches):**

Tray behavior, tray icon, notification sound, MQTT broker, custom background service URL, global shortcuts, proxy server, certificate fingerprints, custom user agent, all Electron command-line flags (`--user-data-dir`, `--class`, `--appIcon`, etc.).

This is a conscious MVP narrowing. Making any of the shared fields per-profile is deferred to a future phase if user feedback asks for it.

## User Experience

Four user-facing flows: first-run bootstrap, add, switch, remove. All are gated on `multiAccount.enabled === true`.

### First-run bootstrap (invisible to the user)

On the first launch **after** `multiAccount.enabled` is flipped to `true`, if `app.profiles` is empty and the legacy `persist:teams-4-linux` session has any cookies or localStorage, a **Profile 0** record is created with:

- `name`: "My account"
- `partition`: `persist:teams-4-linux` (the existing legacy partition — not a fresh UUID partition, so the user's login survives)
- `avatarColor`: deterministically derived from a hash of the profile id
- `avatarInitials`: "MA" (editable later)

The user sees exactly the same Teams view they had before the flag flipped. The switcher pill shows the one migrated profile. No re-login required.

### Add a profile

1. User clicks `Profiles → Add profile…` on the menu bar.
2. A modal dialog appears with fields:
   - **Name** (required — e.g. "Acme Corp", "HCS")
   - **URL override** (optional — defaults to the global `url` config; can be set to `https://gov.teams.microsoft.us/` for GovCloud or any dev endpoint)
   - **Initials** (optional, auto-derived from Name if blank)
   - **Color** (optional, random HSL if blank)
3. On save, a new `Profile` record is persisted with a fresh `persist:teams-profile-{uuid}` partition; a `WebContentsView` is created against that partition and the user is switched to it.
4. The view loads the Microsoft login page — same flow as today's `--user-data-dir` gives.

### Switch between profiles

> **Erratum (Phase 1c.2 implementation):** the "title bar" wording below is
> superseded. The switcher ships as a small avatar **pill in the bottom-left
> corner** — a `WebContentsView` overlay in `mainWindow.contentView`
> (`app/profileSwitcher/`), not a native title bar. A native title-bar button
> isn't possible on Linux (with the native frame the window controls are
> WM-drawn; going frameless to draw them ourselves is a CSD/SSD minefield,
> ruled out). A full-width top strip was tried first but covered Teams' own top
> chrome (global search, back/forward, account menu) on the root profile
> (#2661); Teams' bottom-left rail is empty, so the pill lives there and covers
> nothing. Profile views are **not** inset (the pill is a small corner overlay),
> so Profile 0 stays on the root window's `webContents` with no special
> handling. The dropdown picker UX — active highlighted, click to switch — is
> unchanged; it opens upward from the pill.

**Mouse:** a bottom-left avatar pill; clicking opens a compact picker (opening upward) listing all profiles (active one highlighted). Clicking a profile switches to it.

**Keyboard:** `Ctrl+Alt+1…5` jumps directly to pinned profile N. Up to 5 pinned profiles supported; pinned state is the per-profile `pinned` boolean. (Originally specced as `Ctrl+Shift+1…5` to mirror the native Windows client, but the Teams *web* client this app wraps binds `Ctrl+Shift+<digit>` for its own app-bar navigation — the switch chord moved to the unbound `Ctrl+Alt` namespace, as community testing on #2495 also suggested. Implemented as window-menu accelerators, so they fire only while the app is focused and are unavailable on macOS, which has no per-window menu.)

**Mechanism:** every profile view is attached to `mainWindow.contentView` when created and switching toggles `view.setVisible()` plus bounds updates, using `addChildView` only to raise the active view. Detaching with `removeChildView` and attaching later is avoided: on Linux, from Electron 42.11 and 43, a view that loaded Teams while detached paints but never receives input once attached (#3057). **No `loadURL`** — the switched-away view stays in the view hierarchy but hidden. Sessions stay warm, drafts survive, the Teams websocket is not reconnected. Target: under 500 ms switch latency (not measured by a test).

### Rename a profile

1. `Profiles → Manage…` opens the Manage dialog; each row shows the profile's avatar, name, an **Active** badge on the current profile, and a per-row remove action.
2. Click a profile's name to enter inline-edit mode — the static text is replaced by an `<input>` pre-filled with the current name and selected.
3. **Enter** or blur saves; **Esc** cancels and reverts to the prior name.
4. Validation matches Add-profile: trimmed name must be non-empty (also enforced server-side in `ProfilesManager.update`'s `#applyName`). Empty input shows an inline error and the input keeps focus until corrected or cancelled.
5. On save the renderer sends `manage-profile-rename` (an `ipcMain.handle` channel owned by the dialog), and the dialog forwards to `ProfilesManager.update(id, { name })` server-side; `ProfilesManager` emits `update`; the menu's Switch-to submenu and the switcher pill rebuild automatically. Renaming has no session impact — no re-login, no view reload.

### Remove a profile

1. `Profiles → Manage…` opens a dialog listing all profiles with metadata and a remove action per row.
2. The currently active profile and the last remaining profile cannot be removed — the UI disables the action with a tooltip explaining why.
3. On confirmation, the profile's `persist:teams-profile-{uuid}` partition is cleared via `session.clearStorageData()` (cookies, tokens, IndexedDB, service workers, localStorage) and `session.clearCache()` (HTTP cache); the `Profile` record is deleted from `settingsStore`; the `WebContentsView` is destroyed. Profile 0 has no view of its own: its popups are closed, the root window's page is ended, the `persist:teams-4-linux` partition is cleared the same way, and the root window stays blank behind the active profile. The next start loads Teams there again, signed out. Where sign-in is automatic (`auth.webLogin.autoSubmit`, integrated sign-in), that start signs the account in and registers a new Profile 0.
4. Confirmation dialog text: "This will permanently delete this profile's login and local data. If you re-add this profile later, Teams will need to re-authenticate."

### What does not change for users who don't enable the flag

The ADR's single most important contract: **with `multiAccount.enabled === false`, every user-visible behavior is identical to today.** No new menu entries, no new shortcuts, no new tray tooltip phrasing, no new logs at startup. The feature is invisible to the 95%+ of users who don't need it.

## Compatibility & Phase 1 Limitations

Audit of external integrations and shared subsystems, with explicit Phase 1 scope. This was run against `feat/multi-account-profiles` to give concrete answers rather than hand-waving.

| Area | Current implementation | Phase 1 status | Notes |
|------|------------------------|----------------|-------|
| **Intune MAM** (`app/intune/index.js`) | D-Bus Microsoft Identity Broker; module-level `inTuneAccount` singleton bound to `webContents.session` via `onBeforeSendHeaders`. | **Not supported** | Mutually exclusive with `multiAccount.enabled` — see § "Mutual exclusion with `auth.intune.enabled`". The D-Bus broker's concurrent-enrollment behavior is undocumented; deferring rather than spiking. |
| **Client certificate auth** | OS-owned (Chromium uses the system cert store); `app/certificate/index.js` validates against `config.customCACertsFingerprints` process-wide. | **Works as-is** | Fingerprint validation is config-driven and applies uniformly across all profiles. Client cert selection cannot be per-session in Electron — the OS handles it. |
| **Proxy server** (`--proxy-server` / `config.proxyServer`) | Process-global via `app.commandLine.appendSwitch`, applied before any window exists. | **Shared proxy only** | All profiles route through the same proxy. Per-profile proxy (via `session.setProxy()`) is explicitly not supported in Phase 1; deferred to a future phase if users request it. |
| **Proxy / auth login dialog** | Per-`webContents` (landed in PR #2435 — `WeakMap<webContents, isFirstTry>`). | **Works as-is** | Each profile's 401 challenge flows through its own `webContents.on("login")` with isolated state. |
| **MQTT** (`app/mqtt/*`) | Process-level, single broker connection. | **Works as-is** | One app → one broker → one status stream. Publishing is stateless per event. No per-profile split needed or desirable (the broker sees one "device" publishing one status). |
| **Custom background** (`app/customBackground/index.js`) | Module-level `customBGServiceUrl` + session-bound request handlers in `mainAppWindow`. | **Root window's profile only** | `customBGServiceUrl` is now an instance field, but the request handlers are bound to the root window's session, so custom backgrounds apply only to the profile on the root window (Profile 0). Per-profile support is the remaining work. |
| **Global shortcuts / tray** | App-level. | **Works as-is** | Operates on focused window; no per-profile conflict. |
| **Single instance lock** | App-level via `app.requestSingleInstanceLock()`. | **Preserved** | The `second-instance` handler accepts a `--profile-id=<uuid>` argument. |
| **Certificate fingerprint validation** | Process-global from `config.customCACertsFingerprints`. | **Works as-is** | Single config, single policy across all profiles. |
| **Notification system** | `NotificationService` + `CustomNotificationManager`, shared process-level. | **Works as-is (Phase 1); per-partition shim (Phase 2)** | Phase 1 uses the active profile's notifications only. Phase 2 adds a per-partition preload shim so background profiles can forward unread counts (see Phased Delivery). |

**Explicit Phase 1 non-goals**, documented so users who need them can stay on the single-profile path:

- Intune MAM alongside multi-account (blocked via startup mutex).
- Per-profile proxy servers (all profiles share the `proxyServer` config).
- Per-profile settings beyond the four listed in § "Per-profile vs. shared settings".
- Cross-profile notification aggregation (Phase 2).
- Per-profile URL defaults distinct from `config.url` (only the optional override on the `Profile` record).

Everything else is either already per-session by Electron's design, already process-level in a way that works fine for multi-account, or a small mechanical refactor called out in § "Shared-state audit".

## Consequences

### Positive

- ✅ Unified tray icon with aggregated unread badge across all profiles (Phase 2)
- ✅ Single instance lock preserved; `--profile-id=<uuid>` flag extends the existing `second-instance` handler
- ✅ ADR-010 single-window invariant fully preserved
- ✅ UX parity with native Windows Teams client account switcher
- ✅ Zero regression for single-profile users — legacy `persist:teams-4-linux` is auto-migrated as Profile 0
- ✅ `--user-data-dir` / `customUserDir` workflows continue to work unchanged as an independent axis
- ✅ No websocket reconnect on switch (target latency under ~500ms, not measured by a test); drafts preserved

### Negative

- ⚠️ Memory footprint scales ~N × single-profile RSS with N warm profiles (mitigated in Phase 3 with optional Ferdium-style hibernation)
- ⚠️ `WebContentsView` is a newer API than `BrowserView`; community documentation is thinner and examples are fewer
- ⚠️ Six new Phase 1 `profile-*` IPC channels (`profile-list`, `profile-get-active`, `profile-switch`, `profile-add`, `profile-update`, `profile-remove`) to document and maintain in the `ipcValidator.js` allowlist, plus additional Phase 2+ channels for notification/mute/pinning as those land
- ⚠️ Per-profile state audit required for today's module-level singletons (enumerated under "Shared-state audit" in the Migration Plan; Phase 1 addresses login try-state and the per-session screen-share picker rebinding, plus one small mechanical refactor in `CustomBackground` — the screen-preview partition entry was rendered moot by the #2534 preview rework)
- ⚠️ Intune MAM is not supported alongside multi-account in Phase 1 (mutually exclusive at startup; see § "Feature Flag & Scope")
- ⚠️ All profiles share the globally configured proxy in Phase 1; per-profile proxy is deferred
- ⚠️ New per-partition preload shim for cross-profile notification forwarding (Phase 2)

### Neutral

- Profile config lives in `settingsStore`, not `config.json` — the nested-config pattern the upstream roadmap prescribes for new features
- `customUserDir` continues to exist as an independent axis (each user-data-dir has its own `app.profiles` list)
- Does not preclude a future Microsoft PWA multi-window native feature — revisit ADR-010 separately if that lands

## Addressing ADR-010's Objections

ADR-010 raised seven concrete blockers for multi-window support. Each is resolved by the multi-`WebContentsView`-in-single-window design:

1. **"Single instance lock prevents multiple app instances"** → Preserved. The single instance lock is untouched. The existing `second-instance` handler (registered in `app/index.js`, implemented as `exports.onAppSecondInstance` in `app/mainAppWindow/index.js`) parses a `--profile-id=<uuid>` flag and, if present, switches to that profile before opening any `msteams://` or https link in the same argv.

2. **"72 IPC channels designed for single-window communication"** → Preserved. There is still exactly one `BrowserWindow` and one top-level `webContents`. Per-profile state is scoped via `event.sender` → `WebContentsView` → partition lookup, not by trusting a renderer-supplied profile id. Most of the 72 channels remain single-window and need no changes.

3. **"17 browser tools assume single window context"** → Preserved. Each `WebContentsView` still runs with its own preload context, so per-view scoping falls out naturally — the tools continue to run in their own `webContents`, and the main process aggregates across them.

4. **"Which window's unread count shows in tray?"** → In Phase 1, the tray reflects the active profile only. In Phase 2, a `ProfileUnreadAggregator` in main sums `profile-unread` events from all partitions; the badge is the sum, the tooltip shows top-3 unread profiles by name.

5. **"How to handle call state across windows?"** → There is still only one window. Call state is tracked per renderer, and the power save blocker (`app/mainAppWindow/browserWindowManager.js`) is held while any call is active, in whichever profile. Microsoft's own Windows client does not support concurrent meetings across tenants, so there is no new semantic to invent.

6. **"How to manage screen sharing state?"** → Active view only, matching today. The in-app source picker (`setDisplayMediaRequestHandler`) is rebound on each profile partition session (shipped in #2533). The screen-preview window keeps its own `persist:teams-for-linux-session` partition, but this is no longer a cross-profile concern: since #2534 the preview no longer loads Teams content or re-captures the screen — it renders `ImageBitmap` snapshots forwarded from the active profile's renderer over a `MessagePort`, so it carries no Teams session to leak (see "Shared-state audit").

7. **"Potential authentication/session conflicts"** → Electron `session.fromPartition` provides hard isolation of cookies, tokens, localStorage, IndexedDB, and service workers. ElectronIM and Ferdium have shipped this partition-per-account pattern in production for years against Microsoft, Google, and Slack web apps.

## Alternatives Considered

### Option 1: Multiple Independent `BrowserWindow`s

Run one `BrowserWindow` per tenant in the same process.

**Pros:**
- True OS-level window separation per tenant
- Conceptually simpler than embedded views

**Cons:**
- **Directly violates ADR-010.** Doubles IPC, tray, and auth surface area.
- Multiple tray icons or ambiguous tray ownership
- Forces the 72-channel refactor ADR-010 explicitly rejected

**Why rejected:** ADR-010 already said no to this shape, and the profile-switcher feature does not require it.

### Option 2: Reload Single Window Into Different Partitions Per Switch

Keep one `WebContentsView`; change its session partition on every switch by re-creating the view and calling `loadURL`.

**Pros:**
- Lowest steady-state memory (only one warm tenant at a time)
- Minimal architectural change

**Cons:**
- Full Teams sign-in + websocket reconnect on every switch (~5–10s)
- In-flight drafts, call state, and in-meeting context lost on switch
- Effectively the same UX as today's `--user-data-dir` workaround, just wrapped in chrome

**Why rejected:** Fails the core user story (`PRD.md` § 4) — users need near-instant switching with preserved drafts. This is what users are already complaining about.

### Option 3: Legacy `<webview>` Tags (Ferdium v1 / Rambox Classic)

Embed each tenant in a `<webview>` tag inside the renderer.

**Pros:**
- Familiar pattern in older Electron-app-shell projects

**Cons:**
- `<webview>` is discouraged in modern Electron and has weaker isolation than session partitions
- Notification-shim drift is well-documented across Ferdium's migration history
- No first-class session partition control from main

**Why rejected:** Deprecated direction; the industry (including Ferdium itself, in its v2 rewrite) has moved to `WebContentsView` for exactly these reasons.

## Migration Plan

- **First-launch bootstrap:** if `app.profiles` is empty and `persist:teams-4-linux` has any cookies or localStorage, create Profile 0 pointing at that exact partition string — existing login preserved byte-for-byte.
- **CLI flags:** `--user-data-dir`, `--class`, `--appIcon`, `--url`, `--customUserDir` behave identically. New `--profile-id=<uuid>` is additive.
- **`customUserDir` composes:** each `customUserDir` (or `--user-data-dir`) retains its own `app.profiles` list independently; the two axes are orthogonal.
- **User docs:** `docs-site/docs/multiple-instances.md` is updated to lead with the in-app switcher and retain CLI flows as the advanced option.
- **Single-profile regression check:** every PR description in the phased delivery confirms launching with an empty `app.profiles` produces byte-identical pre-feature behavior.

### Shared-state audit

Several module-level singletons today assume a single account. Each must be scoped per-partition (or per-`WebContentsView`) before Phase 1 ships, otherwise switching profiles mid-flow will leak state between tenants:

| Location | Symptom if not migrated |
|----------|------------------------|
| `app/login/index.js` (`isFirstLoginTry`, module-level `let`) | Switching profile mid-login produces a false "already logged in" state; the second profile's first 401 is mistaken for a retry and triggers an app relaunch |
| `app/mainAppWindow/index.js` (screen-preview window partition `persist:teams-for-linux-session`) | **Resolved / moot since #2534.** Originally flagged as a cross-profile leak (a preview opened from profile A showing profile A's session even when profile B started the share). After the #2534 rework the preview window no longer loads Teams or re-captures the screen — it paints `ImageBitmap` snapshots forwarded over a `MessagePort` from the active profile's renderer — so it carries no Teams session and its partition string is inert. No code change needed. |
| `app/mainAppWindow/index.js` (`setDisplayMediaRequestHandler` registered on the root window's session only) | Profile views running against `persist:teams-profile-{uuid}` get no in-app picker — share-screen requests fall through to a silent no-op on Linux or the OS-native picker on macOS, bypassing preview, lock inhibition, and source-selection wiring (#2529) |
| `app/mainAppWindow/index.js` (`injectScreenSharingLogic` executed on the root window's webContents only) | **Resolved (#2979).** The injected screen-sharing script (audio stripping on `getDisplayMedia`, preview snapshot relay, stop-button monitoring) never ran in profile views, so a share from a second profile kept Teams' raw audio constraint — the #1800 echo re-entered through the profile views — and produced no preview. `ProfileViewManager` now runs the same injection on each profile view's `did-finish-load`, and the `screen-sharing-started` handler posts the preview `MessagePort` to the IPC sender rather than the root window, so the preview paints for whichever profile started the share. |
| `app/mainAppWindow/index.js` (`cleanExpiredAuthCookies` called once at startup against a single partition) | **Resolved.** Other profiles' expired auth cookies were never cleaned, and the opt-in in-app auth recovery credited every renderer's auth failure to the root window, so a stale profile view wiped Profile 0's tokens and stayed broken itself. Each profile view's session is now cleaned as the view is created and every live session after a resume, and auth recovery keeps its state per profile and only clears and reloads the profile that failed (`app/mainAppWindow/authRecovery.js`) |
| Call state + power-save blocker (`app/mainAppWindow/browserWindowManager.js`) | **Resolved.** Call state is tracked per renderer (`callRegistry`), and the blocker is held while any call is active, so switching away from an in-call profile keeps the machine awake for that call and releases once no call is left |
| Incoming call toast (`app/incomingCallToast/index.js`) | **Resolved in code, not yet tried with a real call to a second account.** Accept and Decline always went to the root window, so a click for a call to another profile did nothing. The click now goes to the renderer that reported the ring, and Accept switches to that profile and shows the window |
| `app/menus/index.js` (`quit(clearStorage)` resolved one session from `startupConfig.partition`) | **Resolved in #2862.** "Quit (Clear Storage)" left every profile's cookies and tokens on disk, so the menu item did not do what its confirmation dialog promised. Now enumerates profiles through `profilesManager` and clears each partition, deduped because Profile 0 reuses the legacy one |
| `app/mainAppWindow/browserWindowManager.js` (startup clear resolved one session from `config.partition`) | **Resolved in #2866.** Same single-partition shape as the quit-time clear, so a configured `storage.clearData` left every profile's cookies and tokens on disk at launch. Both paths now share `app/utils/storagePartitions.js`, which collects the partitions and clears them without rejecting |

Phase 1 migrates the first entry (`isFirstLoginTry` → per-`webContents` `WeakMap`, landed) and the third (`setDisplayMediaRequestHandler` rebound per profile session — discovered post-MVP and shipped via #2529/#2533). The second entry (screen-preview partition) turned out to need no migration: the #2534 preview rework removed the session it would otherwise have leaked (see the audit note above). The remaining three were addressed as their corresponding features came online (see the table above).

## Phased Delivery

- **Phase 1 — MVP:** new `multiAccount.enabled` config flag (default `false`) with startup-time mutual-exclusion check against `auth.intune.enabled`, per-profile `WebContentsView`s, bottom-left switcher pill, `Profiles` menu bar entry with Add / Switch / Manage flows, `Ctrl+Alt+1…5` keyboard shortcuts for pinned profiles, first-run Profile 0 migration (gated on flag flip), the six Phase 1 `profile-*` IPC channels, migration of the relevant shared-state items from the audit above (the `isFirstLoginTry` → per-`webContents` `WeakMap` conversion in `app/login/index.js`, and rebinding `setDisplayMediaRequestHandler` on each profile session — discovered post-MVP and shipped via #2529/#2533; the screen-preview partition entry needed no change after the #2534 preview rework), a small refactor of `CustomBackground` so `customBGServiceUrl` lives on a private instance field rather than at module scope, and an E2E smoke test covering the byte-identical-when-disabled regression case. The remaining three audit entries (`cleanExpiredAuthCookies`, power-save blocker, incoming-call toast) defer to Phases 2–3 as their corresponding features (aggregated unread, cross-profile call handling) come online.
- **Phase 2 — Background notifications:** per-partition preload notification shim and unread-count tagging, aggregated tray badge, per-profile unread dots, `disableNotifications` and `muted` plumbing.
- **Phase 3 — Power features:** `--profile-id` CLI flag end-to-end, keyboard shortcut to cycle profiles.

**Phase 3 as implemented:**

- **Cycle shortcut:** **Next profile** and **Previous profile** in the `Profiles` menu, `Ctrl+Alt+PageDown` and `Ctrl+Alt+PageUp`, over all profiles in list order with wrap-around. They are window-menu accelerators like the pinned chords, so they are unavailable on macOS. Linux desktops take `Ctrl+Alt+Tab` and `Ctrl+Alt`+arrows, and bracket keys collide with AltGr on European layouts, hence PageUp/PageDown.
- **`--profile-id=<uuid>`:** read from argv only (`app/profilesManager/profileIdArg.js`), never a `config.json` option. At cold start it makes the profile active before the views are built and the launch link is handled; for a running app, `onAppSecondInstance` switches before resolving a link in the same argv. Only the `=` form is supported, because Chromium reorders the second-instance argv. The last occurrence wins. An id that names no profile also drops the link in the same argv, so it cannot open under another account.
- **Dropped:** the pinned-profile sidebar and drag-to-reorder, by agreement on [#2495](https://github.com/IsmaelMartinez/teams-for-linux/issues/2495): the switcher pill, pinned profiles and `Ctrl+Alt+1…5` already cover what they were for.

## Related

- Issues: [#72](https://github.com/IsmaelMartinez/teams-for-linux/issues/72), [#438](https://github.com/IsmaelMartinez/teams-for-linux/issues/438), [#689/#690 `customUserDir`](https://github.com/IsmaelMartinez/teams-for-linux/pull/690), [#1656](https://github.com/IsmaelMartinez/teams-for-linux/issues/1656), [#1830](https://github.com/IsmaelMartinez/teams-for-linux/issues/1830), [#1984 ADR-010](https://github.com/IsmaelMartinez/teams-for-linux/issues/1984)
- ADRs: ADR-010 (scope distinction — this ADR does not revisit its rejection of pop-out windows)
- Files to be touched:
  - `app/config/defaults.js` — add the `multiAccount.enabled` default (`false`) plus any sub-keys (currently none)
  - `app/index.js` — startup-time mutual-exclusion check between `auth.intune.enabled` and `multiAccount.enabled`, plus ProfilesManager wiring (already landed on `feat/multi-account-profiles`)
  - `app/mainAppWindow/browserWindowManager.js` — `WebContentsView` creation and bounds/visibility management; gated on `multiAccount.enabled`
  - `app/partitions/manager.js` — extend (or sibling as `app/profiles/manager.js`) for profile CRUD + partition derivation (landed as `app/profilesManager/index.js`)
  - `app/security/ipcValidator.js` — allowlist the six Phase 1 `profile-*` channels (and later-phase additions as they land)
  - `app/login/index.js` — migrate module-level `isFirstLoginTry` to a per-`webContents` `WeakMap` (landed)
  - `app/mainAppWindow/index.js` — extend `exports.onAppSecondInstance` (where `processArgs` already runs) to parse `--profile-id` and switch before loading the URL (landed)
  - `app/mainAppWindow/index.js` — screen-preview partition: no change required (the #2534 preview rework removed the session; see Shared-state audit)
  - `app/customBackground/index.js` — move `customBGServiceUrl` from module scope to a private instance field (landed); per-profile `CustomBackground` instantiation is deferred to the per-view work, since instantiating it more than once would double-register the `get-custom-bg-list` IPC handler and overlap webRequest handlers
  - New renderer HTML for the Add-profile and Manage-profiles dialogs (file names TBD, matching the existing `joinMeetingDialog` / `login` dialog pattern)
  - `docs-site/docs/configuration.md` — document the new `multiAccount.enabled` key
  - `docs-site/docs/multiple-instances.md` — user guidance shifted to in-app flow, with CLI flows retained as the advanced option

## References

- [ElectronIM source: service-manager](https://github.com/manusa/electronim/blob/main/src/service-manager/index.js)
- [Ferdium Service model](https://github.com/ferdium/ferdium-app/blob/main/src/models/Service.ts)
- [Electron `WebContentsView` docs](https://www.electronjs.org/docs/latest/api/web-contents-view)
- [Electron `session.fromPartition`](https://www.electronjs.org/docs/latest/api/session#sessionfrompartitionpartition-options)
- [Microsoft: Activity in other accounts and orgs](https://learn.microsoft.com/en-us/microsoftteams/activity-in-other-accounts-orgs)
