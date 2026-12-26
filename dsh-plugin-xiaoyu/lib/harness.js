// 跟 DSH（DeepSeek Harness）的会话协议直接对接。
// 不另存一份历史，也不假装绑定：发消息就是发进 DSH 那条会话里，回答从会话流里读回来。
//
// 协议（DSH Web 0.x）：
//   POST {root}/api/{namespace}/{method}
//   请求 { type:'client-request', rpcId, method, payload:{ args } }
//   回复 { type:'server-response', rpcId, result:{ ok, value } }

function rpcId() {
  return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

function trimBase(base) {
  return String(base || '').trim().replace(/\/+$/, '').replace(/\/v1$/i, '')
}

function headers(cfg) {
  const h = { 'Content-Type': 'application/json' }
  if (cfg.harness_token) h.Authorization = `Bearer ${cfg.harness_token}`
  else if (cfg.upstream_key) h.Authorization = `Bearer ${cfg.upstream_key}`
  return h
}

/** 发一次方法调用，拿 result.value */
export async function call(cfg, method, args, { timeoutMs = 15000 } = {}) {
  const base = trimBase(cfg.harness_base || cfg.upstream_base)
  if (!base) throw new Error('没有配置 harness_base')
  const id = rpcId()
  const r = await fetch(`${base}/api/${method}`, {
    method: 'POST',
    headers: headers(cfg),
    body: JSON.stringify({ type: 'client-request', rpcId: id, method, payload: { args: args || {} } }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  const raw = await r.text()
  if (!r.ok) throw new Error(`DSH ${method} 返回 ${r.status}：${raw.slice(0, 160)}`)
  let j
  try { j = JSON.parse(raw) } catch { throw new Error(`DSH ${method} 回的不是 JSON：${raw.slice(0, 120)}`) }
  if (j && j.type === 'server-response' && j.error) throw new Error(j.error.message || String(j.error))
  const res = (j && j.result) || {}
  if (res.ok === false) throw new Error(res.error?.message || `${method} 没成功`)
  return res.value !== undefined ? res.value : res
}

// 会话目录：不同版本的方法名不完全一样，按可能性排一遍
const LIST_METHODS = [
  'session/list', 'session/directory', 'session/query', 'session/all',
  'session/index', 'session/recent', 'session/search',
]
let _listOk = ''

export async function listSessions(cfg, { force = false } = {}) {
  const tries = _listOk && !force ? [_listOk, ...LIST_METHODS.filter((m) => m !== _listOk)] : LIST_METHODS
  for (const m of tries) {
    try {
      const v = await call(cfg, m, {}, { timeoutMs: 6000 })
      const arr = normalizeList(v)
      if (arr.length || Array.isArray(arr)) {
        _listOk = m
        return { method: m, list: arr }
      }
    } catch { /* 下一个 */ }
  }
  return { method: '', list: [] }
}

function normalizeList(v) {
  if (!v) return []
  if (Array.isArray(v)) return v.map(toConv).filter(Boolean)
  for (const k of ['sessions', 'items', 'list', 'data', 'values', 'records']) {
    if (Array.isArray(v[k])) return v[k].map(toConv).filter(Boolean)
  }
  return []
}

function toConv(x) {
  if (!x || typeof x !== 'object') return null
  const id = x.id || x.sessionId || x.session_id || x.agentId
  if (!id) return null
  return {
    id: String(id),
    title: String(x.title || x.name || x.summary || x.preview || '').slice(0, 60),
    time: x.updatedAt || x.updated_at || x.createdAt || x.created_at || 0,
    source: 'dsh',
  }
}

/** 读会话历史：先取投影拿位置，再翻一页记录 */
export async function history(cfg, sessionId, maxMessages = 30) {
  const proj = await call(cfg, 'session/projections', { request: { sessionId } }, { timeoutMs: 10000 })
  const asOfSeq = proj && (proj.asOfSeq ?? proj.asOf ?? proj.seq)
  const page = await call(cfg, 'session/page', {
    request: {
      address: { kind: 'session', sessionId },
      throughSeq: asOfSeq,
      maxMessages,
    },
  }, { timeoutMs: 15000 })
  const records = (page && page.records) || []
  return records.filter((r) => r.type === 'event').map((r) => r.event).filter(Boolean)
}

function textOfContent(content) {
  if (!content) return ''
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content.map((c) => (c && c.type === 'text' ? c.text : '')).filter(Boolean).join('\n')
  }
  return ''
}

/**
 * 在指定会话里说一句话，等回答。
 * 回答不是 HTTP 直接回的，是写进会话后我们从 session/page 里读回来的。
 */
export async function say(cfg, { sessionId, text, timeoutMs = 120000, pollMs = 700, log = () => {} }) {
  const requestId = rpcId()
  await call(cfg, 'session/prompt', {
    request: {
      requestId,
      sessionId,
      mode: 'queue',
      content: [{ type: 'text', text: String(text) }],
    },
  }, { timeoutMs: 20000 })

  const deadline = Date.now() + timeoutMs
  let myTurn = null
  let reply = ''

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollMs))
    let events = []
    try { events = await history(cfg, sessionId, 40) } catch { continue }

    for (const ev of events) {
      const d = ev.data || {}
      // 用 rpcId 认出"我发的这条"，拿到它所属的 turn
      if (ev.type === 'user/message' && d.source && d.source.rpcId === requestId) {
        myTurn = d.turn
      }
      if (!myTurn) continue
      if (ev.type === 'assistant/message' && (d.turn === myTurn || d.turn === undefined)) {
        const t = textOfContent(d.message && d.message.content)
        if (t) reply = t // 后到的覆盖前面的，取最后一步
      }
      if (ev.type === 'turn/end' && d.turn === myTurn) {
        if (reply) return { ok: true, reply, sessionId, turn: myTurn }
      }
    }
    if (reply && Date.now() > deadline - 1000) break
  }

  if (reply) return { ok: true, reply, sessionId, turn: myTurn }
  return { ok: false, reply: '', sessionId, err: '等不到 DSH 的回答（会话里没出现这一轮的结果）' }
}

/** 探一下这台 DSH 到底通不通、有哪些会话 */
export async function probe(cfg) {
  const base = trimBase(cfg.harness_base || cfg.upstream_base)
  const out = { base, reachable: false, sessions: 0, list_method: '', err: '' }
  if (!base) { out.err = '没配地址'; return out }
  try {
    const ls = await listSessions(cfg, { force: true })
    out.reachable = true
    out.sessions = ls.list.length
    out.list_method = ls.method
    if (!ls.method) out.err = '连上了，但没有能列会话的方法'
  } catch (e) {
    out.err = e.message
  }
  return out
}
