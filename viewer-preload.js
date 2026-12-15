const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('viewerAPI', {
  onOpenTab: (callback) => ipcRenderer.on('viewer:open-tab', (_e, data) => callback(data)),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  pickCloudStyle: (payload) => ipcRenderer.invoke('viewer:pickCloudStyle', payload)
});
