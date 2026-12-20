# Hats — teams-for-linux

This file is the per-repo classification taxonomy used by the maintainer's `teams-for-linux-issue-review` Claude Code skill to name the area of an issue before searching its history. Each hat names a class of issue, the signals that point toward it, the reasoning posture it should be reviewed under, and a small set of anchor issues that ground the hat in concrete past cases. It was first written for the github-issue-triage-bot, which was retired on 2026-11-07.

Eight hats below, plus `other` as a fallback. Keep the file under a few thousand tokens so the whole taxonomy fits comfortably in a prompt.

From 2.36.0 the app has **Debug → Copy Diagnostics**, and the bug template asks for its output. It covers the app, Electron and Chromium versions, the package kind (Flatpak, snap, AppImage or native), distro, `XDG_SESSION_TYPE`, `XDG_CURRENT_DESKTOP`, GPU status and device, the Chromium switches in use (`--ozone-platform` among them), launch option names, multi-account state, memory per process type, child process crashes this run, and which config options are set, with values only for on/off and fixed-choice options. When the issue has no diagnostics block and the reporter runs 2.36.0 or later with an app that starts, the first ask is that paste, in place of the items it covers; the asks below list what it does not cover. On an older version, or when the app does not start, ask for the covered items directly (version, package, distro, session type, desktop, GPU).

## display-session-media

When to pick. Screen-share, camera, screen-capture, window-picker failures, or display-server interactions where the symptom touches captured video, preview thumbnails, or the source picker.

Retrieval filter. labels: wayland, screen-sharing, media. keywords: ozone, xwayland, portal, screencast, capture, display, preview, picker, thumbnail.

Reasoning posture. ambiguous-workaround-menu.

Phase 1 asks. Copy Diagnostics output (session, desktop, GPU, Electron version and `--ozone-platform` are in it), whether launched via the `.desktop` entry or from a terminal.

Anchors. #2169, #2138, #2529, #2204.

## internal-regression-network

When to pick. Auth, network, SSO, certificate, or proxy regressions where the symptom started on a specific TFL release the user had already installed, and the chain points at our code rather than the desktop or upstream. Strong temporal signals for this hat are a second reporter filing the same symptom within hours or days (independent confirmation) and merged PRs in the regression window touching the affected subsystem — both are maintainer-side checks the skill performs before drafting; the asks below stay user-facing.

Retrieval filter. labels: authentication, network. keywords: token, refresh, login, sso, certificate, proxy, mitm.

Reasoning posture. causal-narrative.

Phase 1 asks. Working version (most recent release that did not show the symptom), broken version (current TFL release), whether a full purge or userData wipe was attempted yes/no.

Anchors. #2293.

## tray-notifications

When to pick. Tray icon rendering, notification rendering, notification sound, badge count, MQTT status surface.

Retrieval filter. labels: tray, notifications, mqtt. keywords: notification, tray, badge, libnotify, requireInteraction, notificationMethod, mqtt, sound.

Reasoning posture. single-hypothesis.

Phase 1 asks. Copy Diagnostics output (it shows `notifications.method` when config.json sets it; ask for the method in use when it is absent there or passed on the command line), OS notification daemon, libnotify version on Linux, whether MQTT broker is reachable when relevant.

Anchors. #2239, #2248, #2095.

## upstream-blocked

When to pick. Electron, Chromium, Teams web, or system-portal limitations with no current workaround on our side, where the right outcome is to document and wait.

Retrieval filter. labels: blocked. keywords: electron, chromium, portal, upstream, microsoft, teams-web, fido2.

Reasoning posture. blocked-on-upstream.

Phase 1 asks. Reproduces in Chrome or Brave (Chromium-based), browser version tested, link to the upstream issue or Microsoft Q&A thread if one exists.

Anchors. #2335, #2137.

## packaging

When to pick. Failures specific to one packaging variant (snap confinement, flatpak portal permissions, AUR build breaks, deb or rpm install paths) where the same TFL version installed via a different packaging would not exhibit the symptom and the fix lives in the package definition rather than the app code. Overlap with `tray-notifications` is real for snap-confined notification cases; pick `packaging` when the discriminator is the package itself, `tray-notifications` when the discriminator is the notification subsystem regardless of packaging.

Retrieval filter. labels: snap, flatpak, aur, deb, rpm. keywords: snap, flatpak, aur, deb, rpm, sandbox, confinement, interface, plug.

Reasoning posture. config-check.

Phase 1 asks. Copy Diagnostics output (package kind and distro), the exact package source when it reports `native` (deb, rpm, AUR and tar.gz look the same), packaging variant version, sandbox or confinement interface state.

Anchors. #2239.

## configuration-cli

When to pick. A config-file or command-line option toggles the symptom and the user does not know the right setting; documenting an escape-hatch resolves it.

Retrieval filter. labels: configuration. keywords: config, command-line, flag, option, disableGpu, ozone, customCSS, followSystemTheme, executableArgs.

Reasoning posture. config-check.

Phase 1 asks. Copy Diagnostics output (option names, launch option names and switches in use), then the sanitised values of the options in question, whether launched via the bundled `.desktop` entry or directly.

Anchors. #2143, #2205.

## enhancement-demand-gating

When to pick. Feature request from a non-contributor where the work is wanted but not offered. The real question is not "should we" but "which of the four extension patterns the wrapper already uses can this ride on": main-process surface (most stable), `webRequest` interception (highly stable), Teams core-services React-store hijack (moderately fragile), floating UI plus synthetic events (manageable), or DOM injection into Teams (fragile, avoid). Default route is `help wanted` + `awaiting user feedback` when Patterns 1 to 4 plausibly fit; "Not Planned / Not Feasible" when only Pattern 5 fits and nobody is offering to own it.

Retrieval filter. labels: enhancement, help-wanted. keywords: feature, enhancement, request, would-like, support-for, custom.

Reasoning posture. demand-gating-needed.

Phase 1 asks. Concrete workflow the feature would unblock, frequency of use, willingness to maintain a contribution.

Anchors. #2107.

## auth-network-edge

When to pick. SSO, FIDO2, federated auth, certificate, or network-edge issues that need an end-to-end diagnostic command paste before any hypothesis is worth posting. Note on the browser-repro signal: a "yes, reproduces in browser" answer is non-diagnostic on Linux because Chromium-based browsers share OS plumbing with Electron (portals, GTK settings, D-Bus). Treat "Chrome or Brave reproduces" as weak evidence and "Firefox reproduces" as stronger evidence of a TFL- or Microsoft-side cause; the skill applies this interpretation before drafting.

Retrieval filter. labels: authentication. keywords: sso, fido2, certificate, kerberos, intune, oidc, oauth, ssoInTuneEnabled.

Reasoning posture. ambiguous-workaround-menu.

Phase 1 asks. Identity provider and federation chain, `auth.intune.enabled` value, libfido2 version when FIDO2 is in play, browser-repro answer with the specific browser and version tested.

Anchors. #2326, #2364.

## other

Fallback when no hat fits. The bot returns this when the issue does not match a hat above. Maintainer reviews under the generic skill workflow without hat-specific posture. Recurring "other" classifications are a signal that the taxonomy needs a new entry.
