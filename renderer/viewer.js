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
  document.title = isSubCloudWin ? `${active?.title || '字幕库'} - Velo X 专属字幕库固定浏览器` : (active ? `${active.title || '云端/表格'} - Velo X 云端大屏工作窗` : 'Velo X 云端与表格大屏工作窗');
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

let isSubCloudWin = false;
function openTab({ url, partition, title, isSubtitleCloudWindow = false }) {
  if (isSubtitleCloudWindow || partition === 'persist:velox_subtitle_cloud') isSubCloudWin = true;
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

  // 注入云端样式一键自动回填 + 本地修改（颜色/字号/描边/底框）实时捕获同步钩子 (v0.16.78)
  const CLOUD_BRIDGE_JS = `(() => {
    if (window.__veloxCloudBridgeInstalled) return;
    window.__veloxCloudBridgeInstalled = true;
    const CODE_RE = /\\b(PLAN-[A-Z0-9]{4,12}|[SOEPMR]-\\d{1,5}|C-[A-Z0-9]{4,12})\\b/i;
    let lastTouchedCode = '';

    function showToast(msg) {
      let el = document.getElementById('__velox_pick_toast');
      if (!el) {
        el = document.createElement('div');
        el.id = '__velox_pick_toast';
        el.style.cssText = 'position:fixed;right:20px;bottom:56px;z-index:2147483647;background:linear-gradient(135deg,#4f46e5,#0ea5e9);color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,0.35);transition:opacity .25s;pointer-events:none;max-width:420px;';
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.style.opacity = '1';
      clearTimeout(el.__t);
      el.__t = setTimeout(() => { el.style.opacity = '0'; }, 3000);
    }

    function normalizeHex(v) {
      const s = String(v || '').trim();
      if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
      if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + s[1]+s[1]+s[2]+s[2]+s[3]+s[3]).toUpperCase();
      return '';
    }

    function extractLocalStorageCustomForCode(code) {
      if (!code) return { customItem: null, customOverride: null };
      const up = code.toUpperCase();
      let foundObj = null;
      const scanObj = (obj, depth = 0) => {
        if (!obj || typeof obj !== 'object' || depth > 4 || foundObj) return;
        if (Array.isArray(obj)) {
          for (const it of obj) { scanObj(it, depth + 1); if (foundObj) return; }
          return;
        }
        const idVal = String(obj.id || obj.code || obj.styleId || obj.style_id || obj.presetId || obj.baseId || '').toUpperCase();
        if (idVal === up && (obj.style || obj.raw_style_params || obj.color_text || obj.textColor || obj.color || obj.fontsize || obj.fontSize || obj.font_size)) {
          foundObj = obj;
          return;
        }
        if (obj[up] && typeof obj[up] === 'object') { foundObj = obj[up]; return; }
        if (obj[code] && typeof obj[code] === 'object') { foundObj = obj[code]; return; }
        for (const v of Object.values(obj)) {
          if (v && typeof v === 'object') { scanObj(v, depth + 1); if (foundObj) return; }
        }
      };
      try {
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i) || '';
          const v = localStorage.getItem(k) || '';
          if (!v || (!k.toUpperCase().includes(up) && !v.toUpperCase().includes(up))) continue;
          try {
            const parsed = JSON.parse(v);
            if (k.toUpperCase().includes(up) && parsed && typeof parsed === 'object') {
              foundObj = parsed;
              break;
            }
            scanObj(parsed, 0);
            if (foundObj) break;
          } catch (_) {}
        }
      } catch (_) {}

      if (!foundObj) return { customItem: null, customOverride: null };
      const ov = {};
      const st = foundObj.style || {};
      const rsp = st.raw_style_params || foundObj.raw_style_params || foundObj.params || foundObj;
      const tc = normalizeHex(rsp.color_text || rsp.textColor || rsp.color || st.colors?.text || st.colors?.primary || foundObj.color_text || foundObj.textColor);
      const oc = normalizeHex(rsp.color_outline || rsp.outlineColor || rsp.strokeColor || st.colors?.outline || st.stroke?.color || foundObj.color_outline || foundObj.outlineColor);
      const bc = normalizeHex(rsp.bg_color || rsp.bgColor || rsp.box_color || st.box?.color || st.colors?.background || foundObj.bg_color || foundObj.bgColor);
      const fs = Number(rsp.fontsize ?? rsp.font_size ?? rsp.fontSize ?? st.typography?.font_size ?? foundObj.fontsize ?? foundObj.fontSize);
      const bw = Number(rsp.border_width ?? rsp.borderWidth ?? rsp.strokeWidth ?? st.stroke?.width ?? foundObj.border_width);
      if (tc) ov.color_text = tc;
      if (oc) ov.color_outline = oc;
      if (bc) ov.bg_color = bc;
      if (Number.isFinite(fs) && fs >= 24 && fs <= 180) ov.fontsize = fs;
      if (Number.isFinite(bw) && bw >= 0 && bw <= 24) ov.border_width = bw;
      return {
        customItem: (foundObj.style || foundObj.raw_style_params) ? foundObj : null,
        customOverride: Object.keys(ov).length > 0 ? ov : null
      };
    }

    function extractVisibleEditorOverride() {
      const ov = {};
      try {
        const isVis = (el) => {
          if (!el) return false;
          const r = el.getBoundingClientRect();
          const st = window.getComputedStyle(el);
          return r.width > 4 && r.height > 4 && st.display !== 'none' && st.visibility !== 'hidden';
        };
        const labelFor = (el) => {
          const p = el.closest('label, .form-group, .field, .control, .row, div');
          return ((el.getAttribute('name') || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '') + ' ' + (p ? (p.innerText || '').slice(0, 48) : '')).toLowerCase();
        };
        const colorInputs = Array.from(document.querySelectorAll('input[type="color"]')).filter(isVis);
        for (const ci of colorInputs) {
          const hex = normalizeHex(ci.value);
          if (!hex) continue;
          const lbl = labelFor(ci);
          if (/(outline|stroke|border|描边|边框|外框)/.test(lbl)) {
            if (!ov.color_outline) ov.color_outline = hex;
          } else if (/(bg|background|box|底色|底框|背景)/.test(lbl)) {
            if (!ov.bg_color) ov.bg_color = hex;
          } else if (/(text|font|fill|color|字色|文字|字体|主色|颜色)/.test(lbl) || !ov.color_text) {
            if (!ov.color_text) ov.color_text = hex;
          }
        }
        const numInputs = Array.from(document.querySelectorAll('input[type="range"], input[type="number"]')).filter(isVis);
        for (const ni of numInputs) {
          const val = Number(ni.value);
          if (!Number.isFinite(val)) continue;
          const lbl = labelFor(ni);
          if (/(font.?size|字号|大小|字体大小|size)/.test(lbl) && val >= 24 && val <= 180) {
            ov.fontsize = val;
          } else if (/(stroke|outline|border|描边)/.test(lbl) && val >= 0 && val <= 24) {
            ov.border_width = val;
          }
        }
      } catch (_) {}
      return Object.keys(ov).length > 0 ? ov : null;
    }

    function detectActiveCodeOnPage() {
      if (lastTouchedCode) return lastTouchedCode;
      const modals = Array.from(document.querySelectorAll('[role="dialog"], .modal, .drawer, .editor, [class*="modal"], [class*="drawer"], [class*="editor"]'));
      for (const m of modals) {
        const st = window.getComputedStyle(m);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        const mm = String(m.innerText || '').match(CODE_RE);
        if (mm) return mm[1].toUpperCase();
      }
      const hm = String(location.href || '').match(CODE_RE);
      if (hm) return hm[1].toUpperCase();
      return '';
    }

    function emitCode(raw, source, forceIncludeEditor = false) {
      const m = String(raw || '').match(CODE_RE);
      if (!m) return;
      const code = m[1].toUpperCase();
      lastTouchedCode = code;
      const lsData = extractLocalStorageCustomForCode(code);
      const edOv = (forceIncludeEditor || source === 'save' || source === 'sync_btn') ? extractVisibleEditorOverride() : null;
      const mergedOv = (lsData.customOverride || edOv) ? { ...(lsData.customOverride || {}), ...(edOv || {}) } : null;
      console.log('__VELOX_PICK__:' + JSON.stringify({
        code,
        source,
        url: location.href,
        customItem: lsData.customItem || null,
        customOverride: mergedOv,
        forceRefresh: true
      }));
      const modTag = mergedOv
        ? '（已同步网页修改：' + [mergedOv.color_text ? '字色' + mergedOv.color_text : '', mergedOv.color_outline ? '描边' + mergedOv.color_outline : '', mergedOv.fontsize ? '字号' + mergedOv.fontsize : ''].filter(Boolean).join(' ') + '）'
        : '';
      showToast('⚡ 已回填到 Velo X 智能压制工作台：' + code + modTag);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      const origWrite = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = function(text) {
        try { emitCode(text, 'clipboard', true); } catch (_) {}
        return origWrite(text);
      };
    }

    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button, a, [data-id], [data-code]') : null;
      if (!btn || btn.id === '__velox_sync_mod_btn') return;
      const card = btn.closest('[data-id], [data-code], .card, [class*="card"], [class*="modal"], [class*="drawer"]');
      const txt = (btn.innerText || btn.textContent || '') + ' ' + (btn.getAttribute('data-id') || '') + ' ' + (btn.getAttribute('data-code') || '');
      const cardTxt = card ? ((card.getAttribute('data-id') || '') + ' ' + (card.getAttribute('data-code') || '') + ' ' + (card.innerText || '').slice(0, 120)) : '';
      const cm = (txt + ' ' + cardTxt).match(CODE_RE);
      if (cm) lastTouchedCode = cm[1].toUpperCase();
      if (/复制|回填|选用|使用/.test(txt) || btn.classList.contains('copy-btn')) {
        emitCode(txt + ' ' + cardTxt, 'click', true);
      } else if (/保存|应用|确认修改|save|apply/i.test(txt)) {
        const c = detectActiveCodeOnPage();
        if (c) setTimeout(() => emitCode(c, 'save', true), 260);
      }
    }, true);

    if (!document.getElementById('__velox_bridge_badge')) {
      const bar = document.createElement('div');
      bar.id = '__velox_bridge_badge';
      bar.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483646;display:flex;align-items:center;gap:10px;background:rgba(15,23,42,0.92);color:#e0f2fe;border:1px solid rgba(56,189,248,0.5);padding:6px 12px 6px 14px;border-radius:999px;font-size:12px;backdrop-filter:blur(8px);box-shadow:0 8px 24px rgba(0,0,0,0.4);';
      bar.innerHTML = '<span>🎨 Velo X 专属固定字幕库（修改永久记忆）· 点「复制编号」或「保存」即同步导出</span>';
      const syncBtn = document.createElement('button');
      syncBtn.id = '__velox_sync_mod_btn';
      syncBtn.type = 'button';
      syncBtn.textContent = '⚡ 同步当前修改到压制台';
      syncBtn.style.cssText = 'background:linear-gradient(135deg,#2563eb,#7c3aed);color:#fff;border:none;border-radius:999px;padding:4px 11px;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap;';
      syncBtn.addEventListener('click', () => {
        const c = detectActiveCodeOnPage();
        if (!c) return showToast('⚠️ 请先点开或复制任意字幕编号（如 S-102），再点同步修改');
        emitCode(c, 'sync_btn', true);
      });
      bar.appendChild(syncBtn);
      document.body.appendChild(bar);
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
