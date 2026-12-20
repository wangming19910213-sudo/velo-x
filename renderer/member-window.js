const mwTitle = document.getElementById('mwTitle');
const mwGroupBadge = document.getElementById('mwGroupBadge');
const mwBackBtn = document.getElementById('mwBackBtn');
const mwForwardBtn = document.getElementById('mwForwardBtn');
const mwReloadBtn = document.getElementById('mwReloadBtn');
const mwPinTopBtn = document.getElementById('mwPinTopBtn');
const mwDriveBtn = document.getElementById('mwDriveBtn');
const mwSheetBtn = document.getElementById('mwSheetBtn');
const mwOpenChromeBtn = document.getElementById('mwOpenChromeBtn');
const mwStage = document.getElementById('mwStage');

let currentMeta = null;
let wvEl = null;

function initMemberWindow(meta) {
  if (!meta || !meta.url) return;
  currentMeta = meta;
  const displayName = meta.name || meta.id || 'Muse 组员';
  mwTitle.textContent = `👤 ${displayName}`;
  if (meta.groupName) {
    mwGroupBadge.textContent = meta.groupName;
    mwGroupBadge.style.display = '';
  } else {
    mwGroupBadge.style.display = 'none';
  }
  document.title = `👤 ${displayName}${meta.groupName ? ` (${meta.groupName})` : ''} - Velo X 独立窗口`;

  if (!wvEl) {
    wvEl = document.createElement('webview');
    wvEl.setAttribute('src', meta.url);
    wvEl.setAttribute('partition', meta.partition || 'persist:muse_viewer_shared');
    wvEl.setAttribute('allowpopups', 'true');
    wvEl.setAttribute('webpreferences', 'backgroundThrottling=no');
    mwStage.innerHTML = '';
    mwStage.appendChild(wvEl);
  } else if (wvEl.getAttribute('partition') !== meta.partition) {
    wvEl.setAttribute('partition', meta.partition || 'persist:muse_viewer_shared');
    wvEl.setAttribute('src', meta.url);
  }
}

mwBackBtn.addEventListener('click', () => {
  if (wvEl && wvEl.canGoBack()) wvEl.goBack();
});

mwForwardBtn.addEventListener('click', () => {
  if (wvEl && wvEl.canGoForward()) wvEl.goForward();
});

mwReloadBtn.addEventListener('click', () => {
  if (wvEl) wvEl.reload();
});

mwPinTopBtn.addEventListener('click', async () => {
  if (!currentMeta?.id || !window.viewerAPI?.toggleMemberWindowAlwaysOnTop) return;
  const res = await window.viewerAPI.toggleMemberWindowAlwaysOnTop({ id: currentMeta.id });
  if (res && res.ok) {
    const pinned = Boolean(res.alwaysOnTop);
    mwPinTopBtn.classList.toggle('active-pin', pinned);
    mwPinTopBtn.textContent = pinned ? '📌 已置顶' : '📌 窗口置顶';
  }
});

mwDriveBtn.addEventListener('click', () => {
  if (!currentMeta || !window.viewerAPI?.openInViewer) return;
  window.viewerAPI.openInViewer({
    url: currentMeta.driveUrl || 'https://drive.google.com/drive/my-drive',
    partition: currentMeta.googlePartition || currentMeta.partition,
    title: `📂 ${currentMeta.name} · Google Drive`
  });
});

mwSheetBtn.addEventListener('click', () => {
  if (!currentMeta || !window.viewerAPI?.openInViewer) return;
  window.viewerAPI.openInViewer({
    url: currentMeta.sheetUrl || 'https://docs.google.com/spreadsheets/',
    partition: currentMeta.googlePartition || currentMeta.partition,
    title: `📊 ${currentMeta.name} · Google Sheets`
  });
});

mwOpenChromeBtn.addEventListener('click', () => {
  const curUrl = (wvEl && typeof wvEl.getURL === 'function' && wvEl.getURL()) || currentMeta?.url || '';
  if (curUrl && window.viewerAPI?.openExternal) {
    window.viewerAPI.openExternal(curUrl);
  }
});

if (window.viewerAPI?.onInitMemberWindow) {
  window.viewerAPI.onInitMemberWindow((data) => {
    initMemberWindow(data);
  });
}
