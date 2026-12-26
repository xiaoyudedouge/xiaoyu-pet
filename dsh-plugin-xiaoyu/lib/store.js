// 对话存储：~/.xiaoyu-dsh/conversations.json，80 个会话 × 40 条，跟 Python 版同一份文件。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { DATA_DIR, STORE_PATH } from './config.js'

const MAX_CONV = 80
const MAX_MSG = 40

export function loadStore() {
  try {
    const st = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'))
    if (st && Array.isArray(st.conversations)) return st
  } catch {
    /* 文件不存在或坏了都当空库，别炸 */
  }
  return { conversations: [] }
}

export function saveStore(st) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    const tmp = `${STORE_PATH}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(st, null, 2), 'utf8')
    fs.renameSync(tmp, STORE_PATH)
  } catch (e) {
    console.warn(`[xiaoyu] 会话存不下：${e.message}`)
  }
}

export function convGet(st, cid) {
  if (!cid) return null
  return st.conversations.find((c) => c && c.id === cid) || null
}

export function convNew(st, title = '新对话') {
  const c = {
    id: crypto.randomBytes(6).toString('hex'),
    title,
    created: Math.floor(Date.now() / 1000),
    messages: [],
  }
  st.conversations.unshift(c)
  st.conversations = st.conversations.slice(0, MAX_CONV)
  saveStore(st)
  return c
}

export function convPush(c, role, content) {
  if (!Array.isArray(c.messages)) c.messages = []
  c.messages.push({ role, content })
  c.messages = c.messages.slice(-MAX_MSG)
  if ((!c.title || c.title === '新对话') && c.messages.length <= 2 && role === 'user') {
    c.title = String(content).slice(0, 14)
  }
}
