# native/llm — 内置本地小模型运行库（给没有 DSH/DSHA 的用户用）

「小鱼陪你打游戏」v2.9.3 起自带**本地小模型**：不用 DSH、不用 DSHA。
- **标准版**：包体小，首次启用所选档位时联网下载（只下一次），之后完全本机离线跑。
- **离线版**（单独一个版本，v2.9.4 起，文件名带「离线版」）：Qwen3-0.6B + Qwen3-1.7B 两档 GGUF 模型直接随包自带，装上就能用，不用下载。
- **v2.9.5 起标准版和离线版是两个独立应用**：Android 包名 `com.xiaoyu.gamepet` / `com.xiaoyu.gamepet.offline`；Electron 端离线版用独立 appId、独立应用名（`app.getName()` 带「离线版」）与独立 userData 目录打包，可与标准版同时安装、同时运行；版本号两边同步。
客户端里凡是它出现的地方都会明确标「本地模型（本机运行 · 不联网）」，离线版还会标「离线版」。
**三端都带引擎**：Android arm64-v8a（进 APK `lib/arm64-v8a/`）、Windows x64、Linux x64。

| 部件 | 是什么 | 许可 |
| --- | --- | --- |
| 推理引擎 | [llama.cpp](https://github.com/ggml-org/llama.cpp) 的 `llama-server`（Release `b13880`） | MIT |
| 极速档模型 | `Qwen3-0.6B-Q4_K_M.gguf`，396,705,472 字节（约 378MB），量化自 Qwen/Qwen3-0.6B | Apache-2.0 |
| 好一点档模型 | `Qwen3-1.7B-Q4_K_M.gguf`，1,107,409,472 字节（约 1.03GB），量化自 Qwen/Qwen3-1.7B | Apache-2.0 |
| 运行接口 | 本机 `http://127.0.0.1:18082/v1`，OpenAI 兼容，`model = xiaoyu-local` | — |

- 极速档 sha256：`ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a`
- 好一点档 sha256：`b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897`
- 量化来源：`unsloth/Qwen3-0.6B-GGUF`、`unsloth/Qwen3-1.7B-GGUF`（HF 仓库许可 apache-2.0，基模 Qwen/Qwen3-0.6B / Qwen/Qwen3-1.7B）。
- **关思考**：启动参数固定带 `--reasoning-budget 0 --jinja --chat-template-kwargs {"enable_thinking":false}`，Qwen3 不会一直「想」，直接出话；客户端另有一层兜底，会把漏出来的思考标签清掉。
- 为什么没上 4B：Q4_K_M 要 2.5GB 以上（超过 GitHub Release 单附件 2GB，也吃手机内存/速度）；1.7B 是手机 CPU 上中文明显变顺、又还能几秒内回话的档位。

## 三个平台怎么放

- **Android**：`native/llm/android/arm64-v8a/*.so` 由 `android/build-apk.sh` 打进 APK 的 `lib/arm64-v8a/`（`llama-server` 改名成 `libllama_server.so`；所有 .so 用 NDK `llvm-strip` 瘦身 301MB → 33MB，并写了 `$ORIGIN` rpath）。
  Manifest 里 `android:extractNativeLibs="true"`，安装时系统把它们解到 `nativeLibraryDir`，`LlmEngine.java` 直接 `ProcessBuilder` 起 `libllama_server.so`（环境变量里再带一份 `LD_LIBRARY_PATH` 兜底）。
  - 标准版：APK 不带模型，首次启用时下载到 `filesDir/models/`（校验大小 + sha256；源：本项目 Release 附件 → `hf-mirror.com` → `huggingface.co`）。
  - 离线版（`bash android/build-apk.sh offline` → `小鱼陪你打游戏-v2.9.4-离线版.apk`，桌面图标名「小鱼陪你打游戏·离线版」）：两档模型以 zip **不压缩（store）** 方式放进 APK 的 `assets/models/`（`Qwen3-0.6B-Q4_K_M.gguf`、`Qwen3-1.7B-Q4_K_M.gguf`）；首次启用选哪档，`LlmEngine.java` 就把哪档从 `assets/models/` 释放到 `filesDir/models/`（不用联网、只这一次、`phase=extract` 带进度，>1GB 走 `openFd` 分段拷贝），核对字节数后直接读。
- **Windows（Electron）**：`native/llm/win/` 通过 electron-builder 的 `win.extraResources` 原样进 `resources/llm/`（含微软 VC 运行库 `msvcp140.dll`、`vcruntime140.dll`、`vcruntime140_1.dll`，从微软 `vc_redist.x64.exe` 解出）。
  - 标准版：便携版 exe（`小鱼陪你打游戏-便携版-2.9.4.exe`），模型首次启用时下载到 `%APPDATA%/小鱼陪你打游戏/models/`。
  - 离线版：把 `native/llm/model/*.gguf` 放进 `dist/win-unpacked/resources/models/` 后用 `windows/build-installer-offline.nsi`（`makensis`，zlib 压缩）打 NSIS 安装版 `小鱼陪你打游戏-2.9.4-离线版-安装版.exe`，主进程直接读 `resources/models/`，启用秒开；安装目录/快捷方式/卸载项都带「离线版」，可与标准版并存（便携版每次启动要重解 1.5GB，所以离线版只发安装版）。
- **Linux（Electron）**：`native/llm/linux/` 进 `resources/llm/`。标准版 tar 不带模型，模型下载到 Electron `userData/models/`；离线版把 `native/llm/model/*.gguf` 放进 `dist/linux-unpacked/resources/models/` 再打 `xiaoyu-pet-2.9.4-linux-x64-offline.tar.gz`，解压即用。

## 大二进制不入库

`.gitignore` 忽略了 `native/llm/{linux,win,android,model}/`。克隆源码后打包前跑一次：

```bash
node scripts/fetch-llm.mjs            # 取三端运行库 + 两档模型到 native/llm/model（本地验证用）
node scripts/fetch-llm.mjs --no-model # 只取运行库
```

脚本会从 llama.cpp Release 下载、按平台挑需要的文件；Android 会用 NDK 的 `llvm-strip` 瘦身并用 `patchelf` 写 `$ORIGIN` rpath。
Windows 若提示缺 VC 运行库三件套，从微软 `vc_redist.x64.exe` 解出放到 `native/llm/win/`。

## Release 上的模型附件（标准版首次启用时的下载源 / 离线版示例）

- `xiaoyu-local-model-qwen3-0.6b-q4_k_m.gguf`
- `xiaoyu-local-model-qwen3-1.7b-q4_k_m.gguf`

## 界面上的「本地模型」标注

- 大脑页：一键接入第一个按钮「本地小模型（不用 DSH/DSHA）」；预设第一个按钮「本地小模型」；区块标题「本地小模型（本机跑 · 不用 DSH/DSHA / 不用联网）」，两档选择「极速 · Qwen3-0.6B（约 378MB）」「好一点 · Qwen3-1.7B（约 1.03GB）」，带状态徽标与启用/停止按钮；离线版两档标「✓ 已内置」、状态区写「离线版 · 安装包自带两档…不用联网下载」；标准版标「已下载/未下载」、按钮「下载并启用」或「启用」。
- 当前接的是谁：`🧠 本地模型（本机运行 · 不联网） · http://127.0.0.1:18082/v1 · 模型 xiaoyu-local · Qwen3-1.7B · llama.cpp`（离线版为 `🧠 本地模型（离线版 · 本机运行 · 不联网）…`）。
- 对话页顶部常驻一行：`🧠 当前大脑：本地模型 · Qwen3-1.7B · 本机运行，不联网，不用 DSH/DSHA`（六语）。
- 客户端对本地模型的请求不发 `tools`、回复上限 160 token；App 重启后若当前大脑是本地模型会自动把本机引擎拉起来（同一档），聊天失败时也会自动重拉再试一次；引擎跑着时点另一档会直接切换（没下过就先下再切）。

## v2.9.5 运行参数与采样（修复本地模型「只会说一」）

- 启动参数：`--model … --host 127.0.0.1 --port 18082 --alias xiaoyu-local --ctx-size 2048 --threads … --no-webui --reasoning off --jinja`。
  `--reasoning off` 替代已弃用的 `--chat-template-kwargs {"enable_thinking":false}`（b13880 起会报 deprecated 并忽略）。
- 请求侧（客户端 `shared/www/js/ai.js`）：本地模型请求带 `temperature 0.75 / top_p 0.9 / top_k 30 / repeat_penalty 1.15 / presence_penalty 1.2`；本地模式系统提示末尾追加「回答规矩」；发请求前过滤历史里的复读/单字坏回答；命中单字或与上一句重复时清坏历史并重试一次（`temperature 0.85 / top_p 0.95 / top_k 40 / repeat_penalty 1.2 / presence_penalty 1.5` + 提醒）。
- 只有 temperature 0.75、没有 top_k / 重复惩罚时，0.6B / 1.7B 实测会每轮复读同一句甚至只回「一。」——改采样前别去掉这些参数。
