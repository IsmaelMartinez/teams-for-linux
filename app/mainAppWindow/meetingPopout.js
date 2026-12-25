/**
 * Main-process side of the meeting pop-out (app/browser/tools/meetingPopout.js):
 * lets the windows Teams opens for a meeting and its shared content through.
 *
 * They are `about:blank` popups, which the root window's `onNewWindow` denies
 * (they belong to the silent SSO flow), so the browser tool marks them with a
 * frame name prefix.
 *
 * Pure (no Electron imports) so the decision is unit-testable.
 */

const { randomUUID } = require("node:crypto");
const { OPENER_MATCHED_WEB_PREFERENCES } = require("./openerWebPreferences");

// Random per launch, for the same reason as PIP_FRAME_NAME
// (documentPictureInPicture.js): a cross-origin frame inside Teams that knew it
// could open an unsandboxed window.
const MEETING_POPOUT_FRAME_PREFIX = `teams-for-linux-meeting-${randomUUID()}-`;

const isEnabled = (config) => {
  const options = config?.media?.meetingPopout;
  return options?.meeting === true || options?.sharedContent === true;
};

/**
 * @param {{ url?: string, frameName?: string }} details - window-open details
 * @param {object} config - app configuration
 */
function isMeetingPopoutRequest(details, config) {
  return (
    isEnabled(config) &&
    /^about:blank(\?|$)/.test(details?.url ?? "") &&
    (details?.frameName ?? "").startsWith(MEETING_POPOUT_FRAME_PREFIX)
  );
}

/** @param {Electron.NativeImage} [icon] - Wayland shows its own icon without one */
function meetingPopoutResponse(icon) {
  return {
    action: "allow",
    overrideBrowserWindowOptions: {
      autoHideMenuBar: true,
      ...(icon && { icon }),
      // Must match the unsandboxed opener (openerWebPreferences.js); the window
      // is kept on about:blank by setUpMeetingPopout.
      webPreferences: { ...OPENER_MATCHED_WEB_PREFERENCES },
    },
  };
}

const popouts = new WeakSet();
const openPopouts = new WeakMap(); // opener -> number of its pop-outs

/**
 * Call it from `did-create-window` for meeting pop-outs. Like the PiP window,
 * an unsandboxed popup must never leave about:blank (ADR 035, rule 8). Unlike
 * it, a meeting contains links, so the caller also gives it the window-open
 * policy of its opener, which never opens a URL unsandboxed.
 * @param {Electron.WebContents} webContents - the pop-out's
 * @param {Electron.WebContents} opener
 */
function setUpMeetingPopout(webContents, opener) {
  popouts.add(webContents);
  webContents.on("will-navigate", (event) => event.preventDefault());

  // Their content dies with the opener's page, so a reload of Teams would leave
  // them on screen, dead.
  const close = () => webContents.close();
  opener.on("did-navigate", close);

  // The opener's page draws the pop-outs, also while its own window is hidden.
  const count = (openPopouts.get(opener) ?? 0) + 1;
  openPopouts.set(opener, count);
  if (count === 1) opener.setBackgroundThrottling(false);
  webContents.once("destroyed", () => {
    opener.off("did-navigate", close);
    const left = openPopouts.get(opener) - 1;
    openPopouts.set(opener, left);
    if (left === 0 && !opener.isDestroyed()) opener.setBackgroundThrottling(true);
  });
}

/** @param {Electron.WebContents} webContents */
const isMeetingPopout = (webContents) => popouts.has(webContents);

module.exports = {
  MEETING_POPOUT_FRAME_PREFIX,
  isMeetingPopout,
  isMeetingPopoutRequest,
  meetingPopoutResponse,
  setUpMeetingPopout,
};
