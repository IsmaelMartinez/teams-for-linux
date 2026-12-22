const { Menu } = require("electron");

/**
 * The secondary window's own menu (ADR-032). The application menu acts on the
 * main window, so its Ctrl+R pressed here would reload the wrong one.
 */
function attachSecondaryWindowMenu(window, secondaryWindow, config) {
  // macOS has one menu for the whole app.
  if (process.platform === "darwin") return;
  window.setMenu(
    Menu.buildFromTemplate([
      {
        label: "Window",
        submenu: [
          { label: "Refresh", accelerator: "ctrl+R", click: () => secondaryWindow.reload() },
          { type: "separator" },
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { role: "togglefullscreen" },
          { type: "separator" },
          { label: "Close", accelerator: "ctrl+W", click: () => window.close() },
        ],
      },
    ])
  );
  if (config.window.menubar === "hidden") window.setMenuBarVisibility(false);
}

module.exports = attachSecondaryWindowMenu;
