// 配置读取：跟 Python 版保持同一套候选路径，老用户的 config.json 不用动。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

export const PKG_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const HOME = os.homedir()

export const DEFAULTS = {
  // 2.3.23 安全修正：默认只监听本机 127.0.0.1；要让同 Wi-Fi 的手机连，显式改 host: "0.0.0.0"
  // （此时会自动带上随机 auth_token，不再出现「0.0.0.0 + 空 token」谁都能敲的局面）
  host: '127.0.0.1',
  port: 8000,
  upstream_base: 'http://127.0.0.1:8080/v1',
  upstream_key: '',
  model: 'deepseek-chat',
  pet_system:
    '你叫小鱼，一条住在用户电脑桌面上的蓝色大肥鱼，陪他打《三角洲行动》。' +
    '自称“本鱼”，嘴硬心软、爱摆烂、超爱睡觉。回答要短，一到两句，像真人搭话。',
  timeout: 90,
  auth_token: '',
}

export function candidateConfigs() {
  const list = []
  if (process.env.XIAOYU_CONFIG) list.push(process.env.XIAOYU_CONFIG)
  list.push(
    path.join(process.cwd(), 'config.json'),
    path.join(PKG_DIR, 'config.json'),
    path.join(PKG_DIR, 'config.local.json'),
    path.join(HOME, '.config', 'xiaoyu-dsh', 'config.json'),
    path.join(HOME, '.xiaoyu-dsh', 'config.json'),
  )
  return list
}

let cache = null

export function loadConfig(force = false) {
  if (cache && !force) return cache
  const cfg = { ...DEFAULTS }
  let used = ''
  for (const p of candidateConfigs()) {
    if (!p || !fs.existsSync(p)) continue
    try {
      const raw = JSON.parse(fs.readFileSync(p, 'utf8'))
      if (raw && typeof raw === 'object') {
        for (const [k, v] of Object.entries(raw)) {
          if (v !== undefined && v !== null) cfg[k] = v
        }
      }
      used = p
      break
    } catch (e) {
      console.warn(`[xiaoyu] 配置读不了：${p}（${e.message}）`)
    }
  }
  cfg.port = Number(cfg.port) || 8000
  cfg.timeout = Number(cfg.timeout) || 90
  if (typeof cfg.host !== 'string' || !cfg.host) cfg.host = DEFAULTS.host

  // 2.3.23：空 token 一律补一个随机值并写回磁盘（优先写回读到的配置文件，不可写就写 ~/.config/xiaoyu-dsh/config.json）
  if (!cfg.auth_token || !String(cfg.auth_token).trim()) {
    const token = crypto.randomBytes(18).toString('base64url')
    cfg.auth_token = token
    cfg._tokenNew = true
    let saved = ''
    const targets = [used, path.join(HOME, '.config', 'xiaoyu-dsh', 'config.json')].filter(Boolean)
    for (const t of targets) {
      try {
        fs.mkdirSync(path.dirname(t), { recursive: true })
        let obj = {}
        if (fs.existsSync(t)) {
          const raw = fs.readFileSync(t, 'utf8')
          const j = JSON.parse(raw)
          if (j && typeof j === 'object') obj = j
        }
        obj.auth_token = token
        if (!obj.host) obj.host = cfg.host
        if (!obj.port) obj.port = cfg.port
        fs.writeFileSync(t, JSON.stringify(obj, null, 2) + '\n', { mode: 0o600 })
        saved = t
        break
      } catch (e) { /* 试下一个位置 */ }
    }
    cfg._tokenSavedTo = saved
  }
  cache = { cfg, path: used }
  return cache
}

export const DATA_DIR = path.join(HOME, '.xiaoyu-dsh')
export const STORE_PATH = path.join(DATA_DIR, 'conversations.json')
