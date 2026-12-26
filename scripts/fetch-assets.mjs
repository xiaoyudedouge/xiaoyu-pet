#!/usr/bin/env node
/* 从 npm 上把 dsh-pet 的动画素材取下来，放进 shared/www/assets/dshpet/webm/
 *
 * 为什么要脚本：作者是 MIT + 「素材禁止商用、二创公开须署名」，
 * 本仓库不重复分发这 56MB 素材，改成使用者自己从官方包里取，
 * 既尊重原作者，也避免仓库变得又大又难拉。
 *
 * 用法：node scripts/fetch-assets.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEST = path.join(ROOT, 'shared', 'www', 'assets', 'dshpet', 'webm')
const MAP = path.join(ROOT, 'shared', 'www', 'assets', 'dshpet', 'actions.json')
const PKG = 'dsh-pet'

function log(s) { process.stdout.write(s + '\n') }

async function main() {
  fs.mkdirSync(DEST, { recursive: true })

  if (!fs.existsSync(MAP)) {
    console.error('缺少 actions.json（英文名 → 中文原名对照表），无法还原文件名。')
    process.exit(1)
  }
  const zhToSlug = {}
  for (const [slug, zh] of Object.entries(JSON.parse(fs.readFileSync(MAP, 'utf8')))) {
    zhToSlug[zh] = slug
  }

  log(`[1/3] 查 npm 上的 ${PKG} …`)
  const meta = await (await fetch(`https://registry.npmjs.org/${encodeURIComponent(PKG)}/latest`)).json()
  if (!meta.dist || !meta.dist.tarball) {
    console.error('拿不到包地址，检查网络或包名。')
    process.exit(1)
  }
  log(`      版本 ${meta.version}`)

  const tmp = path.join(os.tmpdir(), `dshpet-${Date.now()}.tgz`)
  log('[2/3] 下载并解包 …')
  const buf = Buffer.from(await (await fetch(meta.dist.tarball)).arrayBuffer())
  fs.writeFileSync(tmp, buf)
  const outDir = path.join(os.tmpdir(), `dshpet-x-${Date.now()}`)
  fs.mkdirSync(outDir, { recursive: true })
  try {
    execFileSync('tar', ['-xzf', tmp, '-C', outDir], { stdio: 'inherit' })
  } catch {
    console.error('解压失败：系统里要有 tar（Windows 10+ 自带）。')
    process.exit(1)
  }

  const srcWebm = path.join(outDir, 'package', 'assets', 'webm')
  if (!fs.existsSync(srcWebm)) {
    console.error('包里没找到 assets/webm，可能作者改了结构。')
    process.exit(1)
  }

  log('[3/3] 改名并放入项目 …')
  let n = 0
  let miss = 0
  for (const f of fs.readdirSync(srcWebm)) {
    if (!f.endsWith('.webm')) continue
    const zh = f.slice(0, -5)
    const slug = zhToSlug[zh]
    if (!slug) { miss += 1; continue }
    fs.copyFileSync(path.join(srcWebm, f), path.join(DEST, slug + '.webm'))
    n += 1
  }

  // 顺带把立绘和署名文件也拿过来
  for (const [from, to] of [
    ['assets/main-character.png', 'main-character.png'],
    ['assets/logo.png', 'logo.png'],
    ['assets/config.jsonc', 'config.jsonc'],
  ]) {
    const s = path.join(outDir, 'package', from)
    if (fs.existsSync(s)) fs.copyFileSync(s, path.join(ROOT, 'shared', 'www', 'assets', 'dshpet', to))
  }

  fs.rmSync(tmp, { force: true })
  fs.rmSync(outDir, { recursive: true, force: true })

  log('')
  log(`完成：${n} 段动画已放进 ${path.relative(ROOT, DEST)}`)
  if (miss) log(`有 ${miss} 个文件在对照表里找不到英文名，已跳过（原作者可能新增了动作）。`)
  log('')
  log('素材署名：PC2005-cloud · https://github.com/PC2005-cloud/dsh-pet')
  log('条款：代码 MIT；素材禁止商用；二创公开须署名。')
}

main().catch((e) => {
  console.error('失败：' + e.message)
  process.exit(1)
})
