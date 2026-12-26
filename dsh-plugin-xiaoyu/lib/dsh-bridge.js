// 和 DSH 本体对接会话的那一层。
//
// 插件是用 cordis 加载的，DSH 会把 Context（ctx）交给 apply()。
// ctx 上挂着 DSH 的全部服务，其中就有管会话的那个。
// 这里做的事：把 ctx 存下来 → 枚举服务名 → 找到会话服务 → 只读地问它要列表。
// 全程只读，找不到就返回空，绝不猜、绝不去改 DSH 的数据。
let CTX = null

export function attachCtx(ctx) {
  if (!ctx) return
  CTX = ctx
  try {
    const probe = probeSessions()
    const report = (probe) => {
    if (probe.service) {
      console.log(`[xiaoyu] 已连上 DSH 会话服务：${probe.service}${probe.method ? ' .' + probe.method + '()' : ''}`)
    } else {
      console.log('[xiaoyu] 没认出 DSH 的会话服务，会话列表会退回插件自建的那些')
      const cands = probe.candidates || []
      if (cands.length) console.log('[xiaoyu] 上下文里跟会话相关的服务有：' + cands.join('、'))
    }
    }
    if (probe && typeof probe.then === 'function') probe.then(report).catch(() => {})
    else report(probe)
  } catch (e) {
    console.warn('[xiaoyu] 探测会话服务出错：' + (e && e.message))
  }
}

export function hasCtx() {
  return !!CTX
}

// 把 ctx 上所有能看到的名字捞出来（自有属性 + 原型链 + 注册表）
function collectNames(ctx) {
  const names = new Set()
  const add = (o) => {
    if (!o) return
    try { Object.getOwnPropertyNames(o).forEach((k) => names.add(k)) } catch { /* 忽略 */ }
    try { Object.keys(o).forEach((k) => names.add(k)) } catch { /* 忽略 */ }
  }
  const holders = [ctx, ctx.root, ctx.reflect, ctx.scope]
  for (const h of holders) {
    if (!h) continue
    // cordis 的服务注册表
    for (const rk of ['registry', '_registry', 'store', 'services']) {
      let reg = null
      try { reg = h[rk] } catch { reg = null }
      if (!reg) continue
      if (reg instanceof Map) { for (const k of reg.keys()) names.add(String(k)) }
      else if (typeof reg === 'object') add(reg)
    }
    // 原型链上的访问器（cordis 的服务常常是 getter）
    let p = h
    let depth = 0
    while (p && depth++ < 5) {
      add(p)
      try { p = Object.getPrototypeOf(p) } catch { p = null }
    }
  }
  return [...names].filter((k) => k && !k.startsWith('_') && k !== 'constructor')
}

const KEY_RE = /session|conversation|thread|chat|history|dialog/i

function safeGet(ctx, name) {
  for (const h of [ctx, ctx.root]) {
    if (!h) continue
    try {
      const v = h[name]
      if (v !== undefined && v !== null) return v
    } catch { /* 取不到就算了 */ }
  }
  return null
}

// 会返回列表的只读方法名，按可信度排序
const LIST_METHODS = ['list', 'getAll', 'all', 'getSessions', 'getConversations', 'getThreads', 'query', 'find', 'search', 'get']

function pickListMethod(obj) {
  if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return ''
  for (const m of LIST_METHODS) {
    try {
      if (typeof obj[m] === 'function') return m
    } catch { /* 忽略 */ }
  }
  return ''
}

function normOne(x) {
  if (!x || typeof x !== 'object') return null
  const id = x.id || x.sessionId || x.session_id || x.conversationId || x.conversation_id || x.threadId || x.key
  if (!id) return null
  const title = x.title || x.name || x.summary || x.topic || x.subject || ''
  const t = x.updatedAt || x.updated_at || x.lastActive || x.createdAt || x.created_at || 0
  return {
    id: String(id),
    title: String(title || '').slice(0, 60),
    time: typeof t === 'number' ? t : String(t || ''),
    source: 'dsh',
  }
}

async function callList(obj, method, ctx) {
  const fn = obj[method]
  // 先按「无参」调，失败再试带上下文/分页参数
  const attempts = [
    () => fn.call(obj),
    () => fn.call(obj, {}),
    () => fn.call(obj, ctx),
    () => fn.call(obj, { limit: 100 }),
  ]
  for (const run of attempts) {
    try {
      const r = await run()
      const arr = Array.isArray(r) ? r : (r && (r.items || r.data || r.list || r.sessions || r.conversations))
      if (Array.isArray(arr)) return arr
    } catch { /* 试下一个 */ }
  }
  return null
}

let _cache = { at: 0, val: null }

/**
 * 从 DSH 的上下文里拿会话列表。
 * @returns {{service:string, method:string, list:Array, candidates:Array}}
 */
export async function probeSessions({ force = false } = {}) {
  if (!force && _cache.val && Date.now() - _cache.at < 30000) return _cache.val

  const base = { service: '', method: '', list: [], candidates: [] }
  if (!CTX) return base

  let names = []
  try { names = collectNames(CTX) } catch { names = [] }
  const cands = names.filter((k) => KEY_RE.test(k))
  base.candidates = cands

  // 优先挑名字最像「会话管理」的，排在前面试
  const ranked = cands
    .map((k) => {
      let score = 0
      if (/^session(s)?$/i.test(k)) score += 100
      if (/^conversation(s)?$/i.test(k)) score += 90
      if (/^thread(s)?$/i.test(k)) score += 80
      if (/session.*(store|manager|service|repo|hub)/i.test(k)) score += 70
      if (/history|chat/i.test(k)) score += 30
      return { k, score }
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.k)

  for (const name of ranked) {
    const obj = safeGet(CTX, name)
    if (!obj) continue
    const method = pickListMethod(obj)
    if (!method) continue
    // 同步拿不到就先跳过，避免把整个启动卡住
    const ret = await callList(obj, method, CTX)
    if (Array.isArray(ret)) {
      const list = ret.map(normOne).filter(Boolean)
      if (list.length) {
        const val = { service: name, method, list, candidates: cands }
        _cache = { at: Date.now(), val }
        return val
      }
    }
  }

  _cache = { at: Date.now(), val: base }
  return base
}

/** /health 用：同步返回对接状态（只读缓存，不阻塞、不发请求） */
export function bridgeStatus() {
  const val = _cache.val
  return {
    in_dsh: !!CTX,
    service: (val && val.service) || '',
    method: (val && val.method) || '',
    count: val && Array.isArray(val.list) ? val.list.length : 0,
    candidates: val && Array.isArray(val.candidates) ? val.candidates.slice(0, 12) : [],
    cached_at: _cache.at || 0,
  }
}
