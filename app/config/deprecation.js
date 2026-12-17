// Names-only startup warning for the removed options in ADR-025.
const { isIntegratedTitleBar } = require("../mainAppWindow/titleBar");

// Display order and wording, independent of the precedence order the
// loader uses, so the message reads file first.
const SOURCE_LABELS = [
  ["file", "config file"],
  ["system", "system-wide config file"],
  ["cli", "command line"],
  ["env", "environment variable"],
];

function suppliedIn(source, option) {
  // Object.hasOwn, matching validator.js, so an inherited key (a config file
  // literally naming "__proto__" or "constructor") cannot trigger a warning.
  return Boolean(source) && typeof source === "object" && Object.hasOwn(source, option);
}

/**
 * @param {Record<string, string|boolean>} deprecatedOptions mapping of removed option name to message, or `true` when the
 *   option declared `deprecated: true` with no text.
 * @param {{cli?: object, env?: object, file?: object, system?: object}} sources
 *   what was supplied, per source: `file` is the user's own config.json and
 *   `system` is /etc/teams-for-linux/config.json, kept apart because the
 *   migration only rewrites the user's file.
 * @param {string|null} [menuLocation] where the Settings entry that offers the
 *   migration can be reached, as a phrase; see migrationMenuLocation. Null or
 *   omitted leaves the pointer out: naming a menu the user does not have would
 *   be worse than saying nothing.
 * @returns {string|null} a single warning, or null when nothing is deprecated.
 */
function buildDeprecationWarning(deprecatedOptions, sources, menuLocation) {
  const used = Object.keys(deprecatedOptions || {})
    .sort((a, b) => a.localeCompare(b, "en"))
    .map((option) => ({
      option,
      from: SOURCE_LABELS.filter(([key]) => suppliedIn(sources?.[key], option)),
    }))
    .filter(({ from }) => from.length > 0);

  if (used.length === 0) return null;

  const lines = used.map(({ option, from }) => {
    const where = from.map(([, label]) => label).join(", ");
    const detail = deprecatedOptions[option];
    return typeof detail === "string" && detail.length > 0
      ? `  - ${option} (${where}): ${detail}`
      : `  - ${option} (${where})`;
  });

  const subject =
    used.length === 1
      ? "1 removed configuration option is ignored"
      : `${used.length} removed configuration options are ignored`;

  const inFile = used.some(({ from }) => from.some(([key]) => key === "file"));
  const inSystem = used.some(({ from }) => from.some(([key]) => key === "system"));
  const outsideFile = used.some(({ from }) =>
    from.some(([key]) => key === "cli" || key === "env")
  );

  const notes = [];
  if (inFile && menuLocation) {
    notes.push(
      `Show Updated Config… (${menuLocation}) writes a copy of your config using the new names. Your own config.json is left alone.`
    );
  }
  if (inSystem) {
    notes.push(
      "Options marked system-wide config file are set in /etc/teams-for-linux/config.json, which Show Updated Config… does not migrate: ask your administrator to rename them there."
    );
  }
  if (outsideFile) {
    notes.push(
      "Command-line flags and environment variables are not migrated for you: use the new names there too, with dots on the command line (--window.frame) and double underscores in the environment (WINDOW__FRAME)."
    );
  }

  const tail = notes.length > 0 ? `\n\n${notes.join("\n\n")}` : "";
  return `${subject} in this version:\n${lines.join("\n")}${tail}`;
}

/**
 * Where "Settings > Show Updated Config…" can be reached, as the phrase the
 * warning puts in brackets, or null when nowhere.
 *
 * Two surfaces carry the same App submenu: the tray context menu, when the
 * tray is on, and the window menu bar. The bar is absent with `menubar:
 * "hidden"` (`initialize` in app/menus/index.js; with multi-account on it keeps
 * only a Profiles menu, still no Settings) and with the integrated title bar,
 * where Electron creates none. Only `menubar: "auto"` needs Alt to show it.
 *
 * @param {Record<string, unknown>} config the resolved config.
 * @param {string} [platform]
 * @returns {string|null}
 */
function migrationMenuLocation(config, platform = process.platform) {
  if (!config) return null;
  const places = [];
  if (config.tray?.enabled) places.push("the tray icon menu");
  if (config.window?.menubar !== "hidden" && !isIntegratedTitleBar(config, platform)) {
    places.push(
      config.window?.menubar === "auto"
        ? "the menu bar under Settings (press Alt to show it)"
        : "the menu bar under Settings"
    );
  }
  return places.length > 0 ? `in ${places.join(" or ")}` : null;
}

module.exports = { buildDeprecationWarning, migrationMenuLocation };
