const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deskAPI', {
  getState: () => ipcRenderer.invoke('state:get'),
  saveState: (nextState) => ipcRenderer.invoke('state:save', nextState),
  listChromeProfiles: () => ipcRenderer.invoke('chrome:listProfiles'),
  importCookiesJson: (payload) => ipcRenderer.invoke('session:importCookiesJson', payload),
  callAppsScript: (payload) => ipcRenderer.invoke('cloud:callAppsScript', payload),
  exportBackup: (currentState) => ipcRenderer.invoke('backup:export', currentState),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  saveChatGptImage: (payload) => ipcRenderer.invoke('chatgpt:saveImage', payload),
  fetchBridgeRefImages: (payload) => ipcRenderer.invoke('bridge:fetchRefImages', payload),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  openInViewer: (payload) => ipcRenderer.invoke('viewer:openUrl', payload),
  setKeepAwake: (enabled) => ipcRenderer.invoke('power:setKeepAwake', enabled),
  notifySystem: (payload) => ipcRenderer.invoke('system:notify', payload),
  clearWebCache: (partitions) => ipcRenderer.invoke('system:clearWebCache', partitions),
  vkStatus: (payload) => ipcRenderer.invoke('videokit:status', payload),
  vkStartServer: (payload) => ipcRenderer.invoke('videokit:startServer', payload),
  vkStopServer: (payload) => ipcRenderer.invoke('videokit:stopServer', payload),
  vkFetchPresets: (payload) => ipcRenderer.invoke('videokit:fetchPresets', payload),
  vkRenderTask: (payload) => ipcRenderer.invoke('videokit:renderTask', payload),
  vkSyncWatchFolders: (payload) => ipcRenderer.invoke('videokit:syncWatchFolders', payload),
  vkScanWatchNow: (payload) => ipcRenderer.invoke('videokit:scanWatchNow', payload),
  vkGetLogs: () => ipcRenderer.invoke('videokit:getLogs'),
  vkClearLogs: () => ipcRenderer.invoke('videokit:clearLogs'),
  vkLaunchChrome: (payload) => ipcRenderer.invoke('videokit:launchChrome', payload),
  vkStopChrome: () => ipcRenderer.invoke('videokit:stopChrome'),
  vkChromeStatus: (payload) => ipcRenderer.invoke('videokit:chromeStatus', payload),
  vkOpenChromeProfileDir: (payload) => ipcRenderer.invoke('videokit:openChromeProfileDir', payload),
  flowLaunchChrome: (payload) => ipcRenderer.invoke('flow:launchChrome', payload),
  chatgptLaunchChrome: (payload) => ipcRenderer.invoke('chatgpt:launchChrome', payload),
  flowCheckProfiles: (payload) => ipcRenderer.invoke('flow:checkProfiles', payload),
  // ===== 🎬 预设与压制中心 (Studio v0.15.13) =====
  studioLoadPresets: () => ipcRenderer.invoke('studio:loadPresets'),
  studioSavePresets: (presets) => ipcRenderer.invoke('studio:savePresets', presets),
  studioSelectJsonFile: () => ipcRenderer.invoke('studio:selectJsonFile'),
  studioExportPresetFile: (payload) => ipcRenderer.invoke('studio:exportPresetFile', payload),
  studioResolveMedia: (payload) => ipcRenderer.invoke('studio:resolveMedia', payload),
  studioPreviewFrame: (payload) => ipcRenderer.invoke('studio:previewFrame', payload),
  studioEnqueueJob: (payload) => ipcRenderer.invoke('studio:enqueueJob', payload),
  studioGetQueue: () => ipcRenderer.invoke('studio:getQueue'),
  studioClearQueue: () => ipcRenderer.invoke('studio:clearQueue'),
  studioGetBgmLedger: () => ipcRenderer.invoke('studio:getBgmLedger'),
  studioClearBgmLedger: () => ipcRenderer.invoke('studio:clearBgmLedger'),
  studioPollDropbox: (payload) => ipcRenderer.invoke('studio:pollDropbox', payload),
  studioScanPresetDir: (payload) => ipcRenderer.invoke('studio:scanPresetDir', payload),
  studioRenamePresetFile: (payload) => ipcRenderer.invoke('studio:renamePresetFile', payload),
  studioOpenFolder: (payload) => ipcRenderer.invoke('studio:openFolder', payload),
  appSetBadgeCount: (count) => ipcRenderer.invoke('app:setBadgeCount', count),
  shellOpenPath: (filePath) => ipcRenderer.invoke('shell:openPath', filePath),
  shellShowItemInFolder: (filePath) => ipcRenderer.invoke('shell:showItemInFolder', filePath),
  shellOpenExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  studioPickMediaFile: () => ipcRenderer.invoke('studio:pickMediaFile'),
  localControlGetConfig: () => ipcRenderer.invoke('localControl:getConfig'),
  localControlUpdateConfig: (payload) => ipcRenderer.invoke('localControl:updateConfig', payload),
  onLocalControlExec: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('localControl:exec', handler);
    return () => ipcRenderer.removeListener('localControl:exec', handler);
  },
  sendLocalControlResult: (payload) => ipcRenderer.send('localControl:result', payload),
  sendLocalControlJobProgress: (payload) => ipcRenderer.send('localControl:jobProgress', payload),
  localControlGetAudit: () => ipcRenderer.invoke('localControl:getAudit'),
  localControlClearAudit: () => ipcRenderer.invoke('localControl:clearAudit'),
  onLocalControlStatusChanged: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('localControl:statusChanged', handler);
    return () => ipcRenderer.removeListener('localControl:statusChanged', handler);
  },

  onStudioQueueUpdate: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('studio:queueUpdate', handler);
    return () => ipcRenderer.removeListener('studio:queueUpdate', handler);
  },
  onFocusAccount: (cb) => {
    const handler = (_e, accountId) => cb(accountId);
    ipcRenderer.on('system:focusAccount', handler);
    return () => ipcRenderer.removeListener('system:focusAccount', handler);
  },
  updaterGetConfig: () => ipcRenderer.invoke('updater:getConfig'),
  updaterSaveConfig: (payload) => ipcRenderer.invoke('updater:saveConfig', payload),
  updaterCheck: (payload) => ipcRenderer.invoke('updater:check', payload),
  updaterDownloadAndOpen: (payload) => ipcRenderer.invoke('updater:downloadAndOpen', payload),
  updaterRevealFile: (filePath) => ipcRenderer.invoke('updater:revealFile', filePath),
  extensionsGetList: () => ipcRenderer.invoke('extensions:getList'),
  extensionsPickAndAdd: (payload) => ipcRenderer.invoke('extensions:pickAndAdd', payload),
  extensionsUpdateItem: (payload) => ipcRenderer.invoke('extensions:updateItem', payload),
  extensionsRemove: (id) => ipcRenderer.invoke('extensions:remove', id),
  batchGetConfig: () => ipcRenderer.invoke('batch:getConfig'),
  batchSaveConfig: (payload) => ipcRenderer.invoke('batch:saveConfig', payload),
  batchFetchCloudSheet: (payload) => ipcRenderer.invoke('batch:fetchCloudSheet', payload),
  batchUpdateCloudStatus: (payload) => ipcRenderer.invoke('batch:updateCloudStatus', payload),
  batchReadLocalRefImage: (filePath) => ipcRenderer.invoke('batch:readLocalRefImage', filePath),
  onUpdaterDownloadProgress: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('updater:downloadProgress', handler);
    return () => ipcRenderer.removeListener('updater:downloadProgress', handler);
  },

  onVkLog: (cb) => {
    const handler = (_event, entry) => cb(entry);
    ipcRenderer.on('videokit:log', handler);
    return () => ipcRenderer.removeListener('videokit:log', handler);
  }
});
