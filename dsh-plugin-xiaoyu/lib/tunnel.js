// 跨网络配对：起一条 cloudflared 免费隧道，把公网地址挂到一个 6 位码上。
// 桌宠那边输码 → 查 ntfy.sh 拿地址 → 直连这台电脑。
// 全程不需要服务器、不需要注册账号。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import https from 'node:https'

// 去掉 I O 0 1，防止看错
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function makeCode(n = 6) {
  let s = ''
  for (let i = 0; i < n; i++) s += CHARS[Math.floor(Math.random() * CHARS.length)]
  return s
}

function binName() {
  return process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared'
}

function cacheDir() {
  return path.join(os.homedir(), '.xiaoyu-plugin')
}

function downloadUrl() {
  const base = 'https://github.com/cloudflare/cloudflared/releases/latest/download/'
  if (process.platform === 'win32') {
    return base + (process.arch === 'ia32' ? 'cloudflared-windows-386.exe' : 'cloudflared-windows-amd64.exe')
  }
  if (process.platform === 'darwin') return null // macOS 给的是 tar.gz，这里不折腾，让用户自己装
  return base + (process.arch === 'arm64' ? 'cloudflared-linux-arm64' : 'cloudflared-linux-amd64')
}

function download(url, dest, depth = 0) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'xiaoyu-plugin' } }, res => {
      const code = res.statusCode || 0
      if (code >= 300 && code < 400 && res.headers.location && depth < 6) {
        res.resume()
        return resolve(download(res.headers.location, dest, depth + 1))
      }
      if (code !== 200) { res.resume(); return reject(new Error('下载失败 HTTP ' + code)) }
      const tmp = dest + '.part'
      const ws = fs.createWriteStream(tmp)
      res.pipe(ws)
      ws.on('finish', () => {
        try { fs.renameSync(tmp, dest); resolve() } catch (e) { reject(e) }
      })
      ws.on('error', reject)
      res.on('error', reject)
    }).on('error', reject)
  })
}

async function ensureBinary(log) {
  const local = path.join(cacheDir(), binName())
  if (fs.existsSync(local) && fs.statSync(local).size > 1024 * 1024) return local

  // 先看系统里有没有现成的
  const candidates = process.platform === 'win32'
    ? ['C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe']
    : ['/usr/local/bin/cloudflared', '/usr/bin/cloudflared', '/opt/homebrew/bin/cloudflared']
  for (const c of candidates) if (fs.existsSync(c)) return c

  const url = downloadUrl()
  if (!url) throw new Error('macOS 上请先 brew install cloudflared')
  fs.mkdirSync(cacheDir(), { recursive: true })
  log('[xiaoyu] 第一次配对要下载 cloudflared（约 50MB），等一下…')
  await download(url, local)
  if (process.platform !== 'win32') {
    try { fs.chmodSync(local, 0o755) } catch { /* 忽略 */ }
  }
  log('[xiaoyu] cloudflared 下好了')
  return local
}

function publish(topic, msg) {
  return new Promise(resolve => {
    const body = String(msg)
    const req = https.request({
      hostname: 'ntfy.sh',
      path: '/' + encodeURIComponent(topic),
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
        'Content-Length': Buffer.byteLength(body),
        'Cache': 'yes',
        'Firebase': 'no'
      }
    }, res => { res.resume(); res.on('end', () => resolve(res.statusCode || 0)) })
    req.on('error', () => resolve(0))
    req.write(body)
    req.end()
  })
}

/**
 * 起隧道并把地址挂到配对码上。
 * @returns {{url:string, code:string, close:Function}}
 */
export async function startTunnel({ port = 8000, token = '', log = console.log, timeoutMs = 90000 } = {}) {
  const bin = await ensureBinary(log)
  const child = spawn(bin, ['tunnel', '--url', 'http://127.0.0.1:' + port, '--no-autoupdate'], {
    stdio: ['ignore', 'pipe', 'pipe']
  })

  const url = await new Promise((resolve, reject) => {
    let buf = ''
    let done = false
    const timer = setTimeout(() => {
      if (done) return
      done = true
      try { child.kill() } catch { /* 忽略 */ }
      reject(new Error('隧道 ' + Math.round(timeoutMs / 1000) + ' 秒没起来'))
    }, timeoutMs)

    const scan = d => {
      if (done) return
      buf += d.toString()
      const m = buf.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)
      if (m) {
        done = true
        clearTimeout(timer)
        resolve(m[0])
      }
    }
    child.stdout.on('data', scan)
    child.stderr.on('data', scan)
    child.on('exit', c => {
      if (done) return
      done = true
      clearTimeout(timer)
      reject(new Error('cloudflared 退出了，代码 ' + c))
    })
    child.on('error', e => {
      if (done) return
      done = true
      clearTimeout(timer)
      reject(e)
    })
  })

  const code = makeCode()
  const topic = 'xiaoyu-' + code
  // 2.3.23：消息里带上 url + 鉴权 token（JSON），配对时客户端自动带着 token，不用手抄
  const payload = JSON.stringify({ u: url, t: token || '' })
  const st = await publish(topic, payload)

  // ntfy 免费版消息保留 12 小时，4 小时补发一次，别让码半夜失效
  const refresh = setInterval(() => { publish(topic, payload).catch(() => {}) }, 4 * 3600 * 1000)
  if (refresh.unref) refresh.unref()

  log('')
  log('  ┌──────────────────────────────────────────┐')
  log('  │  在手机 / 别的电脑上打开小鱼 → 大脑      │')
  log('  │  点「输码连接」，输入下面这个码：        │')
  log('  │                                          │')
  log('  │        ' + code + '                        │')
  log('  │                                          │')
  log('  └──────────────────────────────────────────┘')
  log('  公网地址：' + url)
  log('  挂到短码：' + (st >= 200 && st < 300 ? '成功' : '失败（' + st + '），只能同 Wi-Fi 连'))
  log('')

  return {
    url,
    code,
    close() {
      clearInterval(refresh)
      try { child.kill() } catch { /* 已退出 */ }
    }
  }
}
