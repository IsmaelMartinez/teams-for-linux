# Manage Profile Dialog

Modal `BrowserWindow` opened from the **Profiles → Manage…** menu entry
when `multiAccount.enabled === true`. Lets the user rename existing
profiles inline, pin/unpin them for the `Ctrl+Alt+1…5` switch shortcuts
(max 5 pinned, enforced in `ProfilesManager`), turn each profile's
notifications and sounds on or off (see `app/profileNotifications/`), and
remove them (with native confirmation).

## Files

| File                 | Role                                                                        |
| -------------------- | --------------------------------------------------------------------------- |
| `index.js`           | `ManageProfileDialog` class — owns the BrowserWindow lifecycle and IPC.     |
| `manageProfile.html` | Markup for the list view + close button.                                    |
| `manageProfile.css`  | Styling, including dark-mode via `prefers-color-scheme`.                    |
| `manageProfile.js`   | Renderer-side row rendering, inline rename, pin toggle, notification/sound checkboxes, remove click handling. |
| `preload.js`         | `contextBridge` exposing `manageProfileApi.{rename,pin,setNotificationFlags,remove,close,onState,onError}`. |

## IPC channels

| Channel                  | Direction         | Mechanism                  | Payload                                          |
| ------------------------ | ----------------- | -------------------------- | ------------------------------------------------ |
| `manage-profile-rename`  | renderer → main   | `invoke` / `handle`        | request: profile id and new name; resolves on success, rejects with the validation message on failure |
| `manage-profile-pin`     | renderer → main   | `invoke` / `handle`        | request: profile id and desired `pinned`; resolves on success, rejects with the max-5-cap message on failure |
| `manage-profile-notifications` | renderer → main | `invoke` / `handle`   | request: profile id plus `disableNotifications` and/or `muted`; resolves `{ ok }`, or `{ ok: false, error }` on failure |
| `manage-profile-remove`  | renderer → main   | `send` / `on`              | profile id (main shows the destructive confirmation) |
| `manage-profile-close`   | renderer → main   | `send` / `on`              | _none_                                           |
| `manage-profile-state`   | main → renderer   | push                       | profiles list and the active profile id          |
| `manage-profile-error`   | main → renderer   | push                       | validation / operation failure message (remove only — rename surfaces errors via the invoke rejection) |

The `manage-profile-state` payload is pushed on first-show and on every
`add` / `remove` / `switch` / `update` event from `ProfilesManager`, so
the dialog stays in sync with mutations from other sources (Add-profile
dialog, Switch-to submenu, etc.).

Rename uses `ipcMain.handle` so the renderer can `await` the result and
keep the input open if the backend rejects — losing typed input on a
validation error was a UX bug the original `send`/`on` shape produced.
Remove and close stay on `send`/`on` since neither has user input to
preserve. All three follow the same single-instance dispatch pattern as
`JoinMeetingDialog` and `AddProfileDialog` — listeners are registered
exactly once and route through whichever dialog is currently visible.

## Lifecycle

1. `Menus.manageProfiles()` calls `manageProfileDialog.show()`.
2. The dialog window is created lazily on first `show()`; subsequent calls
   reuse the same `BrowserWindow` and just `show()`/`focus()` it. The
   `manage-profile-state` push happens on both first-show and re-show.
3. **Rename**:
   - Renderer trims the input and validates non-empty client-side.
   - On Enter / blur, the renderer sends `manage-profile-rename`.
   - Main calls `ProfilesManager.update({ id, name })`. Server-side
     validation (`#applyName`) trims and rejects empty.
   - On success, `ProfilesManager` emits `update` → dialog re-pushes state.
   - On failure, main sends `manage-profile-error` back to the renderer.
4. **Remove**:
   - Renderer click sends `manage-profile-remove`.
   - Main shows a native `dialog.showMessageBoxSync` warning (ADR-020
     § "Remove a profile" wording, verbatim).
   - On confirm, main calls `ProfilesManager.remove(id)`. The
     `ProfileViewManager.#destroyView` listener (already wired in 1c.1)
     destroys the `WebContentsView` and clears the partition's storage. For
     Profile 0, which lives on the root window, it clears the root window's
     storage and loads the sign-in page there instead.
5. On `manage-profile-close` or window-`closed`, the dialog tears down its
   `ProfilesManager` event subscriptions and the next `show()` recreates
   the window.

## Why this is gated on `multiAccount.enabled`

`Menus` only instantiates `ManageProfileDialog` when `multiAccount.enabled
=== true`. With the flag off, the **Profiles** menu entry itself is
absent (see `app/menus/appMenu.js`), so there is no surface that could
call into the dialog. Keeping the gate here prevents allocating an extra
`BrowserWindow`-managing object for users who never use multi-account.

## Active and last-remaining guards

ADR-020 § "Remove a profile" requires that the active profile and the
last remaining profile cannot be removed; the UI disables the action
with a tooltip explaining why. `ProfilesManager.remove(id)` does **not**
enforce these rules — it auto-promotes the next profile in the list to
active, and accepts removing the last profile. This is intentional: the
backend stays simple and the UX rule lives next to the UX (this dialog).
The renderer disables and tooltips the Remove button accordingly.
