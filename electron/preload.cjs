'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/* Desktop — Preload IPC bridge
   Exposes minimal offline save and allowlisted external link methods to the renderer. */
contextBridge.exposeInMainWorld('aeDesktop', {
  readSave: () => ipcRenderer.invoke('ae:read-save'),
  writeSave: (payload) => ipcRenderer.invoke('ae:write-save', payload),
  clearSave: () => ipcRenderer.invoke('ae:clear-save'),
  openExternal: (url) => ipcRenderer.invoke('ae:open-external', url),
});
