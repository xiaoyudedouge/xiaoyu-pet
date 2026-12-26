// DSH 组合包入口：DSH 通过 cordis.patch.yml 里的 `name: dsh-xiaoyu-plugin`
// 加载这个文件，拿到 name 和 apply()。
//
// 也可以完全脱离 DSH 单独跑：  node index.js
import { pathToFileURL } from 'node:url'
import { startXiaoyu } from './lib/server.js'
import { attachCtx, bridgeStatus } from './lib/dsh-bridge.js'

export const name = 'xiaoyu-plugin'

// /health 从这里读对接状态
globalThis.__xiaoyuDshBridge = { status: bridgeStatus }

export function apply(ctx) {
  // 把 DSH 的上下文交给对接层：会话列表从这里直接问 DSH 要
  try { attachCtx(ctx) } catch (e) { console.warn('[xiaoyu] 拿上下文失败：' + (e && e.message)) }
  const handle = startXiaoyu()

  // DSH 卸载 / 热重载这个插件时把端口让出来，别占着不放
  const dispose = () => handle.close()
  try {
    if (ctx && typeof ctx.effect === 'function') ctx.effect(() => dispose)
    else if (ctx && typeof ctx.on === 'function') ctx.on('dispose', dispose)
  } catch (e) {
    console.warn(`[xiaoyu] 挂 dispose 钩子失败：${e.message}`)
  }

  return handle
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  const handle = startXiaoyu()
  const bye = () => { handle.close(); process.exit(0) }
  process.on('SIGINT', bye)
  process.on('SIGTERM', bye)
}
