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
 * @returns {boolean} true when a requested profile is now active
 */
function selectRequestedProfile(args, { enabled, profilesManager }) {
  const { present, id } = parseProfileIdArg(args);
  if (!present) return false;
  if (!enabled) {
    console.warn("[MultiAccount] Ignoring --profile-id: multi-account is off");
    return false;
  }
  if (!profilesManager.list().some((p) => p.id === id)) {
    console.warn("[MultiAccount] Ignoring --profile-id: it does not name a profile");
    return false;
  }
  profilesManager.switch(id);
  return true;
}

module.exports = { parseProfileIdArg, selectRequestedProfile };
