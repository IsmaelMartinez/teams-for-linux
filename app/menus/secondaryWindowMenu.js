const { Menu } = require("electron");

/**
 * The secondary window's own menu (ADR-032). The application menu acts on the
 * main window, so its Ctrl+R pressed here would reload the wrong one.
 */
function attachSecondaryWindowMenu(window, secondaryWindow, config) {
  // Window menus are Linux and Windows only. macOS keeps Electron's default
  // menu, whose Reload acts on the focused window.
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
