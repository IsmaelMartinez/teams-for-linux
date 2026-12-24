const { ipcMain, BrowserWindow, desktopCapturer, screen } = require("electron");
const path = require("node:path");

class ScreenSharingService {
  #picker = null;
  #selectedScreenShareSource = null;
  #isSharing = false;
  #previewWindow = null;
  // The renderer whose share the preview shows: the latest one to start.
  #previewedSender = null;
  #isSharingElsewhere = () => false;

  initialize() {
    // Get available desktop capturer sources (screens/windows) for sharing
    ipcMain.handle("desktop-capturer-get-sources", this.#handleGetDesktopCapturerSources.bind(this));
    // Get connected displays (id, label, internal, bounds, scaleFactor) for the share picker
    ipcMain.handle("get-screen-sharing-displays", this.#handleGetDisplays.bind(this));
    // Select desktop media source for screen sharing
    ipcMain.handle("choose-desktop-media", this.#handleChooseDesktopMedia.bind(this));
    // Cancel desktop media selection dialog
    ipcMain.on("cancel-desktop-media", this.#handleCancelDesktopMedia.bind(this));
    // Notify when screen sharing session starts
    ipcMain.on("screen-sharing-started", this.#handleScreenSharingStarted.bind(this));
    // Notify when screen sharing session stops
    ipcMain.on("screen-sharing-stopped", this.#handleScreenSharingStopped.bind(this));
    // Get current screen sharing status
    ipcMain.handle("get-screen-sharing-status", this.#handleGetScreenSharingStatus.bind(this));
    // Resize screen sharing preview window
    ipcMain.on("resize-preview-window", this.#handleResizePreviewWindow.bind(this));
    // Stop screen sharing from thumbnail preview
    ipcMain.on("stop-screen-sharing-from-thumbnail", this.#handleStopScreenSharingFromThumbnail.bind(this));
  }

  setSelectedSource(source) {
    this.#selectedScreenShareSource = source;
  }

  getSelectedSource() {
    return this.#selectedScreenShareSource;
  }

  setPreviewWindow(window) {
    this.#previewWindow = window;
  }

  getPreviewWindow() {
    return this.#previewWindow;
  }

  isScreenSharingActive() {
    return this.#isSharing;
  }

  /** @param {(sender: object) => boolean} check - Is another window sharing too? */
  setSharingElsewhereCheck(check) {
    this.#isSharingElsewhere = check;
  }

  /** The sharing ended without its page reporting it. */
  endSharing() {
    this.#handleScreenSharingStopped();
  }

  closePreviewWindow() {
    if (this.#previewWindow && !this.#previewWindow.isDestroyed()) {
      this.#previewWindow.close();
    }
  }

  /**
   * Get desktop capturer sources with thumbnails converted to data URLs.
   * Uses static thumbnails instead of live video streams to prevent SIGILL crashes.
   * @author bluvulture (PR #2089)
   */
  async #handleGetDesktopCapturerSources(_event, opts) {
    try {
      const sources = await desktopCapturer.getSources(opts);

      // Convert NativeImage thumbnails to data URLs for IPC serialization
      return sources.map(source => {
        let thumbnailDataUrl = null;
        let appIconDataUrl = null;

        try {
          if (source.thumbnail && !source.thumbnail.isEmpty()) {
            thumbnailDataUrl = source.thumbnail.toDataURL();
          }
        } catch (err) {
          console.error(`[SCREEN_SHARE] Error converting thumbnail for ${source.id}:`, err);
        }

        try {
          if (source.appIcon && !source.appIcon.isEmpty()) {
            appIconDataUrl = source.appIcon.toDataURL();
          }
        } catch (err) {
          console.error(`[SCREEN_SHARE] Error converting appIcon for ${source.id}:`, err);
        }

        return {
          id: source.id,
          name: source.name,
          display_id: source.display_id,
          thumbnailDataUrl,
          appIconDataUrl
        };
      });
    } catch (error) {
      console.error("[SCREEN_SHARE] Failed to get desktop capturer sources:", error.message);
      return [];
    }
  }

  #handleGetDisplays() {
    return screen.getAllDisplays().map((d) => ({
      id: d.id,
      label: d.label,
      internal: d.internal,
      bounds: d.bounds,
      scaleFactor: d.scaleFactor,
      displayFrequency: d.displayFrequency,
    }));
  }

  async #handleChooseDesktopMedia(_event, sourceTypes) {
    try {
      const sources = await desktopCapturer.getSources({ types: sourceTypes });
      if (!sources || sources.length === 0) {
        console.warn("[SCREEN_SHARE] No screen sources available");
        return null;
      }
      const chosen = await this.#showScreenPicker(sources);
      return chosen ? chosen.id : null;
    } catch (error) {
      console.error("[SCREEN_SHARE] Failed to get desktop media sources:", error.message);
      return null;
    }
  }

  #handleCancelDesktopMedia() {
    if (this.#picker) {
      this.#picker.close();
    }
  }

  #handleScreenSharingStarted(event, sourceId) {
    this.#previewedSender = event?.sender ?? null;
    // Track "sharing is active" independent of source ID format. The Wayland
    // path (#2534) sends null because the OS portal handled the picker and no
    // desktopCapturer source ID was produced, so the prior null-guard left
    // #selectedScreenShareSource stale and `getScreenSharingStatus()` lied.
    this.#isSharing = true;

    // Only update the source ID if we received a valid format (screen:x:y or
    // window:x:y). Ignore UUID format (MediaStream.id) - keep existing value.
    if (sourceId) {
      const isValidFormat = sourceId.startsWith('screen:') || sourceId.startsWith('window:');
      if (isValidFormat) {
        this.#selectedScreenShareSource = sourceId;
      }
    }
  }

  #handleScreenSharingStopped(event) {
    if (event?.sender && this.#isSharingElsewhere(event.sender)) {
      // The other window's share goes on, and so does the preview if it shows that one.
      if (event.sender === this.#previewedSender) this.closePreviewWindow();
      return;
    }
    this.#isSharing = false;
    this.#selectedScreenShareSource = null;
    this.closePreviewWindow();
  }

  #handleGetScreenSharingStatus() {
    return this.#isSharing;
  }

  #handleResizePreviewWindow(_event, { width, height }) {
    if (this.#previewWindow && !this.#previewWindow.isDestroyed()) {
      const [minWidth, minHeight] = this.#previewWindow.getMinimumSize();
      const newWidth = Math.max(minWidth, Math.min(width, 480));
      const newHeight = Math.max(minHeight, Math.min(height, 360));
      this.#previewWindow.setSize(newWidth, newHeight);
      this.#previewWindow.center();
    }
  }

  #handleStopScreenSharingFromThumbnail() {
    this.#isSharing = false;
    this.#selectedScreenShareSource = null;
    if (this.#previewWindow && !this.#previewWindow.isDestroyed()) {
      this.#previewWindow.webContents.send("screen-sharing-status-changed");
    }
  }

  #showScreenPicker(sources) {
    if (this.#picker) {
      this.#picker.focus();
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      this.#picker = new BrowserWindow({
        width: 800,
        height: 600,
        webPreferences: {
          preload: path.join(__dirname, "..", "screenPicker", "preload.js"),
        },
      });

      this.#picker.loadFile(path.join(__dirname, "..", "screenPicker", "index.html"));

      this.#picker.webContents.on("did-finish-load", () => {
        this.#picker.webContents.send("sources-list", sources);
      });

      const onSourceSelected = (_event, source) => {
        resolve(source);
        if (this.#picker) {
          this.#picker.close();
        }
      };

      // Receive selected screen sharing source from native picker window
      ipcMain.once("source-selected", onSourceSelected);

      this.#picker.on("closed", () => {
        ipcMain.removeListener("source-selected", onSourceSelected);
        this.#picker = null;
        resolve(null);
      });
    });
  }
}

module.exports = ScreenSharingService;
