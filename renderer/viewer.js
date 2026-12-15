const tabBar = document.getElementById('tabBar');
const stage = document.getElementById('stage');
const backBtn = document.getElementById('backBtn');
const forwardBtn = document.getElementById('forwardBtn');
const reloadBtn = document.getElementById('reloadBtn');
const urlInput = document.getElementById('urlInput');
const openChromeBtn = document.getElementById('openChromeBtn');

const tabs = [];
let activeTabId = null;

function formatShortTitle(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes('drive.google.com')) return '☁️ Google 云端';
    if (u.hostname.includes('docs.google.com')) return '📊 Google 表格';
    return u.hostname;
  } catch (_) {
    return '新标签页';
  }
}

function getActiveTab() {
  return tabs.find((t) => t.id === activeTabId) || null;
}

function renderTabBar() {
  tabBar.innerHTML = '';
  tabs.forEach((tab) => {
    const el = document.createElement('div');
    el.className = `tab-item ${tab.id === activeTabId ? 'active' : ''}`;
    el.title = tab.url;

    const titleSpan = document.createElement('span');
    titleSpan.className = 'tab-title';
    titleSpan.textContent = tab.title || formatShortTitle(tab.url);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'tab-close';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(tab.id);
    });

    el.appendChild(titleSpan);
    el.appendChild(closeBtn);
    el.addEventListener('click', () => activateTab(tab.id));
    tabBar.appendChild(el);
  });
}

function activateTab(id) {
  activeTabId = id;
  tabs.forEach((t) => {
    t.webview.classList.toggle('active', t.id === id);
  });
  const active = getActiveTab();
  urlInput.value = active ? active.url : '';
  document.title = active ? `${active.title || '云端/表格'} - Muse 大屏工作窗` : 'Muse 云端与表格大屏工作窗';
  renderTabBar();
}

function closeTab(id) {
  const idx = tabs.findIndex((t) => t.id === id);
  if (idx < 0) return;
  const [removed] = tabs.splice(idx, 1);
  if (removed.webview && removed.webview.parentNode) {
    removed.webview.parentNode.removeChild(removed.webview);
  }
  if (tabs.length === 0) {
    window.close();
    return;
  }
  if (activeTabId === id) {
    const next = tabs[Math.max(0, idx - 1)];
    activateTab(next.id);
  } else {
    renderTabBar();
  }
}

function openTab({ url, partition, title }) {
  if (!url) return;
  const existing = tabs.find((t) => t.url === url);
  if (existing) {
    activateTab(existing.id);
    return;
  }

  const id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const wv = document.createElement('webview');
  wv.setAttribute('src', url);
  wv.setAttribute('partition', partition || 'persist:muse_viewer_shared');
  wv.setAttribute('allowpopups', 'true');

  const tabObj = {
    id,
    url,
    partition: partition || 'persist:muse_viewer_shared',
    title: title || formatShortTitle(url),
    webview: wv
  };

  wv.addEventListener('page-title-updated', (e) => {
    if (e.title) {
      tabObj.title = e.title;
      if (activeTabId === id) document.title = `${e.title} - Muse 大屏工作窗`;
      renderTabBar();
    }
  });

  wv.addEventListener('did-navigate', (e) => {
    tabObj.url = e.url;
    if (activeTabId === id) urlInput.value = e.url;
  });

  wv.addEventListener('did-navigate-in-page', (e) => {
    if (e.isMainFrame) {
      tabObj.url = e.url;
      if (activeTabId === id) urlInput.value = e.url;
    }
  });

  // 注入云端样式一键自动回填钩子（支持 reels-tl-cloud / tl-subtitle-cloud）
  const CLOUD_BRIDGE_JS = `(() => {
    if (window.__veloxCloudBridgeInstalled) return;
    window.__veloxCloudBridgeInstalled = true;
    const CODE_RE = /\\b(PLAN-[A-Z0-9]{4,12}|[SOEPMR]-\\d{1,5}|C-[A-Z0-9]{4,12})\\b/i;
    function showToast(msg) {
      let el = document.getElementById('__velox_pick_toast');
      if (!el) {
        el = document.createElement('div');
        el.id = '__velox_pick_toast';
        el.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483647;background:linear-gradient(135deg,#4f46e5,#0ea5e9);color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,0.35);transition:opacity .25s;pointer-events:none;';
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.style.opacity = '1';
      clearTimeout(el.__t);
      el.__t = setTimeout(() => { el.style.opacity = '0'; }, 2400);
    }
    function emitCode(raw, source) {
      const m = String(raw || '').match(CODE_RE);
      if (!m) return;
      const code = m[1].toUpperCase();
      console.log('__VELOX_PICK__:' + JSON.stringify({ code, source, url: location.href }));
      showToast('⚡ 已自动回填到 Velo X 智能压制工作台：' + code);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      const origWrite = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = function(text) {
        try { emitCode(text, 'clipboard'); } catch (_) {}
        return origWrite(text);
      };
    }
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button, a, [data-id], [data-code]') : null;
      if (!btn) return;
      const txt = (btn.innerText || btn.textContent || '') + ' ' + (btn.getAttribute('data-id') || '') + ' ' + (btn.getAttribute('data-code') || '');
      if (/复制|回填|选用|使用/.test(txt) || btn.classList.contains('copy-btn')) {
        emitCode(txt, 'click');
      }
    }, true);
    if (!document.getElementById('__velox_bridge_badge')) {
      const b = document.createElement('div');
      b.id = '__velox_bridge_badge';
      b.textContent = '🔗 已连接 Velo X 智能压制工作台 · 点任意「复制编号」即可自动回填';
      b.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483646;background:rgba(15,23,42,0.88);color:#e0f2fe;border:1px solid rgba(56,189,248,0.45);padding:6px 14px;border-radius:999px;font-size:12px;backdrop-filter:blur(6px);pointer-events:none;';
      document.body.appendChild(b);
    }
  })();`;

  wv.addEventListener('dom-ready', () => {
    const cur = wv.getURL() || tabObj.url || '';
    if (/workers\.dev|subtitle-cloud|reels-tl-cloud|mmreels-studio/i.test(cur)) {
      wv.executeJavaScript(CLOUD_BRIDGE_JS).catch(() => {});
    }
  });

  wv.addEventListener('console-message', (e) => {
    const msg = String(e.message || '');
    if (msg.startsWith('__VELOX_PICK__:')) {
      try {
        const data = JSON.parse(msg.slice('__VELOX_PICK__:'.length));
        if (data && data.code && window.viewerAPI?.pickCloudStyle) {
          let origin = '';
          try { origin = new URL(data.url || wv.getURL() || tabObj.url || '').origin; } catch (_) {}
          window.viewerAPI.pickCloudStyle({ ...data, baseUrl: origin });
        }
      } catch (_) {}
    }
  });

  stage.appendChild(wv);
  tabs.push(tabObj);
  activateTab(id);
}

backBtn.addEventListener('click', () => {
  const t = getActiveTab();
  if (t && t.webview.canGoBack()) t.webview.goBack();
});

forwardBtn.addEventListener('click', () => {
  const t = getActiveTab();
  if (t && t.webview.canGoForward()) t.webview.goForward();
});

reloadBtn.addEventListener('click', () => {
  const t = getActiveTab();
  if (t) t.webview.reload();
});

urlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const t = getActiveTab();
    let target = urlInput.value.trim();
    if (!target) return;
    if (!/^https?:\/\//i.test(target)) target = 'https://' + target;
    if (t) t.webview.loadURL(target);
  }
});

openChromeBtn.addEventListener('click', () => {
  const t = getActiveTab();
  if (t && t.url) window.viewerAPI.openExternal(t.url);
});

window.viewerAPI.onOpenTab((data) => {
  openTab(data || {});
});
