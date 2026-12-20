// Builds the text behind Debug > Copy Diagnostics: the facts a bug report
// needs (version, package, session, GPU, memory, which options are set) in
// one paste, so they do not have to be asked for one reply at a time.
//
// The report is pasted into public issues, so it is built from an allowlist:
// nothing is copied from the environment, the command line or the config file
// unless this module names it. Config values are shown only when they are
// booleans, null or one of an option's declared choices; see
// ../config/configLogSummary.js for the rest of that rule. No Electron import
// here: the caller passes `app`, so the module loads in the unit tests.

const os = require("node:os");
const fs = require("node:fs");
const { summarizeConfigForLog } = require("../config/configLogSummary");
const { processCrashes } = require("./processCrashes");

const GPU_INFO_TIMEOUT_MS = 2000;

// Chromium switches whose values are flag or feature names, never personal
// data. Electron cannot list the switches in use, so they are asked for by name.
const SWITCHES_WITH_VALUE = [
  "ozone-platform",
  "ozone-platform-hint",
  "enable-features",
  "disable-features",
  "js-flags",
  "use-gl",
  "use-angle",
  "wayland-text-input-version",
  "password-store",
];
const SWITCHES_ON_OFF = [
  "disable-gpu",
  "disable-gpu-compositing",
  "enable-wayland-ime",
  "disable-quic",
  // The value is a proxy address, so only its presence is reported.
  "proxy-server",
];

const GPU_FEATURES = ["gpu_compositing", "rasterization", "video_decode", "video_encode", "webgl"];

// Session variables are free text set by the desktop; anything that does not
// look like a session or desktop name is not repeated.
const SAFE_ENV_VALUE = /^[\w:.\- ]{1,60}$/;

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function safeEnv(value) {
  if (value === undefined || value === "") return "not set";
  return SAFE_ENV_VALUE.test(value) ? value : "[unusual value]";
}

/**
 * Which package the app runs from. deb, rpm, AUR and tar.gz installs look the
 * same from inside the process, so they share one answer.
 */
function detectPackage(env, isPackaged) {
  if (env.FLATPAK_ID) return "flatpak";
  if (env.SNAP) return "snap";
  if (env.APPIMAGE) return "AppImage";
  if (!isPackaged) return "source (not packaged)";
  if (process.platform === "linux") return "native (deb, rpm, AUR or tar.gz)";
  return `native (${process.platform})`;
}

/**
 * The distribution name from os-release. Inside a Flatpak /etc/os-release
 * describes the runtime, so the host's copy is tried first.
 */
function readDistro(readFile = (file) => fs.readFileSync(file, "utf8")) {
  for (const file of ["/run/host/os-release", "/etc/os-release"]) {
    try {
      const match = /^PRETTY_NAME="?([^"\n]*)"?$/m.exec(readFile(file));
      if (match?.[1]) return match[1].slice(0, 80);
    } catch {
      // Not there on this system (macOS, Windows, no Flatpak): try the next.
    }
  }
  return null;
}

/**
 * The option names the app was launched with. Values are dropped: they can
 * hold URLs, user names and commands. Arguments that are not options (a deep
 * link, a meeting URL) are dropped whole.
 */
function summarizeArgs(argv) {
  const names = [];
  for (const arg of argv) {
    // Everything after "--" is positional, however it is spelled.
    if (arg === "--") break;
    if (typeof arg !== "string" || !arg.startsWith("--")) continue;
    const name = arg.split("=")[0];
    if (/^--[\w.-]+$/.test(name) && !names.includes(name)) names.push(name);
  }
  return names;
}

// A switch name being safe does not make its value safe: `js-flags` can carry
// `--logfile=/home/<user>/v8.log`. A value is shown only when every part of it
// is safe, otherwise it is hidden whole: a path with spaces or commas splits
// into fragments that each look like a harmless name, so filtering part by
// part would still leak them. `js-flags` parts must be V8 flags, optionally
// with a number; other switches take bare names (features, platforms, and
// hyphenated values such as gnome-libsecret or gl-egl).
const SAFE_FLAG_PART = /^--?[a-z0-9-]+(?:=\d+)?$/;
const SAFE_NAME_PART = /^[A-Za-z0-9_-]+$/;
const HIDDEN_VALUE = "[value hidden]";

function sanitizeSwitchValue(name, value) {
  if (!value) return "";
  const flags = name === "js-flags";
  const parts = value.split(flags ? /\s+/ : ",").filter(Boolean);
  const safe = flags ? SAFE_FLAG_PART : SAFE_NAME_PART;
  return parts.length > 0 && parts.every((part) => safe.test(part)) ? parts.join(flags ? " " : ",") : HIDDEN_VALUE;
}

function collectSwitches(commandLine) {
  const switches = [];
  for (const name of SWITCHES_WITH_VALUE) {
    if (!commandLine.hasSwitch(name)) continue;
    const value = sanitizeSwitchValue(name, commandLine.getSwitchValue(name));
    switches.push(value ? `--${name}=${value}` : `--${name}`);
  }
  for (const name of SWITCHES_ON_OFF) {
    if (commandLine.hasSwitch(name)) switches.push(`--${name}`);
  }
  return switches;
}

// Every dot-path in the option definitions that declares a fixed set of
// values, e.g. "notifications.method" -> ["web", "electron", "custom"].
function declaredChoices(options) {
  const choices = new Map();
  if (!isPlainObject(options)) return choices;
  for (const [name, definition] of Object.entries(options)) {
    if (Array.isArray(definition?.choices)) choices.set(name, definition.choices);
    if (!isPlainObject(definition?.fields)) continue;
    for (const [fieldPath, field] of Object.entries(definition.fields)) {
      if (Array.isArray(field?.choices)) choices.set(`${name}.${fieldPath}`, field.choices);
    }
  }
  return choices;
}

function valueAt(root, dotPath) {
  let node = root;
  for (const part of dotPath.split(".")) {
    if (!isPlainObject(node) || !Object.hasOwn(node, part)) return undefined;
    node = node[part];
  }
  return node;
}

/**
 * The config file summary from the startup log, with one addition: a value
 * that is one of its option's declared choices is shown, because "which
 * notification method" is the first thing triage asks and a declared choice
 * cannot be personal data. Every other string stays a placeholder.
 */
function summarizeConfigFile(configFile, options) {
  const summary = summarizeConfigForLog(configFile, options);
  if (!isPlainObject(summary)) return summary;
  for (const [dotPath, choices] of declaredChoices(options)) {
    const value = valueAt(configFile, dotPath);
    if (typeof value !== "string" || !choices.includes(value)) continue;
    const parts = dotPath.split(".");
    const parent = parts.length === 1 ? summary : valueAt(summary, parts.slice(0, -1).join("."));
    const key = parts.at(-1);
    if (isPlainObject(parent) && Object.hasOwn(parent, key)) parent[key] = value;
  }
  return summary;
}

/**
 * Working set per process type, in MB. The working sets overlap (shared
 * libraries are counted in each process), so the total reads high; it is
 * still the number a task manager shows, which is what reports quote.
 */
function summarizeMemory(metrics) {
  const byType = new Map();
  let totalKb = 0;
  let processes = 0;
  for (const metric of Array.isArray(metrics) ? metrics : []) {
    const kb = Number(metric?.memory?.workingSetSize);
    if (!Number.isFinite(kb)) continue;
    const type = typeof metric.type === "string" ? metric.type : "Other";
    const entry = byType.get(type) ?? { count: 0, kb: 0 };
    entry.count += 1;
    entry.kb += kb;
    byType.set(type, entry);
    totalKb += kb;
    processes += 1;
  }
  return {
    totalMb: Math.round(totalKb / 1024),
    processes,
    byType: [...byType].map(([type, { count, kb }]) => ({ type, count, mb: Math.round(kb / 1024) })),
  };
}

async function readGpuDevice(app) {
  let timer;
  try {
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), GPU_INFO_TIMEOUT_MS);
    });
    const info = await Promise.race([app.getGPUInfo("basic"), timeout]);
    const devices = Array.isArray(info?.gpuDevice) ? info.gpuDevice : [];
    const device = devices.find((entry) => entry?.active) ?? devices[0];
    if (!device) return null;
    const hex = (id) => (Number.isInteger(id) ? `0x${id.toString(16).padStart(4, "0")}` : "?");
    const driver = [device.driverVendor, device.driverVersion]
      .filter((part) => typeof part === "string" && part !== "")
      .join(" ")
      .slice(0, 80);
    return { vendor: hex(device.vendorId), device: hex(device.deviceId), driver: driver || null };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function readGpuFeatures(app) {
  try {
    const status = app.getGPUFeatureStatus();
    const features = {};
    for (const name of GPU_FEATURES) {
      if (typeof status?.[name] === "string") features[name] = status[name];
    }
    return features;
  } catch {
    return {};
  }
}

/**
 * Gathers the facts for the report.
 *
 * @param {object} deps
 * @param {Electron.App} deps.app
 * @param {object} deps.config - the startup config (read for on/off state only)
 * @param {unknown} deps.configFile - the parsed user config.json, or null
 * @param {object} deps.configOptions - option definitions (../config/options.js)
 * @param {number|null} [deps.profileCount] - multi-account profiles, when on
 * @param {NodeJS.ProcessEnv} [deps.env]
 * @param {string[]} [deps.argv]
 * @param {(file: string) => string} [deps.readFile]
 * @param {{summary: () => object[]}} [deps.crashLog] - child process crashes this run
 */
async function collectDiagnostics({
  app,
  config,
  configFile,
  configOptions,
  profileCount = null,
  env = process.env,
  argv = process.argv.slice(1),
  readFile,
  crashLog = processCrashes,
}) {
  return {
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    package: detectPackage(env, app.isPackaged),
    os: `${os.type()} ${os.release()} ${process.arch}`,
    distro: readDistro(readFile),
    sessionType: safeEnv(env.XDG_SESSION_TYPE),
    desktop: safeEnv(env.XDG_CURRENT_DESKTOP),
    gpuDisabled: Boolean(config?.performance?.disableGpu),
    gpuFeatures: readGpuFeatures(app),
    gpuDevice: await readGpuDevice(app),
    switches: collectSwitches(app.commandLine),
    launchOptions: summarizeArgs(argv),
    multiAccount: Boolean(config?.multiAccount?.enabled),
    profileCount,
    uptimeMinutes: Math.round(process.uptime() / 60),
    memory: summarizeMemory(app.getAppMetrics()),
    processCrashes: crashLog.summary(),
    configFile: configFile === null || configFile === undefined
      ? null
      : summarizeConfigFile(configFile, configOptions),
  };
}

function list(items) {
  return items.length > 0 ? items.join(" ") : "none";
}

function formatGpu(facts) {
  const features = Object.entries(facts.gpuFeatures)
    .map(([name, state]) => `${name}=${state}`)
    .join(", ");
  const state = facts.gpuDisabled ? "turned off by the app" : "not turned off by the app";
  return features ? `${state}; ${features}` : state;
}

function formatGpuDevice(device) {
  if (!device) return "unknown";
  return `${device.vendor}:${device.device}${device.driver ? `, driver ${device.driver}` : ""}`;
}

function formatMemory(memory) {
  if (memory.processes === 0) return "unknown";
  const parts = memory.byType.map(({ type, count, mb }) => `${type} x${count} ${mb} MB`).join(", ");
  return `${memory.totalMb} MB working set in ${memory.processes} processes (${parts})`;
}

function formatProcessCrashes(crashes) {
  if (crashes.length === 0) return "none";
  return crashes
    .map(({ type, name, reason, count }) => `${type}${name ? ` (${name})` : ""} ${reason} x${count}`)
    .join(", ");
}

function formatMultiAccount(facts) {
  if (!facts.multiAccount) return "off";
  return facts.profileCount === null ? "on" : `on, ${facts.profileCount} profiles`;
}

/**
 * The report as Markdown, ready to paste into an issue.
 * @param {Awaited<ReturnType<typeof collectDiagnostics>>} facts
 * @returns {string}
 */
function formatDiagnostics(facts) {
  const lines = [
    `App: teams-for-linux ${facts.version} (Electron ${facts.electron}, Chromium ${facts.chrome}, Node ${facts.node})`,
    `Package: ${facts.package}`,
    `OS: ${facts.os}${facts.distro ? `, ${facts.distro}` : ""}`,
    `Session: ${facts.sessionType}, desktop ${facts.desktop}`,
    `GPU: ${formatGpu(facts)}`,
    `GPU device: ${formatGpuDevice(facts.gpuDevice)}`,
    `Chromium switches: ${list(facts.switches)}`,
    `Launch options (names only): ${list(facts.launchOptions)}`,
    `Multi-account: ${formatMultiAccount(facts)}`,
    `Running for: ${facts.uptimeMinutes} min`,
    `Memory: ${formatMemory(facts.memory)}`,
    `Child process crashes this run: ${formatProcessCrashes(facts.processCrashes)}`,
    "Config file (option names; values only where they are on/off or a fixed choice):",
    facts.configFile === null ? "no config.json" : JSON.stringify(facts.configFile, null, 2),
  ];
  return ["### Teams for Linux diagnostics", "", "```text", ...lines, "```", ""].join("\n");
}

module.exports = {
  collectDiagnostics,
  formatDiagnostics,
  detectPackage,
  readDistro,
  sanitizeSwitchValue,
  summarizeArgs,
  summarizeConfigFile,
  summarizeMemory,
};
