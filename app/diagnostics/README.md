# Diagnostics

Builds the report behind **Debug → Copy Diagnostics**: the facts a bug report is usually asked for first, as one Markdown block on the clipboard.

## What the report holds

- App, Electron, Chromium and Node versions
- Package: Flatpak, snap, AppImage, source, or native (deb, rpm, AUR and tar.gz look the same from inside the process)
- OS, distribution, `XDG_SESSION_TYPE` and `XDG_CURRENT_DESKTOP`
- GPU: whether the app turned it off, Chromium's feature status, and the active device's vendor, device and driver
- A fixed list of Chromium switches, and the names of the launch options
- Multi-account state and profile count
- Uptime and the working set per process type from `app.getAppMetrics()`
- Child processes (GPU, utility services) that crashed during this run, by type, service name and exit reason
- The options `config.json` sets

## What it must never hold

The report is pasted into public issues, so it is built from an allowlist. Nothing is copied from the environment, the command line or the config file unless `index.js` names it.

- Config values appear only when they are booleans, `null`, or one of the option's declared `choices` in `app/config/options.js`. Every other value is a type placeholder, and key names the option definitions do not declare are counted, not shown. This reuses `summarizeConfigForLog` from `app/config/configLogSummary.js`.
- Launch options are listed by name. Their values, arguments that are not options (deep links, meeting URLs) and everything after `--` are dropped.
- Chromium switches are read by name from two fixed lists. A value is shown only when every part of it is a bare name (or, for `js-flags`, a V8 flag with at most a number); otherwise the whole value is hidden, so a path in `js-flags` cannot leak even in fragments. `proxy-server` is reported as present, without its address.
- Session variables are repeated only when they look like a plain session or desktop name.

When adding a line, keep to that rule: a new fact needs a reason it cannot be personal data. `tests/unit/diagnostics.test.js` feeds the collector addresses, user names and commands and fails if any of them reach the report.

## Child process crashes

`processCrashes.js` listens to Electron's `child-process-gone` event, which nothing else handled, so a GPU process that crashed and restarted left no trace. Each crash is logged as a warning with the process type, exit reason, exit code and Chromium service name, and counted for the report. Normal exits (`clean-exit`) and helpers torn down once the app is quitting are ignored. The page renderers are not covered here: `render-process-gone` in `app/index.js` handles them.

## Structure

`collectDiagnostics()` gathers the facts and `formatDiagnostics()` turns them into Markdown. The module does not import Electron; `app/menus/index.js` passes `app` in, which is what lets the unit tests run it without a runtime.
