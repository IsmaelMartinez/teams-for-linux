---
id: 034-native-wayland-default
---

# ADR 034: Native Wayland by Default on deb, rpm and integrated AppImage

## Status

✅ Accepted (2026-11-07)

Merged in [PR #3129](https://github.com/IsmaelMartinez/teams-for-linux/pull/3129) on 2026-11-07, right after v2.30.0 was cut, so it ships in the next release and gets a pre-release cycle of its own. All three acceptance checks named below passed on the PR build: the nine-configuration matrix against the PR's AppImage, and two-monitor maximise-then-focus-elsewhere runs with no shrink on KDE Plasma 6.7.5 and on GNOME 50.6 under Mutter (Fedora 44, 1.25x panel plus external monitor, [report](https://github.com/IsmaelMartinez/teams-for-linux/pull/3129#issuecomment-6414710346)). Enterprise Linux 8 is a known limitation, not an open check: the crash was reproduced on Rocky 8.10 and the `.desktop` override is documented. Status moves to Implemented when the release that carries it ships. Rollback is the one-line restore of the `executableArgs` block.

Supersedes [ADR-031](031-ozone-platform-x11-default.md) for the deb, rpm and AppImage targets. ADR-031 stays in force for snap. "AppImage" here means an integrated AppImage, one registered by AppImageLauncher or appimaged, whose launcher is the embedded `.desktop` entry; an AppImage run directly goes through `AppRun`, which never carried the flag, so it has been native Wayland on a Wayland session all along.

## Context

ADR-031 kept `--ozone-platform=x11` as the shipped default and listed four conditions for reopening the question. This record goes through them one by one, because the answer has moved on three of the four and the fourth can be sidestepped by scope.

**The Electron baseline.** [PR #2601](https://github.com/IsmaelMartinez/teams-for-linux/pull/2601) was tested on Electron 42.3.0. Main moved to Electron 43.7.0 in [PR #2975](https://github.com/IsmaelMartinez/teams-for-linux/pull/2975) and to 44.9.0 in [PR #2995](https://github.com/IsmaelMartinez/teams-for-linux/pull/2995), two major versions past that baseline. The Flathub beta, which ships no flag and therefore runs native Wayland, reported in [#3018](https://github.com/IsmaelMartinez/teams-for-linux/issues/3018) that on 2.27.0 with Electron 44.9.0 the maximised title bar is back and the tray registers cleanly; those were the two live Flatpak window-management complaints of September.

**The snap gate.** ADR-031 wanted the snap on a production core24 base before any default moved. That migration was reverted in [PR #2906](https://github.com/IsmaelMartinez/teams-for-linux/pull/2906) and is not close. This ADR does not touch the snap: its own `executableArgs` block keeps `--ozone-platform=x11`, so the snap's blast radius is exactly what it was. The deb, rpm and AppImage never depended on the snap base, and gating them on it only coupled two unrelated rollouts.

**What XWayland costs today.** Three defects are structural to running an X11 client on a Wayland session and no app code can fix them:

- Links do not raise the browser. Chromium hands the launched browser an `XDG_ACTIVATION_TOKEN` only when it runs on the Wayland backend; under XWayland it can only set `DESKTOP_STARTUP_ID`, which Wayland-native browsers (Firefox, Chromium, GNOME Web) ignore. KWin and Mutter then treat the browser's raise as focus stealing and leave it behind Teams. Verified on KDE Plasma 6.7.5: the same 2.26.0 rpm raises Firefox when launched with `--ozone-platform=wayland` and does not when launched as packaged.
- Fractional scaling is blurry under XWayland ([#1787](https://github.com/IsmaelMartinez/teams-for-linux/issues/1787)); native Wayland renders at the real scale.
- Whole-screen sharing is black under XWayland when Chromium falls back to the X11 capturer, which only sees X11 windows. On native Wayland, Chromium uses PipeWire and xdg-desktop-portal for screen capture by default. ([#3066](https://github.com/IsmaelMartinez/teams-for-linux/issues/3066) is this defect on the snap, which keeps x11 and is not fixed here. Since [#3181](https://github.com/IsmaelMartinez/teams-for-linux/pull/3181) the x64 snap bundles `libpipewire` and captures through the portal even under XWayland.)

The first two have troubleshooting entries telling the user to edit their `.desktop` file, an edit that a package update silently reverts unless they also know to copy the file to `~/.local/share/applications`.

**Field data.** ADR-031 recorded that the Flathub package, with no flag, had run native Wayland across roughly a million installs without a comparable flood of Wayland-specific reports. The tar.gz build has done the same. The one open native-Wayland window report, [#2959](https://github.com/IsmaelMartinez/teams-for-linux/issues/2959) (Flatpak on GNOME, window shrinks during a call on focus loss, 2.18.1), is the same shape as the regression that closed #2601 and had not been retested on Electron 44 when this was written. The two-monitor runs on the PR build, GNOME 50.6 under Mutter and KDE Plasma 6.7.5, did not reproduce it (see Status); whether the Flatpak on an older GNOME still shrinks is a question for #2959 itself.

## Decision

Remove `executableArgs` from the shared `linux` block in `package.json`, so the deb, rpm and AppImage `.desktop` entries carry no `--ozone-platform` flag and Chromium selects the backend per session: native Wayland on a Wayland session, X11 on an X11 session. Keep `--ozone-platform=x11` in the `snap` block unchanged.

`app/startup/commandLine.js` is untouched. Its `#configureWayland` already treats an unflagged Wayland session as native Wayland, which is the branch Flatpak and tar.gz users have exercised since v2.7.4. Users who need XWayland pass `--ozone-platform=x11`, and the `wayland.xwaylandOptimizations` opt-in keeps working for them because it keys on that explicit flag. A deb, rpm or integrated AppImage user who enabled `xwaylandOptimizations` against the packaged default loses it on upgrade because the `isXWayland` check in `#configureWayland` requires `--ozone-platform=x11`. The troubleshooting page tells them to add that flag to keep the optimizations.

The cross-distro matrix (ADR-016) is updated to test the shipped behaviour rather than a forced one, with one caveat: it launches the AppImage with `--appimage-extract-and-run`, which goes through `AppRun` and never reads the embedded `.desktop`, so its Wayland rows show that Chromium's own backend selection works under Sway on the three distros, not that this change works; that evidence comes from the deb, rpm and integrated-AppImage reports on the PR. The Wayland scenario launches with no flag; the XWayland scenario passes `--ozone-platform=x11` itself, and is launched through `swaymsg exec` so it inherits `DISPLAY` (launched directly it had no X server, Chromium exited with "Missing X server or $DISPLAY", and the smoke check still passed on log size alone; the launcher also now exports `SWAYSOCK`, without which every `swaymsg` call in that script was a silent no-op). `smoke-check.sh` now also requires that the app mapped a window with the expected shell, `xdg_shell` or `xwayland`, and treats "The platform failed to initialize" as a hard failure.

Acceptance was tied to the PR that carried it: the nine-configuration smoke matrix on the PR's AppImage, and at least one multi-monitor report each from GNOME and KDE, maximise then focus another monitor, with no shrink. All three were met on the PR (see Status). If GNOME still shrinks on Electron 44 in a configuration the PR runs did not cover, the fallback is not to revert this ADR but to narrow it: keep the flag off and document GNOME multi-monitor as the one known case for a `.desktop` override, since Flatpak users on GNOME are already in that position.

## Consequences

### Positive

Links raise the browser, fractional scaling is sharp, and whole-screen sharing works on the three packages most users install, with no per-user `.desktop` surgery. The deb, rpm and AppImage now behave like Flatpak and tar.gz, so Wayland reports stop splitting by package format and the troubleshooting page loses three "edit your Exec line" entries.

### Negative

Any native Wayland regression in a future Electron lands on deb, rpm and AppImage users at once instead of only on Flatpak and tar.gz. The rollback is a one-line restore of the `executableArgs` block, the same change in reverse, and release-please keeps it to a single patch release. GNOME multi-monitor users may need the `--ozone-platform=x11` override until the Chromium side settles; the troubleshooting entry for #2094 says so.

**Known case: Enterprise Linux 8.** On RHEL 8, Rocky 8 and AlmaLinux 8 (GTK 3.22, GNOME 3.32, anything older than GNOME 3.38) the app segfaults on launch under native Wayland: Chromium's GTK layer creates its first widget before GDK has a display, and `gtk_css_static_style_get_default` in GTK 3.22 dereferences the NULL default settings. GTK 3.24 guards this. Verified on Rocky 8.10 with this PR's build; `--ozone-platform=x11` on the command line or `Exec=` line is the only thing that avoids it, since `electronCLIFlags`, `ELECTRON_OZONE_PLATFORM_HINT` and `GDK_BACKEND` all act too late. A static `Exec=` line cannot test the GTK version and the wrapper alternative below is rejected, so EL8 is not special-cased: the troubleshooting page carries the `.desktop` copy under `~/.local/share/applications`, and EL8 users on 2.26 or earlier should apply it before upgrading.

### Neutral

The snap keeps the old default and the old troubleshooting advice. The two `executableArgs` blocks now differ on purpose, which the comment in ADR-031's Neutral section about moving them together no longer applies to.

## Alternatives Considered

### Wait for the snap core24 migration

Rejected: it couples the deb, rpm and AppImage default to a snap packaging problem that has no bearing on how Chromium picks a backend for them, and the migration has no date.

### Per-desktop detection in a wrapper script

A shell wrapper in `Exec=` that picks Wayland on KDE and X11 elsewhere. Rejected for the reason ADR-031 gave: it forks a process purely to choose a flag, adds a packaging surface, and encodes a compositor allowlist that goes stale.

### Fix the link activation under XWayland in the app

Open links through the `org.freedesktop.portal.OpenURI` portal with the Teams window as parent. Not pursued: unverified whether the KDE and GNOME portal backends grant activation for an X11 parent, and it addresses one of the three XWayland defects.

## Related

- [ADR-031](031-ozone-platform-x11-default.md): the decision this supersedes for deb, rpm and AppImage, including the full history of #2506, #2600 and #2601
- [ADR-016](016-cross-distro-testing-environment.md): the nine-configuration matrix used for validation
- [PR #2975](https://github.com/IsmaelMartinez/teams-for-linux/pull/2975), [PR #2995](https://github.com/IsmaelMartinez/teams-for-linux/pull/2995): Electron 43.7.0 and 44.9.0
- [#3018](https://github.com/IsmaelMartinez/teams-for-linux/issues/3018): Flatpak title bar and tray on Electron 44.9.0; [#2959](https://github.com/IsmaelMartinez/teams-for-linux/issues/2959): the open GNOME shrink report
- [#1787](https://github.com/IsmaelMartinez/teams-for-linux/issues/1787), [#3066](https://github.com/IsmaelMartinez/teams-for-linux/issues/3066): fractional scaling and whole-screen sharing under XWayland
