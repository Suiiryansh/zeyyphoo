'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zeyyphoo', {
  isElectron: true,
  dispatch: (action, payload = {}) => ipcRenderer.invoke('zeyyphoo:dispatch', action, payload),
  pickFile: (options = {}) => ipcRenderer.invoke('zeyyphoo:pickFile', options),
  getMediaInfo: () => ipcRenderer.invoke('zeyyphoo:mediaInfo'),
  onEvent: (cb) => {
    const handler = (_evt, payload) => cb(payload);
    ipcRenderer.on('zeyyphoo:event', handler);
    return () => ipcRenderer.removeListener('zeyyphoo:event', handler);
  },
  windowAction: (action) => ipcRenderer.invoke('zeyyphoo:windowAction', action),
});
