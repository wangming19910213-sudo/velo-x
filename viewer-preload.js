const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('viewerAPI', {
  onOpenTab: (callback) => ipcRenderer.on('viewer:open-tab', (_e, data) => callback(data)),
  onInitMemberWindow: (callback) => ipcRenderer.on('muse:init-member-window', (_e, data) => callback(data)),
  openInViewer: (payload) => ipcRenderer.invoke('viewer:openUrl', payload),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  pickCloudStyle: (payload) => ipcRenderer.invoke('viewer:pickCloudStyle', payload),
  toggleMemberWindowAlwaysOnTop: (payload) => ipcRenderer.invoke('muse:togglePopoutAlwaysOnTop', payload)
});
