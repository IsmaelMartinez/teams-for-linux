// Canonical input names for the migrated settings. Declare types for dotted
// CLI and environment values (booleans and arrays in particular), but keep
// defaults and documentation in options.js.

const configOptions = require("./options");
const { RENAMES } = require("./renames");

const nestedCliOptions = Object.fromEntries(RENAMES.map(({ nested }) => {
  const [namespace, ...leaf] = nested.split(".");
  return [nested, { type: configOptions[namespace].fields[leaf.join(".")].type }];
}));

// These three spellings also belong to Chromium and were promised as
// permanent. Remap only exact CLI tokens, not the removed environment or
// config-file spelling, and leave anything after -- alone.
const CHROMIUM_SWITCHES = {
  "--disable-gpu": "--performance.disableGpu",
  "--proxy-server": "--network.proxyServer",
  "--auth-server-whitelist": "--auth.serverWhitelist",
};

function chromiumSwitchName(arg) {
  const name = arg.split("=", 1)[0];
  return Object.hasOwn(CHROMIUM_SWITCHES, name) ? name : undefined;
}

function remapChromiumSwitches(argv) {
  const stop = argv.indexOf("--");
  return argv.map((arg, index) => {
    if (stop !== -1 && index >= stop) return arg;
    const name = chromiumSwitchName(arg);
    return name ? CHROMIUM_SWITCHES[name] + arg.slice(name.length) : arg;
  });
}

function readPath(source, path) {
  return path.split(".").reduce((node, key) =>
    node && typeof node === "object" && Object.hasOwn(node, key) ? node[key] : undefined,
  source);
}

// Paths come from our schema or the menu's fixed list, not user input.
function writePath(config, path, value) {
  const keys = path.split(".");
  const leaf = keys.pop();
  let node = config;
  for (const key of keys) {
    if (!node[key] || typeof node[key] !== "object" || Array.isArray(node[key])) {
      node[key] = {};
    }
    node = node[key];
  }
  node[leaf] = value;
}

// A hand-written "true" or "false" in config.json is coerced by the loader;
// a later reread of the raw value must not undo that for a boolean leaf.
function matchBoolean(current, value) {
  if (typeof current !== "boolean" || (value !== "true" && value !== "false")) return value;
  return value === "true";
}

// Choose the winning source per leaf. A command-line leaf must not wipe out
// siblings set in the environment or file; an explicitly empty array wins.
function applyCanonicalInputs(config, file, { cli, env }) {
  const namespaces = new Set();
  for (const [name, { type }] of Object.entries(nestedCliOptions)) {
    const [namespace, ...leaf] = name.split(".");
    if (!namespaces.has(namespace)) {
      config[namespace] = structuredClone(config[namespace]);
      namespaces.add(namespace);
    }
    const fileValue = readPath(file, name);
    const values = [readPath(cli, name), readPath(env, name), fileValue];
    const value = values.find((candidate) => candidate !== undefined);
    const fallback = readPath(configOptions[namespace].default, leaf.join("."));
    const resolved = value === undefined ? fallback : value;
    writePath(config, name,
      type === "array" && !Array.isArray(resolved) ? [resolved] : resolved);
  }
}

function inspectInputs(file, argv) {
  const yargs = require("yargs");
  const parser = () => yargs().options(nestedCliOptions).help(false).version(false);
  const env = parser().env(true).parse([]);
  const cli = parser().parse(remapChromiumSwitches(argv));

  return { cli, env, removed: { cli, env, file } };
}

module.exports = { applyCanonicalInputs, inspectInputs, matchBoolean, nestedCliOptions, readPath, remapChromiumSwitches, writePath };
