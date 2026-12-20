const DEFAULT_THEME = {
  appearanceMode: 'dark',
  themeId: 'month-11',
  partialAccent: true,
  customColors: {
    enabled: false,
    bgRoot: '#0d1117',
    bgSidebar: '#131922',
    bgCard: '#161d27',
    accent: '#6366f1'
  },
  decor: {
    enabled: true,
    position: 'top-right',
    customImageDataUrl: '',
    size: 52,
    snowflakes: true,
    particleMode: 'snow',
    particleDensity: 'low',
    topGarland: true,
    searchPerch: true,
    btnCorner: true
  }
};

let state = null;
let currentView = 'commander';
let activeGroupId = 'all';
let activeAccount = null;
let openDetailTabIds = [];
let previewDetailTabId = '';
const pinnedDetailTabIds = new Set();
const DETAIL_MAX_UNPINNED_TABS = 5;
let detailSidebarCollapsed = false;
let detailSidebarFilter = 'all';
let detailSidebarGroupId = 'all';
let poppedOutMemberIds = new Set();
let editingCloudAccount = null;
let editingCloudProfileId = null;
let contextTarget = null;
let cookieTargetPartition = '';
let cookieTargetWebview = null;
let lastForwardedLeaderMsg = '';
let toastTimer = null;

// 快捷搜索与状态筛选
let searchQuery = '';
let quickFilter = 'all'; // 'all' | 'pinned' | 'unread' | 'awake' | 'need-login'

// 拖拽状态
let draggingGroupId = null;
let draggingAccountId = null;

// 审批 & 跟进日志 + 连续回复计数器
const approverLogs = [];
const autoFollowUpCounter = new Map();
const processedFollowUpKeys = new Set();
const consecutiveBlacklistBlocks = new Map();
const apScopeSelectedGroups = new Set();
const apScopeSelectedAccounts = new Set();
const fuScopeSelectedGroups = new Set();
const fuScopeSelectedAccounts = new Set();

// 总指挥调度状态
let cmdScope = 'all';
let cmdSelectedIds = new Set();
let expandedGroups = new Set(['ops-a']);
let lastFailedTargets = [];
let lastFailedText = '';
let hoverShowTimer = null;
let hoverHideTimer = null;
const chatgptWebviewMap = new Map();
let activeChatGptAccount = null;
const flowWebviewMap = new Map();
let activeFlowAccount = null;
const flowBusyAccounts = new Set();
const flowPoolBusyIds = new Set();
let activeFlowRunnerKey = null;
let activeFlowPartition = '';
let activeFlowLabel = '';
let poolImportTarget = 'chatgpt'; // 'chatgpt' | 'flow'
const bridgeLogs = [];
const processedBridgeKeys = new Set();
const bridgeBusyAccounts = new Set();
const bridgeQueues = new Map(); // accountId -> Array<{promptText, filename}>
const poolBusyIds = new Set();
const runnerImageCounts = new Map(); // runnerKey -> number of generated images since last fresh chat
let activeChatGptRunnerKey = null;
let activeChatGptPartition = '';
let activeChatGptLabel = '';

// 按需唤醒 Webview 池
const webviewMap = new Map();

/* ================= 12 个月份主题与小巧右上角挂件 ================= */
const MONTH_THEMES = [
  {
    id: 'month-1', month: '1月 · 初雪', desc: '冰晶蓝 · 银雪',
    bgRootDark: '#0e131a', bgSidebarDark: '#141c26', bgCardDark: '#17202c', bgCardHoverDark: '#1e2938', bgInputDark: '#0b0f15',
    bgRootLight: '#f3f6fa', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#f8fafc', bgInputLight: '#f1f5f9',
    accent: '#38bdf8', accent2: '#818cf8',
    svg: `<svg viewBox="0 0 64 64" fill="none"><path d="M32 8V56M8 32H56M15 15L49 49M49 15L15 49" stroke="#7dd3fc" stroke-width="2.6" stroke-linecap="round"/><circle cx="32" cy="32" r="5" fill="#e0f2fe"/></svg>`
  },
  {
    id: 'month-2', month: '2月 · 新春', desc: '暖红 · 灯笼',
    bgRootDark: '#150e12', bgSidebarDark: '#1e141a', bgCardDark: '#22171e', bgCardHoverDark: '#2b1d26', bgInputDark: '#100a0d',
    bgRootLight: '#faf5f5', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#fff7f7', bgInputLight: '#f9f1f1',
    accent: '#f43f5e', accent2: '#fb923c',
    svg: `<svg viewBox="0 0 64 64" fill="none"><rect x="18" y="16" width="28" height="34" rx="13" fill="#e11d48" stroke="#fda4af" stroke-width="2"/><path d="M26 11H38M27 50V58M32 50V60M37 50V58" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"/></svg>`
  },
  {
    id: 'month-3', month: '3月 · 樱花', desc: '暮樱粉 · 花瓣',
    bgRootDark: '#140f18', bgSidebarDark: '#1c1522', bgCardDark: '#201827', bgCardHoverDark: '#291f32', bgInputDark: '#0f0b12',
    bgRootLight: '#faf5f9', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#fdf7fc', bgInputLight: '#f7f0f6',
    accent: '#f472b6', accent2: '#c084fc',
    svg: `<svg viewBox="0 0 64 64" fill="none"><path d="M32 14C37 22 37 29 32 32C27 29 27 22 32 14ZM50 32C42 37 35 37 32 32C35 27 42 27 50 32ZM32 50C27 42 27 35 32 32C37 35 37 42 32 50ZM14 32C22 27 29 27 32 32C29 37 22 37 14 32Z" fill="#f9a8d4"/><circle cx="32" cy="32" r="4" fill="#fef08a"/></svg>`
  },
  {
    id: 'month-4', month: '4月 · 谷雨', desc: '森绿 · 嫩芽',
    bgRootDark: '#0c1512', bgSidebarDark: '#111e1a', bgCardDark: '#14231e', bgCardHoverDark: '#1a2d27', bgInputDark: '#09100e',
    bgRootLight: '#f3f8f6', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#f6fbf9', bgInputLight: '#edf4f1',
    accent: '#10b981', accent2: '#34d399',
    svg: `<svg viewBox="0 0 64 64" fill="none"><path d="M16 48C16 27 33 16 50 16C50 35 37 48 16 48Z" fill="#10b981"/><path d="M16 48L44 21" stroke="#a7f3d0" stroke-width="2.4" stroke-linecap="round"/></svg>`
  },
  {
    id: 'month-5', month: '5月 · 薄荷', desc: '青绿 · 清风',
    bgRootDark: '#0c1517', bgSidebarDark: '#111e21', bgCardDark: '#142327', bgCardHoverDark: '#1a2d32', bgInputDark: '#091012',
    bgRootLight: '#f2f8fa', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#f6fbfc', bgInputLight: '#ebf3f6',
    accent: '#06b6d4', accent2: '#2dd4bf',
    svg: `<svg viewBox="0 0 64 64" fill="none"><path d="M12 36C19 28 26 44 33 35C40 26 47 41 53 33" stroke="#22d3ee" stroke-width="3.6" stroke-linecap="round"/></svg>`
  },
  {
    id: 'month-6', month: '6月 · 仲夏', desc: '星蓝 · 双星',
    bgRootDark: '#0d121e', bgSidebarDark: '#131b2c', bgCardDark: '#161f33', bgCardHoverDark: '#1c2840', bgInputDark: '#090d16',
    bgRootLight: '#f3f5fb', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#f7f9fd', bgInputLight: '#edf0f8',
    accent: '#3b82f6', accent2: '#6366f1',
    svg: `<svg viewBox="0 0 64 64" fill="none"><path d="M32 12L37 25L51 26L40 35L44 49L32 41L20 49L24 35L13 26L27 25Z" fill="#60a5fa"/><circle cx="49" cy="15" r="3.5" fill="#fde047"/></svg>`
  },
  {
    id: 'month-7', month: '7月 · 盛夏', desc: '暖阳 · 琥珀',
    bgRootDark: '#16120d', bgSidebarDark: '#201a13', bgCardDark: '#251e16', bgCardHoverDark: '#2f261c', bgInputDark: '#110e0a',
    bgRootLight: '#fbf8f2', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#fdfaf5', bgInputLight: '#f7f3eb',
    accent: '#f59e0b', accent2: '#f97316',
    svg: `<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="13" fill="#fbbf24"/><path d="M32 9V15M32 49V55M9 32H15M49 32H55M16 16L20 20M44 44L48 48M48 16L44 20M20 44L16 48" stroke="#f59e0b" stroke-width="2.8" stroke-linecap="round"/></svg>`
  },
  {
    id: 'month-8', month: '8月 · 流萤', desc: '暮紫 · 星轨',
    bgRootDark: '#120e1b', bgSidebarDark: '#1a1427', bgCardDark: '#1e172d', bgCardHoverDark: '#261e39', bgInputDark: '#0e0b14',
    bgRootLight: '#f6f4fb', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#f9f8fd', bgInputLight: '#f0edf8',
    accent: '#a855f7', accent2: '#ec4899',
    svg: `<svg viewBox="0 0 64 64" fill="none"><ellipse cx="32" cy="32" rx="22" ry="10" transform="rotate(-22 32 32)" stroke="#c084fc" stroke-width="2.2"/><circle cx="32" cy="32" r="7" fill="#e879f9"/></svg>`
  },
  {
    id: 'month-9', month: '9月 · 金秋', desc: '桂月 · 暖金',
    bgRootDark: '#15130d', bgSidebarDark: '#1f1b13', bgCardDark: '#242016', bgCardHoverDark: '#2e281c', bgInputDark: '#100e0a',
    bgRootLight: '#faf8f2', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#fdfcf7', bgInputLight: '#f5f2e8',
    accent: '#eab308', accent2: '#d97706',
    svg: `<svg viewBox="0 0 64 64" fill="none"><path d="M40 15C28 17 20 26 20 37C20 47 29 54 41 53C32 49 28 41 29 32C30 24 34 19 40 15Z" fill="#facc15"/></svg>`
  },
  {
    id: 'month-10', month: '10月 · 红枫', desc: '霜枫 · 赤陶',
    bgRootDark: '#17100d', bgSidebarDark: '#211713', bgCardDark: '#261b16', bgCardHoverDark: '#30221c', bgInputDark: '#120c0a',
    bgRootLight: '#faf5f3', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#fdf8f6', bgInputLight: '#f6efec',
    accent: '#ea580c', accent2: '#ef4444',
    svg: `<svg viewBox="0 0 64 64" fill="none"><path d="M32 11L38 24L52 23L43 34L49 47L34 43L32 55L30 43L15 47L21 34L12 23L26 24Z" fill="#f97316"/></svg>`
  },
  {
    id: 'month-11', month: '11月 · 曜石', desc: '深海灰蓝 · 经典',
    bgRootDark: '#0d1117', bgSidebarDark: '#131922', bgCardDark: '#161d27', bgCardHoverDark: '#1d2633', bgInputDark: '#0f141c',
    bgRootLight: '#f4f6f9', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#f8fafc', bgInputLight: '#f1f5f9',
    accent: '#6366f1', accent2: '#8b5cf6',
    svg: `<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="20" fill="rgba(99,102,241,0.16)" stroke="#818cf8" stroke-width="2"/><path d="M22 41V23L32 34L42 23V41" stroke="#c7d2fe" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  },
  {
    id: 'month-12', month: '12月 · 圣诞', desc: '松绿 · 圣诞挂球',
    bgRootDark: '#0d1512', bgSidebarDark: '#121e1a', bgCardDark: '#15231e', bgCardHoverDark: '#1b2d27', bgInputDark: '#0a100e',
    bgRootLight: '#f3f8f5', bgSidebarLight: '#ffffff', bgCardLight: '#ffffff', bgCardHoverLight: '#f6fbf8', bgInputLight: '#edf4f0',
    accent: '#22c55e', accent2: '#ef4444',
    svg: `<svg viewBox="0 0 64 64" fill="none"><line x1="32" y1="4" x2="32" y2="18" stroke="#cbd5e1" stroke-width="2"/><rect x="27" y="16" width="10" height="5" rx="2" fill="#eab308"/><circle cx="32" cy="36" r="15" fill="#dc2626" stroke="#fca5a5" stroke-width="1.8"/><path d="M32 26L34.6 32L41 32.5L36 36.8L37.6 43L32 39.5L26.4 43L28 36.8L23 32.5L29.4 32Z" fill="#fde047"/></svg>`
  }
];


/* ================= 界面挂件 / 装饰贴图（UI Overlays） ================= */
function getThemeOverlays(themeId) {
  const auroraBar = (c1, c2, c3) => `
    <svg viewBox="0 0 1200 44" preserveAspectRatio="none" fill="none">
      <defs>
        <linearGradient id="aur_${themeId}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${c1}" stop-opacity="0.32"/>
          <stop offset="48%" stop-color="${c2}" stop-opacity="0.26"/>
          <stop offset="100%" stop-color="${c3}" stop-opacity="0.32"/>
        </linearGradient>
        <radialGradient id="glow_${themeId}" cx="50%" cy="0%" r="70%">
          <stop offset="0%" stop-color="${c2}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="${c2}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="1200" height="44" fill="url(#aur_${themeId})"/>
      <ellipse cx="600" cy="0" rx="460" ry="38" fill="url(#glow_${themeId})"/>
      <path d="M0 10 Q 150 28 300 12 T 600 14 T 900 12 T 1200 10" stroke="${c2}" stroke-opacity="0.38" stroke-width="1.5" fill="none"/>
      ${[90, 230, 390, 540, 700, 860, 1020, 1130].map((x, i) => {
        const col = [c1, c2, c3][i % 3];
        const y = i % 2 === 0 ? 14 : 21;
        return `<circle cx="${x}" cy="${y}" r="8" fill="${col}" opacity="0.16"/><circle cx="${x}" cy="${y}" r="2.8" fill="#ffffff" opacity="0.75"/>`;
      }).join('')}
    </svg>`;

  // 梦幻立体卡通小雪人（带柔光与腮红）
  const dreamySnowman = `
    <svg viewBox="0 0 64 52" fill="none">
      <defs>
        <radialGradient id="snBody" cx="38%" cy="32%" r="65%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="75%" stop-color="#e2e8f0"/>
          <stop offset="100%" stop-color="#cbd5e1"/>
        </radialGradient>
        <linearGradient id="snHat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fb7185"/>
          <stop offset="100%" stop-color="#e11d48"/>
        </linearGradient>
      </defs>
      <circle cx="32" cy="28" r="14" fill="url(#snBody)"/>
      <path d="M19 16 C22 5 39 3 44 14 Z" fill="url(#snHat)"/>
      <rect x="17" y="13" width="29" height="5.5" rx="2.7" fill="#fff1f2"/>
      <circle cx="45" cy="9" r="3.6" fill="#ffffff"/>
      <circle cx="27" cy="26" r="2" fill="#1e293b"/>
      <circle cx="37" cy="26" r="2" fill="#1e293b"/>
      <circle cx="27.6" cy="25.3" r="0.7" fill="#ffffff"/>
      <circle cx="37.6" cy="25.3" r="0.7" fill="#ffffff"/>
      <ellipse cx="23.5" cy="29.5" rx="2.6" ry="1.5" fill="#fda4af" opacity="0.75"/>
      <ellipse cx="40.5" cy="29.5" rx="2.6" ry="1.5" fill="#fda4af" opacity="0.75"/>
      <path d="M32 27.5 L38 29.5 L32 31.2 Z" fill="#fb923c"/>
      <path d="M21 38 Q32 42 43 38" stroke="#f43f5e" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="18" cy="43" rx="6" ry="3.8" fill="url(#snBody)"/>
      <ellipse cx="46" cy="43" rx="6" ry="3.8" fill="url(#snBody)"/>
    </svg>`;

  // 梦幻云朵小星猫（趴在搜索框上）
  const dreamyCloudCat = `
    <svg viewBox="0 0 64 52" fill="none">
      <defs>
        <radialGradient id="catGlow" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#fdf4ff"/>
          <stop offset="65%" stop-color="#e9d5ff"/>
          <stop offset="100%" stop-color="#c084fc"/>
        </radialGradient>
      </defs>
      <path d="M18 22 L15 8 L27 16 Z" fill="#d8b4fe"/>
      <path d="M46 22 L49 8 L37 16 Z" fill="#d8b4fe"/>
      <ellipse cx="32" cy="29" rx="16" ry="13.5" fill="url(#catGlow)"/>
      <circle cx="26" cy="28" r="2.1" fill="#3b0764"/>
      <circle cx="38" cy="28" r="2.1" fill="#3b0764"/>
      <circle cx="26.7" cy="27.3" r="0.8" fill="#ffffff"/>
      <circle cx="38.7" cy="27.3" r="0.8" fill="#ffffff"/>
      <ellipse cx="21.5" cy="31.5" rx="2.8" ry="1.5" fill="#f472b6" opacity="0.65"/>
      <ellipse cx="42.5" cy="31.5" rx="2.8" ry="1.5" fill="#f472b6" opacity="0.65"/>
      <path d="M29.5 31.5 Q32 34 34.5 31.5" stroke="#581c87" stroke-width="1.6" stroke-linecap="round"/>
      <ellipse cx="18" cy="43" rx="6" ry="3.5" fill="#f3e8ff"/>
      <ellipse cx="46" cy="43" rx="6" ry="3.5" fill="#f3e8ff"/>
    </svg>`;

  // 梦幻发光樱花精灵
  const dreamySakura = `
    <svg viewBox="0 0 64 52" fill="none">
      <defs>
        <radialGradient id="sakG" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stop-color="#fff1f2"/>
          <stop offset="60%" stop-color="#f9a8d4"/>
          <stop offset="100%" stop-color="#ec4899"/>
        </radialGradient>
      </defs>
      <circle cx="32" cy="27" r="18" fill="#f472b6" opacity="0.18"/>
      <path d="M32 7 C38 17 38 24 32 27 C26 24 26 17 32 7 Z" fill="url(#sakG)"/>
      <path d="M51 24 C42 30 35 30 32 27 C35 21 42 21 51 24 Z" fill="url(#sakG)"/>
      <path d="M13 24 C22 21 29 21 32 27 C29 30 22 30 13 24 Z" fill="url(#sakG)"/>
      <path d="M44 44 C36 39 32 34 32 27 C38 30 42 36 44 44 Z" fill="url(#sakG)"/>
      <path d="M20 44 C22 36 26 30 32 27 C32 34 28 39 20 44 Z" fill="url(#sakG)"/>
      <circle cx="32" cy="27" r="4.5" fill="#fef08a"/>
    </svg>`;

  // 梦幻发光小圣诞帽 / 星月贴图
  const dreamyHat = `
    <svg viewBox="0 0 36 36" fill="none">
      <defs>
        <linearGradient id="hatG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fb7185"/>
          <stop offset="100%" stop-color="#dc2626"/>
        </linearGradient>
      </defs>
      <path d="M7 24 C9 11 19 6 28 11 C24 16 23 20 24 24 Z" fill="url(#hatG)"/>
      <rect x="4" y="22" width="23" height="6" rx="3" fill="#ffffff"/>
      <circle cx="29" cy="12" r="3.6" fill="#ffffff"/>
    </svg>`;

  const dreamySparkle = (c1, c2) => `
    <svg viewBox="0 0 36 36" fill="none">
      <defs>
        <radialGradient id="sp_${themeId}" cx="40%" cy="40%" r="60%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="50%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </radialGradient>
      </defs>
      <path d="M18 3 L21.5 14.5 L33 18 L21.5 21.5 L18 33 L14.5 21.5 L3 18 L14.5 14.5 Z" fill="url(#sp_${themeId})"/>
    </svg>`;

  const map = {
    'month-1':  { garland: auroraBar('#38bdf8', '#818cf8', '#e0f2fe'), perch: dreamySnowman,  corner: dreamySparkle('#bae6fd', '#38bdf8') },
    'month-2':  { garland: auroraBar('#f43f5e', '#fbbf24', '#fb923c'), perch: dreamyCloudCat, corner: dreamySparkle('#fde047', '#f43f5e') },
    'month-3':  { garland: auroraBar('#f472b6', '#f9a8d4', '#c084fc'), perch: dreamySakura,   corner: dreamySparkle('#fbcfe8', '#f472b6') },
    'month-4':  { garland: auroraBar('#10b981', '#6ee7b7', '#38bdf8'), perch: dreamyCloudCat, corner: dreamySparkle('#a7f3d0', '#10b981') },
    'month-5':  { garland: auroraBar('#06b6d4', '#67e8f9', '#34d399'), perch: dreamyCloudCat, corner: dreamySparkle('#a5f3fc', '#06b6d4') },
    'month-6':  { garland: auroraBar('#3b82f6', '#818cf8', '#fde047'), perch: dreamyCloudCat, corner: dreamySparkle('#93c5fd', '#6366f1') },
    'month-7':  { garland: auroraBar('#f59e0b', '#fcd34d', '#fb923c'), perch: dreamyCloudCat, corner: dreamySparkle('#fef08a', '#f59e0b') },
    'month-8':  { garland: auroraBar('#a855f7', '#e879f9', '#818cf8'), perch: dreamyCloudCat, corner: dreamySparkle('#f0abfc', '#a855f7') },
    'month-9':  { garland: auroraBar('#eab308', '#fde047', '#f59e0b'), perch: dreamyCloudCat, corner: dreamySparkle('#fef08a', '#eab308') },
    'month-10': { garland: auroraBar('#ea580c', '#fb923c', '#facc15'), perch: dreamySakura,   corner: dreamySparkle('#fed7aa', '#ea580c') },
    'month-11': { garland: auroraBar('#6366f1', '#a855f7', '#38bdf8'), perch: dreamyCloudCat, corner: dreamySparkle('#c7d2fe', '#6366f1') },
    'month-12': { garland: auroraBar('#ef4444', '#22c55e', '#facc15'), perch: dreamySnowman,  corner: dreamyHat }
  };
  return map[themeId] || map['month-12'];
}

// DOM 引用
const snowLayer = document.getElementById('snowLayer');
const cornerDecorLayer = document.getElementById('cornerDecorLayer');
const topGarlandOverlay = document.getElementById('topGarlandOverlay');
const searchPerchOverlay = document.getElementById('searchPerchOverlay');
const btnCornerOverlay = document.getElementById('btnCornerOverlay');
const cmdPresetPills = document.getElementById('cmdPresetPills');
const cmdAddPresetBtn = document.getElementById('cmdAddPresetBtn');
const quickPresetModal = document.getElementById('quickPresetModal');
const qpTitleInput = document.getElementById('qpTitleInput');
const qpContentInput = document.getElementById('qpContentInput');
const qpCancelBtn = document.getElementById('qpCancelBtn');
const qpConfirmBtn = document.getElementById('qpConfirmBtn');
const activeSessionCounter = document.getElementById('activeSessionCounter');
const maxActiveInput = document.getElementById('maxActiveInput');
const maxActiveUnlimitedChk = document.getElementById('maxActiveUnlimitedChk');
const wakeCurrentGroupBtn = document.getElementById('wakeCurrentGroupBtn');
const sleepAllBtn = document.getElementById('sleepAllBtn');
const clearCacheBtn = document.getElementById('clearCacheBtn');
const commanderTopbar = document.getElementById('commanderTopbar');
const toggleTopToolsBtn = document.getElementById('toggleTopToolsBtn');
const topbarCollapsibleDrawer = document.getElementById('topbarCollapsibleDrawer');
const cmdDispatchCard = document.getElementById('cmdDispatchCard');
const cmdDispatchCollapsedHint = document.getElementById('cmdDispatchCollapsedHint');
const cmdScopeTabsWrap = document.getElementById('cmdScopeTabsWrap');
const toggleDispatchBtn = document.getElementById('toggleDispatchBtn');
const cmdDispatchBody = document.getElementById('cmdDispatchBody');
const markAllReadBtn = document.getElementById('markAllReadBtn');

const navCommanderBtn = document.getElementById('navCommanderBtn');
const navLeaderBtn = document.getElementById('navLeaderBtn');
const navStudioBtn = document.getElementById('navStudioBtn');
const viewCommander = document.getElementById('viewCommander');
const viewLeader = document.getElementById('viewLeader');
const viewStudio = document.getElementById('viewStudio');

const groupListEl = document.getElementById('groupList');
const newGroupInputEl = document.getElementById('newGroupInput');
const addGroupBtnEl = document.getElementById('addGroupBtn');

const currentGroupTitleEl = document.getElementById('currentGroupTitle');
const accountCountEl = document.getElementById('accountCount');
const keepAwakeBtn = document.getElementById('keepAwakeBtn');
const modeToggleBtn = document.getElementById('modeToggleBtn');
const dashImgStats = document.getElementById('dashImgStats');
const dashQueueCount = document.getElementById('dashQueueCount');
const dashApproverStats = document.getElementById('dashApproverStats');
const dashStalledList = document.getElementById('dashStalledList');
const openThemeBtn = document.getElementById('openThemeBtn');
const openApproverBtn = document.getElementById('openApproverBtn');
const openGlobalCloudBtn = document.getElementById('openGlobalCloudBtn');
const broadcastCloudBtn = document.getElementById('broadcastCloudBtn');
const openBackupBtn = document.getElementById('openBackupBtn');
const batchImportChromeBtn = document.getElementById('batchImportChromeBtn');
const syncAllBtnEl = document.getElementById('syncAllBtn');
const newAccountNameEl = document.getElementById('newAccountName');
const newAccountGroupEl = document.getElementById('newAccountGroup');
const addAccountBtnEl = document.getElementById('addAccountBtn');
const webviewPoolEl = document.getElementById('webviewPool');

const cmdGroupPicker = document.getElementById('cmdGroupPicker');
const cmdTargetGroupSelect = document.getElementById('cmdTargetGroupSelect');
const cmdMemberPicker = document.getElementById('cmdMemberPicker');
const cmdMessageInput = document.getElementById('cmdMessageInput');
const cmdSendBtn = document.getElementById('cmdSendBtn');
const cmdDispatchLog = document.getElementById('cmdDispatchLog');
const cmdRetryWrap = document.getElementById('cmdRetryWrap');
const cmdRetryFailedBtn = document.getElementById('cmdRetryFailedBtn');
const hoverHistoryPopover = document.getElementById('hoverHistoryPopover');
const autoSortLatestToggle = document.getElementById('autoSortLatestToggle');
const cmdOnlineSummary = document.getElementById('cmdOnlineSummary');
const memberSearchInput = document.getElementById('memberSearchInput');
const pinnedSectionWrap = document.getElementById('pinnedSectionWrap');
const pinnedFeedList = document.getElementById('pinnedFeedList');
const commanderFeedList = document.getElementById('commanderFeedList');

// 组长 Muse DOM
const leaderStatusPill = document.getElementById('leaderStatusPill');
const leaderModeToggleBtn = document.getElementById('leaderModeToggleBtn');
const leaderThemeBtn = document.getElementById('leaderThemeBtn');
const leaderApproverBtn = document.getElementById('leaderApproverBtn');
const leaderCloudSettingsBtn = document.getElementById('leaderCloudSettingsBtn');
const leaderWakeSleepBtn = document.getElementById('leaderWakeSleepBtn');
const leaderCookieBtn = document.getElementById('leaderCookieBtn');
const leaderReloadBtn = document.getElementById('leaderReloadBtn');
const leaderWebviewHost = document.getElementById('leaderWebviewHost');
const leaderDailyReportBtn = document.getElementById('leaderDailyReportBtn');
const leaderInjectRosterBtn = document.getElementById('leaderInjectRosterBtn');
const leaderAutoForwardToggle = document.getElementById('leaderAutoForwardToggle');
const leaderScanAiCmdBtn = document.getElementById('leaderScanAiCmdBtn');
const leaderAiCmdPreview = document.getElementById('leaderAiCmdPreview');
const reportLeaderEnabledToggle = document.getElementById('reportLeaderEnabledToggle');
const reportLeaderTagInput = document.getElementById('reportLeaderTagInput');
const reportPoolBufferInput = document.getElementById('reportPoolBufferInput');
const reportCooldownInput = document.getElementById('reportCooldownInput');
const reportLeaderAckToggle = document.getElementById('reportLeaderAckToggle');
const commPoolStatusText = document.getElementById('commPoolStatusText');
const commPoolFlushBtn = document.getElementById('commPoolFlushBtn');
const commPoolClearBtn = document.getElementById('commPoolClearBtn');
const commPoolList = document.getElementById('commPoolList');
const leaderBroadcastReportRuleBtn = document.getElementById('leaderBroadcastReportRuleBtn');
const leaderSaveReportCfgBtn = document.getElementById('leaderSaveReportCfgBtn');
const leaderReportLogBox = document.getElementById('leaderReportLogBox');
const processedReportKeys = new Set();

// 沟通调度池（待报组长队列 + 待回传组员队列）与单人冷却记录
const pendingReportsToLeader = []; // Array<{ id, accountId, accountName, groupName, issueBody, timeStr, ts }>
const pendingRepliesToMembers = []; // Array<{ id, targetLabel, accountIds, text, timeStr, status }>
const memberReportCooldownMap = new Map(); // accountId -> lastReportTs
const waitingLeaderMemberIds = new Set(); // 当前正在等待组长裁定的组员 ID（轮巡期间不强制休眠）
let reportPoolFlushTimer = null;
let isFlushingReportPool = false;
let isDispatchingMemberReplies = false;
let rollingWakeCursor = 0;
let rollingWakeActiveBatchIds = new Set();
let rollingWakeReleaseTimer = null;
let rollingWakeIntervalTimer = null;
const templateListEl = document.getElementById('templateList');
const newTplTitle = document.getElementById('newTplTitle');
const newTplContent = document.getElementById('newTplContent');
const addTplBtn = document.getElementById('addTplBtn');

// 主题与装饰 DOM
const themeModal = document.getElementById('themeModal');
const btnAppearanceDark = document.getElementById('btnAppearanceDark');
const btnAppearanceLight = document.getElementById('btnAppearanceLight');
const partialAccentToggle = document.getElementById('partialAccentToggle');
const monthThemeGrid = document.getElementById('monthThemeGrid');
const resetThemeBtn = document.getElementById('resetThemeBtn');
const customColorToggle = document.getElementById('customColorToggle');
const colorBgRoot = document.getElementById('colorBgRoot');
const colorBgSidebar = document.getElementById('colorBgSidebar');
const colorBgCard = document.getElementById('colorBgCard');
const colorAccent = document.getElementById('colorAccent');
const decorEnabledToggle = document.getElementById('decorEnabledToggle');
const decorPositionSelect = document.getElementById('decorPositionSelect');
const decorSizeInput = document.getElementById('decorSizeInput');
const decorTopGarlandToggle = document.getElementById('decorTopGarlandToggle');
const decorSearchPerchToggle = document.getElementById('decorSearchPerchToggle');
const decorBtnCornerToggle = document.getElementById('decorBtnCornerToggle');
const decorParticleModeSelect = document.getElementById('decorParticleModeSelect');
const decorParticleDensitySelect = document.getElementById('decorParticleDensitySelect');

// 表格批量导入 DOM
const openTableImportBtn = document.getElementById('openTableImportBtn');
const tableImportModal = document.getElementById('tableImportModal');
const tableImportFileInput = document.getElementById('tableImportFileInput');
const tableImportExampleBtn = document.getElementById('tableImportExampleBtn');
const tableImportParseBtn = document.getElementById('tableImportParseBtn');
const tableImportTextarea = document.getElementById('tableImportTextarea');
const tableImportPreview = document.getElementById('tableImportPreview');
const tableImportCancelBtn = document.getElementById('tableImportCancelBtn');
const tableImportConfirmBtn = document.getElementById('tableImportConfirmBtn');

// 本地 ChatGPT 生图桥接 DOM
const openBridgeBtn = document.getElementById('openBridgeBtn');
const bridgeModal = document.getElementById('bridgeModal');
const bridgeEnabledToggle = document.getElementById('bridgeEnabledToggle');
const bridgeSaveDirInput = document.getElementById('bridgeSaveDirInput');
const bridgeSelectFolderBtn = document.getElementById('bridgeSelectFolderBtn');
const bridgeDriveFolderLinkInput = document.getElementById('bridgeDriveFolderLinkInput');
const bridgeSyncDelayInput = document.getElementById('bridgeSyncDelayInput');
const bridgeNewChatEveryNInput = document.getElementById('bridgeNewChatEveryNInput');
const bridgeTriggerTagInput = document.getElementById('bridgeTriggerTagInput');
const bridgeAutoSubfolderToggle = document.getElementById('bridgeAutoSubfolderToggle');
const bridgeSoundAlertToggle = document.getElementById('bridgeSoundAlertToggle');
const bridgeAutoPrefixToggle = document.getElementById('bridgeAutoPrefixToggle');
const bridgeAutoReplyToggle = document.getElementById('bridgeAutoReplyToggle');
const bridgeUseSharedPoolToggle = document.getElementById('bridgeUseSharedPoolToggle');
const bridgePoolList = document.getElementById('bridgePoolList');
const openPoolImportBtn = document.getElementById('openPoolImportBtn');
const bridgePoolNewNameInput = document.getElementById('bridgePoolNewNameInput');
const bridgePoolNewCategorySelect = document.getElementById('bridgePoolNewCategorySelect');
const bridgePoolNewCooldownInput = document.getElementById('bridgePoolNewCooldownInput');
const bridgePoolNewCookieInput = document.getElementById('bridgePoolNewCookieInput');
const bridgePoolAddBtn = document.getElementById('bridgePoolAddBtn');

// 号池批量导入弹窗 DOM
const poolBatchImportModal = document.getElementById('poolBatchImportModal');
const poolImportFileInput = document.getElementById('poolImportFileInput');
const poolImportExampleBtn = document.getElementById('poolImportExampleBtn');
const poolImportParseBtn = document.getElementById('poolImportParseBtn');
const poolImportTextarea = document.getElementById('poolImportTextarea');
const poolImportPreview = document.getElementById('poolImportPreview');
const poolImportCancelBtn = document.getElementById('poolImportCancelBtn');
const poolImportConfirmBtn = document.getElementById('poolImportConfirmBtn');
const bridgeReplyTemplateInput = document.getElementById('bridgeReplyTemplateInput');
const bridgeClearLogBtn = document.getElementById('bridgeClearLogBtn');
const bridgeLogList = document.getElementById('bridgeLogList');
const bridgeCancelBtn = document.getElementById('bridgeCancelBtn');
const bridgeSaveBtn = document.getElementById('bridgeSaveBtn');

// Google Flow 桥接设置 DOM
const tabBridgeGpt = document.getElementById('tabBridgeGpt');
const tabBridgeFlow = document.getElementById('tabBridgeFlow');
const paneBridgeGpt = document.getElementById('paneBridgeGpt');
const paneBridgeFlow = document.getElementById('paneBridgeFlow');
const flowEnabledToggle = document.getElementById('flowEnabledToggle');
const flowUrlInput = document.getElementById('flowUrlInput');
const flowSaveDirInput = document.getElementById('flowSaveDirInput');
const flowSelectFolderBtn = document.getElementById('flowSelectFolderBtn');
const flowDriveFolderLinkInput = document.getElementById('flowDriveFolderLinkInput');
const flowImageTagInput = document.getElementById('flowImageTagInput');
const flowVideoTagInput = document.getElementById('flowVideoTagInput');
const flowSyncDelayInput = document.getElementById('flowSyncDelayInput');
const flowAutoSubfolderToggle = document.getElementById('flowAutoSubfolderToggle');
const flowAutoReplyToggle = document.getElementById('flowAutoReplyToggle');
const flowReplyTemplateInput = document.getElementById('flowReplyTemplateInput');
const flowUseSharedPoolToggle = document.getElementById('flowUseSharedPoolToggle');
const flowPoolList = document.getElementById('flowPoolList');
const openFlowPoolImportBtn = document.getElementById('openFlowPoolImportBtn');
const flowPoolNewNameInput = document.getElementById('flowPoolNewNameInput');
const flowPoolNewCategorySelect = document.getElementById('flowPoolNewCategorySelect');
const flowPoolNewCooldownInput = document.getElementById('flowPoolNewCooldownInput');
const flowPoolNewCookieInput = document.getElementById('flowPoolNewCookieInput');
const flowPoolAddBtn = document.getElementById('flowPoolAddBtn');
const poolBatchImportTitle = document.getElementById('poolBatchImportTitle');

// 组员专属 Google Flow 弹窗 DOM
const flowModal = document.getElementById('flowModal');
const flowModalTitle = document.getElementById('flowModalTitle');
const flowModalPartition = document.getElementById('flowModalPartition');
const flowStatusBadge = document.getElementById('flowStatusBadge');
const flowGrabImageBtn = document.getElementById('flowGrabImageBtn');
const flowGrabVideoBtn = document.getElementById('flowGrabVideoBtn');
const flowCookieBtn = document.getElementById('flowCookieBtn');
const flowReloadBtn = document.getElementById('flowReloadBtn');
const flowCloseBtn = document.getElementById('flowCloseBtn');
const flowTestTypeSelect = document.getElementById('flowTestTypeSelect');
const flowTestPromptInput = document.getElementById('flowTestPromptInput');
const flowTestRunBtn = document.getElementById('flowTestRunBtn');
const flowWebviewHost = document.getElementById('flowWebviewHost');

// 组员专属 ChatGPT 弹窗 DOM
const chatgptModal = document.getElementById('chatgptModal');
const chatgptModalTitle = document.getElementById('chatgptModalTitle');
const chatgptModalPartition = document.getElementById('chatgptModalPartition');
const chatgptStatusBadge = document.getElementById('chatgptStatusBadge');
const chatgptGrabLatestBtn = document.getElementById('chatgptGrabLatestBtn');
const chatgptCookieBtn = document.getElementById('chatgptCookieBtn');
const chatgptReloadBtn = document.getElementById('chatgptReloadBtn');
const chatgptCloseBtn = document.getElementById('chatgptCloseBtn');
const chatgptTestPromptInput = document.getElementById('chatgptTestPromptInput');
const chatgptTestRunBtn = document.getElementById('chatgptTestRunBtn');
const chatgptWebviewHost = document.getElementById('chatgptWebviewHost');
const decorUploadInput = document.getElementById('decorUploadInput');
const decorClearUploadBtn = document.getElementById('decorClearUploadBtn');
const themeCloseBtn = document.getElementById('themeCloseBtn');

// 审批 & 跟进 DOM
const approverModal = document.getElementById('approverModal');
const tabApApproval = document.getElementById('tabApApproval');
const tabApFollowUp = document.getElementById('tabApFollowUp');
const paneApApproval = document.getElementById('paneApApproval');
const paneApFollowUp = document.getElementById('paneApFollowUp');
const apEnabledToggle = document.getElementById('apEnabledToggle');
const apDriveBasicToggle = document.getElementById('apDriveBasicToggle');
const apSheetsToggle = document.getElementById('apSheetsToggle');
const apAuthLoginToggle = document.getElementById('apAuthLoginToggle');
const apThirdPartyToggle = document.getElementById('apThirdPartyToggle');
const apDeleteToggle = document.getElementById('apDeleteToggle');
const apNotifyMuseToggle = document.getElementById('apNotifyMuseToggle');
const apDebugLogToggle = document.getElementById('apDebugLogToggle');
const apScopeSelect = document.getElementById('apScopeSelect');
const apScopeChipsWrap = document.getElementById('apScopeChipsWrap');
const apCustomBtnKeywordsInput = document.getElementById('apCustomBtnKeywordsInput');
const apWhitelistInput = document.getElementById('apWhitelistInput');
const apBlacklistInput = document.getElementById('apBlacklistInput');
const fuEnabledToggle = document.getElementById('fuEnabledToggle');
const fuMaxRepliesInput = document.getElementById('fuMaxRepliesInput');
const fuScopeSelect = document.getElementById('fuScopeSelect');
const fuScopeChipsWrap = document.getElementById('fuScopeChipsWrap');
const fuFallbackInput = document.getElementById('fuFallbackInput');
const fuRulesList = document.getElementById('fuRulesList');
const newFuKeywords = document.getElementById('newFuKeywords');
const newFuReply = document.getElementById('newFuReply');
const addFuRuleBtn = document.getElementById('addFuRuleBtn');
const approverLogList = document.getElementById('approverLogList');
const apClearLogBtn = document.getElementById('apClearLogBtn');
const apCancelBtn = document.getElementById('apCancelBtn');
const apSaveBtn = document.getElementById('apSaveBtn');

// 多套云端方案库弹窗 DOM
const globalCloudModal = document.getElementById('globalCloudModal');
const shareLeaderGoogleToggle = document.getElementById('shareLeaderGoogleToggle');
const cloudAutoSyncToggle = document.getElementById('cloudAutoSyncToggle');
const cloudProfilesList = document.getElementById('cloudProfilesList');
const cpNameInput = document.getElementById('cpNameInput');
const cpGroupSelect = document.getElementById('cpGroupSelect');
const cpSheetInput = document.getElementById('cpSheetInput');
const cpDriveInput = document.getElementById('cpDriveInput');
const cpScriptInput = document.getElementById('cpScriptInput');
const cpSaveProfileBtn = document.getElementById('cpSaveProfileBtn');
const cpResetFormBtn = document.getElementById('cpResetFormBtn');
const globalCloudCancelBtn = document.getElementById('globalCloudCancelBtn');

// 备份弹窗 DOM
const backupModal = document.getElementById('backupModal');
const exportBackupBtn = document.getElementById('exportBackupBtn');
const importBackupBtn = document.getElementById('importBackupBtn');
const backupCloseBtn = document.getElementById('backupCloseBtn');

// 放大弹窗 DOM
const detailModalEl = document.getElementById('detailModal');
const modalTitleEl = document.getElementById('modalTitle');
const modalPartitionEl = document.getElementById('modalPartition');
const captureStatusBadgeEl = document.getElementById('captureStatusBadge');
const modalCloudBtn = document.getElementById('modalCloudBtn');
const captureNowBtnEl = document.getElementById('captureNowBtn');
const openCookieModalBtn = document.getElementById('openCookieModalBtn');
const webviewHostEl = document.getElementById('webviewHost');
const reloadViewBtnEl = document.getElementById('reloadViewBtn');
const closeModalBtnEl = document.getElementById('closeModalBtn');
const quickReplyInputEl = document.getElementById('quickReplyInput');
const sendQuickReplyBtnEl = document.getElementById('sendQuickReplyBtn');

// 组员专属云端弹窗 DOM
const memberCloudModal = document.getElementById('memberCloudModal');
const memberCloudTitle = document.getElementById('memberCloudTitle');
const mcModeSelect = document.getElementById('mcModeSelect');
const mcProfilePickerWrap = document.getElementById('mcProfilePickerWrap');
const mcProfileSelect = document.getElementById('mcProfileSelect');
const mcCustomFields = document.getElementById('mcCustomFields');
const mcSheetUrl = document.getElementById('mcSheetUrl');
const mcDriveUrl = document.getElementById('mcDriveUrl');
const mcAppsScriptUrl = document.getElementById('mcAppsScriptUrl');
const mcEffectivePreview = document.getElementById('mcEffectivePreview');
const mcSendToMuseBtn = document.getElementById('mcSendToMuseBtn');
const mcPushRowBtn = document.getElementById('mcPushRowBtn');
const mcCancelBtn = document.getElementById('mcCancelBtn');
const mcSaveBtn = document.getElementById('mcSaveBtn');

// Cookie & 批量导入 & 话术浮层 & 右键菜单
const cookieModal = document.getElementById('cookieModal');
const cookieModalTitle = document.getElementById('cookieModalTitle');
const cookieJsonInput = document.getElementById('cookieJsonInput');
const cookieCancelBtn = document.getElementById('cookieCancelBtn');
const cookieConfirmBtn = document.getElementById('cookieConfirmBtn');

const batchChromeModal = document.getElementById('batchChromeModal');
const batchImportGroupSelect = document.getElementById('batchImportGroupSelect');
const batchChromeList = document.getElementById('batchChromeList');
const batchChromeCancelBtn = document.getElementById('batchChromeCancelBtn');
const batchChromeConfirmBtn = document.getElementById('batchChromeConfirmBtn');

const presetPopover = document.getElementById('presetPopover');
const contextMenuEl = document.getElementById('contextMenu');
const ctxPinBtnEl = document.getElementById('ctxPinBtn');
const ctxRenameBtnEl = document.getElementById('ctxRenameBtn');
const ctxWakeSleepBtnEl = document.getElementById('ctxWakeSleepBtn');
const ctxPopoutBtnEl = document.getElementById('ctxPopoutBtn');
const ctxCloudBtnEl = document.getElementById('ctxCloudBtn');
const ctxDeleteBtnEl = document.getElementById('ctxDeleteBtn');
const renameModalEl = document.getElementById('renameModal');
const renameDialogTitleEl = document.getElementById('renameDialogTitle');
const renameDialogInputEl = document.getElementById('renameDialogInput');
const renameCancelBtnEl = document.getElementById('renameCancelBtn');
const renameConfirmBtnEl = document.getElementById('renameConfirmBtn');
const toastEl = document.getElementById('toast');

function showToast(msg, duration = 2800) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), duration);
}

function getPartitionForAccount(accountId) {
  return `persist:muse_${accountId}`;
}

function getGroupName(groupId) {
  const found = state.groups.find((g) => g.id === groupId);
  return found ? found.name : '未分组';
}

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getNowTimeStr() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

async function persist() {
  await window.deskAPI.saveState(state);
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

/* ================= ☕ 挂机防休眠 + 🔔 macOS 系统声音告警 + 📊 今日产出迷你看板 ================= */
async function applyKeepAwakeState(enabled, silent = false) {
  const isOn = Boolean(enabled);
  const res = await window.deskAPI.setKeepAwake(isOn);
  const active = res && res.ok ? Boolean(res.active) : false;
  keepAwakeBtn.classList.toggle('active', active);
  keepAwakeBtn.textContent = active ? '☕ 防休眠: 开' : '☕ 防休眠: 关';
  if (!silent) {
    showToast(active ? '☕ 已开启挂机防休眠：电脑将保持唤醒不锁屏' : '已关闭挂机防休眠');
  }
}

keepAwakeBtn.addEventListener('click', async () => {
  state.settings.keepAwake = !Boolean(state.settings.keepAwake);
  await persist();
  await applyKeepAwakeState(state.settings.keepAwake, false);
});

function triggerSystemAlert(title, body, urgent = true, accountId = '') {
  if (state?.settings?.soundAlerts === false) return;
  try {
    window.deskAPI.notifySystem({ title, body, urgent, accountId });
  } catch (_) {}
}

function ensureTodayStats() {
  const today = getTodayKey();
  if (!state.dailyStats || state.dailyStats.date !== today) {
    state.dailyStats = {
      date: today,
      imgSuccess: 0,
      imgFail: 0,
      approvedCount: 0,
      blockedCount: 0
    };
  }
  return state.dailyStats;
}

async function bumpDailyStat(field) {
  const st = ensureTodayStats();
  st[field] = Number(st[field] || 0) + 1;
  renderMiniDashboard();
  await persist();
}

function getTotalQueuedImages() {
  let total = 0;
  bridgeQueues.forEach((q) => {
    total += Array.isArray(q) ? q.length : 0;
  });
  return total;
}

function renderMiniDashboard() {
  if (!state) return;
  const st = ensureTodayStats();
  dashImgStats.textContent = `成功 ${st.imgSuccess} / 失败 ${st.imgFail}`;
  const queued = getTotalQueuedImages();
  const running = bridgeBusyAccounts.size;
  dashQueueCount.textContent = running > 0 ? `生图中 ${running} · 排队 ${queued} 张` : `${queued} 张`;
  dashApproverStats.textContent = `通过 ${st.approvedCount} / 拦截 ${st.blockedCount}`;

  // 找出异常（未登录）或已唤醒但超过 30 分钟无新动态的组员
  const now = Date.now();
  const stalledThresholdMs = 30 * 60 * 1000;
  const abnormal = [];

  (state.accounts || []).forEach((acc) => {
    if (acc.status === 'need-login') {
      abnormal.push({ acc, label: `${acc.name}(未登录)`, isError: true });
    } else if (webviewMap.has(acc.id)) {
      const lastTs = acc.lastUpdatedTs || 0;
      if (lastTs > 0 && now - lastTs > stalledThresholdMs) {
        const mins = Math.floor((now - lastTs) / 60000);
        abnormal.push({ acc, label: `${acc.name}(${mins}分无动静)`, isError: false });
      }
    }
  });

  dashStalledList.innerHTML = '';
  if (abnormal.length === 0) {
    dashStalledList.innerHTML = `<span class="muted">全部正常</span>`;
    return;
  }
  abnormal.slice(0, 8).forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `dash-stalled-pill ${item.isError ? 'is-error' : ''}`;
    btn.textContent = item.label;
    btn.title = '点击立即定位到该组员';
    btn.addEventListener('click', () => locateMemberInCommander(item.acc));
    dashStalledList.appendChild(btn);
  });
}


/* ================= 柔和雪花生成器（仅少量微雪） ================= */
function renderAmbientParticles(mode = 'snow', density = 'low') {
  snowLayer.innerHTML = '';
  if (!mode || mode === 'none') {
    snowLayer.classList.add('hidden');
    return;
  }
  snowLayer.classList.remove('hidden');
  const countMap = { low: 10, medium: 20, high: 32 };
  const count = countMap[density] || 10;
  const bokehColors = [
    'rgba(99, 102, 241, 0.35)',
    'rgba(244, 114, 182, 0.32)',
    'rgba(56, 189, 248, 0.32)',
    'rgba(250, 204, 21, 0.28)'
  ];

  for (let i = 0; i < count; i += 1) {
    const el = document.createElement('span');
    if (mode === 'snow') {
      el.className = 'snowflake-dot';
      const size = 3 + (i % 4);
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.left = `${(i * 17 + 5) % 96}%`;
      el.style.animationDuration = `${10 + (i % 6) * 2.4}s`;
      el.style.animationDelay = `${-(i * 1.9)}s`;
    } else if (mode === 'stars') {
      el.className = 'particle-star';
      const size = 4 + (i % 5);
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.left = `${(i * 23 + 7) % 95}%`;
      el.style.top = `${(i * 19 + 6) % 92}%`;
      el.style.animationDuration = `${2.4 + (i % 5) * 0.9}s`;
      el.style.animationDelay = `${-(i * 0.7)}s`;
    } else if (mode === 'bokeh') {
      el.className = 'particle-bokeh';
      const size = 10 + (i % 4) * 5;
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.left = `${(i * 19 + 4) % 94}%`;
      el.style.background = bokehColors[i % bokehColors.length];
      el.style.animationDuration = `${12 + (i % 5) * 2.8}s`;
      el.style.animationDelay = `${-(i * 2.3)}s`;
    } else if (mode === 'petals') {
      el.className = 'particle-petal';
      const size = 7 + (i % 4) * 2;
      el.style.width = `${size}px`;
      el.style.height = `${Math.round(size * 0.72)}px`;
      el.style.left = `${(i * 17 + 3) % 94}%`;
      el.style.animationDuration = `${10 + (i % 6) * 2.1}s`;
      el.style.animationDelay = `${-(i * 1.8)}s`;
    }
    snowLayer.appendChild(el);
  }
}

/* ================= 黑天/白天模式 + 12 月份局部主题 + 角落装饰 ================= */
function isSafeImageDataUrl(url) {
  return typeof url === 'string' && /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(url.trim());
}

function setSafeImageEl(container, dataUrl, altText) {
  container.innerHTML = '';
  const img = document.createElement('img');
  img.src = dataUrl.trim();
  img.alt = altText;
  container.appendChild(img);
}

function hexToRgba(hex, alpha) {
  const clean = (hex || '#6366f1').replace('#', '');
  if (clean.length !== 6) return `rgba(99, 102, 241, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function applyThemeAndDecor() {
  const tCfg = state.theme || {};
  const isLight = tCfg.appearanceMode === 'light';
  document.body.classList.toggle('light-mode', isLight);

  const modeLabel = isLight ? '☀️ 白天模式' : '🌙 黑天模式';
  modeToggleBtn.textContent = modeLabel;
  leaderModeToggleBtn.textContent = modeLabel;

  const preset = MONTH_THEMES.find((m) => m.id === tCfg.themeId) || MONTH_THEMES[10];
  const custom = tCfg.customColors || {};
  const partial = tCfg.partialAccent !== false;

  const baseRoot = isLight ? '#f4f6f9' : '#0d1117';
  const baseSidebar = isLight ? '#ffffff' : '#131922';
  const baseCard = isLight ? '#ffffff' : '#161d27';
  const baseInput = isLight ? '#f1f5f9' : '#0f141c';

  const bgRoot = custom.enabled
    ? custom.bgRoot
    : partial
      ? baseRoot
      : isLight
        ? preset.bgRootLight
        : preset.bgRootDark;

  const bgCard = custom.enabled
    ? custom.bgCard
    : partial
      ? baseCard
      : isLight
        ? preset.bgCardLight
        : preset.bgCardDark;

  const bgSidebar = custom.enabled
    ? custom.bgSidebar
    : isLight
      ? preset.bgSidebarLight
      : preset.bgSidebarDark;

  const accent = custom.enabled ? custom.accent : preset.accent;
  const accent2 = custom.enabled ? custom.accent : preset.accent2;

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--bg-root', bgRoot);
  rootStyle.setProperty('--bg-sidebar', bgSidebar);
  rootStyle.setProperty('--bg-card', bgCard);
  rootStyle.setProperty('--bg-card-hover', isLight ? preset.bgCardHoverLight : preset.bgCardHoverDark);
  rootStyle.setProperty('--bg-input', isLight ? preset.bgInputLight : baseInput);
  rootStyle.setProperty('--accent', accent);
  rootStyle.setProperty('--accent-2', accent2);
  rootStyle.setProperty('--accent-soft', hexToRgba(accent, isLight ? 0.14 : 0.2));

  const decor = tCfg.decor || { enabled: true, position: 'top-right', size: 56, snowflakes: true };
  cornerDecorLayer.classList.toggle('hidden', !decor.enabled);
  cornerDecorLayer.classList.remove('top-right', 'bottom-left');
  cornerDecorLayer.classList.add(decor.position === 'bottom-left' ? 'bottom-left' : 'top-right');
  const size = Math.max(36, Math.min(120, Number(decor.size) || 56));
  cornerDecorLayer.style.width = `${size}px`;
  cornerDecorLayer.style.height = `${size}px`;

  if (isSafeImageDataUrl(decor.customImageDataUrl)) {
    setSafeImageEl(cornerDecorLayer, decor.customImageDataUrl, '装饰');
  } else {
    cornerDecorLayer.innerHTML = preset.svg;
  }

  const pMode = decor.particleMode || (decor.snowflakes === false ? 'none' : 'snow');
  renderAmbientParticles(pMode, decor.particleDensity || 'low');

  // 界面挂件 / 装饰贴图（顶部彩灯、搜索框小挂件、按钮角落贴图）
  const overlays = getThemeOverlays(preset.id);
  const showGarland = decor.topGarland !== false;
  const showPerch = decor.searchPerch !== false;
  const showBtnCorner = decor.btnCorner !== false;

  topGarlandOverlay.classList.toggle('hidden', !showGarland);
  if (showGarland) topGarlandOverlay.innerHTML = overlays.garland;

  searchPerchOverlay.classList.toggle('hidden', !showPerch);
  if (showPerch) {
    if (isSafeImageDataUrl(decor.customImageDataUrl)) {
      setSafeImageEl(searchPerchOverlay, decor.customImageDataUrl, '挂件');
    } else {
      searchPerchOverlay.innerHTML = overlays.perch;
    }
  }

  btnCornerOverlay.classList.toggle('hidden', !showBtnCorner);
  if (showBtnCorner) btnCornerOverlay.innerHTML = overlays.corner;
}

async function toggleAppearanceMode() {
  state.theme.appearanceMode = state.theme.appearanceMode === 'light' ? 'dark' : 'light';
  applyThemeAndDecor();
  await persist();
}

modeToggleBtn.addEventListener('click', toggleAppearanceMode);
leaderModeToggleBtn.addEventListener('click', toggleAppearanceMode);

function renderThemeModal() {
  const tCfg = state.theme;
  const isLight = tCfg.appearanceMode === 'light';
  btnAppearanceDark.classList.toggle('active', !isLight);
  btnAppearanceLight.classList.toggle('active', isLight);
  partialAccentToggle.checked = tCfg.partialAccent !== false;

  monthThemeGrid.innerHTML = '';
  MONTH_THEMES.forEach((m) => {
    const card = document.createElement('div');
    card.className = `month-card ${tCfg.themeId === m.id ? 'active' : ''}`;
    card.style.background = isLight ? m.bgCardLight : m.bgCardDark;
    card.innerHTML = `
      <div class="month-card-top">
        <span>${escapeHtml(m.month)}</span>
        <div class="color-dots">
          <span style="background:${isLight ? m.bgRootLight : m.bgRootDark}"></span>
          <span style="background:${m.accent}"></span>
        </div>
      </div>
      <div class="month-card-sub">${escapeHtml(m.desc)}</div>
    `;
    card.addEventListener('click', async () => {
      state.theme.themeId = m.id;
      applyThemeAndDecor();
      renderThemeModal();
      await persist();
    });
    monthThemeGrid.appendChild(card);
  });

  const c = tCfg.customColors;
  customColorToggle.checked = Boolean(c.enabled);
  colorBgRoot.value = c.bgRoot || '#0d1117';
  colorBgSidebar.value = c.bgSidebar || '#131922';
  colorBgCard.value = c.bgCard || '#161d27';
  colorAccent.value = c.accent || '#6366f1';

  const d = tCfg.decor;
  decorEnabledToggle.checked = Boolean(d.enabled);
  decorPositionSelect.value = d.position || 'top-right';
  decorSizeInput.value = String(d.size || 56);
  decorTopGarlandToggle.checked = d.topGarland !== false;
  decorSearchPerchToggle.checked = d.searchPerch !== false;
  decorBtnCornerToggle.checked = d.btnCorner !== false;
  decorParticleModeSelect.value = d.particleMode || (d.snowflakes === false ? 'none' : 'snow');
  decorParticleDensitySelect.value = d.particleDensity || 'low';
}

openThemeBtn.addEventListener('click', () => {
  renderThemeModal();
  themeModal.classList.remove('hidden');
});
leaderThemeBtn.addEventListener('click', () => {
  renderThemeModal();
  themeModal.classList.remove('hidden');
});
themeCloseBtn.addEventListener('click', async () => {
  await persist();
  themeModal.classList.add('hidden');
});

btnAppearanceDark.addEventListener('click', async () => {
  state.theme.appearanceMode = 'dark';
  applyThemeAndDecor();
  renderThemeModal();
  await persist();
});
btnAppearanceLight.addEventListener('click', async () => {
  state.theme.appearanceMode = 'light';
  applyThemeAndDecor();
  renderThemeModal();
  await persist();
});
partialAccentToggle.addEventListener('change', async () => {
  state.theme.partialAccent = partialAccentToggle.checked;
  applyThemeAndDecor();
  await persist();
});

resetThemeBtn.addEventListener('click', async () => {
  state.theme = { ...DEFAULT_THEME, customColors: { ...DEFAULT_THEME.customColors }, decor: { ...DEFAULT_THEME.decor } };
  applyThemeAndDecor();
  renderThemeModal();
  await persist();
  showToast('已恢复默认主题设置');
});

[customColorToggle, colorBgRoot, colorBgSidebar, colorBgCard, colorAccent].forEach((el) => {
  el.addEventListener('input', async () => {
    state.theme.customColors = {
      enabled: customColorToggle.checked,
      bgRoot: colorBgRoot.value,
      bgSidebar: colorBgSidebar.value,
      bgCard: colorBgCard.value,
      accent: colorAccent.value
    };
    applyThemeAndDecor();
    await persist();
  });
});

[decorEnabledToggle, decorPositionSelect, decorSizeInput, decorTopGarlandToggle, decorSearchPerchToggle, decorBtnCornerToggle, decorParticleModeSelect, decorParticleDensitySelect].forEach((el) => {
  el.addEventListener('change', async () => {
    state.theme.decor.enabled = decorEnabledToggle.checked;
    state.theme.decor.position = decorPositionSelect.value;
    state.theme.decor.size = Number(decorSizeInput.value) || 52;
    state.theme.decor.topGarland = decorTopGarlandToggle.checked;
    state.theme.decor.searchPerch = decorSearchPerchToggle.checked;
    state.theme.decor.btnCorner = decorBtnCornerToggle.checked;
    state.theme.decor.particleMode = decorParticleModeSelect.value;
    state.theme.decor.particleDensity = decorParticleDensitySelect.value;
    state.theme.decor.snowflakes = decorParticleModeSelect.value !== 'none';
    applyThemeAndDecor();
    await persist();
  });
});

decorUploadInput.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    state.theme.decor.customImageDataUrl = String(reader.result || '');
    state.theme.decor.enabled = true;
    decorEnabledToggle.checked = true;
    applyThemeAndDecor();
    await persist();
    showToast('已应用自定义角落装饰图片');
  };
  reader.readAsDataURL(file);
});

decorClearUploadBtn.addEventListener('click', async () => {
  state.theme.decor.customImageDataUrl = '';
  applyThemeAndDecor();
  await persist();
  showToast('已恢复月份内置挂件');
});

/* ================= 多套云端与表格方案解析 ================= */
function getDefaultCloudProfile() {
  return (
    state.cloudProfiles.find((p) => p.groupId === 'all') ||
    state.cloudProfiles[0] || { name: '未配置', sheetUrl: '', driveFolderUrl: '', appsScriptUrl: '' }
  );
}

function getGroupCloudProfile(groupId) {
  return state.cloudProfiles.find((p) => p.groupId === groupId) || getDefaultCloudProfile();
}

function getGoogleCloudAccounts() {
  if (!Array.isArray(state?.googleCloudAccounts) || state.googleCloudAccounts.length === 0) {
    if (state) {
      state.googleCloudAccounts = [{
        id: 'gc_primary',
        label: '软件主邮箱',
        email: '',
        partition: 'persist:velox_google_primary',
        sheetUrl: '',
        driveFolderUrl: '',
        isPrimary: true,
        lastLoginAt: 0
      }];
    } else {
      return [];
    }
  }
  if (!state.googleCloudAccounts.some((x) => x.isPrimary)) {
    state.googleCloudAccounts[0].isPrimary = true;
  }
  return state.googleCloudAccounts;
}

function getPrimaryGoogleAccount() {
  const list = getGoogleCloudAccounts();
  return list.find((x) => x.isPrimary) || list[0] || null;
}

function getEffectiveGoogleAccountForMember(acc) {
  const list = getGoogleCloudAccounts();
  const primary = getPrimaryGoogleAccount();
  const chosenId = String(acc?.cloud?.googleAccountId || '').trim();
  if (chosenId === 'self') {
    return { mode: 'self', id: 'self', label: '组员独立自登', email: '', partition: getPartitionForAccount(acc.id), account: null };
  }
  if (chosenId && chosenId !== 'primary') {
    const exact = list.find((g) => g.id === chosenId);
    if (exact) return { mode: 'assigned', ...exact, account: exact };
  }
  if (primary) {
    return { mode: 'primary', ...primary, account: primary };
  }
  return { mode: 'self', id: 'self', label: '未设主邮箱', email: '', partition: getPartitionForAccount(acc.id), account: null };
}

async function syncMemberGoogleAccount(acc, silent = true) {
  if (!acc || !window.deskAPI?.googleCloudSyncToMember) return { ok: false };
  const effGc = getEffectiveGoogleAccountForMember(acc);
  if (effGc.mode === 'self' || !effGc.partition) return { ok: true, skipped: true };
  const targetPart = getPartitionForAccount(acc.id);
  const res = await window.deskAPI.googleCloudSyncToMember({
    sourcePartition: effGc.partition,
    targetPartition: targetPart
  }).catch((e) => ({ ok: false, error: e.message }));
  if (!silent) {
    if (res && res.ok) {
      showToast(`✅ 已将「${effGc.email || effGc.label}」登录态同步到组员「${acc.name}」，现在可直接在 Muse 内绑定云端与表格！`, 4000);
    } else {
      showToast(`⚠️ ${res?.error || '同步邮箱登录态失败'}`, 4200);
    }
  }
  return res || { ok: false };
}

function getEffectiveCloudForAccount(acc) {
  const c = acc.cloud || { mode: 'auto' };
  const def = getDefaultCloudProfile();

  if (c.mode === 'custom') {
    return {
      sourceLabel: '独立自定义',
      sheetUrl: c.sheetUrl || '',
      driveFolderUrl: c.driveFolderUrl || '',
      appsScriptUrl: c.appsScriptUrl || def.appsScriptUrl || ''
    };
  }
  if (c.mode === 'profile' && c.profileId) {
    const chosen = state.cloudProfiles.find((p) => p.id === c.profileId);
    if (chosen) {
      return {
        sourceLabel: chosen.name,
        sheetUrl: chosen.sheetUrl || '',
        driveFolderUrl: chosen.driveFolderUrl || '',
        appsScriptUrl: chosen.appsScriptUrl || def.appsScriptUrl || ''
      };
    }
  }
  const matched = getGroupCloudProfile(acc.groupId);
  const effGc = getEffectiveGoogleAccountForMember(acc);
  return {
    sourceLabel: matched ? matched.name : (effGc.email || effGc.label || '未配置'),
    sheetUrl: matched?.sheetUrl || effGc.account?.sheetUrl || '',
    driveFolderUrl: matched?.driveFolderUrl || effGc.account?.driveFolderUrl || '',
    appsScriptUrl: matched?.appsScriptUrl || def.appsScriptUrl || ''
  };
}

function hasCloudConfigured(acc) {
  const eff = getEffectiveCloudForAccount(acc);
  return Boolean(eff.sheetUrl || eff.driveFolderUrl || eff.appsScriptUrl);
}

/* ================= 局部 DOM 更新（不打断打字） ================= */
function getStatusPillInfo(acc, isAwake) {
  if (!isAwake || acc.status === 'sleeping') return { cls: 'sleeping', text: '休眠中 · 省内存' };
  if (acc.status === 'online') return { cls: 'online', text: `已连接 · ${acc.latestTime || '--:--'}` };
  if (acc.status === 'need-login') return { cls: 'need-login', text: '未登录 · 点击放大登录' };
  return { cls: 'idle', text: '正在唤醒...' };
}

function updateSummaryCounters() {
  activeSessionCounter.textContent = `${webviewMap.size} / ${isUnlimitedActiveSessions() ? '♾️' : getMaxActiveSessions()}`;
  const list = getFilteredAccounts();
  const awakeInGroup = list.filter((a) => webviewMap.has(a.id)).length;
  accountCountEl.textContent = `共 ${list.length} 名组员 · 当前唤醒 ${awakeInGroup} 名`;
  const totalAwake = state.accounts.filter((a) => webviewMap.has(a.id)).length;
  cmdOnlineSummary.textContent = `总计 ${state.accounts.length} 名 · 已唤醒 ${totalAwake} 名`;
}

function renderHistoryItemsHtml(acc) {
  const hist = acc.recentMessages || [];
  if (hist.length === 0) {
    return `<div class="history-item">暂无更多历史记录，收到或发送消息后自动记录最近 3 条。</div>`;
  }
  return hist
    .map((h) => `<div class="history-item"><span class="history-time">[${escapeHtml(h.time || '--:--')}]</span>${escapeHtml(h.text)}</div>`)
    .join('');
}

function patchEntityRowDOM(itemObj, isLeader = false) {
  updateSummaryCounters();
  const selector = isLeader
    ? '.member-row[data-leader="true"]'
    : `.member-row[data-id="${CSS.escape(itemObj.id)}"]`;
  const row = document.querySelector(selector);
  if (!row) return;

  const isAwake = webviewMap.has(itemObj.id);
  row.classList.toggle('is-sleeping', !isAwake);
  row.classList.toggle('is-pinned', Boolean(itemObj.pinned));
  if (!isLeader) {
    row.classList.toggle('has-unread', Boolean(itemObj.hasUnread));
    const wb = row.querySelector('.waiting-leader-badge');
    if (wb) wb.classList.toggle('hidden', !waitingLeaderMemberIds.has(itemObj.id));
    const popBtn = row.querySelector('.member-popout-btn');
    if (popBtn) {
      const popped = poppedOutMemberIds.has(itemObj.id);
      popBtn.classList.toggle('is-popped', popped);
      popBtn.textContent = popped ? '🪟 切到独立窗' : '🪟 独立窗';
    }
    if (detailModalEl && !detailModalEl.classList.contains('hidden') && typeof renderDetailWorkspaceChrome === 'function') {
      renderDetailWorkspaceChrome();
    }
    if (typeof renderGroups === 'function') {
      renderGroups();
    }
  }

  const statusPill = row.querySelector('.status-pill');
  if (statusPill) {
    const info = getStatusPillInfo(itemObj, isAwake);
    statusPill.className = `status-pill ${info.cls}`;
    statusPill.innerHTML = `<span class="status-dot"></span>${escapeHtml(info.text)}`;
  }

  const wakeBtn = row.querySelector('.wake-sleep-btn');
  if (wakeBtn) {
    wakeBtn.className = isAwake ? 'btn-ghost wake-sleep-btn' : 'btn-secondary wake-sleep-btn';
    wakeBtn.textContent = isAwake ? '💤 休眠' : '⚡ 唤醒';
  }

  const msgBox = row.querySelector('.row-message-box');
  const msgText = row.querySelector('.row-msg-text');
  const msgTime = row.querySelector('.row-msg-time');
  if (msgText) {
    const isPlaceholder =
      !itemObj.latestMessage ||
      itemObj.latestMessage === '等待加载当天最新消息...' ||
      itemObj.latestMessage === '等待加载组长 Muse 消息...';
    msgText.textContent = itemObj.latestMessage || '暂无消息';
    if (msgBox) msgBox.classList.toggle('is-placeholder', isPlaceholder);
  }
  if (msgTime) {
    msgTime.textContent = `${isLeader ? '组长最新消息' : '当天最新消息'} · ${itemObj.latestTime || '--:--'}`;
  }

  const histBox = row.querySelector('.recent-history-box');
  if (histBox) histBox.innerHTML = renderHistoryItemsHtml(itemObj);
}

/* ================= 按需唤醒 & 并发控制 ================= */
function isUnlimitedActiveSessions() {
  const raw = state?.settings?.maxActiveSessions;
  return raw === 0 || raw === '0' || raw === 'unlimited';
}

function getMaxActiveSessions() {
  if (isUnlimitedActiveSessions()) return 999999;
  const val = Number(state?.settings?.maxActiveSessions ?? 20);
  return Math.max(1, Math.min(999, Number.isFinite(val) ? val : 20));
}

function syncMaxActiveUI() {
  const unlim = isUnlimitedActiveSessions();
  if (maxActiveUnlimitedChk) maxActiveUnlimitedChk.checked = unlim;
  if (maxActiveInput) {
    maxActiveInput.value = unlim ? '0' : String(getMaxActiveSessions());
    maxActiveInput.disabled = unlim;
    maxActiveInput.style.opacity = unlim ? '0.5' : '1';
  }
}

function sleepSessionById(id, silent = false) {
  const entry = webviewMap.get(id);
  if (!entry) return false;

  if (openDetailTabIds.includes(id)) {
    closeDetailTab(id);
  } else if (activeAccount && activeAccount.id === id) {
    closeAccountDetail();
  }
  if (entry.el && entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
  webviewMap.delete(id);

  if (id === state.leader.id) {
    state.leader.status = 'sleeping';
    renderLeaderPlaceholder();
    renderLeaderStatus();
    patchEntityRowDOM(state.leader, true);
  } else {
    const acc = state.accounts.find((a) => a.id === id);
    if (acc) {
      acc.status = 'sleeping';
      patchEntityRowDOM(acc, false);
    }
  }

  updateSummaryCounters();
  if (!silent) {
    const name = id === state.leader.id ? state.leader.name : state.accounts.find((a) => a.id === id)?.name || id;
    showToast(`💤 已休眠「${name}」，释放内存`);
  }
  return true;
}

function evictLruIfNeeded(incomingId) {
  if (isUnlimitedActiveSessions()) return;
  const maxAllowed = getMaxActiveSessions();
  if (webviewMap.has(incomingId) || webviewMap.size < maxAllowed) return;

  const nowTs = Date.now();
  const candidates = Array.from(webviewMap.values())
    .filter((entry) => {
      if (entry.id === incomingId) return false;
      if (activeAccount && entry.id === activeAccount.id) return false;
      if (currentView === 'leader' && entry.id === state.leader.id) return false;
      if (entry.sendingUntil && nowTs < entry.sendingUntil) return false;
      return true;
    })
    .sort((a, b) => a.lastUsed - b.lastUsed);

  if (candidates.length > 0) {
    const victim = candidates[0];
    const victimName =
      victim.id === state.leader.id
        ? state.leader.name
        : state.accounts.find((a) => a.id === victim.id)?.name || victim.id;
    sleepSessionById(victim.id, true);
    showToast(`已达同时唤醒上限(${maxAllowed})，自动休眠「${victimName}」`, 3000);
  }
}

function wakeSession(id, url = 'https://muse.ai', isLeader = false) {
  if (webviewMap.has(id)) {
    const existing = webviewMap.get(id);
    existing.lastUsed = Date.now();
    return existing;
  }

  evictLruIfNeeded(id);

  const partition = getPartitionForAccount(id);
  const wv = document.createElement('webview');
  wv.setAttribute('src', url);
  wv.setAttribute('partition', partition);
  wv.setAttribute('allowpopups', 'true');
  wv.setAttribute('webpreferences', 'backgroundThrottling=no');

  const entry = { el: wv, ready: false, id, isLeader, lastUsed: Date.now() };
  webviewMap.set(id, entry);
  webviewPoolEl.appendChild(wv);

  if (isLeader) {
    state.leader.status = 'idle';
    renderLeaderStatus();
    patchEntityRowDOM(state.leader, true);
  } else {
    const acc = state.accounts.find((a) => a.id === id);
    if (acc) {
      acc.status = 'idle';
      patchEntityRowDOM(acc, false);
    }
  }

  const autoHealWebview = (reasonLabel) => {
    const now = Date.now();
    if (entry.lastAutoHealAt && now - entry.lastAutoHealAt < 30000) return;
    entry.lastAutoHealAt = now;
    entry.ready = false;
    const whoName = isLeader ? state.leader.name : (state.accounts.find((a) => a.id === id)?.name || id);
    showToast(`🔄 检测到 [${whoName}] 页面${reasonLabel}，正在自动刷新恢复...`, 3500);
    setTimeout(() => {
      try {
        if (webviewMap.has(id) && entry.el) entry.el.reload();
      } catch (_) {}
    }, 1200);
  };
  wv.addEventListener('render-process-gone', () => autoHealWebview('崩溃白屏'));
  wv.addEventListener('unresponsive', () => autoHealWebview('无响应卡死'));

  wv.addEventListener('did-finish-load', () => {
    entry.ready = true;
    entry.lastUsed = Date.now();
    setTimeout(() => {
      if (isLeader) captureLatestForLeader(true);
      else {
        const acc = state.accounts.find((a) => a.id === id);
        if (acc) captureLatestForAccount(acc, true);
      }
      runAutoApproverOnWebview(entry);
    }, 1600);
  });

  updateSummaryCounters();
  return entry;
}

function renderLeaderPlaceholder() {
  leaderWebviewHost.innerHTML = `
    <div class="sleep-placeholder">
      <p>组长 Muse 当前处于休眠状态以节省内存</p>
      <button id="leaderPlaceholderWakeBtn" type="button" class="btn-primary">⚡ 立即唤醒组长 Muse</button>
    </div>
  `;
  const btn = document.getElementById('leaderPlaceholderWakeBtn');
  if (btn) btn.addEventListener('click', () => mountLeaderWebview());
}

function mountLeaderWebview() {
  const entry = wakeSession(state.leader.id, state.leader.url, true);
  if (entry.el.parentNode !== leaderWebviewHost) {
    leaderWebviewHost.innerHTML = '';
    leaderWebviewHost.appendChild(entry.el);
  }
  renderLeaderStatus();
}

/* ================= 内置自动审批引擎（完整版） & 触发词自动跟进 ================= */
function isAccountInScope(accountId, scope, groupIds, accountIds) {
  if (!scope || scope === 'all') return true;
  const acc = state.accounts.find((a) => a.id === accountId);
  if (!acc) return true; // 组长默认放行或按全部处理
  if (scope === 'group') {
    return Array.isArray(groupIds) && groupIds.includes(acc.groupId);
  }
  if (scope === 'individual') {
    return Array.isArray(accountIds) && accountIds.includes(acc.id);
  }
  return true;
}

const approverFailCooldown = new Map();

async function runAutoApproverInPage(cfg) {
  try {
    if (!cfg || !cfg.enabled) return { action: 'disabled' };

    const customKws = String(
      cfg.customButtonKeywords ||
        '允许,同意,批准,确认,确认上传,允许上传,始终允许,继续,allow,approve,confirm,continue'
    )
      .split(/[,，]/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const isMatchBtnText = (txt) => {
      if (!txt || txt.length > 26) return false;
      if (
        txt.includes('取消') ||
        txt.includes('拒绝') ||
        txt.includes('cancel') ||
        txt.includes('deny') ||
        txt.includes('reject') ||
        txt.includes('删除') ||
        txt.includes('delete') ||
        txt.includes('已允许') ||
        txt.includes('已批准') ||
        txt.includes('approved') ||
        txt.includes('allowed')
      ) {
        return false;
      }
      return customKws.some((kw) => txt === kw || txt.includes(kw));
    };

    const isVisibleAndClickable = (el) => {
      if (!el || el.disabled) return false;
      if (el.getAttribute('aria-disabled') === 'true' || el.getAttribute('aria-hidden') === 'true') return false;
      // 排除下拉菜单箭头/组合按钮的展开按钮
      const hasPopup = el.getAttribute('aria-haspopup');
      if (hasPopup === 'menu' || hasPopup === 'listbox') return false;
      const st = window.getComputedStyle(el);
      if (!st || st.display === 'none' || st.visibility === 'hidden' || st.pointerEvents === 'none' || parseFloat(st.opacity) < 0.1) {
        return false;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 22 || r.height < 18) return false;
      if (r.bottom < 0 || r.right < 0 || r.top > window.innerHeight || r.left > window.innerWidth) return false;
      return true;
    };

    const allCandidates = Array.from(document.querySelectorAll('button, [role="button"]')).filter((btn) => {
      if (!isVisibleAndClickable(btn)) return false;
      const txt = (btn.innerText || btn.textContent || '').trim().toLowerCase();
      return isMatchBtnText(txt);
    });

    if (allCandidates.length === 0) return { action: 'none' };

    // 严格过滤：排除任务进度条/子智能体卡片（如「继续生成生图」「进行中」「Browser Login Attempted」）
    const isTaskCardOrDrawer = (el, txt) => {
      const lowTxt = String(txt || '').trim().toLowerCase();
      if (!lowTxt || lowTxt.length > 16) return true;
      if (/继续生成|生成生图|正在生成|进行中|子智能体|已开始|已完成|browser login|checked browser/i.test(lowTxt)) return true;
      let p = el;
      for (let i = 0; i < 6 && p; i += 1) {
        const pt = (p.innerText || '').trim();
        if (pt.length > 20 && pt.length < 2200) {
          if (/Browser Login Attempted|Checked Browser Tabs|子智能体\s*0?\d|启动浏览器任务|检查浏览器标签页/i.test(pt)) {
            return true;
          }
        }
        p = p.parentElement;
      }
      return false;
    };

    const safeCandidates = allCandidates.filter((btn) => {
      const t = (btn.innerText || btn.textContent || '').trim();
      return !isTaskCardOrDrawer(btn, t);
    });
    if (safeCandidates.length === 0) return { action: 'none' };

    // 优先选择位于活跃弹窗 / 对话框 / 悬浮卡片内的按钮，避免误点历史对话里的旧按钮
    const modalCandidates = safeCandidates.filter((btn) =>
      Boolean(btn.closest('[role="dialog"], [role="alertdialog"], [aria-modal="true"], [data-state="open"], .modal'))
    );
    const pool = modalCandidates.length > 0 ? modalCandidates : safeCandidates;
    const btn = pool[pool.length - 1];
    const btnTextRaw = (btn.innerText || btn.textContent || '').trim();

    let card = btn.parentElement;
    for (let i = 0; i < 6 && card; i += 1) {
      const len = (card.innerText || '').trim().length;
      if (len > 25 && len < 1800) break;
      card = card.parentElement;
    }
    const cardText = ((card && card.innerText) || btnTextRaw || '').toLowerCase();

    const matchesRootDomain = (text, domain) => {
      const d = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!d) return false;
      const escaped = d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9.-])([a-z0-9-]+\\.)*${escaped}([^a-z0-9.-]|$)`, 'i');
      return re.test(text);
    };

    const blacklist = (cfg.blacklist || []).filter(Boolean);
    for (const domain of blacklist) {
      if (matchesRootDomain(cardText, domain)) {
        return { action: 'blocked', blockType: 'blacklist', domain, reason: `命中黑名单根域名: ${domain}` };
      }
    }

    const isDelete =
      cardText.includes('delete') ||
      cardText.includes('remove') ||
      cardText.includes('trash') ||
      cardText.includes('删除') ||
      cardText.includes('清空') ||
      cardText.includes('移除文件');

    if (isDelete && !cfg.approveDelete) {
      return { action: 'blocked', blockType: 'delete', reason: '拦截高危删除操作（需手动确认）' };
    }

    const isDriveBasic =
      cardText.includes('google drive') ||
      cardText.includes('drive.google.com') ||
      cardText.includes('云端') ||
      cardText.includes('上传') ||
      cardText.includes('重命名') ||
      cardText.includes('移动') ||
      cardText.includes('下载') ||
      cardText.includes('upload') ||
      cardText.includes('rename') ||
      cardText.includes('download');

    const isSheets =
      cardText.includes('google sheets') ||
      cardText.includes('docs.google.com/spreadsheets') ||
      cardText.includes('表格') ||
      cardText.includes('spreadsheet') ||
      cardText.includes('sheet');

    const isAuth =
      cardText.includes('auth.openai.com') ||
      cardText.includes('verification') ||
      cardText.includes('code') ||
      cardText.includes('sign in') ||
      cardText.includes('验证码') ||
      cardText.includes('登录');

    const isThirdParty =
      cardText.includes('connect') ||
      cardText.includes('oauth') ||
      cardText.includes('第三方') ||
      cardText.includes('连接账号') ||
      cardText.includes('授权访问');

    const whitelist = (cfg.whitelist || []).filter(Boolean);
    const hitWhitelist = whitelist.some((d) => matchesRootDomain(cardText, d));

    let allowClick = false;
    let matchLabel = '';

    if (isDriveBasic && cfg.approveDriveBasic !== false) {
      allowClick = true;
      matchLabel = 'Google 云端基础操作';
    } else if (isSheets && cfg.approveSheets !== false) {
      allowClick = true;
      matchLabel = 'Google 表格操作';
    } else if (isAuth && cfg.approveAuthLogin !== false) {
      allowClick = true;
      matchLabel = '登录/验证码授权';
    } else if (isThirdParty) {
      if (cfg.approveThirdParty) {
        allowClick = true;
        matchLabel = '第三方账号连接';
      } else {
        return { action: 'skipped', reason: `第三方连接默认人工确认（按钮：${btnTextRaw}）` };
      }
    } else if (hitWhitelist && !isDelete) {
      allowClick = true;
      matchLabel = '白名单域名放行';
    }

    if (!allowClick) {
      return { action: 'skipped', reason: `未命中放行规则（按钮：${btnTextRaw} | 文本：${cardText.slice(0, 45).replace(/\s+/g, ' ')}）` };
    }

    // 防误点：延迟 300ms 后二次复核按钮状态再触发完整指针+鼠标事件
    await new Promise((r) => setTimeout(r, 300));
    if (!document.body.contains(btn) || !isVisibleAndClickable(btn)) {
      return { action: 'skipped', reason: '二次复核时按钮已消失或不可点击' };
    }

    try { btn.scrollIntoView({ block: 'center', inline: 'center' }); } catch (_) {}
    try { btn.focus({ preventScroll: true }); } catch (_) {}

    const rect = btn.getBoundingClientRect();
    const cx = Math.round(rect.left + rect.width / 2);
    const cy = Math.round(rect.top + rect.height / 2);
    const commonInit = { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy, button: 0, buttons: 1 };

    try { btn.dispatchEvent(new PointerEvent('pointerover', commonInit)); } catch (_) {}
    try { btn.dispatchEvent(new PointerEvent('pointerenter', commonInit)); } catch (_) {}
    try { btn.dispatchEvent(new MouseEvent('mouseover', commonInit)); } catch (_) {}
    try { btn.dispatchEvent(new PointerEvent('pointerdown', commonInit)); } catch (_) {}
    try { btn.dispatchEvent(new MouseEvent('mousedown', commonInit)); } catch (_) {}
    try { btn.dispatchEvent(new PointerEvent('pointerup', { ...commonInit, buttons: 0 })); } catch (_) {}
    try { btn.dispatchEvent(new MouseEvent('mouseup', { ...commonInit, buttons: 0 })); } catch (_) {}
    btn.click();

    // 点击生效校验：等待 550ms 检查按钮是否消失、禁用或文案改变
    await new Promise((r) => setTimeout(r, 550));
    const stillAlive = document.body.contains(btn) && isVisibleAndClickable(btn);
    const afterText = stillAlive ? (btn.innerText || btn.textContent || '').trim() : '';
    if (!stillAlive || afterText !== btnTextRaw) {
      return { action: 'approved', reason: `[${matchLabel}] 点击「${btnTextRaw}」并校验生效` };
    }

    // DOM 点击未关闭弹窗，交由 Electron 原生鼠标坐标点击兜底
    return {
      action: 'needs_native_click',
      x: cx,
      y: cy,
      btnTextRaw,
      matchLabel,
      reason: `[${matchLabel}] DOM点击未生效，尝试原生坐标(${cx},${cy})点击「${btnTextRaw}」`
    };
  } catch (err) {
    return { action: 'error', reason: String(err) };
  }
}

function appendApproverLog(text) {
  approverLogs.unshift(`[${getNowTimeStr()}] ${text}`);
  if (approverLogs.length > 60) approverLogs.pop();
  if (!approverModal.classList.contains('hidden')) {
    approverLogList.innerHTML = approverLogs.map((l) => `<div>${escapeHtml(l)}</div>`).join('');
  }
}

async function runAutoApproverOnWebview(entry) {
  const ap = state?.approver;
  if (!ap || !ap.enabled || !entry || !entry.ready) return;
  if (!entry.isLeader && !isAccountInScope(entry.id, ap.scope, ap.scopeGroupIds, ap.scopeAccountIds)) {
    return;
  }

  try {
    const code = `(${runAutoApproverInPage.toString()})(${JSON.stringify(ap)})`;
    const res = await entry.el.executeJavaScript(code, true);
    if (!res || res.action === 'none' || res.action === 'disabled') {
      if (window.__vkBlockedAlertCounts) {
        for (const k of Array.from(window.__vkBlockedAlertCounts.keys())) {
          if (k.startsWith(`${entry.id}:`)) window.__vkBlockedAlertCounts.delete(k);
        }
      }
      return;
    }

    const who =
      entry.id === state.leader.id
        ? state.leader.name
        : state.accounts.find((a) => a.id === entry.id)?.name || entry.id;

    if (res.action === 'skipped') {
      if (ap.debugLogSkipped) {
        appendApproverLog(`ℹ️ [${who}] 跳过：${res.reason}`);
      }
      return;
    }

    if (res.action === 'needs_native_click') {
      const coolUntil = approverFailCooldown.get(entry.id) || 0;
      if (Date.now() < coolUntil) return;
      try {
        entry.el.sendInputEvent({ type: 'mouseMove', x: res.x, y: res.y });
        entry.el.sendInputEvent({ type: 'mouseDown', x: res.x, y: res.y, button: 'left', clickCount: 1 });
        await new Promise((r) => setTimeout(r, 60));
        entry.el.sendInputEvent({ type: 'mouseUp', x: res.x, y: res.y, button: 'left', clickCount: 1 });
        await new Promise((r) => setTimeout(r, 650));
        const verifyRes = await entry.el.executeJavaScript(`(() => {
          const el = document.elementFromPoint(${res.x}, ${res.y});
          const btn = el && el.closest ? el.closest('button, [role="button"]') : null;
          if (!btn) return { closed: true };
          const txt = (btn.innerText || btn.textContent || '').trim();
          return { closed: btn.disabled || txt !== ${JSON.stringify(res.btnTextRaw)} };
        })()`, true);
        if (verifyRes && verifyRes.closed) {
          consecutiveBlacklistBlocks.set(entry.id, 0);
          appendApproverLog(`✅ [${who}] 原生鼠标点击审批通过：[${res.matchLabel}]「${res.btnTextRaw}」`);
          showToast(`🛡️ [${who}] 已自动审批通过`);
          bumpDailyStat('approvedCount');
        } else {
          approverFailCooldown.set(entry.id, Date.now() + 12000);
          appendApproverLog(`⚠️ [${who}] 点击「${res.btnTextRaw}」后弹窗仍未消失（已冷却12秒防刷屏）`);
        }
      } catch (nativeErr) {
        approverFailCooldown.set(entry.id, Date.now() + 12000);
        appendApproverLog(`⚠️ [${who}] 原生点击兜底失败：${nativeErr.message || nativeErr}`);
      }
    } else if (res.action === 'approved') {
      consecutiveBlacklistBlocks.set(entry.id, 0);
      appendApproverLog(`✅ [${who}] 自动审批通过：${res.reason}`);
      showToast(`🛡️ [${who}] 已自动审批通过`);
      bumpDailyStat('approvedCount');
    } else if (res.action === 'blocked') {
      const alertKey = `${entry.id}:${res.blockType || 'block'}:${res.reason || ''}`;
      if (!window.__vkBlockedAlertCounts) window.__vkBlockedAlertCounts = new Map();
      const seenCount = (window.__vkBlockedAlertCounts.get(alertKey) || 0) + 1;
      window.__vkBlockedAlertCounts.set(alertKey, seenCount);

      if (seenCount <= 3) {
        appendApproverLog(`🚫 [${who}] 拦截（第 ${seenCount}/3 次提醒）：${res.reason}`);
        showToast(`🚫 [${who}] ${res.reason}`, 3800);
        bumpDailyStat('blockedCount');
        triggerSystemAlert(`🚫 安全拦截 [${who}]`, res.reason, true, entry.id);
      } else if (seenCount === 4) {
        appendApproverLog(`🔇 [${who}] 同一拦截已提醒 3 次仍未处理，已自动静默不再弹窗（处理后自动恢复）`);
      }

      if (res.blockType === 'blacklist') {
        const count = (consecutiveBlacklistBlocks.get(entry.id) || 0) + 1;
        consecutiveBlacklistBlocks.set(entry.id, count);
        if (count >= 3) {
          consecutiveBlacklistBlocks.set(entry.id, 0);
          alert(`⚠️ 高危安全告警：组员「${who}」已连续 3 次触发黑名单域名拦截（${res.domain || res.reason}），请立即检查该组员操作！`);
        }
        if (ap.notifyMuseOnBlock && !entry.isLeader) {
          const acc = state.accounts.find((a) => a.id === entry.id);
          if (acc) {
            await sendDirectReplyToAccount(acc, `【安全拦截通知】${res.reason}，该操作已被禁止，请更换合规工具或等待指示。`, null, null, true);
          }
        }
      }
    }
  } catch (_) {}
}

async function evaluateAutoFollowUp(account, incomingMsg) {
  const fu = state?.followUp;
  if (!fu || !fu.enabled || !incomingMsg) return;
  if (incomingMsg.startsWith('我：')) return;
  if (!isAccountInScope(account.id, fu.scope, fu.scopeGroupIds, fu.scopeAccountIds)) return;

  // 严格去重：同一条消息绝不重复自动回复
  const dedupeKey = `${account.id}:${incomingMsg}`;
  if (processedFollowUpKeys.has(dedupeKey)) return;

  // 按该组员连续自动回复次数计数（用户人工回复该组员时清零）
  const used = autoFollowUpCounter.get(account.id) || 0;
  const maxAllowed = Math.max(1, Number(fu.maxRepliesPerChat) || 3);
  if (used >= maxAllowed) return;

  const lower = incomingMsg.toLowerCase();
  let matchedReply = '';

  for (const r of fu.rules || []) {
    const kws = String(r.keywords || '')
      .split(/[,，]/)
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    if (kws.some((kw) => lower.includes(kw))) {
      matchedReply = r.reply;
      break;
    }
  }

  if (!matchedReply && fu.fallbackReply && fu.fallbackReply.trim()) {
    matchedReply = fu.fallbackReply.trim();
  }

  if (matchedReply) {
    processedFollowUpKeys.add(dedupeKey);
    autoFollowUpCounter.set(account.id, used + 1);
    appendApproverLog(`💬 [${account.name}] 命中跟进规则(${used + 1}/${maxAllowed})，自动回复：${matchedReply}`);
    await sendDirectReplyToAccount(account, matchedReply, null, null, true, true);
  }
}

/* ================= 视图切换 ================= */
function switchView(view) {
  let subTab = '';
  if (view === 'workbench' || view === 'batchEngine' || view === 'computePool') {
    subTab = view;
    view = 'creativeHub';
  }
  currentView = view;
  const viewCreativeHubEl = document.getElementById('viewCreativeHub');
  const navCreativeHubBtnEl = document.getElementById('navCreativeHubBtn');

  viewCommander.classList.toggle('hidden', view !== 'commander');
  viewLeader.classList.toggle('hidden', view !== 'leader');
  if (viewStudio) viewStudio.classList.toggle('hidden', view !== 'studio');
  if (viewCreativeHubEl) viewCreativeHubEl.classList.toggle('hidden', view !== 'creativeHub');

  navCommanderBtn.classList.toggle('active', view === 'commander');
  navLeaderBtn.classList.toggle('active', view === 'leader');
  if (navStudioBtn) navStudioBtn.classList.toggle('active', view === 'studio');
  if (navCreativeHubBtnEl) navCreativeHubBtnEl.classList.toggle('active', view === 'creativeHub');

  if (view === 'leader') {
    if (webviewMap.has(state.leader.id)) mountLeaderWebview();
    else renderLeaderPlaceholder();
    renderLeaderPanel();
  } else if (view === 'studio') {
    if (typeof renderStudioMemberChips === 'function') renderStudioMemberChips();
    if (typeof window.renderVeloWebEditorsList === 'function') window.renderVeloWebEditorsList();
  } else if (view === 'creativeHub') {
    if (typeof window.switchVeloCreativeSubTab === 'function') {
      window.switchVeloCreativeSubTab(subTab || window._veloActiveCreativeTab || 'batchEngine');
    }
  } else {
    renderCmdPresetPills();
    renderCommanderFeed();
  }
}

navCommanderBtn.addEventListener('click', () => switchView('commander'));
navLeaderBtn.addEventListener('click', () => switchView('leader'));
if (navStudioBtn) navStudioBtn.addEventListener('click', () => switchView('studio'));

/* ================= 页面内抓消息 & 直接发消息 ================= */
function scrapeMuseLatestMessageInPage() {
  try {
    const bodyText = (document.body && document.body.innerText) || '';
    const hasEditable = Boolean(
      document.querySelector('textarea, [contenteditable="true"], [role="textbox"]')
    );
    const isLoginPage =
      bodyText.includes('登录或创建账户') ||
      bodyText.includes('手机号或邮箱') ||
      (bodyText.includes('Sign in') && !hasEditable) ||
      (bodyText.includes('登录') && !hasEditable);

    if (isLoginPage) return { ok: false, needLogin: true, message: '', recent: [] };

    const winW = window.innerWidth || 1200;
    const timeLineRegex = /^(?:(?:今天|昨天|前天|Today|Yesterday)\s*)?(\d{1,2}:\d{2})(?:\s*([APap][Mm]))?$/;
    const timeInlineRegex = /(?:^|\s)(\d{1,2}:\d{2})(?:\s*([APap][Mm]))?(?:\s|$)/;

    const normalizeTimeStr = (rawStr) => {
      if (!rawStr) return '';
      const s = String(rawStr).trim();
      // ISO datetime e.g. 2026-11-28T22:15:00Z
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
        const d = new Date(s);
        if (!Number.isNaN(d.getTime())) {
          return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        }
      }
      const m = s.match(timeLineRegex) || s.match(timeInlineRegex);
      if (!m) return '';
      let [hh, mm] = m[1].split(':').map((n) => parseInt(n, 10));
      const ampm = (m[2] || '').toLowerCase();
      if (ampm === 'pm' && hh < 12) hh += 12;
      if (ampm === 'am' && hh === 12) hh = 0;
      if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    };

    const extractBubbleTime = (el) => {
      // 1. 优先查元素内部的 <time> 或时间戳节点
      const checkScope = (root) => {
        if (!root) return '';
        const timeTag = root.querySelector('time');
        if (timeTag) {
          const dt = normalizeTimeStr(timeTag.getAttribute('datetime') || '');
          if (dt) return dt;
          const tt = normalizeTimeStr(timeTag.innerText || timeTag.textContent || '');
          if (tt) return tt;
        }
        const timeNodes = root.querySelectorAll('[class*="time"], [class*="Time"], [data-testid*="time"], [aria-label*=":"]');
        for (const tn of timeNodes) {
          const cand = normalizeTimeStr(tn.getAttribute('datetime') || tn.getAttribute('title') || tn.innerText || tn.textContent || '');
          if (cand) return cand;
        }
        return '';
      };

      let found = checkScope(el);
      if (found) return found;

      // 2. 查元素自身文本中的独立时间行（如末尾的 21:35 或 9:35 PM）
      const rawLines = (el.innerText || el.textContent || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (let i = rawLines.length - 1; i >= 0; i -= 1) {
        if (timeLineRegex.test(rawLines[i])) {
          const t = normalizeTimeStr(rawLines[i]);
          if (t) return t;
        }
      }

      // 3. 查相邻兄弟节点（很多聊天气泡把时间放在气泡下方/旁边的兄弟元素里）
      const siblings = [el.nextElementSibling, el.previousElementSibling];
      for (const sib of siblings) {
        if (!sib) continue;
        const sibText = (sib.innerText || sib.textContent || '').trim();
        if (sibText && sibText.length <= 24) {
          const t = normalizeTimeStr(sibText);
          if (t) return t;
        }
        const t2 = checkScope(sib);
        if (t2) return t2;
      }

      // 4. 向上查单条消息容器（最多 3 层，避免越界抓到别的消息时间）
      let p = el.parentElement;
      for (let depth = 0; depth < 3 && p; depth += 1) {
        if (p.querySelectorAll('[data-message-id], article').length > 1) break;
        const t = checkScope(p);
        if (t) return t;
        // 检查父容器的直接子元素里是否有纯时间短文本
        for (const child of Array.from(p.children)) {
          if (child === el || child.contains(el)) continue;
          const ct = (child.innerText || child.textContent || '').trim();
          if (ct && ct.length <= 24) {
            const parsed = normalizeTimeStr(ct);
            if (parsed) return parsed;
          }
        }
        p = p.parentElement;
      }

      return '';
    };

    const isNoise = (s) => {
      if (!s) return true;
      const lower = s.toLowerCase();
      return (
        s.length < 2 ||
        s.length > 20000 ||
        lower.includes('heartbeat') ||
        lower.includes('searched memories') ||
        lower.includes('预定任务') ||
        lower.includes('查看所有预定任务') ||
        lower.includes('登录或创建账户') ||
        lower.includes('手机号或邮箱') ||
        lower === '今天' ||
        lower === '聊天' ||
        lower === '邀请' ||
        lower === '已连接' ||
        lower === 'muse' ||
        lower === '+ 消息' ||
        lower === '消息' ||
        lower.includes('打开添加文件菜单') ||
        (s.length <= 32 && (
          lower.includes('打开浏览器') ||
          lower.includes('任务已完成') ||
          lower.includes('任务失败') ||
          lower.includes('已停止') ||
          lower.includes('打开预览') ||
          lower.includes('浏览器 已完成') ||
          lower.includes('汇报任务进度和卡点') ||
          lower.includes('检查表格新任务并领取') ||
          lower.includes('从表格提取资料登录') ||
          lower.includes('explain login and ask for card') ||
          lower.includes('登录 chatgpt 账户并等待您的登录信息')
        )) ||
        lower === '添加文件' ||
        lower === '浏览器'
      );
    };

    const isInsideToolbarOrInput = (el) => {
      return Boolean(
        el.closest('button, nav, header, footer, textarea, input, [contenteditable="true"], [role="textbox"], [role="toolbar"], [role="menu"], [role="menubar"], [role="navigation"]')
      );
    };

    const extractCleanText = (el) => {
      const raw = (el.innerText || el.textContent || '').trim();
      if (!raw) return '';
      return raw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !timeLineRegex.test(line))
        .join('\n');
    };

    // 🖼️ 提取气泡或聊天流中的有效参考图片（排除头像/图标/表情，支持 blob: 转 dataUrl）
    const extractValidImagesFromRoot = (root) => {
      if (!root) return [];
      const imgs = Array.from(root.querySelectorAll('img'));
      const out = [];
      const seen = new Set();
      for (const img of imgs) {
        if (isInsideToolbarOrInput(img)) continue;
        const rect = img.getBoundingClientRect();
        if (rect.width < 64 || rect.height < 64) continue;
        const cls = String(img.className || '').toLowerCase();
        const alt = String(img.getAttribute('alt') || '').toLowerCase();
        if (cls.includes('avatar') || alt.includes('avatar') || alt.includes('头像') || cls.includes('emoji')) continue;
        const src = img.currentSrc || img.src || '';
        if (!src || seen.has(src)) continue;
        seen.add(src);
        let dataUrl = '';
        if (src.startsWith('data:image/')) {
          dataUrl = src;
        } else if (src.startsWith('blob:')) {
          try {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth || Math.round(rect.width);
            c.height = img.naturalHeight || Math.round(rect.height);
            if (c.width > 0 && c.height > 0) {
              c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
              dataUrl = c.toDataURL('image/png');
            }
          } catch (_) {}
        }
        out.push({
          url: src.startsWith('http') ? src : '',
          dataUrl,
          bottom: Math.round(rect.bottom),
          left: Math.round(rect.left)
        });
      }
      return out;
    };

    const collectPageChatImages = () => {
      const all = extractValidImagesFromRoot(document.body);
      all.sort((a, b) => a.bottom - b.bottom);
      return all.slice(-8);
    };

    const selectors = [
      '[data-message-id]',
      '[class*="message"]',
      '[class*="bubble"]',
      '[class*="markdown"]',
      '[class*="prose"]',
      'article',
      '[role="listitem"]'
    ];
    const rawNodes = Array.from(document.querySelectorAll(selectors.join(',')));

    const validNodes = [];
    for (const el of rawNodes) {
      if (isInsideToolbarOrInput(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 36 || rect.width > winW * 0.85) continue;
      if (rect.height < 18 || rect.height > 4000) continue;
      if (rect.left < 16 || rect.left > winW * 0.85) continue;
      const txt = extractCleanText(el);
      if (isNoise(txt)) continue;
      const timeStr = extractBubbleTime(el);
      const imgs = extractValidImagesFromRoot(el);
      validNodes.push({ el, txt, time: timeStr, images: imgs, bottom: rect.bottom, top: rect.top, area: rect.width * rect.height });
    }

    const leafBubbles = validNodes.filter((item) => {
      let containedOthers = 0;
      for (const other of validNodes) {
        if (other.el !== item.el && item.el.contains(other.el) && other.txt.length < item.txt.length * 0.85) {
          containedOthers += 1;
          if (containedOthers >= 2) return false;
        }
      }
      return true;
    });

    if (leafBubbles.length > 0) {
      leafBubbles.sort((a, b) => a.bottom - b.bottom || a.area - b.area);
      const uniqueFull = [];
      for (const item of leafBubbles) {
        if (uniqueFull.length === 0) {
          uniqueFull.push({ text: item.txt, time: item.time, images: item.images || [], bottom: item.bottom });
        } else {
          const prev = uniqueFull[uniqueFull.length - 1];
          if (item.txt.includes(prev.text.slice(0, 40))) {
            const mergedImgs = (item.images && item.images.length) ? item.images : (prev.images || []);
            uniqueFull[uniqueFull.length - 1] = { text: item.txt, time: item.time || prev.time, images: mergedImgs, bottom: Math.max(prev.bottom || 0, item.bottom || 0) };
          } else if (!prev.text.includes(item.txt.slice(0, 40))) {
            uniqueFull.push({ text: item.txt, time: item.time, images: item.images || [], bottom: item.bottom });
          } else {
            if (!prev.time && item.time) prev.time = item.time;
            if ((!prev.images || prev.images.length === 0) && item.images && item.images.length) prev.images = item.images;
          }
        }
      }
      const latestItem = uniqueFull[uniqueFull.length - 1];
      const recentFull5 = uniqueFull.slice(-5).map((it) => ({
        text: it.text,
        time: it.time || '',
        images: Array.isArray(it.images) ? it.images : [],
        bottom: Number(it.bottom || 0)
      }));
      const recent5 = recentFull5.map((it) => ({
        text: it.text.length > 600 ? it.text.slice(0, 600) + '…' : it.text,
        time: it.time || ''
      }));
      return {
        ok: true,
        needLogin: false,
        message: recent5[recent5.length - 1].text,
        messageTime: latestItem.time || '',
        fullMessage: latestItem.text,
        recent: recent5,
        recentFull: recentFull5,
        chatImages: collectPageChatImages()
      };
    }

    // 兜底抓取
    const fallbackItems = [];
    const divs = Array.from(document.querySelectorAll('p, div'));
    for (const el of divs) {
      if (el.children.length > 6 || isInsideToolbarOrInput(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 36 || rect.width > winW * 0.82) continue;
      if (rect.height < 18 || rect.height > 2000) continue;
      if (rect.left < 16 || rect.left > winW * 0.85) continue;
      const txt = extractCleanText(el);
      if (isNoise(txt)) continue;
      fallbackItems.push({ txt, time: extractBubbleTime(el), bottom: rect.bottom });
    }

    if (fallbackItems.length > 0) {
      fallbackItems.sort((a, b) => a.bottom - b.bottom);
      const uniqueFull = [];
      for (const item of fallbackItems) {
        const last = uniqueFull[uniqueFull.length - 1];
        if (!last || last.text !== item.txt) {
          uniqueFull.push({ text: item.txt, time: item.time });
        } else if (!last.time && item.time) {
          last.time = item.time;
        }
      }
      const latestItem = uniqueFull[uniqueFull.length - 1];
      const recentFull5 = uniqueFull.slice(-5).map((it) => ({
        text: it.text,
        time: it.time || '',
        images: Array.isArray(it.images) ? it.images : [],
        bottom: Number(it.bottom || 0)
      }));
      const recent5 = recentFull5.map((it) => ({
        text: it.text.length > 600 ? it.text.slice(0, 600) + '…' : it.text,
        time: it.time || ''
      }));
      return {
        ok: true,
        needLogin: false,
        message: recent5[recent5.length - 1].text,
        messageTime: latestItem.time || '',
        fullMessage: latestItem.text,
        recent: recent5,
        recentFull: recentFull5,
        chatImages: collectPageChatImages()
      };
    }

    return { ok: false, needLogin: false, message: '', messageTime: '', recent: [] };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

async function sendReplyInMusePage(replyText) {
  try {
    const bodyText = (document.body && document.body.innerText) || '';
    if (bodyText.includes('登录或创建账户') || bodyText.includes('手机号或邮箱')) {
      return { ok: false, needLogin: true, reason: '账号尚未登录' };
    }

    // 若页面被「继续生成生图 / Browser Login Attempted」详情抽屉遮挡，先自动尝试关闭
    try {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"], .modal'));
      for (const dlg of dialogs) {
        const dt = (dlg.innerText || '').trim();
        if (/Browser Login Attempted|Checked Browser Tabs|继续生成生图|子智能体/i.test(dt)) {
          const closeBtn = dlg.querySelector('button[aria-label*="Close" i], button[aria-label*="关闭"], button svg, button');
          if (closeBtn) {
            const btnEl = closeBtn.closest('button') || closeBtn;
            btnEl.click();
            await new Promise((r) => setTimeout(r, 250));
          }
        }
      }
    } catch (_) {}

    const collectEditable = (root, out = []) => {
      if (!root) return out;
      const nodes = root.querySelectorAll(
        'textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"], input[type="text"], input:not([type])'
      );
      nodes.forEach((el) => {
        if (el.disabled || el.readOnly) return;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return;
        out.push(el);
      });
      const all = root.querySelectorAll('*');
      all.forEach((el) => {
        if (el.shadowRoot) collectEditable(el.shadowRoot, out);
      });
      return out;
    };

    let candidates = [];
    for (let attempt = 0; attempt < 25; attempt += 1) {
      candidates = collectEditable(document);
      if (candidates.length > 0) break;
      await new Promise((r) => setTimeout(r, 400));
    }

    if (candidates.length === 0) {
      return { ok: false, reason: '未检测到 Muse 输入框（页面未就绪或未进入聊天）' };
    }

    const scored = candidates.map((el) => {
      const rect = el.getBoundingClientRect();
      const hint = (
        (el.getAttribute('placeholder') || '') +
        ' ' +
        (el.getAttribute('aria-label') || '') +
        ' ' +
        (el.getAttribute('data-placeholder') || '')
      ).toLowerCase();

      let score = 0;
      if (hint.includes('消息') || hint.includes('message') || hint.includes('reply') || hint.includes('ask')) score += 100;
      if (el.tagName === 'TEXTAREA' || el.isContentEditable || el.getAttribute('role') === 'textbox') score += 40;
      if (rect.width > 120) score += 20;
      score += Math.min(rect.bottom / 20, 40);
      return { el, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const inputEl = scored[0].el;

    const getInputVal = () => {
      if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
        return (inputEl.value || '').trim();
      }
      return (inputEl.innerText || inputEl.textContent || '').trim();
    };

    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const snippet = norm(replyText).slice(0, 24);

    const countInChatOutsideInput = () => {
      const full = norm(document.body ? document.body.innerText : '');
      const inp = norm(getInputVal());
      if (!snippet) return 0;
      let countFull = 0;
      let pos = 0;
      while ((pos = full.indexOf(snippet, pos)) !== -1) {
        countFull += 1;
        pos += snippet.length;
      }
      let countInp = 0;
      pos = 0;
      while (inp && (pos = inp.indexOf(snippet, pos)) !== -1) {
        countInp += 1;
        pos += snippet.length;
      }
      return Math.max(0, countFull - countInp);
    };

    const beforeCount = countInChatOutsideInput();

    const countSendingBadges = () => {
      const full = norm(document.body ? document.body.innerText : '');
      const m = full.match(/仍在发送中|正在发送中|Sending\.\.\.|发送失败|Failed to send/gi);
      return m ? m.length : 0;
    };

    const isLatestSnippetStuckSending = () => {
      const full = norm(document.body ? document.body.innerText : '');
      if (!snippet) return false;
      const lastIdx = full.lastIndexOf(snippet);
      if (lastIdx === -1) return false;
      const windowText = full.slice(Math.max(0, lastIdx - 30), Math.min(full.length, lastIdx + snippet.length + 140));
      return /仍在发送中|正在发送中|Sending\.\.\.|发送失败|Failed to send/i.test(windowText);
    };

    const beforeSendingCount = countSendingBadges();

    const fillInput = () => {
      inputEl.scrollIntoView({ block: 'center' });
      inputEl.focus();
      if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
        const proto = inputEl.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(inputEl, replyText);
        else inputEl.value = replyText;
        inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, data: replyText, inputType: 'insertText' }));
        inputEl.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        try {
          document.execCommand('selectAll', false, null);
          document.execCommand('insertText', false, replyText);
        } catch (_) {
          inputEl.textContent = replyText;
        }
        inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, data: replyText, inputType: 'insertText' }));
      }
    };

    fillInput();
    await new Promise((r) => setTimeout(r, 200));

    // 校验 1：确认文字真的写进了输入框，没写进则重试一次
    if (!norm(getInputVal()).includes(snippet.slice(0, 10))) {
      fillInput();
      await new Promise((r) => setTimeout(r, 250));
      if (!norm(getInputVal()).includes(snippet.slice(0, 10))) {
        return { ok: false, reason: '未能将文字写入 Muse 输入框（请点重发或放大查看）' };
      }
    }

    const triggerSend = () => {
      const inputRect = inputEl.getBoundingClientRect();
      const buttons = Array.from(document.querySelectorAll('button')).filter((btn) => {
        if (btn.disabled) return false;
        const r = btn.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        const nearY = Math.abs(r.top - inputRect.top) < 90;
        const aria = (
          (btn.getAttribute('aria-label') || '') +
          ' ' +
          (btn.getAttribute('title') || '') +
          ' ' +
          (btn.textContent || '')
        ).toLowerCase();
        const isSendLike =
          btn.type === 'submit' ||
          aria.includes('send') ||
          aria.includes('发送') ||
          (nearY && r.left >= inputRect.left && r.left > inputRect.right - 140);
        return nearY && isSendLike;
      });

      const allVisibleBtns = Array.from(document.querySelectorAll('button')).filter((b) => {
        if (b.disabled) return false;
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.top > 120;
      });
      if (buttons.length > 0) {
        buttons[buttons.length - 1].click();
      } else if (allVisibleBtns.length > 0) {
        allVisibleBtns[allVisibleBtns.length - 1].click();
      } else {
        ['keydown', 'keypress', 'keyup'].forEach((type) => {
          inputEl.dispatchEvent(
            new KeyboardEvent(type, {
              key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true
            })
          );
        });
      }
    };

    triggerSend();
    await new Promise((r) => setTimeout(r, 850));

    // 若输入框未清空或聊天区未出现，再补一次 Enter
    if (norm(getInputVal()).includes(snippet.slice(0, 10)) || countInChatOutsideInput() <= beforeCount) {
      inputEl.focus();
      ['keydown', 'keypress', 'keyup'].forEach((type) => {
        inputEl.dispatchEvent(
          new KeyboardEvent(type, {
            key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true
          })
        );
      });
      await new Promise((r) => setTimeout(r, 850));
    }

    // 校验 2：必须同时满足「输入框已清空」且「聊天记录中确实出现了刚发的内容」
    const stillInInput = norm(getInputVal()).includes(snippet.slice(0, 10));
    const afterCount = countInChatOutsideInput();

    if (stillInInput) {
      return { ok: false, reason: '未确认送达（消息仍留在输入框，请点重发）' };
    }
    if (afterCount <= beforeCount) {
      return { ok: false, reason: '未在聊天记录中检测到已发送消息（请点重发或放大查看）' };
    }

    // 校验 3：等待「仍在发送中」消失（最长 8 秒），绝不把断线假气泡误判为已送达
    let stuck = isLatestSnippetStuckSending() || countSendingBadges() > beforeSendingCount;
    if (stuck) {
      for (let waitStep = 0; waitStep < 16; waitStep += 1) {
        await new Promise((r) => setTimeout(r, 500));
        stuck = isLatestSnippetStuckSending() || countSendingBadges() > beforeSendingCount;
        if (!stuck) break;
      }
    }
    if (stuck) {
      return { ok: false, stuckSending: true, reason: '卡在「仍在发送中」（后台连接休眠或网络抖动）' };
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, reason: String(err) };
  }
}

/* ================= 抓消息 & 最新排序 ================= */
function pushRecentHistory(entityObj, text, timeStr) {
  entityObj.recentMessages = entityObj.recentMessages || [];
  const last = entityObj.recentMessages[entityObj.recentMessages.length - 1];
  if (!last || last.text !== text) {
    entityObj.recentMessages.push({ text, time: timeStr });
    if (entityObj.recentMessages.length > 5) {
      entityObj.recentMessages = entityObj.recentMessages.slice(-5);
    }
  }
}

function mergeRecentMessagesWithRealTimes(prevList, extractedRecent, isInitial, nowTime) {
  const prevTimeByText = new Map();
  (prevList || []).forEach((item) => {
    if (item && item.text && item.time && item.time !== '--:--') {
      prevTimeByText.set(item.text, item.time);
    }
  });

  const list = Array.isArray(extractedRecent) ? extractedRecent.slice(-5) : [];
  return list.map((rawItem, idx) => {
    const text = typeof rawItem === 'string' ? rawItem : String(rawItem?.text || '');
    const domTime = typeof rawItem === 'object' && rawItem?.time ? String(rawItem.time) : '';
    const isNewest = idx === list.length - 1;

    // 优先使用 Muse 网页上真实提取到的发送时间
    if (domTime) {
      return { text, time: domTime };
    }
    // 其次保留这条消息之前已记录的时间（绝不用唤醒/轮询时间覆盖旧消息）
    if (prevTimeByText.has(text)) {
      return { text, time: prevTimeByText.get(text) };
    }
    // 再次：仅当非首次唤醒加载且是刚到达的最新一条消息时，使用当前收到时间；历史旧消息若页面未标时间则显示「--:--」
    if (!isInitial && isNewest) {
      return { text, time: nowTime };
    }
    return { text, time: '--:--' };
  });
}

async function captureLatestForAccount(account, silent = true) {
  const entry = webviewMap.get(account.id);
  if (!entry || !entry.ready) return;

  try {
    const code = `(${scrapeMuseLatestMessageInPage.toString()})()`;
    const extracted = await entry.el.executeJavaScript(code, true);

    if (extracted && extracted.needLogin) {
      account.status = 'need-login';
      if (activeAccount && activeAccount.id === account.id) {
        captureStatusBadgeEl.textContent = '未登录 · 请粘贴 Cookie 或下方登录';
      }
      patchEntityRowDOM(account, false);
      return;
    }

    if (extracted && extracted.ok && extracted.message) {
      const nowTime = getNowTimeStr();
      const prevMsg = account.latestMessage || '';
      const isInitial = !prevMsg || prevMsg === '等待加载当天最新消息...';
      const isOwnEcho = prevMsg === `我：${extracted.message}`;
      const changed = prevMsg !== extracted.message;

      if (Array.isArray(extracted.recent) && extracted.recent.length > 0) {
        account.recentMessages = mergeRecentMessagesWithRealTimes(
          account.recentMessages,
          extracted.recent,
          isInitial,
          nowTime
        );
      }

      const newestRecent = account.recentMessages?.[account.recentMessages.length - 1];
      const realLatestTime = extracted.messageTime || (newestRecent && newestRecent.time !== '--:--' ? newestRecent.time : '');

      if (changed) {
        const msgForCheck = String(extracted.fullMessage || extracted.message || '').trim();
        const isUserOwnMsg =
          isOwnEcho ||
          msgForCheck.startsWith('我：') ||
          msgForCheck.startsWith('你：') ||
          (entry.sendingUntil && Date.now() < entry.sendingUntil);
        const isLeaderHandled =
          waitingLeaderMemberIds.has(account.id) ||
          msgForCheck.includes('[报告组长]') ||
          /已报给组长|等组长裁定|等组长复验|组长已收|组长结案/.test(msgForCheck);
        const isExplicitNoAction =
          /不用填|不用管|作废|我自己从表格|已关掉|不用再填|没什么需要你处理/.test(msgForCheck);
        const needsManualAction =
          !isExplicitNoAction &&
          /异常活动|验证身份|短信验证|输入手机号|手机扫码|g\.co\/verify|常用设备上登录|接管这个浏览器|登录卡|填一下密码|填密码|等你填|换回.*@|没有写权限|点一下批准|点一次确认卡|等你点头|等你定|你定一下|要你定夺|需要你裁定|回一句["“]继续["”]|安全检查标记|403|404/.test(msgForCheck);

        if (!isInitial && !isUserOwnMsg && !isLeaderHandled && needsManualAction && (!activeAccount || activeAccount.id !== account.id)) {
          account.hasUnread = true;
        }
        account.latestMessage = extracted.message;
        account.latestTime = realLatestTime || nowTime;
        account.latestDate = getTodayKey();
        account.lastUpdatedTs = Date.now();
        entry.lastUsed = Date.now();
      } else if (realLatestTime && account.latestTime !== realLatestTime) {
        // 如果之前存的是唤醒时间，而现在抓到了 Muse 真实时间，自动修正过来
        account.latestTime = realLatestTime;
        await persist();
      }
      account.status = 'online';

      if (activeAccount && activeAccount.id === account.id) {
        captureStatusBadgeEl.textContent = `已同步 (${account.latestTime || nowTime})`;
      }
      if (changed) {
        await persist();
        if (state.settings.autoSyncToSheet) pushSingleAccountToSheet(account, true);
        if (!isInitial && !isOwnEcho) {
          const fullMsg = extracted.fullMessage || extracted.message;
          await evaluateReportLeaderForAccount(account, fullMsg);
          await evaluateAutoFollowUp(account, fullMsg);
          // 扫描最近多条完整未截断气泡（防止长提示词被 600 字截断导致丢文件名，并自动关联组员聊天框发出的垫图）
          const sourceRecent = Array.isArray(extracted.recentFull) && extracted.recentFull.length > 0
            ? extracted.recentFull
            : (Array.isArray(extracted.recent) ? extracted.recent : []);
          const pageChatImages = Array.isArray(extracted.chatImages) ? extracted.chatImages : [];

          const recentEntries = sourceRecent
            .map((r) => ({
              text: String(r?.text || '').trim(),
              images: Array.isArray(r?.images) ? r.images : [],
              bottom: Number(r?.bottom || 0)
            }))
            .filter((r) => r.text);

          if (fullMsg && !recentEntries.some((r) => r.text === fullMsg || fullMsg.startsWith(r.text.replace(/…$/, '')))) {
            recentEntries.push({ text: fullMsg, images: [], bottom: Number.MAX_SAFE_INTEGER });
          }

          const pickRefImagesForEntry = (idx) => {
            if (state?.chatgptBridge?.autoRefImageFromChat === false) return [];
            const cur = recentEntries[idx];
            if (!cur) return [];
            // 1) 若当前气泡本身自带图片，直接取当前气泡图片
            if (cur.images && cur.images.length > 0) return cur.images.slice(-4);

            // 2) 若组员先发了纯图片气泡、紧接着发 [生图]/[Flow] 文本气泡，按页面垂直位置抓取紧邻上方的图片
            const prevEntry = idx > 0 ? recentEntries[idx - 1] : null;
            const prevBottom = prevEntry && prevEntry.bottom > 0 ? prevEntry.bottom : 0;
            const curBottom = cur.bottom > 0 && cur.bottom < Number.MAX_SAFE_INTEGER ? cur.bottom : Infinity;

            // 先看上一条气泡是否自带图片且不是系统回执/旧生图指令
            if (prevEntry && prevEntry.images && prevEntry.images.length > 0) {
              const pTxt = prevEntry.text || '';
              const isOwnReply = pTxt.startsWith('我：') || pTxt.startsWith('图片已生成') || pTxt.includes('已同步到云端');
              if (!isOwnReply) return prevEntry.images.slice(-4);
            }

            // 再从全局聊天图流中找位于「上一条消息下方 ～ 当前消息上方/内部」的独立图片气泡
            if (pageChatImages.length > 0) {
              const between = pageChatImages.filter((im) => {
                const b = Number(im.bottom || 0);
                if (b <= 0) return false;
                if (curBottom !== Infinity && b > curBottom + 20) return false;
                if (prevBottom > 0 && b < prevBottom - 10) return false;
                return true;
              });
              if (between.length > 0) return between.slice(-4);
            }
            return [];
          };

          for (let ri = 0; ri < recentEntries.length; ri += 1) {
            const msgItem = recentEntries[ri].text;
            if (msgItem.startsWith('我：') || msgItem.startsWith('你：')) continue;
            const refImgs = pickRefImagesForEntry(ri);
            await evaluateChatGptBridgeForAccount(account, msgItem, refImgs);
            await evaluateFlowBridgeForAccount(account, msgItem, refImgs);
          }
          await evaluateVideoKitBridgeForAccount(account, fullMsg);
        }
        if (state.settings.autoSortByLatest && currentView === 'commander') {
          renderCommanderFeed();
          return;
        }
      }
      patchEntityRowDOM(account, false);
    } else if (!silent) {
      showToast(`${account.name} 暂未匹配到新消息`);
    }
  } catch (_) {}
}

async function captureLatestForLeader(silent = true) {
  const entry = webviewMap.get(state.leader.id);
  if (!entry || !entry.ready) return;

  try {
    const code = `(${scrapeMuseLatestMessageInPage.toString()})()`;
    const extracted = await entry.el.executeJavaScript(code, true);

    if (extracted && extracted.needLogin) {
      state.leader.status = 'need-login';
      renderLeaderStatus();
      patchEntityRowDOM(state.leader, true);
      return;
    }

    if (extracted && extracted.ok && extracted.message) {
      const nowTime = getNowTimeStr();
      const prevMsg = state.leader.latestMessage || '';
      const isInitial = !prevMsg || prevMsg === '等待加载组长 Muse 消息...';
      const changed = prevMsg !== extracted.message;

      if (Array.isArray(extracted.recent) && extracted.recent.length > 0) {
        state.leader.recentMessages = mergeRecentMessagesWithRealTimes(
          state.leader.recentMessages,
          extracted.recent,
          isInitial,
          nowTime
        );
      }

      const newestRecent = state.leader.recentMessages?.[state.leader.recentMessages.length - 1];
      const realLatestTime = extracted.messageTime || (newestRecent && newestRecent.time !== '--:--' ? newestRecent.time : '');

      if (changed) {
        state.leader.latestMessage = extracted.message;
        state.leader.latestTime = realLatestTime || nowTime;
        state.leader.lastUpdatedTs = Date.now();
      } else if (realLatestTime && state.leader.latestTime !== realLatestTime) {
        state.leader.latestTime = realLatestTime;
        await persist();
      }
      state.leader.status = 'online';

      if (changed) {
        const isFromMe = /^我：/.test(String(extracted.message || ''));
        if (!isFromMe && !isInitial) {
          state.leader.hasUnread = true;
          window.deskAPI?.pushNotify?.({
            title: `👑 ${state.leader.name || '组长 Muse'} 新消息`,
            body: String(extracted.message || '').slice(0, 180),
            eventType: 'leaderMsg'
          }).catch(() => {});
        }
        await persist();
        renderCmdPresetPills();
        if (currentView === 'commander') renderCommanderFeed();
        if (state.leader.autoForwardAI && extracted.message !== lastForwardedLeaderMsg) {
          await parseAndForwardLeaderAICommand(extracted.fullMessage || extracted.message, true);
        }
      }
      renderLeaderStatus();
      patchEntityRowDOM(state.leader, true);
    }
  } catch (err) {
    if (!silent) console.warn('抓取组长消息失败:', err);
  }
}

async function clearUnreadBorder(account) {
  if (!account || !account.hasUnread) return;
  account.hasUnread = false;
  await persist();
  patchEntityRowDOM(account, false);
}

async function togglePinItem(target) {
  if (!target) return;
  if (target.type === 'leader') {
    state.leader.pinned = !state.leader.pinned;
    await persist();
    renderCommanderFeed();
    showToast(state.leader.pinned ? '📌 已固定「组长 Muse」置顶' : '已取消「组长 Muse」置顶');
  } else if (target.type === 'account') {
    const acc = state.accounts.find((a) => a.id === target.id);
    if (!acc) return;
    acc.pinned = !acc.pinned;
    await persist();
    renderCommanderFeed();
    showToast(acc.pinned ? `📌 已固定「${acc.name}」置顶` : `已取消「${acc.name}」置顶`);
  }
}

// 🔒 单账号串行发送锁（防止人工回复与 AI/自动桥接同秒写入同一个 Muse 输入框串字）
const accountSendLockChain = new Map();

async function sendDirectReplyToAccount(account, text, inputEl = null, btnEl = null, silentToast = false, isAutoFollowUp = false, _isRetryAttempt = false) {
  const lockKey = account?.id || 'unknown';
  const prev = accountSendLockChain.get(lockKey) || Promise.resolve();
  let releaseLock;
  const nextLock = new Promise((resolve) => { releaseLock = resolve; });
  accountSendLockChain.set(lockKey, prev.then(() => nextLock));
  await prev;
  try {
    return await _sendDirectReplyToAccountCore(account, text, inputEl, btnEl, silentToast, isAutoFollowUp, _isRetryAttempt);
  } finally {
    releaseLock();
    if (accountSendLockChain.get(lockKey) === nextLock) {
      accountSendLockChain.delete(lockKey);
    }
  }
}

async function _sendDirectReplyToAccountCore(account, text, inputEl = null, btnEl = null, silentToast = false, isAutoFollowUp = false, _isRetryAttempt = false) {
  if (!isAutoFollowUp) {
    autoFollowUpCounter.set(account.id, 0);
  }
  const trimmed = (text || '').trim();
  if (!trimmed) return { ok: false, reason: '内容为空' };

  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = '发送中...';
  }

  try {
    const isLeaderEnt = Boolean(state?.leader && account?.id === state.leader.id);
    const entry = wakeSession(account.id, account.url, isLeaderEnt);
    entry.lastUsed = Date.now();
    entry.sendingUntil = Date.now() + 30000;

    const waitWebviewReady = (wvEl, maxWaitMs = 8000, settleMs = 2200) =>
      new Promise((resolve) => {
        const timer = setTimeout(resolve, maxWaitMs);
        wvEl.addEventListener(
          'did-finish-load',
          () => {
            clearTimeout(timer);
            setTimeout(resolve, settleMs);
          },
          { once: true }
        );
      });

    const idleMs = Date.now() - (entry.lastUsed || 0);
    if (!entry.ready) {
      if (!silentToast) showToast(`⚡ 按需唤醒 ${account.name} 中，请稍候...`);
      await waitWebviewReady(entry.el, 8000, 2600);
    } else if (idleMs > 10 * 60 * 1000) {
      // 超过 10 分钟未交互，先静默刷新保活 WebSocket，防止卡在「仍在发送中」
      entry.ready = false;
      try { entry.el.reload(); } catch (_) {}
      await waitWebviewReady(entry.el, 10000, 3500);
    }

    const code = `(${sendReplyInMusePage.toString()})(${JSON.stringify(trimmed)})`;
    let res = await entry.el.executeJavaScript(code, true);

    // 若首次发送因页面未就绪/未检测到输入框而失败（非未登录），先静默刷新等待 4 秒后自动补发 1 次
    if (res && !res.ok && !res.needLogin && !res.stuckSending && !_isRetryAttempt) {
      entry.ready = false;
      try { entry.el.reload(); } catch (_) {}
      await waitWebviewReady(entry.el, 10000, 4000);
      res = await entry.el.executeJavaScript(code, true);
    }

    // 若检测到卡在「仍在发送中」，自动刷新页面重连 WebSocket，检查是否已送达；未送达则自动补发 1 次
    if (res && res.stuckSending) {
      if (!silentToast) showToast(`🔄 ${account.name} 卡在「仍在发送中」，正在自动刷新重连并补发...`, 3500);
      entry.ready = false;
      entry.sendingUntil = Date.now() + 35000;
      try {
        entry.el.reload();
      } catch (_) {}
      await waitWebviewReady(entry.el, 12000, 5200);

      // 刷新后先检查刚发的消息是否其实已经落库（避免重复发 2 条）
      const checkAfterReload = await entry.el.executeJavaScript(
        `(() => {
          const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
          const full = norm(document.body ? document.body.innerText : '');
          const snip = norm(${JSON.stringify(trimmed)}).slice(0, 24);
          if (!snip) return { alreadyDelivered: false };
          const idx = full.lastIndexOf(snip);
          if (idx === -1) return { alreadyDelivered: false };
          const tail = full.slice(Math.max(0, idx - 20), Math.min(full.length, idx + snip.length + 140));
          const stillStuck = /仍在发送中|正在发送中|Sending\.\.\.|发送失败|Failed to send/i.test(tail);
          return { alreadyDelivered: !stillStuck && idx > Math.max(0, full.length - 1200) };
        })()`,
        true
      ).catch(() => ({ alreadyDelivered: false }));

      if (checkAfterReload && checkAfterReload.alreadyDelivered) {
        res = { ok: true };
      } else {
        res = await entry.el.executeJavaScript(code, true);
      }
    }

    entry.sendingUntil = Date.now() + 20000;

    if (res && res.needLogin) {
      account.status = 'need-login';
      patchEntityRowDOM(account, false);
      if (!silentToast) showToast(`${account.name} 尚未登录，请点「放大查看」登录或导入 Cookie`);
      return { ok: false, reason: '未登录' };
    }

    if (res && res.ok) {
      if (inputEl) inputEl.value = '';
      const nowTime = getNowTimeStr();
      account.latestMessage = `我：${trimmed}`;
      account.latestTime = nowTime;
      account.latestDate = getTodayKey();
      account.lastUpdatedTs = Date.now();
      account.hasUnread = false;
      account.status = 'online';
      pushRecentHistory(account, `我：${trimmed}`, nowTime);
      await persist();
      if (state.settings.autoSortByLatest && currentView === 'commander') {
        renderCommanderFeed();
      } else {
        patchEntityRowDOM(account, false);
      }
      if (!silentToast) showToast(`已发送到 ${account.name}`);

      if (isLeaderEnt) {
        renderLeaderStatus();
        patchEntityRowDOM(state.leader, true);
        setTimeout(() => captureLatestForLeader(true), 3000);
        setTimeout(() => captureLatestForLeader(true), 8000);
        setTimeout(() => captureLatestForLeader(true), 15000);
      } else {
        setTimeout(() => captureLatestForAccount(account, true), 3000);
        setTimeout(() => captureLatestForAccount(account, true), 8000);
        setTimeout(() => captureLatestForAccount(account, true), 15000);
      }
      return { ok: true };
    } else {
      if (!silentToast) showToast(res?.reason || `发送失败，请点开 ${account.name} 检查`);
      return { ok: false, reason: res?.reason || '未找到输入框' };
    }
  } catch (err) {
    if (!silentToast) showToast(`发送异常：${err.message || err}`);
    return { ok: false, reason: String(err.message || err) };
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = btnEl.dataset.defaultText || '发送';
    }
  }
}

/* ================= 云端与表格推送 ================= */
async function sendCloudContextToAccountMuse(account, silent = false) {
  const eff = getEffectiveCloudForAccount(account);
  if (!eff.sheetUrl && !eff.driveFolderUrl) {
    if (!silent) showToast(`${account.name} 尚未配置 Google 表格或 Drive 链接`);
    return { ok: false, reason: '未配置云端链接' };
  }
  const msg = [
    `【${account.name} 云端与表格连接（${eff.sourceLabel}）】`,
    eff.sheetUrl ? `Google 表格：${eff.sheetUrl}` : '',
    eff.driveFolderUrl ? `Google Drive 云端目录：${eff.driveFolderUrl}` : '',
    '请基于以上云端文件与表格协作处理任务，并按要求记录进度。'
  ]
    .filter(Boolean)
    .join('\n');

  return await sendDirectReplyToAccount(account, msg, null, null, silent);
}

async function pushSingleAccountToSheet(account, silent = false) {
  const eff = getEffectiveCloudForAccount(account);
  if (!eff.appsScriptUrl) {
    if (!silent) showToast(`${account.name} 对应的方案未配置 Apps Script 桥接 URL`);
    return;
  }
  const res = await window.deskAPI.callAppsScript({
    url: eff.appsScriptUrl,
    action: 'sync_members',
    payload: {
      sheetUrl: eff.sheetUrl,
      driveFolderUrl: eff.driveFolderUrl,
      updatedAt: new Date().toISOString(),
      rows: [
        {
          id: account.id,
          name: account.name,
          group: getGroupName(account.groupId),
          status: account.status,
          latestMessage: account.latestMessage,
          latestTime: account.latestTime,
          latestDate: account.latestDate || getTodayKey()
        }
      ]
    }
  });
  if (res.ok) {
    account.cloud = account.cloud || { mode: 'auto' };
    account.cloud.lastSyncTime = `${getTodayKey()} ${getNowTimeStr()}`;
    await persist();
    if (!silent) showToast(`已推送「${account.name}」消息到表格`);
  } else if (!silent) {
    showToast(res.message || '推送失败');
  }
}

async function pushProfileGroupToSheet(profile) {
  const url = profile.appsScriptUrl || getDefaultCloudProfile().appsScriptUrl;
  if (!url) {
    showToast('该方案与默认方案均未填写 Apps Script URL');
    return;
  }
  const targets =
    profile.groupId === 'all'
      ? state.accounts
      : state.accounts.filter((a) => a.groupId === profile.groupId);
  const rows = targets.map((a) => ({
    id: a.id,
    name: a.name,
    group: getGroupName(a.groupId),
    status: a.status,
    latestMessage: a.latestMessage,
    latestTime: a.latestTime,
    latestDate: a.latestDate || getTodayKey()
  }));

  const res = await window.deskAPI.callAppsScript({
    url,
    action: 'sync_members',
    payload: {
      sheetUrl: profile.sheetUrl,
      driveFolderUrl: profile.driveFolderUrl,
      updatedAt: new Date().toISOString(),
      rows
    }
  });

  if (res.ok) {
    profile.lastSyncTime = `${getTodayKey()} ${getNowTimeStr()}`;
    await persist();
    renderCloudProfilesModal();
    showToast(`已将 ${targets.length} 名组员推送到「${profile.name}」`);
  } else {
    showToast(res.message || '推送失败');
  }
}

/* ================= 批量调度 & 组长 AI 拆任务 ================= */
function resolveTargetAccounts(scope, groupId, selectedSet) {
  if (scope === 'all') return [...state.accounts];
  if (scope === 'group') return state.accounts.filter((a) => a.groupId === groupId);
  return state.accounts.filter((a) => selectedSet.has(a.id));
}

async function dispatchToTargets(targets, text, logEl = null) {
  const trimmed = (text || '').trim();
  if (!trimmed) {
    showToast('请输入要发送的消息内容');
    return;
  }
  if (!targets.length) {
    showToast('请至少选择一个目标组员');
    return;
  }

  if (logEl) {
    logEl.classList.remove('hidden');
    logEl.innerHTML = `<div>正在向 ${targets.length} 个组员下发消息（含真送达校验）...</div>`;
    cmdRetryWrap.classList.add('hidden');
  }

  let okCount = 0;
  let failCount = 0;
  const failedList = [];

  const staggerSec = Math.max(0.5, Math.min(10, parseFloat(document.getElementById('cmdStaggerSecInput')?.value) || 1.8));
  const staggerMs = Math.round(staggerSec * 1000);

  for (let i = 0; i < targets.length; i += 1) {
    const acc = targets[i];
    if (i > 0) {
      await new Promise((r) => setTimeout(r, staggerMs));
    }
    const res = await sendDirectReplyToAccount(acc, trimmed, null, null, true);
    if (res.ok) {
      okCount += 1;
    } else {
      failCount += 1;
      failedList.push(acc);
    }

    if (logEl) {
      const line = document.createElement('div');
      line.textContent = res.ok
        ? `✅ [${acc.name}] 已确认送达 (${getNowTimeStr()})`
        : `⚠️ [${acc.name}] 失败：${res.reason}`;
      logEl.appendChild(line);
      logEl.scrollTop = logEl.scrollHeight;
    }
  }

  if (logEl && failedList.length > 0) {
    lastFailedTargets = failedList;
    lastFailedText = trimmed;
    cmdRetryWrap.classList.remove('hidden');
    cmdRetryFailedBtn.textContent = `🔁 重发失败项 (${failedList.length})`;
  } else if (logEl) {
    lastFailedTargets = [];
    lastFailedText = '';
    cmdRetryWrap.classList.add('hidden');
  }

  showToast(`下发完成：已送达 ${okCount} 个，失败 ${failCount} 个`);
}

cmdRetryFailedBtn.addEventListener('click', async () => {
  if (!lastFailedTargets.length || !lastFailedText) return;
  const retryList = [...lastFailedTargets];
  const retryText = lastFailedText;
  await dispatchToTargets(retryList, retryText, cmdDispatchLog);
});

function renderCommPoolUI() {
  if (!commPoolStatusText || !commPoolList) return;
  const toLeaderCount = pendingReportsToLeader.length;
  const toMemberCount = pendingRepliesToMembers.length;

  if (toLeaderCount === 0 && toMemberCount === 0) {
    commPoolStatusText.textContent = '📭 沟通池空闲（待报组长 0 · 待回传组员 0）';
    commPoolList.innerHTML = `<div class="muted">暂无排队中的求助或待回传指令</div>`;
    return;
  }

  commPoolStatusText.textContent = `📬 沟通池排队中（待报组长 ${toLeaderCount} · 待回传组员 ${toMemberCount}）`;
  const rowsHtml = [];

  pendingReportsToLeader.forEach((item) => {
    rowsHtml.push(`
      <div class="comm-pool-item">
        <span><b>⬆️ 待报组长</b> [${escapeHtml(item.accountName)} · ${escapeHtml(item.timeStr)}]：${escapeHtml(item.issueBody.slice(0, 42))}</span>
        <span class="muted">缓冲排队</span>
      </div>
    `);
  });

  pendingRepliesToMembers.forEach((item) => {
    rowsHtml.push(`
      <div class="comm-pool-item is-reply">
        <span><b>⬇️ 待回传</b> [→ ${escapeHtml(item.targetLabel)} · ${escapeHtml(item.timeStr)}]：${escapeHtml(item.text.slice(0, 42))}</span>
        <span class="muted">${escapeHtml(item.status || '等待投递')}</span>
      </div>
    `);
  });

  commPoolList.innerHTML = rowsHtml.join('');
}

async function sendMessageToLeaderMuse(text, silentToast = false) {
  const trimmed = (text || '').trim();
  if (!trimmed) return { ok: false, reason: '内容为空' };

  try {
    const wasSleeping = !webviewMap.has(state.leader.id);
    const entry = wakeSession(state.leader.id, state.leader.url, true);
    entry.lastUsed = Date.now();
    if (currentView === 'leader') {
      mountLeaderWebview();
    }

    if (!entry.ready) {
      if (!silentToast) showToast('⚡ 组长 Muse 正在休眠，自动唤醒中...');
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 6500);
        entry.el.addEventListener(
          'did-finish-load',
          () => {
            clearTimeout(timer);
            setTimeout(resolve, 1400);
          },
          { once: true }
        );
      });
    } else if (wasSleeping) {
      await new Promise((r) => setTimeout(r, 800));
    }

    const code = `(${sendReplyInMusePage.toString()})(${JSON.stringify(trimmed)})`;
    const res = await entry.el.executeJavaScript(code, true);
    if (res && res.needLogin) {
      state.leader.status = 'need-login';
      renderLeaderStatus();
      patchEntityRowDOM(state.leader, true);
      return { ok: false, reason: '组长 Muse 尚未登录' };
    }
    if (res && res.ok) {
      const nowTime = getNowTimeStr();
      state.leader.latestMessage = `我：${trimmed}`;
      state.leader.latestTime = nowTime;
      state.leader.lastUpdatedTs = Date.now();
      state.leader.status = 'online';
      pushRecentHistory(state.leader, `我：${trimmed}`, nowTime);
      await persist();
      renderLeaderStatus();
      patchEntityRowDOM(state.leader, true);
      setTimeout(() => captureLatestForLeader(true), 4000);
      setTimeout(() => captureLatestForLeader(true), 10000);
      setTimeout(() => captureLatestForLeader(true), 18000);
      return { ok: true };
    }
    return { ok: false, reason: res?.reason || '发送给组长 Muse 失败' };
  } catch (err) {
    return { ok: false, reason: String(err.message || err) };
  }
}

async function flushReportPoolToLeader() {
  if (reportPoolFlushTimer) {
    clearTimeout(reportPoolFlushTimer);
    reportPoolFlushTimer = null;
  }
  if (isFlushingReportPool || pendingReportsToLeader.length === 0) return;

  isFlushingReportPool = true;
  const batch = pendingReportsToLeader.splice(0, pendingReportsToLeader.length);
  renderCommPoolUI();

  try {
    const namesList = batch.map((b) => `@${b.accountName}`).join('、');
    const itemsText = batch
      .map(
        (b, idx) =>
          `${idx + 1}. 【组员代号：${b.accountName} | 分组：${b.groupName} | 时间：${b.timeStr}】
   具体问题：${b.issueBody}`
      )
      .join('\n\n');

    // 每次提问尾部强注入：明确要求给出具体解决方法，并严格按 @组员代号: 具体解决方法 格式输出
    const mergedPrompt = [
      `【组员求助汇总（共 ${batch.length} 条）】`,
      itemsText,
      `---`,
      `【系统格式与裁定要求（务必严格遵守）】`,
      `1. 请针对以上每个组员的具体问题，直接给出可执行的具体解决方法或下一步操作指令（不要只做空泛安慰）。`,
      `2. 回复时必须严格按「@组员代号: 具体解决方法」的格式逐行输出（例如：@${batch[0].accountName}: 跳过报错文件，改用备用模板重新生成并继续下一步）。`,
      `3. 涉及组员代号（${namesList}）与冒号缺一不可，不要在指令后面写多余闲聊解释，系统将自动解析并回传给对应组员。`
    ].join('\n');

    const res = await sendMessageToLeaderMuse(mergedPrompt, true);
    if (res.ok) {
      const logLine = `✅ [${getNowTimeStr()}] 沟通池已合并转报 ${batch.length} 条求助给组长（${batch.map((b) => b.accountName).join(', ')}）`;
      appendApproverLog(logLine);
      if (leaderReportLogBox) {
        leaderReportLogBox.classList.remove('hidden');
        leaderReportLogBox.textContent = logLine;
      }
      showToast(`📨 已将沟通池 ${batch.length} 条求助合并发送给组长 Muse`, 3500);
    } else {
      // 发送失败则放回队列头部，避免丢失
      pendingReportsToLeader.unshift(...batch);
      const errLine = `❌ [${getNowTimeStr()}] 沟通池上报组长失败：${res.reason}`;
      appendApproverLog(errLine);
      if (leaderReportLogBox) {
        leaderReportLogBox.classList.remove('hidden');
        leaderReportLogBox.textContent = errLine;
      }
      showToast(errLine, 4200);
    }
  } finally {
    isFlushingReportPool = false;
    renderCommPoolUI();
  }
}

async function processPendingMemberRepliesQueue() {
  if (isDispatchingMemberReplies || pendingRepliesToMembers.length === 0) return;
  isDispatchingMemberReplies = true;

  try {
    while (pendingRepliesToMembers.length > 0) {
      const job = pendingRepliesToMembers[0];
      job.status = '正在唤醒/投递...';
      renderCommPoolUI();

      const targets = state.accounts.filter((a) => job.accountIds.includes(a.id));
      if (targets.length > 0) {
        await dispatchToTargets(targets, `[组长裁定与解决方法] ${job.text}`, null);
        targets.forEach((acc) => {
          waitingLeaderMemberIds.delete(acc.id);
          patchEntityRowDOM(acc, false);
        });
      }
      pendingRepliesToMembers.shift();
      renderCommPoolUI();
    }
  } finally {
    isDispatchingMemberReplies = false;
    renderCommPoolUI();
  }
}

async function evaluateReportLeaderForAccount(account, incomingMsg) {
  const cfg = state?.reportLeader;
  if (!cfg || cfg.enabled === false || !incomingMsg) return;
  if (incomingMsg.startsWith('我：') || incomingMsg.startsWith('[系统')) return;

  const tag = (cfg.triggerTag || '[报告组长]').trim();
  if (!tag || !incomingMsg.includes(tag)) return;

  const dedupeKey = `report:${account.id}:${incomingMsg}`;
  if (processedReportKeys.has(dedupeKey)) return;
  processedReportKeys.add(dedupeKey);

  // 单组员防刷屏冷却检查
  const cooldownMins = Math.max(1, Number(cfg.memberCooldownMinutes ?? 10));
  const lastReportTs = memberReportCooldownMap.get(account.id) || 0;
  const now = Date.now();
  if (lastReportTs > 0 && now - lastReportTs < cooldownMins * 60 * 1000) {
    const remainMin = Math.ceil((cooldownMins * 60 * 1000 - (now - lastReportTs)) / 60000);
    appendApproverLog(`⏳ [${account.name}] 触发「${tag}」，但在 ${cooldownMins} 分钟冷却期内（剩余约 ${remainMin} 分），已拦截防刷屏`);
    return;
  }
  memberReportCooldownMap.set(account.id, now);

  const idx = incomingMsg.indexOf(tag);
  const issueBody = incomingMsg.slice(idx + tag.length).trim() || incomingMsg.trim();
  const groupLabel = getGroupName(account.groupId);

  // 标记该组员处于「等待组长裁定」状态（轮巡休眠时保留活跃，且卡片显示橙色徽章）
  waitingLeaderMemberIds.add(account.id);
  patchEntityRowDOM(account, false);

  pendingReportsToLeader.push({
    id: `rep-${now}-${account.id}`,
    accountId: account.id,
    accountName: account.name,
    groupName: groupLabel,
    issueBody,
    timeStr: getNowTimeStr(),
    ts: now
  });
  renderCommPoolUI();

  const bufferSec = Math.max(0, Math.min(120, Number(cfg.poolBufferSeconds ?? 15)));
  appendApproverLog(`🆘 [${account.name}] 求助已进入沟通池（${bufferSec}秒缓冲聚合后上报组长）：${issueBody.slice(0, 40)}`);
  showToast(`🆘 [${account.name}] 已入沟通池，${bufferSec} 秒后自动合并转报组长...`, 3500);
  triggerSystemAlert(`🆘 组员求助入池 [${account.name}]`, issueBody.slice(0, 80), true);

  // 第一层默认静默（ackMember=false），不给组员发废话回执彻底杜绝来回客套死循环；若开启则发绝对静默系统命令
  if (cfg.ackMember === true) {
    const ackMsg =
      cfg.ackText || '[系统指令：问题已入队等待组长裁定，请立即停止输出，严禁回复本条，静默等待 @指令]';
    await sendDirectReplyToAccount(account, ackMsg, null, null, true, true);
  }

  if (bufferSec === 0) {
    await flushReportPoolToLeader();
  } else if (!reportPoolFlushTimer) {
    reportPoolFlushTimer = setTimeout(() => {
      reportPoolFlushTimer = null;
      flushReportPoolToLeader();
    }, bufferSec * 1000);
  }
}

commPoolFlushBtn.addEventListener('click', async () => {
  if (pendingReportsToLeader.length === 0) {
    showToast('当前沟通池没有待上报组长的求助');
    return;
  }
  await flushReportPoolToLeader();
});

commPoolClearBtn.addEventListener('click', () => {
  if (reportPoolFlushTimer) {
    clearTimeout(reportPoolFlushTimer);
    reportPoolFlushTimer = null;
  }
  pendingReportsToLeader.length = 0;
  pendingRepliesToMembers.length = 0;
  renderCommPoolUI();
  showToast('已清空沟通池待发队列');
});

leaderSaveReportCfgBtn.addEventListener('click', async () => {
  const bufVal = Math.max(0, Math.min(120, parseInt(reportPoolBufferInput.value, 10) || 0));
  const cdVal = Math.max(1, Math.min(120, parseInt(reportCooldownInput.value, 10) || 10));
  reportPoolBufferInput.value = String(bufVal);
  reportCooldownInput.value = String(cdVal);

  state.reportLeader = {
    ...(state.reportLeader || {}),
    enabled: reportLeaderEnabledToggle.checked,
    triggerTag: reportLeaderTagInput.value.trim() || '[报告组长]',
    poolBufferSeconds: bufVal,
    memberCooldownMinutes: cdVal,
    autoWakeLeader: true,
    ackMember: reportLeaderAckToggle.checked
  };
  await persist();
  showToast('🆘 沟通调度池设置已保存');
});

reportLeaderEnabledToggle.addEventListener('change', async () => {
  state.reportLeader = {
    ...(state.reportLeader || {}),
    enabled: reportLeaderEnabledToggle.checked
  };
  await persist();
  showToast(reportLeaderEnabledToggle.checked ? '已开启 [报告组长] 自动入池' : '已关闭 [报告组长] 自动入池');
});

leaderBroadcastReportRuleBtn.addEventListener('click', async () => {
  const tag = (reportLeaderTagInput.value || state.reportLeader?.triggerTag || '[报告组长]').trim() || '[报告组长]';
  const ruleMsg = [
    `【系统协作规范通知】`,
    `日常正常进度无需汇报；如果遇到卡住、报错、缺少素材或需要组长裁定的问题，请直接在回复中严格按以下格式输出一行：`,
    `${tag} 简要描述你遇到的具体问题和卡点`,
    `输出该行后请立即停止说话并静默等待，系统会自动转报组长并把「[组长裁定与解决方法]」回传给你。`
  ].join('\n');

  if (!state.accounts || state.accounts.length === 0) {
    showToast('当前没有组员');
    return;
  }
  showToast(`正在向全部 ${state.accounts.length} 名组员下发「${tag}」求助规范...`);
  await dispatchToTargets([...state.accounts], ruleMsg, null);
});

let lastRemindedBadFormatLeaderMsg = '';

async function parseAndForwardLeaderAICommand(messageText, isAuto = false) {
  if (!messageText) return;
  // 跳过我们自己发给组长的系统消息或提醒消息
  if (
    messageText.startsWith('我：') ||
    messageText.includes('【组员求助汇总') ||
    messageText.includes('【系统格式与裁定要求') ||
    messageText.includes('⚠️ 系统未识别到')
  ) {
    return;
  }

  // 容错正则解析：兼容 @A1: 内容、@A1：内容、[@A1]: 内容、@A1 内容（空格分隔）
  const regex = /\[?@([^\s:：\]]+)\]?\s*(?:[:：]|\s+)\s*([\s\S]+?)(?=(?:\s+\[?@[^\s:：\]]+\]?\s*(?:[:：]|\s+))|$)/g;
  const matches = [];
  let m;
  while ((m = regex.exec(messageText)) !== null) {
    const targetName = m[1].trim();
    const content = m[2].trim();
    if (targetName && content) {
      matches.push({ targetName, content });
    }
  }

  if (matches.length === 0) {
    if (!isAuto) {
      showToast('组长最新回复中未检测到 @目标: 内容 格式的指令');
    } else if (
      waitingLeaderMemberIds.size > 0 &&
      messageText.length > 8 &&
      lastRemindedBadFormatLeaderMsg !== messageText
    ) {
      // 兜底校验：当前有组员在等待裁定，但组长回复没带 @代号 格式时，自动追问纠正一次
      lastRemindedBadFormatLeaderMsg = messageText;
      const waitingNames = state.accounts
        .filter((a) => waitingLeaderMemberIds.has(a.id))
        .map((a) => `@${a.name}`)
        .join('、');
      const remindMsg = `⚠️ 系统未识别到「@组员代号: 具体解决方法」格式，无法自动回传给组员（当前等待裁定：${waitingNames || '相关组员'}）。请严格按「@组员代号: 具体解决方法」格式重新输出一次。`;
      appendApproverLog(`⚠️ 组长回复缺少 @代号 格式，已自动触发兜底格式提醒`);
      await sendMessageToLeaderMuse(remindMsg, true);
    }
    return;
  }

  lastForwardedLeaderMsg = messageText;
  const summaryLines = [];

  for (const cmd of matches) {
    let targets = [];
    if (cmd.targetName === '全部' || cmd.targetName === '所有人' || cmd.targetName.toLowerCase() === 'all') {
      targets = [...state.accounts];
    } else {
      const matchedGroup = state.groups.find((g) => g.name === cmd.targetName);
      if (matchedGroup) {
        targets = state.accounts.filter((a) => a.groupId === matchedGroup.id);
      } else {
        const matchedAcc = state.accounts.find(
          (a) => a.name.toLowerCase() === cmd.targetName.toLowerCase()
        );
        if (matchedAcc) targets = [matchedAcc];
      }
    }

    if (targets.length > 0) {
      pendingRepliesToMembers.push({
        id: `rep-back-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetLabel: cmd.targetName,
        accountIds: targets.map((t) => t.id),
        text: cmd.content,
        timeStr: getNowTimeStr(),
        status: '排队回传中'
      });
      summaryLines.push(`已入池回传「${cmd.targetName}」(${targets.length}人)：${cmd.content.slice(0, 36)}`);
    } else {
      summaryLines.push(`未找到目标「${cmd.targetName}」`);
    }
  }

  renderCommPoolUI();
  leaderAiCmdPreview.classList.remove('hidden');
  leaderAiCmdPreview.textContent = summaryLines.join(' | ');

  // 立即顺序投递回传队列（自动唤醒休眠组员）
  await processPendingMemberRepliesQueue();
}

/* ================= 渲染逻辑（支持最新自动排序 + 固定置顶 + 拖拽换位/换组） ================= */
function getFilteredAccounts() {
  let list =
    activeGroupId === 'all'
      ? [...state.accounts]
      : state.accounts.filter((a) => a.groupId === activeGroupId);

  if (quickFilter === 'pinned') {
    list = list.filter((a) => Boolean(a.pinned));
  } else if (quickFilter === 'unread') {
    list = list.filter((a) => Boolean(a.hasUnread));
  } else if (quickFilter === 'awake') {
    list = list.filter((a) => webviewMap.has(a.id));
  } else if (quickFilter === 'need-login') {
    list = list.filter((a) => a.status === 'need-login');
  }

  const q = searchQuery.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (a) =>
        (a.name || '').toLowerCase().includes(q) ||
        (a.latestMessage || '').toLowerCase().includes(q)
    );
  }

  if (state.settings.autoSortByLatest !== false) {
    list.sort((a, b) => (b.lastUpdatedTs || 0) - (a.lastUpdatedTs || 0));
  }
  return list;
}

function locateMemberInCommander(acc) {
  if (!acc) return;
  if (quickFilter !== 'all' || searchQuery.trim()) {
    quickFilter = 'all';
    searchQuery = '';
    memberSearchInput.value = '';
    document.querySelectorAll('.filter-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === 'all');
    });
  }
  if (activeGroupId !== 'all' && activeGroupId !== acc.groupId) {
    activeGroupId = acc.groupId;
  }
  if (currentView !== 'commander') {
    switchView('commander');
  } else {
    renderGroups();
    renderCommanderFeed();
  }

  requestAnimationFrame(() => {
    const row = document.querySelector(`.member-row[data-id="${CSS.escape(acc.id)}"]`);
    if (row) {
      row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      row.classList.remove('locate-flash');
      void row.offsetWidth;
      row.classList.add('locate-flash');
    }
  });
}

function renderGroups() {
  groupListEl.innerHTML = '';

  state.groups.forEach((group) => {
    const membersInGroup =
      group.id === 'all'
        ? state.accounts
        : state.accounts.filter((a) => a.groupId === group.id);

    const block = document.createElement('div');
    const isExpanded = group.id !== 'all' && expandedGroups.has(group.id);
    block.className = `group-block ${isExpanded ? 'expanded' : ''}`;

    const item = document.createElement('div');
    item.className = `group-item ${group.id === activeGroupId ? 'active' : ''}`;
    item.dataset.id = group.id;

    if (group.id !== 'all') {
      item.draggable = true;

      const chevron = document.createElement('span');
      chevron.className = 'group-chevron';
      chevron.textContent = '▶';
      chevron.title = '展开 / 收起组内组员';
      chevron.addEventListener('click', (e) => {
        e.stopPropagation();
        if (expandedGroups.has(group.id)) expandedGroups.delete(group.id);
        else expandedGroups.add(group.id);
        renderGroups();
      });
      item.appendChild(chevron);

      const handle = document.createElement('span');
      handle.className = 'drag-handle';
      handle.textContent = '⋮⋮';
      handle.title = '上下拖拽调整分组顺序';
      item.appendChild(handle);

      item.addEventListener('dragstart', (e) => {
        draggingGroupId = group.id;
        draggingAccountId = null;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', group.id);
      });
    }

    item.addEventListener('dragover', (e) => {
      if (draggingGroupId && draggingGroupId !== group.id && group.id !== 'all') {
        e.preventDefault();
        item.classList.add('drag-over');
      } else if (draggingAccountId && group.id !== 'all') {
        e.preventDefault();
        item.classList.add('drop-member-target');
      }
    });

    item.addEventListener('dragleave', () => {
      item.classList.remove('drag-over', 'drop-member-target');
    });

    item.addEventListener('drop', async (e) => {
      e.preventDefault();
      item.classList.remove('drag-over', 'drop-member-target');

      if (draggingGroupId && draggingGroupId !== group.id && group.id !== 'all') {
        const fromIdx = state.groups.findIndex((g) => g.id === draggingGroupId);
        const toIdx = state.groups.findIndex((g) => g.id === group.id);
        if (fromIdx > 0 && toIdx > 0) {
          const [moved] = state.groups.splice(fromIdx, 1);
          state.groups.splice(toIdx, 0, moved);
          await persist();
          renderGroups();
        }
        draggingGroupId = null;
        return;
      }

      if (draggingAccountId && group.id !== 'all') {
        const acc = state.accounts.find((a) => a.id === draggingAccountId);
        if (acc && acc.groupId !== group.id) {
          acc.groupId = group.id;
          await persist();
          fullRender();
          showToast(`已将「${acc.name}」移入「${group.name}」`);
        }
        draggingAccountId = null;
      }
    });

    item.addEventListener('dragend', () => {
      draggingGroupId = null;
      document
        .querySelectorAll('.group-item.drag-over, .group-item.drop-member-target')
        .forEach((el) => el.classList.remove('drag-over', 'drop-member-target'));
    });

    const labelSpan = document.createElement('span');
    labelSpan.className = 'group-label';
    labelSpan.textContent = group.name;

    const countSpan = document.createElement('span');
    countSpan.className = 'group-count';
    countSpan.textContent = String(membersInGroup.length);

    item.appendChild(labelSpan);
    item.appendChild(countSpan);

    item.addEventListener('click', () => {
      activeGroupId = group.id;
      if (group.id !== 'all') {
        expandedGroups.add(group.id);
      }
      if (currentView !== 'commander') switchView('commander');
      else {
        renderGroups();
        renderCommanderFeed();
      }
    });

    /* contextmenu handled by v166 unified sidebar menu */

    block.appendChild(item);

    if (group.id !== 'all' && membersInGroup.length > 0) {
      const subWrap = document.createElement('div');
      subWrap.className = 'group-submembers';
      membersInGroup.forEach((acc) => {
        const subItem = document.createElement('div');
        subItem.className = 'submember-item';
        subItem.dataset.accountId = acc.id;
        subItem.dataset.groupId = group.id;
        subItem.draggable = true;
        const dotCls = acc.hasUnread
          ? 'unread'
          : acc.status === 'need-login'
            ? 'need-login'
            : webviewMap.has(acc.id)
              ? 'online'
              : '';
        subItem.innerHTML = `
          <span class="submember-dot ${dotCls}"></span>
          <span class="submember-name">${escapeHtml(acc.name)}</span>
        `;
        subItem.title = `点击定位「${acc.name}」· 拖拽可排序或换组 · 右键管理`;
        subItem.addEventListener('click', (e) => {
          e.stopPropagation();
          locateMemberInCommander(acc);
        });
        subItem.addEventListener('dragstart', (e) => {
          e.stopPropagation();
          draggingAccountId = acc.id;
          draggingGroupId = null;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', acc.id);
        });
        subItem.addEventListener('dragover', (e) => {
          if (!draggingAccountId || draggingAccountId === acc.id) return;
          e.preventDefault();
          e.stopPropagation();
          subItem.classList.add('drag-over-sub');
        });
        subItem.addEventListener('dragleave', () => {
          subItem.classList.remove('drag-over-sub');
        });
        subItem.addEventListener('drop', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          subItem.classList.remove('drag-over-sub');
          if (!draggingAccountId || draggingAccountId === acc.id) return;
          const fromIdx = state.accounts.findIndex((a) => a.id === draggingAccountId);
          const toIdx = state.accounts.findIndex((a) => a.id === acc.id);
          if (fromIdx >= 0 && toIdx >= 0) {
            const [moved] = state.accounts.splice(fromIdx, 1);
            moved.groupId = acc.groupId;
            const newToIdx = state.accounts.findIndex((a) => a.id === acc.id);
            state.accounts.splice(newToIdx >= 0 ? newToIdx : toIdx, 0, moved);
            await persist();
            fullRender();
            showToast(`已调整「${moved.name}」位置`);
          }
          draggingAccountId = null;
        });
        subItem.addEventListener('dragend', () => {
          draggingAccountId = null;
          document.querySelectorAll('.submember-item.drag-over-sub, .group-item.drop-member-target')
            .forEach((el) => el.classList.remove('drag-over-sub', 'drop-member-target'));
        });
        subWrap.appendChild(subItem);
      });
      block.appendChild(subWrap);
    }

    groupListEl.appendChild(block);
  });

  const selectableGroups = state.groups.filter((g) => g.id !== 'all');
  const optionsHtml = selectableGroups
    .map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`)
    .join('');

  newAccountGroupEl.innerHTML = optionsHtml;
  cmdTargetGroupSelect.innerHTML = optionsHtml;
  batchImportGroupSelect.innerHTML = optionsHtml;
  cpGroupSelect.innerHTML = `<option value="all">全部组员（默认总表）</option>` + optionsHtml;
}


function cancelHoverHide() {
  if (hoverHideTimer) {
    clearTimeout(hoverHideTimer);
    hoverHideTimer = null;
  }
}

function scheduleHoverHide() {
  if (hoverShowTimer) {
    clearTimeout(hoverShowTimer);
    hoverShowTimer = null;
  }
  cancelHoverHide();
  hoverHideTimer = setTimeout(() => {
    hoverHistoryPopover.classList.add('hidden');
  }, 260);
}

hoverHistoryPopover.addEventListener('mouseenter', () => {
  cancelHoverHide();
});
hoverHistoryPopover.addEventListener('mouseleave', () => {
  scheduleHoverHide();
});

function showHoverHistoryPopover(acc, anchorEl) {
  cancelHoverHide();
  const hist = (acc.recentMessages || []).slice(-5);
  let bodyHtml = '';
  if (hist.length === 0) {
    bodyHtml = `<div class="muted">暂无更多历史消息，收到或发送消息后自动记录最近 5 条。</div>`;
  } else {
    bodyHtml = hist
      .map((h) => {
        const txt = String(h.text || '');
        const isMe = txt.startsWith('我：') || txt.startsWith('你：');
        return `
          <div class="hover-msg-bubble ${isMe ? 'from-me' : 'from-muse'}">
            <div class="hover-msg-meta">${isMe ? '我' : escapeHtml(acc.name)} · ${escapeHtml(h.time || '--:--')}</div>
            <div>${escapeHtml(txt)}</div>
          </div>
        `;
      })
      .join('');
  }

  hoverHistoryPopover.innerHTML = `
    <div class="hover-history-title">💬 ${escapeHtml(acc.name)} · 最新 ${hist.length || 0} 条消息预览（可移入上下滚动 / 复制）</div>
    ${bodyHtml}
  `;

  const rect = anchorEl.getBoundingClientRect();
  hoverHistoryPopover.classList.remove('hidden');
  const popH = hoverHistoryPopover.offsetHeight || 240;
  const popW = hoverHistoryPopover.offsetWidth || 460;
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - popW - 16));
  // 紧贴触发区上方 4px，方便鼠标无缝滑入滚动
  const top = rect.top - popH - 4 > 12 ? rect.top - popH - 4 : Math.min(rect.bottom + 4, window.innerHeight - popH - 12);
  hoverHistoryPopover.style.left = `${left}px`;
  hoverHistoryPopover.style.top = `${top}px`;
  // 默认自动滚动到最底部，确保最新一条立刻可见
  hoverHistoryPopover.scrollTop = hoverHistoryPopover.scrollHeight;
}

function hideHoverHistoryPopover() {
  scheduleHoverHide();
}

function openPresetPopoverForInput(anchorBtn, inputEl) {
  const templates = state.templates || [];
  if (templates.length === 0) {
    showToast('暂无预设话术，可在「👑 组长 Muse」右侧面板添加');
    return;
  }
  presetPopover.innerHTML = '';
  templates.forEach((tpl) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `⚡ ${tpl.title}`;
    b.title = tpl.content;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      inputEl.value = tpl.content;
      inputEl.focus();
      presetPopover.classList.add('hidden');
    });
    presetPopover.appendChild(b);
  });

  const rect = anchorBtn.getBoundingClientRect();
  presetPopover.style.left = `${Math.min(rect.left, window.innerWidth - 220)}px`;
  presetPopover.style.top = `${Math.min(rect.bottom + 6, window.innerHeight - 220)}px`;
  presetPopover.classList.remove('hidden');
}

function buildLeaderPinRowElement() {
  const ldr = state.leader;
  const isAwake = webviewMap.has(ldr.id);
  const row = document.createElement('div');
  row.className = `member-row is-pinned ${isAwake ? '' : 'is-sleeping'}`;
  row.dataset.leader = 'true';

  const header = document.createElement('div');
  header.className = 'row-header';

  const identity = document.createElement('div');
  identity.className = 'row-identity';

  const avatar = document.createElement('div');
  avatar.className = 'avatar-circle leader-avatar';
  avatar.textContent = '长';

  const nameSpan = document.createElement('span');
  nameSpan.className = 'member-name';
  nameSpan.textContent = ldr.name || '组长 Muse';

  const pinTag = document.createElement('span');
  pinTag.className = 'pin-badge';
  pinTag.textContent = '📌 置顶';

  const statusInfo = getStatusPillInfo(ldr, isAwake);
  const statusPill = document.createElement('span');
  statusPill.className = `status-pill ${statusInfo.cls}`;
  statusPill.innerHTML = `<span class="status-dot"></span>${escapeHtml(statusInfo.text)}`;

  identity.appendChild(avatar);
  identity.appendChild(nameSpan);
  identity.appendChild(pinTag);
  identity.appendChild(statusPill);

  const actions = document.createElement('div');
  actions.className = 'row-actions';

  const unpinBtn = document.createElement('button');
  unpinBtn.type = 'button';
  unpinBtn.className = 'btn-ghost';
  unpinBtn.textContent = '取消置顶';
  unpinBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePinItem({ type: 'leader' });
  });

  const wakeSleepBtn = document.createElement('button');
  wakeSleepBtn.type = 'button';
  wakeSleepBtn.className = isAwake ? 'btn-ghost wake-sleep-btn' : 'btn-secondary wake-sleep-btn';
  wakeSleepBtn.textContent = isAwake ? '💤 休眠' : '⚡ 唤醒';
  wakeSleepBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (webviewMap.has(ldr.id)) sleepSessionById(ldr.id);
    else {
      wakeSession(ldr.id, ldr.url, true);
      showToast('⚡ 正在唤醒组长 Muse...');
    }
  });

  const openLeaderBtn = document.createElement('button');
  openLeaderBtn.type = 'button';
  openLeaderBtn.className = 'btn-secondary';
  openLeaderBtn.textContent = '进入组长界面 ↗';
  openLeaderBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    switchView('leader');
  });

  actions.appendChild(unpinBtn);
  actions.appendChild(wakeSleepBtn);
  actions.appendChild(openLeaderBtn);

  header.appendChild(identity);
  header.appendChild(actions);

  const msgBox = document.createElement('div');
  msgBox.className = 'row-message-box';
  msgBox.addEventListener('click', () => switchView('leader'));
  msgBox.innerHTML = `
    <div class="row-msg-text">${escapeHtml(ldr.latestMessage || '等待加载组长 Muse 消息...')}</div>
    <div class="row-message-meta">
      <span class="row-msg-time">组长最新消息 · ${escapeHtml(ldr.latestTime || '--:--')}</span>
      <span>点击进入组长 Muse 统筹界面</span>
    </div>
  `;

  const leaderReplyBar = document.createElement('div');
  leaderReplyBar.className = 'row-reply-bar';

  const leaderInput = document.createElement('input');
  leaderInput.type = 'text';
  leaderInput.placeholder = `直接回复 ${ldr.name || '总组长 Muse'}...（休眠时发送将自动按需唤醒）`;
  leaderInput.addEventListener('click', (e) => e.stopPropagation());

  const leaderPresetBtn = document.createElement('button');
  leaderPresetBtn.type = 'button';
  leaderPresetBtn.className = 'btn-ghost preset-trigger-btn';
  leaderPresetBtn.textContent = '⚡ 预设';
  leaderPresetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPresetPopoverForInput(leaderPresetBtn, leaderInput);
  });

  const leaderVkPresetBtn = document.createElement('button');
  leaderVkPresetBtn.type = 'button';
  leaderVkPresetBtn.className = 'btn-ghost preset-trigger-btn';
  leaderVkPresetBtn.textContent = '🎬 发预设名';
  leaderVkPresetBtn.title = '选择已同步的 VideoKit 预设名并填入发送给总组长';
  leaderVkPresetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof window.openStudioPresetPopoverForAccount === 'function') {
      window.openStudioPresetPopoverForAccount(leaderVkPresetBtn, leaderInput, ldr);
    }
  });

  const leaderSendBtn = document.createElement('button');
  leaderSendBtn.type = 'button';
  leaderSendBtn.className = 'btn-primary reply-send-btn';
  leaderSendBtn.textContent = '发送';
  leaderSendBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const txt = leaderInput.value.trim();
    if (!txt) return;
    leaderInput.value = '';
    await sendDirectReplyToAccount(ldr, txt, leaderInput, leaderSendBtn);
  });

  leaderInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      leaderSendBtn.click();
    }
  });

  leaderReplyBar.appendChild(leaderInput);
  leaderReplyBar.appendChild(leaderPresetBtn);
  leaderReplyBar.appendChild(leaderVkPresetBtn);
  leaderReplyBar.appendChild(leaderSendBtn);

  row.appendChild(header);
  row.appendChild(msgBox);
  row.appendChild(leaderReplyBar);
  row.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, { type: 'leader', id: ldr.id });
  });

  return row;
}

function buildMemberRowElement(acc) {
  const isAwake = webviewMap.has(acc.id);
  const row = document.createElement('div');
  row.className = `member-row ${acc.pinned ? 'is-pinned' : ''} ${isAwake ? '' : 'is-sleeping'} ${acc.hasUnread ? 'has-unread' : ''}`;
  row.dataset.id = acc.id;
  row.draggable = true;

  row.addEventListener('dragstart', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      e.preventDefault();
      return;
    }
    draggingAccountId = acc.id;
    draggingGroupId = null;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', acc.id);
  });
  row.addEventListener('dragover', (e) => {
    if (!draggingAccountId || draggingAccountId === acc.id) return;
    e.preventDefault();
    row.classList.add('drag-over');
  });
  row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
  row.addEventListener('drop', async (e) => {
    e.preventDefault();
    row.classList.remove('drag-over');
    if (!draggingAccountId || draggingAccountId === acc.id) return;
    state.settings.autoSortByLatest = false;
    autoSortLatestToggle.checked = false;
    const fromIdx = state.accounts.findIndex((a) => a.id === draggingAccountId);
    const toIdx = state.accounts.findIndex((a) => a.id === acc.id);
    if (fromIdx >= 0 && toIdx >= 0) {
      const [moved] = state.accounts.splice(fromIdx, 1);
      state.accounts.splice(toIdx, 0, moved);
      await persist();
      renderCommanderFeed();
    }
    draggingAccountId = null;
  });
  row.addEventListener('dragend', () => {
    draggingAccountId = null;
    document
      .querySelectorAll('.member-row.drag-over, .group-item.drop-member-target')
      .forEach((el) => el.classList.remove('drag-over', 'drop-member-target'));
  });

  let vkHoverReadTimer = null;
  row.addEventListener('mouseenter', () => {
    if (!acc.hasUnread) return;
    if (vkHoverReadTimer) clearTimeout(vkHoverReadTimer);
    vkHoverReadTimer = setTimeout(() => {
      vkHoverReadTimer = null;
      if (acc.hasUnread) {
        clearUnreadBorder(acc);
      }
    }, 1000);
  });
  row.addEventListener('mouseleave', () => {
    if (vkHoverReadTimer) {
      clearTimeout(vkHoverReadTimer);
      vkHoverReadTimer = null;
    }
  });

  row.addEventListener('click', () => {
    if (vkHoverReadTimer) {
      clearTimeout(vkHoverReadTimer);
      vkHoverReadTimer = null;
    }
    if (acc.hasUnread) clearUnreadBorder(acc);
  });

  const header = document.createElement('div');
  header.className = 'row-header';

  const identity = document.createElement('div');
  identity.className = 'row-identity';

  const handle = document.createElement('span');
  handle.className = 'drag-handle';
  handle.textContent = '⋮⋮';
  handle.title = '上下拖拽排序，或拖入左侧分组换组';

  const avatar = document.createElement('div');
  avatar.className = 'avatar-circle';
  avatar.textContent = (acc.name || 'M').slice(0, 2).toUpperCase();

  const nameSpan = document.createElement('span');
  nameSpan.className = 'member-name';
  nameSpan.textContent = acc.name;

  identity.appendChild(handle);
  identity.appendChild(avatar);
  identity.appendChild(nameSpan);

  if (acc.pinned) {
    const pinBadge = document.createElement('span');
    pinBadge.className = 'pin-badge';
    pinBadge.textContent = '📌 置顶';
    identity.appendChild(pinBadge);
  }

  const waitBadge = document.createElement('span');
  waitBadge.className = `waiting-leader-badge ${waitingLeaderMemberIds.has(acc.id) ? '' : 'hidden'}`;
  waitBadge.textContent = '⏳ 等待组长裁定';
  identity.appendChild(waitBadge);

  const groupTag = document.createElement('span');
  groupTag.className = 'group-tag';
  groupTag.textContent = getGroupName(acc.groupId);

  const statusInfo = getStatusPillInfo(acc, isAwake);
  const statusPill = document.createElement('span');
  statusPill.className = `status-pill ${statusInfo.cls}`;
  statusPill.innerHTML = `<span class="status-dot"></span>${escapeHtml(statusInfo.text)}`;

  const linked = hasCloudConfigured(acc);
  const eff = getEffectiveCloudForAccount(acc);
  const cloudPill = document.createElement('span');
  cloudPill.className = `cloud-pill ${linked ? 'linked' : 'unlinked'}`;
  cloudPill.textContent = linked ? `☁️ ${eff.sourceLabel}` : '☁️ 未连云端';
  cloudPill.title = '点击配置该组员的 Google 云端与表格连接';
  cloudPill.addEventListener('click', (e) => {
    e.stopPropagation();
    openMemberCloudModal(acc);
  });

  identity.appendChild(groupTag);
  identity.appendChild(statusPill);
  identity.appendChild(cloudPill);

  const actions = document.createElement('div');
  actions.className = 'row-actions';

  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = acc.pinned ? 'btn-secondary' : 'btn-ghost';
  pinBtn.textContent = acc.pinned ? '取消置顶' : '📌 置顶';
  pinBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePinItem({ type: 'account', id: acc.id });
  });



  const wakeSleepBtn = document.createElement('button');
  wakeSleepBtn.type = 'button';
  wakeSleepBtn.className = isAwake ? 'btn-ghost wake-sleep-btn' : 'btn-secondary wake-sleep-btn';
  wakeSleepBtn.textContent = isAwake ? '💤 休眠' : '⚡ 唤醒';
  wakeSleepBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (webviewMap.has(acc.id)) sleepSessionById(acc.id);
    else {
      wakeSession(acc.id, acc.url, false);
      showToast(`⚡ 正在唤醒「${acc.name}」...`);
    }
  });

  const gptBtn = document.createElement('button');
  gptBtn.type = 'button';
  gptBtn.className = 'btn-ghost';
  gptBtn.textContent = '🎨 GPT';
  gptBtn.title = '打开该组员专属本地 ChatGPT 浏览器（支持导入 Cookie 自动生图）';
  gptBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openMemberChatGptModal(acc);
  });

  const flowBtn = document.createElement('button');
  flowBtn.type = 'button';
  flowBtn.className = 'btn-ghost flow-btn-accent';
  flowBtn.textContent = '🌊 Flow';
  flowBtn.title = '打开该组员专属 Google Flow 工作台（支持抓取 Flow 生图与 Flow 视频）';
  flowBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openMemberFlowModal(acc);
  });

  const cloudBtn = document.createElement('button');
  cloudBtn.type = 'button';
  cloudBtn.className = 'btn-ghost';
  cloudBtn.textContent = '☁️ 云端';
  cloudBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openMemberCloudModal(acc);
  });

  const syncBtn = document.createElement('button');
  syncBtn.type = 'button';
  syncBtn.className = 'btn-ghost';
  syncBtn.textContent = '⟳ 刷新';
  syncBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const entry = wakeSession(acc.id, acc.url, false);
    if (entry.ready) {
      await captureLatestForAccount(acc, false);
      showToast(`已刷新 ${acc.name} 最新消息`);
    } else {
      showToast(`⚡ 正在按需唤醒并同步 ${acc.name}...`);
    }
  });

  const popoutBtn = document.createElement('button');
  popoutBtn.type = 'button';
  const isPopped = poppedOutMemberIds.has(acc.id);
  popoutBtn.className = `btn-ghost member-popout-btn${isPopped ? ' is-popped' : ''}`;
  popoutBtn.textContent = isPopped ? '🪟 切到独立窗' : '🪟 独立窗';
  popoutBtn.title = '一键弹出为独立系统窗口（可同时多开多个组员，不挡住配音/压制界面）';
  popoutBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    popoutMemberWindow(acc);
  });

  const expandBtn = document.createElement('button');
  expandBtn.type = 'button';
  expandBtn.className = 'btn-secondary';
  expandBtn.textContent = '多标签打开 ↗';
  expandBtn.title = '在多标签放大工作台打开该组员（可同时开多个标签并从左侧秒切）';
  expandBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openAccountDetail(acc);
  });

  actions.appendChild(pinBtn);
  actions.appendChild(wakeSleepBtn);
  actions.appendChild(gptBtn);
  actions.appendChild(flowBtn);
  actions.appendChild(cloudBtn);
  actions.appendChild(syncBtn);
  actions.appendChild(popoutBtn);
  actions.appendChild(expandBtn);

  header.appendChild(identity);
  header.appendChild(actions);

  const isPlaceholder = !acc.latestMessage || acc.latestMessage === '等待加载当天最新消息...';
  const msgBox = document.createElement('div');
  msgBox.className = `row-message-box ${isPlaceholder ? 'is-placeholder' : ''}`;
  msgBox.addEventListener('click', (e) => {
    e.stopPropagation();
    clearUnreadBorder(acc);
    openAccountDetail(acc);
  });

  const msgText = document.createElement('div');
  msgText.className = 'row-msg-text';
  msgText.textContent = acc.latestMessage || '等待加载当天最新消息...';

  const msgMeta = document.createElement('div');
  msgMeta.className = 'row-message-meta';
  msgMeta.innerHTML = `
    <span class="row-msg-time hover-trigger" title="悬停预览最新5条消息">当天最新消息 · ${escapeHtml(acc.latestTime || '--:--')}</span>
    <span class="row-msg-hint">${isAwake ? '点击消息区放大查看完整对话' : '休眠中（点击消息或发消息将自动唤醒）'}</span>
  `;

  const hoverTriggerEl = msgMeta.querySelector('.hover-trigger');
  hoverTriggerEl.addEventListener('mouseenter', () => {
    if (hoverShowTimer) clearTimeout(hoverShowTimer);
    hoverShowTimer = setTimeout(() => {
      showHoverHistoryPopover(acc, hoverTriggerEl);
    }, 180);
  });
  hoverTriggerEl.addEventListener('mouseleave', () => {
    hideHoverHistoryPopover();
  });

  msgBox.appendChild(msgText);
  msgBox.appendChild(msgMeta);

  const replyBar = document.createElement('div');
  replyBar.className = 'row-reply-bar';

  const replyInput = document.createElement('input');
  replyInput.type = 'text';
  replyInput.placeholder = `直接回复 ${acc.name}...（休眠时发送将自动按需唤醒）`;
  replyInput.addEventListener('focus', () => clearUnreadBorder(acc));
  replyInput.addEventListener('click', (e) => {
    e.stopPropagation();
    clearUnreadBorder(acc);
  });

  const presetBtn = document.createElement('button');
  presetBtn.type = 'button';
  presetBtn.className = 'btn-ghost preset-trigger-btn';
  presetBtn.textContent = '⚡ 预设';
  presetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPresetPopoverForInput(presetBtn, replyInput);
  });

  const studioPresetBtn = document.createElement('button');
  studioPresetBtn.type = 'button';
  studioPresetBtn.className = 'btn-ghost preset-trigger-btn';
  studioPresetBtn.textContent = '🎬 发预设名';
  studioPresetBtn.title = '选择已保存的视觉预设（支持分夹）并填入发送给该组员';
  studioPresetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof window.openStudioPresetPopoverForAccount === 'function') {
      window.openStudioPresetPopoverForAccount(studioPresetBtn, replyInput, acc);
    }
  });

  const replyBtn = document.createElement('button');
  replyBtn.type = 'button';
  replyBtn.className = 'btn-primary';
  replyBtn.textContent = '发送';
  replyBtn.dataset.defaultText = '发送';
  replyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sendDirectReplyToAccount(acc, replyInput.value, replyInput, replyBtn);
  });

  replyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendDirectReplyToAccount(acc, replyInput.value, replyInput, replyBtn);
    }
  });

  replyBar.appendChild(replyInput);
  replyBar.appendChild(presetBtn);
  replyBar.appendChild(studioPresetBtn);
  replyBar.appendChild(replyBtn);

  row.appendChild(header);
  row.appendChild(msgBox);
  row.appendChild(replyBar);

  row.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, { type: 'account', id: acc.id });
  });

  return row;
}

function renderMemberChips() {
  cmdMemberPicker.innerHTML = '';
  state.accounts.forEach((acc) => {
    const chip = document.createElement('div');
    chip.className = `chip-item ${cmdSelectedIds.has(acc.id) ? 'selected' : ''}`;
    chip.textContent = `${acc.name} (${getGroupName(acc.groupId)})`;
    chip.addEventListener('click', () => {
      if (cmdSelectedIds.has(acc.id)) cmdSelectedIds.delete(acc.id);
      else cmdSelectedIds.add(acc.id);
      renderMemberChips();
    });
    cmdMemberPicker.appendChild(chip);
  });
}

function renderCommanderFeed() {
  cmdGroupPicker.classList.toggle('hidden', cmdScope !== 'group');
  cmdMemberPicker.classList.toggle('hidden', cmdScope !== 'individual');
  if (cmdScope === 'individual') renderMemberChips();

  autoSortLatestToggle.checked = state.settings.autoSortByLatest !== false;
  currentGroupTitleEl.textContent = `🎯 总指挥中心 · ${getGroupName(activeGroupId)}`;
  updateSummaryCounters();

  const filtered = getFilteredAccounts();
  const pinnedMembers = filtered.filter((a) => Boolean(a.pinned));
  const normalMembers = filtered.filter((a) => !a.pinned);
  const showLeaderPin = Boolean(state.leader.pinned) && quickFilter !== 'unread' && quickFilter !== 'need-login';

  pinnedFeedList.innerHTML = '';
  if (showLeaderPin) {
    pinnedFeedList.appendChild(buildLeaderPinRowElement());
  }
  pinnedMembers.forEach((acc) => {
    pinnedFeedList.appendChild(buildMemberRowElement(acc));
  });
  pinnedSectionWrap.classList.toggle('hidden', !showLeaderPin && pinnedMembers.length === 0);

  commanderFeedList.innerHTML = '';
  if (normalMembers.length === 0 && pinnedMembers.length === 0) {
    commanderFeedList.innerHTML = `<div class="muted" style="padding: 20px;">当前筛选条件下暂无组员。</div>`;
    return;
  }
  normalMembers.forEach((acc) => commanderFeedList.appendChild(buildMemberRowElement(acc)));
}

function renderLeaderStatus() {
  const isAwake = webviewMap.has(state.leader.id);
  const info = getStatusPillInfo(state.leader, isAwake);
  leaderStatusPill.className = `status-pill ${info.cls}`;
  leaderStatusPill.innerHTML = `<span class="status-dot"></span>${escapeHtml(info.text)}`;
  leaderWakeSleepBtn.textContent = isAwake ? '💤 休眠组长' : '⚡ 唤醒组长';
}


function renderCmdPresetPills() {
  cmdPresetPills.innerHTML = '';
  (state.templates || []).forEach((tpl) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cmd-preset-pill';
    btn.textContent = `⚡ ${tpl.title}`;
    btn.title = tpl.content;
    btn.addEventListener('click', () => {
      cmdMessageInput.value = tpl.content;
      cmdMessageInput.focus();
    });
    cmdPresetPills.appendChild(btn);
  });
}

cmdAddPresetBtn.addEventListener('click', () => {
  qpTitleInput.value = '';
  qpContentInput.value = '';
  quickPresetModal.classList.remove('hidden');
  setTimeout(() => qpTitleInput.focus(), 20);
});
qpCancelBtn.addEventListener('click', () => quickPresetModal.classList.add('hidden'));
qpConfirmBtn.addEventListener('click', async () => {
  const title = qpTitleInput.value.trim();
  const content = qpContentInput.value.trim();
  if (!title || !content) {
    showToast('请填写预设名称和正文');
    return;
  }
  state.templates = state.templates || [];
  state.templates.push({ id: `tpl-${Date.now()}`, title, content });
  await persist();
  renderCmdPresetPills();
  renderTemplates();
  quickPresetModal.classList.add('hidden');
  showToast(`已新增快捷预设「${title}」`);
});

function renderTemplates() {
  templateListEl.innerHTML = '';
  (state.templates || []).forEach((tpl) => {
    const div = document.createElement('div');
    div.className = 'template-item';
    div.innerHTML = `
      <div class="template-item-top">
        <strong>${escapeHtml(tpl.title)}</strong>
        <button type="button" class="btn-ghost xs-btn del-tpl-btn" title="删除预设">✕</button>
      </div>
      <div class="template-item-body">${escapeHtml(tpl.content)}</div>
      <div class="template-item-actions">
        <button type="button" class="btn-secondary xs-btn send-leader-tpl">发给组长</button>
        <button type="button" class="btn-ghost xs-btn fill-cmd-tpl">填入指挥群发框</button>
      </div>
    `;
    div.querySelector('.del-tpl-btn').addEventListener('click', async () => {
      state.templates = state.templates.filter((x) => x.id !== tpl.id);
      await persist();
      renderTemplates();
      renderCmdPresetPills();
    });
    div.querySelector('.send-leader-tpl').addEventListener('click', async () => {
      mountLeaderWebview();
      const entry = webviewMap.get(state.leader.id);
      if (!entry || !entry.ready) {
        showToast('组长 Muse 正在唤醒加载，请稍候再点');
        return;
      }
      const code = `(${sendReplyInMusePage.toString()})(${JSON.stringify(tpl.content)})`;
      const res = await entry.el.executeJavaScript(code, true);
      showToast(res?.ok ? `已发送预设「${tpl.title}」给组长 Muse` : res?.reason || '发送失败');
    });
    div.querySelector('.fill-cmd-tpl').addEventListener('click', () => {
      cmdMessageInput.value = tpl.content;
      switchView('commander');
      cmdMessageInput.focus();
      showToast(`已将预设「${tpl.title}」填入总指挥下发框`);
    });
    templateListEl.appendChild(div);
  });
}

function renderLeaderPanel() {
  renderLeaderStatus();
  leaderAutoForwardToggle.checked = Boolean(state.leader.autoForwardAI);
  const rCfg = state.reportLeader || {};
  reportLeaderEnabledToggle.checked = rCfg.enabled !== false;
  reportLeaderTagInput.value = rCfg.triggerTag || '[报告组长]';
  reportPoolBufferInput.value = String(rCfg.poolBufferSeconds ?? 15);
  reportCooldownInput.value = String(rCfg.memberCooldownMinutes ?? 10);
  reportLeaderAckToggle.checked = Boolean(rCfg.ackMember ?? false);
  renderCommPoolUI();
  renderTemplates();
}

function fullRender() {
  renderGroups();
  if (currentView === 'commander') renderCommanderFeed();
  else renderLeaderPanel();
  updateSummaryCounters();
}

autoSortLatestToggle.addEventListener('change', async () => {
  state.settings.autoSortByLatest = autoSortLatestToggle.checked;
  await persist();
  renderCommanderFeed();
  showToast(state.settings.autoSortByLatest ? '已开启最新消息自动排最前' : '已切换为手动排序');
});

/* ================= 快捷搜索与过滤条 ================= */
memberSearchInput.addEventListener('input', () => {
  searchQuery = memberSearchInput.value;
  renderCommanderFeed();
});

document.querySelectorAll('.filter-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    quickFilter = btn.dataset.filter;
    renderCommanderFeed();
  });
});

/* ================= 自动审批 & 触发词自动跟进弹窗 ================= */
tabApApproval.addEventListener('click', () => {
  tabApApproval.classList.add('active');
  tabApFollowUp.classList.remove('active');
  paneApApproval.classList.remove('hidden');
  paneApFollowUp.classList.add('hidden');
});

tabApFollowUp.addEventListener('click', () => {
  tabApFollowUp.classList.add('active');
  tabApApproval.classList.remove('active');
  paneApFollowUp.classList.remove('hidden');
  paneApApproval.classList.add('hidden');
});

function renderFollowUpRules() {
  fuRulesList.innerHTML = '';
  const rules = state.followUp?.rules || [];
  if (rules.length === 0) {
    fuRulesList.innerHTML = `<div class="muted">暂无触发词规则，可在下方添加。</div>`;
    return;
  }
  rules.forEach((r) => {
    const div = document.createElement('div');
    div.className = 'template-item';
    div.innerHTML = `
      <div class="template-item-top">
        <strong>触发词：${escapeHtml(r.keywords)}</strong>
        <button type="button" class="btn-ghost xs-btn del-fu-btn">✕</button>
      </div>
      <div class="template-item-body">自动回复：${escapeHtml(r.reply)}</div>
    `;
    div.querySelector('.del-fu-btn').addEventListener('click', async () => {
      state.followUp.rules = state.followUp.rules.filter((x) => x.id !== r.id);
      await persist();
      renderFollowUpRules();
    });
    fuRulesList.appendChild(div);
  });
}

function renderScopeChips(containerEl, scopeVal, selectedGroupsSet, selectedAccountsSet) {
  containerEl.innerHTML = '';
  if (scopeVal === 'all') {
    containerEl.classList.add('hidden');
    return;
  }
  containerEl.classList.remove('hidden');
  if (scopeVal === 'group') {
    state.groups
      .filter((g) => g.id !== 'all')
      .forEach((g) => {
        const chip = document.createElement('div');
        chip.className = `chip-item ${selectedGroupsSet.has(g.id) ? 'selected' : ''}`;
        chip.textContent = g.name;
        chip.addEventListener('click', () => {
          if (selectedGroupsSet.has(g.id)) selectedGroupsSet.delete(g.id);
          else selectedGroupsSet.add(g.id);
          renderScopeChips(containerEl, scopeVal, selectedGroupsSet, selectedAccountsSet);
        });
        containerEl.appendChild(chip);
      });
  } else if (scopeVal === 'individual') {
    state.accounts.forEach((acc) => {
      const chip = document.createElement('div');
      chip.className = `chip-item ${selectedAccountsSet.has(acc.id) ? 'selected' : ''}`;
      chip.textContent = `${acc.name} (${getGroupName(acc.groupId)})`;
      chip.addEventListener('click', () => {
        if (selectedAccountsSet.has(acc.id)) selectedAccountsSet.delete(acc.id);
        else selectedAccountsSet.add(acc.id);
        renderScopeChips(containerEl, scopeVal, selectedGroupsSet, selectedAccountsSet);
      });
      containerEl.appendChild(chip);
    });
  }
}

apScopeSelect.addEventListener('change', () => {
  renderScopeChips(apScopeChipsWrap, apScopeSelect.value, apScopeSelectedGroups, apScopeSelectedAccounts);
});
fuScopeSelect.addEventListener('change', () => {
  renderScopeChips(fuScopeChipsWrap, fuScopeSelect.value, fuScopeSelectedGroups, fuScopeSelectedAccounts);
});

function openApproverModal() {
  const ap = state.approver;
  apEnabledToggle.checked = Boolean(ap.enabled);
  apDriveBasicToggle.checked = ap.approveDriveBasic !== false;
  apSheetsToggle.checked = ap.approveSheets !== false;
  apAuthLoginToggle.checked = ap.approveAuthLogin !== false;
  apThirdPartyToggle.checked = Boolean(ap.approveThirdParty);
  apDeleteToggle.checked = Boolean(ap.approveDelete);
  apNotifyMuseToggle.checked = Boolean(ap.notifyMuseOnBlock);
  apDebugLogToggle.checked = Boolean(ap.debugLogSkipped);
  apCustomBtnKeywordsInput.value =
    ap.customButtonKeywords ||
    '允许,同意,批准,确认,确认上传,允许上传,始终允许,继续,allow,approve,confirm,continue';
  apWhitelistInput.value = (ap.whitelist || []).join('\n');
  apBlacklistInput.value = (ap.blacklist || []).join('\n');

  apScopeSelectedGroups.clear();
  (ap.scopeGroupIds || []).forEach((id) => apScopeSelectedGroups.add(id));
  apScopeSelectedAccounts.clear();
  (ap.scopeAccountIds || []).forEach((id) => apScopeSelectedAccounts.add(id));
  apScopeSelect.value = ap.scope || 'all';
  renderScopeChips(apScopeChipsWrap, apScopeSelect.value, apScopeSelectedGroups, apScopeSelectedAccounts);

  const fu = state.followUp;
  fuEnabledToggle.checked = Boolean(fu.enabled);
  fuMaxRepliesInput.value = String(fu.maxRepliesPerChat || 3);
  fuFallbackInput.value = fu.fallbackReply || '';

  fuScopeSelectedGroups.clear();
  (fu.scopeGroupIds || []).forEach((id) => fuScopeSelectedGroups.add(id));
  fuScopeSelectedAccounts.clear();
  (fu.scopeAccountIds || []).forEach((id) => fuScopeSelectedAccounts.add(id));
  fuScopeSelect.value = fu.scope || 'all';
  renderScopeChips(fuScopeChipsWrap, fuScopeSelect.value, fuScopeSelectedGroups, fuScopeSelectedAccounts);

  renderFollowUpRules();

  approverLogList.innerHTML = approverLogs.length
    ? approverLogs.map((l) => `<div>${escapeHtml(l)}</div>`).join('')
    : '暂无记录';
  approverModal.classList.remove('hidden');
}

openApproverBtn.addEventListener('click', openApproverModal);
leaderApproverBtn.addEventListener('click', openApproverModal);
apCancelBtn.addEventListener('click', () => approverModal.classList.add('hidden'));
apClearLogBtn.addEventListener('click', () => {
  approverLogs.length = 0;
  approverLogList.textContent = '暂无记录';
});

addFuRuleBtn.addEventListener('click', async () => {
  const kws = newFuKeywords.value.trim();
  const rep = newFuReply.value.trim();
  if (!kws || !rep) {
    showToast('请填写触发词和自动回复内容');
    return;
  }
  state.followUp.rules.push({ id: `fu-${Date.now()}`, keywords: kws, reply: rep });
  newFuKeywords.value = '';
  newFuReply.value = '';
  await persist();
  renderFollowUpRules();
  showToast('已添加自动跟进规则');
});

apSaveBtn.addEventListener('click', async () => {
  const prevBlacklist = (state.approver?.blacklist || []).map((d) => String(d).trim().toLowerCase()).filter(Boolean);
  const nextBlacklist = apBlacklistInput.value
    .split(/\r?\n/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const removedFromBlacklist = prevBlacklist.filter((d) => !nextBlacklist.includes(d));
  if (removedFromBlacklist.length > 0) {
    const confirmed = confirm(
      `⚠️ 安全二次确认：你正在从黑名单移出以下域名：\n${removedFromBlacklist.join(', ')}\n\n确定要移出黑名单并保存吗？`
    );
    if (!confirmed) return;
  }

  state.approver = {
    enabled: apEnabledToggle.checked,
    approveDriveBasic: apDriveBasicToggle.checked,
    approveSheets: apSheetsToggle.checked,
    approveAuthLogin: apAuthLoginToggle.checked,
    approveThirdParty: apThirdPartyToggle.checked,
    approveDelete: apDeleteToggle.checked,
    notifyMuseOnBlock: apNotifyMuseToggle.checked,
    debugLogSkipped: apDebugLogToggle.checked,
    customButtonKeywords:
      apCustomBtnKeywordsInput.value.trim() ||
      '允许,同意,批准,确认,确认上传,允许上传,始终允许,继续,allow,approve,confirm,continue',
    scope: apScopeSelect.value || 'all',
    scopeGroupIds: Array.from(apScopeSelectedGroups),
    scopeAccountIds: Array.from(apScopeSelectedAccounts),
    whitelist: apWhitelistInput.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
    blacklist: nextBlacklist
  };
  state.followUp = {
    ...state.followUp,
    enabled: fuEnabledToggle.checked,
    maxRepliesPerChat: Math.max(1, Math.min(20, parseInt(fuMaxRepliesInput.value, 10) || 3)),
    scope: fuScopeSelect.value || 'all',
    scopeGroupIds: Array.from(fuScopeSelectedGroups),
    scopeAccountIds: Array.from(fuScopeSelectedAccounts),
    fallbackReply: fuFallbackInput.value.trim()
  };
  await persist();
  approverModal.classList.add('hidden');
  showToast('🛡️ 自动审批与跟进规则已保存并生效');
});

/* ================= 多套云端与表格方案库弹窗 ================= */
function resetCloudProfileForm() {
  editingCloudProfileId = null;
  cpNameInput.value = '';
  cpGroupSelect.value = 'all';
  cpSheetInput.value = '';
  cpDriveInput.value = '';
  cpScriptInput.value = '';
  cpSaveProfileBtn.textContent = '添加为新方案';
}

async function renderGoogleCloudAccountsSection() {
  const box = document.getElementById('gcAccountsList');
  if (!box) return;
  const list = getGoogleCloudAccounts();
  const statusMap = {};
  for (const g of list) {
    try {
      const st = await window.deskAPI?.googleCloudCheckStatus?.({ partition: g.partition });
      statusMap[g.id] = Boolean(st && st.loggedIn);
    } catch (_) {
      statusMap[g.id] = false;
    }
  }
  box.innerHTML = list.map((g) => {
    const isOn = Boolean(statusMap[g.id]);
    const isPrim = Boolean(g.isPrimary);
    return `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 10px;border-radius:8px;background:rgba(30,41,59,0.65);border:1px solid ${isPrim ? 'rgba(56,189,248,0.6)' : 'rgba(148,163,184,0.2)'};font-size:12px;">
      <div style="min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          ${isPrim ? '<span class="badge" style="font-size:10px;color:#fde68a;background:rgba(251,191,36,0.18);">⭐ 软件主邮箱</span>' : ''}
          <strong>${escapeHtml(g.label || 'Google 邮箱')}</strong>
          ${g.email ? `<span style="color:#7dd3fc;">${escapeHtml(g.email)}</span>` : '<span class="muted">（登录后自动识别邮箱）</span>'}
          <span class="badge" style="font-size:10px;color:${isOn ? '#4ade80' : '#f87171'};background:${isOn ? 'rgba(74,222,128,0.14)' : 'rgba(248,113,113,0.14)'};">${isOn ? '🟢 已登录' : '⚪ 未登录'}</span>
        </div>
        ${(g.driveFolderUrl || g.sheetUrl) ? `<div class="muted" style="font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${g.driveFolderUrl ? `云端：${escapeHtml(g.driveFolderUrl)} ` : ''}${g.sheetUrl ? `表格：${escapeHtml(g.sheetUrl)}` : ''}</div>` : ''}
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;flex-shrink:0;">
        <button type="button" class="btn-primary xs-btn" data-gc-login="${escapeHtml(g.id)}">🌐 ${isOn ? '切换/查看' : '登录邮箱'}</button>
        ${!isPrim ? `<button type="button" class="btn-secondary xs-btn" data-gc-setprim="${escapeHtml(g.id)}" style="color:#fde68a;">⭐ 设为主邮箱</button>` : ''}
        <button type="button" class="btn-ghost xs-btn" data-gc-opendrive="${escapeHtml(g.id)}">📂 云端</button>
        ${list.length > 1 ? `<button type="button" class="btn-danger xs-btn" data-gc-del="${escapeHtml(g.id)}">删</button>` : ''}
      </div>
    </div>`;
  }).join('');

  box.querySelectorAll('[data-gc-login]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const g = list.find((x) => x.id === btn.getAttribute('data-gc-login'));
      if (!g) return;
      await window.deskAPI?.googleCloudOpenLoginWindow?.({
        accountId: g.id,
        partition: g.partition,
        label: g.email || g.label,
        startUrl: 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fdrive.google.com%2Fdrive%2Fmy-drive'
      });
      showToast(`🌐 已打开「${g.label}」Google 登录窗，登录成功后关闭窗口即自动保存并同步到组员！`, 4500);
    });
  });
  box.querySelectorAll('[data-gc-setprim]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-gc-setprim');
      list.forEach((x) => { x.isPrimary = x.id === id; });
      await persist();
      renderGoogleCloudAccountsSection();
      const prim = getPrimaryGoogleAccount();
      showToast(`⭐ 已将「${prim?.email || prim?.label}」设为软件主邮箱！所有默认组员将自动使用该邮箱`, 4000);
    });
  });
  box.querySelectorAll('[data-gc-opendrive]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = list.find((x) => x.id === btn.getAttribute('data-gc-opendrive'));
      if (!g) return;
      window.deskAPI?.openInViewer?.({
        url: g.driveFolderUrl || 'https://drive.google.com/drive/my-drive',
        partition: g.partition,
        title: `📂 ${g.email || g.label} · Google Drive`
      });
    });
  });
  box.querySelectorAll('[data-gc-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-gc-del');
      state.googleCloudAccounts = list.filter((x) => x.id !== id);
      if (!state.googleCloudAccounts.some((x) => x.isPrimary) && state.googleCloudAccounts[0]) {
        state.googleCloudAccounts[0].isPrimary = true;
      }
      await persist();
      renderGoogleCloudAccountsSection();
      showToast('已删除该 Google 邮箱配置');
    });
  });
}

document.getElementById('gcAddAccountBtn')?.addEventListener('click', async () => {
  const lbl = (document.getElementById('gcNewLabelInput')?.value || '').trim();
  const em = (document.getElementById('gcNewEmailInput')?.value || '').trim();
  const drv = (document.getElementById('gcNewDriveInput')?.value || '').trim();
  const sht = (document.getElementById('gcNewSheetInput')?.value || '').trim();
  const list = getGoogleCloudAccounts();
  const newId = `gc_${Date.now()}`;
  const item = {
    id: newId,
    label: lbl || (em ? em.split('@')[0] : `Google邮箱#${list.length + 1}`),
    email: em,
    partition: `persist:velox_google_${newId}`,
    driveFolderUrl: drv,
    sheetUrl: sht,
    isPrimary: false,
    lastLoginAt: 0
  };
  list.push(item);
  ['gcNewLabelInput', 'gcNewEmailInput', 'gcNewDriveInput', 'gcNewSheetInput'].forEach((fid) => {
    const el = document.getElementById(fid);
    if (el) el.value = '';
  });
  await persist();
  renderGoogleCloudAccountsSection();
  await window.deskAPI?.googleCloudOpenLoginWindow?.({
    accountId: item.id,
    partition: item.partition,
    label: item.email || item.label
  });
  showToast(`➕ 已添加「${item.label}」并弹出 Google 登录窗，登录后即可分配给任意组员`, 4500);
});

document.getElementById('gcSyncPrimaryAllBtn')?.addEventListener('click', async () => {
  const prim = getPrimaryGoogleAccount();
  if (!prim) return showToast('⚠️ 请先配置软件主邮箱');
  const targets = (state?.accounts || []).filter((a) => {
    const gid = String(a?.cloud?.googleAccountId || '').trim();
    return !gid || gid === 'primary' || gid === prim.id;
  });
  if (targets.length === 0) return showToast('暂无使用默认主邮箱的组员');
  let okCnt = 0;
  let lastErr = '';
  for (const acc of targets) {
    const r = await syncMemberGoogleAccount(acc, true);
    if (r && r.ok) okCnt += 1;
    else if (r?.error) lastErr = r.error;
  }
  if (okCnt > 0) {
    showToast(`✅ 已将主邮箱「${prim.email || prim.label}」同步到 ${okCnt}/${targets.length} 个 Muse 组员（不掉 Muse 登录）`, 4500);
  } else {
    showToast(`⚠️ ${lastErr || '请先点「🌐 登录邮箱」完成主邮箱登录'}`, 4500);
  }
});

window.deskAPI?.onGoogleCloudLoginWindowClosed?.(async (info) => {
  if (!info || !info.partition) return;
  const list = getGoogleCloudAccounts();
  const hit = list.find((g) => (info.accountId && g.id === info.accountId) || g.partition === info.partition);
  if (hit) {
    if (info.email) hit.email = info.email;
    if (info.loggedIn) hit.lastLoginAt = Date.now();
    await persist();
  }
  renderGoogleCloudAccountsSection();
  if (info.loggedIn && hit) {
    // 登录完成后自动把该邮箱同步给所有已绑定该邮箱的 Muse 组员！
    const targets = (state?.accounts || []).filter((a) => {
      const eff = getEffectiveGoogleAccountForMember(a);
      return eff.mode !== 'self' && eff.partition === hit.partition;
    });
    for (const acc of targets) {
      await syncMemberGoogleAccount(acc, true);
    }
    showToast(`✅ 邮箱「${hit.email || hit.label}」已保存登录态并自动同步到 ${targets.length} 名绑定组员！`, 4200);
  }
});

function renderCloudProfilesModal() {
  shareLeaderGoogleToggle.checked = state.settings.shareLeaderGoogleForViewer !== false;
  cloudAutoSyncToggle.checked = Boolean(state.settings.autoSyncToSheet);
  renderGoogleCloudAccountsSection();
  cloudProfilesList.innerHTML = '';

  state.cloudProfiles.forEach((p) => {
    const card = document.createElement('div');
    card.className = 'cp-card';
    card.innerHTML = `
      <div class="cp-card-top">
        <div>
          <strong>${escapeHtml(p.name)}</strong>
          <span class="group-tag" style="margin-left:6px;">适用：${escapeHtml(getGroupName(p.groupId))}</span>
        </div>
        <div class="cp-card-actions">
          <button type="button" class="btn-secondary xs-btn cp-push-btn">⬆️ 推送该组到表格</button>
          <button type="button" class="btn-ghost xs-btn cp-edit-btn">编辑</button>
          ${state.cloudProfiles.length > 1 ? '<button type="button" class="btn-danger xs-btn cp-del-btn">删除</button>' : ''}
        </div>
      </div>
      <div class="cp-card-meta">
        <div>表格：${p.sheetUrl ? escapeHtml(p.sheetUrl) : '未填写'}</div>
        <div>云端：${p.driveFolderUrl ? escapeHtml(p.driveFolderUrl) : '未填写'}</div>
        <div>同步：${p.lastSyncTime || '尚未同步'}</div>
      </div>
    `;

    card.querySelector('.cp-push-btn').addEventListener('click', () => pushProfileGroupToSheet(p));
    card.querySelector('.cp-edit-btn').addEventListener('click', () => {
      editingCloudProfileId = p.id;
      cpNameInput.value = p.name;
      cpGroupSelect.value = p.groupId || 'all';
      cpSheetInput.value = p.sheetUrl || '';
      cpDriveInput.value = p.driveFolderUrl || '';
      cpScriptInput.value = p.appsScriptUrl || '';
      cpSaveProfileBtn.textContent = '保存修改';
    });
    const delBtn = card.querySelector('.cp-del-btn');
    if (delBtn) {
      delBtn.addEventListener('click', async () => {
        state.cloudProfiles = state.cloudProfiles.filter((x) => x.id !== p.id);
        await persist();
        renderCloudProfilesModal();
        state.accounts.forEach((a) => patchEntityRowDOM(a, false));
        showToast(`已删除方案「${p.name}」`);
      });
    }
    cloudProfilesList.appendChild(card);
  });
}

function openGlobalCloudModal() {
  renderGroups();
  resetCloudProfileForm();
  renderCloudProfilesModal();
  globalCloudModal.classList.remove('hidden');
}

openGlobalCloudBtn.addEventListener('click', openGlobalCloudModal);
leaderCloudSettingsBtn.addEventListener('click', openGlobalCloudModal);
globalCloudCancelBtn.addEventListener('click', () => globalCloudModal.classList.add('hidden'));
cpResetFormBtn.addEventListener('click', resetCloudProfileForm);

shareLeaderGoogleToggle.addEventListener('change', async () => {
  state.settings.shareLeaderGoogleForViewer = shareLeaderGoogleToggle.checked;
  await persist();
  showToast(
    state.settings.shareLeaderGoogleForViewer
      ? '已开启：云端/表格大屏窗统一共用组长谷歌账号'
      : '已关闭：各组员使用各自独立谷歌会话'
  );
});

cloudAutoSyncToggle.addEventListener('change', async () => {
  state.settings.autoSyncToSheet = cloudAutoSyncToggle.checked;
  await persist();
  showToast(state.settings.autoSyncToSheet ? '已开启新消息自动推送到对应表格' : '已关闭自动推送');
});

cpSaveProfileBtn.addEventListener('click', async () => {
  const name = cpNameInput.value.trim();
  if (!name) {
    showToast('请填写方案名称（如：A组表格）');
    return;
  }
  const payload = {
    name,
    groupId: cpGroupSelect.value || 'all',
    sheetUrl: cpSheetInput.value.trim(),
    driveFolderUrl: cpDriveInput.value.trim(),
    appsScriptUrl: cpScriptInput.value.trim()
  };

  if (editingCloudProfileId) {
    const idx = state.cloudProfiles.findIndex((p) => p.id === editingCloudProfileId);
    if (idx >= 0) state.cloudProfiles[idx] = { ...state.cloudProfiles[idx], ...payload };
    showToast(`已更新方案「${name}」`);
  } else {
    state.cloudProfiles.push({ id: `cp-${Date.now()}`, ...payload, lastSyncTime: '' });
    showToast(`已添加方案「${name}」`);
  }

  await persist();
  resetCloudProfileForm();
  renderCloudProfilesModal();
  state.accounts.forEach((a) => patchEntityRowDOM(a, false));
});

/* ================= 配置一键导出/导入备份 ================= */
openBackupBtn.addEventListener('click', () => backupModal.classList.remove('hidden'));
backupCloseBtn.addEventListener('click', () => backupModal.classList.add('hidden'));

exportBackupBtn.addEventListener('click', async () => {
  const res = await window.deskAPI.exportBackup(state);
  if (res.ok) showToast(`配置备份已导出：${res.filePath}`, 4000);
});

importBackupBtn.addEventListener('click', async () => {
  const res = await window.deskAPI.importBackup();
  if (res.ok && res.state) {
    const ids = Array.from(webviewMap.keys());
    ids.forEach((id) => sleepSessionById(id, true));
    state = res.state;
    syncMaxActiveUI();
    applyThemeAndDecor();
    fullRender();
    backupModal.classList.add('hidden');
    showToast('配置已成功从备份恢复！');
  } else if (res.message) {
    showToast(res.message, 4000);
  }
});

/* ================= 组员专属云端配置弹窗 ================= */
function updateMemberCloudModalPreview() {
  if (!editingCloudAccount) return;
  const mode = mcModeSelect.value;
  mcProfilePickerWrap.classList.toggle('hidden', mode !== 'profile');
  mcCustomFields.classList.toggle('hidden', mode !== 'custom');

  const googleAccountId = document.getElementById('mcGoogleAccountSelect')?.value || '';
  const tempAcc = {
    ...editingCloudAccount,
    cloud: {
      mode,
      profileId: mcProfileSelect.value,
      googleAccountId,
      sheetUrl: mcSheetUrl.value.trim(),
      driveFolderUrl: mcDriveUrl.value.trim(),
      appsScriptUrl: mcAppsScriptUrl.value.trim()
    }
  };
  const eff = getEffectiveCloudForAccount(tempAcc);
  const effGc = getEffectiveGoogleAccountForMember(tempAcc);
  mcEffectivePreview.innerHTML = `
    <div><b>绑定 Google 邮箱：</b><span style="color:#7dd3fc;">${escapeHtml(effGc.email || effGc.label)}</span>${effGc.mode === 'primary' ? '（⭐ 默认跟随主邮箱）' : (effGc.mode === 'self' ? '（独立自登）' : '（指定独立邮箱）')}</div>
    <div><b>当前生效方案：</b>${escapeHtml(eff.sourceLabel)}</div>
    <div><b>Google 表格：</b>${eff.sheetUrl ? escapeHtml(eff.sheetUrl) : '<span style="color:#94a3b8">未设置</span>'}</div>
    <div><b>Google 云端：</b>${eff.driveFolderUrl ? escapeHtml(eff.driveFolderUrl) : '<span style="color:#94a3b8">未设置</span>'}</div>
  `;
}

function openMemberCloudModal(acc) {
  editingCloudAccount = acc;
  acc.cloud = acc.cloud || { mode: 'auto', profileId: '', googleAccountId: '', sheetUrl: '', driveFolderUrl: '', appsScriptUrl: '' };
  memberCloudTitle.textContent = `☁️ 「${acc.name}」专属 Google 云端与表格连接`;

  const gcSel = document.getElementById('mcGoogleAccountSelect');
  if (gcSel) {
    const gcList = getGoogleCloudAccounts();
    const prim = getPrimaryGoogleAccount();
    const primDesc = prim ? `${prim.email || prim.label}` : '未设定';
    gcSel.innerHTML =
      `<option value="">⭐ 默认跟随软件主邮箱（${escapeHtml(primDesc)}）</option>` +
      gcList.filter((g) => !g.isPrimary).map((g) => `<option value="${escapeHtml(g.id)}">📧 ${escapeHtml(g.label)}${g.email ? ` (${escapeHtml(g.email)})` : ''}</option>`).join('') +
      `<option value="self">🔒 该组员独立自登其他邮箱（不同步软件邮箱）</option>`;
    const curGid = String(acc.cloud.googleAccountId || '');
    gcSel.value = Array.from(gcSel.options).some((o) => o.value === curGid) ? curGid : '';
  }

  mcProfileSelect.innerHTML = state.cloudProfiles
    .map((p) => `<option value="${p.id}">${escapeHtml(p.name)}（${escapeHtml(getGroupName(p.groupId))}）</option>`)
    .join('');

  mcModeSelect.value = acc.cloud.mode || 'auto';
  if (acc.cloud.profileId) mcProfileSelect.value = acc.cloud.profileId;
  mcSheetUrl.value = acc.cloud.sheetUrl || '';
  mcDriveUrl.value = acc.cloud.driveFolderUrl || '';
  mcAppsScriptUrl.value = acc.cloud.appsScriptUrl || '';
  updateMemberCloudModalPreview();
  memberCloudModal.classList.remove('hidden');
}

mcModeSelect.addEventListener('change', updateMemberCloudModalPreview);
mcProfileSelect.addEventListener('change', updateMemberCloudModalPreview);
mcSheetUrl.addEventListener('input', updateMemberCloudModalPreview);
mcDriveUrl.addEventListener('input', updateMemberCloudModalPreview);
mcAppsScriptUrl.addEventListener('input', updateMemberCloudModalPreview);

mcCancelBtn.addEventListener('click', () => {
  memberCloudModal.classList.add('hidden');
  editingCloudAccount = null;
});

async function saveEditingMemberCloud() {
  if (!editingCloudAccount) return;
  editingCloudAccount.cloud = {
    ...(editingCloudAccount.cloud || {}),
    mode: mcModeSelect.value,
    profileId: mcProfileSelect.value,
    googleAccountId: document.getElementById('mcGoogleAccountSelect')?.value || '',
    sheetUrl: mcSheetUrl.value.trim(),
    driveFolderUrl: mcDriveUrl.value.trim(),
    appsScriptUrl: mcAppsScriptUrl.value.trim()
  };
  await persist();
  patchEntityRowDOM(editingCloudAccount, false);
  // 保存后若选择了软件主邮箱或指定邮箱，立即静默把该邮箱 Google 登录态同步进组员 Muse 会话！
  await syncMemberGoogleAccount(editingCloudAccount, true);
  if (activeAccount && activeAccount.id === editingCloudAccount.id) {
    const effGc = getEffectiveGoogleAccountForMember(activeAccount);
    modalCloudBtn.textContent = `☁️ 云端/表格 · ${effGc.mode === 'primary' ? '主邮箱' : (effGc.email ? effGc.email.split('@')[0] : effGc.label)}`;
  }
}

document.getElementById('mcGoogleAccountSelect')?.addEventListener('change', updateMemberCloudModalPreview);
document.getElementById('mcManageEmailsBtn')?.addEventListener('click', () => {
  memberCloudModal.classList.add('hidden');
  openGlobalCloudModal();
});
document.getElementById('mcSyncGoogleNowBtn')?.addEventListener('click', async () => {
  if (!editingCloudAccount) return;
  await saveEditingMemberCloud();
  await syncMemberGoogleAccount(editingCloudAccount, false);
});
document.getElementById('mcOpenDriveWithEmailBtn')?.addEventListener('click', async () => {
  if (!editingCloudAccount) return;
  await saveEditingMemberCloud();
  const eff = getEffectiveCloudForAccount(editingCloudAccount);
  const effGc = getEffectiveGoogleAccountForMember(editingCloudAccount);
  window.deskAPI?.openInViewer?.({
    url: eff.driveFolderUrl || 'https://drive.google.com/drive/my-drive',
    partition: effGc.partition,
    title: `📂 ${editingCloudAccount.name} · Google Drive (${effGc.email || effGc.label})`
  });
});
document.getElementById('mcOpenSheetWithEmailBtn')?.addEventListener('click', async () => {
  if (!editingCloudAccount) return;
  await saveEditingMemberCloud();
  const eff = getEffectiveCloudForAccount(editingCloudAccount);
  const effGc = getEffectiveGoogleAccountForMember(editingCloudAccount);
  window.deskAPI?.openInViewer?.({
    url: eff.sheetUrl || 'https://docs.google.com/spreadsheets/',
    partition: effGc.partition,
    title: `📊 ${editingCloudAccount.name} · Google Sheets (${effGc.email || effGc.label})`
  });
});

mcSaveBtn.addEventListener('click', async () => {
  await saveEditingMemberCloud();
  memberCloudModal.classList.add('hidden');
  showToast(`已保存「${editingCloudAccount.name}」的云端配置`);
  editingCloudAccount = null;
});

mcSendToMuseBtn.addEventListener('click', async () => {
  await saveEditingMemberCloud();
  const acc = editingCloudAccount;
  const res = await sendCloudContextToAccountMuse(acc, false);
  if (res.ok) {
    memberCloudModal.classList.add('hidden');
    editingCloudAccount = null;
  }
});

mcPushRowBtn.addEventListener('click', async () => {
  await saveEditingMemberCloud();
  await pushSingleAccountToSheet(editingCloudAccount, false);
});

/* ================= 放大弹窗 & Cookie 免登录 ================= */
const DETAIL_GROUP_PALETTE = [
  { fg: '#7dd3fc', bg: 'rgba(56, 189, 248, 0.16)', dot: '#38bdf8' },
  { fg: '#86efac', bg: 'rgba(74, 222, 128, 0.16)', dot: '#4ade80' },
  { fg: '#c4b5fd', bg: 'rgba(167, 139, 250, 0.18)', dot: '#a78bfa' },
  { fg: '#fda4af', bg: 'rgba(251, 113, 133, 0.16)', dot: '#fb7185' },
  { fg: '#fcd34d', bg: 'rgba(251, 191, 36, 0.16)', dot: '#fbbf24' },
  { fg: '#5eead4', bg: 'rgba(45, 212, 191, 0.16)', dot: '#2dd4bf' },
  { fg: '#f9a8d4', bg: 'rgba(244, 114, 182, 0.16)', dot: '#f472b6' },
  { fg: '#93c5fd', bg: 'rgba(96, 165, 250, 0.18)', dot: '#60a5fa' }
];

function getGroupColorStyle(groupId) {
  if (groupId === '__leader__') {
    return { fg: '#fde68a', bg: 'rgba(251, 191, 36, 0.2)', dot: '#fbbf24' };
  }
  const s = String(groupId || 'all');
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return DETAIL_GROUP_PALETTE[h % DETAIL_GROUP_PALETTE.length];
}

function isLeaderAccountObj(acc) {
  return Boolean(acc && state?.leader && acc.id === state.leader.id);
}

function findDetailEntityById(id) {
  if (!id) return null;
  if (state?.leader && state.leader.id === id) return state.leader;
  return (state?.accounts || []).find((a) => a.id === id) || null;
}

function returnWebviewToBackground(entityObj) {
  if (!entityObj) return;
  const entry = webviewMap.get(entityObj.id);
  if (!entry || !entry.el || entry.el.parentNode !== webviewHostEl) return;
  if (isLeaderAccountObj(entityObj) && currentView === 'leader' && typeof leaderWebviewHost !== 'undefined' && leaderWebviewHost) {
    leaderWebviewHost.innerHTML = '';
    leaderWebviewHost.appendChild(entry.el);
  } else {
    webviewPoolEl.appendChild(entry.el);
  }
}

function promoteDetailTab(accountId, { pin = false, silent = true } = {}) {
  if (!accountId) return;
  if (!openDetailTabIds.includes(accountId)) {
    openDetailTabIds.push(accountId);
  }
  if (previewDetailTabId === accountId) {
    previewDetailTabId = '';
  }
  if (pin) {
    pinnedDetailTabIds.add(accountId);
  }
  enforceDetailTabCap();
  if (detailModalEl && !detailModalEl.classList.contains('hidden')) {
    renderDetailWorkspaceChrome();
  }
  if (!silent) {
    const ent = findDetailEntityById(accountId);
    showToast(`📌 已将「${ent?.name || accountId}」保留为常驻标签`, 2000);
  }
}

function enforceDetailTabCap() {
  const unpinned = openDetailTabIds.filter(
    (id) => !pinnedDetailTabIds.has(id) && id !== previewDetailTabId && (!activeAccount || id !== activeAccount.id)
  );
  const totalUnpinned = openDetailTabIds.filter((id) => !pinnedDetailTabIds.has(id) && id !== previewDetailTabId).length;
  let excess = totalUnpinned - DETAIL_MAX_UNPINNED_TABS;
  while (excess > 0 && unpinned.length > 0) {
    const dropId = unpinned.shift();
    const di = openDetailTabIds.indexOf(dropId);
    if (di >= 0) openDetailTabIds.splice(di, 1);
    excess -= 1;
  }
}

async function popoutMemberWindow(account) {
  if (!account || !window.deskAPI?.museOpenMemberWindow) return;
  const isLeaderEnt = isLeaderAccountObj(account);
  if (!isLeaderEnt && account.hasUnread) await clearUnreadBorder(account);
  if (!isLeaderEnt) await syncMemberGoogleAccount(account, true).catch(() => {});
  const partition = getPartitionForAccount(account.id);
  const effCloud = isLeaderEnt ? (getDefaultCloudProfile() || {}) : getEffectiveCloudForAccount(account);
  const effGc = isLeaderEnt
    ? { partition: getPrimaryGoogleAccount()?.partition || partition }
    : getEffectiveGoogleAccountForMember(account);
  const res = await window.deskAPI.museOpenMemberWindow({
    id: account.id,
    name: isLeaderEnt ? `👑 ${account.name}` : account.name,
    groupName: isLeaderEnt ? '总指挥组长' : getGroupName(account.groupId),
    url: account.url || 'https://muse.ai',
    partition,
    driveUrl: effCloud.driveFolderUrl || '',
    sheetUrl: effCloud.sheetUrl || '',
    googlePartition: effGc.partition || partition
  });
  if (res && res.ok) {
    poppedOutMemberIds.add(account.id);
    if (!isLeaderEnt) patchEntityRowDOM(account, false);
    if (detailModalEl && !detailModalEl.classList.contains('hidden')) renderDetailWorkspaceChrome();
    if (!res.reused) {
      showToast(`🪟 已为「${account.name}」弹出独立多开窗口（共用已登录会话，支持顶置与多窗并排）`, 3200);
    }
  } else {
    showToast(`⚠️ 弹出独立窗口失败：${res?.error || '未知错误'}`, 3500);
  }
}

function renderDetailTabBar() {
  const tabListEl = document.getElementById('detailTabList');
  const closeOthersBtn = document.getElementById('detailCloseOtherTabsBtn');
  const clearAllBtn = document.getElementById('detailClearAllTabsBtn');
  if (!tabListEl) return;

  openDetailTabIds = openDetailTabIds.filter((id) => Boolean(findDetailEntityById(id)));
  if (previewDetailTabId && !openDetailTabIds.includes(previewDetailTabId)) previewDetailTabId = '';
  if (closeOthersBtn) closeOthersBtn.classList.toggle('hidden', openDetailTabIds.length < 2);
  if (clearAllBtn) clearAllBtn.classList.toggle('hidden', openDetailTabIds.length === 0);

  tabListEl.innerHTML = '';
  openDetailTabIds.forEach((id, idx) => {
    const ent = findDetailEntityById(id);
    if (!ent) return;
    const isLeaderEnt = isLeaderAccountObj(ent);
    const isAct = Boolean(activeAccount && activeAccount.id === ent.id);
    const isAwake = webviewMap.has(ent.id);
    const isPreview = previewDetailTabId === ent.id && !pinnedDetailTabIds.has(ent.id);
    const isPinned = pinnedDetailTabIds.has(ent.id);
    const grpName = isLeaderEnt ? '组长' : getGroupName(ent.groupId);
    const grpCol = getGroupColorStyle(isLeaderEnt ? '__leader__' : ent.groupId);

    const tab = document.createElement('div');
    tab.className = `detail-tab${isAct ? ' active' : ''}${ent.hasUnread ? ' has-unread' : ''}${isPreview ? ' is-preview' : ''}${isPinned ? ' is-pinned' : ''}`;
    const shortcutHint = idx < 9 ? ` · Alt/Option+${idx + 1}` : '';
    tab.title = `${ent.name}（${grpName}）${isPreview ? ' [临时预览标签 · 双击固定]' : (isPinned ? ' [已固定]' : '')} · 中键关闭${shortcutHint}`;

    const dot = document.createElement('span');
    dot.className = `detail-tab-dot${ent.hasUnread ? ' unread' : (isAwake ? ' online' : '')}`;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'detail-tab-name';
    nameSpan.textContent = isLeaderEnt ? `👑 ${ent.name}` : ent.name;

    const grpTag = document.createElement('span');
    grpTag.className = 'detail-tab-group-tag';
    grpTag.textContent = grpName;
    grpTag.style.color = grpCol.fg;
    grpTag.style.background = grpCol.bg;

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = `detail-tab-pin${isPinned ? ' pinned' : ''}`;
    pinBtn.textContent = '📌';
    pinBtn.title = isPinned ? '取消固定此标签' : '固定此标签（不会被临时预览替换或自动顶掉）';
    pinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (pinnedDetailTabIds.has(ent.id)) {
        pinnedDetailTabIds.delete(ent.id);
      } else {
        pinnedDetailTabIds.add(ent.id);
        if (previewDetailTabId === ent.id) previewDetailTabId = '';
      }
      renderDetailWorkspaceChrome();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'detail-tab-close';
    closeBtn.textContent = '✕';
    closeBtn.title = '关闭此标签（后台会话保持唤醒）';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeDetailTab(ent.id);
    });

    tab.appendChild(dot);
    tab.appendChild(nameSpan);
    tab.appendChild(grpTag);
    tab.appendChild(pinBtn);
    tab.appendChild(closeBtn);

    tab.addEventListener('click', () => {
      if (!isAct) openAccountDetail(ent, { keepTabType: true });
    });
    tab.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      promoteDetailTab(ent.id, { pin: true, silent: false });
    });
    tab.addEventListener('auxclick', (e) => {
      if (e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
        closeDetailTab(ent.id);
      }
    });
    tabListEl.appendChild(tab);
  });
}

function renderDetailSidebar() {
  const listEl = document.getElementById('detailSidebarList');
  const sidebarEl = document.getElementById('detailSidebar');
  const toggleBtn = document.getElementById('detailToggleSidebarBtn');
  const leaderSlotEl = document.getElementById('detailSidebarLeaderSlot');
  const groupBarEl = document.getElementById('detailSidebarGroupBar');

  if (sidebarEl) sidebarEl.classList.toggle('collapsed', detailSidebarCollapsed);
  if (toggleBtn) toggleBtn.textContent = detailSidebarCollapsed ? '▶ 组员栏' : '◀ 组员栏';
  if (!listEl || detailSidebarCollapsed) return;

  // 1) 顶部固定入口：👑 组长 Muse
  if (leaderSlotEl && state?.leader) {
    const ld = state.leader;
    const ldAct = Boolean(activeAccount && activeAccount.id === ld.id);
    const ldAwake = webviewMap.has(ld.id);
    const ldPopped = poppedOutMemberIds.has(ld.id);
    leaderSlotEl.innerHTML = '';
    const card = document.createElement('div');
    card.className = `detail-leader-card${ldAct ? ' active' : ''}`;
    card.title = '单击临时预览组长 Muse · 双击固定在顶部多标签';
    const left = document.createElement('div');
    left.className = 'detail-member-name-row';
    left.innerHTML = `<span class="detail-tab-dot${ldAwake ? ' online' : ''}"></span><span>👑 ${escapeHtml(ld.name || '组长 Muse')}</span>`;
    const popB = document.createElement('button');
    popB.type = 'button';
    popB.className = `detail-member-pop-btn${ldPopped ? ' is-popped' : ''}`;
    popB.textContent = '🪟';
    popB.title = ldPopped ? '切到组长独立窗口' : '将组长 Muse 弹出独立窗口';
    popB.addEventListener('click', (e) => {
      e.stopPropagation();
      popoutMemberWindow(ld);
    });
    card.appendChild(left);
    card.appendChild(popB);
    card.addEventListener('click', () => openAccountDetail(ld, { permanent: false }));
    card.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      openAccountDetail(ld, { permanent: true, pin: true });
    });
    leaderSlotEl.appendChild(card);
  }

  // 2) 用途分组胶囊栏（同步主界面全部分组 + 显示各组未读小红点）
  if (groupBarEl) {
    const groups = Array.isArray(state?.groups) && state.groups.length > 0
      ? state.groups
      : [{ id: 'all', name: '全部组员' }];
    if (!groups.some((g) => g.id === detailSidebarGroupId)) detailSidebarGroupId = 'all';

    groupBarEl.innerHTML = '';
    groups.forEach((g) => {
      const membersInG = g.id === 'all'
        ? (state.accounts || [])
        : (state.accounts || []).filter((a) => a.groupId === g.id);
      const unreadCnt = membersInG.filter((a) => a.hasUnread).length;
      const gCol = getGroupColorStyle(g.id);

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `detail-group-chip${detailSidebarGroupId === g.id ? ' active' : ''}`;
      const labelTxt = g.id === 'all' ? '全部组' : g.name;
      chip.innerHTML =
        (g.id !== 'all' ? `<span class="detail-group-chip-dot" style="background:${gCol.dot};"></span>` : '') +
        `<span>${escapeHtml(labelTxt)}</span>` +
        (unreadCnt > 0 ? `<span class="detail-group-chip-unread">${unreadCnt}</span>` : '');
      chip.addEventListener('click', () => {
        detailSidebarGroupId = g.id;
        renderDetailSidebar();
      });
      groupBarEl.appendChild(chip);
    });
  }

  // 3) 组员列表（按分组 + 状态 + 搜索关键词过滤）
  const q = (document.getElementById('detailSidebarSearch')?.value || '').trim().toLowerCase();
  const filtered = (state.accounts || [])
    .filter((a) => {
      if (detailSidebarGroupId !== 'all' && a.groupId !== detailSidebarGroupId) return false;
      if (detailSidebarFilter === 'unread' && !a.hasUnread) return false;
      if (detailSidebarFilter === 'awake' && !webviewMap.has(a.id)) return false;
      if (q) {
        const hay = `${a.name || ''} ${getGroupName(a.groupId)} ${a.latestMessage || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (Boolean(b.hasUnread) !== Boolean(a.hasUnread)) return Number(Boolean(b.hasUnread)) - Number(Boolean(a.hasUnread));
      if (Boolean(b.pinned) !== Boolean(a.pinned)) return Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      return Number(b.lastUpdatedTs || 0) - Number(a.lastUpdatedTs || 0);
    });

  if (filtered.length === 0) {
    listEl.innerHTML = '<div class="muted" style="font-size:11.5px;padding:16px 8px;text-align:center;">该分组/筛选下暂无组员</div>';
    return;
  }

  listEl.innerHTML = '';
  filtered.forEach((acc) => {
    const isAct = Boolean(activeAccount && activeAccount.id === acc.id);
    const inTabs = openDetailTabIds.includes(acc.id);
    const isPinnedTab = pinnedDetailTabIds.has(acc.id);
    const isAwake = webviewMap.has(acc.id);
    const isPopped = poppedOutMemberIds.has(acc.id);
    const grpName = getGroupName(acc.groupId);
    const grpCol = getGroupColorStyle(acc.groupId);

    const item = document.createElement('div');
    item.className = `detail-member-item${isAct ? ' active' : ''}${inTabs && !isAct ? ' in-tabs' : ''}${acc.hasUnread ? ' has-unread' : ''}`;
    item.title = `单击临时预览「${acc.name}」· 双击固定为顶部常驻多标签`;

    const meta = document.createElement('div');
    meta.className = 'detail-member-meta';
    meta.innerHTML = `
      <div class="detail-member-name-row">
        <span class="detail-tab-dot${acc.hasUnread ? ' unread' : (isAwake ? ' online' : '')}"></span>
        <span class="detail-member-name">${escapeHtml(acc.name)}</span>
      </div>
      <div class="detail-member-sub">
        <span class="detail-member-group-badge" style="color:${grpCol.fg};background:${grpCol.bg};">${escapeHtml(grpName)}</span>
        <span>${isPinnedTab ? '📌常驻' : (inTabs ? (previewDetailTabId === acc.id ? '预览中' : '已开标签') : '')}${isPopped ? ' · 独立窗' : ''}</span>
      </div>
    `;

    const popBtn = document.createElement('button');
    popBtn.type = 'button';
    popBtn.className = `detail-member-pop-btn${isPopped ? ' is-popped' : ''}`;
    popBtn.textContent = '🪟';
    popBtn.title = isPopped ? '切换到已弹出的独立窗口' : '弹出为独立窗口';
    popBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      popoutMemberWindow(acc);
    });

    item.appendChild(meta);
    item.appendChild(popBtn);
    item.addEventListener('click', () => openAccountDetail(acc, { permanent: false }));
    item.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      openAccountDetail(acc, { permanent: true, pin: true });
    });
    listEl.appendChild(item);
  });
}

function renderDetailWorkspaceChrome() {
  renderDetailTabBar();
  renderDetailSidebar();
  const popBtn = document.getElementById('modalPopoutBtn');
  if (popBtn && activeAccount) {
    const isPopped = poppedOutMemberIds.has(activeAccount.id);
    popBtn.textContent = isPopped ? '🪟 切到独立窗' : '🪟 弹出独立窗';
  }
}

async function openAccountDetail(account, opts = {}) {
  if (!account) return;
  const isLeaderEnt = isLeaderAccountObj(account);
  const { permanent = false, pin = false, keepTabType = false } = opts || {};

  if (activeAccount && activeAccount.id !== account.id) {
    returnWebviewToBackground(activeAccount);
    if (!isLeaderAccountObj(activeAccount)) patchEntityRowDOM(activeAccount, false);
  }

  activeAccount = account;

  // 多标签插入/复用逻辑（单击复用临时预览标签，双击或发消息固定为常驻多标签，超 5 个未固定自动顶掉最早的）
  if (!openDetailTabIds.includes(account.id)) {
    if (!permanent && previewDetailTabId && openDetailTabIds.includes(previewDetailTabId) && !pinnedDetailTabIds.has(previewDetailTabId)) {
      const pIdx = openDetailTabIds.indexOf(previewDetailTabId);
      openDetailTabIds[pIdx] = account.id;
      previewDetailTabId = account.id;
    } else {
      openDetailTabIds.push(account.id);
      if (!permanent) {
        previewDetailTabId = account.id;
      } else if (pin) {
        pinnedDetailTabIds.add(account.id);
      }
    }
  } else if (!keepTabType && permanent) {
    if (previewDetailTabId === account.id) previewDetailTabId = '';
    if (pin) pinnedDetailTabIds.add(account.id);
  }
  enforceDetailTabCap();

  if (!isLeaderEnt && account.hasUnread) await clearUnreadBorder(account);

  const partition = getPartitionForAccount(account.id);
  modalTitleEl.textContent = isLeaderEnt ? `👑 ${account.name}` : account.name;
  modalTitleEl.title = `独立会话分区: ${partition}`;
  if (modalPartitionEl) {
    modalPartitionEl.textContent = `独立会话: ${partition}`;
    modalPartitionEl.classList.add('hidden');
  }
  const grpBadgeEl = document.getElementById('modalGroupBadge');
  if (grpBadgeEl) {
    const gName = isLeaderEnt ? '总指挥组长' : getGroupName(account.groupId);
    const gCol = getGroupColorStyle(isLeaderEnt ? '__leader__' : account.groupId);
    grpBadgeEl.textContent = gName;
    grpBadgeEl.style.color = gCol.fg;
    grpBadgeEl.style.background = gCol.bg;
    grpBadgeEl.classList.remove('hidden');
  }
  captureStatusBadgeEl.textContent =
    account.status === 'online' ? `已同步 (${account.latestTime || '--:--'})` : '正在唤醒连接...';
  quickReplyInputEl.value = '';

  if (modalCloudBtn) {
    if (isLeaderEnt) {
      modalCloudBtn.textContent = '☁️ 云端与表格库';
    } else {
      const effGc = getEffectiveGoogleAccountForMember(account);
      modalCloudBtn.textContent = `☁️ 云端/表格 · ${effGc.mode === 'primary' ? '主邮箱' : (effGc.email ? effGc.email.split('@')[0] : effGc.label)}`;
    }
  }
  if (!isLeaderEnt) syncMemberGoogleAccount(account, true).catch(() => {});

  const entry = wakeSession(account.id, account.url, isLeaderEnt);
  entry.lastUsed = Date.now();
  Array.from(webviewHostEl.children).forEach((child) => {
    if (child !== entry.el) webviewPoolEl.appendChild(child);
  });
  if (entry.el.parentNode !== webviewHostEl) {
    webviewHostEl.appendChild(entry.el);
  }
  detailModalEl.classList.remove('hidden');
  renderDetailWorkspaceChrome();

  if (entry.ready) {
    if (isLeaderEnt) captureLatestForLeader(true);
    else captureLatestForAccount(account, true);
  }
}

function closeDetailTab(accountId) {
  const idx = openDetailTabIds.indexOf(accountId);
  if (idx >= 0) openDetailTabIds.splice(idx, 1);
  if (previewDetailTabId === accountId) previewDetailTabId = '';
  pinnedDetailTabIds.delete(accountId);

  const isClosingActive = Boolean(activeAccount && activeAccount.id === accountId);
  if (isClosingActive) {
    const closedEnt = activeAccount;
    returnWebviewToBackground(closedEnt);
    activeAccount = null;
    if (closedEnt && !isLeaderAccountObj(closedEnt)) patchEntityRowDOM(closedEnt, false);

    const nextId = openDetailTabIds[Math.min(idx, openDetailTabIds.length - 1)] || openDetailTabIds[0];
    const nextEnt = nextId ? findDetailEntityById(nextId) : null;
    if (nextEnt) {
      openAccountDetail(nextEnt, { keepTabType: true });
      return;
    }
    detailModalEl.classList.add('hidden');
    return;
  }
  renderDetailWorkspaceChrome();
}

function clearAllDetailTabs() {
  if (activeAccount) {
    returnWebviewToBackground(activeAccount);
    if (!isLeaderAccountObj(activeAccount)) patchEntityRowDOM(activeAccount, false);
  }
  activeAccount = null;
  openDetailTabIds = [];
  previewDetailTabId = '';
  pinnedDetailTabIds.clear();
  detailModalEl.classList.add('hidden');
  showToast('已清空全部多标签（后台会话保持唤醒）', 2200);
}

function closeAccountDetail() {
  if (activeAccount) {
    returnWebviewToBackground(activeAccount);
    const prev = activeAccount;
    activeAccount = null;
    if (!isLeaderAccountObj(prev)) patchEntityRowDOM(prev, false);
  }
  detailModalEl.classList.add('hidden');
}

function openCookieImportModal(title, partitionName, webviewEl) {
  cookieTargetPartition = partitionName;
  cookieTargetWebview = webviewEl;
  cookieModalTitle.textContent = `🍪 为「${title}」粘贴 Cookie JSON 免登录`;
  const hintEl = cookieModal.querySelector('.hint-text');
  if (hintEl) {
    if (partitionName && partitionName.startsWith('persist:flow')) {
      hintEl.innerHTML =
        '在 Chrome 登录 Google 账号并打开 <code>labs.google/fx/tools/flow</code> 进入创作界面后，用 Cookie-Editor 点击 <b>Export → JSON</b> 粘贴到下方即可免登录（也可导入后点击页面里的「使用 Google Flow 创建」按钮自动静默登录）。';
    } else if (partitionName && partitionName.startsWith('persist:chatgpt')) {
      hintEl.innerHTML =
        '在 Chrome 打开已登录的 <code>chatgpt.com</code>，用 Cookie-Editor 扩展点击 <b>Export → JSON</b>，粘贴到下方即可免登录且永久保存。';
    } else {
      hintEl.innerHTML =
        '在 Chrome 打开已登录的 <code>muse.ai</code>，用 Cookie-Editor 扩展点击 <b>Export → JSON</b>，粘贴到下方即可直接写入该账号独立会话，免重新登录且永久保存。';
    }
  }
  cookieJsonInput.value = '';
  cookieModal.classList.remove('hidden');
  setTimeout(() => cookieJsonInput.focus(), 30);
}

cookieCancelBtn.addEventListener('click', () => cookieModal.classList.add('hidden'));
cookieConfirmBtn.addEventListener('click', async () => {
  const raw = cookieJsonInput.value.trim();
  if (!raw) {
    showToast('请先粘贴 Cookie JSON 内容');
    return;
  }
  const res = await window.deskAPI.importCookiesJson({
    partitionName: cookieTargetPartition,
    cookiesJson: raw
  });
  showToast(res.message || '导入处理完成', 4000);
  if (res.ok) {
    cookieModal.classList.add('hidden');
    // 若导入的是共享号池分区的 Cookie，自动将该槽位状态恢复为可用并刷新算力池视图
    if (cookieTargetPartition) {
      let poolUpdated = false;
      (state?.chatgptBridge?.pool || []).forEach((p) => {
        if (getPoolPartition(p.id) === cookieTargetPartition) {
          p.status = 'available';
          p.cooldownUntil = 0;
          poolUpdated = true;
        }
      });
      (state?.flowBridge?.pool || []).forEach((p) => {
        if (getFlowPoolPartition(p.id) === cookieTargetPartition) {
          p.status = 'available';
          p.cooldownUntil = 0;
          poolUpdated = true;
        }
      });
      if (poolUpdated) {
        await persist();
        if (typeof renderBridgePoolList === 'function') renderBridgePoolList();
        if (typeof renderFlowPoolList === 'function') renderFlowPoolList();
        if (typeof window.renderVeloComputePoolView === 'function') window.renderVeloComputePoolView();
      }
    }
    if (cookieTargetWebview) {
      if (cookieTargetPartition && cookieTargetPartition.startsWith('persist:flow')) {
        const flowUrl = (state?.flowBridge?.flowUrl && !state.flowBridge.flowUrl.includes('labs.google/fx/tools/flow') ? state.flowBridge.flowUrl : 'https://flow.google.com/').trim();
        try {
          cookieTargetWebview.loadURL(flowUrl);
        } catch (_) {
          cookieTargetWebview.reload();
        }
      } else if (cookieTargetPartition && cookieTargetPartition.startsWith('persist:chatgpt')) {
        setTimeout(() => {
          try {
            cookieTargetWebview.loadURL('https://chatgpt.com/');
          } catch (_) {
            cookieTargetWebview.reload();
          }
        }, 250);
      } else {
        cookieTargetWebview.reload();
      }
    }
  }
});

/* ================= 批量导入 Chrome 名单 ================= */
batchImportChromeBtn.addEventListener('click', async () => {
  const res = await window.deskAPI.listChromeProfiles();
  batchChromeList.innerHTML = '';
  const profiles = res.profiles || [];
  if (profiles.length === 0) {
    batchChromeList.innerHTML = `<div class="muted">未在默认路径检测到 Chrome 用户配置。</div>`;
  } else {
    profiles.forEach((p) => {
      const label = document.createElement('label');
      label.className = 'batch-row';
      label.innerHTML = `
        <input type="checkbox" value="${escapeHtml(p.dirName)}" data-name="${escapeHtml(p.shortName)}" />
        <span>${escapeHtml(p.displayName)}</span>
      `;
      batchChromeList.appendChild(label);
    });
  }
  batchChromeModal.classList.remove('hidden');
});

batchChromeCancelBtn.addEventListener('click', () => batchChromeModal.classList.add('hidden'));
batchChromeConfirmBtn.addEventListener('click', async () => {
  const checked = Array.from(batchChromeList.querySelectorAll('input[type="checkbox"]:checked'));
  if (checked.length === 0) {
    showToast('请先勾选至少一个 Chrome 用户');
    return;
  }
  const groupId = batchImportGroupSelect.value || state.groups.find((g) => g.id !== 'all')?.id || 'ops-a';
  const baseTs = Date.now();
  checked.forEach((cb, i) => {
    state.accounts.push({
      id: `member-${baseTs}-${i}`,
      name: cb.dataset.name || cb.value,
      groupId,
      url: 'https://muse.ai',
      latestMessage: '等待加载当天最新消息...',
      recentMessages: [],
      latestTime: '--:--',
      latestDate: '',
      lastUpdatedTs: baseTs + i,
      pinned: false,
      hasUnread: false,
      status: 'sleeping',
      cloud: { mode: 'auto', profileId: '', sheetUrl: '', driveFolderUrl: '', appsScriptUrl: '', lastSyncTime: '' }
    });
  });
  await persist();
  batchChromeModal.classList.add('hidden');
  fullRender();
  showToast(`已导入 ${checked.length} 名组员（最新导入自动排在最前）`);
});

/* ================= 右键菜单与重命名 ================= */
function hideContextMenu() {
  contextMenuEl.classList.add('hidden');
  presetPopover.classList.add('hidden');
}

function showContextMenu(x, y, target) {
  contextTarget = target;
  const isAccount = target.type === 'account';
  const isLeader = target.type === 'leader';
  const canPin = isAccount || isLeader;

  ctxPinBtnEl.style.display = canPin ? 'block' : 'none';
  if (isLeader) {
    ctxPinBtnEl.textContent = state.leader.pinned ? '取消组长置顶' : '📌 固定组长置顶';
  } else if (isAccount) {
    const acc = state.accounts.find((a) => a.id === target.id);
    ctxPinBtnEl.textContent = acc?.pinned ? '取消固定置顶' : '📌 固定置顶';
  }

  ctxRenameBtnEl.style.display = isLeader ? 'none' : 'block';
  ctxWakeSleepBtnEl.style.display = canPin ? 'block' : 'none';
  if (ctxPopoutBtnEl) ctxPopoutBtnEl.style.display = isAccount ? 'block' : 'none';
  ctxCloudBtnEl.style.display = isAccount ? 'block' : 'none';
  ctxDeleteBtnEl.style.display = isLeader ? 'none' : 'block';

  if (canPin) {
    ctxWakeSleepBtnEl.textContent = webviewMap.has(target.id) ? '💤 休眠' : '⚡ 唤醒';
  }
  contextMenuEl.style.left = `${x}px`;
  contextMenuEl.style.top = `${y}px`;
  contextMenuEl.classList.remove('hidden');
}

document.addEventListener('click', () => hideContextMenu());

function openRenameDialog(target) {
  contextTarget = target;
  if (target.type === 'group') {
    const g = state.groups.find((x) => x.id === target.id);
    if (!g) return;
    renameDialogTitleEl.textContent = '重命名分组';
    renameDialogInputEl.value = g.name;
  } else if (target.type === 'account') {
    const a = state.accounts.find((x) => x.id === target.id);
    if (!a) return;
    renameDialogTitleEl.textContent = '重命名组员';
    renameDialogInputEl.value = a.name;
  }
  renameModalEl.classList.remove('hidden');
  setTimeout(() => {
    renameDialogInputEl.focus();
    renameDialogInputEl.select();
  }, 20);
}

ctxPinBtnEl.addEventListener('click', (e) => {
  e.stopPropagation();
  const t = contextTarget;
  hideContextMenu();
  if (t) togglePinItem(t);
});

ctxRenameBtnEl.addEventListener('click', (e) => {
  e.stopPropagation();
  const t = contextTarget;
  hideContextMenu();
  if (t) openRenameDialog(t);
});

ctxWakeSleepBtnEl.addEventListener('click', (e) => {
  e.stopPropagation();
  const t = contextTarget;
  hideContextMenu();
  if (!t) return;
  if (t.type === 'leader') {
    if (webviewMap.has(state.leader.id)) sleepSessionById(state.leader.id);
    else mountLeaderWebview();
  } else if (t.type === 'account') {
    const acc = state.accounts.find((a) => a.id === t.id);
    if (!acc) return;
    if (webviewMap.has(acc.id)) sleepSessionById(acc.id);
    else wakeSession(acc.id, acc.url, false);
  }
});

ctxPopoutBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  const t = contextTarget;
  hideContextMenu();
  if (t && t.type === 'account') {
    const acc = state.accounts.find((a) => a.id === t.id);
    if (acc) popoutMemberWindow(acc);
  }
});

ctxCloudBtnEl.addEventListener('click', (e) => {
  e.stopPropagation();
  const t = contextTarget;
  hideContextMenu();
  if (t && t.type === 'account') {
    const acc = state.accounts.find((a) => a.id === t.id);
    if (acc) openMemberCloudModal(acc);
  }
});

ctxDeleteBtnEl.addEventListener('click', async (e) => {
  e.stopPropagation();
  const target = contextTarget;
  hideContextMenu();
  if (!target) return;

  if (target.type === 'group') {
    const g = state.groups.find((x) => x.id === target.id);
    if (!g || g.id === 'all') return;
    state.groups = state.groups.filter((x) => x.id !== target.id);
    const fallback = state.groups.find((x) => x.id !== 'all')?.id || 'all';
    state.accounts.forEach((a) => {
      if (a.groupId === target.id) a.groupId = fallback;
    });
    if (activeGroupId === target.id) activeGroupId = 'all';
    await persist();
    fullRender();
    showToast(`已删除分组「${g.name}」`);
  } else if (target.type === 'account') {
    const acc = state.accounts.find((a) => a.id === target.id);
    if (!acc) return;
    sleepSessionById(acc.id, true);
    state.accounts = state.accounts.filter((a) => a.id !== target.id);
    await persist();
    fullRender();
    showToast(`已移除组员「${acc.name}」`);
  }
});

renameCancelBtnEl.addEventListener('click', () => {
  renameModalEl.classList.add('hidden');
  contextTarget = null;
});

async function confirmRename() {
  if (!contextTarget) return;
  const trimmed = renameDialogInputEl.value.trim();
  if (!trimmed) return;
  if (contextTarget.type === 'group') {
    const g = state.groups.find((x) => x.id === contextTarget.id);
    if (g) g.name = trimmed;
  } else {
    const a = state.accounts.find((x) => x.id === contextTarget.id);
    if (a) {
      a.name = trimmed;
      if (activeAccount && activeAccount.id === a.id) { modalTitleEl.textContent = a.name; renderDetailWorkspaceChrome(); }
    }
  }
  await persist();
  renameModalEl.classList.add('hidden');
  contextTarget = null;
  fullRender();
  showToast(`已重命名为「${trimmed}」`);
}

renameConfirmBtnEl.addEventListener('click', confirmRename);
renameDialogInputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') confirmRename();
  if (e.key === 'Escape') renameModalEl.classList.add('hidden');
});

/* ================= 各类按钮事件 ================= */
maxActiveUnlimitedChk?.addEventListener('change', async () => {
  if (maxActiveUnlimitedChk.checked) {
    state.settings.maxActiveSessions = 0;
    syncMaxActiveUI();
    await persist();
    updateSummaryCounters();
    showToast('♾️ 同时唤醒上限已设为「无上限」（所有组员均可同时保持在线，不自动休眠）', 3600);
  } else {
    state.settings.maxActiveSessions = 20;
    syncMaxActiveUI();
    await persist();
    updateSummaryCounters();
    showToast('同时唤醒上限已恢复为 20 个会话（可手动修改数字，填 0 或勾选即无上限）', 3200);
  }
});

maxActiveInput.addEventListener('change', async () => {
  const parsed = parseInt(maxActiveInput.value, 10);
  if (parsed === 0) {
    state.settings.maxActiveSessions = 0;
    syncMaxActiveUI();
    await persist();
    updateSummaryCounters();
    showToast('♾️ 同时唤醒上限已设为「无上限」', 3200);
    return;
  }
  const val = Math.max(1, Math.min(999, Number.isFinite(parsed) ? parsed : 20));
  state.settings.maxActiveSessions = val;
  syncMaxActiveUI();
  await persist();
  while (webviewMap.size > val) {
    const prevSize = webviewMap.size;
    evictLruIfNeeded('__shrink__');
    if (webviewMap.size === prevSize) break;
  }
  updateSummaryCounters();
  showToast(`同时唤醒上限已设为 ${val} 个会话`);
});

wakeCurrentGroupBtn.addEventListener('click', () => {
  const list = getFilteredAccounts();
  const limit = getMaxActiveSessions();
  const toWake = list.slice(0, limit);
  toWake.forEach((acc) => wakeSession(acc.id, acc.url, false));
  showToast(
    list.length > limit
      ? `已按上限(${limit})唤醒当前分组前 ${toWake.length} 名组员`
      : `已唤醒当前分组 ${toWake.length} 名组员`
  );
});

sleepAllBtn.addEventListener('click', () => {
  const ids = Array.from(webviewMap.keys());
  ids.forEach((id) => sleepSessionById(id, true));
  showToast(`💤 已休眠全部 ${ids.length} 个活跃会话，内存已释放`);
});

clearCacheBtn.addEventListener('click', async () => {
  clearCacheBtn.disabled = true;
  clearCacheBtn.textContent = '🧹 正在清理...';
  try {
    const partitions = ['persist:muse_viewer_shared'];
    if (state?.leader?.id) partitions.push(getPartitionForAccount(state.leader.id));
    (state?.accounts || []).forEach((a) => {
      partitions.push(getPartitionForAccount(a.id));
      partitions.push(getChatGptPartition(a.id));
    });
    (state?.accounts || []).forEach((a) => {
      partitions.push(getFlowPartition(a.id));
    });
    (state?.chatgptBridge?.pool || []).forEach((p) => {
      partitions.push(getPoolPartition(p.id));
    });
    (state?.flowBridge?.pool || []).forEach((p) => {
      partitions.push(getFlowPoolPartition(p.id));
    });
    const res = await window.deskAPI.clearWebCache(partitions);
    if (res && res.ok) {
      showToast(`🧹 已清理 ${res.clearedCount} 个会话的网页缓存（释放约 ${res.freedMB} MB），所有账号登录态均已保留！`, 4200);
    } else {
      showToast(res?.message || '清理缓存失败', 3600);
    }
  } catch (err) {
    showToast(`清理异常：${err.message || err}`, 3600);
  } finally {
    clearCacheBtn.disabled = false;
    clearCacheBtn.textContent = '🧹 清理网页缓存（不掉登录）';
  }
});

broadcastCloudBtn.addEventListener('click', async () => {
  const list = getFilteredAccounts();
  const targets = list.filter((a) => hasCloudConfigured(a));
  if (targets.length === 0) {
    showToast('当前分组尚无已配置云端/表格链接的组员，请先点「☁️ 云端与表格库」');
    return;
  }
  showToast(`正在向 ${targets.length} 名组员的 Muse 发送各自的云端与表格链接...`);
  let ok = 0;
  for (const acc of targets) {
    const res = await sendCloudContextToAccountMuse(acc, true);
    if (res.ok) ok += 1;
  }
  showToast(`云端/表格链接下发完成：成功 ${ok} / ${targets.length}`);
});

addGroupBtnEl.addEventListener('click', async () => {
  const name = newGroupInputEl.value.trim();
  if (!name) return;
  state.groups.push({ id: `grp-${Date.now()}`, name });
  newGroupInputEl.value = '';
  await persist();
  fullRender();
  showToast(`已添加分组「${name}」`);
});

addAccountBtnEl.addEventListener('click', async () => {
  const name = newAccountNameEl.value.trim();
  const groupId = newAccountGroupEl.value || state.groups.find((g) => g.id !== 'all')?.id || 'ops-a';
  if (!name) return;

  const nowTs = Date.now();
  state.accounts.push({
    id: `member-${nowTs}`,
    name,
    groupId,
    url: 'https://muse.ai',
    latestMessage: '等待加载当天最新消息...',
    recentMessages: [],
    latestTime: '--:--',
    latestDate: '',
    lastUpdatedTs: nowTs,
    pinned: false,
    hasUnread: false,
    status: 'sleeping',
    cloud: { mode: 'auto', profileId: '', sheetUrl: '', driveFolderUrl: '', appsScriptUrl: '', lastSyncTime: '' }
  });
  newAccountNameEl.value = '';
  await persist();
  fullRender();
  showToast(`已添加组员「${name}」（最新组员自动排在最前）`);
});

syncAllBtnEl.addEventListener('click', async () => {
  const awake = state.accounts.filter((a) => webviewMap.has(a.id));
  if (awake.length === 0) {
    showToast('当前没有已唤醒的组员，请先点「⚡ 唤醒当前组」或单个组员唤醒');
    return;
  }
  showToast(`正在同步 ${awake.length} 名已唤醒组员的最新消息...`);
  for (const acc of awake) await captureLatestForAccount(acc, true);
});

document.querySelectorAll('.scope-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.scope-tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    cmdScope = btn.dataset.scope;
    cmdGroupPicker.classList.toggle('hidden', cmdScope !== 'group');
    cmdMemberPicker.classList.toggle('hidden', cmdScope !== 'individual');
    if (cmdScope === 'individual') renderMemberChips();
  });
});

cmdSendBtn.addEventListener('click', async () => {
  const targets = resolveTargetAccounts(cmdScope, cmdTargetGroupSelect.value, cmdSelectedIds);
  const text = cmdMessageInput.value.trim();
  if (!text) return;
  cmdMessageInput.value = '';
  await dispatchToTargets(targets, text, cmdDispatchLog);
});

cmdMessageInput.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault();
    cmdSendBtn.click();
  }
});

// 组长 Muse 统筹事件
leaderWakeSleepBtn.addEventListener('click', () => {
  if (webviewMap.has(state.leader.id)) sleepSessionById(state.leader.id);
  else {
    mountLeaderWebview();
    showToast('⚡ 正在唤醒组长 Muse...');
  }
});

leaderCookieBtn.addEventListener('click', () => {
  mountLeaderWebview();
  const entry = webviewMap.get(state.leader.id);
  openCookieImportModal('组长 Muse', getPartitionForAccount(state.leader.id), entry.el);
});

leaderReloadBtn.addEventListener('click', () => {
  const entry = webviewMap.get(state.leader.id);
  if (entry && entry.el) entry.el.reload();
  else mountLeaderWebview();
});

leaderDailyReportBtn.addEventListener('click', async () => {
  mountLeaderWebview();
  const entry = webviewMap.get(state.leader.id);
  if (!entry || !entry.ready) {
    showToast('组长 Muse 正在唤醒加载，请稍候再点');
    return;
  }
  const report = state.accounts
    .map((a) => `- [${a.name} | ${getGroupName(a.groupId)} | ${a.latestTime || '--:--'}]: ${a.latestMessage}`)
    .join('\n');
  const promptText = `【今日日报与异常巡检请求】\n以下是全部组员今天的最新消息记录：\n${report}\n\n请你帮我快速总结：\n1. 已完成或进展正常的组员\n2. 出现报错、卡顿或异常的组员\n3. 尚未汇报或需要催促的组员\n如果需要下发催促或处理指令，请直接用 @组员名: 指令内容 的格式列出。`;
  const code = `(${sendReplyInMusePage.toString()})(${JSON.stringify(promptText)})`;
  const res = await entry.el.executeJavaScript(code, true);
  showToast(res?.ok ? '已发送全部组员动态给组长 Muse 生成日报' : res?.reason || '发送失败');
});

leaderInjectRosterBtn.addEventListener('click', async () => {
  mountLeaderWebview();
  const entry = webviewMap.get(state.leader.id);
  if (!entry || !entry.ready) {
    showToast('组长 Muse 正在唤醒加载，请稍候再点');
    return;
  }
  const rosterText = state.accounts
    .map((a) => `- ${a.name}（${getGroupName(a.groupId)}）`)
    .join('\n');
  const promptText = `【系统同步组员名单】当前组员如下：\n${rosterText}\n\n如需拆解任务派发，请使用格式：@全部: 内容、@分组名: 内容 或 @组员名: 内容。`;
  const code = `(${sendReplyInMusePage.toString()})(${JSON.stringify(promptText)})`;
  const res = await entry.el.executeJavaScript(code, true);
  showToast(res?.ok ? '已同步组员名单给组长 Muse' : res?.reason || '发送失败');
});

leaderAutoForwardToggle.addEventListener('change', async () => {
  state.leader.autoForwardAI = leaderAutoForwardToggle.checked;
  await persist();
  showToast(state.leader.autoForwardAI ? '已开启组长 AI 指令自动派发' : '已关闭自动派发');
});

leaderScanAiCmdBtn.addEventListener('click', async () => {
  if (!webviewMap.has(state.leader.id)) mountLeaderWebview();
  await captureLatestForLeader(false);
  await parseAndForwardLeaderAICommand(state.leader.latestMessage, false);
});

addTplBtn.addEventListener('click', async () => {
  const title = newTplTitle.value.trim();
  const content = newTplContent.value.trim();
  if (!title || !content) {
    showToast('请填写预设标题和正文');
    return;
  }
  state.templates = state.templates || [];
  state.templates.push({ id: `tpl-${Date.now()}`, title, content });
  newTplTitle.value = '';
  newTplContent.value = '';
  await persist();
  renderTemplates();
  showToast(`已保存快捷话术预设「${title}」`);
});

// 放大弹窗按钮
modalCloudBtn.addEventListener('click', () => {
  if (!activeAccount) return;
  if (isLeaderAccountObj(activeAccount)) openGlobalCloudModal();
  else openMemberCloudModal(activeAccount);
});

document.getElementById('modalPopoutBtn')?.addEventListener('click', () => {
  if (activeAccount) popoutMemberWindow(activeAccount);
});

document.getElementById('detailToggleSidebarBtn')?.addEventListener('click', () => {
  detailSidebarCollapsed = !detailSidebarCollapsed;
  renderDetailSidebar();
});

document.getElementById('detailCloseOtherTabsBtn')?.addEventListener('click', () => {
  if (!activeAccount) return;
  const keepId = activeAccount.id;
  openDetailTabIds = [keepId];
  if (previewDetailTabId !== keepId) previewDetailTabId = '';
  Array.from(pinnedDetailTabIds).forEach((pid) => { if (pid !== keepId) pinnedDetailTabIds.delete(pid); });
  renderDetailWorkspaceChrome();
  showToast('已关闭其他标签（后台会话仍保持唤醒）', 2200);
});

document.getElementById('detailClearAllTabsBtn')?.addEventListener('click', () => {
  clearAllDetailTabs();
});

// ⌨️ Alt / Option + 1~9 快捷键秒切顶部多标签（使用 e.code 完美兼容 Mac Option 键）
document.addEventListener('keydown', (e) => {
  if (!detailModalEl || detailModalEl.classList.contains('hidden')) return;
  if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[1-9]$/.test(e.code || '')) {
    const idx = parseInt(e.code.slice(5), 10) - 1;
    const targetId = openDetailTabIds[idx];
    const ent = targetId ? findDetailEntityById(targetId) : null;
    if (ent) {
      e.preventDefault();
      openAccountDetail(ent, { keepTabType: true });
    }
  }
});

document.getElementById('detailSidebarSearch')?.addEventListener('input', () => {
  renderDetailSidebar();
});

document.querySelectorAll('.detail-filter-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    detailSidebarFilter = btn.getAttribute('data-ds-filter') || 'all';
    document.querySelectorAll('.detail-filter-pill').forEach((b) => b.classList.toggle('active', b === btn));
    renderDetailSidebar();
  });
});

window.deskAPI?.onMusePopoutChanged?.((info) => {
  const arr = Array.isArray(info?.openIds) ? info.openIds : [];
  poppedOutMemberIds = new Set(arr);
  (state?.accounts || []).forEach((a) => patchEntityRowDOM(a, false));
  if (detailModalEl && !detailModalEl.classList.contains('hidden')) {
    renderDetailWorkspaceChrome();
  }
});

window.deskAPI?.museListPopoutWindows?.().then((res) => {
  if (res && Array.isArray(res.openIds)) {
    poppedOutMemberIds = new Set(res.openIds);
  }
}).catch(() => {});

captureNowBtnEl.addEventListener('click', async () => {
  if (!activeAccount) return;
  if (isLeaderAccountObj(activeAccount)) await captureLatestForLeader(false);
  else await captureLatestForAccount(activeAccount, false);
  showToast('已触发抓取最新消息');
});

openCookieModalBtn.addEventListener('click', () => {
  if (!activeAccount) return;
  const entry = wakeSession(activeAccount.id, activeAccount.url, isLeaderAccountObj(activeAccount));
  openCookieImportModal(activeAccount.name, getPartitionForAccount(activeAccount.id), entry.el);
});

reloadViewBtnEl.addEventListener('click', () => {
  if (!activeAccount) return;
  const entry = webviewMap.get(activeAccount.id);
  if (entry && entry.el) entry.el.reload();
});

closeModalBtnEl.addEventListener('click', closeAccountDetail);

sendQuickReplyBtnEl.dataset.defaultText = '直接发送到 Muse';
sendQuickReplyBtnEl.addEventListener('click', () => {
  if (!activeAccount) return;
  if ((quickReplyInputEl.value || '').trim()) promoteDetailTab(activeAccount.id);
  sendDirectReplyToAccount(activeAccount, quickReplyInputEl.value, quickReplyInputEl, sendQuickReplyBtnEl);
});

quickReplyInputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && activeAccount) {
    e.preventDefault();
    if ((quickReplyInputEl.value || '').trim()) promoteDetailTab(activeAccount.id);
    sendDirectReplyToAccount(activeAccount, quickReplyInputEl.value, quickReplyInputEl, sendQuickReplyBtnEl);
  }
});


/* ================= 📊 表格批量导入新组员 + Muse Cookie ================= */
function parseTableImportText(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    // 跳过表头行
    if (i === 0 && (line.includes('组员名称') || line.toLowerCase().startsWith('name'))) {
      continue;
    }

    let cols = [];
    if (line.includes('\t')) {
      cols = line.split('\t');
    } else if (line.includes('|')) {
      cols = line.split('|');
    } else {
      // 兼容简单 CSV（第 3 列可能是包含逗号的 Cookie JSON，只切前两段）
      const firstComma = line.indexOf(',');
      if (firstComma === -1) {
        cols = [line];
      } else {
        const namePart = line.slice(0, firstComma);
        const rest = line.slice(firstComma + 1);
        const secondComma = rest.indexOf(',');
        if (secondComma === -1) {
          cols = [namePart, rest];
        } else {
          cols = [namePart, rest.slice(0, secondComma), rest.slice(secondComma + 1)];
        }
      }
    }

    const name = (cols[0] || '').trim().replace(/^"|"$/g, '');
    const groupName = (cols[1] || '').trim().replace(/^"|"$/g, '') || 'A组';
    let cookieRaw = (cols.slice(2).join('\t') || '').trim();
    // Excel/Sheets 导出 CSV 时可能给 JSON 外层加了双引号并把内部引号转成 ""
    if (cookieRaw.startsWith('"') && cookieRaw.endsWith('"')) {
      cookieRaw = cookieRaw.slice(1, -1).replace(/""/g, '"');
    }
    if (!name) continue;

    let cookieStatus = '未填（后续可补）';
    let cookieValid = false;
    if (cookieRaw) {
      try {
        const arr = JSON.parse(cookieRaw);
        if (Array.isArray(arr) && arr.length > 0) {
          cookieValid = true;
          cookieStatus = `✅ 有效 Cookie (${arr.length} 条)`;
        } else {
          cookieStatus = '⚠️ JSON 非数组，将跳过导入';
        }
      } catch (_) {
        cookieStatus = '⚠️ JSON 格式有误，将跳过导入';
      }
    }

    parsed.push({ name, groupName, cookieRaw, cookieValid, cookieStatus });
  }
  return parsed;
}

function renderTableImportPreview() {
  const rows = parseTableImportText(tableImportTextarea.value);
  if (rows.length === 0) {
    tableImportPreview.innerHTML = `<div class="muted">未解析到有效组员行，请检查格式。</div>`;
    return rows;
  }
  tableImportPreview.innerHTML = rows
    .map(
      (r) => `
      <div class="table-preview-row">
        <div><strong>${escapeHtml(r.name)}</strong> <span class="group-tag" style="margin-left:6px;">${escapeHtml(r.groupName)}</span></div>
        <div class="muted">${escapeHtml(r.cookieStatus)}</div>
      </div>`
    )
    .join('');
  return rows;
}

openTableImportBtn.addEventListener('click', () => {
  tableImportTextarea.value = '';
  tableImportPreview.innerHTML = `<div class="muted">粘贴表格内容后点击「🔍 预览解析结果」，或直接点击「确认批量导入」。</div>`;
  tableImportModal.classList.remove('hidden');
});
tableImportCancelBtn.addEventListener('click', () => tableImportModal.classList.add('hidden'));
tableImportExampleBtn.addEventListener('click', () => {
  tableImportTextarea.value =
    '组员名称\t所属分组\tMuse Cookie JSON\nA8\tA组\t[{"name":"session","value":"example","domain":".muse.ai"}]\nA9\tB组\t';
  renderTableImportPreview();
});
tableImportParseBtn.addEventListener('click', () => renderTableImportPreview());
tableImportFileInput.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    tableImportTextarea.value = String(reader.result || '');
    renderTableImportPreview();
  };
  reader.readAsText(file, 'utf-8');
});

tableImportConfirmBtn.addEventListener('click', async () => {
  const rows = renderTableImportPreview();
  if (rows.length === 0) {
    showToast('请先粘贴或上传有效的表格内容');
    return;
  }

  let addedCount = 0;
  let updatedCount = 0;
  let cookieOkCount = 0;
  const baseTs = Date.now();

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    // 自动匹配或创建分组
    let grp = state.groups.find((g) => g.id !== 'all' && g.name === r.groupName);
    if (!grp) {
      grp = { id: `grp-${baseTs}-${i}`, name: r.groupName };
      state.groups.push(grp);
    }

    // 若同名组员已存在则更新分组与 Cookie，否则新建
    let acc = state.accounts.find((a) => a.name === r.name);
    if (acc) {
      acc.groupId = grp.id;
      updatedCount += 1;
    } else {
      acc = {
        id: `member-${baseTs}-${i}`,
        name: r.name,
        groupId: grp.id,
        url: 'https://muse.ai',
        latestMessage: '等待加载当天最新消息...',
        recentMessages: [],
        latestTime: '--:--',
        latestDate: '',
        lastUpdatedTs: baseTs + i,
        pinned: false,
        hasUnread: false,
        status: 'sleeping',
        cloud: { mode: 'auto', profileId: '', sheetUrl: '', driveFolderUrl: '', appsScriptUrl: '', lastSyncTime: '' }
      };
      state.accounts.push(acc);
      addedCount += 1;
    }

    if (r.cookieValid && r.cookieRaw) {
      const res = await window.deskAPI.importCookiesJson({
        partitionName: getPartitionForAccount(acc.id),
        cookiesJson: r.cookieRaw
      });
      if (res && res.ok) cookieOkCount += 1;
    }
  }

  await persist();
  tableImportModal.classList.add('hidden');
  fullRender();
  showToast(`📊 导入完成：新增 ${addedCount} 人，更新 ${updatedCount} 人，已写入 Cookie ${cookieOkCount} 人`, 4200);
});

/* ================= 🎨 本地 ChatGPT 自动生图桥接（v0.15.0 全能挂机版） ================= */
function getChatGptPartition(accountId) {
  return `persist:chatgpt_${accountId}`;
}

function getPoolPartition(poolId) {
  const hit = (state?.chatgptBridge?.pool || []).find((x) => x.id === poolId);
  if (hit && hit.sharedPartition) return hit.sharedPartition;
  return `persist:chatgpt_pool_${poolId}`;
}

function appendBridgeLog(text) {
  bridgeLogs.unshift(`[${getNowTimeStr()}] ${text}`);
  if (bridgeLogs.length > 80) bridgeLogs.pop();
  if (!bridgeModal.classList.contains('hidden')) {
    bridgeLogList.innerHTML = bridgeLogs.map((l) => `<div>${escapeHtml(l)}</div>`).join('');
  }
}

function ensureChatGptWebviewByKey(runnerKey, partition) {
  if (chatgptWebviewMap.has(runnerKey)) {
    return chatgptWebviewMap.get(runnerKey);
  }
  const wv = document.createElement('webview');
  wv.setAttribute('src', 'https://chatgpt.com/');
  wv.setAttribute('partition', partition);
  wv.setAttribute('allowpopups', 'true');
  wv.setAttribute('webpreferences', 'backgroundThrottling=no');

  const entry = { el: wv, ready: false, id: runnerKey, partition };
  chatgptWebviewMap.set(runnerKey, entry);
  webviewPoolEl.appendChild(wv);

  wv.addEventListener('did-finish-load', () => {
    entry.ready = true;
  });
  return entry;
}

function ensureChatGptWebview(account) {
  return ensureChatGptWebviewByKey(account.id, getChatGptPartition(account.id));
}

function openChatGptModalForRunner({ runnerKey, partition, title, memberAccount = null }) {
  activeChatGptAccount = memberAccount;
  activeChatGptRunnerKey = runnerKey;
  activeChatGptPartition = partition;
  activeChatGptLabel = title;

  chatgptModalTitle.textContent = title;
  chatgptModalPartition.textContent = `独立会话: ${partition}`;
  chatgptStatusBadge.textContent = '已连接本地会话';
  chatgptTestPromptInput.value = '';

  const entry = ensureChatGptWebviewByKey(runnerKey, partition);
  chatgptWebviewHost.innerHTML = '';
  chatgptWebviewHost.appendChild(entry.el);
  chatgptModal.classList.remove('hidden');
  // 修复 Electron 33 跨容器移动 <webview> 后偶发黑屏或卡在空白 auth.openai.com 页的问题
  setTimeout(() => {
    try {
      entry.el.style.height = '99.9%';
      requestAnimationFrame(() => { entry.el.style.height = '100%'; });
      const curU = typeof entry.el.getURL === 'function' ? String(entry.el.getURL() || '') : '';
      if (!curU || curU === 'about:blank' || curU.includes('auth.openai.com')) {
        entry.el.loadURL('https://chatgpt.com/');
      }
    } catch (_) {}
  }, 120);
}

function openMemberChatGptModal(account) {
  openChatGptModalForRunner({
    runnerKey: account.id,
    partition: getChatGptPartition(account.id),
    title: `🎨 ${account.name} · 专属本地 ChatGPT 生图窗口`,
    memberAccount: account
  });
}

function closeMemberChatGptModal() {
  if (activeChatGptRunnerKey) {
    const entry = chatgptWebviewMap.get(activeChatGptRunnerKey);
    if (entry && entry.el) webviewPoolEl.appendChild(entry.el);
  }
  activeChatGptAccount = null;
  activeChatGptRunnerKey = null;
  activeChatGptPartition = '';
  chatgptModal.classList.add('hidden');
}

chatgptCloseBtn.addEventListener('click', closeMemberChatGptModal);
chatgptReloadBtn.addEventListener('click', () => {
  if (!activeChatGptRunnerKey) return;
  const entry = chatgptWebviewMap.get(activeChatGptRunnerKey);
  if (entry && entry.el) entry.el.reload();
});
document.getElementById('chatgptHomeBtn')?.addEventListener('click', () => {
  if (!activeChatGptRunnerKey) return;
  const entry = chatgptWebviewMap.get(activeChatGptRunnerKey);
  if (entry && entry.el) entry.el.loadURL('https://chatgpt.com/');
});
chatgptCookieBtn.addEventListener('click', () => {
  if (!activeChatGptRunnerKey || !activeChatGptPartition) return;
  const entry = ensureChatGptWebviewByKey(activeChatGptRunnerKey, activeChatGptPartition);
  openCookieImportModal(activeChatGptLabel || 'ChatGPT', activeChatGptPartition, entry.el);
});

// 切换分类时智能推荐默认冷却时长（免费号24h，Plus/Team 3h）
bridgePoolNewCategorySelect.addEventListener('change', () => {
  const cat = bridgePoolNewCategorySelect.value;
  if (cat === 'Plus号' || cat === 'Team号') {
    bridgePoolNewCooldownInput.value = '3';
  } else {
    bridgePoolNewCooldownInput.value = '24';
  }
});

function formatRemainingCooldown(ms) {
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  if (totalMin < 60) return `${totalMin}分`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h}小时${m}分` : `${h}小时`;
}

function getPoolCatBadgeClass(cat) {
  const c = String(cat || '');
  if (c.includes('Plus') || c.includes('Pro') || c.toLowerCase().includes('plus') || c.toLowerCase().includes('pro')) return 'cat-plus';
  if (c.includes('Team') || c.includes('Ultra') || c.toLowerCase().includes('team') || c.toLowerCase().includes('ultra')) return 'cat-team';
  if (c.includes('免费') || c.toLowerCase().includes('free')) return 'cat-free';
  return 'cat-other';
}

// 渲染共享账号池列表（支持行内改备注、改分类、自定义单号冷却时长）
function renderBridgePoolList() {
  const pool = state?.chatgptBridge?.pool || [];
  const now = Date.now();
  if (pool.length === 0) {
    bridgePoolList.innerHTML = `<div class="muted">暂无共享池账号，可在下方单条添加或点「📊 批量导入号池」。</div>`;
    return;
  }
  bridgePoolList.innerHTML = '';
  pool.forEach((p) => {
    if (!p.category) p.category = '免费号';
    if (!Number.isFinite(Number(p.cooldownHours)) || Number(p.cooldownHours) <= 0) p.cooldownHours = 24;

    const inCooldown = p.cooldownUntil && p.cooldownUntil > now;
    if (!inCooldown && p.status === 'cooldown') {
      p.status = 'available';
      p.cooldownUntil = 0;
    }
    const isBusy = poolBusyIds.has(p.id);
    const statusText = isBusy
      ? '🎨 生图中'
      : inCooldown
        ? `⏳ 冷却 (${formatRemainingCooldown(p.cooldownUntil - now)})`
        : p.status === 'auth_needed'
          ? '⚠️ 需验证/登录'
          : '✅ 可用';

    const row = document.createElement('div');
    row.className = 'pool-item-row';
    const catCls = getPoolCatBadgeClass(p.category);
    row.innerHTML = `
      <div class="pool-item-info">
        <span class="pool-cat-badge ${catCls}">${escapeHtml(p.category)}</span>
        <strong class="pool-name-txt" title="点击「改名」可修改备注">${escapeHtml(p.name)}</strong>
        <span class="badge">${escapeHtml(statusText)}</span>
        <span class="muted">已出 ${Number(p.usedCount || 0)} 张</span>
        <label class="pool-cooldown-edit" title="该账号额度耗尽后的冷却小时数">
          <span>冷却</span>
          <input type="number" class="pool-inline-num pool-cd-input" min="0.5" max="168" step="0.5" value="${escapeHtml(p.cooldownHours)}" />
          <span>h</span>
        </label>
        <select class="pool-inline-select pool-cat-select" title="修改账号分类">
          <option value="免费号" ${p.category === '免费号' ? 'selected' : ''}>免费号</option>
          <option value="Plus号" ${p.category === 'Plus号' ? 'selected' : ''}>Plus号</option>
          <option value="Team号" ${p.category === 'Team号' ? 'selected' : ''}>Team号</option>
          <option value="其他" ${!['免费号', 'Plus号', 'Team号'].includes(p.category) ? 'selected' : ''}>其他</option>
        </select>
      </div>
      <div class="pool-item-actions" style="flex-wrap:wrap;gap:4px;">
        <input type="text" class="pool-inline-select pool-proxy-input" placeholder="独立代理(选填)" value="${escapeHtml(p.proxy || '')}" style="width:128px;font-size:11px;" title="该槽位独立代理，如 http://127.0.0.1:7890" />
        <span class="badge" style="font-size:11px;">${p.chromeLoggedIn ? '🟢 Chrome已登' : '⚪ 未登Chrome'}</span>
        <button type="button" class="btn-primary xs-btn pool-open-btn" title="打开内置生图窗口登录或导入Cookie（自动生图直接使用此窗口登录态）">🌐 内置窗登录(生图用)</button>
        <button type="button" class="btn-ghost xs-btn pool-chrome-btn" title="仅用于本机独立 Chrome 备用打开，不与内置生图窗口共享 Cookie">外部Chrome</button>
        ${inCooldown || p.status === 'auth_needed' ? '<button type="button" class="btn-ghost xs-btn pool-reset-btn">恢复可用</button>' : ''}
        <button type="button" class="btn-ghost xs-btn pool-rename-btn">改名</button>
        <button type="button" class="btn-danger xs-btn pool-del-btn">删除</button>
      </div>
    `;

    row.querySelector('.pool-cd-input').addEventListener('change', async (e) => {
      const val = Math.max(0.5, Math.min(168, parseFloat(e.target.value) || 24));
      e.target.value = String(val);
      p.cooldownHours = val;
      await persist();
      showToast(`已将「${p.name}」冷却时长设为 ${val} 小时`);
    });

    row.querySelector('.pool-cat-select').addEventListener('change', async (e) => {
      p.category = e.target.value;
      await persist();
      renderBridgePoolList();
      showToast(`已将「${p.name}」分类修改为「${p.category}」`);
    });

    row.querySelector('.pool-proxy-input')?.addEventListener('change', async (e) => {
      p.proxy = String(e.target.value || '').trim();
      await persist();
      showToast(`已更新「${p.name}」独立代理`);
    });

    row.querySelector('.pool-rename-btn').addEventListener('click', async () => {
      const nextName = window.showV166Prompt
        ? await window.showV166Prompt('修改账号备注名称', p.name, '输入新备注名')
        : null;
      if (nextName && nextName.trim()) {
        p.name = nextName.trim();
        await persist();
        renderBridgePoolList();
      }
    });

    row.querySelector('.pool-open-btn').addEventListener('click', () => {
      bridgeModal.classList.add('hidden');
      openChatGptModalForRunner({
        runnerKey: `pool_${p.id}`,
        partition: getPoolPartition(p.id),
        title: `🌐 共享号池 · [${p.category}] ${p.name}`,
        memberAccount: null
      });
    });

    row.querySelector('.pool-chrome-btn')?.addEventListener('click', async () => {
      try {
        if (window.deskAPI?.chatgptLaunchChrome) {
          const res = await window.deskAPI.chatgptLaunchChrome({
            slotId: p.id,
            slotName: p.name,
            url: 'https://chatgpt.com',
            proxy: p.proxy || ''
          });
          if (res && res.ok) {
            p.chromeLoggedIn = true;
            await persist();
            renderBridgePoolList();
            showToast(res.message || `已打开「${p.name}」登录窗口`, 3500);
            return;
          }
        }
      } catch (_) {}
      bridgeModal.classList.add('hidden');
      openChatGptModalForRunner({
        runnerKey: `pool_${p.id}`,
        partition: getPoolPartition(p.id),
        title: `🌐 共享号池 · [${p.category}] ${p.name}（登录窗）`,
        memberAccount: null
      });
    });

    const resetBtn = row.querySelector('.pool-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', async () => {
        p.status = 'available';
        p.cooldownUntil = 0;
        await persist();
        renderBridgePoolList();
        showToast(`已将共享号「${p.name}」恢复为可用状态`);
      });
    }

    row.querySelector('.pool-del-btn').addEventListener('click', async () => {
      const entry = chatgptWebviewMap.get(`pool_${p.id}`);
      if (entry && entry.el && entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
      chatgptWebviewMap.delete(`pool_${p.id}`);
      state.chatgptBridge.pool = state.chatgptBridge.pool.filter((x) => x.id !== p.id);
      await persist();
      renderBridgePoolList();
      showToast(`已移除共享号「${p.name}」`);
    });

    bridgePoolList.appendChild(row);
  });
}

bridgePoolAddBtn.addEventListener('click', async () => {
  const category = bridgePoolNewCategorySelect.value || '免费号';
  const defaultCd = category === 'Plus号' || category === 'Team号' ? 3 : 24;
  const cooldownHours = Math.max(0.5, Math.min(168, parseFloat(bridgePoolNewCooldownInput.value) || defaultCd));
  const name =
    bridgePoolNewNameInput.value.trim() ||
    `${category.replace('号', '')}-${String((state.chatgptBridge.pool || []).length + 1).padStart(2, '0')}`;
  const cookieRaw = bridgePoolNewCookieInput.value.trim();
  const id = `p${Date.now()}`;
  const newAcc = { id, name, category, cooldownHours, status: 'available', cooldownUntil: 0, usedCount: 0 };

  state.chatgptBridge.pool = state.chatgptBridge.pool || [];
  state.chatgptBridge.pool.push(newAcc);

  let msg = `已添加共享号「${name}」（${category} · 冷却 ${cooldownHours}h）`;
  if (cookieRaw) {
    const extSingle = tryExtractJsonArray(cookieRaw);
    const cleanJson = extSingle ? extSingle.raw : cookieRaw;
    const res = await window.deskAPI.importCookiesJson({
      partitionName: getPoolPartition(id),
      cookiesJson: cleanJson
    });
    msg =
      res && res.ok
        ? `✅ 已添加「${name}」（${category} · ${cooldownHours}h）并导入 Cookie`
        : `已添加「${name}」，但 Cookie 导入失败：${res?.message || ''}`;
  }

  bridgePoolNewNameInput.value = '';
  bridgePoolNewCookieInput.value = '';
  await persist();
  renderBridgePoolList();
  showToast(msg, 3800);
});

/* ================= 📊 共享号池表格批量导入 ================= */
function tryExtractJsonArray(str) {
  const s = String(str || '').trim();
  if (!s) return null;
  const candidates = [s];
  if (s.startsWith('"') && s.endsWith('"')) {
    candidates.push(s.slice(1, -1).replace(/""/g, '"'));
  }
  const bStart = s.indexOf('[');
  const bEnd = s.lastIndexOf(']');
  if (bStart !== -1 && bEnd > bStart) {
    candidates.push(s.slice(bStart, bEnd + 1).replace(/""/g, '"'));
  }
  for (const cand of candidates) {
    try {
      const parsed = JSON.parse(cand);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { arr: parsed, raw: JSON.stringify(parsed) };
      }
    } catch (_) {}
  }
  return null;
}

function isGarbageCookieFragmentLine(line) {
  const t = String(line || '').trim();
  if (!t) return true;
  if (t === '[' || t === ']' || t === '{' || t === '}' || t === '},' || t === '[{') return true;
  if (/^"?(domain|expirationDate|hostOnly|httpOnly|name|path|sameSite|secure|storeId|value|id|session)"?\s*:/i.test(t)) return true;
  return false;
}

function parsePoolImportText(rawText) {
  const trimmedAll = String(rawText || '').trim();
  if (!trimmedAll) return [];

  // 如果整段文本本身就是一个完整的 Cookie JSON 数组，直接识别为 1 个账号槽位
  const wholeJson = tryExtractJsonArray(trimmedAll);
  if (wholeJson && wholeJson.arr.some((x) => x && (x.name || x.domain))) {
    return [{
      name: '导入账号-01',
      category: '免费号',
      cooldownHours: 24,
      cookieRaw: wholeJson.raw,
      cookieValid: true,
      cookieStatus: `✅ 有效 Cookie (${wholeJson.arr.length} 条)`
    }];
  }

  const lines = trimmedAll
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && (line.includes('账号备注') || line.toLowerCase().startsWith('name'))) {
      continue;
    }
    if (isGarbageCookieFragmentLine(line)) {
      continue;
    }

    let cols = [];
    if (line.includes('\t')) {
      cols = line.split('\t');
    } else if (line.includes('|')) {
      cols = line.split('|');
    } else {
      const firstComma = line.indexOf(',');
      if (firstComma === -1) {
        cols = [line];
      } else {
        const head0 = line.slice(0, firstComma).trim();
        if (head0.startsWith('[') || head0.startsWith('{')) {
          cols = [line];
        } else {
          const rest = line.slice(firstComma + 1);
          const secondComma = rest.indexOf(',');
          if (secondComma === -1) {
            cols = [head0, rest];
          } else {
            const head1 = rest.slice(0, secondComma).trim();
            if (head1.startsWith('[') || head1.startsWith('{')) {
              cols = [head0, rest];
            } else {
              const tail = rest.slice(secondComma + 1);
              const thirdComma = tail.indexOf(',');
              if (thirdComma === -1) cols = [head0, head1, tail];
              else cols = [head0, head1, tail.slice(0, thirdComma), tail.slice(thirdComma + 1)];
            }
          }
        }
      }
    }

    const name = (cols[0] || '').trim().replace(/^"|"$/g, '');
    if (!name || isGarbageCookieFragmentLine(name) || name.length > 60) continue;

    let category = '免费号';
    let cooldownHours = 24;
    let cookieRaw = '';

    if (cols.length === 2) {
      const c1 = (cols[1] || '').trim();
      if (c1.includes('[') && c1.includes(']')) cookieRaw = c1;
      else if (c1) category = c1.replace(/^"|"$/g, '');
    } else if (cols.length === 3) {
      const c1 = (cols[1] || '').trim().replace(/^"|"$/g, '');
      const c2 = (cols[2] || '').trim();
      if (c1) category = c1;
      if (c2.includes('[') && c2.includes(']')) {
        cookieRaw = c2;
        cooldownHours = category.includes('Plus') || category.includes('Team') ? 3 : 24;
      } else if (c2 && Number.isFinite(parseFloat(c2))) {
        cooldownHours = Math.max(0.5, Math.min(168, parseFloat(c2)));
      }
    } else if (cols.length >= 4) {
      const c1 = (cols[1] || '').trim().replace(/^"|"$/g, '');
      const c2 = (cols[2] || '').trim().replace(/^"|"$/g, '');
      if (c1) category = c1;
      const defaultCd = category.includes('Plus') || category.includes('Team') ? 3 : 24;
      cooldownHours = c2 && Number.isFinite(parseFloat(c2))
        ? Math.max(0.5, Math.min(168, parseFloat(c2)))
        : defaultCd;
      cookieRaw = cols.slice(3).join(',').trim();
    }

    let cookieValid = false;
    let cookieStatus = '未填（可点打开登录窗）';
    if (cookieRaw) {
      const extracted = tryExtractJsonArray(cookieRaw);
      if (extracted) {
        cookieRaw = extracted.raw;
        cookieValid = true;
        cookieStatus = `✅ 有效 Cookie (${extracted.arr.length} 条)`;
      } else {
        cookieRaw = '';
        cookieStatus = '⚠️ Cookie 非有效数组，已跳过导入';
      }
    }

    parsed.push({ name, category, cooldownHours, cookieRaw, cookieValid, cookieStatus });
  }
  return parsed;
}

function renderPoolImportPreview() {
  const rows = parsePoolImportText(poolImportTextarea.value);
  if (rows.length === 0) {
    poolImportPreview.innerHTML = `<div class="muted">未解析到有效账号行，请检查格式。</div>`;
    return rows;
  }
  poolImportPreview.innerHTML = rows
    .map(
      (r) => `
      <div class="table-preview-row">
        <div>
          <span class="pool-cat-badge ${getPoolCatBadgeClass(r.category)}" style="margin-right:6px;">${escapeHtml(r.category)}</span>
          <strong>${escapeHtml(r.name)}</strong>
          <span class="muted" style="margin-left:6px;">冷却 ${escapeHtml(r.cooldownHours)}h</span>
        </div>
        <div class="muted">${escapeHtml(r.cookieStatus)}</div>
      </div>`
    )
    .join('');
  return rows;
}

function openPoolBatchImportFor(target, defaultTab = 'creds') {
  poolImportTarget = target;
  const titleMap = {
    chatgpt: '📥 批量导入 🤖 ChatGPT 专属池（账密+2FA / KeePass / Cookie）',
    flow: '📥 批量导入 🌊 Google Flow 专属池（账密+2FA / KeePass / Cookie）',
    elevenlabs: '📥 批量导入 🎙️ ElevenLabs 专属池（账密+2FA / KeePass / Cookie）',
    unified: '📥 批量导入 🌐 谷歌公用池（备选母号 · 账密+2FA / KeePass / Cookie）'
  };
  poolBatchImportTitle.textContent = titleMap[target] || titleMap.chatgpt;
  poolImportTextarea.value = '';
  poolImportPreview.innerHTML = `<div class="muted">粘贴表格内容后点击「🔍 预览解析结果」，或直接点击「确认批量导入号池」。</div>`;
  if (typeof window.__veloxSwitchPoolImportTab === 'function') {
    window.__veloxSwitchPoolImportTab(defaultTab || 'creds');
  }
  poolBatchImportModal.classList.remove('hidden');
}

openPoolImportBtn.addEventListener('click', () => openPoolBatchImportFor('chatgpt'));
openFlowPoolImportBtn.addEventListener('click', () => openPoolBatchImportFor('flow'));
poolImportCancelBtn.addEventListener('click', () => poolBatchImportModal.classList.add('hidden'));
poolImportExampleBtn.addEventListener('click', () => {
  if (poolImportTarget === 'flow') {
    poolImportTextarea.value =
      '账号备注\t分类\t冷却小时数\tGoogle Flow Cookie JSON\nFlow-01\t免费号\t24\t[{"name":"SID","value":"example","domain":".google.com"}]\nFlow-Pro-01\tPro号\t3\t';
  } else {
    poolImportTextarea.value =
      '账号备注\t分类\t冷却小时数\tChatGPT Cookie JSON\n免费-01\t免费号\t24\t[{"name":"__Secure-next-auth.session-token","value":"example","domain":".chatgpt.com"}]\n免费-02\t免费号\t24\t\nPlus-01\tPlus号\t3\t';
  }
  renderPoolImportPreview();
});
poolImportParseBtn.addEventListener('click', () => renderPoolImportPreview());
poolImportFileInput.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    poolImportTextarea.value = String(reader.result || '');
    renderPoolImportPreview();
  };
  reader.readAsText(file, 'utf-8');
});

poolImportConfirmBtn.addEventListener('click', async () => {
  const rows = renderPoolImportPreview();
  if (rows.length === 0) {
    showToast('请先粘贴或上传有效的账号列表');
    return;
  }

  const isUnified = poolImportTarget === 'unified';
  const isEleven = poolImportTarget === 'elevenlabs';
  const isFlow = poolImportTarget === 'flow';
  if (!Array.isArray(state.googlePublicPool)) state.googlePublicPool = [];
  if (!Array.isArray(state.elevenlabsPool)) state.elevenlabsPool = [];
  const targetPoolArr = isUnified
    ? state.googlePublicPool
    : (isEleven ? state.elevenlabsPool : (isFlow ? (state.flowBridge.pool = state.flowBridge.pool || []) : (state.chatgptBridge.pool = state.chatgptBridge.pool || [])));
  const bridgeObj = { pool: targetPoolArr };
  let added = 0;
  let updated = 0;
  let cookieOk = 0;
  const baseTs = Date.now();

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    let item = bridgeObj.pool.find((x) => x.name === r.name);
    if (item) {
      item.category = r.category;
      item.cooldownHours = r.cooldownHours;
      updated += 1;
    } else {
      item = {
        id: `${isFlow ? 'fp' : 'p'}${baseTs}_${i}`,
        name: r.name,
        category: r.category,
        cooldownHours: r.cooldownHours,
        status: 'available',
        cooldownUntil: 0,
        usedCount: 0
      };
      bridgeObj.pool.push(item);
      added += 1;
    }

    if (r.cookieValid && r.cookieRaw) {
      const res = await window.deskAPI.importCookiesJson({
        partitionName: isFlow ? getFlowPoolPartition(item.id) : getPoolPartition(item.id),
        cookiesJson: r.cookieRaw
      });
      if (res && res.ok) cookieOk += 1;
    }
  }

  await persist();
  if (isFlow) renderFlowPoolList();
  else if (!isUnified && !isEleven) renderBridgePoolList();
  if (typeof renderComputePoolView === 'function') renderComputePoolView();
  poolBatchImportModal.classList.add('hidden');
  showToast(`📊 ${isFlow ? 'Flow ' : ''}号池导入完成：新增 ${added} 个，更新 ${updated} 个，已写入 Cookie ${cookieOk} 个`, 4200);
});

function pickAvailablePoolAccount(excludeIds = new Set()) {
  const pool = state?.chatgptBridge?.pool || [];
  const now = Date.now();
  // 优先选非忙碌、非冷却、非需验证，且使用次数最少的账号（负载均衡）
  const avail = pool
    .filter((p) => {
      if (excludeIds.has(p.id)) return false;
      if (poolBusyIds.has(p.id)) return false;
      if (p.disabled) return false;
      if (p.status === 'auth_needed' || p.status === 'login_failed' || p.status === 'banned') return false;
      if (p.cooldownUntil && p.cooldownUntil > now) return false;
      return true;
    })
    .sort((a, b) => Number(a.usedCount || 0) - Number(b.usedCount || 0));
  return avail[0] || null;
}

// Step 1：在 ChatGPT 页面内填词并发送，立即返回已有图片列表
// ===== 🛡️ 32x32 视觉像素指纹引擎（彻底杜绝 ChatGPT / Google Flow 误抓上传的垫图 v0.16.50） =====
function computeImageFingerprint32(dataUrl) {
  return new Promise((resolve) => {
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 32;
        c.height = 32;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 32, 32);
        const rgba = ctx.getImageData(0, 0, 32, 32).data;
        const gray = new Array(1024);
        for (let i = 0; i < 1024; i += 1) {
          const p = i * 4;
          gray[i] = Math.round(rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114);
        }
        resolve(gray);
      } catch (_) {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function buildRefImageFingerprints(resolvedRefs = []) {
  const fps = [];
  for (const r of (Array.isArray(resolvedRefs) ? resolvedRefs : [])) {
    if (!r || !r.dataUrl) continue;
    const fp = await computeImageFingerprint32(r.dataUrl);
    if (fp && fp.length === 1024) fps.push(fp);
  }
  return fps;
}

function compareFingerprintWithRefs(candFp, refFingerprints = []) {
  if (!Array.isArray(candFp) || candFp.length !== 1024 || !Array.isArray(refFingerprints) || refFingerprints.length === 0) {
    return { matched: false, fullMad: 999, centerMad: 999, changedRatio: 1 };
  }
  let best = { matched: false, fullMad: 999, centerMad: 999, changedRatio: 1 };
  for (const refFp of refFingerprints) {
    if (!Array.isArray(refFp) || refFp.length !== 1024) continue;
    let sumAll = 0;
    let changedCnt = 0;
    let sumCenter = 0;
    let centerCnt = 0;
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        const idx = y * 32 + x;
        const d = Math.abs(candFp[idx] - refFp[idx]);
        sumAll += d;
        if (d > 18) changedCnt += 1;
        if (y >= 6 && y < 26 && x >= 5 && x < 27) {
          sumCenter += d;
          centerCnt += 1;
        }
      }
    }
    const fullMad = sumAll / 1024;
    const centerMad = centerCnt > 0 ? (sumCenter / centerCnt) : fullMad;
    const changedRatio = changedCnt / 1024;
    const matched = fullMad < 12.0 && centerMad < 15.0 && changedRatio < 0.16;
    if (fullMad < best.fullMad) {
      best = { matched, fullMad, centerMad, changedRatio };
    }
    if (matched) return best;
  }
  return best;
}

async function sendChatGptPromptInPage(promptText, refImages = []) {
  try {
    const bodyText = (document.body && document.body.innerText) || '';
    const lowerBody = bodyText.toLowerCase();
    if (
      lowerBody.includes('verify you are human') ||
      lowerBody.includes('cloudflare') ||
      bodyText.includes('验证您是真人')
    ) {
      return { ok: false, isAuthError: true, reason: '触发人机验证（请点开窗口手动通过）' };
    }
    if (
      (lowerBody.includes('log in') && lowerBody.includes('sign up') && !document.querySelector('#prompt-textarea')) ||
      (bodyText.includes('登录') && bodyText.includes('注册') && !document.querySelector('#prompt-textarea'))
    ) {
      return { ok: false, isAuthError: true, reason: 'ChatGPT 未登录（请导入 ChatGPT Cookie）' };
    }

    const findComposer = () =>
      document.querySelector('#prompt-textarea') ||
      document.querySelector('textarea[data-id="root"]') ||
      document.querySelector('div[contenteditable="true"][id*="prompt"]') ||
      document.querySelector('div[contenteditable="true"]');

    let inputEl = null;
    for (let i = 0; i < 15; i += 1) {
      inputEl = findComposer();
      if (inputEl) break;
      await new Promise((r) => setTimeout(r, 350));
    }
    if (!inputEl) {
      return { ok: false, isAuthError: true, reason: '未找到 ChatGPT 输入框（请检查登录状态）' };
    }

    // 统计发送前所有会话轮次（兼容 article / conversation-turn / data-turn）
    const getNonUserTurnCount = () => {
      const arts = Array.from(document.querySelectorAll('article, [data-testid^="conversation-turn-"]'));
      const uniq = Array.from(new Set(arts));
      return uniq.filter((el) => {
        if (el.getAttribute('data-turn') === 'user') return false;
        if (el.querySelector('[data-message-author-role="user"]')) return false;
        return true;
      }).length;
    };
    const beforeAssistantCount = getNonUserTurnCount();

    const beforeSrcSet = new Set();
    const markAndRecordExistingImgs = () => {
      document.querySelectorAll('img').forEach((img) => {
        const s = img.currentSrc || img.src || '';
        if (s) beforeSrcSet.add(s);
        try { img.dataset.veloxPreSend = '1'; } catch (_) {}
      });
    };
    markAndRecordExistingImgs();

    // 🖼️ 若携带参考垫图，先静默注入到 ChatGPT 上传框（支持 <input type="file"> 与剪贴板 Paste 双通道）
    const hasRefs = Array.isArray(refImages) && refImages.length > 0;
    if (hasRefs) {
      const buildFiles = () => {
        const dt = new DataTransfer();
        for (let i = 0; i < refImages.length; i += 1) {
          const item = refImages[i];
          if (!item || !item.dataUrl || !item.dataUrl.includes(',')) continue;
          const b64 = item.dataUrl.split(',')[1];
          const bin = atob(b64);
          const arr = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k += 1) arr[k] = bin.charCodeAt(k);
          const f = new File([arr], item.name || `ref_${i + 1}.png`, { type: item.mimeType || 'image/png' });
          dt.items.add(f);
        }
        return dt;
      };

      const countAttachments = () =>
        document.querySelectorAll(
          'button[aria-label*="Remove"], button[aria-label*="移除"], button[aria-label*="删除"], img[alt*="Uploaded"], [data-testid*="attachment"]'
        ).length;

      const beforeAtt = countAttachments();
      const dt = buildFiles();
      if (dt.files.length > 0) {
        let attached = false;
        const fileInputs = Array.from(document.querySelectorAll('input[type="file"]'));
        const imgInput = fileInputs.find((inp) => !inp.accept || inp.accept.includes('image') || inp.accept === '*') || fileInputs[0];
        if (imgInput) {
          try {
            imgInput.files = dt.files;
            imgInput.dispatchEvent(new Event('input', { bubbles: true }));
            imgInput.dispatchEvent(new Event('change', { bubbles: true }));
            await new Promise((r) => setTimeout(r, 1500));
            if (countAttachments() > beforeAtt) attached = true;
          } catch (_) {}
        }

        if (!attached) {
          try {
            inputEl.focus();
            const dt2 = buildFiles();
            const pasteEvt = new ClipboardEvent('paste', {
              bubbles: true,
              cancelable: true,
              clipboardData: dt2
            });
            inputEl.dispatchEvent(pasteEvt);
            await new Promise((r) => setTimeout(r, 1800));
          } catch (_) {}
        }

        for (let w = 0; w < 18; w += 1) {
          const uploadingSpinner = document.querySelector('[role="progressbar"], .animate-spin');
          const sendBtnCheck = document.querySelector('button[data-testid="send-button"]');
          if (w >= 2 && !uploadingSpinner && (!sendBtnCheck || !sendBtnCheck.disabled)) break;
          await new Promise((r) => setTimeout(r, 600));
        }

        markAndRecordExistingImgs();
      }
    }

    inputEl.scrollIntoView({ block: 'center' });
    inputEl.focus();
    if (inputEl.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      if (setter) setter.call(inputEl, promptText);
      else inputEl.value = promptText;
      inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, data: promptText, inputType: 'insertText' }));
    } else {
      try {
        document.execCommand('selectAll', false, null);
        document.execCommand('insertText', false, promptText);
      } catch (_) {
        inputEl.textContent = promptText;
      }
      inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, data: promptText, inputType: 'insertText' }));
    }

    await new Promise((r) => setTimeout(r, 300));

    const sendBtn =
      document.querySelector('button[data-testid="send-button"]') ||
      document.querySelector('button[aria-label*="Send"]') ||
      document.querySelector('button[aria-label*="发送"]');
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
    } else {
      inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    }

    if (hasRefs) {
      await new Promise((r) => setTimeout(r, 1400));
      document.querySelectorAll('[data-message-author-role="user"] img, [data-turn="user"] img, form img').forEach((img) => {
        const s = img.currentSrc || img.src || '';
        if (s) beforeSrcSet.add(s);
        try { img.dataset.veloxPreSend = '1'; } catch (_) {}
      });
    }

    return { ok: true, beforeSrcs: Array.from(beforeSrcSet), beforeAssistantCount };
  } catch (err) {
    return { ok: false, reason: String(err) };
  }
}

// Step 2：兼容 ChatGPT 2025/2026 新版图像卡片 DOM，严格排除用户垫图，并同步提取带 Cookie 的高清 dataUrl 防止主进程 403！
async function inspectChatGptLatestImageInPage(beforeSrcsList, beforeAssistantCount = 0, allowWhileGenerating = false, refFingerprints = []) {
  try {
    const beforeSet = new Set(Array.isArray(beforeSrcsList) ? beforeSrcsList : []);
    const curText = ((document.body && document.body.innerText) || '').toLowerCase();
    if (curText.includes('verify you are human') || curText.includes('验证您是真人')) {
      return { status: 'error', isAuthError: true, reason: '触发人机验证（请点开窗口手动通过）' };
    }
    if (
      curText.includes('reached your limit') ||
      curText.includes('too many requests') ||
      curText.includes('image generation limit') ||
      curText.includes('额度已用完') ||
      curText.includes('请求过多')
    ) {
      return { status: 'error', isQuotaError: true, reason: 'ChatGPT 账号额度已用完或触发限流' };
    }

    // 1) 收集所有用户气泡 / 输入框 / 附件区内的垫图 URL（彻底防误抓垫图）
    const userTurnImgs = new Set();
    document.querySelectorAll('[data-message-author-role="user"] img, [data-turn="user"] img, form img, [data-testid*="attachment"] img, [data-testid*="composer"] img').forEach((uImg) => {
      const us = uImg.currentSrc || uImg.src || '';
      if (us) userTurnImgs.add(us);
    });

    const isInsideUserOrComposer = (el) => {
      if (el.closest('[data-message-author-role="user"], [data-turn="user"], form, [data-testid*="attachment"], [data-testid*="composer"], header, nav, aside')) {
        return true;
      }
      // 关键修复：ChatGPT 新版常把用户上传的垫图渲染在 <article> 内、[data-message-author-role="user"] 的兄弟节点中！
      const turnEl = el.closest('article, [data-testid^="conversation-turn-"]');
      if (turnEl) {
        if (turnEl.getAttribute('data-turn') === 'user') return true;
        if (turnEl.querySelector('[data-message-author-role="user"]')) return true;
      }
      return false;
    };

    const isImgVisuallyRefInPage = (imgEl) => {
      if (!Array.isArray(refFingerprints) || refFingerprints.length === 0) return false;
      try {
        const c = document.createElement('canvas');
        c.width = 32;
        c.height = 32;
        const cctx = c.getContext('2d', { willReadFrequently: true });
        cctx.drawImage(imgEl, 0, 0, 32, 32);
        const rgba = cctx.getImageData(0, 0, 32, 32).data;
        for (let ri = 0; ri < refFingerprints.length; ri += 1) {
          const refFp = refFingerprints[ri];
          if (!Array.isArray(refFp) || refFp.length !== 1024) continue;
          let sumAll = 0;
          let changedCnt = 0;
          let sumCenter = 0;
          let centerCnt = 0;
          for (let y = 0; y < 32; y += 1) {
            for (let x = 0; x < 32; x += 1) {
              const idx = y * 32 + x;
              const p = idx * 4;
              const g = Math.round(rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114);
              const d = Math.abs(g - refFp[idx]);
              sumAll += d;
              if (d > 18) changedCnt += 1;
              if (y >= 6 && y < 26 && x >= 5 && x < 27) {
                sumCenter += d;
                centerCnt += 1;
              }
            }
          }
          const fullMad = sumAll / 1024;
          const centerMad = centerCnt > 0 ? (sumCenter / centerCnt) : fullMad;
          const changedRatio = changedCnt / 1024;
          if (fullMad < 12.0 && centerMad < 15.0 && changedRatio < 0.16) return true;
        }
      } catch (_) {}
      return false;
    };

    // 2) 扫描所有非用户会话轮次与新版图像生成卡片（不再局限于 [data-message-author-role="assistant"] 子树）
    const allTurnEls = Array.from(new Set(Array.from(document.querySelectorAll(
      'article, [data-testid^="conversation-turn-"], [data-turn="assistant"], [data-message-author-role="assistant"]'
    )))).filter((el) => {
      if (el.getAttribute('data-turn') === 'user') return false;
      if (el.getAttribute('data-message-author-role') === 'user') return false;
      if (el.querySelector && el.querySelector('[data-message-author-role="user"]')) return false;
      return true;
    });

    const imgSet = new Set();
    allTurnEls.forEach((turn) => {
      turn.querySelectorAll('img').forEach((im) => imgSet.add(im));
    });
    document.querySelectorAll('main img, [class*="imagegen"] img, img[alt*="Generated" i], img[alt*="生成"]').forEach((im) => {
      if (!isInsideUserOrComposer(im)) imgSet.add(im);
    });
    const scopeImgs = Array.from(imgSet);

    const isStillGenerating = Boolean(
      document.querySelector('button[data-testid="stop-button"], button[aria-label*="Stop generating"], button[aria-label*="停止生成"]')
    );

    const getBlurPx = (st) => {
      const f = String(st?.filter || '');
      const m = f.match(/blur\(\s*([0-9.]+)px/i);
      return m ? parseFloat(m[1]) : 0;
    };

    const scoredCandidates = [];
    for (let i = 0; i < scopeImgs.length; i += 1) {
      const img = scopeImgs[i];
      const src = img.currentSrc || img.src || '';
      if (!src || beforeSet.has(src) || userTurnImgs.has(src)) continue;
      if (img.dataset && img.dataset.veloxPreSend === '1') continue;
      if (isInsideUserOrComposer(img)) continue;

      const altLow = String(img.alt || '').toLowerCase();
      if (/uploaded|attachment|已上传|附件|avatar|profile/.test(altLow)) continue;
      if (/avatar|favicon|profile|emoji|icon\/|\/icons\//i.test(src)) continue;
      if (!img.complete) continue;

      const st = window.getComputedStyle(img);
      if (st.display === 'none' || st.visibility === 'hidden') continue;
      const op = parseFloat(st.opacity || '1');
      if (Number.isFinite(op) && op <= 0.01) continue;

      const nw = img.naturalWidth || 0;
      const nh = img.naturalHeight || 0;
      const r = img.getBoundingClientRect();
      const bigEnough = (nw >= 256 && nh >= 256) || (r.width >= 180 && r.height >= 180);
      if (!bigEnough) continue;

      const looksLikeGenSrc =
        src.includes('oaiusercontent.com') ||
        src.includes('estuary') ||
        src.includes('backend-api/files') ||
        src.includes('backend-api/estuary') ||
        src.includes('openai.com') ||
        src.startsWith('blob:') ||
        src.startsWith('data:image/') ||
        nw >= 512;
      if (!looksLikeGenSrc) continue;

      const blurPx = getBlurPx(st);
      if (blurPx >= 3) continue;
      if (isImgVisuallyRefInPage(img)) {
        try { img.dataset.veloxPreSend = '1'; } catch (_) {}
        beforeSet.add(src);
        continue;
      }

      const isExplicitGenAlt = /generated|已生成|dall|image/i.test(altLow);
      const area = (nw || r.width) * (nh || r.height);
      const score = (isExplicitGenAlt ? 10000000 : 0) + area + i * 100;
      scoredCandidates.push({ img, src, nw, nh, score, blurPx, isExplicitGenAlt });
    }

    if (scoredCandidates.length === 0) {
      return {
        status: 'pending',
        debug: `imgs=${scopeImgs.length} before=${beforeSet.size} userImgs=${userTurnImgs.size} gen=${isStillGenerating}`
      };
    }

    const best = scoredCandidates[scoredCandidates.length - 1];
    if (isStillGenerating && !allowWhileGenerating) {
      if ((best.nw || 0) < 512) {
        return { status: 'pending', debug: `waiting_hd nw=${best.nw}` };
      }
      return {
        status: 'generating_preview',
        previewSrc: best.src,
        nw: best.nw,
        nh: best.nh
      };
    }

    const targetImg = best.img;
    const imgUrl = best.src;
    let extractedDataUrl = '';

    // 关键升级：直接在网页会话上下文内带 Cookie 拉取原图转 base64（彻底免疫主进程 ses.fetch 403 / Cloudflare 拦截！）
    if (imgUrl.startsWith('data:image/')) {
      extractedDataUrl = imgUrl;
    } else {
      try {
        const resp = await fetch(imgUrl, { credentials: 'include' });
        if (resp.ok) {
          const blob = await resp.blob();
          if (blob && blob.size >= 1500 && (!blob.type || blob.type.startsWith('image/') || blob.type === 'application/octet-stream')) {
            extractedDataUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(String(reader.result || ''));
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
          }
        }
      } catch (_) {}

      if (!extractedDataUrl && targetImg.naturalWidth >= 256 && targetImg.naturalHeight >= 256) {
        try {
          const c = document.createElement('canvas');
          c.width = targetImg.naturalWidth;
          c.height = targetImg.naturalHeight;
          const cctx = c.getContext('2d');
          cctx.drawImage(targetImg, 0, 0);
          const snap = c.toDataURL('image/png');
          if (snap && snap.length > 2000) extractedDataUrl = snap;
        } catch (_) {}
      }
    }

    return {
      status: 'ready',
      imageUrl: imgUrl.startsWith('http') ? imgUrl : '',
      dataUrl: extractedDataUrl,
      width: best.nw,
      height: best.nh
    };
  } catch (err) {
    return { status: 'error', reason: String(err) };
  }
}

async function openFreshChatOnEntry(entry) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 6500);
    entry.el.addEventListener(
      'did-finish-load',
      () => {
        clearTimeout(timer);
        setTimeout(resolve, 1400);
      },
      { once: true }
    );
    entry.el.loadURL('https://chatgpt.com/');
  });
}


async function resolveBridgeRefImagesForAccount(account, rawRefImages = []) {
  if (!Array.isArray(rawRefImages) || rawRefImages.length === 0) return [];
  const validItems = rawRefImages
    .filter((it) => it && (it.dataUrl || it.url))
    .slice(0, 4);
  if (validItems.length === 0) return [];
  if (!window.deskAPI?.fetchBridgeRefImages) return [];
  try {
    const musePartition = typeof getPartitionForAccount === 'function' ? getPartitionForAccount(account.id) : '';
    const res = await window.deskAPI.fetchBridgeRefImages({
      items: validItems,
      partitionName: musePartition
    });
    if (res && res.ok && Array.isArray(res.images)) {
      return res.images;
    }
  } catch (_) {}
  return [];
}

async function executeChatGptImageBridge(account, promptText, filename, excludedPoolIds = new Set(), options = {}) {
  const managedByQueue = Boolean(options?.managedByQueue);
  const cfg = state.chatgptBridge || {};
  const failOut = (reason, retryable = false, failedPoolId = '') =>
    managedByQueue ? { ok: false, retryable, reason, failedPoolId } : false;

  const effectiveSaveDir = (cfg.saveDir || state?.flowBridge?.saveDir || '').trim();
  if (!effectiveSaveDir) {
    appendBridgeLog(`⚠️ [${account.name}] 未设置本地保存目录，请点「🎨 生图桥接」或「⚡ 账号算力池」配置`);
    showToast(`⚠️ [${account.name}] 请先选择本地保存目录`, 4000);
    return failOut('未设置本地保存目录', false, '');
  }

  bridgeBusyAccounts.add(account.id);
  renderMiniDashboard();

  let selectedPoolAcc = null;
  let runnerKey = account.id;
  let runnerPartition = getChatGptPartition(account.id);
  let runnerLabel = account.name;

  const usePool = Boolean(cfg.useSharedPool) && Array.isArray(cfg.pool) && cfg.pool.length > 0;
  if (usePool) {
    selectedPoolAcc = pickAvailablePoolAccount(excludedPoolIds);
    if (!selectedPoolAcc && typeof window.pullAccountFromGooglePublicPool === 'function') {
      appendBridgeLog(`📥 [${account.name}] ChatGPT 专属号池暂无可用账号，尝试自动从「🌐 谷歌公用池」调取备选号注册/登录...`);
      const pulled = await window.pullAccountFromGooglePublicPool('chatgpt').catch(() => null);
      if (pulled && pulled.ok && pulled.slot) selectedPoolAcc = pulled.slot;
    }
    if (!selectedPoolAcc) {
      bridgeBusyAccounts.delete(account.id);
      const errMsg = '共享号池暂无可用账号（全部在冷却、忙碌或需验证）';
      if (!managedByQueue) {
        appendBridgeLog(`❌ [${account.name}] ${errMsg}`);
        bumpDailyStat('imgFail');
        triggerSystemAlert(`❌ 共享号池不可用 [${account.name}]`, errMsg, true);
        showToast(`❌ ${errMsg}`, 4500);
      }
      renderMiniDashboard();
      return failOut(errMsg, false, '');
    }
    poolBusyIds.add(selectedPoolAcc.id);
    runnerKey = `pool_${selectedPoolAcc.id}`;
    runnerPartition = getPoolPartition(selectedPoolAcc.id);
    runnerLabel = `${account.name}→号池:${selectedPoolAcc.name}`;
  }

  const safeFile = (filename || `${account.name}_${Date.now()}.png`).trim();
  appendBridgeLog(`🎨 [${runnerLabel}] 接单生图：${safeFile}（${promptText.slice(0, 32)}...）`);
  showToast(`🎨 [${runnerLabel}] 正在后台生图：${safeFile}`);

  let needFailoverRetry = false;
  const usedPoolId = selectedPoolAcc ? selectedPoolAcc.id : '';

  try {
    const entry = ensureChatGptWebviewByKey(runnerKey, runnerPartition);
    if (!entry.ready) {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 7000);
        entry.el.addEventListener(
          'did-finish-load',
          () => {
            clearTimeout(t);
            setTimeout(resolve, 1500);
          },
          { once: true }
        );
      });
    }

    // 🔄 自动开新聊天防卡顿、防串图
    const newChatEveryN = Math.max(0, Number(cfg.newChatEveryN ?? 5));
    const curCount = runnerImageCounts.get(runnerKey) || 0;
    if (newChatEveryN > 0 && curCount > 0 && curCount % newChatEveryN === 0) {
      appendBridgeLog(`🔄 [${runnerLabel}] 已连续生成 ${curCount} 张，自动开启新聊天防卡顿/防串图...`);
      await openFreshChatOnEntry(entry);
    }

    // Step 1: 自动补全生图指令前缀
    let finalPrompt = promptText;
    if (cfg.autoPrefixPrompt !== false) {
      const lowerP = finalPrompt.toLowerCase();
      const hasDrawIntent =
        finalPrompt.includes('生成一张') ||
        finalPrompt.includes('生成图片') ||
        finalPrompt.includes('画一张') ||
        finalPrompt.includes('请画') ||
        lowerP.includes('generate an image') ||
        lowerP.includes('create an image') ||
        lowerP.includes('draw ');
      if (!hasDrawIntent) {
        finalPrompt = `请生成一张图片：${finalPrompt}`;
      }
    }

    const rawRefs = Array.isArray(options?.refImages) ? options.refImages : [];
    let resolvedRefs = [];
    if (rawRefs.length > 0) {
      appendBridgeLog(`🖼️ [${runnerLabel}] 检测到 ${rawRefs.length} 张聊天框垫图，正在提取并上传至 ChatGPT...`);
      resolvedRefs = await resolveBridgeRefImagesForAccount(account, rawRefs);
      if (resolvedRefs.length > 0) {
        appendBridgeLog(`📎 [${runnerLabel}] 已就绪 ${resolvedRefs.length} 张参考垫图，即将带图生成`);
      } else {
        appendBridgeLog(`⚠️ [${runnerLabel}] 垫图下载失败，将自动降级为纯提示词生图`);
      }
    }
    const sendCode = `(${sendChatGptPromptInPage.toString()})(${JSON.stringify(finalPrompt)}, ${JSON.stringify(resolvedRefs)})`;
    const sendRes = await entry.el.executeJavaScript(sendCode, true);
    if (!sendRes || !sendRes.ok) {
      const errMsg = sendRes?.reason || '发送提示词失败';
      if (selectedPoolAcc && sendRes?.isAuthError) {
        selectedPoolAcc.status = 'auth_needed';
        await persist();
        renderBridgePoolList();
        window.deskAPI?.pushNotify?.({
          title: '🔐 共享号池触发登录验证墙',
          body: `账号 [${selectedPoolAcc.name}] 需要人工验证登录，已自动尝试切换其他号池账号`,
          eventType: 'poolAuth'
        }).catch(() => {});
      }
      if (managedByQueue) {
        appendBridgeLog(`⚠️ [${runnerLabel}] 发送受阻：${errMsg}`);
        return failOut(errMsg, true, usedPoolId);
      }
      if (selectedPoolAcc && sendRes?.isAuthError) {
        excludedPoolIds.add(selectedPoolAcc.id);
        appendBridgeLog(`⚠️ [${runnerLabel}] ${errMsg}，自动尝试切换下一个共享号...`);
        needFailoverRetry = true;
        return false;
      }
      appendBridgeLog(`❌ [${runnerLabel}] 发送失败：${errMsg}`);
      account.hasUnread = true;
      patchEntityRowDOM(account, false);
      bumpDailyStat('imgFail');
      triggerSystemAlert(`❌ 生图失败 [${account.name}]`, errMsg, true);
      showToast(`❌ [${account.name}] ${errMsg}`, 4500);
      return false;
    }

    appendBridgeLog(`⏳ [${runnerLabel}] 提示词已发给 ChatGPT，等待出图中...`);
    const beforeSrcs = Array.isArray(sendRes.beforeSrcs) ? [...sendRes.beforeSrcs] : [];
    const beforeAssistantCount = Number(sendRes.beforeAssistantCount || 0);
    const refFingerprints = resolvedRefs.length > 0 ? await buildRefImageFingerprints(resolvedRefs) : [];

    // Step 2: 主界面短轮询检测出图（兼容新版图像卡片 + 32x32 视觉指纹防误抓垫图 + 双通道抓图）
    let foundResult = null;
    let lastPreviewSrc = '';
    let stablePreviewHits = 0;
    let lastPollDebug = '';
    for (let step = 0; step < 72; step += 1) {
      await new Promise((r) => setTimeout(r, 2500));
      try {
        const curEntry = chatgptWebviewMap.get(runnerKey);
        if (!curEntry || !curEntry.el) continue;
        const allowEarly = stablePreviewHits >= 3;
        const pollCode = `(${inspectChatGptLatestImageInPage.toString()})(${JSON.stringify(beforeSrcs)}, ${beforeAssistantCount}, ${allowEarly}, ${JSON.stringify(refFingerprints)})`;
        const pollRes = await curEntry.el.executeJavaScript(pollCode, true);
        if (pollRes && pollRes.debug) lastPollDebug = pollRes.debug;
        if (pollRes && pollRes.status === 'generating_preview') {
          if (pollRes.previewSrc && pollRes.previewSrc === lastPreviewSrc) {
            stablePreviewHits += 1;
          } else {
            lastPreviewSrc = pollRes.previewSrc || '';
            stablePreviewHits = 1;
          }
          continue;
        }
        if (pollRes && pollRes.status === 'error') {
          if (selectedPoolAcc && (pollRes.isQuotaError || pollRes.isAuthError)) {
            if (pollRes.isQuotaError) {
              const cdHours = Math.max(0.5, Number(selectedPoolAcc.cooldownHours ?? 24));
              selectedPoolAcc.status = 'cooldown';
              selectedPoolAcc.cooldownUntil = Date.now() + cdHours * 60 * 60 * 1000;
            if (typeof window.markGoogleMasterCooling === 'function') window.markGoogleMasterCooling(selectedPoolAcc, 'chatgpt', selectedPoolAcc.cooldownUntil, 'ChatGPT 额度已达上限');
              appendBridgeLog(`🔄 [${runnerLabel}] ${pollRes.reason}，自动进入 ${cdHours} 小时冷却...`);
            } else {
              selectedPoolAcc.status = 'auth_needed';
              appendBridgeLog(`🔄 [${runnerLabel}] ${pollRes.reason}，标记为需验证...`);
            }
            await persist();
            renderBridgePoolList();
          }
          if (managedByQueue) {
            return failOut(pollRes.reason || 'ChatGPT 生成报错', true, usedPoolId);
          }
          if (selectedPoolAcc && (pollRes.isQuotaError || pollRes.isAuthError)) {
            excludedPoolIds.add(selectedPoolAcc.id);
            needFailoverRetry = true;
            return false;
          }
          appendBridgeLog(`❌ [${runnerLabel}] ${pollRes.reason}`);
          account.hasUnread = true;
          patchEntityRowDOM(account, false);
          bumpDailyStat('imgFail');
          triggerSystemAlert(`❌ 生图受阻 [${account.name}]`, pollRes.reason, true);
          showToast(`❌ [${account.name}] ${pollRes.reason}`, 4500);
          return false;
        }
        if (pollRes && pollRes.status === 'ready') {
          await new Promise((r) => setTimeout(r, 2000));
          const finalCode = `(${inspectChatGptLatestImageInPage.toString()})(${JSON.stringify(beforeSrcs)}, ${beforeAssistantCount}, true, ${JSON.stringify(refFingerprints)})`;
          const finalRes = await curEntry.el.executeJavaScript(finalCode, true).catch(() => null);
          let candRes = (finalRes && finalRes.status === 'ready' && (finalRes.dataUrl || finalRes.imageUrl)) ? finalRes : pollRes;

          // 🛡️ 终极像素指纹门禁：无论网页 DOM 如何变化，下载落盘前必须核验候选图不是上传的垫图！
          if (refFingerprints.length > 0 && candRes) {
            let checkDataUrl = candRes.dataUrl || '';
            if (!checkDataUrl && candRes.imageUrl && window.deskAPI?.fetchBridgeImageDataUrl) {
              const fetched = await window.deskAPI.fetchBridgeImageDataUrl({
                imageUrl: candRes.imageUrl,
                partitionName: runnerPartition
              }).catch(() => null);
              if (fetched && fetched.ok && fetched.dataUrl) {
                checkDataUrl = fetched.dataUrl;
                candRes = { ...candRes, dataUrl: checkDataUrl };
              }
            }
            if (checkDataUrl) {
              const candFp = await computeImageFingerprint32(checkDataUrl);
              const cmp = compareFingerprintWithRefs(candFp, refFingerprints);
              if (cmp.matched) {
                if (candRes.imageUrl && !beforeSrcs.includes(candRes.imageUrl)) beforeSrcs.push(candRes.imageUrl);
                if (pollRes.imageUrl && !beforeSrcs.includes(pollRes.imageUrl)) beforeSrcs.push(pollRes.imageUrl);
                lastPreviewSrc = '';
                stablePreviewHits = 0;
                appendBridgeLog(`🛡️ [${runnerLabel}] 拦截到误判的垫图（像素差异 ${cmp.fullMad.toFixed(1)}），已自动排除并继续等待新生成的图...`);
                continue;
              }
            }
          }
          foundResult = candRes;
          break;
        }
      } catch (_) {}
    }

    if (!foundResult) {
      const timeoutMsg = `等待出图超时（约 180 秒${lastPollDebug ? ' · ' + lastPollDebug : ''}）`;
      if (managedByQueue) {
        appendBridgeLog(`⚠️ [${runnerLabel}] ${timeoutMsg}，准备自动换号重试...`);
        return failOut(timeoutMsg, true, usedPoolId);
      }
      appendBridgeLog(`❌ [${runnerLabel}] ${timeoutMsg}，可点 🎨 GPT 顶部「⬇️ 保存当前图」补存`);
      account.hasUnread = true;
      patchEntityRowDOM(account, false);
      bumpDailyStat('imgFail');
      triggerSystemAlert(`⏳ 生图超时 [${account.name}]`, `文件 ${safeFile} 等待出图超时，请检查 ChatGPT 窗口`, true);
      showToast(`❌ [${account.name}] 等待出图超时，请点 🎨 GPT 查看`, 4500);
      return false;
    }

    // Step 3: 优先按任务自定义子目录（如 日期/需求者），否则按「日期 / 分组」自动分目录存图
    const subPath = String(options?.customSubPath || account?.customSubPath || '').trim()
      || (cfg.autoSubfolderByDateGroup ? `${getTodayKey()}/${getGroupName(account.groupId)}` : '');

    appendBridgeLog(`⬇️ [${runnerLabel}] 已检测到成品图，正在静默下载到本地...`);
    const saveRes = await window.deskAPI.saveChatGptImage({
      saveDir: effectiveSaveDir,
      subPath,
      filename: safeFile,
      imageUrl: foundResult.imageUrl || '',
      dataUrl: foundResult.dataUrl || '',
      partitionName: runnerPartition
    });

    if (!saveRes || !saveRes.ok) {
      const saveErr = saveRes?.message || '保存图片失败';
      if (managedByQueue) {
        return failOut(saveErr, true, usedPoolId);
      }
      appendBridgeLog(`❌ [${runnerLabel}] 保存失败：${saveErr}`);
      bumpDailyStat('imgFail');
      triggerSystemAlert(`❌ 保存失败 [${account.name}]`, saveErr, true);
      showToast(`❌ [${account.name}] 保存失败：${saveErr}`, 4500);
      return false;
    }

    runnerImageCounts.set(runnerKey, curCount + 1);
    if (selectedPoolAcc) {
      selectedPoolAcc.usedCount = Number(selectedPoolAcc.usedCount || 0) + 1;
      await persist();
      renderBridgePoolList();
    }
    bumpDailyStat('imgSuccess');

    const kb = saveRes.bytes ? ` (${Math.round(saveRes.bytes / 1024)} KB)` : '';
    appendBridgeLog(`✅ [${runnerLabel}] 已静默保存${kb}：${saveRes.filePath}`);
    showToast(`✅ [${account.name}] 已保存 ${saveRes.relativePath || saveRes.filename}`, 4200);

    if (account?.isBatchEngine) {
      if (typeof window.onVeloBatchTaskStatus === 'function') {
        window.onVeloBatchTaskStatus(account.batchTaskId, 'done', {
          filename: saveRes.filename,
          filePath: saveRes.filePath
        });
      }
    } else if (account?.isStudioWorkbench) {
      if (typeof window.onVeloWorkbenchResult === 'function') {
        window.onVeloWorkbenchResult({
          engine: 'ChatGPT',
          filename: saveRes.filename,
          filePath: saveRes.filePath,
          prompt: promptText,
          time: new Date().toLocaleTimeString('zh-CN', { hour12: false })
        });
      }
    } else if (cfg.autoReplyMuse !== false) {
      const delaySec = Math.max(0, Math.min(120, Number(cfg.syncDelaySeconds ?? 15)));
      if (delaySec > 0) {
        appendBridgeLog(`⏳ [${account.name}] 等待 ${delaySec} 秒让 Google Drive 完成云端同步...`);
        await new Promise((r) => setTimeout(r, delaySec * 1000));
      }
      const baseFolder = (cfg.driveFolderLink || '').trim() || cfg.saveDir || 'Google Drive 同步目录';
      const folderInfo = saveRes.subPath ? `${baseFolder} 的子目录「${saveRes.subPath}」` : baseFolder;
      const tpl =
        cfg.replyTemplate ||
        '图片已生成并同步到云端目录（{folder}），文件名：{filename}，请去该目录核对并继续下一步。';
      let replyMsg = tpl
        .replaceAll('{filename}', saveRes.filename)
        .replaceAll('{folder}', folderInfo);
      if (!tpl.includes('{folder}') && (cfg.driveFolderLink || '').trim()) {
        replyMsg += `（云端目录：${folderInfo}）`;
      }
      await sendDirectReplyToAccount(account, replyMsg, null, null, true);
      appendBridgeLog(`📨 [${account.name}] 已自动通知 Muse：${replyMsg}`);
    }
    return managedByQueue ? { ok: true } : true;
  } catch (err) {
    const errTxt = err.message || String(err);
    if (managedByQueue) {
      appendBridgeLog(`⚠️ [${runnerLabel}] 桥接异常：${errTxt}`);
      return failOut(errTxt, true, usedPoolId);
    }
    appendBridgeLog(`❌ [${runnerLabel}] 桥接异常：${errTxt}`);
    bumpDailyStat('imgFail');
    return false;
  } finally {
    if (selectedPoolAcc) poolBusyIds.delete(selectedPoolAcc.id);
    bridgeBusyAccounts.delete(account.id);
    if (!managedByQueue && needFailoverRetry) {
      setTimeout(() => {
        executeChatGptImageBridge(account, promptText, filename, excludedPoolIds);
      }, 1000);
    }
    renderMiniDashboard();
  }
}

chatgptGrabLatestBtn.addEventListener('click', async () => {
  if (!activeChatGptRunnerKey || !activeChatGptPartition) return;
  const cfg = state.chatgptBridge || {};
  if (!cfg.saveDir) {
    showToast('请先点顶栏「🎨 生图桥接」选择本地保存目录', 3600);
    return;
  }
  const entry = chatgptWebviewMap.get(activeChatGptRunnerKey);
  if (!entry || !entry.el) return;
  try {
    const code = `(${inspectChatGptLatestImageInPage.toString()})([])`;
    const res = await entry.el.executeJavaScript(code, true);
    if (!res || res.status !== 'ready') {
      showToast(res?.reason || '当前页面未检测到已生成的大图');
      return;
    }
    const rawInput = chatgptTestPromptInput.value.trim();
    const parts = rawInput.split(/[|｜]/);
    const baseName = activeChatGptAccount ? activeChatGptAccount.name : 'pool';
    const filename = (parts[1] || '').trim() || `${baseName}_${Date.now()}.png`;
    const subPath =
      cfg.autoSubfolderByDateGroup && activeChatGptAccount
        ? `${getTodayKey()}/${getGroupName(activeChatGptAccount.groupId)}`
        : cfg.autoSubfolderByDateGroup
          ? getTodayKey()
          : '';

    const saveRes = await window.deskAPI.saveChatGptImage({
      saveDir: cfg.saveDir,
      subPath,
      filename,
      imageUrl: res.imageUrl || '',
      dataUrl: res.dataUrl || '',
      partitionName: activeChatGptPartition
    });
    if (saveRes && saveRes.ok) {
      appendBridgeLog(`✅ [${activeChatGptLabel}] 手动保存当前图成功：${saveRes.filePath}`);
      showToast(`✅ 已保存 ${saveRes.relativePath || saveRes.filename} 到同步目录`, 3600);
    } else {
      showToast(saveRes?.message || '保存失败', 4000);
    }
  } catch (err) {
    showToast(`抓取失败：${err.message || err}`, 4000);
  }
});

// 🌐 全局生图等待区 + 自动换号重试(Auto-Failover) + 持久化 + 失败重跑（v0.16.13）
const globalDrawQueue = []; // Array<{ id, accountId, accountName, promptText, filename, retries, excludedPoolIds, createdAt }>
const runningDrawJobs = new Map(); // jobId -> job
const failedDrawTasks = []; // Array<{ id, accountId, accountName, promptText, filename, reason, failedAt }>
let activeDrawWorkers = 0;
let drawSchedulerTimer = null;
const MAX_DRAW_AUTO_RETRIES = 2;

function resolveAccountForDrawJob(job) {
  if (job?.accountId === 'studio-workbench') {
    return { id: 'studio-workbench', name: '自由创作台', groupId: 'studio', isStudioWorkbench: true };
  }
  if (job?.accountId === 'batch-engine' || String(job?.accountId || '').startsWith('batch-engine:')) {
    return {
      id: job.accountId,
      name: job.accountName || '批量引擎',
      groupId: 'batch',
      isBatchEngine: true,
      batchTaskId: job.batchTaskId || '',
      customSubPath: job.customSubPath || ''
    };
  }
  if (!job) return null;
  if (job.account && job.account.id) return job.account;
  const found = (state?.accounts || []).find(
    (a) => a.id === job.accountId || a.name === job.accountName
  );
  if (found) return found;
  return { id: job.accountId || 'unknown', name: job.accountName || '未知组员', groupId: 'ops-a' };
}

function serializeDrawJob(job) {
  return {
    id: job.id,
    accountId: job.accountId || job.account?.id || '',
    accountName: job.accountName || job.account?.name || '未知组员',
    promptText: job.promptText || '',
    filename: job.filename || '',
    retries: Number(job.retries || 0),
    excludedPoolIds: Array.isArray(job.excludedPoolIds) ? job.excludedPoolIds : [],
    refImages: Array.isArray(job.refImages) ? job.refImages.map((r) => ({ url: r.url || '', dataUrl: r.dataUrl || '' })) : [],
    batchTaskId: job.batchTaskId || '',
    customSubPath: job.customSubPath || '',
    createdAt: job.createdAt || Date.now()
  };
}

function persistDrawQueues() {
  try {
    if (!state) return;
    state.chatgptBridge = state.chatgptBridge || {};
    // 运行中的任务也一并持久化，防止崩溃/重启时丢单
    const allPending = [
      ...Array.from(runningDrawJobs.values()).map(serializeDrawJob),
      ...globalDrawQueue.map(serializeDrawJob)
    ];
    state.chatgptBridge.pendingQueue = allPending;
    state.chatgptBridge.failedTasks = failedDrawTasks.slice(0, 100);
    if (typeof persist === 'function') persist();
  } catch (_) {}
}

function restorePersistedDrawQueues() {
  try {
    const cfg = state?.chatgptBridge || {};
    if (Array.isArray(cfg.failedTasks) && cfg.failedTasks.length > 0) {
      failedDrawTasks.length = 0;
      cfg.failedTasks.forEach((f) => failedDrawTasks.push(f));
    }
    if (Array.isArray(cfg.pendingQueue) && cfg.pendingQueue.length > 0) {
      globalDrawQueue.length = 0;
      cfg.pendingQueue.forEach((p) => {
        if (!p || !p.promptText) return;
        globalDrawQueue.push({
          ...serializeDrawJob(p),
          retries: 0,
          excludedPoolIds: []
        });
      });
      if (globalDrawQueue.length > 0) {
        appendBridgeLog(`🔄 检测到上次未完成的 ${globalDrawQueue.length} 个生图任务，已自动恢复到等待区`);
        showToast(`🔄 已恢复 ${globalDrawQueue.length} 个未完成的生图任务，即将自动继续生成`, 4200);
        scheduleDrawQueuePump(3000);
      }
    }
    renderGlobalDrawQueueUI();
  } catch (_) {}
}

function getMaxDrawConcurrency() {
  const n = Number(state?.chatgptBridge?.maxConcurrency ?? 3);
  return Math.max(1, Math.min(20, Number.isFinite(n) ? Math.floor(n) : 3));
}

function renderGlobalDrawQueueUI() {
  const titleEl = document.getElementById('bridgeGlobalQueueTitle');
  const listEl = document.getElementById('bridgeGlobalQueueList');
  const failTitleEl = document.getElementById('bridgeFailedQueueTitle');
  const failListEl = document.getElementById('bridgeFailedQueueList');
  const retryAllBtn = document.getElementById('bridgeRetryAllFailedBtn');
  const maxC = getMaxDrawConcurrency();

  if (titleEl) {
    titleEl.textContent = `⏳ 全局生图等待区（已持久化）：运行中 ${activeDrawWorkers} / ${maxC} · 排队中 ${globalDrawQueue.length}`;
  }
  if (listEl) {
    if (globalDrawQueue.length === 0) {
      listEl.innerHTML = `<span class="muted">当前等待区空闲（并发上限 ${maxC} 个 ChatGPT 同时生图）</span>`;
    } else {
      listEl.innerHTML = globalDrawQueue
        .map((job, idx) => {
          const retryBadge = job.retries > 0 ? `<span style="color:#fbbf24;margin-left:4px;">[换号重试#${job.retries}]</span>` : '';
          return `<div style="padding:2px 0;border-bottom:1px dashed rgba(148,163,184,0.15);">#${idx + 1} <b>[${escapeHtml(job.accountName || job.account?.name || '')}]</b> ${escapeHtml(job.filename)}${retryBadge} — <span class="muted">${escapeHtml(job.promptText.slice(0, 34))}...</span></div>`;
        })
        .join('');
    }
  }

  if (failTitleEl) {
    failTitleEl.textContent = `❌ 失败任务区：${failedDrawTasks.length} 条`;
  }
  if (retryAllBtn) {
    retryAllBtn.disabled = failedDrawTasks.length === 0;
  }
  if (failListEl) {
    if (failedDrawTasks.length === 0) {
      failListEl.innerHTML = `<span class="muted">暂无失败任务</span>`;
    } else {
      failListEl.innerHTML = '';
      failedDrawTasks.forEach((ft) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 0;border-bottom:1px dashed rgba(248,113,113,0.22);';
        row.innerHTML = `
          <div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(ft.reason || '')}">
            <b>[${escapeHtml(ft.accountName || '')}]</b> ${escapeHtml(ft.filename || '')}
            <span style="color:#fca5a5;">— ${escapeHtml(ft.reason || '生成失败')}</span>
          </div>
          <div style="display:flex;gap:4px;flex-shrink:0;">
            <button type="button" class="btn-secondary xs-btn failed-retry-one-btn" style="padding:1px 6px;font-size:11px;">🔁 重跑</button>
            <button type="button" class="btn-ghost xs-btn failed-del-one-btn" style="padding:1px 5px;font-size:11px;">✕</button>
          </div>
        `;
        row.querySelector('.failed-retry-one-btn')?.addEventListener('click', () => {
          retrySingleFailedDrawTask(ft.id);
        });
        row.querySelector('.failed-del-one-btn')?.addEventListener('click', () => {
          const i = failedDrawTasks.findIndex((x) => x.id === ft.id);
          if (i !== -1) failedDrawTasks.splice(i, 1);
          persistDrawQueues();
          renderGlobalDrawQueueUI();
        });
        failListEl.appendChild(row);
      });
    }
  }
}

function retrySingleFailedDrawTask(taskId) {
  const idx = failedDrawTasks.findIndex((x) => x.id === taskId);
  if (idx === -1) return;
  const ft = failedDrawTasks.splice(idx, 1)[0];
  globalDrawQueue.push({
    id: `dq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    accountId: ft.accountId,
    accountName: ft.accountName,
    promptText: ft.promptText,
    filename: ft.filename,
    refImages: ft.refImages || [],
    batchTaskId: ft.batchTaskId || '',
    customSubPath: ft.customSubPath || '',
    retries: 0,
    excludedPoolIds: [],
    createdAt: Date.now()
  });
  persistDrawQueues();
  appendBridgeLog(`🔁 [${ft.accountName}] 手动重跑失败任务：${ft.filename}`);
  showToast(`🔁 已将「${ft.filename}」重新加入等待区`);
  scheduleDrawQueuePump(150);
}

function retryAllFailedDrawTasks() {
  if (failedDrawTasks.length === 0) {
    showToast('当前没有失败任务需要重跑');
    return;
  }
  const count = failedDrawTasks.length;
  while (failedDrawTasks.length > 0) {
    const ft = failedDrawTasks.shift();
    globalDrawQueue.push({
      id: `dq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      accountId: ft.accountId,
      accountName: ft.accountName,
      promptText: ft.promptText,
      filename: ft.filename,
      refImages: ft.refImages || [],
      batchTaskId: ft.batchTaskId || '',
      customSubPath: ft.customSubPath || '',
      retries: 0,
      excludedPoolIds: [],
      createdAt: Date.now()
    });
  }
  persistDrawQueues();
  appendBridgeLog(`🔁 已一键将 ${count} 个失败任务重新放回等待区`);
  showToast(`🔁 已重跑 ${count} 个失败任务`, 3500);
  scheduleDrawQueuePump(150);
}

function scheduleDrawQueuePump(delayMs = 150) {
  renderGlobalDrawQueueUI();
  if (drawSchedulerTimer) return;
  drawSchedulerTimer = setTimeout(() => {
    drawSchedulerTimer = null;
    pumpGlobalDrawQueue();
  }, delayMs);
}

function pumpGlobalDrawQueue() {
  const cfg = state?.chatgptBridge || {};
  const maxC = getMaxDrawConcurrency();
  const usePool = Boolean(cfg.useSharedPool) && Array.isArray(cfg.pool) && cfg.pool.length > 0;

  while (activeDrawWorkers < maxC && globalDrawQueue.length > 0) {
    // 找一个当前有可用号池账号（且未全部排除）的任务
    let pickIdx = -1;
    if (usePool) {
      pickIdx = globalDrawQueue.findIndex((j) => {
        const excl = new Set(j.excludedPoolIds || []);
        return !bridgeBusyAccounts.has(j.accountId) && Boolean(pickAvailablePoolAccount(excl));
      });
      if (pickIdx === -1) {
        pickIdx = globalDrawQueue.findIndex((j) => {
          const excl = new Set(j.excludedPoolIds || []);
          return Boolean(pickAvailablePoolAccount(excl));
        });
      }
      if (pickIdx === -1) {
        // 如果当前所有号池槽位都在忙，等待当前运行中的释放后再调度；若根本没有空闲且没有运行中的任务，说明全部号池都已不可用，弹出队首记入失败区
        if (activeDrawWorkers > 0) break;
        const stuckJob = globalDrawQueue.shift();
        const accObj = resolveAccountForDrawJob(stuckJob);
        const errMsg = '共享号池所有账号均不可用（冷却中或需登录验证）';
        failedDrawTasks.unshift({
          id: stuckJob.id,
          accountId: accObj.id,
          accountName: accObj.name,
          promptText: stuckJob.promptText,
          filename: stuckJob.filename,
          refImages: stuckJob.refImages || [],
          batchTaskId: stuckJob.batchTaskId || '',
          customSubPath: stuckJob.customSubPath || '',
          reason: errMsg,
          failedAt: getNowTimeStr()
        });
        bumpDailyStat('imgFail');
        appendBridgeLog(`❌ [${accObj.name}] ${stuckJob.filename} 最终失败：${errMsg}`);
        if (stuckJob.batchTaskId && typeof window.onVeloBatchTaskStatus === 'function') window.onVeloBatchTaskStatus(stuckJob.batchTaskId, 'failed', { note: errMsg });
        persistDrawQueues();
        continue;
      }
    } else {
      pickIdx = globalDrawQueue.findIndex((j) => !bridgeBusyAccounts.has(j.accountId));
      if (pickIdx === -1) pickIdx = 0;
    }

    const job = globalDrawQueue.splice(pickIdx, 1)[0];
    if (!job) break;

    const accObj = resolveAccountForDrawJob(job);
    activeDrawWorkers += 1;
    runningDrawJobs.set(job.id, job);
    persistDrawQueues();
    renderGlobalDrawQueueUI();

    (async () => {
      try {
        const exclSet = new Set(job.excludedPoolIds || []);
        const res = await executeChatGptImageBridge(accObj, job.promptText, job.filename, exclSet, {
          managedByQueue: true,
          refImages: job.refImages || [],
          customSubPath: job.customSubPath || ''
        });
        runningDrawJobs.delete(job.id);

        if (!res || !res.ok) {
          const reason = res?.reason || '生图失败';
          if (res?.failedPoolId && !job.excludedPoolIds.includes(res.failedPoolId)) {
            job.excludedPoolIds.push(res.failedPoolId);
          }

          // Auto-Failover：若可重试且未超过重试上限，且还有其他可用号（或非号池模式允许重试1次），自动换号放回队首重试
          const hasAltPool = usePool
            ? (cfg.pool || []).some(
                (p) =>
                  !job.excludedPoolIds.includes(p.id) &&
                  p.status !== 'auth_needed' &&
                  !(p.cooldownUntil && p.cooldownUntil > Date.now())
              )
            : job.retries < 1;

          if (res?.retryable && job.retries < MAX_DRAW_AUTO_RETRIES && hasAltPool) {
            job.retries += 1;
            globalDrawQueue.unshift(job);
            appendBridgeLog(
              `🔄 [${accObj.name}] 自动换号重试（第 ${job.retries}/${MAX_DRAW_AUTO_RETRIES} 次）：${job.filename}（上次原因：${reason}）`
            );
            showToast(`🔄 [${accObj.name}] 正在自动换号重试：${job.filename}`, 3200);
          } else {
            failedDrawTasks.unshift({
              id: job.id,
              accountId: accObj.id,
              accountName: accObj.name,
              promptText: job.promptText,
              filename: job.filename,
              refImages: job.refImages || [],
              batchTaskId: job.batchTaskId || '',
              customSubPath: job.customSubPath || '',
              reason,
              failedAt: getNowTimeStr()
            });
            accObj.hasUnread = true;
            if (typeof patchEntityRowDOM === 'function') patchEntityRowDOM(accObj, false);
            bumpDailyStat('imgFail');
            appendBridgeLog(`❌ [${accObj.name}] 最终失败（已转入失败任务区可一键重跑）：${job.filename} — ${reason}`);
            if (job.batchTaskId && typeof window.onVeloBatchTaskStatus === 'function') window.onVeloBatchTaskStatus(job.batchTaskId, 'failed', { note: reason });
            triggerSystemAlert(`❌ 生图失败 [${accObj.name}]`, `${job.filename}：${reason}`, true);
            showToast(`❌ [${accObj.name}] ${job.filename} 失败，可在桥接弹窗一键重跑`, 4500);
          }
        }
      } finally {
        runningDrawJobs.delete(job.id);
        activeDrawWorkers = Math.max(0, activeDrawWorkers - 1);
        persistDrawQueues();
        renderGlobalDrawQueueUI();
        if (globalDrawQueue.length > 0) {
          scheduleDrawQueuePump(1500);
        }
      }
    })();
  }
  renderGlobalDrawQueueUI();
}

function enqueueGlobalDrawTask(account, promptText, filename, refImages = [], extra = {}) {
  const maxC = getMaxDrawConcurrency();
  const cleanRefs = Array.isArray(refImages) ? refImages.slice(0, 4) : [];
  globalDrawQueue.push({
    id: `dq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    accountId: account.id,
    accountName: account.name,
    promptText,
    filename,
    refImages: cleanRefs,
    batchTaskId: extra?.batchTaskId || account?.batchTaskId || '',
    customSubPath: extra?.customSubPath || account?.customSubPath || '',
    retries: 0,
    excludedPoolIds: [],
    createdAt: Date.now()
  });
  persistDrawQueues();
  const refTag = cleanRefs.length > 0 ? ` [含${cleanRefs.length}张垫图]` : '';
  appendBridgeLog(
    `📥 [${account.name}] 任务已进入等待区（当前运行 ${activeDrawWorkers}/${maxC}，排队第 ${globalDrawQueue.length} 位）：${filename}${refTag}`
  );
  scheduleDrawQueuePump(150);
}

function parseAllDrawCommandsFromMessage(incomingMsg, tag, accountName) {
  const text = String(incomingMsg || '');
  if (!tag || !text.includes(tag)) return [];

  // 转义正则特殊字符（如 [生图] -> \[生图\]）
  const escapedTag = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // 严格匹配：tag 必须位于消息开头、换行后、冒号后或常见列表符后（避免在普通句子中间“要我发一条 [生图] 吗？”误触发）
  const tagRegex = new RegExp(`(?:^|[\\r\\n]|[:：]\\s*|(?:^|[\\r\\n])\\s*(?:[-*•]|\\d+[.、)])\\s*)${escapedTag}`, 'g');

  const matchIndices = [];
  let m;
  while ((m = tagRegex.exec(text)) !== null) {
    const tagStart = m.index + m[0].lastIndexOf(tag);
    matchIndices.push(tagStart);
  }
  if (matchIndices.length === 0) return [];

  const tasks = [];
  for (let i = 0; i < matchIndices.length; i += 1) {
    const startPos = matchIndices[i] + tag.length;
    const endPos = i + 1 < matchIndices.length ? matchIndices[i + 1] : text.length;
    const rawSeg = text.slice(startPos, endPos).trim();
    if (!rawSeg) continue;

    // 必须包含竖线分隔符 | 或 ｜，且后面已完整输出图片后缀（.png/.jpg/.jpeg/.webp）
    // 这样既能彻底防止 Muse 正在逐字流式输出时抓到半截提示词，也能 100% 杜绝日常聊天提到 [生图] 时误触发
    const pipeMatch = rawSeg.match(/([\s\S]+?)[|｜]\s*([^\r\n]+?\.(?:png|jpg|jpeg|webp))/i);
    if (!pipeMatch) continue;

    const promptText = (pipeMatch[1] || '').trim();
    if (!promptText || promptText.length < 8) continue;

    let rawFn = (pipeMatch[2] || '').trim();
    rawFn = rawFn.replace(/[\\/:*?"<>|]/g, '_');
    rawFn = rawFn.replace(/\s+\.(png|jpg|jpeg|webp)$/i, '.$1').replace(/\s+/g, '_').replace(/[. ]+$/, '');
    if (!/\.(png|jpg|jpeg|webp)$/i.test(rawFn)) {
      rawFn += '.png';
    }
    if (!rawFn || rawFn.length < 5) continue;

    tasks.push({ promptText, filename: rawFn });
  }
  return tasks;
}

async function evaluateChatGptBridgeForAccount(account, incomingMsg, refImages = []) {
  const cfg = state?.chatgptBridge;
  if (!cfg || !cfg.enabled || !incomingMsg) return;
  const tag = (cfg.triggerTag || '[生图]').trim();
  if (!tag || !incomingMsg.includes(tag)) return;

  const tasks = parseAllDrawCommandsFromMessage(incomingMsg, tag, account.name);
  if (tasks.length === 0) return;

  const cleanRefs = Array.isArray(refImages) ? refImages.slice(0, 4) : [];
  let enqueuedCount = 0;
  for (const t of tasks) {
    const dedupeKey = `${account.id}:${t.filename}:${t.promptText.slice(0, 40)}`;
    if (processedBridgeKeys.has(dedupeKey)) continue;
    processedBridgeKeys.add(dedupeKey);

    enqueueGlobalDrawTask(account, t.promptText, t.filename, cleanRefs);
    enqueuedCount += 1;
  }

  if (enqueuedCount > 1) {
    showToast(`📥 [${account.name}] 一次识别到 ${enqueuedCount} 个生图任务，已全部加入等待区并行调度`, 4000);
  }
}

// 桥接设置弹窗事件
openBridgeBtn.addEventListener('click', () => {
  const cfg = state.chatgptBridge || {};
  bridgeEnabledToggle.checked = Boolean(cfg.enabled);
  bridgeSaveDirInput.value = cfg.saveDir || '';
  bridgeDriveFolderLinkInput.value = cfg.driveFolderLink || '';
  bridgeSyncDelayInput.value = String(cfg.syncDelaySeconds ?? 15);
  bridgeNewChatEveryNInput.value = String(cfg.newChatEveryN ?? 5);
  bridgeTriggerTagInput.value = cfg.triggerTag || '[生图]';
  const maxConcEl = document.getElementById('bridgeMaxConcurrencyInput');
  if (maxConcEl) maxConcEl.value = String(cfg.maxConcurrency ?? 3);
  renderGlobalDrawQueueUI();
  bridgeAutoSubfolderToggle.checked = Boolean(cfg.autoSubfolderByDateGroup);
  bridgeSoundAlertToggle.checked = state.settings?.soundAlerts !== false;
  bridgeAutoPrefixToggle.checked = cfg.autoPrefixPrompt !== false;
  const refToggleEl = document.getElementById('bridgeAutoRefImageToggle');
  if (refToggleEl) refToggleEl.checked = cfg.autoRefImageFromChat !== false;
  bridgeAutoReplyToggle.checked = cfg.autoReplyMuse !== false;
  bridgeUseSharedPoolToggle.checked = Boolean(cfg.useSharedPool);
  bridgeReplyTemplateInput.value =
    cfg.replyTemplate || '图片已生成并同步到云端目录（{folder}），文件名：{filename}，请去该目录核对并继续下一步。';

  const fCfg = state.flowBridge || {};
  flowEnabledToggle.checked = Boolean(fCfg.enabled);
  flowUrlInput.value = fCfg.flowUrl || 'https://labs.google/fx/tools/flow';
  flowSaveDirInput.value = fCfg.saveDir || '';
  flowDriveFolderLinkInput.value = fCfg.driveFolderLink || '';
  flowImageTagInput.value = fCfg.imageTriggerTag || '[Flow生图]';
  flowVideoTagInput.value = fCfg.videoTriggerTag || '[Flow视频]';
  flowSyncDelayInput.value = String(fCfg.syncDelaySeconds ?? 15);
  flowAutoSubfolderToggle.checked = Boolean(fCfg.autoSubfolderByDateGroup);
  flowAutoReplyToggle.checked = fCfg.autoReplyMuse !== false;
  flowUseSharedPoolToggle.checked = Boolean(fCfg.useSharedPool);
  flowReplyTemplateInput.value =
    fCfg.replyTemplate || 'Google Flow {mediaType}已生成并同步到云端目录（{folder}），文件名：{filename}，请去该目录核对并继续下一步。';

  renderBridgePoolList();
  renderFlowPoolList();
  bridgeLogList.innerHTML = bridgeLogs.length
    ? bridgeLogs.map((l) => `<div>${escapeHtml(l)}</div>`).join('')
    : '暂无生图任务记录';
  bridgeModal.classList.remove('hidden');
});

bridgeSelectFolderBtn.addEventListener('click', async () => {
  const res = await window.deskAPI.selectFolder();
  if (res && res.ok && res.dirPath) {
    bridgeSaveDirInput.value = res.dirPath;
  }
});

bridgeClearLogBtn.addEventListener('click', () => {
  bridgeLogs.length = 0;
  bridgeLogList.textContent = '暂无生图任务记录';
});

bridgeCancelBtn.addEventListener('click', () => bridgeModal.classList.add('hidden'));

bridgeSaveBtn.addEventListener('click', async () => {
  const delayVal = Math.max(0, Math.min(120, parseInt(bridgeSyncDelayInput.value, 10) || 0));
  const newChatVal = Math.max(0, Math.min(50, parseInt(bridgeNewChatEveryNInput.value, 10) || 0));
  state.settings.soundAlerts = bridgeSoundAlertToggle.checked;
  state.chatgptBridge = {
    ...(state.chatgptBridge || {}),
    enabled: bridgeEnabledToggle.checked,
    saveDir: bridgeSaveDirInput.value.trim(),
    driveFolderLink: bridgeDriveFolderLinkInput.value.trim(),
    syncDelaySeconds: delayVal,
    newChatEveryN: newChatVal,
    autoSubfolderByDateGroup: bridgeAutoSubfolderToggle.checked,
    autoPrefixPrompt: bridgeAutoPrefixToggle.checked,
    autoRefImageFromChat: document.getElementById('bridgeAutoRefImageToggle') ? document.getElementById('bridgeAutoRefImageToggle').checked : true,
    useSharedPool: bridgeUseSharedPoolToggle.checked,
    pool: Array.isArray(state.chatgptBridge?.pool) ? state.chatgptBridge.pool : [],
    triggerTag: bridgeTriggerTagInput.value.trim() || '[生图]',
    maxConcurrency: Math.max(1, Math.min(20, parseInt(document.getElementById('bridgeMaxConcurrencyInput')?.value, 10) || 3)),
    autoReplyMuse: bridgeAutoReplyToggle.checked,
    replyTemplate:
      bridgeReplyTemplateInput.value.trim() ||
      '图片已生成并同步到云端目录（{folder}），文件名：{filename}，请去该目录核对并继续下一步。'
  };
  const flowDelayVal = Math.max(0, Math.min(120, parseInt(flowSyncDelayInput.value, 10) || 0));
  state.flowBridge = {
    ...(state.flowBridge || {}),
    enabled: flowEnabledToggle.checked,
    flowUrl: flowUrlInput.value.trim() || 'https://labs.google/fx/tools/flow',
    saveDir: flowSaveDirInput.value.trim(),
    driveFolderLink: flowDriveFolderLinkInput.value.trim(),
    imageTriggerTag: flowImageTagInput.value.trim() || '[Flow生图]',
    videoTriggerTag: flowVideoTagInput.value.trim() || '[Flow视频]',
    syncDelaySeconds: flowDelayVal,
    autoSubfolderByDateGroup: flowAutoSubfolderToggle.checked,
    useSharedPool: flowUseSharedPoolToggle.checked,
    pool: Array.isArray(state.flowBridge?.pool) ? state.flowBridge.pool : [],
    autoReplyMuse: flowAutoReplyToggle.checked,
    replyTemplate:
      flowReplyTemplateInput.value.trim() ||
      'Google Flow {mediaType}已生成并同步到云端目录（{folder}），文件名：{filename}，请去该目录核对并继续下一步。'
  };
  await persist();
  bridgeModal.classList.add('hidden');
  showToast('🎨 本地 ChatGPT 自动生图桥接配置已保存');
});

chatgptTestRunBtn.addEventListener('click', async () => {
  const targetAcc = activeChatGptAccount || state.accounts[0];
  if (!targetAcc) {
    showToast('请先添加至少一个组员');
    return;
  }
  const raw = chatgptTestPromptInput.value.trim();
  if (!raw) {
    showToast('请输入测试提示词，格式：提示词 | 文件名.png');
    return;
  }
  const parts = raw.split(/[|｜]/);
  const promptText = (parts[0] || '').trim();
  const filename = (parts[1] || '').trim() || `test_${Date.now()}.png`;
  await executeChatGptImageBridge(targetAcc, promptText, filename);
});


/* ================= 笔记本小屏收纳折叠（顶部工具栏 & 指挥调度栏） ================= */
function applyCollapsibleLayoutState() {
  const topCollapsed = state?.settings?.collapseTopTools !== false;
  topbarCollapsibleDrawer.classList.toggle('collapsed', topCollapsed);
  if (commanderTopbar) commanderTopbar.classList.toggle('is-compact', topCollapsed);
  toggleTopToolsBtn.textContent = topCollapsed ? '☰ 顶部菜单 ▸' : '☰ 收起菜单 ▾';

  const dispatchCollapsed = state?.settings?.collapseCommanderDispatch !== false;
  cmdDispatchBody.classList.toggle('collapsed', dispatchCollapsed);
  cmdDispatchCard.classList.toggle('is-collapsed', dispatchCollapsed);
  cmdScopeTabsWrap.classList.toggle('hidden', dispatchCollapsed);
  cmdDispatchCollapsedHint.classList.toggle('hidden', !dispatchCollapsed);
  toggleDispatchBtn.textContent = dispatchCollapsed ? '▸ 展开下发' : '▾ 收起';
}

markAllReadBtn.addEventListener('click', async () => {
  let clearedCount = 0;
  (state.accounts || []).forEach((acc) => {
    if (acc.hasUnread) {
      acc.hasUnread = false;
      clearedCount += 1;
    }
  });
  await persist();
  if (quickFilter === 'unread') {
    renderCommanderFeed();
  } else {
    (state.accounts || []).forEach((acc) => patchEntityRowDOM(acc, false));
    if (typeof renderGroups === 'function') renderGroups();
  }
  showToast(clearedCount > 0 ? `✓ 已将 ${clearedCount} 个组员标为已读并消除红框` : '当前没有未读红框提示');
});

toggleTopToolsBtn.addEventListener('click', async () => {
  state.settings.collapseTopTools = !Boolean(state.settings.collapseTopTools);
  applyCollapsibleLayoutState();
  await persist();
});

toggleDispatchBtn.addEventListener('click', async () => {
  state.settings.collapseCommanderDispatch = !Boolean(state.settings.collapseCommanderDispatch);
  applyCollapsibleLayoutState();
  await persist();
});

/* ================= 🌊 Google Flow 生图 & 视频自动抓取桥接（含独立共享账号池） ================= */
function getFlowPartition(accountId) {
  return `persist:flow_${accountId}`;
}

function getFlowPoolPartition(poolId) {
  const hit = (state?.flowBridge?.pool || []).find((x) => x.id === poolId);
  if (hit && hit.sharedPartition) return hit.sharedPartition;
  return `persist:flow_pool_${poolId}`;
}

function getEffectiveFlowSaveDir() {
  const fCfg = state?.flowBridge || {};
  const gCfg = state?.chatgptBridge || {};
  return (fCfg.saveDir || gCfg.saveDir || '').trim();
}

function getEffectiveFlowDriveLink() {
  const fCfg = state?.flowBridge || {};
  const gCfg = state?.chatgptBridge || {};
  return (fCfg.driveFolderLink || gCfg.driveFolderLink || '').trim();
}

function ensureFlowWebviewByKey(runnerKey, partition) {
  if (flowWebviewMap.has(runnerKey)) {
    return flowWebviewMap.get(runnerKey);
  }
  const flowUrl = (state?.flowBridge?.flowUrl && !state.flowBridge.flowUrl.includes('labs.google/fx/tools/flow') ? state.flowBridge.flowUrl : 'https://flow.google.com/').trim();
  const wv = document.createElement('webview');
  wv.setAttribute('src', flowUrl);
  wv.setAttribute('partition', partition);
  wv.setAttribute('allowpopups', 'true');
  wv.setAttribute('webpreferences', 'backgroundThrottling=no');

  const entry = { el: wv, ready: false, id: runnerKey, partition };
  flowWebviewMap.set(runnerKey, entry);
  webviewPoolEl.appendChild(wv);

  wv.addEventListener('did-finish-load', () => {
    entry.ready = true;
  });
  return entry;
}

function ensureFlowWebview(account) {
  return ensureFlowWebviewByKey(account.id, getFlowPartition(account.id));
}

function openFlowModalForRunner({ runnerKey, partition, title, memberAccount = null }) {
  activeFlowAccount = memberAccount;
  activeFlowRunnerKey = runnerKey;
  activeFlowPartition = partition;
  activeFlowLabel = title;

  flowModalTitle.textContent = title;
  flowModalPartition.textContent = `独立会话: ${partition}`;
  flowStatusBadge.textContent = '独立本地会话';
  flowTestPromptInput.value = '';

  const entry = ensureFlowWebviewByKey(runnerKey, partition);
  flowWebviewHost.innerHTML = '';
  flowWebviewHost.appendChild(entry.el);
  flowModal.classList.remove('hidden');
  setTimeout(() => {
    try {
      entry.el.style.height = '99.9%';
      requestAnimationFrame(() => { entry.el.style.height = '100%'; });
      const curU = typeof entry.el.getURL === 'function' ? String(entry.el.getURL() || '') : '';
      const flowUrl = (state?.flowBridge?.flowUrl && !state.flowBridge.flowUrl.includes('labs.google/fx/tools/flow') ? state.flowBridge.flowUrl : 'https://flow.google.com/').trim();
      if (!curU || curU === 'about:blank') entry.el.loadURL(flowUrl);
    } catch (_) {}
  }, 120);
}

function openMemberFlowModal(account) {
  openFlowModalForRunner({
    runnerKey: account.id,
    partition: getFlowPartition(account.id),
    title: `🌊 ${account.name} · 专属 Google Flow 工作台（生图 / 视频）`,
    memberAccount: account
  });
}

function closeMemberFlowModal() {
  if (activeFlowRunnerKey) {
    const entry = flowWebviewMap.get(activeFlowRunnerKey);
    if (entry && entry.el) webviewPoolEl.appendChild(entry.el);
  }
  activeFlowAccount = null;
  activeFlowRunnerKey = null;
  activeFlowPartition = '';
  flowModal.classList.add('hidden');
}

flowCloseBtn.addEventListener('click', closeMemberFlowModal);
document.getElementById('flowHomeBtn')?.addEventListener('click', () => {
  if (!activeFlowRunnerKey) return;
  const entry = flowWebviewMap.get(activeFlowRunnerKey);
  const flowUrl = (state?.flowBridge?.flowUrl && !state.flowBridge.flowUrl.includes('labs.google/fx/tools/flow') ? state.flowBridge.flowUrl : 'https://flow.google.com/').trim();
  if (entry && entry.el) entry.el.loadURL(flowUrl);
});
flowReloadBtn.addEventListener('click', () => {
  if (!activeFlowRunnerKey) return;
  const entry = flowWebviewMap.get(activeFlowRunnerKey);
  if (entry && entry.el) entry.el.reload();
});
flowCookieBtn.addEventListener('click', () => {
  if (!activeFlowRunnerKey || !activeFlowPartition) return;
  const entry = ensureFlowWebviewByKey(activeFlowRunnerKey, activeFlowPartition);
  openCookieImportModal(activeFlowLabel || 'Google Flow', activeFlowPartition, entry.el);
});

// 切换 Flow 账号分类时推荐默认冷却时长（免费号 24h，Pro/Ultra 3h）
flowPoolNewCategorySelect.addEventListener('change', () => {
  const cat = flowPoolNewCategorySelect.value;
  if (cat === 'Pro号' || cat === 'Ultra号') {
    flowPoolNewCooldownInput.value = '3';
  } else {
    flowPoolNewCooldownInput.value = '24';
  }
});

function renderFlowPoolList() {
  const pool = state?.flowBridge?.pool || [];
  const now = Date.now();
  if (pool.length === 0) {
    flowPoolList.innerHTML = `<div class="muted">暂无 Flow 共享池账号，可在下方单条添加或点「📊 批量导入号池」。</div>`;
    return;
  }
  flowPoolList.innerHTML = '';
  pool.forEach((p) => {
    if (!p.category) p.category = '免费号';
    if (!Number.isFinite(Number(p.cooldownHours)) || Number(p.cooldownHours) <= 0) p.cooldownHours = 24;

    const inCooldown = p.cooldownUntil && p.cooldownUntil > now;
    if (!inCooldown && p.status === 'cooldown') {
      p.status = 'available';
      p.cooldownUntil = 0;
    }
    const isBusy = flowPoolBusyIds.has(p.id);
    const statusText = isBusy
      ? '🌊 生成中'
      : inCooldown
        ? `⏳ 冷却 (${formatRemainingCooldown(p.cooldownUntil - now)})`
        : p.status === 'auth_needed'
          ? '⚠️ 需验证/登录'
          : '✅ 可用';

    const row = document.createElement('div');
    row.className = 'pool-item-row';
    const catCls = getPoolCatBadgeClass(p.category);
    row.innerHTML = `
      <div class="pool-item-info">
        <span class="pool-cat-badge ${catCls}">${escapeHtml(p.category)}</span>
        <strong class="pool-name-txt" title="点击「改名」可修改备注">${escapeHtml(p.name)}</strong>
        <span class="badge">${escapeHtml(statusText)}</span>
        <span class="muted">已出 ${Number(p.usedCount || 0)} 次</span>
        <label class="pool-cooldown-edit" title="该账号额度耗尽后的冷却小时数">
          <span>冷却</span>
          <input type="number" class="pool-inline-num pool-cd-input" min="0.5" max="168" step="0.5" value="${escapeHtml(p.cooldownHours)}" />
          <span>h</span>
        </label>
        <select class="pool-inline-select pool-cat-select" title="修改账号分类">
          <option value="免费号" ${p.category === '免费号' ? 'selected' : ''}>免费号</option>
          <option value="Pro号" ${p.category === 'Pro号' ? 'selected' : ''}>Pro号</option>
          <option value="Ultra号" ${p.category === 'Ultra号' ? 'selected' : ''}>Ultra号</option>
          <option value="其他" ${!['免费号', 'Pro号', 'Ultra号'].includes(p.category) ? 'selected' : ''}>其他</option>
        </select>
      </div>
      <div class="pool-item-actions">
        <button type="button" class="btn-secondary xs-btn pool-open-btn">打开窗口</button>
        ${inCooldown || p.status === 'auth_needed' ? '<button type="button" class="btn-ghost xs-btn pool-reset-btn">恢复可用</button>' : ''}
        <button type="button" class="btn-ghost xs-btn pool-rename-btn">改名</button>
        <button type="button" class="btn-danger xs-btn pool-del-btn">删除</button>
      </div>
    `;

    row.querySelector('.pool-cd-input').addEventListener('change', async (e) => {
      const val = Math.max(0.5, Math.min(168, parseFloat(e.target.value) || 24));
      e.target.value = String(val);
      p.cooldownHours = val;
      await persist();
      showToast(`已将 Flow 号「${p.name}」冷却时长设为 ${val} 小时`);
    });

    row.querySelector('.pool-cat-select').addEventListener('change', async (e) => {
      p.category = e.target.value;
      await persist();
      renderFlowPoolList();
      showToast(`已将 Flow 号「${p.name}」分类修改为「${p.category}」`);
    });

    row.querySelector('.pool-rename-btn').addEventListener('click', async () => {
      const nextName = window.showV166Prompt
        ? await window.showV166Prompt('修改 Flow 账号备注名称', p.name, '输入新备注名')
        : null;
      if (nextName && nextName.trim()) {
        p.name = nextName.trim();
        await persist();
        renderFlowPoolList();
      }
    });

    row.querySelector('.pool-proxy-input')?.addEventListener('change', async (e) => {
      p.proxy = String(e.target.value || '').trim();
      await persist();
      showToast(`已更新「${p.name}」独立代理`);
    });
    row.querySelector('.pool-chrome-btn')?.addEventListener('click', async () => {
      const flowUrl = (flowUrlInput?.value || state?.flowBridge?.flowUrl || 'https://labs.google/fx/tools/flow').trim();
      const res = await window.deskAPI.flowLaunchChrome({
        slotId: p.id,
        slotName: p.name,
        url: flowUrl,
        proxy: p.proxy || ''
      });
      showToast(res?.message || (res?.ok ? '已打开真实 Chrome' : '启动失败'), 4500);
    });
    row.querySelector('.pool-open-btn').addEventListener('click', () => {
      bridgeModal.classList.add('hidden');
      openFlowModalForRunner({
        runnerKey: `flow_pool_${p.id}`,
        partition: getFlowPoolPartition(p.id),
        title: `🌊 Flow 共享号池 · [${p.category}] ${p.name}`,
        memberAccount: null
      });
    });

    const resetBtn = row.querySelector('.pool-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', async () => {
        p.status = 'available';
        p.cooldownUntil = 0;
        await persist();
        renderFlowPoolList();
        showToast(`已将 Flow 共享号「${p.name}」恢复为可用状态`);
      });
    }

    row.querySelector('.pool-del-btn').addEventListener('click', async () => {
      const entry = flowWebviewMap.get(`flow_pool_${p.id}`);
      if (entry && entry.el && entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
      flowWebviewMap.delete(`flow_pool_${p.id}`);
      state.flowBridge.pool = state.flowBridge.pool.filter((x) => x.id !== p.id);
      await persist();
      renderFlowPoolList();
      showToast(`已移除 Flow 共享号「${p.name}」`);
    });

    flowPoolList.appendChild(row);
  });
}

flowPoolAddBtn.addEventListener('click', async () => {
  const category = flowPoolNewCategorySelect.value || '免费号';
  const defaultCd = category === 'Pro号' || category === 'Ultra号' ? 3 : 24;
  const cooldownHours = Math.max(0.5, Math.min(168, parseFloat(flowPoolNewCooldownInput.value) || defaultCd));
  const name =
    flowPoolNewNameInput.value.trim() ||
    `Flow-${String((state.flowBridge.pool || []).length + 1).padStart(2, '0')}`;
  const extraRaw = flowPoolNewCookieInput.value.trim();
  const isJsonCookie = extraRaw.startsWith('[') || extraRaw.startsWith('{');
  const proxyVal = isJsonCookie ? '' : extraRaw;
  const cookieRaw = isJsonCookie ? extraRaw : '';
  const id = `fp${Date.now()}`;
  const newAcc = { id, name, category, cooldownHours, proxy: proxyVal, chromeLoggedIn: false, status: 'available', cooldownUntil: 0, usedCount: 0 };

  state.flowBridge.pool = state.flowBridge.pool || [];
  state.flowBridge.pool.push(newAcc);

  let msg = `已添加 Flow 槽位「${name}」（${category} · 冷却 ${cooldownHours}h${proxyVal ? ` · 代理 ${proxyVal}` : ''}），请点「🌐 打开登录窗」完成首次登录`;
  if (cookieRaw) {
    const res = await window.deskAPI.importCookiesJson({
      partitionName: getFlowPoolPartition(id),
      cookiesJson: cookieRaw
    });
    msg =
      res && res.ok
        ? `✅ 已添加 Flow 号「${name}」（${category} · ${cooldownHours}h）并导入 Cookie`
        : `已添加 Flow 号「${name}」，但 Cookie 导入失败：${res?.message || ''}`;
  }

  flowPoolNewNameInput.value = '';
  flowPoolNewCookieInput.value = '';
  await persist();
  renderFlowPoolList();
  showToast(msg, 3800);
});

function pickAvailableFlowPoolAccount(excludeIds = new Set(), minCredits = 0) {
  const pool = state?.flowBridge?.pool || [];
  const now = Date.now();
  const avail = pool
    .filter((p) => {
      if (excludeIds.has(p.id)) return false;
      if (flowPoolBusyIds.has(p.id)) return false;
      if (p.disabled) return false;
      if (p.status === 'auth_needed' || p.status === 'login_failed' || p.status === 'banned') return false;
      if (p.cooldownUntil && p.cooldownUntil > now) return false;
      const effMin = Math.max(10, Number(minCredits) || 10);
      if (p.flowCredits !== undefined && p.flowCredits !== null && Number.isFinite(Number(p.flowCredits)) && Number(p.flowCredits) < effMin) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const ca = Number.isFinite(Number(a.flowCredits)) ? Number(a.flowCredits) : 25;
      const cb = Number.isFinite(Number(b.flowCredits)) ? Number(b.flowCredits) : 25;
      if (cb !== ca) return cb - ca;
      return Number(a.usedCount || 0) - Number(b.usedCount || 0);
    });
  return avail[0] || null;
}

// Tab 切换：ChatGPT 生图 vs Google Flow 生图/视频
tabBridgeGpt.addEventListener('click', () => {
  tabBridgeGpt.classList.add('active');
  tabBridgeFlow.classList.remove('active');
  paneBridgeGpt.classList.remove('hidden');
  paneBridgeFlow.classList.add('hidden');
});

tabBridgeFlow.addEventListener('click', () => {
  tabBridgeFlow.classList.add('active');
  tabBridgeGpt.classList.remove('active');
  paneBridgeFlow.classList.remove('hidden');
  paneBridgeGpt.classList.add('hidden');
});

flowSelectFolderBtn.addEventListener('click', async () => {
  const res = await window.deskAPI.selectFolder();
  if (res && res.ok && res.dirPath) {
    flowSaveDirInput.value = res.dirPath;
  }
});

// 页面内脚本：在 Google Flow 页面输入提示词并点击生成
async function sendFlowPromptInPage(promptText, refImages = [], minCreditsNeeded = 0, flowOpts = {}) {
  try {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const cleanTxt = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const isVis = (el) => {
      if (!el) return false;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return r.width > 8 && r.height > 8;
    };
    const hrefLower = (window.location.href || '').toLowerCase();
    const isAuthPage = () => {
      const curPath = String(window.location.pathname || '');
      const txt = (document.body && document.body.innerText) || '';
      const low = txt.toLowerCase();
      if ((window.location.href || '').toLowerCase().includes('accounts.google.com')) return true;
      if (/^\/about(\/|$)/i.test(curPath)) return true;
      if (txt.includes('使用 Google Flow 创建') || low.includes('create with google flow')) {
        const hasAvatar = Boolean(document.querySelector('flow-header-user-icon, div.header-user-button, img[src*="googleusercontent.com"]'));
        if (!hasAvatar) return true;
      }
      const hasInput = Boolean(document.querySelector('flow-rich-text-editor div.ProseMirror, textarea, [contenteditable="true"], [role="textbox"]'));
      if (hasInput) return false;
      return (
        low.includes('sign in with google') ||
        low.includes('sign in to continue') ||
        (low.includes('sign in') && !low.includes('new project')) ||
        (txt.includes('登录') && !txt.includes('新建项目'))
      );
    };

    if (hrefLower.includes('accounts.google.com') || isAuthPage()) {
      return { ok: false, isAuthError: true, reason: 'Flow 未登录（停在 /about 落地页或登录页，需重新登录）' };
    }

    // 🪙 Step 1：先实时读取 Flow 真实剩余点数（nzlxg RPC），积分不够立刻换号！
    let detectedCredits = null;
    let detectedRefreshAt = 0;
    try {
      const G = window.WIZ_global_data;
      if (G && G.SNlM0e) {
        const rpcUrl = `/_/AiSandboxAngularFrontend/data/batchexecute?rpcids=nzlxg&source-path=${encodeURIComponent(location.pathname || '/')}&bl=${encodeURIComponent(G.cfb2h || '')}&f.sid=${encodeURIComponent(G.FdrFJe || '')}&hl=en&_reqid=${100000 + Math.floor(Math.random() * 800000)}&rt=c`;
        const body = 'f.req=' + encodeURIComponent(JSON.stringify([[['nzlxg', '[]', null, 'generic']]])) + '&at=' + encodeURIComponent(G.SNlM0e) + '&';
        const resp = await fetch(rpcUrl, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8', 'x-same-domain': '1' }, body });
        const rtxt = await resp.text();
        const m = rtxt.match(/"nzlxg","\[(\d+),(?:\\.|[^"\\])*?\[(\d{9,11}),\d+\]\]"/) || rtxt.match(/"nzlxg","\[(\d+),/);
        if (m) {
          detectedCredits = Number(m[1]);
          if (m[2]) detectedRefreshAt = Number(m[2]) * 1000;
        }
      }
      if (detectedCredits === null) {
        const t = (document.body && document.body.innerText) || '';
        const cm = t.match(/(\d+)\s*(?:Google\s*Flow\s*)?(?:AI\s*)?(?:credits?|点数|點數|积分|積分)/i);
        if (cm) detectedCredits = Number(cm[1]);
      }
    } catch (_) {}

    const reqMin = Math.max(1, Number(minCreditsNeeded) || 2);
    if (detectedCredits !== null && detectedCredits < reqMin) {
      return {
        ok: false,
        isQuotaError: true,
        flowCredits: detectedCredits,
        nextRefreshAt: detectedRefreshAt,
        reason: `Flow 积分不足（当前仅剩 ${detectedCredits} 点，生成需至少 ${reqMin} 点）`
      };
    }

    const detectFlowAccountIssue = () => {
      const txt = (document.body && document.body.innerText) || '';
      if (/(not available in your country|isn't available|suspended|disabled|account has been|no access|无法使用|没有权限|账号受限|已停用|必须年满\s*18|必須年滿\s*18)/i.test(txt)) {
        return { isBanned: true, reason: '该谷歌账号无 Google Flow 权限或已被限制' };
      }
      if (/(out of credits|0 credits|no credits|insufficient credits|点数不足|积分不足|剩余\s*0\s*点|daily limit|quota exceeded)/i.test(txt)) {
        return { isQuotaError: true, flowCredits: 0, reason: '该账号 Google Flow 今日点数/额度已用完' };
      }
      return null;
    };

    const dismissFlowPopups = () => {
      const btns = Array.from(document.querySelectorAll('button, [role="button"]')).filter((el) => isVis(el) && !el.disabled);
      for (const b of btns) {
        const lbl = cleanTxt((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || ''));
        if (/^(我同意|同意|我知道了|知道了|下一步|继续|接受|跳过|close|got it|ok,\s*got it|hide|i agree|agree|continue|accept|dismiss|skip)$/i.test(lbl)) {
          try { b.click(); } catch (_) {}
        }
      }
    };

    // 🚪 Step 2：如果当前在 Flow 首页（不是 /project/ 项目编辑器），安全进入真正的 /project/ 编辑器
    // 严禁点击首页 Agent 搜索栏里的「+」上传附件图标（否则会反复弹出系统本地文件选择框！）
    const wantVideo = String(flowOpts?.mediaType || 'video') === 'video';
    const stripIconsText = (el) => {
      if (!el) return '';
      try {
        const clone = el.cloneNode(true);
        clone.querySelectorAll('mat-icon, .google-symbols, svg').forEach((n) => n.remove());
        return cleanTxt(clone.textContent || '');
      } catch (_) {
        return cleanTxt(el.innerText || el.textContent || '');
      }
    };
    const isInsideHomeSearchOrUpload = (el) => {
      if (!el) return true;
      const aria = cleanTxt((el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '') + ' ' + (el.getAttribute('mattooltip') || '')).toLowerCase();
      if (/(upload|attach|file|media|add image|add photo|上传|附件|添加文件|添加图片|上傳)/.test(aria)) return true;
      // 如果这个按钮和首页的输入框 / 搜索框在同一个直接容器里（比如 [ + ] 制作广告、短片、情绪板 [ -> ]），绝不能点它！
      const parentBox = el.closest('form, flow-prompt-box, [class*="prompt"], [class*="composer"], [class*="search"], [class*="input"]');
      if (parentBox && parentBox.querySelector('textarea, input, [contenteditable="true"], [role="textbox"]')) return true;
      return false;
    };
    const findRealEditor = () =>
      (/\/project\//.test(location.pathname)
        ? (document.querySelector('flow-rich-text-editor div.ProseMirror') ||
           document.querySelector('div.ProseMirror[contenteditable="true"]') ||
           Array.from(document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"]')).find((el) => isVis(el) && !el.disabled && el.getBoundingClientRect().width > 120))
        : null);

    if (!/\/project\//.test(location.pathname) || !findRealEditor()) {
      dismissFlowPopups();
      let clickedProjectsTab = false;
      let clickedQuickCard = false;
      let clickedNewProj = false;
      for (let i = 0; i < 36; i += 1) {
        if (/\/project\//.test(location.pathname) && findRealEditor()) break;
        const issue = detectFlowAccountIssue();
        if (issue) return { ok: false, ...issue };
        if (isAuthPage()) return { ok: false, isAuthError: true, reason: 'Google Flow 跳转到登录页' };

        if (i % 4 === 1) {
          dismissFlowPopups();
          const allButtons = Array.from(document.querySelectorAll('button, a, [role="button"], [role="tab"]')).filter((el) => isVis(el) && !el.disabled && !isInsideHomeSearchOrUpload(el));

          // 优先 1：仅匹配明确带有文字「新建项目 / 新增專案 / 新項目 / New project」的按钮（绝不盲点纯 + 图标！）
          const explicitNewProj = allButtons.find((el) => {
            const txt = stripIconsText(el);
            const aria = cleanTxt(el.getAttribute('aria-label') || '');
            return /(新建项目|新增專案|新項目|new project|create new project)/i.test(`${txt} ${aria}`);
          });
          if (explicitNewProj && !clickedNewProj) {
            clickedNewProj = true;
            try { explicitNewProj.scrollIntoView({ block: 'center' }); explicitNewProj.click(); } catch (_) {}
          } else if (!clickedProjectsTab) {
            // 优先 2：在 2026 新版 Flow 首页，先点「项目 / 專案 / Projects」标签（切过去立刻出现「+ 新建项目」按钮！）
            const projTab = allButtons.find((el) => {
              const txt = stripIconsText(el);
              return /^(项目|專案|projects)$/i.test(txt);
            });
            if (projTab) {
              clickedProjectsTab = true;
              try { projTab.scrollIntoView({ block: 'center' }); projTab.click(); } catch (_) {}
            } else if (!clickedQuickCard) {
              // 兜底：滚动页面并点击「生成影片 / 生成视频 / 生成图像」快捷卡片（不触碰任何 + 按钮）
              try { window.scrollBy(0, 320); } catch (_) {}
              const quickRe = wantVideo
                ? /(生成影片|生成视频|generate video|create video)/i
                : /(生成圖像|生成图像|生成图片|generate image|create image)/i;
              const qCard = Array.from(document.querySelectorAll('button, a, [role="button"], [class*="card"], [class*="tile"]'))
                .filter((el) => isVis(el) && !isInsideHomeSearchOrUpload(el))
                .find((el) => {
                  const t = stripIconsText(el);
                  return t.length > 0 && t.length <= 24 && quickRe.test(t);
                });
              if (qCard) {
                clickedQuickCard = true;
                try { qCard.scrollIntoView({ block: 'center' }); qCard.click(); } catch (_) {}
              }
            }
          } else if (clickedProjectsTab && !clickedNewProj && i >= 9) {
            // 已切到「项目/Projects」页：如果里面已有项目卡片（a[href*="/project/"]），或带有明确创建文字的按钮，进入它！
            const existingProjLink = document.querySelector('a[href*="/project/"]');
            if (existingProjLink && isVis(existingProjLink)) {
              clickedNewProj = true;
              try { existingProjLink.click(); } catch (_) {}
            } else {
              // 再次重试点击「新建项目」按钮（允许点击带新建文字或位于页头/列表顶部的 add_2 按钮，且严格排除输入容器）
              const retryBtn = allButtons.find((el) => {
                const txt = stripIconsText(el);
                return /(新建|新增|new project|create)/i.test(txt);
              });
              if (retryBtn) {
                clickedNewProj = true;
                try { retryBtn.click(); } catch (_) {}
              }
            }
          }
        }
        await sleep(500);
      }
    }

    // 🤖 Step 3：进入 /project/ 后，关闭默认开启的「Agent / 智能体」模式，恢复标准视频/图片参数栏！
    const findAgentChip = () =>
      document.querySelector('flow-agent-mode-toggle-chip') ||
      Array.from(document.querySelectorAll('button')).find((b) => isVis(b) && /^(\s*(smart_toy|bot|auto_awesome)\s*)?(agent|智能体|智能體|代理)\s*$/i.test(cleanTxt(b.textContent)));
    const isAgentOn = () => {
      const c = findAgentChip();
      if (!c) return false;
      const b = c.querySelector('button') || c;
      return c.classList.contains('checked') || b.classList.contains('checked') || b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true' || b.getAttribute('data-state') === 'on';
    };
    for (let aTry = 0; aTry < 3; aTry += 1) {
      const aPanel = document.querySelector('flow-agent-panel');
      if (aPanel && isVis(aPanel)) {
        const closeB = Array.from(aPanel.querySelectorAll('button')).find((b) => Array.from(b.querySelectorAll('mat-icon')).some((m) => /^(close|arrow_back|left_panel_close)$/.test(cleanTxt(m.textContent))));
        if (closeB) { try { closeB.click(); } catch (_) {} await sleep(450); }
      }
      if (isAgentOn()) {
        const c = findAgentChip();
        try { (c.querySelector('button') || c).click(); } catch (_) {}
        await sleep(500);
      } else {
        break;
      }
    }

    // 等待真正的编辑器挂载完成
    let inputEl = null;
    for (let w = 0; w < 20; w += 1) {
      inputEl = findRealEditor();
      if (inputEl) break;
      await sleep(400);
    }
    if (!inputEl) {
      const issue = detectFlowAccountIssue();
      if (issue) return { ok: false, ...issue };
      return { ok: false, isNavTimeout: true, reason: '未能从 Flow 首页进入项目编辑器（已自动切号重试）' };
    }

    // ⚙️ Step 4：打开 Flow 设置面板，严格剥离图标文字后切换「视频/图片」、模型、比例、时长与数量(x1)
    try {
      const settingsBtn = document.querySelector('button.settings-trigger-button') || document.querySelector('div.submit-controls button:not(.generate-icon-button)');
      if (settingsBtn && isVis(settingsBtn)) {
        const openPanel = async () => {
          let p = document.querySelector('.cdk-overlay-pane flow-prompt-box-settings, flow-prompt-box-settings');
          if (p && isVis(p)) return p;
          try { settingsBtn.click(); } catch (_) {}
          for (let k = 0; k < 12; k += 1) {
            await sleep(200);
            p = document.querySelector('.cdk-overlay-pane flow-prompt-box-settings, flow-prompt-box-settings');
            if (p && isVis(p)) return p;
          }
          return null;
        };
        let panel = await openPanel();
        if (panel) {
          const isToggleChecked = (t) =>
            t.classList.contains('mat-button-toggle-checked') ||
            t.querySelector('button')?.getAttribute('aria-checked') === 'true' ||
            t.querySelector('button')?.getAttribute('aria-pressed') === 'true';

          const OPTION_ICONS = {
            video: ['videocam'],
            image: ['image'],
            frames: ['crop_free'],
            ingredients: ['chrome_extension'],
            '9:16': ['crop_9_16', 'crop_portrait'],
            '16:9': ['crop_16_9', 'crop_landscape'],
            '1:1': ['crop_square'],
            '4:3': ['crop_landscape'],
            '3:4': ['crop_portrait']
          };
          const pickToggle = async (re, iconKey = '') => {
            const pNow = document.querySelector('.cdk-overlay-pane flow-prompt-box-settings, flow-prompt-box-settings') || panel;
            const toggles = Array.from(pNow.querySelectorAll('mat-button-toggle'));
            const wantIcons = iconKey ? (OPTION_ICONS[iconKey] || []) : [];
            const hit = toggles.find((el) => {
              if (wantIcons.length > 0) {
                const ic = cleanTxt(el.querySelector('mat-icon')?.textContent || '').toLowerCase();
                if (wantIcons.includes(ic)) return true;
              }
              return re.test(stripIconsText(el).replace(/\s+/g, ''));
            });
            if (hit && !isToggleChecked(hit)) {
              const b = hit.querySelector('button') || hit;
              if (!b.disabled && b.getAttribute('aria-disabled') !== 'true') {
                try { b.click(); } catch (_) {}
                await sleep(350);
              }
            }
          };

          // 1) 切模式：视频 vs 图片（优先按 mat-icon 图标名精确匹配，兼容中/繁/英全部语言！）
          await pickToggle(wantVideo ? /^(视频|影片|video|视讯)$/i : /^(图片|圖像|图像|image)$/i, wantVideo ? 'video' : 'image');
          await sleep(300);

          // 2) 切模型（先切模型再切比例/时长，防止切模型重置参数）
          const wantModel = String(flowOpts?.model || '').trim();
          if (wantModel) {
            const pNow = document.querySelector('.cdk-overlay-pane flow-prompt-box-settings, flow-prompt-box-settings') || panel;
            const mTrigger = pNow.querySelector('.model-select-trigger-content')?.closest('button')
              || Array.from(pNow.querySelectorAll('button')).find((b) => Array.from(b.querySelectorAll('mat-icon')).some((m) => cleanTxt(m.textContent) === 'arrow_drop_down'));
            if (mTrigger && isVis(mTrigger)) {
              const curKey = stripIconsText(mTrigger).toLowerCase().replace(/[^a-z0-9]+/g, '');
              const targetKey = wantModel.toLowerCase().replace(/[^a-z0-9]+/g, '');
              if (!curKey.includes(targetKey)) {
                try { mTrigger.click(); } catch (_) {}
                await sleep(400);
                const opts = Array.from(document.querySelectorAll('.cdk-overlay-container [role="menuitem"], .cdk-overlay-container [role="option"], .cdk-overlay-container flow-menu-item')).filter((el) => isVis(el) && !pNow.contains(el));
                const hitOpt = opts.find((o) => stripIconsText(o).toLowerCase().replace(/[^a-z0-9]+/g, '').includes(targetKey));
                if (hitOpt) {
                  try { (hitOpt.querySelector('button') || hitOpt).click(); } catch (_) {}
                  await sleep(350);
                } else {
                  try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); } catch (_) {}
                  await sleep(200);
                }
              }
            }
          }

          // 3) 切比例（优先按 crop_9_16 / crop_16_9 图标名精确点击，彻底解决生图变成 16:9 横图的问题！）
          const ratioStr = String(flowOpts?.ratio || '9:16');
          if (ratioStr.includes('16:9')) await pickToggle(/(16:9|横屏|橫屏|landscape)/i, '16:9');
          else if (ratioStr.includes('1:1')) await pickToggle(/(1:1|方形|square)/i, '1:1');
          else if (ratioStr.includes('4:5') || ratioStr.includes('3:4')) await pickToggle(/(3:4|4:5|竖屏|portrait)/i, '3:4');
          else if (ratioStr.includes('9:16')) await pickToggle(/(9:16|竖屏|豎屏|portrait)/i, '9:16');

          // 4) 视频模式下切时长与首尾帧/素材（按图标名 crop_free / chrome_extension 精确匹配）
          if (wantVideo) {
            if (flowOpts?.footage === '素材') await pickToggle(/^(素材|参考|ingredients?|references?)$/i, 'ingredients');
            else await pickToggle(/^(帧|幀|首尾帧|frames?)$/i, 'frames');

            const durMatch = String(flowOpts?.duration || '8秒').match(/(\d+)/);
            const wantSec = durMatch ? Number(durMatch[1]) : 8;
            const pNow = document.querySelector('.cdk-overlay-pane flow-prompt-box-settings, flow-prompt-box-settings') || panel;
            const slider = pNow.querySelector('input[type="range"]');
            if (slider && wantSec >= 3 && wantSec <= 15) {
              const readSliderSec = () => {
                const txt = stripIconsText(pNow);
                const m = txt.match(/(?:时长|時長|duration)\D{0,14}(\d+)\s*(?:秒|s\b|sec)/i);
                return m ? Number(m[1]) : null;
              };
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
              const minV = Number(slider.min) || 0;
              const maxV = Number(slider.max) || 15;
              const stepV = Math.max(1, Number(slider.step) || 1);
              for (let v = minV, guard = 0; v <= maxV && guard < 20; v += stepV, guard += 1) {
                if (readSliderSec() === wantSec) break;
                if (setter) setter.call(slider, String(v));
                else slider.value = String(v);
                slider.dispatchEvent(new Event('input', { bubbles: true }));
                slider.dispatchEvent(new Event('change', { bubbles: true }));
                await sleep(180);
              }
            } else {
              await pickToggle(new RegExp(`^${wantSec}(?:秒|s)$`, 'i'));
            }
          }

          // 5) 切生成数量为 x1（防止默认 x2 浪费双倍积分！）
          await pickToggle(/^x?1$/i);
          await sleep(220);

          // 6) 关闭设置面板
          for (let c = 0; c < 3; c += 1) {
            const pOpen = document.querySelector('.cdk-overlay-pane flow-prompt-box-settings, flow-prompt-box-settings');
            if (!pOpen || !isVis(pOpen)) break;
            if (c === 0) { try { settingsBtn.click(); } catch (_) {} }
            else { try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); } catch (_) {} }
            await sleep(300);
          }
        }
      }
    } catch (_) {}

    // 🖼️ Step 4.5：若携带参考垫图，静默注入到 Google Flow 上传框 / 粘贴槽位
    inputEl = findRealEditor() || inputEl;
    inputEl.scrollIntoView({ block: 'center' });
    inputEl.focus();

    if (Array.isArray(refImages) && refImages.length > 0) {
      const buildFlowDt = () => {
        const dt = new DataTransfer();
        for (let i = 0; i < refImages.length; i += 1) {
          const item = refImages[i];
          if (!item || !item.dataUrl || !item.dataUrl.includes(',')) continue;
          const b64 = item.dataUrl.split(',')[1];
          const bin = atob(b64);
          const arr = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k += 1) arr[k] = bin.charCodeAt(k);
          const f = new File([arr], item.name || `ref_${i + 1}.png`, { type: item.mimeType || 'image/png' });
          dt.items.add(f);
        }
        return dt;
      };
      const dt = buildFlowDt();
      if (dt.files.length > 0) {
        let fileInput = Array.from(document.querySelectorAll('input[type="file"]')).find(
          (inp) => !inp.accept || inp.accept.includes('image') || inp.accept === '*'
        ) || document.querySelector('input[type="file"]');
        if (fileInput) {
          try {
            fileInput.files = dt.files;
            fileInput.dispatchEvent(new Event('input', { bubbles: true }));
            fileInput.dispatchEvent(new Event('change', { bubbles: true }));
          } catch (_) {}
        } else {
          try {
            inputEl.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: buildFlowDt() }));
          } catch (_) {}
        }
        await sleep(3400);
      }
    }

    // 📍 Step 5（配合外部原生 Chromium 硬件键鼠输入）：把编辑器滚到可视区，清空旧词并返回坐标！
    inputEl = findRealEditor() || inputEl;
    if (!inputEl) {
      return { ok: false, isNavTimeout: true, reason: 'Flow 编辑器节点丢失' };
    }
    inputEl.scrollIntoView({ block: 'center', behavior: 'instant' });
    await sleep(160);
    const edRect = inputEl.getBoundingClientRect();
    return {
      ok: true,
      needsNativeInput: true,
      editorPoint: {
        x: Math.round(edRect.left + Math.min(edRect.width * 0.4, 160)),
        y: Math.round(edRect.top + edRect.height / 2)
      },
      flowCredits: detectedCredits,
      nextRefreshAt: detectedRefreshAt
    };
  } catch (err) {
    return { ok: false, reason: err.message || String(err) };
  }
}

// Flow 原生硬件键鼠提交后的收尾与确认函数（在真实 insertText + 原生鼠标点击生成按钮后校验）
async function prepareFlowNativeClickInPage(expectedPrompt) {
  try {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const cleanTxt = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const bareStr = (s) => String(s || '').replace(/\s+/g, '');
    const isVis = (el) => {
      if (!el) return false;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return r.width > 8 && r.height > 8;
    };
    const findRealEditor = () =>
      document.querySelector('flow-rich-text-editor div.ProseMirror') ||
      document.querySelector('div.ProseMirror[contenteditable="true"]') ||
      Array.from(document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"]')).find((el) => isVis(el) && !el.disabled && el.getBoundingClientRect().width > 120);

    const ed = findRealEditor();
    const curBare = bareStr(ed ? (ed.tagName === 'TEXTAREA' ? ed.value : ed.textContent) : '');
    const wantBare = bareStr(expectedPrompt);
    const promptPresent = curBare.length >= Math.min(8, wantBare.length) && curBare.includes(wantBare.slice(0, Math.min(18, wantBare.length)));

    const hasPromptNow = () => {
      const b = bareStr(ed ? (ed.tagName === 'TEXTAREA' ? ed.value : ed.textContent) : '');
      return b.length >= Math.min(8, wantBare.length) && b.includes(wantBare.slice(0, Math.min(18, wantBare.length)));
    };
    if (!promptPresent && ed) {
      ed.click();
      ed.focus();
      if (ed.tagName === 'TEXTAREA') {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        if (setter) setter.call(ed, expectedPrompt);
        else ed.value = expectedPrompt;
        ed.dispatchEvent(new InputEvent('input', { bubbles: true, data: expectedPrompt, inputType: 'insertText' }));
        ed.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(250);
      } else {
        try {
          const sel = window.getSelection();
          const range = document.createRange();
          range.selectNodeContents(ed);
          sel.removeAllRanges();
          sel.addRange(range);
          document.execCommand('delete', false, null);
          await sleep(100);
          document.execCommand('insertText', false, expectedPrompt);
          await sleep(300);
        } catch (_) {}
        if (!hasPromptNow()) {
          try {
            ed.focus();
            const dt = new DataTransfer();
            dt.setData('text/plain', expectedPrompt);
            ed.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
            await sleep(350);
          } catch (_) {}
        }
        if (!hasPromptNow()) {
          try {
            ed.focus();
            const p = ed.querySelector('p') || document.createElement('p');
            p.textContent = expectedPrompt;
            if (!p.parentNode) { ed.innerHTML = ''; ed.appendChild(p); }
            ed.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertText', data: expectedPrompt }));
            ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: expectedPrompt }));
            await sleep(350);
          } catch (_) {}
        }
      }
    }

    const finalBare = bareStr(ed ? (ed.tagName === 'TEXTAREA' ? ed.value : ed.textContent) : '');

    // 记录点击生成前的页面基线（所有已有 img / video / tile）
    const beforeSetFlow = new Set();
    document.querySelectorAll('img').forEach((img) => {
      const s = img.currentSrc || img.src || '';
      if (s) beforeSetFlow.add(s);
      try { img.dataset.veloxPreSend = '1'; } catch (_) {}
    });
    document.querySelectorAll('video, video source').forEach((v) => {
      const s = v.currentSrc || v.src || '';
      if (s) beforeSetFlow.add(s);
      try { v.dataset.veloxPreSend = '1'; } catch (_) {}
    });
    const beforePendingCnt = document.querySelectorAll('flow-pending-tile, mat-progress-spinner, [role="progressbar"]').length;
    const beforeTileCnt = document.querySelectorAll('flow-grid-tile-container, [data-tile-id], flow-media-tile').length;
    const beforeMainImgCnt = document.querySelectorAll('main img, flow-grid-tile-container img, [data-tile-id] img').length;

    const findGenBtn = () => {
      const direct = Array.from(document.querySelectorAll('button.generate-icon-button, flow-generate-icon-button button')).find(isVis);
      if (direct) return direct;
      const box = (ed && ed.closest('flow-prompt-box, form')) || document;
      const arrows = Array.from(box.querySelectorAll('mat-icon')).filter((m) => cleanTxt(m.textContent) === 'arrow_forward').map((m) => m.closest('button')).filter(isVis);
      if (arrows.length > 0) return arrows[arrows.length - 1];
      return null;
    };
    const isBtnReady = (b) => Boolean(b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !b.classList.contains('mat-mdc-button-disabled'));

    let genBtn = null;
    for (let g = 0; g < 16; g += 1) {
      genBtn = findGenBtn();
      if (isBtnReady(genBtn)) break;
      await sleep(300);
    }

    if (!genBtn || !isBtnReady(genBtn)) {
      return {
        ok: false,
        reason: `Flow 生成按钮不可点（框内字数:${finalBare.length}，按钮存在:${Boolean(genBtn)}）`
      };
    }

    genBtn.scrollIntoView({ block: 'center', behavior: 'instant' });
    await sleep(120);
    const br = genBtn.getBoundingClientRect();
    return {
      ok: true,
      btnPoint: { x: Math.round(br.left + br.width / 2), y: Math.round(br.top + br.height / 2) },
      beforeMedia: Array.from(beforeSetFlow),
      beforePendingCnt,
      beforeTileCnt,
      beforeMainImgCnt,
      editorLenBefore: finalBare.length
    };
  } catch (err) {
    return { ok: false, reason: err.message || String(err) };
  }
}

async function confirmFlowGenerationStartedInPage(baseline) {
  try {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const bareStr = (s) => String(s || '').replace(/\s+/g, '');
    const beforeSet = new Set(Array.isArray(baseline?.beforeMedia) ? baseline.beforeMedia : []);
    for (let i = 0; i < 20; i += 1) {
      await sleep(450);
      const txt = (document.body && document.body.innerText) || '';
      if (/(out of credits|0 credits|no credits|insufficient credits|点数不足|积分不足|daily limit|quota exceeded)/i.test(txt)) {
        return { started: false, isQuotaError: true, reason: 'Flow 提示积分不足或触达限流' };
      }
      if (/(not available in your country|suspended|disabled|unusual activity|异常活动|无法使用|没有权限)/i.test(txt)) {
        return { started: false, isBanned: true, reason: 'Flow 账号受限或触发异常活动提示' };
      }
      const curPending = document.querySelectorAll('flow-pending-tile, mat-progress-spinner, [role="progressbar"]').length;
      const curTiles = document.querySelectorAll('flow-grid-tile-container, [data-tile-id], flow-media-tile').length;
      const curMainImgs = Array.from(document.querySelectorAll('main img, flow-grid-tile-container img, [data-tile-id] img')).filter((img) => {
        const s = img.currentSrc || img.src || '';
        return s && !beforeSet.has(s) && !(img.dataset && img.dataset.veloxPreSend === '1');
      }).length;
      const curVids = Array.from(document.querySelectorAll('video')).filter((v) => {
        const s = v.currentSrc || v.src || v.querySelector('source')?.src || '';
        return s && !beforeSet.has(s);
      }).length;
      const ed = document.querySelector('flow-rich-text-editor div.ProseMirror') || document.querySelector('div.ProseMirror[contenteditable="true"]');
      const curEdLen = bareStr(ed ? ed.textContent : '').length;
      const hasPct = /\b\d{1,2}%\b/.test(txt);

      if (
        curPending > (baseline?.beforePendingCnt || 0) ||
        curTiles > (baseline?.beforeTileCnt || 0) ||
        curMainImgs > 0 ||
        curVids > 0 ||
        hasPct ||
        ((baseline?.editorLenBefore || 0) > 10 && curEdLen === 0)
      ) {
        return { started: true };
      }
    }
    const edNow = document.querySelector('flow-rich-text-editor div.ProseMirror') || document.querySelector('div.ProseMirror[contenteditable="true"]');
    const curEdLen = bareStr(edNow ? edNow.textContent : '').length;
    return {
      started: false,
      diag: `url=${location.pathname.slice(0, 28)} edLen=${curEdLen} tiles=${document.querySelectorAll('flow-grid-tile-container, [data-tile-id], flow-media-tile').length}`
    };
  } catch (err) {
    return { started: false, diag: err.message || String(err) };
  }
}

async function inspectFlowLatestMediaInPage(mediaType, beforeMediaList, refFingerprints = []) {
  try {
    // 铁律：绝不在非 /project/ 页面抓取任何图片/视频（彻底杜绝误抓历史项目封面！）
    if (!/\/project\//.test(String(window.location.pathname || ''))) {
      return { status: 'pending' };
    }
    const beforeSet = new Set(Array.isArray(beforeMediaList) ? beforeMediaList : []);
    // 检测新出现的单卡生成失败提示（优先报错，不再白等 150 秒）
    const failTileRe = /(生成失败|无法生成|未能生成|违反|政策限制|failed to generate|couldn['’]t generate|violat)/i;
    const tileEls = Array.from(document.querySelectorAll('flow-grid-tile-container, flow-pending-tile, [data-tile-id]'));
    for (const te of tileEls) {
      const ttxt = String(te.innerText || '').trim();
      if (ttxt && failTileRe.test(ttxt)) {
        return { status: 'error', reason: `Google Flow 单项生成失败：${ttxt.slice(0, 90)}` };
      }
    }
    const bodyText = ((document.body && document.body.innerText) || '').toLowerCase();
    if (
      bodyText.includes('quota exceeded') ||
      bodyText.includes('rate limit') ||
      bodyText.includes('too many requests') ||
      bodyText.includes('not enough credits') ||
      bodyText.includes('insufficient credits') ||
      bodyText.includes('out of credits') ||
      bodyText.includes('limit reached') ||
      bodyText.includes('upgrade to') ||
      bodyText.includes('buy credits') ||
      bodyText.includes('get more credits') ||
      bodyText.includes('额度已用完') ||
      bodyText.includes('点数不足') ||
      bodyText.includes('配额已满') ||
      bodyText.includes('请求过多')
    ) {
      return { status: 'error', isQuotaError: true, reason: 'Google Flow 账号点数不足或触发限流' };
    }
    if (
      bodyText.includes('something went wrong') ||
      bodyText.includes('unable to generate') ||
      bodyText.includes('policy violation') ||
      bodyText.includes('生成失败')
    ) {
      return { status: 'error', reason: 'Google Flow 提示生成失败或触发安全策略限制' };
    }

    if (mediaType === 'video') {
      const videos = Array.from(document.querySelectorAll('video')).filter((v) => {
        const src = v.currentSrc || v.src || v.querySelector('source')?.src || '';
        if (!src || beforeSet.has(src)) return false;
        const r = v.getBoundingClientRect();
        return r.width >= 120 && r.height >= 90;
      });
      if (videos.length === 0) {
        return { status: 'pending' };
      }
      const targetVid = videos[videos.length - 1];
      const vidUrl = targetVid.currentSrc || targetVid.src || targetVid.querySelector('source')?.src || '';
      if (vidUrl.startsWith('blob:')) {
        const resp = await fetch(vidUrl);
        const blob = await resp.blob();
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        return { status: 'ready', dataUrl };
      }
      if (vidUrl.startsWith('data:video/')) {
        return { status: 'ready', dataUrl: vidUrl };
      }
      return { status: 'ready', mediaUrl: vidUrl };
    } else {
      const isFlowImgRef = (imgEl) => {
        if (!Array.isArray(refFingerprints) || refFingerprints.length === 0) return false;
        try {
          const c = document.createElement('canvas');
          c.width = 32;
          c.height = 32;
          const cctx = c.getContext('2d', { willReadFrequently: true });
          cctx.drawImage(imgEl, 0, 0, 32, 32);
          const rgba = cctx.getImageData(0, 0, 32, 32).data;
          for (let ri = 0; ri < refFingerprints.length; ri += 1) {
            const refFp = refFingerprints[ri];
            if (!Array.isArray(refFp) || refFp.length !== 1024) continue;
            let sumAll = 0;
            let changedCnt = 0;
            let sumCenter = 0;
            let centerCnt = 0;
            for (let y = 0; y < 32; y += 1) {
              for (let x = 0; x < 32; x += 1) {
                const idx = y * 32 + x;
                const p = idx * 4;
                const g = Math.round(rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114);
                const d = Math.abs(g - refFp[idx]);
                sumAll += d;
                if (d > 18) changedCnt += 1;
                if (y >= 6 && y < 26 && x >= 5 && x < 27) {
                  sumCenter += d;
                  centerCnt += 1;
                }
              }
            }
            if ((sumAll / 1024) < 12.0 && (sumCenter / Math.max(1, centerCnt)) < 15.0 && (changedCnt / 1024) < 0.16) {
              return true;
            }
          }
        } catch (_) {}
        return false;
      };

      const isValidGeneratedFlowImg = (img, requireMainArea = false) => {
        const src = img.currentSrc || img.src || '';
        if (!src || beforeSet.has(src)) return false;
        if (img.dataset && img.dataset.veloxPreSend === '1') return false;
        if (img.closest('aside, nav, header, footer, flow-sidebar, flow-prompt-box, .cdk-overlay-pane, [class*="sidebar"], [class*="library"], [class*="drawer"], [class*="avatar"], form, [role="textbox"], [data-testid*="attachment"], [aria-label*="upload" i], [aria-label*="reference" i], [aria-label*="ingredient" i]')) {
          return false;
        }
        if (src.includes('avatar') || src.includes('icon') || src.includes('favicon') || src.includes('googleusercontent.com/a/')) {
          return false;
        }
        if (!img.complete) return false;
        const nw = img.naturalWidth || 0;
        const nh = img.naturalHeight || 0;
        const r = img.getBoundingClientRect();
        if (!(nw >= 256 && nh >= 256 && r.width >= 150 && r.height >= 120)) return false;
        if (requireMainArea && (r.left < 140 || r.top < 45)) return false;
        if (isFlowImgRef(img)) {
          try { img.dataset.veloxPreSend = '1'; } catch (_) {}
          beforeSet.add(src);
          return false;
        }
        return true;
      };

      const tileScopedImgs = Array.from(document.querySelectorAll('flow-grid-tile-container img, [data-tile-id] img, flow-media-tile img, flow-asset-grid img'))
        .filter((img) => isValidGeneratedFlowImg(img, false));
      const imgs = tileScopedImgs.length > 0
        ? tileScopedImgs
        : Array.from(document.querySelectorAll('img')).filter((img) => isValidGeneratedFlowImg(img, true));
      if (imgs.length === 0) {
        return { status: 'pending' };
      }
      const targetImg = imgs[imgs.length - 1];
      const imgUrl = targetImg.currentSrc || targetImg.src || '';
      let extractedDataUrl = '';
      if (imgUrl.startsWith('data:image/')) {
        extractedDataUrl = imgUrl;
      } else {
        try {
          const resp = await fetch(imgUrl, { credentials: 'include' });
          if (resp.ok) {
            const blob = await resp.blob();
            if (blob && blob.size >= 1500) {
              extractedDataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(String(reader.result || ''));
                reader.onerror = reject;
                reader.readAsDataURL(blob);
              });
            }
          }
        } catch (_) {}
      }
      return {
        status: 'ready',
        mediaUrl: imgUrl.startsWith('http') ? imgUrl : '',
        dataUrl: extractedDataUrl
      };
    }
  } catch (err) {
    return { status: 'error', reason: String(err) };
  }
}

async function executeFlowBridge(account, mediaType, promptText, filename, excludedPoolIds = new Set(), refImages = [], flowOpts = {}) {
  const saveDir = getEffectiveFlowSaveDir();
  if (!saveDir) {
    appendBridgeLog(`⚠️ [${account.name}] Google Flow 未设置本地保存目录，请先在「🎨 生图/Flow桥接」中配置`);
    showToast(`⚠️ [${account.name}] 请先设置本地保存目录`, 4000);
    return false;
  }

  if (excludedPoolIds.size === 0 && flowBusyAccounts.has(account.id)) {
    appendBridgeLog(`⏳ [${account.name}] 当前已有 Google Flow 任务正在生成中，请稍候...`);
    showToast(`⏳ [${account.name}] Google Flow 正在生成上一项，请稍候`);
    return false;
  }

  flowBusyAccounts.add(account.id);
  const fCfg = state.flowBridge || {};

  let selectedFlowPoolAcc = null;
  let runnerKey = account.id;
  let runnerPartition = getFlowPartition(account.id);
  let runnerLabel = account.name;

  const isVideoReq = mediaType === 'video';
  const minFlowCredits = 10;
  const usePool = Boolean(account?.isStudioWorkbench) || Boolean(fCfg.useSharedPool) || (Array.isArray(fCfg.pool) && fCfg.pool.length > 0);
  if (usePool) {
    selectedFlowPoolAcc = pickAvailableFlowPoolAccount(excludedPoolIds, minFlowCredits);
    if (!selectedFlowPoolAcc && typeof window.pullAccountFromGooglePublicPool === 'function') {
      appendBridgeLog(`📥 [${account.name}] Flow 专属号池暂无可用账号，自动从「🌐 谷歌公用池」提取新母号登录...`);
      for (let pullTry = 0; pullTry < 3 && !selectedFlowPoolAcc; pullTry += 1) {
        const pulled = await window.pullAccountFromGooglePublicPool('flow').catch(() => null);
        if (pulled && pulled.ok && pulled.slot) {
          selectedFlowPoolAcc = pulled.slot;
          break;
        }
        if (pulled && pulled.noMoreCandidates) break;
      }
    }
    if (!selectedFlowPoolAcc) {
      flowBusyAccounts.delete(account.id);
      const errMsg = 'Google Flow 专属池与谷歌公用池均暂无可用账号（已耗尽/冷却/封禁），请补充新号';
      appendBridgeLog(`❌ [${account.name}] ${errMsg}`);
      bumpDailyStat('imgFail');
      triggerSystemAlert(`❌ Flow 号池不可用 [${account.name}]`, errMsg, true);
      showToast(`❌ ${errMsg}`, 4500);
      if (account?.isStudioWorkbench && typeof window.onVeloWorkbenchResult === 'function') {
        window.onVeloWorkbenchResult({ engine: 'Flow', filename: filename || '', error: errMsg });
      }
      return false;
    }
    flowPoolBusyIds.add(selectedFlowPoolAcc.id);
    runnerKey = `flow_pool_${selectedFlowPoolAcc.id}`;
    runnerPartition = getFlowPoolPartition(selectedFlowPoolAcc.id);
    runnerLabel = `${account.name}→Flow号池:${selectedFlowPoolAcc.name}`;
  }

  const isVideo = mediaType === 'video';
  const mediaLabel = isVideo ? '视频' : '图片';
  const defaultExt = isVideo ? '.mp4' : '.png';
  let safeFile = (filename || `${account.name}_flow_${Date.now()}${defaultExt}`).trim();
  if (!/\.(png|jpg|jpeg|webp|mp4|webm|mov)$/i.test(safeFile)) {
    safeFile += defaultExt;
  }

  appendBridgeLog(`🌊 [${runnerLabel}] 启动 Google Flow ${mediaLabel}任务：${safeFile}`);
  showToast(`🌊 [${runnerLabel}] 正在后台通过 Google Flow 生成${mediaLabel}...`);

  let needFailoverRetry = false;

  try {
    const entry = ensureFlowWebviewByKey(runnerKey, runnerPartition);
    if (!entry.ready) {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 7500);
        entry.el.addEventListener(
          'did-finish-load',
          () => {
            clearTimeout(t);
            setTimeout(resolve, 1600);
          },
          { once: true }
        );
      });
    }

    let resolvedFlowRefs = [];
    if (Array.isArray(refImages) && refImages.length > 0) {
      appendBridgeLog(`🖼️ [${runnerLabel}] 检测到 ${refImages.length} 张聊天框垫图，正在提取并上传至 Google Flow...`);
      resolvedFlowRefs = await resolveBridgeRefImagesForAccount(account, refImages);
    }
    const sendCode = `(${sendFlowPromptInPage.toString()})(${JSON.stringify(promptText)}, ${JSON.stringify(resolvedFlowRefs)}, ${JSON.stringify(minFlowCredits)}, ${JSON.stringify({ mediaType, ...(flowOpts || {}) })})`;
    let sendRes = await entry.el.executeJavaScript(sendCode, true);

    // 🖱️⌨️ 原生 Chromium 硬件级键鼠注入（穿透后台无焦点 webview，让 ProseMirror + Angular + reCAPTCHA 100% 识别为真实用户操作！）
    if (sendRes && sendRes.ok && sendRes.needsNativeInput && sendRes.editorPoint) {
      const nativeClickWv = async (wv, x, y) => {
        try {
          if (typeof wv.focus === 'function') wv.focus();
          wv.sendInputEvent({ type: 'mouseMove', x, y });
          await new Promise((r) => setTimeout(r, 40));
          wv.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
          await new Promise((r) => setTimeout(r, 65));
          wv.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
        } catch (_) {}
      };
      const isMac = /mac/i.test(navigator.platform || navigator.userAgent || '');
      const modKey = isMac ? 'meta' : 'control';

      // 1) 原生点击 ProseMirror 输入框获取 Chromium 焦点
      await nativeClickWv(entry.el, sendRes.editorPoint.x, sendRes.editorPoint.y);
      await new Promise((r) => setTimeout(r, 180));

      // 2) 原生全选删除 + Chromium 原生 insertText 写入提示词
      try {
        entry.el.sendInputEvent({ type: 'keyDown', keyCode: 'A', modifiers: [modKey] });
        entry.el.sendInputEvent({ type: 'keyUp', keyCode: 'A', modifiers: [modKey] });
        await new Promise((r) => setTimeout(r, 60));
        entry.el.sendInputEvent({ type: 'keyDown', keyCode: 'Backspace' });
        entry.el.sendInputEvent({ type: 'keyUp', keyCode: 'Backspace' });
        await new Promise((r) => setTimeout(r, 140));
        if (typeof entry.el.insertText === 'function') {
          await entry.el.insertText(promptText);
        }
      } catch (_) {}
      await new Promise((r) => setTimeout(r, 450));

      // 3) 校验框内提示词并获取已激活的生成按钮坐标 + 基线
      const prepCode = `(${prepareFlowNativeClickInPage.toString()})(${JSON.stringify(promptText)})`;
      const prepRes = await entry.el.executeJavaScript(prepCode, true).catch((e) => ({ ok: false, reason: e.message }));
      if (!prepRes || !prepRes.ok || !prepRes.btnPoint) {
        sendRes = {
          ok: false,
          isNavTimeout: true,
          flowCredits: sendRes.flowCredits,
          nextRefreshAt: sendRes.nextRefreshAt,
          reason: prepRes?.reason || 'Flow 编辑器未就绪或生成按钮不可点'
        };
      } else {
        // 4) 原生硬件鼠标点击 Flow 生成按钮（isTrusted: true！）
        await nativeClickWv(entry.el, prepRes.btnPoint.x, prepRes.btnPoint.y);
        const confCode = `(${confirmFlowGenerationStartedInPage.toString()})(${JSON.stringify({
          beforeMedia: prepRes.beforeMedia,
          beforePendingCnt: prepRes.beforePendingCnt,
          beforeTileCnt: prepRes.beforeTileCnt,
          beforeMainImgCnt: prepRes.beforeMainImgCnt,
          editorLenBefore: prepRes.editorLenBefore
        })})`;
        let confRes = await entry.el.executeJavaScript(confCode, true).catch(() => ({ started: false }));

        // 若首次原生硬件点击未触发（后台 webview 无焦点），补发 DOM 完整鼠标事件链点击生成按钮 + 原生 Enter！
        if (!confRes?.started && !confRes?.isQuotaError && !confRes?.isBanned) {
          try {
            await entry.el.executeJavaScript(`(() => {
              const btn = document.querySelector('button.generate-icon-button, flow-generate-icon-button button') ||
                Array.from(document.querySelectorAll('mat-icon')).filter((m) => (m.textContent || '').trim() === 'arrow_forward').map((m) => m.closest('button')).filter(Boolean).pop();
              if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') {
                btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
                btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
                btn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
                btn.click();
              }
            })()`, true).catch(() => {});
            await new Promise((r) => setTimeout(r, 150));
            entry.el.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
            entry.el.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
          } catch (_) {}
          confRes = await entry.el.executeJavaScript(confCode, true).catch(() => ({ started: false }));
        }

        if (confRes && confRes.started) {
          sendRes = {
            ok: true,
            beforeMedia: prepRes.beforeMedia || [],
            flowCredits: sendRes.flowCredits,
            nextRefreshAt: sendRes.nextRefreshAt
          };
        } else {
          sendRes = {
            ok: false,
            isQuotaError: Boolean(confRes?.isQuotaError),
            isBanned: Boolean(confRes?.isBanned),
            isNavTimeout: !confRes?.isQuotaError && !confRes?.isBanned,
            flowCredits: sendRes.flowCredits,
            nextRefreshAt: sendRes.nextRefreshAt,
            reason: confRes?.reason || `点击 Flow 生成按钮后页面未启动生成 [${confRes?.diag || 'no-diag'}]`
          };
        }
      }
    }

    if (!sendRes || !sendRes.ok) {
      const errMsg = sendRes?.reason || '发送提示词到 Google Flow 失败';
      if (selectedFlowPoolAcc) {
        if (sendRes?.isBanned) {
          selectedFlowPoolAcc.status = 'banned';
          selectedFlowPoolAcc.disabled = true;
          selectedFlowPoolAcc.loginNote = `🚫 Flow封禁/无权限：${errMsg}`;
          if (typeof window.markGoogleMasterBanned === 'function') window.markGoogleMasterBanned(selectedFlowPoolAcc, 'flow', errMsg);
        } else if (sendRes?.isQuotaError) {
          const cdHours = Math.max(0.5, Number(selectedFlowPoolAcc.cooldownHours ?? 24));
          const nextRef = Number(sendRes.nextRefreshAt || 0);
          selectedFlowPoolAcc.status = 'cooldown';
          selectedFlowPoolAcc.cooldownUntil = nextRef > Date.now() ? nextRef : (Date.now() + cdHours * 3600 * 1000);
          if (Number.isFinite(Number(sendRes.flowCredits))) selectedFlowPoolAcc.flowCredits = Number(sendRes.flowCredits);
          else selectedFlowPoolAcc.flowCredits = 0;
          selectedFlowPoolAcc.loginNote = sendRes.reason || `今日积分不足（剩 ${selectedFlowPoolAcc.flowCredits} 点）`;
          if (typeof window.markGoogleMasterCooling === 'function') window.markGoogleMasterCooling(selectedFlowPoolAcc, 'flow', selectedFlowPoolAcc.cooldownUntil, selectedFlowPoolAcc.loginNote, { flowCredits: selectedFlowPoolAcc.flowCredits });
        } else if (sendRes?.isNavTimeout) {
          selectedFlowPoolAcc.status = 'cooldown';
          selectedFlowPoolAcc.cooldownUntil = Date.now() + 2 * 60 * 1000;
          selectedFlowPoolAcc.loginNote = errMsg.slice(0, 80);
        } else {
          selectedFlowPoolAcc.status = 'auth_needed';
          selectedFlowPoolAcc.loginNote = errMsg.slice(0, 80);
        }
        await persist();
        renderFlowPoolList();
        if (typeof window.renderVeloComputePoolView === 'function') window.renderVeloComputePoolView();
        excludedPoolIds.add(selectedFlowPoolAcc.id);
        appendBridgeLog(`⚠️ [${runnerLabel}] ${errMsg}，已标为异常并自动切换下一个 Flow 可用号...`);
        needFailoverRetry = true;
        return false;
      }
      appendBridgeLog(`❌ [${runnerLabel}] Flow 发送失败：${errMsg}`);
      bumpDailyStat('imgFail');
      triggerSystemAlert(`❌ Google Flow 失败 [${account.name}]`, errMsg, true);
      showToast(`❌ [${account.name}] ${errMsg}`, 4500);
      if (account?.isStudioWorkbench && typeof window.onVeloWorkbenchResult === 'function') {
        window.onVeloWorkbenchResult({ engine: 'Flow', filename: safeFile, error: errMsg });
      }
      return false;
    }

    if (selectedFlowPoolAcc && Number.isFinite(Number(sendRes.flowCredits))) {
      selectedFlowPoolAcc.flowCredits = Number(sendRes.flowCredits);
      if (Number(sendRes.nextRefreshAt) > Date.now()) selectedFlowPoolAcc.flowRefreshAt = Number(sendRes.nextRefreshAt);
      persist();
      if (typeof window.renderVeloComputePoolView === 'function') window.renderVeloComputePoolView();
    }
    appendBridgeLog(`⏳ [${runnerLabel}] 已提交到 Google Flow${Number.isFinite(Number(sendRes.flowCredits)) ? `（当前剩 ${sendRes.flowCredits} 点）` : ''}，等待${mediaLabel}渲染完成...`);
    const beforeMedia = Array.isArray(sendRes.beforeMedia) ? [...sendRes.beforeMedia] : [];
    const flowRefFingerprints = (!isVideo && resolvedFlowRefs.length > 0) ? await buildRefImageFingerprints(resolvedFlowRefs) : [];

    const maxSteps = isVideo ? 50 : 30;
    let foundResult = null;
    for (let step = 0; step < maxSteps; step += 1) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const curEntry = flowWebviewMap.get(runnerKey);
        if (!curEntry || !curEntry.el) continue;
        const pollCode = `(${inspectFlowLatestMediaInPage.toString()})(${JSON.stringify(mediaType)}, ${JSON.stringify(beforeMedia)}, ${JSON.stringify(flowRefFingerprints)})`;
        const pollRes = await curEntry.el.executeJavaScript(pollCode, true);
        if (pollRes && pollRes.status === 'error') {
          if (selectedFlowPoolAcc && (pollRes.isQuotaError || pollRes.isAuthError)) {
            if (pollRes.isQuotaError) {
              const cdHours = Math.max(0.5, Number(selectedFlowPoolAcc.cooldownHours ?? 24));
              selectedFlowPoolAcc.status = 'cooldown';
              selectedFlowPoolAcc.cooldownUntil = Date.now() + cdHours * 60 * 60 * 1000;
              appendBridgeLog(`🔄 [${runnerLabel}] ${pollRes.reason}，自动进入 ${cdHours} 小时冷却并切换下一个可用 Flow 号重试...`);
            } else {
              selectedFlowPoolAcc.status = 'auth_needed';
              appendBridgeLog(`🔄 [${runnerLabel}] ${pollRes.reason}，标记为需验证并切换下一个可用 Flow 号重试...`);
            }
            await persist();
            renderFlowPoolList();
            excludedPoolIds.add(selectedFlowPoolAcc.id);
            needFailoverRetry = true;
            return false;
          }
          if (selectedFlowPoolAcc) {
            selectedFlowPoolAcc.loginNote = `生成异常：${String(pollRes.reason || '').slice(0, 60)}`;
            await persist();
            if (typeof window.renderVeloComputePoolView === 'function') window.renderVeloComputePoolView();
          }
          appendBridgeLog(`❌ [${runnerLabel}] ${pollRes.reason}`);
          bumpDailyStat('imgFail');
          triggerSystemAlert(`❌ Google Flow 异常 [${account.name}]`, pollRes.reason, true);
          showToast(`❌ [${account.name}] ${pollRes.reason}`, 4500);
          if (account?.isStudioWorkbench && typeof window.onVeloWorkbenchResult === 'function') {
            window.onVeloWorkbenchResult({ engine: 'Flow', filename: safeFile, error: pollRes.reason || 'Google Flow 生成异常' });
          }
          return false;
        }
        if (pollRes && pollRes.status === 'ready') {
          await new Promise((r) => setTimeout(r, 2500));
          const finalRes = await curEntry.el.executeJavaScript(pollCode, true).catch(() => null);
          let candRes = (finalRes && finalRes.status === 'ready' && (finalRes.dataUrl || finalRes.mediaUrl)) ? finalRes : pollRes;

          // 🛡️ Google Flow 终极像素指纹门禁：核验候选图绝非上传的参考垫图
          if (!isVideo && flowRefFingerprints.length > 0 && candRes) {
            let checkDataUrl = candRes.dataUrl || '';
            if (!checkDataUrl && candRes.mediaUrl && window.deskAPI?.fetchBridgeImageDataUrl) {
              const fetched = await window.deskAPI.fetchBridgeImageDataUrl({
                imageUrl: candRes.mediaUrl,
                partitionName: runnerPartition
              }).catch(() => null);
              if (fetched && fetched.ok && fetched.dataUrl) {
                checkDataUrl = fetched.dataUrl;
                candRes = { ...candRes, dataUrl: checkDataUrl };
              }
            }
            if (checkDataUrl) {
              const candFp = await computeImageFingerprint32(checkDataUrl);
              const cmp = compareFingerprintWithRefs(candFp, flowRefFingerprints);
              if (cmp.matched) {
                if (candRes.mediaUrl && !beforeMedia.includes(candRes.mediaUrl)) beforeMedia.push(candRes.mediaUrl);
                if (pollRes.mediaUrl && !beforeMedia.includes(pollRes.mediaUrl)) beforeMedia.push(pollRes.mediaUrl);
                appendBridgeLog(`🛡️ [${runnerLabel}] Flow 拦截到误判的垫图（像素差异 ${cmp.fullMad.toFixed(1)}），已自动排除并继续等待新图...`);
                continue;
              }
            }
          }
          foundResult = candRes;
          break;
        }
      } catch (_) {}
    }

    if (!foundResult) {
      if (selectedFlowPoolAcc) {
        // 账号已登录且有积分，不要误标为「🔐 登录超时（需登录）」，仅做 2 分钟短暂冷却以便优先切给其他空闲号
        selectedFlowPoolAcc.status = 'cooldown';
        selectedFlowPoolAcc.cooldownUntil = Date.now() + 2 * 60 * 1000;
        selectedFlowPoolAcc.loginNote = `本次等待${mediaLabel}出片超时（账号仍在线，2分钟后恢复可用）`;
        await persist();
        renderFlowPoolList();
        if (typeof window.renderVeloComputePoolView === 'function') window.renderVeloComputePoolView();
        excludedPoolIds.add(selectedFlowPoolAcc.id);
        appendBridgeLog(`⚠️ [${runnerLabel}] 等待${mediaLabel}出片超时，账号暂歇 2 分钟并自动切下一个可用 Flow 号重试...`);
        needFailoverRetry = true;
        return false;
      }
      const tMsg = `Google Flow 等待${mediaLabel}超时（未产出新成片）`;
      appendBridgeLog(`❌ [${runnerLabel}] ${tMsg}`);
      bumpDailyStat('imgFail');
      triggerSystemAlert(`⏳ Google Flow 超时 [${account.name}]`, `${safeFile} 等待超时`, true);
      showToast(`⏳ [${account.name}] ${tMsg}`, 4500);
      if (account?.isStudioWorkbench && typeof window.onVeloWorkbenchResult === 'function') {
        window.onVeloWorkbenchResult({ engine: 'Flow', filename: safeFile, error: tMsg });
      }
      return false;
    }

    const subPath = String(account?.customSubPath || '').trim()
      || (fCfg.autoSubfolderByDateGroup ? `${getTodayKey()}/${getGroupName(account.groupId)}` : '');

    const saveRes = await window.deskAPI.saveChatGptImage({
      saveDir,
      subPath,
      filename: safeFile,
      imageUrl: foundResult.mediaUrl || '',
      dataUrl: foundResult.dataUrl || '',
      partitionName: runnerPartition
    });

    if (!saveRes || !saveRes.ok) {
      const sErr = saveRes?.message || '未知错误';
      appendBridgeLog(`❌ [${runnerLabel}] Flow ${mediaLabel}保存失败：${sErr}`);
      bumpDailyStat('imgFail');
      showToast(`❌ 保存失败：${sErr}`, 4500);
      if (account?.isStudioWorkbench && typeof window.onVeloWorkbenchResult === 'function') {
        window.onVeloWorkbenchResult({ engine: 'Flow', filename: safeFile, error: `保存失败：${sErr}` });
      }
      return false;
    }

    if (selectedFlowPoolAcc) {
      selectedFlowPoolAcc.usedCount = Number(selectedFlowPoolAcc.usedCount || 0) + 1;
      await persist();
      renderFlowPoolList();
    }

    bumpDailyStat('imgSuccess');
    const kb = saveRes.bytes ? ` (${Math.round(saveRes.bytes / 1024)} KB)` : '';
    appendBridgeLog(`✅ [${runnerLabel}] Google Flow ${mediaLabel}已静默保存${kb}：${saveRes.filePath}`);
    showToast(`✅ [${account.name}] Flow ${mediaLabel}已保存：${saveRes.relativePath || saveRes.filename}`, 4200);

    if (account?.isBatchEngine) {
      if (typeof window.onVeloBatchTaskStatus === 'function') {
        window.onVeloBatchTaskStatus(account.batchTaskId, 'done', {
          filename: saveRes.filename,
          filePath: saveRes.filePath
        });
      }
    } else if (account?.isStudioWorkbench) {
      if (typeof window.onVeloWorkbenchResult === 'function') {
        window.onVeloWorkbenchResult({
          engine: isVideo ? 'Flow 视频' : 'Flow 图片',
          filename: saveRes.filename,
          filePath: saveRes.filePath,
          prompt: promptText,
          time: new Date().toLocaleTimeString('zh-CN', { hour12: false })
        });
      }
    } else if (fCfg.autoReplyMuse !== false) {
      const delaySec = Math.max(0, Math.min(120, Number(fCfg.syncDelaySeconds ?? 15)));
      if (delaySec > 0) {
        appendBridgeLog(`⏳ [${account.name}] 等待 ${delaySec} 秒让云端同步...`);
        await new Promise((r) => setTimeout(r, delaySec * 1000));
      }
      const baseFolder = getEffectiveFlowDriveLink() || saveDir || 'Google Drive 同步目录';
      const folderInfo = saveRes.subPath ? `${baseFolder} 的子目录「${saveRes.subPath}」` : baseFolder;
      const tpl =
        fCfg.replyTemplate ||
        'Google Flow {mediaType}已生成并同步到云端目录（{folder}），文件名：{filename}，请去该目录核对并继续下一步。';
      const replyMsg = tpl
        .replaceAll('{mediaType}', mediaLabel)
        .replaceAll('{filename}', saveRes.filename)
        .replaceAll('{folder}', folderInfo);
      await sendDirectReplyToAccount(account, replyMsg, null, null, true);
      appendBridgeLog(`📨 [${account.name}] 已自动通知 Muse：${replyMsg}`);
    }
    return true;
  } catch (err) {
    const eTxt = err.message || String(err);
    if (selectedFlowPoolAcc) {
      selectedFlowPoolAcc.loginNote = `桥接异常：${eTxt.slice(0, 60)}`;
      persist();
    }
    appendBridgeLog(`❌ [${runnerLabel}] Google Flow 桥接异常：${eTxt}`);
    bumpDailyStat('imgFail');
    if (account?.isStudioWorkbench && typeof window.onVeloWorkbenchResult === 'function') {
      window.onVeloWorkbenchResult({ engine: 'Flow', filename: safeFile, error: eTxt });
    }
    return false;
  } finally {
    if (selectedFlowPoolAcc) flowPoolBusyIds.delete(selectedFlowPoolAcc.id);
    flowBusyAccounts.delete(account.id);
    if (needFailoverRetry) {
      setTimeout(() => {
        executeFlowBridge(account, mediaType, promptText, filename, excludedPoolIds, refImages, flowOpts);
      }, 1000);
    }
  }
}

async function grabCurrentFlowMediaManually(mediaType) {
  if (!activeFlowRunnerKey || !activeFlowPartition) return;
  const saveDir = getEffectiveFlowSaveDir();
  if (!saveDir) {
    showToast('请先在「🎨 生图/Flow桥接」设置本地保存目录', 3600);
    return;
  }
  const entry = flowWebviewMap.get(activeFlowRunnerKey);
  if (!entry || !entry.el) return;
  const isVideo = mediaType === 'video';
  const mediaLabel = isVideo ? '视频' : '图片';
  const ext = isVideo ? '.mp4' : '.png';

  try {
    const code = `(${inspectFlowLatestMediaInPage.toString()})(${JSON.stringify(mediaType)}, [])`;
    const res = await entry.el.executeJavaScript(code, true);
    if (!res || res.status !== 'ready') {
      showToast(res?.reason || `当前 Google Flow 页面未检测到已生成的${mediaLabel}`);
      return;
    }
    const rawInput = flowTestPromptInput.value.trim();
    const parts = rawInput.split(/[|｜]/);
    const baseName = activeFlowAccount ? activeFlowAccount.name : 'flow_pool';
    let filename = (parts[1] || '').trim() || `${baseName}_flow_${Date.now()}${ext}`;
    if (!/\.(png|jpg|jpeg|webp|mp4|webm|mov)$/i.test(filename)) filename += ext;

    const fCfg = state.flowBridge || {};
    const subPath =
      fCfg.autoSubfolderByDateGroup && activeFlowAccount
        ? `${getTodayKey()}/${getGroupName(activeFlowAccount.groupId)}`
        : fCfg.autoSubfolderByDateGroup
          ? getTodayKey()
          : '';

    const saveRes = await window.deskAPI.saveChatGptImage({
      saveDir,
      subPath,
      filename,
      imageUrl: res.mediaUrl || '',
      dataUrl: res.dataUrl || '',
      partitionName: activeFlowPartition
    });
    if (saveRes && saveRes.ok) {
      appendBridgeLog(`✅ [${activeFlowLabel}] 手动抓取 Flow ${mediaLabel}成功：${saveRes.filePath}`);
      showToast(`✅ 已保存 Flow ${mediaLabel}：${saveRes.relativePath || saveRes.filename}`, 3600);
    } else {
      showToast(saveRes?.message || '保存失败', 4000);
    }
  } catch (err) {
    showToast(`抓取失败：${err.message || err}`, 4000);
  }
}

flowGrabImageBtn.addEventListener('click', () => grabCurrentFlowMediaManually('image'));
flowGrabVideoBtn.addEventListener('click', () => grabCurrentFlowMediaManually('video'));

flowTestRunBtn.addEventListener('click', async () => {
  const targetAcc = activeFlowAccount || state.accounts[0];
  if (!targetAcc) {
    showToast('请先添加至少一个组员');
    return;
  }
  const raw = flowTestPromptInput.value.trim();
  if (!raw) {
    showToast('请输入提示词，格式：提示词 | 文件名(.png 或 .mp4)');
    return;
  }
  const mediaType = flowTestTypeSelect.value || 'image';
  const ext = mediaType === 'video' ? '.mp4' : '.png';
  const parts = raw.split(/[|｜]/);
  const promptText = (parts[0] || '').trim();
  const filename = (parts[1] || '').trim() || `${targetAcc.name}_flow_${Date.now()}${ext}`;
  await executeFlowBridge(targetAcc, mediaType, promptText, filename);
});

flowTestPromptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    flowTestRunBtn.click();
  }
});

async function evaluateFlowBridgeForAccount(account, incomingMsg, refImages = []) {
  const fCfg = state?.flowBridge;
  if (!fCfg || !fCfg.enabled || !incomingMsg) return;

  const imgTag = (fCfg.imageTriggerTag || '[Flow生图]').trim();
  const vidTag = (fCfg.videoTriggerTag || '[Flow视频]').trim();

  let matchedTag = '';
  let mediaType = 'image';
  if (vidTag && incomingMsg.includes(vidTag)) {
    matchedTag = vidTag;
    mediaType = 'video';
  } else if (imgTag && incomingMsg.includes(imgTag)) {
    matchedTag = imgTag;
    mediaType = 'image';
  } else {
    return;
  }

  const escapedTag = matchedTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tagRegex = new RegExp(`(?:^|[\\r\\n]|[:：]\\s*|(?:^|[\\r\\n])\\s*(?:[-*•]|\\d+[.、)])\\s*)${escapedTag}`);
  const tm = tagRegex.exec(incomingMsg);
  if (!tm) return;

  const body = incomingMsg.slice(tm.index + tm[0].length).trim();
  if (!body) return;

  // 与 [生图] 一致：强制要求末尾完整出现 | 文件名.png/.mp4，防流式截断与日常误触发
  const extPattern = mediaType === 'video' ? '(?:mp4|webm|mov)' : '(?:png|jpg|jpeg|webp)';
  const pipeMatch = body.match(new RegExp(`([\\s\\S]+?)[|｜]\\s*([^\\r\\n]+?\\.${extPattern})`, 'i'));
  if (!pipeMatch) return;

  const promptText = (pipeMatch[1] || '').trim();
  let filename = (pipeMatch[2] || '').trim().replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_');
  if (!promptText || promptText.length < 6 || !filename) return;

  const dedupeKey = `flow:${account.id}:${filename}:${promptText.slice(0, 40)}`;
  if (processedBridgeKeys.has(dedupeKey)) return;
  processedBridgeKeys.add(dedupeKey);

  await executeFlowBridge(account, mediaType, promptText, filename, new Set(), Array.isArray(refImages) ? refImages.slice(0, 4) : []);
}

/* ================= 初始化 ================= */
const autoSleepMinsInput = document.getElementById('autoSleepMinsInput');
const rollingWakeIntervalInput = document.getElementById('rollingWakeIntervalInput');
const rollingWakeStayInput = document.getElementById('rollingWakeStayInput');

function getAutoSleepMinutes() {
  const v = Number(state?.settings?.autoSleepIdleMinutes ?? 15);
  return Math.max(0, Math.min(120, Number.isFinite(v) ? v : 15));
}

function getRollingWakeIntervalMinutes() {
  const v = Number(state?.settings?.rollingWakeIntervalMinutes ?? 15);
  return Math.max(0, Math.min(240, Number.isFinite(v) ? v : 15));
}

function getRollingWakeStaySeconds() {
  const v = Number(state?.settings?.rollingWakeStaySeconds ?? 60);
  return Math.max(15, Math.min(600, Number.isFinite(v) ? v : 60));
}

async function runRollingWakeCycle() {
  const intervalMins = getRollingWakeIntervalMinutes();
  if (intervalMins <= 0) return;
  const allAccounts = state.accounts || [];
  if (allAccounts.length === 0) return;

  // 找出当前处于休眠中的组员，按游标分批唤醒
  const sleepingAccounts = allAccounts.filter((a) => !webviewMap.has(a.id));
  if (sleepingAccounts.length === 0) return;

  const limit = getMaxActiveSessions();
  const freeSlots = Math.max(1, limit - webviewMap.size);
  const batchSize = Math.min(sleepingAccounts.length, freeSlots);

  const batch = [];
  for (let i = 0; i < batchSize; i += 1) {
    const idx = (rollingWakeCursor + i) % sleepingAccounts.length;
    batch.push(sleepingAccounts[idx]);
  }
  rollingWakeCursor = (rollingWakeCursor + batchSize) % sleepingAccounts.length;

  const staySec = getRollingWakeStaySeconds();
  rollingWakeActiveBatchIds = new Set(batch.map((a) => a.id));

  appendApproverLog(`🌙 [定时轮巡唤醒] 唤醒 ${batch.length} 名组员（${batch.map((b) => b.name).join(', ')}），停留抓包 ${staySec} 秒...`);
  batch.forEach((acc) => {
    wakeSession(acc.id, acc.url, false);
  });

  // 在停留期间主动补抓两次消息，确保捕捉到最新 [报告组长] / [生图] / [Flow]
  const midDelay = Math.max(8000, Math.floor((staySec * 1000) / 2));
  setTimeout(() => {
    batch.forEach((acc) => {
      if (webviewMap.has(acc.id)) captureLatestForAccount(acc, true);
    });
  }, midDelay);

  if (rollingWakeReleaseTimer) clearTimeout(rollingWakeReleaseTimer);
  rollingWakeReleaseTimer = setTimeout(() => {
    let sleptCount = 0;
    batch.forEach((acc) => {
      rollingWakeActiveBatchIds.delete(acc.id);
      if (activeAccount && activeAccount.id === acc.id) return;
      if (acc.pinned) return;
      // 若该组员刚触发了 [报告组长] 正在等待组长裁定，或者正在生图/Flow中，则保留唤醒不休眠
      if (waitingLeaderMemberIds.has(acc.id)) return;
      if (bridgeBusyAccounts.has(acc.id) || flowBusyAccounts.has(acc.id)) return;
      if (sleepSessionById(acc.id, true)) {
        sleptCount += 1;
      }
    });
    if (sleptCount > 0) {
      appendApproverLog(`💤 [定时轮巡结束] 停留抓包完毕，已自动休眠 ${sleptCount} 名无异常组员释放内存`);
    }
  }, staySec * 1000);
}

function restartRollingWakeScheduler() {
  if (rollingWakeIntervalTimer) {
    clearInterval(rollingWakeIntervalTimer);
    rollingWakeIntervalTimer = null;
  }
  const mins = getRollingWakeIntervalMinutes();
  if (mins <= 0) return;
  rollingWakeIntervalTimer = setInterval(() => {
    runRollingWakeCycle();
  }, mins * 60 * 1000);
}

autoSleepMinsInput.addEventListener('change', async () => {
  const v = Math.max(0, Math.min(120, parseInt(autoSleepMinsInput.value, 10) || 0));
  autoSleepMinsInput.value = String(v);
  state.settings.autoSleepIdleMinutes = v;
  await persist();
  showToast(v === 0 ? '已设为永不自动休眠（手动休眠或超上限才休眠）' : `空闲 ${v} 分钟无新动态后自动休眠`);
});

rollingWakeIntervalInput.addEventListener('change', async () => {
  const v = Math.max(0, Math.min(240, parseInt(rollingWakeIntervalInput.value, 10) || 0));
  rollingWakeIntervalInput.value = String(v);
  state.settings.rollingWakeIntervalMinutes = v;
  await persist();
  restartRollingWakeScheduler();
  restorePersistedDrawQueues();
  showToast(
    v === 0
      ? '已关闭定时分批轮巡唤醒'
      : `🌙 已设置每 ${v} 分钟自动分批唤醒休眠组员（每次停留抓包 ${getRollingWakeStaySeconds()} 秒）`,
    3600
  );
});

rollingWakeStayInput.addEventListener('change', async () => {
  const v = Math.max(15, Math.min(600, parseInt(rollingWakeStayInput.value, 10) || 60));
  rollingWakeStayInput.value = String(v);
  state.settings.rollingWakeStaySeconds = v;
  await persist();
  showToast(`🌙 每次轮巡唤醒停留抓包时长已设为 ${v} 秒`);
});

function autoWakeConfiguredAccounts() {
  const limit = getMaxActiveSessions();
  // 优先唤醒组长 Muse 与置顶/当前分组组员
  wakeSession(state.leader.id, state.leader.url, true);
  const priorityList = [
    ...state.accounts.filter((a) => a.pinned),
    ...state.accounts.filter((a) => !a.pinned)
  ];
  for (const acc of priorityList) {
    if (webviewMap.size >= limit) break;
    wakeSession(acc.id, acc.url, false);
  }
  updateSummaryCounters();
}

(async function init() {
  state = await window.deskAPI.getState();
  if (state.settings.maxActiveSessions === 5 && state.accounts.length <= 20) {
    // 升级到 v0.10.0 时若仍为旧默认 5，自动提升默认上限为 20 以支持批量自动巡检
    state.settings.maxActiveSessions = 20;
    await persist();
  }
  syncMaxActiveUI();
  autoSleepMinsInput.value = String(getAutoSleepMinutes());
  rollingWakeIntervalInput.value = String(getRollingWakeIntervalMinutes());
  rollingWakeStayInput.value = String(getRollingWakeStaySeconds());
  applyThemeAndDecor();
  applyKeepAwakeState(Boolean(state.settings.keepAwake), true);
  applyCollapsibleLayoutState();
  fullRender();
  renderMiniDashboard();
  restartRollingWakeScheduler();

  // 启动后自动按上限唤醒账号开始后台自动抓消息（不用一会点一下一会点一下）
  setTimeout(() => {
    autoWakeConfiguredAccounts();
  }, 600);

  // 12 秒轮询：自动抓取所有已唤醒账号的最新消息
  setInterval(() => {
    state.accounts.forEach((acc) => {
      const entry = webviewMap.get(acc.id);
      if (entry && entry.ready) captureLatestForAccount(acc, true);
    });
    const leaderEntry = webviewMap.get(state.leader.id);
    if (leaderEntry && leaderEntry.ready) captureLatestForLeader(true);
  }, 12000);

  // 每 60 秒检查一次：超设定空闲分钟且非当前查看/置顶账号自动休眠释放内存
  setInterval(() => {
    const idleMins = getAutoSleepMinutes();
    if (idleMins <= 0) return;
    const thresholdMs = idleMins * 60 * 1000;
    const now = Date.now();
    webviewMap.forEach((entry, id) => {
      if (activeAccount && activeAccount.id === id) return;
      if (currentView === 'leader' && id === state.leader.id) return;
      if (id === state.leader.id && state.leader.pinned) return;
      const acc = state.accounts.find((a) => a.id === id);
      if (acc && acc.pinned) return;
      if (waitingLeaderMemberIds.has(id) || rollingWakeActiveBatchIds.has(id)) return;
      if (now - entry.lastUsed > thresholdMs) {
        sleepSessionById(id, true);
      }
    });
  }, 60000);

  // 4 秒轮询：对所有已唤醒会话运行自动审批引擎
  setInterval(() => {
    if (!state?.approver?.enabled) return;
    webviewMap.forEach((entry) => {
      if (entry.ready) runAutoApproverOnWebview(entry);
    });
  }, 4000);

  // 30 秒轮询：刷新「今日产出与异常」迷你看板（检测超 30 分钟无动静组员）
  setInterval(() => {
    renderMiniDashboard();
  }, 30000);
})();


/* ================= VideoKit 本地剪辑桥接（方案 1 + 2 + 3 · v0.15.8） ================= */
const vkProcessedMsgKeys = new Set();

function getVideoKitConfig() {
  if (!state.videoKit) {
    state.videoKit = {
      sourceDir: '',
      port: 5080,
      bridgeEnabled: false,
      triggerTag: '[VK渲染]',
      outputDir: '',
      syncDir: '',
      autoReply: true,
      replyTemplate: '✅ VideoKit 已完成字幕压制并存入同步目录：{filename}（预设：{preset}），请继续下一步。',
      watchEnabled: false,
      watchRoot: '',
      alignLanguage: 'auto',
      voiceBgVolume: 0,
      chromeExtDir: '',
      chromeSnapSplit: true,
      autoLaunchChrome: false,
      recipes: []
    };
  }
  if (!Array.isArray(state.videoKit.recipes)) state.videoKit.recipes = [];
  if (typeof state.videoKit.chromeExtDir !== 'string') state.videoKit.chromeExtDir = '';
  if (typeof state.videoKit.chromeSnapSplit !== 'boolean') state.videoKit.chromeSnapSplit = true;
  if (typeof state.videoKit.autoLaunchChrome !== 'boolean') state.videoKit.autoLaunchChrome = false;
  if (!state.videoKit.alignLanguage) state.videoKit.alignLanguage = 'auto';
  if (!Number.isFinite(Number(state.videoKit.voiceBgVolume))) state.videoKit.voiceBgVolume = 0;
  return state.videoKit;
}

function extractBalancedJsonFromText(rawText) {
  const start = rawText.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = start; i < rawText.length; i += 1) {
    const ch = rawText[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          return rawText.slice(start, i + 1);
        }
      }
    }
  }
  return rawText.slice(start);
}

async function refreshVideoKitStatusUI() {
  const badge = document.getElementById('vkServerStatusBadge');
  if (!badge) return;
  const cfg = getVideoKitConfig();
  const port = Number(document.getElementById('vkPortInput')?.value || cfg.port || 5080);
  try {
    const res = await window.deskAPI.vkStatus({ port });
    const rt = res?.runtime;
    const srcInput = document.getElementById('vkSourceDirInput');
    if (rt?.sourceDir && srcInput && !srcInput.value.trim()) {
      srcInput.value = rt.sourceDir;
    }
    const rtBadge = rt?.detected ? ' · 📦内置环境就绪' : '';
    if (res && res.running) {
      badge.textContent = `🟢 运行中 (localhost:${port})${rtBadge}`;
      badge.style.background = 'rgba(16,185,129,0.22)';
    } else {
      badge.textContent = `⚪ 未启动 (localhost:${port})${rtBadge}`;
      badge.style.background = 'rgba(148,163,184,0.22)';
    }
  } catch (_) {
    badge.textContent = '⚪ 未连接';
  }
  const chromeBadge = document.getElementById('vkChromeStatusBadge');
  if (chromeBadge && window.deskAPI?.vkChromeStatus) {
    try {
      const cres = await window.deskAPI.vkChromeStatus({});
      if (cres && cres.running) {
        chromeBadge.textContent = '🟢 专属剪辑窗运行中';
        chromeBadge.style.background = 'rgba(16,185,129,0.22)';
      } else {
        chromeBadge.textContent = cres?.detectedChrome ? '⚪ 未启动（已检测到 Chrome）' : '⚠️ 未检测到 Chrome';
        chromeBadge.style.background = 'rgba(148,163,184,0.22)';
      }
    } catch (_) {}
  }
}

async function evaluateVideoKitBridgeForAccount(account, incomingMsg) {
  if (typeof evaluateStudioJobJsonForAccount === 'function') {
    evaluateStudioJobJsonForAccount(account, incomingMsg);
  }
  const cfg = state?.videoKit;
  if (!cfg || !cfg.bridgeEnabled || !incomingMsg) return;
  const tag = (cfg.triggerTag || '[VK渲染]').trim();
  if (!tag || !incomingMsg.includes(tag)) return;

  const dedupeKey = `vk:${account.id}:${incomingMsg.slice(0, 220)}`;
  if (vkProcessedMsgKeys.has(dedupeKey)) return;
  vkProcessedMsgKeys.add(dedupeKey);

  const afterTag = incomingMsg.slice(incomingMsg.indexOf(tag) + tag.length).trim();
  let videoPath = '';
  let audioPath = '';
  let preset = '';
  let srtPath = '';
  let srtText = '';
  let txtPath = '';
  let scriptText = '';
  let alignLanguage = cfg.alignLanguage || 'auto';
  let overrides = {};

  if (afterTag.startsWith('{') || afterTag.startsWith('```')) {
    const cleaned = afterTag.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    const jsonBlock = extractBalancedJsonFromText(cleaned);
    if (!jsonBlock) {
      showToast(`⚠️ [${account.name}] [VK渲染] 未找到完整 JSON 块`, 4000);
      return;
    }
    try {
      const normalizedJson = jsonBlock.replace(/\r?\n/g, ' ');
      const obj = JSON.parse(normalizedJson);
      videoPath = obj.video || obj.videoPath || '';
      audioPath = obj.audio || obj.audioPath || obj.voice || obj.voicePath || '';
      preset = obj.preset || obj.subtitlePreset || '';
      srtPath = obj.srt || obj.srtPath || '';
      srtText = obj.srtText || '';
      txtPath = obj.txt || obj.txtPath || obj.script || obj.scriptPath || '';
      scriptText = obj.scriptText || '';
      if (obj.language || obj.lang) alignLanguage = obj.language || obj.lang;
      const {
        video, videoPath: _vp,
        audio, audioPath: _ap, voice, voicePath: _vo,
        preset: _pr, subtitlePreset: _sp,
        srt, srtPath: _srp, srtText: _st,
        txt, txtPath: _tp, script, scriptPath: _scp, scriptText: _sct,
        language, lang,
        ...rest
      } = obj;
      overrides = rest;
    } catch (e) {
      showToast(`⚠️ [${account.name}] [VK渲染] JSON 解析失败：${e.message}`, 4000);
      return;
    }
  } else {
    const firstLine = afterTag.split(/\r?\n/)[0].trim();
    const parts = firstLine.split('|').map((s) => s.trim());
    videoPath = parts[0] || '';
    preset = parts[1] || '';
    const third = parts[2] || '';
    const fourth = parts[3] || '';
    if (/\.(mp3|wav|m4a|aac|flac|ogg)$/i.test(third)) {
      audioPath = third;
      if (/\.txt$/i.test(fourth)) txtPath = fourth;
      else if (/\.srt$/i.test(fourth)) srtPath = fourth;
    } else if (/\.txt$/i.test(third)) {
      txtPath = third;
    } else {
      srtPath = third;
    }
  }

  if (!videoPath) {
    showToast(`⚠️ [${account.name}] [VK渲染] 缺少视频路径`, 3500);
    return;
  }

  showToast(`🎬 [${account.name}] 已提交 VideoKit 渲染：${preset || '默认预设'}`);
  try {
    const res = await window.deskAPI.vkRenderTask({
      port: cfg.port || 5080,
      videoPath,
      audioPath,
      srtPath,
      srtText,
      txtPath,
      scriptText,
      alignLanguage,
      voiceBgVolume: Number.isFinite(Number(cfg.voiceBgVolume)) ? Number(cfg.voiceBgVolume) : 0,
      preset,
      outputDir: cfg.outputDir || '',
      syncDir: cfg.syncDir || cfg.watchRoot || '',
      watchRoot: cfg.watchRoot || '',
      sourceDir: cfg.sourceDir || '',
      recipes: cfg.recipes || [],
      overrides
    });
    if (res && res.ok) {
      showToast(`✅ [${account.name}] VideoKit 渲染完成：${res.filename || '成品已保存'}`, 4500);
      if (cfg.autoReply !== false) {
        const tpl = cfg.replyTemplate || '✅ VideoKit 已完成字幕压制并存入同步目录：{filename}（预设：{preset}），请继续下一步。';
        const replyMsg = tpl
          .replace(/\{filename\}/g, res.filename || 'output.mp4')
          .replace(/\{preset\}/g, preset || '默认预设')
          .replace(/\{path\}/g, res.filePath || '');
        await sendDirectReplyToAccount(account, replyMsg, null, null, true);
      }
    } else {
      showToast(`❌ [${account.name}] VideoKit 渲染失败：${res?.message || '未知错误'}`, 5000);
    }
  } catch (err) {
    showToast(`❌ [${account.name}] VideoKit 调用异常：${err.message || err}`, 5000);
  }
}

(function initVideoKitUI() {
  const openBtn = document.getElementById('openVideoKitBtn');
  const modal = document.getElementById('videokitModal');
  if (!openBtn || !modal) return;

  const closeBtn = document.getElementById('vkCloseBtn');
  const sourceDirInput = document.getElementById('vkSourceDirInput');
  const portInput = document.getElementById('vkPortInput');
  const bridgeToggle = document.getElementById('vkBridgeEnabledToggle');
  const tagInput = document.getElementById('vkTriggerTagInput');
  const outputDirInput = document.getElementById('vkOutputDirInput');
  const syncDirInput = document.getElementById('vkSyncDirInput');
  const autoReplyToggle = document.getElementById('vkAutoReplyToggle');
  const replyTplInput = document.getElementById('vkReplyTemplateInput');
  const watchToggle = document.getElementById('vkWatchEnabledToggle');
  const watchRootInput = document.getElementById('vkWatchRootInput');
  const alignLangSelect = document.getElementById('vkAlignLangSelect');
  const voiceBgVolumeSelect = document.getElementById('vkVoiceBgVolumeSelect');
  const chromeExtDirInput = document.getElementById('vkChromeExtDirInput');
  const chromeSnapSplitToggle = document.getElementById('vkChromeSnapSplitToggle');
  const autoLaunchChromeToggle = document.getElementById('vkAutoLaunchChromeToggle');
  const presetBox = document.getElementById('vkPresetPreviewBox');
  const recipeNameInput = document.getElementById('vkRecipeNameInput');
  const recipeBaseInput = document.getElementById('vkRecipeBaseInput');
  const recipeStyleInput = document.getElementById('vkRecipeStyleInput');
  const recipeListBox = document.getElementById('vkRecipeListBox');
  const logBox = document.getElementById('vkLogBox');

  let editingRecipes = [];

  function renderVkLogs(entries = []) {
    if (!logBox) return;
    if (!entries || entries.length === 0) {
      logBox.textContent = '暂无日志，点击保存或「立即扫描一次」后将实时显示扫描与压制状态...';
      return;
    }
    logBox.textContent = entries.map((e) => `[${e.time}] ${e.message}`).join('\n');
    logBox.scrollTop = logBox.scrollHeight;
  }

  function appendVkLogLine(entry) {
    if (!logBox || !entry) return;
    if (logBox.textContent.startsWith('暂无日志')) logBox.textContent = '';
    const line = `[${entry.time}] ${entry.message}`;
    logBox.textContent = logBox.textContent ? `${logBox.textContent}\n${line}` : line;
    logBox.scrollTop = logBox.scrollHeight;
  }

  if (window.deskAPI?.onVkLog) {
    window.deskAPI.onVkLog((entry) => appendVkLogLine(entry));
  }

  function renderRecipeList() {
    if (!recipeListBox) return;
    if (!editingRecipes.length) {
      recipeListBox.innerHTML = '<div style="opacity:0.65;">尚未添加自定义配方。如果你在 VideoKit 调过字号/颜色或自建了中文预设，可在此保存，以后方案 2/3 均可 100% 精准复刻。</div>';
      return;
    }
    recipeListBox.innerHTML = '';
    editingRecipes.forEach((r, idx) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 10px; border-radius:8px; background:rgba(148,163,184,0.12);';
      const info = document.createElement('div');
      info.style.cssText = 'flex:1; word-break:break-all;';
      const styleStr = typeof r.styleJson === 'string' && r.styleJson.trim()
        ? r.styleJson.trim()
        : (r.style ? JSON.stringify(r.style) : '{}');
      info.innerHTML = `<b>${escapeHtml(r.name)}</b>${r.basePreset ? ` <span style="opacity:0.75;">(底层: ${escapeHtml(r.basePreset)})</span>` : ''} <code style="opacity:0.85;">${escapeHtml(styleStr)}</code>`;
      const btnWrap = document.createElement('div');
      btnWrap.style.cssText = 'display:flex; gap:6px; flex-shrink:0;';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-ghost';
      editBtn.style.cssText = 'padding:2px 8px; font-size:11.5px;';
      editBtn.textContent = '编辑';
      editBtn.addEventListener('click', () => {
        recipeNameInput.value = r.name || '';
        recipeBaseInput.value = r.basePreset || '';
        recipeStyleInput.value = styleStr;
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-ghost';
      delBtn.style.cssText = 'padding:2px 8px; font-size:11.5px; color:#f87171;';
      delBtn.textContent = '删除';
      delBtn.addEventListener('click', () => {
        editingRecipes.splice(idx, 1);
        renderRecipeList();
      });

      btnWrap.appendChild(editBtn);
      btnWrap.appendChild(delBtn);
      row.appendChild(info);
      row.appendChild(btnWrap);
      recipeListBox.appendChild(row);
    });
  }

  openBtn.addEventListener('click', async () => {
    const cfg = getVideoKitConfig();
    sourceDirInput.value = cfg.sourceDir || '';
    portInput.value = cfg.port || 5080;
    bridgeToggle.checked = Boolean(cfg.bridgeEnabled);
    tagInput.value = cfg.triggerTag || '[VK渲染]';
    outputDirInput.value = cfg.outputDir || '';
    if (syncDirInput) syncDirInput.value = cfg.syncDir || '';
    autoReplyToggle.checked = cfg.autoReply !== false;
    replyTplInput.value = cfg.replyTemplate || '✅ VideoKit 已完成字幕压制并存入同步目录：{filename}（预设：{preset}），请继续下一步。';
    watchToggle.checked = Boolean(cfg.watchEnabled);
    watchRootInput.value = cfg.watchRoot || '';
    if (alignLangSelect) alignLangSelect.value = cfg.alignLanguage || 'auto';
    if (voiceBgVolumeSelect) voiceBgVolumeSelect.value = String(cfg.voiceBgVolume ?? 0);
    if (chromeExtDirInput) chromeExtDirInput.value = cfg.chromeExtDir || '';
    if (chromeSnapSplitToggle) chromeSnapSplitToggle.checked = cfg.chromeSnapSplit !== false;
    if (autoLaunchChromeToggle) autoLaunchChromeToggle.checked = Boolean(cfg.autoLaunchChrome);
    editingRecipes = Array.isArray(cfg.recipes) ? cfg.recipes.map((x) => ({ ...x })) : [];
    renderRecipeList();
    modal.classList.remove('hidden');
    refreshVideoKitStatusUI();
    try {
      const logRes = await window.deskAPI.vkGetLogs();
      if (logRes?.ok) renderVkLogs(logRes.logs || []);
    } catch (_) {}
  });

  closeBtn?.addEventListener('click', () => modal.classList.add('hidden'));

  document.getElementById('vkSelectSourceDirBtn')?.addEventListener('click', async () => {
    const res = await window.deskAPI.selectFolder();
    if (res && res.ok && res.dirPath) sourceDirInput.value = res.dirPath;
  });
  document.getElementById('vkSelectOutputDirBtn')?.addEventListener('click', async () => {
    const res = await window.deskAPI.selectFolder();
    if (res && res.ok && res.dirPath) outputDirInput.value = res.dirPath;
  });
  document.getElementById('vkSelectSyncDirBtn')?.addEventListener('click', async () => {
    const res = await window.deskAPI.selectFolder();
    if (res && res.ok && res.dirPath && syncDirInput) syncDirInput.value = res.dirPath;
  });
  document.getElementById('vkSelectWatchRootBtn')?.addEventListener('click', async () => {
    const res = await window.deskAPI.selectFolder();
    if (res && res.ok && res.dirPath) watchRootInput.value = res.dirPath;
  });
  document.getElementById('vkSelectChromeExtDirBtn')?.addEventListener('click', async () => {
    const res = await window.deskAPI.selectFolder();
    if (res && res.ok && res.dirPath && chromeExtDirInput) chromeExtDirInput.value = res.dirPath;
  });

  async function launchDedicatedVkChrome(openExtensionsPage = false, fromQuickBar = false) {
    const cfg = getVideoKitConfig();
    const port = fromQuickBar ? (Number(cfg.port) || 5080) : (Number(portInput.value) || 5080);
    const sourceDir = fromQuickBar ? (cfg.sourceDir || '') : sourceDirInput.value.trim();
    const extDir = fromQuickBar ? (cfg.chromeExtDir || '') : (chromeExtDirInput ? chromeExtDirInput.value.trim() : '');
    const snapSplit = fromQuickBar ? (cfg.chromeSnapSplit !== false) : (chromeSnapSplitToggle ? chromeSnapSplitToggle.checked : true);
    showToast(openExtensionsPage ? '🧩 正在打开专属剪辑 Chrome 扩展管理页...' : '🚀 正在启动专属独立剪辑 Chrome...');
    const res = await window.deskAPI.vkLaunchChrome({
      port,
      sourceDir,
      extDir,
      snapSplit,
      openExtensionsPage,
      autoStartServer: !openExtensionsPage
    });
    showToast(res?.ok ? `✅ ${res.message}` : `❌ ${res?.message || '启动失败'}`, 4500);
    refreshVideoKitStatusUI();
  }

  document.getElementById('vkLaunchChromeBtn')?.addEventListener('click', () => launchDedicatedVkChrome(false, false));
  document.getElementById('vkLaunchChromeExtPageBtn')?.addEventListener('click', () => launchDedicatedVkChrome(true, false));
  document.getElementById('quickLaunchVkChromeBtn')?.addEventListener('click', () => launchDedicatedVkChrome(false, true));
  document.getElementById('vkStopChromeBtn')?.addEventListener('click', async () => {
    const res = await window.deskAPI.vkStopChrome();
    showToast(res?.message || '已关闭');
    refreshVideoKitStatusUI();
  });
  document.getElementById('vkOpenChromeProfileBtn')?.addEventListener('click', async () => {
    await window.deskAPI.vkOpenChromeProfileDir({});
  });

  document.getElementById('vkAddRecipeBtn')?.addEventListener('click', () => {
    const name = recipeNameInput.value.trim();
    const basePreset = recipeBaseInput.value.trim();
    const styleRaw = recipeStyleInput.value.trim() || '{}';
    if (!name) {
      showToast('⚠️ 请先输入配方名称（如 思念-01）');
      return;
    }
    let parsedStyle = {};
    try {
      parsedStyle = JSON.parse(styleRaw);
    } catch (err) {
      showToast(`⚠️ 样式 JSON 格式有误：${err.message}`, 4000);
      return;
    }
    const existingIdx = editingRecipes.findIndex((r) => r.name.toLowerCase() === name.toLowerCase());
    const item = { name, basePreset, style: parsedStyle, styleJson: JSON.stringify(parsedStyle) };
    if (existingIdx >= 0) editingRecipes[existingIdx] = item;
    else editingRecipes.push(item);
    recipeNameInput.value = '';
    recipeBaseInput.value = '';
    recipeStyleInput.value = '';
    renderRecipeList();
    showToast(`✅ 已暂存配方「${name}」（别忘了点底部保存）`);
  });

  document.getElementById('vkStartServerBtn')?.addEventListener('click', async () => {
    const port = Number(portInput.value) || 5080;
    showToast('🚀 正在启动本地 VideoKit 网页服务器...');
    const res = await window.deskAPI.vkStartServer({ sourceDir: sourceDirInput.value.trim(), port });
    showToast(res?.ok ? `✅ ${res.message}` : `❌ ${res?.message || '启动失败'}`, 4000);
    refreshVideoKitStatusUI();
  });

  document.getElementById('vkStopServerBtn')?.addEventListener('click', async () => {
    const port = Number(portInput.value) || 5080;
    const res = await window.deskAPI.vkStopServer({ port });
    showToast(res?.message || '已停止');
    refreshVideoKitStatusUI();
  });

  document.getElementById('vkOpenExternalBtn')?.addEventListener('click', () => {
    const port = Number(portInput.value) || 5080;
    window.deskAPI.openExternal(`http://localhost:${port}`);
  });

  document.getElementById('vkOpenViewerBtn')?.addEventListener('click', () => {
    const port = Number(portInput.value) || 5080;
    window.deskAPI.openInViewer({ url: `http://localhost:${port}`, title: `VideoKit 本地剪辑 (localhost:${port})` });
  });

  document.getElementById('vkFetchPresetsBtn')?.addEventListener('click', async () => {
    const port = Number(portInput.value) || 5080;
    const res = await window.deskAPI.vkFetchPresets({ port, sourceDir: sourceDirInput.value.trim() });
    if (res && res.ok && res.presets) {
      const subEntries = Object.entries(res.presets.subtitle_presets || {});
      const scrollEntries = Object.entries(res.presets.scroll_presets || {});
      const overlayEntries = Object.entries(res.presets.overlay_presets || {});
      const allEntries = [
        ...subEntries.map(([id, meta]) => ({ id, kind: '字幕', meta: meta || {} })),
        ...scrollEntries.map(([id, meta]) => ({ id, kind: '滚动', meta: meta || {} })),
        ...overlayEntries.map(([id, meta]) => ({ id, kind: '叠加', meta: meta || {} }))
      ];

      presetBox.innerHTML = '';
      presetBox.style.maxHeight = '210px';

      const summaryEl = document.createElement('div');
      summaryEl.style.marginBottom = '6px';
      const customList = Array.isArray(res.customItems) ? res.customItems : [];
      const customText = customList.length > 0
        ? `｜自定义持久化预设 ${customList.length} 个`
        : '｜网页端浏览器缓存自建预设可在下方「4」登记复刻';
      summaryEl.textContent = `已拉取：字幕 ${subEntries.length} 个 · 滚动 ${scrollEntries.length} 个 · 叠加 ${overlayEntries.length} 个${customText}（点下方编号可预览样式与一键填入配方）`;
      presetBox.appendChild(summaryEl);

      const chipWrap = document.createElement('div');
      chipWrap.style.cssText = 'display:flex; flex-wrap:wrap; gap:5px; margin-bottom:6px;';

      const detailCard = document.createElement('div');
      detailCard.style.cssText = 'display:none; padding:8px 10px; border-radius:8px; background:rgba(15,23,42,0.75); border:1px solid rgba(148,163,184,0.25); font-size:12px;';

      const renderPresetVisualPreview = (entry) => {
        const m = entry.meta || {};
        const st = (m.style && typeof m.style === 'object') ? m.style : m;
        const label = m.name || m.label || m.title || m.displayName || m.cnName || '';
        const bgColor = st.bgColor || st.backgroundColor || st.boxColor || '#111827';
        const textColor = st.color || st.textColor || st.fontColor || '#FFFFFF';
        const fontSize = st.fontSize || m.fontSize || '';
        const fontFamily = st.fontFamily || m.fontFamily || m.font || '';
        const strokeColor = st.strokeColor || st.outlineColor || st.borderColor || '';
        const pos = st.position || st.align || m.position || '';

        const paramSummary = [
          label ? `名称: ${label}` : 'VideoKit 未返回中文名称（仅编号）',
          fontSize ? `字号: ${fontSize}` : '',
          fontFamily ? `字体: ${fontFamily}` : '',
          textColor ? `字色: ${textColor}` : '',
          strokeColor ? `描边: ${strokeColor}` : '',
          pos ? `位置: ${pos}` : ''
        ].filter(Boolean).join(' · ');

        detailCard.style.display = 'block';
        detailCard.innerHTML = `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:220px;">
              <div style="min-width:108px; max-width:180px; padding:6px 10px; border-radius:6px; background:${escapeHtml(String(bgColor))}; color:${escapeHtml(String(textColor))}; border:1px solid ${escapeHtml(String(strokeColor || 'rgba(255,255,255,0.25)'))}; font-weight:600; text-align:center; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${escapeHtml(label || entry.id)}
              </div>
              <div style="line-height:1.45; opacity:0.92;">
                <div><strong>${escapeHtml(entry.id)}</strong>（${escapeHtml(entry.kind)}预设）</div>
                <div style="opacity:0.8;">${escapeHtml(paramSummary)}</div>
              </div>
            </div>
            <button type="button" class="btn-secondary vk-apply-preset-btn" style="padding:4px 10px; font-size:12px;">填入下方配方</button>
          </div>
        `;

        detailCard.querySelector('.vk-apply-preset-btn')?.addEventListener('click', () => {
          const nameInput = document.getElementById('vkRecipeNameInput');
          const baseInput = document.getElementById('vkRecipeBaseInput');
          const styleInput = document.getElementById('vkRecipeStyleInput');
          if (baseInput) baseInput.value = entry.id;
          if (nameInput && !nameInput.value.trim()) {
            nameInput.value = label || entry.id;
          }
          if (styleInput) {
            const compactStyle = {};
            if (fontSize) compactStyle.fontSize = fontSize;
            if (textColor) compactStyle.color = textColor;
            if (bgColor && bgColor !== '#111827') compactStyle.backgroundColor = bgColor;
            if (fontFamily) compactStyle.fontFamily = fontFamily;
            styleInput.value = Object.keys(compactStyle).length > 0 ? JSON.stringify(compactStyle) : '';
          }
          showToast(`已将 ${entry.id} 填入下方「4️⃣ 常用字幕配方库」`);
        });
      };

      const maxChips = 60;
      allEntries.slice(0, maxChips).forEach((entry) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'btn-ghost';
        chip.style.cssText = 'padding:2px 7px; font-size:11px; line-height:1.4;';
        const mName = entry.meta?.name || entry.meta?.label || entry.meta?.title || '';
        chip.textContent = mName ? `${entry.id}·${mName}` : entry.id;
        chip.title = `点击查看 ${entry.id} 样式预览与一键填入配方`;
        chip.addEventListener('click', () => {
          chipWrap.querySelectorAll('button').forEach((b) => b.classList.remove('is-active'));
          chip.classList.add('is-active');
          renderPresetVisualPreview(entry);
        });
        chipWrap.appendChild(chip);
      });

      if (allEntries.length > maxChips) {
        const moreSpan = document.createElement('span');
        moreSpan.style.cssText = 'font-size:11px; opacity:0.7; align-self:center;';
        moreSpan.textContent = `等共 ${allEntries.length} 个（在下方「底层预设编号」可直接输任意编号如 se-01 / sc-239）`;
        chipWrap.appendChild(moreSpan);
      }

      if (customList.length > 0) {
        const customHeader = document.createElement('div');
        customHeader.style.cssText = 'font-size:11px; font-weight:600; color:#a5b4fc; margin:4px 0;';
        customHeader.textContent = `✨ 已自动抓取 VideoKit 自建预设 (${customList.length} 个 · 直接拿名字建监控文件夹即可，支持「T字幕+覆层组」用 + 号组合)：`;
        presetBox.appendChild(customHeader);

        const customWrap = document.createElement('div');
        customWrap.style.cssText = 'display:flex; flex-wrap:wrap; gap:5px; margin-bottom:8px;';
        customList.slice(0, 80).forEach((c) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-secondary';
          btn.style.cssText = 'padding:2px 8px; font-size:11px; line-height:1.4;';
          const badge = c.kind === 'overlay_group' ? `[覆层·${c.layerCount || 1}层]` : (c.kind === 'decor' ? '[装饰]' : '[T字幕]');
          btn.textContent = `${badge} ${c.name}`;
          btn.title = '点击复制预设名（直接用于监控子文件夹名）并预览';
          btn.addEventListener('click', () => {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(c.name).catch(() => {});
            }
            showToast(`📋 已复制自建预设名「${c.name}」，直接新建同名监控子文件夹即可生效`);
          });
          customWrap.appendChild(btn);
        });
        presetBox.appendChild(customWrap);
      }

      presetBox.appendChild(chipWrap);
      presetBox.appendChild(detailCard);
      showToast(`✅ 已拉取 ${allEntries.length} 个 VideoKit 实时预设`);
    } else {
      presetBox.textContent = `❌ ${res?.message || '拉取失败，请先启动本地服务'}`;
    }
  });

  document.getElementById('vkBroadcastRuleBtn')?.addEventListener('click', async () => {
    if (!state.accounts || state.accounts.length === 0) {
      showToast('当前没有组员账号');
      return;
    }
    const tag = (tagInput.value || '[VK渲染]').trim() || '[VK渲染]';
    const recipeNames = editingRecipes.map((r) => r.name);
    const presetHint = recipeNames.length > 0 ? recipeNames.join(' / ') : 'se-01';
    const ruleMsg = [
      '【VideoKit 全自动对齐与字幕压制协作规范】',
      '1. 请将同名素材上传到团队 Google Drive 待压制目录的对应预设子文件夹（不要只发 /home/hatch 云端路径）：',
      '   • 方式一（推荐·免做SRT）：同名视频 (.mp4) + 人声音频 (.mp3/.wav) + 纯文本文案 (.txt)，系统会自动对齐时间轴并混音出片。',
      '   • 方式二（已有字幕）：同名视频 (.mp4) + 字幕 (.srt)。',
      '2. 若使用自动监控文件夹：上传到位后无需再发指令，后台会自动压制并归档到 _已处理。',
      '3. 若需要指令触发并等待回执，请严格按以下格式单独输出一行（文件名与 Google Drive 一致）：',
      `${tag} {"video":"01.mp4","audio":"01.mp3","txt":"01.txt","preset":"${recipeNames[0] || 'se-01'}"}`,
      `可用配方/预设参考：${presetHint}。输出后请等待系统回复“已完成字幕压制”再继续下一步。`
    ].join('\n');

    showToast(`📢 正在向全部 ${state.accounts.length} 名组员下发 VideoKit 协作规范...`);
    await dispatchToTargets([...state.accounts], ruleMsg, null);
  });

  document.getElementById('vkScanNowBtn')?.addEventListener('click', async () => {
    const watchRoot = watchRootInput.value.trim();
    if (!watchRoot) {
      showToast('⚠️ 请先选择监控根目录');
      return;
    }
    showToast('🔍 正在立即扫描监控文件夹...');
    await window.deskAPI.vkScanWatchNow({
      watchRoot,
      outputDir: outputDirInput.value.trim(),
      port: Number(portInput.value) || 5080,
      sourceDir: sourceDirInput.value.trim(),
      alignLanguage: alignLangSelect ? alignLangSelect.value : 'auto',
      voiceBgVolume: voiceBgVolumeSelect ? Number(voiceBgVolumeSelect.value) : 0,
      recipes: editingRecipes
    });
  });

  document.getElementById('vkClearLogsBtn')?.addEventListener('click', async () => {
    await window.deskAPI.vkClearLogs();
    renderVkLogs([]);
  });

  document.getElementById('vkSaveBtn')?.addEventListener('click', async () => {
    state.videoKit = {
      sourceDir: sourceDirInput.value.trim(),
      port: Number(portInput.value) || 5080,
      bridgeEnabled: bridgeToggle.checked,
      triggerTag: tagInput.value.trim() || '[VK渲染]',
      outputDir: outputDirInput.value.trim(),
      syncDir: syncDirInput ? syncDirInput.value.trim() : '',
      autoReply: autoReplyToggle.checked,
      replyTemplate: replyTplInput.value.trim(),
      watchEnabled: watchToggle.checked,
      watchRoot: watchRootInput.value.trim(),
      alignLanguage: alignLangSelect ? alignLangSelect.value : 'auto',
      voiceBgVolume: voiceBgVolumeSelect ? Number(voiceBgVolumeSelect.value) : 0,
      chromeExtDir: chromeExtDirInput ? chromeExtDirInput.value.trim() : '',
      chromeSnapSplit: chromeSnapSplitToggle ? chromeSnapSplitToggle.checked : true,
      autoLaunchChrome: autoLaunchChromeToggle ? autoLaunchChromeToggle.checked : false,
      recipes: editingRecipes.map((x) => ({ ...x }))
    };
    await persist();
    await window.deskAPI.vkSyncWatchFolders({
      enabled: state.videoKit.watchEnabled,
      watchRoot: state.videoKit.watchRoot,
      outputDir: state.videoKit.outputDir,
      port: state.videoKit.port,
      sourceDir: state.videoKit.sourceDir,
      alignLanguage: state.videoKit.alignLanguage,
      voiceBgVolume: state.videoKit.voiceBgVolume,
      recipes: state.videoKit.recipes
    });
    showToast('💾 VideoKit 配置已保存并生效');
  });

  // 启动后延迟 3 秒自动恢复文件夹监控（方案 3）及可选自动打开专属剪辑 Chrome
  setTimeout(() => {
    const cfg = state?.videoKit;
    if (cfg && cfg.watchEnabled && cfg.watchRoot) {
      window.deskAPI.vkSyncWatchFolders({
        enabled: true,
        watchRoot: cfg.watchRoot,
        outputDir: cfg.outputDir || '',
        port: cfg.port || 5080,
        sourceDir: cfg.sourceDir || '',
        alignLanguage: cfg.alignLanguage || 'auto',
        voiceBgVolume: Number.isFinite(Number(cfg.voiceBgVolume)) ? Number(cfg.voiceBgVolume) : 0,
        recipes: cfg.recipes || []
      });
    }
    if (cfg && cfg.autoLaunchChrome) {
      window.deskAPI.vkLaunchChrome({
        port: cfg.port || 5080,
        sourceDir: cfg.sourceDir || '',
        extDir: cfg.chromeExtDir || '',
        snapSplit: cfg.chromeSnapSplit !== false,
        openExtensionsPage: false,
        autoStartServer: true
      });
    }
  }, 3000);
})();


// ===== v6 增强：顶部审批一键暂停 + 点击通知直达组员 + Flow 登录态一键巡检 =====
(function initV6Enhancements() {
  const quickApproverBtn = document.getElementById('quickToggleApproverBtn');
  const syncQuickApproverBtn = () => {
    if (!quickApproverBtn) return;
    const enabled = Boolean(state?.approver?.enabled);
    quickApproverBtn.textContent = enabled ? '🛡️ 审批: 开' : '⏸️ 审批: 已暂停';
    quickApproverBtn.style.opacity = enabled ? '1' : '0.72';
  };
  if (quickApproverBtn) {
    quickApproverBtn.addEventListener('click', async () => {
      if (!state.approver) state.approver = {};
      state.approver.enabled = !state.approver.enabled;
      await persist();
      syncQuickApproverBtn();
      showToast(state.approver.enabled ? '🛡️ 已恢复全部自动审批' : '⏸️ 已暂停全部自动审批（人工接管模式）');
    });
    setTimeout(syncQuickApproverBtn, 600);
    setInterval(syncQuickApproverBtn, 3000);
  }

  const checkFlowBtn = document.getElementById('flowPoolCheckLoginBtn');
  if (checkFlowBtn && window.deskAPI?.flowCheckProfiles) {
    checkFlowBtn.addEventListener('click', async () => {
      const pool = state?.flowBridge?.pool || [];
      if (pool.length === 0) {
        showToast('号池为空，请先添加 Flow 槽位');
        return;
      }
      const res = await window.deskAPI.flowCheckProfiles({ slotIds: pool.map((p) => p.id) });
      if (res?.ok && res.statuses) {
        let logged = 0;
        pool.forEach((p) => {
          const st = res.statuses[p.id];
          p.chromeLoggedIn = Boolean(st?.loggedIn);
          if (p.chromeLoggedIn) logged += 1;
        });
        await persist();
        renderFlowPoolList();
        showToast(`🔍 巡检完成：${logged}/${pool.length} 个 Flow 槽位已在真实 Chrome 完成登录`, 4000);
      }
    });
  }

  if (window.deskAPI?.onFocusAccount) {
    window.deskAPI.onFocusAccount((accountId) => {
      if (!accountId) return;
      if (state?.leader && accountId === state.leader.id) {
        if (typeof switchToLeaderView === 'function') switchToLeaderView();
        return;
      }
      const acc = (state?.accounts || []).find((a) => a.id === accountId);
      if (acc && typeof selectAccount === 'function') {
        selectAccount(acc.id);
      }
    });
  }
})();


// ===== v0.15.12 增强：自动补全团队高频自动跟进规则（不覆盖已有自定义规则） =====
(function mergeTeamFollowUpRulesV12() {
  const builtinV12 = [
    { id: 'fu-login-table', keywords: '登录卡,填一下密码,填密码,填一下邮箱,会话全掉了,直接用表里的账号登,让你填卡', reply: '你自己从表格里提取资料去登陆，不用让我填卡。' },
    { id: 'fu-browser-reset', keywords: '卡在登录,验证墙,reCAPTCHA,登录卡过期,窗口死了', reply: '关闭卡住的浏览器，重新配置新的浏览器，然后从表格里提取资料继续登陆生成。' },
    { id: 'fu-continue', keywords: '回一句"继续",回一句“继续”,安全检查标记,要我现在就把,等你点头,等你一句话', reply: '继续' },
    { id: 'fu-claim-task', keywords: '领哪一单,这单领不领,要不要领', reply: '领吧，以后类似领单的问题直接和组长沟通，不用问我。' },
    { id: 'fu-rotate-quota', keywords: '还是换个账号,怎么走，你定一下', reply: '直接轮换一个新账号从表格提取资料登录，继续做。' }
  ];
  setTimeout(async () => {
    if (!state || !state.followUp) return;
    state.followUp.rules = state.followUp.rules || [];
    const existingIds = new Set(state.followUp.rules.map((r) => r.id));
    let added = false;
    builtinV12.forEach((rule) => {
      if (!existingIds.has(rule.id)) {
        state.followUp.rules.push(rule);
        added = true;
      }
    });
    if (added) {
      await persist();
    }
  }, 1500);
})();


/* ============================================================================
 * 🎬 预设与压制中心前端控制器 (Studio v0.15.13)
 * ============================================================================ */
let studioPresets = [];
let studioCurrentPresetId = '';
let studioSelectedMemberIds = new Set();
let studioImportCandidates = [];
const studioCapturedMsgKeys = new Set();
const studioNotifiedJobIds = new Set();

function makeDefaultStudioPreset(name = '新预设') {
  return {
    id: `stp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    formMode: 'video_voice_sub_bgm',
    width: 1080,
    height: 1920,
    fps: 30,
    motion: 'none',
    durationMode: 'audio',
    fixedDuration: 8,
    subtitle: {
      font_family: 'Roboto',
      fontsize: 64,
      bold: true,
      color_text: '#ffffff',
      color_high: '#ffd700',
      color_outline: '#000000',
      border_width: 3,
      color_bg: '#000000',
      pos_x: 0.5,
      pos_y: 0.52,
      karaoke_highlight: true,
      use_stroke: true,
      scrolling_mode: false
    },
    overlays: []
  };
}

function getStudioCurrentPreset() {
  return studioPresets.find(p => p.id === studioCurrentPresetId) || null;
}

function syncFormToCurrentPreset() {
  const p = getStudioCurrentPreset();
  if (!p) return null;
  p.name = (document.getElementById('studioPresetNameInput')?.value || '').trim() || p.name;
  p.formMode = document.getElementById('studioFormModeSelect')?.value || 'video_voice_sub_bgm';
  p.width = Number(document.getElementById('studioWidthInput')?.value) || 1080;
  p.height = Number(document.getElementById('studioHeightInput')?.value) || 1920;
  p.fps = Number(document.getElementById('studioFpsInput')?.value) || 30;
  p.motion = document.getElementById('studioMotionSelect')?.value || 'none';
  p.durationMode = document.getElementById('studioDurationModeSelect')?.value || 'audio';
  p.fixedDuration = Number(document.getElementById('studioFixedDurationInput')?.value) || 8;
  p.subtitle = {
    ...(p.subtitle || {}),
    font_family: (document.getElementById('studioFontFamilyInput')?.value || 'Roboto').trim(),
    fontsize: Number(document.getElementById('studioFontSizeInput')?.value) || 64,
    color_text: document.getElementById('studioColorTextInput')?.value || '#ffffff',
    color_high: document.getElementById('studioColorHighInput')?.value || '#ffd700',
    color_outline: document.getElementById('studioColorOutlineInput')?.value || '#000000',
    border_width: Number(document.getElementById('studioBorderWidthInput')?.value) || 0,
    color_bg: document.getElementById('studioBgColorInput')?.value || '#000000',
    pos_x: Number(document.getElementById('studioPosXInput')?.value ?? 0.5),
    pos_y: Number(document.getElementById('studioPosYInput')?.value ?? 0.52),
    bold: Boolean(document.getElementById('studioBoldChk')?.checked),
    karaoke_highlight: Boolean(document.getElementById('studioKaraokeChk')?.checked),
    use_stroke: Boolean(document.getElementById('studioUseStrokeChk')?.checked),
    scrolling_mode: Boolean(document.getElementById('studioScrollModeChk')?.checked)
  };
  return p;
}

function renderStudioPresetForm() {
  const sel = document.getElementById('studioPresetSelect');
  const cnt = document.getElementById('studioPresetCount');
  const activeFolder = window.__studioActiveFolder || 'all';
  const filtered = activeFolder === 'all'
    ? studioPresets
    : studioPresets.filter(p => (p && (p.folder || 'mine')) === activeFolder);
  const folderIcon = { videokit: '📦', mine: '⭐', overlay: '✨', combo: '🧩' };
  if (cnt) {
    cnt.textContent = activeFolder === 'all'
      ? `${studioPresets.length} 个预设`
      : `当前夹子 ${filtered.length} / 共 ${studioPresets.length} 个预设`;
  }
  if (sel) {
    sel.innerHTML = '';
    if (!filtered.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '（当前夹子暂无预设，可切换夹子或新建/导入）';
      sel.appendChild(opt);
    } else {
      if (!filtered.some(p => p.id === studioCurrentPresetId)) {
        studioCurrentPresetId = filtered[0].id;
      }
      for (const p of filtered) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${folderIcon[p.folder || 'mine'] || '⭐'} ${p.name}`;
        if (p.id === studioCurrentPresetId) opt.selected = true;
        sel.appendChild(opt);
      }
    }
  }
  const curFolderSel = document.getElementById('studioPresetFolderSelect');
  const curPreset = getStudioCurrentPreset();
  if (curFolderSel && curPreset) curFolderSel.value = curPreset.folder || 'mine';
  if (typeof window.syncModalStudioPresetSelect === 'function') {
    window.syncModalStudioPresetSelect();
  }
  const p = getStudioCurrentPreset();
  if (!p) {
    const ovBox = document.getElementById('studioOverlayList');
    if (ovBox) ovBox.innerHTML = '<div class="muted-hint">请先新建空白预设，或从工程/预设文件选择导入。</div>';
    return;
  }
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
  const sub = p.subtitle || {};
  setVal('studioPresetNameInput', p.name || '');
  setVal('studioFormModeSelect', p.formMode || 'video_voice_sub_bgm');
  setVal('studioWidthInput', p.width || 1080);
  setVal('studioHeightInput', p.height || 1920);
  setVal('studioFpsInput', p.fps || 30);
  setVal('studioMotionSelect', p.motion || 'none');
  setVal('studioDurationModeSelect', p.durationMode || 'audio');
  setVal('studioFixedDurationInput', p.fixedDuration || 8);
  setVal('studioFontFamilyInput', sub.font_family || 'Roboto');
  setVal('studioFontSizeInput', sub.fontsize || 64);
  setVal('studioColorTextInput', sub.color_text || '#ffffff');
  setVal('studioColorHighInput', sub.color_high || '#ffd700');
  setVal('studioColorOutlineInput', sub.color_outline || '#000000');
  setVal('studioBorderWidthInput', sub.border_width ?? 3);
  setVal('studioBgColorInput', sub.color_bg || '#000000');
  setVal('studioPosXInput', sub.pos_x ?? 0.5);
  setVal('studioPosYInput', sub.pos_y ?? 0.52);
  setChk('studioBoldChk', sub.bold !== false);
  setChk('studioKaraokeChk', sub.karaoke_highlight !== false);
  setChk('studioUseStrokeChk', sub.use_stroke !== false);
  setChk('studioScrollModeChk', Boolean(sub.scrolling_mode));
  renderStudioOverlayList(p);
}

function renderStudioOverlayList(p) {
  const box = document.getElementById('studioOverlayList');
  if (!box) return;
  const list = Array.isArray(p?.overlays) ? p.overlays : [];
  if (!list.length) {
    box.innerHTML = '<div class="muted-hint">当前预设无覆层。</div>';
    return;
  }
  box.innerHTML = '';
  list.forEach((ov, idx) => {
    const row = document.createElement('div');
    row.className = 'studio-ov-item';
    const typeLabel = ov.type || 'layer';
    const desc = ov.name || (typeof ov.content === 'string' ? ov.content.split(/[\\/]/).pop().slice(0, 32) : '') || ov.scroll_title || `#${idx + 1}`;
    const moveHint = ov.anim_dest_enabled ? ` · 位移(${ov.anim_start_x},${ov.anim_start_y})→(${ov.anim_end_x},${ov.anim_end_y})` : '';
    row.innerHTML = `
      <label class="studio-check" style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
        <input type="checkbox" data-ov-idx="${idx}" ${ov.disabled ? '' : 'checked'} />
        <span>[${typeLabel}] ${desc}${moveHint}</span>
      </label>
    `;
    const chk = row.querySelector('input');
    chk.addEventListener('change', () => {
      ov.disabled = !chk.checked;
    });
    box.appendChild(row);
  });
}

function renderStudioMemberChips() {
  const box = document.getElementById('studioMemberChips');
  if (!box) return;
  const accounts = Array.isArray(state?.accounts) ? state.accounts : [];
  if (!accounts.length) {
    box.innerHTML = '<div class="muted-hint">暂无组员，请先在总指挥中心添加组员。</div>';
    return;
  }
  box.innerHTML = '';
  for (const acc of accounts) {
    const chip = document.createElement('span');
    chip.className = 'studio-member-chip' + (studioSelectedMemberIds.has(acc.id) ? ' selected' : '');
    chip.textContent = acc.name || acc.id;
    chip.addEventListener('click', () => {
      if (studioSelectedMemberIds.has(acc.id)) studioSelectedMemberIds.delete(acc.id);
      else studioSelectedMemberIds.add(acc.id);
      renderStudioMemberChips();
    });
    box.appendChild(chip);
  }
}

function buildStudioSopMessage() {
  const p = syncFormToCurrentPreset() || makeDefaultStudioPreset('默认基准');
  const note = (document.getElementById('studioTaskNoteInput')?.value || '').trim();
  const baseline = {
    presetName: p.name,
    formMode: p.formMode,
    width: p.width,
    height: p.height,
    fps: p.fps,
    motion: p.motion,
    durationMode: p.durationMode,
    fixedDuration: p.fixedDuration,
    subtitle: p.subtitle,
    overlays: (p.overlays || []).filter(ov => ov && !ov.disabled)
  };
  return [
    `【Velo X 视频压制派单 · 严格按基准生成 JSON】`,
    note ? `本次任务要求：${note}` : `本次任务要求：请根据当前文案与素材生成对应批量压制 JSON。`,
    ``,
    `工作流程要求（SOP）：`,
    `1. 严格锁定下方基准预设中的文字大小、字体、颜色、描边、运动方式、覆层与时长参数，不得擅自修改视觉风格；`,
    `2. 素材来源与强防串台规范：每条任务必须以统一任务单号（如 "A-1265"）命名 id，并在 JSON 中明确标注 sourceMode（"muse_generated"=Muse自产图转视频/口播，"local_library"=本地素材库）；videoPath、audioPath、srtPath 必须为同一任务单号的配套文件或下载直链，禁止跨任务混配；bgmPath 写 "__AUTO_BGM__" 则由本地防重曲库自动抽取；`,
    `3. 不要自己在云端运行 FFmpeg，完成后直接将标准 JSON 包裹在 [VK_JOB_JSON] 和 [/VK_JOB_JSON] 标签之间回复给我，Velo X 将自动入队 1:1 本地压制。`,
    ``,
    `锁定基准预设 JSON：`,
    '```json',
    JSON.stringify(baseline, null, 2),
    '```',
    ``,
    `返回格式示例（必须严格用 [VK_JOB_JSON] 包裹）：`,
    `[VK_JOB_JSON]`,
    `{`,
    `  "tasks": [`,
    `    {`,
    `      "id": "job_001",`,
    `      "presetName": "${p.name}",
      "bgPath": "A-101.png（上传到同步的 Google Drive 素材目录后只写文件名）",`,
    `      "audioPath": "/素材绝对路径/voice01.mp3",`,
    `      "srtPath": "/素材绝对路径/sub01.srt",`,
    `      "bgmPath": "__AUTO_BGM__"`,
    `    }`,
    `  ]`,
    `}`,
    `[/VK_JOB_JSON]`
  ].join('\n');
}

function getStudioRuntimePaths() {
  return {
    assetRoot: (document.getElementById('studioAssetRootInput')?.value || '').trim(),
    bgmDir: (document.getElementById('studioBgmDirInput')?.value || '').trim(),
    outputDir: (document.getElementById('studioOutputDirInput')?.value || '').trim(),
    autoLoudnessCheck: Boolean(document.getElementById('studioAutoLoudnessChk')?.checked)
  };
}

function parseStudioJobPayload(rawText) {
  const cleaned = String(rawText || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  const parsed = JSON.parse(cleaned);
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray(parsed.tasks)) return parsed.tasks;
  return [parsed];
}

async function enqueueStudioJobsFromRaw(rawJsonText, account = null) {
  const tasks = parseStudioJobPayload(rawJsonText);
  const fallbackPreset = syncFormToCurrentPreset();
  const rt = getStudioRuntimePaths();
  const searchRoots = [rt.assetRoot, rt.bgmDir].filter(Boolean);
  const rawTasks = (tasks.length === 1 && tasks[0] && Array.isArray(tasks[0].jobs)) ? tasks[0].jobs : tasks;
  let count = 0;
  for (const rawT of rawTasks) {
    const t = { ...rawT };
    // Auto-match preset by presetName or presetId if Muse specifies it
    const targetPresetName = (t.presetName || '').trim();
    const targetPresetId = (t.presetId || '').trim();
    const matchedPreset = (targetPresetId && studioPresets.find(x => x && x.id === targetPresetId))
      || (targetPresetName && studioPresets.find(x => x && x.name === targetPresetName))
      || fallbackPreset;
    const p = matchedPreset || fallbackPreset;

    // Schema compatibility fixes
    if (!t.bgPath && t.videoPath) t.bgPath = t.videoPath;
    if (t.bgmPath === 'AUTO_BGM') t.bgmPath = '__AUTO_BGM__';
    if (Array.isArray(t.segments) && t.segments.length > 0 && typeof t.segments[0] === 'string') {
      const totalDur = Number(t.fixedDuration || p?.fixedDuration || (t.segments.length * 2.8)) || 8;
      const step = Number((totalDur / t.segments.length).toFixed(2));
      t.segments = t.segments.map((txt, idx) => ({
        start: Number((idx * step).toFixed(2)),
        end: Number(((idx + 1) * step).toFixed(2)),
        text: String(txt || '').trim()
      }));
    }

    const mergedTask = {
      width: p?.width || 1080,
      height: p?.height || 1920,
      fps: p?.fps || 30,
      motion: p?.motion || 'none',
      durationMode: p?.durationMode || 'audio',
      fixedDuration: p?.fixedDuration || 8,
      subtitle: { ...(p?.subtitle || {}), ...(t.subtitle || {}) },
      overlays: Array.isArray(t.overlays) ? t.overlays : (p?.overlays || []),
      ...t
    };
    if (p?.formMode === 'poster_audio_overlay' || p?.formMode === 'video_bgm_only') {
      mergedTask.showSubtitle = false;
    }
    if (typeof window.buildV16AutoWatermarkOverlays === 'function' && t.disableWatermark !== true) {
      const wmOverlays = window.buildV16AutoWatermarkOverlays(mergedTask, p);
      if (wmOverlays.length > 0) {
        mergedTask.overlays = [...(Array.isArray(mergedTask.overlays) ? mergedTask.overlays : []), ...wmOverlays];
      }
    }
    await window.deskAPI.studioEnqueueJob({
      title: mergedTask.id || `任务_${count + 1}`,
      presetName: p?.name || t.presetName || '',
      accountId: account?.id || '',
      accountName: account?.name || '',
      taskData: mergedTask,
      outputDir: rt.outputDir,
      bgmDir: rt.bgmDir,
      searchRoots,
      autoLoudnessCheck: rt.autoLoudnessCheck,
      dateSubfolder: document.getElementById('v165DateSubfolderChk')?.checked ?? true,
      antiOverwrite: document.getElementById('v165AntiOverwriteChk')?.checked ?? true
    });
    count++;
  }
  showToast(`✅ 已将 ${count} 条任务加入本地单队列压制`, 3000);
}

function evaluateStudioJobJsonForAccount(account, incomingMsg) {
  return; // v0.16.0: 已切换为 Google Drive 投递箱模式，关闭聊天框抓包
  const autoChk = document.getElementById('studioAutoCaptureChk');
  if (autoChk && !autoChk.checked) return;
  if (typeof window.tryCaptureStudioPresetFromMessage === 'function') window.tryCaptureStudioPresetFromMessage(incomingMsg);
  if (!incomingMsg || !incomingMsg.includes('[VK_JOB_JSON]')) return;
  const m = incomingMsg.match(/\[VK_JOB_JSON\]([\s\S]*?)\[\/VK_JOB_JSON\]/i);
  if (!m || !m[1]) return;
  const key = `stj:${account?.id}:${m[1].slice(0, 180)}`;
  if (studioCapturedMsgKeys.has(key)) return;
  studioCapturedMsgKeys.add(key);
  enqueueStudioJobsFromRaw(m[1], account).catch(err => {
    showToast(`⚠️ 自动解析 [${account?.name}] 的压制 JSON 失败: ${err.message}`, 4000);
  });
}

function renderStudioQueue(queue = []) {
  const box = document.getElementById('studioQueueList');
  const resumeBtn = document.getElementById('studioResumeInterruptedBtn');
  const interCnt = (queue || []).filter((x) => x.status === 'interrupted').length;
  if (resumeBtn) {
    resumeBtn.classList.toggle('hidden', interCnt === 0);
    if (interCnt > 0) resumeBtn.textContent = `▶️ 续跑中断任务 (${interCnt})`;
  }
  if (!box) return;
  if (!queue.length) {
    box.innerHTML = '<div class="muted-hint">队列空闲中。填好背景素材后点单行「🎬 压制」或右上角「🚀 批量压制勾选行」即可开始。</div>';
    return;
  }
  box.innerHTML = '';
  for (const j of [...queue].reverse()) {
    const el = document.createElement('div');
    el.className = 'studio-queue-item';
    const badge = j.status === 'done'
      ? '✅ 完成'
      : j.status === 'running'
        ? `⏳ 压制中 ${j.progress || 0}%`
        : j.status === 'error'
          ? '❌ 失败'
          : j.status === 'interrupted'
            ? '⏸️ 上次中断'
            : '🕒 排队中';
    const lufsStr = j.metrics?.checked && j.metrics.lufs !== null ? ` · 响度 ${j.metrics.lufs.toFixed(1)} LUFS${j.metrics.fixed ? '(已自动兜底)' : ''}` : '';
    const engMap = {
      'advent-native': '🔥 网站原生 Advent 引擎',
      'vk-kernel-native': '🔥 网站原生 VK 内核',
      'fallback-canvas': '⚠️ 离线兜底 Canvas',
      'ass-fallback': '⚠️ ASS 平面兜底'
    };
    const engTag = j.renderEngine ? ` · ${engMap[j.renderEngine] || j.renderEngine}` : '';
    const diagLine = (j.renderEngine && (j.renderEngine === 'fallback-canvas' || j.renderEngine === 'ass-fallback') && j.renderDiag)
      ? `<div style="font-size:10.5px;color:#fbbf24;margin-top:2px;word-break:break-all;">诊断：${escapeHtml(j.renderDiag.slice(0, 220))}</div>`
      : '';
    el.innerHTML = `
      <div class="q-head">
        <strong>${j.title}${j.accountName ? ` · [${j.accountName}]` : ''}${engTag}</strong>
        <span>${badge}</span>
      </div>
      ${diagLine}
      ${j.outputPath && j.status === 'done' ? `<div class="q-ok">输出：${j.outputPath}${lufsStr}</div>` : ''}
      ${j.error ? `<div class="q-err">${j.error}</div>` : ''}
      ${(j.status === 'error' || j.status === 'interrupted') ? `<div style="margin-top:4px;"><button type="button" class="btn-secondary xs-btn q-retry-single-btn">🔁 单独重跑</button></div>` : ''}
    `;
    el.querySelector('.q-retry-single-btn')?.addEventListener('click', async () => {
      const res = await window.deskAPI?.studioRetryJob?.({ jobId: j.id });
      if (res && res.ok) showToast(`🔁 已重新排队压制：${j.title || j.id}`);
      else showToast(`⚠️ ${res?.error || '重跑失败'}`);
    });
    box.appendChild(el);

    if (j.status === 'done' && j.accountId && !studioNotifiedJobIds.has(j.id)) {
      studioNotifiedJobIds.add(j.id);
      const acc = (state?.accounts || []).find(a => a.id === j.accountId);
      if (acc && typeof sendDirectReplyToAccount === 'function') {
        const msg = `✅ Velo X 本地压制已完成：${j.outputPath}${lufsStr}（预设：${j.presetName || '默认'}），请继续填表交审。`;
        sendDirectReplyToAccount(acc, msg, null, null, true, true).catch(() => {});
      }
    }
  }
}

function extractImportCandidates(data) {
  const candidates = [];
  if (!data || typeof data !== 'object') return candidates;
  if (data.format === 'velox-studio-preset' && data.preset) {
    candidates.push({ label: `[Velo X 预设] ${data.preset.name || '未命名'}`, preset: data.preset });
    return candidates;
  }
  if (Array.isArray(data.tabs)) {
    const seenNames = new Set();
    for (const tab of data.tabs) {
      const tasks = Array.isArray(tab.tasks) ? tab.tasks : [];
      if (!tasks.length) continue;
      for (const tk of tasks) {
        const pname = (tk._overlayPresetName || '').trim();
        const key = pname ? `preset:${pname}` : `tab:${tab.name || tab.id}`;
        if (seenNames.has(key)) continue;
        seenNames.add(key);
        const rawStyle = tk.subtitleStyle || tk.style || data.style || {};
        candidates.push({
          label: pname ? `[工程预设] ${pname}（来自标签：${tab.name || tab.id}）` : `[标签页模板] ${tab.name || tab.id}`,
          rawTask: tk,
          rawStyle
        });
      }
    }
    return candidates;
  }
  candidates.push({
    label: `[JSON 预设] ${data.name || data.id || '导入预设'}`,
    rawTask: data,
    rawStyle: data.subtitle || data.style || {}
  });
  return candidates;
}

function cleanPathInRenderer(p) {
  if (!p || typeof p !== 'string') return p;
  let s = p.trim();
  if (/^(?:file|local-media):\/\//i.test(s)) {
    s = s.replace(/^(?:file|local-media):\/\//i, '');
    try { s = decodeURIComponent(s); } catch (_) {}
  }
  return s;
}

async function initStudioWorkspace() {
  if (!window.deskAPI?.studioLoadPresets) return;
  const res = await window.deskAPI.studioLoadPresets();
  studioPresets = Array.isArray(res?.presets) ? res.presets : [];
  if (typeof window.mergeBuiltinVideoKitPresets === 'function') {
    window.mergeBuiltinVideoKitPresets();
  }
  studioCurrentPresetId = studioPresets[0]?.id || '';
  renderStudioPresetForm();
  renderStudioMemberChips();

  const syncStudioQueueMetaUI = (payload = {}) => {
    const active = Number(payload?.activeWorkers ?? (Array.isArray(payload?.queue) ? payload.queue.filter((x) => x.status === 'running').length : 0));
    const maxC = Number(payload?.maxConcurrency) || 1;
    const badge = document.getElementById('studioQueueConcurrencyBadge');
    if (badge) badge.textContent = `运行 ${active}/${maxC}`;
    const sel = document.getElementById('studioConcurrencySelect');
    if (sel && String(sel.value) !== String(maxC)) sel.value = String(maxC);
  };
  window.deskAPI.onStudioQueueUpdate?.((payload) => {
    renderStudioQueue(payload?.queue || []);
    syncStudioQueueMetaUI(payload || {});
  });
  const qRes = await window.deskAPI.studioGetQueue?.();
  if (qRes?.queue) {
    renderStudioQueue(qRes.queue);
    syncStudioQueueMetaUI(qRes);
  }
  (async () => {
    try {
      const st = await window.deskAPI.studioGetSettings?.();
      const encSel = document.getElementById('studioEncoderModeSelect');
      if (encSel) {
        const em = String(st?.settings?.encoderMode || 'auto').toLowerCase();
        encSel.value = ['auto', 'gpu', 'cpu'].includes(em) ? em : 'auto';
      }
      const gpu = await window.deskAPI.studioDetectGpu?.();
      if (encSel && gpu?.ok && gpu.available && encSel.options[0]) {
        const encTag = String(gpu.encoder || 'GPU').replace('h264_', '').toUpperCase();
        encSel.options[0].textContent = `GPU 加速优先 (${encTag})`;
      }
    } catch (_) {}
  })();
  document.getElementById('studioEncoderModeSelect')?.addEventListener('change', async (e) => {
    const mode = e.target.value || 'auto';
    const r = await window.deskAPI.studioSaveSettings?.({ encoderMode: mode });
    if (r && r.ok) showToast(`🚀 已切换视频编码模式：${mode === 'cpu' ? '纯 CPU 兼容' : (mode === 'gpu' ? '强制 GPU 硬件加速' : '自动 GPU 优先')}`);
  });
  document.getElementById('studioConcurrencySelect')?.addEventListener('change', async (e) => {
    const n = Math.max(1, Math.min(4, parseInt(e.target.value, 10) || 2));
    const res = await window.deskAPI.studioSetConcurrency?.({ maxConcurrency: n });
    if (res && res.ok) {
      showToast(`⚡ 后台压制并发数已设为同时运行 ${res.maxConcurrency} 个任务`);
    }
  });

  document.getElementById('studioPresetSelect')?.addEventListener('change', (e) => {
    studioCurrentPresetId = e.target.value;
    renderStudioPresetForm();
  });

  document.getElementById('studioNewBlankPresetBtn')?.addEventListener('click', async () => {
    const p = makeDefaultStudioPreset(`预设_${studioPresets.length + 1}`);
    studioPresets.push(p);
    studioCurrentPresetId = p.id;
    await window.deskAPI.studioSavePresets(studioPresets);
    renderStudioPresetForm();
    showToast('✅ 已新建空白预设');
  });

  document.getElementById('studioSavePresetBtn')?.addEventListener('click', async () => {
    if (!getStudioCurrentPreset()) {
      const p = makeDefaultStudioPreset();
      studioPresets.push(p);
      studioCurrentPresetId = p.id;
    }
    syncFormToCurrentPreset();
    await window.deskAPI.studioSavePresets(studioPresets);
    renderStudioPresetForm();
    showToast('💾 预设已保存');
  });

  document.getElementById('studioSaveAsPresetBtn')?.addEventListener('click', async () => {
    const cur = syncFormToCurrentPreset() || makeDefaultStudioPreset();
    const copy = JSON.parse(JSON.stringify(cur));
    copy.id = `stp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    copy.name = `${cur.name}_副本`;
    studioPresets.push(copy);
    studioCurrentPresetId = copy.id;
    await window.deskAPI.studioSavePresets(studioPresets);
    renderStudioPresetForm();
    showToast(`📑 已另存为：${copy.name}`);
  });

  document.getElementById('studioExportPresetBtn')?.addEventListener('click', async () => {
    const cur = syncFormToCurrentPreset();
    if (!cur) return showToast('请先选择或新建一个预设');
    const r = await window.deskAPI.studioExportPresetFile({ preset: cur });
    if (r?.ok) showToast(`📤 已导出预设：${r.filePath}`);
  });

  document.getElementById('studioDeletePresetBtn')?.addEventListener('click', async () => {
    if (!studioCurrentPresetId) return;
    studioPresets = studioPresets.filter(p => p.id !== studioCurrentPresetId);
    studioCurrentPresetId = studioPresets[0]?.id || '';
    await window.deskAPI.studioSavePresets(studioPresets);
    renderStudioPresetForm();
    showToast('🗑 已删除预设');
  });

  document.getElementById('studioCleanDisabledOvBtn')?.addEventListener('click', () => {
    const p = getStudioCurrentPreset();
    if (!p || !Array.isArray(p.overlays)) return;
    const before = p.overlays.length;
    p.overlays = p.overlays.filter(ov => ov && !ov.disabled);
    renderStudioOverlayList(p);
    showToast(`🧹 已清理 ${before - p.overlays.length} 个禁用覆层`);
  });

  const importModal = document.getElementById('studioImportModal');
  const closeImportModal = () => importModal?.classList.add('hidden');
  document.getElementById('studioImportCloseBtn')?.addEventListener('click', closeImportModal);
  document.getElementById('studioImportCancelBtn')?.addEventListener('click', closeImportModal);

  document.getElementById('studioImportBtn')?.addEventListener('click', async () => {
    const res = await window.deskAPI.studioSelectJsonFile();
    if (!res?.ok) {
      if (!res?.canceled) showToast(`❌ 读取失败：${res?.error || '未知错误'}`);
      return;
    }
    studioImportCandidates = extractImportCandidates(res.data);
    const hint = document.getElementById('studioImportSourceHint');
    if (hint) hint.textContent = `来源文件：${res.filePath}（共发现 ${studioImportCandidates.length} 个可导入项，请勾选）`;
    const listEl = document.getElementById('studioImportCandidateList');
    if (listEl) {
      listEl.innerHTML = '';
      studioImportCandidates.forEach((c, idx) => {
        const div = document.createElement('div');
        div.style.padding = '5px 6px';
        div.innerHTML = `<label class="studio-check"><input type="checkbox" class="st-imp-chk" data-idx="${idx}" /> <span>${c.label}</span></label>`;
        listEl.appendChild(div);
      });
    }
    importModal?.classList.remove('hidden');
  });

  document.getElementById('studioImportSelectAllBtn')?.addEventListener('click', () => {
    document.querySelectorAll('.st-imp-chk').forEach(c => { c.checked = true; });
  });
  document.getElementById('studioImportSelectNoneBtn')?.addEventListener('click', () => {
    document.querySelectorAll('.st-imp-chk').forEach(c => { c.checked = false; });
  });

  document.getElementById('studioImportConfirmBtn')?.addEventListener('click', async () => {
    const filterDisabled = Boolean(document.getElementById('studioImportFilterDisabledChk')?.checked);
    const cleanPaths = Boolean(document.getElementById('studioImportCleanPathChk')?.checked);
    const checked = [...document.querySelectorAll('.st-imp-chk:checked')].map(c => Number(c.dataset.idx));
    if (!checked.length) return showToast('请至少勾选 1 个要导入的预设');
    for (const idx of checked) {
      const c = studioImportCandidates[idx];
      if (!c) continue;
      if (c.preset) {
        const copy = JSON.parse(JSON.stringify(c.preset));
        copy.id = `stp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        studioPresets.push(copy);
        studioCurrentPresetId = copy.id;
      } else {
        const tk = c.rawTask || {};
        const st = c.rawStyle || {};
        let ovs = Array.isArray(tk.overlays) ? JSON.parse(JSON.stringify(tk.overlays)) : [];
        if (filterDisabled) ovs = ovs.filter(ov => ov && !ov.disabled);
        if (cleanPaths) {
          ovs = ovs.map(ov => ((ov.type === 'image' || ov.type === 'video') && ov.content) ? { ...ov, content: cleanPathInRenderer(ov.content) } : ov);
        }
        const np = makeDefaultStudioPreset(c.label.replace(/^\[.*?\]\s*/, '').replace(/（.*?）$/, ''));
        np.width = tk.timeline?.width || tk.width || 1080;
        np.height = tk.timeline?.height || tk.height || 1920;
        np.fps = tk.timeline?.fps || tk.fps || 30;
        np.subtitle = { ...np.subtitle, ...st };
        np.overlays = ovs;
        studioPresets.push(np);
        studioCurrentPresetId = np.id;
      }
    }
    await window.deskAPI.studioSavePresets(studioPresets);
    renderStudioPresetForm();
    closeImportModal();
    showToast(`✅ 已成功导入 ${checked.length} 个预设`);
  });

  const bindFolderBtn = (btnId, inputId) => {
    document.getElementById(btnId)?.addEventListener('click', async () => {
      const res = await window.deskAPI.selectFolder();
      const folder = typeof res === 'string'
        ? res
        : (res && (res.dirPath || res.path || res.folderPath || res.dir || (Array.isArray(res.filePaths) ? res.filePaths[0] : ''))) || '';
      if (folder) {
        const el = document.getElementById(inputId);
        if (el) el.value = folder;
      }
    });
  };
  bindFolderBtn('studioPickAssetRootBtn', 'studioAssetRootInput');
  bindFolderBtn('studioPickBgmDirBtn', 'studioBgmDirInput');
  bindFolderBtn('studioPickOutputDirBtn', 'studioOutputDirInput');

  document.getElementById('studioClearBgmLedgerBtn')?.addEventListener('click', async () => {
    await window.deskAPI.studioClearBgmLedger();
    showToast('✅ 已重置背景音乐防重账本');
  });

  document.getElementById('studioRefreshMembersBtn')?.addEventListener('click', renderStudioMemberChips);

  document.getElementById('studioCopySopBtn')?.addEventListener('click', async () => {
    const text = buildStudioSopMessage();
    await navigator.clipboard.writeText(text);
    showToast('📋 已复制派单指令与锁定预设 JSON');
  });

  document.getElementById('studioDispatchBtn')?.addEventListener('click', async () => {
    const targets = (state?.accounts || []).filter(a => studioSelectedMemberIds.has(a.id));
    if (!targets.length) return showToast('⚠️ 请先在上方勾选至少 1 名目标组员');
    const text = buildStudioSopMessage();
    if (typeof dispatchToTargets === 'function') {
      await dispatchToTargets(targets, text, null);
      showToast(`🚀 已向 ${targets.length} 名组员派发预设与工作流程`);
    }
  });

  document.getElementById('studioPreviewFrameBtn')?.addEventListener('click', async () => {
    const raw = (document.getElementById('studioJobJsonInput')?.value || '').trim();
    if (!raw) return showToast('请先在输入框粘贴任务 JSON（含 bgPath 或 videoPath）');
    try {
      const tasks = parseStudioJobPayload(raw);
      const first = tasks[0] || {};
      const rt = getStudioRuntimePaths();
      const res = await window.deskAPI.studioPreviewFrame({
        bgPath: first.bgPath || first.videoPath || '',
        searchRoots: [rt.assetRoot].filter(Boolean)
      });
      if (!res?.ok) return showToast(`⚠️ 抽帧失败：${res?.error || '未知错误'}`);
      const box = document.getElementById('studioPreviewBox');
      const img = document.getElementById('studioPreviewImg');
      if (img) img.src = res.dataUrl;
      if (box) box.classList.remove('hidden');
    } catch (e) {
      showToast(`⚠️ JSON 解析失败：${e.message}`);
    }
  });

  document.getElementById('studioEnqueueManualBtn')?.addEventListener('click', async () => {
    const raw = (document.getElementById('studioJobJsonInput')?.value || '').trim();
    if (!raw) return showToast('请先粘贴任务 JSON');
    try {
      await enqueueStudioJobsFromRaw(raw, null);
    } catch (e) {
      showToast(`⚠️ 入队失败：${e.message}`);
    }
  });

  document.getElementById('studioClearQueueBtn')?.addEventListener('click', async () => {
    await window.deskAPI.studioClearQueue();
  });
  document.getElementById('studioResumeInterruptedBtn')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    const res = await window.deskAPI?.studioResumeInterrupted?.();
    if (res && res.ok && res.resumed > 0) {
      showToast(`▶️ 已恢复并续跑 ${res.resumed} 条上次中断的压制任务`);
    }
  });
}

setTimeout(() => { initStudioWorkspace().catch(() => {}); }, 600);


/* ============================================================================
 * 🏭 Velo X v0.16.0 极简自动化压制工厂引擎：
 *    1) 自动扫描 Google Drive「预设库目录」批量识别 VideoKit 原版 .json 预设
 *    2) 支持预设重命名、一键复制极简派单话术
 *    3) 总指挥中心卡片「🎬 发预设名」& 放大窗口只发一句话，不再刷屏 JSON
 *    4) 每 3 秒扫描「任务投递箱」目录，按 presetName 自动匹配 VideoKit 预设压制
 * ============================================================================ */
(function initVeloFactoryV0160() {
  const LS_KEY = 'velox_factory_dirs_v16';
  let dropboxCount = 0;
  let polling = false;

  function toCloudRelativePath(localPath, fallbackLabel) {
    const p = String(localPath || '').trim().replace(/\\/g, '/');
    if (!p) return fallbackLabel;
    const m = p.match(/(?:我的云端硬盘|My Drive|Shared drives|共享云端硬盘)\/(.+)$/i);
    if (m) return m[0];
    const parts = p.split('/').filter(Boolean);
    return parts.length >= 2 ? parts.slice(-2).join('/') : (parts[0] || fallbackLabel);
  }

  function buildShortDispatchText(presetName, account = null) {
    const assetRel = toCloudRelativePath(document.getElementById('studioAssetRootInput')?.value, '待压制/素材');
    const bgmRel = toCloudRelativePath(document.getElementById('studioBgmDirInput')?.value, '待压制/素材/音频');
    const dropRel = toCloudRelativePath(document.getElementById('studioDropboxDirInput')?.value, '待压制/待处理任务');

    const fallbackDriveUrl = (account?.cloud?.driveFolderUrl || '').trim();
    const assetUrl = (document.getElementById('v16AssetUrlInput')?.value || '').trim() || fallbackDriveUrl;
    const bgmUrl = (document.getElementById('v16BgmUrlInput')?.value || '').trim();
    const dropUrl = (document.getElementById('v16DropboxUrlInput')?.value || '').trim() || fallbackDriveUrl;

    const lines = [
      `本批任务统一使用预设：【${presetName}】`,
      `1. 素材存放 / 查找位置：「${assetRel}」${assetUrl ? `（云端链接：${assetUrl}）` : ''}`,
      `   - 新生成的图片/视频/口播请按单号命名后上传到此目录；如需调用现成素材，直接在此目录内选取并填写相对文件名。`,
      `2. 音频 / BGM 位置：「${bgmRel}」${bgmUrl ? `（云端链接：${bgmUrl}）` : ''}`,
      `   - 自动防重抽曲请填 "__AUTO_BGM__"；指定音频请填写该目录下的文件名。`,
      `3. 任务单投递位置：「${dropRel}」${dropUrl ? `（云端链接：${dropUrl}）` : ''}`,
      `   - 每完成一条，请在此目录生成一个 <单号>.json 文件，格式如下：`,
      `{ "id": "单号", "presetName": "${presetName}", "lang": "uk", "bgPath": "素材文件名.png", "bgmPath": "__AUTO_BGM__" }`,
      `（乌语填 "uk"、俄语填 "ru"，系统会自动压入对应双水印；有口播和字幕时再额外填 audioPath 和 segments，没有则不填。）`
    ];
    return lines.join('\n');
  }

  function saveDirs() {
    try {
      const data = {
        presetDir: document.getElementById('v16PresetDirInput')?.value || '',
        dropboxDir: document.getElementById('studioDropboxDirInput')?.value || '',
        assetRoot: document.getElementById('studioAssetRootInput')?.value || '',
        bgmDir: document.getElementById('studioBgmDirInput')?.value || '',
        outputDir: document.getElementById('studioOutputDirInput')?.value || '',
        assetUrl: document.getElementById('v16AssetUrlInput')?.value || '',
        bgmUrl: document.getElementById('v16BgmUrlInput')?.value || '',
        dropboxUrl: document.getElementById('v16DropboxUrlInput')?.value || '',
        dropboxEnabled: document.getElementById('studioDropboxEnableChk')?.checked ?? true,
        loudness: document.getElementById('studioLoudnessChk')?.checked ?? true
      };
      localStorage.setItem(LS_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function restoreDirs() {
    try {
      const raw = localStorage.getItem(LS_KEY) || localStorage.getItem('velox_studio_dirs_v1');
      if (!raw) return;
      const d = JSON.parse(raw);
      const setV = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
      setV('v16PresetDirInput', d.presetDir);
      setV('studioDropboxDirInput', d.dropboxDir);
      setV('studioAssetRootInput', d.assetRoot);
      setV('studioBgmDirInput', d.bgmDir);
      setV('studioOutputDirInput', d.outputDir);
      setV('v16AssetUrlInput', d.assetUrl);
      setV('v16BgmUrlInput', d.bgmUrl);
      setV('v16DropboxUrlInput', d.dropboxUrl);
      const chk = document.getElementById('studioDropboxEnableChk');
      if (chk && typeof d.dropboxEnabled === 'boolean') chk.checked = d.dropboxEnabled;
      const lChk = document.getElementById('studioLoudnessChk');
      if (lChk && typeof d.loudness === 'boolean') lChk.checked = d.loudness;
    } catch (_) {}
  }

  function extractFolderPath(res) {
    if (typeof res === 'string') return res;
    if (!res || typeof res !== 'object') return '';
    return res.dirPath || res.path || res.folderPath || res.dir || (Array.isArray(res.filePaths) ? res.filePaths[0] : '') || '';
  }

  async function refreshPresetDir() {
    const dir = (document.getElementById('v16PresetDirInput')?.value || '').trim();
    const cntEl = document.getElementById('v16PresetCount');
    if (!dir || !window.deskAPI?.studioScanPresetDir) {
      studioPresets = [];
      renderV16PresetList();
      syncModalPresetDropdown();
      return;
    }
    const res = await window.deskAPI.studioScanPresetDir({ presetDir: dir });
    if (res?.ok && Array.isArray(res.presets)) {
      studioPresets = res.presets;
      if (cntEl) cntEl.textContent = `${studioPresets.length} 个预设`;
      renderV16PresetList();
      syncModalPresetDropdown();
    }
  }

  function renderV16PresetList() {
    const box = document.getElementById('v16PresetList');
    const cntEl = document.getElementById('v16PresetCount');
    if (!box) return;
    const kw = (document.getElementById('v16PresetSearchInput')?.value || '').trim().toLowerCase();
    const list = kw ? studioPresets.filter(p => (p.name || '').toLowerCase().includes(kw)) : studioPresets;
    if (cntEl) cntEl.textContent = `${studioPresets.length} 个预设`;

    if (!list.length) {
      box.innerHTML = `<div class="muted-hint" style="padding:18px;text-align:center;">
        ${studioPresets.length ? '无匹配的预设名称' : '预设库为空。在 VideoKit 导出 .json 预设并放入「📦 预设库目录」后，点右上角「⟳ 刷新预设库」即可批量识别。'}
      </div>`;
      return;
    }

    box.innerHTML = '';
    list.forEach(p => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.07);';

      const info = document.createElement('div');
      info.style.cssText = 'flex:1;min-width:0;';
      const ovCnt = Array.isArray(p.overlays) ? p.overlays.length : 0;
      info.innerHTML = `<div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">🎬 ${escapeHtml(p.name)}</div>
        <div style="font-size:11px;opacity:0.65;">${escapeHtml(p.fileName || '')} · ${p.width || 1080}×${p.height || 1920} · 覆层 ${ovCnt} 个</div>`;
      row.appendChild(info);

      if (!p.isBundle && p.filePath) {
        const renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'btn-ghost xs-btn';
        renameBtn.textContent = '重命名';
        renameBtn.addEventListener('click', async () => {
          const nextName = window.showV166Prompt ? await window.showV166Prompt('修改预设名称', p.name, '输入新名称') : null;
          if (!nextName || !nextName.trim() || nextName.trim() === p.name) return;
          const r = await window.deskAPI.studioRenamePresetFile({ filePath: p.filePath, newName: nextName.trim() });
          if (r?.ok) {
            if (typeof showToast === 'function') showToast(`✅ 已重命名为「${r.newName}」`);
            await refreshPresetDir();
          } else {
            if (typeof showToast === 'function') showToast(`⚠️ 重命名失败: ${r?.error || '未知错误'}`);
          }
        });
        row.appendChild(renameBtn);
      }

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn-secondary xs-btn';
      copyBtn.textContent = '📋 复制派单话术';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(buildShortDispatchText(p.name));
          if (typeof showToast === 'function') showToast(`✅ 已复制【${p.name}】的极简派单话术，直接发给 Muse 即可！`);
        } catch (_) {}
      });
      row.appendChild(copyBtn);

      box.appendChild(row);
    });
  }

  function syncModalPresetDropdown() {
    const sel = document.getElementById('modalStudioPresetSelect');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '<option value="">🎬 选择预设名...</option>' + studioPresets.map(p =>
      `<option value="${escapeHtml(p.name)}">🎬 ${escapeHtml(p.name)}</option>`
    ).join('');
    if (prev && studioPresets.some(p => p.name === prev)) sel.value = prev;
  }

  // 总指挥中心卡片「🎬 发预设名」极简浮层
  function getOrCreateQuickPresetPopover() {
    let pop = document.getElementById('studioQuickPresetPopover');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'studioQuickPresetPopover';
      pop.style.cssText = 'position:fixed;z-index:99999;width:300px;max-height:340px;background:#151928;border:1px solid rgba(129,140,248,0.45);border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,0.65);display:none;flex-direction:column;overflow:hidden;color:#fff;';
      document.body.appendChild(pop);
      document.addEventListener('click', (e) => {
        if (pop.style.display !== 'none' && !pop.contains(e.target)) pop.style.display = 'none';
      });
    }
    return pop;
  }

  window.openStudioPresetPopoverForAccount = async function(anchorBtn, inputEl, account) {
    if (!studioPresets.length) await refreshPresetDir();
    const pop = getOrCreateQuickPresetPopover();
    pop.innerHTML = '';

    const head = document.createElement('div');
    head.style.cssText = 'padding:8px 10px;border-bottom:1px solid rgba(255,255,255,0.1);font-size:12px;font-weight:600;display:flex;justify-content:space-between;background:#1b2033;';
    head.innerHTML = `<span>🎬 给 ${escapeHtml(account?.name || '组员')} 发预设名</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = 'background:none;border:none;color:#94a3b8;cursor:pointer;';
    closeBtn.onclick = (ev) => { ev.stopPropagation(); pop.style.display = 'none'; };
    head.appendChild(closeBtn);
    pop.appendChild(head);

    const listWrap = document.createElement('div');
    listWrap.style.cssText = 'flex:1;overflow-y:auto;padding:6px;display:flex;flex-direction:column;gap:4px;';
    if (!studioPresets.length) {
      listWrap.innerHTML = '<div style="padding:12px;font-size:12px;opacity:0.75;text-align:center;">预设库为空，请先在「压制工厂」绑定 VideoKit 预设库目录。</div>';
    } else {
      studioPresets.forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `🎬 ${p.name}`;
        b.style.cssText = 'text-align:left;padding:7px 10px;border-radius:6px;border:none;background:rgba(255,255,255,0.05);color:#fff;font-size:12px;cursor:pointer;';
        b.onmouseenter = () => { b.style.background = 'rgba(99,102,241,0.3)'; };
        b.onmouseleave = () => { b.style.background = 'rgba(255,255,255,0.05)'; };
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (inputEl) {
            inputEl.value = buildShortDispatchText(p.name, account);
            inputEl.focus();
          }
          pop.style.display = 'none';
          if (typeof showToast === 'function') showToast(`🎬 已填入【${p.name}】派单话术`);
        });
        listWrap.appendChild(b);
      });
    }
    pop.appendChild(listWrap);

    const rect = anchorBtn.getBoundingClientRect();
    const popW = 300, popH = 300;
    const left = Math.max(12, Math.min(rect.left - 160, window.innerWidth - popW - 12));
    const top = rect.top > popH + 20 ? (rect.top - popH - 8) : Math.min(rect.bottom + 8, window.innerHeight - popH - 12);
    pop.style.left = `${left}px`;
    pop.style.top = `${Math.max(12, top)}px`;
    pop.style.display = 'flex';
  };

  async function pollDropboxOnce() {
    if (polling) return;
    const chk = document.getElementById('studioDropboxEnableChk');
    const dir = (document.getElementById('studioDropboxDirInput')?.value || '').trim();
    const statusEl = document.getElementById('studioDropboxStatus');
    if (!chk?.checked || !dir || !window.deskAPI?.studioPollDropbox) return;

    polling = true;
    try {
      const res = await window.deskAPI.studioPollDropbox({ watchDir: dir });
      if (res?.failed?.length) {
        if (typeof showToast === 'function') showToast(`⚠️ 投递箱有 ${res.failed.length} 个损坏 JSON 已移入「失败」目录`, 4500);
      }
      if (res?.ok && Array.isArray(res.items) && res.items.length > 0) {
        if (!studioPresets.length) await refreshPresetDir();
        for (const item of res.items) {
          try {
            await enqueueStudioJobsFromRaw(item.content, { id: 'dropbox', name: `投递箱:${item.filename}` });
            dropboxCount++;
          } catch (err) {
            if (typeof showToast === 'function') showToast(`⚠️ 入队 ${item.filename} 失败: ${err.message}`, 4500);
          }
        }
      }
      if (statusEl) {
        statusEl.textContent = `🟢 监听中（每 3 秒扫描）· 本次已自动入队 ${dropboxCount} 个文件`;
      }
    } finally {
      polling = false;
    }
  }

  function setupV16() {
    restoreDirs();

    const bindPicker = (btnId, inputId, afterCb) => {
      document.getElementById(btnId)?.addEventListener('click', async () => {
        const res = await window.deskAPI.selectFolder();
        const folder = extractFolderPath(res);
        if (folder) {
          const el = document.getElementById(inputId);
          if (el) el.value = folder;
          saveDirs();
          if (afterCb) afterCb();
        }
      });
    };

    bindPicker('v16PickPresetDirBtn', 'v16PresetDirInput', refreshPresetDir);
    bindPicker('studioPickDropboxDirBtn', 'studioDropboxDirInput', pollDropboxOnce);
    bindPicker('studioPickAssetRootBtn', 'studioAssetRootInput');
    bindPicker('studioPickBgmDirBtn', 'studioBgmDirInput');
    bindPicker('studioPickOutputDirBtn', 'studioOutputDirInput');

    ['v16PresetDirInput', 'studioDropboxDirInput', 'studioAssetRootInput', 'studioBgmDirInput', 'studioOutputDirInput', 'v16AssetUrlInput', 'v16BgmUrlInput', 'v16DropboxUrlInput'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', saveDirs);
    });
    document.getElementById('studioDropboxEnableChk')?.addEventListener('change', saveDirs);
    document.getElementById('studioLoudnessChk')?.addEventListener('change', saveDirs);
    document.getElementById('v16PresetSearchInput')?.addEventListener('input', renderV16PresetList);
    document.getElementById('v16RefreshPresetsBtn')?.addEventListener('click', async () => {
      await refreshPresetDir();
      if (typeof showToast === 'function') showToast(`✅ 已刷新预设库，共识别 ${studioPresets.length} 个 VideoKit 预设`);
    });

    document.getElementById('v16OpenPresetDirBtn')?.addEventListener('click', () => {
      const d = (document.getElementById('v16PresetDirInput')?.value || '').trim();
      if (d) window.deskAPI.studioOpenFolder({ dirPath: d });
    });
    document.getElementById('v16OpenOutputBtn')?.addEventListener('click', () => {
      const d = (document.getElementById('studioOutputDirInput')?.value || '').trim();
      if (d) window.deskAPI.studioOpenFolder({ dirPath: d });
      else if (typeof showToast === 'function') showToast('请先选择「🎬 成品输出」目录');
    });

    // 放大查看窗口一键发送极简预设名话术
    document.getElementById('modalSendStudioPresetBtn')?.addEventListener('click', () => {
      const sel = document.getElementById('modalStudioPresetSelect');
      const pname = sel?.value;
      if (!pname) {
        if (typeof showToast === 'function') showToast('请先在下拉框中选择一个预设名');
        return;
      }
      const txt = buildShortDispatchText(pname, typeof activeAccount !== 'undefined' ? activeAccount : null);
      if (typeof activeAccount !== 'undefined' && activeAccount && typeof sendDirectReplyToAccount === 'function') {
        if (typeof promoteDetailTab === 'function') promoteDetailTab(activeAccount.id);
        sendDirectReplyToAccount(activeAccount, txt, quickReplyInputEl, sendQuickReplyBtnEl);
      }
    });

    refreshPresetDir();
    setInterval(pollDropboxOnce, 3000);
    setInterval(refreshPresetDir, 15000); // Auto-sync new VideoKit presets every 15s
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(setupV16, 900));
  } else {
    setTimeout(setupV16, 900);
  }
})();


/* ============================================================================
 * 💧 Velo X v0.16.2 多语言双水印自动注入与配置记忆
 * ============================================================================ */
(function initV16WatermarkModule() {
  const WM_KEY = 'velox_v16_watermarks_v1';
  const IDS = ['v16WmUkTr', 'v16WmUkBl', 'v16WmRuTr', 'v16WmRuBl'];

  function saveWm() {
    try {
      const data = { enabled: document.getElementById('v16WatermarkEnableChk')?.checked ?? true };
      IDS.forEach((id) => { data[id] = document.getElementById(id)?.value || ''; });
      localStorage.setItem(WM_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function restoreWm() {
    try {
      const raw = localStorage.getItem(WM_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      const chk = document.getElementById('v16WatermarkEnableChk');
      if (chk && typeof d.enabled === 'boolean') chk.checked = d.enabled;
      IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el && typeof d[id] === 'string' && d[id].trim()) {
          // 自动去除旧版默认水印里残留的 #CZ# 字样
          el.value = d[id].replace(/\s*#CZ#\s*/gi, ' ').replace(/\s{2,}/g, ' ').trim();
        }
      });
    } catch (_) {}
  }

  window.buildV16AutoWatermarkOverlays = function(task, preset) {
    const chk = document.getElementById('v16WatermarkEnableChk');
    if (chk && !chk.checked) return [];

    // 1. Detect language: explicit task.lang > Ukrainian-specific letters > default ru
    let lang = String(task?.lang || task?.language || '').trim().toLowerCase();
    if (lang === 'ua' || lang === 'ukr' || lang === 'ukrainian') lang = 'uk';
    if (lang === 'rus' || lang === 'russian') lang = 'ru';
    if (lang !== 'uk' && lang !== 'ru') {
      const sampleParts = [
        task?.title, task?.exportName, task?.text, preset?.name,
        ...(Array.isArray(task?.segments) ? task.segments.map((s) => (typeof s === 'string' ? s : s?.text || '')) : [])
      ].filter(Boolean).join(' ');
      lang = /[іїєґІЇЄҐ]/.test(sampleParts) ? 'uk' : 'ru';
    }

    const trText = (document.getElementById(lang === 'uk' ? 'v16WmUkTr' : 'v16WmRuTr')?.value || '').trim();
    const blText = (document.getElementById(lang === 'uk' ? 'v16WmUkBl' : 'v16WmRuBl')?.value || '').trim();
    const out = [];

    if (trText) {
      out.push({
        id: `wm_tr_${lang}`,
        position: 'top-right',
        tight_box: true,
        box_pad: 7,
        type: 'textcard',
        x: 560,
        y: 26,
        w: 500,
        h: 56,
        rotation: 0,
        opacity: 255,
        start: 0,
        end: 9999,
        card_enabled: true,
        card_color: '#001061',
        card_opacity: 55,
        radius_tl: 8, radius_tr: 8, radius_bl: 8, radius_br: 8,
        padding_top: 10, padding_bottom: 10, padding_left: 16, padding_right: 16,
        title_text: '',
        body_text: trText,
        footer_text: '',
        body_font_family: 'Roboto',
        body_font_weight: 500,
        body_fontsize: 20,
        body_color: '#ffffff',
        body_align: 'right',
        body_valign: 'center',
        auto_fit: true,
        fixed_text: true
      });
    }

    if (blText) {
      out.push({
        id: `wm_bl_${lang}`,
        position: 'bottom-left',
        tight_box: true,
        box_pad: 7,
        type: 'textcard',
        x: 24,
        y: 1835,
        w: 1032,
        h: 64,
        rotation: 0,
        opacity: 255,
        start: 0,
        end: 9999,
        card_enabled: true,
        card_color: '#000a57',
        card_opacity: 55,
        radius_tl: 8, radius_tr: 8, radius_bl: 8, radius_br: 8,
        padding_top: 10, padding_bottom: 10, padding_left: 16, padding_right: 16,
        title_text: '',
        body_text: blText,
        footer_text: '',
        body_font_family: 'Roboto',
        body_font_weight: 500,
        body_fontsize: 20,
        body_color: '#ffffff',
        body_align: 'left',
        body_valign: 'center',
        auto_fit: true,
        fixed_text: true
      });
    }

    return out;
  };

  function setup() {
    restoreWm();
    document.getElementById('v16WatermarkEnableChk')?.addEventListener('change', saveWm);
    IDS.forEach((id) => {
      document.getElementById(id)?.addEventListener('input', saveWm);
      document.getElementById(id)?.addEventListener('change', saveWm);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(setup, 950));
  } else {
    setTimeout(setup, 950);
  }
})();


/* ============================================================================
 * 🚀 Velo X v0.16.6 全面修复与升级模块 (Electron 原生输入弹窗 + 精准选择器)
 * ============================================================================ */
(function initV166SuperModule() {
  const ALERT_CFG_KEY = 'velox_v165_alert_cfg_v1';
  const RESTING_KEY = 'velox_v165_resting_members_v1';
  const LEADER_PRESETS_KEY = 'velox_v165_leader_presets_v1';
  const COMPACT_KEY = 'velox_v165_compact_mode_v1';

  const DEFAULT_KEYWORDS = '等待组长裁定, 需要确认, 报错, 失败, 登录, 验证码, 限流, 卡住, 缺图, 异常, 请确认, 付费, 额度';
  const DEFAULT_LEADER_PRESETS = [
    { id: 'lp_1', title: '📊 汇总今日全组进度', text: '{{日期}} 请汇总今天 A/B/C/D 各组最新进度：已完成单数、进行中单号、卡住或返修单号，按优先级列给我。' },
    { id: 'lp_2', title: '🚨 排查异常与静默组员', text: '请重点核查当前超过 30 分钟无动静或报错的组员，确认卡在哪一步并给出处理建议。' },
    { id: 'lp_3', title: '📦 下发新一批次任务', text: '{{日期}} 新批次任务已更新到总表，请按各组当前负载均匀拆单派发，并提醒大家按单号上传云端。' },
    { id: 'lp_4', title: '🔧 汇总返修单与质检', text: '请把今天打回返修的单号和原因整理成清单，优先安排对应组员修完重投压制。' },
    { id: 'lp_5', title: '🎬 核对压制落地成品', text: '请核对今天投递箱里已压制落地的成品数量是否和表格一致，有无漏压或命名不规范的单号。' },
    { id: 'lp_6', title: '🌙 今日复盘与明日安排', text: '{{日期}} 请做一份今日收工复盘：总出片数、表现最稳的组员、明天优先推进的批次。' }
  ];

  // --- In-app Prompt Modal (Electron does NOT support window.prompt) ---
  function showV166Prompt(title, defaultValue = '', placeholder = '') {
    return new Promise((resolve) => {
      const modal = document.getElementById('v166PromptModal');
      const titleEl = document.getElementById('v166PromptTitle');
      const inputEl = document.getElementById('v166PromptInput');
      const okBtn = document.getElementById('v166PromptOkBtn');
      const cancelBtn = document.getElementById('v166PromptCancelBtn');
      const closeBtn = document.getElementById('v166PromptCloseBtn');
      if (!modal || !inputEl) { resolve(null); return; }

      titleEl.textContent = title || '输入内容';
      inputEl.value = defaultValue || '';
      inputEl.placeholder = placeholder || '';
      modal.classList.remove('hidden');
      setTimeout(() => { inputEl.focus(); inputEl.select(); }, 30);

      const cleanup = (val) => {
        modal.classList.add('hidden');
        okBtn.onclick = null;
        cancelBtn.onclick = null;
        closeBtn.onclick = null;
        inputEl.onkeydown = null;
        resolve(val);
      };
      okBtn.onclick = () => cleanup(inputEl.value);
      cancelBtn.onclick = () => cleanup(null);
      closeBtn.onclick = () => cleanup(null);
      inputEl.onkeydown = (e) => {
        if (e.key === 'Enter') cleanup(inputEl.value);
        else if (e.key === 'Escape') cleanup(null);
      };
    });
  }
  window.showV166Prompt = showV166Prompt;

  // --- Dynamic Variables Helper ---
  window.applyV165TemplateVars = function(text, account = null) {
    if (!text || typeof text !== 'string') return text;
    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const accName = account?.name || '';
    let grpName = '';
    if (account && typeof state !== 'undefined' && Array.isArray(state?.groups)) {
      const g = state.groups.find((x) => x.id === account.groupId);
      grpName = g?.name || '';
    }
    return text
      .replace(/\{\{日期\}\}/g, dateStr)
      .replace(/\{\{组员名\}\}/g, accName)
      .replace(/\{\{分组名\}\}/g, grpName);
  };

  // --- Alert Config & Sound ---
  function loadAlertCfg() {
    try {
      const raw = localStorage.getItem(ALERT_CFG_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { redBoxFilter: true, keywords: DEFAULT_KEYWORDS, soundEnabled: true };
  }
  function saveAlertCfg(cfg) {
    try { localStorage.setItem(ALERT_CFG_KEY, JSON.stringify(cfg)); } catch (_) {}
  }
  window.playV165Chime = function(type = 'alert') {
    const cfg = loadAlertCfg();
    if (!cfg.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(type === 'done' ? 660 : 880, ctx.currentTime);
      if (type === 'done') osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } catch (_) {}
  };

  // --- Resting Members ---
  function getRestingSet() {
    try {
      const arr = JSON.parse(localStorage.getItem(RESTING_KEY) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) { return new Set(); }
  }
  function saveRestingSet(set) {
    try { localStorage.setItem(RESTING_KEY, JSON.stringify([...set])); } catch (_) {}
  }
  function toggleMemberResting(accId) {
    const s = getRestingSet();
    if (s.has(accId)) s.delete(accId);
    else s.add(accId);
    saveRestingSet(s);
    if (typeof fullRender === 'function') fullRender();
    syncDockBadgeAndVisuals();
  }

  // --- Dock Badge + Resting Filter + Linkify Preview (targets exact .member-row & .row-msg-text) ---
  let lastBadgeCount = 0;
  function syncDockBadgeAndVisuals() {
    const cfg = loadAlertCfg();
    const resting = getRestingSet();
    const kwList = String(cfg.keywords || '').split(/[,，\n]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);

    let redCount = 0;
    document.querySelectorAll('.member-row').forEach((row) => {
      const accId = row.dataset.id || '';
      const isRest = accId && resting.has(accId);
      const nameEl = row.querySelector('.member-name');
      if (nameEl) {
        let tag = nameEl.parentElement?.querySelector('.v165-resting-tag');
        if (isRest && !tag) {
          tag = document.createElement('span');
          tag.className = 'v165-resting-tag';
          tag.textContent = '⏸️ 休息中';
          nameEl.insertAdjacentElement('afterend', tag);
        } else if (!isRest && tag) {
          tag.remove();
        }
      }

      if (isRest) {
        row.classList.remove('has-unread');
      } else if (row.classList.contains('has-unread')) {
        const previewTxt = (row.querySelector('.row-msg-text')?.textContent || '').toLowerCase();
        if (cfg.redBoxFilter && kwList.length > 0 && previewTxt) {
          const hit = kwList.some((k) => previewTxt.includes(k));
          if (!hit) row.classList.remove('has-unread');
          else redCount++;
        } else {
          redCount++;
        }
      }

      // Linkify + Copy button in .row-msg-text
      const msgEl = row.querySelector('.row-msg-text');
      if (msgEl && !msgEl.dataset.v166Enhanced) {
        msgEl.dataset.v166Enhanced = '1';
        const rawTxt = msgEl.textContent || '';
        if (rawTxt.trim() && rawTxt.trim() !== '等待加载当天最新消息...') {
          const copyBtn = document.createElement('button');
          copyBtn.type = 'button';
          copyBtn.className = 'v165-copy-msg-btn';
          copyBtn.textContent = '📋 复制';
          copyBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            navigator.clipboard?.writeText(rawTxt.trim());
            copyBtn.textContent = '✓ 已复制';
            setTimeout(() => { copyBtn.textContent = '📋 复制'; }, 1200);
          });
          if (/https?:\/\/[^\s]+/i.test(rawTxt)) {
            const escaped = rawTxt.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            msgEl.innerHTML = escaped.replace(/(https?:\/\/[^\s<]+)/gi, '<a class="v165-ext-link" data-url="$1">$1</a>');
            msgEl.querySelectorAll('.v165-ext-link').forEach((a) => {
              a.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                window.deskAPI?.shellOpenExternal?.(a.dataset.url);
              });
            });
          }
          msgEl.prepend(copyBtn);
        }
      }
    });

    // Hide resting members from top idle warning bar
    document.querySelectorAll('#miniDashboardBar .dash-alert-chip, .idle-alert-chip, .dash-anomaly-chip').forEach((chip) => {
      const txt = chip.textContent || '';
      if (typeof state !== 'undefined' && Array.isArray(state?.accounts)) {
        const matched = state.accounts.find((a) => a && resting.has(a.id) && txt.includes(a.name));
        if (matched) chip.style.display = 'none';
      }
    });

    if (redCount > lastBadgeCount) {
      window.playV165Chime('alert');
    }
    lastBadgeCount = redCount;
    window.deskAPI?.appSetBadgeCount?.(redCount);
  }

  // --- Studio Preset '🧪 试压' & Queue '▶️ 播放 / 📂 定位' ---
  function enhanceStudioUI() {
    document.querySelectorAll('.v16-preset-card, .studio-preset-item').forEach((card) => {
      if (card.querySelector('.v165-test-render-btn')) return;
      const actions = card.querySelector('.v16-preset-actions, .studio-preset-actions') || card.lastElementChild;
      if (!actions) return;
      const nameEl = card.querySelector('strong, .v16-preset-name');
      const presetName = (nameEl?.textContent || '').replace(/^🎬\s*/, '').trim();
      if (!presetName) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-ghost xs-btn v165-test-render-btn';
      btn.textContent = '🧪 试压';
      btn.title = '选一张本地图片或视频，立刻用此预设试压 1 条';
      btn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const picked = await window.deskAPI?.studioPickMediaFile?.();
        if (!picked || !picked.ok || !picked.filePath) return;
        const langAns = await showV166Prompt('选择试压水印语言（uk 为乌克兰语，ru 为俄语）', 'uk', 'uk 或 ru');
        if (langAns === null) return;
        const lang = String(langAns).trim().toLowerCase() === 'ru' ? 'ru' : 'uk';
        const job = {
          id: `试压_${presetName}_${Date.now().toString().slice(-4)}`,
          presetName,
          lang,
          bgPath: picked.filePath,
          bgmPath: '__AUTO_BGM__'
        };
        if (typeof enqueueStudioJobsFromRaw === 'function') {
          await enqueueStudioJobsFromRaw(JSON.stringify(job));
        }
      });
      actions.prepend(btn);
    });

    document.querySelectorAll('#studioQueueList .studio-queue-item, .studio-queue-card').forEach((card) => {
      if (card.querySelector('.v165-queue-play-btn')) return;
      const txt = card.textContent || '';
      if (!txt.includes('完成')) return;
      const m = txt.match(/输出[:：]\s*(.+\.mp4)/i);
      if (!m) return;
      const outPath = m[1].trim();
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;gap:6px;margin-top:6px;';
      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'btn-secondary xs-btn v165-queue-play-btn';
      playBtn.textContent = '▶️ 播放';
      playBtn.addEventListener('click', () => window.deskAPI?.shellOpenPath?.(outPath));
      const locBtn = document.createElement('button');
      locBtn.type = 'button';
      locBtn.className = 'btn-ghost xs-btn';
      locBtn.textContent = '📂 定位';
      locBtn.addEventListener('click', () => window.deskAPI?.shellShowItemInFolder?.(outPath));
      bar.appendChild(playBtn);
      bar.appendChild(locBtn);
      card.appendChild(bar);
    });
  }

  // --- Leader Muse Independent Presets ---
  function initLeaderIndependentPresets() {
    const sidePanel = document.querySelector('#viewLeader .leader-side-panel');
    if (!sidePanel || document.getElementById('v165LeaderPresetsCard')) return;

    function loadLP() {
      try {
        const raw = localStorage.getItem(LEADER_PRESETS_KEY);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr) && arr.length > 0) return arr;
        }
      } catch (_) {}
      return DEFAULT_LEADER_PRESETS;
    }
    function saveLP(list) {
      try { localStorage.setItem(LEADER_PRESETS_KEY, JSON.stringify(list)); } catch (_) {}
    }

    const card = document.createElement('div');
    card.id = 'v165LeaderPresetsCard';
    card.className = 'mini-card';
    card.innerHTML = `
      <div class="mini-card-title" style="display:flex;justify-content:space-between;align-items:center;">
        <span>⚡ 组长专属快捷话术（独立配置）</span>
        <button id="v165AddLeaderPresetBtn" type="button" class="btn-ghost xs-btn">＋ 新增</button>
      </div>
      <div id="v165LeaderPresetsList" style="display:flex;flex-direction:column;gap:5px;margin-top:6px;"></div>
    `;
    sidePanel.appendChild(card);

    function renderLP() {
      const listEl = document.getElementById('v165LeaderPresetsList');
      if (!listEl) return;
      const list = loadLP();
      listEl.innerHTML = '';
      list.forEach((item) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:4px;align-items:center;';
        const sendBtn = document.createElement('button');
        sendBtn.type = 'button';
        sendBtn.className = 'btn-ghost xs-btn';
        sendBtn.style.cssText = 'flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        sendBtn.textContent = item.title;
        sendBtn.title = item.text;
        sendBtn.addEventListener('click', async () => {
          const resolved = window.applyV165TemplateVars(item.text, { name: '总组长 Muse' });
          try {
            if (typeof mountLeaderWebview === 'function') mountLeaderWebview();
            const entry = webviewMap?.get?.(state?.leader?.id);
            if (entry && entry.ready && typeof sendReplyInMusePage === 'function') {
              const code = `(${sendReplyInMusePage.toString()})(${JSON.stringify(resolved)})`;
              await entry.el.executeJavaScript(code, true);
              if (typeof showToast === 'function') showToast('✅ 已发送给组长 Muse');
              return;
            }
          } catch (_) {}
          navigator.clipboard?.writeText(resolved);
          if (typeof showToast === 'function') showToast('组长尚未唤醒，已复制话术到剪贴板');
        });
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-ghost xs-btn';
        delBtn.textContent = '✕';
        delBtn.style.opacity = '0.55';
        delBtn.addEventListener('click', () => {
          saveLP(loadLP().filter((x) => x.id !== item.id));
          renderLP();
        });
        row.appendChild(sendBtn);
        row.appendChild(delBtn);
        listEl.appendChild(row);
      });
    }

    document.getElementById('v165AddLeaderPresetBtn')?.addEventListener('click', async () => {
      const title = await showV166Prompt('输入组长快捷话术标题', '', '例如：📊 核对今日进度');
      if (!title || !title.trim()) return;
      const text = await showV166Prompt('输入话术正文（支持 {{日期}} 动态变量）', '', '例如：{{日期}} 请汇报最新进度');
      if (!text || !text.trim()) return;
      const list = loadLP();
      list.push({ id: `lp_${Date.now()}`, title: title.trim(), text: text.trim() });
      saveLP(list);
      renderLP();
    });
    renderLP();
  }

  // --- Right-Click Context Menu for Sidebar Groups (.group-item) & Members (.submember-item) ---
  function setupSidebarContextMenu() {
    const menu = document.getElementById('v165ContextMenu');
    const groupList = document.getElementById('groupList');
    if (!menu || !groupList) return;

    function hideMenu() { menu.classList.add('hidden'); }
    document.addEventListener('click', hideMenu);
    window.addEventListener('blur', hideMenu);

    groupList.addEventListener('contextmenu', (ev) => {
      const memberEl = ev.target.closest('.submember-item');
      const groupEl = ev.target.closest('.group-item');
      ev.preventDefault();
      ev.stopPropagation();

      menu.innerHTML = '';
      const addItem = (label, fn, danger = false) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'v165-ctx-item' + (danger ? ' danger' : '');
        btn.textContent = label;
        btn.addEventListener('click', () => { hideMenu(); fn(); });
        menu.appendChild(btn);
      };

      if (memberEl && typeof state !== 'undefined') {
        const accId = memberEl.dataset.accountId;
        const acc = (state.accounts || []).find((a) => a.id === accId);
        if (acc) {
          const isRest = getRestingSet().has(acc.id);
          addItem('✏️ 重命名组员', async () => {
            const nn = await showV166Prompt('重命名组员', acc.name, '输入新名称');
            if (nn && nn.trim()) {
              acc.name = nn.trim();
              if (typeof persist === 'function') await persist();
              if (typeof fullRender === 'function') fullRender();
            }
          });
          addItem('➕ 在同组添加新组员', async () => {
            const nn = await showV166Prompt('在同组添加新组员', '', '例如：A10');
            if (nn && nn.trim()) {
              const nameInput = document.getElementById('newAccountName');
              const grpSel = document.getElementById('newAccountGroup');
              if (nameInput) nameInput.value = nn.trim();
              if (grpSel && acc.groupId) grpSel.value = acc.groupId;
              document.getElementById('addAccountBtn')?.click();
            }
          });
          addItem(isRest ? '▶️ 恢复监控（取消休息）' : '⏸️ 设为休息中（免监控）', () => toggleMemberResting(acc.id));
          addItem('🗑️ 删除组员', async () => {
            if (!window.confirm(`确定删除组员「${acc.name}」吗？`)) return;
            state.accounts = (state.accounts || []).filter((a) => a.id !== acc.id);
            if (typeof persist === 'function') await persist();
            if (typeof fullRender === 'function') fullRender();
          }, true);
        }
      } else if (groupEl && typeof state !== 'undefined') {
        const grpId = groupEl.dataset.id;
        const grp = (state.groups || []).find((g) => g.id === grpId);
        if (grp && grp.id !== 'all') {
          addItem(`➕ 在「${grp.name}」添加新组员`, async () => {
            const nn = await showV166Prompt(`在「${grp.name}」添加新组员`, '', '例如：A10');
            if (nn && nn.trim()) {
              const nameInput = document.getElementById('newAccountName');
              const grpSel = document.getElementById('newAccountGroup');
              if (nameInput) nameInput.value = nn.trim();
              if (grpSel) grpSel.value = grp.id;
              document.getElementById('addAccountBtn')?.click();
            }
          });
          addItem('✏️ 重命名分组', async () => {
            const nn = await showV166Prompt('重命名分组', grp.name, '输入新分组名称');
            if (nn && nn.trim()) {
              grp.name = nn.trim();
              if (typeof persist === 'function') await persist();
              if (typeof fullRender === 'function') fullRender();
            }
          });
          addItem('➕ 新建分组', () => document.getElementById('v165QuickAddGroupBtn')?.click());
          addItem('🗑️ 删除分组', async () => {
            if (!window.confirm(`确定删除分组「${grp.name}」吗？`)) return;
            state.groups = (state.groups || []).filter((g) => g.id !== grp.id);
            if (typeof persist === 'function') await persist();
            if (typeof fullRender === 'function') fullRender();
          }, true);
        } else {
          addItem('➕ 新建分组', () => document.getElementById('v165QuickAddGroupBtn')?.click());
        }
      } else {
        addItem('➕ 新建分组', () => document.getElementById('v165QuickAddGroupBtn')?.click());
      }

      if (menu.children.length > 0) {
        menu.style.left = `${Math.min(ev.clientX, window.innerWidth - 190)}px`;
        menu.style.top = `${Math.min(ev.clientY, window.innerHeight - 190)}px`;
        menu.classList.remove('hidden');
      }
    });
  }

  // --- Cmd+F / Ctrl+F Global Search (targets acc.latestMessage & .member-row) ---
  function setupGlobalSearch() {
    const modal = document.getElementById('v165GlobalSearchModal');
    const input = document.getElementById('v165GlobalSearchInput');
    const resultsEl = document.getElementById('v165GlobalSearchResults');
    if (!modal || !input || !resultsEl) return;

    function openSearch() {
      modal.classList.remove('hidden');
      input.value = '';
      resultsEl.innerHTML = '<div style="opacity:0.6;font-size:12px;padding:6px;">输入单号或关键词开始搜索...</div>';
      setTimeout(() => input.focus(), 40);
    }
    function closeSearch() { modal.classList.add('hidden'); }

    document.getElementById('v165CloseSearchModalBtn')?.addEventListener('click', closeSearch);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeSearch(); });

    window.addEventListener('keydown', (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'f') {
        ev.preventDefault();
        openSearch();
      } else if (ev.key === 'Escape' && !modal.classList.contains('hidden')) {
        closeSearch();
      }
    });

    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      resultsEl.innerHTML = '';
      if (!q || typeof state === 'undefined' || !Array.isArray(state?.accounts)) return;
      const hits = [];
      state.accounts.forEach((acc) => {
        const recentTxt = (acc.recentMessages || []).map((m) => m?.text || '').join(' ');
        const hay = `${acc.name || ''} ${acc.latestMessage || ''} ${recentTxt}`.toLowerCase();
        if (hay.includes(q)) hits.push(acc);
      });
      if (hits.length === 0) {
        resultsEl.innerHTML = '<div style="opacity:0.6;font-size:12px;padding:6px;">未找到匹配的组员或消息</div>';
        return;
      }
      hits.slice(0, 20).forEach((acc) => {
        const div = document.createElement('div');
        div.className = 'v165-search-hit';
        div.innerHTML = `<strong>${acc.name}</strong><div style="opacity:0.75;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${(acc.latestMessage || '暂无消息').slice(0, 100)}</div>`;
        div.addEventListener('click', () => {
          closeSearch();
          document.getElementById('navCommanderBtn')?.click();
          const row = document.querySelector(`.member-row[data-id="${acc.id}"]`);
          if (row) {
            row.scrollIntoView({ behavior: 'smooth', block: 'center' });
            row.classList.add('v165-expanded');
          }
        });
        resultsEl.appendChild(div);
      });
    });
  }

  function setupAll() {
    // Settings dropdown positioned directly beneath the button
    const ddBtn = document.getElementById('v165SettingsDropdownBtn');
    const ddMenu = document.getElementById('v165SettingsDropdownMenu');
    function placeDropdownUnderBtn() {
      if (!ddBtn || !ddMenu) return;
      const r = ddBtn.getBoundingClientRect();
      const menuW = Math.max(190, ddMenu.offsetWidth || 190);
      const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, Math.round(r.left)));
      const top = Math.round(r.bottom + 4);
      ddMenu.style.left = `${left}px`;
      ddMenu.style.right = 'auto';
      ddMenu.style.top = `${top}px`;
    }
    ddBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!ddMenu) return;
      const willShow = ddMenu.classList.contains('hidden');
      ddMenu.classList.toggle('hidden');
      if (willShow) placeDropdownUnderBtn();
    });
    window.addEventListener('resize', () => {
      if (ddMenu && !ddMenu.classList.contains('hidden')) placeDropdownUnderBtn();
    });
    document.addEventListener('click', () => ddMenu?.classList.add('hidden'));

    // Quick add group button (uses custom Electron prompt)
    document.getElementById('v165QuickAddGroupBtn')?.addEventListener('click', async () => {
      const gName = await showV166Prompt('新建分组', '', '例如：剪辑组');
      if (!gName || !gName.trim()) return;
      const inp = document.getElementById('newGroupInput');
      if (inp) inp.value = gName.trim();
      document.getElementById('addGroupBtn')?.click();
    });

    // Alert settings modal
    const alertModal = document.getElementById('v165AlertSettingsModal');
    const openAlertBtn = document.getElementById('v165OpenAlertSettingsBtn');
    openAlertBtn?.addEventListener('click', () => {
      const cfg = loadAlertCfg();
      const fChk = document.getElementById('v165RedBoxFilterChk');
      const kwInp = document.getElementById('v165RedBoxKeywordsInput');
      const sChk = document.getElementById('v165SoundAlertChk');
      if (fChk) fChk.checked = Boolean(cfg.redBoxFilter);
      if (kwInp) kwInp.value = cfg.keywords || DEFAULT_KEYWORDS;
      if (sChk) sChk.checked = Boolean(cfg.soundEnabled);
      alertModal?.classList.remove('hidden');
    });
    document.getElementById('v165CloseAlertModalBtn')?.addEventListener('click', () => alertModal?.classList.add('hidden'));
    document.getElementById('v165TestSoundBtn')?.addEventListener('click', () => window.playV165Chime('alert'));
    document.getElementById('v165SaveAlertModalBtn')?.addEventListener('click', () => {
      saveAlertCfg({
        redBoxFilter: document.getElementById('v165RedBoxFilterChk')?.checked ?? true,
        keywords: document.getElementById('v165RedBoxKeywordsInput')?.value || DEFAULT_KEYWORDS,
        soundEnabled: document.getElementById('v165SoundAlertChk')?.checked ?? true
      });
      alertModal?.classList.add('hidden');
      syncDockBadgeAndVisuals();
      if (typeof showToast === 'function') showToast('✅ 红框关键词与提示音设置已保存', 2200);
    });

    // Compact mode toggle (targets .member-row)
    const compactBtn = document.getElementById('v165CompactToggleBtn');
    if (localStorage.getItem(COMPACT_KEY) === '1') {
      document.body.classList.add('v165-compact-mode');
      if (compactBtn) compactBtn.textContent = '☰ 展开';
    }
    compactBtn?.addEventListener('click', () => {
      const isNow = document.body.classList.toggle('v165-compact-mode');
      localStorage.setItem(COMPACT_KEY, isNow ? '1' : '0');
      compactBtn.textContent = isNow ? '☰ 展开' : '☰ 紧凑';
    });
    document.addEventListener('click', (e) => {
      if (!document.body.classList.contains('v165-compact-mode')) return;
      const row = e.target.closest('.member-row');
      if (row && !e.target.closest('button, input, a')) {
        row.classList.toggle('v165-expanded');
      }
    });

    setupSidebarContextMenu();
    setupGlobalSearch();
    initLeaderIndependentPresets();

    setInterval(() => {
      syncDockBadgeAndVisuals();
      enhanceStudioUI();
    }, 1800);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(setupAll, 900));
  } else {
    setTimeout(setupAll, 900);
  }
})();


/* ============================================================================
 * 🎨 Velo X v0.16.10: 共享号池开关即时保存 + 一键下发 [生图] 规范给组员
 * ============================================================================ */
(function initV1610DrawRuleBroadcast() {
  function buildDrawRuleMessage() {
    const cfg = state?.chatgptBridge || {};
    const tag = (cfg.triggerTag || '[生图]').trim() || '[生图]';
    const driveLink = (cfg.driveFolderLink || '').trim();
    const lines = [
      '【🎨 自动生图协作规范】',
      '以后需要生成图片时，请不要自己去网页手动生图，直接在回复中严格按以下格式单独输出一行：',
      `${tag} 英文生图提示词（写清画面构图、比例、文字内容） | 文件名.png`,
      '',
      '示例：',
      `${tag} Prayer poster, vertical 9:16, warm golden light, clean typography... | A8_001.png`,
      '',
      '注意事项：',
      '1. 必须包含竖线 | 分隔提示词和文件名；',
      '2. 文件名必须带 .png 后缀，且 .png 前面不要加空格；',
      '3. 发出后请稍等，系统会自动调用号池生图并同步到云端，完成后会自动回复通知你。'
    ];
    if (driveLink) {
      lines.push(`4. 生图成品云端目录：${driveLink}`);
    }
    return lines.join('\n');
  }
  window.buildVeloDrawRuleMessage = buildDrawRuleMessage;

  async function broadcastDrawRule(allMembers = false) {
    if (!state?.accounts || state.accounts.length === 0) {
      if (typeof showToast === 'function') showToast('当前没有组员');
      return;
    }
    const targets = allMembers || activeGroupId === 'all'
      ? [...state.accounts]
      : state.accounts.filter((a) => a.groupId === activeGroupId);

    if (targets.length === 0) {
      if (typeof showToast === 'function') showToast('当前分组没有组员');
      return;
    }

    const msg = buildDrawRuleMessage();
    if (typeof showToast === 'function') {
      showToast(`📨 正在向 ${targets.length} 名组员下发 [生图] 规范...`, 3000);
    }
    if (typeof dispatchToTargets === 'function') {
      await dispatchToTargets(targets, msg, null);
    }
  }

  function wireV1610() {
    // 勾选「优先使用共享号池」后立刻保存，避免漏点底部保存按钮导致不生效
    const poolToggle = document.getElementById('bridgeUseSharedPoolToggle');
    poolToggle?.addEventListener('change', async () => {
      state.chatgptBridge = state.chatgptBridge || {};
      state.chatgptBridge.useSharedPool = Boolean(poolToggle.checked);
      if (typeof persist === 'function') await persist();
      if (typeof showToast === 'function') {
        showToast(poolToggle.checked ? '✅ 已开启「优先使用共享号池」并保存' : '已关闭共享号池（将使用组员各自独立 GPT）', 2800);
      }
    });

    document.getElementById('broadcastDrawRuleBtn')?.addEventListener('click', () => {
      broadcastDrawRule(false);
    });

    document.getElementById('bridgeBroadcastDrawRuleBtn')?.addEventListener('click', () => {
      broadcastDrawRule(true);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(wireV1610, 1000));
  } else {
    setTimeout(wireV1610, 1000);
  }
})();


/* ============================================================================
 * 🤖 Velo X v0.16.14: 号池检测/清空 + 全闭环 Antigravity MCP/HTTP 控制与审计
 * ============================================================================ */
(function initV1614AutomationAndPoolTools() {
  const apiIdempotencyCache = new Map(); // key -> { ts, result }
  const apiRateLimitBuckets = new Map(); // accountId -> number[] timestamps
  let cachedMcpScriptPath = '';

  function checkAndRecordApiRateLimit(accountId, maxPer5Min = 3, bypass = false) {
    if (bypass) return { allowed: true };
    const now = Date.now();
    const windowMs = 5 * 60 * 1000;
    const arr = (apiRateLimitBuckets.get(accountId) || []).filter((ts) => now - ts < windowMs);
    if (arr.length >= maxPer5Min) {
      apiRateLimitBuckets.set(accountId, arr);
      return {
        allowed: false,
        error: `触发防刷屏频控：该账号 5 分钟内已由 API 发送 ${arr.length} 条（上限 ${maxPer5Min} 条）`
      };
    }
    arr.push(now);
    apiRateLimitBuckets.set(accountId, arr);
    return { allowed: true };
  }

  function findAccountByTarget(targetKey) {
    const key = String(targetKey || '').trim();
    if (!key) return null;
    if (key.toLowerCase() === 'leader' || key === state?.leader?.id) {
      return { isLeader: true, entity: state.leader };
    }
    const acc = (state.accounts || []).find(
      (a) => a.id === key || a.name.toLowerCase() === key.toLowerCase()
    );
    return acc ? { isLeader: false, entity: acc } : null;
  }

  function resolveTargetsByGroupOrList(payload = {}) {
    if (Array.isArray(payload.targets) && payload.targets.length > 0) {
      const list = [];
      for (const t of payload.targets) {
        const found = findAccountByTarget(t);
        if (found && !found.isLeader) list.push(found.entity);
      }
      return { label: `指定 ${list.length} 人`, targets: list };
    }
    if (payload.group || payload.groupId) {
      const grp = (state.groups || []).find(
        (g) => g.id === payload.groupId || g.name === payload.group
      );
      if (!grp) return { error: `未找到分组: ${payload.group || payload.groupId}`, targets: [] };
      const list = (state.accounts || []).filter((a) => a.groupId === grp.id && !a.resting);
      return { label: grp.name, targets: list };
    }
    return { label: '全部活跃组员', targets: (state.accounts || []).filter((a) => !a.resting) };
  }

  async function runPoolHealthCheck() {
    const pool = state?.chatgptBridge?.pool || [];
    if (pool.length === 0) {
      if (typeof showToast === 'function') showToast('共享号池为空，请先添加或导入账号');
      return;
    }
    const now = Date.now();
    let recovered = 0;
    let cooling = 0;
    let needAuth = 0;
    let avail = 0;

    for (const p of pool) {
      if (p.status === 'cooldown' && (!p.cooldownUntil || p.cooldownUntil <= now)) {
        p.status = 'available';
        p.cooldownUntil = 0;
        recovered += 1;
      }
      if (p.cooldownUntil && p.cooldownUntil > now) cooling += 1;
      else if (p.status === 'auth_needed') needAuth += 1;
      else avail += 1;
    }

    if (recovered > 0 && typeof persist === 'function') await persist();
    if (typeof renderBridgePoolList === 'function') renderBridgePoolList();
    if (typeof showToast === 'function') {
      showToast(`🩺 号池检测完成：可用 ${avail} 个，冷却中 ${cooling} 个，需验证 ${needAuth} 个（刚恢复 ${recovered} 个）`, 4500);
    }
  }

  async function clearAllPoolAccounts() {
    const pool = state?.chatgptBridge?.pool || [];
    if (pool.length === 0) {
      if (typeof showToast === 'function') showToast('号池已经是空的');
      return;
    }
    for (const p of pool) {
      const key = `pool_${p.id}`;
      if (typeof chatgptWebviewMap !== 'undefined' && chatgptWebviewMap.has(key)) {
        const entry = chatgptWebviewMap.get(key);
        if (entry?.el?.parentNode) entry.el.parentNode.removeChild(entry.el);
        chatgptWebviewMap.delete(key);
      }
    }
    state.chatgptBridge.pool = [];
    if (typeof persist === 'function') await persist();
    if (typeof renderBridgePoolList === 'function') renderBridgePoolList();
    if (typeof showToast === 'function') showToast('🧹 已清空全部共享号池槽位', 3000);
  }

  function buildMcpJsonConfig(port, token, scriptPath) {
    const safePath = scriptPath || '/path/to/Velo-X/mcp/velox-mcp.js';
    const obj = {
      mcpServers: {
        'velo-x': {
          command: 'node',
          args: [safePath],
          env: {
            VELOX_URL: `http://127.0.0.1:${port}`,
            VELOX_TOKEN: token
          }
        }
      }
    };
    return JSON.stringify(obj, null, 2);
  }

  function buildAntigravityGuidePrompt(port, token) {
    return [
      `你现在可以通过 Velo X 本地控制接口（http://127.0.0.1:${port}）或已配置的 velo-x MCP 工具协助我管理团队任务（Header 携带 X-Velo-Token: ${token}）。`,
      '',
      '推荐工作流：',
      '1. 巡检：调用 velox_get_status（或 GET /api/status）查看内存实时态；如某组员休眠或消息过旧，先调 velox_wake_and_sync 唤醒抓取。',
      '2. 查上下文：发现红框未读或报错，先调 velox_get_account_history 查看近 15 条完整聊天，确认问题后再回复。',
      '3. 回复与群发：调 velox_send_message（单发自动防重发与频控；分组群发自动异步返回 jobId，可用 velox_get_job_status 查进度）。',
      '4. 处理闭环：解决完异常后调 velox_mark_read 消除红框；发现生图失败调 velox_get_draw_queue / velox_retry_failed_draws；号池到期调 velox_pool_action。',
      '5. 如遇到审美拍板或登录验证码，请不要擅自操作，直接汇总简报向我确认。'
    ].join('\n');
  }

  function runAsyncBulkSend(jobId, targets, text, rateLimitPer5Min, bypassRateLimit) {
    (async () => {
      const results = [];
      let okCount = 0;
      let failCount = 0;
      window.deskAPI?.sendLocalControlJobProgress?.({
        jobId,
        patch: { status: 'running', total: targets.length, done: 0, okCount: 0, failCount: 0, results }
      });

      for (let i = 0; i < targets.length; i += 1) {
        const acc = targets[i];
        if (i > 0) await new Promise((r) => setTimeout(r, 1800));
        const rl = checkAndRecordApiRateLimit(acc.id, rateLimitPer5Min, bypassRateLimit);
        let itemRes;
        if (!rl.allowed) {
          itemRes = { name: acc.name, ok: false, reason: rl.error };
          failCount += 1;
        } else {
          const r = await sendDirectReplyToAccount(acc, text, null, null, true);
          itemRes = { name: acc.name, ok: Boolean(r?.ok), reason: r?.reason || '' };
          if (itemRes.ok) okCount += 1;
          else failCount += 1;
        }
        results.push(itemRes);
        window.deskAPI?.sendLocalControlJobProgress?.({
          jobId,
          patch: { status: 'running', total: targets.length, done: i + 1, okCount, failCount, results }
        });
      }

      window.deskAPI?.sendLocalControlJobProgress?.({
        jobId,
        patch: { status: 'completed', total: targets.length, done: targets.length, okCount, failCount, results }
      });
    })();
  }

  async function handleLocalControlCommand(action, payload = {}) {
    try {
      if (action === 'getLiveStatus') {
        const groups = state.groups || [];
        const groupMap = Object.fromEntries(groups.map((g) => [g.id, g.name]));
        const now = Date.now();
        const accounts = (state.accounts || []).map((a) => ({
          id: a.id,
          name: a.name,
          groupId: a.groupId,
          groupName: groupMap[a.groupId] || a.groupId,
          status: a.status || 'idle',
          isAwake: webviewMap.has(a.id),
          resting: Boolean(a.resting),
          hasUnread: Boolean(a.hasUnread),
          latestMessage: a.latestMessage || '',
          latestTime: a.latestTime || '',
          latestDate: a.latestDate || '',
          recentCount: Array.isArray(a.recentMessages) ? a.recentMessages.length : 0
        }));
        const pool = (state.chatgptBridge?.pool || []).map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category || '免费号',
          status: poolBusyIds.has(p.id)
            ? 'busy'
            : p.cooldownUntil && p.cooldownUntil > now
              ? 'cooldown'
              : (p.status || 'available'),
          cooldownUntil: p.cooldownUntil || 0,
          usedCount: Number(p.usedCount || 0)
        }));
        return {
          ok: true,
          source: 'live_memory',
          timestamp: new Date().toISOString(),
          summary: {
            totalMembers: accounts.length,
            awakeCount: accounts.filter((a) => a.isAwake).length,
            unreadCount: accounts.filter((a) => a.hasUnread && !a.resting).length,
            restingCount: accounts.filter((a) => a.resting).length,
            poolTotal: pool.length,
            poolAvailable: pool.filter((p) => p.status === 'available').length,
            drawRunning: typeof activeDrawWorkers === 'number' ? activeDrawWorkers : 0,
            drawWaiting: Array.isArray(globalDrawQueue) ? globalDrawQueue.length : 0,
            drawFailed: Array.isArray(failedDrawTasks) ? failedDrawTasks.length : 0
          },
          leader: {
            id: state.leader?.id || 'leader-main',
            name: state.leader?.name || '组长 Muse',
            isAwake: webviewMap.has(state.leader?.id),
            hasUnread: Boolean(state.leader?.hasUnread),
            latestMessage: state.leader?.latestMessage || '',
            latestTime: state.leader?.latestTime || ''
          },
          templates: (state.templates || []).slice(0, 12).map((t) => ({ id: t.id, title: t.title, content: t.content })),
          groups,
          accounts,
          chatgptPool: pool
        };
      }

      if (action === 'getAccountHistory') {
        const found = findAccountByTarget(payload.target);
        if (!found) return { ok: false, error: `未找到账号: ${payload.target}` };
        const ent = found.entity;
        const limit = Math.max(1, Math.min(30, Number(payload.limit) || 15));
        const history = Array.isArray(ent.recentMessages) ? ent.recentMessages.slice(-limit) : [];
        return {
          ok: true,
          id: ent.id,
          name: ent.name,
          isLeader: found.isLeader,
          isAwake: webviewMap.has(ent.id),
          hasUnread: Boolean(ent.hasUnread),
          resting: Boolean(ent.resting),
          latestMessage: ent.latestMessage || '',
          latestTime: ent.latestTime || '',
          history
        };
      }

      if (action === 'getDrawQueue') {
        return {
          ok: true,
          maxConcurrency: typeof getMaxDrawConcurrency === 'function' ? getMaxDrawConcurrency() : 3,
          runningCount: typeof activeDrawWorkers === 'number' ? activeDrawWorkers : 0,
          waitingCount: Array.isArray(globalDrawQueue) ? globalDrawQueue.length : 0,
          failedCount: Array.isArray(failedDrawTasks) ? failedDrawTasks.length : 0,
          running: typeof runningDrawJobs !== 'undefined' ? Array.from(runningDrawJobs.values()) : [],
          waiting: Array.isArray(globalDrawQueue) ? globalDrawQueue.slice(0, 50) : [],
          failed: Array.isArray(failedDrawTasks) ? failedDrawTasks.slice(0, 50) : [],
          recentLogs: Array.isArray(bridgeLogs) ? bridgeLogs.slice(0, 40) : []
        };
      }

      if (action === 'getStudioQueue') {
        if (window.deskAPI?.studioGetQueue) {
          const res = await window.deskAPI.studioGetQueue();
          return { ok: true, queue: res?.queue || res || [] };
        }
        return { ok: false, error: 'studioGetQueue 接口不可用' };
      }

      if (action === 'wakeAccount') {
        if (payload.target) {
          const found = findAccountByTarget(payload.target);
          if (!found) return { ok: false, error: `未找到账号: ${payload.target}` };
          wakeSession(found.entity.id, found.entity.url, found.isLeader);
          return { ok: true, woken: [found.entity.name] };
        }
        const { targets, error } = resolveTargetsByGroupOrList(payload);
        if (error) return { ok: false, error };
        targets.forEach((a) => wakeSession(a.id, a.url, false));
        return { ok: true, woken: targets.map((a) => a.name) };
      }

      if (action === 'syncAccount') {
        if (payload.target) {
          const found = findAccountByTarget(payload.target);
          if (!found) return { ok: false, error: `未找到账号: ${payload.target}` };
          if (!webviewMap.has(found.entity.id)) {
            wakeSession(found.entity.id, found.entity.url, found.isLeader);
            await new Promise((r) => setTimeout(r, 2500));
          }
          if (found.isLeader) await captureLatestForLeader(true);
          else await captureLatestForAccount(found.entity, true);
          return {
            ok: true,
            target: found.entity.name,
            latestMessage: found.entity.latestMessage || '',
            latestTime: found.entity.latestTime || ''
          };
        }
        const targets = payload.all
          ? (state.accounts || []).filter((a) => webviewMap.has(a.id))
          : resolveTargetsByGroupOrList(payload).targets.filter((a) => webviewMap.has(a.id));
        let syncedNames = [];
        if (payload.all && state?.leader && webviewMap.has(state.leader.id)) {
          await captureLatestForLeader(true);
          syncedNames.push(state.leader.name || '组长 Muse');
        }
        for (const acc of targets) {
          await captureLatestForAccount(acc, true);
          syncedNames.push(acc.name);
        }
        return { ok: true, syncedCount: syncedNames.length, synced: syncedNames };
      }

      if (action === 'markRead') {
        if (payload.all) {
          (state.accounts || []).forEach((a) => { a.hasUnread = false; });
          await persist();
          if (currentView === 'commander') renderCommanderFeed();
          updateSummaryCounters();
          return { ok: true, cleared: 'all' };
        }
        const found = findAccountByTarget(payload.target);
        if (!found) return { ok: false, error: `未找到账号: ${payload.target}` };
        found.entity.hasUnread = false;
        await persist();
        patchEntityRowDOM(found.entity, found.isLeader);
        updateSummaryCounters();
        return { ok: true, target: found.entity.name, hasUnread: false };
      }

      if (action === 'setRest') {
        const found = findAccountByTarget(payload.target);
        if (!found || found.isLeader) return { ok: false, error: `未找到组员: ${payload.target}` };
        found.entity.resting = Boolean(payload.resting);
        if (found.entity.resting) found.entity.hasUnread = false;
        await persist();
        if (currentView === 'commander') renderCommanderFeed();
        updateSummaryCounters();
        return { ok: true, target: found.entity.name, resting: found.entity.resting };
      }

      if (action === 'send') {
        const text = String(payload.text || '').trim();
        if (!text) return { ok: false, error: 'text 不能为空' };
        const rateLimit = Number(payload._rateLimitPer5Min) || 3;
        const bypassRL = Boolean(payload.bypassRateLimit);

        if (payload._jobId && (payload.group || payload.groupId || (Array.isArray(payload.targets) && payload.targets.length > 1))) {
          const { label, targets, error } = resolveTargetsByGroupOrList(payload);
          if (error) return { ok: false, error };
          if (!targets.length) return { ok: false, error: `${label} 没有可发送的活跃组员` };
          runAsyncBulkSend(payload._jobId, targets, text, rateLimit, bypassRL);
          return { ok: true, async: true, group: label, total: targets.length };
        }

        const targetKey = String(payload.target || payload.targetId || payload.name || '').trim();
        if (!targetKey) return { ok: false, error: '请提供 target（组员名称/ID/leader）或 group（分组名称）' };
        const found = findAccountByTarget(targetKey);
        if (!found) return { ok: false, error: `未找到目标: ${targetKey}` };

        const now = Date.now();
        const dedupeKey = payload.idempotencyKey
          ? `idem:${payload.idempotencyKey}`
          : `dup:${found.entity.id}:${text}`;
        if (!payload.force) {
          const prev = apiIdempotencyCache.get(dedupeKey);
          if (prev && now - prev.ts < 5 * 60 * 1000) {
            return { ok: true, deduplicated: true, target: found.entity.name, message: '5分钟内已发送过相同内容，已自动防重发跳过（如需强制重发请传 force: true）' };
          }
        }

        const rl = checkAndRecordApiRateLimit(found.entity.id, rateLimit, bypassRL);
        if (!rl.allowed) return { ok: false, rateLimited: true, error: rl.error };

        const res = await sendDirectReplyToAccount(found.entity, text, null, null, true);
        const out = { ok: Boolean(res?.ok), target: found.entity.name, reason: res?.reason || '' };
        if (out.ok) apiIdempotencyCache.set(dedupeKey, { ts: Date.now(), result: out });
        return out;
      }

      if (action === 'broadcastDrawRule') {
        const msg = typeof window.buildVeloDrawRuleMessage === 'function'
          ? window.buildVeloDrawRuleMessage()
          : '【🎨 自动生图协作规范】请按格式输出：[生图] 英文提示词 | 文件名.png';
        const { targets, error } = payload.group || payload.groupId
          ? resolveTargetsByGroupOrList(payload)
          : { targets: (state.accounts || []).filter((a) => !a.resting) };
        if (error) return { ok: false, error };
        if (!targets.length) return { ok: false, error: '没有活跃组员' };
        if (payload._jobId) {
          runAsyncBulkSend(payload._jobId, targets, msg, 10, true);
        }
        return { ok: true, async: true, total: targets.length, message: '已启动异步群发 [生图] 规范' };
      }

      if (action === 'drawEnqueue') {
        const found = findAccountByTarget(payload.target);
        if (!found || found.isLeader) return { ok: false, error: `未找到组员: ${payload.target}` };
        const prompt = String(payload.prompt || '').trim();
        let fn = String(payload.filename || '').trim().replace(/[\\/:*?"<>|]/g, '_');
        if (!prompt) return { ok: false, error: 'prompt 不能为空' };
        if (fn) {
          fn = fn.replace(/\s+\.(png|jpg|jpeg|webp)$/i, '.$1').replace(/\s+/g, '_').replace(/[. ]+$/, '');
          if (!/\.(png|jpg|jpeg|webp)$/i.test(fn)) fn += '.png';
        } else {
          fn = `${found.entity.name}_${Date.now()}.png`;
        }
        enqueueGlobalDrawTask(found.entity, prompt, fn);
        return { ok: true, target: found.entity.name, filename: fn, queueLength: globalDrawQueue.length };
      }

      if (action === 'drawRetryFailed') {
        if (payload.taskId) {
          const exists = failedDrawTasks.some((x) => x.id === payload.taskId);
          if (!exists) return { ok: false, error: `未找到失败任务: ${payload.taskId}` };
          retrySingleFailedDrawTask(payload.taskId);
          return { ok: true, retried: 1 };
        }
        const n = failedDrawTasks.length;
        if (n === 0) return { ok: true, retried: 0, message: '当前没有失败任务' };
        retryAllFailedDrawTasks();
        return { ok: true, retried: n };
      }

      if (action === 'poolAction') {
        const act = String(payload.action || 'reset_expired');
        const pool = state?.chatgptBridge?.pool || [];
        const now = Date.now();
        let count = 0;
        for (const p of pool) {
          if (act === 'reset_all' || (p.status === 'cooldown' && (!p.cooldownUntil || p.cooldownUntil <= now))) {
            p.status = 'available';
            p.cooldownUntil = 0;
            count += 1;
          }
        }
        if (typeof persist === 'function') await persist();
        if (typeof renderBridgePoolList === 'function') renderBridgePoolList();
        if (typeof scheduleDrawQueuePump === 'function') scheduleDrawQueuePump(200);
        return { ok: true, updated: count, total: pool.length };
      }

      if (action === 'batchEngineAction') {
        if (typeof window.runVeloBatchScheduledAction === 'function') {
          return await window.runVeloBatchScheduledAction(payload);
        }
        return { ok: false, error: '批量引擎未就绪' };
      }

      if (action === 'studioRender') {
        const inputPath = String(payload.inputPath || '').trim();
        const preset = String(payload.preset || '').trim();
        const lang = String(payload.lang || 'uk').trim();
        if (!inputPath) return { ok: false, error: '请提供 inputPath' };
        if (window.deskAPI?.studioEnqueueJob) {
          const res = await window.deskAPI.studioEnqueueJob({ inputPath, preset, lang });
          return res || { ok: true };
        }
        return { ok: false, error: 'studioEnqueueJob 接口不可用' };
      }

      // 🎬 扫描指定组员/组长 Muse 对话框里的视频与图片链接
      if (action === 'listAccountMedia') {
        const found = findAccountByTarget(payload.target);
        if (!found) return { ok: false, error: `未找到组员或账号: ${payload.target}` };
        const ent = found.entity;
        let entry = webviewMap.get(ent.id);
        if (!entry && payload.wake !== false) {
          entry = wakeSession(ent.id, ent.url || 'https://muse.ai', found.isLeader);
          for (let i = 0; i < 12 && !entry.ready; i += 1) await new Promise((r) => setTimeout(r, 500));
        }
        if (!entry || !entry.el) return { ok: false, error: `账号「${ent.name}」尚未唤醒` };
        const scanJs = `(() => {
          const items = [];
          const seen = new Set();
          const push = (url, type, title) => {
            const u = String(url || '').trim();
            if (!u || !/^https?:\\/\\//i.test(u) || seen.has(u)) return;
            seen.add(u);
            items.push({ url: u, type, title: String(title || '').slice(0, 80) });
          };
          document.querySelectorAll('video').forEach((v) => {
            if (v.currentSrc) push(v.currentSrc, 'video', v.title || v.getAttribute('aria-label') || '');
            if (v.src) push(v.src, 'video', v.title || '');
            v.querySelectorAll('source').forEach((s) => { if (s.src) push(s.src, 'video', v.title || ''); });
          });
          document.querySelectorAll('a[href]').forEach((a) => {
            const h = a.href || '';
            const txt = (a.textContent || a.getAttribute('download') || '').trim();
            if (/\\.(mp4|mov|webm|mkv)(?:[?#]|$)|\\/download|video|media/i.test(h)) {
              push(h, /\\.(png|jpg|jpeg|webp)(?:[?#]|$)/i.test(h) ? 'image' : 'video', txt);
            } else if (/\\.(png|jpg|jpeg|webp)(?:[?#]|$)/i.test(h)) {
              push(h, 'image', txt);
            }
          });
          document.querySelectorAll('img[src]').forEach((img) => {
            const r = img.getBoundingClientRect();
            if (r.width >= 120 && r.height >= 120 && !/avatar|icon|emoji|logo/i.test(img.src)) {
              push(img.src, 'image', img.alt || '');
            }
          });
          return items;
        })()`;
        const rawItems = await entry.el.executeJavaScript(scanJs, true).catch(() => []);
        const lim = Math.max(1, Math.min(50, Number(payload.limit) || 20));
        const items = Array.isArray(rawItems) ? rawItems.slice(-lim).reverse() : [];
        return { ok: true, id: ent.id, name: ent.name, partition: getPartitionForAccount(ent.id), count: items.length, items };
      }

      // ⬇️ 下载指定组员/组长 Muse 对话框里的视频或图片到本地目录
      if (action === 'downloadAccountMedia') {
        const found = findAccountByTarget(payload.target);
        if (!found) return { ok: false, error: `未找到组员或账号: ${payload.target}` };
        const ent = found.entity;
        const part = getPartitionForAccount(ent.id);
        let targetUrl = String(payload.url || '').trim();
        let chosenTitle = String(payload.filename || '').trim();
        if (!targetUrl) {
          const listed = await handleLocalControlCommand('listAccountMedia', { target: payload.target, limit: 30, wake: true });
          if (!listed || !listed.ok || !Array.isArray(listed.items) || listed.items.length === 0) {
            return { ok: false, error: `在「${ent.name}」对话框中未检测到可下载的视频或图片` };
          }
          const wantType = String(payload.mediaType || 'video').toLowerCase();
          const picked = wantType === 'any'
            ? listed.items[0]
            : (listed.items.find((x) => x.type === wantType) || listed.items[0]);
          targetUrl = picked.url;
          if (!chosenTitle) chosenTitle = `${ent.name}_${picked.title || Date.now()}`;
        }
        return await window.deskAPI.museDownloadMediaUrl({
          partitionName: part,
          mediaUrl: targetUrl,
          saveDir: payload.saveDir || '',
          filename: chosenTitle || `${ent.name}_media_${Date.now()}`
        });
      }

      if (action === 'elevenlabsState') {
        if (typeof window.__veloxGetElevenLabsStateForApi === 'function') {
          return window.__veloxGetElevenLabsStateForApi();
        }
        return { ok: false, error: 'ElevenLabs 配音模块尚未初始化' };
      }
      if (action === 'elevenlabsGenerate') {
        if (typeof window.__veloxRunElevenLabsGenerateForApi === 'function') {
          return await window.__veloxRunElevenLabsGenerateForApi(payload || {});
        }
        return { ok: false, error: 'ElevenLabs 配音模块尚未初始化' };
      }
      if (action === 'smartPressGetRows') {
        if (typeof window.__veloxSmartPressGetRowsForApi === 'function') {
          return window.__veloxSmartPressGetRowsForApi();
        }
        return { ok: false, error: '智能压制工作台尚未初始化' };
      }
      if (action === 'smartPressAddRow') {
        if (typeof window.__veloxSmartPressAddRowForApi === 'function') {
          return await window.__veloxSmartPressAddRowForApi(payload || {});
        }
        return { ok: false, error: '智能压制工作台尚未初始化' };
      }

      return { ok: false, error: `未知操作: ${action}` };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  }

  function updateAiStatusIndicators(cfg) {
    const topBtn = document.getElementById('topbarAiStatusBtn');
    const badge = document.getElementById('lcServerStatusBadge');
    const ss = cfg?.serverStatus || {};
    let topText = '⚪ AI关闭';
    let badgeText = '已关闭';
    let badgeColor = '#94a3b8';

    if (!cfg?.enabled) {
      topText = '⚪ AI关闭';
      badgeText = '⚪ 接口已关闭';
    } else if (ss.error) {
      topText = '🔴 AI端口冲突';
      badgeText = `🔴 ${ss.error}`;
      badgeColor = '#f87171';
    } else if (cfg.paused) {
      topText = '⏸️ AI已暂停';
      badgeText = `⏸️ 只读暂停 (127.0.0.1:${cfg.port || 17890})`;
      badgeColor = '#fbbf24';
    } else if (ss.listening) {
      topText = '🟢 AI接口';
      badgeText = `🟢 运行中 127.0.0.1:${cfg.port || 17890}`;
      badgeColor = '#4ade80';
    } else {
      topText = '🟡 AI启动中';
      badgeText = `🟡 正在监听 ${cfg.port || 17890}...`;
      badgeColor = '#facc15';
    }

    if (topBtn) topBtn.textContent = topText;
    if (badge) {
      badge.textContent = badgeText;
      badge.style.color = badgeColor;
    }
  }

  async function renderAuditLogs() {
    const listEl = document.getElementById('lcAuditLogList');
    if (!listEl || !window.deskAPI?.localControlGetAudit) return;
    const res = await window.deskAPI.localControlGetAudit();
    const logs = res?.logs || [];
    if (logs.length === 0) {
      listEl.innerHTML = '<span class="muted">暂无外部 API 调用记录</span>';
      return;
    }
    listEl.innerHTML = logs
      .map((item) => {
        const icon = item.ok ? '✅' : '❌';
        const errPart = item.error ? ` <span style="color:#fca5a5;">(${escapeHtml(item.error)})</span>` : '';
        return `<div style="padding:2px 0;border-bottom:1px dashed rgba(148,163,184,0.12);">[${escapeHtml(item.time)}] ${icon} <code>${escapeHtml(item.method)} ${escapeHtml(item.path)}</code> — ${escapeHtml(item.summary)}${errPart}</div>`;
      })
      .join('');
  }

  function wireV1614() {
    document.getElementById('poolHealthCheckBtn')?.addEventListener('click', runPoolHealthCheck);
    document.getElementById('poolClearAllBtn')?.addEventListener('click', clearAllPoolAccounts);

    const topAiBtn = document.getElementById('topbarAiStatusBtn');
    const openLcBtn = document.getElementById('openLocalControlBtn');
    const lcModal = document.getElementById('localControlModal');
    const lcCloseBtn = document.getElementById('lcCloseBtn');
    const lcEnabledToggle = document.getElementById('lcEnabledToggle');
    const lcPausedToggle = document.getElementById('lcPausedToggle');
    const lcPortInput = document.getElementById('lcPortInput');
    const lcRateLimitInput = document.getElementById('lcRateLimitInput');
    const lcTokenInput = document.getElementById('lcTokenInput');
    const lcCopyTokenBtn = document.getElementById('lcCopyTokenBtn');
    const lcRegenTokenBtn = document.getElementById('lcRegenTokenBtn');
    const lcCopyMcpBtn = document.getElementById('lcCopyMcpBtn');
    const lcCopyPromptBtn = document.getElementById('lcCopyPromptBtn');
    const lcSaveBtn = document.getElementById('lcSaveBtn');
    const lcRefreshAuditBtn = document.getElementById('lcRefreshAuditBtn');
    const lcClearAuditBtn = document.getElementById('lcClearAuditBtn');

    const updateLcPermCountBadge = () => {
      const boxes = Array.from(document.querySelectorAll('#lcPermissionsBox input[data-lc-perm]')).filter((el) => {
        const row = el.closest('label');
        return !row || !row.classList.contains('hidden');
      });
      const onCnt = boxes.filter((b) => b.checked).length;
      const badge = document.getElementById('lcPermCountBadge');
      if (badge) {
        badge.textContent = `已授权 ${onCnt}/${boxes.length}`;
        badge.style.color = onCnt === 0 ? '#fca5a5' : (onCnt === boxes.length ? '#4ade80' : '#fde68a');
      }
    };

    const readLcPermissionsFromUI = () => {
      const perms = {};
      document.querySelectorAll('#lcPermissionsBox input[data-lc-perm]').forEach((el) => {
        const key = el.getAttribute('data-lc-perm');
        if (key) perms[key] = Boolean(el.checked);
      });
      return perms;
    };

    const applyLcPermissionsToUI = (perms = {}) => {
      document.querySelectorAll('#lcPermissionsBox input[data-lc-perm]').forEach((el) => {
        const key = el.getAttribute('data-lc-perm');
        if (key && perms[key] !== undefined) el.checked = Boolean(perms[key]);
      });
      updateLcPermCountBadge();
    };

    document.querySelectorAll('#lcPermissionsBox input[data-lc-perm]').forEach((el) => {
      el.addEventListener('change', updateLcPermCountBadge);
    });
    document.getElementById('lcPermAllOnBtn')?.addEventListener('click', () => {
      document.querySelectorAll('#lcPermissionsBox input[data-lc-perm]').forEach((el) => { el.checked = true; });
      updateLcPermCountBadge();
    });
    document.getElementById('lcPermReadOnlyBtn')?.addEventListener('click', () => {
      const readKeys = new Set(['readStatus', 'readHistory', 'readMuseMedia', 'readQueues', 'readAudit']);
      document.querySelectorAll('#lcPermissionsBox input[data-lc-perm]').forEach((el) => {
        el.checked = readKeys.has(el.getAttribute('data-lc-perm'));
      });
      updateLcPermCountBadge();
    });
    document.getElementById('lcPermAllOffBtn')?.addEventListener('click', () => {
      document.querySelectorAll('#lcPermissionsBox input[data-lc-perm]').forEach((el) => { el.checked = false; });
      updateLcPermCountBadge();
    });

    async function refreshLcModal() {
      if (!window.deskAPI?.localControlGetConfig) return;
      const cfg = await window.deskAPI.localControlGetConfig();
      if (cfg && cfg.ok) {
        cachedMcpScriptPath = cfg.mcpScriptPath || '';
        if (lcEnabledToggle) lcEnabledToggle.checked = cfg.enabled !== false;
        if (lcPausedToggle) lcPausedToggle.checked = Boolean(cfg.paused);
        if (lcPortInput) lcPortInput.value = String(cfg.port || 17890);
        if (lcRateLimitInput) lcRateLimitInput.value = String(cfg.rateLimitPer5Min || 3);
        if (lcTokenInput) lcTokenInput.value = cfg.token || '';
        if (cfg.permissions) applyLcPermissionsToUI(cfg.permissions);
        else updateLcPermCountBadge();
        updateAiStatusIndicators(cfg);
      }
      await renderAuditLogs();
    }

    const openModalAction = async () => {
      document.getElementById('v165SettingsDropdownMenu')?.classList.add('hidden');
      await refreshLcModal();
      lcModal?.classList.remove('hidden');
    };

    openLcBtn?.addEventListener('click', openModalAction);
    topAiBtn?.addEventListener('click', openModalAction);
    lcCloseBtn?.addEventListener('click', () => lcModal?.classList.add('hidden'));

    lcCopyTokenBtn?.addEventListener('click', async () => {
      const val = lcTokenInput?.value || '';
      if (!val) return;
      await navigator.clipboard.writeText(val).catch(() => {});
      if (typeof showToast === 'function') showToast('📋 已复制本地控制 Token');
    });

    lcRegenTokenBtn?.addEventListener('click', async () => {
      if (!window.deskAPI?.localControlUpdateConfig) return;
      const cfg = await window.deskAPI.localControlUpdateConfig({ regenerateToken: true });
      if (cfg && cfg.ok && lcTokenInput) {
        lcTokenInput.value = cfg.token;
        updateAiStatusIndicators(cfg);
        if (typeof showToast === 'function') showToast('🔄 已生成新的安全 Token');
      }
    });

    lcCopyMcpBtn?.addEventListener('click', async () => {
      const port = Number(lcPortInput?.value) || 17890;
      const token = lcTokenInput?.value || '';
      const mcpJson = buildMcpJsonConfig(port, token, cachedMcpScriptPath);
      await navigator.clipboard.writeText(mcpJson).catch(() => {});
      if (typeof showToast === 'function') showToast('🔌 已复制 MCP 配置 JSON，可直接粘贴到 Antigravity 的 mcp_config.json', 4200);
    });

    lcCopyPromptBtn?.addEventListener('click', async () => {
      const port = Number(lcPortInput?.value) || 17890;
      const token = lcTokenInput?.value || '';
      const guide = buildAntigravityGuidePrompt(port, token);
      await navigator.clipboard.writeText(guide).catch(() => {});
      if (typeof showToast === 'function') showToast('📋 已复制 Antigravity 接入指令，可直接粘贴给 Antigravity 使用', 4000);
    });

    lcSaveBtn?.addEventListener('click', async () => {
      if (!window.deskAPI?.localControlUpdateConfig) return;
      const enabled = Boolean(lcEnabledToggle?.checked);
      const paused = Boolean(lcPausedToggle?.checked);
      const port = Math.max(1024, Math.min(65535, Number(lcPortInput?.value) || 17890));
      const rateLimitPer5Min = Math.max(1, Math.min(30, Number(lcRateLimitInput?.value) || 3));
      const permissions = readLcPermissionsFromUI();
      const cfg = await window.deskAPI.localControlUpdateConfig({ enabled, paused, port, rateLimitPer5Min, permissions });
      if (cfg && cfg.ok) {
        updateAiStatusIndicators(cfg);
        lcModal?.classList.add('hidden');
        if (typeof showToast === 'function') {
          showToast(
            !enabled
              ? '已关闭本地控制接口'
              : paused
                ? '⏸️ 已切换为只读暂停模式（AI 写操作已拦截）'
                : `✅ 本地控制接口已就绪（127.0.0.1:${cfg.port}）`,
            3500
          );
        }
      }
    });

    lcRefreshAuditBtn?.addEventListener('click', renderAuditLogs);
    lcClearAuditBtn?.addEventListener('click', async () => {
      await window.deskAPI?.localControlClearAudit?.();
      await renderAuditLogs();
      if (typeof showToast === 'function') showToast('🧹 已清空 AI 审计日志');
    });

    window.deskAPI?.onLocalControlStatusChanged?.((cfg) => {
      updateAiStatusIndicators(cfg);
    });

    if (window.deskAPI?.onLocalControlExec && window.deskAPI?.sendLocalControlResult) {
      window.deskAPI.onLocalControlExec(async ({ reqId, action, payload }) => {
        const result = await handleLocalControlCommand(action, payload);
        window.deskAPI.sendLocalControlResult({ reqId, result });
      });
    }

    refreshLcModal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(wireV1614, 1200));
  } else {
    setTimeout(wireV1614, 1200);
  }
})();

/* ============================================================================
 * ⚡ Velo X v0.16.12: 最大并发生图数量即时生效 + 清空等待区
 * ============================================================================ */
(function initV1612ConcurrencyControls() {
  function wireV1612() {
    const maxConcInput = document.getElementById('bridgeMaxConcurrencyInput');
    maxConcInput?.addEventListener('change', async () => {
      const val = Math.max(1, Math.min(20, parseInt(maxConcInput.value, 10) || 3));
      maxConcInput.value = String(val);
      state.chatgptBridge = state.chatgptBridge || {};
      state.chatgptBridge.maxConcurrency = val;
      if (typeof persist === 'function') await persist();
      if (typeof scheduleDrawQueuePump === 'function') scheduleDrawQueuePump(100);
      if (typeof showToast === 'function') showToast(`⚡ 已将最大同时生图数量设为 ${val} 个`);
    });

    document.getElementById('bridgeClearQueueBtn')?.addEventListener('click', () => {
      if (Array.isArray(globalDrawQueue)) globalDrawQueue.length = 0;
      if (typeof persistDrawQueues === 'function') persistDrawQueues();
      if (typeof renderGlobalDrawQueueUI === 'function') renderGlobalDrawQueueUI();
      if (typeof showToast === 'function') showToast('🧹 已清空生图等待区');
    });

    document.getElementById('bridgeRetryAllFailedBtn')?.addEventListener('click', () => {
      if (typeof retryAllFailedDrawTasks === 'function') retryAllFailedDrawTasks();
    });

    document.getElementById('bridgeClearFailedBtn')?.addEventListener('click', () => {
      if (Array.isArray(failedDrawTasks)) failedDrawTasks.length = 0;
      if (typeof persistDrawQueues === 'function') persistDrawQueues();
      if (typeof renderGlobalDrawQueueUI === 'function') renderGlobalDrawQueueUI();
      if (typeof showToast === 'function') showToast('🧹 已清空失败任务区');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(wireV1612, 1300));
  } else {
    setTimeout(wireV1612, 1300);
  }
})();

/* ============================================================================
 * 🔄 Velo X v0.16.20: GitHub Releases 联网检查更新前端模块
 * ============================================================================ */
(function initV1620OnlineUpdater() {
  let latestReleaseData = null;
  let lastDownloadedPath = '';

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (n <= 0) return '';
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function wireUpdater() {
    const openBtn = document.getElementById('openUpdaterBtn');
    const modal = document.getElementById('updaterModal');
    const closeBtn = document.getElementById('updaterCloseBtn');
    const laterBtn = document.getElementById('updaterLaterBtn');
    const skipBtn = document.getElementById('updaterSkipVerBtn');
    const verBadge = document.getElementById('updaterCurrentVerBadge');
    const autoCheckToggle = document.getElementById('updaterAutoCheckToggle');
    const checkNowBtn = document.getElementById('updaterCheckNowBtn');
    const statusBox = document.getElementById('updaterStatusBox');
    const notesWrap = document.getElementById('updaterNotesWrap');
    const notesPre = document.getElementById('updaterNotesPre');
    const progWrap = document.getElementById('updaterProgressWrap');
    const progText = document.getElementById('updaterProgressText');
    const progPct = document.getElementById('updaterProgressPct');
    const progBar = document.getElementById('updaterProgressBar');
    const revealBtn = document.getElementById('updaterRevealBtn');
    const downloadBtn = document.getElementById('updaterDownloadBtn');

    async function loadCfg() {
      if (!window.deskAPI?.updaterGetConfig) return null;
      const cfg = await window.deskAPI.updaterGetConfig();
      if (cfg && cfg.ok) {
        if (verBadge) verBadge.textContent = `当前 v${cfg.currentVersion || '0.16.59'}`;
        if (autoCheckToggle) autoCheckToggle.checked = cfg.autoCheckOnStart !== false;
      }
      return cfg;
    }

    async function runCheck(isAutoStartup = false) {
      if (!window.deskAPI?.updaterCheck) return;
      if (!isAutoStartup && statusBox) statusBox.textContent = '⏳ 正在检查官方最新版本...';
      if (checkNowBtn) checkNowBtn.disabled = true;
      const res = await window.deskAPI.updaterCheck({});
      if (checkNowBtn) checkNowBtn.disabled = false;

      if (!res || !res.ok) {
        if (!isAutoStartup && statusBox) {
          statusBox.innerHTML = `<span style="color:#fca5a5;">❌ ${escapeHtml(res?.error || '检查更新失败，请稍后重试')}</span>`;
        }
        return;
      }

      latestReleaseData = res;
      if (res.hasUpdate) {
        const assetInfo = res.asset ? `（安装包：${res.asset.name} · ${formatBytes(res.asset.size)}）` : '';
        if (statusBox) {
          statusBox.innerHTML = `<span style="color:#4ade80;font-weight:600;font-size:13.5px;">🎉 发现 Velo X 新版本 v${escapeHtml(res.latestVersion)}</span><br/><span class="muted">当前版本：v${escapeHtml(res.currentVersion)} ${escapeHtml(assetInfo)}</span>`;
        }
        if (notesWrap && notesPre) {
          notesPre.textContent = res.body || '本次更新包含功能升级与体验优化，建议立即下载更新。';
          notesWrap.classList.remove('hidden'); notesWrap.style.display = 'flex';
        }
        if (downloadBtn && res.asset && (res.asset.downloadUrl || res.asset.apiUrl)) {
          downloadBtn.classList.remove('hidden');
          downloadBtn.disabled = false;
          downloadBtn.textContent = `⬇️ 立即下载 v${res.latestVersion}`;
        }
        if (skipBtn) skipBtn.classList.remove('hidden');
        if (openBtn) openBtn.textContent = `🔄 发现新版本 v${res.latestVersion}`;

        // 关键修复：启动软件时只要检测到有更新且未被用户点过「暂不提醒此版本」，主动弹窗提醒升级！
        if (isAutoStartup && res.skippedVersion !== res.latestVersion) {
          modal?.classList.remove('hidden');
        }
      } else {
        if (!isAutoStartup && statusBox) {
          statusBox.innerHTML = `<span style="color:#4ade80;">✅ 当前已是最新版本（v${escapeHtml(res.currentVersion)}）</span>`;
        }
        if (notesWrap) { notesWrap.classList.add('hidden'); notesWrap.style.display = 'none'; }
        if (downloadBtn) downloadBtn.classList.add('hidden');
        if (skipBtn) skipBtn.classList.add('hidden');
      }
    }

    openBtn?.addEventListener('click', async () => {
      document.getElementById('v165SettingsDropdownMenu')?.classList.add('hidden');
      await loadCfg();
      modal?.classList.remove('hidden');
      runCheck(false);
    });
    closeBtn?.addEventListener('click', () => modal?.classList.add('hidden'));
    laterBtn?.addEventListener('click', () => modal?.classList.add('hidden'));
    autoCheckToggle?.addEventListener('change', async () => {
      await window.deskAPI?.updaterSaveConfig?.({ autoCheckOnStart: Boolean(autoCheckToggle.checked) });
    });
    skipBtn?.addEventListener('click', async () => {
      if (latestReleaseData?.latestVersion) {
        await window.deskAPI?.updaterSaveConfig?.({ skippedVersion: latestReleaseData.latestVersion });
        showToast(`已设为暂不提醒 v${latestReleaseData.latestVersion}（后续有更新版仍会提醒）`, 3500);
      }
      modal?.classList.add('hidden');
    });
    checkNowBtn?.addEventListener('click', () => runCheck(false));
    revealBtn?.addEventListener('click', () => {
      if (lastDownloadedPath) window.deskAPI?.updaterRevealFile?.(lastDownloadedPath);
    });
    downloadBtn?.addEventListener('click', async () => {
      if (!latestReleaseData?.asset || !window.deskAPI?.updaterDownloadAndOpen) return;
      downloadBtn.disabled = true;
      downloadBtn.textContent = '⏳ 正在下载更新包...';
      if (progWrap) { progWrap.classList.remove('hidden'); progWrap.style.display = 'flex'; }
      if (progBar) progBar.style.width = '0%';
      if (progPct) progPct.textContent = '0%';
      const res = await window.deskAPI.updaterDownloadAndOpen({
        name: latestReleaseData.asset.name,
        downloadUrl: latestReleaseData.asset.downloadUrl,
        apiUrl: latestReleaseData.asset.apiUrl
      });
      if (res && res.ok) {
        lastDownloadedPath = res.filePath || '';
        if (progBar) progBar.style.width = '100%';
        if (progPct) progPct.textContent = '100%';
        if (statusBox) statusBox.innerHTML = `<span style="color:#4ade80;">✅ 更新包已下载完成：<code>${escapeHtml(res.filePath || '')}</code>（解压或双击即可完成升级）</span>`;
        if (revealBtn) revealBtn.classList.remove('hidden');
        downloadBtn.disabled = false;
        downloadBtn.textContent = '⬇️ 重新下载更新包';
      } else {
        downloadBtn.disabled = false;
        downloadBtn.textContent = '⬇️ 重试下载更新包';
        if (statusBox) statusBox.innerHTML = `<span style="color:#fca5a5;">❌ ${escapeHtml(res?.error || '下载失败')}</span>`;
      }
    });
    window.deskAPI?.onUpdaterDownloadProgress?.((p) => {
      if (!p) return;
      const pct = Math.max(0, Math.min(100, Number(p.percent || 0)));
      if (progBar) progBar.style.width = `${pct}%`;
      if (progPct) progPct.textContent = `${pct}%`;
      if (progText) progText.textContent = `已下载 ${formatBytes(p.receivedBytes)}${p.totalBytes ? ' / ' + formatBytes(p.totalBytes) : ''}`;
    });

    // 启动 3.5 秒后自动检查更新，发现新版本主动弹出提醒窗
    setTimeout(async () => {
      const cfg = await loadCfg();
      if (cfg && cfg.ok && cfg.autoCheckOnStart !== false) {
        runCheck(true);
      }
    }, 3500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(wireUpdater, 1200));
  } else {
    setTimeout(wireUpdater, 1200);
  }
})();

/* ============================================================================
 * 🎨⚡🧩 Velo X v0.16.21: 自由创作台 + 账号算力池大屏 + 本地 Chrome 插件管理
 * ============================================================================ */
(function initV1621WorkbenchPoolAndExtensions() {
  let wbRefImages = [];
    let wbFlowRefImages = [];
    let wbFlowMediaMode = 'video';
    let wbResults = [];
    const wbSelectedPaths = new Set();

    const DEFAULT_FLOW_VIDEO_PRESETS = [
      { id: 'fp_1', name: '🕯️ 教堂烛火微摇', text: 'Slow subtle camera push-in, warm golden candlelight flickering gently, soft floating dust motes, serene sacred atmosphere, pure ambient room tone, no music, no voiceover.' },
      { id: 'fp_2', name: '✨ 圣光缓慢推镜', text: 'Smooth slow dolly-in shot, soft volumetric golden light rays streaming from above, peaceful cinematic glow, subtle breeze motion, pure natural ambient sound.' },
      { id: 'fp_3', name: '❄️ 雪景航拍慢移', text: 'Slow smooth aerial glide forward across peaceful snowy winter village, gently falling snowflakes, warm glowing windows, crisp natural winter wind sound, no music.' },
      { id: 'fp_4', name: '🌊 自然光影微动', text: 'Locked tripod frame with gentle organic motion, rippling water reflections and swaying leaves in golden hour sunlight, ultra-realistic, pure ambient nature audio.' },
      { id: 'fp_5', name: '🎬 电影柔和摇镜', text: 'Slow horizontal pan from left to right, shallow depth of field, warm cinematic lighting, smooth 24fps filmic motion, realistic ambient soundscape only.' },
      { id: 'fp_6', name: '🙏 人物微表情静景', text: 'Gentle natural breathing and subtle eye blink, soft warm rim lighting, ultra-smooth slow zoom in, peaceful reverent mood, quiet ambient audio.' }
    ];

    const getFlowVideoPresets = () => {
      if (!state) return DEFAULT_FLOW_VIDEO_PRESETS.map((x) => ({ ...x }));
      if (!Array.isArray(state.flowVideoPresets) || state.flowVideoPresets.length === 0) {
        state.flowVideoPresets = DEFAULT_FLOW_VIDEO_PRESETS.map((x) => ({ ...x }));
      }
      return state.flowVideoPresets;
    };

    const renderFlowPresetChips = () => {
      const box = document.getElementById('wbFlowPresetChips');
      if (!box) return;
      const list = getFlowVideoPresets();
      box.innerHTML = list.map((p, idx) => `
        <span style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;background:rgba(139,92,246,0.16);border:1px solid rgba(167,139,250,0.38);font-size:11px;color:#e9d5ff;">
          <button type="button" data-fp-apply="${idx}" style="background:none;border:none;color:inherit;cursor:pointer;padding:0;font-size:11px;" title="${escapeHtml(p.text)}">${escapeHtml(p.name)}</button>
          ${idx >= DEFAULT_FLOW_VIDEO_PRESETS.length ? `<button type="button" data-fp-del="${idx}" style="background:none;border:none;color:#fca5a5;cursor:pointer;padding:0 0 0 3px;font-size:11px;">×</button>` : ''}
        </span>`).join('');
      box.querySelectorAll('[data-fp-apply]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const p = list[Number(btn.getAttribute('data-fp-apply'))];
          const ta = document.getElementById('wbFlowPromptInput');
          if (!p || !ta) return;
          const cur = ta.value.trim();
          ta.value = cur ? `${cur}\n${p.text}` : p.text;
          ta.focus();
          if (typeof showToast === 'function') showToast(`🎥 已追加预设「${p.name}」`);
        });
      });
      box.querySelectorAll('[data-fp-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          list.splice(Number(btn.getAttribute('data-fp-del')), 1);
          await persist();
          try { renderFlowPresetChips(); } catch (_) {}
    setTimeout(() => { try { renderFlowPresetChips(); } catch (_) {} }, 1500);
        });
      });
    };
    renderFlowPresetChips();

    document.getElementById('wbFlowSavePresetBtn')?.addEventListener('click', async () => {
      const name = (document.getElementById('wbFlowNewPresetName')?.value || '').trim();
      const text = (document.getElementById('wbFlowPromptInput')?.value || '').trim();
      if (!name || !text) return showToast?.('⚠️ 请先填写预设名称和下方描述词');
      if (!state) return showToast?.('⚠️ 软件仍在初始化，请稍候重试');
      getFlowVideoPresets().push({ id: `fp_${Date.now()}`, name, text });
      if (document.getElementById('wbFlowNewPresetName')) document.getElementById('wbFlowNewPresetName').value = '';
      await persist();
      renderFlowPresetChips();
      showToast?.(`💾 已保存视频描述预设「${name}」`);
    });

    const switchWbSection = (sec) => {
      const isFlow = sec === 'flow';
      document.getElementById('wbSecGpt')?.classList.toggle('hidden', isFlow);
      document.getElementById('wbSecFlow')?.classList.toggle('hidden', !isFlow);
      const bG = document.getElementById('wbTabGptBtn');
      const bF = document.getElementById('wbTabFlowBtn');
      if (bG) bG.className = !isFlow ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';
      if (bF) bF.className = isFlow ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';
    };
    document.getElementById('wbTabGptBtn')?.addEventListener('click', () => switchWbSection('gpt'));
    document.getElementById('wbTabFlowBtn')?.addEventListener('click', () => switchWbSection('flow'));

    const FLOW_VIDEO_MODEL_OPTIONS = [
      { value: 'Omni 1.2 Flash', label: 'Omni 1.2 Flash（推荐 · 3~15秒）' },
      { value: 'Veo 3.1 - Lite', label: 'Veo 3.1 - Lite（固定 8 秒）' }
    ];
    const FLOW_IMAGE_MODEL_OPTIONS = [
      { value: 'Nano Banana 2', label: 'Nano Banana 2（推荐 · 极速高清生图）' },
      { value: 'Nano Banana Pro', label: 'Nano Banana Pro（精修文字与细节）' },
      { value: 'Imagen 4', label: 'Imagen 4（写实摄影旗舰）' }
    ];
    const switchWbFlowMode = (m) => {
      wbFlowMediaMode = m === 'image' ? 'image' : 'video';
      const isVid = wbFlowMediaMode === 'video';
      const bv = document.getElementById('wbFlowModeVideoBtn');
      const bi = document.getElementById('wbFlowModeImageBtn');
      if (bv) bv.className = isVid ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';
      if (bi) bi.className = !isVid ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';

      const mSel = document.getElementById('wbFlowModelSelect');
      if (mSel) {
        const opts = isVid ? FLOW_VIDEO_MODEL_OPTIONS : FLOW_IMAGE_MODEL_OPTIONS;
        mSel.innerHTML = opts.map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');
      }
      if (document.getElementById('wbFlowFootageSelect')) document.getElementById('wbFlowFootageSelect').style.display = isVid ? '' : 'none';
      if (document.getElementById('wbFlowDurationSelect')) document.getElementById('wbFlowDurationSelect').style.display = isVid ? '' : 'none';
      if (document.getElementById('wbFlowVideoPresetBox')) document.getElementById('wbFlowVideoPresetBox').style.display = isVid ? 'flex' : 'none';
      if (document.getElementById('wbFlowPromptLabel')) {
        document.getElementById('wbFlowPromptLabel').textContent = isVid ? '✍️ Flow 视频画面描述（Prompt）' : '✍️ Flow 生图提示词（Prompt）';
      }
    };
    document.getElementById('wbFlowModeVideoBtn')?.addEventListener('click', () => switchWbFlowMode('video'));
    document.getElementById('wbFlowModeImageBtn')?.addEventListener('click', () => switchWbFlowMode('image'));

    document.getElementById('wbRatioSelect')?.addEventListener('change', (e) => {
      document.getElementById('wbGptCustomSizeWrap')?.classList.toggle('hidden', e.target.value !== 'custom');
    });
    document.getElementById('wbFlowRatioSelect')?.addEventListener('change', (e) => {
      document.getElementById('wbFlowCustomSizeWrap')?.classList.toggle('hidden', e.target.value !== 'custom');
    });

    function renderRefZone(arr, zoneId, emptyText) {
      const zone = document.getElementById(zoneId);
      if (!zone) return;
      if (arr.length === 0) {
        zone.innerHTML = `<span class="muted" style="font-size:12px;">${emptyText}</span>`;
        return;
      }
      zone.innerHTML = arr.map((img, idx) => `
        <div style="position:relative;width:62px;height:62px;border-radius:8px;overflow:hidden;border:1px solid rgba(56,189,248,0.45);background:#0f172a;">
          <img src="${img.dataUrl}" style="width:100%;height:100%;object-fit:cover;" />
          <button type="button" data-ref-del="${idx}" style="position:absolute;top:2px;right:2px;width:18px;height:18px;border:none;border-radius:50%;background:rgba(15,23,42,0.85);color:#fca5a5;font-size:11px;cursor:pointer;line-height:1;">×</button>
        </div>`).join('');
      zone.querySelectorAll('[data-ref-del]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          arr.splice(Number(btn.getAttribute('data-ref-del')), 1);
          renderRefZone(arr, zoneId, emptyText);
        });
      });
    }
    async function appendRefFilesTo(arr, files, maxCnt, zoneId, emptyText) {
      for (const f of Array.from(files || [])) {
        if (arr.length >= maxCnt) break;
        if (!f || !/^image\//i.test(f.type || '')) continue;
        const dataUrl = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.onerror = () => res(''); r.readAsDataURL(f); });
        if (dataUrl) arr.push({ name: f.name || `ref_${Date.now()}.png`, mimeType: f.type || 'image/png', dataUrl });
      }
      renderRefZone(arr, zoneId, emptyText);
    }

    document.getElementById('wbPickRefBtn')?.addEventListener('click', () => document.getElementById('wbRefFileInput')?.click());
    document.getElementById('wbClearRefBtn')?.addEventListener('click', () => { wbRefImages = []; renderRefZone(wbRefImages, 'wbRefDropZone', '点击或将多张参考图拖入此处（不选则纯提示词生图）'); });
    document.getElementById('wbRefFileInput')?.addEventListener('change', (e) => { appendRefFilesTo(wbRefImages, e.target.files, 8, 'wbRefDropZone', '点击或将多张参考图拖入此处（不选则纯提示词生图）'); e.target.value = ''; });
    const wbDZ = document.getElementById('wbRefDropZone');
    wbDZ?.addEventListener('click', () => document.getElementById('wbRefFileInput')?.click());
    wbDZ?.addEventListener('dragover', (e) => { e.preventDefault(); wbDZ.style.borderColor = '#38bdf8'; });
    wbDZ?.addEventListener('dragleave', () => { wbDZ.style.borderColor = 'rgba(148,163,184,0.35)'; });
    wbDZ?.addEventListener('drop', (e) => { e.preventDefault(); wbDZ.style.borderColor = 'rgba(148,163,184,0.35)'; appendRefFilesTo(wbRefImages, e.dataTransfer?.files, 8, 'wbRefDropZone', '点击或将多张参考图拖入此处（不选则纯提示词生图）'); });

    document.getElementById('wbFlowPickRefBtn')?.addEventListener('click', () => document.getElementById('wbFlowRefFileInput')?.click());
    document.getElementById('wbFlowClearRefBtn')?.addEventListener('click', () => { wbFlowRefImages = []; renderRefZone(wbFlowRefImages, 'wbFlowRefDropZone', '点击或拖入 1~4 张参考图/首尾帧（不选则纯文生视频/文生图）'); });
    document.getElementById('wbFlowRefFileInput')?.addEventListener('change', (e) => { appendRefFilesTo(wbFlowRefImages, e.target.files, 4, 'wbFlowRefDropZone', '点击或拖入 1~4 张参考图/首尾帧（不选则纯文生视频/文生图）'); e.target.value = ''; });
    const wbFDZ = document.getElementById('wbFlowRefDropZone');
    wbFDZ?.addEventListener('click', () => document.getElementById('wbFlowRefFileInput')?.click());
    wbFDZ?.addEventListener('dragover', (e) => { e.preventDefault(); wbFDZ.style.borderColor = '#a78bfa'; });
    wbFDZ?.addEventListener('dragleave', () => { wbFDZ.style.borderColor = 'rgba(167,139,250,0.38)'; });
    wbFDZ?.addEventListener('drop', (e) => { e.preventDefault(); wbFDZ.style.borderColor = 'rgba(167,139,250,0.38)'; appendRefFilesTo(wbFlowRefImages, e.dataTransfer?.files, 4, 'wbFlowRefDropZone', '点击或拖入 1~4 张参考图/首尾帧（不选则纯文生视频/文生图）'); });

    function updateWbMultiSendUI() {
      const donePaths = wbResults.filter((r) => r.filePath).map((r) => r.filePath);
      const validSel = donePaths.filter((p) => wbSelectedPaths.has(p));
      const sendBtn = document.getElementById('wbSendSelectedToPressBtn');
      const selAll = document.getElementById('wbSelectAllChk');
      if (sendBtn) sendBtn.textContent = `🎬 送压制 (${validSel.length})`;
      if (selAll) selAll.checked = donePaths.length > 0 && validSel.length === donePaths.length;
    }

    function openWbLightbox(item) {
      if (!item || !item.filePath) return;
      const modal = document.getElementById('wbLightboxModal');
      const img = document.getElementById('wbLbImg');
      const vid = document.getElementById('wbLbVid');
      const title = document.getElementById('wbLbTitle');
      const pr = document.getElementById('wbLbPrompt');
      if (!modal) return;
      const src = 'file://' + encodeURI(String(item.filePath).replace(/\\/g, '/').replace(/^([a-zA-Z]:)/, '/$1'));
      const isVid = /\.(mp4|mov|webm|mkv|m4v)$/i.test(item.filePath);
      if (title) title.textContent = `[${item.engine}] ${item.filename}`;
      if (pr) pr.textContent = item.prompt || '';
      if (isVid) {
        img?.classList.add('hidden');
        if (vid) { vid.classList.remove('hidden'); vid.src = src; vid.play().catch(() => {}); }
      } else {
        if (vid) { vid.pause(); vid.src = ''; vid.classList.add('hidden'); }
        if (img) { img.classList.remove('hidden'); img.src = src; }
      }
      modal.classList.remove('hidden');
    }
    document.getElementById('wbLbCloseBtn')?.addEventListener('click', () => {
      const vid = document.getElementById('wbLbVid');
      if (vid) { vid.pause(); vid.src = ''; }
      document.getElementById('wbLightboxModal')?.classList.add('hidden');
    });

    function renderWbResults() {
      const listEl = document.getElementById('wbResultList');
      const statBadge = document.getElementById('wbLiveJobStatBadge');
      const runningCnt = wbResults.filter((x) => x.status === 'queued' || x.status === 'running').length;
      const doneCnt = wbResults.filter((x) => x.status === 'done' || Boolean(x.filePath)).length;
      if (statBadge) statBadge.textContent = `进行中 ${runningCnt} · 已完成 ${doneCnt}`;
      if (!listEl) return;
      if (wbResults.length === 0) {
        listEl.innerHTML = '<div class="muted" style="font-size:12px;padding:18px 0;text-align:center;grid-column:1/-1;">暂无生成任务或成片记录，在上方提交后将在此实时显示进度、缩略图预览与操作</div>';
        updateWbMultiSendUI();
        return;
      }
      const stBadgeHtml = (st) => {
        if (st === 'queued') return '<span class="badge" style="font-size:10px;color:#fbbf24;background:rgba(251,191,36,0.14);">⏳ 排队中</span>';
        if (st === 'running') return '<span class="badge" style="font-size:10px;color:#38bdf8;background:rgba(56,189,248,0.16);">🔵 生成中...</span>';
        if (st === 'failed') return '<span class="badge" style="font-size:10px;color:#fca5a5;background:rgba(248,113,113,0.14);">🔴 失败</span>';
        return '<span class="badge" style="font-size:10px;color:#4ade80;background:rgba(74,222,128,0.14);">🟢 已完成</span>';
      };

      listEl.innerHTML = wbResults.map((item, idx) => {
        const hasFile = Boolean(item.filePath);
        const isVid = hasFile && /\.(mp4|mov|webm|mkv|m4v)$/i.test(item.filePath);
        const fSrc = hasFile ? ('file://' + encodeURI(String(item.filePath).replace(/\\/g, '/').replace(/^([a-zA-Z]:)/, '/$1'))) : '';
        const thumbHtml = hasFile
          ? (isVid
              ? `<video data-wb-thumb="${idx}" src="${fSrc}#t=0.1" muted loop playsinline style="width:68px;height:68px;object-fit:cover;border-radius:7px;background:#020617;cursor:pointer;flex-shrink:0;"></video>`
              : `<img data-wb-thumb="${idx}" src="${fSrc}" style="width:68px;height:68px;object-fit:cover;border-radius:7px;background:#020617;cursor:pointer;flex-shrink:0;" />`)
          : `<div style="width:68px;height:68px;border-radius:7px;background:rgba(15,23,42,0.85);border:1px dashed rgba(148,163,184,0.28);display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0;">${item.status === 'failed' ? '❌' : '⏳'}</div>`;
        return `
        <div style="min-width:0;max-width:100%;overflow:hidden;padding:9px;border-radius:9px;background:rgba(30,41,59,0.65);border:1px solid ${hasFile && wbSelectedPaths.has(item.filePath) ? 'rgba(74,222,128,0.6)' : 'rgba(148,163,184,0.2)'};font-size:12px;display:flex;flex-direction:column;gap:7px;">
          <div style="display:flex;gap:9px;min-width:0;align-items:flex-start;">
            ${thumbHtml}
            <div style="min-width:0;flex:1;display:flex;flex-direction:column;gap:4px;overflow:hidden;">
              <div style="display:flex;align-items:center;gap:5px;min-width:0;">
                ${hasFile ? `<input type="checkbox" data-wb-sel="${idx}" ${wbSelectedPaths.has(item.filePath) ? 'checked' : ''} style="flex-shrink:0;" />` : ''}
                <span style="min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;">[${escapeHtml(item.engine)}] ${escapeHtml(item.filename)}</span>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                ${stBadgeHtml(item.status || (hasFile ? 'done' : 'queued'))}
                <span class="muted" style="font-size:10.5px;">${escapeHtml(item.time || '')}</span>
              </div>
              <div class="muted" style="font-size:11px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;">${escapeHtml(item.error || item.prompt || '')}</div>
            </div>
          </div>
          ${hasFile ? `
          <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;border-top:1px solid rgba(148,163,184,0.12);padding-top:6px;">
            <button type="button" class="btn-ghost xs-btn" data-wb-open="${idx}">👁 打开</button>
            <button type="button" class="btn-ghost xs-btn" data-wb-reveal="${idx}">📂 定位</button>
            <button type="button" class="btn-ghost xs-btn" data-wb-copyurl="${idx}" style="color:#7dd3fc;">🔗 复制链接</button>
            <button type="button" class="btn-secondary xs-btn" data-wb-topress="${idx}" style="color:#86efac;border-color:rgba(74,222,128,0.35);">🎬 送压制</button>
          </div>` : ''}
        </div>`;
      }).join('');

      listEl.querySelectorAll('[data-wb-sel]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const it = wbResults[Number(chk.getAttribute('data-wb-sel'))];
          if (!it?.filePath) return;
          if (chk.checked) wbSelectedPaths.add(it.filePath);
          else wbSelectedPaths.delete(it.filePath);
          renderWbResults();
        });
      });
      listEl.querySelectorAll('[data-wb-thumb]').forEach((el) => {
        const it = wbResults[Number(el.getAttribute('data-wb-thumb'))];
        if (!it?.filePath) return;
        const isVid = /\.(mp4|mov|webm|mkv|m4v)$/i.test(it.filePath);
        const src = 'file://' + encodeURI(String(it.filePath).replace(/\\/g, '/').replace(/^([a-zA-Z]:)/, '/$1'));
        el.addEventListener('click', () => openWbLightbox(it));
        el.addEventListener('mouseenter', () => {
          if (typeof window.__veloxShowHoverPreview === 'function') window.__veloxShowHoverPreview(el, src, !isVid, it.filename);
          if (isVid && el.tagName === 'VIDEO') el.play().catch(() => {});
        });
        el.addEventListener('mouseleave', () => {
          if (typeof window.__veloxHideHoverPreview === 'function') window.__veloxHideHoverPreview();
          if (isVid && el.tagName === 'VIDEO') { el.pause(); el.currentTime = 0; }
        });
      });
      listEl.querySelectorAll('[data-wb-open]').forEach((btn) => btn.addEventListener('click', () => openWbLightbox(wbResults[Number(btn.getAttribute('data-wb-open'))])));
      listEl.querySelectorAll('[data-wb-reveal]').forEach((btn) => btn.addEventListener('click', () => {
        const it = wbResults[Number(btn.getAttribute('data-wb-reveal'))];
        if (it?.filePath) window.deskAPI?.shellShowItemInFolder?.(it.filePath);
      }));
      listEl.querySelectorAll('[data-wb-copyurl]').forEach((btn) => btn.addEventListener('click', () => {
        const it = wbResults[Number(btn.getAttribute('data-wb-copyurl'))];
        const link = it?.driveLink || state?.chatgptBridge?.driveFolderLink || it?.filePath || '';
        if (!link) return showToast?.('⚠️ 暂无可复制链接');
        navigator.clipboard?.writeText?.(link).catch(() => {});
        showToast?.(`🔗 已复制：${link.slice(0, 60)}`);
      }));
      listEl.querySelectorAll('[data-wb-topress]').forEach((btn) => btn.addEventListener('click', () => {
        const it = wbResults[Number(btn.getAttribute('data-wb-topress'))];
        if (it?.filePath && typeof window.addMediaToSmartPressWorkbench === 'function') {
          window.addMediaToSmartPressWorkbench({ filePath: it.filePath, title: (it.filename || '').replace(/\.[^.]+$/, '') });
        }
      }));
      updateWbMultiSendUI();
    }

    document.getElementById('wbSelectAllChk')?.addEventListener('change', (e) => {
      const donePaths = wbResults.filter((r) => r.filePath).map((r) => r.filePath);
      if (e.target.checked) donePaths.forEach((p) => wbSelectedPaths.add(p));
      else wbSelectedPaths.clear();
      renderWbResults();
    });
    document.getElementById('wbSendSelectedToPressBtn')?.addEventListener('click', () => {
      const items = wbResults.filter((r) => r.filePath && wbSelectedPaths.has(r.filePath)).map((it) => ({ filePath: it.filePath, title: (it.filename || '').replace(/\.[^.]+$/, '') }));
      if (items.length === 0) return showToast?.('⚠️ 请先勾选要送压制的成片');
      if (typeof window.addBatchMediaToSmartPressWorkbench === 'function') window.addBatchMediaToSmartPressWorkbench(items, { asClipPool: false });
    });
    document.getElementById('wbSendSelectedAsPoolBtn')?.addEventListener('click', () => {
      const items = wbResults.filter((r) => r.filePath && wbSelectedPaths.has(r.filePath)).map((it) => ({ filePath: it.filePath, title: (it.filename || '').replace(/\.[^.]+$/, '') }));
      if (items.length < 2) return showToast?.('⚠️ 请至少勾选 2 个成片才能合并轮播');
      if (typeof window.addBatchMediaToSmartPressWorkbench === 'function') window.addBatchMediaToSmartPressWorkbench(items, { asClipPool: true });
    });
    window.getVeloWorkbenchResultsList = () => wbResults.slice(0, 30);
    document.getElementById('wbClearHistoryBtn')?.addEventListener('click', () => { wbResults = []; wbSelectedPaths.clear(); renderWbResults(); });

    window.onVeloWorkbenchResult = (item) => {
      if (!item) return;
      const hit = wbResults.find((x) => (x.status === 'queued' || x.status === 'running') && x.filename === item.filename);
      if (hit) {
        hit.status = item.error ? 'failed' : 'done';
        hit.filePath = item.filePath || hit.filePath || '';
        hit.driveLink = item.driveLink || state?.chatgptBridge?.driveFolderLink || '';
        hit.error = item.error || '';
        hit.time = item.time || new Date().toLocaleTimeString('zh-CN', { hour12: false });
      } else {
        wbResults.unshift({ status: item.error ? 'failed' : 'done', driveLink: item.driveLink || state?.chatgptBridge?.driveFolderLink || '', ...item });
      }
      if (wbResults.length > 60) wbResults.pop();
      renderWbResults();
    };

    window.refreshVeloWorkbenchHint = () => {
      const h = document.getElementById('wbQueueHint');
      if (!h) return;
      const runCnt = (typeof activeDrawWorkers === 'number' ? activeDrawWorkers : 0) + (typeof flowPoolBusyIds !== 'undefined' ? flowPoolBusyIds.size : 0);
      const qCnt = Array.isArray(globalDrawQueue) ? globalDrawQueue.length : 0;
      h.textContent = `算力池运行 ${runCnt} 项 · 排队 ${qCnt} 项 · 实时状态与成片见下方`;
    };

    document.getElementById('wbSubmitBtn')?.addEventListener('click', async () => {
      const promptRaw = (document.getElementById('wbPromptInput')?.value || '').trim();
      if (!promptRaw) return showToast?.('⚠️ 请先输入 ChatGPT 提示词');
      let ratio = document.getElementById('wbRatioSelect')?.value || '';
      if (ratio === 'custom') ratio = (document.getElementById('wbGptCustomSizeInput')?.value || '').trim();
      const fnPrefix = (document.getElementById('wbFilenameInput')?.value || '').trim().replace(/[\\/:*?"<>|]/g, '_');
      const count = Math.max(1, Math.min(8, Number(document.getElementById('wbBatchCountInput')?.value) || 1));
      const finalPrompt = ratio && !promptRaw.includes(ratio) ? `${ratio}比例，${promptRaw}` : promptRaw;
      const studioAcc = { id: 'studio-workbench', name: '自由创作台', groupId: 'studio', isStudioWorkbench: true };
      const refsCopy = wbRefImages.map((r) => ({ name: r.name, mimeType: r.mimeType, dataUrl: r.dataUrl }));
      const ts = Date.now();

      for (let i = 0; i < count; i += 1) {
        const suffix = count > 1 ? `_${i + 1}` : '';
        const fn = fnPrefix ? `${fnPrefix}${suffix}.png` : `gpt_${ts}${suffix}.png`;
        wbResults.unshift({ id: `wb_${ts}_${i}`, engine: 'ChatGPT', mediaType: 'image', status: 'running', filename: fn, filePath: '', prompt: finalPrompt, time: new Date().toLocaleTimeString('zh-CN', { hour12: false }) });
        enqueueGlobalDrawTask(studioAcc, finalPrompt, fn, refsCopy);
      }
      renderWbResults();
      window.refreshVeloWorkbenchHint?.();
      showToast?.(`🚀 已提交 ${count} 项任务到 ChatGPT 算力池，下方可实时查看状态与成片`, 3500);
    });

    document.getElementById('wbFlowSubmitBtn')?.addEventListener('click', async () => {
      const promptRaw = (document.getElementById('wbFlowPromptInput')?.value || '').trim();
      if (!promptRaw) return showToast?.('⚠️ 请先输入 Flow 视频/图片描述词');
      let ratio = document.getElementById('wbFlowRatioSelect')?.value || '';
      if (ratio === 'custom') ratio = (document.getElementById('wbFlowCustomSizeInput')?.value || '').trim();
      const model = document.getElementById('wbFlowModelSelect')?.value || 'Omni 1.2 Flash';
      const footage = document.getElementById('wbFlowFootageSelect')?.value || '帧';
      const dur = document.getElementById('wbFlowDurationSelect')?.value || '8秒';
      const fnPrefix = (document.getElementById('wbFlowFilenameInput')?.value || '').trim().replace(/[\\/:*?"<>|]/g, '_');
      const count = Math.max(1, Math.min(8, Number(document.getElementById('wbFlowBatchCountInput')?.value) || 1));
      const finalPrompt = ratio && !promptRaw.includes(ratio) ? `${ratio}比例，${promptRaw}` : promptRaw;
      const studioAcc = { id: 'studio-workbench', name: '自由创作台', groupId: 'studio', isStudioWorkbench: true };
      const refsCopy = wbFlowRefImages.map((r) => ({ name: r.name, mimeType: r.mimeType, dataUrl: r.dataUrl }));
      const ext = wbFlowMediaMode === 'video' ? '.mp4' : '.png';
      const ts = Date.now();

      for (let i = 0; i < count; i += 1) {
        const suffix = count > 1 ? `_${i + 1}` : '';
        const fn = fnPrefix ? `${fnPrefix}${suffix}${ext}` : `flow_${wbFlowMediaMode}_${ts}${suffix}${ext}`;
        wbResults.unshift({
          id: `wbf_${ts}_${i}`,
          engine: wbFlowMediaMode === 'video' ? `Flow视频·${model}` : `Flow生图·${model}`,
          mediaType: wbFlowMediaMode,
          status: 'running',
          filename: fn,
          filePath: '',
          prompt: wbFlowMediaMode === 'video' ? `[${footage}·${dur}] ${finalPrompt}` : finalPrompt,
          time: new Date().toLocaleTimeString('zh-CN', { hour12: false })
        });
        const jobAcc = { ...studioAcc, id: `studio-workbench-flow-${ts}-${i}` };
        executeFlowBridge(jobAcc, wbFlowMediaMode, finalPrompt, fn, new Set(), refsCopy, { ratio, model, footage, duration: dur });
      }
      renderWbResults();
      window.refreshVeloWorkbenchHint?.();
      showToast?.(`🌊 已提交 ${count} 项 ${wbFlowMediaMode === 'video' ? '视频' : '图片'} 任务到 Flow 算力池，下方可实时查看状态`, 3500);
    });
    renderWbResults();

    // ===== ⚡ 账号算力池大屏渲染 =====
  // ===== 🔐 v0.16.52 账号算力池 + 本地加密密码库 + KeePass + 双号池自动登录引擎 =====
  let cpVaultState = { mode: 'auto', locked: false, count: 0, metaMap: {} };
  let cpBucketFilter = 'all';
  let cpSearchText = '';
  let cpAutoLoginRunning = false;
  let cpAutoLoginAbort = false;
  let cpAutoLoginSlotId = '';
  let cpClipboardClearTimer = null;

  let cpPendingDeleteConfirmId = '';
  let cpPendingDeleteConfirmTimer = null;

  function updateCpSlotNoteInPlace(slotId, slotName, stepText) {
    if (!cpAutoLoginRunning && cpAutoLoginSlotId !== slotId) return;
    const prog = document.getElementById('cpAutoLoginProgress');
    if (prog && stepText) {
      prog.classList.remove('hidden');
      prog.textContent = `🔇 [${slotName || ''}] ${stepText}`;
    }
    const noteEl = document.querySelector(`[data-cp-note="${slotId}"]`);
    if (noteEl && stepText) {
      noteEl.textContent = `· ${stepText}`;
    }
  }

  async function forceStopAllAutoLogin() {
    cpAutoLoginAbort = true;
    try { await window.deskAPI?.vaultStopRealChromeLogin?.(); } catch (_) {}
    cpAutoLoginRunning = false;
    cpAutoLoginSlotId = '';
    document.getElementById('cpStopAutoLoginBtn')?.classList.add('hidden');
    const prog = document.getElementById('cpAutoLoginProgress');
    if (prog) prog.classList.add('hidden');
    renderComputePoolView();
  }

  async function refreshVaultStateUI() {
    if (!window.deskAPI?.vaultGetState) return cpVaultState;
    try {
      const res = await window.deskAPI.vaultGetState();
      if (res && res.ok) cpVaultState = res;
    } catch (_) {}
    const secBtn = document.getElementById('cpVaultSecBtn');
    if (secBtn) {
      if (cpVaultState.locked) {
        secBtn.textContent = '🔒 密码库已锁定（点此解锁）';
        secBtn.style.color = '#fca5a5';
        secBtn.style.borderColor = 'rgba(248,113,113,0.5)';
      } else if (cpVaultState.mode === 'password') {
        secBtn.textContent = `🔐 主密码库已解锁 (${cpVaultState.count || 0})`;
        secBtn.style.color = '#86efac';
        secBtn.style.borderColor = 'rgba(74,222,128,0.42)';
      } else {
        secBtn.textContent = `🔐 本地加密库 (${cpVaultState.count || 0})`;
        secBtn.style.color = '#fde68a';
        secBtn.style.borderColor = 'rgba(251,191,36,0.32)';
      }
    }
    return cpVaultState;
  }

  function cpShortReason(p) {
    const n = String(p?.loginNote || p?.lastError || '').trim();
    if (!n) return '';
    if (/安全码|扫码|手机|电话/.test(n)) return '要手机/安全码';
    if (/人机|cloudflare|recaptcha|验证您是真人/i.test(n)) return '人机验证';
    if (/密码|password/i.test(n)) return '密码错误';
    if (/2fa|totp|验证码|authenticator/i.test(n)) return '2FA验证失败';
    if (/出片超时|等待.*超时|生成超时/.test(n)) return '出片超时';
    if (/超时|timeout/i.test(n)) return '登录超时';
    if (/无权|权限|noaccess|403/i.test(n)) return '无权访问';
    if (/失效|过期|401/i.test(n)) return '会话失效';
    if (/未登录/.test(n)) return '未登录';
    if (/不存在/.test(n)) return '账号不存在';
    return n.slice(0, 14);
  }

  function formatPoolCountdown(targetMs, nowMs = Date.now()) {
    const diff = Number(targetMs || 0) - nowMs;
    if (!Number.isFinite(diff) || diff <= 0) return '';
    const totalMins = Math.max(1, Math.ceil(diff / 60000));
    const days = Math.floor(totalMins / 1440);
    const hrs = Math.floor((totalMins % 1440) / 60);
    const mins = totalMins % 60;
    if (days >= 1) return `${days}天${hrs > 0 ? `${hrs}时` : ''}`;
    if (hrs >= 1) return `${hrs}时${mins > 0 ? `${mins}分` : ''}`;
    return `${mins}分`;
  }

  function getPoolSlotBucket(p, busySet, now) {
    if (busySet.has(p.id) || cpAutoLoginSlotId === p.id) return 'busy';
    if (p.status === 'banned' || p.elevenBlocked) return 'auth';
    if (p.disabled) return 'disabled';
    if (p.status === 'auth_needed' || p.status === 'login_failed') return 'auth';
    const elResetMs = Number(p.elevenNextResetUnix || 0) * 1000;
    if (Number.isFinite(Number(p.elevenRemainingChars)) && Number(p.elevenRemainingChars) <= 0 && elResetMs > now) return 'cooldown';
    if (p.flowCredits !== undefined && p.flowCredits !== null && Number.isFinite(Number(p.flowCredits)) && Number(p.flowCredits) < 10) return 'cooldown';
    if (p.cooldownUntil && p.cooldownUntil > now) return 'cooldown';
    return 'available';
  }

  // 36 组不同欧美姓名 + 成年出生日期（23～44 岁）自动轮流池，用于未注册过 ChatGPT 的 Google 新号首次登录自动完成注册
  const VELOX_SIGNUP_PROFILES = [
    { name: 'Liam Brooks', year: '1994', month: '03', day: '14' },
    { name: 'Hannah Carter', year: '1996', month: '07', day: '22' },
    { name: 'Noah Bennett', year: '1991', month: '11', day: '08' },
    { name: 'Chloe Mitchell', year: '1998', month: '02', day: '19' },
    { name: 'Ethan Parker', year: '1989', month: '09', day: '05' },
    { name: 'Grace Reynolds', year: '1995', month: '05', day: '27' },
    { name: 'Lucas Foster', year: '1992', month: '12', day: '11' },
    { name: 'Maya Collins', year: '1999', month: '04', day: '16' },
    { name: 'Owen Sanders', year: '1988', month: '08', day: '03' },
    { name: 'Ella Hughes', year: '1997', month: '01', day: '24' },
    { name: 'Caleb Price', year: '1993', month: '06', day: '09' },
    { name: 'Nora Stewart', year: '1990', month: '10', day: '18' },
    { name: 'Jack Morgan', year: '1987', month: '03', day: '26' },
    { name: 'Claire Morris', year: '1996', month: '11', day: '12' },
    { name: 'Henry Rogers', year: '1991', month: '07', day: '04' },
    { name: 'Zoe Cooper', year: '2000', month: '05', day: '21' },
    { name: 'Mason Reed', year: '1986', month: '09', day: '15' },
    { name: 'Lily Bailey', year: '1995', month: '02', day: '07' },
    { name: 'Daniel Rivera', year: '1992', month: '08', day: '25' },
    { name: 'Aria Cox', year: '1998', month: '12', day: '06' },
    { name: 'Leo Howard', year: '1994', month: '04', day: '13' },
    { name: 'Scarlett Ward', year: '1997', month: '10', day: '28' },
    { name: 'Julian Torres', year: '1989', month: '06', day: '17' },
    { name: 'Hazel Peterson', year: '1993', month: '01', day: '10' },
    { name: 'Nathan Gray', year: '1990', month: '07', day: '23' },
    { name: 'Violet Ramirez', year: '1999', month: '11', day: '15' },
    { name: 'Samuel James', year: '1985', month: '05', day: '19' },
    { name: 'Audrey Watson', year: '1996', month: '03', day: '02' },
    { name: 'Gabriel Brooks', year: '1991', month: '09', day: '20' },
    { name: 'Stella Kelly', year: '1998', month: '08', day: '14' },
    { name: 'Isaac Wood', year: '1988', month: '12', day: '22' },
    { name: 'Lucy Barnes', year: '1995', month: '06', day: '08' },
    { name: 'Dylan Ross', year: '1993', month: '02', day: '18' },
    { name: 'Eleanor Jenkins', year: '1992', month: '10', day: '05' },
    { name: 'Aiden Coleman', year: '1997', month: '04', day: '26' },
    { name: 'Ruby Henderson', year: '1994', month: '01', day: '12' }
  ];

  function pickSignupProfileForSlot(seedStr) {
    const s = String(seedStr || 'default');
    let h = 0;
    for (let i = 0; i < s.length; i += 1) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return VELOX_SIGNUP_PROFILES[Math.abs(h) % VELOX_SIGNUP_PROFILES.length];
  }

  // 统一后台防卡死登录引擎（完整移植火狐 flow-login.js 机制：禁用过渡动画 + 松散DOM定位 + URL冷却防卡死 + 空框自动重填）
  function veloxAutoLoginPageStep(opts) {
  try {
    const {
      platform,
      email,
      password,
      totpCode,
      totpSecret,
      useGoogleOAuth,
      signupProfile,
      skipAct,
      pwdCooldownShort,
      pwdSubmitted,
      totpSubmitted,
      scTried,
      iapTried,
      sameUrlCount = 0
    } = opts;

    const host = String(location.hostname || '').toLowerCase();
    const href = String(location.href || '');
    const url = href.split('?')[0];
    const bodyText = (document.body && document.body.innerText) || '';
    const bodyLower = bodyText.toLowerCase();

    // 1. Kill CSS slide/fade transitions on Google / Flow pages so hidden background tabs never freeze at opacity 0
    if ((host === 'accounts.google.com' || host === 'flow.google.com' || host === 'labs.google') && document.documentElement) {
      try {
        if (!document.getElementById('__vx_no_anim__')) {
          const st = document.createElement('style');
          st.id = '__vx_no_anim__';
          st.textContent = '*,*::before,*::after{transition-duration:0.01ms!important;transition-delay:0ms!important;animation-duration:0.01ms!important;animation-delay:0ms!important}';
          (document.head || document.documentElement).appendChild(st);
        }
      } catch (_) {}
    }

    const isVisible = (el) => {
      if (!el || el.disabled) return false;
      try {
        for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) {
          const st = getComputedStyle(cur);
          if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
        }
        const r = el.getBoundingClientRect();
        return r.width > 2 && r.height > 2;
      } catch (_) {
        return false;
      }
    };

    const isPresent = (el) => {
      if (!el || el.disabled) return false;
      if (el.getAttribute && (el.getAttribute('type') === 'hidden' || el.getAttribute('aria-hidden') === 'true')) return false;
      try {
        for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) {
          const st = getComputedStyle(cur);
          if (st.display === 'none' || st.visibility === 'hidden') return false;
          if (cur.getAttribute && cur.getAttribute('aria-hidden') === 'true') return false;
        }
      } catch (_) {}
      return true;
    };

    const findVisible = (sel) => {
      for (const el of document.querySelectorAll(sel)) {
        if (isVisible(el)) return el;
      }
      return null;
    };

    const findLoose = (sel) => {
      const v = findVisible(sel);
      if (v) return v;
      for (const el of document.querySelectorAll(sel)) {
        if (isPresent(el)) return el;
      }
      return null;
    };

    const findPriorityLoose = (selectors) => {
      for (const sel of selectors) {
        const v = findVisible(sel);
        if (v) return v;
      }
      for (const sel of selectors) {
        for (const el of document.querySelectorAll(sel)) {
          if (isPresent(el)) return el;
        }
      }
      return null;
    };

    const clickEl = (el) => {
      if (!el) return false;
      try { el.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (_) {}
      const btn = el.closest('button, a, div[role="button"], div[role="link"], [data-identifier], [data-challengetype]') || el;
      try { btn.focus(); } catch (_) {}
      for (const evt of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
        try { btn.dispatchEvent(new MouseEvent(evt, { bubbles: true, cancelable: true, view: window })); } catch (_) {}
      }
      btn.click();
      return true;
    };

    const fillInput = (el, val) => {
      if (!el || el.disabled || el.readOnly) return false;
      try { el.focus(); } catch (_) {}
      const setNative = (v) => {
        try {
          const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const desc = Object.getOwnPropertyDescriptor(proto, 'value');
          if (desc && desc.set) desc.set.call(el, v);
          else el.value = v;
        } catch (_) {
          el.value = v;
        }
      };
      setNative('');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      setNative(val);
      try {
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: String(val), inputType: 'insertText' }));
        el.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', bubbles: true }));
      } catch (_) {
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (el.value !== val) {
        setNative(val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return el.value === val;
    };

    const typeIntoSpinbutton = (el, digits) => {
      try {
        el.focus();
        const str = String(digits || '');
        for (let i = 0; i < str.length; i += 1) {
          const ch = str[i];
          el.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true, cancelable: true }));
          el.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, data: ch, inputType: 'insertText' }));
          try { document.execCommand('insertText', false, ch); } catch (_) {}
          el.dispatchEvent(new KeyboardEvent('keyup', { key: ch, bubbles: true, cancelable: true }));
        }
      } catch (_) {}
    };

    const clickByTextLoose = (words, tags = 'button, a, div[role="button"], div[role="link"], span[role="button"], li') => {
      const lows = words.map((w) => w.toLowerCase());
      let fallback = null;
      for (const el of document.querySelectorAll(tags)) {
        const t = (el.textContent || '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (!t || t.length > 64) continue;
        if (!lows.some((w) => t === w || t.includes(w))) continue;
        if (isVisible(el)) return clickEl(el);
        if (!fallback && isPresent(el)) fallback = el;
      }
      return fallback ? clickEl(fallback) : false;
    };

    const pressEnter = (el) => {
      if (!el) return;
      for (const tp of ['keydown', 'keypress', 'keyup']) {
        try {
          el.dispatchEvent(new KeyboardEvent(tp, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
        } catch (_) {}
      }
    };

    // 0) 公共风控检测
    if (
      bodyLower.includes('此浏览器或应用可能不安全') ||
      bodyLower.includes('此瀏覽器或應用程式可能不安全') ||
      bodyLower.includes('this browser or app may not be secure')
    ) {
      return { state: 'unsafe_browser', url: href, reason: 'Google 提示此浏览器可能不安全' };
    }

    if (
      bodyLower.includes('verify you are human') ||
      bodyLower.includes('验证您是真人') ||
      (bodyLower.includes('cloudflare') && bodyLower.includes('checking'))
    ) {
      return { state: 'waiting', url: href, step: '等待通过人机验证（若持续卡住可点「🌍 可视Chrome」手动点一下）' };
    }

    // 1) ChatGPT 新号首次注册完善资料页（姓名 + 成年出生日期）
    const isAboutYou =
      href.includes('about-you') ||
      bodyLower.includes('tell us about you') ||
      bodyLower.includes('告诉我们关于您的信息') ||
      bodyLower.includes("let's confirm your age") ||
      bodyLower.includes('确认您的年龄') ||
      (bodyLower.includes('birthday') && (host.includes('openai.com') || host.includes('chatgpt.com')));

    if (platform === 'chatgpt' && isAboutYou) {
      if (skipAct) return { state: 'waiting', url: href, step: '等待新号注册提交完成…' };
      const prof = signupProfile || { name: 'Liam Brooks', year: '1994', month: '03', day: '14' };
      const nameEl = findPriorityLoose([
        'input[name="name"]', 'input[name="full_name"]', 'input[autocomplete="name"]',
        'input[placeholder*="full name" i]', 'input[placeholder*="name" i]', 'input[placeholder*="姓名"]'
      ]);
      if (nameEl && !String(nameEl.value || '').trim()) fillInput(nameEl, prof.name);

      const spins = Array.from(document.querySelectorAll('[role="spinbutton"]')).filter((el) => isPresent(el));
      if (spins.length >= 3) {
        const findSpin = (re) => spins.find((el) => re.test(`${el.getAttribute('aria-label') || ''} ${el.getAttribute('data-type') || ''}`.toLowerCase()));
        const mS = findSpin(/month|月/);
        const dS = findSpin(/day|日/);
        const yS = findSpin(/year|年/);
        if (mS && dS && yS) {
          typeIntoSpinbutton(mS, prof.month);
          typeIntoSpinbutton(dS, prof.day);
          typeIntoSpinbutton(yS, prof.year);
        }
      }

      const bdayEl = findPriorityLoose([
        'input[name="birthday"]', 'input[name="birthdate"]', 'input[autocomplete="bday"]',
        'input[type="date"]', 'input[placeholder*="yyyy" i]', 'input[placeholder*="mm/dd" i]'
      ]);
      if (bdayEl && !String(bdayEl.value || '').trim()) {
        const val = String(bdayEl.type || '').toLowerCase() === 'date'
          ? `${prof.year}-${prof.month}-${prof.day}`
          : `${prof.month}/${prof.day}/${prof.year}`;
        fillInput(bdayEl, val);
      }

      const mInp = findLoose('input[name*="month" i], input[placeholder*="mm" i]');
      const dInp = findLoose('input[name*="day" i], input[placeholder*="dd" i]');
      const yInp = findLoose('input[name*="year" i], input[placeholder*="yyyy" i]');
      if (mInp && dInp && yInp) {
        if (!mInp.value) fillInput(mInp, prof.month);
        if (!dInp.value) fillInput(dInp, prof.day);
        if (!yInp.value) fillInput(yInp, prof.year);
      }

      document.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
        if (isPresent(chk) && !chk.checked) try { clickEl(chk); } catch (_) {}
      });

      clickByTextLoose(['agree', 'continue', 'finish', "let's go", '同意', '继续', '完成', '开始使用'], 'button[type="submit"], button');
      return {
        state: 'acted',
        url: href,
        signupFilled: true,
        step: `自动注册新号：填入「${prof.name} / ${prof.year}-${prof.month}-${prof.day}」并提交`
      };
    }

    // 2) ChatGPT 主站判定与登录入口点击
    if (platform === 'chatgpt' && (host === 'chatgpt.com' || host.endsWith('.chatgpt.com')) && !href.includes('/auth/')) {
      clickByTextLoose(["okay, let's go", 'start chatting', '开始使用', '知道了', '跳过', 'maybe later', 'skip'], 'button');

      const loginBtn = findPriorityLoose([
        'button[data-testid="login-button"]',
        'button[data-testid="signup-button"]',
        'a[href*="/auth/login"]'
      ]);
      const hasHeaderLogin = Array.from(document.querySelectorAll('header button, nav button, header a')).some((b) => {
        if (!isVisible(b)) return false;
        const t = (b.textContent || '').trim().toLowerCase();
        return t === 'log in' || t === '登录' || t === 'sign up' || t === 'sign up for free' || t === '免费注册';
      });
      const hasProfile = Boolean(
        document.querySelector('button[data-testid="profile-button"], [data-testid="accounts-profile-button"], button[aria-label*="Open profile" i], button[aria-label*="个人资料"]')
      );
      const hasComposer = Boolean(document.querySelector('#prompt-textarea, textarea[data-id="root"], div[contenteditable="true"][id*="prompt"]'));

      if (hasProfile || (hasComposer && !loginBtn && !hasHeaderLogin)) {
        return { state: 'done', url: href, step: 'ChatGPT 已登录就绪' };
      }
      if (skipAct) return { state: 'waiting', url: href, step: '等待 ChatGPT 跳转登录页…' };

      if (useGoogleOAuth && clickByTextLoose(['continue with google', '使用 google 继续', '继续使用 google', '通过 google 继续'])) {
        return { state: 'acted', url: href, step: '点击「使用 Google 继续」' };
      }
      if (loginBtn && clickEl(loginBtn)) {
        return { state: 'acted', url: href, step: '点击 ChatGPT 登录按钮' };
      }
      if (clickByTextLoose(['log in', '登录', 'sign in', 'sign up for free', '免费注册'])) {
        return { state: 'acted', url: href, step: '进入 ChatGPT 登录页' };
      }
      return { state: 'waiting', url: href, step: '等待 ChatGPT 首页加载…' };
    }

    // 3) Google Flow / labs.google 判定与新手引导处理
    if (platform === 'flow' && (host === 'labs.google' || host === 'flow.google.com' || host.endsWith('.labs.google'))) {
      if (/\/project\//.test(url)) return { state: 'done', url: href, step: '已进入 Flow 项目页' };

      const hasOnb = /(体验并参与塑造|體驗及打造|塑造\s*AI\s*创意工具|隐私权政策|隱私權政策|shape\s+(the\s+)?AI\s+creative\s+tools|Review\s+Privacy\s+Policy)/i.test(bodyText);
      if (hasOnb) {
        if (skipAct) return { state: 'waiting', url: href, step: '等待 Flow 引导弹窗提交…' };
        document.querySelectorAll('input[type="checkbox"]').forEach((c) => { if (isPresent(c) && !c.checked) clickEl(c); });
        clickByTextLoose(['i agree', 'agree', 'accept', 'continue', 'get started', '我同意', '同意', '继续', '开始使用'], 'button');
        return { state: 'acted', url: href, step: '自动同意 Flow 隐私/新手引导' };
      }

      if (!document.querySelector('textarea, [role="textbox"]') && /必须年满\s*18|必須年滿\s*18|must be (?:at least )?18|无权.{0,4}访问|don['’]?t have access|not available in your country/i.test(bodyText)) {
        return { state: 'failed', url: href, reason: '账号不能用（未满 18 周岁或无权访问 Flow）' };
      }

      const isAbout = /^\/about(\/|$)/i.test(location.pathname);
      const hasFlowComposer = Boolean(document.querySelector('textarea, div[contenteditable="true"], [role="textbox"], flow-prompt-box'));
      const hasNewProjBtn = Array.from(document.querySelectorAll('button, a')).some((b) => isVisible(b) && /新建项目|新增專案|new project/i.test(b.textContent || ''));
      const hasAvatar = Boolean(document.querySelector('flow-header-user-icon, div.header-user-button, img[src*="googleusercontent.com"]'));
      const needSignIn = bodyLower.includes('sign in with google') || bodyLower.includes('create with flow') || bodyLower.includes('使用 google 账号登录') || bodyLower.includes('sign in to continue');

      if (!isAbout && (hasFlowComposer || hasNewProjBtn || (hasAvatar && !needSignIn))) {
        return { state: 'done', url: href, step: 'Google Flow 已登录就绪' };
      }

      if (skipAct) return { state: 'waiting', url: href, step: '等待跳转 Google 登录页…' };
      const flowLoginWords = [
        '使用 google flow 创建', 'create with flow', 'create with google flow',
        'sign in with google', '使用 google 账号登录', 'get started', '开始使用', 'sign in', '登录'
      ];
      if (clickByTextLoose(flowLoginWords, 'button, a')) {
        return { state: 'acted', url: href, step: '点击 Flow 登录按钮' };
      }
      const rawLoginLink = document.querySelector('a[href*="accounts.google.com/"]');
      if (rawLoginLink && rawLoginLink.href) {
        location.href = rawLoginLink.href;
        return { state: 'acted', url: href, step: '跳转 Google 登录页' };
      }
      return { state: 'waiting', url: href, step: '等待 Flow 页面加载…' };
    }

    // 4) OpenAI / ChatGPT 登录页（auth.openai.com / auth0.openai.com）
    if (host.includes('auth.openai.com') || host.includes('auth0.openai.com') || (platform === 'chatgpt' && href.includes('/auth/'))) {
      if (bodyLower.includes('wrong email or password') || bodyLower.includes('incorrect email address or password') || bodyLower.includes('密码不正确')) {
        return { state: 'failed', url: href, reason: 'ChatGPT 邮箱或密码错误' };
      }
      if (skipAct) return { state: 'waiting', url: href, step: '等待 OpenAI 认证跳转…' };

      if (useGoogleOAuth) {
        const gBtn = findPriorityLoose([
          'button[data-provider="google"]', 'form[action*="google" i] button',
          'button[value="google"]', 'a[href*="google" i]'
        ]);
        if (gBtn && clickEl(gBtn)) return { state: 'acted', url: href, step: '点击「Continue with Google」' };
        if (clickByTextLoose(['continue with google', '使用 google 继续', '继续使用 google', '通过 google 继续', 'google'])) {
          return { state: 'acted', url: href, step: '点击「Continue with Google」' };
        }
      }

      const otpEl = findLoose('input[name="code"], input[autocomplete="one-time-code"], input[inputmode="numeric"]');
      if (otpEl && /authenticator|two-factor|验证码|code/i.test(bodyText)) {
        if (!totpCode) return { state: 'failed', url: href, reason: '需要 2FA 验证码，但未保存 2FA 密钥' };
        if (fillInput(otpEl, totpCode)) {
          if (!clickByTextLoose(['continue', 'verify', '继续', '验证'], 'button')) pressEnter(otpEl);
          return { state: 'acted', url: href, totpTyped: true, step: '已填入 OpenAI 2FA 动态码' };
        }
      }

      const pwdEl = findLoose('input[name="password"], input[type="password"]');
      if (pwdEl) {
        if (fillInput(pwdEl, password)) {
          if (!clickByTextLoose(['continue', 'log in', '继续', '登录'], 'button')) pressEnter(pwdEl);
          return { state: 'acted', url: href, pwdTyped: true, step: '已填入 OpenAI 密码' };
        }
      }

      const emailEl = findLoose('input[name="email"], input[name="username"], input[type="email"]');
      if (emailEl && !useGoogleOAuth) {
        if (fillInput(emailEl, email)) {
          if (!clickByTextLoose(['continue', '继续'], 'button')) pressEnter(emailEl);
          return { state: 'acted', url: href, step: '已填入 OpenAI 邮箱' };
        }
      }
      return { state: 'waiting', url: href, step: '等待 OpenAI 登录页就绪…' };
    }

    // 5) Google OAuth 登录页（严格按 flow-login.js 的 URL 路由 + 空框自动重填，彻底杜绝密码页空框卡死！）
    if (host === 'accounts.google.com' || host === 'gds.google.com' || host === 'myaccount.google.com') {
      // 5a) TOTP 2FA 页面优先检测
      const totpField = findLoose('input[name="totpPin"], #totpPin, input[id*="totp" i]');
      if (url.includes('challenge/totp') || totpField) {
        if (!totpCode) return { state: 'failed', url: href, reason: '需要二步验证，但没有 2FA 密钥' };
        const telInput = totpField || findLoose('input[type="tel"], input[autocomplete="one-time-code"], input[name="Pin"], input[inputmode="numeric"]');
        if (telInput) {
          const tErr = Array.from(document.querySelectorAll('[jsname="B34EJ"], .Ekjuhf, div[aria-live="assertive"]')).map((e) => e.textContent || '').join(' ');
          const isEmptyTotpErr = /请输入验证码|請輸入驗證碼|enter a (?:verification )?code/i.test(tErr);
          const isWrongTotpErr = !isEmptyTotpErr && /验证码错误|驗證碼錯誤|验证码不正确|wrong code|incorrect code|didn['’]?t work/i.test(tErr + ' ' + bodyText);
          if (totpSubmitted && isWrongTotpErr) {
            return { state: 'totp_rejected', url: href, step: '2FA 验证码错误，等待下一周期重试…' };
          }
          if (skipAct && !isEmptyTotpErr && String(telInput.value || '').trim().length > 0) {
            return { state: 'waiting', url: href, step: '已提交 2FA 动态码，等待跳转…' };
          }
          if (!fillInput(telInput, totpCode)) return { state: 'waiting', url: href, step: '等待 2FA 输入框就绪…' };
          const nextBtn = findPriorityLoose(['#totpNext button', '#totpNext', 'button[jsname="LgbsSe"]']);
          if (nextBtn && clickEl(nextBtn)) return { state: 'acted', url: href, totpTyped: true, step: '已输入 2FA 动态码，点击下一步' };
          pressEnter(telInput);
          return { state: 'acted', url: href, totpTyped: true, step: '已输入 2FA 动态码并回车' };
        }
        return { state: 'waiting', url: href, step: '等待 2FA 输入框…' };
      }

      // 5b) 密码页（challenge/pwd）— 关键修复：若密码框被清空且无加载条，立刻自动重填，绝不卡死！
      if (url.includes('challenge/pwd')) {
        const pwdInput = findLoose('input[type="password"], input[name="Passwd"]');
        if (pwdInput) {
          let errTxt = Array.from(document.querySelectorAll('[jsname="B34EJ"], .Ekjuhf, div[aria-live="assertive"]')).map((e) => e.textContent || '').join(' ');
          if (pwdInput.getAttribute('aria-invalid') === 'true') errTxt += ' ' + ((pwdInput.closest('form') || {}).textContent || '');
          const isEmptyOrTransient = /输入密码|輸入密碼|enter a password|出了点问题|出现错误|稍后再试|something went wrong|try again/i.test(errTxt);
          const WRONG_PWD_RE = /密码错误|密碼錯誤|密码不正确|密碼不正確|密码已在|已更改密码|密码在.{0,16}(?:更改|变更)|wrong password|incorrect password|password was changed/i;
          const isWrongPwd = WRONG_PWD_RE.test(bodyText) || (!isEmptyOrTransient && WRONG_PWD_RE.test(errTxt));
          if (pwdSubmitted && isWrongPwd) {
            return { state: 'pwd_rejected', url: href, step: '密码未通过，自动核对重试…' };
          }
          const boxEmptyAndIdle = String(pwdInput.value || '') === '' && !findVisible('[role="progressbar"], [aria-busy="true"]') && !pwdCooldownShort;
          if (skipAct && !isEmptyOrTransient && !boxEmptyAndIdle) {
            return { state: 'waiting', url: href, step: '已提交 Google 密码，等待跳转…' };
          }
          if (!fillInput(pwdInput, password)) return { state: 'waiting', url: href, step: '等待密码输入框就绪…' };
          const nextBtn = findPriorityLoose(['#passwordNext button', '#passwordNext', 'button[jsname="LgbsSe"]']);
          if (nextBtn && clickEl(nextBtn)) return { state: 'acted', url: href, pwdTyped: true, step: '已填入 Google 密码，点击下一步' };
          if (clickByTextLoose(['next', '下一步', '继续', '繼續'])) return { state: 'acted', url: href, pwdTyped: true, step: '已填入 Google 密码，下一步' };
          pressEnter(pwdInput);
          return { state: 'acted', url: href, pwdTyped: true, step: '已填入 Google 密码并回车' };
        }
        return { state: 'waiting', url: href, step: '等待 Google 密码输入框…' };
      }

      // 5c) 邮箱输入页（signin/identifier / ServiceLogin / oauth/id）
      const oauthEmailInput = url.includes('signin/oauth/id') && email
        ? findVisible('input[type="email"], input[name="identifier"], #identifierId')
        : null;
      if (url.includes('signin/identifier') || url.includes('ServiceLogin') || oauthEmailInput) {
        const emailInput = oauthEmailInput || findLoose('input[type="email"], input[name="identifier"], #identifierId');
        if (emailInput) {
          const errEl = document.querySelector('[jsname="B34EJ"], div[aria-live="assertive"], div[aria-live="polite"]');
          const errTxt = (errEl && errEl.textContent || '').trim();
          if (errTxt && /找不到|无效|無法找到|無效|couldn['’]?t find|enter a valid/i.test(errTxt)) {
            return { state: 'failed', url: href, reason: 'Google 邮箱无效或不存在' };
          }
          const boxEmpty = String(emailInput.value || '').trim() === '';
          if (skipAct && !boxEmpty) return { state: 'waiting', url: href, step: '已提交 Google 邮箱，等待跳转…' };
          if (!fillInput(emailInput, email)) return { state: 'waiting', url: href, step: '等待邮箱输入框就绪…' };
          const nextBtn = findPriorityLoose(['#identifierNext button', '#identifierNext', 'button[jsname="LgbsSe"]', 'button[type="submit"]']);
          if (nextBtn && clickEl(nextBtn)) return { state: 'acted', url: href, step: '已填入 Google 邮箱，点击下一步' };
          if (clickByTextLoose(['next', '下一步', '继续', '繼續'])) return { state: 'acted', url: href, step: '已填入 Google 邮箱，下一步' };
          pressEnter(emailInput);
          return { state: 'acted', url: href, step: '已填入 Google 邮箱并回车' };
        }
        return { state: 'waiting', url: href, step: '等待 Google 邮箱输入框…' };
      }

      // 5d) 手机确认 / 安全码 / 扫码验证页 -> 自动切换为身份验证器 (2FA)
      if (url.includes('challenge/selection')) {
        if (skipAct) return { state: 'waiting', url: href, step: '等待进入 Google 身份验证器…' };
        if (!totpSecret) return { state: 'failed', url: href, reason: '需要二步验证，但未保存 2FA 密钥' };
        const byType = findLoose('[data-challengetype="6"]');
        if (byType && byType.getAttribute('aria-disabled') !== 'true' && clickEl(byType)) {
          return { state: 'acted', url: href, step: '选择 Google 身份验证器 (2FA)' };
        }
        if (clickByTextLoose(['google authenticator', 'google 身份验证器', 'google 驗證器', '身份验证器'])) {
          return { state: 'acted', url: href, step: '点击 Google 身份验证器' };
        }
        return { state: 'waiting', url: href, step: '等待验证方式列表加载…' };
      }

      if (url.includes('challenge/pk') || url.includes('challenge/dp') || url.includes('challenge/az') || url.includes('challenge/sk') || url.includes('challenge/iap') || /g\.co\/sc|安全码|qr code|tap yes on your phone|在手机上点按/i.test(bodyText)) {
        if (!totpSecret || (scTried && iapTried && sameUrlCount >= 5)) {
          return { state: 'failed', url: href, reason: 'Google 要求手机确认/安全码（无可用 2FA 选项）' };
        }
        if (skipAct) return { state: 'waiting', url: href, step: '正在切换 2FA 身份验证器…' };
        const byType = findLoose('[data-challengetype="6"]');
        if (byType && byType.getAttribute('aria-disabled') !== 'true' && clickEl(byType)) {
          return { state: 'acted', url: href, sc: true, iap: true, step: '切换为 Google 身份验证器' };
        }
        if (clickByTextLoose(['google authenticator', 'google 身份验证器', '身份验证器', 'try another way', '试试其他方式', '試試其他方式', '其他登录方式', '尝试其他方式'])) {
          return { state: 'acted', url: href, sc: true, iap: true, step: '点击「试试其他方式」切换 2FA' };
        }
        return { state: 'waiting', url: href, step: '等待切换 2FA 按钮…' };
      }

      // 5e) 账号选择器（accountchooser / oauth choose）
      if (/accountchooser|oauth/i.test(url)) {
        const ids = Array.from(document.querySelectorAll('[data-identifier], [data-email]')).filter((n) => isPresent(n));
        const target = ids.find((n) => [n.getAttribute('data-identifier'), n.getAttribute('data-email')].some((v) => String(v || '').toLowerCase() === String(email || '').toLowerCase()));
        if (target && !skipAct && clickEl(target)) {
          return { state: 'acted', url: href, step: `选择 Google 账号 ${email}` };
        }
      }

      // 5f) 授权确认 / 跳过安全提醒（「继续」「允许」「以后再说」「跳过」）
      if (!skipAct && clickByTextLoose(['continue', '继续', '繼續', 'allow', '允许', 'i understand', '我了解', 'confirm', '确认', 'not now', '以后再说', '暂不', '跳过', 'skip'])) {
        return { state: 'acted', url: href, step: '自动确认 Google 授权/跳过提示' };
      }
    }

    return { state: 'waiting', url: href, step: `等待页面响应 (${host || '加载中'})` };
  } catch (err) {
    return { state: 'waiting', url: '', step: String(err) };
  }
}


  async function autoLoginSingleSlot(platform, slot, { forceVisibleChrome = false } = {}) {
    if (!slot) return { ok: false, reason: '槽位无效' };
    const isGpt = platform === 'chatgpt';
    const busySet = isGpt ? poolBusyIds : flowPoolBusyIds;
    if (busySet.has(slot.id)) return { ok: false, reason: '该槽位正在执行生成任务' };

    const credRes = await window.deskAPI?.vaultGetCredForLogin?.({ id: slot.id });
    if (!credRes || !credRes.ok || !credRes.cred) {
      return { ok: false, reason: credRes?.error || '未保存账密（请先解锁密码库或点「✏️ 账密」录入）' };
    }
    const { email, password, twoFactorSecret } = credRes.cred;
    if (!email || !password) return { ok: false, reason: '邮箱或密码为空' };

    const isGmail = /@(gmail|googlemail)\.com$/i.test(email);
    const useGoogleOAuth = !isGpt || isGmail;
    const wantVisibleChrome = forceVisibleChrome || Boolean(document.getElementById('cpPreferRealChromeChk')?.checked);
    const targetUrl = platform === 'elevenlabs'
      ? 'https://elevenlabs.io/app/sign-in'
      : (platform === 'google'
          ? 'https://accounts.google.com/'
          : (isGpt ? 'https://chatgpt.com/' : ('https://flow.google.com/')));
    const partName = slot.sharedPartition || (platform === 'flow' ? getFlowPoolPartition(slot.id) : getPoolPartition(slot.id));

    cpAutoLoginSlotId = slot.id;
    slot.loginNote = wantVisibleChrome ? '👁 正在打开可视 Chrome 登录...' : '🔇 正在静默后台自动登录...';
    renderComputePoolView();

    const runViaChromeCdp = async (visibleFlag = false) => {
      slot.loginNote = visibleFlag ? '👁 正在可视 Chrome 中登录...' : '🔇 正在后台隐身真 Chrome 静默登录...';
      renderComputePoolView();
      const res = await window.deskAPI?.vaultLoginWithRealChrome?.({
        id: slot.id,
        platform,
        partitionName: partName,
        startUrl: targetUrl,
        useGoogleOAuth,
        visibleWindow: visibleFlag
      });
      if (res && res.ok) {
        slot.status = 'available';
        slot.cooldownUntil = 0;
        slot.disabled = false;
        slot.loginNote = '';
        slot.lastError = '';
        await persist();
        try {
          const wvEntry = isGpt ? chatgptWebviewMap.get(`pool_${slot.id}`) : flowWebviewMap.get(`flow_pool_${slot.id}`);
          if (wvEntry && wvEntry.el) wvEntry.el.loadURL(targetUrl);
        } catch (_) {}
        const regHint = res.signupProfileUsed ? `（已自动注册新号：${res.signupProfileUsed.name}）` : '';
        appendBridgeLog(`✅ [后台自动登录] ${slot.name} (${email}) 成功并同步 ${res.syncedCookies || 0} 条 Cookie${regHint}`);
        return { ok: true };
      }
      slot.status = 'auth_needed';
      slot.loginNote = res?.error || '后台自动登录失败';
      await persist();
      appendBridgeLog(`⚠️ [后台自动登录] ${slot.name} 失败：${slot.loginNote}`);
      return { ok: false, reason: slot.loginNote };
    };

    try {
      // 默认优先：100% 后台静默无头真实 Chrome (--headless=new) 登录并自动回写 Cookie（不弹窗 + 绝不黑屏 + 绝不触发 Google 不安全浏览器拦截）
      // 若勾选了「👁 弹出可视窗口」或点了单行「👁 可视登录」，则弹出可视 Chrome 窗口方便手动点验证码
      if (window.deskAPI?.vaultLoginWithRealChrome) {
        const res = await runViaChromeCdp(wantVisibleChrome);
        // 仅当本机完全未安装 Chrome/Edge 时，才回退到内置 WebView
        if (res.ok || !/未检测到本机安装/.test(String(res.reason || ''))) {
          return res;
        }
      }

      // 兜底：无本机 Chrome 时回退到内置隐藏 WebView
      const entry = isGpt
        ? ensureChatGptWebviewByKey(`pool_${slot.id}`, partName)
        : ensureFlowWebviewByKey(`flow_pool_${slot.id}`, partName);

      for (let w = 0; w < 10 && !entry.ready; w += 1) {
        await new Promise((r) => setTimeout(r, 450));
      }
      try {
        const curU = typeof entry.el.getURL === 'function' ? entry.el.getURL() : '';
        if (!curU || curU === 'about:blank') entry.el.loadURL(targetUrl);
      } catch (_) {}

      const signupProfile = pickSignupProfileForSlot(`${slot.id}|${email}`);
      let lastUrl = '';
      let sameUrlCount = 0;
      let lastActedUrl = '';
      let lastActedAt = 0;
      let pwdTries = 0;
      let pwdRejects = 0;
      let pwdRetry = false;
      let totpTries = 0;
      let totpRejects = 0;
      let totpRetry = false;
      let scTried = false;
      let iapTried = false;
      let lastStep = '等待页面加载';

      for (let step = 0; step < 50; step += 1) {
        if (cpAutoLoginAbort) {
          slot.loginNote = '已手动停止自动登录';
          return { ok: false, reason: '已手动停止' };
        }
        await new Promise((r) => setTimeout(r, 1500));

        let curUrl = '';
        try { curUrl = typeof entry.el.getURL === 'function' ? String(entry.el.getURL() || '') : ''; } catch (_) {}
        if (curUrl && curUrl !== lastUrl) {
          lastUrl = curUrl;
          sameUrlCount = 0;
          lastActedUrl = '';
          lastActedAt = 0;
        } else {
          sameUrlCount += 1;
        }

        let liveTotp = '';
        if (twoFactorSecret) {
          const tRes = await window.deskAPI?.vaultGetTotp?.({ id: slot.id }).catch(() => null);
          if (tRes && tRes.ok && tRes.code) liveTotp = tRes.code;
        }

        const elapsedSinceAct = Date.now() - lastActedAt;
        const cooldownMs = curUrl.includes('challenge/totp') ? 5500 : curUrl.includes('challenge/pwd') ? 10000 : 4500;
        const skipAct = (curUrl === lastActedUrl) && (elapsedSinceAct < cooldownMs);
        const pwdCooldownShort = (curUrl === lastActedUrl) && (elapsedSinceAct < 2800);

        const js = `(${veloxAutoLoginPageStep.toString()})(${JSON.stringify({
          platform,
          email,
          password,
          totpCode: liveTotp,
          totpSecret: Boolean(twoFactorSecret),
          useGoogleOAuth,
          signupProfile,
          skipAct,
          pwdCooldownShort,
          pwdSubmitted: pwdTries > 0 && !pwdRetry,
          totpSubmitted: totpTries > 0 && !totpRetry,
          scTried,
          iapTried,
          sameUrlCount
        })})`;
        const res = await entry.el.executeJavaScript(js, true).catch(() => null);
        if (!res) continue;

        if (res.sc) scTried = true;
        if (res.iap) iapTried = true;
        if (res.pwdTyped) { pwdTries += 1; pwdRetry = false; }
        if (res.totpTyped) { totpTries += 1; totpRetry = false; }
        if (res.state === 'acted') {
          lastActedUrl = curUrl || res.url || '';
          lastActedAt = Date.now();
        }
        if (res.step) {
          lastStep = res.step;
          slot.loginNote = res.step;
          updateCpSlotNoteInPlace(slot.id, slot.name, res.step);
        }

        // 若内置窗口被 Google 提示「此浏览器可能不安全」，自动无缝切到「无头静默 Chrome (--headless=new)」，依然完全在后台不弹窗！
        if (res.state === 'unsafe_browser' && window.deskAPI?.vaultLoginWithRealChrome) {
          appendBridgeLog(`🔇 [${slot.name}] 内置窗口被拦截，自动切换后台静默无头 Chrome 继续登录并回写 Cookie...`);
          return await runViaChromeCdp(false);
        }

        if (res.state === 'pwd_rejected') {
          pwdRejects += 1;
          if (pwdRejects >= 2) {
            slot.status = 'auth_needed';
            slot.loginNote = 'Google 密码错误或已变更';
            await persist();
            return { ok: false, reason: slot.loginNote };
          }
          await new Promise((r) => setTimeout(r, 2000));
          pwdRetry = true; lastActedAt = 0; sameUrlCount = 0;
          continue;
        }
        if (res.state === 'totp_rejected') {
          totpRejects += 1;
          if (totpRejects >= 2) {
            slot.status = 'auth_needed';
            slot.loginNote = '2FA 验证码错误（请核对密钥）';
            await persist();
            return { ok: false, reason: slot.loginNote };
          }
          await new Promise((r) => setTimeout(r, Math.min(31000, 31000 - (Date.now() % 30000))));
          totpRetry = true; lastActedAt = 0; sameUrlCount = 0;
          continue;
        }

        if (res.state === 'done') {
          slot.status = 'available';
          slot.cooldownUntil = 0;
          slot.disabled = false;
          slot.loginNote = '';
          slot.lastError = '';
          await persist();
          appendBridgeLog(`✅ [内置静默登录] ${slot.name} (${email}) 登录成功`);
          return { ok: true };
        }
        if (res.state === 'failed') {
          slot.status = 'auth_needed';
          slot.loginNote = res.reason || '登录受阻';
          await persist();
          appendBridgeLog(`⚠️ [内置静默登录] ${slot.name} 失败：${slot.loginNote}`);
          return { ok: false, reason: slot.loginNote };
        }
      }

      slot.status = 'auth_needed';
      slot.loginNote = `超时（停在：${lastStep}）`;
      await persist();
      appendBridgeLog(`⚠️ [内置静默登录] ${slot.name} ${slot.loginNote}`);
      return { ok: false, reason: slot.loginNote };
    } finally {
      if (cpAutoLoginSlotId === slot.id) cpAutoLoginSlotId = '';
      renderComputePoolView();
      if (isGpt && typeof renderBridgePoolList === 'function') renderBridgePoolList();
      if (!isGpt && typeof renderFlowPoolList === 'function') renderFlowPoolList();
    }
  }

  async function runBatchAutoLoginForSlots(platform, slots = []) {
    if (cpAutoLoginRunning) {
      showToast('⚠️ 已有自动登录队列正在运行');
      return;
    }
    await refreshVaultStateUI();
    if (cpVaultState.locked) {
      showToast('🔒 请先解锁本地加密密码库后再自动登录', 3800);
      document.getElementById('cpVaultSecBtn')?.click();
      return;
    }
    const targets = slots.filter((p) => p && cpVaultState.metaMap?.[p.id]?.hasPassword);
    if (targets.length === 0) {
      showToast('⚠️ 当前没有已保存账密的待登录槽位（可先用「📥 批量导入」或点单行「✏️ 账密」）', 4000);
      return;
    }
    cpAutoLoginRunning = true;
    cpAutoLoginAbort = false;
    document.getElementById('cpStopAutoLoginBtn')?.classList.remove('hidden');
    const prog = document.getElementById('cpAutoLoginProgress');
    if (prog) prog.classList.remove('hidden');

    let okCnt = 0;
    let failCnt = 0;
    try {
      for (let i = 0; i < targets.length; i += 1) {
        if (cpAutoLoginAbort) break;
        const slot = targets[i];
        if (prog) prog.textContent = `🚀 自动登录 ${i + 1}/${targets.length}：${slot.name}`;
        const r = await autoLoginSingleSlot(platform, slot);
        if (r.ok) okCnt += 1;
        else failCnt += 1;
      }
      showToast(`🚀 自动登录完成：成功 ${okCnt} 个，需手动处理 ${failCnt} 个`, 4500);
    } finally {
      cpAutoLoginRunning = false;
      cpAutoLoginAbort = false;
      cpAutoLoginSlotId = '';
      document.getElementById('cpStopAutoLoginBtn')?.classList.add('hidden');
      if (prog) prog.classList.add('hidden');
      renderComputePoolView();
    }
  }

  function renderComputePoolView() {
    if (!Array.isArray(state.elevenlabsPool)) state.elevenlabsPool = [];
    if (!Array.isArray(state.googlePublicPool)) {
      const seed = [];
      const seenE = new Set();
      for (const p of [...(state?.chatgptBridge?.pool || []), ...(state?.flowBridge?.pool || [])]) {
        const em = String(p.email || cpVaultState?.metaMap?.[p.id]?.email || '').trim().toLowerCase();
        if (em && /@(gmail|googlemail)\.com$/i.test(em) && !seenE.has(em)) {
          seenE.add(em);
          seed.push({ id: p.id, name: p.name, email: em, sharedPartition: p.sharedPartition || getPoolPartition(p.id), category: '谷歌公用母号', status: 'available', bannedIn: {} });
        }
      }
      state.googlePublicPool = seed;
    }
    const isUnified = cpActiveTab === 'unified';
    const isEleven = cpActiveTab === 'elevenlabs';
    const isGpt = cpActiveTab === 'chatgpt';
    let pool = state.chatgptBridge.pool || [];
    if (cpActiveTab === 'flow') pool = state.flowBridge.pool || [];
    else if (isEleven) pool = state.elevenlabsPool;
    else if (isUnified) pool = state.googlePublicPool;
    const busySet = cpActiveTab === 'flow' ? flowPoolBusyIds : poolBusyIds;
    const pullBtn = document.getElementById('cpPullFromGooglePoolBtn');
    if (pullBtn) pullBtn.classList.toggle('hidden', isUnified);
    const now = Date.now();
    const metaMap = cpVaultState?.metaMap || {};

    const counts = { all: 0, available: 0, busy: 0, cooldown: 0, auth: 0, disabled: 0 };
    let totalUsed = 0;
    for (const p of pool) {
      totalUsed += Number(p.usedCount || 0);
      counts.all += 1;
      counts[getPoolSlotBucket(p, busySet, now)] += 1;
    }

    const waitingCnt = Array.isArray(globalDrawQueue) ? globalDrawQueue.length : 0;
    const elTotal = document.getElementById('cpStatTotal');
    const elAvail = document.getElementById('cpStatAvail');
    const elBlocked = document.getElementById('cpStatBlocked');
    const elUsage = document.getElementById('cpStatUsage');
    if (elTotal) elTotal.textContent = String(pool.length);
    if (elAvail) elAvail.textContent = `${counts.available} / ${counts.busy}`;
    if (elBlocked) elBlocked.textContent = String(counts.cooldown + counts.auth + counts.disabled);
    if (elUsage) elUsage.textContent = `${totalUsed} / ${waitingCnt}`;

    const badCount = counts.auth + counts.disabled;
    const delBadBtn = document.getElementById('cpDeleteBadBtn');
    if (delBadBtn) {
      delBadBtn.textContent = `🗑️ 删除异常号 (${badCount})`;
      delBadBtn.style.opacity = badCount > 0 ? '1' : '0.6';
    }

    const tabDefs = [
      ['unified', 'cpTabUnifiedBtn'],
      ['chatgpt', 'cpTabGptBtn'],
      ['flow', 'cpTabFlowBtn'],
      ['elevenlabs', 'cpTabElevenBtn']
    ];
    for (const [k, id] of tabDefs) {
      const b = document.getElementById(id);
      if (b) b.className = cpActiveTab === k ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';
    }

    // 状态分桶栏
    const bucketBar = document.getElementById('cpBucketBar');
    if (bucketBar) {
      if (cpBucketFilter !== 'all' && !counts[cpBucketFilter]) cpBucketFilter = 'all';
      const bucketDefs = [
        ['all', '全部'],
        ['available', '🟢 可用'],
        ['busy', '🔵 运行中'],
        ['cooldown', '⏳ 冷却中'],
        ['auth', '🔐 需验证/失败'],
        ['disabled', '⏸️ 已停用']
      ];
      bucketBar.innerHTML = bucketDefs
        .filter(([k]) => k === 'all' || counts[k] > 0)
        .map(([k, lbl]) => `<button type="button" class="${cpBucketFilter === k ? 'btn-primary' : 'btn-ghost'} xs-btn" data-cp-bucket="${k}" style="font-size:11.5px;padding:3px 8px;">${lbl} (${counts[k]})</button>`)
        .join('');
      bucketBar.querySelectorAll('[data-cp-bucket]').forEach((b) => {
        b.addEventListener('click', () => {
          cpBucketFilter = b.getAttribute('data-cp-bucket') || 'all';
          renderComputePoolView();
        });
      });
    }

    const q = String(cpSearchText || '').trim().toLowerCase();
    const shownPool = pool
      .map((p, origIdx) => ({ p, origIdx, bucket: getPoolSlotBucket(p, busySet, now), meta: metaMap[p.id] || null }))
      .filter(({ p, bucket, meta }) => {
        if (cpBucketFilter !== 'all' && bucket !== cpBucketFilter) return false;
        if (!q) return true;
        const hay = `${p.name || ''} ${p.email || ''} ${meta?.email || ''} ${p.category || ''} ${p.loginNote || ''}`.toLowerCase();
        return hay.includes(q);
      });

    const listEl = document.getElementById('cpAccountList');
    if (!listEl) return;
    if (shownPool.length === 0) {
      listEl.innerHTML = `<div class="muted" style="font-size:12.5px;padding:24px;text-align:center;">${pool.length === 0 ? `当前 ${isGpt ? 'ChatGPT' : 'Google Flow'} 号池为空，点击上方「📥 批量导入（账密 / KeePass / Cookie）」或「＋ 添加独立槽位」开始配置` : '当前筛选或搜索条件下无匹配账号'}</div>`;
      return;
    }

    listEl.innerHTML = shownPool
      .map(({ p, origIdx, bucket, meta }) => {
        const isBusy = busySet.has(p.id);
        const isLoggingIn = cpAutoLoginSlotId === p.id;
        const isCooling = p.cooldownUntil && p.cooldownUntil > now;
        const emailShow = p.email || meta?.email || '';
        const hasCred = Boolean(meta?.hasPassword);
        const has2FA = Boolean(meta?.has2FA);
        const reasonTxt = cpShortReason(p);

        const elResetMs = Number(p.elevenNextResetUnix || 0) * 1000;
        const elResetLeft = elResetMs > now ? formatPoolCountdown(elResetMs, now) : '';
        const coolLeft = isCooling ? formatPoolCountdown(p.cooldownUntil, now) : '';
        const elRem = Number.isFinite(Number(p.elevenRemainingChars)) ? Number(p.elevenRemainingChars) : null;
        const elLim = Number.isFinite(Number(p.elevenCharLimit)) && Number(p.elevenCharLimit) > 0 ? Number(p.elevenCharLimit) : 10000;
        const isElMonthlyCool = elRem !== null && elRem <= 0 && elResetMs > now;

        let badgeHtml = '<span style="color:#4ade80;font-weight:600;">🟢 可用</span>';
        if (isLoggingIn) badgeHtml = `<span style="color:#38bdf8;font-weight:600;">🚀 自动登录中</span>`;
        else if (isBusy) badgeHtml = '<span style="color:#38bdf8;font-weight:600;">🔵 生成中</span>';
        else if (p.status === 'banned' || p.elevenBlocked) badgeHtml = `<span style="color:#f87171;font-weight:600;" title="${escapeHtml(p.loginNote || '')}">🚫 已封禁/风控</span>`;
        else if (p.disabled) badgeHtml = '<span style="color:#94a3b8;font-weight:600;">⏸️ 已停用</span>';
        else if (bucket === 'auth') badgeHtml = `<span style="color:#f87171;font-weight:600;" title="${escapeHtml(p.loginNote || '')}">🔐 ${escapeHtml(reasonTxt || '需验证/登录')}</span>`;
        else if (isElMonthlyCool) badgeHtml = `<span style="color:#fbbf24;font-weight:600;">⏳ 月额度已满 · ${escapeHtml(elResetLeft)}后重置</span>`;
        else if (cpActiveTab === 'flow' && p.flowCredits !== undefined && p.flowCredits !== null && Number.isFinite(Number(p.flowCredits)) && Number(p.flowCredits) < 10) {
          const fRefLeft = Number(p.flowRefreshAt) > now ? formatPoolCountdown(Number(p.flowRefreshAt), now) : (coolLeft || '');
          badgeHtml = `<span style="color:#fbbf24;font-weight:600;">⏳ 冷却中（积分不足 · 剩${Number(p.flowCredits)}点${fRefLeft ? ` · ${escapeHtml(fRefLeft)}后刷新` : ''}）</span>`;
        }
        else if (isCooling) badgeHtml = `<span style="color:#fbbf24;font-weight:600;">⏳ 冷却中 · 剩 ${escapeHtml(coolLeft)}</span>`;

        const banObj = (p.bannedIn && typeof p.bannedIn === 'object') ? p.bannedIn : {};
        const coolObj = (p.coolingIn && typeof p.coolingIn === 'object') ? p.coolingIn : {};
        const banPills = isUnified ? `
          <span style="display:inline-flex;gap:3px;align-items:center;">
            ${[['chatgpt', 'GPT'], ['flow', 'Flow'], ['elevenlabs', 'EL']].map(([pk, pl]) => {
              const isB = Boolean(banObj[pk]);
              const cUntil = Number(coolObj[pk] || 0);
              const isC = !isB && cUntil > now;
              const cTxt = isC ? formatPoolCountdown(cUntil, now) : '';
              return `<button type="button" data-cp-ban-toggle="${escapeHtml(p.id)}:${pk}" class="badge" style="cursor:pointer;border:1px solid ${isB ? 'rgba(248,113,113,0.6)' : (isC ? 'rgba(251,191,36,0.55)' : 'rgba(148,163,184,0.22)')};font-size:9.5px;padding:1px 5px;color:${isB ? '#fca5a5' : (isC ? '#fde68a' : '#94a3b8')};background:${isB ? 'rgba(248,113,113,0.16)' : (isC ? 'rgba(251,191,36,0.14)' : 'transparent')};" title="点击标记/取消该谷歌母号在 ${pl} 是否已被封禁（封禁或冷却中均自动跳过）">${isB ? `🚫${pl}封` : (isC ? `⏳${pl}冷(${cTxt})` : `${pl}可`)}</button>`;
            }).join('')}
          </span>` : '';

        const flowCredVal = Number.isFinite(Number(p.flowCredits)) ? Number(p.flowCredits) : null;
        const credBadges = [
          hasCred ? '<span class="badge" style="font-size:10px;color:#86efac;background:rgba(74,222,128,0.14);">🔑 账密</span>' : '',
          has2FA ? '<span class="badge" style="font-size:10px;color:#7dd3fc;background:rgba(56,189,248,0.14);">🛡️ 2FA</span>' : '',
          p.sharedPartition ? '<span class="badge" style="font-size:10px;color:#fde68a;background:rgba(251,191,36,0.14);">🌐 三站共用</span>' : '',
          (cpActiveTab === 'flow' && flowCredVal !== null) ? `<span class="badge" style="font-size:10px;color:${flowCredVal >= 10 ? '#7dd3fc' : '#fca5a5'};background:${flowCredVal >= 10 ? 'rgba(56,189,248,0.14)' : 'rgba(248,113,113,0.16)'};">⚡ 剩 ${flowCredVal} 点</span>` : '',
          elRem !== null ? `<span class="badge" style="font-size:10px;color:${elRem > 500 ? '#c4b5fd' : '#fca5a5'};background:rgba(167,139,250,0.14);">🎙️ 剩 ${elRem.toLocaleString()}/${elLim.toLocaleString()}字${elResetLeft ? ` · ${elResetLeft}后重置` : ''}</span>` : '',
          banPills
        ].filter(Boolean).join(' ');

        return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 13px;border-radius:10px;background:rgba(15,23,42,0.58);border:1px solid ${isLoggingIn || isBusy ? 'rgba(56,189,248,0.55)' : 'rgba(148,163,184,0.2)'};flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;min-width:240px;flex:1;">
            <span class="muted" style="font-size:12px;width:26px;">#${origIdx + 1}</span>
            <div style="min-width:0;">
              <div style="font-weight:600;font-size:13px;display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <span>${escapeHtml(p.name || '未命名槽位')}</span>
                <span class="badge" style="font-size:10px;">${escapeHtml(p.category || '免费号')}</span>
                ${credBadges}
              </div>
              <div class="muted" style="font-size:11.5px;margin-top:2px;">
                ${emailShow ? `<span style="color:#cbd5e1;margin-right:8px;">✉️ ${escapeHtml(emailShow)}</span>` : ''}
                <span>累计出图：${Number(p.usedCount || 0)} 次</span>
                ${p.lastCheckedAt ? `<span style="margin-left:8px;opacity:0.75;">· 检测 ${new Date(p.lastCheckedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>` : ''}
                <span data-cp-note="${p.id}" style="color:${bucket === 'available' ? '#86efac' : '#fca5a5'};margin-left:8px;">${p.loginNote ? `· ${escapeHtml(p.loginNote)}` : ''}</span>
              </div>
            </div>
          </div>
          <div style="min-width:125px;font-size:12px;">${badgeHtml}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            ${isLoggingIn ? `<button type="button" class="btn-secondary xs-btn" data-cp-stopone="${p.id}" style="color:#fca5a5;border-color:rgba(248,113,113,0.55);">⏹ 停止</button>` : (hasCred ? `<button type="button" class="btn-secondary xs-btn" data-cp-autologin="${p.id}" style="color:#86efac;border-color:rgba(74,222,128,0.38);" ${isBusy ? 'disabled' : ''}>🚀 自动登录</button>` : '')}
            ${hasCred && !isLoggingIn ? `<button type="button" class="btn-ghost xs-btn" data-cp-realchrome="${p.id}" style="color:#7dd3fc;" title="弹出可视 Chrome 窗口登录并回写 Cookie（适合手动点验证码）" ${isBusy ? 'disabled' : ''}>👁 可视登录</button>` : ''}
            ${has2FA ? `<button type="button" class="btn-ghost xs-btn" data-cp-totp="${p.id}" style="color:#7dd3fc;" title="生成实时 6 位 2FA 验证码并自动复制（30 秒后自动清空剪贴板）">🔑 2FA码</button>` : ''}
            <button type="button" class="btn-ghost xs-btn" data-cp-cookie="${p.id}" title="保留原有的 Cookie JSON 免登录导入">🍪 Cookie</button>
            <button type="button" class="btn-ghost xs-btn" data-cp-cred="${p.id}" title="编辑邮箱、加密密码与 2FA 密钥">✏️ 账密</button>
            <button type="button" class="btn-ghost xs-btn" data-cp-checkone="${p.id}" title="立即检测该账号的真实登录态与 Cookie 有效性" ${isBusy || isLoggingIn ? 'disabled' : ''}>🩺 检测</button>
            <button type="button" class="btn-secondary xs-btn" data-cp-open="${p.id}">🌐 唤醒</button>
            <button type="button" class="btn-ghost xs-btn" data-cp-reset="${p.id}" title="恢复可用状态">🔄</button>
            <button type="button" class="btn-ghost xs-btn" data-cp-toggle="${p.id}" title="${p.disabled ? '启用' : '停用'}">${p.disabled ? '▶️' : '⏸️'}</button>
            <button type="button" class="btn-ghost xs-btn" style="color:${cpPendingDeleteConfirmId === p.id ? '#fff' : '#fca5a5'};${cpPendingDeleteConfirmId === p.id ? 'background:#dc2626;' : ''}" data-cp-del="${p.id}" ${isBusy ? 'disabled title="正在执行生图任务的账号禁止删除"' : 'title="点一下进入确认，再点一下立即删除（卡住的登录会自动强制停止）"'}>${cpPendingDeleteConfirmId === p.id ? '确认删?' : '🗑'}</button>
          </div>
        </div>`;
      })
      .join('');

    listEl.querySelectorAll('[data-cp-autologin]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cp-autologin');
        const acc = pool.find((x) => x.id === id);
        if (!acc) return;
        if (cpAutoLoginRunning) {
          await forceStopAllAutoLogin();
          await new Promise((r) => setTimeout(r, 250));
        }
        await runBatchAutoLoginForSlots(cpActiveTab === 'flow' ? 'flow' : (cpActiveTab === 'elevenlabs' ? 'elevenlabs' : 'chatgpt'), [acc]);
      });
    });
    listEl.querySelectorAll('[data-cp-realchrome]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cp-realchrome');
        const acc = pool.find((x) => x.id === id);
        if (!acc) return;
        if (cpAutoLoginRunning) {
          await forceStopAllAutoLogin();
          await new Promise((r) => setTimeout(r, 250));
        }
        cpAutoLoginRunning = true;
        cpAutoLoginAbort = false;
        document.getElementById('cpStopAutoLoginBtn')?.classList.remove('hidden');
        try {
          const r = await autoLoginSingleSlot(cpActiveTab === 'flow' ? 'flow' : (cpActiveTab === 'elevenlabs' ? 'elevenlabs' : 'chatgpt'), acc, { forceVisibleChrome: true });
          showToast(r.ok ? `✅ ${acc.name} 可视 Chrome 登录并同步 Cookie 成功` : `⚠️ ${acc.name}：${r.reason}`, 4200);
        } finally {
          cpAutoLoginRunning = false;
          document.getElementById('cpStopAutoLoginBtn')?.classList.add('hidden');
          renderComputePoolView();
        }
      });
    });

    listEl.querySelectorAll('[data-cp-totp]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cp-totp');
        const r = await window.deskAPI?.vaultGetTotp?.({ id });
        if (!r || !r.ok) {
          showToast(`❌ ${r?.error || '获取 2FA 失败'}`, 3500);
          return;
        }
        try {
          await navigator.clipboard.writeText(r.code);
          clearTimeout(cpClipboardClearTimer);
          cpClipboardClearTimer = setTimeout(async () => {
            try {
              const cur = await navigator.clipboard.readText().catch(() => '');
              if (cur === r.code) await navigator.clipboard.writeText('');
            } catch (_) {}
          }, 30000);
        } catch (_) {}
        showToast(`🔑 2FA 验证码：${r.code}（已复制，剩余 ${r.remainSec}s，30 秒后自动清空剪贴板）`, 4500);
      });
    });

    listEl.querySelectorAll('[data-cp-cookie]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cp-cookie');
        const acc = pool.find((x) => x.id === id);
        if (!acc) return;
        const part = acc.sharedPartition || (cpActiveTab === 'flow' ? getFlowPoolPartition(acc.id) : getPoolPartition(acc.id));
        if (cpActiveTab === 'elevenlabs' || cpActiveTab === 'unified') {
          openCookieImportModal(`${cpActiveTab === 'elevenlabs' ? 'ElevenLabs' : '谷歌公用池'} · ${acc.name}`, part, null);
        } else if (isGpt) {
          const entry = ensureChatGptWebviewByKey(`pool_${acc.id}`, part);
          openCookieImportModal(`ChatGPT号池 · ${acc.name}`, part, entry.el);
        } else {
          const entry = ensureFlowWebviewByKey(`flow_pool_${acc.id}`, part);
          openCookieImportModal(`Flow号池 · ${acc.name}`, part, entry.el);
        }
      });
    });

    listEl.querySelectorAll('[data-cp-cred]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cp-cred');
        const acc = pool.find((x) => x.id === id);
        if (acc && typeof window.__veloxOpenSlotCredModal === 'function') {
          window.__veloxOpenSlotCredModal(isGpt ? 'chatgpt' : 'flow', acc);
        }
      });
    });

    listEl.querySelectorAll('[data-cp-checkone]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cp-checkone');
        const acc = pool.find((x) => x.id === id);
        if (!acc || typeof window.__veloxRunRealPoolHealthCheck !== 'function') return;
        await window.__veloxRunRealPoolHealthCheck(isGpt ? 'chatgpt' : 'flow', [acc]);
      });
    });

        listEl.querySelectorAll('[data-cp-open]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cp-open');
        const acc = pool.find((x) => x.id === id);
        if (!acc) return;
        const part = acc.sharedPartition || (cpActiveTab === 'flow' ? getFlowPoolPartition(acc.id) : getPoolPartition(acc.id));
        if (cpActiveTab === 'elevenlabs') {
          await window.deskAPI?.elevenlabsOpenLoginWindow?.({
            partitionName: part,
            label: acc.name || acc.email || 'ElevenLabs号',
            url: 'https://elevenlabs.io/app/voice-library'
          });
          showToast(`🎙️ 已唤醒 ElevenLabs 独立登录窗口「${acc.name}」，登录成功后关闭窗口即自动保存并同步全站声线！`, 4500);
        } else if (cpActiveTab === 'unified') {
          await window.deskAPI?.elevenlabsOpenLoginWindow?.({
            partitionName: part,
            label: `谷歌母号 · ${acc.name || acc.email}`,
            url: 'https://myaccount.google.com/'
          });
          showToast(`🌐 已唤醒谷歌公用母号「${acc.name}」会话窗口`, 3500);
        } else if (cpActiveTab === 'chatgpt' && typeof openChatGptModalForRunner === 'function') {
          openChatGptModalForRunner({
            runnerKey: `pool_${acc.id}`,
            partition: part,
            title: `🌐 共享号池 · [${acc.category || '免费号'}] ${acc.name}`,
            memberAccount: null
          });
        } else if (typeof openFlowModalForRunner === 'function') {
          openFlowModalForRunner({
            runnerKey: `flow_pool_${acc.id}`,
            partition: part,
            title: `🌊 Flow 共享号池 · [${acc.category || '免费号'}] ${acc.name}`,
            memberAccount: null
          });
        }
      });
    });

    listEl.querySelectorAll('[data-cp-reset]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cp-reset');
        const acc = pool.find((x) => x.id === id);
        if (!acc) return;
        acc.status = 'available';
        acc.cooldownUntil = 0;
        acc.disabled = false;
        acc.loginNote = '';
        await persist();
        renderComputePoolView();
        if (isGpt && typeof renderBridgePoolList === 'function') renderBridgePoolList();
        if (!isGpt && typeof renderFlowPoolList === 'function') renderFlowPoolList();
        showToast(`✅ 已恢复 ${acc.name} 为可用状态`);
      });
    });

    listEl.querySelectorAll('[data-cp-ban-toggle]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const [sid, pk] = String(btn.getAttribute('data-cp-ban-toggle') || '').split(':');
        const g = (state.googlePublicPool || []).find((x) => x.id === sid);
        if (!g || !pk) return;
        if (!g.bannedIn || typeof g.bannedIn !== 'object') g.bannedIn = {};
        g.bannedIn[pk] = !g.bannedIn[pk];
        await persist();
        renderComputePoolView();
        showToast(g.bannedIn[pk] ? `🚫 已标记「${g.name}」在 ${pk} 封禁，以后绝不自动进入 ${pk} 号池` : `✅ 已解除「${g.name}」在 ${pk} 的封禁标记`, 3200);
      });
    });

        listEl.querySelectorAll('[data-cp-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cp-toggle');
        const acc = pool.find((x) => x.id === id);
        if (!acc) return;
        acc.disabled = !acc.disabled;
        await persist();
        renderComputePoolView();
        showToast(acc.disabled ? `⏸️ 已停用 ${acc.name}` : `▶️ 已启用 ${acc.name}`);
      });
    });

    listEl.querySelectorAll('[data-cp-stopone]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await forceStopAllAutoLogin();
        showToast('⏹ 已立即停止当前自动登录，现在可测试其他账号或删除该槽位', 3500);
      });
    });

    listEl.querySelectorAll('[data-cp-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cp-del');
        if (busySet.has(id)) {
          showToast('🛡️ 该账号正在执行生图/视频任务，暂不能删除', 3500);
          return;
        }
        const acc = pool.find((x) => x.id === id);
        if (!acc) return;
        // 非阻塞两步确认（避免 Electron 原生 confirm() 卡死或被刷新吞掉）
        if (cpPendingDeleteConfirmId !== id) {
          cpPendingDeleteConfirmId = id;
          clearTimeout(cpPendingDeleteConfirmTimer);
          cpPendingDeleteConfirmTimer = setTimeout(() => {
            if (cpPendingDeleteConfirmId === id) {
              cpPendingDeleteConfirmId = '';
              renderComputePoolView();
            }
          }, 4500);
          renderComputePoolView();
          showToast(`再点一次「确认删?」即可立即删除 ${acc.name}`, 3000);
          return;
        }
        cpPendingDeleteConfirmId = '';
        clearTimeout(cpPendingDeleteConfirmTimer);
        if (cpAutoLoginSlotId === id) {
          await forceStopAllAutoLogin();
        }
        const partToPurge = acc.sharedPartition || (cpActiveTab === 'flow' ? getFlowPoolPartition(id) : getPoolPartition(id));
        const wvMap = isGpt ? chatgptWebviewMap : flowWebviewMap;
        const wvKey = isGpt ? `pool_${id}` : `flow_pool_${id}`;
        if (wvMap.has(wvKey)) {
          const ent = wvMap.get(wvKey);
          try { if (ent?.el?.parentNode) ent.el.parentNode.removeChild(ent.el); } catch (_) {}
          wvMap.delete(wvKey);
        }
        if (cpActiveTab === 'unified') {
          state.googlePublicPool = (state.googlePublicPool || []).filter((x) => x.id !== id);
        } else if (cpActiveTab === 'elevenlabs') {
          state.elevenlabsPool = (state.elevenlabsPool || []).filter((x) => x.id !== id);
        } else if (cpActiveTab === 'flow') {
          state.flowBridge.pool = (state.flowBridge.pool || []).filter((x) => x.id !== id);
        } else {
          state.chatgptBridge.pool = (state.chatgptBridge.pool || []).filter((x) => x.id !== id);
        }
        if (typeof window.__veloxRefreshElevenLabsAccounts === 'function') window.__veloxRefreshElevenLabsAccounts();
        await window.deskAPI?.vaultDeleteCreds?.({ ids: [id] });
        await window.deskAPI?.vaultPurgePartitions?.({ partitions: [partToPurge] });
        await refreshVaultStateUI();
        await persist();
        renderComputePoolView();
        if (isGpt && typeof renderBridgePoolList === 'function') renderBridgePoolList();
        if (!isGpt && typeof renderFlowPoolList === 'function') renderFlowPoolList();
        showToast(`🗑 已删除槽位「${acc.name}」`);
      });
    });
  }
  window.renderVeloComputePoolView = renderComputePoolView;

  // ===== 🧩 本地 Chrome 插件管理 =====
  async function renderExtensionsList() {
    const box = document.getElementById('extListContainer');
    if (!box || !window.deskAPI?.extensionsGetList) return;
    const res = await window.deskAPI.extensionsGetList();
    const list = res?.extensions || [];
    if (list.length === 0) {
      box.innerHTML = '<div class="muted" style="font-size:12px;padding:12px;text-align:center;">暂未添加本地 Chrome 插件</div>';
      return;
    }
    const scopeLabels = { all: '全部核心分区', muse: '仅 Muse', chatgpt: '仅 ChatGPT', flow: '仅 Flow' };
    box.innerHTML = list
      .map(
        (ext) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:8px;background:rgba(15,23,42,0.55);border:1px solid rgba(148,163,184,0.2);flex-wrap:wrap;">
        <div style="flex:1;min-width:220px;">
          <div style="font-weight:600;font-size:13px;">🧩 ${escapeHtml(ext.name)} <span class="badge" style="font-size:10.5px;">v${escapeHtml(ext.version)}</span></div>
          <div class="muted" style="font-size:11px;margin-top:2px;word-break:break-all;">${escapeHtml(ext.path)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="badge" style="font-size:11px;">${escapeHtml(scopeLabels[ext.scope] || ext.scope)}</span>
          <label class="switch-label" style="font-size:12px;">
            <input type="checkbox" data-ext-toggle="${ext.id}" ${ext.enabled !== false ? 'checked' : ''} />
            <span>启用</span>
          </label>
          <button type="button" class="btn-ghost xs-btn" style="color:#fca5a5;" data-ext-del="${ext.id}">移除</button>
        </div>
      </div>`
      )
      .join('');

    box.querySelectorAll('[data-ext-toggle]').forEach((chk) => {
      chk.addEventListener('change', async () => {
        await window.deskAPI.extensionsUpdateItem({ id: chk.getAttribute('data-ext-toggle'), enabled: chk.checked });
        if (typeof showToast === 'function') showToast('插件状态已更新（新唤醒窗口或重启后生效）');
      });
    });

    box.querySelectorAll('[data-ext-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.deskAPI.extensionsRemove(btn.getAttribute('data-ext-del'));
        await renderExtensionsList();
        if (typeof showToast === 'function') showToast('已移除该本地插件');
      });
    });
  }

  function wireV1621() {
    document.getElementById('navWorkbenchBtn')?.addEventListener('click', () => switchView('workbench'));
    document.getElementById('navComputePoolBtn')?.addEventListener('click', () => switchView('computePool'));

    document.getElementById('wbGoPoolBtn')?.addEventListener('click', () => switchView('computePool'));
    document.getElementById('wbOpenBridgeBtn')?.addEventListener('click', () => document.getElementById('openBridgeBtn')?.click());

    // Workbench GPT & Flow dual-section listeners are wired in the v0.16.82 workbench block above.
    try { renderFlowPresetChips(); } catch (_) {}

    document.getElementById('cpTabUnifiedBtn')?.addEventListener('click', () => {
      cpActiveTab = 'unified';
      renderComputePoolView();
    });
    document.getElementById('cpTabGptBtn')?.addEventListener('click', () => {
      cpActiveTab = 'chatgpt';
      renderComputePoolView();
    });
    document.getElementById('cpTabFlowBtn')?.addEventListener('click', () => {
      cpActiveTab = 'flow';
      renderComputePoolView();
    });
    document.getElementById('cpTabElevenBtn')?.addEventListener('click', () => {
      cpActiveTab = 'elevenlabs';
      renderComputePoolView();
    });
    document.getElementById('cpMergeMasterBtn')?.addEventListener('click', async () => {
      const gptPool = state?.chatgptBridge?.pool || [];
      const flowPool = state?.flowBridge?.pool || [];
      const metaMap = cpVaultState?.metaMap || {};
      const emailOf = (p) => String(p.email || metaMap[p.id]?.email || '').trim().toLowerCase();
      let merged = 0;
      const gptByEmail = new Map();
      gptPool.forEach((p) => { const em = emailOf(p); if (em) gptByEmail.set(em, p); });
      flowPool.forEach((fp) => {
        const em = emailOf(fp);
        if (!em) return;
        const gp = gptByEmail.get(em);
        if (gp) {
          const sharedPart = gp.sharedPartition || fp.sharedPartition || `persist:google_master_${gp.id}`;
          gp.sharedPartition = sharedPart;
          fp.sharedPartition = sharedPart;
          gp.platforms = gp.platforms || { chatgpt: true, flow: true, elevenlabs: true };
          fp.platforms = gp.platforms;
          merged += 1;
        }
      });
      // 同时为所有已有 Gmail 母号打通统一共享分区标记
      [...gptPool, ...flowPool].forEach((p) => {
        const em = emailOf(p);
        if (em && /@(gmail|googlemail)\.com$/i.test(em) && !p.sharedPartition) {
          p.sharedPartition = getPoolPartition(p.id);
          p.platforms = p.platforms || { chatgpt: true, flow: true, elevenlabs: true };
        }
      });
      await persist();
      renderComputePoolView();
      if (typeof window.__veloxRefreshElevenLabsAccounts === 'function') window.__veloxRefreshElevenLabsAccounts();
      showToast(merged > 0 ? `🔗 已将 ${merged} 组同邮箱谷歌账号合并为三站共用母号（ChatGPT / Flow / ElevenLabs 共享登录态）` : '✅ 已将所有 Gmail 槽位升级为三站共用谷歌母号', 4500);
    });

    const findGoogleMasterRecord = (slotOrEmail) => {
      if (!Array.isArray(state?.googlePublicPool)) return null;
      const em = typeof slotOrEmail === 'string'
        ? slotOrEmail.trim().toLowerCase()
        : String(slotOrEmail?.email || cpVaultState?.metaMap?.[slotOrEmail?.id]?.email || '').trim().toLowerCase();
      const srcId = typeof slotOrEmail === 'object' ? slotOrEmail?.sourceGoogleId : '';
      return state.googlePublicPool.find((g) => (srcId && g.id === srcId) || (em && String(g.email || cpVaultState?.metaMap?.[g.id]?.email || '').trim().toLowerCase() === em)) || null;
    };

    window.markGoogleMasterBanned = (slotOrEmail, platform, reason = '') => {
      if (!platform) return;
      const master = findGoogleMasterRecord(slotOrEmail);
      if (master) {
        if (!master.bannedIn || typeof master.bannedIn !== 'object') master.bannedIn = {};
        master.bannedIn[platform] = true;
        if (reason) master.loginNote = `${platform}封禁：${String(reason).slice(0, 60)}`;
      }
    };

    window.markGoogleMasterCooling = (slotOrEmail, platform, untilMs = 0, reason = '', extra = {}) => {
      if (!platform) return;
      const master = findGoogleMasterRecord(slotOrEmail);
      if (master) {
        if (!master.coolingIn || typeof master.coolingIn !== 'object') master.coolingIn = {};
        const targetUntil = Number(untilMs) > Date.now() ? Number(untilMs) : (Date.now() + 24 * 3600 * 1000);
        master.coolingIn[platform] = targetUntil;
        if (extra && Number.isFinite(Number(extra.flowCredits))) master.flowCredits = Number(extra.flowCredits);
        if (extra && Number.isFinite(Number(extra.elevenRemainingChars))) master.elevenRemainingChars = Number(extra.elevenRemainingChars);
        if (reason) master.loginNote = `${platform}冷却：${String(reason).slice(0, 60)}`;
      }
    };

    window.pullAccountFromGooglePublicPool = async (platform) => {
      if (!Array.isArray(state.googlePublicPool)) state.googlePublicPool = [];
      if (!Array.isArray(state.elevenlabsPool)) state.elevenlabsPool = [];
      await refreshVaultStateUI();
      const now = Date.now();
      const metaMap = cpVaultState?.metaMap || {};
      const targetPool = platform === 'flow'
        ? (state.flowBridge.pool = state.flowBridge.pool || [])
        : (platform === 'elevenlabs' ? state.elevenlabsPool : (state.chatgptBridge.pool = state.chatgptBridge.pool || []));
      const emailOf = (x) => String(x?.email || metaMap[x?.id]?.email || '').trim().toLowerCase();
      const existingEmails = new Set(targetPool.map(emailOf).filter(Boolean));
      const candidates = state.googlePublicPool.filter((g) => {
        const em = emailOf(g);
        if (!em || existingEmails.has(em)) return false;
        if (g.disabled || g.status === 'banned') return false;
        if (g.bannedIn && g.bannedIn[platform]) return false;
        if (g.coolingIn && Number(g.coolingIn[platform] || 0) > now) return false;
        if (platform === 'flow' && g.flowCredits !== undefined && g.flowCredits !== null && Number.isFinite(Number(g.flowCredits)) && Number(g.flowCredits) < 10) return false;
        if (platform === 'elevenlabs' && g.elevenRemainingChars !== undefined && g.elevenRemainingChars !== null && Number.isFinite(Number(g.elevenRemainingChars)) && Number(g.elevenRemainingChars) <= 0) return false;
        return true;
      }).sort((a, b) => {
        const pwDiff = Number(Boolean(metaMap[b.id]?.hasPassword)) - Number(Boolean(metaMap[a.id]?.hasPassword));
        if (pwDiff !== 0) return pwDiff;
        const tA = Number(a.lastPulledAt?.[platform] || a.lastPulledAt?.any || 0);
        const tB = Number(b.lastPulledAt?.[platform] || b.lastPulledAt?.any || 0);
        return tA - tB;
      });

      const cand = candidates[0];
      if (!cand) {
        return { ok: false, noMoreCandidates: true, error: `谷歌公用池中暂无尚未用于 ${platform} 且未被封禁的备选账号（请先在「🌐 谷歌公用池」导入新号）` };
      }
      const candEmail = emailOf(cand);
      const newSlotId = `${platform === 'flow' ? 'fp' : (platform === 'elevenlabs' ? 'el' : 'p')}${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const sharedPart = cand.sharedPartition || `persist:google_master_${cand.id}`;
      cand.sharedPartition = sharedPart;
      const newSlot = {
        id: newSlotId, sourceGoogleId: cand.id, name: cand.name || candEmail.split('@')[0], email: candEmail,
        sharedPartition: sharedPart, category: platform === 'flow' ? 'Google号' : (platform === 'elevenlabs' ? 'ElevenLabs免费号' : '免费号'),
        cooldownHours: 24, status: 'auth_needed', loginNote: '从谷歌公用池调取自动登录中...', cooldownUntil: 0, usedCount: 0
      };
      const credRes = await window.deskAPI?.vaultGetCredForLogin?.({ id: cand.id });
      if (credRes && credRes.ok && credRes.cred) {
        await window.deskAPI?.vaultSaveCred?.({
          id: newSlotId, platform, name: newSlot.name,
          email: credRes.cred.email, password: credRes.cred.password, twoFactorSecret: credRes.cred.twoFactorSecret || ''
        });
      }
      if (!cand.lastPulledAt || typeof cand.lastPulledAt !== 'object') cand.lastPulledAt = {};
      cand.lastPulledAt[platform] = Date.now();
      cand.lastPulledAt.any = Date.now();
      targetPool.push(newSlot);
      await persist();
      await refreshVaultStateUI();
      renderComputePoolView();
      const loginRes = await autoLoginSingleSlot(platform, newSlot);
      if (loginRes && !loginRes.ok && /封禁|suspended|disabled|unusual|无权|no access/i.test(String(loginRes.reason || ''))) {
        newSlot.status = 'banned';
        newSlot.disabled = true;
        window.markGoogleMasterBanned(cand, platform, loginRes.reason);
        await persist();
        renderComputePoolView();
      }
      if (typeof window.__veloxRefreshElevenLabsAccounts === 'function') window.__veloxRefreshElevenLabsAccounts();
      return { ok: Boolean(loginRes?.ok), slot: newSlot, error: loginRes?.reason || '' };
    };

    setInterval(() => {
      const pane = document.getElementById('paneChPool');
      if (pane && !pane.classList.contains('hidden')) {
        renderComputePoolView();
      }
    }, 30000);

    document.getElementById('cpPullFromGooglePoolBtn')?.addEventListener('click', async () => {
      const plat = cpActiveTab === 'flow' ? 'flow' : (cpActiveTab === 'elevenlabs' ? 'elevenlabs' : 'chatgpt');
      showToast(`📥 正在从谷歌公用池调取一个备选号登录 ${plat}...`, 3500);
      const r = await window.pullAccountFromGooglePublicPool(plat);
      if (r && r.ok) showToast(`✅ 已成功从谷歌公用池调取「${r.slot?.name}」登录并保存至 ${plat} 专属号池！`, 4500);
      else showToast(`⚠️ ${r?.error || '调取失败'}`, 4500);
    });
    document.getElementById('cpAddSlotBtn')?.addEventListener('click', async () => {
      if (cpActiveTab === 'unified') {
        if (!Array.isArray(state.googlePublicPool)) state.googlePublicPool = [];
        const n = state.googlePublicPool.length + 1;
        state.googlePublicPool.push({ id: `gpub_${Date.now()}`, name: `谷歌母号#${n}`, category: '谷歌公用母号', status: 'available', usedCount: 0, enrolledIn: {} });
      } else if (cpActiveTab === 'elevenlabs') {
        if (!Array.isArray(state.elevenlabsPool)) state.elevenlabsPool = [];
        const n = state.elevenlabsPool.length + 1;
        state.elevenlabsPool.push({ id: `elpool_${Date.now()}`, name: `ElevenLabs号#${n}`, category: 'ElevenLabs免费号', status: 'available', usedCount: 0 });
      } else if (cpActiveTab === 'flow') {
        if (!state.flowBridge) state.flowBridge = { pool: [] };
        if (!Array.isArray(state.flowBridge.pool)) state.flowBridge.pool = [];
        const n = state.flowBridge.pool.length + 1;
        state.flowBridge.pool.push({ id: `fpool_${Date.now()}`, name: `Flow号#${n}`, category: 'Google号', status: 'available', usedCount: 0 });
      } else {
        if (!state.chatgptBridge) state.chatgptBridge = { pool: [] };
        if (!Array.isArray(state.chatgptBridge.pool)) state.chatgptBridge.pool = [];
        const n = state.chatgptBridge.pool.length + 1;
        state.chatgptBridge.pool.push({ id: `pool_${Date.now()}`, name: `ChatGPT号#${n}`, category: '免费号', status: 'available', usedCount: 0 });
      }
      await persist();
      renderComputePoolView();
      if (typeof showToast === 'function') showToast('✅ 已新增独立算力槽位');
    });
    document.getElementById('cpBatchImportBtn')?.addEventListener('click', () => {
      openPoolBatchImportFor(cpActiveTab || 'chatgpt', 'creds');
    });
    let cpHealthCheckBusy = false;
    async function runRealPoolHealthCheck(platform, subsetSlots = null) {
      if (cpHealthCheckBusy) return showToast('⏳ 正在检测账号状态，请稍候...');
      const isGpt = platform === 'chatgpt';
      const isEl = platform === 'elevenlabs';
      const pool = isEl ? (state?.elevenlabsPool || []) : (isGpt ? (state?.chatgptBridge?.pool || []) : (state?.flowBridge?.pool || []));
      const busySet = platform === 'flow' ? flowPoolBusyIds : poolBusyIds;
      const targets = Array.isArray(subsetSlots) ? subsetSlots : pool;
      if (targets.length === 0) {
        showToast(`当前 ${isGpt ? 'ChatGPT' : 'Google Flow'} 号池为空`);
        return;
      }

      cpHealthCheckBusy = true;
      const prog = document.getElementById('cpAutoLoginProgress');
      const hcBtn = document.getElementById('cpHealthCheckBtn');
      if (hcBtn) hcBtn.disabled = true;
      if (prog) prog.classList.remove('hidden');

      const now = Date.now();
      let okCnt = 0;
      let badCnt = 0;
      let coolCnt = 0;
      let skipCnt = 0;

      try {
        for (let i = 0; i < targets.length; i += 1) {
          const p = targets[i];
          if (!p) continue;
          if (busySet.has(p.id) || cpAutoLoginSlotId === p.id) {
            skipCnt += 1;
            continue;
          }
          if (p.status === 'cooldown' && (!p.cooldownUntil || p.cooldownUntil <= now)) {
            p.status = 'available';
            p.cooldownUntil = 0;
          }
          if (prog) prog.textContent = `🩺 正在检测 (${i + 1}/${targets.length})：${p.name}`;

          const partName = p.sharedPartition || (platform === 'flow' ? getFlowPoolPartition(p.id) : getPoolPartition(p.id));
          const res = await window.deskAPI?.vaultCheckSlotHealth?.({ platform, partitionName: partName });
          p.lastCheckedAt = Date.now();

          if (res && isEl) {
            if (Number.isFinite(Number(res.remainingChars))) p.elevenRemainingChars = Number(res.remainingChars);
            if (Number.isFinite(Number(res.charLimit))) p.elevenCharLimit = Number(res.charLimit);
            if (Number(res.nextResetUnix) > 0) p.elevenNextResetUnix = Number(res.nextResetUnix);
          }
          if (res && platform === 'flow') {
            if (res.flowCredits !== undefined && res.flowCredits !== null && Number.isFinite(Number(res.flowCredits))) {
              p.flowCredits = Number(res.flowCredits);
            }
            if (Number(res.nextRefreshAt) > Date.now()) {
              p.flowRefreshAt = Number(res.nextRefreshAt);
            }
          }
          if (res && res.ok && res.healthy) {
            if (res.email && !p.email) p.email = res.email;
            if (p.cooldownUntil && p.cooldownUntil > Date.now()) {
              p.status = 'cooldown';
              p.loginNote = res.reason || '在线（冷却中）';
              coolCnt += 1;
            } else {
              p.status = 'available';
              p.elevenBlocked = false;
              p.loginNote = res.reason || '在线可用';
              okCnt += 1;
            }
          } else if (res && res.code === 'quota_exceeded') {
            p.status = 'cooldown';
            const resetMs = Number(res.nextRefreshAt || 0) > Date.now() ? Number(res.nextRefreshAt) : (Number(res.nextResetUnix || 0) * 1000);
            p.cooldownUntil = resetMs > Date.now() ? resetMs : (Date.now() + 24 * 3600 * 1000);
            p.loginNote = res.reason || '额度已用完（冷却中）';
            if (typeof window.markGoogleMasterCooling === 'function') window.markGoogleMasterCooling(p, platform, p.cooldownUntil, p.loginNote, { flowCredits: p.flowCredits, elevenRemainingChars: p.elevenRemainingChars });
            coolCnt += 1;
          } else if (res && (res.code === 'banned' || res.isBanned)) {
            p.status = 'banned';
            p.disabled = true;
            if (isEl) p.elevenBlocked = true;
            p.loginNote = res.reason || '账号已封禁/风控';
            if (typeof window.markGoogleMasterBanned === 'function') window.markGoogleMasterBanned(p, platform, res.reason);
            badCnt += 1;
          } else {
            p.status = 'auth_needed';
            // 若原本已有更具体的失败原因（如密码错误/邮箱不存在），保留它；否则写入实时检测原因
            const oldNote = String(p.loginNote || '');
            const keepFatal = /密码错误|不存在|安全码|手机|2FA|无权/.test(oldNote);
            if (!keepFatal) {
              p.loginNote = res?.reason || '未登录或会话已失效';
            }
            badCnt += 1;
          }
          renderComputePoolView();
        }
        await persist();
        if (isGpt && typeof renderBridgePoolList === 'function') renderBridgePoolList();
        if (!isGpt && typeof renderFlowPoolList === 'function') renderFlowPoolList();
        renderComputePoolView();
        showToast(
          `🩺 检测完成：正常可用 ${okCnt} 个，异常/未登录 ${badCnt} 个，冷却 ${coolCnt} 个${skipCnt ? `，运行中跳过 ${skipCnt} 个` : ''}${badCnt > 0 ? '（可点「🗑️ 删除异常号」一键清理）' : ''}`,
          5200
        );
      } finally {
        cpHealthCheckBusy = false;
        if (hcBtn) hcBtn.disabled = false;
        if (prog && !cpAutoLoginRunning) prog.classList.add('hidden');
      }
    }
    window.__veloxRunRealPoolHealthCheck = runRealPoolHealthCheck;

    document.getElementById('cpHealthCheckBtn')?.addEventListener('click', () => {
      const plat = cpActiveTab === 'unified' ? 'flow' : (cpActiveTab || 'chatgpt');
      runRealPoolHealthCheck(plat, cpActiveTab === 'unified' ? (state.googlePublicPool || []) : null);
    });

    // 🗑️ 一键删除异常 / 问题账号弹窗 (#cpBadCleanupModal)
    const bcModal = document.getElementById('cpBadCleanupModal');
    let bcCandidates = [];

    const collectBadSlotsForActivePool = () => {
      const isGpt = cpActiveTab === 'chatgpt';
      const pool = cpActiveTab === 'unified'
        ? (state.googlePublicPool || [])
        : (cpActiveTab === 'elevenlabs' ? (state.elevenlabsPool || []) : (cpActiveTab === 'flow' ? (state?.flowBridge?.pool || []) : (state?.chatgptBridge?.pool || [])));
      const busySet = cpActiveTab === 'flow' ? flowPoolBusyIds : poolBusyIds;
      const includeDisabled = Boolean(document.getElementById('cpBcIncludeDisabledChk')?.checked);
      return pool
        .filter((p) => {
          if (!p || busySet.has(p.id) || cpAutoLoginSlotId === p.id) return false;
          if (p.status === 'auth_needed' || p.status === 'login_failed') return true;
          if (includeDisabled && p.disabled) return true;
          return false;
        })
        .map((p) => ({
          id: p.id,
          name: p.name || '未命名',
          email: p.email || cpVaultState?.metaMap?.[p.id]?.email || '',
          reason: p.disabled ? '已停用' : (p.loginNote || '需验证 / 登录失败'),
          checked: true
        }));
    };

    const renderBadCleanupModalList = () => {
      const box = document.getElementById('cpBcList');
      const badge = document.getElementById('cpBcCountBadge');
      const confirmBtn = document.getElementById('cpBcConfirmBtn');
      const selCnt = bcCandidates.filter((x) => x.checked).length;
      if (badge) badge.textContent = `${bcCandidates.length} 个异常`;
      if (confirmBtn) confirmBtn.textContent = `🗑️ 确认一键删除勾选账号 (${selCnt})`;
      if (!box) return;
      if (bcCandidates.length === 0) {
        box.innerHTML = '<div class="muted" style="padding:18px;text-align:center;">🎉 当前号池没有异常或问题账号！</div>';
        return;
      }
      box.innerHTML = bcCandidates
        .map(
          (item, idx) => `
        <label class="batch-row" style="cursor:pointer;">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <input type="checkbox" data-bc-idx="${idx}" ${item.checked ? 'checked' : ''} />
            <div style="min-width:0;">
              <div><b>${escapeHtml(item.name)}</b> ${item.email ? `<span class="muted">(${escapeHtml(item.email)})</span>` : ''}</div>
              <div style="font-size:11px;color:#fca5a5;">原因：${escapeHtml(item.reason)}</div>
            </div>
          </div>
        </label>`
        )
        .join('');
      box.querySelectorAll('[data-bc-idx]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const i = Number(chk.getAttribute('data-bc-idx'));
          if (bcCandidates[i]) bcCandidates[i].checked = chk.checked;
          const cnt = bcCandidates.filter((x) => x.checked).length;
          if (confirmBtn) confirmBtn.textContent = `🗑️ 确认一键删除勾选账号 (${cnt})`;
        });
      });
    };

    document.getElementById('cpDeleteBadBtn')?.addEventListener('click', () => {
      bcCandidates = collectBadSlotsForActivePool();
      if (bcCandidates.length === 0) {
        showToast('🎉 当前没有标记为异常/停用的账号（可先点「🩺 检测账号状态」筛查一遍）', 4000);
        return;
      }
      renderBadCleanupModalList();
      bcModal?.classList.remove('hidden');
    });
    document.getElementById('cpBcIncludeDisabledChk')?.addEventListener('change', () => {
      bcCandidates = collectBadSlotsForActivePool();
      renderBadCleanupModalList();
    });
    document.getElementById('cpBcToggleAllBtn')?.addEventListener('click', () => {
      const anyOff = bcCandidates.some((x) => !x.checked);
      bcCandidates.forEach((x) => { x.checked = anyOff; });
      renderBadCleanupModalList();
    });
    document.getElementById('cpBcCloseBtn')?.addEventListener('click', () => bcModal?.classList.add('hidden'));
    document.getElementById('cpBcCancelBtn')?.addEventListener('click', () => bcModal?.classList.add('hidden'));
    document.getElementById('cpBcConfirmBtn')?.addEventListener('click', async () => {
      const chosenIds = bcCandidates.filter((x) => x.checked).map((x) => x.id);
      if (chosenIds.length === 0) return showToast('⚠️ 请至少勾选 1 个要删除的账号');

      const isGpt = cpActiveTab === 'chatgpt';
      const busySet = isGpt ? poolBusyIds : flowPoolBusyIds;
      const safeIds = chosenIds.filter((id) => !busySet.has(id) && cpAutoLoginSlotId !== id);
      const idSet = new Set(safeIds);
      const partitionsToPurge = [];

      for (const id of safeIds) {
        partitionsToPurge.push(isGpt ? getPoolPartition(id) : getFlowPoolPartition(id));
        const wvMap = isGpt ? chatgptWebviewMap : flowWebviewMap;
        const wvKey = isGpt ? `pool_${id}` : `flow_pool_${id}`;
        if (wvMap.has(wvKey)) {
          const ent = wvMap.get(wvKey);
          try { if (ent?.el?.parentNode) ent.el.parentNode.removeChild(ent.el); } catch (_) {}
          wvMap.delete(wvKey);
        }
      }

      if (cpActiveTab === 'unified') state.googlePublicPool = (state.googlePublicPool || []).filter((p) => !idSet.has(p.id));
      else if (cpActiveTab === 'elevenlabs') state.elevenlabsPool = (state.elevenlabsPool || []).filter((p) => !idSet.has(p.id));
      else if (cpActiveTab === 'flow') state.flowBridge.pool = (state.flowBridge.pool || []).filter((p) => !idSet.has(p.id));
      else state.chatgptBridge.pool = (state.chatgptBridge.pool || []).filter((p) => !idSet.has(p.id));
      if (typeof window.__veloxRefreshElevenLabsAccounts === 'function') window.__veloxRefreshElevenLabsAccounts();

      await window.deskAPI?.vaultDeleteCreds?.({ ids: safeIds });
      await window.deskAPI?.vaultPurgePartitions?.({ partitions: partitionsToPurge });
      await refreshVaultStateUI();
      await persist();
      if (isGpt && typeof renderBridgePoolList === 'function') renderBridgePoolList();
      if (!isGpt && typeof renderFlowPoolList === 'function') renderFlowPoolList();
      renderComputePoolView();
      bcModal?.classList.add('hidden');
      showToast(`🗑️ 已一键删除 ${safeIds.length} 个异常账号并清理其加密账密与会话缓存`, 4500);
    });

    document.getElementById('cpRecoverAllBtn')?.addEventListener('click', async () => {
      const isGpt = cpActiveTab === 'chatgpt';
      const pool = cpActiveTab === 'unified'
        ? (state.googlePublicPool || [])
        : (cpActiveTab === 'elevenlabs' ? (state.elevenlabsPool || []) : (cpActiveTab === 'flow' ? (state?.flowBridge?.pool || []) : (state?.chatgptBridge?.pool || [])));
      pool.forEach((p) => {
        p.status = 'available';
        p.cooldownUntil = 0;
        p.disabled = false;
      });
      await persist();
      if (isGpt && typeof renderBridgePoolList === 'function') renderBridgePoolList();
      if (!isGpt && typeof renderFlowPoolList === 'function') renderFlowPoolList();
      renderComputePoolView();
      if (typeof showToast === 'function') showToast(`🔄 已将当前 ${isGpt ? 'ChatGPT' : 'Google Flow'} 号池全部账号恢复为可用状态`);
    });
    document.getElementById('cpClearAllBtn')?.addEventListener('click', async () => {
      const busySet = cpActiveTab === 'flow' ? flowPoolBusyIds : poolBusyIds;
      const pool = cpActiveTab === 'unified'
        ? (state.googlePublicPool || [])
        : (cpActiveTab === 'elevenlabs' ? (state.elevenlabsPool || []) : (cpActiveTab === 'flow' ? (state.flowBridge.pool || []) : (state.chatgptBridge.pool || [])));
      const deletable = pool.filter((p) => !busySet.has(p.id) && cpAutoLoginSlotId !== p.id);
      const keptBusy = pool.length - deletable.length;
      if (deletable.length === 0) {
        showToast(keptBusy > 0 ? `🛡️ 当前 ${keptBusy} 个账号正在工作中，无法清空` : '当前号池已为空');
        return;
      }
      const msg = `确定清空当前 ${isGpt ? 'ChatGPT' : 'Google Flow'} 号池中的 ${deletable.length} 个空闲槽位及其加密账密？` + (keptBusy > 0 ? `\n（正在运行的 ${keptBusy} 个槽位将被自动保留）` : '');
      if (!confirm(msg)) return;
      const delIds = deletable.map((p) => p.id);
      if (isGpt) state.chatgptBridge.pool = pool.filter((p) => !delIds.includes(p.id));
      else state.flowBridge.pool = pool.filter((p) => !delIds.includes(p.id));
      await window.deskAPI?.vaultDeleteCreds?.({ ids: delIds });
      await refreshVaultStateUI();
      await persist();
      renderComputePoolView();
      if (isGpt && typeof renderBridgePoolList === 'function') renderBridgePoolList();
      if (!isGpt && typeof renderFlowPoolList === 'function') renderFlowPoolList();
      showToast(`🧹 已清空 ${delIds.length} 个槽位${keptBusy > 0 ? `（保留运行中 ${keptBusy} 个）` : ''}`);
    });

    // ===== 🔐 v0.16.52 三轨导入窗（账密+2FA / KeePass / Cookie）、密码库安全中心、单槽位账密编辑 & 自动登录事件绑定 =====
    refreshVaultStateUI().then(() => renderComputePoolView());
    if (window.deskAPI?.onVaultLoginProgress) {
      window.deskAPI.onVaultLoginProgress(({ id, step }) => {
        const all = [...(state?.chatgptBridge?.pool || []), ...(state?.flowBridge?.pool || [])];
        const hit = all.find((x) => x.id === id);
        if (hit && step && (cpAutoLoginRunning || cpAutoLoginSlotId === id)) {
          hit.loginNote = step;
          updateCpSlotNoteInPlace(id, hit.name, step);
        }
      });
    }

    document.getElementById('cpSearchInput')?.addEventListener('input', (e) => {
      cpSearchText = e.target.value || '';
      renderComputePoolView();
    });
    document.getElementById('cpAutoLoginAllBtn')?.addEventListener('click', async () => {
      const isGpt = cpActiveTab === 'chatgpt';
      const pool = cpActiveTab === 'unified'
        ? (state.googlePublicPool || [])
        : (cpActiveTab === 'elevenlabs' ? (state.elevenlabsPool || []) : (cpActiveTab === 'flow' ? (state?.flowBridge?.pool || []) : (state?.chatgptBridge?.pool || [])));
      const busySet = isGpt ? poolBusyIds : flowPoolBusyIds;
      const now = Date.now();
      let targets = pool.filter((p) => !p.disabled && !busySet.has(p.id) && p.status !== 'banned' && !p.elevenBlocked && !(p.cooldownUntil && p.cooldownUntil > now) && (p.status === 'auth_needed' || p.status === 'unverified'));
      if (targets.length === 0) {
        targets = pool.filter((p) => !p.disabled && !busySet.has(p.id) && !(p.cooldownUntil && p.cooldownUntil > now));
      }
      await runBatchAutoLoginForSlots(isGpt ? 'chatgpt' : 'flow', targets);
    });
    document.getElementById('cpStopAutoLoginBtn')?.addEventListener('click', async () => {
      await forceStopAllAutoLogin();
      showToast('⏹ 已强制停止自动登录并释放队列，现在可随时测试其他账号', 3500);
    });

    // 3-Tab Unified Importer switcher
    const switchPoolImportTab = (tab) => {
      const defs = [
        ['creds', 'piTabCredsBtn', 'piPaneCreds'],
        ['keepass', 'piTabKeepassBtn', 'piPaneKeepass'],
        ['cookie', 'piTabCookieBtn', 'piPaneCookie']
      ];
      for (const [k, btnId, paneId] of defs) {
        const b = document.getElementById(btnId);
        const p = document.getElementById(paneId);
        if (b) b.className = k === tab ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';
        if (p) {
          p.classList.toggle('hidden', k !== tab);
          p.style.display = k === tab ? 'flex' : 'none';
        }
      }
    };
    window.__veloxSwitchPoolImportTab = switchPoolImportTab;
    document.getElementById('piTabCredsBtn')?.addEventListener('click', () => switchPoolImportTab('creds'));
    document.getElementById('piTabKeepassBtn')?.addEventListener('click', () => switchPoolImportTab('keepass'));
    document.getElementById('piTabCookieBtn')?.addEventListener('click', () => switchPoolImportTab('cookie'));
    document.getElementById('poolImportXCloseBtn')?.addEventListener('click', () => poolBatchImportModal?.classList.add('hidden'));
    document.getElementById('piCredCancelBtn')?.addEventListener('click', () => poolBatchImportModal?.classList.add('hidden'));
    document.getElementById('piKpCancelBtn')?.addEventListener('click', () => poolBatchImportModal?.classList.add('hidden'));

    // Helper: import parsed credential items into target pool + encrypted vault (dedupe by email!)
    async function commitCredItemsIntoPool(items, { prefix = '', category = '免费号', cooldownHours = 24, overwrite = false, autoLogin = true } = {}) {
      await refreshVaultStateUI();
      if (cpVaultState.locked) {
        showToast('🔒 本地加密密码库已锁定，请先解锁再导入账密', 3800);
        document.getElementById('cpVaultSecBtn')?.click();
        return;
      }
      const isUnified = poolImportTarget === 'unified';
      const isEleven = poolImportTarget === 'elevenlabs';
      const isFlow = poolImportTarget === 'flow';
      const platform = isUnified ? 'google' : (isEleven ? 'elevenlabs' : (isFlow ? 'flow' : 'chatgpt'));
      if (!Array.isArray(state.googlePublicPool)) state.googlePublicPool = [];
      if (!Array.isArray(state.elevenlabsPool)) state.elevenlabsPool = [];
      const targetPoolArr = isUnified
        ? state.googlePublicPool
        : (isEleven ? state.elevenlabsPool : (isFlow ? (state.flowBridge.pool = state.flowBridge.pool || []) : (state.chatgptBridge.pool = state.chatgptBridge.pool || [])));
      const bridgeObj = { pool: targetPoolArr };
      const existingByEmail = new Map();
      bridgeObj.pool.forEach((p) => {
        const em = String(p.email || cpVaultState.metaMap?.[p.id]?.email || '').trim().toLowerCase();
        if (em) existingByEmail.set(em, p);
      });

      let added = 0;
      let updated = 0;
      let skipped = 0;
      const loginQueueSlots = [];
      const baseTs = Date.now();
      let seq = bridgeObj.pool.length + 1;

      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        const em = String(it.email || '').trim().toLowerCase();
        if (!em || !it.password) continue;
        let slot = existingByEmail.get(em);
        if (slot) {
          if (!overwrite) {
            skipped += 1;
            continue;
          }
          slot.email = em;
          slot.category = category || slot.category || '免费号';
          slot.cooldownHours = Number(cooldownHours) || slot.cooldownHours || 24;
          updated += 1;
        } else {
          const cleanPrefix = String(prefix || '').trim();
          const slotName = cleanPrefix
            ? `${cleanPrefix}${seq++}`
            : (it.title || em.split('@')[0].slice(0, 22) || `${isFlow ? 'Flow' : 'GPT'}-${seq++}`);
          const sid = `${isFlow ? 'fp' : 'p'}${baseTs}_${i}`;
          const isGmailSlot = /@(gmail|googlemail)\.com$/i.test(em);
          slot = {
            id: sid,
            name: slotName,
            email: em,
            sharedPartition: isGmailSlot ? `persist:google_master_${sid}` : '',
            platforms: { chatgpt: true, flow: isGmailSlot || isFlow, elevenlabs: isGmailSlot },
            category: category || (isFlow ? 'Google号' : '免费号'),
            cooldownHours: Number(cooldownHours) || 24,
            status: 'auth_needed',
            loginNote: autoLogin ? '待自动登录' : '已存账密，点自动登录',
            cooldownUntil: 0,
            usedCount: 0
          };
          bridgeObj.pool.push(slot);
          existingByEmail.set(em, slot);
          added += 1;
        }

        const saveRes = await window.deskAPI?.vaultSaveCred?.({
          id: slot.id,
          platform,
          name: slot.name,
          email: em,
          password: it.password,
          twoFactorSecret: it.twoFactorCode || ''
        });
        if (saveRes && saveRes.ok) {
          loginQueueSlots.push(slot);
        }
      }

      await refreshVaultStateUI();
      await persist();
      if (isFlow && typeof renderFlowPoolList === 'function') renderFlowPoolList();
      if (!isFlow && typeof renderBridgePoolList === 'function') renderBridgePoolList();
      renderComputePoolView();
      poolBatchImportModal?.classList.add('hidden');
      showToast(`🔐 导入完成：新增 ${added} 个，更新 ${updated} 个，去重跳过 ${skipped} 个`, 4500);

      if (isUnified) {
        loginQueueSlots.forEach((s) => { s.status = 'available'; s.loginNote = '谷歌公用池备选母号（补号时自动登录）'; if (!s.enrolledIn) s.enrolledIn = {}; });
        await persist();
        renderComputePoolView();
      } else if (autoLogin && loginQueueSlots.length > 0) {
        runBatchAutoLoginForSlots(platform, loginQueueSlots);
      }
    }

    // Tab 1: 账密 + 2FA 万能粘贴
    const renderCredParsePreview = async () => {
      const text = document.getElementById('piCredTextarea')?.value || '';
      const res = await window.deskAPI?.vaultParseAccountText?.({ text });
      const box = document.getElementById('piCredPreview');
      const items = res && res.ok ? (res.items || []) : [];
      if (box) {
        if (items.length === 0) {
          box.innerHTML = '<div class="muted">未识别到有效「邮箱 + 密码」行，请检查格式（支持 ---- / Tab / | / ; / , 分隔）。</div>';
        } else {
          box.innerHTML = `<div style="font-size:11.5px;color:#86efac;margin-bottom:4px;">✅ 共解析 ${items.length} 个去重账号（含 2FA 密钥 ${res.withOtp || 0} 个）</div>` +
            items.map((it, idx) => `<div class="batch-row"><div><b>#${idx + 1}</b> ${it.title ? `[${escapeHtml(it.title)}] ` : ''}${escapeHtml(it.email)}</div><div class="muted">密码已识别 · ${it.twoFactorCode ? '🛡️ 含 2FA' : '无 2FA'}</div></div>`).join('');
        }
      }
      return items;
    };
    document.getElementById('piCredPreviewBtn')?.addEventListener('click', () => renderCredParsePreview());
    document.getElementById('piCredFileInput')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const ta = document.getElementById('piCredTextarea');
        if (ta) ta.value = String(r.result || '');
        renderCredParsePreview();
      };
      r.readAsText(f, 'utf-8');
      e.target.value = '';
    });
    document.getElementById('piCredConfirmBtn')?.addEventListener('click', async () => {
      const items = await renderCredParsePreview();
      if (items.length === 0) return showToast('⚠️ 未解析到有效账号');
      await commitCredItemsIntoPool(items, {
        prefix: document.getElementById('piCredPrefixInput')?.value || '',
        category: document.getElementById('piCredCatSelect')?.value || '免费号',
        cooldownHours: parseFloat(document.getElementById('piCredCooldownInput')?.value || '24') || 24,
        overwrite: Boolean(document.getElementById('piCredOverwriteChk')?.checked),
        autoLogin: Boolean(document.getElementById('piCredAutoLoginChk')?.checked)
      });
    });

    // Tab 2: KeePass (.kdbx / .xml) 本机解密导入 & 导出
    let kpFileState = { fileName: '', fileBase64: '', keyfileBase64: '', parsedItems: [] };
    const u8ToBase64 = (u8) => {
      let s = '';
      const CHUNK = 0x8000;
      for (let i = 0; i < u8.length; i += CHUNK) s += String.fromCharCode.apply(null, u8.subarray(i, i + CHUNK));
      return btoa(s);
    };
    const loadKpSelectedFile = async (f) => {
      if (!f) return;
      if (/\.csv$/i.test(f.name)) {
        showToast('⚠️ 安全提示：KeePass 通道不支持明文 CSV，请使用 .kdbx 或 .xml（或切到「账密+2FA」标签粘贴）', 4500);
        return;
      }
      const buf = new Uint8Array(await f.arrayBuffer());
      kpFileState.fileName = f.name;
      kpFileState.fileBase64 = u8ToBase64(buf);
      kpFileState.parsedItems = [];
      const lbl = document.getElementById('piKpFileLabel');
      if (lbl) lbl.innerHTML = `✅ 已载入：<b>${escapeHtml(f.name)}</b>（${Math.round(buf.length / 1024)} KB），输入密码后点右侧「🔓 本机解密读取」`;
      if (/\.xml$/i.test(f.name)) {
        document.getElementById('piKpDecryptBtn')?.click();
      }
    };
    document.getElementById('piKpFileInput')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) loadKpSelectedFile(f);
    });
    document.getElementById('piKpKeyfileInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      const buf = new Uint8Array(await f.arrayBuffer());
      kpFileState.keyfileBase64 = u8ToBase64(buf);
      const nm = document.getElementById('piKpKeyfileName');
      if (nm) nm.textContent = `🗝️ ${f.name}`;
    });
    const kpDropZone = document.getElementById('piKpDropZone');
    kpDropZone?.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes?.('Files')) { e.preventDefault(); kpDropZone.style.borderColor = '#4ade80'; }
    });
    kpDropZone?.addEventListener('dragleave', () => { kpDropZone.style.borderColor = 'rgba(56,189,248,0.45)'; });
    kpDropZone?.addEventListener('drop', (e) => {
      e.preventDefault();
      kpDropZone.style.borderColor = 'rgba(56,189,248,0.45)';
      const f = e.dataTransfer?.files?.[0];
      if (f) loadKpSelectedFile(f);
    });

    const renderKpPreviewList = () => {
      const box = document.getElementById('piKpPreview');
      if (!box) return;
      if (!kpFileState.parsedItems.length) {
        box.innerHTML = '<div class="muted">未解析到有效账号条目（已自动跳过回收站与历史旧密码）。</div>';
        return;
      }
      box.innerHTML = `<div style="font-size:11.5px;color:#86efac;margin-bottom:4px;">🔓 本机解密成功：共 ${kpFileState.parsedItems.length} 个账号（含 2FA ${kpFileState.parsedItems.filter((x) => x.twoFactorCode).length} 个）</div>` +
        kpFileState.parsedItems.map((it, idx) => `
          <label class="batch-row" style="cursor:pointer;">
            <div style="display:flex;align-items:center;gap:6px;">
              <input type="checkbox" data-kp-idx="${idx}" ${it._checked !== false ? 'checked' : ''} />
              <span><b>#${idx + 1}</b> ${it.title ? `[${escapeHtml(it.title)}] ` : ''}${escapeHtml(it.email)}</span>
            </div>
            <div class="muted">${it.twoFactorCode ? '🛡️ 含 2FA' : '无 2FA'}</div>
          </label>`).join('');
      box.querySelectorAll('[data-kp-idx]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const i = Number(chk.getAttribute('data-kp-idx'));
          if (kpFileState.parsedItems[i]) kpFileState.parsedItems[i]._checked = chk.checked;
        });
      });
    };

    document.getElementById('piKpDecryptBtn')?.addEventListener('click', async () => {
      if (!kpFileState.fileBase64) return showToast('⚠️ 请先选择或拖入 .kdbx / .xml 文件');
      const box = document.getElementById('piKpPreview');
      if (box) box.innerHTML = '<div class="muted">⏳ 正在本机内存中解密 KeePass 数据库（Argon2 派生可能需要 1～3 秒）...</div>';
      const pw = document.getElementById('piKpPasswordInput')?.value || '';
      const res = await window.deskAPI?.vaultParseKeePassFile?.({
        fileName: kpFileState.fileName,
        fileBase64: kpFileState.fileBase64,
        password: pw,
        keyfileBase64: kpFileState.keyfileBase64
      });
      if (!res || !res.ok) {
        if (box) box.innerHTML = `<div style="color:#fca5a5;">❌ 解密失败：${escapeHtml(res?.error || '密码或密钥文件错误')}</div>`;
        return;
      }
      kpFileState.parsedItems = (res.items || []).map((x) => ({ ...x, _checked: true }));
      renderKpPreviewList();
      showToast(`🔓 成功从 ${kpFileState.fileName} 解密读取 ${kpFileState.parsedItems.length} 个账号`);
    });
    document.getElementById('piKpSelectAllBtn')?.addEventListener('click', () => {
      const anyUnchecked = kpFileState.parsedItems.some((x) => x._checked === false);
      kpFileState.parsedItems.forEach((x) => { x._checked = anyUnchecked; });
      renderKpPreviewList();
    });
    document.getElementById('piKpConfirmBtn')?.addEventListener('click', async () => {
      const chosen = kpFileState.parsedItems.filter((x) => x._checked !== false);
      if (chosen.length === 0) return showToast('⚠️ 请先解密文件并勾选至少 1 个账号');
      await commitCredItemsIntoPool(chosen, {
        prefix: '',
        category: document.getElementById('piKpCatSelect')?.value || '免费号',
        cooldownHours: parseFloat(document.getElementById('piKpCooldownInput')?.value || '24') || 24,
        overwrite: Boolean(document.getElementById('piKpOverwriteChk')?.checked),
        autoLogin: Boolean(document.getElementById('piKpAutoLoginChk')?.checked)
      });
    });
    document.getElementById('piKpExportBtn')?.addEventListener('click', () => {
      poolBatchImportModal?.classList.add('hidden');
      document.getElementById('cpVaultSecBtn')?.click();
    });

    // 🔐 密码库安全中心弹窗 (#vaultSecurityModal)
    const vsModal = document.getElementById('vaultSecurityModal');
    const renderVaultSecurityModal = async () => {
      await refreshVaultStateUI();
      const card = document.getElementById('vsStatusCard');
      const isPw = cpVaultState.mode === 'password';
      const isLocked = Boolean(cpVaultState.locked);
      if (card) {
        card.innerHTML = `
          <div><b>当前加密模式：</b>${isPw ? '<span style="color:#86efac;">🔒 主密码强加密（PBKDF2-SHA256 600,000 次 + AES-256-GCM）</span>' : '<span style="color:#fde68a;">🛡️ 自动解锁本地加密（系统 safeStorage + AES-256-GCM）</span>'}</div>
          <div><b>锁库状态：</b>${isLocked ? '<span style="color:#fca5a5;">已锁定（需输入主密码解锁后才可自动登录或导出）</span>' : '<span style="color:#4ade80;">已解锁就绪</span>'} · 已加密存储 <b>${cpVaultState.count || 0}</b> 条账号凭证</div>
          <div class="muted" style="font-size:11px;">隔离策略：账密独立存放于本地加密库文件，与 MCP / 本地 HTTP 接口完全物理隔离。</div>`;
      }
      const unlockPane = document.getElementById('vsUnlockPane');
      if (unlockPane) {
        unlockPane.classList.toggle('hidden', !isLocked);
        unlockPane.style.display = isLocked ? 'flex' : 'none';
      }
      const setPwRow = document.getElementById('vsSetPwRow');
      const remPwRow = document.getElementById('vsRemovePwRow');
      if (setPwRow) { setPwRow.classList.toggle('hidden', isPw); setPwRow.style.display = isPw ? 'none' : 'flex'; }
      if (remPwRow) { remPwRow.classList.toggle('hidden', !isPw || isLocked); remPwRow.style.display = (isPw && !isLocked) ? 'flex' : 'none'; }
    };

    document.getElementById('cpVaultSecBtn')?.addEventListener('click', async () => {
      document.getElementById('vsRecoveryBox')?.classList.add('hidden');
      await renderVaultSecurityModal();
      vsModal?.classList.remove('hidden');
    });
    document.getElementById('vsCloseBtn')?.addEventListener('click', () => vsModal?.classList.add('hidden'));
    document.getElementById('vsUnlockBtn')?.addEventListener('click', async () => {
      const pw = document.getElementById('vsUnlockPwInput')?.value || '';
      const r = await window.deskAPI?.vaultUnlock?.({ password: pw });
      if (!r || !r.ok) return showToast(`❌ ${r?.error || '解锁失败'}`, 3500);
      if (document.getElementById('vsUnlockPwInput')) document.getElementById('vsUnlockPwInput').value = '';
      await renderVaultSecurityModal();
      renderComputePoolView();
      showToast('🔓 密码库已解锁');
    });
    document.getElementById('vsRecResetBtn')?.addEventListener('click', async () => {
      const code = document.getElementById('vsRecCodeInput')?.value || '';
      const pw = document.getElementById('vsRecNewPwInput')?.value || '';
      const r = await window.deskAPI?.vaultResetWithRecovery?.({ code, password: pw });
      if (!r || !r.ok) return showToast(`❌ ${r?.error || '重置失败'}`, 3800);
      await renderVaultSecurityModal();
      renderComputePoolView();
      showToast('✅ 主密码已重置并解锁');
    });
    document.getElementById('vsEnableMasterPwBtn')?.addEventListener('click', async () => {
      const pw = document.getElementById('vsNewMasterPwInput')?.value || '';
      const r = await window.deskAPI?.vaultSetMasterPassword?.({ password: pw });
      if (!r || !r.ok) return showToast(`❌ ${r?.error || '设置失败'}`, 3800);
      if (document.getElementById('vsNewMasterPwInput')) document.getElementById('vsNewMasterPwInput').value = '';
      const box = document.getElementById('vsRecoveryBox');
      if (box && r.recoveryCode) {
        box.innerHTML = `<b>⚠️ 请立即抄写保存您的 24 位恢复码（仅展示这一次，忘记主密码时凭此找回）：</b><br/><code style="font-size:13.5px;user-select:all;color:#fff;">${escapeHtml(r.recoveryCode)}</code>`;
        box.classList.remove('hidden');
      }
      await renderVaultSecurityModal();
      showToast('🔒 已开启主密码强加密保护', 4200);
    });
    document.getElementById('vsDisableMasterPwBtn')?.addEventListener('click', async () => {
      const pw = document.getElementById('vsRemoveMasterPwInput')?.value || '';
      const r = await window.deskAPI?.vaultRemoveMasterPassword?.({ password: pw });
      if (!r || !r.ok) return showToast(`❌ ${r?.error || '切换失败'}`, 3800);
      if (document.getElementById('vsRemoveMasterPwInput')) document.getElementById('vsRemoveMasterPwInput').value = '';
      await renderVaultSecurityModal();
      showToast('🛡️ 已切回无感本地加密模式');
    });
    document.getElementById('vsExportKdbxBtn')?.addEventListener('click', async () => {
      const pw = document.getElementById('vsExportKdbxPwInput')?.value || '';
      const nameMap = {};
      (state?.chatgptBridge?.pool || []).forEach((p) => { nameMap[p.id] = p.name; });
      (state?.flowBridge?.pool || []).forEach((p) => { nameMap[p.id] = p.name; });
      const r = await window.deskAPI?.vaultExportKeePassFile?.({ password: pw, poolNameMap: nameMap });
      if (r && r.canceled) return;
      if (!r || !r.ok) return showToast(`❌ ${r?.error || '导出失败'}`, 4000);
      if (document.getElementById('vsExportKdbxPwInput')) document.getElementById('vsExportKdbxPwInput').value = '';
      showToast(`💾 已导出 ${r.count} 个账号至标准 KeePass 数据库：${r.filePath}`, 5000);
    });

    // ✏️ 单槽位账密 & 2FA 编辑弹窗 (#slotCredEditModal)
    let editingCredSlot = { platform: 'chatgpt', slot: null };
    const sceModal = document.getElementById('slotCredEditModal');
    window.__veloxOpenSlotCredModal = async (platform, slot) => {
      await refreshVaultStateUI();
      if (cpVaultState.locked) {
        showToast('🔒 密码库已锁定，请先解锁后再编辑账密', 3500);
        document.getElementById('cpVaultSecBtn')?.click();
        return;
      }
      editingCredSlot = { platform, slot };
      const meta = cpVaultState.metaMap?.[slot.id] || {};
      if (document.getElementById('sceTitle')) document.getElementById('sceTitle').textContent = `✏️ 编辑凭证 · ${slot.name}`;
      if (document.getElementById('sceNameInput')) document.getElementById('sceNameInput').value = slot.name || '';
      if (document.getElementById('sceCatSelect')) document.getElementById('sceCatSelect').value = slot.category || '免费号';
      if (document.getElementById('sceCooldownInput')) document.getElementById('sceCooldownInput').value = String(slot.cooldownHours || 24);
      if (document.getElementById('sceEmailInput')) document.getElementById('sceEmailInput').value = slot.email || meta.email || '';
      if (document.getElementById('scePasswordInput')) {
        document.getElementById('scePasswordInput').value = '';
        document.getElementById('scePasswordInput').placeholder = meta.hasPassword ? '已加密保存（留空保持原密码不变）' : '输入登录密码（AES-256-GCM 加密）';
      }
      if (document.getElementById('sceTotpInput')) {
        document.getElementById('sceTotpInput').value = '';
        document.getElementById('sceTotpInput').placeholder = meta.has2FA ? '已保存 2FA 密钥（留空不变，填新密钥则更新）' : '选填：Base32 密钥或 otpauth:// 链接';
      }
      if (document.getElementById('sceTotpPreview')) document.getElementById('sceTotpPreview').textContent = '';
      sceModal?.classList.remove('hidden');
    };
    document.getElementById('sceCloseBtn')?.addEventListener('click', () => sceModal?.classList.add('hidden'));
    document.getElementById('sceCancelBtn')?.addEventListener('click', () => sceModal?.classList.add('hidden'));
    document.getElementById('sceTestTotpBtn')?.addEventListener('click', async () => {
      const secret = (document.getElementById('sceTotpInput')?.value || '').trim();
      const payload = secret ? { secret } : { id: editingCredSlot.slot?.id };
      const r = await window.deskAPI?.vaultGetTotp?.(payload);
      const prev = document.getElementById('sceTotpPreview');
      if (prev) {
        prev.innerHTML = r && r.ok
          ? `<span style="color:#4ade80;">✅ 实时 6 位动态码：<b>${escapeHtml(r.code)}</b>（剩余 ${r.remainSec}s）</span>`
          : `<span style="color:#fca5a5;">❌ ${escapeHtml(r?.error || '无效 2FA 密钥')}</span>`;
      }
    });
    document.getElementById('sceSaveBtn')?.addEventListener('click', async () => {
      const { platform, slot } = editingCredSlot;
      if (!slot) return;
      const newName = (document.getElementById('sceNameInput')?.value || '').trim();
      if (newName) slot.name = newName;
      slot.category = document.getElementById('sceCatSelect')?.value || slot.category || '免费号';
      slot.cooldownHours = parseFloat(document.getElementById('sceCooldownInput')?.value || '24') || 24;
      const email = (document.getElementById('sceEmailInput')?.value || '').trim().toLowerCase();
      const password = document.getElementById('scePasswordInput')?.value || '';
      const twoFactorSecret = (document.getElementById('sceTotpInput')?.value || '').trim();
      if (email) slot.email = email;

      const r = await window.deskAPI?.vaultSaveCred?.({
        id: slot.id,
        platform,
        name: slot.name,
        email,
        password,
        twoFactorSecret
      });
      if (!r || !r.ok) return showToast(`❌ ${r?.error || '保存凭证失败'}`, 3800);
      await refreshVaultStateUI();
      await persist();
      if (platform === 'flow' && typeof renderFlowPoolList === 'function') renderFlowPoolList();
      if (platform === 'chatgpt' && typeof renderBridgePoolList === 'function') renderBridgePoolList();
      renderComputePoolView();
      sceModal?.classList.add('hidden');
      showToast(`💾 已加密保存「${slot.name}」的账号凭证`);
    });

    const extModal = document.getElementById('extensionsModal');
    document.getElementById('openExtensionsBtn')?.addEventListener('click', async () => {
      document.getElementById('v165SettingsDropdownMenu')?.classList.add('hidden');
      await renderExtensionsList();
      extModal?.classList.remove('hidden');
    });
    document.getElementById('extCloseBtn')?.addEventListener('click', () => extModal?.classList.add('hidden'));
    document.getElementById('extPickAddBtn')?.addEventListener('click', async () => {
      if (!window.deskAPI?.extensionsPickAndAdd) return;
      const scope = document.getElementById('extDefaultScopeSelect')?.value || 'all';
      const res = await window.deskAPI.extensionsPickAndAdd({ scope });
      if (res && res.ok) {
        await renderExtensionsList();
        if (typeof showToast === 'function') showToast(`🧩 已添加插件：${res.item.name}（新开窗口或重启生效）`, 4000);
      } else if (res && !res.canceled) {
        if (typeof showToast === 'function') showToast(`❌ ${res.error || '添加失败'}`, 4000);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(wireV1621, 1500));
  } else {
    setTimeout(wireV1621, 1500);
  }
})();

/* ============================================================================
 * 📦🎨🌐 Velo X v0.16.25: AI创作中心融合标签 + 免脚本双模式表格流水线 + 外接网页剪辑软件
 * ============================================================================ */
(function initV1625CreativeHubBatchAndEditors() {
  window._veloActiveCreativeTab = 'batchEngine';

  let batchState = {
    sourceMode: 'excel',
    excelFilePath: '',
    cloudSheetUrl: '',
    sheetTabName: '',
    defaultOutputDriveUrl: '',
    autoPollCloud: false,
    autoRunPending: false,
    onlyFetchPending: true,
    pollIntervalSec: 30,
    poolRouteMode: 'auto',
    defaultEngine: 'chatgpt',
    defaultRatio: '9:16',
    classifyByDateRequester: true,
    autoCleanEnabled: true,
    autoCleanHours: 24,
    serviceAccountEmail: '',
    hasServiceAccount: false,
    tasks: []
  };
  let activeFilter = 'all';
  let pollTimer = null;
  let cleanTimer = null;
  let isSyncingTable = false;
  let webEditorsList = [];

  function switchCreativeSubTab(tab) {
    window._veloActiveCreativeTab = tab || 'batchEngine';
    const panes = {
      batchEngine: document.getElementById('paneChBatch'),
      workbench: document.getElementById('paneChWorkbench'),
      elevenlabs: document.getElementById('paneChEleven'),
      computePool: document.getElementById('paneChPool')
    };
    const btns = {
      batchEngine: document.getElementById('chTabBatchBtn'),
      workbench: document.getElementById('chTabWorkbenchBtn'),
      elevenlabs: document.getElementById('chTabElevenBtn'),
      computePool: document.getElementById('chTabPoolBtn')
    };
    Object.keys(panes).forEach((k) => {
      const p = panes[k];
      const b = btns[k];
      const active = k === window._veloActiveCreativeTab;
      if (p) {
        p.classList.toggle('hidden', !active);
        p.style.display = active ? 'flex' : 'none';
      }
      if (b) {
        b.className = active ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';
      }
    });

    const badge = document.getElementById('chGlobalQueueBadge');
    if (badge) {
      const running = typeof activeDrawWorkers === 'number' ? activeDrawWorkers : 0;
      const waiting = Array.isArray(globalDrawQueue) ? globalDrawQueue.length : 0;
      badge.textContent = running > 0 || waiting > 0 ? `🔵 运行 ${running} / 排队 ${waiting}` : '🟢 算力池空闲';
    }

    if (window._veloActiveCreativeTab === 'computePool') {
      if (typeof window.renderVeloComputePoolView === 'function') window.renderVeloComputePoolView();
    } else if (window._veloActiveCreativeTab === 'workbench') {
      if (typeof window.refreshVeloWorkbenchHint === 'function') window.refreshVeloWorkbenchHint();
    } else {
      renderBatchView();
    }
  }
  window.switchVeloCreativeSubTab = switchCreativeSubTab;

  async function saveBatch() {
    if (!window.deskAPI?.batchSaveConfig) return;
    await window.deskAPI.batchSaveConfig(batchState);
  }

  function applySourceModeUI() {
    const m = batchState.sourceMode || 'excel';
    const btnMap = {
      excel: document.getElementById('beModeExcelBtn'),
      gsheet_sa: document.getElementById('beModeSaBtn'),
      csv: document.getElementById('beModeCsvBtn')
    };
    const paneMap = {
      excel: document.getElementById('bePanelExcel'),
      gsheet_sa: document.getElementById('bePanelSa'),
      csv: document.getElementById('bePanelCsv')
    };
    Object.keys(btnMap).forEach((k) => {
      if (btnMap[k]) btnMap[k].className = k === m ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';
      if (paneMap[k]) {
        paneMap[k].classList.toggle('hidden', k !== m);
        paneMap[k].style.display = k === m ? 'flex' : 'none';
      }
    });

    const saTxt = document.getElementById('beSaStatusText');
    const copyBtn = document.getElementById('beCopySaEmailBtn');
    const clrBtn = document.getElementById('beClearSaKeyBtn');
    if (saTxt) {
      if (batchState.hasServiceAccount && batchState.serviceAccountEmail) {
        saTxt.innerHTML = `✅ 服务账号已就绪：<code style="color:#4ade80;">${escapeHtml(batchState.serviceAccountEmail)}</code>`;
        copyBtn?.classList.remove('hidden');
        clrBtn?.classList.remove('hidden');
      } else {
        saTxt.textContent = '🔑 未导入 Google 服务账号密钥 (.json) — 导入后可免脚本直接读写原生谷歌表与上传云端';
        copyBtn?.classList.add('hidden');
        clrBtn?.classList.add('hidden');
      }
    }
  }

  function statusBadgeHtml(st) {
    if (st === 'draft') return '<span style="color:#94a3b8;font-weight:600;">⚪ 空白(未派单)</span>';
    if (st === 'pending') return '<span style="color:#fbbf24;font-weight:600;">🟡 待制作</span>';
    if (st === 'running') return '<span style="color:#38bdf8;font-weight:600;">🔵 制作中</span>';
    if (st === 'done') return '<span style="color:#4ade80;font-weight:600;">🟢 已完成</span>';
    return '<span style="color:#f87171;font-weight:600;">🔴 失败</span>';
  }

  function engineLabel(eng) {
    if (eng === 'flow_video') return '🌊 Flow号池 · 🎬 视频';
    if (eng === 'flow_image') return '🌊 Flow号池 · 🖼️ 图片';
    if (eng === 'chatgpt_video_unsupported') return '⚠️ ChatGPT不支持视频';
    return '🤖 ChatGPT号池 · 🖼️ 图片';
  }

  function renderBatchView() {
    const tasks = batchState.tasks || [];
    const cAll = tasks.length;
    const cPending = tasks.filter((t) => t.status === 'pending').length;
    const cRunning = tasks.filter((t) => t.status === 'running').length;
    const cDone = tasks.filter((t) => t.status === 'done').length;
    const cFailed = tasks.filter((t) => t.status === 'failed').length;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('beCountAll', String(cAll));
    setTxt('beCountPending', String(cPending));
    setTxt('beCountRunning', String(cRunning));
    setTxt('beCountDone', `${cDone} / ${cFailed}`);

    const filterNames = { all: '全部', pending: '待制作', running: '制作中', done: '已完成/失败' };
    setTxt('beTableTitle', `📋 任务队列明细（当前筛选：${filterNames[activeFilter] || '全部'}）`);

    if (!window.__veloxBeSelectedIds) window.__veloxBeSelectedIds = new Set();
    if (!window.__veloxBeSortMode) window.__veloxBeSortMode = 'running_top'; // 'running_top' | 'newest_first' | 'oldest_first'
    const beSelSet = window.__veloxBeSelectedIds;
    const sortMode = window.__veloxBeSortMode;
    const sortBtnEl = document.getElementById('beSortModeBtn');
    if (sortBtnEl) {
      const sortLabels = {
        running_top: '🔽 制作中置顶',
        newest_first: '🔽 最新在前',
        oldest_first: '🔼 顺序显示'
      };
      sortBtnEl.textContent = sortLabels[sortMode] || '🔽 制作中置顶';
    }

    const syncBeMultiUI = () => {
      const doneWithFile = (batchState.tasks || []).filter((x) => x.filePath);
      const selItems = doneWithFile.filter((x) => beSelSet.has(x.id));
      const bBtn = document.getElementById('beSendSelectedToPressBtn');
      if (bBtn) bBtn.textContent = `🎬 批量送压制 (${selItems.length})`;
      const allC = document.getElementById('beSelectAllDoneChk');
      if (allC) {
        allC.checked = doneWithFile.length > 0 && selItems.length === doneWithFile.length;
        allC.indeterminate = selItems.length > 0 && selItems.length < doneWithFile.length;
      }
    };

    const indexedFiltered = tasks
      .map((t, origIdx) => ({ t, origIdx }))
      .filter(({ t }) => {
        if (activeFilter === 'all') return true;
        if (activeFilter === 'done') return t.status === 'done' || t.status === 'failed';
        return t.status === activeFilter;
      });

    if (sortMode === 'running_top') {
      const stRank = { running: 0, pending: 1, failed: 2, done: 3 };
      indexedFiltered.sort((a, b) => {
        const ra = stRank[a.t.status] ?? 9;
        const rb = stRank[b.t.status] ?? 9;
        if (ra !== rb) return ra - rb;
        // 待制作按排队先后显示，其余（制作中/失败/已完成）按最新倒序显示在最上方
        if (a.t.status === 'pending') return a.origIdx - b.origIdx;
        return b.origIdx - a.origIdx;
      });
    } else if (sortMode === 'newest_first') {
      indexedFiltered.reverse();
    }

    const listEl = document.getElementById('beTaskList');
    if (!listEl) return;
    if (indexedFiltered.length === 0) {
      listEl.innerHTML = '<div class="muted" style="font-size:12px;padding:24px;text-align:center;">当前筛选下暂无任务</div>';
      syncBeMultiUI();
      return;
    }

    listEl.innerHTML = indexedFiltered
      .map(({ t, origIdx: idx }) => {
        const srcTag =
          t.source === 'excel'
            ? `<span class="badge" style="font-size:10px;background:rgba(74,222,128,0.16);color:#86efac;">📊 Excel${t.rowNumber ? ' #' + t.rowNumber : ''}</span>`
            : t.source === 'gsheet_sa' || t.source === 'csv' || t.source === 'cloud'
              ? `<span class="badge" style="font-size:10px;background:rgba(56,189,248,0.18);color:#7dd3fc;">☁️ 谷歌表${t.rowNumber ? ' #' + t.rowNumber : ''}</span>`
              : '<span class="badge" style="font-size:10px;">✍️ 手动</span>';
        const metaParts = [];
        if (t.dateStr) metaParts.push(t.dateStr);
        if (t.requester) metaParts.push(`👤 ${t.requester}`);
        if (t.refPath) metaParts.push('🖼️ 含垫图');
        if (t.targetDest) metaParts.push(t.targetDest.startsWith('http') ? '☁️ 指定云端目录' : `📁 ${t.targetDest}`);
        const metaHtml = metaParts.length > 0
          ? `<span class="muted" style="font-size:11px;">${escapeHtml(metaParts.join(' · '))}</span>`
          : '';
        const fnShow = t.filename || '(自动命名)';
        const noteIsUrl = t.note && /^https?:\/\//i.test(String(t.note).trim());
        const noteHtml = t.note
          ? (noteIsUrl
              ? `<div style="font-size:11px;margin-top:2px;word-break:break-all;">🔗 <a href="javascript:void(0)" data-be-note-link="${t.id}" style="color:#38bdf8;text-decoration:underline;">${escapeHtml(t.note)}</a></div>`
              : `<div style="color:${t.status === 'failed' ? '#fca5a5' : '#86efac'};font-size:11px;margin-top:2px;word-break:break-all;">${t.status === 'failed' ? '⚠️ ' : '📎 '}${escapeHtml(t.note)}</div>`)
          : '';
        const isCloudLink = t.uploadedDriveLink && /^https?:\/\//i.test(t.uploadedDriveLink);
        const isBeSel = Boolean(t.filePath && beSelSet.has(t.id));
        const borderCol = t.status === 'running'
          ? 'rgba(56,189,248,0.68)'
          : (isBeSel ? 'rgba(74,222,128,0.58)' : 'rgba(148,163,184,0.18)');
        return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:8px;background:rgba(30,41,59,0.58);border:1px solid ${borderCol};flex-wrap:wrap;">
          <div style="flex:1;min-width:290px;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${t.filePath ? `<input type="checkbox" data-be-sel="${t.id}" ${isBeSel ? 'checked' : ''} title="勾选此成片批量送去压制" />` : ''}
              <span class="muted" style="font-size:11px;">#${idx + 1}</span>
              ${srcTag}
              <span class="badge" style="font-size:10.5px;">${escapeHtml(engineLabel(t.engine))}${t.ratio ? ' · ' + escapeHtml(t.ratio) : ''}</span>
              <span style="font-size:12px;font-weight:600;">${escapeHtml(fnShow)}</span>
              ${metaHtml}
            </div>
            <div class="muted" style="font-size:11.5px;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:620px;" title="${escapeHtml(t.prompt)}">${escapeHtml(t.prompt)}</div>
            ${noteHtml}
          </div>
          <div style="min-width:102px;font-size:12px;">${statusBadgeHtml(t.status)}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
            ${t.status !== 'running' && t.status !== 'done' ? `
              <select data-be-eng="${t.id}" style="width:116px;font-size:11px;padding:3px 5px;" title="切换本条任务的调用号池与生成类型">
                <option value="chatgpt" ${t.engine === 'chatgpt' ? 'selected' : ''}>🤖 GPT · 图片</option>
                <option value="flow_image" ${t.engine === 'flow_image' ? 'selected' : ''}>🌊 Flow · 图片</option>
                <option value="flow_video" ${t.engine === 'flow_video' ? 'selected' : ''}>🌊 Flow · 视频</option>
              </select>` : ''}
            ${t.status === 'pending' || t.status === 'failed' || t.status === 'draft' ? `<button type="button" class="btn-primary xs-btn" data-be-run="${t.id}">▶ 制作</button>` : ''}
            ${t.status !== 'done' ? `<button type="button" class="btn-ghost xs-btn" data-be-done="${t.id}">✓ 标完成</button>` : ''}
            ${t.filePath ? `<button type="button" class="btn-secondary xs-btn" data-be-open="${t.id}">📂 本地</button>` : ''}
            ${isCloudLink ? `<button type="button" class="btn-secondary xs-btn" data-be-cloud="${t.id}">☁️ 云端</button>` : ''}
            ${t.filePath ? `<button type="button" class="btn-secondary xs-btn" data-be-topress="${t.id}" style="color:#86efac;border-color:rgba(74,222,128,0.35);" title="将此成片直接送入智能压制工作台新建一行">🎬 送压制</button>` : ''}
            <button type="button" class="btn-ghost xs-btn" style="color:#fca5a5;" data-be-del="${t.id}">🗑</button>
          </div>
        </div>`;
      })
      .join('');

    listEl.querySelectorAll('[data-be-eng]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-be-eng');
        const t = (batchState.tasks || []).find((x) => x.id === id);
        if (!t) return;
        t.engine = sel.value;
        t.software = sel.value.startsWith('flow') ? 'flow' : 'chatgpt';
        t.mediaType = sel.value === 'flow_video' ? 'video' : 'image';
        await saveBatch();
        renderBatchView();
      });
    });
    listEl.querySelectorAll('[data-be-run]').forEach((btn) => {
      btn.addEventListener('click', () => dispatchSingleBatchTask(btn.getAttribute('data-be-run')));
    });
    listEl.querySelectorAll('[data-be-done]').forEach((btn) => {
      btn.addEventListener('click', () => window.onVeloBatchTaskStatus(btn.getAttribute('data-be-done'), 'done', {}));
    });
    listEl.querySelectorAll('[data-be-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = (batchState.tasks || []).find((x) => x.id === btn.getAttribute('data-be-open'));
        if (t?.filePath) window.deskAPI?.updaterRevealFile?.(t.filePath);
      });
    });
    listEl.querySelectorAll('[data-be-cloud]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = (batchState.tasks || []).find((x) => x.id === btn.getAttribute('data-be-cloud'));
        if (t?.uploadedDriveLink) window.deskAPI?.openExternal?.(t.uploadedDriveLink);
      });
    });
    listEl.querySelectorAll('[data-be-topress]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = (batchState.tasks || []).find((x) => x.id === btn.getAttribute('data-be-topress'));
        if (t?.filePath && typeof window.addMediaToSmartPressWorkbench === 'function') {
          window.addMediaToSmartPressWorkbench({ filePath: t.filePath, title: (t.filename || '').replace(/\.[^.]+$/, '') });
        }
      });
    });
    listEl.querySelectorAll('[data-be-sel]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.getAttribute('data-be-sel');
        if (chk.checked) beSelSet.add(id);
        else beSelSet.delete(id);
        renderBatchView();
      });
    });
    syncBeMultiUI();
    listEl.querySelectorAll('[data-be-note-link]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const t = (batchState.tasks || []).find((x) => x.id === a.getAttribute('data-be-note-link'));
        const u = (t?.uploadedDriveLink || t?.note || '').trim();
        if (u && /^https?:\/\//i.test(u)) window.deskAPI?.openExternal?.(u);
      });
    });
    listEl.querySelectorAll('[data-be-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-be-del');
        batchState.tasks = (batchState.tasks || []).filter((x) => x.id !== id);
        await saveBatch();
        renderBatchView();
      });
    });
  }
  window.renderVeloBatchEngineView = renderBatchView;

  function ensureTaskTimestamps(tasks = []) {
    const now = Date.now();
    const todayStr = new Date().toISOString().slice(0, 10);
    for (const t of tasks) {
      if (!Number.isFinite(Number(t.createdAtMs)) || Number(t.createdAtMs) <= 0) {
        let inferred = now;
        if (t.dateStr && /^\d{4}-\d{2}-\d{2}$/.test(String(t.dateStr)) && String(t.dateStr) < todayStr) {
          const parsed = new Date(`${t.dateStr}T00:00:00`).getTime();
          if (Number.isFinite(parsed) && parsed > 0) inferred = parsed;
        }
        t.createdAtMs = inferred;
      }
      if (!Number.isFinite(Number(t.updatedAtMs)) || Number(t.updatedAtMs) <= 0) {
        t.updatedAtMs = t.createdAtMs;
      }
      if ((t.status === 'done' || t.status === 'failed') && (!Number.isFinite(Number(t.completedAtMs)) || Number(t.completedAtMs) <= 0)) {
        t.completedAtMs = t.updatedAtMs;
      }
    }
  }

  async function pruneExpiredBatchTasks(silent = true, forceManual = false) {
    if (!forceManual && batchState.autoCleanEnabled === false) return 0;
    const hours = Math.max(0.5, Math.min(720, Number(batchState.autoCleanHours) || 24));
    const cutoff = Date.now() - hours * 3600 * 1000;
    const before = (batchState.tasks || []).length;
    if (before === 0) {
      if (!silent && typeof showToast === 'function') showToast('队列当前为空');
      return 0;
    }
    ensureTaskTimestamps(batchState.tasks);
    // 保护「制作中」与「待制作」任务不被自动误删，只清理已结束(已完成/失败/空白)且超过设定小时数的记录
    batchState.tasks = (batchState.tasks || []).filter((t) => {
      if (t.status === 'running' || t.status === 'pending') return true;
      const ts = Number(t.completedAtMs || t.updatedAtMs || t.createdAtMs || Date.now());
      return ts >= cutoff;
    });
    const removed = before - batchState.tasks.length;
    if (removed > 0) {
      await saveBatch();
      renderBatchView();
      if (!silent && typeof showToast === 'function') {
        showToast(`🧹 已清理 ${removed} 条超过 ${hours} 小时的历史任务`, 3500);
      }
    } else if (!silent && typeof showToast === 'function') {
      showToast(`当前没有超过 ${hours} 小时的已完成/失败记录`, 3000);
    }
    return removed;
  }

  window.onVeloBatchTaskStatus = async (taskId, nextStatus, meta = {}) => {
    if (!taskId) return;
    const t = (batchState.tasks || []).find((x) => x.id === taskId);
    if (!t) return;
    const nowMs = Date.now();
    t.status = nextStatus;
    if (meta.filename) t.filename = meta.filename;
    if (meta.filePath) t.filePath = meta.filePath;
    if (meta.note !== undefined) t.note = meta.note;
    t.updatedAt = new Date(nowMs).toLocaleTimeString('zh-CN', { hour12: false });
    t.updatedAtMs = nowMs;
    if (nextStatus === 'done' || nextStatus === 'failed') {
      t.completedAtMs = nowMs;
    } else if (nextStatus === 'pending' || nextStatus === 'running') {
      t.completedAtMs = 0;
    }
    await saveBatch();
    renderBatchView();

    // 免脚本直接回填（方案 A 写回 .xlsx / 方案 B 直写 Google Sheets 并按需直传 Drive 文件夹）
    if ((t.source === 'excel' || t.source === 'gsheet_sa') && window.deskAPI?.batchUpdateCloudStatus) {
      const wbRes = await window.deskAPI.batchUpdateCloudStatus({
        sourceMode: t.source,
        excelFilePath: batchState.excelFilePath,
        cloudSheetUrl: batchState.cloudSheetUrl,
        sheetTabName: batchState.sheetTabName,
        defaultOutputDriveUrl: batchState.defaultOutputDriveUrl,
        bridgeDriveFolderLink: (t.engine === 'chatgpt'
          ? (state?.chatgptBridge?.driveFolderLink || '')
          : (state?.flowBridge?.driveFolderLink || state?.chatgptBridge?.driveFolderLink || '')),
        saveDir: (t.engine === 'chatgpt'
          ? (state?.chatgptBridge?.saveDir || '')
          : (state?.flowBridge?.saveDir || state?.chatgptBridge?.saveDir || '')),
        classifyByDateRequester: batchState.classifyByDateRequester !== false,
        rowNumber: t.rowNumber,
        cloudKey: t.cloudKey,
        id: t.id,
        dateStr: t.dateStr,
        requester: t.requester,
        targetDest: t.targetDest,
        status: nextStatus,
        filename: t.filename,
        filePath: t.filePath,
        note: t.note
      }).catch(() => null);

      if (wbRes && wbRes.uploadedDriveLink) {
        t.uploadedDriveLink = wbRes.uploadedDriveLink;
        t.note = wbRes.uploadedDriveLink;
        await saveBatch();
        renderBatchView();
      } else if (wbRes && wbRes.resultNote) {
        t.note = wbRes.resultNote;
        await saveBatch();
        renderBatchView();
      }
    }
  };

  function computeSubPathForBatchTask(t) {
    const dest = String(t.targetDest || '').trim();
    // 若填写的是本地相对子目录（非 http 链接），优先按其归档
    if (dest && !/^https?:\/\//i.test(dest)) {
      return dest;
    }
    if (batchState.classifyByDateRequester !== false) {
      const d = (t.dateStr || new Date().toISOString().slice(0, 10)).replace(/[\\/:*?"<>|]/g, '-');
      const req = (t.requester || '未分类').replace(/[\\/:*?"<>|]/g, '_');
      return `${d}/${req}`;
    }
    return '';
  }

  async function dispatchSingleBatchTask(taskId) {
    const t = (batchState.tasks || []).find((x) => x.id === taskId);
    if (!t || t.status === 'running') return;

    await window.onVeloBatchTaskStatus(t.id, 'running', { note: '' });

    // 自动解析单元格里的多张云端垫图（Google Drive 链接 / 普通 URL / 本地路径）
    let refs = [];
    if (t.refPath && window.deskAPI?.batchResolveRefImages) {
      const r = await window.deskAPI.batchResolveRefImages({ refPath: t.refPath });
      if (r && r.ok && Array.isArray(r.images)) {
        refs = r.images;
      }
    }

    const finalPrompt = t.ratio && !t.prompt.includes(t.ratio) ? `${t.ratio}比例，${t.prompt}` : t.prompt;
    const ext = t.engine === 'flow_video' ? '.mp4' : '.png';
    let fn = (t.filename || '').trim().replace(/[\\/:*?"<>|]/g, '_');
    if (!fn) {
      const reqPrefix = t.requester ? `${t.requester.replace(/[\\/:*?"<>|]/g, '_')}_` : '';
      fn = `${reqPrefix}${t.cloudKey || Date.now()}${ext}`;
    } else if (!/\.(png|jpg|jpeg|webp|mp4|webm|mov)$/i.test(fn)) {
      fn += ext;
    }

    const customSubPath = computeSubPathForBatchTask(t);
    const batchAcc = {
      id: `batch-engine:${t.id}`,
      name: t.requester ? `批量:${t.requester}` : '批量引擎',
      groupId: 'batch',
      isBatchEngine: true,
      batchTaskId: t.id,
      customSubPath
    };

    if (t.engine === 'chatgpt_video_unsupported') {
      await window.onVeloBatchTaskStatus(t.id, 'failed', {
        note: 'ChatGPT 号池仅支持生成图片；如需生成视频请将「使用软件」改为 Flow'
      });
      return;
    }
    if (t.engine === 'chatgpt') {
      enqueueGlobalDrawTask(batchAcc, finalPrompt, fn, refs, { batchTaskId: t.id, customSubPath });
    } else {
      const mediaType = t.engine === 'flow_video' ? 'video' : 'image';
      // 异步并发派发 Flow，不阻塞后续待制作任务的派单循环
      executeFlowBridge(batchAcc, mediaType, finalPrompt, fn, new Set(), refs)
        .then(async (ok) => {
          if (!ok) {
            await window.onVeloBatchTaskStatus(t.id, 'failed', { note: 'Google Flow 调度失败或号池不可用' });
          }
        })
        .catch(async (err) => {
          await window.onVeloBatchTaskStatus(t.id, 'failed', { note: `Flow 异常: ${err?.message || err}` });
        });
    }
  }

  async function runAllPendingTasks() {
    const pending = (batchState.tasks || []).filter((t) => t.status === 'pending');
    if (pending.length === 0) {
      if (typeof showToast === 'function') showToast('当前没有「待制作」状态的任务');
      return;
    }
    for (const t of pending) {
      await dispatchSingleBatchTask(t.id);
    }
    if (typeof showToast === 'function') showToast(`🚀 已派发 ${pending.length} 条待制作任务至共享算力池`, 3500);
  }

  async function syncFromTable(silent = false) {
    if (!window.deskAPI?.batchFetchCloudSheet) return;
    if (isSyncingTable) return;
    isSyncingTable = true;
    try {
      await syncFromTableInner(silent);
    } finally {
      isSyncingTable = false;
    }
  }

  async function syncFromTableInner(silent = false) {
    const hintEl = document.getElementById('beCloudStatusHint');
    const mode = batchState.sourceMode || 'excel';
    if (mode === 'excel' && !batchState.excelFilePath) {
      if (!silent && hintEl) hintEl.textContent = '⚠️ 请先选择同步盘 Excel (.xlsx) 任务表';
      return;
    }
    if ((mode === 'gsheet_sa' || mode === 'csv') && !batchState.cloudSheetUrl) {
      if (!silent && hintEl) hintEl.textContent = '⚠️ 请先填写 Google 表格链接';
      return;
    }
    if (!silent && hintEl) hintEl.textContent = '⏳ 正在扫描任务表...';

    const res = await window.deskAPI.batchFetchCloudSheet({
      sourceMode: mode,
      excelFilePath: batchState.excelFilePath,
      cloudSheetUrl: batchState.cloudSheetUrl,
      sheetTabName: batchState.sheetTabName,
      poolRouteMode: batchState.poolRouteMode || 'auto',
      defaultEngine: batchState.defaultEngine,
      defaultRatio: batchState.defaultRatio
    });

    if (!res || !res.ok) {
      if (hintEl) hintEl.innerHTML = `<span style="color:#fca5a5;">❌ ${escapeHtml(res?.error || '扫描失败')}</span>`;
      return;
    }

    const incoming = Array.isArray(res.tasks) ? res.tasks : [];
    const onlyPending = batchState.onlyFetchPending !== false;
    const nowMs = Date.now();
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const removeIds = new Set();

    for (const item of incoming) {
      const existing = (batchState.tasks || []).find((x) => x.source === item.source && x.cloudKey === item.cloudKey);
      if (existing) {
        existing.prompt = item.prompt;
        if (item.filename) existing.filename = item.filename;
        existing.rowNumber = item.rowNumber;
        existing.dateStr = item.dateStr;
        existing.requester = item.requester;
        existing.software = item.software;
        existing.mediaType = item.mediaType;
        existing.engine = item.engine;
        existing.ratio = item.ratio;
        existing.refPath = item.refPath;
        existing.targetDest = item.targetDest;
        if (existing.status !== 'running') {
          if (onlyPending && item.status === 'draft' && existing.status !== 'done') {
            // 用户在表格中将尚未完成的任务状态清空回空白：移出队列，避免未填完占位
            removeIds.add(existing.id);
          } else if (item.status === 'pending' || item.status === 'draft' || existing.status !== 'done') {
            if (existing.status !== item.status) {
              existing.updatedAtMs = nowMs;
              if (item.status === 'pending') existing.completedAtMs = 0;
            }
            existing.status = item.status;
          }
        }
        updated += 1;
      } else {
        // 开启「仅抓取待制作」时：空白未填完、历史已完成/失败行一律不抓进队列
        if (onlyPending && item.status !== 'pending') {
          skipped += 1;
          continue;
        }
        batchState.tasks.push({
          id: `bt_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
          cloudKey: item.cloudKey,
          rowNumber: item.rowNumber,
          dateStr: item.dateStr,
          requester: item.requester,
          prompt: item.prompt,
          filename: item.filename,
          software: item.software,
          mediaType: item.mediaType,
          engine: item.engine,
          ratio: item.ratio,
          status: item.status,
          refPath: item.refPath,
          targetDest: item.targetDest,
          source: item.source,
          filePath: '',
          uploadedDriveLink: '',
          note: item.resultNote || '',
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
          completedAtMs: (item.status === 'done' || item.status === 'failed') ? nowMs : 0
        });
        added += 1;
      }
    }

    if (removeIds.size > 0 || onlyPending) {
      batchState.tasks = (batchState.tasks || []).filter((t) => {
        if (removeIds.has(t.id)) return false;
        if (onlyPending && t.status === 'draft') return false;
        return true;
      });
    }

    await pruneExpiredBatchTasks(true, false);
    await saveBatch();
    renderBatchView();
    const tStr = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    const modeLabel = mode === 'excel' ? '同步盘Excel' : mode === 'gsheet_sa' ? '原生谷歌表' : 'CSV';
    const pendingCnt = (batchState.tasks || []).filter((t) => t.status === 'pending').length;
    if (hintEl) {
      const detail = onlyPending
        ? `仅抓待制作：新增 ${added}，更新 ${updated}，跳过空白/已完成 ${skipped}`
        : `新增 ${added}，更新 ${updated}`;
      const autoTag = batchState.autoRunPending ? ' · 🚀自动派单开' : ' · ⏸️自动派单关';
      hintEl.innerHTML = `<span style="color:#4ade80;">✅ ${tStr} 已扫描${modeLabel}（${detail}${autoTag}）</span>`;
    }
    if (batchState.autoRunPending && pendingCnt > 0) {
      runAllPendingTasks();
    }
  }

  function resetPollTimer() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    const ready =
      (batchState.sourceMode === 'excel' && batchState.excelFilePath) ||
      ((batchState.sourceMode === 'gsheet_sa' || batchState.sourceMode === 'csv') && batchState.cloudSheetUrl);
    if (batchState.autoPollCloud && ready) {
      const sec = Math.max(10, Math.min(600, Number(batchState.pollIntervalSec) || 30));
      pollTimer = setInterval(() => syncFromTable(true), sec * 1000);
    }
  }

  function parseManualLines(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const today = new Date().toISOString().slice(0, 10);
    const added = [];
    for (const line of lines) {
      const sep = line.includes('|') || line.includes('｜') ? /[|｜]/ : (line.includes('\t') ? /\t/ : null);
      const parts = sep ? line.split(sep).map((s) => s.trim()) : [line];
      const prompt = parts[0] || '';
      if (!prompt) continue;
      const filename = parts[1] || '';
      const ratio = parts[2] !== undefined ? parts[2] : batchState.defaultRatio;
      const engRaw = (parts[3] || '').toLowerCase();
      let engine = batchState.defaultEngine;
      if (engRaw.includes('video') || engRaw.includes('视频')) engine = 'flow_video';
      else if (engRaw.includes('flow')) engine = 'flow_image';
      else if (engRaw.includes('gpt')) engine = 'chatgpt';
      const requester = parts[4] || '';
      const refPath = parts[5] || '';

      added.push({
        id: `bt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        cloudKey: '',
        rowNumber: 0,
        dateStr: today,
        requester,
        prompt,
        filename,
        engine,
        ratio,
        status: 'pending',
        refPath,
        targetDest: '',
        source: 'manual',
        filePath: '',
        uploadedDriveLink: '',
        note: '',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
        completedAtMs: 0
      });
    }
    return added;
  }

  window.runVeloBatchScheduledAction = async (payload = {}) => {
    const act = String(payload.action || '');
    if (act === 'syncCloud') {
      await syncFromTable(false);
      return { ok: true };
    }
    if (act === 'runPending') {
      await runAllPendingTasks();
      return { ok: true };
    }
    if (act === 'retryFailed') {
      const failed = (batchState.tasks || []).filter((t) => t.status === 'failed');
      for (const t of failed) await dispatchSingleBatchTask(t.id);
      return { ok: true, retried: failed.length };
    }
    if (act === 'addLines') {
      const items = parseManualLines(payload.text || '');
      if (items.length > 0) {
        batchState.tasks.push(...items);
        await saveBatch();
        renderBatchView();
      }
      return { ok: true, added: items.length };
    }
    return { ok: false, error: '未知批量操作' };
  };

  // ===== 🌐 外接网页版剪辑软件协同列表 =====
  async function renderWebEditorsList() {
    const box = document.getElementById('weEditorList');
    if (!box) return;
    if (window.deskAPI?.webEditorsGetList) {
      const res = await window.deskAPI.webEditorsGetList();
      if (res && res.ok && Array.isArray(res.list)) webEditorsList = res.list;
    }
    if (webEditorsList.length === 0) {
      box.innerHTML = '<div class="muted-hint" style="font-size:11.5px;padding:6px 0;">暂未添加外接网页剪辑软件，在上方填写名称与网址即可保存为快捷入口。</div>';
      return;
    }
    box.innerHTML = webEditorsList
      .map(
        (ed, i) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:8px;background:rgba(15,23,42,0.5);border:1px solid rgba(148,163,184,0.18);flex-wrap:wrap;">
        <div style="flex:1;min-width:180px;">
          <div style="font-size:12.5px;font-weight:600;">🌐 ${escapeHtml(ed.name)}</div>
          <div class="muted" style="font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:340px;">${escapeHtml(ed.url)}</div>
        </div>
        <div style="display:flex;gap:5px;">
          <button type="button" class="btn-primary xs-btn" data-we-inapp="${i}">🪟 内置窗打开</button>
          <button type="button" class="btn-secondary xs-btn" data-we-ext="${i}">↗ 浏览器</button>
          <button type="button" class="btn-ghost xs-btn" style="color:#fca5a5;" data-we-del="${i}">🗑</button>
        </div>
      </div>`
      )
      .join('');

    box.querySelectorAll('[data-we-inapp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ed = webEditorsList[Number(btn.getAttribute('data-we-inapp'))];
        if (ed?.url && window.deskAPI?.openViewerUrl) {
          window.deskAPI.openViewerUrl({ url: ed.url, partition: 'persist:web-editor-shared', title: ed.name });
        }
      });
    });
    box.querySelectorAll('[data-we-ext]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ed = webEditorsList[Number(btn.getAttribute('data-we-ext'))];
        if (ed?.url && window.deskAPI?.openExternal) window.deskAPI.openExternal(ed.url);
      });
    });
    box.querySelectorAll('[data-we-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        webEditorsList.splice(Number(btn.getAttribute('data-we-del')), 1);
        await window.deskAPI?.webEditorsSaveList?.(webEditorsList);
        renderWebEditorsList();
      });
    });
  }
  window.renderVeloWebEditorsList = renderWebEditorsList;

  async function wireV1625() {
    // AI 创作中心主入口与子标签
    document.getElementById('navCreativeHubBtn')?.addEventListener('click', () => switchView('creativeHub'));
    document.getElementById('chTabBatchBtn')?.addEventListener('click', () => switchCreativeSubTab('batchEngine'));
    document.getElementById('chTabWorkbenchBtn')?.addEventListener('click', () => switchCreativeSubTab('workbench'));
    document.getElementById('chTabElevenBtn')?.addEventListener('click', () => { switchCreativeSubTab('elevenlabs'); if (typeof window.__veloxRefreshElevenLabsUI === 'function') window.__veloxRefreshElevenLabsUI(); });
    document.getElementById('chTabPoolBtn')?.addEventListener('click', () => switchCreativeSubTab('computePool'));

    // 设置下拉中移入的两个按钮点击后自动收起菜单
    document.getElementById('openGlobalCloudBtn')?.addEventListener('click', () => {
      document.getElementById('v165SettingsDropdownMenu')?.classList.add('hidden');
    });
    document.getElementById('broadcastCloudBtn')?.addEventListener('click', () => {
      document.getElementById('v165SettingsDropdownMenu')?.classList.add('hidden');
    });

    // 外接网页剪辑软件添加按钮
    document.getElementById('weAddEditorBtn')?.addEventListener('click', async () => {
      const nameEl = document.getElementById('weEditorNameInput');
      const urlEl = document.getElementById('weEditorUrlInput');
      const name = (nameEl?.value || '').trim();
      let url = (urlEl?.value || '').trim();
      if (!url) {
        if (typeof showToast === 'function') showToast('⚠️ 请填写网页剪辑软件的网址');
        return;
      }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      webEditorsList.push({ name: name || url.replace(/^https?:\/\//i, '').split('/')[0], url });
      await window.deskAPI?.webEditorsSaveList?.(webEditorsList);
      if (nameEl) nameEl.value = '';
      if (urlEl) urlEl.value = '';
      renderWebEditorsList();
      if (typeof showToast === 'function') showToast('✅ 已添加外接网页剪辑软件入口');
    });
    renderWebEditorsList();

    // 加载批量流水线配置
    if (window.deskAPI?.batchGetConfig) {
      const cfg = await window.deskAPI.batchGetConfig();
      if (cfg && cfg.ok) {
        batchState = { ...batchState, ...cfg, tasks: Array.isArray(cfg.tasks) ? cfg.tasks : [] };
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
        setVal('beExcelPathInput', batchState.excelFilePath || '');
        setVal('beCloudSheetUrlInput', batchState.cloudSheetUrl || '');
        setVal('beCsvSheetUrlInput', batchState.cloudSheetUrl || '');
        setVal('beDefaultDriveOutInput', batchState.defaultOutputDriveUrl || '');
        setVal('beSheetTabInput', batchState.sheetTabName || '');
        setVal('bePollIntervalInput', String(batchState.pollIntervalSec || 30));
        setVal('bePoolRouteModeSelect', batchState.poolRouteMode || 'auto');
        setVal('beDefaultEngineSelect', batchState.defaultEngine || 'chatgpt');
        setVal('beDefaultRatioSelect', batchState.defaultRatio || '9:16');
        setChk('beAutoPollToggle', batchState.autoPollCloud);
        setChk('beOnlyFetchPendingToggle', batchState.onlyFetchPending !== false);
        setChk('beAutoRunToggle', batchState.autoRunPending);
        setChk('beClassifyToggle', batchState.classifyByDateRequester !== false);
        setChk('beAutoCleanToggle', batchState.autoCleanEnabled !== false);
        setVal('beAutoCleanHoursInput', String(batchState.autoCleanHours || 24));
        ensureTaskTimestamps(batchState.tasks);
        await pruneExpiredBatchTasks(true, false);
        applySourceModeUI();
        renderBatchView();
        resetPollTimer();
        if (cleanTimer) clearInterval(cleanTimer);
        cleanTimer = setInterval(() => pruneExpiredBatchTasks(true, false), 5 * 60 * 1000);
        // 若已开启自动扫描，软件启动 2.5 秒后立即执行首轮扫描并按需自动派单
        if (batchState.autoPollCloud) {
          setTimeout(() => syncFromTable(true), 2500);
        } else if (batchState.autoRunPending) {
          const pCnt = (batchState.tasks || []).filter((t) => t.status === 'pending').length;
          if (pCnt > 0) setTimeout(() => runAllPendingTasks(), 2500);
        }
      }
    }

    const bindMode = (btnId, mode) => {
      document.getElementById(btnId)?.addEventListener('click', () => {
        batchState.sourceMode = mode;
        applySourceModeUI();
      });
    };
    bindMode('beModeExcelBtn', 'excel');
    bindMode('beModeSaBtn', 'gsheet_sa');
    bindMode('beModeCsvBtn', 'csv');

    const bindFilter = (id, f) => {
      document.getElementById(id)?.addEventListener('click', () => {
        activeFilter = f;
        renderBatchView();
      });
    };
    bindFilter('beFilterAllCard', 'all');
    bindFilter('beFilterPendingCard', 'pending');
    bindFilter('beFilterRunningCard', 'running');
    bindFilter('beFilterDoneCard', 'done');

    const readInputs = () => {
      batchState.excelFilePath = (document.getElementById('beExcelPathInput')?.value || '').trim();
      const saUrl = (document.getElementById('beCloudSheetUrlInput')?.value || '').trim();
      const csvUrl = (document.getElementById('beCsvSheetUrlInput')?.value || '').trim();
      batchState.cloudSheetUrl = batchState.sourceMode === 'csv' ? (csvUrl || saUrl) : (saUrl || csvUrl);
      batchState.defaultOutputDriveUrl = (document.getElementById('beDefaultDriveOutInput')?.value || '').trim();
      batchState.sheetTabName = (document.getElementById('beSheetTabInput')?.value || '').trim();
      batchState.autoPollCloud = Boolean(document.getElementById('beAutoPollToggle')?.checked);
      batchState.onlyFetchPending = Boolean(document.getElementById('beOnlyFetchPendingToggle')?.checked);
      batchState.autoRunPending = Boolean(document.getElementById('beAutoRunToggle')?.checked);
      batchState.classifyByDateRequester = Boolean(document.getElementById('beClassifyToggle')?.checked);
      batchState.autoCleanEnabled = Boolean(document.getElementById('beAutoCleanToggle')?.checked);
      batchState.autoCleanHours = Math.max(0.5, Math.min(720, parseFloat(document.getElementById('beAutoCleanHoursInput')?.value) || 24));
      batchState.pollIntervalSec = Math.max(10, Math.min(600, Number(document.getElementById('bePollIntervalInput')?.value) || 30));
      batchState.poolRouteMode = document.getElementById('bePoolRouteModeSelect')?.value || 'auto';
      batchState.defaultEngine = document.getElementById('beDefaultEngineSelect')?.value || 'chatgpt';
      batchState.defaultRatio = document.getElementById('beDefaultRatioSelect')?.value || '';
    };

    document.getElementById('bePickExcelBtn')?.addEventListener('click', async () => {
      const r = await window.deskAPI?.batchPickExcelFile?.();
      if (r && r.ok && r.filePath) {
        const inp = document.getElementById('beExcelPathInput');
        if (inp) inp.value = r.filePath;
        batchState.excelFilePath = r.filePath;
        await saveBatch();
        if (typeof showToast === 'function') showToast('✅ 已绑定同步盘 Excel 任务表');
      }
    });

    document.getElementById('beCreateTplBtn')?.addEventListener('click', async () => {
      const r = await window.deskAPI?.batchCreateExcelTemplate?.();
      if (r && r.ok && r.filePath) {
        const inp = document.getElementById('beExcelPathInput');
        if (inp) inp.value = r.filePath;
        batchState.excelFilePath = r.filePath;
        await saveBatch();
        window.deskAPI?.updaterRevealFile?.(r.filePath);
        if (typeof showToast === 'function') showToast('📄 已生成 11 列标准 Excel 模板并自动绑定', 4000);
      } else if (r && !r.canceled) {
        if (typeof showToast === 'function') showToast(`❌ ${r.error || '生成失败'}`, 4500);
      }
    });

    document.getElementById('beImportSaKeyBtn')?.addEventListener('click', async () => {
      const r = await window.deskAPI?.batchPickServiceAccountKey?.();
      if (r && r.ok) {
        batchState.hasServiceAccount = true;
        batchState.serviceAccountEmail = r.email || '';
        applySourceModeUI();
        if (typeof showToast === 'function') showToast(`✅ 已导入服务账号：${r.email}（请把该邮箱加为表格与文件夹编辑者）`, 5000);
      } else if (r && !r.canceled) {
        if (typeof showToast === 'function') showToast(`❌ ${r.error || '导入失败'}`, 4000);
      }
    });

    document.getElementById('beCopySaEmailBtn')?.addEventListener('click', async () => {
      if (!batchState.serviceAccountEmail) return;
      try {
        await navigator.clipboard.writeText(batchState.serviceAccountEmail);
        if (typeof showToast === 'function') showToast('📋 已复制服务账号邮箱，去 Google 表格/云盘点共享并添加为编辑者即可', 4200);
      } catch (_) {}
    });

    document.getElementById('beClearSaKeyBtn')?.addEventListener('click', async () => {
      await window.deskAPI?.batchClearServiceAccountKey?.();
      batchState.hasServiceAccount = false;
      batchState.serviceAccountEmail = '';
      applySourceModeUI();
      if (typeof showToast === 'function') showToast('已移除服务账号密钥');
    });

    document.getElementById('bePoolRouteModeSelect')?.addEventListener('change', async () => {
      readInputs();
      await saveBatch();
      if (typeof showToast === 'function') showToast('✅ 已切换号池调度规则，点击「🔄 立即扫描表格」立即生效');
    });

    document.getElementById('beSaveCloudBtn')?.addEventListener('click', async () => {
      readInputs();
      await saveBatch();
      resetPollTimer();
      if (typeof showToast === 'function') showToast('✅ 表格流水线配置已保存');
    });

    document.getElementById('beSyncNowBtn')?.addEventListener('click', async () => {
      readInputs();
      await saveBatch();
      resetPollTimer();
      await syncFromTable(false);
    });

    document.getElementById('beAddManualBtn')?.addEventListener('click', async () => {
      readInputs();
      const inputEl = document.getElementById('beManualInput');
      const items = parseManualLines(inputEl?.value || '');
      if (items.length === 0) {
        if (typeof showToast === 'function') showToast('⚠️ 请输入至少一行任务提示词');
        return;
      }
      batchState.tasks.push(...items);
      if (inputEl) inputEl.value = '';
      await saveBatch();
      renderBatchView();
      if (typeof showToast === 'function') showToast(`✅ 已加入 ${items.length} 条「待制作」任务`);
    });

    const csvInput = document.getElementById('beCsvFileInput');
    document.getElementById('beImportFileBtn')?.addEventListener('click', () => csvInput?.click());
    csvInput?.addEventListener('change', () => {
      const f = csvInput.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = async () => {
        readInputs();
        const items = parseManualLines(String(reader.result || ''));
        if (items.length > 0) {
          batchState.tasks.push(...items);
          await saveBatch();
          renderBatchView();
          if (typeof showToast === 'function') showToast(`📂 已导入 ${items.length} 条任务`);
        }
      };
      reader.readAsText(f, 'utf-8');
      csvInput.value = '';
    });

    document.getElementById('beRunAllPendingBtn')?.addEventListener('click', () => runAllPendingTasks());
    document.getElementById('beRetryFailedBtn')?.addEventListener('click', async () => {
      const failed = (batchState.tasks || []).filter((t) => t.status === 'failed');
      if (failed.length === 0) {
        if (typeof showToast === 'function') showToast('当前没有失败任务');
        return;
      }
      for (const t of failed) await dispatchSingleBatchTask(t.id);
      if (typeof showToast === 'function') showToast(`🔁 已重新派发 ${failed.length} 条失败任务`);
    });
    document.getElementById('beClearDoneBtn')?.addEventListener('click', async () => {
      batchState.tasks = (batchState.tasks || []).filter((t) => t.status !== 'done');
      await saveBatch();
      renderBatchView();
    });
    const doClearDone = async () => {
      const before = (batchState.tasks || []).length;
      batchState.tasks = (batchState.tasks || []).filter((t) => t.status !== 'done');
      await saveBatch();
      renderBatchView();
      if (typeof showToast === 'function') showToast(`✨ 已清理 ${before - batchState.tasks.length} 条已完成任务`);
    };
    const doClearAll = async () => {
      batchState.tasks = [];
      await saveBatch();
      renderBatchView();
      if (typeof showToast === 'function') showToast('🗑 已清空队列明细（云端表格内容不受影响）');
    };

    document.getElementById('beClearAllBtn')?.addEventListener('click', doClearAll);
    document.getElementById('beSortModeBtn')?.addEventListener('click', () => {
      const order = ['running_top', 'newest_first', 'oldest_first'];
      const cur = window.__veloxBeSortMode || 'running_top';
      window.__veloxBeSortMode = order[(order.indexOf(cur) + 1) % order.length];
      renderBatchView();
    });
    document.getElementById('beSelectAllDoneChk')?.addEventListener('change', (e) => {
      if (!window.__veloxBeSelectedIds) window.__veloxBeSelectedIds = new Set();
      window.__veloxBeSelectedIds.clear();
      if (e.target.checked) {
        (batchState.tasks || []).forEach((x) => { if (x.filePath) window.__veloxBeSelectedIds.add(x.id); });
      }
      renderBatchView();
    });
    const sendBeSelected = (asPool = false) => {
      const selSet = window.__veloxBeSelectedIds || new Set();
      const items = (batchState.tasks || [])
        .filter((x) => x.filePath && selSet.has(x.id))
        .map((x) => ({ filePath: x.filePath, title: (x.filename || '').replace(/\.[^.]+$/, '') }));
      if (items.length === 0) return showToast('⚠️ 请先勾选带有本地成片的已完成任务');
      if (asPool && items.length < 2) return showToast('⚠️ 请至少勾选 2 个成片才能合并轮播');
      if (typeof window.addBatchMediaToSmartPressWorkbench === 'function') {
        window.addBatchMediaToSmartPressWorkbench(items, { asClipPool: asPool });
      }
    };
    document.getElementById('beSendSelectedToPressBtn')?.addEventListener('click', () => sendBeSelected(false));
    document.getElementById('beSendSelectedAsPoolBtn')?.addEventListener('click', () => sendBeSelected(true));

    document.getElementById('beQuickClearAllBtn')?.addEventListener('click', doClearAll);
    document.getElementById('beQuickClearDoneBtn')?.addEventListener('click', doClearDone);

    // 勾选「每N秒扫描」「抓到待制作自动开跑」「秒数」「按日期/需求者分类」立即保存并生效，无需再点保存配置
    document.getElementById('beAutoPollToggle')?.addEventListener('change', async () => {
      readInputs();
      await saveBatch();
      resetPollTimer();
      if (batchState.autoPollCloud) {
        if (typeof showToast === 'function') showToast(`✅ 已开启每 ${batchState.pollIntervalSec} 秒自动扫描，正在立即扫描一次...`, 3200);
        await syncFromTable(false);
      } else if (typeof showToast === 'function') {
        showToast('⏸️ 已暂停定时自动扫描');
      }
    });

    document.getElementById('bePollIntervalInput')?.addEventListener('change', async () => {
      readInputs();
      await saveBatch();
      resetPollTimer();
      if (batchState.autoPollCloud && typeof showToast === 'function') {
        showToast(`✅ 自动扫描间隔已更新为每 ${batchState.pollIntervalSec} 秒`);
      }
    });

    document.getElementById('beAutoRunToggle')?.addEventListener('change', async () => {
      readInputs();
      await saveBatch();
      if (batchState.autoRunPending) {
        if (typeof showToast === 'function') showToast('🚀 已开启「抓到待制作自动开跑」，正在检查并自动派单...', 3200);
        await syncFromTable(false);
        const pCnt = (batchState.tasks || []).filter((t) => t.status === 'pending').length;
        if (pCnt > 0) runAllPendingTasks();
      } else if (typeof showToast === 'function') {
        showToast('⏸️ 已关闭自动开跑（扫描后需手动点「执行全部待制作」）');
      }
    });

    document.getElementById('beClassifyToggle')?.addEventListener('change', async () => {
      readInputs();
      await saveBatch();
    });

    document.getElementById('beOnlyFetchPendingToggle')?.addEventListener('change', async () => {
      readInputs();
      if (batchState.onlyFetchPending) {
        batchState.tasks = (batchState.tasks || []).filter((t) => t.status !== 'draft');
      }
      await saveBatch();
      renderBatchView();
      if (typeof showToast === 'function') {
        showToast(batchState.onlyFetchPending ? '✅ 已开启：仅抓取状态为「待制作」的任务（空白行不再入队）' : '已关闭：扫描时将显示表格全部行');
      }
    });

    document.getElementById('beAutoCleanToggle')?.addEventListener('change', async () => {
      readInputs();
      await saveBatch();
      if (batchState.autoCleanEnabled) await pruneExpiredBatchTasks(false, false);
    });

    document.getElementById('beAutoCleanHoursInput')?.addEventListener('change', async () => {
      readInputs();
      await saveBatch();
      if (batchState.autoCleanEnabled) await pruneExpiredBatchTasks(false, false);
    });

    document.getElementById('beCleanExpiredNowBtn')?.addEventListener('click', async () => {
      readInputs();
      await saveBatch();
      await pruneExpiredBatchTasks(false, true);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(wireV1625, 1600));
  } else {
    setTimeout(wireV1625, 1600);
  }
})();

/* ============================================================================
 * 🚀 Velo X v0.16.44 综合增效模块：
 *    1) 异常组员状态监测
 *    3) 异常组员「一键批量巡检自愈」
 *    4) 缓存与磁盘空间一键管家
 *    5) 配置与收藏全量一键同步备份/恢复
 *    6) 定时/错峰自动续跑（AI 创作中心批量表 + 智能压制工作台）
 * ============================================================================ */
(function initV1644PowerSuite() {
  const $ = (id) => document.getElementById(id);
  const toast = (msg, ms = 3200) => {
    if (typeof showToast === 'function') showToast(msg, ms);
  };

  let currentQrUrl = '';
  const notifiedStalledIds = new Set();
  let lastBatchSchedDate = '';
  let lastStudioSchedDate = '';

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  // ===== 3. 🧹 缓存与磁盘空间管家弹窗 =====
  async function refreshCacheManagerUI() {
    const sumBox = $('cacheSummaryBox');
    const listEl = $('cacheBucketsList');
    if (sumBox) sumBox.textContent = '⏳ 正在统计各目录磁盘占用...';
    const res = await window.deskAPI?.cacheGetStats?.();
    if (!res || !res.ok) {
      if (sumBox) sumBox.textContent = '❌ 统计失败';
      return;
    }
    if (sumBox) {
      sumBox.innerHTML = `当前媒体与特效缓存总计占用：<b style="color:#38bdf8;font-size:15px;">${formatBytes(res.totalBytes)}</b>（共 ${res.totalFiles} 个缓存文件）`;
    }
    if (listEl) {
      listEl.innerHTML = (res.buckets || []).map((b) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;border-radius:7px;background:rgba(30,41,59,0.58);border:1px solid rgba(148,163,184,0.16);">
          <div>
            <div style="font-weight:600;">${escapeHtml(b.label)}</div>
            <div class="muted" style="font-size:10.5px;">${b.files} 个文件</div>
          </div>
          <strong style="color:#7dd3fc;">${formatBytes(b.bytes)}</strong>
        </div>
      `).join('');
    }
  }

  function openCacheManagerModal() {
    document.getElementById('v165SettingsDropdownMenu')?.classList.add('hidden');
    $('cacheManagerModal')?.classList.remove('hidden');
    refreshCacheManagerUI();
  }

  // ===== 4. 🩺 异常组员「一键批量巡检自愈」 =====
  let selfHealingRunning = false;
  async function runAbnormalMembersSelfHeal() {
    if (selfHealingRunning) return toast('⏳ 正在巡检异常组员，请稍候...');
    if (typeof state === 'undefined' || !Array.isArray(state?.accounts)) return;

    const now = Date.now();
    const threshold = 30 * 60 * 1000;
    const targets = state.accounts.filter((acc) => {
      if (acc.resting) return false;
      if (acc.status === 'need-login') return true;
      if (typeof webviewMap !== 'undefined' && webviewMap.has(acc.id)) {
        const lastTs = acc.lastUpdatedTs || 0;
        return lastTs > 0 && (now - lastTs) > threshold;
      }
      return false;
    });

    if (targets.length === 0) {
      return toast('✅ 当前所有活跃组员状态正常，无需巡检');
    }

    selfHealingRunning = true;
    const btn = $('dashSelfHealStalledBtn');
    if (btn) { btn.disabled = true; btn.textContent = `🩺 巡检中 (0/${targets.length})...`; }
    toast(`🩺 开始批量巡检自愈 ${targets.length} 名异常/超时组员...`, 3500);

    let recovered = 0;
    let needLoginList = [];
    try {
      for (let i = 0; i < targets.length; i++) {
        const acc = targets[i];
        if (btn) btn.textContent = `🩺 巡检中 (${i + 1}/${targets.length}) ${acc.name}`;
        try {
          const entry = wakeSession(acc.id, acc.url, false);
          if (entry && entry.el) {
            try { entry.el.reload(); } catch (_) {}
          }
          await new Promise((r) => setTimeout(r, 3200));
          await captureLatestForAccount(acc, true);
          if (acc.status === 'need-login') {
            needLoginList.push(acc.name);
          } else {
            acc.lastUpdatedTs = Date.now();
            recovered += 1;
          }
        } catch (_) {}
      }
      if (typeof persist === 'function') await persist();
      if (typeof renderMiniDashboard === 'function') renderMiniDashboard();
      const summary = `🩺 巡检完成：恢复正常 ${recovered} 人${needLoginList.length ? `，仍掉登录 ${needLoginList.length} 人 (${needLoginList.join('、')})` : ''}`;
      toast(summary, 5000);
      if (needLoginList.length > 0) {
        window.deskAPI?.pushNotify?.({
          title: '⚠️ 巡检发现掉登录组员',
          body: `需要人工重新登录：${needLoginList.join('、')}`,
          eventType: 'memberStalled'
        }).catch(() => {});
      }
    } finally {
      selfHealingRunning = false;
      if (btn) { btn.disabled = false; btn.textContent = '🩺 一键巡检异常组员'; }
    }
  }

  // ===== 5. 定时巡检 + ⏰ 定时/错峰自动续跑 =====
  async function loadAndWireSchedules() {
    try {
      const res = await window.deskAPI?.studioGetSettings?.();
      const sc = res?.settings?.schedules || {};
      if ($('beScheduleToggle')) $('beScheduleToggle').checked = Boolean(sc.batchEnabled);
      if ($('beScheduleTimeInput') && sc.batchTime) $('beScheduleTimeInput').value = sc.batchTime;
      if ($('swScheduleToggle')) $('swScheduleToggle').checked = Boolean(sc.studioEnabled);
      if ($('swScheduleTimeInput') && sc.studioTime) $('swScheduleTimeInput').value = sc.studioTime;
    } catch (_) {}

    const saveSched = async (notifyMsg = '') => {
      const schedules = {
        batchEnabled: Boolean($('beScheduleToggle')?.checked),
        batchTime: ($('beScheduleTimeInput')?.value || '05:30').trim(),
        studioEnabled: Boolean($('swScheduleToggle')?.checked),
        studioTime: ($('swScheduleTimeInput')?.value || '05:45').trim()
      };
      await window.deskAPI?.studioSaveSettings?.({ schedules });
      if (notifyMsg) toast(notifyMsg);
    };

    $('beScheduleToggle')?.addEventListener('change', () => {
      saveSched($('beScheduleToggle')?.checked ? `⏰ 已设置每天 ${$('beScheduleTimeInput')?.value || '05:30'} 自动扫描并开跑批量表` : '已关闭批量表定时开跑');
    });
    $('beScheduleTimeInput')?.addEventListener('change', () => saveSched('⏰ 已更新批量表定时启动时间'));
    $('swScheduleToggle')?.addEventListener('change', () => {
      saveSched($('swScheduleToggle')?.checked ? `⏰ 已设置每天 ${$('swScheduleTimeInput')?.value || '05:45'} 自动压制勾选任务` : '已关闭智能压制定时启动');
    });
    $('swScheduleTimeInput')?.addEventListener('change', () => saveSched('⏰ 已更新智能压制定时启动时间'));

    setInterval(async () => {
      const now = new Date();
      const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      if ($('beScheduleToggle')?.checked && ($('beScheduleTimeInput')?.value || '') === hm && lastBatchSchedDate !== ymd) {
        lastBatchSchedDate = ymd;
        toast(`⏰ 定时时间 ${hm} 已到，正在自动扫描云端表格并开跑待制作任务...`, 4500);
        if (typeof window.runVeloBatchScheduledAction === 'function') {
          await window.runVeloBatchScheduledAction({ action: 'syncCloud' });
          await window.runVeloBatchScheduledAction({ action: 'runPending' });
        }
      }

      if ($('swScheduleToggle')?.checked && ($('swScheduleTimeInput')?.value || '') === hm && lastStudioSchedDate !== ymd) {
        lastStudioSchedDate = ymd;
        toast(`⏰ 定时时间 ${hm} 已到，正在自动启动智能压制勾选行...`, 4500);
        if (typeof window.runVeloSmartPressCheckedRows === 'function') {
          const n = await window.runVeloSmartPressCheckedRows();
          if (n > 0) toast(`🚀 定时压制已自动派发 ${n} 条任务`);
        }
      }
    }, 20000);

    // 每 5 分钟扫描一次超 30 分钟无动静组员状态
    setInterval(() => {
      if (typeof state === 'undefined' || !Array.isArray(state?.accounts) || typeof webviewMap === 'undefined') return;
      const now = Date.now();
      const newlyStalled = [];
      for (const acc of state.accounts) {
        if (acc.resting || !webviewMap.has(acc.id)) continue;
        const lastTs = acc.lastUpdatedTs || 0;
        if (lastTs > 0 && (now - lastTs) > 30 * 60 * 1000) {
          if (!notifiedStalledIds.has(acc.id)) {
            notifiedStalledIds.add(acc.id);
            newlyStalled.push(acc.name);
          }
        } else {
          notifiedStalledIds.delete(acc.id);
        }
      }
      if (newlyStalled.length > 0) {
        window.deskAPI?.pushNotify?.({
          title: '⚠️ 组员超 30 分钟无动静',
          body: `疑似卡死或停滞：${newlyStalled.join('、')}，可在总指挥中心点「一键巡检异常组员」恢复`,
          eventType: 'memberStalled'
        }).catch(() => {});
      }
    }, 5 * 60 * 1000);
  }

  function wireV1644Suite() {
    // 3. Cache Manager modal
    $('openCacheMgrBtn')?.addEventListener('click', openCacheManagerModal);
    $('swOpenCacheBtn')?.addEventListener('click', openCacheManagerModal);
    $('cacheCloseBtn')?.addEventListener('click', () => $('cacheManagerModal')?.classList.add('hidden'));
    $('cacheRefreshBtn')?.addEventListener('click', refreshCacheManagerUI);
    $('cacheClean7dBtn')?.addEventListener('click', async () => {
      const r = await window.deskAPI?.cacheClean?.({ olderThanDays: 7 });
      if (r && r.ok) toast(`🧹 已清理 ${r.removedFiles} 个 7 天前缓存文件，释放 ${formatBytes(r.freedBytes)}`);
      refreshCacheManagerUI();
    });
    $('cacheCleanAllBtn')?.addEventListener('click', async () => {
      const r = await window.deskAPI?.cacheClean?.({ olderThanDays: 0 });
      if (r && r.ok) toast(`🗑 已清空 ${r.removedFiles} 个媒体缓存文件，释放 ${formatBytes(r.freedBytes)}`);
      refreshCacheManagerUI();
    });

    // 4. Unified All-in-One Config & Favorites Backup / Restore
    $('openFullBackupExportBtn')?.addEventListener('click', async () => {
      document.getElementById('v165SettingsDropdownMenu')?.classList.add('hidden');
      const r = await window.deskAPI?.configBackupExportAll?.();
      if (r && r.ok && r.filePath) {
        toast('📦 已导出全量配置与收藏预设备份（含团队/预设/Whisper/告警/云表配置）', 4500);
        window.deskAPI?.updaterRevealFile?.(r.filePath);
      } else if (r && !r.canceled) {
        toast(`❌ 导出失败：${r.error || '未知错误'}`);
      }
    });

    $('openFullBackupImportBtn')?.addEventListener('click', async () => {
      document.getElementById('v165SettingsDropdownMenu')?.classList.add('hidden');
      const r = await window.deskAPI?.configBackupImportAll?.();
      if (r && r.ok) {
        toast(`✅ 已恢复：${(r.restored || []).join('、')}，3 秒后自动刷新界面生效...`, 3500);
        setTimeout(() => window.location.reload(), 2600);
      } else if (r && !r.canceled) {
        toast(`❌ 导入失败：${r.error || '未知错误'}`);
      }
    });

    // 5. Abnormal members 1-click self-heal
    $('dashSelfHealStalledBtn')?.addEventListener('click', runAbnormalMembersSelfHeal);

    // 6. Schedules & stalled alert watcher
    loadAndWireSchedules();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(wireV1644Suite, 2000));
  } else {
    setTimeout(wireV1644Suite, 2000);
  }
})();


/* ============================================================================
 * 🎙️ Velo X v0.16.59: ElevenLabs 外语配音工作台（原站声线筛选 / 无限本地预设 /
 * 统一谷歌母号智能按字数挑号 / 云端同步盘下载+Drive直链回填 / 逐字时间戳送压制）
 * ============================================================================ */
(function initV1659ElevenLabsStudio() {
  const LS_KEY = 'velox_elevenlabs_studio_v1';
  const $ = (id) => document.getElementById(id);

  let elState = {
    outputDir: '',
    driveFolderUrl: '',
    apiKey: '',
    selectedAccountId: 'auto',
    activeVoice: {
      voice_id: '21m00Tcm4TlvDq8ikWAM',
      public_owner_id: '',
      name: 'Rachel',
      gender: 'female',
      age: 'young',
      language: 'en',
      preview_url: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/21m00Tcm4TlvDq8ikWAM/df6788f9-5c96-470d-8312-aab3b3d8f50a.mp3'
    },
    modelId: 'eleven_multilingual_v2',
    speed: 1.0,
    stability: 0.5,
    similarityBoost: 0.75,
    style: 0.0,
    stripAnnotations: true,
    trimSilence: true,
    normalizeLoudness: true,
    cloudMode: 'gsheet_sa',
    cloudSheetUrl: '',
    cloudTabName: '',
    autoWatch: false,
    autoWatchSec: 60,
    autoMarkPressPending: false,
    presets: [],
    tasks: []
  };

  let voiceCatalog = [];
  let elQueueRunning = false;
  let elQueueAbort = false;
  let elWatchTimer = null;
  let elWatchBusy = false;
  const elWatchedKeys = new Set();

  function loadElState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          elState = { ...elState, ...parsed };
          if (!Array.isArray(elState.presets)) elState.presets = [];
          if (!Array.isArray(elState.tasks)) elState.tasks = [];
        }
      }
    } catch (_) {}
  }

  function saveElState() {
    try {
      const toSave = { ...elState, tasks: (elState.tasks || []).slice(0, 120) };
      localStorage.setItem(LS_KEY, JSON.stringify(toSave));
    } catch (_) {}
  }

  function parseSheetsPaste(rawStr) {
    const text = String(rawStr || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (!text.trim()) return [];
    const rows = []; let curRow = []; let curCell = ''; let inQuotes = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i]; const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { curCell += '"'; i += 1; }
        else if (ch === '"') inQuotes = false;
        else curCell += ch;
      } else {
        if (ch === '"' && curCell === '') inQuotes = true;
        else if (ch === '\t') { curRow.push(curCell.trim()); curCell = ''; }
        else if (ch === '\n') { curRow.push(curCell.trim()); if (curRow.some((c) => c !== '')) rows.push(curRow); curRow = []; curCell = ''; }
        else curCell += ch;
      }
    }
    if (curCell !== '' || curRow.length > 0) { curRow.push(curCell.trim()); if (curRow.some((c) => c !== '')) rows.push(curRow); }
    return rows;
  }

  function extractManualRows() {
    const zhP = parseSheetsPaste($('elManualZhInput')?.value || '');
    const frP = parseSheetsPaste($('elManualFrInput')?.value || '');
    if (frP.length > 0 && zhP.length === 0 && frP.some((r) => r.length >= 2)) {
      return { zhList: frP.map((r) => r[0] || ''), frList: frP.map((r) => r[1] || '') };
    }
    if (zhP.length > 0 && frP.length === 0 && zhP.some((r) => r.length >= 2)) {
      return { zhList: zhP.map((r) => r[0] || ''), frList: zhP.map((r) => r[1] || '') };
    }
    return { zhList: zhP.map((r) => r.join(' ').trim()), frList: frP.map((r) => r.join(' ').trim()) };
  }

  function getUnifiedGoogleMasterSlots() {
    const own = Array.isArray(state?.elevenlabsPool) ? state.elevenlabsPool : [];
    const raw = own.length > 0 ? own : [...(state?.googlePublicPool || []), ...(state?.chatgptBridge?.pool || []), ...(state?.flowBridge?.pool || [])];
    const seen = new Set();
    const out = [];
    for (const p of raw) {
      if (!p || p.disabled || p.status === 'banned' || p.elevenBlocked) continue;
      if (p.bannedIn && p.bannedIn.elevenlabs) continue;
      if (p.platforms && p.platforms.elevenlabs === false) continue;
      if (p.cooldownUntil && p.cooldownUntil > Date.now() && Number(p.elevenRemainingChars) <= 0) continue;
      const key = String(p.email || p.id).trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        slot: p,
        id: p.id,
        name: p.name || p.email || p.id,
        email: p.email || '',
        partitionName: p.sharedPartition || getPoolPartition(p.id),
        remainingChars: Number.isFinite(Number(p.elevenRemainingChars)) ? Number(p.elevenRemainingChars) : null,
        blocked: Boolean(p.elevenBlocked)
      });
    }
    return out;
  }

  // 智能按字数挑号：优先挑剩余额度刚够用且最少的母号（凑单耗尽碎片额度），避免把大号拆碎
  function pickBestElevenAccount(neededChars = 100) {
    const apiKey = ($('elApiKeyInput')?.value || elState.apiKey || '').trim();
    if (apiKey) return { apiKey, partitionName: '', name: 'API Key 模式', slot: null };
    const accounts = getUnifiedGoogleMasterSlots().filter((a) => !a.blocked);
    const chosenId = $('elAccountSelect')?.value || elState.selectedAccountId || 'auto';
    if (chosenId !== 'auto') {
      const exact = accounts.find((a) => a.id === chosenId);
      if (exact) return { apiKey: '', partitionName: exact.partitionName, name: exact.name, slot: exact.slot };
    }
    const knownEnough = accounts
      .filter((a) => a.remainingChars !== null && a.remainingChars >= neededChars)
      .sort((a, b) => a.remainingChars - b.remainingChars);
    if (knownEnough.length > 0) {
      const best = knownEnough[0];
      return { apiKey: '', partitionName: best.partitionName, name: best.name, slot: best.slot };
    }
    const unknown = accounts.find((a) => a.remainingChars === null);
    if (unknown) return { apiKey: '', partitionName: unknown.partitionName, name: unknown.name, slot: unknown.slot };
    if (accounts.length > 0) return { apiKey: '', partitionName: accounts[0].partitionName, name: accounts[0].name, slot: accounts[0].slot };
    return { apiKey: '', partitionName: '', name: '未配置账号', slot: null };
  }

  function refreshAccountSelectUI() {
    const sel = $('elAccountSelect');
    if (!sel) return;
    const prev = sel.value || elState.selectedAccountId || 'auto';
    const slots = getUnifiedGoogleMasterSlots();
    sel.innerHTML = '<option value="auto">🤖 智能按字数挑谷歌母号（推荐）</option>' +
      slots.map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}${a.remainingChars !== null ? ` (剩 ${a.remainingChars.toLocaleString()} 字)` : ''}${a.blocked ? ' [风控]' : ''}</option>`).join('');
    if (Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
    const pSel = $('elPreviewAccountSelect');
    if (pSel) {
      const curPrev = elState.previewAccountId || pSel.value || 'follow';
      pSel.innerHTML = '<option value="follow">🤖 跟随顶部配音账号</option>' +
        slots.map((a) => `<option value="${escapeHtml(a.id)}">🎧 ${escapeHtml(a.name)}${a.email ? ` (${escapeHtml(a.email)})` : ''}</option>`).join('');
      if (Array.from(pSel.options).some((o) => o.value === curPrev)) pSel.value = curPrev;
    }
  }
  window.__veloxRefreshElevenLabsAccounts = refreshAccountSelectUI;

  function renderActiveVoiceUI() {
    const v = elState.activeVoice || {};
    const gMap = { female: '女声', male: '男声' };
    const aMap = { young: '青年', middle_aged: '中年', old: '老年' };
    const lbl = $('elActiveVoiceLabel');
    if (lbl) {
      lbl.textContent = `当前声线：${v.name || 'Rachel'} (${[aMap[v.age] || v.age, gMap[v.gender] || v.gender].filter(Boolean).join('') || '多语种'})`;
    }
    if ($('elModelSelect')) $('elModelSelect').value = elState.modelId || 'eleven_multilingual_v2';
    if ($('elSpeedRange')) $('elSpeedRange').value = String(elState.speed || 1.0);
    if ($('elSpeedVal')) $('elSpeedVal').textContent = `${Number(elState.speed || 1.0).toFixed(2)}x`;
    if ($('elStabilityRange')) $('elStabilityRange').value = String(Math.round((elState.stability ?? 0.5) * 100));
    if ($('elStabilityVal')) $('elStabilityVal').textContent = `${Math.round((elState.stability ?? 0.5) * 100)}%`;
    if ($('elStyleRange')) $('elStyleRange').value = String(Math.round((elState.style ?? 0) * 100));
    if ($('elStyleVal')) $('elStyleVal').textContent = `${Math.round((elState.style ?? 0) * 100)}%`;
  }

  function renderPresetSelectUI() {
    const sel = $('elPresetSelect');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '<option value="">-- 选择已保存的配音预设 (' + (elState.presets.length) + ') --</option>' +
      elState.presets.map((p) => `<option value="${escapeHtml(p.id)}">⭐ ${escapeHtml(p.name)}（${escapeHtml(p.voiceName || '')} · ${Number(p.speed || 1).toFixed(2)}x）</option>`).join('');
    if (Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
  }

  function pickPreviewElevenAccount() {
    const pvId = ($('elPreviewAccountSelect')?.value || elState.previewAccountId || 'follow').trim();
    if (pvId && pvId !== 'follow') {
      const accounts = getUnifiedGoogleMasterSlots();
      const exact = accounts.find((a) => a.id === pvId);
      if (exact) return { apiKey: '', partitionName: exact.partitionName, name: exact.name, slot: exact.slot };
    }
    return pickBestElevenAccount(1);
  }

  let activePreviewBtnEl = null;
  async function playSampleUrl(url, voiceMeta = null, triggerBtn = null) {
    const audio = $('elSampleAudioPlayer');
    if (!audio) return;
    const isSamePlaying = triggerBtn && activePreviewBtnEl === triggerBtn && !audio.paused;
    if (activePreviewBtnEl && activePreviewBtnEl !== triggerBtn) {
      if (activePreviewBtnEl.dataset.origLabel) activePreviewBtnEl.textContent = activePreviewBtnEl.dataset.origLabel;
    }
    if (isSamePlaying) {
      audio.pause();
      if (triggerBtn.dataset.origLabel) triggerBtn.textContent = triggerBtn.dataset.origLabel;
      activePreviewBtnEl = null;
      return;
    }
    const vid = voiceMeta ? (voiceMeta.voice_id || '') : (elState.activeVoice?.voice_id || '');
    const vname = voiceMeta ? (voiceMeta.name || '') : (elState.activeVoice?.name || '');
    if (!url && !vid) return showToast('⚠️ 该声线暂无试听音频');
    if (triggerBtn) {
      if (!triggerBtn.dataset.origLabel) triggerBtn.dataset.origLabel = triggerBtn.textContent;
      triggerBtn.textContent = '⏳';
      activePreviewBtnEl = triggerBtn;
    }
    const restoreBtn = () => {
      if (triggerBtn && triggerBtn.dataset.origLabel) triggerBtn.textContent = triggerBtn.dataset.origLabel;
      if (activePreviewBtnEl === triggerBtn) activePreviewBtnEl = null;
    };
    try {
      audio.pause();
      audio.onended = restoreBtn;
      if (window.deskAPI?.elevenlabsFetchPreviewAudio) {
        const acc = pickPreviewElevenAccount();
        const r = await window.deskAPI.elevenlabsFetchPreviewAudio({
          previewUrl: url || '',
          voiceId: vid,
          voiceName: vname,
          partitionName: acc.partitionName,
          apiKey: acc.apiKey
        });
        if (r && r.ok && r.dataUrl) {
          audio.src = r.dataUrl;
          audio.load();
          await audio.play();
          if (triggerBtn) triggerBtn.textContent = '🔊';
          return;
        }
        restoreBtn();
        showToast(`⚠️ ${r?.error || '拉取试听音频失败'}`, 3500);
        return;
      }
      audio.src = url;
      audio.load();
      await audio.play();
      if (triggerBtn) triggerBtn.textContent = '🔊';
    } catch (e) {
      restoreBtn();
      showToast(`⚠️ 播放失败：${e?.message || e}`, 3500);
    }
  }

  function renderVoiceCatalogList() {
    const box = $('elVoiceList');
    if (!box) return;
    if (!voiceCatalog.length) {
      box.innerHTML = '<div class="muted" style="font-size:11.5px;padding:16px;text-align:center;">未匹配到声线，请放宽筛选条件后重试</div>';
      return;
    }
    const gMap = { female: '👩 女', male: '👨 男' };
    const aMap = { young: '青年', middle_aged: '中年', old: '长者' };
    box.innerHTML = voiceCatalog.map((v, idx) => {
      const isAct = elState.activeVoice?.voice_id === v.voice_id;
      return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:7px;background:${isAct ? 'rgba(56,189,248,0.16)' : 'rgba(30,41,59,0.52)'};border:1px solid ${isAct ? 'rgba(56,189,248,0.55)' : 'rgba(148,163,184,0.16)'};font-size:11.5px;">
        <div style="min-width:0;flex:1;">
          <div style="font-weight:600;display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
            <span>${escapeHtml(v.name)}</span>
            ${v.gender ? `<span class="badge" style="font-size:9.5px;">${gMap[v.gender] || escapeHtml(v.gender)}</span>` : ''}
            ${v.age ? `<span class="badge" style="font-size:9.5px;">${aMap[v.age] || escapeHtml(v.age)}</span>` : ''}
            ${v.language ? `<span class="badge" style="font-size:9.5px;color:#7dd3fc;">${escapeHtml(v.language.toUpperCase())}</span>` : ''}
            ${v.source === 'shared' ? '<span class="badge" style="font-size:9px;color:#c4b5fd;">原站社区</span>' : ''}
          </div>
          <div class="muted" style="font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(v.description || '')}">${escapeHtml(v.description || v.accent || v.use_case || v.voice_id)}</div>
        </div>
        <div style="display:flex;gap:4px;flex-shrink:0;">
          ${v.preview_url ? `<button type="button" class="btn-ghost xs-btn" data-el-play="${idx}" title="试听">▶️</button>` : ''}
          <button type="button" class="${isAct ? 'btn-primary' : 'btn-secondary'} xs-btn" data-el-pick="${idx}">${isAct ? '已选' : '选用'}</button>
        </div>
      </div>`;
    }).join('');
    box.querySelectorAll('[data-el-play]').forEach((b) => {
      b.addEventListener('click', () => {
        const v = voiceCatalog[Number(b.getAttribute('data-el-play'))];
        if (!v) return;
        playSampleUrl(v.preview_url || '', v, b);
      });
    });
    box.querySelectorAll('[data-el-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        const v = voiceCatalog[Number(b.getAttribute('data-el-pick'))];
        if (!v) return;
        elState.activeVoice = { ...v };
        saveElState();
        renderActiveVoiceUI();
        window.deskAPI?.elevenlabsListModels?.({ partitionName: acc.partitionName, apiKey: acc.apiKey }).then((mr) => {
      const sel = $('elModelSelect');
      if (!sel || !mr || !Array.isArray(mr.models) || mr.models.length === 0) return;
      const prevVal = sel.value || elState.modelId || 'eleven_multilingual_v2';
      const existingVals = new Set(Array.from(sel.options).map((o) => o.value));
      for (const m of mr.models) {
        if (m.model_id && !existingVals.has(m.model_id)) {
          const opt = document.createElement('option');
          opt.value = m.model_id;
          opt.textContent = m.name || m.model_id;
          sel.appendChild(opt);
          existingVals.add(m.model_id);
        }
      }
      if (existingVals.has(prevVal)) sel.value = prevVal;
    }).catch(() => {});
    renderVoiceCatalogList();
        showToast(`🎙️ 已选用声线：${v.name}`);
      });
    });
  }

  async function fetchLiveVoices() {
    const box = $('elVoiceList');
    if (box) box.innerHTML = '<div class="muted" style="font-size:11.5px;padding:16px;text-align:center;">⏳ 正在拉取 ElevenLabs 声音库...</div>';
    const acc = pickPreviewElevenAccount();
    const res = await window.deskAPI?.elevenlabsGetCatalog?.({
      partitionName: acc.partitionName,
      apiKey: acc.apiKey,
      filters: {
        language: $('elFilterLang')?.value || '',
        gender: $('elFilterGender')?.value || '',
        age: $('elFilterAge')?.value || '',
        useCase: $('elFilterUseCase')?.value || '',
        search: ($('elFilterSearch')?.value || '').trim()
      }
    });
    voiceCatalog = (res && Array.isArray(res.voices)) ? res.voices : [];
    const hintEl = $('elVoiceSyncHint');
    if (hintEl) {
      if (res && res.liveSynced) {
        hintEl.style.color = '#86efac';
        hintEl.textContent = `🟢 已实时同步 ElevenLabs 原站声音库（匹配到 ${res.liveCount || voiceCatalog.length} 款原站声线）`;
      } else {
        hintEl.style.color = '#fbbf24';
        hintEl.textContent = `⚠️ 尚未连上原站声音库（${res?.liveError || '需先登录 ElevenLabs 账号或填入 API Key'}），当前仅显示内置基础声线；请在「账号算力池 → ElevenLabs 专属池」登录任意谷歌号后再点「拉取原站声线」`;
      }
    }
    renderVoiceCatalogList();
  }

  function renderTaskListUI() {
    const box = $('elTaskList');
    const badge = $('elQueueStatBadge');
    const total = elState.tasks.length;
    const doneCnt = elState.tasks.filter((t) => t.status === 'done').length;
    const pendCnt = elState.tasks.filter((t) => t.status === 'pending').length;
    if (badge) badge.textContent = `共 ${total} 条 · 待配 ${pendCnt} · 已成 ${doneCnt}`;
    if (!box) return;
    if (total === 0) {
      box.innerHTML = '<div class="muted" style="font-size:12px;padding:24px;text-align:center;">暂无配音任务，在上方粘贴文案或扫描共用云端表格即可开始</div>';
      return;
    }
    const pressRows = typeof window.getSmartPressRowsSummaryForEleven === 'function' ? window.getSmartPressRowsSummaryForEleven() : [];
    const stMap = {
      pending: '<span style="color:#fbbf24;">⏳ 待配音</span>',
      running: '<span style="color:#38bdf8;">🔵 合成中</span>',
      done: '<span style="color:#4ade80;">🟢 已完成</span>',
      failed: '<span style="color:#f87171;">🔴 失败</span>'
    };

    const toSafeFileUrl = (fp) => {
      if (!fp) return '';
      const norm = String(fp).replace(/\\/g, '/');
      const parts = norm.split('/').map((seg, i) => (i === 0 && /^[a-zA-Z]:$/.test(seg)) ? seg : encodeURIComponent(seg));
      return 'file://' + (norm.startsWith('/') ? '' : '/') + parts.join('/').replace(/^\/+/, '');
    };
    box.innerHTML = elState.tasks.map((t, idx) => `
      <div style="flex-shrink:0;min-width:0;max-width:100%;overflow:hidden;padding:9px 10px;border-radius:8px;background:rgba(30,41,59,0.62);border:1px solid ${t.status === 'running' ? 'rgba(56,189,248,0.6)' : 'rgba(148,163,184,0.2)'};font-size:12px;display:flex;flex-direction:column;gap:6px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="min-width:0;flex:1;">
            <b>#${idx + 1} ${escapeHtml(t.title || t.zhText?.slice(0, 26) || t.frText?.slice(0, 26) || '配音任务')}</b>
            <span class="badge" style="font-size:10px;margin-left:4px;">${escapeHtml(t.presetName || t.voiceName || '默认声线')}</span>
            ${t.segments?.length ? `<span class="badge" style="font-size:9.5px;color:#7dd3fc;">⏱️ ${t.segments.length}段时间戳</span>` : ''}
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span>${stMap[t.status] || escapeHtml(t.status)}</span>
            ${t.status !== 'running' ? `<button type="button" class="btn-ghost xs-btn" data-el-retry="${t.id}" title="使用当前选中声线/参数重新配音">🔄 重配</button>` : ''}
            ${t.filePath ? `<button type="button" class="btn-ghost xs-btn" data-el-reveal="${t.id}" title="一键在访达/资源管理器中定位该音频文件">📂 定位本地</button>` : ''}
            ${(t.driveLink || ($('elDriveFolderUrlInput')?.value || elState.driveFolderUrl || '').trim()) ? `<button type="button" class="btn-ghost xs-btn" data-el-cloud="${t.id}" style="color:#7dd3fc;" title="一键打开云端位置并自动复制链接">☁️ 云端位置</button>` : ''}
            ${t.filePath ? `<button type="button" class="btn-ghost xs-btn" data-el-dl="${t.id}" title="单个另存下载">⬇️ 另存</button>` : ''}
            ${t.filePath ? `<select data-el-target-row="${t.id}" style="font-size:10.5px;padding:2px 4px;max-width:125px;"><option value="-1">新建压制行</option>${pressRows.map((r) => `<option value="${r.index}">${escapeHtml(r.label)}</option>`).join('')}</select><button type="button" class="btn-secondary xs-btn" data-el-topress="${t.id}" style="color:#86efac;border-color:rgba(74,222,128,0.38);">🎬 送压制</button>` : ''}
            <button type="button" class="btn-ghost xs-btn" style="color:#fca5a5;" data-el-del="${t.id}">✕</button>
          </div>
        </div>
        <div class="muted" style="font-size:11px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;max-width:100%;">${escapeHtml((t.frText || "").slice(0, 180))}</div>
        ${t.error ? `<div style="font-size:11px;color:#fca5a5;">❌ ${escapeHtml(t.error)}</div>` : ''}
        ${t.filePath ? `<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0;"><button type="button" class="btn-secondary xs-btn" data-el-playfile="${t.id}" style="flex-shrink:0;color:#86efac;border-color:rgba(74,222,128,0.4);">▶️ 播放</button><audio controls preload="metadata" src="${toSafeFileUrl(t.filePath)}" style="height:30px;flex:1;min-width:180px;max-width:100%;"></audio>${t.driveLink ? `<a href="#" data-el-openlink="${escapeHtml(t.driveLink)}" style="font-size:11px;color:#7dd3fc;">☁️ 云端链接</a>` : ''}</div>` : ''}
      </div>`).join('');

    box.querySelectorAll('[data-el-retry]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = elState.tasks.find((x) => x.id === b.getAttribute('data-el-retry'));
        if (!t) return;
        t.status = 'pending';
        t.error = '';
        t.voiceId = elState.activeVoice?.voice_id;
        t.publicOwnerId = elState.activeVoice?.public_owner_id || '';
        t.voiceName = elState.activeVoice?.name;
        t.modelId = elState.modelId;
        t.speed = elState.speed;
        t.stability = elState.stability;
        t.style = elState.style;
        saveElState();
        renderTaskListUI();
        runElevenQueue();
      });
    });
    box.querySelectorAll('[data-el-playfile]').forEach((b) => {
      b.addEventListener('click', async () => {
        const card = b.closest('div');
        const aud = card ? card.querySelector('audio') : null;
        if (!aud) return;
        try {
          if (!aud.paused) {
            aud.pause();
            b.textContent = '▶️ 播放';
            return;
          }
          box.querySelectorAll('audio').forEach((other) => { if (other !== aud) other.pause(); });
          box.querySelectorAll('[data-el-playfile]').forEach((ob) => { if (ob !== b) ob.textContent = '▶️ 播放'; });
          aud.onended = () => { b.textContent = '▶️ 播放'; };
          aud.onpause = () => { b.textContent = '▶️ 播放'; };
          aud.onplay = () => { b.textContent = '⏸ 暂停'; };
          if (aud.readyState === 0) aud.load();
          await aud.play();
        } catch (err) {
          showToast(`⚠️ 音频播放失败：${err?.message || err}`, 3200);
        }
      });
    });
        box.querySelectorAll('[data-el-reveal]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = elState.tasks.find((x) => x.id === b.getAttribute('data-el-reveal'));
        if (t?.filePath) window.deskAPI?.shellShowItemInFolder?.(t.filePath);
      });
    });
    box.querySelectorAll('[data-el-cloud]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = elState.tasks.find((x) => x.id === b.getAttribute('data-el-cloud'));
        const url = (t?.driveLink || $('elDriveFolderUrlInput')?.value || elState.driveFolderUrl || '').trim();
        if (!url) return showToast('⚠️ 请先在顶部填入 Google Drive 目标文件夹链接');
        navigator.clipboard?.writeText?.(url).catch(() => {});
        window.deskAPI?.shellOpenExternal?.(url);
        showToast('☁️ 已打开云端位置并复制链接');
      });
    });
    box.querySelectorAll('[data-el-openlink]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const url = a.getAttribute('data-el-openlink');
        if (url) { navigator.clipboard?.writeText?.(url).catch(() => {}); window.deskAPI?.shellOpenExternal?.(url); showToast('☁️ 已打开并复制云端链接'); }
      });
    });
        box.querySelectorAll('[data-el-dl]').forEach((b) => {
      b.addEventListener('click', async () => {
        const t = elState.tasks.find((x) => x.id === b.getAttribute('data-el-dl'));
        if (t?.filePath) {
          const r = await window.deskAPI?.elevenlabsDownloadSingle?.({ filePath: t.filePath });
          if (r && r.ok) showToast(`⬇️ 已保存：${r.filePath}`);
        }
      });
    });
    box.querySelectorAll('[data-el-topress]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-el-topress');
        const t = elState.tasks.find((x) => x.id === id);
        if (!t?.filePath) return;
        const rowIdx = Number(box.querySelector(`[data-el-target-row="${id}"]`)?.value ?? -1);
        if (typeof window.addAudioToSmartPressWorkbench === 'function') {
          window.addAudioToSmartPressWorkbench({
            audioPath: t.filePath,
            zhScriptText: t.zhText || '',
            scriptText: t.frText || '',
            customSegments: t.segments || null,
            targetRowIndex: rowIdx
          });
          document.getElementById('navStudioBtn')?.click();
          showToast(`🎬 已将配音「${t.title || t.filename}」及逐字时间戳送入智能压制工作台`);
        }
      });
    });
    box.querySelectorAll('[data-el-openlink]').forEach((a) => {
      a.addEventListener('click', (e) => { e.preventDefault(); window.deskAPI?.openExternal?.(a.getAttribute('data-el-openlink')); });
    });
    box.querySelectorAll('[data-el-del]').forEach((b) => {
      b.addEventListener('click', () => {
        elState.tasks = elState.tasks.filter((x) => x.id !== b.getAttribute('data-el-del'));
        saveElState();
        renderTaskListUI();
      });
    });
  }

  function resolveVoiceParamsForTask(task) {
    let preset = null;
    if (task.presetName) {
      const low = task.presetName.toLowerCase();
      preset = elState.presets.find((p) => String(p.name || '').toLowerCase() === low) || elState.presets.find((p) => String(p.name || '').toLowerCase().includes(low));
    }
    return {
      voiceId: preset?.voiceId || task.voiceId || elState.activeVoice?.voice_id || '21m00Tcm4TlvDq8ikWAM',
      publicOwnerId: preset?.publicOwnerId || task.publicOwnerId || elState.activeVoice?.public_owner_id || '',
      voiceName: preset?.voiceName || task.voiceName || elState.activeVoice?.name || 'Rachel',
      modelId: preset?.modelId || task.modelId || elState.modelId || 'eleven_multilingual_v2',
      speed: preset?.speed ?? task.speed ?? elState.speed ?? 1.0,
      stability: preset?.stability ?? task.stability ?? elState.stability ?? 0.5,
      similarityBoost: preset?.similarityBoost ?? elState.similarityBoost ?? 0.75,
      style: preset?.style ?? task.style ?? elState.style ?? 0.0
    };
  }

  async function executeSingleVoiceTask(task) {
    const vp = resolveVoiceParamsForTask(task);
    const outDir = ($('elOutputDirInput')?.value || elState.outputDir || '').trim();
    const driveUrl = ($('elDriveFolderUrlInput')?.value || elState.driveFolderUrl || '').trim();
    const neededChars = String(task.frText || '').length;

    // 支持遇风控/额度不足自动切换下一个可用谷歌母号（最多尝试 3 个号）
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const acc = pickBestElevenAccount(neededChars);
      const res = await window.deskAPI?.elevenlabsGenerate?.({
        partitionName: acc.partitionName,
        apiKey: acc.apiKey,
        text: task.frText,
        stripAnnotations: Boolean($('elStripAnnChk')?.checked ?? elState.stripAnnotations),
        voiceId: vp.voiceId,
        publicOwnerId: vp.publicOwnerId,
        voiceName: vp.voiceName,
        modelId: vp.modelId,
        speed: vp.speed,
        stability: vp.stability,
        similarityBoost: vp.similarityBoost,
        style: vp.style,
        outputDir: outDir,
        autoDownload: $('elAutoDownloadChk') ? Boolean($('elAutoDownloadChk').checked) : (elState.autoDownload !== false),
        targetDriveFolderUrl: driveUrl || task.tableMeta?.targetFolderUrl || '',
        filenameBase: task.title || (task.zhText || '').slice(0, 30) || (task.frText || '').slice(0, 26),
        trimSilence: Boolean($('elTrimSilenceChk')?.checked ?? elState.trimSilence),
        normalizeLoudness: Boolean($('elLoudnormChk')?.checked ?? elState.normalizeLoudness)
      });

      if (res && res.ok) {
        if (acc.slot && Number.isFinite(Number(acc.slot.elevenRemainingChars))) {
          acc.slot.elevenRemainingChars = Math.max(0, Number(acc.slot.elevenRemainingChars) - Number(res.charCount || neededChars));
        }
        task.status = 'done';
        task.error = '';
        task.filePath = res.filePath;
        task.filename = res.filename;
        task.driveLink = res.driveLink || '';
        task.segments = Array.isArray(res.segments) ? res.segments : [];
        if (task.tableMeta) {
          await window.deskAPI?.elevenlabsWriteBackVoiceResult?.({
            tableMeta: task.tableMeta,
            driveLink: res.driveLink || '',
            filePath: res.filePath,
            autoMarkPressPending: Boolean($('elAutoMarkPressPendingChk')?.checked)
          });
        }
        return { ok: true, res };
      }

      // 若触发风控或额度不足，标记该谷歌母号 ElevenLabs 受限并自动切下一个母号！
      if (acc.slot && (res?.errorCode === 'unusual_activity' || res?.errorCode === 'quota_exceeded')) {
        if (res.errorCode === 'unusual_activity') {
          acc.slot.elevenBlocked = true;
          acc.slot.status = 'banned';
          acc.slot.disabled = true;
          acc.slot.loginNote = '🚫 ElevenLabs 触发风控/封禁';
          if (typeof window.markGoogleMasterBanned === 'function') window.markGoogleMasterBanned(acc.slot, 'elevenlabs', res?.error || 'unusual_activity');
        } else {
          acc.slot.elevenRemainingChars = 0;
          acc.slot.status = 'cooldown';
          const rMs = Number(acc.slot.elevenNextResetUnix || 0) * 1000;
          acc.slot.cooldownUntil = rMs > Date.now() ? rMs : (Date.now() + 30 * 86400 * 1000);
          acc.slot.loginNote = '本月免费字符额度已用完（等待下月重置）';
          if (typeof window.markGoogleMasterCooling === 'function') window.markGoogleMasterCooling(acc.slot, 'elevenlabs', acc.slot.cooldownUntil, acc.slot.loginNote, { elevenRemainingChars: 0 });
        }
        await persist();
        refreshAccountSelectUI();
        if (typeof window.renderVeloComputePoolView === 'function') window.renderVeloComputePoolView();
        continue;
      }
      task.status = 'failed';
      task.error = res?.error || '合成失败';
      return { ok: false, error: task.error };
    }
    if (typeof window.pullAccountFromGooglePublicPool === 'function') {
      showToast('📥 ElevenLabs 专属池额度已满，正在自动从谷歌公用池调取备选号登录...', 4000);
      const pulled = await window.pullAccountFromGooglePublicPool('elevenlabs');
      if (pulled && pulled.ok && pulled.slot) {
        const retryRes = await window.deskAPI?.elevenlabsGenerate?.({
          partitionName: pulled.slot.sharedPartition || getPoolPartition(pulled.slot.id),
          text: task.frText,
          stripAnnotations: Boolean($('elStripAnnChk')?.checked ?? elState.stripAnnotations),
          voiceId: vp.voiceId, publicOwnerId: vp.publicOwnerId, voiceName: vp.voiceName,
          modelId: vp.modelId, speed: vp.speed, stability: vp.stability, similarityBoost: vp.similarityBoost, style: vp.style,
          outputDir: outDir, targetDriveFolderUrl: driveUrl || task.tableMeta?.targetFolderUrl || '',
          filenameBase: task.title || (task.zhText || '').slice(0, 30) || (task.frText || '').slice(0, 26),
          trimSilence: Boolean($('elTrimSilenceChk')?.checked ?? elState.trimSilence),
          normalizeLoudness: Boolean($('elLoudnormChk')?.checked ?? elState.normalizeLoudness)
        });
        if (retryRes && retryRes.ok) {
          task.status = 'done'; task.error = ''; task.filePath = retryRes.filePath; task.filename = retryRes.filename;
          task.driveLink = retryRes.driveLink || ''; task.segments = Array.isArray(retryRes.segments) ? retryRes.segments : [];
          return { ok: true, res: retryRes };
        }
      }
    }
    task.status = 'failed';
    task.error = 'ElevenLabs 专属池与谷歌公用池均无可用额度，请在「🌐 谷歌公用池」补充账号或填写 API Key';
    return { ok: false, error: task.error };
  }

  async function runElevenQueue() {
    if (elQueueRunning) return;
    const pending = elState.tasks.filter((t) => t.status === 'pending');
    if (pending.length === 0) return showToast('当前没有待配音任务');
    elQueueRunning = true;
    elQueueAbort = false;
    $('elStopQueueBtn')?.classList.remove('hidden');
    let ok = 0; let fail = 0;
    try {
      for (const task of pending) {
        if (elQueueAbort) break;
        task.status = 'running';
        task.error = '';
        renderTaskListUI();
        const r = await executeSingleVoiceTask(task);
        if (r.ok) ok += 1; else fail += 1;
        saveElState();
        renderTaskListUI();
      }
      await persist();
      if (typeof window.renderVeloComputePoolView === 'function') window.renderVeloComputePoolView();
      showToast(`🎙️ 配音批处理完成：成功 ${ok} 条，失败 ${fail} 条`, 4500);
    } finally {
      elQueueRunning = false;
      elQueueAbort = false;
      $('elStopQueueBtn')?.classList.add('hidden');
      renderTaskListUI();
    }
  }

  async function scanVoiceTable({ autoRun = false, silent = false } = {}) {
    if (elWatchBusy) return 0;
    const mode = $('elCloudModeSelect')?.value || elState.cloudMode || 'gsheet_sa';
    const urlOrPath = ($('elCloudSheetUrlInput')?.value || elState.cloudSheetUrl || '').trim();
    const tabName = ($('elCloudTabNameInput')?.value || elState.cloudTabName || '').trim();
    if (!urlOrPath) {
      if (!silent) showToast('⚠️ 请先填写共享云端表格链接或选择本地 Excel 文件');
      return 0;
    }
    elWatchBusy = true;
    try {
      const res = await window.deskAPI?.elevenlabsImportVoiceTable?.({
        sourceMode: mode,
        excelFilePath: mode === 'excel' ? urlOrPath : '',
        cloudSheetUrl: mode !== 'excel' ? urlOrPath : '',
        sheetTabName: tabName,
        targetFolderUrl: ($('elDriveFolderUrlInput')?.value || '').trim(),
        onlyPending: true
      });
      if (!res || !res.ok) {
        if (!silent) showToast(`❌ ${res?.error || '读取配音表格失败'}`, 4000);
        return 0;
      }
      const list = Array.isArray(res.tasks) ? res.tasks : [];
      let added = 0;
      for (const it of list) {
        const dk = `${mode}|${urlOrPath}|${it.rowNumber}|${it.frText}`;
        if (elWatchedKeys.has(dk)) continue;
        elWatchedKeys.add(dk);
        elState.tasks.unshift({
          id: `el_${Date.now()}_${added}_${Math.random().toString(36).slice(2, 5)}`,
          title: it.outputName || (it.zhText || '').slice(0, 30) || `第${it.rowNumber}行`,
          zhText: it.zhText || '',
          frText: it.frText || '',
          presetName: it.voicePresetName || '',
          voiceName: elState.activeVoice?.name || 'Rachel',
          status: 'pending',
          tableMeta: it.tableMeta
        });
        added += 1;
      }
      saveElState();
      renderTaskListUI();
      if (added > 0) {
        showToast(`☁️ 从共用云端表格抓取 ${added} 条「待配音」任务`, 3800);
        if (autoRun) await runElevenQueue();
      } else if (!silent) {
        showToast('☁️ 表格中暂无新的「待配音」行');
      }
      return added;
    } finally {
      elWatchBusy = false;
    }
  }

  function wireElevenLabsStudio() {
    loadElState();
    if ($('elOutputDirInput')) $('elOutputDirInput').value = elState.outputDir || '';
    if ($('elDriveFolderUrlInput')) $('elDriveFolderUrlInput').value = elState.driveFolderUrl || '';
    if ($('elApiKeyInput')) $('elApiKeyInput').value = elState.apiKey || '';
    if ($('elStripAnnChk')) $('elStripAnnChk').checked = elState.stripAnnotations !== false;
    if ($('elTrimSilenceChk')) $('elTrimSilenceChk').checked = elState.trimSilence !== false;
    if ($('elLoudnormChk')) $('elLoudnormChk').checked = elState.normalizeLoudness !== false;
    if ($('elCloudModeSelect')) $('elCloudModeSelect').value = elState.cloudMode || 'gsheet_sa';
    if ($('elCloudSheetUrlInput')) $('elCloudSheetUrlInput').value = elState.cloudSheetUrl || '';
    if ($('elCloudTabNameInput')) $('elCloudTabNameInput').value = elState.cloudTabName || '';
    if ($('elAutoMarkPressPendingChk')) $('elAutoMarkPressPendingChk').checked = Boolean(elState.autoMarkPressPending);

    renderActiveVoiceUI();
    renderPresetSelectUI();
    refreshAccountSelectUI();
    renderTaskListUI();

    window.__veloxRefreshElevenLabsUI = () => {
      refreshAccountSelectUI();
      renderTaskListUI();
      if (voiceCatalog.length === 0) fetchLiveVoices();
    };

    // Smart Press 工作台行内迷你 🎙️ 一键补配回调
    window.__veloxGenerateElevenLabsForPressRow = async (pressRow) => {
      const task = {
        id: `el_sw_${Date.now()}`,
        title: (pressRow.zhScriptText || pressRow.outputName || '压制行配音').slice(0, 30),
        zhText: pressRow.zhScriptText || '',
        frText: pressRow.scriptText || pressRow.zhScriptText || '',
        voiceName: elState.activeVoice?.name || 'Rachel',
        status: 'running'
      };
      showToast(`🎙️ 正在用「${task.voiceName}」为当前压制行生成配音...`, 3500);
      const r = await executeSingleVoiceTask(task);
      if (r.ok && task.filePath) {
        pressRow.audioPath = task.filePath;
        if (Array.isArray(task.segments) && task.segments.length > 0) pressRow.customSegments = task.segments;
        elState.tasks.unshift(task);
        saveElState();
        renderTaskListUI();
        if (typeof window.addAudioToSmartPressWorkbench === 'function') {
          window.addAudioToSmartPressWorkbench({ audioPath: task.filePath, customSegments: task.segments });
        }
        showToast(`✅ 配音已生成并填入该行（附带 ${task.segments?.length || 0} 段毫秒级字幕时间戳）`, 4200);
      } else {
        showToast(`❌ ${r.error || '生成配音失败'}`, 4200);
      }
    };

    // Antigravity API/MCP 回调
    window.__veloxGetElevenLabsStateForApi = () => ({
      ok: true,
      outputDir: elState.outputDir || '',
      activeVoice: elState.activeVoice,
      presets: elState.presets,
      accounts: getUnifiedGoogleMasterSlots().map((a) => ({ id: a.id, name: a.name, email: a.email, remainingChars: a.remainingChars, blocked: a.blocked })),
      tasks: elState.tasks.slice(0, 30).map((t) => ({ id: t.id, title: t.title, status: t.status, filePath: t.filePath || '', driveLink: t.driveLink || '', error: t.error || '' }))
    });
    window.__veloxRunElevenLabsGenerateForApi = async (p = {}) => {
      const task = {
        id: `el_api_${Date.now()}`,
        title: (p.zhText || p.text || 'AI配音').slice(0, 30),
        zhText: p.zhText || '',
        frText: p.text || '',
        presetName: p.presetName || '',
        status: 'pending'
      };
      elState.tasks.unshift(task);
      const r = await executeSingleVoiceTask(task);
      saveElState();
      renderTaskListUI();
      if (r.ok && p.sendToPress && typeof window.addAudioToSmartPressWorkbench === 'function') {
        window.addAudioToSmartPressWorkbench({ audioPath: task.filePath, zhScriptText: task.zhText, scriptText: task.frText, customSegments: task.segments });
      }
      return r.ok ? { ok: true, filePath: task.filePath, driveLink: task.driveLink, segmentsCount: task.segments?.length || 0 } : { ok: false, error: r.error };
    };

    if ($('elAutoDownloadChk')) {
      $('elAutoDownloadChk').checked = elState.autoDownload !== false;
      $('elAutoDownloadChk').addEventListener('change', (e) => {
        elState.autoDownload = Boolean(e.target.checked);
        saveElState();
        showToast(elState.autoDownload ? '✅ 已开启自动下载到本地目录' : '⏸️ 已关闭自动下载（配音仅暂存试听，点「⬇️ 另存」再保存）');
      });
    }
    $('elPickOutputDirBtn')?.addEventListener('click', async () => {
      const r = await window.deskAPI?.selectFolder?.();
      const dir = typeof r === 'string' ? r : (r && r.ok && r.dirPath ? r.dirPath : '');
      if (dir) {
        elState.outputDir = dir;
        if ($('elOutputDirInput')) $('elOutputDirInput').value = dir;
        saveElState();
        showToast(`📁 已设置配音保存目录：${dir}`);
      }
    });
    ['elOutputDirInput', 'elDriveFolderUrlInput', 'elApiKeyInput', 'elCloudSheetUrlInput', 'elCloudTabNameInput'].forEach((id) => {
      $(id)?.addEventListener('change', () => {
        elState.outputDir = ($('elOutputDirInput')?.value || '').trim();
        elState.driveFolderUrl = ($('elDriveFolderUrlInput')?.value || '').trim();
        elState.apiKey = ($('elApiKeyInput')?.value || '').trim();
        elState.cloudSheetUrl = ($('elCloudSheetUrlInput')?.value || '').trim();
        elState.cloudTabName = ($('elCloudTabNameInput')?.value || '').trim();
        saveElState();
      });
    });
    $('elAccountSelect')?.addEventListener('change', () => { elState.selectedAccountId = $('elAccountSelect').value; saveElState(); });
    $('elModelSelect')?.addEventListener('change', () => { elState.modelId = $('elModelSelect').value; saveElState(); });
    $('elSpeedRange')?.addEventListener('input', () => { elState.speed = parseFloat($('elSpeedRange').value) || 1.0; renderActiveVoiceUI(); saveElState(); });
    $('elStabilityRange')?.addEventListener('input', () => { elState.stability = (parseFloat($('elStabilityRange').value) || 50) / 100; renderActiveVoiceUI(); saveElState(); });
    $('elStyleRange')?.addEventListener('input', () => { elState.style = (parseFloat($('elStyleRange').value) || 0) / 100; renderActiveVoiceUI(); saveElState(); });
    $('elPreviewActiveVoiceBtn')?.addEventListener('click', () => playSampleUrl(elState.activeVoice?.preview_url || '', elState.activeVoice || null, $('elPreviewActiveVoiceBtn')));
    $('elFetchVoicesBtn')?.addEventListener('click', fetchLiveVoices);
    let elSearchTimer = null;
    $('elFilterSearch')?.addEventListener('input', () => {
      renderVoiceCatalogList();
      clearTimeout(elSearchTimer);
      elSearchTimer = setTimeout(() => { fetchLiveVoices(); }, 550);
    });
    ['elFilterLang', 'elFilterGender', 'elFilterAge', 'elFilterUseCase'].forEach((fid) => {
      $(fid)?.addEventListener('change', () => { fetchLiveVoices(); });
    });
    window.deskAPI?.onElevenlabsLoginWindowClosed?.(async (info) => {
      if (info && info.partitionName) {
        const hit = (state?.elevenlabsPool || []).find((x) => (x.sharedPartition || getPoolPartition(x.id)) === info.partitionName);
        if (hit && info.hasToken) {
          hit.status = 'available';
          hit.loginNote = '✅ 已保存 ElevenLabs 登录态';
          await persist();
          if (typeof renderComputePoolView === 'function') renderComputePoolView();
        }
        if (typeof window.__veloxRefreshElevenLabsAccounts === 'function') window.__veloxRefreshElevenLabsAccounts();
        fetchLiveVoices();
      }
    });
    ['elFilterLang', 'elFilterGender', 'elFilterAge', 'elFilterUseCase'].forEach((id) => $(id)?.addEventListener('change', fetchLiveVoices));
    $('elFilterSearch')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') fetchLiveVoices(); });

    $('elPreviewAccountSelect')?.addEventListener('change', (e) => {
      elState.previewAccountId = e.target.value || 'follow';
      saveElState();
      showToast(elState.previewAccountId === 'follow' ? '🤖 试听区已切换为跟随顶部配音账号' : '🎧 已锁定该专用试听账号，正在刷新原站声线库...');
      fetchLiveVoices();
    });

    $('elSavePresetBtn')?.addEventListener('click', () => {
      const vNameShort = String(elState.activeVoice?.name || '人声').split(' - ')[0].trim();
      const langTag = ($('elFilterLang')?.value || '多语').toUpperCase();
      const defName = `${vNameShort}_${langTag}_${Number(elState.speed || 1).toFixed(2)}x`;
      const rawInp = ($('elPresetNameInput')?.value || '').trim();
      const cleanName = rawInp || defName;
      if ($('elPresetNameInput')) $('elPresetNameInput').value = '';
      const idx = elState.presets.findIndex((p) => p.name === cleanName);
      const item = {
        id: idx >= 0 ? elState.presets[idx].id : `ep_${Date.now()}`,
        name: cleanName,
        voiceId: elState.activeVoice?.voice_id || '21m00Tcm4TlvDq8ikWAM',
        publicOwnerId: elState.activeVoice?.public_owner_id || '',
        voiceName: elState.activeVoice?.name || 'Rachel',
        preview_url: elState.activeVoice?.preview_url || '',
        gender: elState.activeVoice?.gender || '',
        age: elState.activeVoice?.age || '',
        language: elState.activeVoice?.language || '',
        modelId: elState.modelId,
        speed: elState.speed,
        stability: elState.stability,
        similarityBoost: elState.similarityBoost,
        style: elState.style
      };
      if (idx >= 0) elState.presets[idx] = item;
      else elState.presets.push(item);
      saveElState();
      renderPresetSelectUI();
      if ($('elPresetSelect')) $('elPresetSelect').value = item.id;
      showToast(`⭐ 已保存配音预设「${cleanName}」`);
    });
    $('elPresetSelect')?.addEventListener('change', () => {
      const p = elState.presets.find((x) => x.id === $('elPresetSelect').value);
      if (!p) return;
      elState.activeVoice = { voice_id: p.voiceId, public_owner_id: p.publicOwnerId || '', name: p.voiceName, preview_url: p.preview_url || '', gender: p.gender || '', age: p.age || '', language: p.language || '' };
      elState.modelId = p.modelId || 'eleven_multilingual_v2';
      elState.speed = Number(p.speed || 1.0);
      elState.stability = Number(p.stability ?? 0.5);
      elState.style = Number(p.style ?? 0);
      saveElState();
      renderActiveVoiceUI();
      renderVoiceCatalogList();
    });
    $('elDeletePresetBtn')?.addEventListener('click', () => {
      const id = $('elPresetSelect')?.value;
      if (!id) return;
      elState.presets = elState.presets.filter((x) => x.id !== id);
      saveElState();
      renderPresetSelectUI();
      showToast('已删除选中的配音预设');
    });

    $('elOpenWebLoginBtn')?.addEventListener('click', async () => {
      const acc = pickBestElevenAccount(1);
      await window.deskAPI?.elevenlabsOpenLoginWindow?.({
        partitionName: acc.partitionName || 'persist:elevenlabs_manual',
        label: acc.slot?.name || 'ElevenLabs 账号',
        url: 'https://elevenlabs.io/app/voice-library'
      });
      showToast('🌐 已打开 ElevenLabs 独立登录窗口，登录完成后关闭窗口再点「拉取原站声线」即可同步', 4500);
    });
    $('elRefreshQuotaBtn')?.addEventListener('click', async () => {
      const slots = getUnifiedGoogleMasterSlots();
      const apiKey = ($('elApiKeyInput')?.value || '').trim();
      if (apiKey) {
        const q = await window.deskAPI?.elevenlabsCheckQuota?.({ apiKey });
        showToast(q?.ok ? `🎙️ API Key 剩余额度：${q.remaining.toLocaleString()} / ${q.limit.toLocaleString()} 字` : `❌ 查询失败：${q?.error || ''}`, 4200);
        return;
      }
      if (slots.length === 0) return showToast('⚠️ 号池为空，请先在「⚡ 账号算力池」导入谷歌母号');
      let okCnt = 0; let totalRem = 0;
      for (const a of slots) {
        const q = await window.deskAPI?.elevenlabsCheckQuota?.({ partitionName: a.partitionName });
        if (q && q.ok) {
          a.slot.elevenRemainingChars = q.remaining;
          a.slot.elevenCharLimit = q.limit;
          if (Number(q.nextResetUnix) > 0) a.slot.elevenNextResetUnix = Number(q.nextResetUnix);
          a.slot.elevenBlocked = false;
          if (q.remaining <= 0) {
            a.slot.status = 'cooldown';
            a.slot.cooldownUntil = Number(q.nextResetUnix) > 0 ? Number(q.nextResetUnix) * 1000 : (Date.now() + 30 * 86400 * 1000);
          } else if (a.slot.status === 'cooldown' || a.slot.status === 'auth_needed') {
            a.slot.status = 'available';
            a.slot.cooldownUntil = 0;
          }
          okCnt += 1; totalRem += q.remaining;
        }
      }
      await persist();
      refreshAccountSelectUI();
      if (typeof window.renderVeloComputePoolView === 'function') window.renderVeloComputePoolView();
      showToast(`🔄 额度刷新完成：${okCnt}/${slots.length} 个母号在线，合计剩余 ${totalRem.toLocaleString()} 字`, 4500);
    });

    // Mode switch: Manual vs Cloud Table
    const switchElMode = (m) => {
      const isManual = m === 'manual';
      if ($('elModeManualBtn')) $('elModeManualBtn').className = isManual ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';
      if ($('elModeCloudBtn')) $('elModeCloudBtn').className = !isManual ? 'btn-primary xs-btn' : 'btn-ghost xs-btn';
      if ($('elManualPane')) { $('elManualPane').classList.toggle('hidden', !isManual); $('elManualPane').style.display = isManual ? 'flex' : 'none'; }
      if ($('elCloudPane')) { $('elCloudPane').classList.toggle('hidden', isManual); $('elCloudPane').style.display = !isManual ? 'flex' : 'none'; }
    };
    $('elModeManualBtn')?.addEventListener('click', () => switchElMode('manual'));
    $('elModeCloudBtn')?.addEventListener('click', () => switchElMode('cloud'));

    const updateManualCounts = () => {
      const { zhList, frList } = extractManualRows();
      const chars = frList.reduce((s, x) => s + x.length, 0);
      if ($('elManualZhCnt')) $('elManualZhCnt').textContent = `${zhList.filter(Boolean).length} 行`;
      if ($('elManualFrCnt')) $('elManualFrCnt').textContent = `${frList.filter(Boolean).length} 行 · ${chars} 字`;
    };
    $('elManualZhInput')?.addEventListener('input', updateManualCounts);
    $('elManualFrInput')?.addEventListener('input', updateManualCounts);

    const enqueueManualTasks = (autoRun = false) => {
      const { zhList, frList } = extractManualRows();
      const total = Math.max(zhList.length, frList.length);
      if (!total) return showToast('⚠️ 请先粘贴外语或中文文案');
      const curPreset = elState.presets.find((x) => x.id === $('elPresetSelect')?.value);
      for (let i = 0; i < total; i += 1) {
        const zh = zhList[i] || '';
        const fr = frList[i] || zh;
        if (!fr) continue;
        elState.tasks.unshift({
          id: `el_${Date.now()}_${i}`,
          title: (zh || fr).slice(0, 30),
          zhText: zh,
          frText: fr,
          presetName: curPreset?.name || '',
          voiceId: elState.activeVoice?.voice_id,
          publicOwnerId: elState.activeVoice?.public_owner_id || '',
          voiceName: elState.activeVoice?.name || 'Rachel',
          status: 'pending'
        });
      }
      saveElState();
      renderTaskListUI();
      if (autoRun) runElevenQueue();
      else showToast(`➕ 已加入 ${total} 条配音任务`);
    };
    $('elEnqueueManualBtn')?.addEventListener('click', () => enqueueManualTasks(false));
    $('elGenerateManualNowBtn')?.addEventListener('click', () => enqueueManualTasks(true));

    $('elCopyPressSheetCfgBtn')?.addEventListener('click', () => {
      const cfg = typeof window.getSmartPressSheetConfigForEleven === 'function' ? window.getSmartPressSheetConfigForEleven() : null;
      if (!cfg) return;
      elState.cloudMode = cfg.sourceMode || 'gsheet_sa';
      elState.cloudSheetUrl = cfg.sourceMode === 'excel' ? cfg.excelFilePath : cfg.cloudSheetUrl;
      elState.cloudTabName = cfg.sheetTabName || '';
      if ($('elCloudModeSelect')) $('elCloudModeSelect').value = elState.cloudMode;
      if ($('elCloudSheetUrlInput')) $('elCloudSheetUrlInput').value = elState.cloudSheetUrl;
      if ($('elCloudTabNameInput')) $('elCloudTabNameInput').value = elState.cloudTabName;
      if (cfg.targetFolderUrl && $('elDriveFolderUrlInput') && !$('elDriveFolderUrlInput').value) {
        $('elDriveFolderUrlInput').value = cfg.targetFolderUrl;
        elState.driveFolderUrl = cfg.targetFolderUrl;
      }
      saveElState();
      showToast('🔗 已同步智能压制工作台的共用表格配置');
    });
    $('elPickExcelBtn')?.addEventListener('click', async () => {
      const r = await window.deskAPI?.batchPickExcelFile?.();
      if (r && r.ok && r.filePath) {
        elState.cloudMode = 'excel';
        elState.cloudSheetUrl = r.filePath;
        if ($('elCloudModeSelect')) $('elCloudModeSelect').value = 'excel';
        if ($('elCloudSheetUrlInput')) $('elCloudSheetUrlInput').value = r.filePath;
        saveElState();
      }
    });
    $('elScanTableOnlyBtn')?.addEventListener('click', () => scanVoiceTable({ autoRun: false, silent: false }));
    $('elScanAndRunBtn')?.addEventListener('click', () => scanVoiceTable({ autoRun: true, silent: false }));

    const syncWatch = () => {
      if (elWatchTimer) { clearInterval(elWatchTimer); elWatchTimer = null; }
      const on = Boolean($('elAutoWatchChk')?.checked);
      const sec = Math.max(15, Number($('elAutoWatchSecSel')?.value) || 60);
      elState.autoWatch = on; elState.autoWatchSec = sec; saveElState();
      if (on) {
        elWatchTimer = setInterval(() => scanVoiceTable({ autoRun: true, silent: true }).catch(() => {}), sec * 1000);
      }
    };
    $('elAutoWatchChk')?.addEventListener('change', () => {
      syncWatch();
      if ($('elAutoWatchChk')?.checked) {
        showToast('🤖 已开启云端配音自动监工');
        scanVoiceTable({ autoRun: true, silent: false });
      }
    });
    $('elAutoWatchSecSel')?.addEventListener('change', syncWatch);

    $('elRunQueueBtn')?.addEventListener('click', runElevenQueue);
    $('elStopQueueBtn')?.addEventListener('click', () => { elQueueAbort = true; showToast('⏹ 正在停止配音队列...'); });
    $('elBatchDownloadBtn')?.addEventListener('click', async () => {
      const paths = elState.tasks.filter((t) => t.filePath).map((t) => t.filePath);
      if (paths.length === 0) return showToast('⚠️ 暂无可下载的已完成音频');
      const r = await window.deskAPI?.elevenlabsExportBatchCopy?.({ filePaths: paths });
      if (r && r.ok) showToast(`📦 已批量保存 ${r.copied} 个音频至：${r.destDir}`, 4500);
    });
    $('elBatchSendPressBtn')?.addEventListener('click', () => {
      const done = elState.tasks.filter((t) => t.filePath);
      if (done.length === 0) return showToast('⚠️ 暂无已完成的配音可送压制');
      if (typeof window.addAudioToSmartPressWorkbench !== 'function') return;
      done.forEach((t) => window.addAudioToSmartPressWorkbench({ audioPath: t.filePath, zhScriptText: t.zhText || '', scriptText: t.frText || '', customSegments: t.segments || null }));
      document.getElementById('navStudioBtn')?.click();
      showToast(`🎬 已将 ${done.length} 条配音（含毫秒级时间戳）批量送入智能压制工作台`);
    });
    $('elClearDoneBtn')?.addEventListener('click', () => {
      elState.tasks = elState.tasks.filter((t) => t.status !== 'done');
      saveElState();
      renderTaskListUI();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(wireElevenLabsStudio, 1400));
  } else {
    setTimeout(wireElevenLabsStudio, 1400);
  }
})();


/* ============================================================================
 * 🖼️ Velo X v0.16.60: 悬停素材自动播放预览 + 🐛 问题反馈与建议提交模块
 * ============================================================================ */
(function initV1660HoverAndFeedback() {
  const $ = (id) => document.getElementById(id);

  let hoverLastSrc = '';
  window.__veloxShowHoverMediaPreview = ({ src, isImg, title, x, y }) => {
    const box = $('swHoverMediaPreview');
    const im = $('swHoverPreviewImg');
    const vd = $('swHoverPreviewVid');
    const tl = $('swHoverPreviewTitle');
    if (!box || !src) return;
    if (tl) tl.textContent = title || '';
    if (src !== hoverLastSrc) {
      hoverLastSrc = src;
      if (isImg) {
        vd?.pause?.();
        vd?.classList.add('hidden');
        if (im) { im.src = src; im.classList.remove('hidden'); }
      } else {
        im?.classList.add('hidden');
        if (vd) {
          vd.src = src;
          vd.currentTime = 0;
          vd.classList.remove('hidden');
          vd.play().catch(() => {});
        }
      }
    }
    const left = Math.min(window.innerWidth - 250, Math.max(12, Number(x || 0) + 18));
    const top = Math.min(window.innerHeight - 350, Math.max(12, Number(y || 0) - 40));
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    box.classList.remove('hidden');
    box.style.display = 'flex';
  };
  window.__veloxHideHoverMediaPreview = () => {
    const box = $('swHoverMediaPreview');
    const vd = $('swHoverPreviewVid');
    hoverLastSrc = '';
    try { vd?.pause?.(); } catch (_) {}
    if (box) { box.classList.add('hidden'); box.style.display = 'none'; }
  };

  function wireFeedbackModal() {
    const modal = $('feedbackModal');
    const openBtn = $('openFeedbackModalBtn');
    const closeBtn = $('fbCloseBtn');
    const cancelBtn = $('fbCancelBtn');
    const submitBtn = $('fbSubmitBtn');
    const fileInput = $('fbFileInput');
    const dropZone = $('fbDropZone');
    const statusMsg = $('fbStatusMsg');
    let shots = [];

    const renderShots = () => {
      if (!dropZone) return;
      if (shots.length === 0) {
        dropZone.innerHTML = '<span class="muted" style="font-size:11.5px;">可将截图拖到这里，或在弹窗内直接按 Ctrl+V / Cmd+V 粘贴（最多 5 张）</span>';
        return;
      }
      dropZone.innerHTML = shots.map((s, idx) => `
        <div style="position:relative;width:72px;height:72px;border-radius:6px;overflow:hidden;border:1px solid rgba(56,189,248,0.45);background:#020617;">
          <img src="${s.previewUrl}" style="width:100%;height:100%;object-fit:cover;display:block;" />
          <button type="button" data-fb-rm="${idx}" style="position:absolute;top:2px;right:2px;width:18px;height:18px;border-radius:999px;border:none;background:rgba(220,38,38,0.9);color:#fff;font-size:11px;cursor:pointer;line-height:1;">×</button>
        </div>`).join('');
      dropZone.querySelectorAll('[data-fb-rm]').forEach((b) => {
        b.addEventListener('click', () => {
          shots.splice(Number(b.getAttribute('data-fb-rm')), 1);
          renderShots();
        });
      });
    };

    const compressAndAddImageFile = (file) => new Promise((resolve) => {
      if (!file || !String(file.type || '').startsWith('image/')) return resolve();
      if (shots.length >= 5) return resolve();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 1440;
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (w > maxDim || h > maxDim) {
              const r = Math.min(maxDim / w, maxDim / h);
              w = Math.round(w * r); h = Math.round(h * r);
            }
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            const outUrl = c.toDataURL('image/jpeg', 0.84);
            if (shots.length < 5) {
              shots.push({ base64: outUrl, mimeType: 'image/jpeg', previewUrl: outUrl });
              renderShots();
            }
          } catch (_) {
            if (shots.length < 5) {
              shots.push({ base64: dataUrl, mimeType: file.type || 'image/png', previewUrl: dataUrl });
              renderShots();
            }
          }
          resolve();
        };
        img.onerror = () => resolve();
        img.src = dataUrl;
      };
      reader.onerror = () => resolve();
      reader.readAsDataURL(file);
    });

    openBtn?.addEventListener('click', async () => {
      document.getElementById('v165SettingsDropdownMenu')?.classList.add('hidden');
      try {
        const savedSender = localStorage.getItem('velox_feedback_sender') || '';
        if ($('fbSenderInput') && savedSender && !$('fbSenderInput').value) $('fbSenderInput').value = savedSender;
        const gpu = await window.deskAPI?.studioDetectGpu?.();
        if ($('fbEnvBadge') && gpu?.ok) $('fbEnvBadge').textContent = `v0.16.60 · ${gpu.platform} · ${gpu.encoder}`;
      } catch (_) {}
      if (statusMsg) statusMsg.textContent = '';
      renderShots();
      modal?.classList.remove('hidden');
    });
    const closeModal = () => modal?.classList.add('hidden');
    closeBtn?.addEventListener('click', closeModal);
    cancelBtn?.addEventListener('click', closeModal);

    fileInput?.addEventListener('change', async (e) => {
      for (const f of Array.from(e.target.files || [])) await compressAndAddImageFile(f);
      e.target.value = '';
    });
    dropZone?.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.style.borderColor = '#38bdf8'; });
    dropZone?.addEventListener('dragleave', () => { dropZone.style.borderColor = 'rgba(148,163,184,0.35)'; });
    dropZone?.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropZone.style.borderColor = 'rgba(148,163,184,0.35)';
      for (const f of Array.from(e.dataTransfer?.files || [])) await compressAndAddImageFile(f);
    });
    modal?.addEventListener('paste', async (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) await compressAndAddImageFile(f);
        }
      }
    });

    submitBtn?.addEventListener('click', async () => {
      const category = $('fbCategorySelect')?.value || '🐛 问题报错';
      const sender = ($('fbSenderInput')?.value || '').trim() || '匿名同事';
      const title = ($('fbTitleInput')?.value || '').trim();
      const description = ($('fbDescTextarea')?.value || '').trim();
      if (!title && !description) {
        if (statusMsg) statusMsg.innerHTML = '<span style="color:#fbbf24;">⚠️ 请先填写标题或详细描述</span>';
        return;
      }
      try { localStorage.setItem('velox_feedback_sender', sender); } catch (_) {}
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ 正在上传反馈与截图...';
      if (statusMsg) statusMsg.innerHTML = '<span class="muted">正在提交到反馈后台，请稍候...</span>';

      const res = await window.deskAPI?.feedbackSubmit?.({
        category, sender, title, description,
        screenshots: shots.map((s) => ({ base64: s.base64, mimeType: s.mimeType })),
        includeLogs: Boolean($('fbIncludeLogsChk')?.checked)
      });
      submitBtn.disabled = false;
      submitBtn.textContent = '🚀 提交反馈';

      if (res && res.ok) {
        if ($('fbTitleInput')) $('fbTitleInput').value = '';
        if ($('fbDescTextarea')) $('fbDescTextarea').value = '';
        shots = [];
        renderShots();
        if (statusMsg) statusMsg.innerHTML = `<span style="color:#4ade80;">✅ 提交成功！已上传 ${res.savedScreenshots || 0} 张截图，负责人可在反馈后台表格中直接查看。</span>`;
        if (typeof showToast === 'function') showToast('✅ 问题反馈已成功提交到后台！', 4000);
        setTimeout(() => closeModal(), 1500);
      } else {
        if (statusMsg) statusMsg.innerHTML = `<span style="color:#fca5a5;">❌ ${escapeHtml(res?.error || '提交失败，请检查网络后重试')}</span>`;
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(wireFeedbackModal, 1200));
  } else {
    setTimeout(wireFeedbackModal, 1200);
  }
})();
