// 配置读取：跟 Python 版保持同一套候选路径，老用户的 config.json 不用动。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const PKG_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const HOME = os.homedir()

export const DEFAULTS = {
  // 0.0.0.0 才能让同一 Wi-Fi 下的手机连进来，127.0.0.1 只能本机用
  host: '0.0.0.0',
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
  cache = { cfg, path: used }
  return cache
}

export const DATA_DIR = path.join(HOME, '.xiaoyu-dsh')
export const STORE_PATH = path.join(DATA_DIR, 'conversations.json')
