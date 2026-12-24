function report(senders, sender, on) {
  if (!sender) return;
  senders.delete(sender);
  if (on) senders.add(sender);
}

const onElsewhere = (senders, sender) => [...senders].some((other) => other !== sender);

/**
 * Which windows have the camera on or are sharing the screen, from the reports
 * of their pages. A page that closes, crashes or reloads cannot report the end,
 * so with a secondary window (ADR-032) the main process has to know what was on
 * there, and whether the other window still has the same thing on.
 *
 * @param {{ on: Function }} ipcMain
 */
function createMediaReports(ipcMain) {
  const cameras = new Set();
  // In the order the shares started: the preview shows the latest one.
  const shares = new Set();

  // Keep track of which window has the camera on
  ipcMain.on("camera-state-changed", (event, enabled) => {
    if (typeof enabled === "boolean") report(cameras, event?.sender, enabled);
  });
  // Keep track of which window is sharing the screen
  ipcMain.on("screen-sharing-started", (event) => report(shares, event?.sender, true));
  // Keep track of which window is sharing the screen
  ipcMain.on("screen-sharing-stopped", (event) => report(shares, event?.sender, false));

  return {
    /** Whether a window other than the sender's has the camera on. */
    isCameraOnElsewhere: (sender) => onElsewhere(cameras, sender),

    /** Whether a window other than the sender's is sharing. */
    isSharingElsewhere: (sender) => onElsewhere(shares, sender),

    /**
     * Forget a window whose page is gone.
     * @returns {{ camera: boolean, screenSharing: boolean, preview: boolean }}
     *   what ended with it: the camera and the sharing only if no other window
     *   has them on, the preview if it was showing this window's share
     */
    drop(sender) {
      const preview = [...shares].at(-1) === sender;
      const camera = cameras.delete(sender) && cameras.size === 0;
      const screenSharing = shares.delete(sender) && shares.size === 0;
      return { camera, screenSharing, preview };
    },
  };
}

module.exports = { createMediaReports };
