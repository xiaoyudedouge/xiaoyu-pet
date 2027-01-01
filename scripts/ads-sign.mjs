// 公益清单签名工具：node scripts/ads-sign.mjs [私钥文件]
// 读取 gongyi/ads.json 的 payload，用 Ed25519 私钥签名后写回 sig。
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = path.join(root, 'gongyi', 'ads.json')
const keyPath = process.argv[2] || process.env.ADS_SIGN_KEY || path.join(process.env.HOME || '', '.dsh-market', 'ed25519-private.b64')

function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
  return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
}

const j = JSON.parse(fs.readFileSync(file, 'utf8'))
const key = crypto.createPrivateKey({ key: Buffer.from(fs.readFileSync(keyPath, 'utf8').trim(), 'base64'), format: 'der', type: 'pkcs8' })
j.sig = crypto.sign(null, Buffer.from(canonical(j.payload), 'utf8'), key).toString('base64')
fs.writeFileSync(file, JSON.stringify(j, null, 2) + '\n')
console.log('signed ok:', j.sig.slice(0, 20) + '...')
