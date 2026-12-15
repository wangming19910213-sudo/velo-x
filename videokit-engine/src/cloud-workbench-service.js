'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { spawnSync } = require('child_process');

const DEFAULT_CLOUD_BASE = 'https://vn-subtitle-cloud.fb-muse-dad32d.workers.dev';
const CLOUD_MIRRORS = [
  'https://vn-subtitle-cloud.fb-muse-dad32d.workers.dev',
  'https://mmreels-studio.mmreels-studio.workers.dev',
  'https://reels-tl-cloud.wheeler2026.workers.dev',
  'https://tl-subtitle-cloud.wheeler2026.workers.dev'
];

function getHostTag(baseUrl) {
  try {
    const h = new URL(normalizeBaseUrl(baseUrl)).hostname.toLowerCase();
    if (h.includes('vn-subtitle')) return 'vn';
    if (h.includes('mmreels')) return 'mm';
    if (h.includes('reels-tl')) return 'tl5';
    if (h.includes('tl-subtitle')) return 'tl';
    return h.replace(/[^a-z0-9]/g, '').slice(0, 12) || 'cloud';
  } catch (_) {
    return 'cloud';
  }
}
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.m4v', '.webm', '.avi']);
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.opus']);
const SUB_EXTS = new Set(['.srt']);
const TEXT_EXTS = new Set(['.txt', '.md']);

function normalizeBaseUrl(baseUrl) {
  const s = String(baseUrl || DEFAULT_CLOUD_BASE).trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(s) ? s : DEFAULT_CLOUD_BASE;
}

function httpGetBuffer(url, timeoutMs = 20000, redirectDepth = 0) {
  return new Promise((resolve, reject) => {
    if (redirectDepth > 5) return reject(new Error('Too many redirects'));
    let parsed;
    try {
      parsed = new URL(url);
    } catch (e) {
      return reject(new Error(`Invalid URL: ${url}`));
    }
    const mod = parsed.protocol === 'https:' ? https : http;
    const req = mod.get(
      {
        hostname: parsed.hostname,
        port: parsed.port || undefined,
        path: parsed.pathname + parsed.search,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json, */*'
        },
        timeout: timeoutMs
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          return httpGetBuffer(nextUrl, timeoutMs, redirectDepth + 1).then(resolve, reject);
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error(`Request timeout: ${url}`));
    });
    req.on('error', reject);
  });
}

async function fetchJson(url, timeoutMs = 20000) {
  try {
    const buf = await httpGetBuffer(url, timeoutMs);
    return JSON.parse(buf.toString('utf8'));
  } catch (err) {
    // Fallback to sibling mirror domain on 429/5xx rate limiting
    if (/HTTP (429|5\d\d)/.test(String(err?.message || '')) && url.includes('reels-tl-cloud.wheeler2026.workers.dev')) {
      const altUrl = url.replace('reels-tl-cloud.wheeler2026.workers.dev', 'tl-subtitle-cloud.wheeler2026.workers.dev');
      const buf = await httpGetBuffer(altUrl, timeoutMs);
      return JSON.parse(buf.toString('utf8'));
    }
    throw err;
  }
}

async function downloadFile(url, destPath, timeoutMs = 60000) {
  if (fs.existsSync(destPath)) {
    try {
      const st = fs.statSync(destPath);
      if (st.size > 0) return destPath;
    } catch (_) {}
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  let buf;
  try {
    buf = await httpGetBuffer(url, timeoutMs);
  } catch (err) {
    if (/HTTP (429|5\d\d)/.test(String(err?.message || '')) && url.includes('reels-tl-cloud.wheeler2026.workers.dev')) {
      const altUrl = url.replace('reels-tl-cloud.wheeler2026.workers.dev', 'tl-subtitle-cloud.wheeler2026.workers.dev');
      buf = await httpGetBuffer(altUrl, timeoutMs);
    } else {
      throw err;
    }
  }
  const tmpPath = `${destPath}.tmp_${Date.now()}`;
  fs.writeFileSync(tmpPath, buf);
  fs.renameSync(tmpPath, destPath);
  return destPath;
}

function classifyCloudItem(rawItem = {}) {
  const item = (rawItem && rawItem.item && typeof rawItem.item === 'object') ? rawItem.item : rawItem;
  const id = String(item.id || item.code || '').toUpperCase();
  const cat = String(item.category || '').trim();
  const layout = String(item.layout || '').toLowerCase();
  if (cat.includes('粒子') || layout === 'fullscreen') return 'particle';
  if (cat.includes('边框') || layout === 'border_frame') return 'border';
  if (cat.includes('小元素') || cat.includes('动画元素') || id.startsWith('E-') || item.render_mode === 'video') return 'element';
  if (cat.includes('覆层') || cat.includes('滚动') || id.startsWith('O-')) return 'scroll';
  return 'subtitle';
}

async function fetchCloudCatalog(baseUrl, cacheDir, forceRefresh = false) {
  const base = normalizeBaseUrl(baseUrl);
  const cacheFile = path.join(cacheDir, 'catalog-slim.json');
  if (!forceRefresh && fs.existsSync(cacheFile)) {
    try {
      const st = fs.statSync(cacheFile);
      if (Date.now() - st.mtimeMs < 6 * 60 * 60 * 1000) {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      }
    } catch (_) {}
  }
  const data = await fetchJson(`${base}/api/v1/items?slim=1&limit=5000`, 25000);
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(cacheFile, JSON.stringify(data), 'utf8');
  return data;
}

async function fetchCloudFontsIndex(baseUrl, cacheDir) {
  const base = normalizeBaseUrl(baseUrl);
  const cacheFile = path.join(cacheDir, 'fonts-index.json');
  if (fs.existsSync(cacheFile)) {
    try {
      const st = fs.statSync(cacheFile);
      if (Date.now() - st.mtimeMs < 24 * 60 * 60 * 1000) {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      }
    } catch (_) {}
  }
  try {
    const data = await fetchJson(`${base}/api/v1/fonts`, 15000);
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(data), 'utf8');
    return data;
  } catch (_) {
    return { fonts: [] };
  }
}

async function resolveCloudItem(baseUrl, codeRaw, cacheDir) {
  const base = normalizeBaseUrl(baseUrl);
  const hostTag = getHostTag(base);
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) throw new Error('空的样式编号');

  const itemsDir = path.join(cacheDir, 'items');
  const fontsDir = path.join(cacheDir, 'fonts');
  const webmDir = path.join(cacheDir, 'webm');
  fs.mkdirSync(itemsDir, { recursive: true });
  fs.mkdirSync(fontsDir, { recursive: true });
  fs.mkdirSync(webmDir, { recursive: true });

  const safeKey = `${hostTag}__${code.replace(/[^\w.-]/g, '_')}`;
  const itemFile = path.join(itemsDir, `${safeKey}.json`);
  let item = null;
  if (fs.existsSync(itemFile)) {
    try {
      item = JSON.parse(fs.readFileSync(itemFile, 'utf8'));
    } catch (_) {}
  }
  if (!item) {
    try {
      const resp = await fetchJson(`${base}/api/v1/items/${encodeURIComponent(code)}`, 20000);
      item = (resp && resp.item && typeof resp.item === 'object') ? resp.item : resp;
    } catch (apiErr) {
      try {
        const resp2 = await fetchJson(`${base}/r2/json/${encodeURIComponent(code)}.json`, 20000);
        item = (resp2 && resp2.item && typeof resp2.item === 'object') ? resp2.item : resp2;
      } catch (_) {
        if (code.startsWith('E-')) {
          item = { id: code, name: code, render_mode: 'video', category: '动画小元素', assets: { webm_alpha_url: `/r2/webm/${code}.webm` } };
        } else {
          throw apiErr;
        }
      }
    }
    fs.writeFileSync(itemFile, JSON.stringify(item, null, 2), 'utf8');
  } else if (item.item && typeof item.item === 'object') {
    item = item.item;
  }

  const slotType = classifyCloudItem(item);
  const localFontFiles = [];
  let localWebmPath = '';

  // 1) Download required fonts if present
  const reqFonts = [];
  if (Array.isArray(item?.assets?.required_fonts)) {
    reqFonts.push(...item.assets.required_fonts);
  }
  const styleFontFamily =
    item?.style?.typography?.font_family ||
    item?.style?.raw_style_params?.font_family ||
    item?.font_family ||
    '';

  if (reqFonts.length === 0 && styleFontFamily) {
    const fontIdx = await fetchCloudFontsIndex(base, cacheDir);
    const fontsArr = Array.isArray(fontIdx?.fonts) ? fontIdx.fonts : (Array.isArray(fontIdx) ? fontIdx : []);
    const targetKey = String(styleFontFamily).toLowerCase().replace(/[^a-z0-9]/g, '');
    const hit = fontsArr.find((f) => {
      const fn = String(f.family || f.name || f.id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      return fn && (fn === targetKey || fn.includes(targetKey) || targetKey.includes(fn));
    });
    if (hit && (hit.url || hit.path || hit.file)) {
      reqFonts.push(hit.url || hit.path || hit.file);
    }
  }

  for (const fRef of reqFonts) {
    const rawStr = typeof fRef === 'string' ? fRef : (fRef?.url || fRef?.path || fRef?.file || '');
    if (!rawStr) continue;
    let fontUrl = rawStr;
    if (!/^https?:\/\//i.test(fontUrl)) {
      if (fontUrl.startsWith('/')) fontUrl = `${base}${fontUrl}`;
      else if (fontUrl.startsWith('r2/')) fontUrl = `${base}/${fontUrl}`;
      else if (fontUrl.startsWith('fonts/')) fontUrl = `${base}/r2/${fontUrl}`;
      else fontUrl = `${base}/r2/fonts/${fontUrl}`;
    }
    const fileName = path.basename(fontUrl.split('?')[0]) || `${code}.ttf`;
    const destFont = path.join(fontsDir, fileName);
    try {
      await downloadFile(fontUrl, destFont, 30000);
      localFontFiles.push(destFont);
    } catch (_) {
      // Ignore single font download failure; videokit-cli will gracefully fallback
    }
  }

  // 2) Download transparent WebM alpha asset if video render_mode or E-* element/particle/border
  const webmRef = item?.assets?.webm_alpha_url || item?.webm_alpha_url || ((item?.render_mode === 'video' || code.startsWith('E-')) ? `/r2/webm/${code}.webm` : '');
  if (webmRef) {
    const webmUrl = /^https?:\/\//i.test(webmRef)
      ? webmRef
      : `${base}${webmRef.startsWith('/') ? '' : '/'}${webmRef}`;
    const destWebm = path.join(webmDir, `${safeKey}.webm`);
    await downloadFile(webmUrl, destWebm, 90000);
    localWebmPath = destWebm;
  }

  return {
    code,
    baseUrl: base,
    hostTag,
    item,
    slotType,
    localFontFiles,
    localWebmPath,
    fontsDir
  };
}

async function resolveCloudPlan(baseUrl, planCode) {
  const base = normalizeBaseUrl(baseUrl);
  const code = String(planCode || '').trim().toUpperCase();
  const data = await fetchJson(`${base}/api/v1/plans/${encodeURIComponent(code)}`, 20000);
  const serialized = JSON.stringify(data || {});
  const codes = Array.from(new Set(serialized.match(/\b[SOE]-\d{1,5}\b/g) || []));
  return { code, plan: data, codes };
}

function mapCloudAnimToAss(animRaw) {
  const a = String(animRaw || '').toLowerCase();
  if (!a || a === 'none') return 'fade';
  if (a.includes('pop') || a.includes('bounce') || a.includes('scale') || a.includes('jump')) return 'pop';
  if (a.includes('slide_up') || a.includes('up')) return 'slide_up';
  if (a.includes('slide_down') || a.includes('down')) return 'slide_down';
  if (a.includes('slide_left') || a.includes('left')) return 'slide_left';
  if (a.includes('slide_right') || a.includes('right')) return 'slide_right';
  if (a.includes('type') || a.includes('wipe')) return 'typewriter';
  if (a.includes('blur') || a.includes('sharp')) return 'blur_sharp';
  if (a.includes('glow') || a.includes('holy') || a.includes('gold')) return 'holy_glow';
  return 'fade';
}

function convertCloudStyleToSubtitleConfig(item = {}) {
  const style = item.style || {};
  const raw = style.raw_style_params || {};
  const typo = style.typography || {};
  const layout = style.layout || {};

  const fontFamily = typo.font_family || raw.font_family || item.font_family || 'Roboto';
  const fontSize = Number(raw.fontsize || raw.font_size || typo.font_size || 68);
  const colorText = raw.color_text || raw.primary_color || raw.fill_color || typo.color || '#FFFFFF';
  const colorOutline = raw.color_outline || raw.outline_color || raw.stroke_color || '#000000';
  const colorHigh = raw.color_high || raw.keyword_color || raw.highlight_color || '#FFD700';
  const borderWidth = raw.border_width !== undefined ? Number(raw.border_width) : (raw.stroke_width !== undefined ? Number(raw.stroke_width) : 3);
  const shadowBlur = raw.shadow_blur !== undefined ? Number(raw.shadow_blur) : 4;
  const posYNorm = Number(layout.pos_y_norm ?? raw.pos_y ?? 0.72);
  const posY = posYNorm <= 1 ? Math.round(posYNorm * 1920) : Math.round(posYNorm);

  return {
    font_family: String(fontFamily).split(',')[0].trim().replace(/^['"]|['"]$/g, '') || 'Roboto',
    fontsize: Math.max(36, Math.min(120, Number.isFinite(fontSize) ? fontSize : 68)),
    bold: raw.bold !== false,
    italic: Boolean(raw.italic),
    color_text: colorText,
    color_outline: colorOutline,
    color_high: colorHigh,
    karaoke_highlight: Boolean(raw.karaoke_highlight || raw.highlight === 'word-by-word'),
    use_stroke: raw.use_stroke !== false && borderWidth > 0,
    border_width: Math.max(0, Math.min(12, Number.isFinite(borderWidth) ? borderWidth : 3)),
    shadow_blur: Math.max(0, Math.min(20, Number.isFinite(shadowBlur) ? shadowBlur : 4)),
    use_box: Boolean(raw.use_box || raw.box_enabled),
    box_color: raw.box_color || 'rgba(0,0,0,0.55)',
    pos_y: Math.max(240, Math.min(1760, posY)),
    animation: mapCloudAnimToAss(raw.anim_in_type || raw.animation || style?.effects?.animation),
    letter_spacing: Number(raw.letter_spacing || typo.letter_spacing || 0)
  };
}

function buildCloudOverlaySpec(item = {}, localWebmPath = '', slotType = 'element') {
  if (!localWebmPath || !fs.existsSync(localWebmPath)) return null;
  const id = String(item.id || 'cloud_ov');
  if (slotType === 'border' || slotType === 'particle') {
    return {
      id: `cloud_${id}`,
      type: 'video',
      content: localWebmPath,
      x: 0,
      y: 0,
      w: 1080,
      h: 1920,
      scale: 1,
      opacity: 255,
      start: 0,
      end: 9999,
      blend_mode: 'source-over'
    };
  }
  // Animated small element: place cleanly in upper-center zone so it doesn't cover bottom subtitles
  return {
    id: `cloud_${id}`,
    type: 'video',
    content: localWebmPath,
    x: 284,
    y: 190,
    w: 512,
    h: 512,
    scale: 0.72,
    opacity: 255,
    start: 0,
    end: 9999,
    blend_mode: 'source-over'
  };
}

function probeMediaDurationSec(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return 0;
  try {
    const res = spawnSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { encoding: 'utf8', timeout: 10000, windowsHide: true }
    );
    const val = parseFloat(String(res.stdout || '').trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch (_) {
    return 0;
  }
}

function splitPlainTextIntoLines(rawText, options = {}) {
  const text = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];
  const isCjk = /[\u4e00-\u9fff]/.test(text);
  const maxChars = Number(options.maxChars) || (isCjk ? 18 : 38);

  const rawLines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const out = [];

  const pushChunked = (sentence) => {
    const s = sentence.trim();
    if (!s) return;
    if (s.length <= maxChars) {
      out.push(s);
      return;
    }
    // Try splitting by comma/semicolon first
    const subParts = s.split(/(?<=[，,、;；:：])\s*/).filter(Boolean);
    let buf = '';
    for (const part of subParts) {
      if (buf && (buf.length + part.length + 1) > maxChars) {
        out.push(buf.trim());
        buf = part;
      } else {
        buf = buf ? (isCjk ? buf + part : `${buf} ${part}`) : part;
      }
      // Hard-wrap very long clause
      while (buf.length > maxChars) {
        if (isCjk) {
          out.push(buf.slice(0, maxChars).trim());
          buf = buf.slice(maxChars).trim();
        } else {
          let cut = buf.lastIndexOf(' ', maxChars);
          if (cut < Math.floor(maxChars * 0.45)) cut = maxChars;
          out.push(buf.slice(0, cut).trim());
          buf = buf.slice(cut).trim();
        }
      }
    }
    if (buf.trim()) out.push(buf.trim());
  };

  for (const line of rawLines) {
    if (line.length <= maxChars) {
      out.push(line);
      continue;
    }
    const sentences = line.split(/(?<=[。！？.!?])\s+/).filter(Boolean);
    if (sentences.length > 1) {
      for (const s of sentences) pushChunked(s);
    } else {
      const cjkSentences = line.split(/(?<=[。！？])/).filter(Boolean);
      for (const s of cjkSentences) pushChunked(s);
    }
  }
  return out;
}

function generateSegmentsFromPlainText(scriptText, mediaPath = '', options = {}) {
  const lines = splitPlainTextIntoLines(scriptText, options);
  if (lines.length === 0) return { segments: [], duration: 0, srt: '' };

  const probedDur = mediaPath ? probeMediaDurationSec(mediaPath) : 0;
  const secPerLine = Number(options.secPerLine) > 0 ? Number(options.secPerLine) : 2.6;
  const totalDur = probedDur > 0.5 ? probedDur : Math.max(3, lines.length * secPerLine);

  const leadIn = Math.min(0.2, totalDur * 0.02);
  const usableDur = Math.max(1, totalDur - leadIn - 0.15);

  const weights = lines.map((line) => {
    const cleanLen = line.replace(/\s+/g, '').length;
    const endPause = /[。！？.!?]$/.test(line) ? 2.5 : (/[，,、;；]$/.test(line) ? 1.2 : 0);
    return Math.max(3, cleanLen + endPause);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  const segments = [];
  let cursor = leadIn;
  for (let i = 0; i < lines.length; i++) {
    const segDur = (weights[i] / totalWeight) * usableDur;
    const start = Number(cursor.toFixed(3));
    const end = i === lines.length - 1
      ? Number(Math.max(start + 0.35, totalDur - 0.05).toFixed(3))
      : Number(Math.max(start + 0.35, cursor + segDur).toFixed(3));
    segments.push({ start, end, text: lines[i] });
    cursor = end;
  }

  return {
    segments,
    duration: Number(totalDur.toFixed(2)),
    srt: segmentsToSrt(segments)
  };
}

function formatSrtTime(sec) {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function segmentsToSrt(segments = []) {
  return segments
    .map((seg, idx) => `${idx + 1}\n${formatSrtTime(seg.start)} --> ${formatSrtTime(seg.end)}\n${seg.text}\n`)
    .join('\n');
}

function scanMediaItemsInDir(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files = entries.filter((e) => e.isFile() && !e.name.startsWith('.'));
  const subdirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_'));

  const items = [];
  const byBase = new Map();

  for (const f of files) {
    const ext = path.extname(f.name).toLowerCase();
    const base = f.name.slice(0, f.name.length - ext.length);
    const full = path.join(dirPath, f.name);
    if (!byBase.has(base)) {
      byBase.set(base, { id: base, title: base, dirPath, videoPath: '', bgPath: '', audioPath: '', srtPath: '', txtPath: '', scriptText: '' });
    }
    const rec = byBase.get(base);
    if (VIDEO_EXTS.has(ext) && !rec.videoPath) rec.videoPath = full;
    else if (IMAGE_EXTS.has(ext) && !rec.bgPath) rec.bgPath = full;
    else if (AUDIO_EXTS.has(ext) && !rec.audioPath) rec.audioPath = full;
    else if (SUB_EXTS.has(ext) && !rec.srtPath) rec.srtPath = full;
    else if (TEXT_EXTS.has(ext) && !rec.txtPath) rec.txtPath = full;
  }

  // Folder-level shared script fallback (e.g. 文案.txt / script.txt)
  let sharedTxt = '';
  for (const rec of byBase.values()) {
    if (!rec.videoPath && !rec.bgPath && !rec.audioPath && rec.txtPath) {
      if (!sharedTxt) sharedTxt = rec.txtPath;
    }
  }

  for (const rec of byBase.values()) {
    if (rec.videoPath || rec.bgPath || rec.audioPath) {
      const txtUse = rec.txtPath || sharedTxt;
      if (txtUse && fs.existsSync(txtUse)) {
        try {
          rec.scriptText = fs.readFileSync(txtUse, 'utf8').replace(/^\uFEFF/, '').trim();
          rec.txtPath = txtUse;
        } catch (_) {}
      }
      items.push(rec);
    }
  }

  // Also detect single-task child folders (1 video/image + optional audio + optional txt/srt)
  for (const sd of subdirs) {
    const subFull = path.join(dirPath, sd.name);
    const subFiles = fs.readdirSync(subFull, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.'));
    const rec = { id: sd.name, title: sd.name, dirPath: subFull, videoPath: '', bgPath: '', audioPath: '', srtPath: '', txtPath: '', scriptText: '' };
    for (const sf of subFiles) {
      const ext = path.extname(sf.name).toLowerCase();
      const full = path.join(subFull, sf.name);
      if (VIDEO_EXTS.has(ext) && !rec.videoPath) rec.videoPath = full;
      else if (IMAGE_EXTS.has(ext) && !rec.bgPath) rec.bgPath = full;
      else if (AUDIO_EXTS.has(ext) && !rec.audioPath) rec.audioPath = full;
      else if (SUB_EXTS.has(ext) && !rec.srtPath) rec.srtPath = full;
      else if (TEXT_EXTS.has(ext) && !rec.txtPath) rec.txtPath = full;
    }
    if (rec.videoPath || rec.bgPath || rec.audioPath) {
      if (rec.txtPath && fs.existsSync(rec.txtPath)) {
        try {
          rec.scriptText = fs.readFileSync(rec.txtPath, 'utf8').replace(/^\uFEFF/, '').trim();
        } catch (_) {}
      }
      items.push(rec);
    }
  }

  return items;
}

function scanDateFolders(rootDir) {
  if (!rootDir || !fs.existsSync(rootDir)) {
    return { ok: false, error: '素材根目录不存在', folders: [] };
  }
  const DATE_RE = /^(\d{4}[-_.]?\d{2}[-_.]?\d{2})/;
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  const folders = [];

  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const full = path.join(rootDir, e.name);
    const items = scanMediaItemsInDir(full);
    folders.push({
      name: e.name,
      path: full,
      isDateFolder: DATE_RE.test(e.name),
      itemCount: items.length,
      items
    });
  }

  // Sort date folders newest-first, then other folders alphabetically
  folders.sort((a, b) => {
    if (a.isDateFolder && !b.isDateFolder) return -1;
    if (!a.isDateFolder && b.isDateFolder) return 1;
    return b.name.localeCompare(a.name, 'zh-CN');
  });

  // Also check if root itself has direct media files
  const rootItems = scanMediaItemsInDir(rootDir).filter((it) => it.dirPath === rootDir);
  if (rootItems.length > 0) {
    folders.push({
      name: '（根目录直放素材）',
      path: rootDir,
      isDateFolder: false,
      itemCount: rootItems.length,
      items: rootItems
    });
  }

  return { ok: true, rootDir, folders };
}

module.exports = {
  DEFAULT_CLOUD_BASE,
  CLOUD_MIRRORS,
  getHostTag,
  normalizeBaseUrl,
  classifyCloudItem,
  fetchCloudCatalog,
  resolveCloudItem,
  resolveCloudPlan,
  convertCloudStyleToSubtitleConfig,
  buildCloudOverlaySpec,
  probeMediaDurationSec,
  splitPlainTextIntoLines,
  generateSegmentsFromPlainText,
  segmentsToSrt,
  scanMediaItemsInDir,
  scanDateFolders
};
