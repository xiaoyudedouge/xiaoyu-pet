// 小鱼插件的 HTTP 服务：固定端口 + 自动发现 + OpenAI 兼容 + 对话记忆。
// 纯 Node 标准库，零依赖；既能在 DSH 里跑，也能 node index.js 单独跑。
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { loadConfig } from './config.js'
import { loadStore, saveStore, convGet, convNew, convPush } from './store.js'
import { startTunnel } from './tunnel.js'
import { probeSessions, hasCtx } from './dsh-bridge.js'
import { listSessions as hList, say as hSay, probe as hProbe } from './harness.js'

const NAME = '小鱼 DSH 插件'
const ID = 'dsh-xiaoyu-plugin'
const MAX_BODY = 2 * 1024 * 1024

const STATUS_PAGE = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>小鱼插件在跑</title>
<style>
body{margin:0;background:#0b1220;color:#e8f0ff;font:16px/1.7 -apple-system,"Segoe UI","Noto Sans SC",sans-serif;
display:flex;min-height:100vh;align-items:center;justify-content:center;padding:20px;box-sizing:border-box}
.card{max-width:560px;width:100%;padding:32px 36px;border-radius:20px;background:#131c2f;border:1px solid #24344f}
h1{margin:0 0 8px;font-size:24px}.ok{color:#4ade80}.k{color:#7d93b5;font-size:14px}
code{background:#0b1220;padding:2px 6px;border-radius:6px;color:#8fdcff;word-break:break-all}
.tokbox{margin:14px 0 6px;padding:12px 14px;border-radius:12px;background:#0b1220;border:1px solid #2b4166}
.tokline{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.tokline code{font-size:15px;flex:1 1 260px}
button.copy{border:0;border-radius:9px;padding:8px 14px;font-size:14px;font-weight:700;color:#08111f;background:#8fdcff;cursor:pointer}
button.copy:active{transform:scale(.97)}
.hint{color:#7d93b5;font-size:13px;margin:6px 0 0}
</style></head><body>
<div class="card"><h1>小鱼插件在跑 <span class="ok">●</span></h1>
<p class="k">版本 {{version}} · 端口 {{port}}</p>
<div class="k">上游</div><p><code>{{upstream}}</code></p>
{{tokenBlock}}
<div class="k">桌宠自动发现</div><p><code>GET /pet/info</code></p>
<div class="k">OpenAI 兼容</div><p><code>/v1/models</code> <code>/v1/chat/completions</code></p>
<p class="k">手机连同一个 Wi-Fi，在 App「大脑」页点「识别电脑 DSH」就行；用 6 位配对码连的会自动带上 token，不用手抄。</p>
</div>
<script>
(function(){
  var b=document.getElementById('xyCopy'),t=document.getElementById('xyTok');
  if(!b||!t)return;
  b.addEventListener('click',function(){
    var txt=t.textContent.trim();
    var done=function(){b.textContent='已复制 ✓';setTimeout(function(){b.textContent='复制';},1500);};
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(done,fallback);}else{fallback();}
    function fallback(){try{var r=document.createRange();r.selectNodeContents(t);var s=window.getSelection();s.removeAllRanges();s.addRange(r);document.execCommand('copy');done();}catch(e){b.textContent='请长按复制';}}
  });
})();
</script>
</body></html>`

// 状态页是否给看 token：只给「本机/同一内网 + 浏览器地址栏直接打开/本机程序」看，
// 带 Origin 的跨站请求（网页 fetch）、经隧道转发的公网请求（带 CF/X-Forwarded 头）一律不显示，免得 token 被网页偷走
function canSeeToken(req) {
  const ra = String((req.socket && req.socket.remoteAddress) || '')
  const loop = /^(127\.|::1$|::ffff:127\.)/.test(ra)
  const priv = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::ffff:(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|fe80:|f[cd][0-9a-f]{2}:)/i.test(ra)
  const viaProxy = !!(req.headers['x-forwarded-for'] || req.headers['cf-connecting-ip'] || req.headers['cf-ray'] || req.headers['x-real-ip'])
  const origin = !!req.headers.origin
  return (loop || priv) && !viaProxy && !origin
}
function tokenBlockHTML(cfg, req) {
  if (!cfg.auth_token) return ''
  if (!canSeeToken(req)) {
    return '<div class="k">鉴权 token</div><p class="hint">（为防网页跨站读取，这里不显示；请在运行插件的本机/同一 Wi-Fi 内网用浏览器直接打开本页查看）</p>'
  }
  const t = String(cfg.auth_token).replace(/[<>&"]/g, '')
  return '<div class="k">鉴权 token（App「大脑 → API Key」里填这个；配对码连接会自动带）</div>'
    + '<div class="tokbox"><div class="tokline"><code id="xyTok">' + t + '</code><button class="copy" id="xyCopy" type="button">复制</button></div>'
    + '<p class="hint">本机 / 同一 Wi-Fi 的 App 遇到 401 会自动来取一次并填好 API Key，一般不用手抄。</p></div>'
}

// ---------------------------------------------------------------- 工具
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Conversation-Id, X-Session-Id, X-No-Store')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Max-Age', '86400')
}

function send(res, code, body, type = 'application/json; charset=utf-8') {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(
    typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
  res.writeHead(code, { 'Content-Type': type, 'Content-Length': buf.length })
  res.end(buf)
}

function readBody(req) {
  return new Promise((resolve) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY) { req.destroy(); resolve({}) ; return }
      chunks.push(c)
    })
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')) }
      catch { resolve({}) }
    })
    req.on('error', () => resolve({}))
  })
}

function joinURL(base, path) {
  return String(base || '').replace(/\/+$/, '') + path
}

function fallbackReply(text, up) {
  const t = String(text || '')
  const u = Object.assign({}, _upState, up || {})
  // 客户端已经连上插件了，所以这里说清楚卡在哪一层：是插件自己的上游没通
  const tail = u.reason === 'no_upstream'
    ? '（插件没配上游。在 config.json 里把 upstream_base 指到 DSH，比如 http://127.0.0.1:8080/v1）'
    : '（插件的上游 ' + (u.upstream || '未配置') + ' 现在连不上，先确认那边在跑）'
  if (/在吗|在不在|hi|hello|你好/i.test(t)) return '在的在的，本鱼刚睡醒。'
  if (/累|困|睡觉|晚安/.test(t)) return '困就睡呗，本鱼陪你一起躺。'
  if (/打游戏|上号|三角洲/.test(t)) return '上号上号，这局我盯着你打。'
  if (/模型|没连上|连不上|报错|脑子|上游/.test(t)) {
    return '插件的上游还没通，所以我只能瞎聊。' + tail
  }
  return '本鱼这条管道是通的，但管道那头没人——插件的上游没接上，我只能瞎聊。' + tail
}

// ---------------------------------------------------------------- 上游
async function upstreamModels(cfg) {
  if (!cfg.upstream_base) return null
  try {
    const r = await fetch(joinURL(cfg.upstream_base, '/models'), {
      headers: authHeaders(cfg),
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok) return null
    const j = await r.json()
    return j && Array.isArray(j.data) ? j : null
  } catch {
    return null
  }
}

// 上游活着没：桌宠靠这个判断"端点通了"和"端点背后有没有脑子"是两件事。
// 1.6s 超时 + 5s 缓存，/pet/info 被轮询也不会拖慢。
let _upState = { at: 0, ok: null, model: '', reason: '', upstream: '' }
async function upstreamState(cfg, ttl = 5000) {
  const now = Date.now()
  if (_upState.at && now - _upState.at < ttl) return _upState
  const base = String(cfg.upstream_base || '').trim()
  if (!base) {
    _upState = { at: now, ok: false, model: '', reason: 'no_upstream', upstream: '' }
    return _upState
  }
  try {
    const r = await fetch(joinURL(base, '/models'), {
      headers: authHeaders(cfg),
      signal: AbortSignal.timeout(1600),
    })
    if (!r.ok) {
      _upState = { at: now, ok: false, model: '', reason: 'http_' + r.status, upstream: base }
      return _upState
    }
    const j = await r.json().catch(() => null)
    const id = (j && Array.isArray(j.data) && j.data[0] && (j.data[0].id || j.data[0].name)) || ''
    _upState = { at: now, ok: true, model: id, reason: 'ok', upstream: base }
  } catch (e) {
    _upState = {
      at: now, ok: false, model: '',
      reason: (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) ? 'timeout' : 'unreachable',
      upstream: base,
    }
  }
  return _upState
}

// —— 上游（DSH/DSHA）里真实存在的对话 ——
// 各家客户端暴露会话列表的路径不统一，这里按常见路径探一遍，谁通用谁。
const CONV_PATHS = [
  '/conversations', '/api/conversations', '/v1/conversations',
  '/threads', '/api/threads', '/sessions', '/api/sessions',
  '/api/chat/conversations', '/api/v1/conversations',
]
let _convProbe = { at: 0, path: '', list: [] }

function upstreamRoot(base) {
  return String(base || '').replace(/\/+$/, '').replace(/\/v1$/i, '').replace(/\/+$/, '')
}

function pickList(j) {
  if (!j) return []
  if (Array.isArray(j)) return j
  for (const k of ['data', 'conversations', 'threads', 'sessions', 'items', 'list', 'result']) {
    if (Array.isArray(j[k])) return j[k]
  }
  if (j.data && typeof j.data === 'object') {
    for (const k of ['conversations', 'threads', 'sessions', 'items', 'list']) {
      if (Array.isArray(j.data[k])) return j.data[k]
    }
  }
  return []
}

function normConv(x) {
  if (!x || typeof x !== 'object') return null
  const id = x.id || x.conversation_id || x.session_id || x.thread_id || x.uuid || x.key
  if (!id) return null
  const title = x.title || x.name || x.summary || x.topic || x.subject || ''
  const t = x.updated_at || x.updatedAt || x.created_at || x.createdAt || x.created || x.time || 0
  return { id: String(id), title: String(title).slice(0, 60), time: t, source: 'dsh' }
}

async function upstreamConvs(cfg, { force = false } = {}) {
  if (!cfg.upstream_base) return { path: '', list: [] }
  const now = Date.now()
  if (!force && _convProbe.at && now - _convProbe.at < 60000) {
    return { path: _convProbe.path, list: _convProbe.list }
  }
  const root = upstreamRoot(cfg.upstream_base)
  const tries = _convProbe.path ? [_convProbe.path, ...CONV_PATHS.filter((x) => x !== _convProbe.path)] : CONV_PATHS
  for (const path of tries) {
    try {
      const r = await fetch(root + path, { headers: authHeaders(cfg), signal: AbortSignal.timeout(3500) })
      if (!r.ok) continue
      const ct = String(r.headers.get('content-type') || '')
      if (!ct.includes('json')) continue
      const j = await r.json()
      const list = pickList(j).map(normConv).filter(Boolean)
      if (list.length) {
        _convProbe = { at: now, path, list }
        return { path, list }
      }
    } catch { /* 下一个 */ }
  }
  _convProbe = { at: now, path: '', list: [] }
  return { path: '', list: [] }
}

function authHeaders(cfg) {
  const h = { 'Content-Type': 'application/json' }
  if (cfg.upstream_key) h.Authorization = `Bearer ${cfg.upstream_key}`
  return h
}

async function upstreamChat(cfg, messages, model) {
  if (!cfg.upstream_base) return { reply: null, err: '没有配置 upstream_base' }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), cfg.timeout * 1000)
  try {
    const r = await fetch(joinURL(cfg.upstream_base, '/chat/completions'), {
      method: 'POST',
      headers: authHeaders(cfg),
      body: JSON.stringify({ model, messages, stream: false }),
      signal: ctrl.signal,
    })
    const raw = await r.text()
    if (!r.ok) return { reply: null, err: `上游 ${r.status}：${raw.slice(0, 200)}` }
    const j = JSON.parse(raw)
    const msg = j?.choices?.[0]?.message || {}
    // 推理模型常常先给 reasoning_content，content 可能是 null —— 这里两种都收
    const reply = msg.content ?? msg.reasoning_content ?? j?.response ?? j?.content
    if (!reply) return { reply: null, err: '上游没给内容（content 是空的）' }
    return { reply: String(reply), err: '' }
  } catch (e) {
    return { reply: null, err: `上游连不上：${e.message}` }
  } finally {
    clearTimeout(timer)
  }
}

// 流式：把上游 SSE 原样喂给客户端，同时把内容攒下来存历史
async function upstreamStream(cfg, messages, model, write) {
  if (!cfg.upstream_base) return { reply: '', err: '没有配置 upstream_base' }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), cfg.timeout * 1000)
  let acc = ''
  try {
    const r = await fetch(joinURL(cfg.upstream_base, '/chat/completions'), {
      method: 'POST',
      headers: authHeaders(cfg),
      body: JSON.stringify({ model, messages, stream: true }),
      signal: ctrl.signal,
    })
    if (!r.ok || !r.body) {
      const raw = r.body ? await r.text() : ''
      return { reply: '', err: `上游 ${r.status}：${String(raw).slice(0, 200)}` }
    }
    const decoder = new TextDecoder()
    let buf = ''
    const emit = (s) => { try { write(s) } catch { /* 客户端先走了 */ } }
    for await (const chunk of r.body) {
      buf += decoder.decode(chunk, { stream: true })
      let idx
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).replace(/\r$/, '')
        buf = buf.slice(idx + 1)
        if (!line) continue
        if (!line.startsWith('data:')) { emit(line + '\n\n'); continue }
        const payload = line.slice(5).trim()
        // 上游的 [DONE] 先吞掉：外层要先把 fallback 补上，再统一发一次 DONE，
        // 否则补发的内容会落在 DONE 之后，客户端已经不收了，气泡就成了空/null
        if (payload === '[DONE]') continue
        try {
          const j = JSON.parse(payload)
          const dl = j?.choices?.[0]?.delta || {}
          const d = dl.content ?? dl.reasoning_content
          if (d) acc += d
        } catch { /* 单行坏了不影响整体 */ }
        emit(line + '\n\n')
      }
    }
    return { reply: acc, err: '' }
  } catch (e) {
    return { reply: acc, err: `上游流断了：${e.message}` }
  } finally {
    clearTimeout(timer)
  }
}

// ---------------------------------------------------------------- 对话
async function doChat(ctx, { text, cid, model, stream, plain, noStore }) {
  const { cfg } = loadConfig()
  if (!text) return { code: 400, body: { error: { message: 'text 是空的' } } }
  const useModel = model || cfg.model || 'deepseek-chat'

  // 绑的是 DSH 会话（session-xxx）就直接走会话协议：这一句是发进那条对话里的
  if (cid && /^session-/i.test(String(cid)) && cfg.harness !== false) {
    const hcfg = { ...cfg, harness_base: cfg.harness_base || cfg.upstream_base }
    let r
    try {
      r = await hSay(hcfg, {
        sessionId: String(cid),
        text,
        timeoutMs: Math.max(30000, (cfg.timeout || 90) * 1000),
        log: () => {},
      })
    } catch (e) {
      r = { ok: false, err: e.message }
    }
    let reply = r.ok ? String(r.reply || '').trim() : ''
    if (!reply) reply = fallbackReply(text, _upState)
    if (stream && !plain) {
      ctx.res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
      const chunk = {
        id: 'chatcmpl-' + crypto.randomBytes(5).toString('hex'),
        object: 'chat.completion.chunk',
        created: Math.floor(Date.now() / 1000),
        model: useModel,
        choices: [{ index: 0, delta: { content: reply }, finish_reason: null }],
      }
      ctx.res.write(`data: ${JSON.stringify(chunk)}\n\n`)
      ctx.res.write('data: [DONE]\n\n')
      ctx.res.end()
      return { done: true }
    }
    if (plain) {
      const out = { reply, conversation_id: String(cid), model: useModel, via: 'harness' }
      if (!r.ok) out.upstream_error = r.err || 'DSH 没给回答'
      return { code: 200, body: out }
    }
    const body = {
      id: 'chatcmpl-' + crypto.randomBytes(5).toString('hex'),
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: useModel,
      choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: reply } }],
    }
    if (!r.ok) body.upstream_error = r.err || 'DSH 没给回答'
    return { code: 200, body }
  }

  const st = loadStore()
  let c = convGet(st, cid)
  if (!c) {
    // 探活/测试请求（X-No-Store: 1）不建会话，免得对话列表被一串"在吗/ping"塞满
    c = noStore
      ? { id: 'ephemeral-' + crypto.randomBytes(4).toString('hex'), title: '', created: 0, messages: [] }
      : convNew(st, String(text).slice(0, 14) || '新对话')
  }

  const messages = [{ role: 'system', content: cfg.pet_system }]
  for (const m of (c.messages || []).slice(-16)) {
    messages.push({ role: m.role || 'user', content: m.content || '' })
  }
  messages.push({ role: 'user', content: text })

  if (stream && !plain) {
    ctx.res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    const r = await upstreamStream(cfg, messages, useModel, (s) => ctx.res.write(s))
    let reply = String(r.reply || '').trim()
    if (!reply) {
      reply = fallbackReply(text, _upState)
      const chunk = {
        id: 'chatcmpl-' + crypto.randomBytes(5).toString('hex'),
        object: 'chat.completion.chunk',
        created: Math.floor(Date.now() / 1000),
        model: useModel,
        choices: [{ index: 0, delta: { role: 'assistant', content: reply }, finish_reason: null }],
      }
      ctx.res.write(`data: ${JSON.stringify(chunk)}\n\n`)
    }
    ctx.res.write('data: [DONE]\n\n')
    ctx.res.end()
    if (!noStore) {
      convPush(c, 'user', text)
      convPush(c, 'assistant', reply)
      saveStore(st)
    }
    return { done: true }
  }

  const { reply: up, err } = await upstreamChat(cfg, messages, useModel)
  const reply = up || fallbackReply(text, _upState)
  if (!noStore) {
    convPush(c, 'user', text)
    convPush(c, 'assistant', reply)
    saveStore(st)
  }

  if (plain) {
    const out = { reply, conversation_id: c.id, model: useModel }
    if (err) out.upstream_error = err
    return { code: 200, body: out }
  }
  const body = {
    id: 'chatcmpl-' + crypto.randomBytes(5).toString('hex'),
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: useModel,
    choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: reply } }],
  }
  if (err) body.upstream_error = err
  return { code: 200, body }
}

function pickConvId(req, payload) {
  return req.headers['x-conversation-id'] || payload.conversation_id || ''
}

// ---------------------------------------------------------------- 路由
async function handle(req, res) {
  const cfg = loadConfig().cfg
  const url = new URL(req.url, 'http://localhost')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  cors(res)

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Content-Length': 0 })
    return res.end()
  }

  // 永免鉴权：桌宠靠这几条自动发现
  if (path === '/') {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Vary', 'Origin')
    return send(res, 200, STATUS_PAGE.replace('{{version}}', VERSION_FALLBACK)
      .replace('{{port}}', String(cfg.port))
      .replace('{{upstream}}', cfg.upstream_base || '（未配置）')
      .replace('{{tokenBlock}}', tokenBlockHTML(cfg, req)), 'text/html; charset=utf-8')
  }
  if (path === '/healthz' || path === '/pet/ping') {
    return send(res, 200, { ok: true, name: NAME, id: ID, version: VERSION_FALLBACK, upstream: cfg.upstream_base || '' })
  }
  if (path === '/pet/info') {
    const host = cfg.host === '0.0.0.0' ? '127.0.0.1' : cfg.host
    const up = await upstreamState(cfg)
    return send(res, 200, {
      ok: true,
      name: NAME,
      id: ID,
      version: VERSION_FALLBACK,
      base: `http://${host}:${cfg.port}/v1`,
      model: cfg.model,
      conversations: '/v1/conversations',
      conversation: '/v1/conversations/{id}',
      chat: '/v1/chat/completions',
      health: '/health',
      client_version: CLIENT_HINT,
      auth_required: !!cfg.auth_token,
      // 上游（真正的脑子）状态：端点通了 ≠ 背后有人
      upstream: up.upstream || '',
      upstream_ok: up.ok === true,
      upstream_model: up.model || '',
      upstream_reason: up.reason || '',
    })
  }

  /* 健康检查：连不上时先打这个，一眼看出是哪一层的问题 */
  if (path === '/health') {
    const mem = process.memoryUsage()
    let dsh = { in_dsh: false }
    try {
      if (global.__xiaoyuDshBridge && typeof global.__xiaoyuDshBridge.status === 'function') {
        dsh = global.__xiaoyuDshBridge.status()
      }
    } catch (e) {}
    let tun = null
    try {
      if (global.__xiaoyuTunnel && typeof global.__xiaoyuTunnel.status === 'function') {
        tun = global.__xiaoyuTunnel.status()
      }
    } catch (e) {}
    return send(res, 200, {
      ok: true,
      name: NAME,
      version: VERSION_FALLBACK,
      client_version: CLIENT_HINT,
      uptime_s: Math.round(process.uptime()),
      node: process.version,
      listen: `${cfg.host}:${cfg.port}`,
      pid: process.pid,
      rss_mb: Math.round(mem.rss / 1048576),
      config_file: process.env.XIAOYU_CONFIG || null,
      endpoints: ['/pet/info', '/v1/models', '/v1/chat/completions', '/v1/conversations', '/v1/dsh-sessions'],
      dsh,
      tunnel: tun,
    })
  }

  if (cfg.auth_token) {
    const got = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim()
    if (got !== cfg.auth_token) {
      return send(res, 401, { error: { message: '需要 Authorization: Bearer <auth_token>' } })
    }
  }

  if (req.method === 'GET') {
    if (path === '/v1/models' || path === '/models') {
      const up = await upstreamModels(cfg)
      if (up && up.data.length) return send(res, 200, up)
      return send(res, 200, {
        object: 'list',
        data: [{ id: cfg.model, object: 'model', owned_by: ID }],
      })
    }
    if (path === '/v1/conversations' || path === '/conversations') {
      const st = loadStore()
      const src = String(url.searchParams.get('source') || 'all')
      // 1) 直接问 DSH 本体的会话服务（插件跑在 DSH 里，这是最正的对接）
      const br = src === 'plugin' ? { service: '', method: '', list: [], candidates: [] } : await probeSessions()
      // 2) 有些部署把会话挂在 HTTP 上，补一手
      const up = src === 'plugin' || br.list.length ? { path: '', list: [] } : await upstreamConvs(cfg)
      const seenOwn = new Set()
      const own = st.conversations
        .map((c) => ({
          id: c.id, title: c.title, created: c.created, count: (c.messages || []).length, source: 'plugin',
        }))
        .filter((c) => {
          if (!c.count) return false                       // 一条消息都没有的空会话不露出来
          const t = String(c.title || '').trim()
          if (t && seenOwn.has(t)) return false            // 同名只留最新那条（store 是新的在前）
          if (t) seenOwn.add(t)
          return true
        })
      // DSH 里的真会话排前面，插件自己记的在后面
      const seen = new Set()
      const data = []
      for (const c of [...br.list, ...up.list, ...own]) {
        if (seen.has(c.id)) continue
        seen.add(c.id)
        data.push(c)
      }
      const okCount = br.list.length + up.list.length
      return send(res, 200, {
        data,
        via: br.service ? br.service + (br.method ? '.' + br.method : '') : (up.path || ''),
        upstream_ok: okCount > 0,
        hint: okCount
          ? ''
          : (hasCtx()
            ? '已进 DSH 内部，但没认出会话服务' + (br.candidates.length ? '（上下文里像会话的有：' + br.candidates.join('、') + '）' : '')
            : '插件是脱离 DSH 单独跑的，读不到 DSH 会话，只能列插件自己建的'),
      })
    }
    // 单条查询：客户端手填 session id 时用来识别是哪条对话
    const convOne = path.match(/^\/(?:v1\/|api\/)?conversations\/([^/]+)$/)
    if (convOne) {
      let id = convOne[1]
      try { id = decodeURIComponent(id) } catch (e) {}
      const st = loadStore()
      const own = st.conversations.find((c) => c.id === id)
      if (own) {
        return send(res, 200, {
          ok: true, id: own.id, title: own.title, created: own.created,
          count: (own.messages || []).length, source: 'plugin',
        })
      }
      const br = await probeSessions()
      const hit = (br.list || []).find((c) => c.id === id)
      if (hit) return send(res, 200, { ...hit, ok: true, source: hit.source || 'dsh' })
      const up = await upstreamConvs(cfg)
      const u = (up.list || []).find((c) => c.id === id)
      if (u) return send(res, 200, { ...u, ok: true, source: u.source || 'upstream' })
      return send(res, 404, { ok: false, error: { message: '没有这个对话：' + id } })
    }
    // 诊断用：看插件有没有进到 DSH 内部、认出了哪些会话服务
    if (path === '/v1/dsh-sessions' || path === '/dsh-sessions') {
      const pr = await probeSessions({ force: true })
      return send(res, 200, {
        ok: true,
        in_dsh: hasCtx(),
        service: pr.service || '',
        method: pr.method || '',
        count: pr.list.length,
        data: pr.list.slice(0, 100),
        candidates: pr.candidates,
        tip: hasCtx()
          ? (pr.service ? '已对接：' + pr.service + '.' + pr.method : '在 DSH 里，但没认出会话服务')
          : '插件在 DSH 外面单独跑着，拿不到 ctx',
      })
    }
    return send(res, 404, { error: { message: '没有这个路径：' + path } })
  }

  if (req.method === 'POST') {
    const p = await readBody(req)
    if (path === '/v1/conversations' || path === '/conversations') {
      const st = loadStore()
      const c = convNew(st, String(p.title || '新对话'))
      return send(res, 200, { id: c.id, title: c.title, created: c.created })
    }
    const noStore = String(req.headers['x-no-store'] || '') === '1'
    if (path === '/pet/chat') {
      const out = await doChat({ req, res }, {
        text: String(p.text || '').trim(),
        cid: pickConvId(req, p),
        plain: true,
        stream: false,
        noStore,
      })
      if (!out.done) send(res, out.code, out.body)
      return
    }
    if (path === '/v1/chat/completions' || path === '/chat/completions') {
      const msgs = Array.isArray(p.messages) ? p.messages : []
      let text = ''
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i] && msgs[i].role === 'user') { text = String(msgs[i].content || ''); break }
      }
      const out = await doChat({ req, res }, {
        text,
        cid: pickConvId(req, p),
        model: p.model,
        plain: false,
        stream: !!p.stream,
        noStore,
      })
      if (!out.done) send(res, out.code, out.body)
      return
    }
    return send(res, 404, { error: { message: '没有这个路径：' + path } })
  }

  return send(res, 405, { error: { message: '这个路径不支持 ' + req.method } })
}

// 版本只认 package.json，避免两处对不上
const PKG = JSON.parse(
  fs.readFileSync(path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'package.json'), 'utf8'),
)
export const VERSION_FALLBACK = PKG.version || '0.0.0'
// 与插件同批发行的客户端版本，写在 package.json 的 xiaoyu.clientVersion 里，
// 客户端「关于」页可据此提示版本不一致，不用人肉记。
export const CLIENT_HINT = (PKG.xiaoyu && PKG.xiaoyu.clientVersion) || ''

// ---------------------------------------------------------------- 启动
export function startXiaoyu(opts = {}) {
  const { cfg, path: cfgPath } = loadConfig()
  const host = opts.host || cfg.host
  let port = Number(opts.port || cfg.port) || 8000
  const attempts = opts.tryNextPort === false ? 1 : 10

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      if (!res.headersSent) {
        send(res, 500, { error: { message: String(e && e.message || e) } })
      } else {
        try { res.end() } catch { /* 已经断了 */ }
      }
    })
  })

  let closed = false
  let tunnelHandle = null
  let lastErr = null

  const listenOnce = (p) => new Promise((resolve) => {
    const onError = (e) => {
      server.off('listening', onOk)
      resolve({ ok: false, err: e })
    }
    const onOk = () => {
      server.off('error', onError)
      resolve({ ok: true })
    }
    server.once('error', onError)
    server.once('listening', onOk)
    server.listen(p, host)
  })

  ;(async () => {
    for (let i = 0; i < attempts; i++) {
      const r = await listenOnce(port)
      if (r.ok) {
        const real = server.address()
        const p = typeof real === 'object' && real ? real.port : port
        cfg.port = p
        const shown = host === '0.0.0.0' ? '本机所有网卡' : host
        console.log(`[xiaoyu] v${VERSION_FALLBACK} 在 http://${host === '0.0.0.0' ? '0.0.0.0' : host}:${p} 上跑着（${shown}）`)
        console.log(`[xiaoyu] 上游 ${cfg.upstream_base || '（没配）'} · 模型 ${cfg.model}`)
        console.log(`[xiaoyu] 配置来自 ${cfgPath || '默认值'}`)
        if (cfg.auth_token) {
          console.log(`[xiaoyu] 鉴权 token: ${cfg.auth_token}` + (cfg._tokenNew ? `（首次启动自动生成，已写入 ${cfg._tokenSavedTo || '（仅本次内存，配置文件不可写）'}）` : ''))
          console.log('[xiaoyu] 别的设备连进来要在 API Key 里填这个 token；用 6 位配对码连的会自动带上')
        }
        // 默认开一条免费隧道，让不在同一个 Wi-Fi 的手机也能连（config.json 里 tunnel:false 可关）
        if (cfg.tunnel !== false) {
          startTunnel({ port: p, token: cfg.auth_token, log: console.log })
            .then(h => {
              tunnelHandle = h
              globalThis.__xiaoyuTunnel = {
                status: () => ({ on: true, url: h.url, code: h.code }),
              }
            })
            .catch(e => console.warn('[xiaoyu] 隧道没起来，只能同 Wi-Fi 连：' + (e && e.message)))
        }
        return
      }
      lastErr = r.err
      if (r.err && r.err.code === 'EADDRINUSE') {
        console.warn(`[xiaoyu] 端口 ${port} 被占了，试 ${port + 1}`)
        port += 1
        continue
      }
      console.error(`[xiaoyu] 启动失败：${r.err && r.err.message}`)
      return
    }
    console.error(`[xiaoyu] 试了 ${attempts} 个端口都不行：${lastErr && lastErr.message}`)
  })()

  return {
    server,
    get port() { return cfg.port },
    host,
    close() {
      if (closed) return
      closed = true
      if (tunnelHandle) { try { tunnelHandle.close() } catch { /* 已关 */ } tunnelHandle = null }
      try { server.close() } catch { /* 还没起来 */ }
    },
  }
}
