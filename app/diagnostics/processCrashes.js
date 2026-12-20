// Records Chromium child processes (GPU, utility services, zygote) that exit
// abnormally. Electron emits `child-process-gone` for them and nothing else
// reports it, so a GPU process that crashes and restarts leaves no trace in
// the log or in a bug report. The page renderers are handled separately by
// `render-process-gone` in app/index.js.
//
// Every recorded field is a Chromium-defined value: the process type, the exit
// reason, the exit code and the service name ("Audio Service",
// "network.mojom.NetworkService"). None of them can hold personal data, and the
// name is still checked against a plain pattern before it is kept.

const quitGuard = require("../utils/quitGuard");

const SAFE_NAME = /^[\w .-]{1,60}$/;

// Electron does not normally forward a clean exit; this guards against one
// being counted as a crash if it ever does.
const IGNORED_REASONS = new Set(["clean-exit"]);

function safeName(value) {
  return typeof value === "string" && SAFE_NAME.test(value) ? value : null;
}

/**
 * Reduces Electron's `details` to the fields worth keeping.
 * @param {object} details - Electron.Details from `child-process-gone`
 * @returns {{type: string, reason: string, exitCode: number|null, name: string|null}}
 */
function describeProcessGone(details) {
  return {
    type: safeName(details?.type) ?? "unknown",
    reason: safeName(details?.reason) ?? "unknown",
    exitCode: Number.isInteger(details?.exitCode) ? details.exitCode : null,
    name: safeName(details?.name) ?? safeName(details?.serviceName),
  };
}

/**
 * @param {object} [options]
 * @param {Pick<Console, "warn">} [options.logger]
 * @param {() => boolean} [options.isQuitting] - helpers torn down during a quit are not crashes
 */
function createProcessCrashLog({ logger = console, isQuitting = () => false } = {}) {
  const counts = new Map();

  /**
   * Logs and counts one `child-process-gone` event.
   * @returns {boolean} whether it was counted as a crash
   */
  const record = (details) => {
    const entry = describeProcessGone(details);
    if (IGNORED_REASONS.has(entry.reason) || isQuitting()) return false;
    const key = `${entry.type}\u0000${entry.name ?? ""}\u0000${entry.reason}`;
    const current = counts.get(key) ?? { type: entry.type, name: entry.name, reason: entry.reason, count: 0 };
    current.count += 1;
    counts.set(key, current);
    logger.warn("[ProcessCrash] Child process gone", entry);
    return true;
  };

  return {
    record,
    /** @returns {{type: string, name: string|null, reason: string, count: number}[]} */
    summary: () => [...counts.values()].map((entry) => ({ ...entry })),
    /** Starts listening on the Electron app. */
    watch: (app) => app.on("child-process-gone", (_event, details) => record(details)),
  };
}

// One log per app run, shared by app/index.js (which records) and the
// diagnostics report (which reads it).
const processCrashes = createProcessCrashLog({ isQuitting: quitGuard.isQuitting });

module.exports = { createProcessCrashLog, describeProcessGone, processCrashes };
