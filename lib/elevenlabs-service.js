/* Velo X ElevenLabs Voiceover Service (v0.16.59) */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const ELEVEN_API_BASES = ['https://api.elevenlabs.io', 'https://api.us.elevenlabs.io'];

const BUILTIN_VOICES = [
  { voice_id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel', language: 'en', gender: 'female', age: 'young', accent: 'american', use_case: 'narration', category: 'premade', description: '温和清晰的青年女声，适合故事旁白与祝福文案', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/21m00Tcm4TlvDq8ikWAM/df6788f9-5c96-470d-8312-aab3b3d8f50a.mp3' },
  { voice_id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', language: 'en', gender: 'female', age: 'young', accent: 'american', use_case: 'news', category: 'premade', description: '温柔细腻的年轻女声，多语种自然度高', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/EXAVITQu4vr4xnSDxMaL/01a3e33c-6e99-4ee7-8543-ff2216a32186.mp3' },
  { voice_id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', language: 'en', gender: 'male', age: 'middle_aged', accent: 'american', use_case: 'narration', category: 'premade', description: '深沉稳重的中年男声，短视频爆款解说常用', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/pNInz6obpgDQGcFmaJgB/d6905d7a-dd26-4187-bfff-1bd3a5ea7cac.mp3' },
  { voice_id: 'ErXwobaYiN019PkySvjV', name: 'Antoni', language: 'en', gender: 'male', age: 'young', accent: 'american', use_case: 'narration', category: 'premade', description: '清澈温暖的青年男声，情感表达自然', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/ErXwobaYiN019PkySvjV/38fbdf96-54c3-432b-82bc-3c4607257996.mp3' },
  { voice_id: 'VR6AewLTigWG4xSOukaG', name: 'Arnold', language: 'en', gender: 'male', age: 'middle_aged', accent: 'american', use_case: 'narration', category: 'premade', description: '厚重有力的中年男声，庄严感强', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/VR6AewLTigWG4xSOukaG/316050b7-c4e0-48de-acf9-a882bb7fc43b.mp3' },
  { voice_id: 'TxGEqnHWrfWFTfGW9XjX', name: 'Josh', language: 'en', gender: 'male', age: 'young', accent: 'american', use_case: 'narration', category: 'premade', description: '低沉富有磁性的青年男声，俄语/乌语多语种表现稳', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/TxGEqnHWrfWFTfGW9XjX/c6c80dcd-5fe5-4a4c-a74c-b8fec4c62c67.mp3' },
  { voice_id: 'AZnzlk1XvdvUeBnXmlld', name: 'Domi', language: 'en', gender: 'female', age: 'young', accent: 'american', use_case: 'narration', category: 'premade', description: '坚定有力量感的青年女声', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/AZnzlk1XvdvUeBnXmlld/508e12d0-a7f7-4d86-a0d3-f3884ff353ed.mp3' },
  { voice_id: 'MF3mGyEYCl7XYWbV9V6O', name: 'Elli', language: 'en', gender: 'female', age: 'young', accent: 'american', use_case: 'narration', category: 'premade', description: '轻柔带情绪起伏的少女/青年女声', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/MF3mGyEYCl7XYWbV9V6O/d8ecbfb0-535b-423b-9902-23c1b0279c6c.mp3' },
  { voice_id: 'yoZ06aMxZJJ28mfd3POQ', name: 'Sam', language: 'en', gender: 'male', age: 'young', accent: 'american', use_case: 'narration', category: 'premade', description: '略带沙哑质感的年轻男声', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/yoZ06aMxZJJ28mfd3POQ/ac9d1c91-92ce-4b20-8cc2-31ecd6e7da50.mp3' },
  { voice_id: 'onwK4e9ZLuTAKqWW03F9', name: 'Daniel', language: 'en', gender: 'male', age: 'middle_aged', accent: 'british', use_case: 'news', category: 'premade', description: '沉稳英伦腔中年男声，适合深度讲述与祈祷风格', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/onwK4e9ZLuTAKqWW03F9/7eee0236-1a72-4b86-b303-5dcadc007ba9.mp3' },
  { voice_id: 'XB0fDUnXU5powFXDhCwa', name: 'Charlotte', language: 'en', gender: 'female', age: 'middle_aged', accent: 'swedish', use_case: 'characters', category: 'premade', description: '柔和优雅的欧洲口音女声，多语种极佳', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/XB0fDUnXU5powFXDhCwa/942356dc-f10d-4d89-bda5-4f8505ee038b.mp3' },
  { voice_id: 'pqHfZKP75CvOlQylNhV4', name: 'Bill', language: 'en', gender: 'male', age: 'old', accent: 'american', use_case: 'documentary', category: 'premade', description: '慈祥厚重的长者/老年男声，适合纪录片与长辈祝福', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/pqHfZKP75CvOlQylNhV4/d782b3ff-84ba-4029-848c-acf01285524d.mp3' },
  { voice_id: 'ThT5KcBeYPX3keUQqHPh', name: 'Dorothy', language: 'en', gender: 'female', age: 'young', accent: 'british', use_case: 'children_stories', category: 'premade', description: '亲切悦耳的英式青年女声', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/ThT5KcBeYPX3keUQqHPh/981f0855-6598-48d2-9f8f-b6d92fbbe3fc.mp3' },
  { voice_id: 'N2lVS1w4EtoT3dr4eOWO', name: 'Callum', language: 'en', gender: 'male', age: 'middle_aged', accent: 'transatlantic', use_case: 'characters', category: 'premade', description: '富有戏剧张力的中年男声', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/N2lVS1w4EtoT3dr4eOWO/ac833bd8-ffda-4938-9ebc-b0f99ca25481.mp3' },
  { voice_id: 'oWAxZDx7w5VEj9dCyTzz', name: 'Grace', language: 'en', gender: 'female', age: 'young', accent: 'american-southern', use_case: 'audiobook', category: 'premade', description: '温暖柔和的有声书女声', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/oWAxZDx7w5VEj9dCyTzz/84a36d1c-e182-40a0-8f02-26f01b1b6d1c.mp3' },
  { voice_id: 't0jbNlBVZ17f02VDIeMI', name: 'Jessie', language: 'en', gender: 'male', age: 'old', accent: 'american', use_case: 'characters', category: 'premade', description: '苍劲沧桑的老年男声', preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/t0jbNlBVZ17f02VDIeMI/e26939e3-61a4-4872-a41d-33922cfbdcdc.mp3' }
];

function cleanSpokenText(rawText, { stripAnnotations = true } = {}) {
  let s = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (stripAnnotations) {
    s = s.replace(/\[[^\]]{1,60}\]/g, ' ');
    s = s.replace(/【[^】]{1,60}】/g, ' ');
    s = s.replace(/（[^）]{1,60}）/g, ' ');
    s = s.replace(/\((?:pause|停顿|语气|情绪|轻声|缓慢|激动|笑声|叹气|bgm|音乐|音效|旁白|画外音)[^)]{0,40}\)/gi, ' ');
  }
  return s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function sanitizeFilenameBase(rawName, fallbackPrefix = 'voice') {
  const s = String(rawName || '').replace(/[\r\n\t]+/g, ' ').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 36).replace(/[. ]+$/, '');
  return s || `${fallbackPrefix}_${Date.now()}`;
}

function alignmentToSubtitleSegments(alignment) {
  if (!alignment || !Array.isArray(alignment.characters) || alignment.characters.length === 0) return [];
  const chars = alignment.characters;
  const starts = alignment.character_start_times_seconds || [];
  const ends = alignment.character_end_times_seconds || [];
  if (starts.length !== chars.length || ends.length !== chars.length) return [];
  const segments = [];
  let curText = ''; let curStart = -1; let curEnd = 0;
  const flush = () => {
    const clean = curText.replace(/\s+/g, ' ').trim();
    if (clean && curStart >= 0 && curEnd > curStart) {
      const prevEnd = segments.length > 0 ? segments[segments.length - 1].end : 0;
      const safeSt = Math.max(prevEnd, curStart);
      const safeEn = Math.max(safeSt + 0.15, curEnd);
      segments.push({ start: Number(safeSt.toFixed(3)), end: Number(safeEn.toFixed(3)), text: clean });
    }
    curText = ''; curStart = -1; curEnd = 0;
  };
  for (let i = 0; i < chars.length; i += 1) {
    const ch = String(chars[i] || ''); const st = Number(starts[i]); const en = Number(ends[i]);
    if (!Number.isFinite(st) || !Number.isFinite(en)) continue;
    if (curStart < 0 && ch.trim()) curStart = st;
    if (curStart >= 0) { curText += ch; if (en > curEnd) curEnd = en; }
    const isStrongPunct = /[.!?。！？;\n]/.test(ch);
    const isSoftPunct = /[,，、:：]/.test(ch);
    const curLen = curText.trim().length;
    const curDur = curStart >= 0 ? (curEnd - curStart) : 0;
    const nextStart = (i + 1 < starts.length) ? Number(starts[i + 1]) : en;
    const pauseGap = Number.isFinite(nextStart) ? (nextStart - en) : 0;
    if (isStrongPunct && curLen >= 4) flush();
    else if (isSoftPunct && (curLen >= 18 || curDur >= 2.2)) flush();
    else if (pauseGap >= 0.45 && curLen >= 8) flush();
    else if (ch === ' ' && (curLen >= 34 || curDur >= 3.8)) flush();
  }
  flush();
  return segments;
}

function buildAuthHeaders({ apiKey = '', bearerToken = '', ua = '' } = {}) {
  const h = { Accept: 'application/json', Origin: 'https://elevenlabs.io', Referer: 'https://elevenlabs.io/' };
  if (ua) h['User-Agent'] = ua;
  if (apiKey) h['xi-api-key'] = String(apiKey).trim();
  else if (bearerToken) h.Authorization = `Bearer ${String(bearerToken).trim()}`;
  return h;
}

function toSafeAsciiHeaderValue(val) {
  const s = String(val ?? '');
  let out = '';
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    if (code >= 0x20 && code <= 0x7e) out += s[i];
  }
  return out.trim();
}

function sanitizeHttpHeaders(raw = {}) {
  const clean = {};
  for (const [k, v] of Object.entries(raw || {})) {
    const ck = toSafeAsciiHeaderValue(k);
    if (!ck) continue;
    const cv = toSafeAsciiHeaderValue(v);
    if (cv) clean[ck] = cv;
  }
  return clean;
}

async function buildSessionCookieHeader(ses, targetUrl = 'https://api.elevenlabs.io') {
  if (!ses || !ses.cookies || typeof ses.cookies.get !== 'function') return '';
  try {
    const [c1, c2] = await Promise.all([
      ses.cookies.get({ domain: 'elevenlabs.io' }).catch(() => []),
      ses.cookies.get({ url: targetUrl }).catch(() => [])
    ]);
    const map = new Map();
    for (const c of [...c1, ...c2]) {
      if (!c || !c.name) continue;
      const name = String(c.name).trim();
      if (!/^[!-~]+$/.test(name)) continue;
      const rawVal = String(c.value ?? '');
      // 严防 Cookie 含中文/非 Latin1 字符导致 Node fetch 抛出 ByteString (>255) 崩溃！
      const safeVal = /^[ -~]*$/.test(rawVal) ? rawVal : encodeURIComponent(rawVal);
      map.set(name, safeVal);
    }
    return Array.from(map.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
  } catch (_) {
    return '';
  }
}

async function elevenFetch(ses, apiPath, { method = 'GET', headers = {}, body = null, apiKey = '', bearerToken = '', ua = '', timeoutMs = 45000 } = {}) {
  const cookieHeader = await buildSessionCookieHeader(ses);
  const baseHeaders = sanitizeHttpHeaders({
    ...buildAuthHeaders({ apiKey, bearerToken, ua }),
    ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    ...headers
  });
  let lastErr = null;
  for (const base of ELEVEN_API_BASES) {
    const url = `${base}${apiPath}`;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const resp = await fetch(url, { method, headers: baseHeaders, body, signal: ctrl.signal });
      clearTimeout(timer);
      if (resp.status >= 500 && base !== ELEVEN_API_BASES[ELEVEN_API_BASES.length - 1]) continue;
      return resp;
    } catch (err) {
      lastErr = err;
    }
    if (ses && typeof ses.fetch === 'function') {
      try {
        const ctrl2 = new AbortController();
        const timer2 = setTimeout(() => ctrl2.abort(), timeoutMs);
        const resp2 = await ses.fetch(url, { method, headers: baseHeaders, body, signal: ctrl2.signal });
        clearTimeout(timer2);
        if (resp2.status >= 500 && base !== ELEVEN_API_BASES[ELEVEN_API_BASES.length - 1]) continue;
        return resp2;
      } catch (err2) {
        lastErr = err2;
      }
    }
  }
  throw lastErr || new Error('连接 ElevenLabs 失败（请检查网络/代理或登录态）');
}

async function getAccountSubscription(ses, opts = {}) {
  const resp = await elevenFetch(ses, '/v1/user/subscription', opts);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) return { ok: false, status: resp.status, error: data?.detail?.message || data?.detail || `HTTP ${resp.status}` };
  const used = Number(data.character_count || 0);
  const limit = Number(data.character_limit || 0);
  return { ok: true, tier: String(data.tier || 'free'), used, limit, remaining: Math.max(0, limit - used), nextResetUnix: Number(data.next_character_count_reset_unix || 0) };
}

async function fetchVoiceCatalog(ses, filters = {}, opts = {}) {
  const { language = '', gender = '', age = '', accent = '', useCase = '', search = '', pageSize = 100 } = filters || {};
  const buildQs = (includeLang = true) => {
    const qs = new URLSearchParams();
    qs.set('page_size', String(Math.max(10, Math.min(100, Number(pageSize) || 80))));
    if (includeLang && language) qs.set('language', language);
    if (gender) qs.set('gender', gender);
    if (age) qs.set('age', age);
    if (accent) qs.set('accent', accent);
    if (useCase) qs.set('use_cases', useCase);
    if (search) qs.set('search', search);
    return qs.toString();
  };

  const combined = [];
  const seen = new Set();
  const pushVoice = (v, sourceTag = 'library') => {
    const vid = String(v.voice_id || '').trim();
    if (!vid || seen.has(vid)) return;
    seen.add(vid);
    const labels = v.labels || {};
    const verifiedLangs = Array.isArray(v.verified_languages) ? v.verified_languages.map((x) => x.language).filter(Boolean) : [];
    combined.push({
      voice_id: vid,
      public_owner_id: String(v.public_owner_id || '').trim(),
      name: String(v.name || 'Unnamed Voice'),
      language: String(v.language || labels.language || verifiedLangs[0] || '').toLowerCase(),
      gender: String(v.gender || labels.gender || '').toLowerCase(),
      age: String(v.age || labels.age || '').toLowerCase(),
      accent: String(v.accent || labels.accent || '').toLowerCase(),
      use_case: String(v.use_case || labels.use_case || labels['use case'] || '').toLowerCase(),
      category: String(v.category || sourceTag),
      description: String(v.description || labels.description || ''),
      preview_url: String(v.preview_url || ''),
      source: sourceTag
    });
  };

  let liveError = '';
  let liveCount = 0;

  const trySharedEndpoint = async (qsStr) => {
    try {
      const resp = await elevenFetch(ses, `/v1/shared-voices?${qsStr}`, { ...opts, timeoutMs: 18000 });
      if (resp.ok) {
        const j = await resp.json().catch(() => ({}));
        const arr = Array.isArray(j.voices) ? j.voices : [];
        for (const v of arr) { pushVoice(v, 'shared'); liveCount += 1; }
        return true;
      }
      liveError = `原站接口 HTTP ${resp.status}`;
      // 如果认证态返回 401/403，尝试直接拉取 ElevenLabs 公开社区声线库（免登录即可搜索全部社区声线如 Denis！）
      if (resp.status === 401 || resp.status === 403) {
        const pubResp = await fetch(`https://api.elevenlabs.io/v1/shared-voices?${qsStr}`, {
          method: 'GET',
          headers: { Accept: 'application/json', 'User-Agent': toSafeAsciiHeaderValue(opts.ua || 'Mozilla/5.0') }
        }).catch(() => null);
        if (pubResp && pubResp.ok) {
          const pj = await pubResp.json().catch(() => ({}));
          const parr = Array.isArray(pj.voices) ? pj.voices : [];
          for (const v of parr) { pushVoice(v, 'shared'); liveCount += 1; }
          if (parr.length > 0) { liveError = ''; return true; }
        }
      }
    } catch (err) {
      liveError = err.message || String(err);
    }
    return false;
  };

  await trySharedEndpoint(buildQs(true));
  if (search && liveCount === 0) {
    await trySharedEndpoint(buildQs(false));
  }

  try {
    const resp2 = await elevenFetch(ses, '/v1/voices', { ...opts, timeoutMs: 15000 });
    if (resp2.ok) {
      const j2 = await resp2.json().catch(() => ({}));
      for (const v of (Array.isArray(j2.voices) ? j2.voices : [])) {
        const labels = v.labels || {};
        const matchGender = !gender || String(labels.gender || '').toLowerCase() === gender.toLowerCase();
        const matchAge = !age || String(labels.age || '').toLowerCase() === age.toLowerCase();
        const matchSearch = !search || `${v.name || ''} ${v.description || ''} ${JSON.stringify(labels)}`.toLowerCase().includes(search.toLowerCase());
        if (matchGender && matchAge && matchSearch) {
          pushVoice(v, v.category || 'my_voices');
          liveCount += 1;
        }
      }
    }
  } catch (_) {}

  for (const bv of BUILTIN_VOICES) {
    const matchGender = !gender || bv.gender === gender.toLowerCase();
    const matchAge = !age || bv.age === age.toLowerCase();
    const matchSearch = !search || `${bv.name} ${bv.description} ${bv.accent} ${bv.use_case}`.toLowerCase().includes(search.toLowerCase());
    if (matchGender && matchAge && matchSearch) pushVoice(bv, 'premade');
  }

  return { ok: true, voices: combined, liveSynced: liveCount > 0, liveCount, liveError };
}

async function fetchPreviewAudioDataUrl(ses, previewUrl, opts = {}) {
  const u = String(previewUrl || '').trim();
  if (!u || !/^https?:\/\//i.test(u)) return { ok: false, error: '该声线暂无试听链接' };
  const headers = {
    'User-Agent': opts.ua || 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    Accept: 'audio/mpeg,audio/*,*/*;q=0.8'
  };
  const tryOne = async (fn) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 18000);
    try {
      const resp = await fn(u, { method: 'GET', redirect: 'follow', signal: ctrl.signal, headers });
      clearTimeout(timer);
      if (!resp.ok) return { ok: false, error: `HTTP ${resp.status}` };
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < 256) return { ok: false, error: '音频数据为空' };
      const ct = String(resp.headers?.get?.('content-type') || 'audio/mpeg').split(';')[0].trim();
      const mime = ct.startsWith('audio/') ? ct : 'audio/mpeg';
      return { ok: true, dataUrl: `data:${mime};base64,${buf.toString('base64')}`, bytes: buf.length };
    } catch (err) {
      clearTimeout(timer);
      return { ok: false, error: err.message || String(err) };
    }
  };
  let r = await tryOne(fetch);
  if (!r.ok && ses && typeof ses.fetch === 'function') {
    r = await tryOne(ses.fetch.bind(ses));
  }
  return r.ok ? r : { ok: false, error: `试听拉取异常：${r.error}` };
}

async function ensureVoiceAvailableOnAccount(ses, { voiceId, publicOwnerId = '', voiceName = 'VeloX_Preset' }, opts = {}) {
  const vid = String(voiceId || '').trim();
  if (!vid) throw new Error('缺少 Voice ID');
  if (BUILTIN_VOICES.some((b) => b.voice_id === vid)) return { ensured: true, rotated: false };
  const listResp = await elevenFetch(ses, '/v1/voices', { ...opts, timeoutMs: 15000 });
  if (!listResp.ok) return { ensured: false, rotated: false };
  const listJson = await listResp.json().catch(() => ({}));
  const myVoices = Array.isArray(listJson.voices) ? listJson.voices : [];
  if (myVoices.some((v) => v.voice_id === vid)) return { ensured: true, rotated: false };
  if (!publicOwnerId) return { ensured: false, rotated: false };
  const removable = myVoices.filter((v) => v.category && v.category !== 'premade');
  let rotated = false;
  if (removable.length >= 3) {
    try {
      await elevenFetch(ses, `/v1/voices/${encodeURIComponent(removable[0].voice_id)}`, { ...opts, method: 'DELETE', timeoutMs: 12000 });
      rotated = true;
    } catch (_) {}
  }
  const addResp = await elevenFetch(ses, `/v1/voices/add/${encodeURIComponent(publicOwnerId)}/${encodeURIComponent(vid)}`, {
    ...opts, method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ new_name: String(voiceName || 'VeloX_Voice').slice(0, 48) }), timeoutMs: 15000
  });
  return { ensured: addResp.ok, rotated };
}

function postProcessAudioWithFfmpeg(ffmpegBin, inFile, outFile, { trimSilence = true, normalizeLoudness = true } = {}) {
  return new Promise((resolve) => {
    if (!ffmpegBin || !fs.existsSync(inFile) || (!trimSilence && !normalizeLoudness)) {
      resolve({ processed: false, filePath: inFile }); return;
    }
    const filters = [];
    if (trimSilence) filters.push('silenceremove=start_periods=1:start_duration=0.04:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_duration=0.06:start_threshold=-45dB,areverse');
    if (normalizeLoudness) filters.push('loudnorm=I=-14:TP=-1.5:LRA=11');
    execFile(ffmpegBin, ['-y', '-i', inFile, '-af', filters.join(','), '-codec:a', 'libmp3lame', '-b:a', '192k', outFile], { timeout: 45000 }, (err) => {
      if (!err && fs.existsSync(outFile) && fs.statSync(outFile).size > 2000) {
        try { fs.unlinkSync(inFile); } catch (_) {}
        resolve({ processed: true, filePath: outFile });
      } else {
        try { if (fs.existsSync(outFile)) fs.unlinkSync(outFile); } catch (_) {}
        resolve({ processed: false, filePath: inFile });
      }
    });
  });
}

async function generateVoiceoverMp3(ses, payload = {}, opts = {}) {
  const {
    text = '', stripAnnotations = true, voiceId = '21m00Tcm4TlvDq8ikWAM', publicOwnerId = '', voiceName = 'Rachel',
    modelId = 'eleven_multilingual_v2', speed = 1.0, stability = 0.5, similarityBoost = 0.75, style = 0.0,
    outputDir = '', filenameBase = '', trimSilence = true, normalizeLoudness = true, ffmpegBin = ''
  } = payload;

  const spokenText = cleanSpokenText(text, { stripAnnotations });
  if (!spokenText) return { ok: false, error: '朗读文案为空' };
  if (!outputDir) return { ok: false, error: '未设置音频保存目录' };
  fs.mkdirSync(outputDir, { recursive: true });

  const slotInfo = await ensureVoiceAvailableOnAccount(ses, { voiceId, publicOwnerId, voiceName }, opts).catch(() => ({ ensured: false, rotated: false }));
  const bodyObj = {
    text: spokenText,
    model_id: modelId || 'eleven_multilingual_v2',
    voice_settings: {
      stability: Math.max(0, Math.min(1, Number(stability) || 0.5)),
      similarity_boost: Math.max(0, Math.min(1, Number(similarityBoost) || 0.75)),
      style: Math.max(0, Math.min(1, Number(style) || 0)),
      use_speaker_boost: true,
      speed: Math.max(0.7, Math.min(1.2, Number(speed) || 1.0))
    }
  };

  let audioBuf = null; let segments = []; let rawAlignment = null;
  const tsResp = await elevenFetch(ses, `/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`, {
    ...opts, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bodyObj), timeoutMs: 90000
  });
  if (tsResp.ok) {
    const j = await tsResp.json().catch(() => null);
    if (j && j.audio_base64) {
      audioBuf = Buffer.from(j.audio_base64, 'base64');
      rawAlignment = j.normalized_alignment || j.alignment || null;
      segments = alignmentToSubtitleSegments(rawAlignment);
    }
  } else {
    const errJson = await tsResp.json().catch(() => ({}));
    const detail = errJson?.detail || {};
    const statusStr = String(detail.status || '').toLowerCase();
    const msgStr = String(detail.message || detail || `HTTP ${tsResp.status}`);
    if (statusStr.includes('detected_unusual_activity') || /unusual activity/i.test(msgStr)) {
      return { ok: false, errorCode: 'unusual_activity', error: `ElevenLabs 风控限制：${msgStr}` };
    }
    if (statusStr.includes('quota_exceeded') || /quota|character|credits/i.test(msgStr)) {
      return { ok: false, errorCode: 'quota_exceeded', error: `字符额度不足：${msgStr}` };
    }
    if (tsResp.status === 401 || tsResp.status === 403) {
      return { ok: false, errorCode: 'auth_needed', error: `ElevenLabs 登录已失效 (${tsResp.status})，请先登录该谷歌母号` };
    }
    const rawResp = await elevenFetch(ses, `/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      ...opts, method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg' }, body: JSON.stringify(bodyObj), timeoutMs: 90000
    });
    if (!rawResp.ok) {
      const ej2 = await rawResp.json().catch(() => ({}));
      const d2 = ej2?.detail || {};
      const m2 = String(d2.message || d2 || `HTTP ${rawResp.status}`);
      return { ok: false, errorCode: /unusual activity/i.test(m2) ? 'unusual_activity' : (/quota|character/i.test(m2) ? 'quota_exceeded' : 'tts_failed'), error: `生成失败：${m2}` };
    }
    audioBuf = Buffer.from(await rawResp.arrayBuffer());
  }

  if (!audioBuf || audioBuf.length < 1000) return { ok: false, error: '返回音频数据异常或为空' };
  const baseName = sanitizeFilenameBase(filenameBase, 'voice');
  let finalPath = path.join(outputDir, `${baseName}.mp3`);
  if (fs.existsSync(finalPath)) finalPath = path.join(outputDir, `${baseName}_${Date.now().toString().slice(-4)}.mp3`);
  const rawTmpPath = (trimSilence || normalizeLoudness) && ffmpegBin ? finalPath.replace(/\.mp3$/i, '.raw.mp3') : finalPath;
  fs.writeFileSync(rawTmpPath, audioBuf);

  let postProcessed = false;
  if (rawTmpPath !== finalPath) {
    const pp = await postProcessAudioWithFfmpeg(ffmpegBin, rawTmpPath, finalPath, { trimSilence, normalizeLoudness });
    finalPath = pp.filePath; postProcessed = pp.processed;
    if (!pp.processed && rawTmpPath !== finalPath && fs.existsSync(rawTmpPath)) fs.renameSync(rawTmpPath, finalPath);
  }
  let timestampsPath = '';
  if (segments.length > 0) {
    timestampsPath = finalPath.replace(/\.mp3$/i, '.timestamps.json');
    try { fs.writeFileSync(timestampsPath, JSON.stringify({ text: spokenText, voiceId, modelId, segments, rawAlignment }, null, 2), 'utf8'); } catch (_) {}
  }
  return {
    ok: true, filePath: finalPath, filename: path.basename(finalPath), bytes: fs.statSync(finalPath).size,
    charCount: spokenText.length, spokenText, segments, timestampsPath, voiceSlotRotated: Boolean(slotInfo.rotated), postProcessed
  };
}

const BUILTIN_MODELS = [
  { model_id: 'eleven_v4', name: 'Eleven v4（最新旗舰 · 最高品质与情感表现力）' },
  { model_id: 'eleven_v4_turbo', name: 'Eleven v4 Turbo（旗舰极速低延迟 · ~100ms）' },
  { model_id: 'eleven_v3', name: 'Eleven v3（多语情感增强 · 支持音频情绪标签）' },
  { model_id: 'eleven_multilingual_v2', name: 'Multilingual v2（经典多语质感 · 稳定）' },
  { model_id: 'eleven_flash_v2_5', name: 'Flash v2.5（省一半额度 · 极速）' },
  { model_id: 'eleven_turbo_v2_5', name: 'Turbo v2.5（均衡低延迟）' }
];

async function fetchModelsList(ses, opts = {}) {
  const merged = [];
  const seen = new Set();
  const pushM = (id, name) => {
    const mid = String(id || '').trim();
    if (!mid || seen.has(mid)) return;
    seen.add(mid);
    merged.push({ model_id: mid, name: String(name || mid) });
  };
  for (const bm of BUILTIN_MODELS) pushM(bm.model_id, bm.name);
  try {
    const resp = await elevenFetch(ses, '/v1/models', { ...opts, timeoutMs: 12000 });
    if (resp && resp.ok) {
      const arr = await resp.json().catch(() => []);
      if (Array.isArray(arr)) {
        for (const m of arr) {
          if (m && m.can_do_text_to_speech !== false && m.model_id) {
            pushM(m.model_id, `${m.name || m.model_id} (${m.model_id})`);
          }
        }
      }
    }
  } catch (_) {}
  return { ok: true, models: merged };
}

module.exports = {
  BUILTIN_VOICES, BUILTIN_MODELS, cleanSpokenText, sanitizeFilenameBase, alignmentToSubtitleSegments,
  getAccountSubscription, fetchVoiceCatalog, fetchModelsList, fetchPreviewAudioDataUrl,
  ensureVoiceAvailableOnAccount, generateVoiceoverMp3
};
