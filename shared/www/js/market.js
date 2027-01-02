/* 插件市场标签页：收集 GitHub 上的 DSH 社区插件放进 App。
 * 安装方式：安卓交给 DSHA 的 dsha://install 唤起安装；电脑交给本机 DSH 的插件命令安装。
 * 清单远端来自 dsh-plugin-market/registry/app-market.json，拉不到时用内置清单兜底。
 * 千问本地模型不在插件市场里（它是 App 自带的「本地小模型」功能）。
 */
(function () {
  const T = (s, ...a) => (window.t ? window.t(s, ...a) : s);
  const REMOTE_URLS = [
    'https://raw.githubusercontent.com/xiaoyudedouge/dsh-plugin-market/main/registry/app-market.json',
    'https://cdn.jsdelivr.net/gh/xiaoyudedouge/dsh-plugin-market@main/registry/app-market.json'
  ];
  const LS_LIST = 'xy.market.list.v1';
  const LS_USED = 'xy.market.used.v1';
  const BUILTIN = [
  {
    "id": "dsh-xiaoyu-plugin",
    "name": "小鱼陪你打游戏 · DSH 插件",
    "author": "xiaoyudedouge",
    "repo": "https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin",
    "category": "连接",
    "stars": 0,
    "version": "2.3.30",
    "pkg": "dsh-xiaoyu-plugin",
    "desc": "把「小鱼陪你打游戏」桌宠接上 DSH / DeepSeek / Ollama：固定端口、自动发现、OpenAI 兼容，也能单独 node index.js 运行。",
    "spec": "https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin/archive/03c4e86a2d86feff32c7ba48991ecb81a91f2734.tar.gz"
  },
  {
    "id": "dsh-conv-bridge",
    "name": "对话互通 · 手机 DSHA ↔ 电脑 DSH",
    "author": "xiaoyudedouge",
    "repo": "https://github.com/xiaoyudedouge/dsh-conv-bridge",
    "category": "连接",
    "stars": 0,
    "version": "1.0.2",
    "pkg": "dsh-conv-bridge",
    "desc": "安卓 DSHA 与 Windows DSH 的对话互通插件：局域网自动发现 + 配对码，互看会话、跨设备续聊、把对话搬到另一台机器继续。",
    "spec": "https://github.com/xiaoyudedouge/dsh-conv-bridge/archive/b82c972ac4dbf05141d8d25685e91d4827323b26.tar.gz"
  },
  {
    "id": "nuwa-skill",
    "name": "Nuwa 女娲 · 把任何人蒸馏成思维 Skill",
    "author": "alchaincyf",
    "repo": "https://github.com/alchaincyf/nuwa-skill",
    "category": "技能",
    "stars": 41757,
    "version": "2.0.3",
    "pkg": "huashu-nuwa",
    "desc": "把一个人物或角色蒸馏成可运行的思维 Skill，让智能体按这个人的方式思考和工作。",
    "spec": "https://github.com/alchaincyf/nuwa-skill/archive/9ea3fb2512db53860639acce36ac04873073a720.tar.gz"
  },
  {
    "id": "huashu-design",
    "name": "花叔 Design · 高保真原型与幻灯片",
    "author": "alchaincyf",
    "repo": "https://github.com/alchaincyf/huashu-design",
    "category": "设计",
    "stars": 33141,
    "version": "4.1.1",
    "pkg": "huashu-design",
    "desc": "用 HTML 做高保真原型、幻灯片、动画和可视化，支持导出 PDF 与可编辑 PPTX。",
    "spec": "https://github.com/alchaincyf/huashu-design/archive/186aea4961e30b8104580717fddaa034828336b8.tar.gz"
  },
  {
    "id": "dshmarket",
    "name": "DSH 可视化插件市场",
    "author": "dsh-market",
    "repo": "https://github.com/dsh-market/dsh-market",
    "category": "插件市场",
    "stars": 15893,
    "version": "1.89.4",
    "pkg": "dshmarket",
    "desc": "在 DSH 界面里逛、搜、一键安装社区插件。",
    "spec": "https://github.com/dsh-market/dsh-market/archive/a5195371c6e05f606091b7a3d5a0323ca5bdea2f.tar.gz"
  },
  {
    "id": "treg",
    "name": "treg · 4000+ 智能体工具网关",
    "author": "superdesigndev",
    "repo": "https://github.com/superdesigndev/treg",
    "category": "工具",
    "stars": 11816,
    "version": "0.33.0",
    "pkg": "treg-dsh",
    "desc": "按用量付费的工具网关：把 4000 多个对智能体友好的工具接进 DSH，不用包月订阅。",
    "spec": "https://github.com/superdesigndev/treg/archive/1ebe774f41e28605758398ee351ea04b933bf527.tar.gz"
  },
  {
    "id": "dsh-wallpaper-engine",
    "name": "壁纸引擎 · 透明玻璃界面",
    "author": "elysia395",
    "repo": "https://github.com/elysia395/dsh-wallpaper-engine",
    "category": "界面",
    "stars": 11776,
    "version": "1.5.6",
    "pkg": "dsh-plugin-wallpaper-engine",
    "desc": "把本机 Wallpaper Engine 壁纸放到 DSH 网页界面背后，带可调节模糊、边框和液体玻璃风格。",
    "spec": "https://github.com/elysia395/dsh-wallpaper-engine/archive/1e01ff32bc289647f28db7a55018dd923e0a9667.tar.gz"
  },
  {
    "id": "dsh-tui",
    "name": "DSH TUI 终端界面",
    "author": "ccch1mneyyy",
    "repo": "https://github.com/ccch1mneyyy/dsh-TUI",
    "category": "界面",
    "stars": 10025,
    "version": "0.22.2",
    "pkg": "@deepseek-harness-tui/dsh-tui",
    "desc": "DeepSeek Harness 的交互式终端界面：在命令行里管理会话、工具和智能体。",
    "spec": "https://github.com/ccch1mneyyy/dsh-TUI/archive/8f7445c0172632c2f727988e6b74df259e6bc64c.tar.gz"
  },
  {
    "id": "billion-context",
    "name": "billion-context 长上下文压缩",
    "author": "ranxianglei",
    "repo": "https://github.com/ranxianglei/billion-context",
    "category": "记忆",
    "stars": 9890,
    "version": "0.1.219",
    "pkg": "billion-context",
    "desc": "抖音必装榜：长会话上下文压缩插件，小上下文窗口也能跑长任务，5 倍省 Token，较早记录自动整理成可引用摘要。",
    "spec": "https://github.com/ranxianglei/billion-context/archive/f07eed54988b3dd5ee45707854942b2ad82e7dd4.tar.gz"
  },
  {
    "id": "dsh-whale-widget",
    "name": "余额小鲸鱼挂件",
    "author": "MeteorNOX",
    "repo": "https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget",
    "category": "界面",
    "stars": 7833,
    "version": "0.5.2",
    "pkg": "dsh-whale-widget",
    "desc": "住在 DSH 界面右下角的小鲸鱼娘，帮你盯 DeepSeek 账户余额，对话结束、提问、授权时都能提醒。",
    "spec": "https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget/archive/1cfb520646b52690c55cca4757fb40e75acb78de.tar.gz"
  },
  {
    "id": "dsh-pet",
    "name": "dsh-pet 桌宠 · 桌面透明动画宠物",
    "author": "PC2005-cloud",
    "repo": "https://github.com/PC2005-cloud/dsh-pet",
    "category": "桌宠",
    "stars": 7555,
    "version": "0.4.16",
    "pkg": "dsh-pet",
    "desc": "抖音/B站热门：一行命令装好即用的透明动画小桌宠，支持多开、大小位置可调，还能用 AI 视频自造专属宠物。",
    "spec": "https://registry.npmjs.org/dsh-pet/-/dsh-pet-0.4.16.tgz",
    "pkgPath": "dsh-pet/package.json",
    "npm": true
  },
  {
    "id": "answer-me-with-html",
    "name": "用一页 HTML 回答难题",
    "author": "QingYunA",
    "repo": "https://github.com/QingYunA/answer-me-with-html",
    "category": "效率",
    "stars": 7251,
    "version": "0.6.6",
    "pkg": "answer-me-with-html",
    "desc": "遇到难题让模型写成一页 HTML：短 Markdown 草稿加内置 CLI 处理模板、SVG 自动排版和受控写作检查。",
    "spec": "https://github.com/QingYunA/answer-me-with-html/archive/0cb929d89232ab64a70c96620410f026a43b087a.tar.gz"
  },
  {
    "id": "dsh-ops",
    "name": "dsh-ops 原生文件与工具",
    "author": "T-Auto",
    "repo": "https://github.com/T-Auto/dsh-ops",
    "category": "工具",
    "stars": 6624,
    "version": "0.5.14",
    "pkg": "dsh-ops",
    "desc": "给 DSH 补上原生文件和 PTC 工具，支持 Windows x64、Linux x64 和 macOS；Windows 还带可选 PowerShell 集成。",
    "spec": "https://github.com/T-Auto/dsh-ops/archive/bcbe9f2e1744361cce7ae621d54fade180dd6627.tar.gz"
  },
  {
    "id": "dsh-context",
    "name": "dsh-context 上下文管理",
    "author": "bowenliang123",
    "repo": "https://github.com/bowenliang123/dsh-context",
    "category": "上下文",
    "stars": 5872,
    "version": "0.103.0",
    "pkg": "dsh-context",
    "desc": "看清上下文是怎么拼出来的、怎么变化，带上下文仪表盘和上下文命令。",
    "spec": "https://github.com/bowenliang123/dsh-context/archive/af44b2e057c33d01b365f73f08bf7be78cdfab22.tar.gz"
  },
  {
    "id": "dsh-better-sidebar",
    "name": "Better Sidebar 侧边栏工作台",
    "author": "omdsh-dev",
    "repo": "https://github.com/omdsh-dev/DSH-better-sidebar",
    "category": "界面",
    "stars": 5622,
    "version": "0.37.0",
    "pkg": "dsh-better-sidebar",
    "desc": "更顺手的侧边栏和底部工作台，支持设置里深度自定义，也能一键退回官方标签。",
    "spec": "https://github.com/omdsh-dev/DSH-better-sidebar/archive/ede7f7dc2fe9ea822af932f53b7f925e0de3c03d.tar.gz"
  },
  {
    "id": "ds-harness-remote",
    "name": "DSH 远程访问 · P2P 端到端加密",
    "author": "liguobao",
    "repo": "https://github.com/liguobao/ds-harness-remote",
    "category": "远程",
    "stars": 5470,
    "version": "0.7.0",
    "pkg": "ds-harness-remote",
    "desc": "通过 P2P 端到端加密远程访问 DeepSeek Harness 等工作区，支持网页和手机客户端。",
    "spec": "https://github.com/liguobao/ds-harness-remote/archive/d55cf8bef02139604658acee639d95439ccb8462.tar.gz"
  },
  {
    "id": "modlens",
    "name": "modlens · 给纯文本模型装上眼睛",
    "author": "liustack",
    "repo": "https://github.com/liustack/modlens",
    "category": "视觉",
    "stars": 5258,
    "version": "3.28.1",
    "pkg": "@liustack/modlens",
    "desc": "给只能读文字的模型加视觉能力，通过免费的 Antigravity CLI 理解图片。",
    "spec": "https://github.com/liustack/modlens/archive/3141ba7d34f32830dfabdac036bf28368192f814.tar.gz"
  },
  {
    "id": "dsh-windows-mcp",
    "name": "Windows MCP 桌面自动化",
    "author": "helloHub1212",
    "repo": "https://github.com/helloHub1212/dsh-windows-mcp",
    "category": "自动化",
    "stars": 4551,
    "version": "0.2.26",
    "pkg": "dsh-windows-mcp",
    "desc": "在 Windows 上自动操作桌面：截图、UI 自动化、模拟输入、剪贴板等（仅 Windows）。",
    "spec": "https://github.com/helloHub1212/dsh-windows-mcp/archive/ddb155e9cfd86687b192cc25a0386ac4725aedc0.tar.gz"
  },
  {
    "id": "dsh-uumit-remote",
    "name": "uumit 远程控制 · 微信扫码连接",
    "author": "uumit-ai",
    "repo": "https://github.com/uumit-ai/dsh-uumit-remote",
    "category": "远程",
    "stars": 4511,
    "version": "0.2.9",
    "pkg": "dsh-uumit-remote",
    "desc": "用手机、平板或其他电脑远程控制电脑上的 DSH，微信扫码连接后可在手机浏览器继续对话。",
    "spec": "https://github.com/uumit-ai/dsh-uumit-remote/archive/dded23ed5eb7784f2cb5b439a2f3319d85110a90.tar.gz"
  },
  {
    "id": "dsh-im",
    "name": "多平台 IM 接入 · 微信 / QQ / 飞书 等",
    "author": "xmanrui",
    "repo": "https://github.com/xmanrui/dsh-im",
    "category": "连接",
    "stars": 4277,
    "version": "5.16.3",
    "pkg": "@xmanrui/dsh-im",
    "desc": "把微信、飞书、企业微信、钉钉、QQ、Telegram、WhatsApp、Slack、Discord、Matrix 接入 DSH。",
    "spec": "https://github.com/xmanrui/dsh-im/archive/5befae62cccbed06c4833cca6b1f28f3eeb7cd38.tar.gz"
  },
  {
    "id": "dsh-agent-teams",
    "name": "AgentTeams 多智能体团队",
    "author": "NanmiCoder",
    "repo": "https://github.com/NanmiCoder/dsh-agent-teams",
    "category": "多智能体",
    "stars": 3546,
    "version": "0.1.34",
    "pkg": "@nanmicoder/dsh-agent-teams",
    "desc": "用自然语言组建多智能体团队：队长、成员、带依赖的任务和消息，网页里有树状监控面板。",
    "spec": "https://github.com/NanmiCoder/dsh-agent-teams/archive/770f87b6063efdc03b418e78a296046fbc6eaa63.tar.gz"
  },
  {
    "id": "dsh-free-search",
    "name": "dsh-free-search 免费联网搜索",
    "author": "DDDMUC",
    "repo": "https://github.com/DDDMUC/dsh-free-search",
    "category": "搜索",
    "stars": 3313,
    "version": "1.8.9",
    "pkg": "dsh-free-search",
    "desc": "给 DSH 加上免费网页搜索：内置 37 个搜索引擎（21 个免 Key + 16 个需 Key）和 15 个可选扩展引擎。",
    "spec": "https://github.com/DDDMUC/dsh-free-search/archive/e870a68245c8cbd49112732a9546fe2746348ca7.tar.gz"
  },
  {
    "id": "dsh-connect-workbuddy",
    "name": "WorkBuddy 模型接入",
    "author": "dingminhua",
    "repo": "https://github.com/dingminhua/dsh-connect-workbuddy",
    "category": "接入",
    "stars": 3179,
    "version": "5.43.14",
    "pkg": "dsh-connect-workbuddy",
    "desc": "把本机登录的 WorkBuddy 模型（国内版与国际版）接入 DSH，支持多账号、自动换号和积分显示。",
    "spec": "https://github.com/dingminhua/dsh-connect-workbuddy/archive/cd48c798daf7d6b1abc3e987dca5f8b5c3460ae7.tar.gz"
  },
  {
    "id": "last30days-skill-cn",
    "name": "近 30 天中文互联网研究",
    "author": "Jesseovo",
    "repo": "https://github.com/Jesseovo/last30days-skill-cn",
    "category": "搜索",
    "stars": 2471,
    "version": "4.0.0",
    "pkg": "last30days-skill-cn",
    "desc": "检索微博、小红书、B站、知乎、抖音、公众号等近 30 天讨论，按互动与时效排序并生成带来源的报告。",
    "spec": "https://github.com/Jesseovo/last30days-skill-cn/archive/b25467906a772e61d699690b3ceaf1c15f3dd1a4.tar.gz"
  },
  {
    "id": "cc-safety-net",
    "name": "cc-safety-net 危险命令拦截",
    "author": "kenryu42",
    "repo": "https://github.com/kenryu42/cc-safety-net",
    "category": "安全",
    "stars": 2340,
    "version": "2.15.0",
    "pkg": "cc-safety-net",
    "desc": "给编码智能体加安全钩子：拦截破坏性命令和敏感文件访问。",
    "spec": "https://github.com/kenryu42/cc-safety-net/archive/472019138e52cfff433119b8004e0c63551f62b3.tar.gz"
  },
  {
    "id": "dsh-image-gen",
    "name": "dsh-image-gen AI 图像生成",
    "author": "shanliuling",
    "repo": "https://github.com/shanliuling/dsh-image-gen",
    "category": "视觉",
    "stars": 2262,
    "version": "0.16.1",
    "pkg": "dsh-image-gen",
    "desc": "在 DSH 里生成图片：支持 Gemini、OpenAI、Seedream、DashScope 和本地 ComfyUI 等。",
    "spec": "https://github.com/shanliuling/dsh-image-gen/archive/458e6b5ebb8c1bb43069237fce646adb757f93db.tar.gz"
  },
  {
    "id": "study-mate",
    "name": "StudyMate 学习课件引擎",
    "author": "Miaotofu01",
    "repo": "https://github.com/Miaotofu01/Study-Mate",
    "category": "学习",
    "stars": 1744,
    "version": "2.2.1",
    "pkg": "@yunmiao/studymate",
    "desc": "学习技能与课程引擎：按大纲拆成一节节自适应课程，边学边检测掌握情况。",
    "spec": "https://github.com/Miaotofu01/Study-Mate/archive/63ffca4c0eba2216cbdcc4a59fe0e6f10e7ad1cc.tar.gz"
  },
  {
    "id": "dsh-modelgo-provider",
    "name": "ModelGo 模型接入",
    "author": "modelgo",
    "repo": "https://github.com/modelgo/dsh-modelgo-provider",
    "category": "接入",
    "stars": 1574,
    "version": "0.16.0",
    "pkg": "@model-go/dsh-modelgo-provider",
    "desc": "把 ModelGo 的模型接进 DSH 模型选择器，Key 在插件页设置，支持用量查看。",
    "spec": "https://github.com/modelgo/dsh-modelgo-provider/archive/89c32ce260ba727208aa2fa4913d86746ba38251.tar.gz"
  },
  {
    "id": "dsh-bili-scroll",
    "name": "B站日报 · 替你刷 B 站",
    "author": "c1overzz",
    "repo": "https://github.com/c1overzz/dsh-bili-scroll",
    "category": "娱乐",
    "stars": 1538,
    "version": "2.5.5",
    "pkg": "dsh-bili-scroll",
    "desc": "每天替你刷一轮 B 站：读字幕挑出值得看的视频，写一份日报，遇到值得的就提醒你。",
    "spec": "https://github.com/c1overzz/dsh-bili-scroll/archive/dd30b790263f41f1642047e71844dd037489201b.tar.gz"
  },
  {
    "id": "dsh-synapse",
    "name": "Synapse 可视化对话画布",
    "author": "liangmianya",
    "repo": "https://github.com/liangmianya/dsh-synapse",
    "category": "界面",
    "stars": 1469,
    "version": "0.5.13",
    "pkg": "dsh-synapse",
    "desc": "可视化的非线性对话工作区，把对话节点和分支铺在画布上整理思路。",
    "spec": "https://github.com/liangmianya/dsh-synapse/archive/516cc0684d1bd42015d98ead21d45144801251a0.tar.gz"
  },
  {
    "id": "dsh-mnemon",
    "name": "Mnemon 上下文与记忆管理",
    "author": "omdsh-dev",
    "repo": "https://github.com/omdsh-dev/dsh-mnemon",
    "category": "记忆",
    "stars": 1401,
    "version": "1.0.13",
    "pkg": "dsh-mnemon",
    "desc": "可组合、按视图组织的上下文管理：可插拔来源与策略，带分层记忆和自我进化。",
    "spec": "https://github.com/omdsh-dev/dsh-mnemon/archive/45b62a1a2d57cca7c448dff50be3365007a9ff5b.tar.gz"
  },
  {
    "id": "dsh-game-studio",
    "name": "游戏工作室 · 一句话做小游戏",
    "author": "ZSeven-W",
    "repo": "https://github.com/ZSeven-W/dsh-game-studio",
    "category": "游戏",
    "stars": 1384,
    "version": "0.1.0-rc.14",
    "pkg": "@zseven-w/dsh-game-studio",
    "desc": "描述一句就能做 2D/3D 小游戏：在无头 Chrome 里试玩、换 AI 素材，再打包成小游戏。",
    "spec": "https://github.com/ZSeven-W/dsh-game-studio/archive/8bdcae3c7425f6efc41aa7c46e903a28eae22d62.tar.gz"
  },
  {
    "id": "dsh-computer-use-win",
    "name": "Windows Computer Use",
    "author": "Yu-tao-Li",
    "repo": "https://github.com/Yu-tao-Li/dsh-computer-use-win",
    "category": "自动化",
    "stars": 1348,
    "version": "0.7.4",
    "pkg": "dsh-computer-use-win",
    "desc": "Windows 桌面与浏览器的 Computer Use MCP 服务，让 DSH 能看屏幕、点鼠标和操作浏览器。",
    "spec": "https://github.com/Yu-tao-Li/dsh-computer-use-win/archive/3e94a39a528f0841c41c8ce9b068fe01c7d69984.tar.gz"
  },
  {
    "id": "dsh-guizang-design",
    "name": "歸藏设计 · 网页 PPT 与图文卡片",
    "author": "op7418",
    "repo": "https://github.com/op7418/dsh-guizang-design",
    "category": "设计",
    "stars": 1337,
    "version": "0.1.4",
    "pkg": "dsh-guizang-design",
    "desc": "一套设计系统加四个 skill：网页 PPT、图文卡片、网页排版和去 AI 味，还能收藏作品做同风格下一份。",
    "spec": "https://github.com/op7418/dsh-guizang-design/archive/579c8e3441a88765224b0c2bfbaf50cf5614a225.tar.gz"
  },
  {
    "id": "dsh-genui",
    "name": "GenUI 回答内交互组件",
    "author": "omdsh-dev",
    "repo": "https://github.com/omdsh-dev/dsh-genui",
    "category": "界面",
    "stars": 1213,
    "version": "0.23.2",
    "pkg": "@changfenhuang/dsh-genui",
    "desc": "在助手回复里直接渲染可交互 UI 组件，通过 dsh-ui 代码块生成按钮、表单和布局。",
    "spec": "https://github.com/omdsh-dev/dsh-genui/archive/2ff7c91dc07d67db2daa3c3723cc35a04fd36295.tar.gz"
  },
  {
    "id": "dsh-mobile-plugin",
    "name": "DSH 手机端移动接口",
    "author": "WNLUO",
    "repo": "https://github.com/WNLUO/dsh-mobile-plugin",
    "category": "远程",
    "stars": 1211,
    "version": "0.5.237",
    "pkg": "dsh-mobile-plugin",
    "desc": "为 DSH 手机 App 提供 Mobile API 和转发客户端，让电脑端 DSH 可以连手机。",
    "spec": "https://github.com/WNLUO/dsh-mobile-plugin/archive/7ff8fbd1c45dd22b3ca52fc846a8934db9bfc0ab.tar.gz"
  },
  {
    "id": "dsh-mobile",
    "name": "dsh-mobile 开源移动远程访问",
    "author": "saya-ch",
    "repo": "https://github.com/saya-ch/dsh-mobile",
    "category": "远程",
    "stars": 1198,
    "version": "0.9.25",
    "pkg": "dsh-mobile",
    "desc": "开源远程访问插件与 Android App，支持局域网、7 种远程通道、iPhone/iPad PWA 和 Windows 客户端。",
    "spec": "https://github.com/saya-ch/dsh-mobile/archive/cac1b201c27ba36bb88d67bb0caaace52e03a84c.tar.gz"
  },
  {
    "id": "dsh-vision-toolkit",
    "name": "Vision Toolkit 视觉工具箱",
    "author": "Anionex",
    "repo": "https://github.com/Anionex/dsh-vision-toolkit",
    "category": "视觉",
    "stars": 962,
    "version": "0.1.56",
    "pkg": "@anionex/dsh-vision-toolkit",
    "desc": "给 DSH 的视觉工具集：看图问答、OCR、目标定位、UI 还原、像素对比等。",
    "spec": "https://github.com/Anionex/dsh-vision-toolkit/archive/8b2b601cf5b786c513e18c95afe3d19cf08fdb1b.tar.gz"
  },
  {
    "id": "dsh-cost-meter",
    "name": "费用统计与预算提醒",
    "author": "Han-1413141",
    "repo": "https://github.com/Han-1413141/dsh-cost-meter",
    "category": "工具",
    "stars": 894,
    "version": "1.9.156",
    "pkg": "dsh-cost-meter",
    "desc": "统计 DSH 会话与每日费用、预算、历史记录、服务商余额和 Coding Plan 额度，支持多厂商价格匹配。",
    "spec": "https://github.com/Han-1413141/dsh-cost-meter/archive/28cb3e35c4362e95b01b253b6721ccb5306d3f76.tar.gz"
  },
  {
    "id": "dsh-univer-office",
    "name": "Univer 表格文档协作",
    "author": "dream-num",
    "repo": "https://github.com/dream-num/dsh-univer-office",
    "category": "办公",
    "stars": 835,
    "version": "0.8.3",
    "pkg": "dsh-univer-office",
    "desc": "把 Univer 表格/文档集成进 DSH：回答里内嵌预览，带实时浮动工作区窗口和协作网关。",
    "spec": "https://github.com/dream-num/dsh-univer-office/archive/8a84393f232d6b26d79b31272be686f9686072a6.tar.gz"
  },
  {
    "id": "dsh-skills-manager",
    "name": "Skills 管理器",
    "author": "MichengAI",
    "repo": "https://github.com/MichengAI/dsh-skills-manager",
    "category": "技能",
    "stars": 718,
    "version": "1.5.30",
    "pkg": "@michengai/dsh-skills-manager",
    "desc": "在 DSH 里统一加载并安全管理本机 Agent Skills，支持启停和整理。",
    "spec": "https://github.com/MichengAI/dsh-skills-manager/archive/0910bc991849beff1b2a76d0bb29aa34f79b547d.tar.gz"
  },
  {
    "id": "dsh-qqbot",
    "name": "腾讯 QQ 机器人 · QQ 里直接聊 DSH",
    "author": "tencent-connect",
    "repo": "https://github.com/tencent-connect/dsh-qqbot",
    "category": "连接",
    "stars": 705,
    "version": "0.5.6",
    "pkg": "@tencent-connect/dsh-qqbot",
    "desc": "在 QQ 私聊和群聊里直接对话 DeepSeek Harness，把 QQ 变成 DSH 的聊天入口。",
    "spec": "https://github.com/tencent-connect/dsh-qqbot/archive/0f84f1f5610cfae8a24ea3c9ac2a280ac8e762a7.tar.gz"
  },
  {
    "id": "anysearch-dsh",
    "name": "AnySearch 搜索与抓取",
    "author": "anysearch-team",
    "repo": "https://github.com/anysearch-team/anysearch-dsh",
    "category": "搜索",
    "stars": 703,
    "version": "0.2.0",
    "pkg": "@anysearch/anysearch-dsh",
    "desc": "给 DSH 接入 AnySearch 的网页搜索、页面抓取和高级工具。",
    "spec": "https://github.com/anysearch-team/anysearch-dsh/archive/4500c544bb1e0d87a8122fbc2774629c186d41b2.tar.gz"
  },
  {
    "id": "dsh-plugin-subscriptions",
    "name": "订阅接入 · ChatGPT / Claude / Copilot 等",
    "author": "V1ki",
    "repo": "https://github.com/V1ki/dsh-plugin-subscriptions",
    "category": "接入",
    "stars": 689,
    "version": "0.11.1",
    "pkg": "dsh-plugin-subscriptions",
    "desc": "把 ChatGPT（Codex）、Claude、Grok、GitHub Copilot、Kimi Code、GLM 等订阅接入 DSH 当模型提供方，支持浏览器登录。",
    "spec": "https://github.com/V1ki/dsh-plugin-subscriptions/archive/ea0354d2f1b78939d2645f1442ab3132385b7588.tar.gz"
  },
  {
    "id": "dsh-ego-browser",
    "name": "Ego 浏览器自动化",
    "author": "omdsh-dev",
    "repo": "https://github.com/omdsh-dev/dsh-ego-browser",
    "category": "自动化",
    "stars": 686,
    "version": "0.18.0",
    "pkg": "dsh-ego-browser",
    "desc": "把浏览器自动化封成 38 个 ego_* 工具，右侧栏实时看画面，可导入 Chrome 登录态、处理下载和验证码。",
    "spec": "https://github.com/omdsh-dev/dsh-ego-browser/archive/5a403a79f475352dbbbed819e3a0131b72d39479.tar.gz"
  },
  {
    "id": "graph-memory",
    "name": "Graph Memory 知识图谱记忆",
    "author": "adoresever",
    "repo": "https://github.com/adoresever/graph-memory",
    "category": "记忆",
    "stars": 685,
    "version": "1.6.0",
    "pkg": "graph-memory",
    "desc": "给 DSH 加知识图谱长期记忆：跨会话回忆、PageRank 关联、社区聚类和向量检索。",
    "spec": "https://github.com/adoresever/graph-memory/archive/82cc972102908666c4ed1a6141a0b2498c78c40f.tar.gz"
  },
  {
    "id": "dsh-plugin-hub",
    "name": "dsh-plugin-hub 社区插件市场",
    "author": "dshplugin",
    "repo": "https://github.com/dshplugin/dsh-plugin-hub",
    "category": "插件市场",
    "stars": 632,
    "version": "2.6.0",
    "pkg": "dsh-plugin",
    "desc": "按官方插件规范做的社区插件市场，可浏览、搜索并安装数千个社区插件。",
    "spec": "https://github.com/dshplugin/dsh-plugin-hub/archive/7c968fbbeaadca3fab440840112991f3e3228e7b.tar.gz"
  },
  {
    "id": "dsh-craft-anything",
    "name": "Craft Anything 本地 CLI 桥",
    "author": "Fanqi89",
    "repo": "https://github.com/Fanqi89/dsh-craft-anything",
    "category": "工具",
    "stars": 615,
    "version": "0.7.3",
    "pkg": "dsh-craft-anything",
    "desc": "抖音热门：把本地 craft-anything CLI 通过 MCP 接进 DSH，研究任意网站、抓取素材并做成东西。",
    "spec": "https://github.com/Fanqi89/dsh-craft-anything/archive/8362f0180e545b2c57cc587be1f3638ef71634d0.tar.gz"
  },
  {
    "id": "dsh-at-file",
    "name": "Codex 风格 @ 文件引用",
    "author": "FSMargoo",
    "repo": "https://github.com/FSMargoo/dsh-at-file",
    "category": "效率",
    "stars": 583,
    "version": "0.7.0",
    "pkg": "dsh-at-file",
    "desc": "在 DSH 网页输入框里像 Codex 一样用 @ 引用工作区路径，搜索文件但不把整个文件塞进上下文。",
    "spec": "https://github.com/FSMargoo/dsh-at-file/archive/da602d1a8f1b417b8a1d8d4059e0f4cb1c353524.tar.gz"
  },
  {
    "id": "dsh-fish-memory",
    "name": "Fish Memory 会淡忘的长期记忆",
    "author": "Yuuyuko-uu",
    "repo": "https://github.com/Yuuyuko-uu/dsh-fish-memory",
    "category": "记忆",
    "stars": 581,
    "version": "1.7.0",
    "pkg": "dsh-fish-memory",
    "desc": "给 DSH 会话一份带时间、会慢慢淡忘的长期记忆，让旧事在合适的时候被想起来。",
    "spec": "https://github.com/Yuuyuko-uu/dsh-fish-memory/archive/1252f064ee16a71184fb868c68220ef753c533d8.tar.gz"
  },
  {
    "id": "dsh-remote",
    "name": "SSH 远程工作区",
    "author": "flymysql",
    "repo": "https://github.com/flymysql/dsh-remote",
    "category": "远程",
    "stars": 511,
    "version": "2.9.1",
    "pkg": "dsh-remote",
    "desc": "用 SSH 管理远程工作区：跨主机并行项目、远程文件浏览编辑和递归搜索。",
    "spec": "https://github.com/flymysql/dsh-remote/archive/458be0d7acedd07736ec0e87a602abc2f78d9eff.tar.gz"
  },
  {
    "id": "huashu-excel",
    "name": "花叔数据分析大师",
    "author": "alchaincyf",
    "repo": "https://github.com/alchaincyf/huashu-excel",
    "category": "数据",
    "stars": 504,
    "version": "1.1.0",
    "pkg": "huashu-excel",
    "desc": "体检脏表、清洗数据、定口径、算指标、对账并生成经得起追问的报告。",
    "spec": "https://github.com/alchaincyf/huashu-excel/archive/99356b40eeb74e59185aa3742a6d611df1c5f261.tar.gz"
  },
  {
    "id": "dsh-config-manager",
    "name": "DSH 配置备份与迁移",
    "author": "xiajiajun516",
    "repo": "https://github.com/xiajiajun516/dsh-config-manager",
    "category": "工具",
    "stars": 476,
    "version": "0.21.0",
    "pkg": "dsh-config-manager",
    "desc": "备份、恢复、导出、导入和迁移 DSH 配置：设置、插件、MCP 服务等一起打包。",
    "spec": "https://github.com/xiajiajun516/dsh-config-manager/archive/0866a6a24a61d66fd95a1b3a5c143f51baa6daf4.tar.gz"
  },
  {
    "id": "dsh-meow-memory",
    "name": "Meow Memory 七层 SQLite 记忆",
    "author": "Phant0Meow",
    "repo": "https://github.com/Phant0Meow/dsh-meow-memory",
    "category": "记忆",
    "stars": 448,
    "version": "0.45.0",
    "pkg": "meow-memory",
    "desc": "B站教程推荐：七层结构的跨会话项目记忆，存在本地 SQLite 里，首轮自动带入长期记忆，空闲还会自己整理封存。",
    "spec": "https://github.com/Phant0Meow/dsh-meow-memory/archive/4e64abda326d7156638d58c49bcfaa4b5aaca31d.tar.gz"
  },
  {
    "id": "whale-girl",
    "name": "Whale Girl 桌面宠物",
    "author": "vlln",
    "repo": "https://github.com/vlln/whale-girl",
    "category": "界面",
    "stars": 427,
    "version": "0.2.4",
    "pkg": "whale-girl",
    "desc": "住在 DSH 网页界面里的 QQ 宠物形态小鲸鱼娘，给聊天界面添个伴。",
    "spec": "https://github.com/vlln/whale-girl/archive/c3f4afb400755062991c7e9991b745b3016abeeb.tar.gz"
  },
  {
    "id": "dsh-design-studio",
    "name": "Design Studio 设计工作台",
    "author": "OrderG-X",
    "repo": "https://github.com/OrderG-X/dsh-design-studio",
    "category": "设计",
    "stars": 426,
    "version": "3.3.0",
    "pkg": "dsh-design-studio",
    "desc": "抖音实测推荐：把设计画布塞进 DSH，丢张立绘就能出可交互网页，自动检查电脑和手机排版，可导出或转代码。",
    "spec": "https://github.com/OrderG-X/dsh-design-studio/archive/43a6bd702245833e401cfc364fb12de5532be883.tar.gz"
  },
  {
    "id": "dsh-bloom-theme",
    "name": "Bloom 玻璃莫兰迪主题",
    "author": "webkubor",
    "repo": "https://github.com/webkubor/dsh-bloom-theme",
    "category": "界面",
    "stars": 425,
    "version": "0.37.0",
    "pkg": "dsh-bloom-theme",
    "desc": "DSH Web 的玻璃莫兰迪皮肤：15 套明暗配色、三种玻璃材质，背景与动效可调，零运行时依赖。",
    "spec": "https://github.com/webkubor/dsh-bloom-theme/archive/fb31306ad3c4d2b0ce6724a6c75b1a15bae5cbba.tar.gz"
  },
  {
    "id": "dsh-skin-market",
    "name": "皮肤市场 · 皮肤桌宠开屏动画",
    "author": "kingOfSoySauce",
    "repo": "https://github.com/kingOfSoySauce/dsh-skin-market",
    "category": "界面",
    "stars": 363,
    "version": "0.1.89",
    "pkg": "dsh-skin-market",
    "desc": "抖音热门：DSH 原生皮肤市场与生命周期管理，装开屏动画、界面皮肤、桌宠外观都在这里。",
    "spec": "https://github.com/kingOfSoySauce/dsh-skin-market/archive/356ca7bb7f11336cd571217d6f97cb5725da60cf.tar.gz"
  },
  {
    "id": "dsh-visualize",
    "name": "dsh-visualize 回答内可视化",
    "author": "Nagi-ovo",
    "repo": "https://github.com/Nagi-ovo/dsh-visualize",
    "category": "可视化",
    "stars": 362,
    "version": "0.1.11",
    "pkg": "@nagi-ovo/dsh-visualize",
    "desc": "让模型把回答渲染成可交互的 HTML 片段，做成内联可视化卡片和演示。",
    "spec": "https://github.com/Nagi-ovo/dsh-visualize/archive/fd9babfcf5b7cfdeb71c736fd474de6d191b621f.tar.gz"
  },
  {
    "id": "dsh-find-plugin",
    "name": "找插件 · dsh-find-plugin",
    "author": "awesome-dsh-plugin",
    "repo": "https://github.com/awesome-dsh-plugin/dsh-find-plugin",
    "category": "工具",
    "stars": 252,
    "version": "0.4.0",
    "pkg": "dsh-find-plugin",
    "desc": "在 DSH 里直接找插件：实时搜索 GitHub 上的 dsh-plugin 主题仓库并按星标排序。",
    "spec": "https://github.com/awesome-dsh-plugin/dsh-find-plugin/archive/afce1cd43f98b8a8b02e4a35cd6a65d6444de412.tar.gz"
  },
  {
    "id": "dsh-unlag",
    "name": "dsh-unlag 不用重启原地刷新",
    "author": "regrevia",
    "repo": "https://github.com/regrevia/dsh-unlag",
    "category": "效率",
    "stars": 148,
    "version": "1.17.25",
    "pkg": "dsh-unlag",
    "desc": "DSH 桌面端自带的刷新按钮：改插件不用重启，开久了卡了也能点一下，正在进行的会话不受影响。",
    "spec": "https://github.com/regrevia/dsh-unlag/archive/ac3a2bd2108ed93745e7129e9a8e3da85180a57e.tar.gz"
  },
  {
    "id": "dsh-stm32",
    "name": "dsh-firmware · STM32 开发链路",
    "author": "JingYu-er",
    "repo": "https://github.com/JingYu-er/dsh-stm32",
    "category": "开发",
    "stars": 64,
    "version": "0.2.6",
    "pkg": "dsh-firmware",
    "desc": "抖音作者自荐：把 STM32 开发接进 DSH，支持环境探测、生成工程、写代码、编译、烧录、调试与实时观测。",
    "spec": "https://github.com/JingYu-er/dsh-stm32/archive/5b2a970858b77d1d772ca9cb641d389c6abbdb6b.tar.gz"
  },
  {
    "id": "dsh-zen-remote",
    "name": "Zen Remote 加密组网远程",
    "author": "KyoMio",
    "repo": "https://github.com/KyoMio/dsh-zen-remote",
    "category": "远程",
    "stars": 47,
    "version": "3.1.14",
    "pkg": "dsh-zen-remote",
    "desc": "加密点对点组网连接多台 DSH 电脑，支持手机 PWA 远程操控、锁屏 Web Push 推送和主机/客户端会话共享。",
    "spec": "https://github.com/KyoMio/dsh-zen-remote/archive/2472f1f87397a3728b0ca4f967d7c325e3ba3387.tar.gz"
  },
  {
    "id": "dsh-mc-agent",
    "name": "Minecraft Agent · 让 DSH 自己玩 MC",
    "author": "blueziii",
    "repo": "https://github.com/blueziii/dsh-mc-agent",
    "category": "游戏",
    "stars": 45,
    "version": "0.6.78",
    "pkg": "dsh-mc-agent",
    "desc": "抖音热门：让 DSH 真的加入 Minecraft 服务器游玩，有自己的游戏角色，能探索、挖矿、合成、打怪和建造。",
    "spec": "https://github.com/blueziii/dsh-mc-agent/archive/af7ea21d203e3d975b3e7a99152a35561e813e1a.tar.gz"
  },
  {
    "id": "dsh-process-tree",
    "name": "过程树 · 工具调用树形展示",
    "author": "Bosaiting",
    "repo": "https://github.com/Bosaiting/dsh-process-tree",
    "category": "界面",
    "stars": 21,
    "version": "0.11.2",
    "pkg": "dsh-process-tree",
    "desc": "B站作者自荐：给过程区的工具调用画树形连接线，嵌套调用分叉、完成长叶、出错变红，三种风格可选。",
    "spec": "https://github.com/Bosaiting/dsh-process-tree/archive/15e17b2698947ae0dee9e0cb664268b37caa034f.tar.gz"
  },
  {
    "id": "dsh-novel-craft",
    "name": "小说创作工作台",
    "author": "shiyan688",
    "repo": "https://github.com/shiyan688/dsh-novel-craft",
    "category": "创作",
    "stars": 18,
    "version": "0.3.2",
    "pkg": "dsh-novel-craft",
    "desc": "抽卡式作者选段蒸馏成作者偏好档案，带章节看板、每章写作包、批注微调、账目和情节体检。",
    "spec": "https://github.com/shiyan688/dsh-novel-craft/archive/efd97980b5fc75fb53e7fdcf3c76637e038e5fff.tar.gz"
  },
  {
    "id": "dsh-vscode-connect",
    "name": "VS Code 双端接续会话插件",
    "author": "mcdottok",
    "repo": "https://github.com/mcdottok/dsh-vscode-connect",
    "category": "连接",
    "stars": 15,
    "version": "0.1.19",
    "pkg": "dsh-vscode-connect",
    "desc": "B站作者自荐：配合 VS Code 扩展 DSH Coding Agent 使用，桌面端和 VS Code 双向实时同步同一个会话。",
    "spec": "https://github.com/mcdottok/dsh-vscode-connect/archive/8695ab547f5e8f0ec0f006dd8cbef62bc9f29208.tar.gz"
  },
  {
    "id": "dsh-gallery",
    "name": "产出台画廊 · 图片视频实时看",
    "author": "Hope2023Dcr",
    "repo": "https://github.com/Hope2023Dcr/dsh-gallery",
    "category": "设计",
    "stars": 3,
    "version": "1.7.6",
    "pkg": "dsh-gallery",
    "desc": "B站作者自荐：把产出目录变成右侧实时画廊，图片/文件/音视频一生成就出现，还能在图上圈选批注让助手接着改。",
    "spec": "https://github.com/Hope2023Dcr/dsh-gallery/archive/81a391e14fbcfcdc26ef01d89a0de255fd9559ce.tar.gz"
  }
];

  let items = BUILTIN.slice();
  let q = '';
  let busy = {};
  let state = { key: '', args: [], err: false };
  let source = 'builtin';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function isExcluded(it) {
    const text = [it.id, it.name, it.desc, it.category, it.kind].join(' ');
    if (it.exclude || it.kind === 'local-model' || it.localModel) return true;
    if (/本地模型|本地部署|local[ -]?model|gguf|llama\.cpp/i.test(text)) return true;
    if (/(qwen|千问|通义).{0,16}(本地|local|gguf|llama|离线)/i.test(text)) return true;
    return false;
  }
  function clean(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = {};
    for (const r of raw) {
      if (!r || typeof r !== 'object') continue;
      const id = String(r.id || '').trim();
      const name = String(r.name || '').trim();
      const spec = String(r.spec || '').trim();
      if (!id || !name || !spec || seen[id]) continue;
      if (isExcluded(r)) continue;
      if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(archive|releases)\/[A-Za-z0-9_./-]+$/.test(spec) && !/^https:\/\/registry\.npmjs\.org\/[A-Za-z0-9_.@/-]+\/-\/[A-Za-z0-9_.-]+\.tgz$/.test(spec)) continue;
      if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(r.repo || ''))) continue;
      seen[id] = 1;
      out.push({
        id, name,
        author: String(r.author || '').trim(),
        repo: String(r.repo || '').trim(),
        category: String(r.category || '').trim(),
        stars: Number(r.stars) || 0,
        version: String(r.version || '').trim(),
        pkg: String(r.pkg || '').trim(),
        desc: String(r.desc || '').trim(),
        spec
      });
    }
    return out;
  }
  function fmtStars(n) {
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n || 0);
  }
  function readUsed() {
    try { return JSON.parse(localStorage.getItem(LS_USED) || '{}') || {}; } catch (e) { return {}; }
  }
  function markUsed(id, ok) {
    try { const u = readUsed(); u[id] = ok ? Date.now() : 0; localStorage.setItem(LS_USED, JSON.stringify(u)); } catch (e) {}
  }
  function loadCache() {
    try {
      const raw = localStorage.getItem(LS_LIST);
      if (!raw) return;
      const o = JSON.parse(raw);
      const list = clean(o && o.items);
      if (list.length) { items = list; source = 'cache'; }
    } catch (e) {}
  }
  function saveCache(o) {
    try { localStorage.setItem(LS_LIST, JSON.stringify(o)); } catch (e) {}
  }
  function dest() {
    const ab = window.AndroidBridge, nb = window.NativeBridge;
    if (ab && ab.installDshPlugin) return 'DSHA';
    if (nb && nb.dshInstallPlugin) return 'DSH';
    return '';
  }
  function setState(key, args, err) {
    state = { key: key || '', args: args || [], err: !!err };
    paintState();
  }
  function paintState() {
    const el = document.getElementById('mktState');
    if (!el) return;
    let txt = state.key ? T(state.key, ...state.args) : '';
    if (!state.key) {
      if (source === 'remote') txt = T('已从 GitHub 更新 · {0} 个插件', items.length);
      else if (source === 'cache') txt = T('已读取本机缓存 · {0} 个插件', items.length);
      else txt = T('内置清单 · {0} 个插件', items.length);
    }
    txt += ' · ' + T('插件来源：GitHub；安装由 DSH/DSHA 完成');
    el.textContent = txt;
    el.classList.toggle('mkt-err', state.err);
  }
  function btnInstallText() {
    const d = dest();
    return d ? T('安装到 {0}', d) : T('复制安装地址');
  }
  function render() {
    const box = document.getElementById('mktList');
    if (!box) return;
    const kw = q.trim().toLowerCase();
    const list = items.filter(it => {
      if (!kw) return true;
      return [it.name, it.desc, it.author, it.repo, it.category, it.id, it.pkg].join(' ').toLowerCase().includes(kw);
    });
    const used = readUsed();
    box.innerHTML = list.map(it => {
      const isBusy = !!busy[it.id];
      const label = isBusy ? T('正在安装…') : (used[it.id] && dest() ? T('再装一次') : btnInstallText());
      return '<div class="mkt-card" data-id="' + esc(it.id) + '">' +
        '<div class="mkt-head"><div class="mkt-title"><b>' + esc(it.name) + '</b>' +
          (it.category ? '<span class="mkt-cat">' + esc(it.category) + '</span>' : '') +
        '</div><span class="mkt-stars">★ ' + esc(fmtStars(it.stars)) + '</span></div>' +
        '<div class="mkt-repo">GitHub · ' + esc(it.repo.replace('https://github.com/', '')) + '</div>' +
        '<div class="mkt-desc">' + esc(it.desc) + '</div>' +
        '<div class="mkt-foot"><span class="mkt-ver">v' + esc(it.version || '') + '</span>' +
          '<span class="mkt-sp"></span>' +
          '<button class="btn ghost mkt-copy" data-act="copy"' + (isBusy ? ' disabled' : '') + '>' + esc(T('复制地址')) + '</button>' +
          '<button class="btn mkt-install" data-act="install"' + (isBusy ? ' disabled' : '') + '>' + esc(label) + '</button>' +
        '</div></div>';
    }).join('');
    if (!list.length) box.innerHTML = '<div class="hint" style="padding:14px 0">' + esc(T('没有找到匹配的插件')) + '</div>';
    paintState();
  }
  async function refresh(quiet) {
    if (!quiet) setState('正在读取插件列表…', [], false);
    let got = false;
    for (const url of REMOTE_URLS) {
      try {
        const r = await window.Bridge.http({ url: url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), method: 'GET', timeout: 12000 });
        if (!r || r.status !== 200 || !r.text) continue;
        const o = JSON.parse(r.text);
        const list = clean(o.items || (o.payload && o.payload.items));
        if (!list.length) continue;
        items = list;
        source = 'remote';
        saveCache({ schema: 1, updated: o.updated || '', items: list });
        got = true;
        break;
      } catch (e) {}
    }
    if (!got && !quiet) setState('读取远端列表失败，先显示本机清单', [], true);
    else if (got && !quiet) setState('', [], false);
    render();
  }
  async function copy(text, doneKey) {
    let ok = false;
    try {
      const b = window.Bridge;
      if (b && b.copyText) { ok = await b.copyText(text); }
      if (!ok && navigator.clipboard) { await navigator.clipboard.writeText(text); ok = true; }
    } catch (e) {}
    setState(ok ? (doneKey || '已复制安装地址') : '复制失败，请长按链接手动复制', ok ? [] : [], !ok);
    return ok;
  }
  async function install(id) {
    const it = items.find(x => x.id === id);
    if (!it || busy[id]) return;
    busy[id] = 1;
    render();
    setState('正在交给 {0} 安装「{1}」…', [dest() || 'DSH/DSHA', it.name], false);
    let r;
    try {
      r = await window.Bridge.installDshPlugin(it.spec, it.pkg || it.id, it.version || '');
    } catch (e) {
      r = { ok: false, code: 'ERROR', msg: String(e && e.message || e) };
    }
    busy[id] = 0;
    if (r && r.ok) {
      markUsed(id, true);
      setState('已发送给 {0} 安装：{1}', [dest() || 'DSH/DSHA', it.name], false);
      render();
      return;
    }
    const code = r && r.code;
    if (code === 'NO_DSHA') setState('没检测到 DSHA，请先安装 DSHA 再点安装。', [], true);
    else if (code === 'NO_DSH') setState('没找到 dsh 命令：请确认电脑已安装 DSH 并已加入 PATH，再把 dsh 路径配好后重试。', [], true);
    else if (code === 'UNSUPPORTED') {
      busy[id] = 0;
      render();
      await copy(it.spec, '当前环境不能直接安装，已复制安装地址');
      return;
    } else if (code === 'TIMEOUT') setState('安装超时，请检查 DSH 是否在运行，或先完全退出 DSH 桌面版后再试。', [], true);
    else if (code === 'DSH_RUNNING') setState('DSH 桌面版正在运行，请先完全退出 DSH 桌面版，再回来点一次安装。', [], true);
    else setState('安装失败：{0}', [String((r && (r.msg || r.log)) || code || '未知错误').slice(-360)], true);
    render();
  }

  function init() {
    const box = document.getElementById('mktList');
    if (!box) return;
    loadCache();
    render();
    const search = document.getElementById('mktSearch');
    if (search) search.addEventListener('input', () => { q = search.value; render(); });
    const rf = document.getElementById('mktRefresh');
    if (rf) rf.onclick = () => refresh(false);
    box.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('button[data-act]');
      if (!btn) return;
      const card = btn.closest('.mkt-card');
      if (!card) return;
      const id = card.dataset.id;
      const it = items.find(x => x.id === id);
      if (!it) return;
      if (btn.dataset.act === 'copy') copy(it.spec);
      else if (btn.dataset.act === 'install') install(id);
    });
    window.addEventListener('langchange', render);
    refresh(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);
})();
