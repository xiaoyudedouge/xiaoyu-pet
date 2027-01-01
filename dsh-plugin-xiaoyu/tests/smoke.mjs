// 冒烟测试：起一个真服务 + 一个假上游，把对外接口全打一遍。
// 跑：node tests/smoke.mjs
import http from 'node:http'
import net from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let fail = 0
const ok = (cond, label, extra = '') => {
  if (cond) console.log(`  ✓ ${label}`)
  else { console.log(`  ✗ ${label} ${extra}`); fail++ }
}

// ---- 先要两个空闲端口 ----
const freePort = () => new Promise((resolve) => {
  const srv = net.createServer()
  srv.listen(0, '127.0.0.1', () => {
    const p = srv.address().port
    srv.close(() => resolve(p))
  })
})
const UP_PORT = await freePort()
const MY_PORT = await freePort()

// ---- 假上游 ----
const up = http.createServer((req, res) => {
  if (req.url.endsWith('/models')) {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ object: 'list', data: [{ id: 'smoke-model' }] }))
  }
  let b = ''
  req.on('data', (c) => (b += c))
  req.on('end', () => {
    const p = JSON.parse(b || '{}')
    const txt = 'up:' + (p.messages?.at(-1)?.content || '')
    if (p.stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      for (const s of [txt.slice(0, 3), txt.slice(3)]) {
        res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: s } }] }) + '\n\n')
      }
      return res.end('data: [DONE]\n\n')
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: txt } }] }))
  })
})
await new Promise((r) => up.listen(UP_PORT, '127.0.0.1', r))

// ---- 临时配置 + 子进程起插件 ----
const cfgPath = path.join(os.tmpdir(), `xiaoyu-smoke-${process.pid}.json`)
fs.writeFileSync(cfgPath, JSON.stringify({
  host: '127.0.0.1', port: MY_PORT,
  upstream_base: `http://127.0.0.1:${UP_PORT}/v1`, model: 'smoke-model', timeout: 10,
}))
const env = { ...process.env, XIAOYU_CONFIG: cfgPath, HOME: path.join(os.tmpdir(), `xiaoyu-home-${process.pid}`) }
const child = spawn(process.execPath, [path.join(ROOT, 'index.js')], { env, stdio: 'ignore' })
const base = `http://127.0.0.1:${MY_PORT}`

const waitUp = async () => {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(base + '/healthz'); if (r.ok) return true } catch { /* 还没起来 */ }
    await new Promise((r) => setTimeout(r, 150))
  }
  return false
}

try {
  const up_ok = await waitUp()
  ok(up_ok, '服务能起来')
  if (!up_ok) throw new Error('no start')

  // 2.3.23：空 token 首次启动会自动生成并写回配置；没带 token 的请求必须 401
  const genCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
  ok(typeof genCfg.auth_token === 'string' && genCfg.auth_token.length >= 16, '首次启动自动生成随机 auth_token 并写回配置')
  const noAuth = await fetch(base + '/v1/models')
  ok(noAuth.status === 401, '不带 token 访问 /v1/models 返回 401')
  const TOKEN = genCfg.auth_token
  const rawFetch = globalThis.fetch
  globalThis.fetch = (u, o = {}) => rawFetch(u, { ...o, headers: { ...(o.headers || {}), Authorization: 'Bearer ' + TOKEN } })

  const info = await (await fetch(base + '/pet/info')).json()
  ok(info.ok === true && info.name, '/pet/info 返回 ok + name（桌宠自动发现要用）')
  ok(typeof info.base === 'string' && info.base.endsWith('/v1'), '/pet/info 带 base')
  ok(info.version === JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version, '版本跟 package.json 一致')

  const models = await (await fetch(base + '/v1/models')).json()
  ok(Array.isArray(models.data) && models.data.length > 0, '/v1/models 有模型')

  const c = await (await fetch(base + '/v1/conversations', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '冒烟' }),
  })).json()
  ok(c.id && c.title === '冒烟', 'POST /v1/conversations 建会话')

  const chat = await (await fetch(base + '/v1/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: '你好' }], model: 'smoke-model' }),
  })).json()
  ok(chat.choices?.[0]?.message?.content === 'up:你好', '非流式转发上游', JSON.stringify(chat).slice(0, 120))

  const pet = await (await fetch(base + '/pet/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '上号', conversation_id: c.id }),
  })).json()
  ok(pet.reply === 'up:上号' && pet.conversation_id === c.id, 'POST /pet/chat 续上指定会话')

  const list = await (await fetch(base + '/v1/conversations')).json()
  const saved = list.data.find((x) => x.id === c.id)
  ok(saved && saved.count === 2, '/pet/chat 那轮写进了指定会话', saved ? `count=${saved.count}` : 'missing')
  const auto = list.data.find((x) => x.title === '你好')
  ok(auto && auto.count === 2, '不带会话 ID 时自动新建并记住')

  // 流式
  const rs = await fetch(base + '/v1/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: '流一下' }], stream: true }),
  })
  const text = await rs.text()
  const doneCount = text.split('data: [DONE]').length - 1
  ok(doneCount === 1, '流式只发一次 [DONE]', `实际 ${doneCount} 次`)
  ok(text.includes('up:流一下') || (text.includes('"content":"up:"')), '流式内容能拼回来', text.slice(0, 120))

  const nf = await fetch(base + '/nope')
  ok(nf.status === 404, '不存在的路径给 404')
} catch (e) {
  console.log('  ✗ 异常：' + e.message)
  fail++
} finally {
  child.kill()
  up.close()
  try { fs.unlinkSync(cfgPath) } catch { /* 没就没 */ }
}

console.log(fail === 0 ? '\n全部通过 ✅' : `\n有 ${fail} 项没过 ❌`)
process.exit(fail === 0 ? 0 : 1)
