/* Velo X Local Encrypted Account Vault & KeePass (.kdbx / .xml) Engine (v0.16.52)
 * - 100% local, zero external npm dependencies, strictly isolated from MCP / Local Control / Mobile H5 endpoints.
 * - AES-256-GCM encryption at rest; supports seamless auto-unlock mode (OS safeStorage / 0600 local key)
 *   OR optional Master Password mode (PBKDF2-SHA256 600,000 rounds + 24-char Recovery Code).
 * - Built-in RFC 6238 TOTP 2FA code generator, universal text parser, and KeePass .kdbx (3.1/4.x) / .xml import & .kdbx 4.0 export.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

require('./keepass-import.js');
require('./keepass-kdbx.js');

const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PBKDF2_ITERS = 600000;
const ENC_PREFIX = 'vxenc1:';

function base32ToBuffer(raw) {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  if (!clean) throw new Error('2FA 密钥为空或格式无效');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = B32_ALPHABET.indexOf(clean[i]);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function extractTotpSecret(input) {
  const s = String(input || '').trim();
  if (!s) return '';
  const m = s.match(/[?&]secret=([A-Za-z2-7]+)/i);
  return (m ? m[1] : s).toUpperCase().replace(/[^A-Z2-7]/g, '');
}

function generateTotp(secretRaw, nowMs = Date.now()) {
  const secret = extractTotpSecret(secretRaw);
  const keyBuf = base32ToBuffer(secret);
  const stepSec = 30;
  const counter = Math.floor(nowMs / (stepSec * 1000));
  const remainSec = stepSec - (Math.floor(nowMs / 1000) % stepSec);
  const msg = Buffer.alloc(8);
  let tmp = counter;
  for (let i = 7; i >= 0; i -= 1) {
    msg[i] = tmp & 0xff;
    tmp = Math.floor(tmp / 256);
  }
  const hmac = crypto.createHmac('sha1', keyBuf).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const code = String(binary % 1000000).padStart(6, '0');
  return { code, remainSec };
}

function parseAccountLines(text) {
  const normalized = String(text || '').replace(
    /(^|\t)"([^"\t]*)"(?=\t|\r?\n|$)/gm,
    (_, lead, inner) => lead + inner.replace(/[\r\n]+/g, ' ').trim()
  );
  const lines = normalized.split(/\r?\n/);
  const out = [];
  const seen = new Set();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    let parts;
    if (line.includes('----')) parts = line.split('----');
    else if (line.includes('---')) parts = line.split('---');
    else if (line.includes('\t')) parts = line.split('\t');
    else if (line.includes('|')) parts = line.split('|');
    else if (line.includes(';')) parts = line.split(';');
    else if (line.includes(',')) parts = line.split(',');
    else if (line.includes(':') && !/^otpauth:/i.test(line)) parts = line.split(':');
    else parts = line.split(/\s+/);

    parts = parts.map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2) continue;

    const emailIdx = parts.findIndex((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
    if (emailIdx < 0) continue;
    const email = parts[emailIdx].toLowerCase();
    const remark = emailIdx > 0 ? parts.slice(0, emailIdx).join(' ').trim() : '';
    const afterEmail = parts.slice(emailIdx + 1);
    if (afterEmail.length === 0) continue;
    const password = afterEmail[0] || '';
    const rawTwoFa = afterEmail.slice(1).join('');
    const twoFactorCode = extractTotpSecret(rawTwoFa);

    if (!password || seen.has(email)) continue;
    seen.add(email);
    out.push({ title: remark, email, password, twoFactorCode });
  }
  return out;
}

function normRecoveryCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z2-9]/g, '');
}

function newRecoveryCode() {
  const r = crypto.randomBytes(24);
  let s = '';
  for (let i = 0; i < 24; i += 1) {
    s += RECOVERY_ALPHABET[r[i] % RECOVERY_ALPHABET.length];
    if (i % 4 === 3 && i < 23) s += '-';
  }
  return s;
}

function aesGcmEncrypt(keyBuf, plainStr) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const enc = Buffer.concat([cipher.update(String(plainStr), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ENC_PREFIX + Buffer.concat([iv, tag, enc]).toString('base64');
}

function aesGcmDecrypt(keyBuf, sealed) {
  const s = String(sealed || '');
  if (!s.startsWith(ENC_PREFIX)) return s;
  const raw = Buffer.from(s.slice(ENC_PREFIX.length), 'base64');
  if (raw.length < 28) throw new Error('密文损坏');
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const data = raw.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

function wrapDataKeyWithPassword(dataKeyBuf, password, saltBuf) {
  const kek = crypto.pbkdf2Sync(String(password), saltBuf, PBKDF2_ITERS, 32, 'sha256');
  return aesGcmEncrypt(kek, dataKeyBuf.toString('base64'));
}

function unwrapDataKeyWithPassword(wrappedStr, password, saltBuf) {
  const kek = crypto.pbkdf2Sync(String(password), saltBuf, PBKDF2_ITERS, 32, 'sha256');
  const b64 = aesGcmDecrypt(kek, wrappedStr);
  const buf = Buffer.from(b64, 'base64');
  if (buf.length !== 32) throw new Error('密钥长度异常');
  return buf;
}

function createAccountVault(userDataDir, safeStorageRef = null) {
  const vaultFile = path.join(userDataDir, 'velox-account-vault.enc.json');
  const autoKeyFile = path.join(userDataDir, '.velox-vault-key.bin');

  let fileData = null;
  let activeKey = null;

  function loadOrInit() {
    if (fileData) return;
    fs.mkdirSync(userDataDir, { recursive: true });
    if (fs.existsSync(vaultFile)) {
      try {
        fileData = JSON.parse(fs.readFileSync(vaultFile, 'utf8'));
      } catch (_) {
        fileData = null;
      }
    }
    if (!fileData || typeof fileData !== 'object') {
      fileData = { version: 1, mode: 'auto', records: {} };
      saveFile();
    }
    if (!fileData.records || typeof fileData.records !== 'object') fileData.records = {};
    if (fileData.mode === 'auto') {
      activeKey = readOrCreateAutoKey();
    }
  }

  function readOrCreateAutoKey() {
    const canSafe = Boolean(safeStorageRef && typeof safeStorageRef.isEncryptionAvailable === 'function' && safeStorageRef.isEncryptionAvailable());
    if (fs.existsSync(autoKeyFile)) {
      try {
        const raw = fs.readFileSync(autoKeyFile);
        if (raw.length > 4 && raw.subarray(0, 4).toString('utf8') === 'SS1:') {
          if (canSafe) {
            const b64 = safeStorageRef.decryptString(raw.subarray(4));
            const k = Buffer.from(b64, 'base64');
            if (k.length === 32) return k;
          }
        } else if (raw.length === 32) {
          return raw;
        }
      } catch (_) {}
    }
    const newKey = crypto.randomBytes(32);
    try {
      if (canSafe) {
        const enc = safeStorageRef.encryptString(newKey.toString('base64'));
        fs.writeFileSync(autoKeyFile, Buffer.concat([Buffer.from('SS1:', 'utf8'), enc]), { mode: 0o600 });
      } else {
        fs.writeFileSync(autoKeyFile, newKey, { mode: 0o600 });
      }
    } catch (_) {}
    return newKey;
  }

  function saveFile() {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(vaultFile, JSON.stringify(fileData, null, 2), { encoding: 'utf8', mode: 0o600 });
  }

  function buildMetaMap() {
    loadOrInit();
    const out = {};
    for (const [id, rec] of Object.entries(fileData.records || {})) {
      if (!rec) continue;
      out[id] = {
        id,
        platform: rec.platform || 'chatgpt',
        name: rec.name || '',
        email: rec.email || '',
        hasPassword: Boolean(rec.hasPassword),
        has2FA: Boolean(rec.has2FA),
        updatedAt: rec.updatedAt || 0
      };
    }
    return out;
  }

  function getState() {
    loadOrInit();
    const metaMap = buildMetaMap();
    return {
      ok: true,
      mode: fileData.mode || 'auto',
      locked: !activeKey,
      count: Object.keys(metaMap).length,
      metaMap
    };
  }

  function ensureUnlocked() {
    loadOrInit();
    if (!activeKey) throw new Error('密码库已锁定，请先输入主密码解锁');
  }

  function decryptRecord(id) {
    ensureUnlocked();
    const rec = fileData.records[id];
    if (!rec) return null;
    let payload = { password: '', twoFactorSecret: '', notes: '' };
    if (rec.secretEnc) {
      payload = JSON.parse(aesGcmDecrypt(activeKey, rec.secretEnc));
    }
    return {
      id,
      platform: rec.platform || 'chatgpt',
      name: rec.name || '',
      email: rec.email || '',
      password: String(payload.password || ''),
      twoFactorSecret: extractTotpSecret(payload.twoFactorSecret || ''),
      notes: String(payload.notes || ''),
      updatedAt: rec.updatedAt || 0
    };
  }

  function saveCred({ id, platform, name, email, password, twoFactorSecret, notes }) {
    ensureUnlocked();
    const cleanId = String(id || '').trim();
    if (!cleanId) throw new Error('缺少账号槽位 ID');
    const prev = fileData.records[cleanId] ? decryptRecord(cleanId) : null;
    const nextEmail = email !== undefined ? String(email || '').trim().toLowerCase() : (prev?.email || '');
    const nextPassword = (password !== undefined && String(password) !== '') ? String(password) : (prev?.password || '');
    const next2fa = (twoFactorSecret !== undefined && String(twoFactorSecret).trim() !== '')
      ? extractTotpSecret(twoFactorSecret)
      : (twoFactorSecret === '__CLEAR__' ? '' : (prev?.twoFactorSecret || ''));
    const nextNotes = notes !== undefined ? String(notes || '') : (prev?.notes || '');
    const nextName = name !== undefined ? String(name || '').trim() : (prev?.name || '');
    const nextPlatform = platform || prev?.platform || 'chatgpt';

    const secretEnc = aesGcmEncrypt(
      activeKey,
      JSON.stringify({ password: nextPassword, twoFactorSecret: next2fa, notes: nextNotes })
    );
    fileData.records[cleanId] = {
      platform: nextPlatform,
      name: nextName,
      email: nextEmail,
      hasPassword: Boolean(nextPassword),
      has2FA: Boolean(next2fa),
      secretEnc,
      updatedAt: Date.now()
    };
    saveFile();
    return { ok: true, state: getState() };
  }

  function deleteCreds(ids = []) {
    loadOrInit();
    let removed = 0;
    for (const id of (Array.isArray(ids) ? ids : [ids])) {
      if (id && fileData.records[id]) {
        delete fileData.records[id];
        removed += 1;
      }
    }
    if (removed > 0) saveFile();
    return { ok: true, removed, state: getState() };
  }

  function rekeyRecords(oldKey, newKey) {
    for (const [, rec] of Object.entries(fileData.records || {})) {
      if (!rec || !rec.secretEnc) continue;
      const plain = aesGcmDecrypt(oldKey, rec.secretEnc);
      rec.secretEnc = aesGcmEncrypt(newKey, plain);
    }
  }

  function setMasterPassword(password) {
    ensureUnlocked();
    if (fileData.mode === 'password') throw new Error('已设置主密码');
    const pw = String(password || '');
    if (pw.length < 6) throw new Error('主密码至少需要 6 位字符');
    const oldKey = activeKey;
    const newKey = crypto.randomBytes(32);
    const salt = crypto.randomBytes(16);
    const saltR = crypto.randomBytes(16);
    const recoveryCode = newRecoveryCode();

    rekeyRecords(oldKey, newKey);
    fileData.mode = 'password';
    fileData.salt = salt.toString('base64');
    fileData.wrapped = wrapDataKeyWithPassword(newKey, pw, salt);
    fileData.saltR = saltR.toString('base64');
    fileData.wrappedR = wrapDataKeyWithPassword(newKey, normRecoveryCode(recoveryCode), saltR);
    activeKey = newKey;
    saveFile();
    try { if (fs.existsSync(autoKeyFile)) fs.unlinkSync(autoKeyFile); } catch (_) {}
    return { ok: true, recoveryCode, state: getState() };
  }

  function unlock(password) {
    loadOrInit();
    if (fileData.mode !== 'password') return { ok: true, state: getState() };
    try {
      const salt = Buffer.from(fileData.salt || '', 'base64');
      activeKey = unwrapDataKeyWithPassword(fileData.wrapped, String(password || ''), salt);
      return { ok: true, state: getState() };
    } catch (_) {
      throw new Error('主密码错误，请重试');
    }
  }

  function removeMasterPassword(password) {
    loadOrInit();
    if (fileData.mode !== 'password') return { ok: true, state: getState() };
    let dk;
    try {
      const salt = Buffer.from(fileData.salt || '', 'base64');
      dk = unwrapDataKeyWithPassword(fileData.wrapped, String(password || ''), salt);
    } catch (_) {
      throw new Error('原主密码错误');
    }
    const newAutoKey = readOrCreateAutoKey();
    rekeyRecords(dk, newAutoKey);
    fileData.mode = 'auto';
    delete fileData.salt;
    delete fileData.wrapped;
    delete fileData.saltR;
    delete fileData.wrappedR;
    activeKey = newAutoKey;
    saveFile();
    return { ok: true, state: getState() };
  }

  function resetWithRecovery(code, newPassword) {
    loadOrInit();
    if (fileData.mode !== 'password' || !fileData.wrappedR) throw new Error('当前未启用恢复码');
    const pw = String(newPassword || '');
    if (pw.length < 6) throw new Error('新主密码至少需要 6 位字符');
    let dk;
    try {
      const saltR = Buffer.from(fileData.saltR || '', 'base64');
      dk = unwrapDataKeyWithPassword(fileData.wrappedR, normRecoveryCode(code), saltR);
    } catch (_) {
      throw new Error('恢复码不正确');
    }
    const salt = crypto.randomBytes(16);
    fileData.salt = salt.toString('base64');
    fileData.wrapped = wrapDataKeyWithPassword(dk, pw, salt);
    activeKey = dk;
    saveFile();
    return { ok: true, state: getState() };
  }

  function getTotpForSlot(id) {
    const rec = decryptRecord(id);
    if (!rec || !rec.twoFactorSecret) throw new Error('该账号未配置 2FA 密钥');
    return { ok: true, ...generateTotp(rec.twoFactorSecret) };
  }

  async function parseKeePassBuffer({ fileName = '', fileBase64 = '', password = '', keyfileBase64 = '' }) {
    const KP = globalThis.BAMKeePass;
    if (!KP || typeof KP.importKeePassFile !== 'function') throw new Error('KeePass 解析引擎未加载');
    const buf = Buffer.from(String(fileBase64 || ''), 'base64');
    if (!buf.length) throw new Error('文件内容为空');
    const keyBuf = keyfileBase64 ? Buffer.from(String(keyfileBase64), 'base64') : null;
    const res = await KP.importKeePassFile({
      fileName: String(fileName || 'accounts.kdbx'),
      buffer: new Uint8Array(buf),
      password: String(password || ''),
      keyfileBuffer: keyBuf ? new Uint8Array(keyBuf) : null
    });
    const parsedItems = parseAccountLines(res.text || '');
    return {
      ok: true,
      format: res.format || 'kdbx',
      total: parsedItems.length,
      withOtp: parsedItems.filter((x) => Boolean(x.twoFactorCode)).length,
      skippedBadPwd: Number(res.skippedBadPwd || 0),
      items: parsedItems,
      text: res.text || ''
    };
  }

  async function exportToKdbxBytes(kdbxPassword, poolNameMap = {}) {
    ensureUnlocked();
    const KDBX = globalThis.BAMKeePassKdbx;
    if (!KDBX || typeof KDBX.createNewKdbxDocument !== 'function') throw new Error('KeePass KDBX 导出引擎未加载');
    const pw = String(kdbxPassword || '');
    if (pw.length < 4) throw new Error('请为导出的 .kdbx 文件设置至少 4 位加密密码');

    const doc = await KDBX.createNewKdbxDocument({
      dbName: 'Velo X 账号算力池密码库',
      password: pw
    });
    try {
      const gptGroup = KDBX.ensureGroupByNameOrUuid(doc, 'ChatGPT 号池');
      const flowGroup = KDBX.ensureGroupByNameOrUuid(doc, 'Google Flow 号池');
      let exportedCount = 0;

      for (const id of Object.keys(fileData.records || {})) {
        const rec = decryptRecord(id);
        if (!rec || (!rec.email && !rec.password)) continue;
        const isFlow = rec.platform === 'flow';
        const targetGroup = isFlow ? flowGroup : gptGroup;
        const displayTitle = poolNameMap[id] || rec.name || rec.email || id;
        const otpUri = rec.twoFactorSecret
          ? `otpauth://totp/${encodeURIComponent(displayTitle)}?secret=${rec.twoFactorSecret}`
          : '';
        KDBX.upsertEntry(doc, {
          groupUuid: targetGroup.uuid,
          title: displayTitle,
          username: rec.email,
          password: rec.password,
          url: isFlow ? 'https://labs.google/fx/tools/flow' : 'https://chatgpt.com/',
          notes: rec.notes || `Velo X Slot ID: ${id}`,
          totp: otpUri
        });
        exportedCount += 1;
      }

      const bytes = await KDBX.saveKdbxDocumentToBytes(doc);
      return { ok: true, bytes: Buffer.from(bytes), count: exportedCount };
    } finally {
      try { KDBX.destroyKdbxDocument(doc); } catch (_) {}
    }
  }

  return {
    getState,
    saveCred,
    deleteCreds,
    decryptRecord,
    getTotpForSlot,
    generateTotp,
    extractTotpSecret,
    parseAccountLines,
    parseKeePassBuffer,
    exportToKdbxBytes,
    setMasterPassword,
    unlock,
    removeMasterPassword,
    resetWithRecovery
  };
}

module.exports = { createAccountVault, parseAccountLines, generateTotp, extractTotpSecret };
