const yargs = require("yargs");
const fs = require("node:fs");
const path = require("node:path");
const { ipcMain } = require("electron");
const logger = require("./logger");
const configOptions = require("./options");
const { validateConfigFile } = require("./validator");
const { summarizeConfigForLog } = require("./configLogSummary");
const {
  buildDeprecationWarning,
  migrationMenuLocation,
} = require("./deprecation");
const { RENAMES } = require("./renames");
const { applyCanonicalInputs, inspectInputs, nestedCliOptions, readPath, remapChromiumSwitches } = require("./inputs");
const { mergeConfigFiles, applyObjectDefaults } = require("./mergeDefaults");
const watchedConfigs = new WeakSet();

function getConfigFilePath(configPath) {
  return path.join(configPath, "config.json");
}

function getSystemConfigFilePath() {
  return "/etc/teams-for-linux/config.json";
}

function checkConfigFileExistence(configPath) {
  return fs.existsSync(getConfigFilePath(configPath));
}

function checkSystemConfigFileExistence() {
  return fs.existsSync(getSystemConfigFilePath());
}

function getConfigFile(configPath) {
  return require(getConfigFilePath(configPath));
}

function getSystemConfigFile() {
  return require(getSystemConfigFilePath());
}

function populateConfigObjectFromFile(configObject, configPath) {
  let systemConfig = {};
  let userConfig = {};
  let hasUserConfig = false;
  let hasSystemConfig = false;

  // First, try to load system-wide config
  if (checkSystemConfigFileExistence()) {
    try {
      systemConfig = getSystemConfigFile();
      hasSystemConfig = true;
      console.info(
        "System-wide config loaded from /etc/teams-for-linux/config.json"
      );
    } catch (e) {
      console.warn(
        "Error loading system-wide config file, ignoring:\n" + e.message
      );
    }
  }

  // Then, try to load user config (this takes precedence)
  if (checkConfigFileExistence(configPath)) {
    try {
      userConfig = getConfigFile(configPath);
      hasUserConfig = true;
    } catch (e) {
      configObject.configError = e.message;
      console.warn(
        "Error in user config file, using system config or defaults:\n" +
          configObject.configError
      );
    }
  }

  // Merge configs with user config taking precedence over system config. Deep,
  // so a user `mqtt` block overrides the admin's leaves rather than the whole
  // namespace.
  if (hasUserConfig || hasSystemConfig) {
    configObject.configFile = mergeConfigFiles(systemConfig, userConfig);
    // Kept apart for the removed-options warning: the migration menu entry
    // rewrites the user's file only, so names set in /etc need different advice.
    configObject.userConfigFile = userConfig;
    configObject.systemConfigFile = systemConfig;
    configObject.isConfigFile = true;

    if (hasUserConfig && hasSystemConfig) {
      console.info(
        "Using merged configuration: system-wide config overridden by user config"
      );
    } else if (hasUserConfig) {
      console.info("Using user configuration");
    } else {
      console.info("Using system-wide configuration (no user config found)");
    }
  } else {
    console.warn(
      "No config file found (user or system-wide), using default values"
    );
  }
}

function extractYargConfig(configFile, appVersion, userArgv) {
  return yargs()
    .env(true)
    .config(configFile)
    .version(appVersion)
    .options(configOptions)
    .options(nestedCliOptions)
    .help()
    .parse(remapChromiumSwitches(userArgv));
}

function checkRemovedOptions(sources, config) {
  const message = buildDeprecationWarning(
    Object.fromEntries(RENAMES.map(({ flat, nested }) => [flat, `use ${nested} instead`])),
    sources,
    migrationMenuLocation(config)
  );
  if (!message) return;

  console.warn(message);
  config.warnings = [...(config.warnings || []), message];
}

function argv(configPath, appVersion) {
  const configObject = {
    configFile: {},
    configError: null,
    configWarning: null,
    isConfigFile: false,
  };

  populateConfigObjectFromFile(configObject, configPath);

  const userArgv = process.argv.slice(1);
  const config = extractYargConfig(configObject.configFile, appVersion, userArgv);
  const inputs = inspectInputs(configObject.configFile, userArgv);

  // yargs accepts undeclared options, including Electron switches. Do not let
  // its permissive parse retain the removed flat spellings in runtime config.
  for (const { flat } of RENAMES) {
    delete config[flat];
    delete config[flat.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)];
  }

  if (configObject.configError) {
    config["error"] = configObject.configError;
  }

  // yargs replaces an object option wholesale when the file or CLI sets any
  // leaf; restore the declared defaults of the leaves left unset.
  applyCanonicalInputs(config, configObject.configFile, inputs);
  applyObjectDefaults(config, configOptions);

  if (configObject.isConfigFile && config.development.watchConfigFile) {
    fs.watch(getConfigFilePath(configPath), (event, filename) => {
      console.info(
        `Config file ${filename} changed ${event}. Relaunching app...`
      );
      ipcMain.emit("config-file-changed");
    });
    watchedConfigs.add(config);
  }

  config.disableGpuExplicitlySet = [inputs.cli, inputs.env, configObject.configFile]
    .some((source) => readPath(source, "performance.disableGpu") !== undefined);
  config.optionsSetOutsideConfigFile = Object.keys(nestedCliOptions).filter((name) =>
    [inputs.cli, inputs.env].some((source) => readPath(source, name) !== undefined)
  );

  logger.init(config.logConfig);
  checkRemovedOptions(
    {
      ...inputs.removed,
      file: configObject.userConfigFile,
      system: configObject.systemConfigFile,
    },
    config
  );

  // Warn-only schema validation of the merged (system + user) config file
  // contents (issue #2597). Runs after logger.init so warnings reach the log.
  // Warnings contain key names and type names only — never config values.
  if (configObject.isConfigFile) {
    const validationWarnings = validateConfigFile(
      configObject.configFile,
      configOptions
    );
    for (const warning of validationWarnings) {
      console.warn(`[CONFIG] ${warning}`);
    }
  }

  console.info("configPath:", configPath);
  // Names and on/off values only: the file's other values can hold broker
  // URLs, user names and commands, and this log is what users paste into issues.
  console.debug("configFile:", summarizeConfigForLog(configObject.configFile, configOptions));

  return config;
}

exports = module.exports = argv;
// Exposed so the menu can open the very file this module reads, without
// a second copy of the "config.json" literal drifting from this one.
module.exports.getConfigFilePath = getConfigFilePath;
// A requested watcher is not necessarily active (e.g. no file at startup).
module.exports.isWatchingConfigFile = (config) => watchedConfigs.has(config);
