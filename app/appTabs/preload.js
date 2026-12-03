const { contextBridge, ipcRenderer } = require("electron");

// Bridge for the app tab bar (tabbar.html). The bar renders our own HTML and
// never touches Teams or the app tabs' pages, so it runs with contextIsolation
// and the sandbox on and reaches main only through these allowlisted channels.
contextBridge.exposeInMainWorld("appTabsApi", {
  select: (id) => ipcRenderer.send("app-tabs-select", id),
  close: (id) => ipcRenderer.send("app-tabs-close", id),
  // Main pushes { activeId, tabs: [{ id, title, favicon, closable }] }.
  onState: (callback) =>
    ipcRenderer.on("app-tabs-state", (_event, state) => callback(state)),
});
