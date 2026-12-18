#!/usr/bin/env node
/**
 * Velo X MCP Server (Zero-Dependency, Standard stdio JSON-RPC 2.0)
 * Connects Antigravity / MCP clients directly to Velo X Local Control API (127.0.0.1:17890).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');

function autoDetectConfig() {
  let port = Number(process.env.VELOX_PORT) || 17890;
  let token = String(process.env.VELOX_TOKEN || '').trim();
  let baseUrl = String(process.env.VELOX_URL || '').trim();

  if (!token) {
    const candidates = [];
    const appDirNames = ['velo-x', 'Velo X'];
    for (const dirName of appDirNames) {
      let base = '';
      if (process.platform === 'darwin') {
        base = path.join(os.homedir(), 'Library', 'Application Support', dirName);
      } else if (process.platform === 'win32') {
        base = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), dirName);
      } else {
        base = path.join(os.homedir(), '.config', dirName);
      }
      candidates.push(path.join(base, 'local-control.json'), path.join(base, 'workspace-state.json'));
    }
    for (const file of candidates) {
      try {
        if (fs.existsSync(file)) {
          const st = JSON.parse(fs.readFileSync(file, 'utf8'));
          const lc = st?.token ? st : st?.localControl;
          if (lc?.token) {
            token = String(lc.token).trim();
            if (lc.port) port = Number(lc.port) || port;
            break;
          }
        }
      } catch (_) {}
    }
  }
  if (!baseUrl) baseUrl = `http://127.0.0.1:${port}`;
  return { baseUrl: baseUrl.replace(/\/+$/, ''), token };
}

function callVeloApi(method, apiPath, bodyObj = null) {
  return new Promise((resolve) => {
    const { baseUrl, token } = autoDetectConfig();
    if (!token) {
      resolve({ ok: false, error: '未配置 VELOX_TOKEN，且未能从本地自动读取。请在 Velo X「设置 -> 本地接口 / Antigravity」复制密钥。' });
      return;
    }
    const url = new URL(`${baseUrl}${apiPath}`);
    const payload = bodyObj ? JSON.stringify(bodyObj) : null;
    const headers = {
      'X-Velo-Token': token,
      'Accept': 'application/json'
    };
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port || 17890,
        path: url.pathname + url.search,
        method,
        headers,
        timeout: 65000
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw || '{}');
            resolve({ statusCode: res.statusCode, ...parsed });
          } catch (_) {
            resolve({ ok: false, statusCode: res.statusCode, raw });
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, error: '请求 Velo X 本地接口超时（请确认 Velo X 已启动且未卡死）' });
    });
    req.on('error', (err) => {
      resolve({ ok: false, error: `无法连接 Velo X 本地接口 (${baseUrl})：${err.message}` });
    });
    if (payload) req.write(payload);
    req.end();
  });
}

const TOOLS = [
  {
    name: 'velox_get_permissions',
    description: '查询用户在 Velo X 中为 Antigravity 开放的各项精细化权限开关状态（调用写操作前可先查询确认已授权范围）。',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'velox_get_status',
    description: '获取 Velo X 实时内存态：全部组员最新消息、唤醒状态、未读红框、休息状态、组长动态、生图等待区/失败数与 ChatGPT 号池可用数。',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'velox_get_account_history',
    description: '获取指定组员（或 leader）最近 10~20 条完整聊天记录，用于分析上下文与排查问题。',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: '组员名称（如 A8）或 ID，或填 leader 查看组长' },
        limit: { type: 'number', description: '返回条数，默认 15，最大 30' }
      },
      required: ['target']
    }
  },
  {
    name: 'velox_wake_and_sync',
    description: '唤醒指定组员/分组（或同步全部已唤醒组员）并立刻抓取最新聊天消息。',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: '组员名称或 ID（与 group/all 三选一）' },
        group: { type: 'string', description: '分组名称或 ID' },
        all: { type: 'boolean', description: '设为 true 时同步全部已唤醒账号' },
        wake: { type: 'boolean', description: '是否先按需唤醒休眠账号，默认 true' }
      }
    }
  },
  {
    name: 'velox_send_message',
    description: '向指定组员、组长或整个分组发送消息（内置串行防冲突锁、5分钟防重发与频控护栏；群发自动异步执行并返回 jobId）。',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: '组员名称（如 A8）或 leader' },
        group: { type: 'string', description: '分组名称（如 A组），群发自动走异步队列' },
        text: { type: 'string', description: '要发送的消息内容' },
        idempotencyKey: { type: 'string', description: '可选幂等去重键，防止重复发送' },
        force: { type: 'boolean', description: '设为 true 跳过 5 分钟重复内容校验' }
      },
      required: ['text']
    }
  },
  {
    name: 'velox_get_job_status',
    description: '查询异步群发任务（jobId）的实时执行进度与每个组员的送达结果。',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: '异步任务 ID' }
      },
      required: ['jobId']
    }
  },
  {
    name: 'velox_mark_read',
    description: '处理完异常后消除指定组员（或全部组员）的红框未读标记。',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: '组员名称或 ID' },
        all: { type: 'boolean', description: '设为 true 时清除全部组员红框未读' }
      }
    }
  },
  {
    name: 'velox_set_rest',
    description: '切换指定组员的休息免监控状态（下班设为休息中，上班恢复监控）。',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: '组员名称或 ID' },
        resting: { type: 'boolean', description: 'true 为休息中，false 为恢复工作监控' }
      },
      required: ['target', 'resting']
    }
  },
  {
    name: 'velox_get_draw_queue',
    description: '查看当前生图并发运行中任务、全局等待区排队列表、失败任务区及最近生图日志。',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'velox_enqueue_draw',
    description: '直接向 Velo X 全局生图等待区推入一条 ChatGPT 生图任务（可用于自动重画不合格图片）。',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: '归属组员名称（如 A8）' },
        prompt: { type: 'string', description: '英文生图提示词' },
        filename: { type: 'string', description: '保存文件名（如 A8_001.png）' }
      },
      required: ['target', 'prompt', 'filename']
    }
  },
  {
    name: 'velox_retry_failed_draws',
    description: '一键重跑全部失败的生图任务，或按 taskId 重跑单条失败任务。',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: '可选，不填则重跑全部失败项' }
      }
    }
  },
  {
    name: 'velox_pool_action',
    description: '管理 ChatGPT 共享号池：恢复冷却到期账号（reset_expired）或全部恢复可用（reset_all）。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['reset_expired', 'reset_all'], description: '默认 reset_expired' }
      }
    }
  },
  {
    name: 'velox_studio_render',
    description: '将本地图片或视频素材推入 Velo X 视频压制队列。',
    inputSchema: {
      type: 'object',
      properties: {
        preset: { type: 'string', description: '预设名称' },
        inputPath: { type: 'string', description: '素材完整本地路径' },
        lang: { type: 'string', description: '语言代码，如 uk 或 ru，默认 uk' }
      },
      required: ['inputPath']
    }
  },
  {
    name: 'velox_get_studio_queue',
    description: '查看当前视频压制队列的任务状态与进度。',
    inputSchema: { type: 'object', properties: {} }
  }
];

async function executeTool(name, args = {}) {
  switch (name) {
    case 'velox_get_permissions':
      return await callVeloApi('GET', '/api/permissions');
    case 'velox_get_status':
      return await callVeloApi('GET', '/api/status');
    case 'velox_get_account_history': {
      const t = encodeURIComponent(String(args.target || ''));
      const lim = Number(args.limit) || 15;
      return await callVeloApi('GET', `/api/account/${t}/history?limit=${lim}`);
    }
    case 'velox_wake_and_sync': {
      if (args.wake !== false && (args.target || args.group)) {
        await callVeloApi('POST', '/api/account/wake', { target: args.target, group: args.group });
      }
      return await callVeloApi('POST', '/api/account/sync', {
        target: args.target,
        group: args.group,
        all: Boolean(args.all)
      });
    }
    case 'velox_send_message':
      return await callVeloApi('POST', '/api/send', args);
    case 'velox_get_job_status':
      return await callVeloApi('GET', `/api/jobs/${encodeURIComponent(String(args.jobId || ''))}`);
    case 'velox_mark_read':
      return await callVeloApi('POST', '/api/account/mark-read', args);
    case 'velox_set_rest':
      return await callVeloApi('POST', '/api/account/rest', args);
    case 'velox_get_draw_queue':
      return await callVeloApi('GET', '/api/draw/queue');
    case 'velox_enqueue_draw':
      return await callVeloApi('POST', '/api/draw/enqueue', args);
    case 'velox_retry_failed_draws':
      return await callVeloApi('POST', '/api/draw/retry-failed', args);
    case 'velox_pool_action':
      return await callVeloApi('POST', '/api/pool/action', { action: args.action || 'reset_expired' });
    case 'velox_studio_render':
      return await callVeloApi('POST', '/api/studio/render', args);
    case 'velox_get_studio_queue':
      return await callVeloApi('GET', '/api/studio/queue');
    default:
      return { ok: false, error: `未知工具: ${name}` };
  }
}

function sendRpc(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch (_) {
    return;
  }
  const { id, method, params } = req;

  // Notifications have no id
  if (id === undefined || id === null) return;

  try {
    if (method === 'initialize') {
      return sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'velox-mcp', version: '0.16.51' }
        }
      });
    }
    if (method === 'ping') {
      return sendRpc({ jsonrpc: '2.0', id, result: {} });
    }
    if (method === 'tools/list') {
      return sendRpc({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    }
    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      const data = await executeTool(toolName, toolArgs);
      return sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
          isError: data?.ok === false
        }
      });
    }
    return sendRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` }
    });
  } catch (err) {
    return sendRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err.message || String(err) }
    });
  }
});
