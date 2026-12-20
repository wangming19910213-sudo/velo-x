const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('deskAPI', {
  getState: () => ipcRenderer.invoke('state:get'),
  saveState: (nextState) => ipcRenderer.invoke('state:save', nextState),
  listChromeProfiles: () => ipcRenderer.invoke('chrome:listProfiles'),
  importCookiesJson: (payload) => ipcRenderer.invoke('session:importCookiesJson', payload),
  callAppsScript: (payload) => ipcRenderer.invoke('cloud:callAppsScript', payload),
  exportBackup: (currentState) => ipcRenderer.invoke('backup:export', currentState),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  pickFolder: () => ipcRenderer.invoke('dialog:selectFolder').then((r) => (r && r.ok && r.dirPath ? r.dirPath : '')),
  revealFile: (filePath) => ipcRenderer.invoke('shell:showItemInFolder', filePath),
  saveChatGptImage: (payload) => ipcRenderer.invoke('chatgpt:saveImage', payload),
  fetchBridgeRefImages: (payload) => ipcRenderer.invoke('bridge:fetchRefImages', payload),
  fetchBridgeImageDataUrl: (payload) => ipcRenderer.invoke('bridge:fetchImageDataUrl', payload),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  openInViewer: (payload) => ipcRenderer.invoke('viewer:openUrl', payload),
  openSubtitleCloudBrowser: (payload) => ipcRenderer.invoke('viewer:openSubtitleCloud', payload),
  museOpenMemberWindow: (payload) => ipcRenderer.invoke('muse:openMemberWindow', payload),
  museCloseMemberWindow: (payload) => ipcRenderer.invoke('muse:closeMemberWindow', payload),
  museListPopoutWindows: () => ipcRenderer.invoke('muse:listPopoutWindows'),
  onMusePopoutChanged: (cb) => ipcRenderer.on('muse:popoutChanged', (_e, data) => cb && cb(data)),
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
  studioGetSettings: () => ipcRenderer.invoke('studio:getSettings'),
  studioSaveSettings: (payload) => ipcRenderer.invoke('studio:saveSettings', payload),
  studioSetConcurrency: (payload) => ipcRenderer.invoke('studio:setConcurrency', payload),
  studioRetryJob: (payload) => ipcRenderer.invoke('studio:retryJob', payload),
  studioResumeInterrupted: () => ipcRenderer.invoke('studio:resumeInterrupted'),
  cloudPreviewSingleFrame: (payload) => ipcRenderer.invoke('cloud:previewSingleFrame', payload),
  cloudPreviewAlignedSegments: (payload) => ipcRenderer.invoke('cloud:previewAlignedSegments', payload),
  cloudPreAlignAndCrossMatchRows: (payload) => ipcRenderer.invoke('cloud:preAlignAndCrossMatchRows', payload),
  cloudDetectLocalWhisper: () => ipcRenderer.invoke('cloud:detectLocalWhisper'),
  cacheGetStats: () => ipcRenderer.invoke('cache:getStats'),
  cacheClean: (payload) => ipcRenderer.invoke('cache:clean', payload),
  configBackupExportAll: () => ipcRenderer.invoke('configBackup:exportAll'),
  configBackupImportAll: () => ipcRenderer.invoke('configBackup:importAll'),
  studioGetBgmLedger: () => ipcRenderer.invoke('studio:getBgmLedger'),
  studioClearBgmLedger: () => ipcRenderer.invoke('studio:clearBgmLedger'),
  studioPollDropbox: (payload) => ipcRenderer.invoke('studio:pollDropbox', payload),
  studioScanPresetDir: (payload) => ipcRenderer.invoke('studio:scanPresetDir', payload),
  studioRenamePresetFile: (payload) => ipcRenderer.invoke('studio:renamePresetFile', payload),
  studioOpenFolder: (payload) => ipcRenderer.invoke('studio:openFolder', payload),
  // ===== ☁️ 智能压制工作台（云端样式库 + 按日期目录 + 纯文案字幕 v0.16.31） =====
  cloudFetchCatalog: (payload) => ipcRenderer.invoke('cloud:fetchCatalog', payload),
  cloudResolveItem: (payload) => ipcRenderer.invoke('cloud:resolveItem', payload),
  cloudResolvePlan: (payload) => ipcRenderer.invoke('cloud:resolvePlan', payload),
  cloudLoadWorkbenchState: () => ipcRenderer.invoke('cloud:loadWorkbenchState'),
  cloudSaveWorkbenchState: (payload) => ipcRenderer.invoke('cloud:saveWorkbenchState', payload),
  cloudScanDateFolders: (payload) => ipcRenderer.invoke('cloud:scanDateFolders', payload),
  cloudPreviewTextSubtitles: (payload) => ipcRenderer.invoke('cloud:previewTextSubtitles', payload),
  cloudEnqueueSmartJob: (payload) => ipcRenderer.invoke('cloud:enqueueSmartJob', payload),
  cloudPickWatermarkImage: () => ipcRenderer.invoke('cloud:pickWatermarkImage'),
  cloudPickAnyFile: (payload) => ipcRenderer.invoke('cloud:pickAnyFile', payload),
  cloudPickMultipleFiles: (payload) => ipcRenderer.invoke('cloud:pickMultipleFiles', payload),
  cloudPreflightCheckRows: (payload) => ipcRenderer.invoke('cloud:preflightCheckRows', payload),
  cloudListFolderFiles: (payload) => ipcRenderer.invoke('cloud:listFolderFiles', payload),
  cloudCreatePressTemplate: () => ipcRenderer.invoke('cloud:createPressTemplate'),
  cloudImportPressTable: (payload) => ipcRenderer.invoke('cloud:importPressTable', payload),
  getPathForFile: (file) => {
    try {
      if (webUtils && typeof webUtils.getPathForFile === 'function' && file) {
        const p = webUtils.getPathForFile(file);
        if (p) return p;
      }
    } catch (_) {}
    return (file && file.path) ? String(file.path) : '';
  },
  onCloudStylePicked: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('cloud:stylePicked', handler);
    return () => ipcRenderer.removeListener('cloud:stylePicked', handler);
  },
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
  batchPickExcelFile: () => ipcRenderer.invoke('batch:pickExcelFile'),
  batchCreateExcelTemplate: () => ipcRenderer.invoke('batch:createExcelTemplate'),
  batchPickServiceAccountKey: () => ipcRenderer.invoke('batch:pickServiceAccountKey'),
  batchClearServiceAccountKey: () => ipcRenderer.invoke('batch:clearServiceAccountKey'),
  batchResolveRefImages: (payload) => ipcRenderer.invoke('batch:resolveRefImages', payload),
  webEditorsGetList: () => ipcRenderer.invoke('webEditors:getList'),
  webEditorsSaveList: (list) => ipcRenderer.invoke('webEditors:saveList', list),
  vaultGetState: () => ipcRenderer.invoke('vault:getState'),
  vaultUnlock: (payload) => ipcRenderer.invoke('vault:unlock', payload),
  vaultSetMasterPassword: (payload) => ipcRenderer.invoke('vault:setMasterPassword', payload),
  vaultRemoveMasterPassword: (payload) => ipcRenderer.invoke('vault:removeMasterPassword', payload),
  vaultResetWithRecovery: (payload) => ipcRenderer.invoke('vault:resetWithRecovery', payload),
  vaultSaveCred: (payload) => ipcRenderer.invoke('vault:saveCred', payload),
  vaultDeleteCreds: (payload) => ipcRenderer.invoke('vault:deleteCreds', payload),
  vaultGetTotp: (payload) => ipcRenderer.invoke('vault:getTotp', payload),
  vaultGetCredForLogin: (payload) => ipcRenderer.invoke('vault:getCredForLogin', payload),
  vaultParseAccountText: (payload) => ipcRenderer.invoke('vault:parseAccountText', payload),
  vaultParseKeePassFile: (payload) => ipcRenderer.invoke('vault:parseKeePassFile', payload),
  vaultExportKeePassFile: (payload) => ipcRenderer.invoke('vault:exportKeePassFile', payload),
  vaultLoginWithRealChrome: (payload) => ipcRenderer.invoke('vault:loginWithRealChrome', payload),
  vaultStopRealChromeLogin: () => ipcRenderer.invoke('vault:stopRealChromeLogin'),
  vaultCheckSlotHealth: (payload) => ipcRenderer.invoke('vault:checkSlotHealth', payload),
  vaultPurgePartitions: (payload) => ipcRenderer.invoke('vault:purgePartitions', payload),
  elevenlabsGetCatalog: (payload) => ipcRenderer.invoke('elevenlabs:getCatalog', payload),
  elevenlabsListModels: (payload) => ipcRenderer.invoke('elevenlabs:listModels', payload),
  elevenlabsCheckQuota: (payload) => ipcRenderer.invoke('elevenlabs:checkQuota', payload),
  elevenlabsGenerate: (payload) => ipcRenderer.invoke('elevenlabs:generate', payload),
  elevenlabsImportVoiceTable: (payload) => ipcRenderer.invoke('elevenlabs:importVoiceTable', payload),
  elevenlabsWriteBackVoiceResult: (payload) => ipcRenderer.invoke('elevenlabs:writeBackVoiceResult', payload),
  elevenlabsDownloadSingle: (payload) => ipcRenderer.invoke('elevenlabs:downloadSingle', payload),
  elevenlabsExportBatchCopy: (payload) => ipcRenderer.invoke('elevenlabs:exportBatchCopy', payload),
  elevenlabsFetchPreviewAudio: (payload) => ipcRenderer.invoke('elevenlabs:fetchPreviewAudio', payload),
  googleCloudCheckStatus: (payload) => ipcRenderer.invoke('googleCloud:checkStatus', payload),
  googleCloudOpenLoginWindow: (payload) => ipcRenderer.invoke('googleCloud:openLoginWindow', payload),
  googleCloudSyncToMember: (payload) => ipcRenderer.invoke('googleCloud:syncToMember', payload),
  onGoogleCloudLoginWindowClosed: (cb) => ipcRenderer.on('googleCloud:loginWindowClosed', (_e, data) => cb && cb(data)),
    elevenlabsOpenLoginWindow: (payload) => ipcRenderer.invoke('elevenlabs:openLoginWindow', payload),
  onElevenlabsLoginWindowClosed: (cb) => ipcRenderer.on('elevenlabs:loginWindowClosed', (_e, data) => cb && cb(data)),
  studioPickCustomElements: () => ipcRenderer.invoke('studio:pickCustomElements'),
  museDownloadMediaUrl: (payload) => ipcRenderer.invoke('muse:downloadMediaUrl', payload),
  studioDetectGpu: () => ipcRenderer.invoke('studio:detectGpu'),
  feedbackSubmit: (payload) => ipcRenderer.invoke('feedback:submit', payload),
  onVaultLoginProgress: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('vault:loginProgress', handler);
    return () => ipcRenderer.removeListener('vault:loginProgress', handler);
  },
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
