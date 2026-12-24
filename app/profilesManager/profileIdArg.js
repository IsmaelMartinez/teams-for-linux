// `--profile-id=<uuid>` (ADR-020 Phase 3): open the app, or a running one, on a
// given profile. Read from argv only, never from config.json. Only the `=` form
// works: Chromium moves switches ahead of the other arguments in the argv a
// running app receives from a second launch, which separates a space-separated
// value from its flag.
//
// Never log the id or the profile name.

const FLAG = "--profile-id";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The last `--profile-id` before any `--` wins, as for other switches.
 *
 * @param {string[]} args
 * @returns {{present: boolean, id: string|null}} `id` is null when the flag is
 *   absent or its value is not a UUID
 */
function parseProfileIdArg(args) {
  let value = null;
  for (const arg of args) {
    if (arg === "--") break;
    if (arg === FLAG) value = "";
    else if (arg.startsWith(`${FLAG}=`)) value = arg.slice(FLAG.length + 1);
  }
  if (value === null) return { present: false, id: null };
  return { present: true, id: UUID.test(value) ? value.toLowerCase() : null };
}

/**
 * Makes the profile named on the command line the active one. Never creates
 * or edits a profile.
 *
 * @param {string[]} args
 * @param {{enabled: boolean, profilesManager: object}} deps
 * @returns {"none"|"selected"|"rejected"} "selected" when the requested profile
 *   is now active; "rejected" when multi-account is on and the flag names no
 *   profile, so a link in the same argv must not be opened under another one;
 *   "none" without the flag or with multi-account off
 */
function selectRequestedProfile(args, { enabled, profilesManager }) {
  const { present, id } = parseProfileIdArg(args);
  if (!present) return "none";
  if (!enabled) {
    console.warn("[MultiAccount] Ignoring --profile-id: multi-account is off");
    return "none";
  }
  if (!profilesManager.list().some((p) => p.id === id)) {
    console.warn("[MultiAccount] Ignoring --profile-id: it does not name a profile. Any link given with it is not opened");
    return "rejected";
  }
  profilesManager.switch(id);
  return "selected";
}

module.exports = { parseProfileIdArg, selectRequestedProfile };
