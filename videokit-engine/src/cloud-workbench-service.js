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
  const name = String(item.name || item.title || '').trim();
  const layout = String(item.layout || '').toLowerCase();
  if (cat.includes('粒子') || name.includes('粒子') || layout === 'fullscreen' || id.startsWith('P-')) return 'particle';
  if (cat.includes('边框') || name.includes('边框') || layout === 'border_frame' || id.startsWith('R-')) return 'border';
  if (cat.includes('小元素') || cat.includes('动画元素') || cat.includes('贴纸') || id.startsWith('E-') || id.startsWith('M-') || item.render_mode === 'video') return 'element';
  if (cat.includes('覆层') || cat.includes('滚动') || id.startsWith('O-')) return 'scroll';
  return 'subtitle';
}

async function fetchCloudCatalog(baseUrl, cacheDir, forceRefresh = false) {
  const base = normalizeBaseUrl(baseUrl);
  const hostTag = getHostTag(base);
  const cacheFile = path.join(cacheDir, `catalog-slim-${hostTag}.json`);
  if (!forceRefresh && fs.existsSync(cacheFile)) {
    try {
      const st = fs.statSync(cacheFile);
      if (Date.now() - st.mtimeMs < 2 * 60 * 60 * 1000) {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      }
    } catch (_) {}
  }
  const data = await fetchJson(`${base}/api/v1/items?slim=1&limit=5000&page=1`, 25000);
  const itemsArr = Array.isArray(data?.items) ? [...data.items] : (Array.isArray(data) ? [...data] : []);
  const reportedTotal = Number(data?.total || data?.count || data?.pagination?.total || 0);
  const seenCodes = new Set(itemsArr.map((x) => String(x?.code || x?.id || '').toUpperCase()).filter(Boolean));
  if (reportedTotal > itemsArr.length && itemsArr.length > 0) {
    const pageSize = itemsArr.length;
    const maxPages = Math.min(30, Math.ceil(reportedTotal / pageSize) + 1);
    for (let page = 2; page <= maxPages; page += 1) {
      try {
        const nextData = await fetchJson(`${base}/api/v1/items?slim=1&limit=${pageSize}&page=${page}&offset=${(page - 1) * pageSize}`, 20000);
        const batch = Array.isArray(nextData?.items) ? nextData.items : (Array.isArray(nextData) ? nextData : []);
        if (batch.length === 0) break;
        let addedAny = false;
        for (const it of batch) {
          const key = String(it?.code || it?.id || '').toUpperCase();
          if (key && seenCodes.has(key)) continue;
          if (key) seenCodes.add(key);
          itemsArr.push(it);
          addedAny = true;
        }
        if (!addedAny || itemsArr.length >= reportedTotal) break;
      } catch (_) { break; }
    }
  }
  const finalObj = (data && !Array.isArray(data) && typeof data === 'object')
    ? { ...data, items: itemsArr, total: Math.max(reportedTotal, itemsArr.length) }
    : { items: itemsArr, total: itemsArr.length };
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(cacheFile, JSON.stringify(finalObj), 'utf8');
  return finalObj;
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

async function resolveCloudItem(baseUrl, codeRaw, cacheDir, options = {}) {
  const base = normalizeBaseUrl(baseUrl);
  const hostTag = getHostTag(base);
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) throw new Error('空的样式编号');
  const forceRefresh = Boolean(options && options.forceRefresh);

  const itemsDir = path.join(cacheDir, 'items');
  const fontsDir = path.join(cacheDir, 'fonts');
  const webmDir = path.join(cacheDir, 'webm');
  fs.mkdirSync(itemsDir, { recursive: true });
  fs.mkdirSync(fontsDir, { recursive: true });
  fs.mkdirSync(webmDir, { recursive: true });

  const safeKey = `${hostTag}__${code.replace(/[^\w.-]/g, '_')}`;
  const itemFile = path.join(itemsDir, `${safeKey}.json`);
  let item = null;
  if (!forceRefresh && fs.existsSync(itemFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(itemFile, 'utf8'));
      const unwrapped = (cached && cached.item && typeof cached.item === 'object') ? cached.item : cached;
      // 若是 S-*/O-* 字幕项但旧缓存缺少完整 style / engine / selection / raw_style_params，则自动强制重新拉取完整版
      const needsStyle = /^[SO]-/i.test(code);
      const hasRichStyle = Boolean(
        unwrapped && (
          unwrapped.style ||
          unwrapped.raw_style_params ||
          unwrapped.selection ||
          unwrapped.engine
        )
      );
      if (unwrapped && (!needsStyle || hasRichStyle)) {
        item = unwrapped;
      }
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

  // 2) Download transparent WebM alpha asset OR transparent PNG/image asset (supports E- / P- / R- / M- / C- all categories)
  let localImagePath = '';
  const webmRef =
    item?.assets?.webm_alpha_url ||
    item?.assets?.video_url ||
    item?.webm_alpha_url ||
    ((item?.render_mode === 'video' || /^[EPRM]-/i.test(code)) ? `/r2/webm/${code}.webm` : '');
  if (webmRef) {
    const webmUrl = /^https?:\/\//i.test(webmRef)
      ? webmRef
      : `${base}${webmRef.startsWith('/') ? '' : '/'}${webmRef}`;
    const destWebm = path.join(webmDir, `${safeKey}.webm`);
    try {
      await downloadFile(webmUrl, destWebm, 90000);
      localWebmPath = destWebm;
    } catch (_) {}
  }

  const imgRef = item?.assets?.png_url || item?.assets?.image_url || item?.image_url || '';
  if (!localWebmPath && imgRef) {
    const imgUrl = /^https?:\/\//i.test(imgRef)
      ? imgRef
      : `${base}${imgRef.startsWith('/') ? '' : '/'}${imgRef}`;
    const ext = path.extname(imgUrl.split('?')[0]).toLowerCase() || '.png';
    const destImg = path.join(webmDir, `${safeKey}${ext}`);
    try {
      await downloadFile(imgUrl, destImg, 45000);
      localImagePath = destImg;
    } catch (_) {}
  }

  return {
    code,
    baseUrl: base,
    hostTag,
    item,
    slotType,
    localFontFiles,
    localWebmPath,
    localImagePath,
    fontsDir
  };
}

async function resolveCloudPlan(baseUrl, planCode) {
  const base = normalizeBaseUrl(baseUrl);
  const code = String(planCode || '').trim().toUpperCase();
  const data = await fetchJson(`${base}/api/v1/plans/${encodeURIComponent(code)}`, 20000);
  const serialized = JSON.stringify(data || {});
  const codes = Array.from(new Set(serialized.match(/\b(?:[SOEPMR]-\d{1,5}|C-[A-Z0-9]{4,12})\b/gi) || [])).map((c) => c.toUpperCase());
  return { code, plan: data, codes };
}

function ttfSupportsCodepoints(filePath, codepoints) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return false;
    if (!/\.(ttf|otf)$/i.test(filePath)) return false;
    const buf = fs.readFileSync(filePath);
    if (buf.length < 12) return false;
    const sig = buf.toString('hex', 0, 4);
    if (!['00010000', '4f54544f', '74727565'].includes(sig)) return false;
    const numTables = buf.readUInt16BE(4);
    let cmapOff = -1;
    for (let i = 0; i < numTables; i++) {
      const off = 12 + i * 16;
      if (off + 16 > buf.length) break;
      if (buf.toString('ascii', off, off + 4) === 'cmap') {
        cmapOff = buf.readUInt32BE(off + 8);
        break;
      }
    }
    if (cmapOff < 0 || cmapOff + 4 > buf.length) return false;
    const numSub = buf.readUInt16BE(cmapOff + 2);
    const covered = new Set();
    for (let i = 0; i < numSub; i++) {
      const rec = cmapOff + 4 + i * 8;
      if (rec + 8 > buf.length) break;
      const pid = buf.readUInt16BE(rec);
      const eid = buf.readUInt16BE(rec + 2);
      const rel = buf.readUInt32BE(rec + 4);
      if (!((pid === 3 && (eid === 1 || eid === 10)) || pid === 0)) continue;
      const st = cmapOff + rel;
      if (st + 14 > buf.length) continue;
      const fmt = buf.readUInt16BE(st);
      if (fmt === 4) {
        const segCount = buf.readUInt16BE(st + 6) >> 1;
        const endOff = st + 14;
        const startOff = endOff + segCount * 2 + 2;
        if (startOff + segCount * 2 > buf.length) continue;
        for (let s = 0; s < segCount; s++) {
          const ec = buf.readUInt16BE(endOff + s * 2);
          const sc = buf.readUInt16BE(startOff + s * 2);
          for (const cp of codepoints) {
            if (cp >= sc && cp <= ec) covered.add(cp);
          }
        }
      } else if (fmt === 12) {
        if (st + 16 > buf.length) continue;
        const numGroups = buf.readUInt32BE(st + 12);
        const gOff = st + 16;
        for (let g = 0; g < numGroups; g++) {
          const p = gOff + g * 12;
          if (p + 12 > buf.length) break;
          const sc = buf.readUInt32BE(p);
          const ec = buf.readUInt32BE(p + 4);
          for (const cp of codepoints) {
            if (cp >= sc && cp <= ec) covered.add(cp);
          }
        }
      }
    }
    return codepoints.every((cp) => covered.has(cp));
  } catch (_) {
    return false;
  }
}

function readTtfInternalFamilyName(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath) || !/\.(ttf|otf)$/i.test(filePath)) return '';
    const buf = fs.readFileSync(filePath);
    if (buf.length < 12) return '';
    const numTables = buf.readUInt16BE(4);
    let nameOff = -1;
    for (let i = 0; i < numTables; i++) {
      const off = 12 + i * 16;
      if (off + 16 > buf.length) break;
      if (buf.toString('ascii', off, off + 4) === 'name') {
        nameOff = buf.readUInt32BE(off + 8);
        break;
      }
    }
    if (nameOff < 0 || nameOff + 6 > buf.length) return '';
    const count = buf.readUInt16BE(nameOff + 2);
    const strOff = buf.readUInt16BE(nameOff + 4);
    let name16 = '';
    let name1 = '';
    for (let i = 0; i < count; i++) {
      const rec = nameOff + 6 + i * 12;
      if (rec + 12 > buf.length) break;
      const pid = buf.readUInt16BE(rec);
      const lid = buf.readUInt16BE(rec + 4);
      const nid = buf.readUInt16BE(rec + 6);
      const len = buf.readUInt16BE(rec + 8);
      const off2 = buf.readUInt16BE(rec + 10);
      if (nid !== 1 && nid !== 16) continue;
      const start = nameOff + strOff + off2;
      if (start + len > buf.length) continue;
      let s = '';
      if (pid === 3 || pid === 0) {
        const codes = [];
        for (let k = 0; k + 1 < len; k += 2) codes.push(buf.readUInt16BE(start + k));
        s = String.fromCharCode(...codes);
      } else if (pid === 1) {
        s = buf.toString('latin1', start, start + len);
      }
      s = s.trim();
      if (!s) continue;
      if (nid === 16 && (!name16 || (pid === 3 && lid === 0x0409))) name16 = s;
      if (nid === 1 && (!name1 || (pid === 3 && lid === 0x0409))) name1 = s;
    }
    return name16 || name1 || '';
  } catch (_) {
    return '';
  }
}

// 完整俄语 + 乌克兰语核心校验字符集
const CYRILLIC_RU_UK_CPS = Array.from('АЯаяЁёЖжІіЇїЄєҐґ').map((c) => c.charCodeAt(0));
const BUNDLED_CYRILLIC_FONTS = new Set([
  'playfair display', 'oswald', 'fira sans', 'fira sans black', 'rubik',
  'nunito', 'raleway', 'montserrat', 'inter', 'roboto', 'open sans', 'noto sans'
]);

function pickBundledCyrillicStyleFont(originalFamily = '', item = {}) {
  const hint = [
    originalFamily,
    item?.name,
    item?.title,
    item?.category,
    Array.isArray(item?.tags) ? item.tags.join(' ') : (item?.tags || '')
  ].join(' ').toLowerCase();

  if (/(playfair|serif|georgia|times|garamond|crimson|merriweather|cinzel|lora|abril|bodoni|cormorant|script|cursive|hand|brush|kalam|pacifico|lobster|dancing|caveat|vibes|sacred|classic|衬线|优雅|手写|复古|神圣|圣经|金色|典雅)/i.test(hint)) {
    return 'Playfair Display';
  }
  if (/(oswald|anton|bebas|condensed|narrow|impact|league|teko|barlow|fjalla|stint|窄|冲击|标题|海报|大片)/i.test(hint)) {
    return 'Oswald';
  }
  if (/(black|heavy|extra|ultra|archivo|bungee|titan|luckiest|bangers|lilita|fredoka|comic|chunk|fat|粗|黑体|爆款|炸裂|醒目|强对比)/i.test(hint)) {
    return 'Fira Sans Black';
  }
  if (/(rubik|nunito|quicksand|comfortaa|varela|poppins|rounded|soft|cute|圆|温柔|治愈|暖|可爱|童趣)/i.test(hint)) {
    return 'Rubik';
  }
  if (/(montserrat|raleway|josefin|futura|jost|century|modern|现代|时尚|简约)/i.test(hint)) {
    return 'Montserrat';
  }
  return 'Fira Sans';
}

function resolveCyrillicFriendlyFont(rawFamily, item = {}, options = {}) {
  const forceFont = String(options.forceFont || '').trim();
  if (forceFont && forceFont.toLowerCase() !== 'auto') {
    return forceFont;
  }

  const cleanFamily = String(rawFamily || '').split(',')[0].trim().replace(/^['"]|['"]$/g, '') || 'Montserrat';
  const scriptText = String(options.scriptText || '');
  const needCyrillic = /[а-яА-ЯёЁіїєґІЇЄҐ]/.test(scriptText) || options.preferCyrillic !== false;
  const localFonts = Array.isArray(options.localFontFiles) ? options.localFontFiles : [];

  // 1) 若云端下载到了实体 TTF/OTF，检查是否真正覆盖俄语+乌克兰语字形
  const ttfFiles = localFonts.filter((fp) => /\.(ttf|otf)$/i.test(String(fp || '')) && fs.existsSync(fp));
  if (ttfFiles.length > 0) {
    for (const fp of ttfFiles) {
      if (!needCyrillic || ttfSupportsCodepoints(fp, CYRILLIC_RU_UK_CPS)) {
        const internalName = readTtfInternalFamilyName(fp);
        return internalName || cleanFamily;
      }
    }
    // 云端字体确认不含乌/俄语西里尔字形 -> 自动按风格无损平替为内置乌/俄语字体
    return pickBundledCyrillicStyleFont(cleanFamily, item);
  }

  // 2) 若原字体名已经在内置乌/俄语全量字体库中，直接使用
  const lowerClean = cleanFamily.toLowerCase();
  if (BUNDLED_CYRILLIC_FONTS.has(lowerClean)) {
    return cleanFamily;
  }

  // 3) 未知云端字体（或网页仅给 woff2）-> 自动按视觉风格匹配内置全西里尔字体，绝不退回系统丑默认字
  return pickBundledCyrillicStyleFont(cleanFamily, item);
}

function parseCssColorToHexAndAlpha(rawVal, fallbackHex = '') {
  if (rawVal === undefined || rawVal === null) return { hex: fallbackHex, alpha: null };
  let s = '';
  if (Array.isArray(rawVal)) {
    s = String(rawVal[0] || '');
  } else {
    s = String(rawVal).trim();
  }
  if (!s || /^(none|transparent|inherit|initial)$/i.test(s)) return { hex: fallbackHex, alpha: 0 };

  const named = {
    white: '#FFFFFF', black: '#000000', yellow: '#FFFF00', gold: '#FFD700',
    red: '#FF0000', orange: '#FFA500', cyan: '#00FFFF', aqua: '#00FFFF',
    lime: '#00FF00', green: '#00AA00', blue: '#0066FF', pink: '#FF66B2',
    magenta: '#FF00FF', purple: '#9B59B6', silver: '#C0C0C0'
  };
  if (named[s.toLowerCase()]) return { hex: named[s.toLowerCase()], alpha: 1 };

  const rgbaMatch = s.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+))?\s*\)/i);
  if (rgbaMatch) {
    const toH = (v) => Math.max(0, Math.min(255, Math.round(parseFloat(v) || 0))).toString(16).padStart(2, '0').toUpperCase();
    const hex = `#${toH(rgbaMatch[1])}${toH(rgbaMatch[2])}${toH(rgbaMatch[3])}`;
    const a = rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, parseFloat(rgbaMatch[4]))) : 1;
    return { hex, alpha: a };
  }

  // Matches single hex OR first color inside linear-gradient(...) / "#FFD700,#FF6B00"
  const hexMatch = s.match(/#([0-9a-fA-F]{3,8})\b/) || s.match(/^([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
  if (hexMatch) {
    let h = hexMatch[1].toUpperCase();
    if (h.length === 3 || h.length === 4) {
      const expanded = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      const a = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return { hex: `#${expanded}`, alpha: a };
    }
    if (h.length === 8) {
      const a = parseInt(h.slice(6, 8), 16) / 255;
      return { hex: `#${h.slice(0, 6)}`, alpha: a };
    }
    return { hex: `#${h.slice(0, 6)}`, alpha: 1 };
  }
  return { hex: fallbackHex, alpha: null };
}

function mapCloudAnimToAss(animRaw) {
  const a = String(animRaw || '').toLowerCase().trim();
  if (!a || a === 'none' || a === 'static') return 'fade';
  if (a.includes('word_pop_random_pulse')) return 'word_pop_random_pulse';
  if (a.includes('word_pop') || a.includes('word-pop') || a.includes('karaoke_pop')) return 'word_pop_random';
  if (a.includes('pop') || a.includes('bounce') || a.includes('scale') || a.includes('jump') || a.includes('zoom')) return 'pop';
  if (a.includes('slide_up') || a.includes('slideup') || a.includes('rise') || a.includes('float')) return 'slide_up';
  if (a.includes('slide_down') || a.includes('slidedown') || a.includes('drop')) return 'slide_down';
  if (a.includes('slide_left') || a.includes('slideleft')) return 'slide_left';
  if (a.includes('slide_right') || a.includes('slideright')) return 'slide_right';
  if (a.includes('blur') || a.includes('sharp') || a.includes('focus')) return 'blur_sharp';
  if (a.includes('glow') || a.includes('holy') || a.includes('gold') || a.includes('neon') || a.includes('pulse')) return 'holy_glow';
  return 'fade';
}

function convertCloudStyleToSubtitleConfig(item = {}, options = {}) {
  const style = (item && item.style && typeof item.style === 'object') ? item.style : {};
  const raw = (style.raw_style_params && typeof style.raw_style_params === 'object')
    ? style.raw_style_params
    : ((item.raw_style_params && typeof item.raw_style_params === 'object')
      ? item.raw_style_params
      : ((item.params && typeof item.params === 'object') ? item.params : {}));
  const typo = (style.typography && typeof style.typography === 'object') ? style.typography : {};
  const colors = (style.colors && typeof style.colors === 'object') ? style.colors : {};
  const strokeObj = (style.stroke && typeof style.stroke === 'object') ? style.stroke : {};
  const shadowObj = (style.shadow && typeof style.shadow === 'object') ? style.shadow : {};
  const boxObj = (style.box && typeof style.box === 'object')
    ? style.box
    : ((style.background && typeof style.background === 'object') ? style.background : {});
  const effects = (style.effects && typeof style.effects === 'object') ? style.effects : {};
  const layout = (style.layout && typeof style.layout === 'object') ? style.layout : {};
  const animObj = (style.animation && typeof style.animation === 'object') ? style.animation : {};

  // 1) Font family (with full Russian/Ukrainian Cyrillic compatibility & style-matched fallback)
  const rawFontFamily =
    typo.font_family || typo.fontFamily ||
    raw.font_family || raw.fontFamily ||
    style.font_family || style.fontFamily ||
    item.font_family || item.fontFamily || 'Montserrat';
  const resolvedFont = resolveCyrillicFriendlyFont(rawFontFamily, item, options);

  // 2) Size, weight, italic
  const rawSize = Number(raw.fontsize ?? raw.font_size ?? raw.fontSize ?? typo.font_size ?? typo.fontSize ?? style.font_size ?? 72);
  const fontSize = Math.max(40, Math.min(120, Number.isFinite(rawSize) && rawSize > 10 ? rawSize : 72));
  const rawWeight = parseInt(raw.font_weight ?? raw.fontWeight ?? typo.font_weight ?? typo.fontWeight ?? (raw.bold === false ? 400 : 700), 10);
  const fontWeight = Number.isFinite(rawWeight) ? Math.max(100, Math.min(900, rawWeight)) : 700;
  const bold = raw.bold !== false && typo.bold !== false && fontWeight >= 600;
  const italic = Boolean(raw.italic || typo.italic || String(typo.font_style || raw.font_style || '').toLowerCase() === 'italic');

  // 3) Colors (primary text, highlight/active word, outline/stroke, shadow/glow, background box)
  const rawTextColor =
    raw.color_text || raw.primary_color || raw.fill_color || raw.text_color || raw.color ||
    colors.text || colors.primary || colors.fill || colors.gradient ||
    typo.color || typo.fill || style.color_text || style.color || '#FFFFFF';
  const parsedText = parseCssColorToHexAndAlpha(rawTextColor, '#FFFFFF');

  const rawOutlineColor =
    raw.color_outline || raw.outline_color || raw.stroke_color || raw.border_color ||
    strokeObj.color || colors.outline || colors.stroke ||
    typo.stroke_color || style.color_outline || '#000000';
  const parsedOutline = parseCssColorToHexAndAlpha(rawOutlineColor, '#000000');

  const rawHighColor =
    raw.color_high || raw.keyword_color || raw.highlight_color || raw.active_color ||
    raw.high_gradient_colors || colors.highlight || colors.active || colors.accent ||
    style.color_high || '';
  const parsedHigh = parseCssColorToHexAndAlpha(rawHighColor, '');

  const rawShadowColor =
    raw.color_shadow || raw.shadow_color || raw.glow_color ||
    shadowObj.color || effects.glow_color || colors.shadow || '#000000';
  const parsedShadow = parseCssColorToHexAndAlpha(rawShadowColor, '#000000');

  const rawBoxColor =
    raw.color_bg || raw.box_color || raw.bg_color || raw.background_color ||
    boxObj.color || boxObj.bg_color || colors.background || colors.box || '';
  const parsedBox = parseCssColorToHexAndAlpha(rawBoxColor, '#000000');

  const rawBorderW = Number(
    raw.border_width ?? raw.stroke_width ?? raw.outline_width ??
    strokeObj.width ?? typo.stroke_width ?? 4
  );
  const borderWidth = Math.max(0, Math.min(14, Number.isFinite(rawBorderW) ? rawBorderW : 4));
  const useStroke = raw.use_stroke !== false && strokeObj.enabled !== false && borderWidth > 0;

  const rawShadowBlur = Number(
    raw.shadow_blur ?? raw.glow_blur ?? raw.glow_radius ??
    shadowObj.blur ?? effects.shadow_blur ?? effects.glow_blur ?? 4
  );
  const shadowBlur = Math.max(0, Math.min(24, Number.isFinite(rawShadowBlur) ? rawShadowBlur : 4));
  const shadowOffX = Number(raw.shadow_offset_x ?? shadowObj.offset_x ?? shadowObj.x ?? 0) || 0;
  const shadowOffY = Number(raw.shadow_offset_y ?? shadowObj.offset_y ?? shadowObj.y ?? 2) || 2;
  const opacityShadow = raw.opacity_shadow !== undefined
    ? Number(raw.opacity_shadow)
    : (parsedShadow.alpha !== null ? Math.round(parsedShadow.alpha * 255) : 185);

  const useBox = Boolean(
    raw.use_box || raw.box_enabled || raw.dynamic_box || raw.bg_enabled ||
    boxObj.enabled || (rawBoxColor && parsedBox.alpha !== 0 && !/^(none|transparent)$/i.test(String(rawBoxColor)))
  );
  const opacityBg = raw.opacity_bg !== undefined
    ? Math.max(0, Math.min(255, Number(raw.opacity_bg)))
    : (parsedBox.alpha !== null ? Math.round(parsedBox.alpha * 255) : 165);

  // 4) Animation mapping (must output anim_in_type & anim_out_type for reels-subtitle-processor.js!)
  const rawAnimIn =
    raw.anim_in_type || raw.animation_in || raw.animation ||
    animObj.in || animObj.type || effects.animation || style.animation || 'fade';
  const rawAnimOut = raw.anim_out_type || raw.animation_out || animObj.out || 'fade';
  const mappedAnimIn = mapCloudAnimToAss(rawAnimIn);
  const mappedAnimOut = rawAnimOut === 'none' ? 'none' : mapCloudAnimToAss(rawAnimOut);

  const karaokeHighlight = Boolean(
    raw.karaoke_highlight ||
    raw.highlight === 'word-by-word' ||
    raw.highlight_mode === 'word' ||
    effects.karaoke ||
    (parsedHigh.hex && parsedHigh.hex.toUpperCase() !== parsedText.hex.toUpperCase())
  );

  // 5) Position & spacing
  const rawPosY = Number(layout.pos_y_norm ?? layout.pos_y ?? raw.pos_y ?? style.pos_y ?? 0.72);
  const posY = Number.isFinite(rawPosY)
    ? (rawPosY <= 1 ? Math.max(0.15, Math.min(0.88, rawPosY)) : Math.max(240, Math.min(1720, Math.round(rawPosY))))
    : 0.72;
  const rawPosX = Number(layout.pos_x_norm ?? layout.pos_x ?? raw.pos_x ?? 0.5);
  const posX = Number.isFinite(rawPosX) ? rawPosX : 0.5;
  const letterSpacing = Number(raw.letter_spacing ?? typo.letter_spacing ?? 0) || 0;

  // 6) Multi-layer stroke expand (if present in cloud style)
  const strokeExpandEnabled = Boolean(raw.stroke_expand_enabled || effects.stroke_expand);
  const strokeExpandColors = raw.stroke_expand_colors || effects.stroke_expand_colors || '';

  return {
    font_family: resolvedFont,
    fontsize: fontSize,
    font_weight: fontWeight,
    bold,
    italic,
    color_text: parsedText.hex || '#FFFFFF',
    color_outline: parsedOutline.hex || '#000000',
    color_high: parsedHigh.hex || (karaokeHighlight ? '#FFD700' : ''),
    karaoke_highlight: karaokeHighlight,
    use_stroke: useStroke,
    border_width: borderWidth,
    shadow_blur: shadowBlur,
    color_shadow: parsedShadow.hex || '#000000',
    opacity_shadow: Math.max(0, Math.min(255, Number.isFinite(opacityShadow) ? opacityShadow : 185)),
    shadow_offset_x: shadowOffX,
    shadow_offset_y: shadowOffY,
    use_box: useBox,
    color_bg: parsedBox.hex || '#000000',
    opacity_bg: Math.max(0, Math.min(255, Number.isFinite(opacityBg) ? opacityBg : 225)),
    bg_gradient_enabled: Boolean(raw.bg_gradient_enabled || boxObj.gradient || raw.bg_gradient_colors),
    bg_gradient_colors: raw.bg_gradient_colors || boxObj.gradient || '',
    box_radius: Number(raw.box_radius ?? raw.bg_radius ?? boxObj.radius ?? 16),
    box_padding_x: Number(raw.box_padding_x ?? boxObj.padding_x ?? 36),
    box_padding_y: Number(raw.box_padding_y ?? boxObj.padding_y ?? 16),
    text_gradient_enabled: Boolean(raw.text_gradient_enabled || raw.text_gradient_colors),
    text_gradient_colors: raw.text_gradient_colors || '',
    dynamic_box: Boolean(raw.dynamic_box),
    color_high_bg: raw.color_high_bg || '',
    use_underline: Boolean(raw.use_underline || typo.underline),
    stroke_expand_enabled: strokeExpandEnabled,
    ...(strokeExpandColors ? { stroke_expand_colors: strokeExpandColors } : {}),
    pos_x: posX,
    pos_y: posY,
    anim_in_type: mappedAnimIn,
    anim_out_type: mappedAnimOut,
    anim_in_duration: Number(raw.anim_in_duration || animObj.duration || 0.28) || 0.28,
    anim_out_duration: Number(raw.anim_out_duration || 0.22) || 0.22,
    letter_spacing: letterSpacing,
    wrap_width_percent: Number(raw.wrap_width_percent || layout.wrap_width_percent || 88) || 88
  };
}

function buildCloudOverlaySpec(item = {}, localMediaPath = '', slotType = 'element', adj = null, canvasDim = null) {
  if (!localMediaPath || !fs.existsSync(localMediaPath)) return null;
  const id = String(item.id || 'cloud_ov');
  const isImg = /\.(png|jpg|jpeg|webp|gif)$/i.test(localMediaPath);
  const ovType = isImg ? 'image' : 'video';
  const cw = Math.max(320, Number(canvasDim?.w || canvasDim?.width) || 1080);
  const ch = Math.max(320, Number(canvasDim?.h || canvasDim?.height) || 1920);
  const a = (adj && typeof adj === 'object') ? adj : {};
  const dx = Number.isFinite(Number(a.dx)) ? Math.round(Number(a.dx)) : 0;
  const dy = Number.isFinite(Number(a.dy)) ? Math.round(Number(a.dy)) : 0;
  const scaleMult = Number.isFinite(Number(a.scale)) && Number(a.scale) > 0 ? Math.max(0.15, Math.min(3.0, Number(a.scale))) : 1;
  const opNorm = Number.isFinite(Number(a.opacity)) ? Math.max(0.05, Math.min(1, Number(a.opacity))) : 1;
  const opacity255 = Math.round(opNorm * 255);
  const allowedBlends = new Set(['source-over', 'screen', 'lighter', 'lighten', 'multiply', 'overlay']);
  const blendMode = allowedBlends.has(String(a.blendMode || '').toLowerCase()) ? String(a.blendMode).toLowerCase() : 'source-over';

  if (slotType === 'border' || slotType === 'particle') {
    return {
      id: `cloud_${id}`,
      type: ovType,
      content: localMediaPath,
      x: dx,
      y: dy,
      w: cw,
      h: ch,
      scale: Number(scaleMult.toFixed(3)),
      opacity: opacity255,
      start: 0,
      end: 9999,
      blend_mode: blendMode
    };
  }
  const elBox = Math.round(Math.min(cw, ch) * 0.47);
  const defaultX = Math.round((cw - elBox) / 2);
  const defaultY = Math.round(ch * 0.10);
  return {
    id: `cloud_${id}`,
    type: ovType,
    content: localMediaPath,
    x: defaultX + dx,
    y: defaultY + dy,
    w: elBox,
    h: elBox,
    scale: Number((0.72 * scaleMult).toFixed(3)),
    opacity: opacity255,
    start: 0,
    end: 9999,
    blend_mode: blendMode
  };
}

function resolveBinaryPath(binName) {
  const isWin = process.platform === 'win32';
  const exe = isWin ? `${binName}.exe` : binName;
  const platDir = isWin ? 'windows' : (process.platform === 'darwin' ? 'darwin' : 'linux');
  const engineRoot = path.resolve(__dirname, '..');
  const envKey = `${String(binName).toUpperCase()}_PATH`;
  const candidates = [];

  if (process.env[envKey] && fs.existsSync(process.env[envKey])) {
    candidates.push(process.env[envKey]);
  }
  candidates.push(
    path.join(engineRoot, 'vendor', platDir, 'ffmpeg', 'bin', exe),
    path.join(engineRoot, 'vendor', platDir, 'ffmpeg', exe),
    path.join(engineRoot, 'vendor', 'ffmpeg', 'bin', exe),
    path.join(engineRoot, 'vendor', 'ffmpeg', exe)
  );
  if (process.resourcesPath) {
    candidates.push(
      path.join(process.resourcesPath, 'vendor', 'ffmpeg', 'bin', exe),
      path.join(process.resourcesPath, 'vendor', 'ffmpeg', exe),
      path.join(process.resourcesPath, 'app.asar.unpacked', 'videokit-engine', 'vendor', platDir, 'ffmpeg', 'bin', exe)
    );
  }
  if (isWin && process.env.LOCALAPPDATA) {
    candidates.push(
      path.join(process.env.LOCALAPPDATA, 'Programs', 'videokit', 'resources', 'vendor', 'ffmpeg', 'bin', exe),
      path.join(process.env.LOCALAPPDATA, 'Programs', 'videokit', 'resources', 'vendor', 'ffmpeg', exe)
    );
  }
  if (!isWin) {
    candidates.push(
      `/opt/homebrew/opt/ffmpeg-full/bin/${exe}`,
      `/opt/homebrew/bin/${exe}`,
      `/usr/local/bin/${exe}`,
      `/usr/bin/${exe}`
    );
  }
  for (const c of candidates) {
    try {
      if (c && fs.existsSync(c)) return c;
    } catch (_) {}
  }
  return exe;
}

function probeMediaDurationSec(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return 0;
  try {
    const ffprobeBin = resolveBinaryPath('ffprobe');
    const res = spawnSync(
      ffprobeBin,
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { encoding: 'utf8', timeout: 10000, windowsHide: true }
    );
    const val = parseFloat(String(res.stdout || '').trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch (_) {
    return 0;
  }
}

function probeHasAudioStream(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return false;
  try {
    const ffprobeBin = resolveBinaryPath('ffprobe');
    const res = spawnSync(
      ffprobeBin,
      ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', filePath],
      { encoding: 'utf8', timeout: 8000, windowsHide: true }
    );
    return String(res.stdout || '').trim().toLowerCase().includes('audio');
  } catch (_) {
    return false;
  }
}

function detectSpeechRegions(mediaPath, totalDur) {
  if (!mediaPath || !fs.existsSync(mediaPath) || totalDur <= 0.6) return [];
  try {
    const ffmpegBin = resolveBinaryPath('ffmpeg');
    // 使用 -34dB / 0.18s 捕获更细腻的句间换气停顿
    const res = spawnSync(
      ffmpegBin,
      ['-hide_banner', '-i', mediaPath, '-af', 'silencedetect=noise=-34dB:d=0.18', '-f', 'null', '-'],
      { encoding: 'utf8', timeout: 15000, windowsHide: true }
    );
    const stderr = String(res.stderr || '');
    const silences = [];
    let curStart = null;
    for (const line of stderr.split(/\r?\n/)) {
      const mStart = line.match(/silence_start:\s*([0-9.]+)/);
      if (mStart) {
        curStart = parseFloat(mStart[1]);
        continue;
      }
      const mEnd = line.match(/silence_end:\s*([0-9.]+)/);
      if (mEnd) {
        const endVal = parseFloat(mEnd[1]);
        const sVal = curStart !== null ? curStart : 0;
        if (Number.isFinite(sVal) && Number.isFinite(endVal) && endVal > sVal) {
          silences.push({ start: Math.max(0, sVal), end: Math.min(totalDur, endVal) });
        }
        curStart = null;
      }
    }
    if (curStart !== null && curStart < totalDur) {
      silences.push({ start: Math.max(0, curStart), end: totalDur });
    }
    if (silences.length === 0) return [];

    // Invert silence intervals to active speech bursts
    const speech = [];
    let cursor = 0;
    for (const sil of silences) {
      if (sil.start > cursor + 0.08) {
        speech.push({ start: cursor, end: sil.start });
      }
      cursor = Math.max(cursor, sil.end);
    }
    if (totalDur > cursor + 0.08) {
      speech.push({ start: cursor, end: totalDur });
    }
    return speech.filter((r) => (r.end - r.start) >= 0.12);
  } catch (_) {
    return [];
  }
}

function estimateSpokenWeight(line) {
  const s = String(line || '').trim();
  if (!s) return 2;
  // 中文/日文/韩文：按汉字数估算音节
  const cjkMatches = s.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g);
  // 俄语/乌克兰语/拉丁语：按元音音节簇估算发声时长，比纯字符数贴合真实语速
  const vowelClusters = s.match(/[аеёиоуыэюяіїєАЕЁИОУЫЭЮЯІЇЄaeiouyAEIOUYăâêôơưĂÂÊÔƠƯ]+/g);
  const digits = s.match(/\d/g);
  let syllables = (cjkMatches ? cjkMatches.length * 1.15 : 0) + (vowelClusters ? vowelClusters.length : 0) + (digits ? digits.length * 1.2 : 0);
  if (syllables < 1) syllables = Math.max(1, s.replace(/\s+/g, '').length * 0.45);
  const commaPauses = (s.match(/[，,、;；:：—–-]/g) || []).length * 0.65;
  const endPause = /[。！？.!?…]$/.test(s) ? 1.45 : (/[，,、;；]$/.test(s) ? 0.75 : 0);
  return Math.max(1.8, syllables + commaPauses + endPause);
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
    const subParts = s.split(/(?<=[，,、;；:：])\s*/).filter(Boolean);
    let buf = '';
    for (const part of subParts) {
      if (buf && (buf.length + part.length + 1) > maxChars) {
        out.push(buf.trim());
        buf = part;
      } else {
        buf = buf ? (isCjk ? buf + part : `${buf} ${part}`) : part;
      }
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

// 动态规划把字幕句界吸附到真实人声停顿间隙（避免句子横跨静音段漂移）
function alignLinesToSpeechRegionsDP(lines, weights, speechRegions, totalDur) {
  const L = lines.length;
  const R = speechRegions.length;
  if (L === 0 || R === 0) return null;

  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const totalS = speechRegions.reduce((a, r) => a + (r.end - r.start), 0) || 1;

  // 若句子数 >= 发声段数且有多个清晰发声段，用 DP 把每个发声段边界精准吸附到最匹配的句尾
  if (R >= 2 && L >= R && L <= 120 && R <= 80) {
    const prefW = [0];
    for (let i = 0; i < L; i++) prefW.push(prefW[i] + weights[i]);
    const prefS = [0];
    for (let j = 0; j < R; j++) prefS.push(prefS[j] + (speechRegions[j].end - speechRegions[j].start));

    const INF = 1e15;
    const dp = Array.from({ length: R + 1 }, () => new Float64Array(L + 1).fill(INF));
    const prev = Array.from({ length: R + 1 }, () => new Int32Array(L + 1).fill(-1));
    dp[0][0] = 0;

    for (let j = 1; j <= R; j++) {
      const targetFrac = prefS[j] / totalS;
      const segDur = speechRegions[j - 1].end - speechRegions[j - 1].start;
      const regFrac = segDur / totalS;
      for (let i = j; i <= L - (R - j); i++) {
        // 句尾有标点符号的句子在停顿处断开获得额外奖励（惩罚减半）
        const endsWithPunct = /[。！？.!?，,、;；…]$/.test(lines[i - 1]);
        const punctBonus = endsWithPunct ? 0.0 : 0.015;
        for (let p = j - 1; p < i; p++) {
          if (dp[j - 1][p] >= INF / 2) continue;
          const chunkFrac = (prefW[i] - prefW[p]) / totalW;
          const localErr = Math.abs(chunkFrac - regFrac);
          const cumErr = Math.abs((prefW[i] / totalW) - targetFrac) * 0.45;
          const cost = dp[j - 1][p] + localErr + cumErr + punctBonus;
          if (cost < dp[j][i]) {
            dp[j][i] = cost;
            prev[j][i] = p;
          }
        }
      }
    }

    if (dp[R][L] < INF / 2) {
      const cuts = new Array(R + 1);
      cuts[R] = L;
      for (let j = R; j >= 1; j--) {
        cuts[j - 1] = prev[j][cuts[j]];
      }
      const segments = [];
      for (let j = 0; j < R; j++) {
        const i0 = cuts[j];
        const i1 = cuts[j + 1];
        const reg = speechRegions[j];
        const regDur = Math.max(0.2, reg.end - reg.start);
        const subW = weights.slice(i0, i1).reduce((a, b) => a + b, 0) || 1;
        let cur = reg.start;
        for (let i = i0; i < i1; i++) {
          const share = (weights[i] / subW) * regDur;
          const start = Number(cur.toFixed(3));
          const end = i === i1 - 1
            ? Number(Math.max(start + 0.18, reg.end).toFixed(3))
            : Number(Math.max(start + 0.18, Math.min(reg.end, cur + share)).toFixed(3));
          segments.push({ start, end, text: lines[i] });
          cur = end;
        }
      }
      return sanitizeMonotonicSegments(segments);
    }
  }

  // 回退：连续发声区间映射（自动掐掉静音段）
  const mapPos = (sPos) => {
    let acc = 0;
    for (let i = 0; i < speechRegions.length; i++) {
      const r = speechRegions[i];
      const len = r.end - r.start;
      if (sPos <= acc + len || i === speechRegions.length - 1) {
        return Math.min(r.end, r.start + Math.max(0, sPos - acc));
      }
      acc += len;
    }
    return speechRegions[speechRegions.length - 1].end;
  };
  const segments = [];
  let wAcc = 0;
  let prevEnd = 0;
  for (let i = 0; i < L; i++) {
    const s0 = (wAcc / totalW) * totalS;
    wAcc += weights[i];
    const s1 = (wAcc / totalW) * totalS;
    let start = Number(mapPos(s0).toFixed(3));
    if (i > 0 && start < prevEnd) start = prevEnd;
    let end = Number(mapPos(s1).toFixed(3));
    if (end <= start + 0.18) end = Number(Math.min(totalDur, start + 0.25).toFixed(3));
    if (end <= start) end = Number((start + 0.15).toFixed(3));
    segments.push({ start, end, text: lines[i] });
    prevEnd = end;
  }
  return segments;
}

function generateSegmentsFromPlainText(scriptText, mediaPath = '', options = {}) {
  const lines = splitPlainTextIntoLines(scriptText, options);
  if (lines.length === 0) return { segments: [], duration: 0, srt: '', alignedBySilence: false };

  const probedDur = mediaPath ? probeMediaDurationSec(mediaPath) : 0;
  const explicitTargetDur = Number(options.targetDuration) > 0 ? Number(options.targetDuration) : 0;
  const secPerLine = Number(options.secPerLine) > 0 ? Number(options.secPerLine) : 2.6;
  const totalDur = explicitTargetDur > 0.5
    ? explicitTargetDur
    : (probedDur > 0.5 ? probedDur : Math.max(3, lines.length * secPerLine));

  const weights = lines.map((line) => estimateSpokenWeight(line));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  let speechRegions = [];
  if (mediaPath && probedDur > 0.6 && probeHasAudioStream(mediaPath)) {
    speechRegions = detectSpeechRegions(mediaPath, totalDur);
  }

  if (speechRegions.length > 0) {
    const totalSpeechDur = speechRegions.reduce((acc, r) => acc + (r.end - r.start), 0);
    if (totalSpeechDur >= 0.6) {
      const aligned = alignLinesToSpeechRegionsDP(lines, weights, speechRegions, totalDur);
      if (aligned && aligned.length > 0) {
        return {
          segments: aligned,
          duration: Number(totalDur.toFixed(2)),
          srt: segmentsToSrt(aligned),
          alignedBySilence: true
        };
      }
    }
  }

  const leadIn = Math.min(0.18, totalDur * 0.02);
  const usableDur = Math.max(1, totalDur - leadIn - 0.12);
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
    srt: segmentsToSrt(segments),
    alignedBySilence: false
  };
}

// ===== 🎙️ Whisper 毫秒级强制对齐引擎（支持云端 Groq/OpenAI Whisper 或本机 Whisper，保留用户原文拼写） =====
function normAlignToken(str) {
  return String(str || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function tokenSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1.0;
  if (a.includes(b) || b.includes(a)) return 0.78;
  const maxL = Math.max(a.length, b.length);
  if (maxL <= 1) return 0;
  // Simple bigram Dice similarity
  const bg = (s) => {
    const m = new Map();
    for (let i = 0; i < s.length - 1; i++) {
      const k = s.slice(i, i + 2);
      m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  };
  const m1 = bg(a);
  const m2 = bg(b);
  let inter = 0;
  for (const [k, v] of m1.entries()) {
    if (m2.has(k)) inter += Math.min(v, m2.get(k));
  }
  const denom = Math.max(1, (a.length - 1) + (b.length - 1));
  return (2 * inter) / denom;
}

function forceAlignLinesToAsrWords(lines, asrWords, totalDur) {
  if (!Array.isArray(lines) || lines.length === 0 || !Array.isArray(asrWords) || asrWords.length === 0) {
    return null;
  }
  const scriptTokens = [];
  lines.forEach((line, lineIdx) => {
    const toks = String(line).split(/\s+/).filter(Boolean);
    toks.forEach((t) => {
      scriptTokens.push({ raw: t, norm: normAlignToken(t), lineIdx });
    });
  });
  const N = scriptTokens.length;
  const M = asrWords.length;
  if (N === 0 || M === 0) return null;

  const cleanAsr = asrWords.map((w) => ({
    norm: normAlignToken(w.word || w.text || ''),
    start: Math.max(0, Number(w.start) || 0),
    end: Math.max(Number(w.start) || 0, Number(w.end) || (Number(w.start) || 0) + 0.12)
  }));

  // Needleman-Wunsch sequence alignment between user script tokens and Whisper words
  const dp = Array.from({ length: N + 1 }, () => new Float32Array(M + 1));
  const trace = Array.from({ length: N + 1 }, () => new Uint8Array(M + 1)); // 1=diag, 2=up(skip script), 3=left(skip asr)
  const GAP = -0.35;
  for (let i = 1; i <= N; i++) { dp[i][0] = i * GAP; trace[i][0] = 2; }
  for (let j = 1; j <= M; j++) { dp[0][j] = j * GAP; trace[0][j] = 3; }

  for (let i = 1; i <= N; i++) {
    const sn = scriptTokens[i - 1].norm;
    for (let j = 1; j <= M; j++) {
      const sim = tokenSimilarity(sn, cleanAsr[j - 1].norm);
      const matchScore = sim >= 0.45 ? (1.2 * sim) : -0.5;
      const d = dp[i - 1][j - 1] + matchScore;
      const u = dp[i - 1][j] + GAP;
      const l = dp[i][j - 1] + GAP;
      if (d >= u && d >= l) { dp[i][j] = d; trace[i][j] = 1; }
      else if (u >= l) { dp[i][j] = u; trace[i][j] = 2; }
      else { dp[i][j] = l; trace[i][j] = 3; }
    }
  }

  const matched = new Array(N).fill(null);
  let i = N, j = M;
  while (i > 0 || j > 0) {
    const tr = trace[i][j];
    if (tr === 1 && i > 0 && j > 0) {
      if (tokenSimilarity(scriptTokens[i - 1].norm, cleanAsr[j - 1].norm) >= 0.42) {
        matched[i - 1] = cleanAsr[j - 1];
      }
      i--; j--;
    } else if (tr === 2 && i > 0) {
      i--;
    } else if (j > 0) {
      j--;
    } else {
      break;
    }
  }

  // Interpolate unmatched script tokens linearly between nearest anchor words
  const timedTokens = matched.map((m, idx) => m ? { word: scriptTokens[idx].raw, start: m.start, end: m.end, lineIdx: scriptTokens[idx].lineIdx } : null);
  const firstAnchor = timedTokens.findIndex(Boolean);
  if (firstAnchor < 0) return null;

  let k = 0;
  while (k < N) {
    if (timedTokens[k]) { k++; continue; }
    const startGap = k;
    while (k < N && !timedTokens[k]) k++;
    const endGap = k - 1;
    const count = endGap - startGap + 1;
    const prevT = startGap > 0 ? timedTokens[startGap - 1].end : Math.max(0, cleanAsr[0].start);
    const nextT = k < N ? timedTokens[k].start : Math.max(prevT + 0.3 * count, cleanAsr[M - 1].end || totalDur);
    const span = Math.max(0.12 * count, nextT - prevT);
    const step = span / count;
    for (let g = 0; g < count; g++) {
      const idx = startGap + g;
      timedTokens[idx] = {
        word: scriptTokens[idx].raw,
        start: Number((prevT + g * step).toFixed(3)),
        end: Number((prevT + (g + 1) * step).toFixed(3)),
        lineIdx: scriptTokens[idx].lineIdx
      };
    }
  }

  // Group back into user's exact lines with real word-level timestamps!
  const segments = [];
  let prevEnd = 0;
  for (let li = 0; li < lines.length; li++) {
    const lWords = timedTokens.filter((w) => w && w.lineIdx === li);
    if (lWords.length === 0) continue;
    let start = Math.max(prevEnd, lWords[0].start);
    let end = Math.max(start + 0.18, lWords[lWords.length - 1].end);
    const normWords = lWords.map((w) => ({
      word: w.word,
      start: Number(Math.max(start, w.start).toFixed(3)),
      end: Number(Math.min(end, Math.max(w.start + 0.05, w.end)).toFixed(3))
    }));
    segments.push({
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      text: lines[li],
      words: normWords
    });
    prevEnd = end;
  }
  return segments.length > 0 ? segments : null;
}

function detectWhisperLanguageHint(scriptText = '') {
  const s = String(scriptText || '');
  if (!s.trim()) return '';
  if (/[іїєґІЇЄҐ]/.test(s)) return 'uk';
  if (/[а-яА-ЯёЁ]/.test(s)) return 'ru';
  if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
  if (/[äöüßÄÖÜ]/.test(s)) return 'de';
  if (/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(s)) return 'pl';
  if (/[ñ¿¡]/.test(s)) return 'es';
  return '';
}

let _whisperApiRoundRobinCursor = 0;

function collectWhisperApiCandidates(whisperCfg = {}) {
  const mode = String(whisperCfg.mode || 'offline').toLowerCase();
  const pool = Array.isArray(whisperCfg.apiPool) ? whisperCfg.apiPool : [];
  const list = [];
  for (const item of pool) {
    if (!item || item.enabled === false) continue;
    const key = String(item.apiKey || '').trim();
    if (!key) continue;
    const prov = String(item.provider || 'groq').toLowerCase();
    // If user explicitly picked a specific cloud provider (groq/openai/custom), prefer matching entries first, then fallback to others
    list.push({
      id: item.id || '',
      name: String(item.name || prov.toUpperCase()),
      provider: prov,
      apiKey: key,
      baseUrl: String(item.baseUrl || '').trim(),
      model: String(item.model || '').trim(),
      priority: (mode === 'multi_api' || prov === mode) ? 0 : 1
    });
  }
  const legacyKey = String(whisperCfg.apiKey || '').trim();
  if (legacyKey && !list.some((x) => x.apiKey === legacyKey)) {
    const prov = ['groq', 'openai', 'custom'].includes(mode) ? mode : 'groq';
    list.push({
      id: 'legacy_primary',
      name: `主 Key (${prov.toUpperCase()})`,
      provider: prov,
      apiKey: legacyKey,
      baseUrl: String(whisperCfg.baseUrl || '').trim(),
      model: String(whisperCfg.model || '').trim(),
      priority: 0
    });
  }
  if (list.length <= 1) return list;
  // Sort by priority group, then rotate within priority 0 for round-robin load balancing!
  const p0 = list.filter((x) => x.priority === 0);
  const p1 = list.filter((x) => x.priority !== 0);
  if (p0.length > 1) {
    const shift = (_whisperApiRoundRobinCursor++) % p0.length;
    return [...p0.slice(shift), ...p0.slice(0, shift), ...p1];
  }
  return [...p0, ...p1];
}

async function transcribeAudioViaSingleWhisperEndpoint(uploadPath, fileBuf, entry, scriptHint = '') {
  const prov = String(entry.provider || 'groq').toLowerCase();
  const apiKey = String(entry.apiKey || '').trim();
  let endpoint = String(entry.baseUrl || '').trim();
  let model = String(entry.model || '').trim();
  if (prov === 'groq') {
    endpoint = endpoint || 'https://api.groq.com/openai/v1/audio/transcriptions';
    model = model || 'whisper-large-v3-turbo';
  } else if (prov === 'openai') {
    endpoint = endpoint || 'https://api.openai.com/openai/v1/audio/transcriptions';
    model = model || 'whisper-1';
  } else {
    endpoint = endpoint || 'https://api.openai.com/v1/audio/transcriptions';
    model = model || 'whisper-1';
  }
  if (prov === 'openai' && endpoint.includes('/openai/v1/')) {
    endpoint = 'https://api.openai.com/v1/audio/transcriptions';
  }
  if (!endpoint.endsWith('/audio/transcriptions')) {
    endpoint = endpoint.replace(/\/+$/, '') + '/audio/transcriptions';
  }

  const boundary = `veloxWhisper${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
  const parts = [];
  const addField = (name, val) => {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${val}\r\n`, 'utf8'));
  };
  addField('model', model);
  addField('response_format', 'verbose_json');
  addField('timestamp_granularities[]', 'word');
  addField('timestamp_granularities[]', 'segment');
  const langHint = detectWhisperLanguageHint(scriptHint);
  if (langHint) addField('language', langHint);
  if (scriptHint) addField('prompt', String(scriptHint).slice(0, 220));
  const fname = path.basename(uploadPath);
  parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fname}"\r\nContent-Type: audio/mpeg\r\n\r\n`, 'utf8'));
  parts.push(fileBuf);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));
  const bodyBuf = Buffer.concat(parts);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 50000);
  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`
      },
      body: bodyBuf
    });
    clearTimeout(timer);
    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      return { error: `[${entry.name}] HTTP ${resp.status} ${errTxt.slice(0, 90)}` };
    }
    const json = await resp.json().catch(() => null);
    if (!json) return { error: `[${entry.name}] 返回 JSON 无效` };
    const words = [];
    if (Array.isArray(json.words) && json.words.length > 0) {
      words.push(...json.words);
    } else if (Array.isArray(json.segments)) {
      for (const seg of json.segments) {
        if (Array.isArray(seg.words) && seg.words.length > 0) words.push(...seg.words);
        else if (seg.text) {
          const toks = String(seg.text).trim().split(/\s+/).filter(Boolean);
          const s0 = Number(seg.start) || 0;
          const e0 = Math.max(s0 + 0.1, Number(seg.end) || s0 + 1);
          const step = (e0 - s0) / Math.max(1, toks.length);
          toks.forEach((tk, idx) => words.push({ word: tk, start: s0 + idx * step, end: s0 + (idx + 1) * step }));
        }
      }
    }
    return { words, segments: Array.isArray(json.segments) ? json.segments : [], text: String(json.text || ''), usedApi: entry.name };
  } catch (err) {
    clearTimeout(timer);
    return { error: `[${entry.name}] ${err?.message || err}` };
  }
}

async function transcribeAudioViaWhisperApi(audioPath, whisperCfg = {}, scriptHint = '') {
  const candidates = collectWhisperApiCandidates(whisperCfg);
  if (candidates.length === 0) {
    return { error: '未配置任何可用的 Whisper 云端 API Key（请在「🎙️ 人声对齐 / 多API」中添加）' };
  }

  const ffmpegBin = resolveBinaryPath('ffmpeg');
  const tmpMp3 = path.join(require('os').tmpdir(), `velox_asr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp3`);
  try {
    const conv = spawnSync(
      ffmpegBin,
      ['-y', '-hide_banner', '-loglevel', 'error', '-i', audioPath, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', tmpMp3],
      { timeout: 30000, windowsHide: true }
    );
    const uploadPath = (conv.status === 0 && fs.existsSync(tmpMp3) && fs.statSync(tmpMp3).size > 200) ? tmpMp3 : audioPath;
    const fileBuf = fs.readFileSync(uploadPath);

    const errors = [];
    for (const cand of candidates) {
      const res = await transcribeAudioViaSingleWhisperEndpoint(uploadPath, fileBuf, cand, scriptHint);
      if (res && !res.error && (res.words?.length || res.segments?.length)) {
        return res;
      }
      errors.push(res?.error || `[${cand.name}] 无返回结果`);
    }
    return { error: `全部 ${candidates.length} 个 Whisper API 均调用失败：${errors.join('；').slice(0, 220)}` };
  } catch (err) {
    return { error: `Whisper 音频预处理失败: ${err?.message || err}` };
  } finally {
    try { if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3); } catch (_) {}
  }
}

function findExecutableCrossPlatform(names = []) {
  const isWin = process.platform === 'win32';
  const locator = isWin ? 'where' : 'which';
  for (const c of names) {
    if (!c) continue;
    if (c.includes('/') || c.includes('\\')) {
      if (fs.existsSync(c)) return c;
    } else {
      try {
        const probe = spawnSync(locator, [c], { encoding: 'utf8', timeout: 3000, windowsHide: true });
        if (probe.status === 0 && probe.stdout && probe.stdout.trim()) {
          const hit = probe.stdout.trim().split(/\r?\n/)[0].trim();
          if (hit) return hit;
        }
      } catch (_) {}
    }
  }
  return '';
}

function detectLocalWhisperEnvironment() {
  const isWin = process.platform === 'win32';
  const isMac = process.platform === 'darwin';
  const platformLabel = isWin ? 'Windows' : (isMac ? 'macOS' : 'Linux');

  const binCandidates = isWin
    ? [
        'faster-whisper-xxl.exe',
        'faster-whisper.exe',
        'whisper-cli.exe',
        'whisper.exe',
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312', 'Scripts', 'whisper.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python311', 'Scripts', 'whisper.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python310', 'Scripts', 'whisper.exe')
      ]
    : [
        '/opt/homebrew/bin/mlx_whisper',
        '/opt/homebrew/bin/whisper-cli',
        '/opt/homebrew/bin/whisper',
        '/usr/local/bin/whisper-cli',
        '/usr/local/bin/whisper',
        'mlx_whisper',
        'faster-whisper',
        'whisper-cli',
        'whisper'
      ];

  const foundBin = findExecutableCrossPlatform(binCandidates);
  if (foundBin) {
    const low = path.basename(foundBin).toLowerCase();
    const kind = low.includes('mlx') ? 'mlx_whisper' : (low.includes('faster') ? 'faster_whisper_cli' : (low.includes('whisper-cli') ? 'whisper_cpp' : 'openai_whisper_cli'));
    return { available: true, platform: platformLabel, kind, bin: foundBin, pythonBin: '' };
  }

  // Fallback: check Python faster_whisper or openai-whisper module (works cleanly on both Windows & Mac)
  const pyBin = findExecutableCrossPlatform(isWin ? ['python.exe', 'py.exe', 'python'] : ['/opt/homebrew/bin/python3', '/usr/local/bin/python3', 'python3', 'python']);
  if (pyBin) {
    for (const [mod, kind] of [['faster_whisper', 'python_faster_whisper'], ['whisper', 'python_openai_whisper']]) {
      try {
        const chk = spawnSync(pyBin, ['-c', `import ${mod}; print("OK")`], { encoding: 'utf8', timeout: 5000, windowsHide: true });
        if (chk.status === 0 && String(chk.stdout || '').includes('OK')) {
          return { available: true, platform: platformLabel, kind, bin: '', pythonBin: pyBin };
        }
      } catch (_) {}
    }
  }

  return {
    available: false,
    platform: platformLabel,
    kind: 'none',
    bin: '',
    pythonBin: pyBin || '',
    installHint: isWin
      ? 'Windows 推荐运行：pip install faster-whisper（或直接使用 Groq 云端免安装）'
      : 'Mac 推荐运行：pip3 install mlx-whisper 或 pip3 install faster-whisper（或直接用 Groq 云端）'
  };
}

function transcribeAudioViaLocalWhisper(audioPath, scriptHint = '') {
  const envInfo = detectLocalWhisperEnvironment();
  if (!envInfo.available) return { error: '本机未安装 Whisper (faster-whisper / whisper-cli)，请安装或改用 Groq 云端并填写 Key' };
  const langHint = detectWhisperLanguageHint(scriptHint);

  const outDir = path.join(require('os').tmpdir(), `velox_lw_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`);
  fs.mkdirSync(outDir, { recursive: true });
  try {
    // 1) Python faster_whisper (Windows & Mac 通用推荐，CPU/GPU 自动加速)
    if (envInfo.kind === 'python_faster_whisper' && envInfo.pythonBin) {
      const outJson = path.join(outDir, 'fw_out.json');
      const pyScript = [
        'import json, sys',
        'from faster_whisper import WhisperModel',
        'audio_p, out_p = sys.argv[1], sys.argv[2]',
        'model = WhisperModel("small", device="auto", compute_type="int8")',
        'lang_arg = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] else None',
        'segs_iter, _ = model.transcribe(audio_p, word_timestamps=True, language=lang_arg)',
        'segs = []',
        'for s in segs_iter:',
        '  ws = [{"word": w.word, "start": float(w.start), "end": float(w.end)} for w in (s.words or [])]',
        '  segs.append({"start": float(s.start), "end": float(s.end), "text": s.text, "words": ws})',
        'open(out_p, "w", encoding="utf-8").write(json.dumps({"segments": segs}, ensure_ascii=False))'
      ].join('\n');
      const r = spawnSync(envInfo.pythonBin, ['-c', pyScript, audioPath, outJson, langHint || ''], { encoding: 'utf8', timeout: 180000, windowsHide: true });
      if (r.status === 0 && fs.existsSync(outJson)) {
        const parsed = JSON.parse(fs.readFileSync(outJson, 'utf8'));
        const words = [];
        for (const seg of (parsed.segments || [])) {
          for (const w of (seg.words || [])) words.push({ word: w.word || '', start: Number(w.start) || 0, end: Number(w.end) || 0 });
        }
        return { words, segments: parsed.segments || [] };
      }
      return null;
    }

    // 2) Python openai-whisper module (Windows & Mac 通用)
    if (envInfo.kind === 'python_openai_whisper' && envInfo.pythonBin) {
      const r = spawnSync(
        envInfo.pythonBin,
        ['-m', 'whisper', audioPath, '--output_format', 'json', '--word_timestamps', 'True', '--output_dir', outDir, '--model', 'small'],
        { encoding: 'utf8', timeout: 180000, windowsHide: true }
      );
      if (r.status !== 0) return null;
    } else if (envInfo.bin) {
      // 3) Native CLI binaries (mlx_whisper / openai whisper / faster-whisper)
      const args = envInfo.kind === 'mlx_whisper'
        ? [audioPath, '--output-format', 'json', '--word-timestamps', 'True', '--output-dir', outDir]
        : [audioPath, '--output_format', 'json', '--word_timestamps', 'True', '--output_dir', outDir, '--model', 'small'];
      const r = spawnSync(envInfo.bin, args, { encoding: 'utf8', timeout: 180000, windowsHide: true });
      if (r.status !== 0) return null;
    } else {
      return null;
    }

    const jsonFile = fs.readdirSync(outDir).find((f) => f.endsWith('.json'));
    if (!jsonFile) return null;
    const parsed = JSON.parse(fs.readFileSync(path.join(outDir, jsonFile), 'utf8'));
    const words = [];
    for (const seg of (parsed.segments || [])) {
      if (Array.isArray(seg.words)) {
        for (const w of seg.words) words.push({ word: w.word || w.text || '', start: Number(w.start) || 0, end: Number(w.end) || 0 });
      }
    }
    return { words, segments: parsed.segments || [] };
  } catch (_) {
    return null;
  } finally {
    try { fs.rmSync(outDir, { recursive: true, force: true }); } catch (_) {}
  }
}

async function alignScriptWithWhisper(scriptText, mediaPath, options = {}) {
  const whisperCfg = options.whisperCfg || {};
  const mode = String(whisperCfg.mode || 'offline');
  if (mode === 'offline' || !mediaPath || !fs.existsSync(mediaPath) || !probeHasAudioStream(mediaPath)) {
    return null;
  }
  let asr = null;
  if (mode === 'local_whisper') {
    asr = transcribeAudioViaLocalWhisper(mediaPath, scriptText);
    if ((!asr || asr.error) && collectWhisperApiCandidates(whisperCfg).length > 0) {
      asr = await transcribeAudioViaWhisperApi(mediaPath, { ...whisperCfg, mode: 'multi_api' }, scriptText);
    }
  } else if (mode === 'multi_api' || mode === 'groq' || mode === 'openai' || mode === 'custom') {
    asr = await transcribeAudioViaWhisperApi(mediaPath, whisperCfg, scriptText);
  }
  if (asr && asr.error) return { error: asr.error, segments: [] };
  if (!asr || (!asr.words?.length && !asr.segments?.length)) return { error: 'Whisper 未能从音轨中识别出有效人声词段', segments: [] };

  const totalDur = probeMediaDurationSec(mediaPath) || 8;
  const cleanScript = String(scriptText || '').trim();
  if (cleanScript) {
    const lines = splitPlainTextIntoLines(cleanScript, options);
    const forced = forceAlignLinesToAsrWords(lines, asr.words, totalDur);
    if (forced && forced.length > 0) {
      return {
        segments: forced,
        duration: Number(totalDur.toFixed(2)),
        srt: segmentsToSrt(forced),
        alignedByWhisper: true
      };
    }
  } else if (Array.isArray(asr.segments) && asr.segments.length > 0) {
    // 留空文案时，若开启了 Whisper 自动听写，直接用识别出的精准分段字幕
    const autoSegs = asr.segments
      .map((s) => ({
        start: Number(Math.max(0, Number(s.start) || 0).toFixed(3)),
        end: Number(Math.max((Number(s.start) || 0) + 0.2, Number(s.end) || 0).toFixed(3)),
        text: String(s.text || '').trim(),
        words: Array.isArray(s.words) ? s.words.map((w) => ({ word: String(w.word || '').trim(), start: Number(w.start) || 0, end: Number(w.end) || 0 })) : undefined
      }))
      .filter((s) => s.text);
    const cleanAutoSegs = sanitizeMonotonicSegments(autoSegs);
    if (cleanAutoSegs.length > 0) {
      return {
        segments: cleanAutoSegs,
        duration: Number(totalDur.toFixed(2)),
        srt: segmentsToSrt(cleanAutoSegs),
        alignedByWhisper: true
      };
    }
  }
  return null;
}

function formatSrtTime(sec) {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function sanitizeMonotonicSegments(rawSegs = []) {
  if (!Array.isArray(rawSegs) || rawSegs.length === 0) return [];
  const out = [];
  for (let i = 0; i < rawSegs.length; i += 1) {
    const s = rawSegs[i];
    if (!s) continue;
    const text = String(s.text || '').trim();
    if (!text) continue;
    let st = Number(s.start);
    let en = Number(s.end);
    if (!Number.isFinite(st) || st < 0) st = out.length > 0 ? out[out.length - 1].end + 0.02 : 0;
    if (!Number.isFinite(en) || en <= st) en = st + 0.6;
    let words = Array.isArray(s.words) ? s.words.map((w) => ({ ...w })) : undefined;
    if (out.length > 0) {
      const prev = out[out.length - 1];
      if (st < prev.end - 0.001) {
        const overlap = prev.end - st;
        const origDur = Math.max(0.35, Math.min(6.0, en - st));
        if (overlap <= 1.5 && (st - prev.start) >= 0.25) {
          prev.end = Number(st.toFixed(3));
        } else {
          const shift = (prev.end + 0.02) - st;
          st = prev.end + 0.02;
          en = Math.max(st + 0.25, en > st ? en : st + origDur);
          if (Array.isArray(words)) {
            words = words.map((w) => {
              const ws = Number.isFinite(Number(w.start)) ? Number(w.start) + shift : st;
              const we = Number.isFinite(Number(w.end)) ? Number(w.end) + shift : ws + 0.1;
              return { ...w, start: Number(Math.max(st, Math.min(en, ws)).toFixed(3)), end: Number(Math.max(st, Math.min(en, Math.max(ws + 0.04, we))).toFixed(3)) };
            });
          }
        }
      }
    }
    const cleanStart = Number(st.toFixed(3));
    const cleanEnd = Number(Math.max(cleanStart + 0.15, en).toFixed(3));
    out.push({ start: cleanStart, end: cleanEnd, text, ...(words ? { words } : {}) });
  }
  return out;
}

function parseSrtFileToSegments(srtPath) {
  if (!srtPath || !fs.existsSync(srtPath)) return [];
  try {
    const raw = fs.readFileSync(srtPath, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!raw) return [];
    const blocks = raw.split(/\n{2,}/);
    const timeRe = /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/;
    const toSec = (h, m, s, ms) => parseInt(h, 10) * 3600 + parseInt(m, 10) * 60 + parseInt(s, 10) + parseInt(String(ms).padEnd(3, '0'), 10) / 1000;
    const out = [];
    for (const blk of blocks) {
      const lines = blk.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) continue;
      let tIdx = timeRe.test(lines[0]) ? 0 : (timeRe.test(lines[1]) ? 1 : -1);
      if (tIdx < 0) continue;
      const m = lines[tIdx].match(timeRe);
      if (!m) continue;
      const start = toSec(m[1], m[2], m[3], m[4]);
      const end = toSec(m[5], m[6], m[7], m[8]);
      const text = lines.slice(tIdx + 1).join('\n').trim();
      if (text && end > start) out.push({ start, end, text });
    }
    return sanitizeMonotonicSegments(out);
  } catch (_) {
    return [];
  }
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

async function ensureCloudEngineScripts(baseUrl, cacheDir) {
  const base = normalizeBaseUrl(baseUrl);
  const hostTag = getHostTag(base);
  const engDir = path.join(cacheDir, 'engines');
  fs.mkdirSync(engDir, { recursive: true });

  const isValidJsScript = (txt) => {
    const trimmed = String(txt || '').trim();
    if (trimmed.length < 200) return false;
    // 防止 Cloudflare SPA 返回 200 HTML 页面污染脚本缓存
    if (trimmed.startsWith('<') || /^<!doctype\s+html/i.test(trimmed) || /^<html/i.test(trimmed)) return false;
    return true;
  };

  const fetchCachedScript = async (relPath, localName) => {
    const dest = path.join(engDir, `${hostTag}__${localName}`);
    if (fs.existsSync(dest)) {
      try {
        const existing = fs.readFileSync(dest, 'utf8');
        if (isValidJsScript(existing)) {
          return { path: dest, size: existing.length };
        }
        try { fs.unlinkSync(dest); } catch (_) {}
      } catch (_) {}
    }
    const candidates = [
      `${base}${relPath}`,
      `${DEFAULT_CLOUD_BASE}${relPath}`,
      `https://mmreels-studio.mmreels-studio.workers.dev${relPath}`
    ];
    for (const u of candidates) {
      try {
        const buf = await httpGetBuffer(u, 35000);
        const text = buf.toString('utf8');
        if (isValidJsScript(text)) {
          const tmp = `${dest}.tmp_${Date.now()}`;
          fs.writeFileSync(tmp, text, 'utf8');
          fs.renameSync(tmp, dest);
          return { path: dest, size: text.length };
        }
      } catch (_) {}
    }
    return { path: '', size: 0 };
  };

  const [adventInfo, vkInfo, aeInfo] = await Promise.all([
    fetchCachedScript('/advent/player.js', 'advent_player.js'),
    fetchCachedScript('/vk-kernel/vk-kernel.bundle.min.js', 'vk_kernel.bundle.min.js'),
    fetchCachedScript('/vk-kernel/reels-ae-typography.js', 'reels_ae_typography.js')
  ]);

  return {
    baseUrl: base,
    adventPlayerPath: adventInfo.path,
    adventPlayerSize: adventInfo.size,
    vkKernelPath: vkInfo.path,
    vkKernelSize: vkInfo.size,
    reelsAePath: aeInfo.path,
    reelsAeSize: aeInfo.size
  };
}


function computeAsrScriptMatchScore(asrWords = [], scriptText = '') {
  const cleanScript = String(scriptText || '').trim();
  if (!cleanScript || !Array.isArray(asrWords) || asrWords.length === 0) return 0;
  const sToks = cleanScript.split(/\s+/).map(normAlignToken).filter((t) => t.length >= 2);
  const aToks = asrWords.map((w) => normAlignToken(w.word || w.text || '')).filter((t) => t.length >= 2);
  if (sToks.length === 0 || aToks.length === 0) return 0;

  // Token-level soft overlap (exact + fuzzy >= 0.72) in both directions -> F1-like similarity in [0, 1]
  let hitsS = 0;
  for (const st of sToks) {
    let best = 0;
    for (const at of aToks) {
      if (st === at) { best = 1; break; }
      const sim = tokenSimilarity(st, at);
      if (sim > best) best = sim;
    }
    if (best >= 0.72) hitsS += best;
  }
  let hitsA = 0;
  for (const at of aToks) {
    let best = 0;
    for (const st of sToks) {
      if (at === st) { best = 1; break; }
      const sim = tokenSimilarity(at, st);
      if (sim > best) best = sim;
    }
    if (best >= 0.72) hitsA += best;
  }
  const prec = hitsS / sToks.length;
  const rec = hitsA / aToks.length;
  if (prec + rec === 0) return 0;
  return (2 * prec * rec) / (prec + rec);
}

function buildSegmentsFromAsrTranscript(asr, totalDur = 8) {
  if (!asr) return { scriptText: '', segments: [] };
  const rawSegs = Array.isArray(asr.segments) ? asr.segments : [];
  const rawWords = Array.isArray(asr.words) ? asr.words : [];
  const segments = [];

  if (rawWords.length > 0) {
    let curWords = [];
    const flushWords = () => {
      if (curWords.length === 0) return;
      const start = Math.max(0, Number(curWords[0].start) || 0);
      const end = Math.max(start + 0.2, Number(curWords[curWords.length - 1].end) || start + 0.4);
      const text = curWords.map((w) => String(w.word || w.text || '').trim()).filter(Boolean).join(' ').replace(/\s+([.,!?;:，。！？；：])/g, '$1').trim();
      if (text) {
        segments.push({
          start: Number(start.toFixed(3)),
          end: Number(end.toFixed(3)),
          text,
          words: curWords.map((w) => ({
            word: String(w.word || w.text || '').trim(),
            start: Number(Math.max(start, Number(w.start) || start).toFixed(3)),
            end: Number(Math.min(end, Math.max((Number(w.start) || start) + 0.05, Number(w.end) || end)).toFixed(3))
          }))
        });
      }
      curWords = [];
    };

    for (let i = 0; i < rawWords.length; i += 1) {
      const w = rawWords[i];
      const tok = String(w.word || w.text || '').trim();
      if (!tok) continue;
      curWords.push(w);
      const joined = curWords.map((x) => String(x.word || x.text || '').trim()).join(' ');
      const dur = (Number(w.end) || 0) - (Number(curWords[0].start) || 0);
      const nextStart = (i + 1 < rawWords.length) ? (Number(rawWords[i + 1].start) || Number(w.end) || 0) : (Number(w.end) || 0);
      const gap = nextStart - (Number(w.end) || 0);
      if (/[.!?。！？;]$/.test(tok) && joined.length >= 6) flushWords();
      else if (/[,，、:：]$/.test(tok) && (joined.length >= 18 || dur >= 2.2)) flushWords();
      else if (gap >= 0.45 && joined.length >= 8) flushWords();
      else if (joined.length >= 34 || dur >= 3.6) flushWords();
    }
    flushWords();
  } else if (rawSegs.length > 0) {
    for (const s of rawSegs) {
      const text = String(s.text || '').trim();
      if (!text) continue;
      const start = Math.max(0, Number(s.start) || 0);
      const end = Math.max(start + 0.25, Number(s.end) || start + 1);
      segments.push({ start: Number(start.toFixed(3)), end: Number(end.toFixed(3)), text });
    }
  }

  const cleanSegments = sanitizeMonotonicSegments(segments);
  const scriptText = cleanSegments.map((s) => s.text).join('\n').trim() || String(asr.text || '').trim();
  return { scriptText, segments: cleanSegments };
}

async function crossMatchAndPreAlignRows(rows = [], options = {}) {
  const whisperCfg = options.whisperCfg || { mode: 'offline' };
  const mode = String(whisperCfg.mode || 'offline').toLowerCase();
  const hasApiKeys = collectWhisperApiCandidates(whisperCfg).length > 0;
  const allowCrossMatch = options.allowCrossMatch !== false;
  const useWhisper = (mode !== 'offline') || hasApiKeys;

  const rowAsr = new Array(rows.length).fill(null);
  const rowDur = new Array(rows.length).fill(0);
  const warnings = [];
  let asrSuccessCount = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const mediaPath = String(r.resolvedAudioPath || '').trim();
    if (!mediaPath || !fs.existsSync(mediaPath)) continue;
    rowDur[i] = probeMediaDurationSec(mediaPath) || 8;
    if (!useWhisper) continue;
    let asr = null;
    if (mode === 'local_whisper') {
      asr = transcribeAudioViaLocalWhisper(mediaPath, '');
      if ((!asr || asr.error) && hasApiKeys) {
        asr = await transcribeAudioViaWhisperApi(mediaPath, { ...whisperCfg, mode: 'multi_api' }, '');
      }
    } else {
      asr = await transcribeAudioViaWhisperApi(mediaPath, { ...whisperCfg, mode: (hasApiKeys && mode === 'offline') ? 'multi_api' : mode }, '');
    }
    if (asr && !asr.error && ((Array.isArray(asr.words) && asr.words.length > 0) || (Array.isArray(asr.segments) && asr.segments.length > 0))) {
      if (!Array.isArray(asr.words) || asr.words.length === 0) {
        asr.words = [];
        for (const seg of (asr.segments || [])) {
          const toks = String(seg.text || '').trim().split(/\s+/).filter(Boolean);
          const s0 = Number(seg.start) || 0;
          const e0 = Math.max(s0 + 0.15, Number(seg.end) || s0 + 1);
          const step = (e0 - s0) / Math.max(1, toks.length);
          toks.forEach((tk, idx) => asr.words.push({ word: tk, start: s0 + idx * step, end: s0 + (idx + 1) * step }));
        }
      }
      rowAsr[i] = asr;
      asrSuccessCount += 1;
    } else if (asr && asr.error) {
      warnings.push(`第 ${r.displayIndex || (i + 1)} 行: ${asr.error}`);
    }
  }

  const scriptPool = rows.map((r, idx) => ({
    origIdx: idx,
    scriptText: String(r.scriptText || '').trim(),
    zhScriptText: String(r.zhScriptText || '').trim(),
    srtPath: String(r.srtPath || '').trim()
  }));

  const assignedScriptIdx = rows.map((_, i) => i);
  const matchScores = rows.map(() => 0);
  const needsAutoTranscribe = rows.map(() => false);
  const swaps = [];
  let transcribedCount = 0;

  if (allowCrossMatch && asrSuccessCount > 0) {
    const audioIndices = rows.map((_, i) => i).filter((i) => rowAsr[i] && rowAsr[i].words.length > 0);
    const scriptIndices = scriptPool.map((_, j) => j).filter((j) => scriptPool[j].scriptText.length > 0);

    const pairs = [];
    const selfScore = new Map();
    for (const ai of audioIndices) {
      let bestForAudio = 0;
      for (const sj of scriptIndices) {
        const score = computeAsrScriptMatchScore(rowAsr[ai].words, scriptPool[sj].scriptText);
        if (ai === sj) selfScore.set(ai, score);
        if (score > bestForAudio) bestForAudio = score;
        pairs.push({ ai, sj, score });
      }
      if (bestForAudio < 0.32) needsAutoTranscribe[ai] = true;
    }

    pairs.sort((a, b) => (b.score + (b.ai === b.sj ? 0.04 : 0)) - (a.score + (a.ai === a.sj ? 0.04 : 0)));

    const usedAudio = new Set();
    const usedScript = new Set();
    const matchedMap = new Map();

    for (const p of pairs) {
      if (usedAudio.has(p.ai) || usedScript.has(p.sj)) continue;
      if (p.score < 0.32) break;
      usedAudio.add(p.ai);
      usedScript.add(p.sj);
      matchedMap.set(p.ai, p);
      needsAutoTranscribe[p.ai] = false;
    }

    const remainingScripts = [];
    for (let j = 0; j < rows.length; j += 1) {
      if (!usedScript.has(j)) remainingScripts.push(j);
    }

    let remPtr = 0;
    for (let i = 0; i < rows.length; i += 1) {
      if (matchedMap.has(i)) {
        const m = matchedMap.get(i);
        const ownS = selfScore.get(i) || 0;
        assignedScriptIdx[i] = m.sj;
        matchScores[i] = m.score;
        if (m.sj !== i) {
          swaps.push({
            toRow: rows[i].displayIndex || (i + 1),
            fromRow: rows[m.sj].displayIndex || (m.sj + 1),
            score: Number((m.score * 100).toFixed(0)),
            oldScore: Number((ownS * 100).toFixed(0))
          });
        }
      } else if (rowAsr[i] && rowAsr[i].words.length > 0) {
        needsAutoTranscribe[i] = true;
        assignedScriptIdx[i] = -1;
        matchScores[i] = 0;
      } else {
        if (!usedScript.has(i)) {
          assignedScriptIdx[i] = i;
          const idxInRem = remainingScripts.indexOf(i);
          if (idxInRem >= 0) remainingScripts.splice(idxInRem, 1);
        } else {
          assignedScriptIdx[i] = remainingScripts[remPtr++] ?? -1;
        }
      }
    }
  }

  const results = [];
  let alignedCount = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const srcIdx = assignedScriptIdx[i];
    const mediaPath = String(r.resolvedAudioPath || '').trim();
    const scorePct = Math.round((matchScores[i] || 0) * 100);

    let finalScript = '';
    let finalZh = '';
    let finalSrt = '';
    let movedFromRow = 0;
    let segments = null;
    let alignMethod = '';
    let autoTranscribed = false;

    if (needsAutoTranscribe[i] && rowAsr[i]) {
      const tr = buildSegmentsFromAsrTranscript(rowAsr[i], rowDur[i] || 8);
      if (tr.scriptText && tr.segments.length > 0) {
        finalScript = tr.scriptText;
        finalZh = r.zhScriptText || '';
        finalSrt = '';
        segments = tr.segments;
        autoTranscribed = true;
        transcribedCount += 1;
        alignedCount += 1;
        alignMethod = `📝 所有行无匹配 · 已自动转录纠错并逐字对齐 (${tr.segments.length}句)`;
      }
    }

    if (!autoTranscribed) {
      const picked = srcIdx >= 0 ? scriptPool[srcIdx] : { scriptText: '', zhScriptText: '', srtPath: '' };
      finalScript = picked.scriptText;
      finalZh = picked.zhScriptText;
      finalSrt = picked.srtPath;
      movedFromRow = (srcIdx >= 0 && srcIdx !== i) ? (rows[srcIdx]?.displayIndex || (srcIdx + 1)) : 0;

      if (finalScript && mediaPath && fs.existsSync(mediaPath)) {
        if (rowAsr[i] && rowAsr[i].words.length > 0) {
          const lines = splitPlainTextIntoLines(finalScript, options);
          const forced = forceAlignLinesToAsrWords(lines, rowAsr[i].words, rowDur[i] || 8);
          if (forced && forced.length > 0) {
            segments = forced;
            alignMethod = movedFromRow
              ? `🔀 从第${movedFromRow}行跨行纠偏 + 逐字对齐 (${scorePct}%)`
              : `🎯 Whisper 逐字逐句对齐 (${scorePct || 99}%)`;
            alignedCount += 1;
          }
        }
        if (!segments) {
          const gen = generateSegmentsFromPlainText(finalScript, mediaPath, { targetDuration: rowDur[i] || 0 });
          if (gen && Array.isArray(gen.segments) && gen.segments.length > 0) {
            segments = gen.segments;
            alignMethod = gen.alignedBySilence ? '🎵 离线停顿预对齐' : '⏱ 音节时长预对齐';
            alignedCount += 1;
          }
        }
      }
    }

    results.push({
      rowId: r.id,
      rowIndex: i,
      scriptText: finalScript,
      zhScriptText: finalZh,
      srtPath: finalSrt,
      movedFromRow,
      autoTranscribed,
      matchScore: scorePct,
      segments,
      alignMethod
    });
  }

  return {
    ok: true,
    usedWhisper: asrSuccessCount > 0,
    asrSuccessCount,
    alignedCount,
    transcribedCount,
    swaps,
    results,
    warning: warnings.slice(0, 3).join(' | ')
  };
}


function getOverrideFilePath(cacheDir, baseUrl, codeRaw) {
  const base = normalizeBaseUrl(baseUrl);
  const hostTag = getHostTag(base);
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!cacheDir || !code) return '';
  const dir = path.join(cacheDir, 'overrides');
  fs.mkdirSync(dir, { recursive: true });
  const safeKey = `${hostTag}__${code.replace(/[^\w.-]/g, '_')}`;
  return path.join(dir, `${safeKey}.json`);
}

function saveCloudSubtitleOverride(cacheDir, baseUrl, codeRaw, overrideData) {
  try {
    const fp = getOverrideFilePath(cacheDir, baseUrl, codeRaw);
    if (!fp) return false;
    if (!overrideData || (typeof overrideData === 'object' && Object.keys(overrideData).length === 0)) {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
      return true;
    }
    fs.writeFileSync(fp, JSON.stringify({ ...overrideData, savedAt: Date.now() }, null, 2), 'utf8');
    return true;
  } catch (_) {
    return false;
  }
}

function loadCloudSubtitleOverride(cacheDir, baseUrl, codeRaw) {
  try {
    const fp = getOverrideFilePath(cacheDir, baseUrl, codeRaw);
    if (!fp || !fs.existsSync(fp)) return null;
    const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return (data && typeof data === 'object') ? data : null;
  } catch (_) {
    return null;
  }
}

function normalizeHexColorSafe(val) {
  const s = String(val || '').trim();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  }
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{8}$/i.test(s)) return s.slice(0, 7).toUpperCase();
  const rgb = s.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (rgb) {
    const h = (n) => Math.max(0, Math.min(255, parseInt(n, 10) || 0)).toString(16).padStart(2, '0');
    return `#${h(rgb[1])}${h(rgb[2])}${h(rgb[3])}`.toUpperCase();
  }
  return '';
}

function applySubtitleStyleOverrideToItem(baseItem, overrideData) {
  const ov = (overrideData && typeof overrideData === 'object') ? overrideData : null;
  if (!ov) return baseItem;
  const seed = (ov.fullCustomItem && typeof ov.fullCustomItem === 'object')
    ? JSON.parse(JSON.stringify(ov.fullCustomItem))
    : (baseItem && typeof baseItem === 'object' ? JSON.parse(JSON.stringify(baseItem)) : { style: {} });

  if (!seed.style || typeof seed.style !== 'object') seed.style = {};
  if (!seed.style.colors || typeof seed.style.colors !== 'object') seed.style.colors = {};
  if (!seed.style.typography || typeof seed.style.typography !== 'object') seed.style.typography = {};
  if (!seed.style.stroke || typeof seed.style.stroke !== 'object') seed.style.stroke = {};
  if (!seed.style.box || typeof seed.style.box !== 'object') seed.style.box = {};
  if (!seed.style.raw_style_params || typeof seed.style.raw_style_params !== 'object') {
    seed.style.raw_style_params = (seed.raw_style_params && typeof seed.raw_style_params === 'object')
      ? { ...seed.raw_style_params }
      : {};
  }
  if (!seed.raw_style_params || typeof seed.raw_style_params !== 'object') {
    seed.raw_style_params = { ...seed.style.raw_style_params };
  }

  const tc = normalizeHexColorSafe(ov.color_text || ov.textColor || ov.color);
  const oc = normalizeHexColorSafe(ov.color_outline || ov.outlineColor || ov.strokeColor);
  const bc = normalizeHexColorSafe(ov.bg_color || ov.bgColor || ov.boxColor || ov.backgroundColor);
  const fsNum = Number(ov.fontsize ?? ov.font_size ?? ov.fontSize);
  const bwNum = Number(ov.border_width ?? ov.borderWidth ?? ov.strokeWidth);
  const ffStr = String(ov.font_family || ov.fontFamily || '').trim();

  if (tc) {
    seed.style.colors.text = tc;
    seed.style.colors.primary = tc;
    seed.style.colors.fill = tc;
    seed.style.raw_style_params.color_text = tc;
    seed.style.raw_style_params.textColor = tc;
    seed.style.raw_style_params.color = tc;
    seed.raw_style_params.color_text = tc;
    seed.raw_style_params.textColor = tc;
    if (seed.params && typeof seed.params === 'object') {
      seed.params.color_text = tc;
      seed.params.textColor = tc;
    }
  }
  if (oc) {
    seed.style.colors.outline = oc;
    seed.style.colors.stroke = oc;
    seed.style.stroke.color = oc;
    seed.style.raw_style_params.color_outline = oc;
    seed.style.raw_style_params.outlineColor = oc;
    seed.style.raw_style_params.strokeColor = oc;
    seed.raw_style_params.color_outline = oc;
    seed.raw_style_params.outlineColor = oc;
    if (seed.params && typeof seed.params === 'object') {
      seed.params.color_outline = oc;
      seed.params.outlineColor = oc;
    }
  }
  if (bc) {
    seed.style.colors.background = bc;
    seed.style.colors.bg = bc;
    seed.style.box.color = bc;
    seed.style.box.background = bc;
    seed.style.box.enabled = true;
    seed.style.raw_style_params.bg_color = bc;
    seed.style.raw_style_params.bgColor = bc;
    seed.style.raw_style_params.box_color = bc;
    seed.raw_style_params.bg_color = bc;
    seed.raw_style_params.bgColor = bc;
    if (seed.params && typeof seed.params === 'object') {
      seed.params.bg_color = bc;
      seed.params.bgColor = bc;
    }
  }
  if (Number.isFinite(fsNum) && fsNum >= 24 && fsNum <= 180) {
    seed.style.typography.font_size = fsNum;
    seed.style.typography.fontSize = fsNum;
    seed.style.font_size = fsNum;
    seed.style.raw_style_params.fontsize = fsNum;
    seed.style.raw_style_params.font_size = fsNum;
    seed.raw_style_params.fontsize = fsNum;
    seed.raw_style_params.font_size = fsNum;
    if (seed.params && typeof seed.params === 'object') {
      seed.params.fontsize = fsNum;
      seed.params.fontSize = fsNum;
    }
  }
  if (Number.isFinite(bwNum) && bwNum >= 0 && bwNum <= 24) {
    seed.style.stroke.width = bwNum;
    seed.style.raw_style_params.border_width = bwNum;
    seed.style.raw_style_params.strokeWidth = bwNum;
    seed.raw_style_params.border_width = bwNum;
    if (seed.params && typeof seed.params === 'object') {
      seed.params.border_width = bwNum;
    }
  }
  if (ffStr) {
    seed.style.typography.font_family = ffStr;
    seed.style.raw_style_params.font_family = ffStr;
    seed.raw_style_params.font_family = ffStr;
  }
  return seed;
}

module.exports = {
  DEFAULT_CLOUD_BASE,
  CLOUD_MIRRORS,
  getHostTag,
  normalizeBaseUrl,
  classifyCloudItem,
  fetchCloudCatalog,
  resolveCloudItem,
  saveCloudSubtitleOverride,
  loadCloudSubtitleOverride,
  applySubtitleStyleOverrideToItem,
  ensureCloudEngineScripts,
  resolveCloudPlan,
  convertCloudStyleToSubtitleConfig,
  resolveCyrillicFriendlyFont,
  ttfSupportsCodepoints,
  readTtfInternalFamilyName,
  buildCloudOverlaySpec,
  resolveBinaryPath,
  probeMediaDurationSec,
  probeHasAudioStream,
  splitPlainTextIntoLines,
  generateSegmentsFromPlainText,
  detectLocalWhisperEnvironment,
  alignScriptWithWhisper,
  computeAsrScriptMatchScore,
  crossMatchAndPreAlignRows,
  segmentsToSrt,
  parseSrtFileToSegments,
  scanMediaItemsInDir,
  scanDateFolders
};
