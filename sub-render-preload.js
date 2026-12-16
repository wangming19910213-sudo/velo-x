const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('subRenderAPI', {
  onStartJob: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('subrender:startJob', handler);
    return () => ipcRenderer.removeListener('subrender:startJob', handler);
  },
  fetchImageDataUrl: (url) => ipcRenderer.invoke('subrender:fetchImageDataUrl', { url }),
  fetchAssetDataUrl: (payload) => ipcRenderer.invoke('subrender:fetchAssetDataUrl', payload),
  pushFrame: (jobId, frameData) => ipcRenderer.invoke('subrender:pushFrame', { jobId, frameData }),
  finishJob: (jobId, meta) => ipcRenderer.invoke('subrender:finishJob', { jobId, ...(meta || {}) }),
  failJob: (jobId, error) => ipcRenderer.invoke('subrender:failJob', { jobId, error: String(error || 'unknown') })
});
