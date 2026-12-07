/** Narrow, explicit bridge between the UI and the desktop shell. */
"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("smartstudyDesktop", {
  version: process.env.npm_package_version || "",
  status: () => ipcRenderer.invoke("ss:status"),
  saveApiKey: (key) => ipcRenderer.invoke("ss:save-key", key),
  testApiKey: () => ipcRenderer.invoke("ss:test-key"),
  clearApiKey: () => ipcRenderer.invoke("ss:clear-key"),
  openApiKeySetup: () => ipcRenderer.invoke("ss:open-key-setup"),
  finishSetup: () => ipcRenderer.invoke("ss:finish-setup"),
  openDataFolder: () => ipcRenderer.invoke("ss:open-data-folder"),
  openLogsFolder: () => ipcRenderer.invoke("ss:open-logs"),
  openExternal: (url) => ipcRenderer.invoke("ss:open-external", url),
});
