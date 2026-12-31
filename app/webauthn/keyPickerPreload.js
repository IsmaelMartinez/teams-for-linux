// app/webauthn/keyPickerPreload.js
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  chooseKey: (index) => ipcRenderer.send("webauthn:key-chosen", index),
  cancel: () => ipcRenderer.send("webauthn:key-chosen", null),
});
