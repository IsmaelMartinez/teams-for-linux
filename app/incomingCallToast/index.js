const { BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const { moveWindow } = require('../utils/windowPositioner');

const TOAST_PAGE = path.join(__dirname, 'incomingCallToast.html');

class IncomingCallToast {

    constructor(actionListener) {
        this.toast = new BrowserWindow({
            alwaysOnTop: true,
            autoHideMenuBar: true,
            focusable: true,
            frame: false,
            fullscreenable: false,
            height: 240,
            width: 350,
            minimizable: false,
            movable: false,
            resizable: false,
            show: false,
            skipTaskbar: true,
            webPreferences: {
                preload: path.join(__dirname, 'incomingCallToastPreload.js')
            }
        });
        this.#load();
        // The window is built once and reused, so a dead renderer would stop
        // every later toast. Hide it and load the page again in a new renderer.
        this.toast.webContents.on('render-process-gone', () => {
            if (this.toast.isDestroyed()) return;
            console.warn('[IncomingCall] Toast renderer gone; reloading it');
            this.toast.hide();
            this.#load();
        });
        // Handle incoming call actions (accept/decline)
        ipcMain.on('incoming-call-action', (event, action) => {
            this.hide();
            if (actionListener && typeof actionListener === 'function') {
                actionListener(action);
            }
        });
    }

    // A failed load must not reach the global unhandledRejection handler,
    // which exits the app.
    #load() {
        this.toast.loadFile(TOAST_PAGE).catch((error) => {
            console.warn('[IncomingCall] Could not load the toast page', { message: error?.message });
        });
    }

    show(data) {
        // Signal from toast window that it's ready to be displayed
        ipcMain.once('incoming-call-toast-ready', () => {
            moveWindow(this.toast, 'bottomRight');
            this.toast.show();
        });
        this.toast.webContents.send('incoming-call-toast-init', data);
    }

    hide() {
        this.toast.hide();
    }

}

module.exports = IncomingCallToast;