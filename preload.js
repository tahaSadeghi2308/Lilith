'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getTools: () => ipcRenderer.invoke('get-tools'),
  getMode: () => ipcRenderer.invoke('get-mode'),
  runBatch: (action, packages) => ipcRenderer.invoke('run-batch', { action, packages }),
  closeWindow: () => ipcRenderer.invoke('close-window'),
  onLog: (cb) => ipcRenderer.on('log', (_e, text) => cb(text)),
  onProgress: (cb) => ipcRenderer.on('progress', (_e, data) => cb(data)),
  onDone: (cb) => ipcRenderer.on('done', (_e, data) => cb(data)),
});
