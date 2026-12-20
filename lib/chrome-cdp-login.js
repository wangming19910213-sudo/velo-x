/* Velo X Silent Background Auto-Login Engine (Firefox flow-login.js mechanics + Headless/Visible Chrome CDP) v0.16.58
 * - Ported directly from battle-tested Firefox flow-login.js:
 *   1) Kills CSS slide/fade transitions on accounts.google.com so background pages never freeze at opacity 0.
 *   2) Uses findLoose / findPriorityLoose + full pointer/mouse clickEl + native-setter fillInput.
 *   3) Replaces fragile one-shot booleans with URL-scoped cooldown + boxEmptyAndIdle auto-retype
 *      (eliminates the empty-box stall on accounts.google.com/v3/signin/challenge/pwd).
 *   4) Supports silent background Chrome (macOS open -n -g -j hidden / Win minimized, zero popup, zero headless detection)
 *      with CDP Page.addScriptToEvaluateOnNewDocument webdriver masking, plus optional visible mode.
 *   5) Auto-registers brand-new Google accounts on ChatGPT using 36 rotating realistic names & adult birthdays.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const http = require('http');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const SIGNUP_PROFILES = [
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

function pickRotatingSignupProfile(seedStr = '') {
  const s = String(seedStr || 'default');
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return SIGNUP_PROFILES[Math.abs(hash) % SIGNUP_PROFILES.length];
}

// Unified background-safe login step (runs identically in Electron hidden webview AND Chrome CDP!)
function veloxUnifiedAutoLoginStep(opts) {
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

    const pageTitleLower = String(document.title || '').toLowerCase();
    const isCloudflareGate =
      pageTitleLower.includes('just a moment') ||
      pageTitleLower.includes('请稍候') ||
      pageTitleLower.includes('attention required') ||
      bodyLower.includes('verify you are human') ||
      bodyLower.includes('验证您是真人') ||
      bodyLower.includes('checking if the site connection is secure') ||
      Boolean(document.querySelector('#challenge-running, #turnstile-wrapper, iframe[src*="challenges.cloudflare.com"]'));
    if (isCloudflareGate) {
      return { state: 'waiting', url: href, isCf: true, step: '正在通过 Cloudflare 安全验证…' };
    }

    // 检测 Google 图形验证码 / 拒绝登录页
    if (host === 'accounts.google.com') {
      if (url.includes('signin/rejected')) {
        return { state: 'unsafe_browser', url: href, reason: 'Google 拒绝了当前登录会话（signin/rejected）' };
      }
      const hasGoogleCaptcha = Boolean(
        findVisible('img#captchaimg, input[name="ca"], iframe[src*="recaptcha/api2/bframe"], iframe[src*="recaptcha/enterprise/bframe"]')
      );
      if (hasGoogleCaptcha && sameUrlCount >= 2) {
        return { state: 'failed', url: href, reason: '触发 Google 图形验证码（请点「👁 可视登录」手动输入）' };
      }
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
      return { state: 'waiting', url: href, step: `等待 ChatGPT 登录入口 (${(document.title || host).slice(0, 24)})…` };
    }

    // 2.5) ElevenLabs 判定与「Sign in with Google」自动登录
    if (platform === 'elevenlabs' && (host === 'elevenlabs.io' || host.endsWith('.elevenlabs.io'))) {
      const isAuthPage = /\/(sign-in|sign-up|login|auth)/i.test(location.pathname);
      const hasWorkspaceNav = Boolean(document.querySelector('a[href*="/app/speech-synthesis"], a[href*="/app/voice-library"], button[aria-label*="Account" i], [data-testid*="tts" i], textarea'));
      if (!isAuthPage && hasWorkspaceNav) return { state: 'done', url: href, step: 'ElevenLabs 已登录就绪' };
      if (skipAct) return { state: 'waiting', url: href, step: '等待 ElevenLabs 登录跳转…' };
      if (/onboarding|welcome/i.test(location.pathname)) {
        clickByTextLoose(['skip', 'continue', 'next', 'get started', '跳过', '继续'], 'button');
        return { state: 'acted', url: href, step: '跳过 ElevenLabs 新手引导' };
      }
      if (useGoogleOAuth && clickByTextLoose(['sign in with google', 'continue with google', 'sign up with google', 'google'], 'button, a')) {
        return { state: 'acted', url: href, step: '点击 ElevenLabs「Sign in with Google」' };
      }
      if (!isAuthPage && clickByTextLoose(['sign in', 'log in', '登录'], 'a, button')) {
        return { state: 'acted', url: href, step: '进入 ElevenLabs 登录页' };
      }
      return { state: 'waiting', url: href, step: '等待 ElevenLabs 登录页加载…' };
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
          'button[data-provider="google"]', 'button[data-dd-action-name*="google" i]',
          'form[action*="google" i] button', 'button[value="google"]',
          'button[name="intent"][value*="google" i]', 'a[href*="google" i]'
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

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function httpGetLocalJson(urlStr, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    let parsed;
    try { parsed = new URL(urlStr); } catch (e) { reject(e); return; }
    const req = http.request(
      {
        hostname: parsed.hostname || '127.0.0.1',
        port: Number(parsed.port) || 80,
        path: (parsed.pathname || '/') + (parsed.search || ''),
        method: 'GET',
        timeout: timeoutMs
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
          catch (err) { reject(err); }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('HTTP timeout')));
    req.on('error', reject);
    req.end();
  });
}

async function fetchJsonWithRetry(url, retries = 30, delayMs = 350) {
  for (let i = 0; i < retries; i += 1) {
    try {
      const data = await httpGetLocalJson(url, 3000);
      if (data) return data;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return null;
}

class PureNodeWs {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.socket = null;
    this.readyState = 0;
    this._buf = Buffer.alloc(0);
    this._fragChunks = [];
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
    this._connect();
  }

  _connect() {
    let parsed;
    try { parsed = new URL(this.wsUrl); } catch (err) { setImmediate(() => this.onerror?.(err)); return; }
    const key = crypto.randomBytes(16).toString('base64');
    const req = http.request({
      hostname: parsed.hostname || '127.0.0.1',
      port: Number(parsed.port) || 80,
      path: (parsed.pathname || '/') + (parsed.search || ''),
      method: 'GET',
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': key
      }
    });
    req.on('upgrade', (_res, socket, head) => {
      this.socket = socket;
      this.readyState = 1;
      socket.setNoDelay(true);
      socket.on('data', (chunk) => this._onData(chunk));
      socket.on('error', (err) => { if (this.readyState !== 3) this.onerror?.(err); });
      socket.on('close', () => { if (this.readyState !== 3) { this.readyState = 3; this.onclose?.(); } });
      this.onopen?.();
      if (head && head.length > 0) this._onData(head);
    });
    req.on('response', (res) => { this.readyState = 3; this.onerror?.(new Error(`CDP 握手失败 (HTTP ${res.statusCode})`)); });
    req.on('error', (err) => { this.readyState = 3; this.onerror?.(err); });
    req.end();
  }

  _writeFrame(opcode, payloadBuf) {
    if (!this.socket || this.readyState !== 1) return;
    const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(String(payloadBuf || ''), 'utf8');
    const len = payload.length;
    let hdr;
    if (len < 126) {
      hdr = Buffer.alloc(2); hdr[0] = 0x80 | (opcode & 0x0f); hdr[1] = 0x80 | len;
    } else if (len < 65536) {
      hdr = Buffer.alloc(4); hdr[0] = 0x80 | (opcode & 0x0f); hdr[1] = 0x80 | 126; hdr.writeUInt16BE(len, 2);
    } else {
      hdr = Buffer.alloc(10); hdr[0] = 0x80 | (opcode & 0x0f); hdr[1] = 0x80 | 127; hdr.writeBigUInt64BE(BigInt(len), 2);
    }
    const mask = crypto.randomBytes(4);
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i += 1) masked[i] = payload[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([hdr, mask, masked]));
  }

  send(text) { this._writeFrame(0x1, Buffer.from(String(text), 'utf8')); }

  close() {
    if (this.readyState === 3) return;
    try { this._writeFrame(0x8, Buffer.alloc(0)); } catch (_) {}
    this.readyState = 3;
    try { this.socket?.end(); } catch (_) {}
    try { this.socket?.destroy(); } catch (_) {}
  }

  _onData(chunk) {
    this._buf = this._buf.length ? Buffer.concat([this._buf, chunk]) : Buffer.from(chunk);
    while (this._buf.length >= 2) {
      const b0 = this._buf[0], b1 = this._buf[1];
      const fin = (b0 & 0x80) !== 0, opcode = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f, offset = 2;
      if (payloadLen === 126) {
        if (this._buf.length < 4) break;
        payloadLen = this._buf.readUInt16BE(2); offset = 4;
      } else if (payloadLen === 127) {
        if (this._buf.length < 10) break;
        payloadLen = Number(this._buf.readBigUInt64BE(2)); offset = 10;
      }
      let maskKey = null;
      if (masked) {
        if (this._buf.length < offset + 4) break;
        maskKey = this._buf.subarray(offset, offset + 4); offset += 4;
      }
      if (this._buf.length < offset + payloadLen) break;
      const frameData = Buffer.from(this._buf.subarray(offset, offset + payloadLen));
      this._buf = this._buf.subarray(offset + payloadLen);
      if (masked && maskKey) { for (let i = 0; i < frameData.length; i += 1) frameData[i] ^= maskKey[i & 3]; }
      if (opcode === 0x8) { this.close(); this.onclose?.(); return; }
      if (opcode === 0x9) { try { this._writeFrame(0xa, frameData); } catch (_) {} continue; }
      if (opcode === 0xa) continue;
      if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
        this._fragChunks.push(frameData);
        if (fin) {
          const full = this._fragChunks.length === 1 ? this._fragChunks[0] : Buffer.concat(this._fragChunks);
          this._fragChunks = [];
          try { this.onmessage?.({ data: full.toString('utf8') }); } catch (_) {}
        }
      }
    }
  }
}

class TinyCdpClient {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.ws = null; this.seq = 0; this.pending = new Map(); }
  connect() {
    return new Promise((resolve, reject) => {
      const ws = new PureNodeWs(this.wsUrl);
      this.ws = ws;
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return; settled = true;
        try { ws.close(); } catch (_) {}
        reject(new Error('连接 Chrome 调试通道超时'));
      }, 10000);
      ws.onopen = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(); } };
      ws.onerror = (e) => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error(e?.message || 'CDP 连接失败')); } };
      ws.onclose = () => { for (const [, p] of this.pending) p.reject(new Error('Chrome 页面已关闭')); this.pending.clear(); };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data || '{}'));
          if (msg.id && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id); this.pending.delete(msg.id);
            if (msg.error) p.reject(new Error(msg.error.message || 'CDP 调用失败'));
            else p.resolve(msg.result || {});
          }
        } catch (_) {}
      };
    });
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) { reject(new Error('CDP 未就绪')); return; }
      const id = ++this.seq;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP ${method} 超时`)); }, 12000);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); }
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws?.close(); } catch (_) {} }
}

async function pickBestCdpTarget(port) {
  const targets = await fetchJsonWithRetry(`http://127.0.0.1:${port}/json/list`, 8, 250);
  if (!Array.isArray(targets) || targets.length === 0) return null;
  const pages = targets.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  if (pages.length === 0) return targets.find((t) => t.webSocketDebuggerUrl) || null;
  const authPop = pages.find((t) => /accounts\.google\.com|auth\.openai\.com|auth0\.openai\.com|gds\.google\.com/i.test(String(t.url || '')));
  if (authPop) return authPop;
  const mainApp = pages.find((t) => /chatgpt\.com|labs\.google|flow\.google\.com|elevenlabs\.io/i.test(String(t.url || '')));
  return mainApp || pages[0];
}

let activeLoginAbortController = null;

function stopActiveRealChromeLogin() {
  if (activeLoginAbortController) {
    try { activeLoginAbortController.abort(); } catch (_) {}
    activeLoginAbortController = null;
    return { ok: true, stopped: true };
  }
  return { ok: true, stopped: false };
}

async function runRealChromeCdpLogin({
  chromeBin,
  userDataDir,
  slotId,
  platform,
  startUrl,
  email,
  password,
  twoFactorSecret,
  useGoogleOAuth,
  visibleWindow = false,
  getTotpFn,
  importCookiesFn,
  syncElevenStorageFn,
  partitionName,
  onProgress
}) {
  if (!chromeBin || !fs.existsSync(chromeBin)) {
    return { ok: false, error: '未检测到本机安装的 Google Chrome / Edge，请安装 Chrome 后重试' };
  }

  const port = await getFreePort();
  const safeSlot = String(slotId || 'slot').replace(/[^a-zA-Z0-9_-]/g, '_');
  const profileDir = path.join(userDataDir, 'chrome-login-profiles', safeSlot);
  fs.mkdirSync(profileDir, { recursive: true });

  const signupProfile = pickRotatingSignupProfile(`${slotId}|${email}`);
  const chromeArgs = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1100,820'
  ];

  // 先清理上一次残留的登录 Chrome
  stopActiveRealChromeLogin();

  let proc = null;
  let procExited = false;
  let abortedByUser = false;
  let usedMacOpenHidden = false;
  let cdp = null;
  let activeWsUrl = '';

  const getMacAppBundlePath = (binPath) => {
    const m = String(binPath || '').match(/^(.*\.app)\/Contents\/MacOS\//i);
    return m ? m[1] : '';
  };

  if (!visibleWindow && process.platform === 'darwin') {
    const appBundle = getMacAppBundlePath(chromeBin);
    if (appBundle && fs.existsSync(appBundle)) {
      // macOS 原生后台隐藏启动真实 Chrome：-n 独立实例 / -g 不抢前台焦点 / -j 从第0帧隐藏窗口（100% 真实 GPU Chrome，过 Cloudflare 与 Google 风控且不弹窗！）
      usedMacOpenHidden = true;
      const openArgs = ['-n', '-g', '-j', '-a', appBundle, '--args', ...chromeArgs, startUrl];
      spawn('open', openArgs, { detached: false, stdio: 'ignore' });
    } else {
      chromeArgs.push('--window-position=-2400,-2400', startUrl);
      proc = spawn(chromeBin, chromeArgs, { detached: false, stdio: 'ignore' });
      proc.on('exit', () => { procExited = true; });
    }
  } else if (!visibleWindow && process.platform === 'win32') {
    chromeArgs.push('--start-minimized', '--window-position=-2400,-2400', startUrl);
    proc = spawn(chromeBin, chromeArgs, { detached: false, stdio: 'ignore' });
    proc.on('exit', () => { procExited = true; });
  } else {
    chromeArgs.push(startUrl);
    proc = spawn(chromeBin, chromeArgs, { detached: false, stdio: 'ignore' });
    proc.on('exit', () => { procExited = true; });
  }

  const cleanupProc = () => {
    try {
      if (cdp && cdp.ws && cdp.ws.readyState === 1) {
        cdp.send('Browser.close').catch(() => {});
      }
    } catch (_) {}
    if (proc && !procExited) {
      try { proc.kill('SIGKILL'); } catch (_) { try { proc.kill(); } catch (__) {} }
    }
    if (usedMacOpenHidden && process.platform === 'darwin') {
      // 仅终止使用本槽位独立 profileDir 的 Chrome 实例，绝不碰用户自己的 Chrome！
      setTimeout(() => {
        try { execFile('pkill', ['-9', '-f', profileDir], () => {}); } catch (_) {}
      }, 350);
    }
  };

  const myAbort = {
    abort: () => {
      abortedByUser = true;
      cleanupProc();
    }
  };
  activeLoginAbortController = myAbort;

  const ensureConnectedTarget = async () => {
    const best = await pickBestCdpTarget(port);
    if (!best || !best.webSocketDebuggerUrl) return false;
    if (cdp && cdp.ws && cdp.ws.readyState === 1 && activeWsUrl === best.webSocketDebuggerUrl) return true;
    try { cdp?.close(); } catch (_) {}
    cdp = new TinyCdpClient(best.webSocketDebuggerUrl);
    await cdp.connect();
    activeWsUrl = best.webSocketDebuggerUrl;
    await cdp.send('Page.enable').catch(() => {});
    await cdp.send('Network.enable').catch(() => {});
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'try{Object.defineProperty(navigator,"webdriver",{get:()=>undefined});}catch(_){}'
    }).catch(() => {});
    // 若非 macOS hidden 模式且要求后台运行，立即通过 CDP 最小化窗口
    if (!visibleWindow && !usedMacOpenHidden) {
      try {
        const winInfo = await cdp.send('Browser.getWindowForTarget');
        if (winInfo && winInfo.windowId) {
          await cdp.send('Browser.setWindowBounds', {
            windowId: winInfo.windowId,
            bounds: { windowState: 'minimized' }
          });
        }
      } catch (_) {}
    }
    return true;
  };

  try {
    if (typeof onProgress === 'function') {
      onProgress(visibleWindow ? '正在打开可视 Chrome 窗口...' : '正在启动后台隐身真 Chrome 登录...');
    }
    const initialTargets = await fetchJsonWithRetry(`http://127.0.0.1:${port}/json/list`, 30, 350);
    if (!Array.isArray(initialTargets) || initialTargets.length === 0) {
      return { ok: false, error: '启动 Chrome 后台调试通道失败' };
    }
    const okConn = await ensureConnectedTarget();
    if (!okConn) return { ok: false, error: '未找到 Chrome 页面目标' };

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
    let signupFilled = false;
    let lastStep = '等待页面加载';

    for (let step = 0; step < 48; step += 1) {
      if (abortedByUser) return { ok: false, aborted: true, error: '已手动停止登录' };
      if (procExited) return { ok: false, error: 'Chrome 进程已关闭' };
      await new Promise((r) => setTimeout(r, 1400));
      if (abortedByUser) return { ok: false, aborted: true, error: '已手动停止登录' };

      const connected = await ensureConnectedTarget().catch(() => false);
      if (!connected) continue;

      const urlEval = await cdp.send('Runtime.evaluate', { expression: 'location.href', returnByValue: true }).catch(() => null);
      const curUrl = String(urlEval?.result?.value || '');
      if (curUrl && curUrl !== lastUrl) {
        lastUrl = curUrl;
        sameUrlCount = 0;
        lastActedUrl = '';
        lastActedAt = 0;
      } else {
        sameUrlCount += 1;
      }

      let liveTotp = '';
      if (twoFactorSecret && typeof getTotpFn === 'function') {
        try {
          const t = getTotpFn(twoFactorSecret);
          if (t && t.code) liveTotp = t.code;
        } catch (_) {}
      }

      const elapsedSinceAct = Date.now() - lastActedAt;
      const cooldownMs = curUrl.includes('challenge/totp') ? 5500 : curUrl.includes('challenge/pwd') ? 10000 : 4500;
      const skipAct = (curUrl === lastActedUrl) && (elapsedSinceAct < cooldownMs);
      const pwdCooldownShort = (curUrl === lastActedUrl) && (elapsedSinceAct < 2800);

      const expr = `(${veloxUnifiedAutoLoginStep.toString()})(${JSON.stringify({
        platform,
        email,
        password,
        totpCode: liveTotp,
        totpSecret: Boolean(twoFactorSecret),
        useGoogleOAuth: Boolean(useGoogleOAuth),
        signupProfile,
        skipAct,
        pwdCooldownShort,
        pwdSubmitted: pwdTries > 0 && !pwdRetry,
        totpSubmitted: totpTries > 0 && !totpRetry,
        scTried,
        iapTried,
        sameUrlCount
      })})`;

      const evalRes = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true }).catch(() => null);
      const res = evalRes?.result?.value;
      if (!res) continue;

      if (res.sc) scTried = true;
      if (res.iap) iapTried = true;
      if (res.signupFilled) signupFilled = true;
      if (res.pwdTyped) { pwdTries += 1; pwdRetry = false; }
      if (res.totpTyped) { totpTries += 1; totpRetry = false; }
      if (res.state === 'acted') {
        lastActedUrl = curUrl || res.url || '';
        lastActedAt = Date.now();
      }
      if (res.step) {
        lastStep = res.step;
        if (typeof onProgress === 'function') onProgress(res.step);
      }

      if (res.state === 'pwd_rejected') {
        pwdRejects += 1;
        if (pwdRejects >= 2) return { ok: false, error: 'Google 密码错误或已变更' };
        await new Promise((r) => setTimeout(r, 2000));
        pwdRetry = true; lastActedAt = 0; sameUrlCount = 0;
        continue;
      }
      if (res.state === 'totp_rejected') {
        totpRejects += 1;
        if (totpRejects >= 2) return { ok: false, error: '2FA 验证码错误（请核对密钥）' };
        await new Promise((r) => setTimeout(r, Math.min(31000, 31000 - (Date.now() % 30000))));
        totpRetry = true; lastActedAt = 0; sameUrlCount = 0;
        continue;
      }
      if (res.state === 'failed') {
        return { ok: false, error: res.reason || '登录失败' };
      }
      // 若在 Google 邮箱/密码页填完后仍未跳转，补发一次原生硬件回车键（Bypass 合成事件拦截）
      if (sameUrlCount === 5 && /accounts\.google\.com.*(identifier|challenge\/pwd|challenge\/totp)/i.test(curUrl)) {
        try {
          await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
          await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
        } catch (_) {}
      }

      if (sameUrlCount >= 18 && (Date.now() - lastActedAt > 18000)) {
        let diag = '';
        try {
          const dEval = await cdp.send('Runtime.evaluate', {
            expression: 'JSON.stringify({ t: (document.title||"").slice(0,30), p: location.hostname + location.pathname.slice(0,36) })',
            returnByValue: true
          });
          const d = JSON.parse(dEval?.result?.value || '{}');
          if (d.p || d.t) diag = ` [${d.t || d.p}]`;
        } catch (_) {}
        if (res.isCf) {
          return { ok: false, error: `触发 Cloudflare 人机验证，请点该行「👁 可视登录」手动勾一下复选框${diag}` };
        }
        return { ok: false, error: `页面长时间无响应（停在：${lastStep}）${diag}` };
      }

      if (res.state === 'done') {
        if (typeof onProgress === 'function') onProgress('登录成功，正在同步 Cookie 到 Velo X...');
        await new Promise((r) => setTimeout(r, 1500));
        const ckRes = await cdp.send('Storage.getCookies').catch(() => cdp.send('Network.getAllCookies'));
        const allCookies = Array.isArray(ckRes?.cookies) ? ckRes.cookies : [];
        const domainRe = platform === 'flow'
          ? /(flow\.google\.com|google\.com|labs\.google|googleusercontent\.com|gstatic\.com)$/i
          : platform === 'elevenlabs'
            ? /(elevenlabs\.io|google\.com|googleapis\.com|firebaseapp\.com)$/i
            : /(chatgpt\.com|openai\.com|google\.com)$/i;
        const filtered = allCookies
          .filter((c) => domainRe.test(String(c.domain || '').replace(/^\.+/, '')))
          .map((c) => ({
            name: c.name,
            value: c.value,
            domain: c.domain,
            path: c.path || '/',
            secure: Boolean(c.secure),
            httpOnly: Boolean(c.httpOnly),
            sameSite: c.sameSite ? String(c.sameSite).toLowerCase() : 'lax',
            expirationDate: c.expires && c.expires > 0 ? c.expires : undefined
          }));

        if (filtered.length === 0) return { ok: false, error: '已登录但未读取到有效 Cookie' };
        const imp = await importCookiesFn({ partitionName, cookiesJson: JSON.stringify(filtered) });
        if (!imp || !imp.ok) return { ok: false, error: `同步 Cookie 失败：${imp?.message || '未知错误'}` };

        let elevenSynced = false;
        if (platform === 'elevenlabs' && typeof syncElevenStorageFn === 'function') {
          try {
            if (typeof onProgress === 'function') onProgress('正在同步 ElevenLabs 登录令牌与 Firebase 会话到内置浏览器...');
            const dumpEval = await cdp.send('Runtime.evaluate', {
              awaitPromise: true,
              returnByValue: true,
              expression: `(async () => {
                const out = { origin: location.origin, localStorage: {}, idbRecords: [], accessToken: '' };
                try {
                  for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    const v = localStorage.getItem(k);
                    if (k && v !== null) {
                      out.localStorage[k] = v;
                      if (!out.accessToken && v.includes('stsTokenManager') && v.includes('accessToken')) {
                        try { const p = JSON.parse(v); if (p?.stsTokenManager?.accessToken) out.accessToken = String(p.stsTokenManager.accessToken); } catch (_) {}
                      }
                    }
                  }
                } catch (_) {}
                try {
                  const rows = await new Promise((res) => {
                    const req = indexedDB.open('firebaseLocalStorageDb');
                    req.onerror = () => res([]);
                    req.onsuccess = () => {
                      try {
                        const db = req.result;
                        if (!db.objectStoreNames.contains('firebaseLocalStorage')) return res([]);
                        const tx = db.transaction('firebaseLocalStorage', 'readonly');
                        const st = tx.objectStore('firebaseLocalStorage');
                        const all = st.getAll();
                        all.onsuccess = () => res(Array.isArray(all.result) ? all.result : []);
                        all.onerror = () => res([]);
                      } catch (_) { res([]); }
                    };
                  });
                  out.idbRecords = rows;
                  for (const row of rows) {
                    const t = row?.value?.stsTokenManager?.accessToken;
                    if (t && String(t).length > 40) { out.accessToken = String(t); break; }
                  }
                } catch (_) {}
                return JSON.stringify(out);
              })()`
            });
            const storageDump = JSON.parse(dumpEval?.result?.value || '{}');
            const sr = await syncElevenStorageFn({ partitionName, storageDump });
            elevenSynced = Boolean(sr && sr.ok);
          } catch (_) {}
        }

        return {
          ok: true,
          syncedCookies: filtered.length,
          elevenStorageSynced: elevenSynced,
          signupProfileUsed: signupFilled ? signupProfile : null,
          message: elevenSynced
            ? `后台登录成功并已直通同步 ${filtered.length} 条 Cookie + ElevenLabs 内置会话`
            : `后台登录成功并同步 ${filtered.length} 条 Cookie`
        };
      }
    }

    return { ok: false, error: `登录超时（最后停在：${lastStep}）` };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    if (activeLoginAbortController === myAbort) activeLoginAbortController = null;
    try { cdp?.close(); } catch (_) {}
    cleanupProc();
  }
}

module.exports = {
  SIGNUP_PROFILES,
  pickRotatingSignupProfile,
  veloxUnifiedAutoLoginStep,
  runRealChromeCdpLogin,
  stopActiveRealChromeLogin
};
