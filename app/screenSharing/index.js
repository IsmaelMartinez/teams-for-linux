const { ipcMain, WebContentsView } = require("electron");
const path = require("node:path");

class StreamSelector {
  #defaultParent;
  // The window showing the picker, set by show().
  #parent;
  #view = null;
  #callback = null;
  #isClosing = false;
  #sourceHandler = null;
  #closeHandler = null;
  #selectedSource = null;
  #resizeHandler = null;
  #parentClosedHandler = null;
  #resizeTimer = null;
  // See ProfileViewManager: `closed` teardown must not touch a destroyed window.
  #boundsSource = null;

  /**
   * @param {BrowserWindow} parent
   */
  constructor(parent) {
    this.#defaultParent = parent;
    this.#parent = parent;
  }

  /**
   * Display the stream selector view
   * @param {(source: object|null) => void} callback - Called with selected source or null if cancelled
   * @param {BrowserWindow} [parent] - Window to show it in, if not the constructor's
   */
  show(callback, parent = this.#defaultParent) {
    // Guard: prevent opening multiple views
    if (this.#view) {
      console.warn('[StreamSelector] View already open, ignoring duplicate show() call');
      return;
    }

    this.#parent = parent;
    this.#callback = callback;
    this.#isClosing = false;
    this.#selectedSource = null;

    this.#view = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
      },
    });

    // The picker covers the whole window and only closes through its own page,
    // so a dead picker would leave Teams hidden behind a blank view: cancel.
    this.#view.webContents.once("render-process-gone", () => this.#close());
    this.#view.webContents.loadFile(path.join(__dirname, "index.html"));
    this.#parent.contentView.addChildView(this.#view);

    this.#resizeHandler = () => {
      this.#resizeView();
    };
    this.#resizeView();

    this.#sourceHandler = (_event, source) => {
      // Store source immediately to avoid race condition with close
      this.#selectedSource = source;
      this.#close();
    };

    this.#closeHandler = () => {
      this.#close();
    };

    this.#parent.on("resize", this.#resizeHandler);
    // Maximize/restore under X11 reports the old size on the window-state
    // events and may skip `resize` (#2947); the contentView's `bounds-changed`
    // fires once the new size is in effect.
    this.#boundsSource = this.#parent.contentView;
    this.#boundsSource.on("bounds-changed", this.#resizeHandler);
    // Closing the parent never reaches #close() through the picker's own IPC.
    this.#parentClosedHandler = () => this.#close();
    this.#parent.once("closed", this.#parentClosedHandler);
    // Receive user's screen sharing source selection from picker UI
    ipcMain.once("selected-source", this.#sourceHandler);
    // Close the stream selector view without selection
    ipcMain.once("close-view", this.#closeHandler);
  }

  #resizeView() {
    if (!this.#view) return;

    clearTimeout(this.#resizeTimer);
    this.#resizeTimer = setTimeout(() => {
      this.#resizeTimer = null;
      if (!this.#view || this.#parent.isDestroyed()) return;
      const pbounds = this.#parent.getBounds();
      this.#view.setBounds({
        x: 0,
        y: 0,
        width: pbounds.width,
        height: pbounds.height,
      });
    }, 0);
  }

  #close() {
    // Guard against double-execution
    if (this.#isClosing) return;
    this.#isClosing = true;

    // Cleanup resize listener
    if (this.#resizeHandler) {
      this.#parent.removeListener("resize", this.#resizeHandler);
      this.#boundsSource?.removeListener("bounds-changed", this.#resizeHandler);
      this.#boundsSource = null;
      this.#resizeHandler = null;
    }
    if (this.#parentClosedHandler) {
      this.#parent.removeListener("closed", this.#parentClosedHandler);
      this.#parentClosedHandler = null;
    }
    clearTimeout(this.#resizeTimer);
    this.#resizeTimer = null;

    // Cleanup IPC listeners - remove only this instance's handlers
    if (this.#sourceHandler) {
      ipcMain.removeListener("selected-source", this.#sourceHandler);
      this.#sourceHandler = null;
    }
    if (this.#closeHandler) {
      ipcMain.removeListener("close-view", this.#closeHandler);
      this.#closeHandler = null;
    }

    // Cleanup view. Electron does not destroy a child view's webContents when
    // the parent closes, so only the detach depends on the parent being alive.
    if (this.#view) {
      const { webContents } = this.#view;
      if (!this.#parent.isDestroyed()) {
        this.#parent.contentView.removeChildView(this.#view);
      }
      if (!webContents.isDestroyed()) webContents.destroy();
      this.#view = null;
    }

    // Execute callback with stored source (prioritizes user selection over
    // cancellation). Last, so a throwing callback cannot skip the teardown.
    const callback = this.#callback;
    this.#callback = null;
    const source = this.#selectedSource;
    this.#selectedSource = null;
    try {
      callback?.(source);
    } catch (err) {
      console.warn("[StreamSelector] Selection callback failed", { error: err.message });
    }

    // Reset closing flag to allow reopening
    this.#isClosing = false;
  }
}

module.exports = { StreamSelector };
