# dsh-xiaoyu-plugin

**简体中文** | [繁體中文（HK）](README.zh-HK.md) | [繁體中文（TW）](README.zh-TW.md) | [English](README.en.md) | [日本語](README.ja.md)

把「小鱼陪你打游戏」这只桌宠，接上你自己的 DSH / DeepSeek / Ollama。

它是一个 **DSH 组合包（bundle）**：装进 DSH 之后，会在固定端口上开一个 OpenAI 兼容服务，
桌宠靠 `/pet/info` 自动发现它，不用你填地址、填 Key、猜端口。

```
桌宠 App  ──自动发现──▶  dsh-xiaoyu-plugin :8000  ──▶  DSH / DeepSeek / Ollama
（Windows / 安卓）        （就是本仓库，零依赖）           （任何 OpenAI 兼容服务）
```

## 为什么 v1.x 装不上

v1.x 是纯 Python 的独立服务，仓库里没有 `package.json`。
DSH 装插件时会去解析 `dsh.bundle`，找不到就报：

```
dsh: cannot resolve profile bundle "dsh-xiaoyu-plugin" ...
```

**v2.0.0 起根目录就是一个标准 npm 包**（`package.json` + `dsh.bundle` + `cordis.patch.yml` + `index.js`），
所以插件页直接填仓库地址就能装。原来的 Python 版挪到了 [`python/`](python/)，还能单独跑。

## 装法一：装进 DSH（推荐）

### 界面里装

豆包 / DSH 的「插件 → 添加插件 → Git 仓库」，填：

```
https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin
```

### 命令行装

```bash
dsh plugin --profile web add github:xiaoyudedouge/dsh-xiaoyu-plugin
```

装完确认一下：

```bash
dsh --profile web --dump-config | grep xiaoyu   # 能看到 `# == dsh-xiaoyu-plugin` 这一层
```

桌面端要装到 `desktop` profile，把 `--profile web` 换成 `--profile desktop`（装之前先把桌面端完全退出）。

> 本仓库是纯 JavaScript，没有 `prepare` 构建脚本、没有 npm 依赖，
> 所以不会触发 pnpm 的 `allowBuilds` 授权，装上就能用。

## 装法二：不装 DSH，单独跑

有 Node 18+ 就行：

```bash
git clone https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin
cd dsh-xiaoyu-plugin
node index.js
# [xiaoyu] v2.0.0 在 http://0.0.0.0:8000 上跑着（本机所有网卡）
```

然后用手机 App「大脑」页点「识别电脑 DSH」，或者在浏览器打开 `http://电脑IP:8000` 看状态页。

## 版本对照：插件 ↔ 客户端

同一个发布批次里，插件和桌宠客户端要配对升级。插件配哪个客户端，只认 `package.json` 里的
`xiaoyu.clientVersion`，`/pet/info` 和 `/health` 都会把这个号原样回出来（字段名 `client_version`），
客户端"关于"页拿自己的版本一比就知道有没有落后。

| 插件版本 | 配套客户端版本 | 说明 |
|---|---|---|
| 2.3.35 | 2.9.12 | 见 CHANGELOG —— 2.3.35 条目（接口零改动、版本跟随；客户端 2.9.12：安卓悬浮窗拖动方向/65% 尺寸/横屏旋转；语言选项国旗与 English 提醒；点穿与其他点击闪退、清后台修复；插件市场巡检同步 7 个插件并重新签名；离线版显示 `Offline Ver-2.9.12`） |
| 2.3.34 | 2.9.11 | 见 CHANGELOG —— 2.3.34 条目（接口零改动、版本跟随；客户端 2.9.11：修复安卓桌面悬浮窗叠在主界面、显示完整 App 界面和拖不动的问题——悬浮窗只显示透明桌宠与气泡，触摸拖动走原生窗口移动；插件市场清单巡检同步 18 个插件新版并重新签名；离线版显示 `Offline Ver-2.9.11`） |
| 2.3.33 | 2.9.10 | 见 CHANGELOG —— 2.3.33 条目（接口零改动、版本跟随；客户端 2.9.10：插件市场清单 Ed25519 签名 + 验签，验不过退回内置清单；68 个插件六语翻译；离线版显示 `Offline Ver-2.9.10`） |
| 2.3.32 | 2.9.9 | 见 CHANGELOG —— 2.3.32 条目（接口零改动、版本跟随；客户端 2.9.9：插件市场 68 个插件的名称/分类/说明补齐六种语言，离线版显示 `Offline Ver-2.9.9`） |
|---|---|---|
| 2.3.31 | 2.9.8 | 见 CHANGELOG —— 2.3.31 条目（接口零改动、版本跟随；客户端 2.9.8：插件市场扩充到 68 个 GitHub DSH 插件并收录抖音/B 站热门插件；离线版显示 `Offline Ver-2.9.8`） |
| 2.3.25 | 2.9.2 | 见 CHANGELOG —— 2.3.25 条目（接口零改动、版本跟随；客户端 2.9.2：测试连线自动找回本机/同网段插件并带 token、自动找 DSH 修正局域网地址、拖拽边界按人物本体算恢复横向拖动、测试文案多语言） |
| 2.3.29 | 2.9.6 | 见 CHANGELOG —— 2.3.29 条目（接口零改动、版本跟随；客户端 2.9.6：「公益」标签页改名「蓝鲸守护计划·护航」六语同步；离线版版本号显示为 `Offline Ver-2.9.6`） |
| 2.3.28 | 2.9.5 | 见 CHANGELOG —— 2.3.28 条目（接口零改动、版本跟随；客户端 2.9.5：标准版/离线版改为两个独立应用可同时安装；修本地小模型「只会说一」/复读，启动改 `--reasoning off`） |
| 2.3.27 | 2.9.4 | 见 CHANGELOG —— 2.3.27 条目（接口零改动、版本跟随；客户端 2.9.4：新增「离线版」安装包，Qwen3-0.6B / 1.7B 两档模型随离线版自带不用下载，标准版保持小体积、界面自动标注版本） |
| 2.3.26 | 2.9.3 | 见 CHANGELOG —— 2.3.26 条目（接口零改动、版本跟随；客户端 2.9.3：内置本地小模型 Qwen3-0.6B 极速 / Qwen3-1.7B 好一点两档、默认关思考、Android arm64-v8a + Windows + Linux 三端带引擎、界面标注本地模型） |
| 2.3.24 | 2.9.1 | 见 CHANGELOG —— 2.3.24 条目（状态页显示 token + 复制按钮、跨站/隧道隐藏、`/pet/info` 加 `auth_required`；客户端 2.9.1：401 自动取 token 重试、节日皮肤连续轮播、动作名六语补齐、修切语言残留日文、桌宠不出界面） |
| 2.3.23 | 2.9.0 | 见 CHANGELOG —— 2.3.23 条目（默认只听 127.0.0.1、空 token 自动生成、配对带 token；客户端 2.9.0：动作中文名、节日多动作轮换、天气特效、版本号单一来源） |
| 2.3.22 | 2.8.9 | 见 CHANGELOG —— 2.3.22 条目（接口零改动；客户端 2.8.9：节日皮肤改「放一遍歇一会」不再死循环、随机/点击动作不连抽同一个、修状态切换藏动画） |
| 2.3.21 | 2.8.8 | 见 CHANGELOG —— 2.3.21 条目（接口零改动；客户端 2.8.8：节日皮肤改播 dsh-pet 原动画、皮肤生效时收起 emoji 贴纸、聆听条 5 秒自动收起、无障碍提示按需弹） |
| 2.3.20 | 2.8.7 | 见 CHANGELOG —— 2.3.20 条目（接口零改动；客户端 2.8.7：公益清单远端签名拉取、防篡改/防投毒、公益平台按地区推荐（可选定位权限）、13 张节日限定皮肤、韩语界面、修退后台回来动不了） |
| 2.3.19 | 2.8.6 | 见 CHANGELOG —— 2.3.19 条目（接口零改动；客户端 2.8.6 修点击失效/重复触发、修跳舞动作、新增公益标签页） |
| 2.3.18 | 2.8.5 | 见 CHANGELOG —— 2.3.18 条目（接口零改动；客户端 2.8.5 下拉关闭/刷新、节日头饰、语音打字点播动作、拖拽甩飞） |
| 2.3.17 | 2.8.4 | 见 CHANGELOG —— 2.3.17 条目（接口零改动；客户端 2.8.4 UI 转场统一 HyperOS4 弱回弹风格） |
| 2.3.16 | 2.8.3 | 见 CHANGELOG —— 2.3.16 条目（接口零改动；客户端 2.8.3 修桌宠重影） |
| 2.3.15 | 2.8.2 | 见 CHANGELOG —— 2.3.15 条目（接口零改动；客户端 2.8.2 接回全套动作动画、右键级联菜单、节日联动、新增 Linux 版） |
| 2.3.10 | 2.7.8 | 见 CHANGELOG —— 2.3.10 条目（面板左右滑动切页、下拉刷新、桌宠任意位置拖动） |
| 2.3.11 | 2.7.9 | 见 CHANGELOG —— 2.3.11 条目（滑动切页动画重做、方向修正、中文下拉提示修复、流式兜底不再出 null 气泡） |
| 2.3.14 | 2.8.1 | 见 CHANGELOG —— 2.3.14 条目（接口零改动；客户端 2.8.1 修点击气泡只显示 null） |
| 2.3.13 | 2.8.0 | 见 CHANGELOG —— 2.3.13 条目（接口零改动；客户端 2.8.0 把节日皮肤 + 重力感应抬成主版本） |
| 2.3.12 | 2.7.10 | 见 CHANGELOG —— 2.3.12 条目（接口零改动；配套客户端修 `body` 初始化报错与 `/api/chat` 路径拼错，新增节日限定界面 / 农历节日换算 / 读手机日历 / 重力感应） |
| 2.3.9 | 2.7.7 | 见 CHANGELOG —— 2.3.9 条目（修「选对话」弹层的「收起 ×」；取消 macOS 与 iOS 两版） |
| 2.3.8 | 2.7.6 | 见 CHANGELOG —— 2.3.8 条目（客户端新增 macOS 与 iOS 两版） |
| 2.3.7 | 2.7.5 | 见 CHANGELOG —— 2.3.7 条目 |
| 2.3.6 | 2.7.4 | 见 CHANGELOG —— 2.3.6 条目 |
| 2.3.5 | 2.7.3 | 界面文字、动态状态提示、原生托盘菜单 / Android Toast、朗读音色、模型回复全部跟随所选语言（简 / 繁HK / 繁TW / 日 / 英）；插件接口零改动 |
| 2.3.4 | 2.7.2 | 客户端对话下拉折叠探活残留（十几条 ping 只留一条）、端点弹层带「收起 ×」且限高；内置浏览器与 Agent 搜索默认百度；插件接口零改动 |
| 2.3.3 | 2.7.1 | 客户端只保留一套形象（dsh-pet 立绘 + 动画），旧立绘与眨眼图已从包内移除；插件接口零改动 |
| 2.3.2 | 2.7.0 | 客户端拆出繁體中文（HK）/（TW）五语、拖拽手感对齐 dsh-pet、右下角拖拽改大小；插件接口零改动 |
| 2.3.1 | 2.6.0 | 客户端界面加繁體中文 / 日本語、新增「本鱼原声」音色；插件接口零改动，只跟版本与文档 |
| 2.3.0 | 2.5.0 | 换上项目自有原声素材；插件接口零改动，跨小版本跟号 |
| 2.2.10 | 2.4.11 | 撤掉未获授权的真人录音素材；插件只跟版本 |
| 2.2.9 | 2.4.10 | 探活请求不再建会话（X-No-Store）；对话列表隐藏空会话、同名去重 |
| 2.2.8 | 2.4.9 | /pet/info 报上游状态；修局域网 base、对话识别、端点列表不刷新 |
| 2.2.7 | 2.4.8 | 安卓液体玻璃复原、语音选项按平台纠正；插件只跟版本 |
| 2.2.6 | 2.4.7 | 客户端 Agent 逐次确认 + 急停按钮（Ctrl+Shift+Esc）；插件只跟版本 |
| 2.2.5 | 2.4.6 | 跨端会话互通：新增 `GET /v1/conversations/{id}` 单条查询；客户端多路径拉列表、填 ID 自动识别、自动找 DSH 追加同网段扫描 |
| 2.2.4 | 2.4.5 | 客户端内置离线语音（Windows）、语音素材播放；插件只跟版本 |
| 2.2.3 | 2.4.4 | 客户端换 dsh-pet 原版图标；接口零改动，只跟版本 |
| 2.2.2 | 2.4.3 | 首发 `client_version` 字段；接口自报配套客户端号 |
| 2.2.1 | 2.4.x | 新增 `/health` 诊断；无破坏性变更 |
| 2.2.0 | 2.4.x | 会话列表改对接 DSH 本体；无破坏性变更 |
| 2.1.0 及更早 | 未登记 | 当时 `package.json` 还没记客户端版本，只能按发版日期对 |

自己核对版本，两条命令就够：

```bash
curl -s http://127.0.0.1:8000/pet/info | grep -o '"version":"[^"]*"\|"client_version":"[^"]*"'
```

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/` | 浏览器能看的运行状态页 |
| GET | `/healthz`、`/pet/ping` | 活没活着 |
| GET | `/pet/info` | **桌宠自动发现用**，返回 `ok` / `name` / `version` / `client_version` / `base` / `model`，不需要鉴权 |
| GET | `/health` | 连不上时先打这个：版本、`client_version`、运行时长、监听地址、PID、内存、配置文件来源、DSH 对接状态、隧道地址 |
| GET | `/v1/models` | 有上游就代理上游，没有就报本地默认模型 |
| GET | `/v1/conversations` | 对话列表（优先问 DSH 本体要，其次插件自建；每条带 `source`） |
| GET | `/v1/conversations/{id}` | 单条查询，返回 `title` / `created` / `count` / `source`；手填 session 或 conversation id 时用它认出是哪条对话，查不到回 404 |
| GET | `/v1/dsh-sessions` | 诊断：有没有进 DSH、认出的会话服务名、拿到几条 |
| POST | `/v1/conversations` | 新建对话 `{"title":"..."}` |
| POST | `/v1/chat/completions` | OpenAI 兼容；带 `X-Conversation-Id` 续聊；支持 `stream` |
| POST | `/pet/chat` | 更简单的入口 `{"text":"...","conversation_id":"..."}` |

对话存在 `~/.xiaoyu-dsh/conversations.json`（80 个会话 × 40 条），和 Python 版是同一份文件，换版本不会丢。

### 对话列表从哪来（v2.2.0）

插件跑在 DSH 里时，`apply(ctx)` 拿到的 `ctx` 上挂着 DSH 的全部服务，`lib/dsh-bridge.js` 会从里面认出会话服务，
直接调它的只读方法要列表——这是正路，不读本地文件、不猜格式。

装好后打开 `http://127.0.0.1:8000/v1/dsh-sessions` 看三件事：

| 返回 | 含义 |
|---|---|
| `in_dsh: true` + `service: "xxx"` | 对接成功，`count` 就是 DSH 里的对话数 |
| `in_dsh: true`，`service` 为空 | 进了 DSH 但没认出服务名，`candidates` 会列出它看到的相关服务 |
| `in_dsh: false` | 插件是 `node index.js` 单独跑的，没有 ctx，读不到 DSH 会话 |

## 配置

配置按顺序找，第一个找到的生效：

1. 环境变量 `XIAOYU_CONFIG` 指向的文件
2. 当前工作目录 `config.json`
3. 插件目录 `config.json`、`config.local.json`
4. `~/.config/xiaoyu-dsh/config.json`
5. `~/.xiaoyu-dsh/config.json`

从 [`config.example.json`](config.example.json) 复制一份改名 `config.json` 就行：

| 字段 | 默认值 | 说明 |
|---|---|---|
| `host` | `0.0.0.0` | **`0.0.0.0` 手机才连得上**；只想本机用改 `127.0.0.1` |
| `port` | `8000` | 被占了会自动往后试 8001、8002… |
| `upstream_base` | `http://127.0.0.1:8080/v1` | 上游 OpenAI 兼容地址 |
| `upstream_key` | `""` | 上游 Key；本机 DSH/Ollama 一般留空 |
| `model` | `deepseek-chat` | 默认模型名 |
| `pet_system` | 小鱼的设定 | 系统提示词 |
| `timeout` | `90` | 上游超时（秒） |
| `auth_token` | `""` | 想给局域网加把锁就填；空 = 不鉴权 |

几个常见的 `upstream_base`：

| 上游 | 值 |
|---|---|
| 本机 DSH | `http://127.0.0.1:8080/v1` |
| 本机 Ollama | `http://127.0.0.1:11434/v1` |
| DeepSeek 官方 | `https://api.deepseek.com/v1`（要填 `upstream_key`） |

## 排错

| 现象 | 原因 |
|---|---|
| `cannot resolve profile bundle "dsh-xiaoyu-plugin"` | 装的是 v1.x（没有 `package.json`），升级到 v2.0.0+ |
| 手机连不上，电脑上能打开 | `host` 还是 `127.0.0.1`，改 `0.0.0.0`；再看防火墙有没有放行 8000 |
| 回的都是"本鱼在，但脑子还没接上" | `upstream_base` 没配或连不上，`curl 上游地址/v1/models` 自己验一下 |
| 端口被占 | 会自动 +1，日志里会写换了哪个端口 |

## 开发

```bash
node index.js          # 直接跑
node tests/smoke.mjs   # 冒烟测试：真起服务 + 假上游，把接口全打一遍
```

CI 会跑 Node 18/20/22（Linux）和 20（Windows/macOS），外加 `python/` 那份的测试。

## License

MIT
