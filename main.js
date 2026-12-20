const crypto = require('crypto');
const { app, BrowserWindow, ipcMain, session, dialog, shell, powerSaveBlocker, Notification, screen, safeStorage } = require('electron');
const { createAccountVault } = require('./lib/account-vault');
const { runRealChromeCdpLogin, stopActiveRealChromeLogin } = require('./lib/chrome-cdp-login');
const elevenLabsService = require('./lib/elevenlabs-service');
app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

if (!app.isPackaged) {
  app.setName('Velo X');
}

function migrateLegacyUserDataIfNeeded() {
  try {
    const currentDir = app.getPath('userData');
    const currentStateFile = path.join(currentDir, 'workspace-state.json');
    if (fs.existsSync(currentStateFile)) return;
    const appDataRoot = app.getPath('appData');
    const legacyCandidates = ['Muse多账号指挥台', 'muse-desk-console', '多账号协同工作台', 'teamdesk-console']
      .map((name) => {
        const dir = path.join(appDataRoot, name);
        const stateFile = path.join(dir, 'workspace-state.json');
        if (path.resolve(dir) === path.resolve(currentDir) || !fs.existsSync(stateFile)) return null;
        return { dir, stateFile, mtimeMs: fs.statSync(stateFile).mtimeMs };
      })
      .filter(Boolean)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    if (legacyCandidates.length === 0) return;
    const best = legacyCandidates[0];
    fs.mkdirSync(currentDir, { recursive: true });
    fs.copyFileSync(best.stateFile, currentStateFile);
    const legacyPartitions = path.join(best.dir, 'Partitions');
    const targetPartitions = path.join(currentDir, 'Partitions');
    if (fs.existsSync(legacyPartitions) && !fs.existsSync(targetPartitions)) {
      fs.cpSync(legacyPartitions, targetPartitions, { recursive: true, force: false });
    }
  } catch (_) {}
}
migrateLegacyUserDataIfNeeded();

// 去除 Electron 标识，使用标准 Chrome User-Agent，防止 Google Flow / Google 登录拦截
const CLEAN_CHROME_UA =
  process.platform === 'darwin'
    ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
    : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const GOOGLE_AUTH_FIREFOX_UA =
  process.platform === 'darwin'
    ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0'
    : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
app.userAgentFallback = CLEAN_CHROME_UA;
const APP_ICON_PATH = path.join(__dirname, 'build', 'icon.png');
const DATA_FILE = path.join(app.getPath('userData'), 'workspace-state.json');
const accountVault = createAccountVault(app.getPath('userData'), safeStorage);
function getChromeUserDataDir() {
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(app.getPath('home'), 'AppData', 'Local');
    return path.join(localAppData, 'Google', 'Chrome', 'User Data');
  }
  if (process.platform === 'darwin') {
    return path.join(app.getPath('home'), 'Library', 'Application Support', 'Google', 'Chrome');
  }
  return path.join(app.getPath('home'), '.config', 'google-chrome');
}
const CHROME_USER_DATA_DIR = getChromeUserDataDir();

if (process.platform === 'win32') {
  app.setAppUserModelId('com.velox.desk');
}

const DEFAULT_TEMPLATES = [
  { id: 'tpl-1', title: '催进度', content: '请汇报一下今天的任务进度，以及目前有没有遇到卡点或报错。' },
  { id: 'tpl-2', title: '云端归档规范', content: '完成后请按命名规范重命名文件，并上传到对应的 Google Drive 共享目录，同时更新表格状态。' },
  { id: 'tpl-3', title: '异常排查', content: '检测到任务有异常或停滞，请说明具体报错信息，我们需要尽快处理。' }
];

const DEFAULT_APPROVER = {
  enabled: true,
  approveDriveBasic: true,
  approveSheets: true,
  approveAuthLogin: true,
  approveThirdParty: false,
  approveDelete: false,
  notifyMuseOnBlock: false,
  debugLogSkipped: false,
  customButtonKeywords: '允许,同意,批准,确认,确认上传,允许上传,始终允许,继续,allow,approve,confirm,continue',
  scope: 'all', // 'all' | 'group' | 'individual'
  scopeGroupIds: [],
  scopeAccountIds: [],
  whitelist: ['muse.ai', 'google.com', 'docs.google.com', 'drive.google.com', 'openai.com'],
  blacklist: ['tiktok.com', 'douyin.com', 'heygen.com', 'hailuoai.com', 'klingai.com', 'baidu.com', 'qq.com', 'weibo.com', 'bilibili.com']
};

const DEFAULT_FOLLOW_UP = {
  enabled: false,
  maxRepliesPerChat: 3,
  fallbackReply: '',
  scope: 'all', // 'all' | 'group' | 'individual'
  scopeGroupIds: [],
  scopeAccountIds: [],
  rules: [
    { id: 'fu-1', keywords: '是否继续,继续吗,continue?,proceed?', reply: '继续执行，完成后汇报结果。' },
    { id: 'fu-2', keywords: '确认生成,是否确认,confirm?', reply: '确认，请按当前参数继续。' },
    { id: 'fu-login-table', keywords: '登录卡,填一下密码,填密码,填一下邮箱,会话全掉了,直接用表里的账号登,让你填卡', reply: '你自己从表格里提取资料去登陆，不用让我填卡。' },
    { id: 'fu-browser-reset', keywords: '卡在登录,验证墙,reCAPTCHA,登录卡过期,窗口死了', reply: '关闭卡住的浏览器，重新配置新的浏览器，然后从表格里提取资料继续登陆生成。' },
    { id: 'fu-continue', keywords: '回一句"继续",回一句“继续”,安全检查标记,要我现在就把,等你点头,等你一句话', reply: '继续' },
    { id: 'fu-claim-task', keywords: '领哪一单,这单领不领,要不要领', reply: '领吧，以后类似领单的问题直接和组长沟通，不用问我。' },
    { id: 'fu-rotate-quota', keywords: '还是换个账号,怎么走，你定一下', reply: '直接轮换一个新账号从表格提取资料登录，继续做。' }
  ]
};

const DEFAULT_CLOUD_PROFILES = [
  {
    id: 'cp-default',
    name: '默认总表与公共云端',
    groupId: 'all',
    sheetUrl: '',
    appsScriptUrl: '',
    driveFolderUrl: '',
    lastSyncTime: ''
  }
];

const DEFAULT_THEME = {
  appearanceMode: 'dark', // 'dark' | 'light'
  themeId: 'month-11',
  partialAccent: true,    // 仅局部区域（侧边栏/顶栏/徽章）随主题色，主内容保持干净底色
  customColors: {
    enabled: false,
    bgRoot: '#0b1120',
    bgSidebar: '#0f172a',
    bgCard: '#162036',
    accent: '#6366f1'
  },
  decor: {
    enabled: true,
    position: 'top-right',
    customImageDataUrl: '',
    size: 52,
    snowflakes: true,
    particleMode: 'snow',  // 'snow' | 'stars' | 'bokeh' | 'petals' | 'none'
    particleDensity: 'low',// 'low' | 'medium' | 'high'
    topGarland: true,      // 顶部融合渐变光带
    searchPerch: true,     // 趴在搜索框上的梦幻卡通挂件
    btnCorner: true        // 发送按钮角落小贴图
  }
};

const DEFAULT_CHATGPT_BRIDGE = {
  enabled: false,
  saveDir: '',
  driveFolderLink: '',
  syncDelaySeconds: 15,
  autoPrefixPrompt: true,
  newChatEveryN: 5,
  autoSubfolderByDateGroup: false,
  useSharedPool: false,
  pool: [],
  triggerTag: '[生图]',
  autoReplyMuse: true,
  replyTemplate: '图片已生成并同步到云端目录（{folder}），文件名：{filename}，请去该目录核对并继续下一步。'
};

const DEFAULT_FLOW_BRIDGE = {
  enabled: false,
  flowUrl: 'https://labs.google/fx/tools/flow',
  saveDir: '',
  driveFolderLink: '',
  syncDelaySeconds: 15,
  autoSubfolderByDateGroup: false,
  useSharedPool: false,
  pool: [],
  imageTriggerTag: '[Flow生图]',
  videoTriggerTag: '[Flow视频]',
  autoReplyMuse: true,
  replyTemplate: 'Google Flow {mediaType}已生成并同步到云端目录（{folder}），文件名：{filename}，请去该目录核对并继续下一步。'
};

const DEFAULT_GOOGLE_CLOUD_ACCOUNTS = [
  {
    id: 'gc_primary',
    label: '软件主邮箱',
    email: '',
    partition: 'persist:velox_google_primary',
    sheetUrl: '',
    driveFolderUrl: '',
    isPrimary: true,
    lastLoginAt: 0
  }
];

const DEFAULT_STATE = {
  settings: {
    maxActiveSessions: 20,
    autoSleepIdleMinutes: 15,
    rollingWakeIntervalMinutes: 15,
    rollingWakeStaySeconds: 60,
    autoSyncToSheet: false,
    autoSortByLatest: true,
    shareLeaderGoogleForViewer: true,
    keepAwake: false,
    soundAlerts: true,
    collapseTopTools: true,
    collapseCommanderDispatch: true
  },
  dailyStats: {
    date: '',
    imgSuccess: 0,
    imgFail: 0,
    approvedCount: 0,
    blockedCount: 0
  },
  theme: DEFAULT_THEME,
  approver: DEFAULT_APPROVER,
  followUp: DEFAULT_FOLLOW_UP,
  chatgptBridge: DEFAULT_CHATGPT_BRIDGE,
  flowBridge: DEFAULT_FLOW_BRIDGE,
  reportLeader: {
    enabled: true,
    triggerTag: '[报告组长]',
    autoWakeLeader: true,
    ackMember: false,
    ackText: '[系统指令：问题已入队等待组长裁定，请立即停止输出，严禁回复本条，静默等待 @指令]',
    poolBufferSeconds: 15,
    memberCooldownMinutes: 10
  },
  cloudProfiles: DEFAULT_CLOUD_PROFILES,
  googleCloudAccounts: DEFAULT_GOOGLE_CLOUD_ACCOUNTS,
  groups: [
    { id: 'all', name: '全部组员' },
    { id: 'ops-a', name: 'A组' },
    { id: 'ops-b', name: '运营小组 B' }
  ],
  templates: DEFAULT_TEMPLATES,
  leader: {
    id: 'leader-main',
    name: '组长 Muse',
    url: 'https://muse.ai',
    latestMessage: '等待加载组长 Muse 消息...',
    recentMessages: [],
    latestTime: '--:--',
    lastUpdatedTs: 0,
    pinned: true, // 支持固定置顶
    status: 'sleeping',
    autoForwardAI: false
  },
  accounts: [
    {
      id: 'member-1',
      name: 'A1',
      groupId: 'ops-a',
      url: 'https://muse.ai',
      latestMessage: '等待加载当天最新消息...',
      recentMessages: [],
      latestTime: '--:--',
      latestDate: '',
      lastUpdatedTs: 0,
      pinned: false,
      hasUnread: false,
      status: 'sleeping',
      cloud: { mode: 'auto', profileId: '', sheetUrl: '', appsScriptUrl: '', driveFolderUrl: '', lastSyncTime: '' }
    },
    {
      id: 'member-2',
      name: '组员2',
      groupId: 'ops-a',
      url: 'https://muse.ai',
      latestMessage: '等待加载当天最新消息...',
      recentMessages: [],
      latestTime: '--:--',
      latestDate: '',
      lastUpdatedTs: 0,
      pinned: false,
      hasUnread: false,
      status: 'sleeping',
      cloud: { mode: 'auto', profileId: '', sheetUrl: '', appsScriptUrl: '', driveFolderUrl: '', lastSyncTime: '' }
    },
    {
      id: 'member-3',
      name: '组员3',
      groupId: 'ops-b',
      url: 'https://muse.ai',
      latestMessage: '等待加载当天最新消息...',
      recentMessages: [],
      latestTime: '--:--',
      latestDate: '',
      lastUpdatedTs: 0,
      pinned: false,
      hasUnread: false,
      status: 'sleeping',
      cloud: { mode: 'auto', profileId: '', sheetUrl: '', appsScriptUrl: '', driveFolderUrl: '', lastSyncTime: '' }
    }
  ]
};

function normalizeGoogleCloudAccounts(rawList) {
  const list = Array.isArray(rawList) && rawList.length > 0
    ? rawList.filter((x) => x && x.id).map((x) => ({
        id: String(x.id),
        label: String(x.label || x.email || 'Google 邮箱'),
        email: String(x.email || '').trim(),
        partition: String(x.partition || `persist:velox_google_${x.id}`),
        sheetUrl: String(x.sheetUrl || '').trim(),
        driveFolderUrl: String(x.driveFolderUrl || '').trim(),
        isPrimary: Boolean(x.isPrimary),
        lastLoginAt: Number(x.lastLoginAt || 0)
      }))
    : DEFAULT_GOOGLE_CLOUD_ACCOUNTS.map((x) => ({ ...x }));
  if (!list.some((x) => x.isPrimary)) list[0].isPrimary = true;
  return list;
}

function normalizeMemberCloud(c) {
  if (!c) return { mode: 'auto', profileId: '', googleAccountId: '', sheetUrl: '', appsScriptUrl: '', driveFolderUrl: '', lastSyncTime: '' };
  let mode = c.mode;
  if (!mode) mode = c.useGlobal === false ? 'custom' : 'auto';
  return {
    mode,
    profileId: c.profileId || '',
    googleAccountId: String(c.googleAccountId || ''),
    sheetUrl: c.sheetUrl || '',
    appsScriptUrl: c.appsScriptUrl || '',
    driveFolderUrl: c.driveFolderUrl || '',
    lastSyncTime: c.lastSyncTime || ''
  };
}

function mergeDefaultState(raw) {
  let cloudProfiles = Array.isArray(raw.cloudProfiles) && raw.cloudProfiles.length
    ? raw.cloudProfiles
    : null;
  if (!cloudProfiles) {
    const old = raw.cloudConfig || {};
    cloudProfiles = [
      {
        id: 'cp-default',
        name: '默认总表与公共云端',
        groupId: 'all',
        sheetUrl: old.sheetUrl || '',
        appsScriptUrl: old.appsScriptUrl || '',
        driveFolderUrl: old.driveFolderUrl || '',
        lastSyncTime: old.lastSyncTime || ''
      }
    ];
  }

  return {
    settings: {
      ...DEFAULT_STATE.settings,
      autoSyncToSheet: Boolean(raw.settings?.autoSyncToSheet ?? raw.cloudConfig?.autoSyncToSheet ?? false),
      ...(raw.settings || {})
    },
    theme: {
      ...DEFAULT_THEME,
      ...(raw.theme || {}),
      customColors: { ...DEFAULT_THEME.customColors, ...(raw.theme?.customColors || {}) },
      decor: { ...DEFAULT_THEME.decor, ...(raw.theme?.decor || {}) }
    },
    approver: {
      ...DEFAULT_APPROVER,
      ...(raw.approver || {}),
      approveDriveBasic: raw.approver?.approveDriveBasic ?? raw.approver?.approveBasicCloud ?? true,
      approveSheets: raw.approver?.approveSheets ?? raw.approver?.approveBasicCloud ?? true,
      scopeGroupIds: Array.isArray(raw.approver?.scopeGroupIds) ? raw.approver.scopeGroupIds : [],
      scopeAccountIds: Array.isArray(raw.approver?.scopeAccountIds) ? raw.approver.scopeAccountIds : [],
      whitelist: Array.isArray(raw.approver?.whitelist) ? raw.approver.whitelist : DEFAULT_APPROVER.whitelist,
      blacklist: Array.isArray(raw.approver?.blacklist) ? raw.approver.blacklist : DEFAULT_APPROVER.blacklist
    },
    followUp: {
      ...DEFAULT_FOLLOW_UP,
      ...(raw.followUp || {}),
      scopeGroupIds: Array.isArray(raw.followUp?.scopeGroupIds) ? raw.followUp.scopeGroupIds : [],
      scopeAccountIds: Array.isArray(raw.followUp?.scopeAccountIds) ? raw.followUp.scopeAccountIds : [],
      rules: Array.isArray(raw.followUp?.rules) ? raw.followUp.rules : DEFAULT_FOLLOW_UP.rules
    },
    chatgptBridge: {
      ...DEFAULT_CHATGPT_BRIDGE,
      ...(raw.chatgptBridge || {}),
      pool: Array.isArray(raw.chatgptBridge?.pool)
        ? raw.chatgptBridge.pool.map((p) => ({
            ...p,
            category: p.category || '免费号',
            cooldownHours: Number.isFinite(Number(p.cooldownHours)) && Number(p.cooldownHours) > 0
              ? Number(p.cooldownHours)
              : 24
          }))
        : []
    },
    flowBridge: {
      ...DEFAULT_FLOW_BRIDGE,
      ...(raw.flowBridge || {}),
      pool: Array.isArray(raw.flowBridge?.pool)
        ? raw.flowBridge.pool.map((p) => ({
            ...p,
            category: p.category || '免费号',
            cooldownHours: Number.isFinite(Number(p.cooldownHours)) && Number(p.cooldownHours) > 0
              ? Number(p.cooldownHours)
              : 24
          }))
        : []
    },
    reportLeader: {
      enabled: raw.reportLeader?.enabled !== false,
      triggerTag: (raw.reportLeader?.triggerTag || '[报告组长]').trim() || '[报告组长]',
      autoWakeLeader: raw.reportLeader?.autoWakeLeader !== false,
      ackMember: Boolean(raw.reportLeader?.ackMember ?? false),
      ackText:
        raw.reportLeader?.ackText ||
        '[系统指令：问题已入队等待组长裁定，请立即停止输出，严禁回复本条，静默等待 @指令]',
      poolBufferSeconds: Math.max(0, Math.min(120, Number(raw.reportLeader?.poolBufferSeconds ?? 15))),
      memberCooldownMinutes: Math.max(1, Math.min(120, Number(raw.reportLeader?.memberCooldownMinutes ?? 10)))
    },
    dailyStats: {
      date: raw.dailyStats?.date || '',
      imgSuccess: Number(raw.dailyStats?.imgSuccess || 0),
      imgFail: Number(raw.dailyStats?.imgFail || 0),
      approvedCount: Number(raw.dailyStats?.approvedCount || 0),
      blockedCount: Number(raw.dailyStats?.blockedCount || 0)
    },
    cloudProfiles,
    googleCloudAccounts: normalizeGoogleCloudAccounts(raw.googleCloudAccounts),
    groups: Array.isArray(raw.groups) && raw.groups.length ? raw.groups : DEFAULT_STATE.groups,
    templates: Array.isArray(raw.templates) && raw.templates.length ? raw.templates : DEFAULT_TEMPLATES,
    leader: {
      ...DEFAULT_STATE.leader,
      ...(raw.leader || {}),
      recentMessages: Array.isArray(raw.leader?.recentMessages) ? raw.leader.recentMessages.slice(-5) : [],
      lastUpdatedTs: Number(raw.leader?.lastUpdatedTs || 0),
      pinned: raw.leader?.pinned !== undefined ? Boolean(raw.leader.pinned) : true,
      status: 'sleeping'
    },
    accounts: Array.isArray(raw.accounts)
      ? raw.accounts.map((a, idx) => ({
          ...a,
          recentMessages: Array.isArray(a.recentMessages) ? a.recentMessages.slice(-5) : [],
          lastUpdatedTs: Number(a.lastUpdatedTs || (raw.accounts.length - idx)),
          pinned: Boolean(a.pinned),
          hasUnread: Boolean(a.hasUnread || (a.unreadCount && a.unreadCount > 0)),
          status: 'sleeping',
          cloud: normalizeMemberCloud(a.cloud)
        }))
      : DEFAULT_STATE.accounts
  };
}

function loadState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return mergeDefaultState(raw);
    }
  } catch (err) {
    console.error('读取本地状态失败，使用默认配置:', err);
  }
  return DEFAULT_STATE;
}

function saveState(state) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error('保存本地状态失败:', err);
  }
}

function listChromeProfiles() {
  try {
    if (!fs.existsSync(CHROME_USER_DATA_DIR)) {
      return { ok: true, exists: false, profiles: [] };
    }
    const entries = fs.readdirSync(CHROME_USER_DATA_DIR, { withFileTypes: true });
    const profiles = entries
      .filter((d) => d.isDirectory() && (d.name === 'Default' || d.name.startsWith('Profile ')))
      .map((d) => {
        const profilePath = path.join(CHROME_USER_DATA_DIR, d.name);
        let displayName = d.name;
        let shortName = d.name;
        const prefsFile = path.join(profilePath, 'Preferences');
        if (fs.existsSync(prefsFile)) {
          try {
            const prefs = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
            const accName = prefs?.account_info?.[0]?.full_name || '';
            const email = prefs?.account_info?.[0]?.email || '';
            const profName = prefs?.profile?.name || '';
            shortName = profName || accName || d.name;
            const label = email ? `${shortName} · ${email}` : shortName;
            displayName = `${d.name} (${label})`;
          } catch (_) {}
        }
        return { dirName: d.name, shortName, displayName };
      });
    return { ok: true, exists: true, profiles };
  } catch (err) {
    return { ok: false, exists: false, profiles: [], error: String(err) };
  }
}

function sanitizeCookieJsonString(rawInput) {
  let s = String(rawInput || '').trim();
  if (!s) return '';
  // 兼容 Google Sheets / Excel 单元格复制出来的外层引号和翻倍双引号 (""key"": ""val"")
  if (s.startsWith('"') && s.endsWith('"') && s.includes('""')) {
    s = s.slice(1, -1).replace(/""/g, '"').trim();
  } else if (s.startsWith('"[') && s.endsWith(']"')) {
    s = s.slice(1, -1).replace(/""/g, '"').trim();
  }
  // 截取最外层 JSON 数组 [...]
  const firstArr = s.indexOf('[');
  const lastArr = s.lastIndexOf(']');
  if (firstArr !== -1 && lastArr > firstArr) {
    s = s.slice(firstArr, lastArr + 1);
  }
  return s;
}

async function importCookiesJson({ partitionName, cookiesJson }) {
  if (!partitionName || !cookiesJson) {
    return { ok: false, message: '请粘贴有效的 Cookie JSON 内容' };
  }
  const cleaned = sanitizeCookieJsonString(cookiesJson);
  let list;
  try {
    list = JSON.parse(cleaned);
    if (!Array.isArray(list)) {
      return { ok: false, message: 'Cookie JSON 必须是数组格式（如 Cookie-Editor 导出的 JSON）' };
    }
  } catch (err) {
    return { ok: false, message: `JSON 解析失败: ${err.message}` };
  }

  const ses = session.fromPartition(partitionName);
  ses.setUserAgent(CLEAN_CHROME_UA);

  const isChatGptPart = String(partitionName).includes('chatgpt');

  const isSharedMasterPart = String(partitionName).includes('google_master');
  // 共享母号分区不可清空全部分区缓存（否则会冲掉其他站点的登录态/IndexedDB）；独立分区才清空旧缓存
  if (!isSharedMasterPart) try {
    await ses.clearStorageData({
      storages: ['cookies', 'localstorage', 'sessionstorage', 'serviceworkers', 'cachestorage']
    });
  } catch (_) {
    try {
      const existing = await ses.cookies.get({});
      for (const oldC of existing) {
        const host = String(oldC.domain || '').replace(/^\.+/, '');
        if (!host) continue;
        const u = `${oldC.secure ? 'https' : 'http'}://${host}${oldC.path || '/'}`;
        await ses.cookies.remove(u, oldC.name).catch(() => {});
      }
    } catch (_) {}
  }

  const nowSec = Date.now() / 1000;
  let successCount = 0;
  let failCount = 0;
  let hasChatGptSessionToken = false;
  let chatGptTokenExpired = false;

  for (const c of list) {
    if (!c || !c.name) continue;
    const name = String(c.name).trim();
    const rawDomain = String(c.domain || '').trim();
    const cleanHost = rawDomain.replace(/^\.+/, '') || (isChatGptPart ? 'chatgpt.com' : 'muse.ai');

    // 检查 ChatGPT 核心会话令牌是否缺失或已过期
    if (isChatGptPart && name.startsWith('__Secure-next-auth.session-token')) {
      hasChatGptSessionToken = true;
      if (!c.session && c.expirationDate && Number(c.expirationDate) < nowSec) {
        chatGptTokenExpired = true;
      }
    }

    // 跳过跨浏览器绑定的 cf_clearance，避免 Cloudflare 校验冲突强制踢下线
    if (isChatGptPart && name === 'cf_clearance') {
      continue;
    }

    // 跳过已明显过期的普通 Cookie
    if (!c.session && c.expirationDate && Number.isFinite(Number(c.expirationDate)) && Number(c.expirationDate) < nowSec) {
      continue;
    }

    try {
      const isHostPrefix = name.startsWith('__Host-');
      const isSecurePrefix = name.startsWith('__Secure-') || isHostPrefix;
      const cookiePath = isHostPrefix ? '/' : (c.path || '/');

      let sameSiteVal = undefined;
      if (c.sameSite !== null && c.sameSite !== undefined && String(c.sameSite).trim() !== '') {
        const s = String(c.sameSite).toLowerCase().trim();
        if (s === 'no_restriction' || s === 'none') sameSiteVal = 'no_restriction';
        else if (s === 'lax') sameSiteVal = 'lax';
        else if (s === 'strict') sameSiteVal = 'strict';
      }

      const secureFlag = isSecurePrefix || sameSiteVal === 'no_restriction' ? true : Boolean(c.secure ?? true);
      const scheme = secureFlag ? 'https' : 'http';
      const cookieUrl = c.url || `${scheme}://${cleanHost}${cookiePath}`;

      const details = {
        url: cookieUrl,
        name,
        value: String(c.value ?? ''),
        path: cookiePath,
        secure: secureFlag,
        httpOnly: Boolean(c.httpOnly ?? false)
      };

      // __Host- Cookie 与 hostOnly Cookie 绝对不能设置 domain，否则 Electron 会直接拒收
      if (!isHostPrefix && !c.hostOnly && rawDomain) {
        details.domain = rawDomain;
      }

      if (!c.session && c.expirationDate && Number.isFinite(Number(c.expirationDate))) {
        details.expirationDate = Number(c.expirationDate);
      }
      if (sameSiteVal) {
        details.sameSite = sameSiteVal;
      }

      try {
        await ses.cookies.set(details);
        successCount += 1;
      } catch (_firstErr) {
        const fallback = {
          url: `https://${cleanHost}${cookiePath}`,
          name,
          value: String(c.value ?? ''),
          path: cookiePath,
          secure: true,
          httpOnly: Boolean(c.httpOnly ?? false)
        };
        if (!c.session && c.expirationDate && Number.isFinite(Number(c.expirationDate))) {
          fallback.expirationDate = Number(c.expirationDate);
        }
        await ses.cookies.set(fallback);
        successCount += 1;
      }
    } catch (_) {
      failCount += 1;
    }
  }

  try { await ses.cookies.flushStore(); } catch (_) {}
  try { await ses.flushStorageData(); } catch (_) {}

  let extraWarn = '';
  if (isChatGptPart) {
    if (!hasChatGptSessionToken) {
      extraWarn = '（⚠️ 未检测到核心登录令牌 __Secure-next-auth.session-token，若打开仍提示过期请点「🌐 打开登录窗」直接登录）';
    } else if (chatGptTokenExpired) {
      extraWarn = '（⚠️ 该份 Cookie 的登录令牌本身已过期，请直接点「🌐 打开登录窗」重新登录）';
    }
  }

  return {
    ok: successCount > 0,
    successCount,
    failCount,
    message:
      successCount > 0
        ? `成功导入 ${successCount} 条 Cookie（跳过 ${failCount} 条）${extraWarn}`
        : `未能写入有效 Cookie（失败 ${failCount} 条）${extraWarn}`
  };
}

async function callAppsScriptBridge({ url, action, payload }) {
  let parsedScriptUrl;
  try {
    parsedScriptUrl = new URL(url);
  } catch (_) {
    return { ok: false, message: '请先填写有效的 Google Apps Script Web App URL' };
  }
  const allowedScriptHosts = ['script.google.com', 'script.googleusercontent.com'];
  if (parsedScriptUrl.protocol !== 'https:' || !allowedScriptHosts.includes(parsedScriptUrl.hostname.toLowerCase())) {
    return { ok: false, message: '安全限制：仅允许访问 https://script.google.com 或 script.googleusercontent.com' };
  }
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...(payload || {}) })
    });
    const text = await resp.text();
    try {
      return { ok: resp.ok, status: resp.status, data: JSON.parse(text) };
    } catch (_) {
      return { ok: resp.ok, status: resp.status, raw: text };
    }
  } catch (err) {
    return { ok: false, message: `请求失败: ${err.message}` };
  }
}

async function exportBackupFile(currentState) {
  const res = await dialog.showSaveDialog(mainWindow, {
    title: '导出 Velo X 配置备份',
    defaultPath: `velo-x-backup-${new Date().toISOString().slice(0, 10)}.json`,
    filters: [{ name: 'JSON 备份文件', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  fs.writeFileSync(res.filePath, JSON.stringify(currentState, null, 2), 'utf8');
  return { ok: true, filePath: res.filePath };
}

async function importBackupFile() {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: '选择要恢复的 Velo X 配置备份',
    properties: ['openFile'],
    filters: [{ name: 'JSON 备份文件', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePaths || !res.filePaths.length) {
    return { ok: false, canceled: true };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf8'));
    const merged = mergeDefaultState(raw);
    saveState(merged);
    return { ok: true, state: merged };
  } catch (err) {
    return { ok: false, message: `备份文件解析失败: ${err.message}` };
  }
}

let mainWindow = null;
let sharedViewerWindow = null;
let pendingViewerTabs = [];

function openInSharedViewerWindow(url, partition = 'persist:muse_viewer_shared', title = '') {
  if (!url || !/^https?:\/\//i.test(url)) return;

  if (!sharedViewerWindow || sharedViewerWindow.isDestroyed()) {
    pendingViewerTabs = [{ url, partition, title }];
    sharedViewerWindow = new BrowserWindow({
      width: 1420,
      height: 920,
      minWidth: 980,
      minHeight: 680,
      backgroundColor: '#0d1117',
      title: 'Velo X 云端与表格大屏工作窗',
      icon: fs.existsSync(APP_ICON_PATH) ? APP_ICON_PATH : undefined,
      webPreferences: {
        preload: path.join(__dirname, 'viewer-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: true
      }
    });

    sharedViewerWindow.loadFile(path.join(__dirname, 'renderer', 'viewer.html'));
    sharedViewerWindow.webContents.once('did-finish-load', () => {
      pendingViewerTabs.forEach((t) => {
        if (sharedViewerWindow && !sharedViewerWindow.isDestroyed()) {
          sharedViewerWindow.webContents.send('viewer:open-tab', t);
        }
      });
      pendingViewerTabs = [];
    });
    sharedViewerWindow.on('closed', () => {
      sharedViewerWindow = null;
      pendingViewerTabs = [];
    });
  } else {
    if (sharedViewerWindow.isMinimized()) sharedViewerWindow.restore();
    sharedViewerWindow.show();
    sharedViewerWindow.focus();
    if (sharedViewerWindow.webContents.isLoading()) {
      pendingViewerTabs.push({ url, partition, title });
    } else {
      sharedViewerWindow.webContents.send('viewer:open-tab', { url, partition, title });
    }
  }
}

let subtitleCloudWindow = null;
let pendingSubtitleCloudTabs = [];
const SUBTITLE_CLOUD_PARTITION = 'persist:velox_subtitle_cloud';

function openInSubtitleCloudWindow(url, title = '') {
  if (!url || !/^https?:\/\//i.test(url)) return;
  const tabPayload = { url, partition: SUBTITLE_CLOUD_PARTITION, title: title || '🎨 专属字幕与特效库', isSubtitleCloudWindow: true };

  if (!subtitleCloudWindow || subtitleCloudWindow.isDestroyed()) {
    pendingSubtitleCloudTabs = [tabPayload];
    subtitleCloudWindow = new BrowserWindow({
      width: 1440,
      height: 920,
      minWidth: 1000,
      minHeight: 680,
      backgroundColor: '#0d1117',
      title: '🎨 Velo X 智能压制 · 专属字幕库固定浏览器（本地修改永久记忆）',
      icon: fs.existsSync(APP_ICON_PATH) ? APP_ICON_PATH : undefined,
      webPreferences: {
        preload: path.join(__dirname, 'viewer-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: true
      }
    });

    subtitleCloudWindow.loadFile(path.join(__dirname, 'renderer', 'viewer.html'));
    subtitleCloudWindow.webContents.once('did-finish-load', () => {
      pendingSubtitleCloudTabs.forEach((t) => {
        if (subtitleCloudWindow && !subtitleCloudWindow.isDestroyed()) {
          subtitleCloudWindow.webContents.send('viewer:open-tab', t);
        }
      });
      pendingSubtitleCloudTabs = [];
    });
    subtitleCloudWindow.on('closed', async () => {
      try {
        const ses = session.fromPartition(SUBTITLE_CLOUD_PARTITION);
        if (ses && ses.cookies && typeof ses.cookies.flushStore === 'function') {
          await ses.cookies.flushStore().catch(() => {});
        }
      } catch (_) {}
      subtitleCloudWindow = null;
      pendingSubtitleCloudTabs = [];
    });
  } else {
    if (subtitleCloudWindow.isMinimized()) subtitleCloudWindow.restore();
    subtitleCloudWindow.show();
    subtitleCloudWindow.focus();
    if (subtitleCloudWindow.webContents.isLoading()) {
      pendingSubtitleCloudTabs.push(tabPayload);
    } else {
      subtitleCloudWindow.webContents.send('viewer:open-tab', tabPayload);
    }
  }
}

const memberPopoutWindows = new Map();
let popoutCascadeIndex = 0;

function broadcastMusePopoutState() {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const openIds = [];
      for (const [id, win] of memberPopoutWindows.entries()) {
        if (win && !win.isDestroyed()) openIds.push(id);
        else memberPopoutWindows.delete(id);
      }
      mainWindow.webContents.send('muse:popoutChanged', { openIds });
    }
  } catch (_) {}
}

function openMemberPopoutWindow(payload = {}) {
  const id = String(payload.id || '').trim();
  const url = String(payload.url || 'https://muse.ai').trim();
  const partition = String(payload.partition || (id ? `persist:muse_${id}` : 'persist:muse_viewer_shared')).trim();
  const name = String(payload.name || id || 'Muse 组员').trim();
  const groupName = String(payload.groupName || '').trim();
  if (!id || !/^https?:\/\//i.test(url)) return { ok: false, error: '无效的组员参数或网址' };

  const existing = memberPopoutWindows.get(id);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
    return { ok: true, reused: true, id };
  }

  let xPos;
  let yPos;
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const b = mainWindow.getBounds();
      const offset = (popoutCascadeIndex % 7) * 34;
      popoutCascadeIndex += 1;
      xPos = Math.max(20, b.x + 70 + offset);
      yPos = Math.max(20, b.y + 50 + offset);
    }
  } catch (_) {}

  const win = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    ...(Number.isFinite(xPos) && Number.isFinite(yPos) ? { x: xPos, y: yPos } : {}),
    backgroundColor: '#0d1117',
    title: `👤 ${name}${groupName ? ` (${groupName})` : ''} - Velo X 独立窗口`,
    icon: fs.existsSync(APP_ICON_PATH) ? APP_ICON_PATH : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'viewer-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true
    }
  });

  memberPopoutWindows.set(id, win);
  win.loadFile(path.join(__dirname, 'renderer', 'member-window.html'));
  win.webContents.once('did-finish-load', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('muse:init-member-window', {
        id,
        name,
        groupName,
        url,
        partition,
        driveUrl: String(payload.driveUrl || ''),
        sheetUrl: String(payload.sheetUrl || ''),
        googlePartition: String(payload.googlePartition || partition)
      });
    }
  });

  win.on('closed', async () => {
    memberPopoutWindows.delete(id);
    try {
      const ses = session.fromPartition(partition);
      if (ses && ses.cookies && typeof ses.cookies.flushStore === 'function') {
        await ses.cookies.flushStore().catch(() => {});
      }
    } catch (_) {}
    broadcastMusePopoutState();
  });

  broadcastMusePopoutState();
  return { ok: true, reused: false, id };
}

function resolvePartitionFromContents(contents) {
  try {
    const sp = contents.session && contents.session.getStoragePath ? contents.session.getStoragePath() : '';
    if (sp && sp.includes('Partitions')) {
      return `persist:${path.basename(sp)}`;
    }
  } catch (_) {}
  return 'persist:muse_viewer_shared';
}

function isGoogleWorkspaceUrl(url) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return (
      h === 'google.com' ||
      h.endsWith('.google.com') ||
      h === 'googleusercontent.com' ||
      h.endsWith('.googleusercontent.com')
    );
  } catch (_) {
    return false;
  }
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event, webPreferences, params) => {
    params.useragent = CLEAN_CHROME_UA;
    delete webPreferences.preload;
    delete webPreferences.preloadURL;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = false;
    if (!params.src || !/^https?:\/\//i.test(params.src)) {
      event.preventDefault();
    }
  });
  // 对 Google 登录页（accounts.google.com 等）动态切换 Firefox UA 并剥离 Chromium Client Hints，彻底解决「此浏览器或应用可能不安全」
  try {
    const targetSes = contents.session;
    if (targetSes && !targetSes.__veloxHeaderCleanHooked) {
      targetSes.__veloxHeaderCleanHooked = true;
      targetSes.webRequest.onBeforeSendHeaders(
        {
          urls: [
            'https://*.chatgpt.com/*', 'https://chatgpt.com/*',
            'https://*.openai.com/*', 'https://openai.com/*',
            'https://accounts.google.com/*', 'https://gds.google.com/*',
            'https://myaccount.google.com/*', 'https://accounts.youtube.com/*',
            'https://labs.google/*', 'https://flow.google.com/*', 'https://elevenlabs.io/*', 'https://*.elevenlabs.io/*'
          ]
        },
        (details, callback) => {
          const headers = { ...(details.requestHeaders || {}) };
          const urlStr = String(details.url || '');
          const isGoogleAuth = /^https:\/\/(accounts\.google\.com|gds\.google\.com|myaccount\.google\.com|accounts\.youtube\.com)\//i.test(urlStr);
          if (isGoogleAuth) {
            headers['User-Agent'] = GOOGLE_AUTH_FIREFOX_UA;
            for (const k of Object.keys(headers)) {
              const lk = k.toLowerCase();
              if (lk.startsWith('sec-ch-ua') || lk === 'x-client-data') {
                delete headers[k];
              }
            }
          } else {
            headers['User-Agent'] = CLEAN_CHROME_UA;
            for (const k of Object.keys(headers)) {
              const lk = k.toLowerCase();
              if (lk === 'sec-ch-ua') {
                headers[k] = '"Google Chrome";v="130", "Chromium";v="130", "Not_A Brand";v="24"';
              } else if (lk === 'sec-ch-ua-full-version-list') {
                headers[k] = '"Google Chrome";v="130.0.6723.117", "Chromium";v="130.0.6723.117", "Not_A Brand";v="24.0.0.0"';
              }
            }
          }
          callback({ requestHeaders: headers });
        }
      );
    }
    const syncDynamicUaForUrl = (navUrl) => {
      if (!navUrl) return;
      try {
        if (/^https:\/\/(accounts\.google\.com|gds\.google\.com|myaccount\.google\.com|accounts\.youtube\.com)\//i.test(navUrl)) {
          contents.setUserAgent(GOOGLE_AUTH_FIREFOX_UA);
        } else if (/^https:\/\/(chatgpt\.com|.*\.openai\.com|labs\.google|flow\.google\.com|.*elevenlabs\.io)/i.test(navUrl)) {
          contents.setUserAgent(CLEAN_CHROME_UA);
        }
      } catch (_) {}
    };
    contents.on('will-navigate', (_ev, navUrl) => syncDynamicUaForUrl(navUrl));
    contents.on('will-redirect', (_ev, navUrl) => syncDynamicUaForUrl(navUrl));
    contents.on('did-start-navigation', (_ev, navUrl, _isInPlace, isMainFrame) => {
      if (isMainFrame) syncDynamicUaForUrl(navUrl);
    });
  } catch (_) {}

  if (contents.getType() === 'webview') {
    contents.setWindowOpenHandler(({ url }) => {
      if (url && /^https?:\/\/|^about:blank/i.test(url)) {
        const currentPart = resolvePartitionFromContents(contents);
        const isAuthOrBindPopup =
          /^about:blank/i.test(url) ||
          /auth\.openai\.com|accounts\.google\.com|login\.microsoftonline\.com|appleid\.apple\.com|chatgpt\.com\/auth|oauth2?|authorize|\/connect\/google|\/auth\/google|consent|docs\.google\.com\/picker|drive\.google\.com\/.*picker|integrations?\/google/i.test(url);

        // 允许所有原生 OAuth / Google Drive / Google Sheets 绑定授权弹窗在同一分区打开（保留 window.opener 回调，彻底解决 Muse 组员无法在软件内绑定云端与表格的问题！）
        if (isAuthOrBindPopup) {
          return {
            action: 'allow',
            overrideBrowserWindowOptions: {
              width: 620,
              height: 740,
              autoHideMenuBar: true,
              webPreferences: {
                partition: currentPart,
                nodeIntegration: false,
                contextIsolation: true
              }
            }
          };
        }

        const curState = loadState();
        const isMuseMemberPart = currentPart.startsWith('persist:muse_');
        let targetPart = currentPart;
        if (isGoogleWorkspaceUrl(url) && isMuseMemberPart) {
          // 按该组员绑定的 Google 邮箱分区打开云端/表格大屏窗（默认走软件主邮箱！）
          const memberId = currentPart.replace(/^persist:muse_/, '');
          const acc = (curState?.accounts || []).find((a) => a.id === memberId);
          const gcList = normalizeGoogleCloudAccounts(curState?.googleCloudAccounts);
          const primaryGc = gcList.find((g) => g.isPrimary) || gcList[0];
          const chosenGcId = String(acc?.cloud?.googleAccountId || '').trim();
          if (chosenGcId === 'self') {
            targetPart = currentPart;
          } else if (chosenGcId && chosenGcId !== 'primary') {
            const exactGc = gcList.find((g) => g.id === chosenGcId);
            targetPart = exactGc ? exactGc.partition : (primaryGc ? primaryGc.partition : currentPart);
          } else if (primaryGc && primaryGc.partition) {
            targetPart = primaryGc.partition;
          } else if (curState?.settings?.shareLeaderGoogleForViewer !== false) {
            const leaderId = curState?.leader?.id || 'leader-main';
            targetPart = `persist:muse_${leaderId}`;
          }
        }
        openInSharedViewerWindow(url, targetPart);
      }
      return { action: 'deny' };
    });
  }
});

async function selectLocalFolder() {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: '选择本地图片保存目录（推荐选 Google Drive 同步文件夹）',
    properties: ['openDirectory', 'createDirectory']
  });
  if (res.canceled || !res.filePaths || !res.filePaths.length) {
    return { ok: false, canceled: true };
  }
  return { ok: true, dirPath: res.filePaths[0] };
}

function sanitizeFilename(name) {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  let base = cleaned || `chatgpt_${Date.now()}.png`;
  const extMatch = base.match(/\.(png|jpg|jpeg|webp|mp4|webm|mov)$/i);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.png';
  let stem = extMatch ? base.slice(0, -ext.length).trim() : base;
  // 防止超长中文文件名触发系统路径长度限制，并去掉 Windows 不允许的末尾点/空格
  stem = stem.replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem)) {
    stem = `img_${stem}`;
  }
  if (stem.length > 70) {
    stem = stem.slice(0, 70).replace(/[. ]+$/, '').trim();
  }
  return `${stem || `chatgpt_${Date.now()}`}${ext}`;
}

function isValidDownloadedMediaBuf(buf, contentType = '') {
  if (!buf || buf.length < 1000) return false;
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('text/plain')) {
    return false;
  }
  const head = buf.slice(0, 64).toString('utf8').trim().toLowerCase();
  if (head.startsWith('<!doctype') || head.startsWith('<html') || head.startsWith('<?xml') || head.startsWith('{"error')) {
    return false;
  }
  return true;
}

function decodeDataUrlToBuf(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(?:image|video|application\/octet-stream)\/[a-zA-Z0-9+.-]+;base64,(.+)$/);
  const b64 = match ? match[1] : (dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl);
  if (!b64) return null;
  try {
    const buf = Buffer.from(b64, 'base64');
    return isValidDownloadedMediaBuf(buf, 'image/png') ? buf : null;
  } catch (_) {
    return null;
  }
}

async function saveChatGptImage({ saveDir, subPath, filename, dataUrl, imageUrl, partitionName }) {
  if (!saveDir || !String(saveDir).trim()) {
    return { ok: false, message: '请先在「🎨 生图桥接」中设置有效的本地保存目录' };
  }
  const cleanSaveDir = String(saveDir).trim();
  if (!fs.existsSync(cleanSaveDir)) {
    try {
      fs.mkdirSync(cleanSaveDir, { recursive: true });
    } catch (_) {
      return { ok: false, message: `本地保存目录不存在且无法创建：${cleanSaveDir}` };
    }
  }
  try {
    let buf = null;
    let fetchErrMsg = '';
    let downloadSource = '';

    // 通道 1：优先使用主进程 session.fetch 直接下载无损原图（自动携带对应账号 Cookie）
    if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
      try {
        const imgParsed = new URL(imageUrl);
        const h = imgParsed.hostname.toLowerCase();
        if (
          h === 'localhost' ||
          h === '::1' ||
          /^127\./.test(h) ||
          /^10\./.test(h) ||
          /^192\.168\./.test(h) ||
          /^169\.254\./.test(h) ||
          /^172\.(1[6-9]|2\d|3[01])\./.test(h)
        ) {
          return { ok: false, message: '安全拦截：禁止从内网或本机地址下载图片' };
        }
        const ses = partitionName ? session.fromPartition(partitionName) : session.defaultSession;
        const isGoogle = imageUrl.includes('labs.google') || imageUrl.includes('googleusercontent.com') || imageUrl.includes('google') || imageUrl.includes('gstatic');
        // 读取分区 Cookie 并做严格 ASCII 清洗，优先用 Node 原生 fetch 绕过 Chromium CORS net::ERR_FAILED！
        let cookieStr = '';
        try {
          const [cUrl, cDom] = await Promise.all([
            ses.cookies.get({ url: imageUrl }).catch(() => []),
            isGoogle ? ses.cookies.get({ domain: 'google.com' }).catch(() => []) : Promise.resolve([])
          ]);
          const cmap = new Map();
          for (const c of [...cDom, ...cUrl]) {
            if (!c || !c.name) continue;
            const nm = String(c.name).trim();
            if (!/^[\x21-\x7e]+$/.test(nm)) continue;
            const rv = String(c.value ?? '');
            cmap.set(nm, /^[\x20-\x7e]*$/.test(rv) ? rv : encodeURIComponent(rv));
          }
          cookieStr = Array.from(cmap.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
        } catch (_) {}

        const dlHeaders = {
          Referer: isGoogle ? 'https://flow.google.com/' : 'https://chatgpt.com/',
          Accept: 'image/avif,image/webp,image/apng,image/*,video/*,*/*;q=0.8',
          'User-Agent': CLEAN_CHROME_UA,
          ...(cookieStr ? { Cookie: cookieStr } : {})
        };

        let resp = null;
        try {
          resp = await fetch(imageUrl, { method: 'GET', redirect: 'follow', headers: dlHeaders });
        } catch (nodeErr) {
          fetchErrMsg = `Node拉取异常: ${nodeErr.message || nodeErr}`;
        }
        if (!resp || !resp.ok) {
          try {
            const sesHeaders = {
              Referer: isGoogle ? 'https://flow.google.com/' : 'https://chatgpt.com/',
              Accept: 'image/avif,image/webp,image/apng,image/*,video/*,*/*;q=0.8',
              'User-Agent': CLEAN_CHROME_UA
            };
            const resp2 = await ses.fetch(imageUrl, { method: 'GET', redirect: 'follow', credentials: 'include', headers: sesHeaders });
            if (resp2 && resp2.ok) resp = resp2;
            else if (!resp) resp = resp2;
          } catch (sesErr) {
            if (!fetchErrMsg) fetchErrMsg = `主进程下载异常: ${sesErr.message || sesErr}`;
          }
        }
        if (resp && resp.ok) {
          const ct = resp.headers?.get?.('content-type') || '';
          const arrBuf = await resp.arrayBuffer();
          const cand = Buffer.from(arrBuf);
          if (isValidDownloadedMediaBuf(cand, ct)) {
            buf = cand;
            downloadSource = 'node-or-session-fetch';
          } else {
            fetchErrMsg = `主进程拉取返回非媒体数据 (${ct || 'unknown'}, ${cand.length}B)`;
          }
        } else if (resp) {
          fetchErrMsg = `主进程下载失败 (HTTP ${resp.status})`;
        }
      } catch (fe) {
        fetchErrMsg = `主进程下载异常: ${fe.message}`;
      }
    }

    // 通道 2：若主进程 ses.fetch 被 403/401/Cloudflare 拦截，自动无感回退到网页内带 Cookie 抓取的 dataUrl！
    if (!buf && dataUrl) {
      const decoded = decodeDataUrlToBuf(dataUrl);
      if (decoded) {
        buf = decoded;
        downloadSource = 'webview-dataurl';
      }
    }

    if (!buf || buf.length < 1000) {
      return {
        ok: false,
        message: fetchErrMsg || `未获取到有效图片数据（体积仅 ${buf ? buf.length : 0} 字节）`
      };
    }

    const safeName = sanitizeFilename(filename);
    let targetDir = cleanSaveDir;
    let cleanSubPath = '';
    if (subPath && typeof subPath === 'string') {
      const segs = subPath
        .split(/[\\/]/)
        .map((s) => s.replace(/[\\/:*?"<>|]/g, '_').trim())
        .filter((s) => s && s !== '.' && s !== '..');
      if (segs.length > 0) {
        cleanSubPath = segs.join('/');
        targetDir = path.join(cleanSaveDir, ...segs);
        fs.mkdirSync(targetDir, { recursive: true });
      }
    }
    const resolvedBase = path.resolve(cleanSaveDir);
    const targetPath = path.resolve(targetDir, safeName);
    const relCheck = path.relative(resolvedBase, targetPath);
    if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
      return { ok: false, message: '安全拦截：目标路径超出允许的保存目录' };
    }
    fs.writeFileSync(targetPath, buf);
    const relativePath = cleanSubPath ? `${cleanSubPath}/${safeName}` : safeName;
    return {
      ok: true,
      filePath: targetPath,
      filename: safeName,
      subPath: cleanSubPath,
      relativePath,
      bytes: buf.length,
      downloadSource
    };
  } catch (err) {
    return { ok: false, message: `保存图片失败: ${err.message}` };
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 760,
    minHeight: 700,
    backgroundColor: '#0b1120',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    ...(process.platform === 'darwin'
      ? { trafficLightPosition: { x: 14, y: 13 } }
      : { titleBarOverlay: { color: '#0f172a', symbolColor: '#cbd5e1', height: 42 } }),
    icon: fs.existsSync(APP_ICON_PATH) ? APP_ICON_PATH : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      backgroundThrottling: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}


// ===== 🔐 本地加密账号密码库 & KeePass (.kdbx / .xml) IPC（严禁暴露给 MCP / 本地 HTTP）=====
ipcMain.handle('vault:getState', () => {
  try { return accountVault.getState(); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('vault:unlock', (_e, payload = {}) => {
  try { return accountVault.unlock(payload.password); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('vault:setMasterPassword', (_e, payload = {}) => {
  try { return accountVault.setMasterPassword(payload.password); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('vault:removeMasterPassword', (_e, payload = {}) => {
  try { return accountVault.removeMasterPassword(payload.password); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('vault:resetWithRecovery', (_e, payload = {}) => {
  try { return accountVault.resetWithRecovery(payload.code, payload.password); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('vault:saveCred', (_e, payload = {}) => {
  try { return accountVault.saveCred(payload || {}); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('vault:deleteCreds', (_e, payload = {}) => {
  try { return accountVault.deleteCreds(payload.ids || []); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('vault:getTotp', (_e, payload = {}) => {
  try {
    if (payload.secret) return { ok: true, ...accountVault.generateTotp(payload.secret) };
    return accountVault.getTotpForSlot(payload.id);
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});
ipcMain.handle('vault:getCredForLogin', (_e, payload = {}) => {
  try {
    const rec = accountVault.decryptRecord(String(payload.id || ''));
    if (!rec) return { ok: false, error: '该槽位未保存账密' };
    return { ok: true, cred: rec };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});
ipcMain.handle('vault:parseAccountText', (_e, payload = {}) => {
  try {
    const items = accountVault.parseAccountLines(payload.text || '');
    return { ok: true, total: items.length, withOtp: items.filter((x) => Boolean(x.twoFactorCode)).length, items };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});
ipcMain.handle('vault:parseKeePassFile', async (_e, payload = {}) => {
  try { return await accountVault.parseKeePassBuffer(payload || {}); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('vault:stopRealChromeLogin', () => {
  try { return stopActiveRealChromeLogin(); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});

ipcMain.handle('vault:loginWithRealChrome', async (_e, payload = {}) => {
  try {
    const slotId = String(payload.id || '').trim();
    const platform = payload.platform === 'flow' ? 'flow' : (payload.platform === 'elevenlabs' ? 'elevenlabs' : 'chatgpt');
    const partitionName = String(payload.partitionName || '').trim();
    const startUrl = String(payload.startUrl || (platform === 'flow' ? 'https://flow.google.com/' : (platform === 'elevenlabs' ? 'https://elevenlabs.io/app/sign-in' : 'https://chatgpt.com/'))).trim();
    if (!slotId || !partitionName) return { ok: false, error: '缺少槽位 ID 或会话分区' };

    const rec = accountVault.decryptRecord(slotId);
    if (!rec || !rec.email || !rec.password) {
      return { ok: false, error: '该槽位未保存账密或密码库未解锁' };
    }
    const chromeBin = detectDedicatedChromeBinary('');
    const isGmail = /@(gmail|googlemail)\.com$/i.test(rec.email);
    const useGoogleOAuth = payload.useGoogleOAuth !== undefined ? Boolean(payload.useGoogleOAuth) : (platform === 'flow' || isGmail);

    return await runRealChromeCdpLogin({
      chromeBin,
      userDataDir: app.getPath('userData'),
      slotId,
      platform,
      startUrl,
      email: rec.email,
      password: rec.password,
      twoFactorSecret: rec.twoFactorSecret || '',
      useGoogleOAuth,
      visibleWindow: Boolean(payload.visibleWindow),
      getTotpFn: (sec) => accountVault.generateTotp(sec),
      importCookiesFn: importCookiesJson,
      syncElevenStorageFn: syncElevenLabsStorageToPartition,
      partitionName,
      onProgress: (stepMsg) => {
        try {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('vault:loginProgress', { id: slotId, step: stepMsg });
          }
        } catch (_) {}
      }
    });
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('vault:checkSlotHealth', async (_e, payload = {}) => {
  try {
    const platform = payload.platform === 'flow' ? 'flow' : (payload.platform === 'elevenlabs' ? 'elevenlabs' : 'chatgpt');
    if (platform === 'elevenlabs') {
      const partStr = String(payload.partitionName || '').trim();
      const sesEl = partStr ? session.fromPartition(partStr) : null;
      const bearerToken = (!payload.apiKey && partStr) ? await extractElevenLabsBearerFromPartition(partStr) : '';
      const sub = await elevenLabsService.getAccountSubscription(sesEl, { apiKey: payload.apiKey || '', bearerToken, ua: CLEAN_CHROME_UA });
      if (sub && sub.ok) {
        return {
          ok: true, healthy: sub.remaining > 0, code: sub.remaining > 0 ? 'ok' : 'quota_exceeded',
          remainingChars: sub.remaining, charLimit: sub.limit, nextResetUnix: sub.nextResetUnix || 0, tier: sub.tier,
          reason: `ElevenLabs 在线 · 剩余 ${sub.remaining.toLocaleString()} / ${sub.limit.toLocaleString()} 字`
        };
      }
      const errStr = String(sub?.error || '无会话');
      const isBan = /unusual_activity|detected_unusual_activity|banned|suspended|disabled/i.test(errStr);
      return { ok: true, healthy: false, code: isBan ? 'banned' : 'not_logged_in', isBanned: isBan, reason: isBan ? `ElevenLabs 账号被风控/封禁 (${errStr})` : `ElevenLabs 未登录 (${errStr})` };
    }
    const partitionName = String(payload.partitionName || '').trim();
    if (!partitionName) return { ok: false, healthy: false, code: 'no_partition', reason: '缺少独立会话分区' };

    const ses = session.fromPartition(partitionName);
    const nowSec = Math.floor(Date.now() / 1000);
    const allCookies = await ses.cookies.get({});

    const isUnexpired = (c) => !c.expirationDate || Number(c.expirationDate) > nowSec + 30;

    if (platform === 'chatgpt') {
      const gptCookies = allCookies.filter((c) => /(chatgpt\.com|openai\.com)$/i.test(String(c.domain || '').replace(/^\.+/, '')));
      const sessionTok = gptCookies.find((c) => /^__Secure-next-auth\.session-token(\.\d+)?$/i.test(c.name) && isUnexpired(c) && String(c.value || '').length > 12);
      if (!sessionTok) {
        return {
          ok: true,
          healthy: false,
          code: 'not_logged_in',
          reason: gptCookies.length > 0 ? '登录会话已过期（无有效 Session Cookie）' : '未登录（尚未导入 Cookie 或自动登录）',
          cookieCount: gptCookies.length
        };
      }
      // 发起轻量级在线会话核验，确认未被封号/踢下线
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 7500);
        const resp = await ses.fetch('https://chatgpt.com/api/auth/session', {
          method: 'GET',
          credentials: 'include',
          signal: ctrl.signal,
          headers: {
            'User-Agent': CLEAN_CHROME_UA,
            Accept: 'application/json'
          }
        });
        clearTimeout(timer);
        if (resp.ok) {
          const j = await resp.json().catch(() => null);
          if (j && (j.user?.email || j.accessToken)) {
            return {
              ok: true,
              healthy: true,
              code: 'ok',
              email: j.user?.email || '',
              reason: j.user?.email ? `在线验证通过 (${j.user.email})` : '在线验证通过',
              cookieCount: gptCookies.length
            };
          }
          if (j && Object.keys(j).length === 0) {
            return {
              ok: true,
              healthy: false,
              code: 'session_expired',
              reason: '会话已失效（接口返回未登录）',
              cookieCount: gptCookies.length
            };
          }
        } else if (resp.status === 401) {
          return { ok: true, healthy: false, code: 'unauthorized', reason: '账号登录已失效 (401)', cookieCount: gptCookies.length };
        }
      } catch (_) {
        // Cloudflare 拦截后台 fetch 或网络波动时，回退到本地未过期 Session Cookie 判定
      }
      return {
        ok: true,
        healthy: true,
        code: 'cookie_valid',
        reason: '本地 Session Cookie 有效',
        cookieCount: gptCookies.length
      };
    } else {
      // Google Flow
      const gCookies = allCookies.filter((c) => /(google\.com|labs\.google)$/i.test(String(c.domain || '').replace(/^\.+/, '')));
      const hasGoogleAuth = gCookies.some((c) => /^(SID|__Secure-1PSID|__Secure-3PSID|SAPISID|__Secure-next-auth\.session-token)$/i.test(c.name) && isUnexpired(c) && String(c.value || '').length > 10);
      if (!hasGoogleAuth) {
        return {
          ok: true,
          healthy: false,
          code: 'not_logged_in',
          reason: gCookies.length > 0 ? 'Google 登录态已过期' : '未登录（无有效 Google 会话）',
          cookieCount: gCookies.length
        };
      }
      // 真实静默探测 flow.google.com 登录态、权限与 nzlxg 真实剩余点数 + 下次刷新时间（绝不假报「Cookie 有效」！）
      let probeWin = null;
      try {
        probeWin = new BrowserWindow({
          show: false, width: 640, height: 480, skipTaskbar: true,
          webPreferences: { partition: partitionName, contextIsolation: true, nodeIntegration: false }
        });
        probeWin.webContents.setUserAgent(CLEAN_CHROME_UA);
        await new Promise((resolve) => {
          const t = setTimeout(resolve, 14000);
          probeWin.webContents.once('did-finish-load', () => { setTimeout(() => { clearTimeout(t); resolve(); }, 1800); });
          probeWin.loadURL('https://flow.google.com/').catch(() => { clearTimeout(t); resolve(); });
        });
        const probeRes = await probeWin.webContents.executeJavaScript(`(async () => {
          try {
            const href = String(location.href || '');
            const path = String(location.pathname || '');
            const txt = String((document.body && document.body.innerText) || '');
            if (href.includes('accounts.google.com') || /^\\/about(\\/|$)/i.test(path)) {
              return { kind: 'signedOut', reason: 'Flow 未登录（停在 /about 或登录页）' };
            }
            if (/(must be (?:at least )?18|必须年满\\s*18|don['’]?t (?:seem to )?have access|not available in your country|无权.{0,4}访问|账号受限|suspended)/i.test(txt)) {
              return { kind: 'banned', reason: '该谷歌号无 Flow 权限或受限' };
            }
            let credits = null;
            let nextRefreshAt = 0;
            let email = '';
            const G = window.WIZ_global_data;
            if (G && typeof G.oPEP7c === 'string' && G.oPEP7c.includes('@')) email = G.oPEP7c;
            if (G && G.SNlM0e) {
              try {
                const rpcUrl = '/_/AiSandboxAngularFrontend/data/batchexecute?rpcids=nzlxg&source-path=' + encodeURIComponent(path || '/') + '&bl=' + encodeURIComponent(G.cfb2h || '') + '&f.sid=' + encodeURIComponent(G.FdrFJe || '') + '&hl=en&_reqid=' + (100000 + Math.floor(Math.random() * 800000)) + '&rt=c';
                const body = 'f.req=' + encodeURIComponent(JSON.stringify([[['nzlxg', '[]', null, 'generic']]])) + '&at=' + encodeURIComponent(G.SNlM0e) + '&';
                const resp = await fetch(rpcUrl, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8', 'x-same-domain': '1' }, body });
                const rtxt = await resp.text();
                const m = rtxt.match(/"nzlxg","\\[(\\d+),(?:\\\\.|[^"\\\\])*?\\[(\\d{9,11}),\\d+\\]\\]"/) || rtxt.match(/"nzlxg","\\[(\\d+),/);
                if (m) {
                  credits = Number(m[1]);
                  if (m[2]) nextRefreshAt = Number(m[2]) * 1000;
                }
              } catch (_) {}
            }
            if (credits === null) {
              const cm = txt.match(/(\\d+)\\s*(?:Google\\s*Flow\\s*)?(?:AI\\s*)?(?:credits?|点数|點數|积分|積分)/i);
              if (cm) credits = Number(cm[1]);
            }
            const hasSignedInUI = Boolean(document.querySelector('flow-header-user-icon, div.header-user-button, img[src*="googleusercontent.com"], flow-rich-text-editor, textarea, [contenteditable="true"]')) || (G && G.SNlM0e);
            if (!hasSignedInUI) return { kind: 'signedOut', reason: 'Flow 未登录（无有效用户会话）' };
            return { kind: 'ok', credits, nextRefreshAt, email };
          } catch (e) {
            return { kind: 'error', reason: e.message || String(e) };
          }
        })()`, true).catch(() => ({ kind: 'error', reason: '页面脚本检测异常' }));

        if (probeRes && probeRes.kind === 'signedOut') {
          return { ok: true, healthy: false, code: 'not_logged_in', reason: probeRes.reason || 'Flow 未登录', cookieCount: gCookies.length };
        }
        if (probeRes && probeRes.kind === 'banned') {
          return { ok: true, healthy: false, code: 'banned', isBanned: true, reason: probeRes.reason || '无 Flow 权限/受限', cookieCount: gCookies.length };
        }
        if (probeRes && probeRes.kind === 'ok') {
          const cr = Number.isFinite(Number(probeRes.credits)) ? Number(probeRes.credits) : null;
          const nr = Number(probeRes.nextRefreshAt) > Date.now() ? Number(probeRes.nextRefreshAt) : 0;
          if (cr !== null && cr < 10) {
            return {
              ok: true, healthy: false, code: 'quota_exceeded',
              flowCredits: cr, nextRefreshAt: nr, email: probeRes.email || '',
              reason: `Flow 积分不足（仅剩 ${cr} 点，最低需 10 点）`, cookieCount: gCookies.length
            };
          }
          return {
            ok: true, healthy: true, code: 'ok',
            flowCredits: cr, nextRefreshAt: nr, email: probeRes.email || '',
            reason: cr !== null ? `Flow 在线 · 剩余 ${cr} 点` : 'Flow 在线可用', cookieCount: gCookies.length
          };
        }
      } catch (_) {
      } finally {
        try { if (probeWin && !probeWin.isDestroyed()) probeWin.destroy(); } catch (_) {}
      }
      return {
        ok: true,
        healthy: false,
        code: 'not_logged_in',
        reason: 'Flow 实测未确认登录态（请点「🌐 唤醒」确认或重新登录）',
        cookieCount: gCookies.length
      };
    }
  } catch (err) {
    return { ok: false, healthy: false, code: 'error', reason: err.message || String(err) };
  }
});

ipcMain.handle('vault:purgePartitions', async (_e, payload = {}) => {
  const parts = Array.isArray(payload.partitions) ? payload.partitions : [];
  let cleared = 0;
  for (const p of parts) {
    if (!p) continue;
    try {
      const ses = session.fromPartition(String(p));
      await ses.clearStorageData({ storages: ['cookies', 'localstorage', 'sessionstorage', 'serviceworkers', 'cachestorage'] });
      cleared += 1;
    } catch (_) {}
  }
  return { ok: true, cleared };
});


function resolveAnyFfmpegBin() {
  try {
    const rt = detectBundledRuntime();
    if (rt && rt.ffmpegDir) {
      const cand = path.join(rt.ffmpegDir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
      if (fs.existsSync(cand)) return cand;
    }
  } catch (_) {}
  const cands = process.platform === 'darwin'
    ? ['/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg', '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg']
    : (process.platform === 'win32' ? ['C:\\ffmpeg\\bin\\ffmpeg.exe'] : ['/usr/bin/ffmpeg']);
  for (const c of cands) { try { if (fs.existsSync(c)) return c; } catch (_) {} }
  return '';
}

// 自动从已登录的 ElevenLabs 独立会话分区提取 Firebase Bearer Token（免 API Key 直连原站 5000+ 声线库与合成接口！）
const elevenBearerCache = new Map();

function attachElevenBearerSniffer(part) {
  try {
    const ses = session.fromPartition(part);
    if (!ses || ses.__veloxElevenSnifferAttached) return;
    ses.__veloxElevenSnifferAttached = true;
    ses.webRequest.onBeforeSendHeaders(
      { urls: ['https://api.elevenlabs.io/*', 'https://api.us.elevenlabs.io/*', 'https://elevenlabs.io/*'] },
      (details, callback) => {
        try {
          const h = details.requestHeaders || {};
          const auth = h.Authorization || h.authorization || '';
          if (typeof auth === 'string' && /^Bearer\s+([A-Za-z0-9._-]{40,})$/i.test(auth.trim())) {
            const tok = auth.trim().replace(/^Bearer\s+/i, '').trim();
            elevenBearerCache.set(part, { token: tok, expAt: Date.now() + 45 * 60 * 1000 });
          }
        } catch (_) {}
        callback({ requestHeaders: details.requestHeaders });
      }
    );
  } catch (_) {}
}

async function syncElevenLabsStorageToPartition({ partitionName, storageDump } = {}) {
  const part = String(partitionName || '').trim();
  if (!part || !storageDump || typeof storageDump !== 'object') return { ok: false };
  const tok = String(storageDump.accessToken || '').trim();
  if (tok && tok.length > 40) {
    elevenBearerCache.set(part, { token: tok, expAt: Date.now() + 45 * 60 * 1000 });
  }
  const lsEntries = (storageDump.localStorage && typeof storageDump.localStorage === 'object') ? storageDump.localStorage : {};
  const idbRecords = Array.isArray(storageDump.idbRecords) ? storageDump.idbRecords : [];
  if (Object.keys(lsEntries).length === 0 && idbRecords.length === 0) {
    return { ok: Boolean(tok), hasToken: Boolean(tok) };
  }
  let win = null;
  try {
    attachElevenBearerSniffer(part);
    win = new BrowserWindow({
      show: false, width: 420, height: 320, skipTaskbar: true,
      webPreferences: { partition: part, contextIsolation: true, nodeIntegration: false }
    });
    win.webContents.setUserAgent(CLEAN_CHROME_UA);
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 12000);
      win.webContents.once('did-finish-load', () => { clearTimeout(t); resolve(); });
      win.loadURL('https://elevenlabs.io/app/sign-in').catch(() => { clearTimeout(t); resolve(); });
    });
    const payloadStr = JSON.stringify({ lsEntries, idbRecords });
    await win.webContents.executeJavaScript(`(async () => {
      const data = ${payloadStr};
      try {
        for (const [k, v] of Object.entries(data.lsEntries || {})) {
          try { localStorage.setItem(k, String(v)); } catch (_) {}
        }
      } catch (_) {}
      try {
        const recs = Array.isArray(data.idbRecords) ? data.idbRecords : [];
        if (recs.length > 0) {
          await new Promise((res) => {
            const req = indexedDB.open('firebaseLocalStorageDb', 1);
            req.onupgradeneeded = () => {
              const db = req.result;
              if (!db.objectStoreNames.contains('firebaseLocalStorage')) {
                db.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
              }
            };
            req.onerror = () => res(false);
            req.onsuccess = () => {
              try {
                const db = req.result;
                if (!db.objectStoreNames.contains('firebaseLocalStorage')) return res(false);
                const tx = db.transaction('firebaseLocalStorage', 'readwrite');
                const store = tx.objectStore('firebaseLocalStorage');
                for (const r of recs) {
                  try { if (r && r.fbase_key) store.put(r); } catch (_) {}
                }
                tx.oncomplete = () => res(true);
                tx.onerror = () => res(false);
              } catch (_) { res(false); }
            };
          });
        }
      } catch (_) {}
      return true;
    })()`, true).catch(() => false);
    const ses = session.fromPartition(part);
    if (ses && ses.cookies && typeof ses.cookies.flushStore === 'function') {
      await ses.cookies.flushStore().catch(() => {});
    }
    return { ok: true, hasToken: Boolean(tok), syncedRecords: idbRecords.length };
  } catch (err) {
    return { ok: Boolean(tok), error: err.message || String(err) };
  } finally {
    try { if (win && !win.isDestroyed()) win.destroy(); } catch (_) {}
  }
}

async function extractElevenLabsBearerFromPartition(partitionName) {
  const part = String(partitionName || '').trim();
  if (!part) return '';
  attachElevenBearerSniffer(part);
  const cached = elevenBearerCache.get(part);
  if (cached && cached.token && cached.expAt > Date.now() + 60000) return cached.token;
  let win = null;
  try {
    win = new BrowserWindow({
      show: false, width: 460, height: 360, skipTaskbar: true,
      webPreferences: { partition: part, contextIsolation: true, nodeIntegration: false }
    });
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 12000);
      win.webContents.once('did-finish-load', () => { setTimeout(() => { clearTimeout(t); resolve(); }, 1800); });
      win.loadURL('https://elevenlabs.io/app/voice-library').catch(() => { clearTimeout(t); resolve(); });
    });
    const sniffed = elevenBearerCache.get(part);
    if (sniffed && sniffed.token && sniffed.token.length > 40) return sniffed.token;
    const tok = await win.webContents.executeJavaScript(`(async () => {
      try {
        const readIdb = () => new Promise((res) => {
          const req = indexedDB.open('firebaseLocalStorageDb');
          req.onerror = () => res('');
          req.onsuccess = () => {
            try {
              const db = req.result;
              if (!db.objectStoreNames.contains('firebaseLocalStorage')) return res('');
              const tx = db.transaction('firebaseLocalStorage', 'readonly');
              const store = tx.objectStore('firebaseLocalStorage');
              const all = store.getAll();
              all.onsuccess = () => {
                for (const row of (all.result || [])) {
                  const t = row?.value?.stsTokenManager?.accessToken;
                  if (t && String(t).length > 40) return res(String(t));
                }
                res('');
              };
              all.onerror = () => res('');
            } catch (_) { res(''); }
          };
        });
        const idbTok = await readIdb();
        if (idbTok) return idbTok;
        for (let i = 0; i < localStorage.length; i++) {
          const v = localStorage.getItem(localStorage.key(i)) || '';
          if (v.includes('accessToken') && v.includes('stsTokenManager')) {
            try {
              const parsed = JSON.parse(v);
              if (parsed?.stsTokenManager?.accessToken) return String(parsed.stsTokenManager.accessToken);
            } catch (_) {}
          }
        }
      } catch (_) {}
      return '';
    })()`, true).catch(() => '');
    if (tok && tok.length > 40) {
      elevenBearerCache.set(part, { token: tok, expAt: Date.now() + 25 * 60 * 1000 });
      return tok;
    }
  } catch (_) {
  } finally {
    try { if (win && !win.isDestroyed()) win.destroy(); } catch (_) {}
  }
  return '';
}

// ==================== 📧 软件主邮箱 & 多邮箱 Google 云端/表格绑定引擎 (v0.16.82) ====================
const GOOGLE_COOKIE_DOMAIN_RE = /(^|\.)(google\.com|googleapis\.com|googleusercontent\.com|gstatic\.com)$/i;

async function syncGoogleCookiesBetweenPartitions(sourcePartition, targetPartition) {
  const srcPart = String(sourcePartition || '').trim();
  const dstPart = String(targetPartition || '').trim();
  if (!srcPart || !dstPart) return { ok: false, error: '缺少源分区或目标分区' };
  if (srcPart === dstPart) return { ok: true, copied: 0, samePartition: true };
  try {
    const srcSes = session.fromPartition(srcPart);
    const dstSes = session.fromPartition(dstPart);
    const allSrc = await srcSes.cookies.get({});
    const googleCookies = allSrc.filter((c) => GOOGLE_COOKIE_DOMAIN_RE.test(String(c.domain || '').replace(/^\.+/, '')));
    if (googleCookies.length === 0) {
      return { ok: false, error: '所选 Google 邮箱尚未登录（请先点「🌐 登录邮箱」完成登录）' };
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const hasAuth = googleCookies.some((c) => /^(SID|__Secure-1PSID|__Secure-3PSID|SAPISID|HSID|SSID)$/i.test(c.name) && (!c.expirationDate || Number(c.expirationDate) > nowSec + 30));
    if (!hasAuth) {
      return { ok: false, error: '所选 Google 邮箱登录态已过期，请先重新登录该邮箱' };
    }

    // 仅清理目标分区旧的 Google 域 Cookie（100% 保留 Muse AI 等其他站点登录态，绝不掉 Muse 登录！）
    const dstExisting = await dstSes.cookies.get({});
    for (const oc of dstExisting) {
      const host = String(oc.domain || '').replace(/^\.+/, '');
      if (!host || !GOOGLE_COOKIE_DOMAIN_RE.test(host)) continue;
      const u = `${oc.secure ? 'https' : 'http'}://${host}${oc.path || '/'}`;
      await dstSes.cookies.remove(u, oc.name).catch(() => {});
    }

    let copied = 0;
    for (const c of googleCookies) {
      const name = String(c.name || '').trim();
      if (!name) continue;
      const rawDomain = String(c.domain || '').trim();
      const cleanHost = rawDomain.replace(/^\.+/, '');
      if (!cleanHost) continue;
      const isHostPrefix = name.startsWith('__Host-');
      const isSecurePrefix = name.startsWith('__Secure-');
      const cookiePath = isHostPrefix ? '/' : (c.path || '/');
      const secureFlag = isHostPrefix || isSecurePrefix ? true : Boolean(c.secure ?? true);
      const scheme = secureFlag ? 'https' : 'http';
      const details = {
        url: `${scheme}://${cleanHost}${cookiePath}`,
        name,
        value: String(c.value ?? ''),
        path: cookiePath,
        secure: secureFlag,
        httpOnly: Boolean(c.httpOnly ?? false)
      };
      if (c.sameSite && ['no_restriction', 'lax', 'strict'].includes(String(c.sameSite).toLowerCase())) {
        details.sameSite = String(c.sameSite).toLowerCase();
      }
      if (!isHostPrefix && !c.hostOnly && rawDomain.startsWith('.')) {
        details.domain = rawDomain;
      }
      if (!c.session && c.expirationDate && Number.isFinite(Number(c.expirationDate))) {
        details.expirationDate = Number(c.expirationDate);
      }
      try {
        await dstSes.cookies.set(details);
        copied += 1;
      } catch (_) {}
    }
    if (dstSes.cookies && typeof dstSes.cookies.flushStore === 'function') {
      await dstSes.cookies.flushStore().catch(() => {});
    }
    return { ok: copied > 0, copied };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

ipcMain.handle('googleCloud:checkStatus', async (_e, payload = {}) => {
  try {
    const part = String(payload.partition || '').trim();
    if (!part) return { ok: true, loggedIn: false };
    const ses = session.fromPartition(part);
    const all = await ses.cookies.get({});
    const nowSec = Math.floor(Date.now() / 1000);
    const loggedIn = all.some((c) =>
      GOOGLE_COOKIE_DOMAIN_RE.test(String(c.domain || '').replace(/^\.+/, '')) &&
      /^(SID|__Secure-1PSID|__Secure-3PSID|SAPISID)$/i.test(c.name) &&
      (!c.expirationDate || Number(c.expirationDate) > nowSec + 30)
    );
    return { ok: true, loggedIn };
  } catch (err) {
    return { ok: false, loggedIn: false, error: err.message || String(err) };
  }
});

ipcMain.handle('googleCloud:openLoginWindow', async (_e, payload = {}) => {
  try {
    const part = String(payload.partition || 'persist:velox_google_primary').trim();
    const accId = String(payload.accountId || '').trim();
    const label = String(payload.label || 'Google 主邮箱').trim();
    const startUrl = String(payload.startUrl || 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fdrive.google.com%2Fdrive%2Fmy-drive').trim();
    const win = new BrowserWindow({
      width: 1120,
      height: 780,
      title: `📧 Google 邮箱登录与云端授权（${label}）`,
      webPreferences: { partition: part, contextIsolation: true, nodeIntegration: false }
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url && /^https?:\/\//i.test(url)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 620, height: 740,
            webPreferences: { partition: part, contextIsolation: true, nodeIntegration: false }
          }
        };
      }
      return { action: 'deny' };
    });

    let detectedEmail = '';
    const tryDetectEmail = async () => {
      if (win.isDestroyed()) return;
      try {
        const em = await win.webContents.executeJavaScript(`(() => {
          try {
            const re = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/;
            const G = window.WIZ_global_data;
            if (G && typeof G.oPEP7c === 'string' && re.test(G.oPEP7c)) return G.oPEP7c.match(re)[0];
            const ariaEls = Array.from(document.querySelectorAll('a[aria-label*="@"], button[aria-label*="@"], [data-email]'));
            for (const el of ariaEls) {
              const s = (el.getAttribute('data-email') || el.getAttribute('aria-label') || '');
              const m = s.match(re);
              if (m) return m[0];
            }
          } catch (_) {}
          return '';
        })()`, true).catch(() => '');
        if (em && em.includes('@')) detectedEmail = em;
      } catch (_) {}
    };

    win.webContents.on('did-finish-load', () => { setTimeout(tryDetectEmail, 900); });
    win.webContents.on('did-navigate', () => { setTimeout(tryDetectEmail, 900); });
    win.loadURL(startUrl);

    win.on('closed', async () => {
      let loggedIn = false;
      try {
        const ses = session.fromPartition(part);
        if (ses.cookies && typeof ses.cookies.flushStore === 'function') {
          await ses.cookies.flushStore().catch(() => {});
        }
        const all = await ses.cookies.get({});
        const nowSec = Math.floor(Date.now() / 1000);
        loggedIn = all.some((c) =>
          GOOGLE_COOKIE_DOMAIN_RE.test(String(c.domain || '').replace(/^\.+/, '')) &&
          /^(SID|__Secure-1PSID|__Secure-3PSID|SAPISID)$/i.test(c.name) &&
          (!c.expirationDate || Number(c.expirationDate) > nowSec + 30)
        );
      } catch (_) {}
      try {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('googleCloud:loginWindowClosed', {
            accountId: accId,
            partition: part,
            email: detectedEmail,
            loggedIn
          });
        }
      } catch (_) {}
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('googleCloud:syncToMember', async (_e, payload = {}) => {
  return await syncGoogleCookiesBetweenPartitions(payload.sourcePartition, payload.targetPartition);
});

ipcMain.handle('elevenlabs:openLoginWindow', async (_e, payload = {}) => {
  try {
    const part = String(payload.partitionName || 'persist:elevenlabs_manual').trim();
    attachElevenBearerSniffer(part);
    const win = new BrowserWindow({
      width: 1140, height: 800, title: `ElevenLabs 登录与声线页 (${payload.label || '账号'})`,
      webPreferences: { partition: part, contextIsolation: true, nodeIntegration: false }
    });
    win.webContents.setUserAgent(CLEAN_CHROME_UA);
    // 确保在 ElevenLabs 窗口里点「Continue with Google」弹窗保持在同一独立分区，防止 Cookie 丢失需要重复授权！
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url && /^https?:\/\//i.test(url)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 620, height: 740,
            webPreferences: { partition: part, contextIsolation: true, nodeIntegration: false }
          }
        };
      }
      return { action: 'deny' };
    });
    win.loadURL(String(payload.url || 'https://elevenlabs.io/app/voice-library'));
    win.on('closed', async () => {
      try {
        const ses = session.fromPartition(part);
        if (ses && ses.cookies && typeof ses.cookies.flushStore === 'function') {
          await ses.cookies.flushStore().catch(() => {});
        }
      } catch (_) {}
      try {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('elevenlabs:loginWindowClosed', { partitionName: part, hasToken: Boolean(elevenBearerCache.get(part)?.token) });
        }
      } catch (_) {}
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('elevenlabs:fetchPreviewAudio', async (_e, payload = {}) => {
  try {
    const ses = payload.partitionName ? session.fromPartition(String(payload.partitionName)) : null;
    let url = String(payload.previewUrl || '').trim();
    if (!url && payload.voiceId) {
      const bearerToken = (!payload.apiKey && payload.partitionName) ? await extractElevenLabsBearerFromPartition(payload.partitionName) : '';
      const cat = await elevenLabsService.fetchVoiceCatalog(ses, { search: String(payload.voiceName || payload.voiceId || '') }, { apiKey: payload.apiKey || '', bearerToken, ua: CLEAN_CHROME_UA }).catch(() => null);
      const hit = (cat?.voices || []).find((v) => v.voice_id === payload.voiceId && v.preview_url);
      if (hit) url = hit.preview_url;
    }
    return await elevenLabsService.fetchPreviewAudioDataUrl(ses, url, { ua: CLEAN_CHROME_UA });
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('studio:pickCustomElements', async () => {
  try {
    const pick = await dialog.showOpenDialog(mainWindow, {
      title: '上传自定义画面叠加元素（支持多选：PNG/JPG/WebP/GIF/MP4/MOV/WebM）',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '图片 / GIF / 视频元素', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'mov', 'webm', 'mkv'] }]
    });
    if (pick.canceled || !Array.isArray(pick.filePaths) || pick.filePaths.length === 0) return { ok: false, canceled: true };
    return { ok: true, filePaths: pick.filePaths };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('elevenlabs:getCatalog', async (_e, payload = {}) => {
  try {
    const ses = payload.partitionName ? session.fromPartition(String(payload.partitionName)) : null;
    const bearerToken = (!payload.apiKey && payload.partitionName) ? await extractElevenLabsBearerFromPartition(payload.partitionName) : '';
    return await elevenLabsService.fetchVoiceCatalog(ses, payload.filters || {}, { apiKey: payload.apiKey || '', bearerToken, ua: CLEAN_CHROME_UA });
  } catch (err) { return { ok: false, voices: elevenLabsService.BUILTIN_VOICES, error: err.message || String(err) }; }
});
ipcMain.handle('elevenlabs:checkQuota', async (_e, payload = {}) => {
  try {
    const ses = payload.partitionName ? session.fromPartition(String(payload.partitionName)) : null;
    const bearerToken = (!payload.apiKey && payload.partitionName) ? await extractElevenLabsBearerFromPartition(payload.partitionName) : '';
    return await elevenLabsService.getAccountSubscription(ses, { apiKey: payload.apiKey || '', bearerToken, ua: CLEAN_CHROME_UA });
  } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('elevenlabs:listModels', async (_e, payload = {}) => {
  try {
    const ses = payload.partitionName ? session.fromPartition(String(payload.partitionName)) : null;
    const bearerToken = (!payload.apiKey && payload.partitionName) ? await extractElevenLabsBearerFromPartition(payload.partitionName) : '';
    return await elevenLabsService.fetchModelsList(ses, { apiKey: payload.apiKey || '', bearerToken, ua: CLEAN_CHROME_UA });
  } catch (err) {
    return { ok: true, models: elevenLabsService.BUILTIN_MODELS || [] };
  }
});

ipcMain.handle('elevenlabs:generate', async (_e, payload = {}) => {
  try {
    const ses = payload.partitionName ? session.fromPartition(String(payload.partitionName)) : null;
    const bearerToken = (!payload.apiKey && payload.partitionName) ? await extractElevenLabsBearerFromPartition(payload.partitionName) : '';
    const autoDownload = payload.autoDownload !== false;
    const cacheDir = path.join(app.getPath('temp'), 'velox-elevenlabs-cache');
    const outputDir = autoDownload
      ? String(payload.outputDir || path.join(app.getPath('downloads'), 'VeloX-ElevenLabs-Audio')).trim()
      : cacheDir;
    const res = await elevenLabsService.generateVoiceoverMp3(ses, { ...payload, outputDir, ffmpegBin: resolveAnyFfmpegBin() }, { apiKey: payload.apiKey || '', bearerToken, ua: CLEAN_CHROME_UA });
    if (!res || !res.ok) return res;
    let driveLink = '';
    const targetFolderUrl = String(payload.targetDriveFolderUrl || '').trim();
    if (targetFolderUrl && extractDriveFolderId(targetFolderUrl) && loadServiceAccountCreds()) {
      try {
        const up = await uploadLocalFileToGoogleDrive({ localFilePath: res.filePath, targetFolderUrl, dateStr: new Date().toISOString().slice(0, 10), requester: String(payload.requester || ''), classifyByDateRequester: false });
        if (up && up.ok && up.webViewLink) driveLink = up.webViewLink;
      } catch (_) {}
    }
    if (!driveLink) {
      try { const macUrl = await resolveMacGoogleDriveFileLink(res.filePath, 14000); if (macUrl) driveLink = macUrl; } catch (_) {}
    }
    res.driveLink = driveLink;
    res.autoDownloaded = autoDownload;
    res.savedDir = outputDir;
    return res;
  } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('elevenlabs:importVoiceTable', async (_e, payload = {}) => {
  try {
    const mode = String(payload.sourceMode || 'excel');
    const onlyPending = Boolean(payload.onlyPending);
    let rows = [];
    if (mode === 'excel') {
      const fp = String(payload.excelFilePath || '').trim();
      if (!fp || !fs.existsSync(fp)) return { ok: false, error: '请先选择有效的 Excel (.xlsx) 任务表' };
      const XLSX = loadXlsxModule();
      if (!XLSX) return { ok: false, error: '未安装 xlsx 模块' };
      const wb = XLSX.readFile(fp);
      const sheetName = (payload.sheetTabName && wb.SheetNames.includes(payload.sheetTabName)) ? payload.sheetTabName : wb.SheetNames[0];
      rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
    } else if (mode === 'gsheet_sa') {
      const sheetId = extractSpreadsheetId(payload.cloudSheetUrl);
      if (!sheetId) return { ok: false, error: '请填写有效的 Google 表格链接' };
      const token = await getGoogleServiceAccountToken();
      let tabName = String(payload.sheetTabName || '').trim();
      if (!tabName) {
        const metaResp = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`, { headers: { Authorization: `Bearer ${token}` } });
        const metaJson = await metaResp.json().catch(() => ({}));
        if (!metaResp.ok) return { ok: false, error: `读取表格失败 (${metaResp.status})` };
        tabName = metaJson?.sheets?.[0]?.properties?.title || 'Sheet1';
      }
      const range = `'${tabName.replace(/'/g, "''")}'!A1:Z1000`;
      const valResp = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}`, { headers: { Authorization: `Bearer ${token}` } });
      const valJson = await valResp.json().catch(() => ({}));
      if (!valResp.ok) return { ok: false, error: `读取失败: ${valJson?.error?.message || valResp.status}` };
      rows = Array.isArray(valJson.values) ? valJson.values : [];
    } else {
      const csvUrl = buildGoogleSheetCsvUrl(payload.cloudSheetUrl);
      if (!csvUrl) return { ok: false, error: '请先填写 Google 表格链接' };
      const resp = await fetch(csvUrl, { redirect: 'follow', headers: { 'User-Agent': `Velo-X/${app.getVersion()}` } });
      if (!resp.ok) return { ok: false, error: `拉取表格失败 (HTTP ${resp.status})` };
      const text = await resp.text();
      if (text.trim().startsWith('<!DOCTYPE html') || text.trim().startsWith('<html')) return { ok: false, error: '表格未公开，请切换服务账号直连' };
      rows = parseCsvRows(text).filter((r) => r.some((c) => String(c || '').trim() !== ''));
    }
    if (!Array.isArray(rows) || rows.length < 2) return { ok: false, error: '表格为空或缺少数据行' };
    const headers = rows[0].map((h) => String(h || '').trim().toLowerCase());
    const findCol = (keys) => headers.findIndex((h) => keys.some((k) => h.includes(k)));
    const idxZh = findCol(['中文文案', '中文', '译文', 'zh']);
    const idxFr = headers.findIndex((h, hi) => hi !== idxZh && ['外语字幕', '外语文案', '外语', '台词', '文案', '脚本', 'script', 'text'].some((k) => h.includes(k)));
    const idxAudio = findCol(['人声配音', '人声', '配音链接', '音频', 'audio']);
    const idxVoicePreset = findCol(['配音预设', '声音预设', '音色', 'voice_preset', 'voice']);
    const idxVoiceStatus = findCol(['配音状态', '声音状态', '音频状态', 'voice_status', 'tts_status']);
    const idxOutName = findCol(['输出名', '文件名', '单号', '序号', 'title', 'name']);
    const tasks = [];
    for (let i = 1; i < rows.length; i += 1) {
      const r = rows[i] || [];
      const zhText = String((idxZh >= 0 ? r[idxZh] : '') || '').trim();
      const frText = String((idxFr >= 0 ? r[idxFr] : '') || '').trim();
      if (!frText && !zhText) continue;
      const vSt = String((idxVoiceStatus >= 0 ? r[idxVoiceStatus] : '') || '').trim().toLowerCase();
      if (onlyPending && !(vSt === '待配音' || vSt === '待制作' || vSt === 'pending' || vSt === 'todo')) continue;
      tasks.push({
        rowNumber: i + 1, zhText, frText: frText || zhText,
        existingAudio: String((idxAudio >= 0 ? r[idxAudio] : '') || '').trim(),
        voicePresetName: String((idxVoicePreset >= 0 ? r[idxVoicePreset] : '') || '').trim(),
        voiceStatusRaw: vSt, outputName: String((idxOutName >= 0 ? r[idxOutName] : '') || '').trim(),
        tableMeta: {
          sourceMode: mode, excelFilePath: mode === 'excel' ? String(payload.excelFilePath || '').trim() : '',
          cloudSheetUrl: mode !== 'excel' ? String(payload.cloudSheetUrl || '').trim() : '',
          sheetTabName: String(payload.sheetTabName || '').trim(), rowNumber: i + 1,
          targetFolderUrl: String(payload.targetFolderUrl || '').trim()
        }
      });
    }
    return { ok: true, tasks };
  } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('elevenlabs:writeBackVoiceResult', async (_e, payload = {}) => {
  try {
    const meta = payload.tableMeta || {}; const mode = String(meta.sourceMode || ''); const rowNumber = Number(meta.rowNumber || 0);
    const linkVal = String(payload.driveLink || payload.filePath || '').trim();
    const autoMarkPressPending = Boolean(payload.autoMarkPressPending);
    if (!mode || rowNumber < 2 || !linkVal) return { ok: false, skipped: true };
    if (mode === 'excel' && meta.excelFilePath && fs.existsSync(meta.excelFilePath)) {
      const XLSX = loadXlsxModule(); if (!XLSX) return { ok: false };
      return await withExcelFileLock(async () => {
        const wb = XLSX.readFile(meta.excelFilePath);
        const sheetName = (meta.sheetTabName && wb.SheetNames.includes(meta.sheetTabName)) ? meta.sheetTabName : wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (rows.length >= rowNumber) {
          const headers = rows[0].map((h) => String(h || '').trim().toLowerCase());
          const findC = (ks) => headers.findIndex((h) => ks.some((k) => h.includes(k)));
          const idxAudio = findC(['人声配音', '人声', '配音链接', '音频', 'audio']);
          const idxVStatus = findC(['配音状态', '声音状态', '音频状态', 'voice_status']);
          const idxPressStatus = headers.findIndex((h, hi) => hi !== idxVStatus && ['状态', '压制状态', 'status'].some((k) => h.includes(k)));
          const rIdx = rowNumber - 1;
          if (idxAudio >= 0) writeCellInPlace(XLSX, ws, rIdx, idxAudio, linkVal, /^https?:\/\//i.test(linkVal) ? linkVal : '');
          if (idxVStatus >= 0) writeCellInPlace(XLSX, ws, rIdx, idxVStatus, '已配音', '');
          if (autoMarkPressPending && idxPressStatus >= 0) writeCellInPlace(XLSX, ws, rIdx, idxPressStatus, '待压制', '');
          const tmp = `${meta.excelFilePath}.velox.tmp.xlsx`; XLSX.writeFile(wb, tmp); fs.renameSync(tmp, meta.excelFilePath);
          return { ok: true, writtenLink: linkVal };
        }
        return { ok: false };
      });
    }
    if (mode === 'gsheet_sa' && meta.cloudSheetUrl) {
      const sheetId = extractSpreadsheetId(meta.cloudSheetUrl); const token = await getGoogleServiceAccountToken();
      let tabName = String(meta.sheetTabName || '').trim();
      if (!tabName) {
        const metaResp = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`, { headers: { Authorization: `Bearer ${token}` } });
        const metaJson = await metaResp.json().catch(() => ({}));
        tabName = metaJson?.sheets?.[0]?.properties?.title || 'Sheet1';
      }
      const hdrRange = `'${tabName.replace(/'/g, "''")}'!A1:Z1`;
      const hdrResp = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(hdrRange)}`, { headers: { Authorization: `Bearer ${token}` } });
      const hdrJson = await hdrResp.json().catch(() => ({}));
      const headers = (hdrJson?.values?.[0] || []).map((h) => String(h || '').trim().toLowerCase());
      const findC = (ks) => headers.findIndex((h) => ks.some((k) => h.includes(k)));
      const idxAudio = findC(['人声配音', '人声', '配音链接', '音频', 'audio']);
      const idxVStatus = findC(['配音状态', '声音状态', '音频状态', 'voice_status']);
      const idxPressStatus = headers.findIndex((h, hi) => hi !== idxVStatus && ['状态', '压制状态', 'status'].some((k) => h.includes(k)));
      const colLetter = (n) => { let s = ''; let x = n; while (x >= 0) { s = String.fromCharCode((x % 26) + 65) + s; x = Math.floor(x / 26) - 1; } return s; };
      const updates = [];
      if (idxAudio >= 0) updates.push({ range: `'${tabName.replace(/'/g, "''")}'!${colLetter(idxAudio)}${rowNumber}`, values: [[linkVal]] });
      if (idxVStatus >= 0) updates.push({ range: `'${tabName.replace(/'/g, "''")}'!${colLetter(idxVStatus)}${rowNumber}`, values: [['已配音']] });
      if (autoMarkPressPending && idxPressStatus >= 0) updates.push({ range: `'${tabName.replace(/'/g, "''")}'!${colLetter(idxPressStatus)}${rowNumber}`, values: [['待压制']] });
      if (updates.length > 0) {
        await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`, {
          method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: updates })
        });
      }
      return { ok: true, writtenLink: linkVal };
    }
    return { ok: false, skipped: true };
  } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('elevenlabs:downloadSingle', async (_e, payload = {}) => {
  try {
    const src = String(payload.filePath || '').trim();
    if (!src || !fs.existsSync(src)) return { ok: false, error: '音频文件不存在' };
    const pick = await dialog.showSaveDialog(mainWindow, {
      title: '另存配音音频 (.mp3)', defaultPath: path.join(app.getPath('downloads'), path.basename(src)),
      filters: [{ name: 'MP3 Audio (*.mp3)', extensions: ['mp3'] }]
    });
    if (pick.canceled || !pick.filePath) return { ok: false, canceled: true };
    fs.copyFileSync(src, pick.filePath);
    return { ok: true, filePath: pick.filePath };
  } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
ipcMain.handle('elevenlabs:exportBatchCopy', async (_e, payload = {}) => {
  try {
    const files = (Array.isArray(payload.filePaths) ? payload.filePaths : []).filter((p) => p && fs.existsSync(p));
    if (files.length === 0) return { ok: false, error: '没有可下载的有效音频文件' };
    let destDir = String(payload.destDir || '').trim();
    if (!destDir) {
      const pick = await dialog.showOpenDialog(mainWindow, { title: '选择批量保存配音音频的目标文件夹', properties: ['openDirectory', 'createDirectory'] });
      if (pick.canceled || !pick.filePaths?.[0]) return { ok: false, canceled: true };
      destDir = pick.filePaths[0];
    }
    fs.mkdirSync(destDir, { recursive: true });
    let copied = 0;
    for (const src of files) {
      const base = path.basename(src);
      let dst = path.join(destDir, base);
      if (path.resolve(src) === path.resolve(dst)) { copied += 1; continue; }
      if (fs.existsSync(dst)) dst = path.join(destDir, `${path.basename(base, path.extname(base))}_${Date.now().toString().slice(-3)}${path.extname(base)}`);
      fs.copyFileSync(src, dst);
      copied += 1;
    }
    return { ok: true, destDir, copied };
  } catch (err) { return { ok: false, error: err.message || String(err) }; }
});

async function downloadMediaFromPartition({ partitionName, mediaUrl, saveDir, filename }) {
  const urlStr = String(mediaUrl || '').trim();
  if (!urlStr || !/^https?:\/\//i.test(urlStr)) return { ok: false, error: '无效的媒体下载链接' };
  const parsed = new URL(urlStr);
  const h = parsed.hostname.toLowerCase();
  if (h === 'localhost' || h === '::1' || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
    return { ok: false, error: '安全拦截：禁止下载内网地址' };
  }
  const ses = partitionName ? session.fromPartition(String(partitionName)) : session.defaultSession;
  const resp = await ses.fetch(urlStr, { method: 'GET', credentials: 'include', headers: { 'User-Agent': CLEAN_CHROME_UA, Referer: 'https://muse.ai/' } });
  if (!resp.ok) return { ok: false, error: `下载失败 (HTTP ${resp.status})` };
  const ct = String(resp.headers?.get?.('content-type') || '').toLowerCase();
  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.length < 512) return { ok: false, error: '下载的文件内容为空或无效' };
  const targetDir = String(saveDir || path.join(app.getPath('downloads'), 'VeloX-Member-Media')).trim();
  fs.mkdirSync(targetDir, { recursive: true });
  let ext = path.extname(parsed.pathname || '').toLowerCase();
  if (!ext || ext.length > 6) {
    if (ct.includes('mp4') || ct.includes('video')) ext = '.mp4';
    else if (ct.includes('webm')) ext = '.webm';
    else if (ct.includes('png')) ext = '.png';
    else if (ct.includes('jpeg') || ct.includes('jpg')) ext = '.jpg';
    else if (ct.includes('webp')) ext = '.webp';
    else if (ct.includes('mpeg') || ct.includes('mp3')) ext = '.mp3';
    else ext = '.mp4';
  }
  const cleanName = sanitizeFilename(filename || `member_media_${Date.now()}${ext}`);
  const finalName = path.extname(cleanName) ? cleanName : `${cleanName}${ext}`;
  let destPath = path.join(targetDir, finalName);
  if (fs.existsSync(destPath)) destPath = path.join(targetDir, `${path.basename(finalName, path.extname(finalName))}_${Date.now().toString().slice(-4)}${path.extname(finalName)}`);
  fs.writeFileSync(destPath, buf);
  return { ok: true, filePath: destPath, filename: path.basename(destPath), bytes: buf.length, contentType: ct };
}
ipcMain.handle('muse:downloadMediaUrl', async (_e, payload = {}) => {
  try { return await downloadMediaFromPartition(payload || {}); } catch (err) { return { ok: false, error: err.message || String(err) }; }
});

ipcMain.handle('vault:exportKeePassFile', async (_e, payload = {}) => {
  try {
    const res = await accountVault.exportToKdbxBytes(payload.password, payload.poolNameMap || {});
    const defaultName = `VeloX-AccountPool-${new Date().toISOString().slice(0, 10)}.kdbx`;
    const savePick = await dialog.showSaveDialog(mainWindow, {
      title: '导出加密 KeePass 数据库 (.kdbx)',
      defaultPath: path.join(app.getPath('desktop'), defaultName),
      filters: [{ name: 'KeePass Database (*.kdbx)', extensions: ['kdbx'] }]
    });
    if (savePick.canceled || !savePick.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(savePick.filePath, res.bytes);
    return { ok: true, filePath: savePick.filePath, count: res.count };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});


// ===== ⚡ GPU 硬件编码探测 & 🐛 用户问题反馈后台提交 IPC (v0.16.82) =====
const BUILTIN_FEEDBACK_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwNqZT32StyluSXQYsRda6ohPit2dq11Sv8xAp5ADDfV9czkNqRCp8o5V_OiDSdfyE4cg/exec';
const BUILTIN_FEEDBACK_SECRET = 'VELOX_FB_2026';

function detectSystemGpuEncoderInfo() {
  try {
    const ffBin = resolveLocalFfmpegBinForSubRender();
    const { spawnSync } = require('child_process');
    const probe = spawnSync(ffBin, ['-hide_banner', '-encoders'], { encoding: 'utf8', timeout: 7000, windowsHide: true });
    const out = String(probe.stdout || '') + '\n' + String(probe.stderr || '');
    const cands = process.platform === 'darwin'
      ? ['h264_videotoolbox']
      : (process.platform === 'win32' ? ['h264_nvenc', 'h264_qsv', 'h264_amf'] : ['h264_nvenc', 'h264_vaapi']);
    for (const enc of cands) {
      if (new RegExp(`\\b${enc}\\b`).test(out)) {
        const test = spawnSync(ffBin, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=128x128:d=0.1:r=10', '-c:v', enc, '-f', 'null', '-'], { timeout: 6000, windowsHide: true });
        if (test.status === 0) return { available: true, encoder: enc, platform: process.platform, arch: process.arch };
      }
    }
  } catch (_) {}
  return { available: false, encoder: 'libx264 (CPU)', platform: process.platform, arch: process.arch };
}

ipcMain.handle('studio:detectGpu', () => ({ ok: true, ...detectSystemGpuEncoderInfo() }));

ipcMain.handle('feedback:submit', async (_e, payload = {}) => {
  try {
    const category = String(payload.category || '问题报错').trim();
    const sender = String(payload.sender || '匿名同事').trim();
    const title = String(payload.title || '').trim();
    const description = String(payload.description || '').trim();
    if (!title && !description) return { ok: false, error: '请填写问题标题或详细描述' };
    const screenshots = Array.isArray(payload.screenshots) ? payload.screenshots.slice(0, 5) : [];
    const includeLogs = payload.includeLogs !== false;
    let diagLogs = '';
    if (includeLogs) {
      const parts = [];
      try {
        const subLog = path.join(app.getPath('userData'), 'subrender-last.log');
        if (fs.existsSync(subLog)) parts.push('=== subrender-last.log ===\n' + fs.readFileSync(subLog, 'utf8').slice(-2500));
      } catch (_) {}
      try {
        const failedJobs = (studioQueue || []).filter((j) => j.status === 'failed' || j.renderEngine === 'ass-fallback').slice(0, 3);
        if (failedJobs.length > 0) parts.push('=== recent studio jobs ===\n' + failedJobs.map((j) => `${j.title} | engine=${j.renderEngine || ''} | err=${j.error || j.renderDiag || ''}`).join('\n'));
      } catch (_) {}
      diagLogs = parts.join('\n\n').slice(0, 5800);
    }
    const gpuInfo = detectSystemGpuEncoderInfo();
    const bodyObj = {
      secret: BUILTIN_FEEDBACK_SECRET,
      category, sender, title: title || description.slice(0, 30), description,
      screenshots: screenshots.map((s) => ({ base64: String(s.base64 || ''), mimeType: String(s.mimeType || 'image/png') })),
      version: app.getVersion(),
      platform: `${process.platform} (${os.release()})`,
      arch: process.arch,
      gpu: gpuInfo.encoder,
      logs: diagLogs
    };
    const resp = await fetch(BUILTIN_FEEDBACK_ENDPOINT, {
      method: 'POST', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(bodyObj)
    });
    const rawTxt = await resp.text().catch(() => '');
    let parsed = null;
    try { parsed = JSON.parse(rawTxt); } catch (_) {}
    if (parsed && parsed.ok) return { ok: true, savedScreenshots: Number(parsed.savedScreenshots || screenshots.length) };
    if (resp.ok && !parsed) return { ok: true, savedScreenshots: screenshots.length };
    return { ok: false, error: parsed?.error || `提交失败 (HTTP ${resp.status})` };
  } catch (err) {
    return { ok: false, error: `网络提交失败：${err.message || err}` };
  }
});

ipcMain.handle('state:get', () => loadState());
ipcMain.handle('state:save', (_event, nextState) => {
  if (nextState && typeof nextState === 'object' && localControlConfig && localControlConfig.token) {
    nextState.localControl = { ...localControlConfig };
  }
  saveState(nextState);
  return { ok: true };
});
ipcMain.handle('chrome:listProfiles', () => listChromeProfiles());
ipcMain.handle('session:importCookiesJson', async (_event, payload) => {
  return await importCookiesJson(payload || {});
});
ipcMain.handle('cloud:callAppsScript', async (_event, payload) => {
  return await callAppsScriptBridge(payload || {});
});
ipcMain.handle('backup:export', async (_event, currentState) => {
  return await exportBackupFile(currentState);
});
ipcMain.handle('backup:import', async () => {
  return await importBackupFile();
});
ipcMain.handle('dialog:selectFolder', async () => {
  return await selectLocalFolder();
});
ipcMain.handle('bridge:fetchImageDataUrl', async (_event, payload = {}) => {
  try {
    const imageUrl = String(payload?.imageUrl || '').trim();
    const partitionName = String(payload?.partitionName || '').trim();
    if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) {
      return { ok: false, message: '无效图片地址' };
    }
    const imgParsed = new URL(imageUrl);
    const h = imgParsed.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '::1' ||
      /^127\./.test(h) ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^169\.254\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return { ok: false, message: '安全拦截：禁止访问内网地址' };
    }
    const ses = partitionName ? session.fromPartition(partitionName) : session.defaultSession;
    const isGoogle = imageUrl.includes('labs.google') || imageUrl.includes('googleusercontent.com') || imageUrl.includes('google');
    const resp = await ses.fetch(imageUrl, {
      credentials: 'include',
      headers: {
        Referer: isGoogle ? 'https://labs.google/' : 'https://chatgpt.com/',
        Origin: isGoogle ? 'https://labs.google' : 'https://chatgpt.com',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'User-Agent': CLEAN_CHROME_UA
      }
    });
    if (!resp.ok) return { ok: false, message: `HTTP ${resp.status}` };
    const ct = resp.headers?.get?.('content-type') || 'image/png';
    const arrBuf = await resp.arrayBuffer();
    const buf = Buffer.from(arrBuf);
    if (!isValidDownloadedMediaBuf(buf, ct)) {
      return { ok: false, message: '返回内容不是有效图片' };
    }
    const mime = ct.split(';')[0].trim().startsWith('image/') ? ct.split(';')[0].trim() : 'image/png';
    return {
      ok: true,
      bytes: buf.length,
      dataUrl: `data:${mime};base64,${buf.toString('base64')}`
    };
  } catch (err) {
    return { ok: false, message: err.message || String(err) };
  }
});

ipcMain.handle('chatgpt:saveImage', async (_event, payload) => {
  return await saveChatGptImage(payload || {});
});
ipcMain.handle('shell:openExternal', async (_event, url) => {
  if (url && /^https?:\/\//i.test(url)) await shell.openExternal(url);
  return { ok: true };
});
ipcMain.handle('viewer:openUrl', (_event, payload) => {
  if (payload && payload.url) {
    openInSharedViewerWindow(payload.url, payload.partition, payload.title);
  }
  return { ok: true };
});
ipcMain.handle('viewer:openSubtitleCloud', (_event, payload) => {
  if (payload && payload.url) {
    openInSubtitleCloudWindow(payload.url, payload.title);
  }
  return { ok: true };
});
ipcMain.handle('muse:openMemberWindow', (_event, payload) => {
  return openMemberPopoutWindow(payload || {});
});
ipcMain.handle('muse:closeMemberWindow', (_event, payload = {}) => {
  const id = String(payload.id || '').trim();
  const win = memberPopoutWindows.get(id);
  if (win && !win.isDestroyed()) win.close();
  memberPopoutWindows.delete(id);
  broadcastMusePopoutState();
  return { ok: true };
});
ipcMain.handle('muse:listPopoutWindows', () => {
  const openIds = [];
  for (const [id, win] of memberPopoutWindows.entries()) {
    if (win && !win.isDestroyed()) openIds.push(id);
    else memberPopoutWindows.delete(id);
  }
  return { ok: true, openIds };
});
ipcMain.handle('muse:togglePopoutAlwaysOnTop', (_event, payload = {}) => {
  const id = String(payload.id || '').trim();
  const win = memberPopoutWindows.get(id);
  if (!win || win.isDestroyed()) return { ok: false, alwaysOnTop: false };
  const next = !win.isAlwaysOnTop();
  win.setAlwaysOnTop(next);
  return { ok: true, alwaysOnTop: next };
});

ipcMain.handle('viewer:pickCloudStyle', async (_event, payload = {}) => {
  const code = String(payload.code || '').trim().toUpperCase();
  if (!code) return { ok: false, error: '无效编号' };
  let baseUrl = String(payload.baseUrl || '').trim() || 'https://vn-subtitle-cloud.fb-muse-dad32d.workers.dev';
  let hostTag = 'VN';
  let info = {
    code,
    baseUrl,
    hostTag,
    name: code,
    category: '',
    slotType: code.startsWith('E-') ? 'element' : (code.startsWith('O-') ? 'scroll' : (code.startsWith('PLAN-') ? 'plan' : 'subtitle')),
    codes: []
  };
  try {
    const cloudSvc = getCloudWorkbenchService();
    const cacheDir = path.join(app.getPath('userData'), 'cloud-style-cache');
    baseUrl = payload.baseUrl || cloudSvc.DEFAULT_CLOUD_BASE;
    hostTag = cloudSvc.getHostTag(baseUrl).toUpperCase();
    info.baseUrl = baseUrl;
    info.hostTag = hostTag;

    if (code.startsWith('PLAN-')) {
      try {
        const planRes = await cloudSvc.resolveCloudPlan(baseUrl, code);
        info.slotType = 'plan';
        info.codes = planRes.codes || [];
        info.resolvedItems = [];
        for (const subC of info.codes) {
          try {
            const rItem = await cloudSvc.resolveCloudItem(baseUrl, subC, cacheDir);
            info.resolvedItems.push({ code: subC, slotType: rItem.slotType || 'element', name: rItem.item?.name || subC });
          } catch (_) {
            info.resolvedItems.push({
              code: subC,
              slotType: subC.startsWith('P-') ? 'particle' : (subC.startsWith('R-') ? 'border' : (/^[EM]-/i.test(subC) ? 'element' : (subC.startsWith('O-') ? 'scroll' : 'subtitle'))),
              name: subC
            });
          }
        }
        info.name = `云端方案 ${code}`;
      } catch (_) {}
    } else if (/^(?:[SOEPMR]-\d+|C-[A-Z0-9]+)/i.test(code)) {
      const hasCustomMod = Boolean(
        (payload.customOverride && typeof payload.customOverride === 'object' && Object.keys(payload.customOverride).length > 0) ||
        (payload.customItem && typeof payload.customItem === 'object')
      );
      if (hasCustomMod && typeof cloudSvc.saveCloudSubtitleOverride === 'function') {
        const ovToSave = {
          ...(payload.customOverride && typeof payload.customOverride === 'object' ? payload.customOverride : {}),
          ...(payload.customItem && typeof payload.customItem === 'object' ? { fullCustomItem: payload.customItem } : {})
        };
        cloudSvc.saveCloudSubtitleOverride(cacheDir, baseUrl, code, ovToSave);
        info.customOverride = ovToSave;
        info.hasCustomMod = true;
      } else if (payload.clearOverride && typeof cloudSvc.saveCloudSubtitleOverride === 'function') {
        cloudSvc.saveCloudSubtitleOverride(cacheDir, baseUrl, code, null);
      } else if (typeof cloudSvc.loadCloudSubtitleOverride === 'function') {
        const savedOv = cloudSvc.loadCloudSubtitleOverride(cacheDir, baseUrl, code);
        if (savedOv) {
          info.customOverride = savedOv;
          info.hasCustomMod = true;
        }
      }
      try {
        const itemRes = await cloudSvc.resolveCloudItem(baseUrl, code, cacheDir, { forceRefresh: Boolean(payload.forceRefresh) });
        info.slotType = itemRes.slotType;
        info.name = itemRes.item?.name || itemRes.item?.title || code;
        info.category = itemRes.item?.category || '';
      } catch (_) {
        info.slotType = code.startsWith('P-') ? 'particle' : (code.startsWith('R-') ? 'border' : (/^[EM]-/i.test(code) ? 'element' : (code.startsWith('O-') ? 'scroll' : 'subtitle')));
      }
    }
  } catch (err) {
    console.warn('[Velo X] viewer:pickCloudStyle resolve fallback:', err?.message || err);
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('cloud:stylePicked', { ...info, source: payload.source || 'viewer', url: payload.url || '' });
  }
  return { ok: true, ...info };
});

let keepAwakeBlockerId = null;
ipcMain.handle('power:setKeepAwake', (_event, enabled) => {
  try {
    if (enabled) {
      if (keepAwakeBlockerId === null || !powerSaveBlocker.isStarted(keepAwakeBlockerId)) {
        keepAwakeBlockerId = powerSaveBlocker.start('prevent-display-sleep');
      }
      return { ok: true, active: true };
    } else {
      if (keepAwakeBlockerId !== null && powerSaveBlocker.isStarted(keepAwakeBlockerId)) {
        powerSaveBlocker.stop(keepAwakeBlockerId);
      }
      keepAwakeBlockerId = null;
      return { ok: true, active: false };
    }
  } catch (err) {
    return { ok: false, message: String(err) };
  }
});

ipcMain.handle('system:notify', (_event, payload) => {
  try {
    const title = String(payload?.title || 'Velo X 提醒');
    const body = String(payload?.body || '');
    const urgent = Boolean(payload?.urgent);
    const accountId = String(payload?.accountId || '').trim();
    if (Notification.isSupported()) {
      const n = new Notification({ title, body, silent: false });
      n.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
          if (accountId) {
            mainWindow.webContents.send('system:focusAccount', accountId);
          }
        }
      });
      n.show();
    }
    if (urgent) {
      shell.beep();
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: String(err) };
  }
});

function getDirSizeBytes(dirPath) {
  let total = 0;
  try {
    if (!fs.existsSync(dirPath)) return 0;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dirPath, ent.name);
      if (ent.isDirectory()) total += getDirSizeBytes(full);
      else if (ent.isFile()) {
        try { total += fs.statSync(full).size; } catch (_) {}
      }
    }
  } catch (_) {}
  return total;
}

function measureCacheFoldersBytes(baseDir) {
  const names = ['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache'];
  let sum = 0;
  for (const n of names) {
    sum += getDirSizeBytes(path.join(baseDir, n));
  }
  return sum;
}

ipcMain.handle('system:clearWebCache', async (_event, partitions) => {
  try {
    const partSet = new Set(Array.isArray(partitions) ? partitions.filter(Boolean) : []);
    const userDataDir = app.getPath('userData');
    const partitionsDir = path.join(userDataDir, 'Partitions');

    if (fs.existsSync(partitionsDir)) {
      const dirs = fs.readdirSync(partitionsDir, { withFileTypes: true });
      dirs.forEach((d) => {
        if (d.isDirectory()) partSet.add(`persist:${d.name}`);
      });
    }

    let beforeBytes = measureCacheFoldersBytes(userDataDir);
    if (fs.existsSync(partitionsDir)) {
      const dirs = fs.readdirSync(partitionsDir, { withFileTypes: true });
      dirs.forEach((d) => {
        if (d.isDirectory()) beforeBytes += measureCacheFoldersBytes(path.join(partitionsDir, d.name));
      });
    }

    let clearedCount = 0;
    await session.defaultSession.clearCache();
    try { await session.defaultSession.clearCodeCaches({}); } catch (_) {}
    clearedCount += 1;

    for (const pName of partSet) {
      try {
        const ses = session.fromPartition(pName);
        await ses.clearCache();
        try { await ses.clearCodeCaches({}); } catch (_) {}
        clearedCount += 1;
      } catch (_) {}
    }

    let afterBytes = measureCacheFoldersBytes(userDataDir);
    if (fs.existsSync(partitionsDir)) {
      const dirs = fs.readdirSync(partitionsDir, { withFileTypes: true });
      dirs.forEach((d) => {
        if (d.isDirectory()) afterBytes += measureCacheFoldersBytes(path.join(partitionsDir, d.name));
      });
    }

    const freedBytes = Math.max(0, beforeBytes - afterBytes);
    const freedMB = (freedBytes / (1024 * 1024)).toFixed(1);
    return { ok: true, clearedCount, freedBytes, freedMB };
  } catch (err) {
    return { ok: false, message: `清理缓存失败: ${err.message}` };
  }
});


/* ================= VideoKit 本地网页服务器桥接（方案 1 + 2 + 3 · v0.15.8 人声文案全自动对齐版） ================= */
const { spawn, execFileSync } = require('child_process');
const httpMod = require('http');

let vkServerProc = null;
let vkWatchTimer = null;
let vkWatchBusy = false;
let vkWatchLastConfig = null;
const vkProcessedFiles = new Set();
const vkFailedCooldown = new Map();
const vkMissingNotified = new Set();
const vkGraceFirstSeen = new Map();
const vkFileStability = new Map();
const vkLogs = [];

const VK_AUDIO_EXTS = ['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg'];

function pushVkLog(level, msg) {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const entry = {
    time: `${hh}:${mm}:${ss}`,
    level: level || 'info',
    message: String(msg || '')
  };
  vkLogs.push(entry);
  if (vkLogs.length > 200) vkLogs.shift();
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('videokit:log', entry);
    }
  } catch (_) {}
}

function vkHttpRequest(port, reqPath, method = 'GET', bodyObj = null, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const payloadStr = bodyObj ? JSON.stringify(bodyObj) : null;
    const req = httpMod.request(
      {
        hostname: '127.0.0.1',
        port: Number(port) || 5080,
        path: reqPath,
        method,
        timeout: timeoutMs,
        headers: payloadStr
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payloadStr) }
          : {}
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, json: JSON.parse(data || '{}'), raw: data });
          } catch (_) {
            resolve({ status: res.statusCode, json: null, raw: data });
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error(`VideoKit 请求超时 (${Math.round(timeoutMs / 1000)}s)`));
    });
    if (payloadStr) req.write(payloadStr);
    req.end();
  });
}

function parseSrtToSegments(srtContent) {
  const clean = String(srtContent || '').replace(/^\uFEFF/, '').trim();
  if (!clean) return [];
  const blocks = clean.split(/\r?\n\s*\r?\n/);
  const toSec = (h, m, s, ms) => (+h) * 3600 + (+m) * 60 + (+s) + (+String(ms).padEnd(3, '0').slice(0, 3)) / 1000;
  const segments = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    let timeIdx = lines.findIndex((l) => /\d+:\d+:\d+[,.]\d+\s*-->\s*\d+:\d+:\d+[,.]\d+/.test(l));
    if (timeIdx === -1) continue;
    const m = lines[timeIdx].match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) continue;
    const text = lines.slice(timeIdx + 1).join('\n').trim();
    if (!text) continue;
    segments.push({
      start: toSec(m[1], m[2], m[3], m[4]),
      end: toSec(m[5], m[6], m[7], m[8]),
      text
    });
  }
  return segments;
}

function normalizeAlignLanguage(langInput, scriptText = '') {
  const raw = String(langInput || '').trim().toLowerCase();
  if (!raw || raw === 'auto') {
    const txt = String(scriptText || '');
    if (/[іїєґІЇЄҐ]/.test(txt)) return 'ukrainian';
    if (/[а-яА-ЯёЁ]/.test(txt)) return 'russian';
    if (/[\u4e00-\u9fff]/.test(txt)) return 'chinese';
    if (/[a-zA-Z]{3,}/.test(txt)) return 'english';
    return 'russian';
  }
  const aliasMap = {
    ru: 'russian',
    rus: 'russian',
    russian: 'russian',
    '俄语': 'russian',
    '俄文': 'russian',
    uk: 'ukrainian',
    ua: 'ukrainian',
    ukr: 'ukrainian',
    ukrainian: 'ukrainian',
    '乌克兰语': 'ukrainian',
    '乌语': 'ukrainian',
    en: 'english',
    eng: 'english',
    english: 'english',
    '英语': 'english',
    '英文': 'english',
    zh: 'chinese',
    cn: 'chinese',
    chinese: 'chinese',
    '中文': 'chinese'
  };
  return aliasMap[raw] || raw;
}

function findCompanionFileInDir(dirPath, baseName, exts = []) {
  if (!dirPath || !baseName || !fs.existsSync(dirPath)) return '';
  const targetBaseLower = baseName.toLowerCase();
  const extSet = new Set(exts.map((e) => e.toLowerCase()));
  try {
    const files = fs.readdirSync(dirPath);
    for (const f of files) {
      if (f.startsWith('.')) continue;
      const ext = path.extname(f).toLowerCase();
      if (!extSet.has(ext)) continue;
      const b = f.slice(0, f.length - ext.length).toLowerCase();
      if (b === targetBaseLower) {
        const full = path.join(dirPath, f);
        if (fs.statSync(full).isFile()) return full;
      }
    }
  } catch (_) {}
  return '';
}

function isFileStableOnDisk(filePath) {
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size <= 0) return false;
    const prev = vkFileStability.get(filePath);
    const now = Date.now();
    if (!prev || prev.size !== st.size || prev.mtimeMs !== st.mtimeMs) {
      vkFileStability.set(filePath, { size: st.size, mtimeMs: st.mtimeMs, seenAt: now });
      return false;
    }
    return now - prev.seenAt >= 2000;
  } catch (_) {
    return false;
  }
}

async function generateSrtViaVideoKit({ port = 5080, audioPath, scriptText = '', language = 'auto', musicMode = false }) {
  const cleanScript = String(scriptText || '').replace(/^\uFEFF/, '').trim();
  const resolvedLang = normalizeAlignLanguage(language, cleanScript);
  const alignTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'muse-vk-align-'));
  const modeLabel = cleanScript ? '人声+文案精准对齐' : '纯人声语音识别(盲转)';

  pushVkLog('info', `🎙️ 调用 VideoKit「${modeLabel}」：${path.basename(audioPath)}（语言：${resolvedLang}）...`);

  try {
    const payload = {
      method: 'apiCall',
      params: {
        endpoint: 'subtitle/generate',
        data: {
          audio_path: audioPath,
          language: resolvedLang,
          source_text: cleanScript,
          ignore_mismatch: true,
          output_dir: alignTmpDir,
          force: false,
          music_mode: Boolean(musicMode)
        }
      }
    };

    const resp = await vkHttpRequest(port, '/api/web-bridge/rpc', 'POST', payload, 6 * 60 * 1000);
    if (resp.status < 200 || resp.status >= 300 || !resp.json || !resp.json.ok) {
      throw new Error(resp.json?.error || `VideoKit 字幕对齐请求异常 (HTTP ${resp.status})`);
    }
    const rpcRes = resp.json.result;
    if (!rpcRes || !rpcRes.success) {
      throw new Error(rpcRes?.error || 'VideoKit 语音转录/对齐失败');
    }

    const resData = rpcRes.data || {};
    let srtFile = '';
    if (Array.isArray(resData.files)) {
      srtFile = resData.files.find((f) => /_source\.srt$/i.test(String(f)) && fs.existsSync(f))
        || resData.files.find((f) => /\.srt$/i.test(String(f)) && fs.existsSync(f))
        || '';
    }
    if (!srtFile && fs.existsSync(alignTmpDir)) {
      const produced = fs.readdirSync(alignTmpDir).filter((f) => /\.srt$/i.test(f));
      if (produced.length > 0) srtFile = path.join(alignTmpDir, produced[0]);
    }
    if (!srtFile || !fs.existsSync(srtFile)) {
      throw new Error('VideoKit 对齐接口未生成 .srt 文件（请检查音频是否包含清晰人声）');
    }

    const srtText = fs.readFileSync(srtFile, 'utf-8');
    const segs = parseSrtToSegments(srtText);
    if (segs.length === 0) {
      throw new Error('VideoKit 对齐生成的 .srt 内容为空');
    }
    pushVkLog('ok', `✅ ${modeLabel}完成：生成 ${segs.length} 条字幕（来源：${resData.transcription_source || 'VideoKit'}）`);
    return {
      srtText,
      language: resolvedLang,
      transcriptionSource: resData.transcription_source || 'VideoKit',
      mode: cleanScript ? 'align' : 'blind'
    };
  } finally {
    try { fs.rmSync(alignTmpDir, { recursive: true, force: true }); } catch (_) {}
  }
}

function findFileInDirs(fileNameOrPath, searchDirs = [], maxDepth = 3) {
  const raw = String(fileNameOrPath || '').trim();
  if (!raw) return '';
  if (fs.existsSync(raw) && fs.statSync(raw).isFile()) return raw;
  const baseName = path.basename(raw);
  if (!baseName) return '';

  const visited = new Set();
  const walk = (dir, depth) => {
    if (!dir || depth > maxDepth || visited.has(dir)) return '';
    visited.add(dir);
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_) {
      return '';
    }
    for (const ent of entries) {
      if (ent.name.startsWith('.') || ent.name === '_已处理') continue;
      const full = path.join(dir, ent.name);
      if (ent.isFile() && ent.name.toLowerCase() === baseName.toLowerCase()) {
        return full;
      }
    }
    for (const ent of entries) {
      if (ent.isDirectory() && !ent.name.startsWith('.') && ent.name !== '_已处理') {
        const hit = walk(path.join(dir, ent.name), depth + 1);
        if (hit) return hit;
      }
    }
    return '';
  };

  for (const d of searchDirs) {
    if (d && fs.existsSync(d)) {
      const found = walk(d, 0);
      if (found) return found;
    }
  }
  return '';
}


function getBundledRuntimeCandidateRoots() {
  const roots = [];
  const pushRoot = (p) => {
    if (!p) return;
    const norm = path.resolve(p);
    if (!roots.includes(norm)) roots.push(norm);
  };
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    pushRoot(process.env.PORTABLE_EXECUTABLE_DIR);
  }
  try {
    const exeDir = path.dirname(app.getPath('exe'));
    pushRoot(exeDir);
    if (process.platform === 'darwin') {
      // Velo X.app/Contents/MacOS/Velo X -> folder containing Velo X.app
      const appParent = path.resolve(exeDir, '..', '..', '..');
      pushRoot(appParent);
    }
  } catch (_) {}
  if (process.resourcesPath) {
    pushRoot(process.resourcesPath);
  }
  try {
    const appPath = app.getAppPath();
    pushRoot(appPath);
    pushRoot(path.dirname(appPath));
  } catch (_) {}
  return roots;
}

function detectBundledVkRuntime() {
  const isWin = process.platform === 'win32';
  const nodeExe = isWin ? 'node.exe' : 'node';
  const ffmpegExe = isWin ? 'ffmpeg.exe' : 'ffmpeg';

  const result = {
    detected: false,
    runtimeDir: '',
    sourceDir: '',
    nodeBin: '',
    ffmpegDir: '',
    presetsDirs: [],
    overlayAssetDirs: []
  };

  const roots = getBundledRuntimeCandidateRoots();
  for (const root of roots) {
    const rtDir = path.join(root, 'runtime');
    const searchBases = fs.existsSync(rtDir) ? [rtDir, root] : [root];

    for (const base of searchBases) {
      if (!result.sourceDir) {
        const vkCandidates = [
          path.join(base, 'VideoKit-Web'),
          path.join(base, 'VideoKit-4.7.10'),
          path.join(base, 'videokit'),
          path.join(base, 'VideoKit')
        ];
        for (const cand of vkCandidates) {
          if (fs.existsSync(path.join(cand, 'bin', 'videokit-web-server.cjs'))) {
            result.sourceDir = cand;
            if (!result.runtimeDir) result.runtimeDir = fs.existsSync(rtDir) ? rtDir : base;
            break;
          }
        }
      }

      if (!result.nodeBin) {
        const nodeCandidates = [
          path.join(base, 'bin', nodeExe),
          path.join(base, 'node', nodeExe),
          path.join(base, 'node', 'bin', nodeExe)
        ];
        for (const cand of nodeCandidates) {
          if (fs.existsSync(cand)) {
            result.nodeBin = cand;
            if (!result.runtimeDir) result.runtimeDir = fs.existsSync(rtDir) ? rtDir : base;
            break;
          }
        }
      }

      if (!result.ffmpegDir) {
        const ffCandidates = [
          path.join(base, 'bin'),
          path.join(base, 'ffmpeg', 'bin'),
          path.join(base, 'ffmpeg')
        ];
        for (const cand of ffCandidates) {
          if (fs.existsSync(path.join(cand, ffmpegExe))) {
            result.ffmpegDir = cand;
            if (!result.runtimeDir) result.runtimeDir = fs.existsSync(rtDir) ? rtDir : base;
            break;
          }
        }
      }

      const presetCandidates = [
        path.join(base, 'presets'),
        path.join(base, 'videokit-presets'),
        path.join(base, 'VideoKit-Web', 'videokit-presets'),
        path.join(base, 'VideoKit-4.7.10', 'videokit-presets')
      ];
      for (const pDir of presetCandidates) {
        if (fs.existsSync(pDir) && !result.presetsDirs.includes(pDir)) {
          result.presetsDirs.push(pDir);
        }
        const assetSub = path.join(pDir, 'saved-overlay-assets');
        if (fs.existsSync(assetSub) && !result.overlayAssetDirs.includes(assetSub)) {
          result.overlayAssetDirs.push(assetSub);
        }
      }
      const directAssets = path.join(base, 'saved-overlay-assets');
      if (fs.existsSync(directAssets) && !result.overlayAssetDirs.includes(directAssets)) {
        result.overlayAssetDirs.push(directAssets);
      }
    }
  }

  result.detected = Boolean(result.sourceDir || result.nodeBin || result.ffmpegDir);
  return result;
}

function killProcessTreeSync(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore', windowsHide: true });
    } else {
      process.kill(pid, 'SIGTERM');
    }
  } catch (_) {}
}

function killListenerOnPortSync(port) {
  const p = Number(port) || 5080;
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8', windowsHide: true });
      const pids = new Set();
      for (const line of out.split(/\r?\n/)) {
        if (!line.includes(`:${p}`) || !/LISTENING/i.test(line)) continue;
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (pid && /^\d+$/.test(pid) && Number(pid) > 0 && Number(pid) !== process.pid) {
          pids.add(pid);
        }
      }
      for (const pid of pids) {
        try {
          execFileSync('taskkill', ['/F', '/T', '/PID', pid], { stdio: 'ignore', windowsHide: true });
        } catch (_) {}
      }
      return pids.size > 0;
    } else {
      const out = execFileSync('lsof', ['-ti', `tcp:${p}`], { encoding: 'utf8' });
      const pids = out.split(/\r?\n/).map((s) => s.trim()).filter((s) => /^\d+$/.test(s) && Number(s) !== process.pid);
      for (const pid of pids) {
        try { process.kill(Number(pid), 'SIGKILL'); } catch (_) {}
      }
      return pids.length > 0;
    }
  } catch (_) {
    return false;
  }
}

function remapCrossPlatformOverlayLayers(layers, extraAssetDirs = []) {
  if (!Array.isArray(layers) || layers.length === 0) return layers;
  const assetDirs = [];
  const pushDir = (d) => {
    if (!d) return;
    try {
      const norm = path.resolve(d);
      if (fs.existsSync(norm) && fs.statSync(norm).isDirectory() && !assetDirs.includes(norm)) {
        assetDirs.push(norm);
      }
    } catch (_) {}
  };
  for (const d of extraAssetDirs) pushDir(d);
  const home = os.homedir();
  if (process.platform === 'darwin') {
    pushDir(path.join(home, 'Library', 'Application Support', 'videokit', 'videokit-presets', 'saved-overlay-assets'));
    pushDir(path.join(home, 'Library', 'Application Support', 'VideoKit', 'videokit-presets', 'saved-overlay-assets'));
  } else if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    pushDir(path.join(appData, 'videokit', 'videokit-presets', 'saved-overlay-assets'));
    pushDir(path.join(appData, 'VideoKit', 'videokit-presets', 'saved-overlay-assets'));
  }
  if (assetDirs.length === 0) return layers;

  const findAssetFile = (rawPath) => {
    const baseName = String(rawPath || '').split(/[\\/]/).pop();
    if (!baseName) return '';
    for (const dir of assetDirs) {
      const cand = path.join(dir, baseName);
      if (fs.existsSync(cand)) return cand;
    }
    return '';
  };

  const pathLikeKeys = new Set(['src', 'path', 'filePath', 'mediaPath', 'assetPath', 'videoPath', 'imagePath', 'localPath']);
  const walk = (node) => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== 'object') return node;
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string' && pathLikeKeys.has(k) && v.trim() && !/^https?:|^data:/i.test(v.trim())) {
        const raw = v.trim();
        if (!fs.existsSync(raw) && (/^\/Users\/|^[A-Za-z]:\\|saved-overlay-assets/i.test(raw))) {
          const mapped = findAssetFile(raw);
          out[k] = mapped || raw;
          continue;
        }
      }
      out[k] = (v && typeof v === 'object') ? walk(v) : v;
    }
    return out;
  };
  return walk(layers);
}

function isValidBuiltinVkPresetId(id) {
  return /^(se|sub|sc|ov)-[a-z0-9_-]+$/i.test(String(id || '').trim());
}

function stripPresetMetaFields(obj) {
  const clean = { ...(obj || {}) };
  for (const k of ['name', 'label', 'title', 'displayName', 'cnName', 'id', 'createdAt', 'updatedAt', 'meta', 'tags', 'category', 'layers', 'overlays', 'mediaStorage', 'packagedMediaCount', 'en_thumb_migrated_v3']) {
    delete clean[k];
  }
  return clean;
}

function extractLayersFromPayload(obj) {
  if (!obj || typeof obj !== 'object') return [];
  if (Array.isArray(obj.layers) && obj.layers.length > 0) return obj.layers;
  if (Array.isArray(obj.overlays) && obj.overlays.length > 0) return obj.overlays;
  // Support exported single-key wrapper: { "白杨粒子光线": { layers: [...] } }
  const vals = Object.values(obj);
  if (vals.length === 1 && vals[0] && typeof vals[0] === 'object') {
    if (Array.isArray(vals[0].layers) && vals[0].layers.length > 0) return vals[0].layers;
    if (Array.isArray(vals[0].overlays) && vals[0].overlays.length > 0) return vals[0].overlays;
  }
  return [];
}

async function loadVideoKitCustomPresets(port, sourceDir = '') {
  const customMap = new Map();

  const registerItem = (name, obj, sourceLabel, forcedKind = '') => {
    const cleanName = String(name || obj?.name || obj?.label || obj?.title || '').trim();
    if (!cleanName || !obj || typeof obj !== 'object' || Array.isArray(obj)) return;

    const layers = Array.isArray(obj.layers)
      ? obj.layers
      : (Array.isArray(obj.overlays) ? obj.overlays : []);
    const kind = forcedKind || (layers.length > 0 ? 'overlay_group' : 'subtitle');

    const rawBaseId = String(obj.preset || obj.presetId || obj.basePreset || '').trim();
    const validBaseId = isValidBuiltinVkPresetId(rawBaseId) ? rawBaseId : '';
    const styleObj = kind === 'overlay_group'
      ? {}
      : stripPresetMetaFields(obj.style || obj.subtitle || obj.config || obj);

    const record = {
      name: cleanName,
      kind,
      presetId: kind === 'overlay_group' ? '' : validBaseId,
      style: styleObj,
      layers: kind === 'overlay_group' ? remapCrossPlatformOverlayLayers(layers, detectBundledVkRuntime().overlayAssetDirs) : [],
      source: sourceLabel
    };

    customMap.set(cleanName.toLowerCase(), record);
    // Also index without trailing "(N层)" suffix if present
    const strippedLayerSuffix = cleanName.replace(/\s*[（(]\s*\d+\s*层\s*[）)]\s*$/, '').trim();
    if (strippedLayerSuffix && strippedLayerSuffix.toLowerCase() !== cleanName.toLowerCase()) {
      if (!customMap.has(strippedLayerSuffix.toLowerCase())) {
        customMap.set(strippedLayerSuffix.toLowerCase(), record);
      }
    }
  };

  const inspectJsonPayload = (rawInput, sourceLabel, forcedKind = '') => {
    let rawObj = rawInput;
    if (typeof rawObj === 'string') {
      const t = rawObj.trim();
      if (!t || t === '{}' || t === '[]') return;
      try { rawObj = JSON.parse(t); } catch (_) { return; }
    }
    if (!rawObj) return;
    if (Array.isArray(rawObj)) {
      for (const item of rawObj) {
        if (item && typeof item === 'object') {
          registerItem(item.name || item.label || item.title || item.id, item, sourceLabel, forcedKind);
        }
      }
      return;
    }
    if (typeof rawObj === 'object') {
      // Handle local-storage-presets.json container keys (values may be JSON strings or objects)
      const knownStorageBuckets = [
        { key: 'reels_subtitle_presets', kind: 'subtitle', label: 'VideoKit自建T字幕' },
        { key: 'reels_overlay_group_presets', kind: 'overlay_group', label: 'VideoKit自建覆层组' },
        { key: 'reels_decor_presets', kind: 'decor', label: 'VideoKit自建装饰' }
      ];
      let matchedContainer = false;
      for (const b of knownStorageBuckets) {
        if (Object.prototype.hasOwnProperty.call(rawObj, b.key) && rawObj[b.key]) {
          matchedContainer = true;
          inspectJsonPayload(rawObj[b.key], b.label, b.kind);
        }
      }
      if (matchedContainer) return;

      if (Array.isArray(rawObj.presets)) inspectJsonPayload(rawObj.presets, sourceLabel, forcedKind);
      if (Array.isArray(rawObj.items)) inspectJsonPayload(rawObj.items, sourceLabel, forcedKind);
      for (const [k, v] of Object.entries(rawObj)) {
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          registerItem(v.name || v.label || k, v, sourceLabel, forcedKind);
        }
      }
    }
  };

  // 1) Read via VideoKit local web-bridge RPC
  const candidateKeys = [
    { key: 'reels_subtitle_presets', kind: 'subtitle', label: 'VideoKit自建T字幕' },
    { key: 'reels_overlay_group_presets', kind: 'overlay_group', label: 'VideoKit自建覆层组' },
    { key: 'reels_decor_presets', kind: 'decor', label: 'VideoKit自建装饰' },
    { key: 'reels_custom_presets', kind: '', label: 'VideoKit持久化(reels_custom_presets)' },
    { key: 'custom_presets', kind: '', label: 'VideoKit持久化(custom_presets)' },
    { key: 'subtitle_presets', kind: 'subtitle', label: 'VideoKit持久化(subtitle_presets)' },
    { key: 'user_presets', kind: '', label: 'VideoKit持久化(user_presets)' }
  ];
  for (const item of candidateKeys) {
    try {
      const res = await vkHttpRequest(port, '/api/web-bridge/rpc', 'POST', {
        method: 'readPersistentPreset',
        params: { key: item.key }
      }, 3000);
      if (res.status === 200 && res.json?.ok && typeof res.json.result === 'string' && res.json.result.trim() && res.json.result.trim() !== '{}') {
        inspectJsonPayload(res.json.result, item.label, item.kind);
      }
    } catch (_) {}
  }

  // 2) Scan real VideoKit local preset directories (including bundled runtime presets + videokit-presets/local-storage-presets.json)
  const runtimeInfo = detectBundledVkRuntime();
  const effectiveSourceDir = (sourceDir && fs.existsSync(sourceDir)) ? sourceDir : runtimeInfo.sourceDir;
  const candidateDirs = [...(runtimeInfo.presetsDirs || [])];
  if (effectiveSourceDir) {
    candidateDirs.push(
      path.join(effectiveSourceDir, 'videokit-presets'),
      path.join(effectiveSourceDir, 'userData', 'videokit-presets'),
      path.join(effectiveSourceDir, 'presets'),
      path.join(effectiveSourceDir, 'userData', 'presets')
    );
  }
  const home = os.homedir();
  if (process.platform === 'darwin') {
    candidateDirs.push(
      path.join(home, 'Library', 'Application Support', 'videokit', 'videokit-presets'),
      path.join(home, 'Library', 'Application Support', 'VideoKit', 'videokit-presets'),
      path.join(home, 'Library', 'Application Support', 'videokit', 'presets'),
      path.join(home, 'Library', 'Application Support', 'VideoKit', 'presets'),
      path.join(home, '.videokit', 'videokit-presets'),
      path.join(home, '.videokit', 'presets')
    );
  } else if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    candidateDirs.push(
      path.join(appData, 'videokit', 'videokit-presets'),
      path.join(appData, 'VideoKit', 'videokit-presets'),
      path.join(appData, 'videokit', 'presets'),
      path.join(appData, 'VideoKit', 'presets'),
      path.join(home, '.videokit', 'videokit-presets'),
      path.join(home, '.videokit', 'presets')
    );
  }
  const visitedDirs = new Set();
  for (const dir of candidateDirs) {
    const norm = path.resolve(dir);
    if (visitedDirs.has(norm)) continue;
    visitedDirs.add(norm);
    try {
      if (!fs.existsSync(norm) || !fs.statSync(norm).isDirectory()) continue;
      for (const f of fs.readdirSync(norm)) {
        if (!f.endsWith('.json')) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(path.join(norm, f), 'utf-8'));
          const base = f.replace(/\.json$/i, '');
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && (parsed.fontSize || parsed.fontFamily || parsed.color || parsed.style || parsed.subtitle)) {
            registerItem(parsed.name || base, parsed, `本地预设文件(${f})`);
          } else {
            inspectJsonPayload(parsed, `本地预设文件(${f})`);
          }
        } catch (_) {}
      }
    } catch (_) {}
  }

  return customMap;
}

async function resolveSingleVideoKitPreset(port, rawPresetName, recipes = [], sourceDir = '', cachedCustomMap = null, cachedBuiltinJson = null) {
  const wanted = String(rawPresetName || '').trim();
  const wantedLower = wanted.toLowerCase();
  const wantedNoLayerSuffix = wanted.replace(/\s*[（(]\s*\d+\s*层\s*[）)]\s*$/, '').trim().toLowerCase();

  // 优先级 1：指挥台内置「字幕配方库」
  if (wanted && Array.isArray(recipes)) {
    const hit = recipes.find((r) => {
      const rn = String(r?.name || '').trim().toLowerCase();
      return rn === wantedLower || (wantedNoLayerSuffix && rn === wantedNoLayerSuffix);
    });
    if (hit) {
      let parsedStyleObj = {};
      if (hit.style && typeof hit.style === 'object') {
        parsedStyleObj = { ...hit.style };
      } else if (typeof hit.styleJson === 'string' && hit.styleJson.trim()) {
        try {
          parsedStyleObj = JSON.parse(hit.styleJson);
        } catch (_) {}
      }
      const extractedLayers = extractLayersFromPayload(parsedStyleObj);
      const baseId = String(hit.basePreset || '').trim();
      const validBase = isValidBuiltinVkPresetId(baseId) ? baseId : '';
      return {
        matched: true,
        presetId: validBase && !validBase.startsWith('sc-') && !validBase.startsWith('ov-') ? validBase : undefined,
        scrollPresetId: validBase.startsWith('sc-') ? validBase : undefined,
        overlayPresetId: validBase.startsWith('ov-') ? validBase : undefined,
        style: extractedLayers.length > 0 ? {} : stripPresetMetaFields(parsedStyleObj),
        overlays: extractedLayers,
        matchedSource: `指挥台配方「${hit.name}」${validBase ? ` (底层:${validBase})` : ''}${extractedLayers.length > 0 ? ` [覆层:${extractedLayers.length}层]` : ''}`
      };
    }
  }

  // 优先级 2：VideoKit 本地持久化自定义预设（自动识别 T字幕 + 覆层组）
  if (wanted) {
    try {
      const customMap = cachedCustomMap || await loadVideoKitCustomPresets(port, sourceDir);
      const hitCustom = customMap.get(wantedLower) || (wantedNoLayerSuffix ? customMap.get(wantedNoLayerSuffix) : null);
      if (hitCustom) {
        if (hitCustom.kind === 'overlay_group' || (Array.isArray(hitCustom.layers) && hitCustom.layers.length > 0)) {
          return {
            matched: true,
            presetId: undefined,
            scrollPresetId: undefined,
            overlayPresetId: undefined,
            style: {},
            overlays: hitCustom.layers || [],
            matchedSource: `${hitCustom.source}「${hitCustom.name}」(${(hitCustom.layers || []).length}层)`
          };
        }
        const baseId = isValidBuiltinVkPresetId(hitCustom.presetId) ? hitCustom.presetId : '';
        return {
          matched: true,
          presetId: baseId && !baseId.startsWith('sc-') && !baseId.startsWith('ov-') ? baseId : undefined,
          scrollPresetId: baseId.startsWith('sc-') ? baseId : undefined,
          overlayPresetId: baseId.startsWith('ov-') ? baseId : undefined,
          style: stripPresetMetaFields(hitCustom.style || {}),
          overlays: [],
          matchedSource: `${hitCustom.source}「${hitCustom.name}」`
        };
      }
    } catch (_) {}
  }

  // 优先级 3：VideoKit 内置预设（支持 se-01 / sub-01 / sc-01 或中文显示名自动映射）
  if (wanted) {
    try {
      let builtinJson = cachedBuiltinJson;
      if (!builtinJson) {
        const res = await vkHttpRequest(port, '/api/presets', 'GET', null, 5000);
        if (res.status === 200 && res.json) builtinJson = res.json;
      }
      if (builtinJson) {
        const buckets = [
          { map: builtinJson.subtitle_presets || {}, kind: 'subtitle' },
          { map: builtinJson.scroll_presets || {}, kind: 'scroll' },
          { map: builtinJson.overlay_presets || {}, kind: 'overlay' }
        ];
        for (const b of buckets) {
          for (const [id, meta] of Object.entries(b.map)) {
            if (id.toLowerCase() === wantedLower) {
              return {
                matched: true,
                presetId: b.kind === 'subtitle' ? id : undefined,
                scrollPresetId: b.kind === 'scroll' ? id : undefined,
                overlayPresetId: b.kind === 'overlay' ? id : undefined,
                style: {},
                overlays: [],
                matchedSource: `内置编号 ${id}${meta?.name ? ` (${meta.name})` : ''}`
              };
            }
          }
        }
        for (const b of buckets) {
          for (const [id, meta] of Object.entries(b.map)) {
            const labels = [meta?.name, meta?.label, meta?.title, meta?.displayName, meta?.cnName]
              .filter(Boolean)
              .map((s) => String(s).trim().toLowerCase());
            if (labels.includes(wantedLower)) {
              return {
                matched: true,
                presetId: b.kind === 'subtitle' ? id : undefined,
                scrollPresetId: b.kind === 'scroll' ? id : undefined,
                overlayPresetId: b.kind === 'overlay' ? id : undefined,
                style: {},
                overlays: [],
                matchedSource: `内置中文名自动映射「${wanted}」→ ${id}`
              };
            }
          }
        }
      }
    } catch (_) {}
  }

  const fallbackId = wanted || 'se-01';
  return {
    matched: false,
    presetId: isValidBuiltinVkPresetId(fallbackId) && !fallbackId.startsWith('sc-') && !fallbackId.startsWith('ov-') ? fallbackId : undefined,
    scrollPresetId: fallbackId.startsWith('sc-') ? fallbackId : undefined,
    overlayPresetId: fallbackId.startsWith('ov-') ? fallbackId : undefined,
    style: {},
    overlays: [],
    matchedSource: wanted ? `未命中「${wanted}」(已安全回退默认样式)` : '默认 se-01'
  };
}

async function resolveVideoKitPreset(port, rawPresetName, recipes = [], sourceDir = '') {
  const wanted = String(rawPresetName || '').trim();
  const customMap = await loadVideoKitCustomPresets(port, sourceDir).catch(() => new Map());
  let builtinJson = null;
  try {
    const res = await vkHttpRequest(port, '/api/presets', 'GET', null, 5000);
    if (res.status === 200 && res.json) builtinJson = res.json;
  } catch (_) {}

  // 先尝试整名精确匹配
  const exact = await resolveSingleVideoKitPreset(port, wanted, recipes, sourceDir, customMap, builtinJson);
  if (exact.matched || !wanted.includes('+')) {
    return exact;
  }

  // 支持 "+" 组合预设：例如文件夹名 "白杨跳动字幕+白杨粒子光线"
  const parts = wanted.split('+').map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return exact;

  const merged = {
    matched: false,
    presetId: undefined,
    scrollPresetId: undefined,
    overlayPresetId: undefined,
    style: {},
    overlays: [],
    sources: []
  };
  for (const part of parts) {
    const sub = await resolveSingleVideoKitPreset(port, part, recipes, sourceDir, customMap, builtinJson);
    if (sub.matched) merged.matched = true;
    if (sub.presetId) merged.presetId = sub.presetId;
    if (sub.scrollPresetId) merged.scrollPresetId = sub.scrollPresetId;
    if (sub.overlayPresetId) merged.overlayPresetId = sub.overlayPresetId;
    if (sub.style && Object.keys(sub.style).length > 0) {
      merged.style = { ...merged.style, ...sub.style };
    }
    if (Array.isArray(sub.overlays) && sub.overlays.length > 0) {
      merged.overlays.push(...sub.overlays);
    }
    merged.sources.push(sub.matchedSource);
  }
  return {
    presetId: merged.presetId,
    scrollPresetId: merged.scrollPresetId,
    overlayPresetId: merged.overlayPresetId,
    style: merged.style,
    overlays: merged.overlays,
    matchedSource: merged.sources.join(' + ')
  };
}

async function runVideoKitRenderJob({
  port = 5080,
  videoPath,
  audioPath = '',
  voicePath: explicitVoicePath = '',
  srtPath = '',
  srtText = '',
  txtPath = '',
  scriptText = '',
  alignLanguage = 'auto',
  voiceBgVolume = 0,
  preset = '',
  outputDir = '',
  outputName = '',
  syncDir = '',
  watchRoot = '',
  sourceDir = '',
  recipes = [],
  overrides = {}
}) {
  const p = Number(port) || 5080;
  const searchDirs = [syncDir, watchRoot, outputDir].filter(Boolean);

  // 1) 解析本地真实视频路径
  const resolvedVideo = findFileInDirs(videoPath, searchDirs, 3);
  if (!resolvedVideo) {
    const errMsg = `本地未找到视频文件：${videoPath}（请确认已同步到本地 Google Drive 目录）`;
    pushVkLog('error', errMsg);
    throw new Error(errMsg);
  }
  const videoDir = path.dirname(resolvedVideo);
  const videoBase = path.basename(resolvedVideo, path.extname(resolvedVideo));

  // 2) 解析独立人声音频（支持显式传入，或自动匹配同目录同名 .mp3/.wav/.m4a 等）
  const rawVoiceArg = explicitVoicePath || audioPath || overrides?.voicePath || overrides?.audioPath || overrides?.audio || overrides?.voice || '';
  let resolvedVoice = '';
  if (rawVoiceArg) {
    resolvedVoice = findFileInDirs(rawVoiceArg, [videoDir, ...searchDirs], 3);
  }
  if (!resolvedVoice) {
    resolvedVoice = findCompanionFileInDir(videoDir, videoBase, VK_AUDIO_EXTS);
  }

  // 3) 解析字幕：优先用已有 SRT；无 SRT 时自动调 VideoKit「人声+文案对齐」或「纯人声盲转」
  let finalSrtText = String(srtText || '');
  let resolvedSrt = '';
  let generatedSrtText = '';
  let subtitleMode = 'srt';

  if (!finalSrtText) {
    if (srtPath) {
      resolvedSrt = findFileInDirs(srtPath, [videoDir, ...searchDirs], 3);
    }
    if (!resolvedSrt) {
      resolvedSrt = findCompanionFileInDir(videoDir, videoBase, ['.srt']);
    }
    if (resolvedSrt && fs.existsSync(resolvedSrt)) {
      finalSrtText = fs.readFileSync(resolvedSrt, 'utf-8');
    }
  }

  if (!finalSrtText.trim()) {
    let finalScriptText = String(scriptText || overrides?.scriptText || '').trim();
    const rawTxtArg = txtPath || overrides?.txtPath || overrides?.txt || overrides?.scriptPath || overrides?.script || '';
    if (!finalScriptText) {
      let resolvedTxt = '';
      if (rawTxtArg) {
        resolvedTxt = findFileInDirs(rawTxtArg, [videoDir, ...searchDirs], 3);
      }
      if (!resolvedTxt) {
        resolvedTxt = findCompanionFileInDir(videoDir, videoBase, ['.txt']);
      }
      if (resolvedTxt && fs.existsSync(resolvedTxt)) {
        finalScriptText = fs.readFileSync(resolvedTxt, 'utf-8').trim();
      } else if (typeof overrides?.text === 'string' && overrides.text.trim() && !/\.txt$/i.test(overrides.text.trim())) {
        finalScriptText = overrides.text.trim();
      }
    }

    const targetAudioForAlign = resolvedVoice || resolvedVideo;
    const langChoice = overrides?.language || overrides?.lang || alignLanguage || 'auto';

    if (finalScriptText || resolvedVoice || overrides?.allowBlindTranscribe === true) {
      const aligned = await generateSrtViaVideoKit({
        port: p,
        audioPath: targetAudioForAlign,
        scriptText: finalScriptText,
        language: langChoice,
        musicMode: Boolean(overrides?.music_mode || overrides?.musicMode)
      });
      finalSrtText = aligned.srtText;
      generatedSrtText = aligned.srtText;
      subtitleMode = aligned.mode;
    }
  }

  const segments = parseSrtToSegments(finalSrtText);
  if (segments.length === 0) {
    const errMsg = `未解析到有效字幕（既无 .srt，也未提供人声音频/文案供自动对齐）`;
    pushVkLog('error', errMsg);
    throw new Error(errMsg);
  }

  // 4) 解析预设（配方库 > VideoKit自定义持久化 > 内置编号/中文名）
  const resolvedPreset = await resolveVideoKitPreset(p, preset, recipes, sourceDir);

  // 5) 合并样式覆盖（过滤非样式字段）
  const {
    targetWidth,
    width,
    fps,
    bgVolume,
    voicePath: _vp2,
    audioPath: _ap2,
    audio: _au2,
    voice: _vo2,
    voiceVolume,
    bgmPath,
    bgmVolume,
    txtPath: _tp2,
    txt: _tx2,
    scriptPath: _sp2,
    script: _sc2,
    scriptText: _st2,
    text: _tt2,
    language: _lg2,
    lang: _ln2,
    music_mode: _mm1,
    musicMode: _mm2,
    allowBlindTranscribe: _abt,
    intro,
    intro_preset,
    intro_style,
    scroll_title,
    scroll_text,
    title_text,
    body_text,
    footer_text,
    ...styleOverrides
  } = overrides || {};
  const mergedStyle = { ...(resolvedPreset.style || {}), ...(styleOverrides || {}) };

  // 6) 输出路径
  const outDir = outputDir && String(outputDir).trim()
    ? String(outputDir).trim()
    : path.join(videoDir, '_成品输出');
  fs.mkdirSync(outDir, { recursive: true });
  const safePresetTag = String(preset || resolvedPreset.presetId || 'vk').replace(/[\\/:*?"<>|]/g, '_');
  const baseName = outputName || `${videoBase}_${safePresetTag}.mp4`;
  const destPath = path.join(outDir, baseName);

  // 有独立人声音频时默认按配置静音背景原声（voiceBgVolume 默认 0），人声音量 1；无独立人声时保留视频原声 1
  const defaultBgVol = resolvedVoice ? (Number.isFinite(Number(voiceBgVolume)) ? Number(voiceBgVolume) : 0) : 1;
  const finalBgVol = Number.isFinite(Number(bgVolume)) ? Number(bgVolume) : defaultBgVol;

  const rpcParams = {
    requestId: `muse-${Date.now()}`,
    backgroundPath: resolvedVideo,
    outputPath: destPath,
    targetWidth: Number(targetWidth || width) === 1080 ? 1080 : 720,
    fps: [24, 25, 30].includes(Number(fps)) ? Number(fps) : 30,
    bgVolume: finalBgVol,
    showSubtitle: true,
    segments,
    style: mergedStyle
  };
  if (resolvedPreset.presetId) rpcParams.preset = resolvedPreset.presetId;
  if (resolvedPreset.scrollPresetId) rpcParams.scroll_preset = resolvedPreset.scrollPresetId;
  if (resolvedPreset.overlayPresetId) rpcParams.overlay_group_preset = resolvedPreset.overlayPresetId;
  if (Array.isArray(resolvedPreset.overlays) && resolvedPreset.overlays.length > 0) {
    rpcParams.overlays = resolvedPreset.overlays;
  }
  if (resolvedVoice) {
    rpcParams.voicePath = resolvedVoice;
    rpcParams.voiceVolume = Number.isFinite(Number(voiceVolume)) ? Number(voiceVolume) : 1;
  } else if (Number.isFinite(Number(voiceVolume))) {
    rpcParams.voiceVolume = Number(voiceVolume);
  }
  if (bgmPath) rpcParams.bgmPath = bgmPath;
  if (Number.isFinite(Number(bgmVolume))) rpcParams.bgmVolume = Number(bgmVolume);
  if (intro !== undefined) rpcParams.intro = intro;
  if (intro_preset !== undefined) rpcParams.intro_preset = intro_preset;
  if (intro_style !== undefined) rpcParams.intro_style = intro_style;
  if (scroll_title !== undefined) rpcParams.scroll_title = scroll_title;
  if (scroll_text !== undefined) rpcParams.scroll_text = scroll_text;
  if (title_text !== undefined) rpcParams.title_text = title_text;
  if (body_text !== undefined) rpcParams.body_text = body_text;
  if (footer_text !== undefined) rpcParams.footer_text = footer_text;

  const voiceInfo = resolvedVoice ? `｜人声：${path.basename(resolvedVoice)} (背景音量:${finalBgVol})` : '';
  pushVkLog(
    'info',
    `🎬 开始压制 ${path.basename(resolvedVideo)}（${segments.length} 条字幕）${voiceInfo}｜预设：${resolvedPreset.matchedSource}`
  );

  // 直接调用 VideoKit 本地核心渲染 RPC（最长等待 10 分钟）
  const resp = await vkHttpRequest(
    p,
    '/api/web-bridge/rpc',
    'POST',
    { method: 'isolatedWysiwygExport', params: rpcParams },
    10 * 60 * 1000
  );

  if (resp.status < 200 || resp.status >= 300 || !resp.json || !resp.json.ok) {
    const errText = resp.json?.error || `VideoKit 渲染接口返回异常 (HTTP ${resp.status})`;
    pushVkLog('error', `❌ 压制失败：${errText}`);
    throw new Error(errText);
  }

  const finalPath = resp.json.result?.outputPath || destPath;
  const finalName = path.basename(finalPath);
  pushVkLog('ok', `✅ 压制完成 → ${finalPath}（引擎：${resp.json.result?.engine || 'auto'}）`);

  return {
    ok: true,
    filePath: finalPath,
    filename: finalName,
    matchedSource: resolvedPreset.matchedSource,
    engine: resp.json.result?.engine || 'auto',
    generatedSrtText,
    subtitleMode
  };
}

async function scanWatchFoldersOnce(cfg, options = {}) {
  const immediate = Boolean(options.immediate);
  if (vkWatchBusy) return { ok: true, skipped: true };
  if (!cfg || !cfg.enabled || !cfg.watchRoot || !fs.existsSync(cfg.watchRoot)) {
    return { ok: false, message: '监控未启用或监控目录不存在' };
  }
  vkWatchBusy = true;
  let processedCount = 0;
  try {
    const entries = fs.readdirSync(cfg.watchRoot, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isDirectory() || ent.name.startsWith('_') || ent.name.startsWith('.')) continue;
      const presetName = ent.name;
      const subDir = path.join(cfg.watchRoot, presetName);
      let files = [];
      try {
        files = fs.readdirSync(subDir);
      } catch (_) {
        continue;
      }
      const videos = files.filter((f) => /\.(mp4|mov|mkv|webm|png|jpe?g|webp)$/i.test(f) && !f.startsWith('.'));
      for (const vf of videos) {
        const fullVideo = path.join(subDir, vf);
        if (vkProcessedFiles.has(fullVideo)) continue;
        const retryAt = vkFailedCooldown.get(fullVideo) || 0;
        if (Date.now() < retryAt) continue;

        const base = vf.replace(/\.[^.]+$/, '');
        const srtCandidate = findCompanionFileInDir(subDir, base, ['.srt']);
        const audioCandidate = findCompanionFileInDir(subDir, base, VK_AUDIO_EXTS);
        const txtCandidate = findCompanionFileInDir(subDir, base, ['.txt']);

        // 既无 .srt、也无音频、也无文案：等待配套素材同步到位
        if (!srtCandidate && !audioCandidate && !txtCandidate) {
          if (!vkMissingNotified.has(fullVideo)) {
            vkMissingNotified.add(fullVideo);
            pushVkLog('warn', `⏳ 发现视频 ${presetName}/${vf}，等待同名 .srt 或 音频+文案(.mp3/.wav + .txt)...`);
          }
          continue;
        }

        // 防 Google Drive 同步竞争：
        // - 已有 .srt 或 已有 (音频 + 文案)：立即视为齐全
        // - 仅有 (视频 + 音频) 无文案：等 15 秒确认 .txt 是否正在同步，超 15 秒则按盲转执行
        // - 仅有 (视频 + 文案) 无音频：等 12 秒确认 .mp3 是否正在同步，超 12 秒则按视频原声对齐执行
        const isCompleteSet = Boolean(srtCandidate || (audioCandidate && txtCandidate));
        if (!isCompleteSet && !immediate) {
          const graceMs = audioCandidate ? 15000 : 12000;
          const firstSeen = vkGraceFirstSeen.get(fullVideo);
          if (!firstSeen) {
            vkGraceFirstSeen.set(fullVideo, Date.now());
            const tip = audioCandidate
              ? `⏳ 发现 ${presetName}/${vf} + ${path.basename(audioCandidate)}，等待 15 秒确认是否有同名 .txt 文案（无文案将自动语音识别）...`
              : `⏳ 发现 ${presetName}/${vf} + ${path.basename(txtCandidate)}，等待 12 秒确认是否有独立人声音频（无音频将用视频原声对齐）...`;
            pushVkLog('info', tip);
            continue;
          }
          if (Date.now() - firstSeen < graceMs) {
            continue;
          }
        }

        // 文件落盘稳定性检查（防 Google Drive 下载一半就开始压制）
        if (!immediate) {
          const checkList = [fullVideo, srtCandidate, audioCandidate, txtCandidate].filter(Boolean);
          const allStable = checkList.every((fp) => isFileStableOnDisk(fp));
          if (!allStable) {
            continue;
          }
        }

        vkMissingNotified.delete(fullVideo);
        vkGraceFirstSeen.delete(fullVideo);
        vkProcessedFiles.add(fullVideo);
        try {
          const res = await runVideoKitRenderJob({
            port: cfg.port || 5080,
            videoPath: fullVideo,
            audioPath: audioCandidate || '',
            srtPath: srtCandidate || '',
            txtPath: txtCandidate || '',
            alignLanguage: cfg.alignLanguage || 'auto',
            voiceBgVolume: Number.isFinite(Number(cfg.voiceBgVolume)) ? Number(cfg.voiceBgVolume) : 0,
            preset: presetName,
            outputDir: cfg.outputDir || path.join(cfg.watchRoot, '_成品输出'),
            outputName: `${base}_${presetName}.mp4`,
            watchRoot: cfg.watchRoot,
            sourceDir: cfg.sourceDir || '',
            recipes: cfg.recipes || []
          });
          if (res && res.ok) {
            processedCount += 1;
            const doneDir = path.join(subDir, '_已处理');
            fs.mkdirSync(doneDir, { recursive: true });
            try { fs.renameSync(fullVideo, path.join(doneDir, vf)); } catch (_) {}
            if (srtCandidate) {
              try { fs.renameSync(srtCandidate, path.join(doneDir, path.basename(srtCandidate))); } catch (_) {}
            }
            if (audioCandidate) {
              try { fs.renameSync(audioCandidate, path.join(doneDir, path.basename(audioCandidate))); } catch (_) {}
            }
            if (txtCandidate) {
              try { fs.renameSync(txtCandidate, path.join(doneDir, path.basename(txtCandidate))); } catch (_) {}
            }
            // 如果是自动对齐生成的字幕，在 _已处理 中留存一份 .srt 方便复查或复用
            if (res.generatedSrtText) {
              try {
                fs.writeFileSync(path.join(doneDir, `${base}_自动对齐.srt`), res.generatedSrtText, 'utf-8');
              } catch (_) {}
            }
            vkProcessedFiles.delete(fullVideo);
            vkFailedCooldown.delete(fullVideo);
            vkFileStability.delete(fullVideo);
          }
        } catch (err) {
          vkProcessedFiles.delete(fullVideo);
          vkFailedCooldown.set(fullVideo, Date.now() + 30 * 1000);
          pushVkLog('error', `❌ 监控任务 [${presetName}/${vf}] 失败（30秒后自动重试）：${err.message || err}`);
        }
      }
    }
  } catch (err) {
    pushVkLog('error', `❌ 扫描监控目录异常：${err.message || err}`);
  } finally {
    vkWatchBusy = false;
  }
  return { ok: true, processedCount };
}

ipcMain.handle('videokit:getLogs', async () => ({ ok: true, logs: vkLogs }));
ipcMain.handle('videokit:clearLogs', async () => {
  vkLogs.length = 0;
  return { ok: true };
});

ipcMain.handle('videokit:status', async (_event, payload = {}) => {
  const port = Number(payload.port) || 5080;
  const rt = detectBundledVkRuntime();
  const runtimeSummary = {
    detected: rt.detected,
    sourceDir: rt.sourceDir,
    hasBundledNode: Boolean(rt.nodeBin),
    hasBundledFfmpeg: Boolean(rt.ffmpegDir)
  };
  try {
    const res = await vkHttpRequest(port, '/api/health', 'GET', null, 2500);
    return {
      ok: true,
      running: res.status === 200,
      managed: Boolean(vkServerProc && !vkServerProc.killed),
      port,
      runtime: runtimeSummary,
      health: res.json || {}
    };
  } catch (_) {
    return {
      ok: true,
      running: false,
      managed: Boolean(vkServerProc && !vkServerProc.killed),
      port,
      runtime: runtimeSummary
    };
  }
});

let vkChromeProc = null;

async function startVideoKitServerInternal(sourceDir, port = 5080) {
  const p = Number(port) || 5080;
  const rt = detectBundledVkRuntime();
  let cleanDir = String(sourceDir || '').trim();
  if (!cleanDir || !fs.existsSync(path.join(cleanDir, 'bin', 'videokit-web-server.cjs'))) {
    if (rt.sourceDir && fs.existsSync(path.join(rt.sourceDir, 'bin', 'videokit-web-server.cjs'))) {
      cleanDir = rt.sourceDir;
      pushVkLog('info', `📦 自动使用内置绿色 VideoKit 运行环境：${cleanDir}`);
    }
  }

  try {
    const health = await vkHttpRequest(p, '/api/health', 'GET', null, 1500);
    if (health.status === 200) {
      pushVkLog('info', `🟢 检测到 VideoKit 已在 localhost:${p} 运行`);
      return { ok: true, alreadyRunning: true, port: p, sourceDir: cleanDir, message: `VideoKit 本地服务已在 ${p} 端口运行` };
    }
  } catch (_) {}

  if (!cleanDir || !fs.existsSync(path.join(cleanDir, 'bin', 'videokit-web-server.cjs'))) {
    const msg = '未找到 bin/videokit-web-server.cjs，请选择正确的 VideoKit 源码目录（或放入同级 runtime/VideoKit-Web）';
    pushVkLog('error', msg);
    return { ok: false, message: msg };
  }

  // 先清理旧的托管进程与残留僵尸端口
  if (vkServerProc && !vkServerProc.killed) {
    killProcessTreeSync(vkServerProc.pid);
    try { vkServerProc.kill(); } catch (_) {}
    vkServerProc = null;
  }
  if (killListenerOnPortSync(p)) {
    pushVkLog('info', `🧹 已自动清理占用 ${p} 端口的残留进程`);
    await new Promise((r) => setTimeout(r, 400));
  }

  let nodeBin = rt.nodeBin || '';
  if (!nodeBin) {
    if (process.platform === 'darwin') {
      nodeBin = fs.existsSync('/opt/homebrew/bin/node')
        ? '/opt/homebrew/bin/node'
        : (fs.existsSync('/usr/local/bin/node') ? '/usr/local/bin/node' : 'node');
    } else {
      nodeBin = 'node';
    }
  }

  const pathParts = [];
  if (rt.ffmpegDir) pathParts.push(rt.ffmpegDir);
  if (rt.nodeBin) pathParts.push(path.dirname(rt.nodeBin));
  if (process.platform === 'darwin') {
    pathParts.push('/opt/homebrew/opt/ffmpeg-full/bin', '/usr/local/bin', '/opt/homebrew/bin');
  }
  const extraPath = pathParts.length > 0 ? pathParts.join(path.delimiter) + path.delimiter : '';

  const env = {
    ...process.env,
    PATH: extraPath + (process.env.PATH || ''),
    ELECTRON_OVERRIDE_DIST_PATH: os.tmpdir(),
    VIDEOKIT_WEB_PORT: String(p)
  };
  delete env.ELECTRON_RUN_AS_NODE;

  const rtTags = [];
  if (rt.nodeBin) rtTags.push('内置Node');
  if (rt.ffmpegDir) rtTags.push('内置FFmpeg');
  pushVkLog('info', `🚀 正在启动本地 VideoKit 服务（端口 ${p}${rtTags.length ? ` · ${rtTags.join('+')}` : ''}）...`);

  let stderrTail = '';
  vkServerProc = spawn(nodeBin, ['bin/videokit-web-server.cjs'], {
    cwd: cleanDir,
    env,
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: false,
    windowsHide: true
  });
  if (vkServerProc.stderr) {
    vkServerProc.stderr.on('data', (chunk) => {
      const txt = String(chunk || '').trim();
      if (!txt) return;
      stderrTail = (stderrTail + '\n' + txt).slice(-600);
    });
  }
  vkServerProc.on('error', (err) => {
    pushVkLog('error', `❌ 启动 Node 失败：${err.message}`);
  });
  vkServerProc.on('exit', () => {
    vkServerProc = null;
  });

  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const h = await vkHttpRequest(p, '/api/health', 'GET', null, 1000);
      if (h.status === 200) {
        pushVkLog('ok', `✅ VideoKit 本地服务已启动（http://localhost:${p}）`);
        return { ok: true, port: p, sourceDir: cleanDir, message: `VideoKit 本地服务已启动（http://localhost:${p}）` };
      }
    } catch (_) {}
  }
  const errDetail = stderrTail ? `：${stderrTail.split(/\r?\n/).slice(-3).join(' | ')}` : '';
  pushVkLog('error', `❌ VideoKit 服务启动超时${errDetail}`);
  return { ok: false, message: `VideoKit 服务启动超时${errDetail || '，请检查 VideoKit 目录与依赖'}` };
}

function detectDedicatedChromeBinary(customPath = '') {
  const custom = String(customPath || '').trim();
  if (custom) {
    if (process.platform === 'darwin' && custom.endsWith('.app') && fs.existsSync(custom)) {
      const macosDir = path.join(custom, 'Contents', 'MacOS');
      if (fs.existsSync(macosDir)) {
        const bins = fs.readdirSync(macosDir).filter((f) => !f.startsWith('.'));
        if (bins.length > 0) return path.join(macosDir, bins[0]);
      }
    }
    if (fs.existsSync(custom)) return custom;
  }

  const home = os.homedir();
  const candidates = process.platform === 'darwin'
    ? [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        path.join(home, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
        '/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
        '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
      ]
    : process.platform === 'win32'
      ? [
          path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Chromium', 'Application', 'chrome.exe'),
          path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser'
        ];

  for (const cand of candidates) {
    try {
      if (cand && fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    } catch (_) {}
  }
  return '';
}

function getDedicatedChromeProfileDir(customProfileDir = '') {
  const custom = String(customProfileDir || '').trim();
  const dir = custom || path.join(app.getPath('userData'), 'vk-dedicated-chrome-profile');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function collectUnpackedChromeExtensions(rawExtDirs = '') {
  const raw = String(rawExtDirs || '').trim();
  if (!raw) return [];
  const parts = raw.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
  const found = [];
  const seen = new Set();
  for (const dir of parts) {
    try {
      if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
      if (fs.existsSync(path.join(dir, 'manifest.json'))) {
        const resolved = path.resolve(dir);
        if (!seen.has(resolved)) {
          seen.add(resolved);
          found.push(resolved);
        }
        continue;
      }
      // 如果选的是包含多个插件子文件夹的父目录，自动扫描子目录里的 manifest.json
      const children = fs.readdirSync(dir, { withFileTypes: true });
      for (const ent of children) {
        if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
        const sub = path.join(dir, ent.name);
        if (fs.existsSync(path.join(sub, 'manifest.json'))) {
          const resolved = path.resolve(sub);
          if (!seen.has(resolved)) {
            seen.add(resolved);
            found.push(resolved);
          }
        }
      }
    } catch (_) {}
  }
  return found;
}


// 🌊 Google Flow 独立真实 Chrome 槽位管理（解决 Cookie JSON 风控问题）
function getFlowChromeProfileDir(slotId) {
  const safeId = String(slotId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const dir = path.join(app.getPath('userData'), 'flow-profiles', safeId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

ipcMain.handle('flow:launchChrome', async (_event, payload = {}) => {
  try {
    const slotId = String(payload.slotId || '').trim();
    const slotName = String(payload.slotName || slotId || 'Flow').trim();
    const flowUrl = String(payload.url || 'https://labs.google/fx/tools/flow').trim();
    const proxy = String(payload.proxy || '').trim();
    const chromeBin = detectDedicatedChromeBinary(payload.chromePath || '');
    if (!chromeBin) {
      return { ok: false, message: '未检测到本机 Chrome 浏览器，请先安装 Google Chrome' };
    }
    const profileDir = getFlowChromeProfileDir(slotId);
    const args = [
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled'
    ];
    if (proxy) {
      args.push(`--proxy-server=${proxy}`);
    }
    args.push(flowUrl);

    const child = spawn(chromeBin, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    });
    child.unref();
    return {
      ok: true,
      profileDir,
      message: `已打开「${slotName}」独立真实 Chrome${proxy ? `（代理：${proxy}）` : ''}，登录后关闭窗口即可保存登录态`
    };
  } catch (err) {
    return { ok: false, message: `启动 Flow 真实 Chrome 失败：${err.message || err}` };
  }
});

function getChatGptChromeProfileDir(slotId) {
  const safeId = String(slotId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const dir = path.join(app.getPath('userData'), 'chatgpt-profiles', safeId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

ipcMain.handle('chatgpt:launchChrome', async (_event, payload = {}) => {
  try {
    const slotId = String(payload.slotId || '').trim();
    const slotName = String(payload.slotName || slotId || 'ChatGPT').trim();
    const targetUrl = String(payload.url || 'https://chatgpt.com/').trim();
    const proxy = String(payload.proxy || '').trim();
    const chromeBin = detectDedicatedChromeBinary(payload.chromePath || '');
    if (!chromeBin) {
      return { ok: false, message: '未检测到本机 Chrome 浏览器，请先安装 Google Chrome' };
    }
    const profileDir = getChatGptChromeProfileDir(slotId);
    const args = [
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled'
    ];
    if (proxy) {
      args.push(`--proxy-server=${proxy}`);
    }
    args.push(targetUrl);

    const child = spawn(chromeBin, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    });
    child.unref();
    return {
      ok: true,
      profileDir,
      message: `已打开「${slotName}」独立真实 Chrome${proxy ? `（代理：${proxy}）` : ''}，登录后登录态会永久保存`
    };
  } catch (err) {
    return { ok: false, message: `启动 ChatGPT 真实 Chrome 失败：${err.message || err}` };
  }
});

ipcMain.handle('flow:checkProfiles', async (_event, payload = {}) => {
  const slotIds = Array.isArray(payload.slotIds) ? payload.slotIds : [];
  const statuses = {};
  for (const rawId of slotIds) {
    const safeId = String(rawId || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const dir = path.join(app.getPath('userData'), 'flow-profiles', safeId);
    const cookieFiles = [
      path.join(dir, 'Default', 'Network', 'Cookies'),
      path.join(dir, 'Default', 'Cookies')
    ];
    let loggedIn = false;
    let updatedAt = 0;
    for (const cf of cookieFiles) {
      try {
        if (fs.existsSync(cf)) {
          const st = fs.statSync(cf);
          if (st.size > 4096) {
            loggedIn = true;
            updatedAt = Math.max(updatedAt, st.mtimeMs || 0);
          }
        }
      } catch (_) {}
    }
    statuses[rawId] = { loggedIn, updatedAt, profileDir: dir };
  }
  return { ok: true, statuses };
});

ipcMain.handle('videokit:startServer', async (_event, payload = {}) => {
  return await startVideoKitServerInternal(payload.sourceDir, payload.port);
});

ipcMain.handle('videokit:chromeStatus', async (_event, payload = {}) => {
  const profileDir = getDedicatedChromeProfileDir(payload.profileDir);
  const detectedChrome = detectDedicatedChromeBinary(payload.chromePath);
  return {
    ok: true,
    running: Boolean(vkChromeProc && !vkChromeProc.killed),
    profileDir,
    detectedChrome
  };
});

ipcMain.handle('videokit:openChromeProfileDir', async (_event, payload = {}) => {
  const profileDir = getDedicatedChromeProfileDir(payload.profileDir);
  await shell.openPath(profileDir);
  return { ok: true, profileDir };
});

ipcMain.handle('videokit:launchChrome', async (_event, payload = {}) => {
  const port = Number(payload.port) || 5080;
  const sourceDir = String(payload.sourceDir || '').trim();
  const chromeBin = detectDedicatedChromeBinary(payload.chromePath);
  if (!chromeBin) {
    const msg = '未检测到本机 Chrome/Chromium 浏览器，请先安装 Google Chrome';
    pushVkLog('error', `❌ ${msg}`);
    return { ok: false, message: msg };
  }

  // 启动专属剪辑窗前自动确保 5080 服务已运行
  if (payload.autoStartServer !== false) {
    let running = false;
    try {
      const h = await vkHttpRequest(port, '/api/health', 'GET', null, 1500);
      running = h.status === 200;
    } catch (_) {}
    if (!running && sourceDir) {
      const startRes = await startVideoKitServerInternal(sourceDir, port);
      if (!startRes.ok) {
        pushVkLog('warn', `⚠️ 自动启动 5080 服务未成功（${startRes.message}），仍将打开专属 Chrome 窗口`);
      }
    }
  }

  const profileDir = getDedicatedChromeProfileDir(payload.profileDir);
  const extDirs = collectUnpackedChromeExtensions(payload.extDir);
  const snapSplit = payload.snapSplit !== false;
  const openExtensionsPage = Boolean(payload.openExtensionsPage);

  // 计算左右贴边分屏坐标
  let winX = 80;
  let winY = 40;
  let winW = 1120;
  let winH = 820;
  try {
    const wa = screen.getPrimaryDisplay().workArea;
    if (snapSplit && wa && wa.width >= 1200) {
      const leftW = Math.max(760, Math.round(wa.width * 0.48));
      winW = Math.max(580, wa.width - leftW);
      winH = wa.height;
      winX = wa.x + leftW;
      winY = wa.y;
      if (mainWindow && !mainWindow.isDestroyed() && !openExtensionsPage) {
        if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
        if (mainWindow.isMaximized()) mainWindow.unmaximize();
        mainWindow.setBounds({ x: wa.x, y: wa.y, width: leftW, height: wa.height }, true);
      }
    } else if (wa) {
      winW = Math.min(1280, Math.round(wa.width * 0.72));
      winH = Math.min(900, Math.round(wa.height * 0.88));
      winX = wa.x + Math.max(0, wa.width - winW - 24);
      winY = wa.y + 24;
    }
  } catch (_) {}

  const args = [
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--new-window',
    `--window-position=${winX},${winY}`,
    `--window-size=${winW},${winH}`
  ];

  if (extDirs.length > 0) {
    args.push(`--load-extension=${extDirs.join(',')}`);
  }

  if (openExtensionsPage) {
    args.push('chrome://extensions');
  } else {
    args.push(`http://localhost:${port}`);
  }

  try {
    const child = spawn(chromeBin, args, {
      stdio: 'ignore',
      detached: false
    });
    vkChromeProc = child;
    child.on('exit', () => {
      if (vkChromeProc === child) vkChromeProc = null;
    });
    child.on('error', (err) => {
      pushVkLog('error', `❌ 专属剪辑 Chrome 启动异常：${err.message || err}`);
      if (vkChromeProc === child) vkChromeProc = null;
    });

    const extNote = extDirs.length > 0
      ? `｜已尝试预装 ${extDirs.length} 个本地插件（若新版 Chrome 限制命令行加载，点「打开专属窗扩展管理」加载一次即可永久保留）`
      : '';
    pushVkLog(
      'ok',
      `🌐 已启动专属独立剪辑 Chrome → ${openExtensionsPage ? 'chrome://extensions' : `http://localhost:${port}`}${extNote}`
    );
    return {
      ok: true,
      chromeBin,
      profileDir,
      extCount: extDirs.length,
      message: openExtensionsPage
        ? '已在专属剪辑 Chrome 中打开扩展管理页（chrome://extensions）'
        : `已贴边启动专属剪辑 Chrome（http://localhost:${port}）`
    };
  } catch (err) {
    const msg = `启动专属剪辑 Chrome 失败：${err.message || err}`;
    pushVkLog('error', `❌ ${msg}`);
    return { ok: false, message: msg };
  }
});

ipcMain.handle('videokit:stopChrome', async () => {
  if (vkChromeProc && !vkChromeProc.killed) {
    try { vkChromeProc.kill(); } catch (_) {}
    vkChromeProc = null;
    pushVkLog('info', '⏹ 已关闭由工作台托管的专属剪辑 Chrome');
    return { ok: true, message: '已关闭专属剪辑 Chrome' };
  }
  return { ok: true, message: '当前没有由工作台托管运行中的专属剪辑 Chrome' };
});

ipcMain.handle('videokit:stopServer', async (_event, payload = {}) => {
  const port = Number(payload?.port) || 5080;
  let stopped = false;
  if (vkServerProc && !vkServerProc.killed) {
    killProcessTreeSync(vkServerProc.pid);
    try { vkServerProc.kill(); } catch (_) {}
    vkServerProc = null;
    stopped = true;
  }
  if (killListenerOnPortSync(port)) {
    stopped = true;
  }
  if (stopped) {
    pushVkLog('info', `⏹ 已停止 VideoKit 本地服务并释放 ${port} 端口`);
    return { ok: true, message: `已停止 VideoKit 本地服务并释放 ${port} 端口` };
  }
  return { ok: true, message: `当前 ${port} 端口没有运行中的 VideoKit 服务` };
});

ipcMain.handle('videokit:fetchPresets', async (_event, payload = {}) => {
  const port = Number(payload.port) || 5080;
  const sourceDir = String(payload.sourceDir || '').trim();
  try {
    const res = await vkHttpRequest(port, '/api/presets', 'GET', null, 5000);
    if (res.status === 200 && res.json) {
      const customMap = await loadVideoKitCustomPresets(port, sourceDir);
      const seenCustom = new Set();
      const customItems = [];
      for (const x of customMap.values()) {
        const key = `${x.kind}:${x.name}`;
        if (seenCustom.has(key)) continue;
        seenCustom.add(key);
        customItems.push({
          name: x.name,
          kind: x.kind || 'subtitle',
          layerCount: Array.isArray(x.layers) ? x.layers.length : 0,
          presetId: x.presetId || '',
          source: x.source || '',
          style: x.style || {}
        });
      }
      const customNames = customItems.map((x) => x.name);
      return { ok: true, presets: res.json, customNames, customItems };
    }
    return { ok: false, message: `拉取预设失败 (HTTP ${res.status})` };
  } catch (err) {
    return { ok: false, message: `无法连接 VideoKit（localhost:${port}）：${err.message}` };
  }
});

ipcMain.handle('videokit:renderTask', async (_event, payload = {}) => {
  try {
    return await runVideoKitRenderJob(payload);
  } catch (err) {
    return { ok: false, message: err.message || String(err) };
  }
});

ipcMain.handle('videokit:syncWatchFolders', async (_event, payload = {}) => {
  if (vkWatchTimer) {
    clearInterval(vkWatchTimer);
    vkWatchTimer = null;
  }
  const enabled = Boolean(payload.enabled);
  const watchRoot = String(payload.watchRoot || '').trim();
  const outputDir = String(payload.outputDir || '').trim();
  const port = Number(payload.port) || 5080;
  const sourceDir = String(payload.sourceDir || '').trim();
  const alignLanguage = String(payload.alignLanguage || 'auto').trim();
  const voiceBgVolume = Number.isFinite(Number(payload.voiceBgVolume)) ? Number(payload.voiceBgVolume) : 0;
  const recipes = Array.isArray(payload.recipes) ? payload.recipes : [];

  vkWatchLastConfig = { enabled, watchRoot, outputDir, port, sourceDir, alignLanguage, voiceBgVolume, recipes };

  if (!enabled || !watchRoot || !fs.existsSync(watchRoot)) {
    if (enabled && watchRoot && !fs.existsSync(watchRoot)) {
      pushVkLog('error', `⚠️ 监控根目录不存在：${watchRoot}`);
    }
    return { ok: true, active: false };
  }

  pushVkLog('info', `👀 后台监控已启用：${watchRoot}（支持 .srt 直接压制 & 人声+文案自动对齐，每 6 秒巡检）`);
  setTimeout(() => {
    scanWatchFoldersOnce(vkWatchLastConfig);
  }, 500);

  vkWatchTimer = setInterval(() => {
    scanWatchFoldersOnce(vkWatchLastConfig);
  }, 6000);

  return { ok: true, active: true, watchRoot };
});

ipcMain.handle('videokit:scanWatchNow', async (_event, payload = {}) => {
  const cfg = {
    enabled: true,
    watchRoot: String(payload.watchRoot || vkWatchLastConfig?.watchRoot || '').trim(),
    outputDir: String(payload.outputDir || vkWatchLastConfig?.outputDir || '').trim(),
    port: Number(payload.port || vkWatchLastConfig?.port) || 5080,
    sourceDir: String(payload.sourceDir || vkWatchLastConfig?.sourceDir || '').trim(),
    alignLanguage: String(payload.alignLanguage || vkWatchLastConfig?.alignLanguage || 'auto').trim(),
    voiceBgVolume: Number.isFinite(Number(payload.voiceBgVolume))
      ? Number(payload.voiceBgVolume)
      : (Number.isFinite(Number(vkWatchLastConfig?.voiceBgVolume)) ? Number(vkWatchLastConfig.voiceBgVolume) : 0),
    recipes: Array.isArray(payload.recipes) ? payload.recipes : (vkWatchLastConfig?.recipes || [])
  };
  vkFailedCooldown.clear();
  pushVkLog('info', `🔍 手动立即扫描：${cfg.watchRoot || '未选择目录'}`);
  return await scanWatchFoldersOnce(cfg, { immediate: true });
});

app.on('before-quit', () => {
  if (vkWatchTimer) clearInterval(vkWatchTimer);
  if (vkServerProc && !vkServerProc.killed) {
    try { vkServerProc.kill(); } catch (_) {}
  }
});

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock && fs.existsSync(APP_ICON_PATH)) {
    try { app.dock.setIcon(APP_ICON_PATH); } catch (_) {}
  }
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});


/* ============================================================================
 * 🎬 Velo X 预设与压制中心 (Studio v0.16.82)
 * 内嵌 VideoKit 无头渲染内核 (videokit-engine/bin/videokit-cli.cjs)
 * - 默认空预设库（由用户自主选择导入，不预塞个人预设）
 * - 路径自动清洗 (file:// / local-media:// / URL 编码) + 素材库根目录映射
 * - 1 帧快速抽帧预览 + 严格单队列顺序压制（免 5080 端口冲突）
 * - BGM 同套防重账本 + 可选 -15 LUFS 响度与末段淡出自动兜底检测
 * ============================================================================ */

const STUDIO_PRESET_FILE = () => path.join(app.getPath('userData'), 'velox-studio-presets.json');
const STUDIO_BGM_LEDGER_FILE = () => path.join(app.getPath('userData'), 'velox-studio-bgm-ledger.json');
const STUDIO_CLI_PATH = () => {
  const unpacked = path.join(process.resourcesPath || __dirname, 'app.asar.unpacked', 'videokit-engine', 'bin', 'videokit-cli.cjs');
  if (fs.existsSync(unpacked)) return unpacked;
  return path.join(__dirname, 'videokit-engine', 'bin', 'videokit-cli.cjs');
};

const STUDIO_SETTINGS_FILE = () => path.join(app.getPath('userData'), 'studio-settings.json');
const STUDIO_QUEUE_STATE_FILE = () => path.join(app.getPath('userData'), 'studio-queue-state.json');

function loadStudioRuntimeSettings() {
  const defaults = {
    maxConcurrency: 2,
    encoderMode: 'auto',
    whisperAlign: { mode: 'offline', apiKey: '', baseUrl: '', model: '', apiPool: [] },
    schedules: {
      batchEnabled: false,
      batchTime: '05:30',
      studioEnabled: false,
      studioTime: '05:45'
    }
  };
  try {
    const fp = STUDIO_SETTINGS_FILE();
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      const mc = Math.max(1, Math.min(4, parseInt(parsed?.maxConcurrency, 10) || 2));
      const em = ['auto', 'gpu', 'cpu'].includes(String(parsed?.encoderMode || 'auto').toLowerCase()) ? String(parsed.encoderMode).toLowerCase() : 'auto';
      return {
        maxConcurrency: mc,
        encoderMode: em,
        whisperAlign: { ...defaults.whisperAlign, ...(parsed?.whisperAlign || {}) },
          schedules: { ...defaults.schedules, ...(parsed?.schedules || {}) }
      };
    }
  } catch (_) {}
  return defaults;
}

function saveStudioRuntimeSettings(patch = {}) {
  const cur = loadStudioRuntimeSettings();
  const next = {
    maxConcurrency: patch.maxConcurrency !== undefined
      ? Math.max(1, Math.min(4, parseInt(patch.maxConcurrency, 10) || 2))
      : cur.maxConcurrency,
    encoderMode: patch.encoderMode !== undefined
      ? (['auto', 'gpu', 'cpu'].includes(String(patch.encoderMode).toLowerCase()) ? String(patch.encoderMode).toLowerCase() : 'auto')
      : (cur.encoderMode || 'auto'),
    whisperAlign: patch.whisperAlign
      ? { ...cur.whisperAlign, ...patch.whisperAlign }
      : cur.whisperAlign,    schedules: patch.schedules
      ? { ...cur.schedules, ...patch.schedules }
      : cur.schedules
  };
  try {
    fs.writeFileSync(STUDIO_SETTINGS_FILE(), JSON.stringify(next, null, 2), 'utf8');
  } catch (_) {}
  return next;
}


function persistStudioQueueToDisk() {
  try {
    const trimmed = studioQueue.slice(-80).map((j) => ({
      ...j,
      // 保留所有恢复/重试必须的元数据，不存超大临时字段
      cloudRenderMeta: j.cloudRenderMeta
        ? {
            subCode: j.cloudRenderMeta.subCode || '',
            baseUrl: j.cloudRenderMeta.baseUrl || '',
            rawCloudItem: j.cloudRenderMeta.rawCloudItem || null,
            slotType: j.cloudRenderMeta.slotType || 'subtitle',
            localFontFiles: Array.isArray(j.cloudRenderMeta.localFontFiles) ? j.cloudRenderMeta.localFontFiles : [],
            subtitleAdj: j.cloudRenderMeta.subtitleAdj || null
          }
        : null
    }));
    fs.writeFileSync(STUDIO_QUEUE_STATE_FILE(), JSON.stringify(trimmed, null, 2), 'utf8');
  } catch (_) {}
}

function loadPersistedStudioQueue() {
  try {
    const fp = STUDIO_QUEUE_STATE_FILE();
    if (!fs.existsSync(fp)) return [];
    const arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
    if (!Array.isArray(arr)) return [];
    return arr.map((j) => {
      if (j && (j.status === 'running' || j.status === 'queued')) {
        return { ...j, status: 'interrupted', error: j.status === 'running' ? '上次退出时中断，点击可一键续跑' : '上次退出时仍在排队，点击可一键续跑' };
      }
      return j;
    });
  } catch (_) {
    return [];
  }
}

let studioQueue = [];
let studioQueueLoaded = false;
function ensureStudioQueueLoaded() {
  if (studioQueueLoaded) return;
  studioQueueLoaded = true;
  studioQueue = loadPersistedStudioQueue();
}
let studioActiveWorkers = 0;
let studioMaxConcurrency = 2;
const reservedStudioOutputPaths = new Set();

function getEffectiveStudioMaxConcurrency() {
  try {
    const saved = loadStudioRuntimeSettings();
    studioMaxConcurrency = saved.maxConcurrency || 2;
  } catch (_) {}
  return Math.max(1, Math.min(4, studioMaxConcurrency || 2));
}

function broadcastStudioQueue() {
  ensureStudioQueueLoaded();
  persistStudioQueueToDisk();
  try {
    const wins = BrowserWindow.getAllWindows();
    const maxC = Math.max(1, Math.min(4, studioMaxConcurrency || 1));
    for (const w of wins) {
      if (w && !w.isDestroyed()) {
        w.webContents.send('studio:queueUpdate', {
          running: studioActiveWorkers > 0,
          activeWorkers: studioActiveWorkers,
          maxConcurrency: maxC,
          queue: studioQueue.map(j => ({
            id: j.id,
            title: j.title,
            presetName: j.presetName,
            accountId: j.accountId,
            accountName: j.accountName,
            status: j.status,
            progress: j.progress,
            outputPath: j.outputPath,
            renderEngine: j.renderEngine || '',
            renderDiag: j.renderDiag || '',
            error: j.error,
            metrics: j.metrics || null,
            createdAt: j.createdAt,
            finishedAt: j.finishedAt || null
          }))
        });
      }
    }
  } catch (_) {}
}

function cleanMediaPath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  let p = rawPath.trim();
  if (!p) return '';
  if (/^local-media:\/\//i.test(p)) {
    p = p.replace(/^local-media:\/\//i, '');
    try { p = decodeURIComponent(p); } catch (_) {}
    if (/^\/[a-z]:[\\/]/i.test(p)) p = p.slice(1);
    return path.normalize(p);
  }
  if (/^file:\/\//i.test(p)) {
    p = p.replace(/^file:\/\//i, '');
    try { p = decodeURIComponent(p); } catch (_) {}
    if (/^\/[a-z]:[\\/]/i.test(p)) p = p.slice(1);
    return path.normalize(p);
  }
  return p;
}

function findFileInDirRecursive(rootDir, targetBaseName, maxDepth = 4) {
  if (!rootDir || !fs.existsSync(rootDir) || maxDepth < 0) return '';
  try {
    const entries = fs.readdirSync(rootDir, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(rootDir, ent.name);
      if (ent.isFile() && ent.name.toLowerCase() === targetBaseName.toLowerCase()) {
        return full;
      }
    }
    for (const ent of entries) {
      if (ent.isDirectory() && !ent.name.startsWith('.')) {
        const found = findFileInDirRecursive(path.join(rootDir, ent.name), targetBaseName, maxDepth - 1);
        if (found) return found;
      }
    }
  } catch (_) {}
  return '';
}

function resolveStudioMediaPath(rawPath, searchRoots = []) {
  const cleaned = cleanMediaPath(rawPath);
  if (!cleaned) return '';
  if (fs.existsSync(cleaned)) return cleaned;
  const baseName = path.basename(cleaned);
  for (const root of (searchRoots || [])) {
    if (!root || typeof root !== 'string') continue;
    const direct = path.join(root, baseName);
    if (fs.existsSync(direct)) return direct;
    const rec = findFileInDirRecursive(root, baseName, 3);
    if (rec) return rec;
  }
  return cleaned;
}

function readBgmLedger() {
  try {
    const fp = STUDIO_BGM_LEDGER_FILE();
    if (fs.existsSync(fp)) {
      const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (Array.isArray(data)) return data;
    }
  } catch (_) {}
  return [];
}

function writeBgmLedger(list) {
  try {
    fs.writeFileSync(STUDIO_BGM_LEDGER_FILE(), JSON.stringify(list.slice(-300), null, 2), 'utf8');
  } catch (_) {}
}

function pickAntiDupBgm(bgmDir) {
  if (!bgmDir || !fs.existsSync(bgmDir)) return '';
  const exts = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg', '.opus']);
  const files = [];
  const scanDir = (dir, depth = 0) => {
    try {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (ent.name.startsWith('.')) continue;
        const full = path.join(dir, ent.name);
        if (ent.isFile() && exts.has(path.extname(ent.name).toLowerCase())) {
          files.push(full);
        } else if (ent.isDirectory() && depth < 1) {
          scanDir(full, depth + 1);
        }
      }
    } catch (_) {}
  };
  scanDir(bgmDir, 0);
  if (!files.length) return '';
  const ledger = readBgmLedger();
  const recentWindow = Math.min(files.length - 1, Math.max(0, files.length - 1));
  const recentSet = new Set(recentWindow > 0 ? ledger.slice(-recentWindow) : []);
  const candidates = files.filter((f) => !recentSet.has(path.basename(f)));
  const pool = candidates.length ? candidates : files;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  ledger.push(path.basename(chosen));
  writeBgmLedger(ledger);
  return chosen;
}

function runFfmpegLoudnessAndFadeCheck(videoPath, autoFix = false) {
  return new Promise((resolve) => {
    const { spawn } = require('child_process');
    const args = ['-hide_banner', '-i', videoPath, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'];
    const proc = spawn(resolveLocalFfmpegBinForSubRender(), args, { windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', d => { stderr += d.toString(); });
    proc.on('error', () => resolve({ checked: false, note: 'ffmpeg 不可用，跳过响度检测' }));
    proc.on('close', () => {
      const m = stderr.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
      const lufs = m ? parseFloat(m[1]) : null;
      const lufsOk = lufs === null ? true : (lufs >= -16.1 && lufs <= -13.9);
      if (lufsOk || !autoFix) {
        return resolve({ checked: true, lufs, lufsOk, fixed: false });
      }
      // 自动响度归一化与末尾 0.08s 淡出兜底
      const tmpOut = videoPath.replace(/\.mp4$/i, '.norm.tmp.mp4');
      const fixArgs = [
        '-y', '-hide_banner', '-i', videoPath,
        '-c:v', 'copy',
        '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11',
        '-c:a', 'aac', '-b:a', '192k',
        '-movflags', '+faststart',
        tmpOut
      ];
      const fixProc = spawn(resolveLocalFfmpegBinForSubRender(), fixArgs, { windowsHide: true });
      fixProc.on('error', () => resolve({ checked: true, lufs, lufsOk, fixed: false }));
      fixProc.on('close', (code) => {
        if (code === 0 && fs.existsSync(tmpOut)) {
          try {
            fs.renameSync(tmpOut, videoPath);
            return resolve({ checked: true, lufs: -15.0, lufsOk: true, fixed: true });
          } catch (_) {}
        }
        resolve({ checked: true, lufs, lufsOk, fixed: false });
      });
    });
  });
}

// ===== 🎨 Route A: Electron 隐藏 Chromium 透明 Canvas 1:1 字幕渲染引擎 (v0.16.82) =====
const activeSubRenderJobs = new Map(); // jobId -> { ffmpeg, resolve, reject, win, outPath, totalFrames, pushedFrames }

function resolveLocalFfmpegBinForSubRender() {
  const isWin = process.platform === 'win32';
  const exe = isWin ? 'ffmpeg.exe' : 'ffmpeg';
  const platDir = isWin ? 'windows' : (process.platform === 'darwin' ? 'darwin' : 'linux');
  const candidates = [];
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) candidates.push(process.env.FFMPEG_PATH);
  try {
    const rt = typeof detectLocalVideoKitRuntime === 'function' ? detectLocalVideoKitRuntime() : null;
    if (rt?.ffmpegDir && fs.existsSync(path.join(rt.ffmpegDir, exe))) {
      candidates.push(path.join(rt.ffmpegDir, exe));
    }
  } catch (_) {}
  candidates.push(
    path.join(__dirname, 'videokit-engine', 'vendor', platDir, 'ffmpeg', 'bin', exe),
    path.join(__dirname, 'videokit-engine', 'vendor', platDir, 'ffmpeg', exe),
    path.join(__dirname, 'videokit-engine', 'vendor', 'ffmpeg', 'bin', exe)
  );
  if (process.resourcesPath) {
    candidates.push(
      path.join(process.resourcesPath, 'app.asar.unpacked', 'videokit-engine', 'vendor', platDir, 'ffmpeg', 'bin', exe),
      path.join(process.resourcesPath, 'vendor', 'ffmpeg', 'bin', exe),
      path.join(process.resourcesPath, 'vendor', 'ffmpeg', exe)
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
      '/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg',
      '/opt/homebrew/bin/ffmpeg',
      '/usr/local/bin/ffmpeg',
      '/usr/bin/ffmpeg'
    );
  }
  for (const c of candidates) {
    try { if (c && fs.existsSync(c)) return c; } catch (_) {}
  }
  return exe;
}

function collectFontPayloadsForChromium(requestedFamily = '', extraFontFiles = []) {
  const payloads = [];
  const seen = new Set();
  const addFontFile = (fp, familyHint = '', style = 'normal') => {
    try {
      if (!fp || seen.has(fp) || !fs.existsSync(fp)) return;
      if (!/\.(ttf|otf)$/i.test(fp)) return;
      const st = fs.statSync(fp);
      if (st.size <= 0 || st.size > 12 * 1024 * 1024) return;
      seen.add(fp);
      const ext = path.extname(fp).toLowerCase();
      const mime = ext === '.otf' ? 'font/otf' : 'font/ttf';
      const b64 = fs.readFileSync(fp).toString('base64');
      const fam = familyHint || path.basename(fp, ext);
      payloads.push({
        family: fam,
        style,
        weight: /black/i.test(fp) ? '900' : (/bold/i.test(fp) ? '700' : '100 900'),
        dataUrl: `data:${mime};base64,${b64}`
      });
    } catch (_) {}
  };

  const unpackedFonts = path.join(process.resourcesPath || __dirname, 'app.asar.unpacked', 'videokit-engine', 'resources', 'fonts');
  const devFonts = path.join(__dirname, 'videokit-engine', 'resources', 'fonts');
  const bundledDir = fs.existsSync(unpackedFonts) ? unpackedFonts : devFonts;

  const fontFileMap = [
    { fam: 'Playfair Display', files: ['PlayfairDisplay-VariableFont_wght.ttf', 'PlayfairDisplay-Italic-VariableFont_wght.ttf'] },
    { fam: 'Oswald', files: ['Oswald-VariableFont_wght.ttf'] },
    { fam: 'Fira Sans Black', files: ['FiraSans-Black.ttf', 'FiraSans-BlackItalic.ttf'] },
    { fam: 'Fira Sans', files: ['FiraSans-Bold.ttf', 'FiraSans-Black.ttf'] },
    { fam: 'Rubik', files: ['Rubik-VariableFont-wght-Regular.ttf'] },
    { fam: 'Nunito', files: ['Nunito-VariableFont-wght-Regular.ttf'] },
    { fam: 'Raleway', files: ['Raleway-VariableFont-wght-Regular.ttf'] },
    { fam: 'Montserrat', files: ['Montserrat-VariableFont-wght-Regular.ttf'] },
    { fam: 'Inter', files: ['Inter-VariableFont-wght-Regular.ttf'] },
    { fam: 'Roboto', files: ['Roboto-Bold.ttf', 'Roboto-Regular.ttf', 'Roboto-BoldItalic.ttf'] },
    { fam: 'Open Sans', files: ['OpenSans-Bold.ttf', 'OpenSans-Regular.ttf'] },
    { fam: 'Noto Sans', files: [path.join('Noto Sans', 'NotoSans-VariableFont-wght-Regular.ttf')] }
  ];

  // Load requested bundled Cyrillic font + Montserrat fallback
  const reqLow = String(requestedFamily || '').toLowerCase();
  for (const entry of fontFileMap) {
    if (entry.fam.toLowerCase() === reqLow || entry.fam === 'Montserrat' || entry.fam === 'Roboto') {
      for (const rel of entry.files) {
        const full = path.join(bundledDir, rel);
        addFontFile(full, entry.fam, /italic/i.test(rel) ? 'italic' : 'normal');
      }
    }
  }

  // Also load any downloaded Cyrillic-capable cloud TTF/OTF files
  const svc = getCloudWorkbenchService();
  for (const fp of (Array.isArray(extraFontFiles) ? extraFontFiles : [])) {
    if (!fp || !fs.existsSync(fp)) continue;
    const internal = typeof svc.readTtfInternalFamilyName === 'function' ? svc.readTtfInternalFamilyName(fp) : '';
    addFontFile(fp, internal || requestedFamily || 'CloudFont', /italic/i.test(fp) ? 'italic' : 'normal');
  }

  return payloads;
}

const SUBRENDER_CYRILLIC_CPS = Array.from('АЯаяЁёЖжІіЇїЄєҐґ').map((c) => c.charCodeAt(0));

ipcMain.handle('subrender:fetchAssetDataUrl', async (_event, payload = {}) => {
  try {
    const kind = String(payload?.kind || 'image').toLowerCase();
    const rawUrls = Array.isArray(payload?.urls) && payload.urls.length > 0
      ? payload.urls
      : (payload?.url ? [payload.url] : []);
    const urls = rawUrls.map((u) => String(u || '').trim()).filter((u) => /^https?:\/\//i.test(u));
    if (urls.length === 0) return { ok: false };

    const cacheSubDir = kind === 'font' ? 'fonts' : 'advent-assets';
    const assetsDir = path.join(CLOUD_STYLE_CACHE_DIR(), cacheSubDir);
    fs.mkdirSync(assetsDir, { recursive: true });

    const allowedExts = kind === 'font'
      ? ['.ttf', '.otf', '.woff2', '.woff']
      : ['.png', '.webp', '.jpg', '.jpeg', '.gif', '.svg'];
    const defaultExt = kind === 'font' ? '.ttf' : '.png';
    const mimeMap = {
      '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
      '.gif': 'image/gif', '.svg': 'image/svg+xml',
      '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.woff': 'font/woff'
    };

    for (const url of urls) {
      try {
        const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 18);
        const extRaw = path.extname(url.split('?')[0]).toLowerCase();
        const ext = allowedExts.includes(extRaw) ? extRaw : defaultExt;
        const prefix = kind === 'font' ? 'fnt_' : 'adv_';
        const dest = path.join(assetsDir, `${prefix}${hash}${ext}`);

        let buf = null;
        if (fs.existsSync(dest)) {
          try {
            const st = fs.statSync(dest);
            if (st.size > 32) buf = fs.readFileSync(dest);
          } catch (_) {}
        }
        if (!buf) {
          const resp = await fetch(url, {
            redirect: 'follow',
            headers: { 'User-Agent': `Velo-X/${app.getVersion()}` }
          });
          if (!resp.ok) continue;
          const ct = String(resp.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) continue;
          const arr = Buffer.from(await resp.arrayBuffer());
          if (arr.length < 32) continue;
          const headStr = arr.slice(0, 32).toString('utf8').trim().toLowerCase();
          if (headStr.startsWith('<!doctype') || headStr.startsWith('<html')) continue;
          buf = arr;
          try { fs.writeFileSync(dest, buf); } catch (_) {}
        }

        let supportsCyrillic = null;
        let internalFamily = '';
        if (kind === 'font' && (ext === '.ttf' || ext === '.otf') && fs.existsSync(dest)) {
          try {
            const svc = getCloudWorkbenchService();
            if (typeof svc.ttfSupportsCodepoints === 'function') {
              supportsCyrillic = svc.ttfSupportsCodepoints(dest, SUBRENDER_CYRILLIC_CPS);
            }
            if (typeof svc.readTtfInternalFamilyName === 'function') {
              internalFamily = svc.readTtfInternalFamilyName(dest) || '';
            }
          } catch (_) {}
        }

        const mime = mimeMap[ext] || (kind === 'font' ? 'font/ttf' : 'image/png');
        return {
          ok: true,
          url,
          dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
          supportsCyrillic,
          internalFamily
        };
      } catch (_) {}
    }
    return { ok: false };
  } catch (_) {
    return { ok: false };
  }
});

ipcMain.handle('subrender:fetchImageDataUrl', async (_event, payload = {}) => {
  try {
    const url = String(payload?.url || '').trim();
    if (!url || !/^https?:\/\//i.test(url)) return { ok: false };
    const assetsDir = path.join(CLOUD_STYLE_CACHE_DIR(), 'advent-assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 18);
    const extRaw = path.extname(url.split('?')[0]).toLowerCase();
    const ext = ['.png', '.webp', '.jpg', '.jpeg', '.gif', '.svg'].includes(extRaw) ? extRaw : '.png';
    const dest = path.join(assetsDir, `adv_${hash}${ext}`);

    let buf = null;
    if (fs.existsSync(dest)) {
      try {
        const st = fs.statSync(dest);
        if (st.size > 32) buf = fs.readFileSync(dest);
      } catch (_) {}
    }
    if (!buf) {
      const resp = await fetch(url, {
        redirect: 'follow',
        headers: { 'User-Agent': `Velo-X/${app.getVersion()}` }
      });
      if (!resp.ok) return { ok: false, status: resp.status };
      const ct = String(resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) return { ok: false };
      buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < 32) return { ok: false };
      try { fs.writeFileSync(dest, buf); } catch (_) {}
    }
    const mimeMap = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
    const mime = mimeMap[ext] || 'image/png';
    return { ok: true, dataUrl: `data:${mime};base64,${buf.toString('base64')}` };
  } catch (_) {
    return { ok: false };
  }
});

ipcMain.handle('subrender:pushFrame', async (_event, payload = {}) => {
  const rec = activeSubRenderJobs.get(payload.jobId);
  if (!rec || !rec.ffmpeg || !rec.ffmpeg.stdin || rec.ffmpeg.stdin.destroyed) {
    return { ok: false };
  }
  const buf = Buffer.from(payload.frameData);
  rec.pushedFrames += 1;
  if (typeof rec.resetHeartbeatTimeout === 'function') rec.resetHeartbeatTimeout(60000);
  if (rec.onProgress && rec.totalFrames > 0 && rec.pushedFrames % 15 === 0) {
    rec.onProgress(Math.min(1, rec.pushedFrames / rec.totalFrames));
  }
  const ok = rec.ffmpeg.stdin.write(buf);
  if (!ok) {
    await new Promise((resolve) => rec.ffmpeg.stdin.once('drain', resolve));
  }
  return { ok: true };
});

ipcMain.handle('subrender:finishJob', async (_event, payload = {}) => {
  const rec = activeSubRenderJobs.get(payload.jobId);
  if (!rec) return { ok: false };
  rec.engineUsed = String(payload.engine || '');
  rec.diagText = String(payload.diag || '');
  if (rec.singleFrameOnly && payload.singleFrameDataUrl) {
    rec.singleFrameDataUrl = String(payload.singleFrameDataUrl);
    if (typeof rec.succeedSingleFrame === 'function') rec.succeedSingleFrame();
    return { ok: true };
  }
  try {
    if (rec.ffmpeg && rec.ffmpeg.stdin && !rec.ffmpeg.stdin.destroyed) {
      rec.ffmpeg.stdin.end();
    }
  } catch (_) {}
  return { ok: true };
});

ipcMain.handle('subrender:failJob', async (_event, payload = {}) => {
  const rec = activeSubRenderJobs.get(payload.jobId);
  if (!rec) return { ok: false };
  rec.fail(new Error(payload.error || 'Chromium 字幕渲染失败'));
  return { ok: true };
});

function renderCloudSubtitleOverlayWithElectron({
  width = 1080,
  height = 1920,
  fps = 30,
  duration = 8,
  segments = [],
  subtitle = {},
  rawCloudItem = null,
  slotType = 'subtitle',
  localFontFiles = [],
  engineScripts = null,
  baseUrl = '',
  singleFrameOnly = false,
  sampleTimeSec = -1,
  subtitleAdj = null,
  tempDir,
  onProgress
}) {
  return new Promise((resolve, reject) => {
    const jobId = `subr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const outMovPath = tempDir ? path.join(tempDir, `${jobId}_sub_overlay.mov`) : '';
    const ffmpegBin = resolveLocalFfmpegBinForSubRender();
    const { spawn } = require('child_process');

    let ffmpeg = null;
    let ffErr = '';
    const renderFps = singleFrameOnly ? fps : Math.min(Number(fps) || 30, 15);
    if (!singleFrameOnly) {
      // 直接 -c:v copy 零重编码封装透明 PNG 序列，彻底消除 Windows 字幕渲染超时
      const ffArgs = [
        '-y',
        '-hide_banner',
        '-loglevel', 'error',
        '-f', 'image2pipe',
        '-vcodec', 'png',
        '-framerate', String(renderFps),
        '-i', 'pipe:0',
        '-c:v', 'copy',
        outMovPath
      ];
      ffmpeg = spawn(ffmpegBin, ffArgs, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
      ffmpeg.stderr?.on('data', (d) => { ffErr += d.toString(); });
    }

    let win = null;
    let settled = false;
    const cleanup = () => {
      activeSubRenderJobs.delete(jobId);
      clearTimeout(timeoutTimer);
      try { if (win && !win.isDestroyed()) win.destroy(); } catch (_) {}
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { if (ffmpeg) { if (process.platform === 'win32') ffmpeg.kill(); else ffmpeg.kill('SIGKILL'); } } catch (_) {}
      cleanup();
      reject(err);
    };
    const writeDiagLog = (statusTag) => {
      try {
        const logPath = path.join(app.getPath('userData'), 'subrender-last.log');
        const lines = [
          `[${new Date().toISOString()}] status=${statusTag} engine=${rec.engineUsed || 'unknown'} frames=${rec.pushedFrames}/${rec.totalFrames}`,
          `diag: ${rec.diagText || '(none)'}`,
          ...(rec.consoleLogs && rec.consoleLogs.length ? ['console:', ...rec.consoleLogs.slice(-20)] : [])
        ];
        fs.writeFileSync(logPath, lines.join('\n') + '\n', 'utf8');
      } catch (_) {}
    };
    const succeed = () => {
      if (settled) return;
      settled = true;
      writeDiagLog('ok');
      cleanup();
      resolve({
        ok: true,
        overlayMovPath: outMovPath,
        engineUsed: rec.engineUsed || '',
        diagText: rec.diagText || '',
        consoleLogs: rec.consoleLogs || []
      });
    };

    let timeoutTimer = null;
    const resetHeartbeatTimeout = (ms = 60000) => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      timeoutTimer = setTimeout(() => fail(new Error(`Chromium 字幕渲染超时 (已推进 ${rec.pushedFrames}/${rec.totalFrames} 帧)`)), ms);
    };

    const succeedSingleFrame = () => {
      if (settled) return;
      settled = true;
      writeDiagLog('single-frame-ok');
      cleanup();
      resolve({
        ok: true,
        singleFrameDataUrl: rec.singleFrameDataUrl || '',
        engineUsed: rec.engineUsed || '',
        diagText: rec.diagText || '',
        consoleLogs: rec.consoleLogs || []
      });
    };

    const rec = {
      ffmpeg,
      singleFrameOnly: Boolean(singleFrameOnly),
      singleFrameDataUrl: '',
      succeedSingleFrame,
      outPath: outMovPath,
      totalFrames: singleFrameOnly ? 1 : Math.max(1, Math.ceil(duration * renderFps)),
      pushedFrames: 0,
      resetHeartbeatTimeout,
      engineUsed: '',
      diagText: '',
      consoleLogs: [],
      onProgress,
      fail
    };
    activeSubRenderJobs.set(jobId, rec);
    resetHeartbeatTimeout(120000);

    if (ffmpeg) {
      ffmpeg.on('error', (err) => fail(err));
      ffmpeg.on('close', (code) => {
        if (code === 0 && fs.existsSync(outMovPath) && fs.statSync(outMovPath).size > 256) {
          succeed();
        } else {
          fail(new Error(`FFmpeg 合成透明字幕层失败 (code=${code}): ${ffErr.slice(-240)}`));
        }
      });
    }

    try {
      win = new BrowserWindow({
        show: false,
        width,
        height,
        frame: false,
        skipTaskbar: true,
        webPreferences: {
          preload: path.join(__dirname, 'sub-render-preload.js'),
          contextIsolation: true,
          nodeIntegration: false,
          backgroundThrottling: false
        }
      });
      rec.win = win;
      win.webContents.on('console-message', (_e, level, message, line) => {
        if (rec.consoleLogs.length < 40) {
          rec.consoleLogs.push(`[L${level}@${line}] ${String(message || '').slice(0, 260)}`);
        }
      });
      win.on('closed', () => {
        if (!settled) fail(new Error('隐藏渲染窗口意外关闭'));
      });
      win.loadFile(path.join(__dirname, 'renderer', 'cloud-subtitle-renderer.html'));
      win.webContents.once('did-finish-load', () => {
        const fonts = collectFontPayloadsForChromium(subtitle?.font_family || 'Montserrat', localFontFiles);
        win.webContents.send('subrender:startJob', {
          jobId,
          width,
          height,
          fps: renderFps,
          duration,
          segments,
          subtitle,
          rawCloudItem,
          slotType,
          fonts,
          engineScripts,
          baseUrl,
          singleFrameOnly: Boolean(singleFrameOnly),
          sampleTimeSec: Number(sampleTimeSec),
          subtitleAdj: subtitleAdj || null
        });
      });
    } catch (err) {
      fail(err);
    }
  });
}

async function writeBackPressResultToTable(job, localVideoPath) {
  const meta = job?.pressTableMeta || {};
  const mode = String(meta.sourceMode || '');
  if (!mode || !localVideoPath || !fs.existsSync(localVideoPath)) return { ok: false, skipped: true };

  let linkUrl = '';
  const targetFolderUrl = String(meta.targetFolderUrl || '').trim();
  // 1) 服务账号直传 Google Drive
  if (targetFolderUrl && extractDriveFolderId(targetFolderUrl) && loadServiceAccountCreds()) {
    try {
      const up = await uploadLocalFileToGoogleDrive({
        localFilePath: localVideoPath,
        targetFolderUrl,
        dateStr: new Date().toISOString().slice(0, 10),
        requester: '',
        classifyByDateRequester: false
      });
      if (up && up.ok && up.webViewLink) linkUrl = up.webViewLink;
    } catch (_) {}
  }
  // 2) Mac Google Drive 同步盘自动读取单文件直链
  if (!linkUrl) {
    try {
      const macUrl = await resolveMacGoogleDriveFileLink(localVideoPath, 16000);
      if (macUrl) linkUrl = macUrl;
    } catch (_) {}
  }
  // 3) 兜底纯文件夹链接
  if (!linkUrl && targetFolderUrl && /^https?:\/\//i.test(targetFolderUrl)) {
    linkUrl = targetFolderUrl.split(/\s+/)[0];
  }

  const displayVal = linkUrl || path.basename(localVideoPath);
  const rowNumber = Number(meta.rowNumber || 0);
  if (rowNumber < 2) return { ok: false, skipped: true };

  if (mode === 'excel' && meta.excelFilePath && fs.existsSync(meta.excelFilePath)) {
    const XLSX = loadXlsxModule();
    if (!XLSX) return { ok: false };
    return await withExcelFileLock(async () => {
      const wb = XLSX.readFile(meta.excelFilePath);
      const sheetName = (meta.sheetTabName && wb.SheetNames.includes(meta.sheetTabName)) ? meta.sheetTabName : wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      if (rows.length >= rowNumber) {
        const headers = rows[0].map((h) => String(h || '').trim().toLowerCase());
        const findC = (ks) => headers.findIndex((h) => ks.some((k) => h.includes(k)));
        const idxStatus = findC(['状态', 'status']);
        const idxRemark = findC(['备注', '成品', '链接', 'result', 'note', 'output']);
        const rIdx = rowNumber - 1;
        if (idxStatus >= 0) writeCellInPlace(XLSX, ws, rIdx, idxStatus, '已完成', '');
        const linkCol = idxRemark >= 0 ? idxRemark : (headers.length);
        writeCellInPlace(XLSX, ws, rIdx, linkCol, displayVal, linkUrl);
        const tmp = `${meta.excelFilePath}.velox.tmp.xlsx`;
        XLSX.writeFile(wb, tmp);
        fs.renameSync(tmp, meta.excelFilePath);
        return { ok: true, uploadedDriveLink: linkUrl };
      }
      return { ok: false };
    });
  }

  if (mode === 'gsheet_sa' && meta.cloudSheetUrl && loadServiceAccountCreds()) {
    const sheetId = extractSpreadsheetId(meta.cloudSheetUrl);
    if (!sheetId) return { ok: false };
    const token = await getGoogleServiceAccountToken();
    let tabName = String(meta.sheetTabName || '').trim();
    if (!tabName) {
      const mResp = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const mj = await mResp.json().catch(() => ({}));
      tabName = mj?.sheets?.[0]?.properties?.title || 'Sheet1';
    }
    const safeTab = `'${tabName.replace(/'/g, "''")}'`;
    const hResp = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(`${safeTab}!A1:Z1`)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const hj = await hResp.json().catch(() => ({}));
    const headers = (hj?.values?.[0] || []).map((h) => String(h || '').trim().toLowerCase());
    const findC = (ks) => headers.findIndex((h) => ks.some((k) => h.includes(k)));
    const idxStatus = findC(['状态', 'status']);
    const idxRemark = findC(['备注', '成品', '链接', 'result', 'note', 'output']);
    const updates = [];
    if (idxStatus >= 0) updates.push({ range: `${safeTab}!${colIndexToA1(idxStatus)}${rowNumber}`, values: [['已完成']] });
    if (idxRemark >= 0) {
      const cellVal = linkUrl
        ? `=HYPERLINK("${linkUrl.replace(/"/g, '""')}","${path.basename(localVideoPath).replace(/"/g, '""')}")`
        : displayVal;
      updates.push({ range: `${safeTab}!${colIndexToA1(idxRemark)}${rowNumber}`, values: [[cellVal]] });
    }
    if (updates.length > 0) {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: updates })
      });
    }
    return { ok: true, uploadedDriveLink: linkUrl };
  }
  return { ok: false, skipped: true };
}

function processStudioQueue() {
  const maxC = getEffectiveStudioMaxConcurrency();
  let startedAny = false;
  while (studioActiveWorkers < maxC) {
    const nextJob = studioQueue.find((j) => j.status === 'queued');
    if (!nextJob) break;
    nextJob.status = 'running';
    nextJob.progress = 5;
    studioActiveWorkers += 1;
    startedAny = true;
    runStudioJobWorker(nextJob);
  }
  broadcastStudioQueue();
  return startedAny;
}

async function runStudioJobWorker(nextJob) {
  const tmpDir = path.join(app.getPath('temp'), 'velox-studio-jobs');
  fs.mkdirSync(tmpDir, { recursive: true });
  const taskJsonPath = path.join(tmpDir, `${nextJob.id}.json`);
  let tempCanvasSubMov = '';
  let reservedOutKey = '';

  try {
    const task = JSON.parse(JSON.stringify(nextJob.taskData || {}));
    const searchRoots = nextJob.searchRoots || [];
    if (task.videoPath && !task.contentVideoPath && !task.bgPath) {
      task.contentVideoPath = task.videoPath;
      delete task.videoPath;
    }
    if (task.bgPath) task.bgPath = resolveStudioMediaPath(task.bgPath, searchRoots);
    if (task.contentVideoPath) task.contentVideoPath = resolveStudioMediaPath(task.contentVideoPath, searchRoots);
    if (Array.isArray(task.bgClipPool)) {
      task.bgClipPool = task.bgClipPool
        .map((item) => {
          if (typeof item === 'string') return resolveStudioMediaPath(item, searchRoots);
          if (item && typeof item === 'object' && item.path) {
            return { ...item, path: resolveStudioMediaPath(item.path, searchRoots) };
          }
          return null;
        })
        .filter((item) => (typeof item === 'string' ? Boolean(item) : Boolean(item && item.path)));
    }
    if (task.audioPath) task.audioPath = resolveStudioMediaPath(task.audioPath, searchRoots);
    if (task.srtPath) task.srtPath = resolveStudioMediaPath(task.srtPath, searchRoots);
    if (task.bgmPath === '__AUTO_BGM__' && nextJob.bgmDir) {
      task.bgmPath = pickAntiDupBgm(nextJob.bgmDir);
    } else if (task.bgmPath) {
      task.bgmPath = resolveStudioMediaPath(task.bgmPath, searchRoots);
    }
    if (Array.isArray(task.overlays)) {
      task.overlays = task.overlays
        .filter((ov) => ov && !ov.disabled)
        .map((ov) => {
          if ((ov.type === 'image' || ov.type === 'video') && (ov.content || ov._mediaCheckedResolved || ov._mediaCheckedPath)) {
            let resolved = ov.content ? resolveStudioMediaPath(ov.content, searchRoots) : '';
            if (!resolved || !fs.existsSync(resolved)) {
              const fb1 = ov._mediaCheckedResolved ? resolveStudioMediaPath(ov._mediaCheckedResolved, searchRoots) : '';
              const fb2 = ov._mediaCheckedPath ? resolveStudioMediaPath(ov._mediaCheckedPath, searchRoots) : '';
              if (fb1 && fs.existsSync(fb1)) resolved = fb1;
              else if (fb2 && fs.existsSync(fb2)) resolved = fb2;
            }
            return { ...ov, content: resolved || ov.content };
          }
          return ov;
        });
    }

    let outDir = nextJob.outputDir || path.join(app.getPath('downloads'), 'VeloX-Studio-Out');
    if (nextJob.dateSubfolder) {
      const nowD = new Date();
      const ymd = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}-${String(nowD.getDate()).padStart(2, '0')}`;
      outDir = path.join(outDir, ymd);
    }
    fs.mkdirSync(outDir, { recursive: true });
    const safeName = String(task.id || nextJob.id)
      .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[.\s_]+|[.\s_]+$/g, '')
      .slice(0, 80) || nextJob.id;
    let outputPath = task.output && path.isAbsolute(task.output)
      ? task.output
      : path.join(outDir, `${safeName}.mp4`);
    // 并发防重名覆盖：同时检查磁盘与正在压制中的预留路径
    if (nextJob.antiOverwrite && (fs.existsSync(outputPath) || reservedStudioOutputPaths.has(outputPath))) {
      let ver = 2;
      while ((fs.existsSync(path.join(outDir, `${safeName}_v${ver}.mp4`)) || reservedStudioOutputPaths.has(path.join(outDir, `${safeName}_v${ver}.mp4`))) && ver < 999) {
        ver++;
      }
      outputPath = path.join(outDir, `${safeName}_v${ver}.mp4`);
    }
    reservedOutKey = outputPath;
    reservedStudioOutputPaths.add(reservedOutKey);
    task.output = outputPath;
    nextJob.outputPath = outputPath;

    // 🎨 Route A: 优先用 Electron 隐藏 Chromium 透明 Canvas + 网站原生引擎 1:1 渲染动态字幕
    // 压制前统一清洗字幕时间轴（自动修复任何重叠或回跳时间，彻底消除 SEGMENT_OVERLAP 报错）
    if (Array.isArray(task.segments) && task.segments.length > 0) {
      const cleanedTaskSegs = [];
      for (const s of task.segments) {
        if (!s || !String(s.text || '').trim()) continue;
        let st = Number(s.start);
        let en = Number(s.end);
        if (!Number.isFinite(st) || st < 0) st = cleanedTaskSegs.length > 0 ? cleanedTaskSegs[cleanedTaskSegs.length - 1].end + 0.02 : 0;
        if (!Number.isFinite(en) || en <= st) en = st + 0.6;
        let words = Array.isArray(s.words) ? s.words.map((w) => ({ ...w })) : undefined;
        if (cleanedTaskSegs.length > 0) {
          const prev = cleanedTaskSegs[cleanedTaskSegs.length - 1];
          if (st < prev.end - 0.001) {
            const ov = prev.end - st;
            const d = Math.max(0.35, Math.min(6.0, en - st));
            if (ov <= 1.5 && (st - prev.start) >= 0.25) {
              prev.end = Number(st.toFixed(3));
            } else {
              const sh = (prev.end + 0.02) - st;
              st = prev.end + 0.02;
              en = Math.max(st + 0.25, en > st ? en : st + d);
              if (Array.isArray(words)) {
                words = words.map((w) => {
                  const ws = Number.isFinite(Number(w.start)) ? Number(w.start) + sh : st;
                  const we = Number.isFinite(Number(w.end)) ? Number(w.end) + sh : ws + 0.1;
                  return { ...w, start: Number(Math.max(st, Math.min(en, ws)).toFixed(3)), end: Number(Math.max(st, Math.min(en, Math.max(ws + 0.04, we))).toFixed(3)) };
                });
              }
            }
          }
        }
        cleanedTaskSegs.push({ ...s, start: Number(st.toFixed(3)), end: Number(Math.max(st + 0.15, en).toFixed(3)), text: String(s.text).trim(), ...(words ? { words } : {}) });
      }
      task.segments = cleanedTaskSegs;
    }

        if (task.show_subtitle !== false && ((Array.isArray(task.segments) && task.segments.length > 0) || (task.srtPath && fs.existsSync(task.srtPath)))) {
      try {
        const svc = getCloudWorkbenchService();
        const segsForCanvas = (Array.isArray(task.segments) && task.segments.length > 0)
          ? task.segments
          : (typeof svc.parseSrtFileToSegments === 'function' ? svc.parseSrtFileToSegments(task.srtPath) : []);
        if (segsForCanvas.length > 0) {
          let estDur = Number(task.duration) || 0;
          if (estDur <= 0 && task.audioPath && fs.existsSync(task.audioPath)) {
            estDur = typeof svc.probeMediaDurationSec === 'function' ? svc.probeMediaDurationSec(task.audioPath) : 0;
          }
          if (estDur <= 0) {
            estDur = segsForCanvas.reduce((m, s) => Math.max(m, Number(s.end) || 0), 0) || 8;
          }
          const cMeta = nextJob.cloudRenderMeta || {};
          let engineScripts = null;
          if (cMeta.rawCloudItem && typeof svc.ensureCloudEngineScripts === 'function') {
            try {
              engineScripts = await svc.ensureCloudEngineScripts(cMeta.baseUrl || svc.DEFAULT_CLOUD_BASE, CLOUD_STYLE_CACHE_DIR());
            } catch (_) {}
          }
          const renderRes = await renderCloudSubtitleOverlayWithElectron({
            width: Number(task.width) || 1080,
            height: Number(task.height) || 1920,
            fps: Number(task.fps) || 30,
            duration: estDur,
            segments: segsForCanvas,
            subtitle: task.subtitle || {},
            rawCloudItem: cMeta.rawCloudItem || null,
            slotType: cMeta.slotType || 'subtitle',
            localFontFiles: cMeta.localFontFiles || [],
            engineScripts,
            baseUrl: cMeta.baseUrl || svc.DEFAULT_CLOUD_BASE,
            subtitleAdj: cMeta.subtitleAdj || null,
            tempDir: tmpDir,
            onProgress: (ratio) => {
              nextJob.progress = Math.max(nextJob.progress || 5, Math.min(48, Math.round(6 + ratio * 40)));
              broadcastStudioQueue();
            }
          });
          if (renderRes && renderRes.ok && renderRes.overlayMovPath && fs.existsSync(renderRes.overlayMovPath)) {
            tempCanvasSubMov = renderRes.overlayMovPath;
            nextJob.renderEngine = renderRes.engineUsed || 'canvas';
            nextJob.renderDiag = renderRes.diagText || '';
            broadcastStudioQueue();
            if (!Array.isArray(task.overlays)) task.overlays = [];
            const firstTextcardIdx = task.overlays.findIndex((o) => String(o?.type || '').toLowerCase() === 'textcard');
            const canvasOverlayObj = {
              id: 'velox_chromium_canvas_sub',
              type: 'video',
              content: tempCanvasSubMov,
              no_loop: true,
              x: 0,
              y: 0,
              w: Number(task.width) || 1080,
              h: Number(task.height) || 1920,
              scale: 1,
              opacity: 255,
              start: 0,
              end: 9999,
              blend_mode: 'source-over'
            };
            if (firstTextcardIdx >= 0) task.overlays.splice(firstTextcardIdx, 0, canvasOverlayObj);
            else task.overlays.push(canvasOverlayObj);

            task.show_subtitle = false;
            if (!task.duration && !task.audioPath) task.duration = Number(estDur.toFixed(3));
          }
        }
      } catch (canvasErr) {
        nextJob.renderEngine = 'ass-fallback';
        nextJob.renderDiag = String(canvasErr?.message || canvasErr).slice(0, 260);
        try {
          fs.writeFileSync(path.join(app.getPath('userData'), 'subrender-last.log'), `[${new Date().toISOString()}] ASS-FALLBACK: ${nextJob.renderDiag}\n`, 'utf8');
        } catch (_) {}
        broadcastStudioQueue();
        console.warn('[Velo X] Route-A Chromium subtitle render fallback to ASS:', canvasErr?.message || canvasErr);
      }
    }

    fs.writeFileSync(taskJsonPath, JSON.stringify(task, null, 2), 'utf8');

    const cliPath = STUDIO_CLI_PATH();
    if (!fs.existsSync(cliPath)) {
      throw new Error(`未找到内置渲染内核：${cliPath}`);
    }

    const { spawn } = require('child_process');
    await new Promise((resolve, reject) => {
      const env = {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        VELOX_CLOUD_FONTS_DIR: path.join(app.getPath('userData'), 'cloud-style-cache', 'fonts')
      };
      const proc = spawn(process.execPath, [cliPath, 'reels', '--task', taskJsonPath, '--output', outputPath, '--overwrite'], {
        env,
        windowsHide: true
      });
      let outBuf = '';
      let errBuf = '';
      proc.stdout.on('data', (d) => {
        const s = d.toString();
        outBuf += s;
        const pm = s.match(/(\d+(?:\.\d+)?)%/);
        if (pm) {
          const cliPct = Math.round(parseFloat(pm[1]));
          nextJob.progress = Math.min(95, Math.max(nextJob.progress || 10, tempCanvasSubMov ? Math.round(48 + cliPct * 0.47) : cliPct));
          broadcastStudioQueue();
        }
      });
      proc.stderr.on('data', (d) => { errBuf += d.toString(); });
      proc.on('error', (err) => reject(err));
      proc.on('close', (code) => {
        if (code === 0 && fs.existsSync(outputPath)) {
          resolve({ outBuf, errBuf });
        } else {
          reject(new Error((errBuf || outBuf || `退出码 ${code}`).slice(-400)));
        }
      });
    });

    if (nextJob.autoLoudnessCheck) {
      nextJob.progress = 96;
      broadcastStudioQueue();
      nextJob.metrics = await runFfmpegLoudnessAndFadeCheck(outputPath, true);
    }

    // 压制成品自动回填云端表格/Excel 原生超链接（如果是从压制表格导入的任务）
    if (nextJob.pressTableMeta && outputPath && fs.existsSync(outputPath)) {
      try {
        const wbRes = await writeBackPressResultToTable(nextJob, outputPath);
        if (wbRes && wbRes.uploadedDriveLink) {
          nextJob.uploadedDriveLink = wbRes.uploadedDriveLink;
        }
      } catch (_) {}
    }

    nextJob.status = 'done';
    nextJob.progress = 100;
    nextJob.finishedAt = new Date().toISOString();
  } catch (err) {
    nextJob.status = 'error';
    nextJob.error = err.message || String(err);
    nextJob.finishedAt = new Date().toISOString();
  } finally {
    if (reservedOutKey) reservedStudioOutputPaths.delete(reservedOutKey);
    try { if (fs.existsSync(taskJsonPath)) fs.unlinkSync(taskJsonPath); } catch (_) {}
    try { if (tempCanvasSubMov && fs.existsSync(tempCanvasSubMov)) fs.unlinkSync(tempCanvasSubMov); } catch (_) {}
    studioActiveWorkers = Math.max(0, studioActiveWorkers - 1);
    broadcastStudioQueue();
    setTimeout(() => processStudioQueue(), 250);
  }
}

ipcMain.handle('studio:loadPresets', async () => {
  try {
    const fp = STUDIO_PRESET_FILE();
    if (!fs.existsSync(fp)) return { ok: true, presets: [] };
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return { ok: true, presets: Array.isArray(parsed) ? parsed : [] };
  } catch (e) {
    return { ok: false, error: e.message, presets: [] };
  }
});

ipcMain.handle('studio:savePresets', async (_event, presets) => {
  try {
    const fp = STUDIO_PRESET_FILE();
    fs.writeFileSync(fp, JSON.stringify(Array.isArray(presets) ? presets : [], null, 2), 'utf8');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('studio:selectJsonFile', async () => {
  const res = await dialog.showOpenDialog({
    title: '选择 VideoKit 工程或预设 JSON 文件',
    properties: ['openFile'],
    filters: [{ name: 'JSON 文件', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
  const filePath = res.filePaths[0];
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(raw);
    return { ok: true, filePath, data };
  } catch (e) {
    return { ok: false, error: `JSON 解析失败: ${e.message}` };
  }
});

ipcMain.handle('studio:exportPresetFile', async (_event, payload = {}) => {
  const preset = payload.preset;
  if (!preset) return { ok: false, error: '无预设数据' };
  const safeName = (preset.name || 'velox-preset').replace(/[^\w\u4e00-\u9fa5.-]+/g, '_');
  const res = await dialog.showSaveDialog({
    title: '导出 Velo X 预设文件',
    defaultPath: `${safeName}.json`,
    filters: [{ name: 'JSON 文件', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(res.filePath, JSON.stringify({ format: 'velox-studio-preset', version: 1, preset }, null, 2), 'utf8');
    return { ok: true, filePath: res.filePath };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('studio:resolveMedia', async (_event, payload = {}) => {
  const resolved = resolveStudioMediaPath(payload.rawPath || '', payload.searchRoots || []);
  return { ok: true, resolved, exists: Boolean(resolved && fs.existsSync(resolved)) };
});

ipcMain.handle('studio:previewFrame', async (_event, payload = {}) => {
  try {
    const bgPath = resolveStudioMediaPath(payload.bgPath || '', payload.searchRoots || []);
    if (!bgPath || !fs.existsSync(bgPath)) {
      return { ok: false, error: '未找到可用的背景图或背景视频，请先选择或映射素材路径' };
    }
    const tmpPng = path.join(app.getPath('temp'), `velox_preview_${Date.now()}.png`);
    const { spawn } = require('child_process');
    await new Promise((resolve, reject) => {
      const proc = spawn(resolveLocalFfmpegBinForSubRender(), [
        '-y', '-hide_banner', '-ss', '00:00:00.5', '-i', bgPath,
        '-vframes', '1', '-vf', 'scale=360:-1', tmpPng
      ], { windowsHide: true });
      proc.on('error', reject);
      proc.on('close', (code) => {
        if (code === 0 && fs.existsSync(tmpPng)) resolve();
        else {
          // 静态图可能不支持 -ss 0.5，回退直接转帧
          const p2 = spawn(resolveLocalFfmpegBinForSubRender(), ['-y', '-hide_banner', '-i', bgPath, '-vframes', '1', '-vf', 'scale=360:-1', tmpPng], { windowsHide: true });
          p2.on('error', reject);
          p2.on('close', (c2) => (c2 === 0 && fs.existsSync(tmpPng)) ? resolve() : reject(new Error('抽帧失败')));
        }
      });
    });
    const b64 = fs.readFileSync(tmpPng).toString('base64');
    try { fs.unlinkSync(tmpPng); } catch (_) {}
    return { ok: true, dataUrl: `data:image/png;base64,${b64}` };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('studio:enqueueJob', async (_event, payload = {}) => {
  const job = {
    id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: payload.title || payload.taskData?.id || '未命名压制任务',
    presetName: payload.presetName || '',
    accountId: payload.accountId || '',
    accountName: payload.accountName || '',
    taskData: payload.taskData || {},
    outputDir: payload.outputDir || '',
    bgmDir: payload.bgmDir || '',
    searchRoots: payload.searchRoots || [],
    autoLoudnessCheck: Boolean(payload.autoLoudnessCheck),
    status: 'queued',
    progress: 0,
    outputPath: '',
    error: '',
    createdAt: new Date().toISOString()
  };
  studioQueue.push(job);
  broadcastStudioQueue();
  processStudioQueue();
  return { ok: true, jobId: job.id };
});

ipcMain.handle('studio:getQueue', async () => {
  ensureStudioQueueLoaded();
  return {
    ok: true,
    running: studioActiveWorkers > 0,
    activeWorkers: studioActiveWorkers,
    maxConcurrency: getEffectiveStudioMaxConcurrency(),
    interruptedCount: studioQueue.filter((j) => j.status === 'interrupted').length,
    queue: studioQueue
  };
});

ipcMain.handle('studio:clearQueue', async () => {
  studioQueue = studioQueue.filter((j) => j.status === 'running' || j.status === 'queued');
  broadcastStudioQueue();
  return { ok: true };
});

ipcMain.handle('studio:getSettings', async () => ({
  ok: true,
  settings: loadStudioRuntimeSettings()
}));

ipcMain.handle('studio:saveSettings', async (_event, payload = {}) => {
  const saved = saveStudioRuntimeSettings(payload || {});
  studioMaxConcurrency = saved.maxConcurrency;
  broadcastStudioQueue();
  processStudioQueue();
  return { ok: true, settings: saved };
});

ipcMain.handle('studio:setConcurrency', async (_event, payload = {}) => {
  const n = Math.max(1, Math.min(4, parseInt(payload?.maxConcurrency ?? payload, 10) || 1));
  const saved = saveStudioRuntimeSettings({ maxConcurrency: n });
  studioMaxConcurrency = saved.maxConcurrency;
  broadcastStudioQueue();
  processStudioQueue();
  return { ok: true, maxConcurrency: saved.maxConcurrency };
});

ipcMain.handle('studio:retryJob', async (_event, payload = {}) => {
  ensureStudioQueueLoaded();
  const jobId = String(payload?.jobId || payload || '').trim();
  const job = studioQueue.find((j) => j.id === jobId);
  if (!job) return { ok: false, error: '未找到该压制任务' };
  if (job.status === 'running') return { ok: false, error: '任务正在压制中' };
  job.status = 'queued';
  job.progress = 0;
  job.error = '';
  job.finishedAt = null;
  broadcastStudioQueue();
  processStudioQueue();
  return { ok: true, jobId: job.id };
});

ipcMain.handle('studio:resumeInterrupted', async () => {
  ensureStudioQueueLoaded();
  let resumed = 0;
  for (const j of studioQueue) {
    if (j.status === 'interrupted') {
      j.status = 'queued';
      j.progress = 0;
      j.error = '';
      resumed += 1;
    }
  }
  if (resumed > 0) {
    broadcastStudioQueue();
    processStudioQueue();
  }
  return { ok: true, resumed };
});

ipcMain.handle('studio:getBgmLedger', async () => ({ ok: true, ledger: readBgmLedger() }));
ipcMain.handle('studio:clearBgmLedger', async () => { writeBgmLedger([]); return { ok: true }; });
ipcMain.handle('studio:openFolder', async (_event, payload) => {
  try {
    const dirPath = String(payload?.dirPath || '').trim();
    if (!dirPath || !fs.existsSync(dirPath)) return { ok: false, error: '目录不存在' };
    await shell.openPath(dirPath);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

function getCloudWorkbenchService() {
  const unpacked = path.join(process.resourcesPath || __dirname, 'app.asar.unpacked', 'videokit-engine', 'src', 'cloud-workbench-service.js');
  if (fs.existsSync(unpacked)) return require(unpacked);
  return require(path.join(__dirname, 'videokit-engine', 'src', 'cloud-workbench-service.js'));
}

const CLOUD_WORKBENCH_STATE_FILE = () => path.join(app.getPath('userData'), 'velox-smart-workbench.json');
const CLOUD_STYLE_CACHE_DIR = () => path.join(app.getPath('userData'), 'cloud-style-cache');

ipcMain.handle('cloud:fetchCatalog', async (_event, payload = {}) => {
  try {
    const svc = getCloudWorkbenchService();
    const data = await svc.fetchCloudCatalog(payload.baseUrl, CLOUD_STYLE_CACHE_DIR(), Boolean(payload.forceRefresh));
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('cloud:resolveItem', async (_event, payload = {}) => {
  try {
    const svc = getCloudWorkbenchService();
    const res = await svc.resolveCloudItem(payload.baseUrl, payload.code, CLOUD_STYLE_CACHE_DIR());
    return {
      ok: true,
      code: res.code,
      slotType: res.slotType,
      name: res.item?.name || res.item?.title || res.code,
      category: res.item?.category || '',
      hasWebm: Boolean(res.localWebmPath),
      fontCount: res.localFontFiles.length
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('cloud:resolvePlan', async (_event, payload = {}) => {
  try {
    const svc = getCloudWorkbenchService();
    const res = await svc.resolveCloudPlan(payload.baseUrl, payload.code);
    return { ok: true, ...res };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('cloud:loadWorkbenchState', async () => {
  try {
    const fp = CLOUD_WORKBENCH_STATE_FILE();
    if (!fs.existsSync(fp)) return { ok: true, state: null };
    return { ok: true, state: JSON.parse(fs.readFileSync(fp, 'utf8')) };
  } catch (err) {
    return { ok: false, error: err.message, state: null };
  }
});

ipcMain.handle('cloud:saveWorkbenchState', async (_event, state) => {
  try {
    fs.writeFileSync(CLOUD_WORKBENCH_STATE_FILE(), JSON.stringify(state || {}, null, 2), 'utf8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('cloud:scanDateFolders', async (_event, payload = {}) => {
  try {
    const svc = getCloudWorkbenchService();
    return svc.scanDateFolders(String(payload.rootDir || '').trim());
  } catch (err) {
    return { ok: false, error: err.message, folders: [] };
  }
});

ipcMain.handle('cloud:previewTextSubtitles', async (_event, payload = {}) => {
  try {
    const svc = getCloudWorkbenchService();
    const res = svc.generateSegmentsFromPlainText(payload.scriptText || '', payload.mediaPath || '', {
      maxChars: payload.maxChars,
      secPerLine: payload.secPerLine
    });
    return { ok: true, ...res };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('cloud:pickWatermarkImage', async () => {
  const res = await dialog.showOpenDialog({
    title: '选择透明 PNG 图片水印 / Logo',
    properties: ['openFile'],
    filters: [{ name: '图片文件', extensions: ['png', 'webp', 'jpg', 'jpeg'] }]
  });
  if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
  return { ok: true, filePath: res.filePaths[0] };
});

ipcMain.handle('cloud:pickAnyFile', async (_event, payload = {}) => {
  const kind = String(payload.kind || 'media');
  const filtersMap = {
    video: [{ name: '视频/图片素材', extensions: ['mp4', 'mov', 'mkv', 'm4v', 'webm', 'jpg', 'jpeg', 'png', 'webp'] }],
    audio: [{ name: '音频文件', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] }],
    text: [{ name: '文案/字幕文件', extensions: ['txt', 'srt', 'md'] }]
  };
  const res = await dialog.showOpenDialog({
    title: payload.title || '选择本地素材文件',
    properties: ['openFile'],
    filters: filtersMap[kind] || [{ name: '所有文件', extensions: ['*'] }]
  });
  if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
  const filePath = res.filePaths[0];
  let textContent = '';
  if (kind === 'text' && /\.(txt|md)$/i.test(filePath)) {
    try { textContent = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').trim(); } catch (_) {}
  }
  return { ok: true, filePath, textContent };
});

function getCloudMediaCacheDir() {
  const dir = path.join(app.getPath('userData'), 'cloud-media-cache');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function guessExtFromMimeAndUrl(contentType = '', contentDisp = '', rawUrl = '', fallbackKind = 'video') {
  const dispMatch = String(contentDisp || '').match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)/i);
  if (dispMatch && dispMatch[1]) {
    const ext = path.extname(decodeURIComponent(dispMatch[1].replace(/"/g, '').trim())).toLowerCase();
    if (ext && ext.length <= 6) return ext;
  }
  const ct = String(contentType || '').split(';')[0].trim().toLowerCase();
  const mimeMap = {
    'video/mp4': '.mp4',
    'video/quicktime': '.mov',
    'video/webm': '.webm',
    'video/x-matroska': '.mkv',
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'audio/mpeg': '.mp3',
    'audio/mp3': '.mp3',
    'audio/wav': '.wav',
    'audio/x-wav': '.wav',
    'audio/mp4': '.m4a',
    'audio/aac': '.aac',
    'audio/ogg': '.ogg',
    'text/plain': '.txt',
    'application/x-subrip': '.srt'
  };
  if (mimeMap[ct]) return mimeMap[ct];
  try {
    const urlExt = path.extname(new URL(rawUrl).pathname).toLowerCase();
    if (urlExt && urlExt.length <= 6 && /^\.[a-z0-9]+$/i.test(urlExt)) return urlExt;
  } catch (_) {}
  if (fallbackKind === 'audio' || fallbackKind === 'bgm') return '.mp3';
  if (fallbackKind === 'text') return '.txt';
  if (fallbackKind === 'image') return '.png';
  return '.mp4';
}

async function downloadRemoteCloudMedia(rawInput, fallbackKind = 'video') {
  const raw = String(rawInput || '').trim();
  if (!raw) return '';
  if (!/^https?:\/\//i.test(raw)) return raw; // Already a local path

  const cacheDir = getCloudMediaCacheDir();
  const hash = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16);
  // Check existing cached file with same hash
  try {
    const existing = fs.readdirSync(cacheDir).find((f) => f.startsWith(`cm_${hash}.`));
    if (existing) {
      const full = path.join(cacheDir, existing);
      const st = fs.statSync(full);
      if (st.isFile() && st.size > 128) return full;
    }
  } catch (_) {}

  let buf = null;
  let contentType = '';
  let contentDisp = '';

  const driveId = extractDriveFileId(raw);
  if (driveId) {
    // 1) Prefer Service Account Drive API v3 (works for private shared files without confirm wall)
    if (loadServiceAccountCreds()) {
      try {
        const token = await getGoogleServiceAccountToken();
        const metaResp = await fetch(
          `https://www.googleapis.com/drive/v3/files/${driveId}?fields=name,mimeType&supportsAllDrives=true`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (metaResp.ok) {
          const meta = await metaResp.json().catch(() => ({}));
          if (meta.mimeType) contentType = meta.mimeType;
          if (meta.name) contentDisp = `filename="${meta.name}"`;
        }
        const fileResp = await fetch(
          `https://www.googleapis.com/drive/v3/files/${driveId}?alt=media&supportsAllDrives=true`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (fileResp.ok) {
          if (!contentType) contentType = fileResp.headers.get('content-type') || '';
          buf = Buffer.from(await fileResp.arrayBuffer());
        }
      } catch (_) {}
    }

    // 2) Fallback: public Google Drive download endpoints (including large-file usercontent bypass)
    if (!buf) {
      const urlsToTry = [
        `https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`,
        `https://drive.google.com/uc?export=download&confirm=t&id=${driveId}`
      ];
      for (const u of urlsToTry) {
        try {
          const resp = await fetch(u, {
            redirect: 'follow',
            headers: { 'User-Agent': `Velo-X/${app.getVersion()}` }
          });
          if (!resp.ok) continue;
          const ct = String(resp.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html') && fallbackKind !== 'text') continue;
          const arr = Buffer.from(await resp.arrayBuffer());
          if (arr.length > 128) {
            buf = arr;
            contentType = ct;
            contentDisp = resp.headers.get('content-disposition') || '';
            break;
          }
        } catch (_) {}
      }
    }
    if (!buf) {
      throw new Error(`无法下载 Google Drive 文件 (${driveId})，请将文件设为「知道链接的任何人可查看」或导入服务账号密钥`);
    }
  } else {
    const parsed = new URL(raw);
    const h = parsed.hostname.toLowerCase();
    if (h === 'localhost' || h === '::1' || /^127\./.test(h)) {
      throw new Error('不支持下载本机回环地址');
    }
    const resp = await fetch(raw, {
      redirect: 'follow',
      headers: { 'User-Agent': `Velo-X/${app.getVersion()}` }
    });
    if (!resp.ok) {
      throw new Error(`下载云端素材失败 (HTTP ${resp.status})`);
    }
    contentType = resp.headers.get('content-type') || '';
    contentDisp = resp.headers.get('content-disposition') || '';
    buf = Buffer.from(await resp.arrayBuffer());
  }

  if (!buf || buf.length < 32) {
    throw new Error(`云端素材内容为空: ${raw.slice(0, 60)}`);
  }

  const ext = guessExtFromMimeAndUrl(contentType, contentDisp, raw, fallbackKind);
  const destPath = path.join(cacheDir, `cm_${hash}${ext}`);
  fs.writeFileSync(destPath, buf);
  return destPath;
}

ipcMain.handle('cloud:listFolderFiles', async (_event, payload = {}) => {
  try {
    let dirPath = String(payload.dirPath || '').trim();
    const kind = String(payload.kind || 'video');
    if (!dirPath) {
      const titleMap = {
        video: '选择背景视频/图片素材文件夹',
        audio: '选择人声配音文件夹',
        bgm: '选择 BGM 背景音乐文件夹',
        text: '选择文案/字幕 (.txt / .srt) 文件夹'
      };
      const picked = await dialog.showOpenDialog(mainWindow, {
        title: titleMap[kind] || '选择素材文件夹',
        properties: ['openDirectory']
      });
      if (picked.canceled || !picked.filePaths?.[0]) return { ok: false, canceled: true };
      dirPath = picked.filePaths[0];
    }
    if (!fs.existsSync(dirPath)) return { ok: false, error: '文件夹不存在' };

    const extsMap = {
      video: new Set(['.mp4', '.mov', '.mkv', '.m4v', '.webm', '.avi', '.jpg', '.jpeg', '.png', '.webp', '.bmp']),
      audio: new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.opus']),
      bgm: new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.opus']),
      text: new Set(['.txt', '.srt', '.md'])
    };
    const allowed = extsMap[kind] || extsMap.video;

    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    const files = [];
    for (const ent of entries) {
      if (!ent.isFile() || ent.name.startsWith('.')) continue;
      const ext = path.extname(ent.name).toLowerCase();
      if (!allowed.has(ext)) continue;
      const full = path.join(dirPath, ent.name);
      const item = {
        name: ent.name,
        stem: ent.name.slice(0, ent.name.length - ext.length),
        ext,
        path: full,
        isImage: ['.jpg', '.jpeg', '.png', '.webp', '.bmp'].includes(ext),
        isSrt: ext === '.srt',
        textContent: ''
      };
      if (kind === 'text' && ext !== '.srt') {
        try {
          item.textContent = fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '').trim();
        } catch (_) {}
      }
      files.push(item);
    }
    files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
    return { ok: true, dirPath, files };
  } catch (err) {
    return { ok: false, error: err.message || String(err), files: [] };
  }
});

ipcMain.handle('cloud:createPressTemplate', async () => {
  const XLSX = loadXlsxModule();
  if (!XLSX) {
    return { ok: false, error: '未安装 xlsx 模块，请在项目目录运行 npm install' };
  }
  const res = await dialog.showSaveDialog(mainWindow, {
    title: '保存智能压制工作台标准任务表模板 (.xlsx)',
    defaultPath: `VeloX-智能压制任务表-${new Date().toISOString().slice(0, 10)}.xlsx`,
    filters: [{ name: 'Excel 工作簿', extensions: ['xlsx'] }]
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };

  const aoa = [
    ['序号', '背景素材(本地/云端链接,多条换行或;分隔轮播)', '人声配音(本地或云端链接)', '中文文案(默认前30字命名)', '外语字幕(上屏字幕,留空不加)', '预设名称(软件内收藏的预设名)', '字幕样式', '粒子特效', '动态边框', '动画元素', 'BGM配乐(留空自动随机)', '水印语言', '导出时长(秒,留空自动)', '轮播单段时长(秒,默认10)', '转场效果(交叉叠化/模糊叠化/加亮叠化/无)', '输出名(留空默认中文前30字)', '状态(填待制作/待压制将自动压制)', '备注(自动回填成品链接)'],
    ['001', 'https://drive.google.com/file/d/素材1ID/view\nhttps://drive.google.com/file/d/素材2ID/view', '', '圣诞祝福双图轮播示例', '', '填写你保存的预设名(可选)', '', 'E-1308', 'E-1323', '', '自动', '乌语', '16', '10', '交叉叠化', '', '待制作', '填了预设名称将自动套用软件内保存的全套样式与参数'],
    ['002', 'https://drive.google.com/file/d/视频ID/view', 'https://drive.google.com/file/d/人声MP3ID/view', '在圣诞节前，奉耶稣的名祝福你的家人平安喜乐', 'Перед Рождеством, во имя Иисуса...', '', 'S-1100', 'E-1308', 'E-1323', 'E-1294', '', '俄语', '', '10', '模糊叠化', '', '待制作', '状态填「待制作」或「待压制」后，开启自动监听即自动抓取压制并回填链接']
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 8 }, { wch: 42 }, { wch: 34 }, { wch: 30 }, { wch: 34 }, { wch: 22 }, { wch: 11 },
    { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 18 }, { wch: 10 },
    { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 22 }, { wch: 14 }, { wch: 30 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, '压制任务表');
  XLSX.writeFile(wb, res.filePath);
  return { ok: true, filePath: res.filePath };
});

ipcMain.handle('cloud:importPressTable', async (_event, payload = {}) => {
  try {
    const mode = String(payload.sourceMode || 'excel');
    const onlyPending = Boolean(payload.onlyPending);
    let rows = [];

    if (mode === 'excel') {
      const fp = String(payload.excelFilePath || '').trim();
      if (!fp || !fs.existsSync(fp)) return { ok: false, error: '请先选择有效的 Excel (.xlsx) 文件' };
      const XLSX = loadXlsxModule();
      if (!XLSX) return { ok: false, error: '未安装 xlsx 模块，请先运行 npm install' };
      const wb = XLSX.readFile(fp);
      const sheetName = (payload.sheetTabName && wb.SheetNames.includes(payload.sheetTabName))
        ? payload.sheetTabName
        : wb.SheetNames[0];
      rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
    } else if (mode === 'gsheet_sa') {
      const sheetId = extractSpreadsheetId(payload.cloudSheetUrl);
      if (!sheetId) return { ok: false, error: '请填写有效的 Google 表格链接' };
      const token = await getGoogleServiceAccountToken();
      let tabName = String(payload.sheetTabName || '').trim();
      if (!tabName) {
        const metaResp = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const metaJson = await metaResp.json().catch(() => ({}));
        if (!metaResp.ok) return { ok: false, error: `读取表格失败 (${metaResp.status})，请确认已将表格共享给服务账号邮箱` };
        tabName = metaJson?.sheets?.[0]?.properties?.title || 'Sheet1';
      }
      const range = `'${tabName.replace(/'/g, "''")}'!A1:Z1000`;
      const valResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const valJson = await valResp.json().catch(() => ({}));
      if (!valResp.ok) return { ok: false, error: `读取失败: ${valJson?.error?.message || valResp.status}` };
      rows = Array.isArray(valJson.values) ? valJson.values : [];
    } else {
      const csvUrl = buildGoogleSheetCsvUrl(payload.cloudSheetUrl);
      if (!csvUrl) return { ok: false, error: '请先填写 Google 表格链接' };
      const resp = await fetch(csvUrl, { redirect: 'follow', headers: { 'User-Agent': `Velo-X/${app.getVersion()}` } });
      if (!resp.ok) return { ok: false, error: `拉取表格失败 (HTTP ${resp.status})` };
      const text = await resp.text();
      if (text.trim().startsWith('<!DOCTYPE html') || text.trim().startsWith('<html')) {
        return { ok: false, error: '该谷歌表未开启公开查看，请切换「原生谷歌表直连」或开启查看权限' };
      }
      rows = parseCsvRows(text).filter((r) => r.some((c) => String(c || '').trim() !== ''));
    }

    if (!Array.isArray(rows) || rows.length < 2) {
      return { ok: false, error: '表格内容为空或缺少数据行' };
    }

    const headers = rows[0].map((h) => String(h || '').trim().toLowerCase());
    const findCol = (keys) => headers.findIndex((h) => keys.some((k) => h.includes(k)));
    const idxMedia = findCol(['背景素材', '背景', '视频', '图片', '素材', 'media', 'video', 'bg']);
    const idxAudio = findCol(['人声', '配音', '音频', 'voice', 'audio']);
    const idxZhScript = findCol(['中文文案', '中文', '译文', 'zh']);
    const idxScript = findCol(['外语文案', '外语', '字幕内容', '文案', '脚本', '台词', 'script', 'text', 'srt']);
    const idxPreset = findCol(['预设名称', '预设', '方案', 'preset', 'profile']);
    const idxSub = findCol(['字幕样式', '字幕编号', 'subtitle']);
    const idxPart = findCol(['粒子', 'particle']);
    const idxBord = findCol(['边框', 'border']);
    const idxElem = findCol(['动画元素', '元素', 'element']);
    const idxBgm = findCol(['bgm', '配乐', '音乐', 'music']);
    const idxWm = findCol(['水印', 'watermark', '语言']);
    const idxClipSec = findCol(['轮播单段', '单段时长', '单素材时长', 'clip_sec', 'clipsec']);
    const idxTrans = findCol(['转场', 'transition']);
    const idxDur = headers.findIndex((h, hi) => hi !== idxClipSec && ['导出时长', '时长', '秒数', 'duration', 'seconds', 'sec'].some((k) => h.includes(k)));
    const idxOut = findCol(['输出名', '文件名', '标题', 'output', 'name', 'title']);
    const idxStatus = findCol(['状态', 'status']);

    const tasks = [];
    for (let i = 1; i < rows.length; i += 1) {
      const r = rows[i] || [];
      const mediaRaw = String((idxMedia >= 0 ? r[idxMedia] : r[1]) || '').trim();
      const audioRaw = String((idxAudio >= 0 ? r[idxAudio] : r[2]) || '').trim();
      const zhScriptRaw = String((idxZhScript >= 0 ? r[idxZhScript] : '') || '').trim();
      const scriptRaw = String((idxScript >= 0 && idxScript !== idxZhScript ? r[idxScript] : (idxZhScript >= 0 ? r[idxZhScript + 1] : r[3])) || '').trim();
      if (!mediaRaw && !scriptRaw && !zhScriptRaw && !audioRaw) continue;

      const stRaw = String((idxStatus >= 0 ? r[idxStatus] : '') || '').trim().toLowerCase();
      if (onlyPending && !(stRaw === '待压制' || stRaw === '待制作' || stRaw === 'pending' || stRaw === 'todo')) {
        continue;
      }

      const mediaEntries = mediaRaw.split(/[\r\n;；|]+/).map((s) => s.trim()).filter(Boolean);
      const firstMedia = mediaEntries[0] || '';
      const isImg = /\.(jpg|jpeg|png|webp|bmp)(?:[?#]|$)/i.test(firstMedia);
      const isSrt = /\.srt(?:[?#]|$)/i.test(scriptRaw);
      const presetNameRaw = String((idxPreset >= 0 ? r[idxPreset] : '') || '').trim();
      const rawClipSec = idxClipSec >= 0 ? parseFloat(String(r[idxClipSec] || '').replace(/[^0-9.]/g, '')) : NaN;
      const clipDefaultSec = Number.isFinite(rawClipSec) && rawClipSec >= 1 && rawClipSec <= 300 ? rawClipSec : 10;
      const transRaw = String((idxTrans >= 0 ? r[idxTrans] : '') || '').trim().toLowerCase();
      let clipTransition = 'fade';
      if (transRaw.includes('模糊') || transRaw === 'hblur' || transRaw === 'blur') clipTransition = 'hblur';
      else if (transRaw.includes('加亮') || transRaw.includes('白') || transRaw === 'fadewhite') clipTransition = 'fadewhite';
      else if (transRaw === '无' || transRaw.includes('无转场') || transRaw === 'none') clipTransition = 'none';
      const bgClipPool = mediaEntries.length >= 2 ? mediaEntries.map((p) => ({ path: p, durationSec: clipDefaultSec })) : [];
      const bgmRaw = String((idxBgm >= 0 ? r[idxBgm] : '') || '').trim();
      let bgmMode = 'auto';
      let bgmPath = '';
      if (/^(无|关|关闭|none|off)$/i.test(bgmRaw)) {
        bgmMode = 'none';
      } else if (bgmRaw && !/^(自动|随机|auto|random)$/i.test(bgmRaw)) {
        bgmMode = 'custom';
        bgmPath = bgmRaw;
      }

      const wmRaw = String((idxWm >= 0 ? r[idxWm] : '') || '').trim().toLowerCase();
      let watermarkLang = 'auto';
      if (wmRaw.includes('乌') || wmRaw === 'uk') watermarkLang = 'uk';
      else if (wmRaw.includes('俄') || wmRaw === 'ru') watermarkLang = 'ru';
      else if (wmRaw.includes('自') || wmRaw === 'custom') watermarkLang = 'custom';
      else if (wmRaw.includes('无') || wmRaw.includes('关') || wmRaw === 'none') watermarkLang = 'none';

      const outName = String((idxOut >= 0 ? r[idxOut] : '') || '').trim();
      const rawDur = idxDur >= 0 ? parseFloat(String(r[idxDur] || '').replace(/[^0-9.]/g, '')) : NaN;
      const durationSec = Number.isFinite(rawDur) && rawDur >= 1 && rawDur <= 600 ? rawDur : '';
      tasks.push({
        videoPath: bgClipPool.length >= 2 ? '' : (isImg ? '' : firstMedia),
        bgPath: bgClipPool.length >= 2 ? firstMedia : (isImg ? firstMedia : ''),
        bgClipPool,
        clipPoolOrder: 'random',
        clipDefaultSec,
        clipTransition,
        presetName: presetNameRaw,
        statusRaw: stRaw,
        audioPath: audioRaw,
        zhScriptText: zhScriptRaw,
        srtPath: isSrt ? scriptRaw : '',
        scriptText: isSrt ? '' : scriptRaw,
        subtitleCode: String((idxSub >= 0 ? r[idxSub] : '') || '').trim().toUpperCase(),
        particleCode: String((idxPart >= 0 ? r[idxPart] : '') || '').trim().toUpperCase(),
        borderCode: String((idxBord >= 0 ? r[idxBord] : '') || '').trim().toUpperCase(),
        elementCode: String((idxElem >= 0 ? r[idxElem] : '') || '').trim().toUpperCase(),
        bgmMode,
        bgmPath,
        watermarkLang,
        durationSec,
        nameMode: outName ? 'custom' : '',
        outputName: outName,
        pressTableMeta: {
          sourceMode: mode,
          excelFilePath: mode === 'excel' ? String(payload.excelFilePath || '').trim() : '',
          cloudSheetUrl: mode !== 'excel' ? String(payload.cloudSheetUrl || '').trim() : '',
          sheetTabName: String(payload.sheetTabName || '').trim(),
          rowNumber: i + 1,
          targetFolderUrl: String(payload.targetFolderUrl || '').trim()
        }
      });
    }

    return { ok: true, tasks };
  } catch (err) {
    return { ok: false, error: err.message || String(err), tasks: [] };
  }
});

ipcMain.handle('cloud:enqueueSmartJob', async (_event, payload = {}) => {
  try {
    const svc = getCloudWorkbenchService();
    const cacheDir = CLOUD_STYLE_CACHE_DIR();
    const baseUrl = payload.baseUrl || svc.DEFAULT_CLOUD_BASE;
    const recipe = payload.recipe || {};
    const media = payload.media || {};

    const ratioDimMap = {
      '9:16': { w: 1080, h: 1920 },
      '16:9': { w: 1920, h: 1080 },
      '1:1': { w: 1080, h: 1080 },
      '4:5': { w: 1080, h: 1350 }
    };
    const dim = ratioDimMap[String(payload.aspectRatio || '9:16')] || ratioDimMap['9:16'];
    const qualityVal = ['low', 'medium', 'high'].includes(String(payload.quality || '').toLowerCase())
      ? String(payload.quality).toLowerCase()
      : 'medium';

    const taskId = String(payload.title || media.title || `smart_${Date.now()}`).trim();
    const taskData = {
      id: taskId,
      width: dim.w,
      height: dim.h,
      fps: 30,
      quality: qualityVal,
      encoderMode: (loadStudioRuntimeSettings().encoderMode || 'auto'),
      motion: String(payload.motion || 'none').toLowerCase(),
      clipPoolOrder: String(payload.clipPoolOrder || 'random').toLowerCase() === 'sequential' ? 'sequential' : 'random',
      clipDefaultSec: Math.max(1, Math.min(300, Number(payload.clipDefaultSec) || 10)),
      clipTransition: ['fade', 'hblur', 'fadewhite', 'none'].includes(String(payload.clipTransition || 'fade').toLowerCase())
        ? String(payload.clipTransition || 'fade').toLowerCase()
        : 'fade',
      autoCropFill: payload.autoCropFill !== false,
      antiDup: (payload.antiDup && typeof payload.antiDup === 'object') ? payload.antiDup : {},
      bgmDucking: Boolean(payload.bgmDucking),
      bgmFade: payload.bgmFade !== false,
      overlays: []
    };

    // 0) 自动识别并静默下载云端图片/视频/多段轮播/人声/BGM/字幕链接到本地缓存
    const defClipSec = taskData.clipDefaultSec;
    const rawPoolObjs = Array.isArray(media.bgClipPool)
      ? media.bgClipPool
          .map((x) => {
            if (typeof x === 'string') return { path: x.trim(), durationSec: defClipSec };
            if (x && typeof x === 'object' && x.path) {
              const d = Number(x.durationSec);
              return { path: String(x.path).trim(), durationSec: (Number.isFinite(d) && d >= 1 && d <= 300) ? d : defClipSec };
            }
            return null;
          })
          .filter((x) => x && x.path)
      : [];
    const rawPrimary = String(media.videoPath || media.bgPath || rawPoolObjs[0]?.path || '').trim();
    if (!rawPrimary) throw new Error('缺少背景视频或背景图片');

    let localPrimary = '';
    if (rawPoolObjs.length >= 2) {
      const resolvedPool = [];
      for (const itemObj of rawPoolObjs) {
        const dl = await downloadRemoteCloudMedia(itemObj.path, /\.(jpg|jpeg|png|webp|bmp)(?:[?#]|$)/i.test(itemObj.path) ? 'image' : 'video');
        if (dl && fs.existsSync(dl)) resolvedPool.push({ path: dl, durationSec: itemObj.durationSec });
      }
      if (resolvedPool.length === 0) throw new Error('多段轮播背景素材均无效');
      taskData.bgClipPool = resolvedPool;
      localPrimary = resolvedPool[0].path;
    } else {
      localPrimary = await downloadRemoteCloudMedia(rawPrimary, media.bgPath ? 'image' : 'video');
    }
    const isPrimaryImage = /\.(jpg|jpeg|png|webp|bmp)$/i.test(localPrimary);
    if (!taskData.bgClipPool) {
      if (isPrimaryImage) {
        taskData.bgPath = localPrimary;
      } else {
        taskData.contentVideoPath = localPrimary;
      }
    }

    // 时长规则：自由设定秒数优先；自动模式严格按 ① 人声配音时长 -> ② 背景视频时长 -> ③ 默认 8 秒
    const customDurationSec = Number(payload.durationSec);
    const hasCustomDuration = Number.isFinite(customDurationSec) && customDurationSec >= 0.5 && customDurationSec <= 600;
    const defaultNoVoiceSec = Number.isFinite(Number(payload.defaultDurationSec)) && Number(payload.defaultDurationSec) >= 0.5
      ? Math.min(600, Number(payload.defaultDurationSec))
      : 8;

    const primaryHasAudio = !isPrimaryImage && typeof svc.probeHasAudioStream === 'function'
      ? svc.probeHasAudioStream(localPrimary)
      : false;
    const primaryVideoDur = !isPrimaryImage && typeof svc.probeMediaDurationSec === 'function'
      ? svc.probeMediaDurationSec(localPrimary)
      : 0;

    let localAudioPath = '';
    let hasVoiceover = false;
    if (media.audioPath && String(media.audioPath).trim()) {
      localAudioPath = await downloadRemoteCloudMedia(media.audioPath, 'audio');
      taskData.audioPath = localAudioPath;
      taskData.voiceVolume = Number.isFinite(Number(payload.voiceVolume)) ? Number(payload.voiceVolume) : 1;
      hasVoiceover = true;
    }

    // 视频素材原声开关：由用户自由开启或关闭（不受是否有人声配音限制）
    const keepVideoAudio = payload.keepVideoAudio !== undefined
      ? Boolean(payload.keepVideoAudio)
      : (!hasVoiceover && primaryHasAudio);
    taskData.keepVideoAudio = Boolean(!isPrimaryImage && keepVideoAudio && primaryHasAudio);
    taskData.primaryVideoHasAudio = Boolean(primaryHasAudio);
    if (taskData.keepVideoAudio) {
      const cfgBgVol = Number(payload.bgVolume);
      taskData.bgVolume = hasVoiceover
        ? (Number.isFinite(cfgBgVol) && cfgBgVol > 0 ? cfgBgVol : 0.30)
        : (Number.isFinite(cfgBgVol) && cfgBgVol > 0 ? cfgBgVol : 1.0);
    } else {
      taskData.bgVolume = 0;
    }

    if (hasCustomDuration) {
      // ④ 自由设定时长
      taskData.duration = Number(customDurationSec.toFixed(3));
    } else if (hasVoiceover) {
      // ① 优先跟随人声配音时长（videokit-cli 自动探测 audioPath 完整时长）
    } else if (!isPrimaryImage && primaryVideoDur > 0.4) {
      // ② 其次跟随背景视频时长（即使关闭视频原声，依然完整导出视频长度）
      taskData.duration = Number(primaryVideoDur.toFixed(3));
    } else {
      // ③ 纯图片无配音时默认 8 秒（可自行修改）
      taskData.duration = Number(defaultNoVoiceSec.toFixed(3));
    }

    if (media.bgmPath && String(media.bgmPath).trim()) {
      const localBgm = await downloadRemoteCloudMedia(media.bgmPath, 'bgm');
      if (localBgm && fs.existsSync(localBgm)) {
        taskData.bgmPath = localBgm;
        taskData.bgmVolume = Number.isFinite(Number(payload.bgmVolume)) ? Number(payload.bgmVolume) : 0.16;
      }
    } else if (payload.useAutoBgm && payload.bgmDir) {
      taskData.bgmPath = '__AUTO_BGM__';
      taskData.bgmVolume = Number.isFinite(Number(payload.bgmVolume)) ? Number(payload.bgmVolume) : 0.16;
    }

    // 1) Resolve cloud subtitle style (S-* / O-*) from its exact origin website (with full RU/UK Cyrillic font auto-matching)
    const rawScriptHint = String(payload.scriptText || media.scriptText || '').trim();
    const forceFont = String(payload.subtitleFontOverride || recipe.fontOverride || '').trim();
    const subCode = String(recipe.subtitleCode || '').trim().toUpperCase();
    const subtitleAdj = (recipe.subtitleAdj && typeof recipe.subtitleAdj === 'object') ? recipe.subtitleAdj : null;
    let cloudRenderMeta = { subCode, rawCloudItem: null, slotType: 'subtitle', localFontFiles: [], subtitleAdj };
    const explicitSubOv = (recipe.subtitleStyleOverride && typeof recipe.subtitleStyleOverride === 'object' && Object.keys(recipe.subtitleStyleOverride).length > 0)
      ? recipe.subtitleStyleOverride
      : null;
    if (subCode) {
      const subRes = await svc.resolveCloudItem(recipe.subtitleUrl || baseUrl, subCode, cacheDir);
      const savedDiskOv = (!explicitSubOv && typeof svc.loadCloudSubtitleOverride === 'function')
        ? svc.loadCloudSubtitleOverride(cacheDir, subRes.baseUrl || recipe.subtitleUrl || baseUrl, subCode)
        : null;
      const effSubOv = explicitSubOv || savedDiskOv || null;
      const effectiveRawItem = (effSubOv && typeof svc.applySubtitleStyleOverrideToItem === 'function')
        ? svc.applySubtitleStyleOverrideToItem(subRes.item || {}, effSubOv)
        : (subRes.item || null);
      cloudRenderMeta = {
        subCode,
        baseUrl: subRes.baseUrl || recipe.subtitleUrl || baseUrl,
        rawCloudItem: effectiveRawItem,
        slotType: subRes.slotType || 'subtitle',
        localFontFiles: subRes.localFontFiles || [],
        subtitleAdj
      };
      taskData.subtitle = svc.convertCloudStyleToSubtitleConfig(effectiveRawItem || subRes.item, {
        scriptText: rawScriptHint,
        localFontFiles: subRes.localFontFiles || [],
        forceFont,
        preferCyrillic: true
      });
      if (effSubOv) {
        if (effSubOv.color_text) taskData.subtitle.color_text = effSubOv.color_text;
        if (effSubOv.color_outline) taskData.subtitle.color_outline = effSubOv.color_outline;
        if (effSubOv.bg_color) { taskData.subtitle.bg_color = effSubOv.bg_color; taskData.subtitle.box_enabled = true; }
        if (Number(effSubOv.fontsize) >= 24) taskData.subtitle.fontsize = Number(effSubOv.fontsize);
        if (Number.isFinite(Number(effSubOv.border_width))) taskData.subtitle.border_width = Number(effSubOv.border_width);
      }
    } else {
      const defaultFont = (forceFont && forceFont !== 'auto') ? forceFont : 'Montserrat';
      taskData.subtitle = {
        font_family: (explicitSubOv?.font_family) || defaultFont,
        fontsize: (Number(explicitSubOv?.fontsize) >= 24) ? Number(explicitSubOv.fontsize) : 72,
        bold: true,
        color_text: explicitSubOv?.color_text || '#FFFFFF',
        color_outline: explicitSubOv?.color_outline || '#000000',
        border_width: Number.isFinite(Number(explicitSubOv?.border_width)) ? Number(explicitSubOv.border_width) : 4,
        ...(explicitSubOv?.bg_color ? { bg_color: explicitSubOv.bg_color, box_enabled: true } : {}),
        shadow_blur: 4,
        pos_y: 0.72,
        anim_in_type: 'fade',
        anim_out_type: 'fade'
      };
    }

    // 2) Resolve cloud transparent WebM overlays (particle / border / element) from each slot's exact origin website
    const overlaySpecs = [
      { code: recipe.particleCode, url: recipe.particleUrl || baseUrl, adj: recipe.particleAdj || null },
      { code: recipe.borderCode, url: recipe.borderUrl || baseUrl, adj: recipe.borderAdj || null },
      { code: recipe.elementCode, url: recipe.elementUrl || baseUrl, adj: recipe.elementAdj || null }
    ].filter((x) => String(x.code || '').trim());
    const overlayCodes = overlaySpecs.map((x) => String(x.code).trim().toUpperCase());
    for (const ovEntry of overlaySpecs) {
      const ovRes = await svc.resolveCloudItem(ovEntry.url, ovEntry.code, cacheDir);
      const ovMedia = ovRes.localWebmPath || ovRes.localImagePath || '';
      if (ovMedia) {
        const spec = svc.buildCloudOverlaySpec(ovRes.item, ovMedia, ovRes.slotType, ovEntry.adj, dim);
        if (spec) taskData.overlays.push(spec);
      }
    }

    // 3) Subtitles (完全可选：留空不生成字幕；有文案且有人声/原声时自动做静音停顿检测对齐)
    let localSrtPath = '';
    if (media.srtPath && String(media.srtPath).trim()) {
      localSrtPath = await downloadRemoteCloudMedia(media.srtPath, 'text');
    }
    let scriptText = String(payload.scriptText || media.scriptText || '').trim();
    if (!localSrtPath && /^https?:\/\/\S+$/i.test(scriptText)) {
      try {
        const dlTxt = await downloadRemoteCloudMedia(scriptText, 'text');
        if (dlTxt && /\.srt$/i.test(dlTxt)) {
          localSrtPath = dlTxt;
          scriptText = '';
        } else if (dlTxt && fs.existsSync(dlTxt)) {
          scriptText = fs.readFileSync(dlTxt, 'utf8').replace(/^\uFEFF/, '').trim();
        }
      } catch (_) {}
    }

    if (Array.isArray(payload.customSegments) && payload.customSegments.length > 0) {
      taskData.segments = payload.customSegments
        .map((s) => ({
          start: Math.max(0, Number(s.start) || 0),
          end: Math.max((Number(s.start) || 0) + 0.15, Number(s.end) || 0),
          text: String(s.text || '').trim(),
          ...(Array.isArray(s.words) ? { words: s.words } : {})
        }))
        .filter((s) => s.text);
      taskData.show_subtitle = taskData.segments.length > 0;
    } else if (localSrtPath && fs.existsSync(localSrtPath)) {
      taskData.srtPath = localSrtPath;
      taskData.show_subtitle = true;
    } else {
      // 严格对齐优先级：① 优先对齐人声配音素材 -> ② 无人声配音时自动对齐背景视频里的人声（含轮播首个含音轨视频）
      let videoAudioCandidate = '';
      if (!localAudioPath) {
        if (!isPrimaryImage && primaryHasAudio) {
          videoAudioCandidate = localPrimary;
        } else if (Array.isArray(taskData.bgClipPool)) {
          for (const cp of taskData.bgClipPool) {
            const p = typeof cp === 'string' ? cp : cp?.path;
            if (p && !/\.(jpg|jpeg|png|webp|bmp)$/i.test(p) && typeof svc.probeHasAudioStream === 'function' && svc.probeHasAudioStream(p)) {
              videoAudioCandidate = p;
              break;
            }
          }
        }
      }
      const refMedia = localAudioPath || videoAudioCandidate;
      const runtimeCfg = loadStudioRuntimeSettings();
      const whisperCfg = runtimeCfg.whisperAlign || { mode: 'offline' };
      let whisperAligned = null;

      // 若用户配置了本机/云端 Whisper 对齐且存在人声音轨，先用词级强制对齐实现 100% 毫秒级匹配
      if (refMedia && whisperCfg.mode && whisperCfg.mode !== 'offline' && typeof svc.alignScriptWithWhisper === 'function') {
        if (scriptText || Boolean(payload.autoTranscribeEmpty)) {
          try {
            whisperAligned = await svc.alignScriptWithWhisper(scriptText, refMedia, { whisperCfg });
          } catch (_) {}
        }
      }

      if (whisperAligned && Array.isArray(whisperAligned.segments) && whisperAligned.segments.length > 0) {
        taskData.segments = whisperAligned.segments;
        taskData.show_subtitle = true;
      } else if (scriptText) {
        const gen = svc.generateSegmentsFromPlainText(scriptText, refMedia, {
          secPerLine: Number(payload.secPerLine) || 2.6,
          targetDuration: taskData.duration || 0
        });
        if (gen.segments.length > 0) {
          taskData.segments = gen.segments;
          taskData.show_subtitle = true;
        } else {
          taskData.show_subtitle = false;
        }
      } else {
        taskData.show_subtitle = false;
      }
    }

    // 4) Watermarks: multi-language auto-detection + user-defined language watermark library + PNG Logo
    const wm = payload.watermark || {};
    if (wm.enableText) {
      const customLangs = (wm.customLangs && typeof wm.customLangs === 'object') ? wm.customLangs : {};
      const detectScriptLangForWatermark = (txt) => {
        const s = String(txt || '');
        if (!s.trim()) return wm.defaultLang || 'uk';
        if (/[іїєґІЇЄҐ]/.test(s)) return 'uk';
        if (/[а-яА-ЯёЁ]/.test(s)) return 'ru';
        if (/[぀-ヿ]/.test(s)) return 'ja';
        if (/[가-힯]/.test(s)) return 'ko';
        if (/[一-鿿]/.test(s)) return 'zh';
        if (/[฀-๿]/.test(s)) return 'th';
        if (/[؀-ۿ]/.test(s)) return 'ar';
        if (/[ăâđêôơưĂÂĐÊÔƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(s)) return 'vi';
        if (/[äöüßÄÖÜ]/.test(s)) return 'de';
        if (/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(s)) return 'pl';
        if (/[ğşıİöüçĞŞÖÜÇ]/.test(s) && /[ğşıİ]/.test(s)) return 'tr';
        if (/[řěůčďňťžŘĚŮČĎŇŤŽ]/.test(s) && /[řěů]/.test(s)) return 'cs';
        if (/[ăâîșțĂÂÎȘȚ]/.test(s) && /[șț]/.test(s)) return 'ro';
        if (/[ñ¿¡]/.test(s)) return 'es';
        if (/[ãõçÃÕ]/.test(s)) return 'pt';
        if (/[éèêëàâùûçœæ]/i.test(s) && /\b(le|la|les|des|est|pour|vous|nous|dans)\b/i.test(s)) return 'fr';
        if (/[a-zA-Z]{3,}/.test(s)) return 'en';
        return wm.defaultLang || 'uk';
      };
      let lang = String(wm.lang || 'auto').toLowerCase();
      if (lang === 'auto') lang = detectScriptLangForWatermark(scriptText);

      let trText = '';
      let blText = '';
      if (customLangs[lang] && (customLangs[lang].tr || customLangs[lang].bl)) {
        trText = String(customLangs[lang].tr || '');
        blText = String(customLangs[lang].bl || '');
      } else if (lang === 'ru') {
        trText = wm.ruTr || ''; blText = wm.ruBl || '';
      } else if (lang === 'uk') {
        trText = wm.ukTr || ''; blText = wm.ukBl || '';
      } else if (lang === 'custom') {
        trText = wm.customTr || ''; blText = wm.customBl || '';
      } else {
        trText = wm.customTr || wm.ukTr || '';
        blText = wm.customBl || wm.ukBl || '';
      }
      if (trText.trim()) {
        taskData.overlays.push({
          id: 'wm_tr_smart',
          type: 'textcard',
          title: trText.trim(),
          title_text: trText.trim(),
          title_fontsize: 24,
          body_fontsize: 24,
          title_color: '#FFFFFF',
          body_color: '#FFFFFF',
          title_align: 'right',
          body_align: 'right',
          position: 'top-right',
          tight_box: true,
          card_enabled: false,
          card_opacity: 0,
          x: 40,
          y: 44,
          w: 1000,
          h: 80,
          opacity: 215
        });
      }
      if (blText.trim()) {
        taskData.overlays.push({
          id: 'wm_bl_smart',
          type: 'textcard',
          title: blText.trim(),
          title_text: blText.trim(),
          title_fontsize: 22,
          body_fontsize: 22,
          title_color: '#FFFFFF',
          body_color: '#FFFFFF',
          title_align: 'left',
          body_align: 'left',
          position: 'bottom-left',
          tight_box: true,
          card_enabled: false,
          card_opacity: 0,
          x: 40,
          y: 1765,
          w: 980,
          h: 110,
          opacity: 215
        });
      }
    }
    // 4.5) User-uploaded custom overlays (multi-select stacking, custom X/Y/scale/opacity, optional black-bg removal, PNG/JPG/WebP/GIF/MP4/MOV/WebM)
    const userCustomOverlays = Array.isArray(payload.customOverlays) ? payload.customOverlays : [];
    for (let ci = 0; ci < userCustomOverlays.length; ci += 1) {
      const co = userCustomOverlays[ci];
      if (!co || !co.path || !fs.existsSync(co.path)) continue;
      const isVidOrGif = /\.(mp4|mov|webm|mkv|m4v|avi|gif)$/i.test(co.path);
      const baseW = Math.max(40, Math.min(dim.w, Number(co.w) || Math.round(dim.w * 0.45)));
      const baseH = Math.max(40, Math.min(dim.h, Number(co.h) || baseW));
      const sc = Math.max(0.1, Math.min(3, Number(co.scale) || 1));
      const xPos = Number.isFinite(Number(co.x)) ? Number(co.x) : Math.round((dim.w - baseW) / 2);
      const yPos = Number.isFinite(Number(co.y)) ? Number(co.y) : Math.round((dim.h - baseH) / 2);
      const opVal = Math.max(10, Math.min(255, Math.round((co.opacity !== undefined ? Number(co.opacity) : 100) * 2.55)));
      taskData.overlays.push({
        id: `user_custom_ov_${ci}_${Date.now().toString(36)}`,
        type: isVidOrGif ? 'video' : 'image',
        content: co.path,
        path: co.path,
        x: xPos,
        y: yPos,
        w: baseW,
        h: baseH,
        scale: sc,
        opacity: opVal,
        remove_black: Boolean(co.removeBlack),
        blend_mode: co.removeBlack ? 'screen' : 'source-over'
      });
    }

    if (wm.enableImage && wm.imagePath && fs.existsSync(wm.imagePath)) {
      const wmRX = Math.max(40, dim.w - 280);
      const wmBY = Math.max(48, dim.h - 190);
      const posMap = {
        'top-left': { x: 40, y: 48 },
        'top-right': { x: wmRX, y: 48 },
        'bottom-left': { x: 40, y: wmBY },
        'bottom-right': { x: wmRX, y: wmBY }
      };
      const pos = posMap[wm.imagePos] || posMap['top-right'];
      taskData.overlays.push({
        id: 'wm_png_logo',
        type: 'image',
        content: wm.imagePath,
        x: pos.x,
        y: pos.y,
        w: 240,
        h: 140,
        scale: 1,
        opacity: Math.round(Math.max(0.1, Math.min(1, Number(wm.imageOpacity) || 0.85)) * 255),
        start: 0,
        end: 9999
      });
    }

    const job = {
      id: `smart_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: taskId,
      presetName: recipe.name || [subCode, ...overlayCodes].filter(Boolean).join(' + ') || '默认样式',
      accountId: '',
      accountName: '',
      taskData,
      cloudRenderMeta,
      pressTableMeta: payload.pressTableMeta || null,
      outputDir: payload.outputDir || '',
      bgmDir: payload.bgmDir || '',
      searchRoots: payload.searchRoots || [],
      dateSubfolder: payload.dateSubfolder !== false,
      antiOverwrite: payload.antiOverwrite !== false,
      autoLoudnessCheck: payload.autoLoudnessCheck !== false,
      status: 'queued',
      progress: 0,
      outputPath: '',
      error: '',
      createdAt: new Date().toISOString()
    };
    studioQueue.push(job);
    broadcastStudioQueue();
    processStudioQueue();
    return { ok: true, jobId: job.id, presetName: job.presetName };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

// ===== 👁 单帧即时预览 (v0.16.82) =====
ipcMain.handle('cloud:pickMultipleFiles', async (_event, payload = {}) => {
  const kind = String(payload.kind || 'video');
  const filtersMap = {
    video: [{ name: '视频/图片素材（可多选轮播）', extensions: ['mp4', 'mov', 'mkv', 'm4v', 'webm', 'jpg', 'jpeg', 'png', 'webp'] }],
    audio: [{ name: '音频文件', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] }]
  };
  const res = await dialog.showOpenDialog(mainWindow, {
    title: payload.title || '选择多个背景视频或图片（按住 Command/Ctrl 多选）',
    properties: ['openFile', 'multiSelections'],
    filters: filtersMap[kind] || [{ name: '所有文件', extensions: ['*'] }]
  });
  if (res.canceled || !Array.isArray(res.filePaths) || res.filePaths.length === 0) return { ok: false, canceled: true };
  return { ok: true, filePaths: res.filePaths };
});

ipcMain.handle('cloud:preflightCheckRows', async (_event, payload = {}) => {
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  const isUrl = (s) => /^https?:\/\//i.test(String(s || '').trim());
  const existsLocal = (p) => {
    const s = String(p || '').trim();
    if (!s) return true;
    if (isUrl(s)) return true;
    return fs.existsSync(s);
  };

  const results = rows.map((r, idx) => {
    const issues = [];
    const pool = Array.isArray(r.bgClipPool) ? r.bgClipPool.map((c) => (typeof c === 'string' ? c : c?.path)).filter(Boolean) : [];
    const primary = String(r.videoPath || r.bgPath || pool[0] || '').trim();
    if (!primary) {
      issues.push('缺少背景视频或图片素材');
    } else if (!existsLocal(primary)) {
      issues.push(`背景素材文件不存在：${path.basename(primary)}`);
    }
    if (pool.length > 0) {
      const missingPool = pool.filter((p) => !existsLocal(p));
      if (missingPool.length > 0) {
        issues.push(`轮播素材中有 ${missingPool.length} 个文件不存在`);
      }
    }
    if (r.audioPath && !existsLocal(r.audioPath)) {
      issues.push(`人声文件不存在：${path.basename(String(r.audioPath))}`);
    }
    if (r.srtPath && !existsLocal(r.srtPath)) {
      issues.push(`SRT 字幕文件不存在：${path.basename(String(r.srtPath))}`);
    }
    if (r.bgmMode === 'custom' && r.bgmPath && !existsLocal(r.bgmPath)) {
      issues.push(`指定 BGM 文件不存在：${path.basename(String(r.bgmPath))}`);
    }
    if (r.durationSec !== '' && r.durationSec !== undefined && r.durationSec !== null) {
      const n = Number(r.durationSec);
      if (!Number.isFinite(n) || n < 0.5 || n > 600) {
        issues.push('自定义时长需在 0.5～600 秒之间');
      }
    }
    return {
      rowId: r.id,
      rowIndex: idx + 1,
      title: r.title || `第 ${idx + 1} 行`,
      ok: issues.length === 0,
      issues
    };
  });

  const invalidCount = results.filter((x) => !x.ok).length;
  return { ok: true, results, invalidCount, validCount: results.length - invalidCount };
});

ipcMain.handle('cloud:previewSingleFrame', async (_event, payload = {}) => {
  const tmpDir = path.join(app.getPath('temp'), `velox-preview-${Date.now()}_${Math.random().toString(36).slice(2, 5)}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  try {
    const svc = getCloudWorkbenchService();
    const cacheDir = CLOUD_STYLE_CACHE_DIR();
    const baseUrl = payload.baseUrl || svc.DEFAULT_CLOUD_BASE;
    const recipe = payload.recipe || {};
    const media = payload.media || {};
    const ratioDimMap = {
      '9:16': { w: 1080, h: 1920, pw: 540, ph: 960 },
      '16:9': { w: 1920, h: 1080, pw: 720, ph: 405 },
      '1:1': { w: 1080, h: 1080, pw: 540, ph: 540 },
      '4:5': { w: 1080, h: 1350, pw: 540, ph: 675 }
    };
    const pDim = ratioDimMap[String(payload.aspectRatio || '9:16')] || ratioDimMap['9:16'];
    const rawPoolPrev = Array.isArray(media.bgClipPool) ? media.bgClipPool.map((c) => (typeof c === 'string' ? c : c?.path)).filter(Boolean) : [];
    const rawPrimary = String(media.videoPath || media.bgPath || rawPoolPrev[0] || '').trim();
    let localPrimary = '';
    if (rawPrimary) {
      try {
        localPrimary = await downloadRemoteCloudMedia(rawPrimary, media.bgPath ? 'image' : 'video');
      } catch (_) {
        localPrimary = '';
      }
    }
    const hasRealBg = Boolean(localPrimary && fs.existsSync(localPrimary));
    const isPrimaryImage = hasRealBg && /\.(jpg|jpeg|png|webp|bmp)$/i.test(localPrimary);
    const ffmpegBin = resolveLocalFfmpegBinForSubRender();
    const { spawnSync } = require('child_process');

    // 1) Prepare subtitle style & 1 sample segment (strictly Foreign text/SRT; if empty & previewing subtitle style, use placeholder sample!)
    let scriptText = String(payload.scriptText || '').trim();
    let sampleSegs = [];
    if (Array.isArray(payload.customSegments) && payload.customSegments.length > 0) {
      sampleSegs = payload.customSegments.slice(0, 3);
    } else if (media.srtPath && fs.existsSync(media.srtPath)) {
      sampleSegs = svc.parseSrtFileToSegments(media.srtPath).slice(0, 3);
    } else if (scriptText) {
      const lines = svc.splitPlainTextIntoLines(scriptText);
      sampleSegs = lines.slice(0, 2).map((ln, idx) => ({ start: idx * 2.5, end: (idx + 1) * 2.5, text: ln }));
    } else if (String(recipe.subtitleCode || '').trim()) {
      sampleSegs = [
        { start: 0, end: 2.8, text: 'Sample Subtitle Preview\nПример текста субтитров' }
      ];
    }

    let subPngPath = '';
    let engineUsed = 'no-subtitle';
    let diagText = '';
    if (sampleSegs.length > 0) {
      const subCode = String(recipe.subtitleCode || '').trim().toUpperCase();
      let rawCloudItem = null;
      let slotType = 'subtitle';
      let localFontFiles = [];
      let subBaseUrl = baseUrl;
      let subCfg = {
        font_family: (payload.subtitleFontOverride && payload.subtitleFontOverride !== 'auto') ? payload.subtitleFontOverride : 'Montserrat',
        fontsize: 72, bold: true, color_text: '#FFFFFF', color_outline: '#000000', border_width: 4, pos_y: 0.72
      };
      const explicitPfOv = (recipe.subtitleStyleOverride && typeof recipe.subtitleStyleOverride === 'object' && Object.keys(recipe.subtitleStyleOverride).length > 0)
        ? recipe.subtitleStyleOverride
        : null;
      if (subCode) {
        const subRes = await svc.resolveCloudItem(recipe.subtitleUrl || baseUrl, subCode, cacheDir);
        const savedDiskPfOv = (!explicitPfOv && typeof svc.loadCloudSubtitleOverride === 'function')
          ? svc.loadCloudSubtitleOverride(cacheDir, subRes.baseUrl || recipe.subtitleUrl || baseUrl, subCode)
          : null;
        const effPfOv = explicitPfOv || savedDiskPfOv || null;
        rawCloudItem = (effPfOv && typeof svc.applySubtitleStyleOverrideToItem === 'function')
          ? svc.applySubtitleStyleOverrideToItem(subRes.item || {}, effPfOv)
          : (subRes.item || null);
        slotType = subRes.slotType || 'subtitle';
        localFontFiles = subRes.localFontFiles || [];
        subBaseUrl = subRes.baseUrl || recipe.subtitleUrl || baseUrl;
        subCfg = svc.convertCloudStyleToSubtitleConfig(rawCloudItem || subRes.item, {
          scriptText: sampleSegs[0].text,
          localFontFiles,
          forceFont: payload.subtitleFontOverride || 'auto',
          preferCyrillic: true
        });
        if (effPfOv) {
          if (effPfOv.color_text) subCfg.color_text = effPfOv.color_text;
          if (effPfOv.color_outline) subCfg.color_outline = effPfOv.color_outline;
          if (effPfOv.bg_color) { subCfg.bg_color = effPfOv.bg_color; subCfg.box_enabled = true; }
          if (Number(effPfOv.fontsize) >= 24) subCfg.fontsize = Number(effPfOv.fontsize);
          if (Number.isFinite(Number(effPfOv.border_width))) subCfg.border_width = Number(effPfOv.border_width);
        }
      } else if (explicitPfOv) {
        if (explicitPfOv.color_text) subCfg.color_text = explicitPfOv.color_text;
        if (explicitPfOv.color_outline) subCfg.color_outline = explicitPfOv.color_outline;
        if (explicitPfOv.bg_color) { subCfg.bg_color = explicitPfOv.bg_color; subCfg.box_enabled = true; }
        if (Number(explicitPfOv.fontsize) >= 24) subCfg.fontsize = Number(explicitPfOv.fontsize);
        if (Number.isFinite(Number(explicitPfOv.border_width))) subCfg.border_width = Number(explicitPfOv.border_width);
      }
      let engineScripts = null;
      if (rawCloudItem && typeof svc.ensureCloudEngineScripts === 'function') {
        try { engineScripts = await svc.ensureCloudEngineScripts(subBaseUrl, cacheDir); } catch (_) {}
      }
      const sTime = Number(sampleSegs[0].start || 0) + Math.min(0.45, Math.max(0.08, ((Number(sampleSegs[0].end) || 2) - (Number(sampleSegs[0].start) || 0)) * 0.45));
      const rRes = await renderCloudSubtitleOverlayWithElectron({
        width: pDim.w,
        height: pDim.h,
        fps: 30,
        duration: Math.max(3, Number(sampleSegs[sampleSegs.length - 1].end) || 3),
        segments: sampleSegs,
        subtitle: subCfg,
        rawCloudItem,
        slotType,
        localFontFiles,
        engineScripts,
        baseUrl: subBaseUrl,
        singleFrameOnly: true,
        sampleTimeSec: sTime,
        subtitleAdj: recipe.subtitleAdj || null,
        tempDir: tmpDir
      });
      if (rRes && rRes.ok && rRes.singleFrameDataUrl) {
        const b64 = rRes.singleFrameDataUrl.replace(/^data:image\/png;base64,/, '');
        subPngPath = path.join(tmpDir, 'sub_frame.png');
        fs.writeFileSync(subPngPath, Buffer.from(b64, 'base64'));
        engineUsed = rRes.engineUsed || 'canvas';
        diagText = rRes.diagText || '';
      }
    }

    // 2) Resolve cloud particle / border / element overlays (1st frame each)
    const ovSpecs = [
      { code: recipe.particleCode, url: recipe.particleUrl || baseUrl, adj: recipe.particleAdj || null },
      { code: recipe.borderCode, url: recipe.borderUrl || baseUrl, adj: recipe.borderAdj || null },
      { code: recipe.elementCode, url: recipe.elementUrl || baseUrl, adj: recipe.elementAdj || null }
    ].filter((x) => String(x.code || '').trim());
    const resolvedOvs = [];
    for (const oe of ovSpecs) {
      try {
        const ovRes = await svc.resolveCloudItem(oe.url, oe.code, cacheDir);
        const mediaP = ovRes.localWebmPath || ovRes.localImagePath || '';
        if (mediaP && fs.existsSync(mediaP)) {
          const spec = svc.buildCloudOverlaySpec(ovRes.item, mediaP, ovRes.slotType, oe.adj, pDim);
          if (spec) resolvedOvs.push(spec);
        }
      } catch (_) {}
    }

    // 2.5) Also include user-uploaded custom overlays in real-time single-frame preview!
    const previewCustomOvs = Array.isArray(payload.customOverlays) ? payload.customOverlays : [];
    for (const co of previewCustomOvs) {
      if (!co || !co.path || !fs.existsSync(co.path)) continue;
      const baseW = Math.max(40, Math.min(pDim.w, Number(co.w) || Math.round(pDim.w * 0.45)));
      const baseH = Math.max(40, Math.min(pDim.h, Number(co.h) || baseW));
      const sc = Math.max(0.1, Math.min(3, Number(co.scale) || 1));
      const xPos = Number.isFinite(Number(co.x)) ? Number(co.x) : Math.round((pDim.w - baseW) / 2);
      const yPos = Number.isFinite(Number(co.y)) ? Number(co.y) : Math.round((pDim.h - baseH) / 2);
      const opVal = Math.max(10, Math.min(255, Math.round((co.opacity !== undefined ? Number(co.opacity) : 100) * 2.55)));
      resolvedOvs.push({
        content: co.path,
        x: xPos,
        y: yPos,
        w: baseW,
        h: baseH,
        scale: sc,
        opacity: opVal,
        blend_mode: co.removeBlack ? 'screen' : 'source-over'
      });
    }

    // 3) Composite 1080x1920 single frame via FFmpeg
    const inputs = ['-y', '-hide_banner', '-loglevel', 'error'];
    const filters = [];
    let idx = 0;

    if (hasRealBg) {
      if (isPrimaryImage) {
        inputs.push('-i', localPrimary);
      } else {
        inputs.push('-ss', '0.6', '-i', localPrimary);
      }
      const pAutoCrop = payload.autoCropFill !== false;
      const pScaleExpr = pAutoCrop
        ? `scale=${pDim.w}:${pDim.h}:force_original_aspect_ratio=increase,crop=${pDim.w}:${pDim.h}`
        : `scale=${pDim.w}:${pDim.h}:force_original_aspect_ratio=decrease,pad=${pDim.w}:${pDim.h}:(ow-iw)/2:(oh-ih)/2:color=black`;
      const pAd = payload.antiDup || {};
      const pAdChain = [pAd.mirror ? 'hflip' : '', pAd.color ? 'eq=contrast=1.03:saturation=1.05:brightness=0.01' : ''].filter(Boolean).join(',');
      filters.push(`[${idx}:v]${pScaleExpr}${pAdChain ? ',' + pAdChain : ''},setsar=1,format=rgba[v0]`);
    } else {
      // 未选背景素材时生成暗蓝渐变底布，依然可直接可视化预览和拖拽定位字幕/粒子
      inputs.push('-f', 'lavfi', '-i', `color=c=#111827:s=${pDim.w}x${pDim.h}:d=1`);
      filters.push(`[${idx}:v]setsar=1,format=rgba[v0]`);
    }
    let cur = 'v0';
    idx++;

    let step = 0;
    for (const ov of resolvedOvs) {
      const p = ov.content;
      const isWebm = /\.webm$/i.test(p);
      if (isWebm) inputs.push('-c:v', 'libvpx-vp9', '-ss', '0.5', '-i', p);
      else inputs.push('-i', p);
      const ow = Math.max(2, Math.round((Number(ov.w) || 1080) * (Number(ov.scale) || 1)));
      const oh = Math.max(2, Math.round((Number(ov.h) || 1920) * (Number(ov.scale) || 1)));
      const cx = Math.round((Number(ov.x) || 0) + (Number(ov.w) || 1080) / 2);
      const cy = Math.round((Number(ov.y) || 0) + (Number(ov.h) || 1920) / 2);
      step++;
      const ovAlpha = Math.max(0.05, Math.min(1, (ov.opacity !== undefined ? Number(ov.opacity) : 255) / 255));
      const ovBm = String(ov.blend_mode || 'source-over').toLowerCase();
      if (ovBm === 'screen' || ovBm === 'lighter' || ovBm === 'add') {
        const ffMode = ovBm === 'screen' ? 'screen' : 'addition';
        if (ow >= pDim.w || oh >= pDim.h) {
          filters.push(`[${idx}:v]scale=${pDim.w}:${pDim.h}:force_original_aspect_ratio=increase,crop=${pDim.w}:${pDim.h},setsar=1,format=rgba,premultiply=inplace=1,format=rgb24,format=gbrp[ov${step}]`);
        } else {
          filters.push(`[${idx}:v]scale=${ow}:${oh}:force_original_aspect_ratio=decrease,setsar=1,format=rgba,premultiply=inplace=1,format=rgb24,pad=${pDim.w}:${pDim.h}:max(0\\,min(${pDim.w}-iw\\,${cx}-iw/2)):max(0\\,min(${pDim.h}-ih\\,${cy}-ih/2)):color=black,format=gbrp[ov${step}]`);
        }
        filters.push(`[${cur}]format=gbrp[bg${step}]`);
        filters.push(`[bg${step}][ov${step}]blend=all_mode=${ffMode}:all_opacity=${ovAlpha.toFixed(3)},format=rgba[vc${step}]`);
      } else {
        const alphaF = ovAlpha < 0.999 ? `,colorchannelmixer=aa=${ovAlpha.toFixed(3)}` : '';
        filters.push(`[${idx}:v]scale=${ow}:${oh}:force_original_aspect_ratio=decrease,setsar=1,format=rgba${alphaF}[ov${step}]`);
        filters.push(`[${cur}][ov${step}]overlay=x=${cx}-w/2:y=${cy}-h/2:format=auto[vc${step}]`);
      }
      cur = `vc${step}`;
      idx++;
    }

    if (subPngPath && fs.existsSync(subPngPath)) {
      inputs.push('-i', subPngPath);
      step++;
      filters.push(`[${cur}][${idx}:v]overlay=0:0:format=auto[vc${step}]`);
      cur = `vc${step}`;
      idx++;
    }

    // Optional PNG watermark
    const wm = payload.watermark || {};
    if (wm.enableImage && wm.imagePath && fs.existsSync(wm.imagePath)) {
      const wmRightX = Math.max(40, pDim.w - 280); const wmBotY = Math.max(48, pDim.h - 190); const posMap = { 'top-left': '40:48', 'top-right': `${wmRightX}:48`, 'bottom-left': `40:${wmBotY}`, 'bottom-right': `${wmRightX}:${wmBotY}` };
      const xy = posMap[wm.imagePos] || '780:48';
      inputs.push('-i', wm.imagePath);
      step++;
      filters.push(`[${idx}:v]scale=240:140:force_original_aspect_ratio=decrease,format=rgba[wm${step}]`);
      filters.push(`[${cur}][wm${step}]overlay=${xy}:format=auto[vc${step}]`);
      cur = `vc${step}`;
      idx++;
    }

    filters.push(`[${cur}]scale=${pDim.pw}:${pDim.ph},format=rgb24[outv]`);
    const outPng = path.join(tmpDir, 'preview_out.png');
    const ffArgs = [...inputs, '-filter_complex', filters.join(';'), '-map', '[outv]', '-frames:v', '1', outPng];
    const r = spawnSync(ffmpegBin, ffArgs, { encoding: 'utf8', timeout: 25000, windowsHide: true });
    if (r.status !== 0 || !fs.existsSync(outPng)) {
      return { ok: false, error: `预览合成失败：${String(r.stderr || '').slice(-220)}` };
    }
    const b64Out = fs.readFileSync(outPng).toString('base64');
    return {
      ok: true,
      dataUrl: `data:image/png;base64,${b64Out}`,
      canvasWidth: pDim.w,
      canvasHeight: pDim.h,
      engineUsed,
      diagText
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  }
});

// ===== ⏱ 字幕时间轴预览与微调数据生成 (v0.16.82) =====
ipcMain.handle('cloud:detectLocalWhisper', async () => {
  try {
    const svc = getCloudWorkbenchService();
    if (typeof svc.detectLocalWhisperEnvironment === 'function') {
      return { ok: true, ...svc.detectLocalWhisperEnvironment() };
    }
    return { ok: false, available: false, error: '当前内核不支持本机 Whisper 检测' };
  } catch (err) {
    return { ok: false, available: false, error: err.message || String(err) };
  }
});


ipcMain.handle('cloud:preAlignAndCrossMatchRows', async (_event, payload = {}) => {
  try {
    const svc = getCloudWorkbenchService();
    const rawRows = Array.isArray(payload.rows) ? payload.rows : [];
    if (rawRows.length === 0) return { ok: false, error: '没有可预对齐的任务行' };
    const prepared = [];
    for (let i = 0; i < rawRows.length; i += 1) {
      const r = rawRows[i] || {};
      let refMedia = String(r.audioPath || '').trim();
      if (refMedia && /^https?:\/\//i.test(refMedia)) {
        try { refMedia = await downloadRemoteCloudMedia(refMedia, 'audio'); } catch (_) { refMedia = ''; }
      }
      if (!refMedia) {
        const poolVids = Array.isArray(r.bgClipPool) ? r.bgClipPool.map((c) => (typeof c === 'string' ? c : c?.path)).filter(Boolean) : [];
        const vidCand = String(r.videoPath || poolVids.find((p) => !/\.(jpg|jpeg|png|webp|bmp)$/i.test(p)) || '').trim();
        if (vidCand) {
          let lv = vidCand;
          if (/^https?:\/\//i.test(lv)) {
            try { lv = await downloadRemoteCloudMedia(lv, 'video'); } catch (_) { lv = ''; }
          }
          if (lv && fs.existsSync(lv) && typeof svc.probeHasAudioStream === 'function' && svc.probeHasAudioStream(lv)) {
            refMedia = lv;
          }
        }
      }
      prepared.push({
        id: r.id,
        displayIndex: r.displayIndex || (i + 1),
        resolvedAudioPath: refMedia,
        scriptText: String(r.scriptText || '').trim(),
        zhScriptText: String(r.zhScriptText || '').trim(),
        srtPath: String(r.srtPath || '').trim()
      });
    }
    const rt = loadStudioRuntimeSettings();
    const whisperCfg = payload.whisperCfg || rt.whisperAlign || { mode: 'offline', apiPool: [] };
    return await svc.crossMatchAndPreAlignRows(prepared, {
      whisperCfg,
      allowCrossMatch: payload.allowCrossMatch !== false
    });
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('cloud:previewAlignedSegments', async (_event, payload = {}) => {
  try {
    const svc = getCloudWorkbenchService();
    const scriptText = String(payload.scriptText || '').trim();
    const srtPath = String(payload.srtPath || '').trim();
    if (srtPath && fs.existsSync(srtPath)) {
      const segs = svc.parseSrtFileToSegments(srtPath);
      return { ok: true, segments: segs, method: 'srt' };
    }
    if (!scriptText) return { ok: false, error: '当前行没有文案内容' };
    let alignSourceLabel = '时长估算';
    let refMedia = String(payload.audioPath || '').trim();
    if (refMedia) {
      alignSourceLabel = '🎙️ 人声配音';
      if (/^https?:\/\//i.test(refMedia)) {
        try { refMedia = await downloadRemoteCloudMedia(refMedia, 'audio'); } catch (_) { refMedia = ''; }
      }
    }
    if (!refMedia) {
      const poolVids = Array.isArray(payload.bgClipPool)
        ? payload.bgClipPool.map((c) => (typeof c === 'string' ? c : c?.path)).filter(Boolean)
        : [];
      const vidCand = String(payload.videoPath || poolVids.find((p) => !/\.(jpg|jpeg|png|webp|bmp)$/i.test(p)) || '').trim();
      if (vidCand) {
        let localVid = vidCand;
        if (/^https?:\/\//i.test(localVid)) {
          try { localVid = await downloadRemoteCloudMedia(localVid, 'video'); } catch (_) { localVid = ''; }
        }
        if (localVid && fs.existsSync(localVid) && typeof svc.probeHasAudioStream === 'function' && svc.probeHasAudioStream(localVid)) {
          refMedia = localVid;
          alignSourceLabel = '🎬 视频原声';
        }
      }
    }
    const rt = loadStudioRuntimeSettings();
    const whisperCfg = rt.whisperAlign || { mode: 'offline' };
    let whisperWarn = '';
    if (refMedia && whisperCfg.mode && whisperCfg.mode !== 'offline' && typeof svc.alignScriptWithWhisper === 'function') {
      try {
        const w = await svc.alignScriptWithWhisper(scriptText, refMedia, { whisperCfg });
        if (w && Array.isArray(w.segments) && w.segments.length > 0) {
          return { ok: true, segments: w.segments, duration: w.duration, method: `${alignSourceLabel} · Whisper (${whisperCfg.mode})` };
        }
        whisperWarn = w?.error || `Whisper (${whisperCfg.mode}) 未返回有效词时间`;
      } catch (e) {
        whisperWarn = e?.message || String(e);
      }
    } else if (!refMedia && whisperCfg.mode && whisperCfg.mode !== 'offline') {
      whisperWarn = '当前行未检测到人声配音或含音轨视频，已改用时长估算';
    }
    const gen = svc.generateSegmentsFromPlainText(scriptText, refMedia, { targetDuration: Number(payload.durationSec) || 0 });
    const methodLabel = `${alignSourceLabel} · ${gen.alignedBySilence ? '停顿智能吸附' : '音节权重'}${whisperWarn ? `（⚠️ ${whisperWarn}）` : ''}`;
    return { ok: true, segments: gen.segments || [], duration: gen.duration || 0, method: methodLabel, warning: whisperWarn };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('cache:getStats', () => {
  const buckets = getCacheBucketDirs().map((b) => {
    const stat = scanDirBytesAndCount(b.dir);
    return { ...b, ...stat };
  });
  const totalBytes = buckets.reduce((a, b) => a + b.bytes, 0);
  const totalFiles = buckets.reduce((a, b) => a + b.files, 0);
  return { ok: true, buckets, totalBytes, totalFiles };
});

ipcMain.handle('cache:clean', (_event, payload = {}) => {
  const olderThanDays = Number(payload?.olderThanDays ?? 7);
  const cutoffMs = olderThanDays > 0 ? (Date.now() - olderThanDays * 24 * 3600 * 1000) : Infinity;
  let removedFiles = 0;
  let freedBytes = 0;

  const cleanDir = (d) => {
    if (!d || !fs.existsSync(d)) return;
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const ent of ents) {
      const full = path.join(d, ent.name);
      try {
        if (ent.isDirectory()) {
          cleanDir(full);
        } else if (ent.isFile()) {
          const st = fs.statSync(full);
          if (olderThanDays <= 0 || st.mtimeMs < cutoffMs) {
            freedBytes += st.size || 0;
            fs.unlinkSync(full);
            removedFiles += 1;
          }
        }
      } catch (_) {}
    }
  };

  for (const b of getCacheBucketDirs()) {
    cleanDir(b.dir);
  }
  return { ok: true, removedFiles, freedBytes };
});

// ===== 💾 配置与收藏全量一键同步备份 / 恢复 (v0.16.82) =====
ipcMain.handle('configBackup:exportAll', async () => {
  try {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: '导出 Velo X 全量配置与收藏预设备份 (.json)',
      defaultPath: `VeloX-全量配置与收藏备份-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON 备份文件', extensions: ['json'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };

    const readJsonSafe = (fp) => {
      try { return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : null; } catch (_) { return null; }
    };
    const bundle = {
      schema: 'velox-full-backup-v1',
      version: app.getVersion(),
      exportedAt: new Date().toISOString(),
      workspaceState: readJsonSafe(DATA_FILE),
      cloudWorkbenchState: readJsonSafe(CLOUD_WORKBENCH_STATE_FILE()),
      studioSettings: loadStudioRuntimeSettings(),
      batchEngineConfig: (() => {
        const be = loadBatchEngineData();
        return { ...be, tasks: [] }; // 不打包历史任务明细，只保配置
      })()
    };
    fs.writeFileSync(res.filePath, JSON.stringify(bundle, null, 2), 'utf8');
    return { ok: true, filePath: res.filePath };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('configBackup:importAll', async () => {
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择 Velo X 全量配置备份文件 (.json)',
      properties: ['openFile'],
      filters: [{ name: 'JSON 备份文件', extensions: ['json'] }]
    });
    if (res.canceled || !res.filePaths?.[0]) return { ok: false, canceled: true };
    const bundle = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf8'));
    if (!bundle || typeof bundle !== 'object') return { ok: false, error: '无效的备份文件' };

    let restored = [];
    if (bundle.workspaceState && typeof bundle.workspaceState === 'object') {
      saveState(bundle.workspaceState);
      restored.push('团队/号池/话术/审批规则');
    }
    if (bundle.cloudWorkbenchState && typeof bundle.cloudWorkbenchState === 'object') {
      fs.writeFileSync(CLOUD_WORKBENCH_STATE_FILE(), JSON.stringify(bundle.cloudWorkbenchState, null, 2), 'utf8');
      restored.push('压制工作台与收藏预设库');
    }
    if (bundle.studioSettings && typeof bundle.studioSettings === 'object') {
      saveStudioRuntimeSettings(bundle.studioSettings);
      restored.push('并发/Whisper/手机告警/定时设置');
    }
    if (bundle.batchEngineConfig && typeof bundle.batchEngineConfig === 'object') {
      const curBe = loadBatchEngineData();
      saveBatchEngineData({ ...curBe, ...bundle.batchEngineConfig, tasks: curBe.tasks || [] });
      restored.push('批量云表配置');
    }
    return { ok: true, restored };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('studio:scanPresetDir', async (_event, payload) => {
  try {
    const presetDir = String(payload?.presetDir || '').trim();
    if (!presetDir || !fs.existsSync(presetDir)) return { ok: true, presets: [] };
    const entries = fs.readdirSync(presetDir, { withFileTypes: true });
    const presets = [];

    const extractLayers = (obj) => {
      const rawArr = Array.isArray(obj?.overlays)
        ? obj.overlays
        : (Array.isArray(obj?.layers) ? obj.layers : (Array.isArray(obj?.items) ? obj.items : []));
      return rawArr
        .filter((ly) => ly && typeof ly === 'object' && ly.disabled !== true)
        .map((ly) => {
          const copy = { ...ly };
          // Fallback to _mediaCheckedResolved if content file:// path is missing
          if (copy.content && typeof copy.content === 'string') {
            const cleaned = cleanMediaPath(copy.content);
            if (cleaned && !fs.existsSync(cleaned)) {
              const fb = copy._mediaCheckedResolved || copy._mediaCheckedPath;
              if (fb && fs.existsSync(fb)) copy.content = fb;
            }
          }
          return copy;
        });
    };

    const pushPresetObj = (id, name, obj, fullPath, fileName, isBundle) => {
      if (!obj || typeof obj !== 'object') return;
      const hasSubObj = obj.subtitle && typeof obj.subtitle === 'object';
      const overlays = extractLayers(obj);
      const isPureOverlay = overlays.length > 0 && !hasSubObj && !obj.font_family;
      presets.push({
        id,
        name: String(name || obj.name || obj.presetName || '未命名预设').trim(),
        filePath: fullPath,
        fileName,
        isBundle,
        width: obj.width || 1080,
        height: obj.height || 1920,
        fps: obj.fps || 30,
        motion: obj.motion || 'none',
        durationMode: obj.durationMode || (isPureOverlay ? 'fixed' : 'audio'),
        fixedDuration: obj.fixedDuration || 8,
        formMode: obj.formMode || (isPureOverlay ? 'poster_audio_overlay' : 'video_voice_sub_bgm'),
        subtitle: hasSubObj ? obj.subtitle : (isPureOverlay ? {} : obj),
        overlays
      });
    };

    for (const ent of entries) {
      if (!ent.isFile()) continue;
      if (!ent.name.toLowerCase().endsWith('.json') || ent.name.startsWith('.')) continue;
      const fullPath = path.join(presetDir, ent.name);
      const baseName = ent.name.replace(/\.json$/i, '');
      try {
        const raw = fs.readFileSync(fullPath, 'utf8');
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object') continue;

        if (data.presets && typeof data.presets === 'object' && !Array.isArray(data.presets)) {
          // Case A: { presets: { "name": {...} } }
          for (const [k, v] of Object.entries(data.presets)) {
            pushPresetObj(`dir_${baseName}_${k}`, k, v, fullPath, ent.name, true);
          }
        } else if (Array.isArray(data)) {
          // Case B: [ {...}, {...} ]
          data.forEach((v, idx) => {
            pushPresetObj(`dir_${baseName}_${idx}`, v?.name || v?.presetName || `${baseName}_${idx + 1}`, v, fullPath, ent.name, true);
          });
        } else if (
          !Array.isArray(data.overlays) &&
          !Array.isArray(data.layers) &&
          !Array.isArray(data.items) &&
          !data.subtitle &&
          !data.font_family &&
          Object.keys(data).length > 0 &&
          Object.values(data).some((v) => v && typeof v === 'object' && (Array.isArray(v.layers) || Array.isArray(v.overlays) || v.subtitle))
        ) {
          // Case C: VideoKit keyed overlay preset export { "光效粒子": { layers: [...] } }
          const entriesList = Object.entries(data);
          const singleKey = entriesList.length === 1;
          for (const [k, v] of entriesList) {
            if (!v || typeof v !== 'object') continue;
            pushPresetObj(singleKey ? `dir_${baseName}` : `dir_${baseName}_${k}`, v.name || k || baseName, v, fullPath, ent.name, !singleKey);
          }
        } else {
          // Case D: Single flat VideoKit preset JSON
          pushPresetObj(`dir_${baseName}`, data.name || data.presetName || baseName, data, fullPath, ent.name, false);
        }
      } catch (e) {
        console.warn('[Velo PresetDir] skip invalid json:', ent.name, e.message);
      }
    }
    return { ok: true, presets };
  } catch (err) {
    return { ok: false, error: err.message, presets: [] };
  }
});

ipcMain.handle('studio:renamePresetFile', async (_event, payload) => {
  try {
    const filePath = String(payload?.filePath || '').trim();
    const newName = String(payload?.newName || '').trim().replace(/[\\/:*?"<>|]/g, '_');
    if (!filePath || !fs.existsSync(filePath) || !newName) return { ok: false, error: '参数无效' };
    const raw = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(raw);
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      data.name = newName;
      if (data.presetName !== undefined) data.presetName = newName;
    }
    const newPath = path.join(path.dirname(filePath), `${newName}.json`);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    if (newPath !== filePath) {
      fs.renameSync(filePath, newPath);
    }
    return { ok: true, newPath, newName };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('studio:pollDropbox', async (_event, payload) => {
  try {
    const watchDir = String(payload?.watchDir || '').trim();
    if (!watchDir || !fs.existsSync(watchDir)) return { ok: true, items: [], failed: [] };
    const entries = fs.readdirSync(watchDir, { withFileTypes: true });
    const doneDir = path.join(watchDir, '已入队');
    const failDir = path.join(watchDir, '失败');
    const items = [];
    const failed = [];
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      if (!ent.name.toLowerCase().endsWith('.json') || ent.name.startsWith('.')) continue;
      const fullPath = path.join(watchDir, ent.name);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      try {
        const raw = fs.readFileSync(fullPath, 'utf8');
        if (!raw || !raw.trim()) continue;
        // Validate JSON syntax before moving to 已入队
        const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
        JSON.parse(cleaned);
        if (!fs.existsSync(doneDir)) fs.mkdirSync(doneDir, { recursive: true });
        const destPath = path.join(doneDir, `${stamp}_${ent.name}`);
        fs.renameSync(fullPath, destPath);
        items.push({ filename: ent.name, content: cleaned, movedPath: destPath });
      } catch (fileErr) {
        try {
          if (!fs.existsSync(failDir)) fs.mkdirSync(failDir, { recursive: true });
          const failDest = path.join(failDir, `${stamp}_${ent.name}`);
          fs.renameSync(fullPath, failDest);
          fs.writeFileSync(`${failDest}.error.txt`, `解析失败: ${fileErr.message}\n时间: ${new Date().toLocaleString()}`, 'utf8');
          failed.push({ filename: ent.name, error: fileErr.message });
        } catch (_) {}
      }
    }
    return { ok: true, items, failed };
  } catch (err) {
    return { ok: false, error: err.message, items: [], failed: [] };
  }
});



/* ============================================================================
 * 🚀 Velo X v0.16.82 原生辅助接口（Mac Dock 红点 / Win 任务栏提醒 / 播放定位 / 选图试压）
 * ============================================================================ */
ipcMain.handle('app:setBadgeCount', (_event, count) => {
  try {
    const n = Math.max(0, Number(count) || 0);
    if (process.platform === 'darwin' && app.dock) {
      app.dock.setBadge(n > 0 ? String(n) : '');
    } else if (mainWindow && !mainWindow.isDestroyed()) {
      if (typeof app.setBadgeCount === 'function') {
        try { app.setBadgeCount(n); } catch (_) {}
      }
      if (n > 0 && !mainWindow.isFocused()) {
        try { mainWindow.flashFrame(true); } catch (_) {}
      } else if (n === 0) {
        try { mainWindow.flashFrame(false); } catch (_) {}
      }
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('shell:openPath', async (_event, filePath) => {
  try {
    const p = String(filePath || '').trim();
    if (!p || !fs.existsSync(p)) return { ok: false, error: '文件不存在' };
    const errStr = await shell.openPath(p);
    return errStr ? { ok: false, error: errStr } : { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('shell:showItemInFolder', (_event, filePath) => {
  try {
    const p = String(filePath || '').trim();
    if (!p || !fs.existsSync(p)) return { ok: false, error: '文件不存在' };
    shell.showItemInFolder(p);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('studio:pickMediaFile', async () => {
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择用于试压的海报图片或视频素材',
      properties: ['openFile'],
      filters: [
        { name: '图片与视频素材', extensions: ['png', 'jpg', 'jpeg', 'webp', 'mp4', 'mov', 'mkv'] }
      ]
    });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, filePath: res.filePaths[0] };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});


/* ============================================================================
 * 🤖 Velo X v0.16.82: 全闭环本地自动化控制引擎（127.0.0.1 HTTP API + 审计 + 限流 + 异步任务）
 * 供 Antigravity（MCP / HTTP）与本地定时脚本安全、实时接管团队任务
 * ============================================================================ */
let localControlServer = null;
const DEFAULT_LOCAL_CONTROL_PERMISSIONS = {
  readStatus: true,        // 读取团队/组长/号池实时状态 (/api/status)
  readHistory: true,       // 读取组员与组长聊天记录 (/api/account/:name/history)
  readQueues: true,        // 查看生图队列、压制队列与任务进度 (/api/draw/queue, /api/studio/queue, /api/jobs/:id)
  readAudit: true,         // 读取 API 审计日志 (/api/audit)
  accountWakeSync: true,   // 唤醒窗口与抓取最新消息 (/api/account/wake, /api/account/sync)
  accountState: true,      // 消除红点与切换休息状态 (/api/account/mark-read, /api/account/rest)
  sendSingle: true,        // 给指定组员单发消息 (/api/send 单目标)
  sendLeader: false,       // 给「组长 Muse」发消息（高风险·默认关闭，需用户主动打开）
  sendBulk: false,         // 批量群发消息与群发生图规范（高风险·默认关闭，需用户主动打开）
  drawEnqueue: true,       // 派单入队生图/生视频与重跑失败图 (/api/draw/enqueue, /api/draw/retry-failed)
  poolAction: false,       // 管理共享号池状态/冷却（高风险·默认关闭）
  studioRender: true,      // 启动压制任务、重试与续跑 (/api/studio/render, /retry, /resume)
  studioClear: false,      // 清空压制队列（高风险·默认关闭）
  readMuseMedia: true,     // 扫描组员/组长对话框中的视频与图片列表
  downloadMuseMedia: true, // 下载组员/组长对话框中制作完成的视频与图片
  elevenlabsTts: true,     // 调用 ElevenLabs 配音预设、查额度与生成音频
  batchEngineControl: true,// 控制云端批量任务表引擎
  smartPressManage: true   // 读写智能压制工作台任务行与参数
};

function normalizeLocalControlPermissions(raw = {}) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const out = {};
  for (const k of Object.keys(DEFAULT_LOCAL_CONTROL_PERMISSIONS)) {
    out[k] = src[k] !== undefined ? Boolean(src[k]) : DEFAULT_LOCAL_CONTROL_PERMISSIONS[k];
  }
  return out;
}

let localControlConfig = {
  enabled: true,
  port: 17890,
  token: '',
  paused: false,
  rateLimitPer5Min: 3,
  permissions: { ...DEFAULT_LOCAL_CONTROL_PERMISSIONS }
};
let localControlServerStatus = {
  listening: false,
  port: 17890,
  error: '',
  startedAt: ''
};
const pendingBridgeCommands = new Map();
const localControlAuditLog = []; // max 100 entries
const asyncApiJobs = new Map(); // jobId -> { id, status, type, total, done, okCount, failCount, results, createdAt, updatedAt }

function pushAuditEntry(method, pathname, summary, ok, statusCode, error = '') {
  const entry = {
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    method,
    path: pathname,
    summary: String(summary || '').slice(0, 140),
    ok: Boolean(ok),
    statusCode: Number(statusCode || 200),
    error: String(error || '').slice(0, 160)
  };
  localControlAuditLog.unshift(entry);
  if (localControlAuditLog.length > 100) localControlAuditLog.length = 100;
}

function notifyLocalControlStatusChanged() {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('localControl:statusChanged', {
        ...localControlConfig,
        serverStatus: localControlServerStatus
      });
    }
  } catch (_) {}
}

function getMcpScriptPath() {
  const candidate = path.join(__dirname, 'mcp', 'velox-mcp.js');
  if (candidate.includes('app.asar') && !candidate.includes('app.asar.unpacked')) {
    const unpacked = candidate.replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(unpacked)) return unpacked;
  }
  return candidate;
}

function getLocalControlConfigFile() {
  return path.join(app.getPath('userData'), 'local-control.json');
}

function writeLocalControlConfigFile(cfgObj) {
  try {
    fs.writeFileSync(getLocalControlConfigFile(), JSON.stringify(cfgObj, null, 2), 'utf8');
  } catch (_) {}
}

function ensureLocalControlConfig() {
  try {
    if (localControlConfig && localControlConfig.token) {
      return localControlConfig;
    }
    let lc = null;
    const lcFile = getLocalControlConfigFile();
    if (fs.existsSync(lcFile)) {
      try {
        lc = JSON.parse(fs.readFileSync(lcFile, 'utf8'));
      } catch (_) {}
    }
    if (!lc || !lc.token) {
      const st = loadState();
      if (st?.localControl?.token) lc = st.localControl;
    }
    lc = lc || {};
    let token = String(lc.token || '').trim();
    if (!token) {
      token = 'vx_' + cryptoRandomHex(16);
    }
    localControlConfig = {
      enabled: lc.enabled !== false,
      port: Math.max(1024, Math.min(65535, Number(lc.port) || 17890)),
      token,
      paused: Boolean(lc.paused),
      rateLimitPer5Min: Math.max(1, Math.min(30, Number(lc.rateLimitPer5Min) || 3)),
      permissions: normalizeLocalControlPermissions(lc.permissions)
    };
    writeLocalControlConfigFile(localControlConfig);
  } catch (_) {
    if (!localControlConfig.token) {
      localControlConfig.token = 'vx_' + cryptoRandomHex(16);
    }
  }
  return localControlConfig;
}

function cryptoRandomHex(bytesLen = 16) {
  try {
    return require('crypto').randomBytes(bytesLen).toString('hex');
  } catch (_) {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

function sendRendererBridgeCommand(action, payload = {}, timeoutMs = 45000) {
  return new Promise((resolve) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      resolve({ ok: false, error: 'Velo X 主窗口未就绪' });
      return;
    }
    const reqId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const timer = setTimeout(() => {
      pendingBridgeCommands.delete(reqId);
      resolve({ ok: false, error: '执行超时（主界面未响应）' });
    }, timeoutMs);

    pendingBridgeCommands.set(reqId, (result) => {
      clearTimeout(timer);
      pendingBridgeCommands.delete(reqId);
      resolve(result || { ok: true });
    });

    mainWindow.webContents.send('localControl:exec', { reqId, action, payload });
  });
}

ipcMain.on('localControl:result', (_event, data = {}) => {
  const cb = pendingBridgeCommands.get(data.reqId);
  if (cb) cb(data.result);
});

ipcMain.on('localControl:jobProgress', (_event, data = {}) => {
  if (!data || !data.jobId) return;
  const existing = asyncApiJobs.get(data.jobId);
  if (!existing) return;
  Object.assign(existing, data.patch || {}, { updatedAt: new Date().toISOString() });
});

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) req.destroy();
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJsonRes(res, statusCode, obj) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(obj, null, 2));
}

function buildDiskFallbackStatus() {
  const st = loadState();
  const groups = st.groups || [];
  const groupMap = Object.fromEntries(groups.map((g) => [g.id, g.name]));
  const now = Date.now();
  const accounts = (st.accounts || []).map((a) => ({
    id: a.id,
    name: a.name,
    groupId: a.groupId,
    groupName: groupMap[a.groupId] || a.groupId,
    status: a.status || 'idle',
    isAwake: false,
    resting: Boolean(a.resting),
    hasUnread: Boolean(a.hasUnread),
    latestMessage: a.latestMessage || '',
    latestTime: a.latestTime || '',
    latestDate: a.latestDate || ''
  }));
  const pool = (st.chatgptBridge?.pool || []).map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category || '免费号',
    status: p.cooldownUntil && p.cooldownUntil > now ? 'cooldown' : (p.status || 'available'),
    cooldownUntil: p.cooldownUntil || 0,
    usedCount: Number(p.usedCount || 0)
  }));
  return {
    ok: true,
    source: 'disk_fallback',
    paused: Boolean(localControlConfig.paused),
    timestamp: new Date().toISOString(),
    summary: {
      totalMembers: accounts.length,
      unreadCount: accounts.filter((a) => a.hasUnread && !a.resting).length,
      restingCount: accounts.filter((a) => a.resting).length,
      poolTotal: pool.length,
      poolAvailable: pool.filter((p) => p.status === 'available').length
    },
    leader: {
      id: st.leader?.id || 'leader-main',
      name: st.leader?.name || '组长 Muse',
      latestMessage: st.leader?.latestMessage || '',
      latestTime: st.leader?.latestTime || ''
    },
    groups,
    accounts,
    chatgptPool: pool
  };
}

function startLocalControlServer() {
  const cfg = ensureLocalControlConfig();
  if (localControlServer) {
    try { localControlServer.close(); } catch (_) {}
    localControlServer = null;
  }
  localControlServerStatus = { listening: false, port: cfg.port, error: '', startedAt: '' };
  if (!cfg.enabled) {
    notifyLocalControlStatusChanged();
    return;
  }

  localControlServer = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Velo-Token, X-Velo-Client',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
      });
      res.end();
      return;
    }

    const urlObj = new URL(req.url || '/', `http://127.0.0.1:${cfg.port}`);
    const pathname = urlObj.pathname;

    

    const authHeader = String(req.headers['authorization'] || '');
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const providedToken = String(
      req.headers['x-velo-token'] || bearer || urlObj.searchParams.get('token') || ''
    ).trim();

    if (providedToken !== localControlConfig.token) {
      pushAuditEntry(req.method, pathname, '鉴权失败', false, 401, 'Invalid token');
      return sendJsonRes(res, 401, {
        ok: false,
        error: 'Unauthorized: 缺少或无效的 X-Velo-Token'
      });
    }

    // 暂停 AI 接管保护：拦截所有 POST 写操作，允许 GET 只读查询
    if (req.method === 'POST' && localControlConfig.paused) {
      pushAuditEntry(req.method, pathname, '已拦截（AI接管暂停中）', false, 423, 'Paused by user');
      return sendJsonRes(res, 423, {
        ok: false,
        paused: true,
        error: 'AI 接管已暂停（只读模式），请在 Velo X 顶部或本地接口弹窗中恢复后再执行写操作'
      });
    }

    try {
      const perms = normalizeLocalControlPermissions(localControlConfig.permissions);
      const requirePerm = (permKey, permLabel) => {
        if (perms[permKey]) return true;
        const msg = `权限未开启：用户未授权 Antigravity 执行「${permLabel}」，请在 Velo X「本地接口 / Antigravity」中手动开启该权限`;
        pushAuditEntry(req.method, pathname, `🚫 权限拦截 (${permLabel})`, false, 403, permKey);
        sendJsonRes(res, 403, { ok: false, forbidden: true, permission: permKey, error: msg });
        return false;
      };

      // ===== GET 只读感知接口 =====
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJsonRes(res, 200, {
          ok: true,
          service: 'Velo X Local Control',
          version: '0.16.82',
          port: cfg.port,
          paused: Boolean(localControlConfig.paused),
          permissions: perms
        });
      }

      if (req.method === 'GET' && pathname === '/api/permissions') {
        return sendJsonRes(res, 200, {
          ok: true,
          paused: Boolean(localControlConfig.paused),
          permissions: perms
        });
      }

      if (req.method === 'GET' && pathname === '/api/status') {
        if (!requirePerm('readStatus', '读取团队实时状态')) return;
        const live = await sendRendererBridgeCommand('getLiveStatus', {}, 8000);
        const data = live && live.ok ? { ...live, paused: Boolean(localControlConfig.paused) } : buildDiskFallbackStatus();
        pushAuditEntry('GET', pathname, `成员 ${data.summary?.totalMembers || 0} / 未读 ${data.summary?.unreadCount || 0}`, true, 200);
        return sendJsonRes(res, 200, data);
      }

      const histMatch = pathname.match(/^\/api\/account\/([^/]+)\/history$/);
      if (req.method === 'GET' && histMatch) {
        if (!requirePerm('readHistory', '读取聊天记录')) return;
        const target = decodeURIComponent(histMatch[1]);
        const limit = Math.max(1, Math.min(30, Number(urlObj.searchParams.get('limit')) || 15));
        const result = await sendRendererBridgeCommand('getAccountHistory', { target, limit }, 10000);
        pushAuditEntry('GET', pathname, `查看 ${target} 历史 (${limit}条)`, Boolean(result?.ok), result?.ok ? 200 : 404, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 404, result);
      }

      if (req.method === 'GET' && pathname === '/api/draw/queue') {
        if (!requirePerm('readQueues', '查看生图队列')) return;
        const result = await sendRendererBridgeCommand('getDrawQueue', {}, 8000);
        pushAuditEntry('GET', pathname, `运行 ${result?.runningCount || 0} / 排队 ${result?.waitingCount || 0} / 失败 ${result?.failedCount || 0}`, Boolean(result?.ok), 200);
        return sendJsonRes(res, result?.ok ? 200 : 500, result);
      }

      if (req.method === 'GET' && pathname === '/api/studio/queue') {
        if (!requirePerm('readQueues', '查看压制队列')) return;
        const result = await sendRendererBridgeCommand('getStudioQueue', {}, 8000);
        pushAuditEntry('GET', pathname, '查看压制队列', Boolean(result?.ok), 200);
        return sendJsonRes(res, result?.ok ? 200 : 500, result);
      }

      const jobMatch = pathname.match(/^\/api\/jobs\/([^/]+)$/);
      if (req.method === 'GET' && jobMatch) {
        if (!requirePerm('readQueues', '查询任务进度')) return;
        const jobId = decodeURIComponent(jobMatch[1]);
        const job = asyncApiJobs.get(jobId);
        if (!job) return sendJsonRes(res, 404, { ok: false, error: `未找到任务: ${jobId}` });
        return sendJsonRes(res, 200, { ok: true, job });
      }

      if (req.method === 'GET' && pathname === '/api/audit') {
        if (!requirePerm('readAudit', '读取审计日志')) return;
        return sendJsonRes(res, 200, { ok: true, count: localControlAuditLog.length, logs: localControlAuditLog });
      }

      // ===== POST 执行操作接口 =====
      if (req.method === 'POST' && pathname === '/api/account/wake') {
        if (!requirePerm('accountWakeSync', '唤醒账号窗口')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('wakeAccount', body, 20000);
        pushAuditEntry('POST', pathname, `唤醒 ${body.target || body.group || '指定账号'}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      if (req.method === 'POST' && pathname === '/api/account/sync') {
        if (!requirePerm('accountWakeSync', '同步抓取消息')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('syncAccount', body, 35000);
        pushAuditEntry('POST', pathname, `同步 ${body.all ? '全部已唤醒' : (body.target || body.group || '')}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      if (req.method === 'POST' && pathname === '/api/account/mark-read') {
        if (!requirePerm('accountState', '消除未读红点')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('markRead', body, 10000);
        pushAuditEntry('POST', pathname, `消红点 ${body.all ? '全部' : (body.target || '')}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      if (req.method === 'POST' && pathname === '/api/account/rest') {
        if (!requirePerm('accountState', '切换休息状态')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('setRest', body, 10000);
        pushAuditEntry('POST', pathname, `${body.target || ''} -> ${body.resting ? '休息中' : '恢复工作'}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      if (req.method === 'POST' && pathname === '/api/send') {
        const body = await readJsonBody(req);
        body._rateLimitPer5Min = localControlConfig.rateLimitPer5Min;

        // 精细化权限判断：区分「批量群发」「给组长发消息」「给组员单发消息」
        const isBulk = Boolean(body.group || body.groupId || (Array.isArray(body.targets) && body.targets.length > 1));
        if (isBulk) {
          if (!requirePerm('sendBulk', '批量群发消息')) return;
        } else {
          const tKey = String(body.target || body.targetId || body.name || '').trim();
          const stNow = loadState();
          const leaderId = String(stNow?.leader?.id || 'leader-main');
          const leaderName = String(stNow?.leader?.name || '').trim().toLowerCase();
          const isToLeader = Boolean(
            tKey.toLowerCase() === 'leader' ||
            tKey === leaderId ||
            (leaderName && tKey.toLowerCase() === leaderName)
          );
          if (isToLeader) {
            if (!requirePerm('sendLeader', '给「组长 Muse」发消息')) return;
          } else {
            if (!requirePerm('sendSingle', '给指定组员单发消息')) return;
          }
        }
        if (isBulk) {
          const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          asyncApiJobs.set(jobId, {
            id: jobId,
            type: 'bulk_send',
            status: 'running',
            total: 0,
            done: 0,
            okCount: 0,
            failCount: 0,
            results: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
          // 控制最多缓存 50 个历史 job
          if (asyncApiJobs.size > 50) {
            const firstKey = asyncApiJobs.keys().next().value;
            asyncApiJobs.delete(firstKey);
          }
          body._jobId = jobId;
          const startRes = await sendRendererBridgeCommand('send', body, 15000);
          if (!startRes || !startRes.ok) {
            asyncApiJobs.delete(jobId);
            pushAuditEntry('POST', pathname, `群发失败 (${body.group || body.groupId || ''})`, false, 400, startRes?.error);
            return sendJsonRes(res, 400, startRes || { ok: false, error: '群发启动失败' });
          }
          pushAuditEntry('POST', pathname, `异步群发 ${body.group || body.groupId || '多目标'} (${startRes.total || 0}人)`, true, 202);
          return sendJsonRes(res, 202, { ...startRes, jobId, pollUrl: `/api/jobs/${jobId}` });
        }

        const result = await sendRendererBridgeCommand('send', body, 60000);
        pushAuditEntry('POST', pathname, `发给 ${body.target || body.targetId || ''}: ${String(body.text || '').slice(0, 30)}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error || result?.reason);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      if (req.method === 'POST' && pathname === '/api/broadcast-draw-rule') {
        if (!requirePerm('sendBulk', '群发生图规范')) return;
        const body = await readJsonBody(req);
        const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        asyncApiJobs.set(jobId, {
          id: jobId,
          type: 'broadcast_draw_rule',
          status: 'running',
          total: 0,
          done: 0,
          okCount: 0,
          failCount: 0,
          results: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        body._jobId = jobId;
        const result = await sendRendererBridgeCommand('broadcastDrawRule', body, 15000);
        pushAuditEntry('POST', pathname, `群发生图规范 (${result?.total || 0}人)`, Boolean(result?.ok), result?.ok ? 202 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 202 : 400, { ...result, jobId, pollUrl: `/api/jobs/${jobId}` });
      }

      if (req.method === 'POST' && pathname === '/api/draw/enqueue') {
        if (!requirePerm('drawEnqueue', '派单生图/生视频')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('drawEnqueue', body, 15000);
        pushAuditEntry('POST', pathname, `入队生图 [${body.target || ''}] ${body.filename || ''}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      if (req.method === 'POST' && pathname === '/api/draw/retry-failed') {
        if (!requirePerm('drawEnqueue', '重跑失败生图')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('drawRetryFailed', body, 15000);
        pushAuditEntry('POST', pathname, `重跑失败图 ${body.taskId || '全部'}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      if (req.method === 'POST' && pathname === '/api/pool/action') {
        if (!requirePerm('poolAction', '管理共享号池')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('poolAction', body, 20000);
        pushAuditEntry('POST', pathname, `号池操作 ${body.action || 'reset_expired'}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      if (req.method === 'POST' && pathname === '/api/studio/retry') {
        if (!requirePerm('studioRender', '重试压制任务')) return;
        ensureStudioQueueLoaded();
        const body = await readJsonBody(req);
        const jobId = String(body.jobId || '').trim();
        const job = studioQueue.find((j) => j.id === jobId);
        if (!job) return sendJsonRes(res, 404, { ok: false, error: '未找到任务' });
        if (job.status === 'running') return sendJsonRes(res, 400, { ok: false, error: '任务正在压制中' });
        job.status = 'queued';
        job.progress = 0;
        job.error = '';
        job.finishedAt = null;
        broadcastStudioQueue();
        processStudioQueue();
        pushAuditEntry('POST', pathname, `重跑压制 ${job.title || jobId}`, true, 200);
        return sendJsonRes(res, 200, { ok: true, jobId });
      }

      if (req.method === 'POST' && pathname === '/api/studio/clear') {
        if (!requirePerm('studioClear', '清空压制队列')) return;
        ensureStudioQueueLoaded();
        studioQueue = studioQueue.filter((j) => j.status === 'running' || j.status === 'queued');
        broadcastStudioQueue();
        return sendJsonRes(res, 200, { ok: true });
      }

      if (req.method === 'POST' && pathname === '/api/studio/resume') {
        if (!requirePerm('studioRender', '续跑中断压制任务')) return;
        ensureStudioQueueLoaded();
        let resumed = 0;
        for (const j of studioQueue) {
          if (j.status === 'interrupted') { j.status = 'queued'; j.progress = 0; j.error = ''; resumed++; }
        }
        if (resumed > 0) { broadcastStudioQueue(); processStudioQueue(); }
        return sendJsonRes(res, 200, { ok: true, resumed });
      }

            if (req.method === 'POST' && pathname === '/api/studio/render') {
        if (!requirePerm('studioRender', '发起视频压制任务')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('studioRender', body, 30000);
        pushAuditEntry('POST', pathname, `压制任务 ${body.preset || '默认'}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      const mediaMatch = req.method === 'GET' && pathname.match(/^\/api\/account\/([^/]+)\/media$/);
      if (mediaMatch) {
        if (!requirePerm('readMuseMedia', '扫描组员对话框视频/图片')) return;
        const target = decodeURIComponent(mediaMatch[1]);
        const limit = Number(parsedUrl.searchParams.get('limit') || 20);
        const wake = parsedUrl.searchParams.get('wake') !== 'false';
        const result = await sendRendererBridgeCommand('listAccountMedia', { target, limit, wake }, 25000);
        pushAuditEntry('GET', pathname, `扫描对话框媒体 ${target} (${result?.items?.length || 0}项)`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }
      if (req.method === 'POST' && pathname === '/api/account/download-media') {
        if (!requirePerm('downloadMuseMedia', '下载组员对话框视频/图片')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('downloadAccountMedia', body, 90000);
        pushAuditEntry('POST', pathname, `下载组员媒体 ${body.target || ''} -> ${result?.filename || ''}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }
      if (req.method === 'GET' && pathname === '/api/elevenlabs/state') {
        if (!requirePerm('elevenlabsTts', '查询 ElevenLabs 配音预设与任务状态')) return;
        const result = await sendRendererBridgeCommand('elevenlabsState', {}, 15000);
        pushAuditEntry('GET', pathname, '读取 ElevenLabs 配音状态', Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }
      if (req.method === 'POST' && pathname === '/api/elevenlabs/generate') {
        if (!requirePerm('elevenlabsTts', '发起 ElevenLabs 音频合成')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('elevenlabsGenerate', body, 120000);
        pushAuditEntry('POST', pathname, `ElevenLabs 配音 ${body.presetName || '默认'}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }
      if (req.method === 'POST' && pathname === '/api/batch/action') {
        if (!requirePerm('batchEngineControl', '控制批量云端流水线')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('batchEngineAction', body, 45000);
        pushAuditEntry('POST', pathname, `批量引擎 ${body.op || ''}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }
      if (req.method === 'GET' && pathname === '/api/smart-press/rows') {
        if (!requirePerm('smartPressManage', '读取智能压制工作台任务行')) return;
        const result = await sendRendererBridgeCommand('smartPressGetRows', {}, 15000);
        pushAuditEntry('GET', pathname, `读取压制工作台 (${result?.rows?.length || 0}行)`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }
      if (req.method === 'POST' && pathname === '/api/smart-press/add-row') {
        if (!requirePerm('smartPressManage', '向智能压制工作台添加压制行')) return;
        const body = await readJsonBody(req);
        const result = await sendRendererBridgeCommand('smartPressAddRow', body, 20000);
        pushAuditEntry('POST', pathname, `新增压制行 ${body.outputName || body.videoPath || ''}`, Boolean(result?.ok), result?.ok ? 200 : 400, result?.error);
        return sendJsonRes(res, result?.ok ? 200 : 400, result);
      }

      return sendJsonRes(res, 404, {
        ok: false,
        error: `未知接口: ${req.method} ${pathname}`,
        endpoints: [
          'GET  /api/health',
          'GET  /api/status',
          'GET  /api/account/:name/history',
          'GET  /api/draw/queue',
          'GET  /api/studio/queue',
          'GET  /api/jobs/:jobId',
          'GET  /api/audit',
          'POST /api/account/wake',
          'POST /api/account/sync',
          'POST /api/account/mark-read',
          'POST /api/account/rest',
          'POST /api/send',
          'POST /api/broadcast-draw-rule',
          'POST /api/draw/enqueue',
          'POST /api/draw/retry-failed',
          'POST /api/pool/action',
          'POST /api/studio/render'
        ]
      });
    } catch (err) {
      pushAuditEntry(req.method, pathname, '内部异常', false, 500, err.message || String(err));
      return sendJsonRes(res, 500, { ok: false, error: err.message || String(err) });
    }
  });

  localControlServer.on('listening', () => {
    localControlServerStatus = {
      listening: true,
      port: cfg.port,
      error: '',
      startedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false })
    };
    notifyLocalControlStatusChanged();
  });

  localControlServer.on('error', (err) => {
    localControlServerStatus = {
      listening: false,
      port: cfg.port,
      error: err.code === 'EADDRINUSE' ? `端口 ${cfg.port} 已被占用，请在设置中更换端口` : (err.message || String(err)),
      startedAt: ''
    };
    console.warn('[Velo X LocalControl] Server error:', localControlServerStatus.error);
    notifyLocalControlStatusChanged();
  });

  const bindHost = '127.0.0.1';
  localControlServer.listen(cfg.port, bindHost);
}

ipcMain.handle('localControl:getConfig', () => {
  const cfg = ensureLocalControlConfig();
  return {
    ok: true,
    ...cfg,
    serverStatus: localControlServerStatus,
    mcpScriptPath: getMcpScriptPath()
  };
});

ipcMain.handle('localControl:updateConfig', (_event, payload = {}) => {
  const st = loadState();
  const cur = ensureLocalControlConfig();
  const nextEnabled = payload.enabled !== undefined ? Boolean(payload.enabled) : cur.enabled;
  const nextPort = payload.port ? Math.max(1024, Math.min(65535, Number(payload.port) || 17890)) : cur.port;
  const nextPaused = payload.paused !== undefined ? Boolean(payload.paused) : cur.paused;
  const nextRate = payload.rateLimitPer5Min
    ? Math.max(1, Math.min(30, Number(payload.rateLimitPer5Min) || 3))
    : cur.rateLimitPer5Min;
  const nextToken = payload.regenerateToken ? ('vx_' + cryptoRandomHex(16)) : cur.token;
  const nextPerms = payload.permissions
    ? normalizeLocalControlPermissions({ ...(cur.permissions || DEFAULT_LOCAL_CONTROL_PERMISSIONS), ...payload.permissions })
    : normalizeLocalControlPermissions(cur.permissions);

  const needRestart =
    nextEnabled !== cur.enabled ||
    nextPort !== cur.port ||
    nextToken !== cur.token;

  st.localControl = {
    enabled: nextEnabled,
    port: nextPort,
    token: nextToken,
    paused: nextPaused,
    rateLimitPer5Min: nextRate,
    permissions: nextPerms
  };
  localControlConfig = { ...st.localControl };
  writeLocalControlConfigFile(localControlConfig);
  saveState(st);

  if (needRestart) {
    startLocalControlServer();
  } else {
    notifyLocalControlStatusChanged();
  }
  return {
    ok: true,
    ...localControlConfig,
    serverStatus: localControlServerStatus,
    mcpScriptPath: getMcpScriptPath()
  };
});

ipcMain.handle('localControl:getAudit', () => {
  return { ok: true, logs: localControlAuditLog };
});

ipcMain.handle('localControl:clearAudit', () => {
  localControlAuditLog.length = 0;
  return { ok: true };
});

app.whenReady().then(() => {
  setTimeout(startLocalControlServer, 800);
});

/* ============================================================================
 * 🖼️ Velo X v0.16.82: 聊天框垫图抓取接口（支持带 Muse 分区 Cookie 下载参考图）
 * ============================================================================ */
ipcMain.handle('bridge:fetchRefImages', async (_event, payload = {}) => {
  try {
    const items = Array.isArray(payload.items) ? payload.items.slice(0, 4) : [];
    const partitionName = String(payload.partitionName || '').trim();
    const ses = partitionName ? session.fromPartition(partitionName) : session.defaultSession;
    const results = [];

    for (let i = 0; i < items.length; i += 1) {
      const it = items[i] || {};
      try {
        let mimeType = 'image/png';
        let buf = null;

        if (it.dataUrl && typeof it.dataUrl === 'string' && it.dataUrl.startsWith('data:image/')) {
          const m = it.dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
          if (m) {
            mimeType = m[1];
            buf = Buffer.from(m[2], 'base64');
          }
        } else if (it.url && /^https?:\/\//i.test(it.url)) {
          const u = new URL(it.url);
          const h = u.hostname.toLowerCase();
          if (
            h === 'localhost' || h === '::1' ||
            /^127\./.test(h) || /^10\./.test(h) ||
            /^192\.168\./.test(h) || /^169\.254\./.test(h) ||
            /^172\.(1[6-9]|2\d|3[01])\./.test(h)
          ) {
            continue;
          }
          const resp = await ses.fetch(it.url, {
            headers: {
              Referer: 'https://muse.ai/',
              Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
            }
          });
          if (!resp.ok) continue;
          const ct = String(resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
          if (ct.startsWith('image/')) mimeType = ct;
          const arrBuf = await resp.arrayBuffer();
          buf = Buffer.from(arrBuf);
        }

        if (!buf || buf.length < 500 || buf.length > 20 * 1024 * 1024) continue;
        const ext = mimeType.includes('jpeg') || mimeType.includes('jpg')
          ? 'jpg'
          : mimeType.includes('webp')
            ? 'webp'
            : 'png';
        const b64 = buf.toString('base64');
        results.push({
          name: `ref_${Date.now()}_${i + 1}.${ext}`,
          mimeType,
          dataUrl: `data:${mimeType};base64,${b64}`,
          bytes: buf.length
        });
      } catch (_) {}
    }

    return { ok: true, images: results };
  } catch (err) {
    return { ok: false, error: err.message || String(err), images: [] };
  }
});

/* ============================================================================
 * 🔄 Velo X v0.16.82: GitHub Releases 联网检查更新与一键下载（方案 A，Mac/Win 通用）
 * ============================================================================ */
const BUILTIN_UPDATER_REPO = 'wangming19910213-sudo/velo-x';

function normalizeGithubRepo(raw) {
  let s = String(raw || '').trim();
  if (!s) return BUILTIN_UPDATER_REPO;
  s = s.replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const parts = s.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return s || BUILTIN_UPDATER_REPO;
}

function getUpdaterConfigFile() {
  return path.join(app.getPath('userData'), 'updater-config.json');
}

function loadUpdaterConfig() {
  const defaults = { repo: BUILTIN_UPDATER_REPO, token: '', autoCheckOnStart: true, skippedVersion: '' };
  try {
    const fp = getUpdaterConfigFile();
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      return {
        repo: normalizeGithubRepo(parsed?.repo),
        token: String(parsed?.token || '').trim(),
        autoCheckOnStart: parsed?.autoCheckOnStart !== false,
        skippedVersion: String(parsed?.skippedVersion || '').trim()
      };
    }
  } catch (_) {}
  return defaults;
}

function saveUpdaterConfig(cfg = {}) {
  const prev = loadUpdaterConfig();
  const next = {
    repo: normalizeGithubRepo(cfg.repo !== undefined ? cfg.repo : prev.repo),
    token: String(cfg.token !== undefined ? cfg.token : prev.token || '').trim(),
    autoCheckOnStart: cfg.autoCheckOnStart !== undefined ? Boolean(cfg.autoCheckOnStart) : prev.autoCheckOnStart,
    skippedVersion: cfg.skippedVersion !== undefined ? String(cfg.skippedVersion || '').trim() : (prev.skippedVersion || '')
  };
  try {
    fs.writeFileSync(getUpdaterConfigFile(), JSON.stringify(next, null, 2), 'utf8');
  } catch (_) {}
  return next;
}

function compareSemver(v1, v2) {
  const p1 = String(v1 || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const p2 = String(v2 || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(p1.length, p2.length, 3);
  for (let i = 0; i < len; i += 1) {
    const a = p1[i] || 0;
    const b = p2[i] || 0;
    if (a > b) return 1;
    if (a < b) return -1;
  }
  return 0;
}

function pickBestReleaseAsset(assets = []) {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const plat = process.platform;
  const arch = process.arch;
  const scored = assets.map((a) => {
    const name = String(a?.name || '').toLowerCase();
    let score = 0;
    if (plat === 'darwin') {
      if (name.endsWith('.dmg')) score += 50;
      else if (name.includes('mac') && name.endsWith('.zip')) score += 40;
      else if (name.endsWith('.zip')) score += 20;
      if (arch === 'arm64' && (name.includes('arm64') || name.includes('apple'))) score += 15;
      if (name.endsWith('.exe') || name.includes('win')) score -= 100;
    } else if (plat === 'win32') {
      if (name.endsWith('.exe')) score += 50;
      else if (name.includes('win') && name.endsWith('.zip')) score += 40;
      else if (name.endsWith('.zip')) score += 20;
      if (name.endsWith('.dmg') || name.includes('mac')) score -= 100;
    } else {
      if (name.endsWith('.appimage') || name.endsWith('.deb') || name.endsWith('.zip')) score += 20;
    }
    return { asset: a, score };
  });
  scored.sort((x, y) => y.score - x.score);
  const best = scored[0]?.asset || assets[0];
  return best
    ? {
        name: best.name,
        size: Number(best.size || 0),
        downloadUrl: best.browser_download_url || '',
        apiUrl: best.url || ''
      }
    : null;
}

ipcMain.handle('updater:getConfig', () => {
  return {
    ok: true,
    currentVersion: app.getVersion(),
    platform: process.platform,
    ...loadUpdaterConfig()
  };
});

ipcMain.handle('updater:saveConfig', (_event, payload = {}) => {
  const saved = saveUpdaterConfig(payload);
  return {
    ok: true,
    currentVersion: app.getVersion(),
    platform: process.platform,
    ...saved
  };
});

ipcMain.handle('updater:check', async (_event, override = {}) => {
  const cfg = { ...loadUpdaterConfig(), ...(override || {}) };
  const repo = normalizeGithubRepo(cfg.repo);
  if (!repo || !repo.includes('/')) {
    return { ok: false, error: '更新服务通道暂不可用' };
  }
  const currentVersion = app.getVersion();
  const headers = { 'User-Agent': `Velo-X/${currentVersion}`, Accept: 'application/vnd.github+json' };
  if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;
  try {
    let rel = null;
    const resp = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers });
    if (resp.ok) {
      rel = await resp.json().catch(() => null);
    } else if (resp.status === 404) {
      const listResp = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=10`, { headers });
      if (listResp.ok) {
        const arr = await listResp.json().catch(() => []);
        const valid = (Array.isArray(arr) ? arr : []).filter((r) => r && !r.draft);
        valid.sort((a, b) => compareSemver(String(b.tag_name || b.name || ''), String(a.tag_name || a.name || '')));
        rel = valid[0] || null;
      }
      if (!rel) return { ok: false, error: '暂未检测到可用更新包，请稍后重试' };
    } else if (resp.status === 401 || resp.status === 403) {
      return { ok: false, error: `更新通道请求受限 (HTTP ${resp.status})，请稍后重试` };
    } else {
      return { ok: false, error: `检查更新失败 (HTTP ${resp.status})` };
    }
    const latestVersion = String(rel.tag_name || rel.name || '').replace(/^v/i, '').trim();
    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
    const asset = pickBestReleaseAsset(rel.assets || []);
    return {
      ok: true, hasUpdate, currentVersion, latestVersion, skippedVersion: cfg.skippedVersion || '',
      releaseName: rel.name || rel.tag_name || `v${latestVersion}`,
      body: String(rel.body || '').slice(0, 8000), publishedAt: rel.published_at || '', asset
    };
  } catch (err) {
    return { ok: false, error: `网络连接失败：${err.message || err}` };
  }
});

ipcMain.handle('updater:downloadAndOpen', async (_event, payload = {}) => {
  const cfg = loadUpdaterConfig();
  const token = String(payload.token || cfg.token || '').trim();
  const assetName = sanitizeFilename(payload.name || `Velo-X-Update-${Date.now()}.zip`);
  const useApiUrl = Boolean(token && payload.apiUrl);
  const targetUrl = useApiUrl ? String(payload.apiUrl) : String(payload.downloadUrl || '');
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    return { ok: false, error: '缺少有效的安装包下载地址' };
  }

  const destPath = path.join(app.getPath('downloads'), assetName);
  const headers = {
    'User-Agent': `Velo-X/${app.getVersion()}`,
    Accept: useApiUrl ? 'application/octet-stream' : '*/*'
  };
  if (useApiUrl) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const resp = await fetch(targetUrl, { headers, redirect: 'follow' });
    if (!resp.ok || !resp.body) {
      return { ok: false, error: `下载失败 (HTTP ${resp.status})` };
    }
    const totalBytes = Number(resp.headers.get('content-length') || payload.size || 0);
    let receivedBytes = 0;
    const outStream = fs.createWriteStream(destPath);
    const reader = resp.body.getReader();

    let lastEmit = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      outStream.write(Buffer.from(value));
      receivedBytes += value.length;
      const now = Date.now();
      if (now - lastEmit > 150) {
        lastEmit = now;
        const percent = totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : 0;
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('updater:downloadProgress', {
            percent,
            receivedBytes,
            totalBytes
          });
        }
      }
    }
    await new Promise((resolve, reject) => {
      outStream.end(() => resolve());
      outStream.on('error', reject);
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:downloadProgress', {
        percent: 100,
        receivedBytes,
        totalBytes: totalBytes || receivedBytes
      });
    }

    await shell.openPath(destPath);
    return { ok: true, filePath: destPath, bytes: receivedBytes };
  } catch (err) {
    return { ok: false, error: `下载出错：${err.message || err}` };
  }
});

ipcMain.handle('updater:revealFile', (_event, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
    return { ok: true };
  }
  return { ok: false };
});

/* ============================================================================
 * 🧩 Velo X v0.16.82: 本地 Chrome 解压版插件加载引擎（支持按分区挂载）
 * ============================================================================ */
const loadedExtBySession = new WeakMap(); // Session -> Set<extPath>

function getExtensionsConfigFile() {
  return path.join(app.getPath('userData'), 'extensions-config.json');
}

function loadExtensionsConfig() {
  try {
    const fp = getExtensionsConfigFile();
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (_) {}
  return [];
}

function saveExtensionsConfig(list = []) {
  try {
    fs.writeFileSync(getExtensionsConfigFile(), JSON.stringify(list, null, 2), 'utf8');
  } catch (_) {}
  return list;
}

function doesScopeMatchPartition(scope, partitionName) {
  const s = String(scope || 'all').toLowerCase();
  const p = String(partitionName || '').toLowerCase();
  if (s === 'all') return true;
  if (s === 'chatgpt') return p.includes('chatgpt');
  if (s === 'flow') return p.includes('flow');
  if (s === 'muse') return !p.includes('chatgpt') && !p.includes('flow');
  return true;
}

async function applyExtensionsToSession(ses, partitionName = '') {
  if (!ses || typeof ses.loadExtension !== 'function') return;
  const list = loadExtensionsConfig().filter((x) => x && x.enabled !== false && x.path);
  if (list.length === 0) return;

  let loadedSet = loadedExtBySession.get(ses);
  if (!loadedSet) {
    loadedSet = new Set();
    loadedExtBySession.set(ses, loadedSet);
  }

  for (const ext of list) {
    if (!doesScopeMatchPartition(ext.scope, partitionName)) continue;
    if (loadedSet.has(ext.path)) continue;
    if (!fs.existsSync(path.join(ext.path, 'manifest.json'))) continue;
    try {
      await ses.loadExtension(ext.path, { allowFileAccess: true });
      loadedSet.add(ext.path);
    } catch (err) {
      console.warn('[Velo X Extensions] Failed to load:', ext.path, err.message || err);
    }
  }
}

app.on('web-contents-created', (_event, contents) => {
  try {
    if (!contents || !contents.session) return;
    const ses = contents.session;
    // Try to infer partition name from storagePath if available
    const sp = typeof ses.getStoragePath === 'function' ? String(ses.getStoragePath() || '') : '';
    const partName = sp ? path.basename(sp) : '';
    applyExtensionsToSession(ses, partName);
  } catch (_) {}
});

ipcMain.handle('extensions:getList', () => {
  return { ok: true, extensions: loadExtensionsConfig() };
});

ipcMain.handle('extensions:pickAndAdd', async (_event, payload = {}) => {
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择本地解压版 Chrome 插件文件夹（需包含 manifest.json）',
      properties: ['openDirectory']
    });
    if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const dirPath = res.filePaths[0];
    const manifestPath = path.join(dirPath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      return { ok: false, error: '所选文件夹内未找到 manifest.json，请选择解压后的 Chrome 插件根目录' };
    }
    let manifest = {};
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (_) {
      return { ok: false, error: 'manifest.json 格式无效，无法解析' };
    }

    const list = loadExtensionsConfig();
    if (list.some((x) => x.path === dirPath)) {
      return { ok: false, error: '该插件已在列表中' };
    }

    const item = {
      id: `ext_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(manifest.name || path.basename(dirPath)),
      version: String(manifest.version || '1.0'),
      description: String(manifest.description || '').slice(0, 120),
      path: dirPath,
      scope: String(payload.scope || 'all'),
      enabled: true,
      addedAt: new Date().toLocaleString('zh-CN', { hour12: false })
    };
    list.push(item);
    saveExtensionsConfig(list);
    await applyExtensionsToSession(session.defaultSession, '');
    return { ok: true, item, extensions: list };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('extensions:updateItem', (_event, payload = {}) => {
  const list = loadExtensionsConfig();
  const idx = list.findIndex((x) => x.id === payload.id);
  if (idx === -1) return { ok: false, error: '未找到该插件' };
  if (payload.enabled !== undefined) list[idx].enabled = Boolean(payload.enabled);
  if (payload.scope !== undefined) list[idx].scope = String(payload.scope || 'all');
  saveExtensionsConfig(list);
  return { ok: true, extensions: list };
});

ipcMain.handle('extensions:remove', (_event, id) => {
  const list = loadExtensionsConfig().filter((x) => x.id !== id);
  saveExtensionsConfig(list);
  return { ok: true, extensions: list };
});

/* ============================================================================
 * 📦 Velo X v0.16.82: 免脚本双模式表格流水线（方案A 同步盘Excel + 方案B Google服务账号直连）
 *    + 云端垫图抓取 + 按日期/需求者分类上传至指定 Google Drive 链接 + 外接网页剪辑器管理
 * ============================================================================ */
let cachedGoogleAccessToken = { token: '', exp: 0, keyEmail: '' };

function getBatchEngineFile() {
  return path.join(app.getPath('userData'), 'batch-engine.json');
}

function getGoogleServiceAccountFile() {
  return path.join(app.getPath('userData'), 'google-service-account.json');
}

function getWebEditorsFile() {
  return path.join(app.getPath('userData'), 'web-editors.json');
}

function loadServiceAccountCreds() {
  try {
    const fp = getGoogleServiceAccountFile();
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (parsed && parsed.client_email && parsed.private_key) {
        return parsed;
      }
    }
  } catch (_) {}
  return null;
}

function loadBatchEngineData() {
  const defaults = {
    sourceMode: 'excel', // 'excel' | 'gsheet_sa' | 'csv'
    excelFilePath: '',
    cloudSheetUrl: '',
    sheetTabName: '',
    defaultOutputDriveUrl: '',
    appsScriptUrl: '',
    autoPollCloud: false,
    autoRunPending: false,
    onlyFetchPending: true,
    pollIntervalSec: 30,
    poolRouteMode: 'auto', // 'auto' | 'force_chatgpt_image' | 'force_flow_image' | 'force_flow_video'
    defaultEngine: 'chatgpt',
    defaultRatio: '9:16',
    classifyByDateRequester: true,
    autoCleanEnabled: true,
    autoCleanHours: 24,
    tasks: []
  };
  try {
    const fp = getBatchEngineFile();
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      return {
        ...defaults,
        ...(parsed || {}),
        tasks: Array.isArray(parsed?.tasks) ? parsed.tasks : []
      };
    }
  } catch (_) {}
  return defaults;
}

function saveBatchEngineData(data = {}) {
  const cur = loadBatchEngineData();
  const next = {
    ...cur,
    ...(data || {}),
    tasks: Array.isArray(data?.tasks) ? data.tasks : cur.tasks
  };
  try {
    fs.writeFileSync(getBatchEngineFile(), JSON.stringify(next, null, 2), 'utf8');
  } catch (_) {}
  return next;
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getGoogleServiceAccountToken() {
  const creds = loadServiceAccountCreds();
  if (!creds) {
    throw new Error('尚未导入 Google 服务账号密钥 (.json)');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    cachedGoogleAccessToken.token &&
    cachedGoogleAccessToken.keyEmail === creds.client_email &&
    cachedGoogleAccessToken.exp > nowSec + 90
  ) {
    return cachedGoogleAccessToken.token;
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive',
      aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
      exp: nowSec + 3600,
      iat: nowSec
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const sig = base64UrlEncode(signer.sign(creds.private_key));
  const assertion = `${signingInput}.${sig}`;

  const tokenResp = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    }).toString()
  });
  const tokenJson = await tokenResp.json().catch(() => ({}));
  if (!tokenResp.ok || !tokenJson.access_token) {
    throw new Error(`Google 服务账号换取 Token 失败: ${tokenJson.error_description || tokenJson.error || tokenResp.status}`);
  }
  cachedGoogleAccessToken = {
    token: tokenJson.access_token,
    exp: nowSec + Number(tokenJson.expires_in || 3500),
    keyEmail: creds.client_email
  };
  return tokenJson.access_token;
}

function extractSpreadsheetId(rawUrl) {
  const u = String(rawUrl || '').trim();
  const m = u.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(u)) return u;
  return '';
}

function extractDriveFileId(rawUrl) {
  const u = String(rawUrl || '').trim();
  if (!u) return '';
  let m = u.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9-_]+)/i);
  if (m) return m[1];
  m = u.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9-_]+)/i);
  if (m) return m[1];
  m = u.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9-_]+)/i);
  if (m) return m[1];
  return '';
}

function extractDriveFolderId(rawUrl) {
  const u = String(rawUrl || '').trim();
  if (!u) return '';
  let m = u.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9-_]+)/i);
  if (m) return m[1];
  m = u.match(/drive\.google\.com\/folderview\?[^#]*\bid=([a-zA-Z0-9-_]+)/i);
  if (m) return m[1];
  return '';
}

function colIndexToA1(idx) {
  let n = Number(idx) + 1;
  let col = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col || 'A';
}

function formatDateCell(val) {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val === 'number' && val > 25569 && val < 80000) {
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const s = String(val).trim();
  const m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return s;
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const text = String(csvText || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function normalizeBatchStatus(raw) {
  const s = String(raw || '').trim().toLowerCase();
  // 严格规则：空白单元格或非指令文字一律视为 draft（草稿/未派单），绝不自动抓取制作！
  if (!s) return 'draft';
  if (s === '待制作' || s === 'pending' || s === 'todo' || s === '待处理') return 'pending';
  if (s === '制作中' || s === 'running' || s === 'processing' || s === '进行中' || s === '生成中') return 'running';
  if (s === '已完成' || s === 'done' || s === 'completed' || s === 'finished' || s === '完成' || s === 'ok') return 'done';
  if (s === '失败' || s === 'failed' || s === 'error' || s === '出错') return 'failed';
  return 'draft';
}

function statusToChinese(st) {
  const map = { draft: '', pending: '待制作', running: '制作中', done: '已完成', failed: '失败' };
  return map[st] !== undefined ? map[st] : String(st || '');
}

function resolveBatchSoftwareAndMedia(rawSoftware, rawMediaType, defaults = {}) {
  const routeMode = String(defaults.poolRouteMode || 'auto').trim();
  if (routeMode === 'force_chatgpt_image') {
    return { software: 'chatgpt', mediaType: 'image', engine: 'chatgpt' };
  }
  if (routeMode === 'force_flow_image') {
    return { software: 'flow', mediaType: 'image', engine: 'flow_image' };
  }
  if (routeMode === 'force_flow_video') {
    return { software: 'flow', mediaType: 'video', engine: 'flow_video' };
  }

  const fbEngine = String(defaults.defaultEngine || 'chatgpt').trim().toLowerCase();
  const fbSoftware = fbEngine.startsWith('flow') ? 'flow' : 'chatgpt';
  const fbMedia = fbEngine === 'flow_video' ? 'video' : 'image';

  const swRaw = String(rawSoftware || '').trim().toLowerCase();
  const mtRaw = String(rawMediaType || '').trim().toLowerCase();

  let software = fbSoftware;
  if (swRaw) {
    if (swRaw.includes('flow') || swRaw.includes('google')) software = 'flow';
    else if (swRaw.includes('gpt') || swRaw.includes('chat') || swRaw.includes('openai')) software = 'chatgpt';
  }

  let mediaType = fbMedia;
  if (mtRaw) {
    if (mtRaw.includes('video') || mtRaw.includes('视频') || mtRaw.includes('mp4') || mtRaw.includes('动')) mediaType = 'video';
    else if (mtRaw.includes('img') || mtRaw.includes('image') || mtRaw.includes('图') || mtRaw.includes('png') || mtRaw.includes('jpg')) mediaType = 'image';
  } else if (swRaw) {
    // 兼容旧表仅在「引擎」单列写了 flow_video / flow_image / chatgpt
    if (swRaw.includes('video') || swRaw.includes('视频')) mediaType = 'video';
    else if (swRaw.includes('image') || swRaw.includes('img') || swRaw.includes('图') || swRaw.includes('gpt') || swRaw.includes('chat')) mediaType = 'image';
  }

  let engine = 'chatgpt';
  if (software === 'flow') {
    engine = mediaType === 'video' ? 'flow_video' : 'flow_image';
  } else {
    engine = mediaType === 'video' ? 'chatgpt_video_unsupported' : 'chatgpt';
  }
  return { software, mediaType, engine };
}

function buildGoogleSheetCsvUrl(rawUrl) {
  const u = String(rawUrl || '').trim();
  if (!u) return '';
  if (u.includes('output=csv') || u.includes('format=csv')) return u;
  const m = u.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) {
    const id = m[1];
    const gidMatch = u.match(/[?&#]gid=(\d+)/);
    const gid = gidMatch ? gidMatch[1] : '0';
    return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`;
  }
  return u;
}

function detectHeaderColumnIndices(headerRow = []) {
  const headers = headerRow.map((h) => String(h || '').trim().toLowerCase());
  const findCol = (keys) => headers.findIndex((h) => keys.some((k) => h.includes(k)));
  return {
    idxId: findCol(['单号', '编号', '序号', 'id']),
    idxDate: findCol(['日期', 'date', '时间']),
    idxRequester: findCol(['需求者', '需求人', '组员', '提交人', '账号', 'requester', 'owner', 'user']),
    idxPrompt: findCol(['提示词', '生成词', 'prompt', '文案', '描述', '指令']),
    idxRef: findCol(['垫图', '参考图', 'ref', '底图']),
    idxSoftware: findCol(['使用软件', '调用软件', '软件', '号池', '引擎', 'engine', 'software', 'pool', '平台', '模型']),
    idxMediaType: findCol(['生成类型', '媒体类型', '产物类型', '类型', '格式', 'media', 'type']),
    idxRatio: findCol(['比例', 'ratio', '尺寸']),
    idxFn: findCol(['文件名', 'filename', '输出名', '名称', 'name']),
    idxTarget: findCol(['目标目录', '云端链接', '上传链接', '目标文件夹', '输出目录', 'target', 'dest', 'folder']),
    idxStatus: findCol(['状态', 'status', '进度']),
    idxResult: findCol(['成品', '结果', '输出路径', '备注', 'result', 'output', 'note'])
  };
}

function rowsToBatchTasks(rows, sourceTag, defaults = {}) {
  if (!Array.isArray(rows) || rows.length < 2) return { tasks: [], cols: null };
  const cols = detectHeaderColumnIndices(rows[0]);
  const defaultRatio = defaults.defaultRatio || '9:16';
  const todayStr = new Date().toISOString().slice(0, 10);
  const tasks = [];

  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i] || [];
    const prompt = String((cols.idxPrompt >= 0 ? r[cols.idxPrompt] : r[3] || r[1] || r[0]) || '').trim();
    if (!prompt) continue;
    const rowNumber = i + 1;
    const rawId = cols.idxId >= 0 ? String(r[cols.idxId] || '').trim() : '';
    const cloudKey = rawId || `row_${rowNumber}`;
    const dateStr = formatDateCell(cols.idxDate >= 0 ? r[cols.idxDate] : '') || todayStr;
    const requester = cols.idxRequester >= 0 ? String(r[cols.idxRequester] || '').trim() : '';
    const refPath = cols.idxRef >= 0 ? String(r[cols.idxRef] || '').trim() : '';
    const ratio = String((cols.idxRatio >= 0 ? r[cols.idxRatio] : '') || defaultRatio).trim();

    const rawSoftware = cols.idxSoftware >= 0 ? r[cols.idxSoftware] : '';
    const rawMediaType = cols.idxMediaType >= 0 ? r[cols.idxMediaType] : '';
    const resolved = resolveBatchSoftwareAndMedia(rawSoftware, rawMediaType, defaults);

    const filename = cols.idxFn >= 0 ? String(r[cols.idxFn] || '').trim() : '';
    const targetDest = cols.idxTarget >= 0 ? String(r[cols.idxTarget] || '').trim() : '';
    // 严格读取状态列：若无状态列或该格为空白，一律解析为 draft（不自动开跑）
    const rawStatusCell = cols.idxStatus >= 0 ? r[cols.idxStatus] : '';
    const status = normalizeBatchStatus(rawStatusCell);
    const resultNote = cols.idxResult >= 0 ? String(r[cols.idxResult] || '').trim() : '';

    tasks.push({
      cloudKey,
      rowNumber,
      dateStr,
      requester,
      prompt,
      refPath,
      ratio,
      software: resolved.software,
      mediaType: resolved.mediaType,
      engine: resolved.engine,
      filename,
      targetDest,
      status,
      resultNote,
      source: sourceTag
    });
  }
  return { tasks, cols };
}

function loadXlsxModule() {
  try {
    return require('xlsx');
  } catch (_) {
    return null;
  }
}

async function ensureDriveSubfolder(token, parentFolderId, folderName) {
  const safeName = String(folderName || '').replace(/[\\/:*?"<>|']/g, '_').trim();
  if (!safeName) return parentFolderId;
  const q = `mimeType='application/vnd.google-apps.folder' and name='${safeName}' and '${parentFolderId}' in parents and trashed=false`;
  const searchResp = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (searchResp.ok) {
    const sj = await searchResp.json().catch(() => ({}));
    if (Array.isArray(sj.files) && sj.files.length > 0 && sj.files[0].id) {
      return sj.files[0].id;
    }
  }
  const createResp = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: safeName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentFolderId]
      })
    }
  );
  const cj = await createResp.json().catch(() => ({}));
  if (!createResp.ok || !cj.id) {
    throw new Error(`创建云端子目录「${safeName}」失败: ${cj?.error?.message || createResp.status}`);
  }
  return cj.id;
}

async function uploadLocalFileToGoogleDrive({ localFilePath, targetFolderUrl, dateStr, requester, classifyByDateRequester }) {
  const rootFolderId = extractDriveFolderId(targetFolderUrl);
  if (!rootFolderId) return { ok: false, error: '未解析到有效的 Google Drive 文件夹 ID' };
  if (!localFilePath || !fs.existsSync(localFilePath)) return { ok: false, error: '本地成品文件不存在' };

  const token = await getGoogleServiceAccountToken();
  let destFolderId = rootFolderId;
  if (classifyByDateRequester !== false) {
    if (dateStr) destFolderId = await ensureDriveSubfolder(token, destFolderId, dateStr);
    if (requester) destFolderId = await ensureDriveSubfolder(token, destFolderId, requester);
  }

  const filename = path.basename(localFilePath);
  const ext = path.extname(filename).toLowerCase();
  const mimeMap = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4'
  };
  const mimeType = mimeMap[ext] || 'application/octet-stream';
  const fileBuf = fs.readFileSync(localFilePath);
  const boundary = `velox_drive_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadataPart = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({
      name: filename,
      parents: [destFolderId]
    })}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const endPart = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  const bodyBuf = Buffer.concat([metadataPart, fileBuf, endPart]);

  const upResp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: bodyBuf
    }
  );
  const upJson = await upResp.json().catch(() => ({}));
  if (!upResp.ok || !upJson.id) {
    return { ok: false, error: `上传 Google Drive 失败: ${upJson?.error?.message || upResp.status}` };
  }
  return {
    ok: true,
    fileId: upJson.id,
    webViewLink: upJson.webViewLink || `https://drive.google.com/file/d/${upJson.id}/view`
  };
}

ipcMain.handle('batch:getConfig', () => {
  const creds = loadServiceAccountCreds();
  return {
    ok: true,
    ...loadBatchEngineData(),
    serviceAccountEmail: creds?.client_email || '',
    hasServiceAccount: Boolean(creds)
  };
});

ipcMain.handle('batch:saveConfig', (_event, payload = {}) => {
  const saved = saveBatchEngineData(payload);
  const creds = loadServiceAccountCreds();
  return {
    ok: true,
    ...saved,
    serviceAccountEmail: creds?.client_email || '',
    hasServiceAccount: Boolean(creds)
  };
});

ipcMain.handle('batch:pickExcelFile', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: '选择同步盘里的 Excel 任务表 (.xlsx)',
    properties: ['openFile'],
    filters: [{ name: 'Excel 表格', extensions: ['xlsx', 'xls', 'csv'] }]
  });
  if (res.canceled || !res.filePaths?.[0]) return { ok: false, canceled: true };
  return { ok: true, filePath: res.filePaths[0] };
});

ipcMain.handle('batch:createExcelTemplate', async () => {
  const XLSX = loadXlsxModule();
  if (!XLSX) {
    return { ok: false, error: '未安装 xlsx 模块，请在项目目录运行一次 npm install 后重试' };
  }
  const res = await dialog.showSaveDialog(mainWindow, {
    title: '保存 Velo X 标准任务表模板 (.xlsx)',
    defaultPath: `VeloX-生图任务表-${new Date().toISOString().slice(0, 10)}.xlsx`,
    filters: [{ name: 'Excel 工作簿', extensions: ['xlsx'] }]
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };

  const today = new Date().toISOString().slice(0, 10);
  const aoa = [
    ['单号', '日期', '需求者', '提示词', '垫图链接', '使用软件', '生成类型', '比例', '文件名', '目标目录/云端链接', '状态', '成品路径/备注'],
    ['001', today, 'A1', 'Bright high-clarity sunlit coffee cup on wooden table, sharp details', '', 'ChatGPT', '图片', '9:16', 'a1_001.png', '', '', '状态留空不会自动制作，准备好后将状态改为「待制作」'],
    ['002', today, 'A2', 'Refer to uploaded image, keep the main product sharp, clean bright studio background', 'https://drive.google.com/file/d/替换为参考图ID/view', 'ChatGPT', '图片', '4:5', 'a2_002.png', '', '', '使用软件可填 ChatGPT 或 Flow；生成类型可填 图片 或 视频'],
    ['003', today, 'A3', 'Smooth handheld 9:16 morning sunlight pouring through cafe window, natural motion', '', 'Flow', '视频', '9:16', 'a3_003.mp4', '', '', 'Flow 号池支持生成 图片 或 视频']
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 46 }, { wch: 36 },
    { wch: 12 }, { wch: 10 }, { wch: 8 }, { wch: 18 }, { wch: 28 }, { wch: 10 }, { wch: 34 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, '任务表');
  XLSX.writeFile(wb, res.filePath);
  return { ok: true, filePath: res.filePath };
});

ipcMain.handle('batch:pickServiceAccountKey', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: '选择 Google Cloud 服务账号密钥文件 (.json)',
    properties: ['openFile'],
    filters: [{ name: 'JSON 密钥文件', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePaths?.[0]) return { ok: false, canceled: true };
  try {
    const raw = fs.readFileSync(res.filePaths[0], 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed.client_email || !parsed.private_key) {
      return { ok: false, error: '无效的服务账号 JSON（缺少 client_email 或 private_key）' };
    }
    fs.writeFileSync(getGoogleServiceAccountFile(), JSON.stringify(parsed, null, 2), 'utf8');
    cachedGoogleAccessToken = { token: '', exp: 0, keyEmail: '' };
    return { ok: true, email: parsed.client_email };
  } catch (err) {
    return { ok: false, error: `读取密钥失败: ${err.message || err}` };
  }
});

ipcMain.handle('batch:clearServiceAccountKey', () => {
  try {
    const fp = getGoogleServiceAccountFile();
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    cachedGoogleAccessToken = { token: '', exp: 0, keyEmail: '' };
  } catch (_) {}
  return { ok: true };
});

// 统一表格拉取：支持方案 A (excel)、方案 B (gsheet_sa)、兼容旧版 (csv)
ipcMain.handle('batch:fetchCloudSheet', async (_event, payload = {}) => {
  const mode = String(payload.sourceMode || 'excel');
  const poolRouteMode = String(payload.poolRouteMode || 'auto');
  const defaultEngine = payload.defaultEngine || 'chatgpt';
  const defaultRatio = payload.defaultRatio || '9:16';

  try {
    // 方案 A：同步盘本地 Excel (.xlsx) 直接读取
    if (mode === 'excel') {
      const fp = String(payload.excelFilePath || '').trim();
      if (!fp || !fs.existsSync(fp)) {
        return { ok: false, error: '请先选择有效的本地/Google Drive 同步盘 Excel (.xlsx) 任务表' };
      }
      const XLSX = loadXlsxModule();
      if (!XLSX) {
        return { ok: false, error: '未安装 xlsx 模块，请在项目目录运行 npm install' };
      }
      return await withExcelFileLock(async () => {
        const wb = XLSX.readFile(fp);
        const sheetName = (payload.sheetTabName && wb.SheetNames.includes(payload.sheetTabName))
          ? payload.sheetTabName
          : wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        const { tasks } = rowsToBatchTasks(rows, 'excel', { poolRouteMode, defaultEngine, defaultRatio });
        return { ok: true, mode: 'excel', sheetName, tasks };
      });
    }

    // 方案 B：原生 Google 表格 + 服务账号直连（免脚本）
    if (mode === 'gsheet_sa') {
      const sheetId = extractSpreadsheetId(payload.cloudSheetUrl);
      if (!sheetId) {
        return { ok: false, error: '请填写有效的 Google 表格链接（https://docs.google.com/spreadsheets/d/...）' };
      }
      const token = await getGoogleServiceAccountToken();
      let tabName = String(payload.sheetTabName || '').trim();
      if (!tabName) {
        const metaResp = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const metaJson = await metaResp.json().catch(() => ({}));
        if (!metaResp.ok) {
          return { ok: false, error: `读取表格失败 (${metaResp.status})：请确认已将表格共享给服务账号邮箱（编辑者权限）` };
        }
        tabName = metaJson?.sheets?.[0]?.properties?.title || 'Sheet1';
      }
      const range = `'${tabName.replace(/'/g, "''")}'!A1:Z2000`;
      const valResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const valJson = await valResp.json().catch(() => ({}));
      if (!valResp.ok) {
        return { ok: false, error: `读取表格内容失败: ${valJson?.error?.message || valResp.status}` };
      }
      const rows = Array.isArray(valJson.values) ? valJson.values : [];
      const { tasks } = rowsToBatchTasks(rows, 'gsheet_sa', { poolRouteMode, defaultEngine, defaultRatio });
      return { ok: true, mode: 'gsheet_sa', sheetName: tabName, tasks };
    }

    // 兼容模式：公开 Google Sheets CSV 导出链接
    const csvUrl = buildGoogleSheetCsvUrl(payload.cloudSheetUrl);
    if (!csvUrl) return { ok: false, error: '请先填写 Google 表格链接' };
    const parsedCsv = new URL(csvUrl);
    if (parsedCsv.protocol !== 'https:') return { ok: false, error: '仅支持 HTTPS 链接' };
    const resp = await fetch(csvUrl, {
      redirect: 'follow',
      headers: { 'User-Agent': `Velo-X/${app.getVersion()}` }
    });
    if (!resp.ok) {
      return { ok: false, error: `拉取表格失败 (HTTP ${resp.status})，请开启表格查看权限或改用服务账号/同步盘 Excel 模式` };
    }
    const text = await resp.text();
    if (text.trim().startsWith('<!DOCTYPE html') || text.trim().startsWith('<html')) {
      return { ok: false, error: '表格需要登录权限：请改用「同步盘 Excel」或「Google 服务账号直连」模式' };
    }
    const rows = parseCsvRows(text).filter((r) => r.some((c) => String(c || '').trim() !== ''));
    const { tasks } = rowsToBatchTasks(rows, 'csv', { poolRouteMode, defaultEngine, defaultRatio });
    return { ok: true, mode: 'csv', tasks };
  } catch (err) {
    return { ok: false, error: `同步表格出错：${err.message || err}` };
  }
});

let excelFileIoQueue = Promise.resolve();
function withExcelFileLock(fn) {
  const next = excelFileIoQueue.then(() => fn(), () => fn());
  excelFileIoQueue = next.catch(() => {});
  return next;
}

function readMacGoogleDriveItemIdViaXattr(targetPath) {
  return new Promise((resolve) => {
    if (process.platform !== 'darwin' || !targetPath || !fs.existsSync(targetPath)) {
      return resolve('');
    }
    const { execFile } = require('child_process');
    // 使用 xattr -l 扫描全部扩展属性，兼容旧版 DriveFS 与新版 macOS FileProvider
    execFile('/usr/bin/xattr', ['-l', targetPath], { timeout: 2500 }, (err, stdout) => {
      if (err || !stdout) return resolve('');
      const text = String(stdout);
      const lines = text.split(/\r?\n/);
      const priorityKeys = ['com.google.drivefs.item-id', 'com.apple.fileprovider.item-identifier', 'user.drive.id'];
      for (const pKey of priorityKeys) {
        for (const line of lines) {
          if (line.toLowerCase().includes(pKey)) {
            const valPart = line.slice(line.indexOf(':') + 1).replace(/[^\x20-\x7E]/g, ' ').trim();
            const m = valPart.match(/[a-zA-Z0-9_-]{20,80}/);
            if (m && m[0]) return resolve(m[0]);
          }
        }
      }
      return resolve('');
    });
  });
}

function queryMacDriveFsSqliteForTitle(fileName, wantFolder = false) {
  return new Promise((resolve) => {
    if (process.platform !== 'darwin' || !fileName) return resolve('');
    const baseDir = path.join(os.homedir(), 'Library', 'Application Support', 'Google', 'DriveFS');
    if (!fs.existsSync(baseDir)) return resolve('');

    let dbFiles = [];
    try {
      const entries = fs.readdirSync(baseDir, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isDirectory()) continue;
        const dbPath = path.join(baseDir, ent.name, 'metadata_sqlite_db');
        if (fs.existsSync(dbPath)) dbFiles.push(dbPath);
      }
    } catch (_) {}
    if (dbFiles.length === 0) return resolve('');

    const { execFile } = require('child_process');
    const safeTitle = String(fileName).replace(/'/g, "''");
    const folderCond = wantFolder ? 'AND is_folder = 1' : 'AND is_folder = 0';
    const sql = `SELECT cloud_id FROM items WHERE local_title = '${safeTitle}' ${folderCond} AND cloud_id IS NOT NULL AND cloud_id != '' ORDER BY modified_date DESC LIMIT 1;`;

    const tryDb = (idx) => {
      if (idx >= dbFiles.length) return resolve('');
      const uri = `file:${dbFiles[idx]}?mode=ro&immutable=1`;
      execFile('/usr/bin/sqlite3', [uri, sql], { timeout: 2500 }, (err, stdout) => {
        if (!err && stdout) {
          const id = String(stdout).trim().split(/\r?\n/)[0].trim();
          if (/^[a-zA-Z0-9_-]{18,80}$/.test(id)) return resolve(id);
        }
        tryDb(idx + 1);
      });
    };
    tryDb(0);
  });
}

async function resolveMacGoogleDriveFileLink(localFilePath, maxWaitMs = 22000) {
  if (process.platform !== 'darwin' || !localFilePath) return '';
  const low = String(localFilePath).toLowerCase();
  if (!low.includes('googledrive') && !low.includes('cloudstorage') && !low.includes('云端硬盘') && !low.includes('my drive')) {
    return '';
  }
  const fileName = path.basename(localFilePath);
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() <= deadline) {
    let itemId = await readMacGoogleDriveItemIdViaXattr(localFilePath);
    if (!itemId) {
      itemId = await queryMacDriveFsSqliteForTitle(fileName, false);
    }
    if (itemId) {
      return `https://drive.google.com/file/d/${itemId}/view`;
    }
    if (Date.now() + 2000 > deadline) break;
    await new Promise((r) => setTimeout(r, 2000));
  }

  // 若单文件 ID 暂未同步出来，尝试拿其直接父子目录（如 2026-12-15/A2）的真实云端文件夹链接
  const parentDir = path.dirname(localFilePath);
  if (parentDir && fs.existsSync(parentDir)) {
    let folderId = await readMacGoogleDriveItemIdViaXattr(parentDir);
    if (!folderId) {
      folderId = await queryMacDriveFsSqliteForTitle(path.basename(parentDir), true);
    }
    if (folderId) {
      return `https://drive.google.com/drive/folders/${folderId}`;
    }
  }
  return '';
}

function buildCleanCloudUrlFallback(folderUrl) {
  const cleanFolder = String(folderUrl || '').trim();
  if (cleanFolder && /^https?:\/\//i.test(cleanFolder)) {
    // 严格返回纯 URL，绝不拼接中文备注，保证表格内一点就开
    return cleanFolder.split(/\s+/)[0];
  }
  return '';
}

function writeCellInPlace(XLSX, ws, rowIdx, colIdx, value, hyperlinkUrl = '') {
  const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
  const strVal = String(value ?? '');
  const cellObj = { t: 's', v: strVal };
  const cleanUrl = String(hyperlinkUrl || '').trim();
  if (cleanUrl && /^https?:\/\//i.test(cleanUrl)) {
    cellObj.l = { Target: cleanUrl, Tooltip: cleanUrl };
  }
  ws[addr] = cellObj;

  // 扩展 !ref 范围防止新列被忽略
  if (ws['!ref']) {
    const range = XLSX.utils.decode_range(ws['!ref']);
    if (rowIdx > range.e.r) range.e.r = rowIdx;
    if (colIdx > range.e.c) range.e.c = colIdx;
    ws['!ref'] = XLSX.utils.encode_range(range);
  }
}

// 免脚本直接回填状态 + 写入纯超链接（一点就开，绝不拼中文位置后缀）
ipcMain.handle('batch:updateCloudStatus', async (_event, payload = {}) => {
  const mode = String(payload.sourceMode || payload.source || 'excel');
  const statusText = statusToChinese(payload.status);
  let resultNote = String(payload.note || '').trim();
  let uploadedDriveLink = '';

  try {
    const targetFolderUrl = String(
      payload.targetDest || payload.defaultOutputDriveUrl || payload.bridgeDriveFolderLink || ''
    ).trim();

    if (payload.status === 'done' && payload.filePath) {
      // 1) 若配置了服务账号且填写了 Google Drive 目标文件夹链接，优先通过 Drive API v3 直接上传并拿单文件云端直链
      if (extractDriveFolderId(targetFolderUrl) && loadServiceAccountCreds()) {
        try {
          const upRes = await uploadLocalFileToGoogleDrive({
            localFilePath: payload.filePath,
            targetFolderUrl,
            dateStr: payload.dateStr || '',
            requester: payload.requester || '',
            classifyByDateRequester: payload.classifyByDateRequester !== false
          });
          if (upRes && upRes.ok && upRes.webViewLink) {
            uploadedDriveLink = upRes.webViewLink;
            resultNote = upRes.webViewLink;
          }
        } catch (_) {}
      }

      // 2) 免服务账号（macOS Google Drive 同步盘）：等待同步后自动读取单文件（或子目录）真实云端直链
      if (!uploadedDriveLink) {
        const macDriveUrl = await resolveMacGoogleDriveFileLink(payload.filePath, 22000);
        if (macDriveUrl) {
          uploadedDriveLink = macDriveUrl;
          resultNote = macDriveUrl;
        }
      }

      // 3) 兜底：仅填纯净的云端目标文件夹超链接（绝不拼接「云端位置：...」，确保一点即开）
      if (!resultNote) {
        const cleanUrl = buildCleanCloudUrlFallback(targetFolderUrl);
        if (cleanUrl) {
          uploadedDriveLink = cleanUrl;
          resultNote = cleanUrl;
        } else {
          resultNote = path.basename(payload.filePath);
        }
      }
    }

    const isHttpLink = /^https?:\/\//i.test(resultNote);
    const linkTarget = uploadedDriveLink || (isHttpLink ? resultNote : '');

    // 方案 A：免脚本原地更新本地同步盘 Excel (.xlsx) 单元格并写入原生超链接（保留其他行全部格式与超链接）
    if (mode === 'excel' && payload.excelFilePath && fs.existsSync(payload.excelFilePath)) {
      const XLSX = loadXlsxModule();
      if (!XLSX) return { ok: false, error: '未安装 xlsx 模块' };
      return await withExcelFileLock(async () => {
        const wb = XLSX.readFile(payload.excelFilePath);
        const sheetName = (payload.sheetTabName && wb.SheetNames.includes(payload.sheetTabName))
          ? payload.sheetTabName
          : wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (rows.length >= 2) {
          const cols = detectHeaderColumnIndices(rows[0]);
          let targetIdx = Number(payload.rowNumber || 0) - 1;
          if (cols.idxId >= 0 && payload.cloudKey) {
            const foundIdx = rows.findIndex((r, i) => i > 0 && String(r[cols.idxId] || '').trim() === String(payload.cloudKey));
            if (foundIdx > 0) targetIdx = foundIdx;
          }
          if (targetIdx >= 1 && targetIdx < rows.length) {
            const statusCol = cols.idxStatus >= 0 ? cols.idxStatus : 10;
            const resultCol = cols.idxResult >= 0 ? cols.idxResult : 11;
            const fnCol = cols.idxFn >= 0 ? cols.idxFn : 8;

            writeCellInPlace(XLSX, ws, targetIdx, statusCol, statusText, '');
            if (resultNote) {
              // 若为云端链接，写入原生可点击超链接单元格（显示干净链接或文件名）
              writeCellInPlace(XLSX, ws, targetIdx, resultCol, resultNote, linkTarget);
            }
            if (payload.filename && !String(rows[targetIdx][fnCol] || '').trim()) {
              writeCellInPlace(XLSX, ws, targetIdx, fnCol, payload.filename, '');
            }

            const tmpPath = `${payload.excelFilePath}.velox.tmp.xlsx`;
            XLSX.writeFile(wb, tmpPath);
            fs.renameSync(tmpPath, payload.excelFilePath);
            return { ok: true, mode: 'excel', uploadedDriveLink: linkTarget, resultNote };
          }
        }
        return { ok: false, error: 'Excel 中未定位到对应任务行' };
      });
    }

    // 方案 B：免脚本通过 Google Sheets API v4 直接回填原生云端表格（自动写入 =HYPERLINK 超链接公式）
    if (mode === 'gsheet_sa' && payload.cloudSheetUrl && loadServiceAccountCreds()) {
      const sheetId = extractSpreadsheetId(payload.cloudSheetUrl);
      if (!sheetId) return { ok: false, error: '无效的 Google 表格链接' };
      const token = await getGoogleServiceAccountToken();
      let tabName = String(payload.sheetTabName || '').trim();
      if (!tabName) {
        const metaResp = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const metaJson = await metaResp.json().catch(() => ({}));
        tabName = metaJson?.sheets?.[0]?.properties?.title || 'Sheet1';
      }
      const safeTab = `'${tabName.replace(/'/g, "''")}'`;
      const headResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(`${safeTab}!A1:Z1`)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const headJson = await headResp.json().catch(() => ({}));
      const cols = detectHeaderColumnIndices(headJson?.values?.[0] || []);
      const rowNum = Number(payload.rowNumber || 0);
      if (rowNum < 2) return { ok: false, error: '缺少有效行号' };

      const updates = [];
      if (cols.idxStatus >= 0) {
        updates.push({ range: `${safeTab}!${colIndexToA1(cols.idxStatus)}${rowNum}`, values: [[statusText]] });
      }
      if (cols.idxResult >= 0 && resultNote) {
        const cellVal = linkTarget
          ? `=HYPERLINK("${linkTarget.replace(/"/g, '""')}","${(payload.filename || linkTarget).replace(/"/g, '""')}")`
          : resultNote;
        updates.push({ range: `${safeTab}!${colIndexToA1(cols.idxResult)}${rowNum}`, values: [[cellVal]] });
      }
      if (cols.idxFn >= 0 && payload.filename) {
        updates.push({ range: `${safeTab}!${colIndexToA1(cols.idxFn)}${rowNum}`, values: [[payload.filename]] });
      }
      if (updates.length > 0) {
        const upResp = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: updates })
          }
        );
        if (!upResp.ok) {
          const errJson = await upResp.json().catch(() => ({}));
          return { ok: false, error: `回填 Google 表格失败: ${errJson?.error?.message || upResp.status}` };
        }
      }
      return { ok: true, mode: 'gsheet_sa', uploadedDriveLink: linkTarget, resultNote };
    }

    return { ok: true, skipped: true, uploadedDriveLink: linkTarget, resultNote };
  } catch (err) {
    return { ok: false, error: err.message || String(err), uploadedDriveLink };
  }
});

// 统一解析单元格里的多张垫图（支持 Google Drive 分享链接 [含私有服务账号下载]、普通 https 图片、本地路径）
ipcMain.handle('batch:resolveRefImages', async (_event, payload = {}) => {
  const rawStr = String(payload.refPath || '').trim();
  if (!rawStr) return { ok: true, images: [] };

  const tokens = rawStr
    .split(/[\r\n,;，；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);

  const images = [];
  let saToken = '';
  const hasSa = Boolean(loadServiceAccountCreds());

  for (let i = 0; i < tokens.length; i += 1) {
    const item = tokens[i];
    try {
      let buf = null;
      let mimeType = 'image/png';
      let name = `ref_${Date.now()}_${i + 1}.png`;

      if (/^https?:\/\//i.test(item)) {
        const driveId = extractDriveFileId(item);
        if (driveId) {
          // 1) 若已配服务账号，优先用 Drive API v3 下载（支持私有共享文件）
          if (hasSa) {
            try {
              if (!saToken) saToken = await getGoogleServiceAccountToken();
              const dResp = await fetch(
                `https://www.googleapis.com/drive/v3/files/${driveId}?alt=media&supportsAllDrives=true`,
                { headers: { Authorization: `Bearer ${saToken}` } }
              );
              if (dResp.ok) {
                const ct = String(dResp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
                if (ct.startsWith('image/')) mimeType = ct;
                buf = Buffer.from(await dResp.arrayBuffer());
              }
            } catch (_) {}
          }
          // 2) 回退公开 Google Drive 直链下载
          if (!buf) {
            const directUrl = `https://drive.google.com/uc?export=download&id=${driveId}`;
            const resp = await fetch(directUrl, { redirect: 'follow', headers: { 'User-Agent': `Velo-X/${app.getVersion()}` } });
            if (resp.ok) {
              const ct = String(resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
              if (ct.startsWith('image/')) {
                mimeType = ct;
                buf = Buffer.from(await resp.arrayBuffer());
              }
            }
          }
        } else {
          const u = new URL(item);
          const h = u.hostname.toLowerCase();
          if (h === 'localhost' || h === '::1' || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h)) {
            continue;
          }
          const resp = await fetch(item, { redirect: 'follow', headers: { Accept: 'image/*,*/*;q=0.8' } });
          if (resp.ok) {
            const ct = String(resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
            if (ct.startsWith('image/')) mimeType = ct;
            buf = Buffer.from(await resp.arrayBuffer());
          }
        }
      } else if (fs.existsSync(item)) {
        const stat = fs.statSync(item);
        if (stat.isFile() && stat.size <= 20 * 1024 * 1024) {
          const ext = path.extname(item).toLowerCase();
          mimeType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
          name = path.basename(item);
          buf = fs.readFileSync(item);
        }
      }

      if (buf && buf.length >= 500 && buf.length <= 20 * 1024 * 1024) {
        const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : mimeType.includes('webp') ? 'webp' : 'png';
        if (!/\.(png|jpg|jpeg|webp)$/i.test(name)) name = `ref_${Date.now()}_${i + 1}.${ext}`;
        images.push({
          name,
          mimeType,
          dataUrl: `data:${mimeType};base64,${buf.toString('base64')}`
        });
      }
    } catch (_) {}
  }

  return { ok: true, images };
});

ipcMain.handle('batch:readLocalRefImage', async (_event, filePath) => {
  try {
    const p = String(filePath || '').trim();
    if (!p || !fs.existsSync(p)) return { ok: false };
    const stat = fs.statSync(p);
    if (!stat.isFile() || stat.size > 20 * 1024 * 1024) return { ok: false };
    const ext = path.extname(p).toLowerCase();
    const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
    const b64 = fs.readFileSync(p).toString('base64');
    return {
      ok: true,
      image: { name: path.basename(p), mimeType: mime, dataUrl: `data:${mime};base64,${b64}` }
    };
  } catch (_) {
    return { ok: false };
  }
});

// 🌐 外接网页版剪辑软件清单持久化
ipcMain.handle('webEditors:getList', () => {
  try {
    const fp = getWebEditorsFile();
    if (fs.existsSync(fp)) {
      const list = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (Array.isArray(list)) return { ok: true, list };
    }
  } catch (_) {}
  return { ok: true, list: [] };
});

ipcMain.handle('webEditors:saveList', (_event, list = []) => {
  try {
    const clean = Array.isArray(list) ? list.slice(0, 30) : [];
    fs.writeFileSync(getWebEditorsFile(), JSON.stringify(clean, null, 2), 'utf8');
    return { ok: true, list: clean };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});
