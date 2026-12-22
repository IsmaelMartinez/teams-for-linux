const log = require("electron-log/main");
const { sanitizeLogData } = require("../utils/logSanitizer");
const { isQuitting } = require("../utils/quitGuard");

const DEFAULT_LOG_LEVELS = [
  "error",
  "warn",
  "info",
  "verbose",
  "debug",
  "silly",
];

function mergeWith(target, source, customizer) {
  for (const key of Object.keys(source)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    const customResult = customizer(target[key], source[key], key);
    if (customResult !== undefined) {
      target[key] = customResult;
    } else if (
      source[key] && typeof source[key] === "object" && !Array.isArray(source[key]) &&
      target[key] && typeof target[key] === "object" && !Array.isArray(target[key])
    ) {
      mergeWith(target[key], source[key], customizer);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

function mergeTransportObject(obj, src) {
  return typeof obj === "function" ? Object.assign(obj, src) : undefined;
}

// In electron-log, only literal `false` disables a transport; values like
// `null`, `true`, or typos fail open and forward all logs. Require an
// explicit valid level name to keep IPC forwarding enabled.
function sanitizeIpcTransportLevel(validLevels) {
  const ipcTransport = log.transports?.ipc;
  if (!ipcTransport) {
    return false;
  }
  const { level } = ipcTransport;
  if (typeof level === "string" && validLevels.includes(level)) {
    return false;
  }
  ipcTransport.level = false;
  return level !== false && level !== null && level !== undefined;
}

// Add PII sanitization hook to all log transports, and drop IPC
// forwarding once app shutdown begins (even on window-first quit paths
// that run before `before-quit`).
function sanitizeLogMessage(message, _transport, transportName) {
  if (transportName === "ipc" && isQuitting()) {
    return false;
  }
  message.data = sanitizeLogData(message.data);
  return message;
}

function disableConsoleLogging() {
  console.info("Overwriting the console functions to disable the logs");
  console.log = function () {};
  console.info = function () {};
  console.debug = function () {};
  console.warn = function () {};
  console.error = function () {};
}

exports.init = function (config) {
  // electron-log defaults transports.ipc.level to "silly" when
  // app.isPackaged is false (e.g. system-Electron packages or dev runs).
  // Reset it before applying config so only an explicit opt-in enables IPC
  // forwarding, avoiding a disposed-RenderFrame warning loop on shutdown.
  if (log.transports?.ipc) {
    log.transports.ipc.level = false;
  }

  if (!config) {
    disableConsoleLogging();
    return;
  }

  if (config === "console") {
    console.debug("Initialising logger the default console");
    return;
  }

  console.debug(
    `Initialising logger with config: ${JSON.stringify(config)}`,
  );
  // Capture electron-log's level names before merging user config so a
  // user-supplied `levels` array cannot weaken IPC level validation.
  const validLevels = Array.isArray(log.levels)
    ? [...log.levels]
    : DEFAULT_LOG_LEVELS;
  mergeWith(log, config, mergeTransportObject);
  const invalidIpcLevel = sanitizeIpcTransportLevel(validLevels);
  log.initialize();

  log.hooks.push(sanitizeLogMessage);

  Object.assign(console, log.functions);
  if (invalidIpcLevel) {
    console.warn(
      "[LOGGER] Invalid logConfig.transports.ipc.level; keeping IPC transport disabled",
    );
  }
  if (log.transports?.file?.level) {
    console.debug(
      `File logging at ${log.transports.file.getFile().path} with level ${log.transports.file.level}`,
    );
  }
  if (log.transports?.console?.level) {
    console.debug(
      `Console logging enabled with level ${log.transports.console.level}`,
    );
  }
  console.debug("Logger initialised");
};
