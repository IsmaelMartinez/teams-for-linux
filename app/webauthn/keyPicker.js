// app/webauthn/keyPicker.js

/**
 * Security Key Picker
 *
 * Shown only when more than one security key is plugged in, so the user can
 * say which one is registered for the account (#3430). The window follows
 * touchPrompt.js: standalone, always on top, isolated and sandboxed.
 *
 * The device names and paths are shown in the window and nowhere else. They
 * must not be logged: they describe the user's hardware.
 */

const { BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const log = require("./log");

const TIMEOUT_MESSAGE = "NotAllowedError: timed out waiting for a security key to be chosen";

/**
 * Ask the user which of the connected keys to use.
 *
 * @param {Array<{path: string, label: string}>} devices
 * @param {number} timeoutMs - Close the window and reject after this long
 * @returns {Promise<{path: string, label: string}|null>} The chosen key, or
 *   null if the user cancels or closes the window
 */
function chooseKey(devices, timeoutMs) {
  log.info("[WEBAUTHN:PICKER] Showing security key picker", { count: devices.length });

  return new Promise((resolve, reject) => {
    const win = new BrowserWindow({
      width: 420,
      // Room for each key's button; the page scrolls past four.
      height: 170 + 56 * Math.min(devices.length, 4),
      frame: true,
      show: false,
      resizable: false,
      // Standalone for the same reason as the touch prompt: the login page
      // navigates during the ceremony and can tear down a parented window.
      parent: null,
      modal: false,
      alwaysOnTop: true,
      autoHideMenuBar: true,
      title: "Choose a security key",
      webPreferences: {
        preload: path.join(__dirname, "keyPickerPreload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    let settled = false;

    const settle = (finish) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ipcMain.removeListener("webauthn:key-chosen", handleChoice);
      if (!win.isDestroyed()) win.close();
      finish();
    };

    const timer = setTimeout(() => settle(() => reject(new Error(TIMEOUT_MESSAGE))), timeoutMs);

    // `ipcMain` listeners are global, so only this picker's window counts.
    // Cancel sends null, which is no index into the list.
    function handleChoice(event, index) {
      if (win.isDestroyed() || event.sender !== win.webContents) return;
      const device = Number.isInteger(index) ? devices[index] : undefined;
      settle(() => resolve(device ?? null));
    }

    // Receive the index of the chosen security key from the picker, or null when the user cancels
    ipcMain.on("webauthn:key-chosen", handleChoice);

    // Closing the window with its titlebar means the same thing as Cancel.
    win.on("closed", () => settle(() => resolve(null)));

    win.once("ready-to-show", () => {
      if (win.isDestroyed()) return;
      win.show();
      win.focus();
    });

    // A fixed message: the caller returns it to the sign-in page, and the real
    // one can contain the install path.
    const fail = () => settle(() => reject(new Error("security key picker failed to load")));
    // Filled in from here rather than through a query string, which kept the
    // touch prompt's window from ever showing on Wayland with the GPU off.
    win.webContents.once("dom-ready", () => {
      win.webContents.executeJavaScript(`showKeys(${JSON.stringify(devices)})`).catch(fail);
    });
    win.loadFile(path.join(__dirname, "keyPicker.html")).catch(fail);
  });
}

module.exports = { chooseKey };
