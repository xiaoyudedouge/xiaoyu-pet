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
  // Ed25519 公钥（spki der, base64），与公益广告清单同一把发布机密钥；私钥只在发布机。
  const PUBLIC_KEY_B64 = 'MCowBQYDK2VwAyEAVjnImahu1++ifIYYE+c3AzhusCTGZgSWE3gNZ/d7Zfg=';
  const MAX_REMOTE_BYTES = 512 * 1024;
  const BUILTIN = [
  {
    "id": "dsh-xiaoyu-plugin",
    "name": "小鱼陪你打游戏 · DSH 插件",
    "author": "xiaoyudedouge",
    "repo": "https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin",
    "category": "连接",
    "stars": 0,
    "version": "2.3.35",
    "pkg": "dsh-xiaoyu-plugin",
    "desc": "把「小鱼陪你打游戏」桌宠接上 DSH / DeepSeek / Ollama：固定端口、自动发现、OpenAI 兼容，也能单独 node index.js 运行。",
    "spec": "https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin/archive/e703ace935a3360e378368ae75c197c26f8f9585.tar.gz",
    "i18n": {
      "hk": {
        "name": "小魚陪你打遊戲 · DSH 插件",
        "desc": "把「小魚陪你打遊戲」桌寵接上 DSH / DeepSeek / Ollama：固定端口、自動發現、OpenAI 兼容，也能單獨 node index.js 運行。",
        "category": "連接"
      },
      "tw": {
        "name": "小魚陪你打遊戲 · DSH 外掛",
        "desc": "把「小魚陪你打遊戲」桌寵接上 DSH / DeepSeek / Ollama：固定埠、自動發現、OpenAI 相容，也能單獨 node index.js 執行。",
        "category": "連線"
      },
      "en": {
        "name": "Xiaoyu Game Companion · DSH Plugin",
        "desc": "Connect the Xiaoyu desktop pet to DSH / DeepSeek / Ollama: fixed port, auto-discovery, OpenAI-compatible, and can also run standalone with node index.js.",
        "category": "Connection"
      },
      "ja": {
        "name": "小鱼と一緒にゲーム · DSH プラグイン",
        "desc": "デスクトップペット「小鱼と一緒にゲーム」を DSH / DeepSeek / Ollama に接続：固定ポート、自動検出、OpenAI 互換、node index.js で単独実行も可能。",
        "category": "接続"
      },
      "ko": {
        "name": "샤오위와 함께 게임 · DSH 플러그인",
        "desc": "샤오위 데스크톱 펫을 DSH / DeepSeek / Ollama에 연결: 고정 포트, 자동 검색, OpenAI 호환, node index.js로 단독 실행도 가능.",
        "category": "연결"
      }
    }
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
    "spec": "https://github.com/xiaoyudedouge/dsh-conv-bridge/archive/b82c972ac4dbf05141d8d25685e91d4827323b26.tar.gz",
    "i18n": {
      "hk": {
        "name": "對話互通 · 手機 DSHA ↔ 電腦 DSH",
        "desc": "安卓 DSHA 與 Windows DSH 的對話互通插件：局域網自動發現 + 配對碼，互看會話、跨設備續聊、把對話搬到另一台機器繼續。",
        "category": "連接"
      },
      "tw": {
        "name": "對話互通 · 手機 DSHA ↔ 電腦 DSH",
        "desc": "安卓 DSHA 與 Windows DSH 的對話互通外掛：區域網自動發現 + 配對碼，互看會話、跨裝置續聊、把對話搬到另一臺機器繼續。",
        "category": "連線"
      },
      "en": {
        "name": "Chat Bridge · Phone DSHA ↔ PC DSH",
        "desc": "Chat bridge between Android DSHA and Windows DSH: LAN auto-discovery + pairing code, view each other's sessions, continue chats across devices and move a conversation to another machine.",
        "category": "Connection"
      },
      "ja": {
        "name": "会話ブリッジ · スマホ DSHA ↔ PC DSH",
        "desc": "Android DSHA と Windows DSH の会話ブリッジ：LAN 自動検出＋ペアリングコード、セッション相互閲覧、端末をまたぐ会話継続、別マシンへの会話移行に対応。",
        "category": "接続"
      },
      "ko": {
        "name": "대화 브리지 · 폰 DSHA ↔ PC DSH",
        "desc": "Android DSHA와 Windows DSH 대화 브리지: LAN 자동 검색 + 페어링 코드, 세션 상호 열람, 기기 간 대화 이어가기, 다른 PC로 대화 이동 지원.",
        "category": "연결"
      }
    }
  },
  {
    "id": "nuwa-skill",
    "name": "Nuwa 女娲 · 把任何人蒸馏成思维 Skill",
    "author": "alchaincyf",
    "repo": "https://github.com/alchaincyf/nuwa-skill",
    "category": "技能",
    "stars": 41790,
    "version": "2.0.3",
    "pkg": "huashu-nuwa",
    "desc": "把一个人物或角色蒸馏成可运行的思维 Skill，让智能体按这个人的方式思考和工作。",
    "spec": "https://github.com/alchaincyf/nuwa-skill/archive/7f7e6e191ef09ed598e534886b7031158675d19b.tar.gz",
    "i18n": {
      "hk": {
        "name": "Nuwa 女媧 · 把任何人蒸餾成思維 Skill",
        "desc": "把一個人物或角色蒸餾成可運行的思維 Skill，讓智能體按這個人的方式思考和工作。",
        "category": "技能"
      },
      "tw": {
        "name": "Nuwa 女媧 · 把任何人蒸餾成思維 Skill",
        "desc": "把一個人物或角色蒸餾成可執行的思維 Skill，讓智慧體按這個人的方式思考和工作。",
        "category": "技能"
      },
      "en": {
        "name": "Nuwa · Distill Anyone into a Thinking Skill",
        "desc": "Distill a person or character into a runnable thinking Skill so the agent thinks and works the way they do.",
        "category": "Skills"
      },
      "ja": {
        "name": "女媧 · 誰でも思考スキルに蒸留",
        "desc": "人物やキャラクターを実行可能な思考 Skill に蒸留し、その人と同じ考え方・働き方をするエージェントにする。",
        "category": "スキル"
      },
      "ko": {
        "name": "뉴와 · 누구든 사고 스킬로 증류",
        "desc": "인물이나 캐릭터를 실행 가능한 사고 Skill로 증류해, 그 사람처럼 생각하고 일하는 에이전트로 만듭니다.",
        "category": "스킬"
      }
    }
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
    "spec": "https://github.com/alchaincyf/huashu-design/archive/186aea4961e30b8104580717fddaa034828336b8.tar.gz",
    "i18n": {
      "hk": {
        "name": "花叔 Design · 高保真原型與幻燈片",
        "desc": "用 HTML 做高保真原型、幻燈片、動畫和可視化，支持導出 PDF 與可編輯 PPTX。",
        "category": "設計"
      },
      "tw": {
        "name": "花叔 Design · 高保真原型與幻燈片",
        "desc": "用 HTML 做高保真原型、幻燈片、動畫和視覺化，支援匯出 PDF 與可編輯 PPTX。",
        "category": "設計"
      },
      "en": {
        "name": "Huashu Design · Hi-Fi Prototypes & Slides",
        "desc": "Build hi-fi prototypes, slides, animations and visualizations with HTML; export PDF and editable PPTX.",
        "category": "Design"
      },
      "ja": {
        "name": "花叔 Design · ハイファイ試作とスライド",
        "desc": "HTML でハイファイ試作、スライド、アニメーション、可視化を作成。PDF と編集可能な PPTX に書き出せます。",
        "category": "デザイン"
      },
      "ko": {
        "name": "화수 Design · 고충실도 프로토타입과 슬라이드",
        "desc": "HTML로 고충실도 프로토타입, 슬라이드, 애니메이션, 시각화를 만들고 PDF와 편집 가능한 PPTX로 내보냅니다.",
        "category": "디자인"
      }
    }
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
    "spec": "https://github.com/dsh-market/dsh-market/archive/a5195371c6e05f606091b7a3d5a0323ca5bdea2f.tar.gz",
    "i18n": {
      "hk": {
        "name": "DSH 可視化插件市場",
        "desc": "在 DSH 界面裏逛、搜、一鍵安裝社區插件。",
        "category": "插件市場"
      },
      "tw": {
        "name": "DSH 視覺化外掛市場",
        "desc": "在 DSH 介面裡逛、搜、一鍵安裝社群外掛。",
        "category": "外掛市場"
      },
      "en": {
        "name": "DSH Visual Plugin Market",
        "desc": "Browse, search and one-click install community plugins right inside the DSH UI.",
        "category": "Plugin Market"
      },
      "ja": {
        "name": "DSH ビジュアルプラグイン市場",
        "desc": "DSH の画面内でコミュニティプラグインを閲覧・検索・ワンクリックインストール。",
        "category": "プラグイン市場"
      },
      "ko": {
        "name": "DSH 비주얼 플러그인 마켓",
        "desc": "DSH 화면 안에서 커뮤니티 플러그인을 둘러보고 검색하고 원클릭으로 설치합니다.",
        "category": "플러그인 마켓"
      }
    }
  },
  {
    "id": "treg",
    "name": "treg · 4000+ 智能体工具网关",
    "author": "superdesigndev",
    "repo": "https://github.com/superdesigndev/treg",
    "category": "工具",
    "stars": 11825,
    "version": "0.33.0",
    "pkg": "treg-dsh",
    "desc": "按用量付费的工具网关：把 4000 多个对智能体友好的工具接进 DSH，不用包月订阅。",
    "spec": "https://github.com/superdesigndev/treg/archive/8065c31a2d9f71d424caef481dad6a3bfb69c917.tar.gz",
    "i18n": {
      "hk": {
        "name": "treg · 4000+ 智能體工具網關",
        "desc": "按用量付費的工具網關：把 4000 多個對智能體友好的工具接進 DSH，不用包月訂閲。",
        "category": "工具"
      },
      "tw": {
        "name": "treg · 4000+ 智慧體工具閘道器",
        "desc": "按用量付費的工具閘道器：把 4000 多個對智慧體友好的工具接進 DSH，不用包月訂閱。",
        "category": "工具"
      },
      "en": {
        "name": "treg · 4000+ Agent Tool Gateway",
        "desc": "Pay-as-you-go tool gateway: connect 4,000+ agent-friendly tools to DSH without a monthly subscription.",
        "category": "Tools"
      },
      "ja": {
        "name": "treg · 4000+ エージェントツールゲートウェイ",
        "desc": "従量課金のツールゲートウェイ：4000 以上のエージェント向けツールを月額なしで DSH に接続。",
        "category": "ツール"
      },
      "ko": {
        "name": "treg · 4000+ 에이전트 도구 게이트웨이",
        "desc": "사용량 기반 도구 게이트웨이: 4000개 이상의 에이전트 친화 도구를 월 구독 없이 DSH에 연결.",
        "category": "도구"
      }
    }
  },
  {
    "id": "dsh-wallpaper-engine",
    "name": "壁纸引擎 · 透明玻璃界面",
    "author": "elysia395",
    "repo": "https://github.com/elysia395/dsh-wallpaper-engine",
    "category": "界面",
    "stars": 11843,
    "version": "1.5.6",
    "pkg": "dsh-plugin-wallpaper-engine",
    "desc": "把本机 Wallpaper Engine 壁纸放到 DSH 网页界面背后，带可调节模糊、边框和液体玻璃风格。",
    "spec": "https://github.com/elysia395/dsh-wallpaper-engine/archive/d271efd8a701ee6072b2625c4bdcf8042db15c86.tar.gz",
    "i18n": {
      "hk": {
        "name": "壁紙引擎 · 透明玻璃界面",
        "desc": "把本機 Wallpaper Engine 壁紙放到 DSH 網頁界面背後，帶可調節模糊、邊框和液體玻璃風格。",
        "category": "界面"
      },
      "tw": {
        "name": "桌布引擎 · 透明玻璃介面",
        "desc": "把本機 Wallpaper Engine 桌布放到 DSH 網頁介面背後，帶可調節模糊、邊框和液體玻璃風格。",
        "category": "介面"
      },
      "en": {
        "name": "Wallpaper Engine · Glass UI",
        "desc": "Put local Wallpaper Engine wallpapers behind the DSH web UI with adjustable blur, frame and liquid-glass style.",
        "category": "Interface"
      },
      "ja": {
        "name": "壁紙エンジン · 透明ガラス UI",
        "desc": "ローカルの Wallpaper Engine 壁紙を DSH Web UI の背景に配置。ぼかし、枠、リキッドグラス風を調整可能。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "월페이퍼 엔진 · 글래스 UI",
        "desc": "로컬 Wallpaper Engine 배경을 DSH 웹 UI 뒤에 배치하고 흐림, 테두리, 리퀴드 글래스 스타일을 조절합니다.",
        "category": "인터페이스"
      }
    }
  },
  {
    "id": "dsh-tui",
    "name": "DSH TUI 终端界面",
    "author": "ccch1mneyyy",
    "repo": "https://github.com/ccch1mneyyy/dsh-TUI",
    "category": "界面",
    "stars": 10049,
    "version": "0.22.2",
    "pkg": "@deepseek-harness-tui/dsh-tui",
    "desc": "DeepSeek Harness 的交互式终端界面：在命令行里管理会话、工具和智能体。",
    "spec": "https://github.com/ccch1mneyyy/dsh-TUI/archive/3b0091dc75c8973e38ad0bee1ad06567dbd5de8b.tar.gz",
    "i18n": {
      "hk": {
        "name": "DSH TUI 終端界面",
        "desc": "DeepSeek Harness 的交互式終端界面：在命令行裏管理會話、工具和智能體。",
        "category": "界面"
      },
      "tw": {
        "name": "DSH TUI 終端介面",
        "desc": "DeepSeek Harness 的互動式終端介面：在命令列裡管理會話、工具和智慧體。",
        "category": "介面"
      },
      "en": {
        "name": "DSH TUI Terminal Interface",
        "desc": "Interactive terminal UI for DeepSeek Harness: manage sessions, tools and agents from the command line.",
        "category": "Interface"
      },
      "ja": {
        "name": "DSH TUI ターミナル画面",
        "desc": "DeepSeek Harness の対話型ターミナル UI：コマンドラインからセッション、ツール、エージェントを管理。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "DSH TUI 터미널 인터페이스",
        "desc": "DeepSeek Harness용 대화형 터미널 UI: 명령줄에서 세션, 도구, 에이전트를 관리합니다.",
        "category": "인터페이스"
      }
    }
  },
  {
    "id": "billion-context",
    "name": "billion-context 长上下文压缩",
    "author": "ranxianglei",
    "repo": "https://github.com/ranxianglei/billion-context",
    "category": "记忆",
    "stars": 9903,
    "version": "0.1.219",
    "pkg": "billion-context",
    "desc": "抖音必装榜：长会话上下文压缩插件，小上下文窗口也能跑长任务，5 倍省 Token，较早记录自动整理成可引用摘要。",
    "spec": "https://github.com/ranxianglei/billion-context/archive/ed56bd9e3e052a4ea0a89095925b5e8e7ebac5f9.tar.gz",
    "i18n": {
      "hk": {
        "name": "billion-context 長上下文壓縮",
        "desc": "抖音必裝榜：長會話上下文壓縮插件，小上下文窗口也能跑長任務，5 倍省 Token，較早記錄自動整理成可引用摘要。",
        "category": "記憶"
      },
      "tw": {
        "name": "billion-context 長上下文壓縮",
        "desc": "抖音必裝榜：長會話上下文壓縮外掛，小上下文視窗也能跑長任務，5 倍省 Token，較早記錄自動整理成可引用摘要。",
        "category": "記憶"
      },
      "en": {
        "name": "billion-context Long Context Compression",
        "desc": "Douyin must-install pick: long-session context compression, run long tasks in a small window, 5x fewer tokens, older records auto-summarized into citable notes.",
        "category": "Memory"
      },
      "ja": {
        "name": "billion-context 長文コンテキスト圧縮",
        "desc": "抖音の必入りプラグイン：長い会話のコンテキストを圧縮し、小さなウィンドウでも長時間タスクを実行。Token を 5 倍節約し、古い記録は引用可能な要約に自動整理。",
        "category": "メモリ"
      },
      "ko": {
        "name": "billion-context 장문 컨텍스트 압축",
        "desc": "더우인 필수 설치: 장기 세션 컨텍스트를 압축해 작은 창에서도 긴 작업 실행, 토큰 5배 절약, 오래된 기록은 인용 가능한 요약으로 자동 정리.",
        "category": "메모리"
      }
    }
  },
  {
    "id": "dsh-whale-widget",
    "name": "余额小鲸鱼挂件",
    "author": "MeteorNOX",
    "repo": "https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget",
    "category": "界面",
    "stars": 7844,
    "version": "0.5.2",
    "pkg": "dsh-whale-widget",
    "desc": "住在 DSH 界面右下角的小鲸鱼娘，帮你盯 DeepSeek 账户余额，对话结束、提问、授权时都能提醒。",
    "spec": "https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget/archive/af3e409454577521f29092495315ee2bbfc85e66.tar.gz",
    "i18n": {
      "hk": {
        "name": "餘額小鯨魚掛件",
        "desc": "住在 DSH 界面右下角的小鯨魚娘，幫你盯 DeepSeek 賬户餘額，對話結束、提問、授權時都能提醒。",
        "category": "界面"
      },
      "tw": {
        "name": "餘額小鯨魚掛件",
        "desc": "住在 DSH 介面右下角的小鯨魚娘，幫你盯 DeepSeek 賬戶餘額，對話結束、提問、授權時都能提醒。",
        "category": "介面"
      },
      "en": {
        "name": "Balance Whale Widget",
        "desc": "A little whale girl in the bottom-right corner of DSH who watches your DeepSeek account balance and reminds you at chat end, on questions and on authorization.",
        "category": "Interface"
      },
      "ja": {
        "name": "残高クジラちゃんウィジェット",
        "desc": "DSH 画面右下に住むクジラ娘。DeepSeek アカウント残高を見守り、会話終了・質問・認証時に通知します。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "잔액 고래 위젯",
        "desc": "DSH 오른쪽 아래에 사는 작은 고래 소녀가 DeepSeek 계정 잔액을 지켜보고 대화 종료, 질문, 인증 시 알려줍니다.",
        "category": "인터페이스"
      }
    }
  },
  {
    "id": "dsh-pet",
    "name": "dsh-pet 桌宠 · 桌面透明动画宠物",
    "author": "PC2005-cloud",
    "repo": "https://github.com/PC2005-cloud/dsh-pet",
    "category": "桌宠",
    "stars": 7567,
    "version": "0.4.17",
    "pkg": "dsh-pet",
    "desc": "抖音/B站热门：一行命令装好即用的透明动画小桌宠，支持多开、大小位置可调，还能用 AI 视频自造专属宠物。",
    "spec": "https://registry.npmjs.org/dsh-pet/-/dsh-pet-0.4.17.tgz",
    "pkgPath": "dsh-pet/package.json",
    "npm": true,
    "i18n": {
      "hk": {
        "name": "dsh-pet 桌寵 · 桌面透明動畫寵物",
        "desc": "抖音/B站熱門：一行命令裝好即用的透明動畫小桌寵，支持多開、大小位置可調，還能用 AI 視頻自造專屬寵物。",
        "category": "桌寵"
      },
      "tw": {
        "name": "dsh-pet 桌寵 · 桌面透明動畫寵物",
        "desc": "抖音/B站熱門：一行命令裝好即用的透明動畫小桌寵，支援多開、大小位置可調，還能用 AI 影片自造專屬寵物。",
        "category": "桌寵"
      },
      "en": {
        "name": "dsh-pet Desktop Pet · Transparent Animated Pet",
        "desc": "Popular on Douyin/Bilibili: one-command transparent animated desktop pet, supports multiple pets, adjustable size and position, and DIY pets from AI video.",
        "category": "Desktop Pet"
      },
      "ja": {
        "name": "dsh-pet デスクトップペット · 透明アニメペット",
        "desc": "抖音/B站で人気：コマンド 1 つで入る透明アニメのデスクトップペット。複数匹、サイズ・位置調整、AI 動画からオリジナルペット作成にも対応。",
        "category": "デスクトップペット"
      },
      "ko": {
        "name": "dsh-pet 데스크톱 펫 · 투명 애니메이션 펫",
        "desc": "더우인/Bilibili 인기: 명령 한 줄로 설치되는 투명 애니메이션 데스크톱 펫. 다중 펫, 크기·위치 조절, AI 영상으로 전용 펫 제작 지원.",
        "category": "데스크톱 펫"
      }
    }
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
    "spec": "https://github.com/QingYunA/answer-me-with-html/archive/0cb929d89232ab64a70c96620410f026a43b087a.tar.gz",
    "i18n": {
      "hk": {
        "name": "用一頁 HTML 回答難題",
        "desc": "遇到難題讓模型寫成一頁 HTML：短 Markdown 草稿加內置 CLI 處理模板、SVG 自動排版和受控寫作檢查。",
        "category": "效率"
      },
      "tw": {
        "name": "用一頁 HTML 回答難題",
        "desc": "遇到難題讓模型寫成一頁 HTML：短 Markdown 草稿加內建 CLI 處理模板、SVG 自動排版和受控寫作檢查。",
        "category": "效率"
      },
      "en": {
        "name": "Answer Hard Questions with One HTML Page",
        "desc": "For hard questions, the model writes a one-page HTML: a short Markdown draft plus built-in CLI for templates, automatic SVG layout and controlled writing checks.",
        "category": "Productivity"
      },
      "ja": {
        "name": "1 ページの HTML で難問に回答",
        "desc": "難しい質問にはモデルが 1 ページの HTML を作成：短い Markdown 草案に、テンプレート処理 CLI、SVG 自動レイアウト、制御された執筆チェックを内蔵。",
        "category": "効率"
      },
      "ko": {
        "name": "한 페이지 HTML로 어려운 질문 답하기",
        "desc": "어려운 질문에는 모델이 한 페이지 HTML을 작성: 짧은 Markdown 초안에 템플릿 처리 CLI, SVG 자동 레이아웃, 통제된 작성 검사를 내장.",
        "category": "생산성"
      }
    }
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
    "spec": "https://github.com/T-Auto/dsh-ops/archive/bcbe9f2e1744361cce7ae621d54fade180dd6627.tar.gz",
    "i18n": {
      "hk": {
        "name": "dsh-ops 原生文件與工具",
        "desc": "給 DSH 補上原生文件和 PTC 工具，支持 Windows x64、Linux x64 和 macOS；Windows 還帶可選 PowerShell 集成。",
        "category": "工具"
      },
      "tw": {
        "name": "dsh-ops 原生檔案與工具",
        "desc": "給 DSH 補上原生檔案和 PTC 工具，支援 Windows x64、Linux x64 和 macOS；Windows 還帶可選 PowerShell 整合。",
        "category": "工具"
      },
      "en": {
        "name": "dsh-ops Native File & PTC Tools",
        "desc": "Adds native file and PTC tools to DSH, supports Windows x64, Linux x64 and macOS; optional PowerShell integration on Windows.",
        "category": "Tools"
      },
      "ja": {
        "name": "dsh-ops ネイティブファイルとツール",
        "desc": "DSH にネイティブファイルと PTC ツールを追加。Windows x64、Linux x64、macOS に対応し、Windows では PowerShell 連携も任意で利用可能。",
        "category": "ツール"
      },
      "ko": {
        "name": "dsh-ops 네이티브 파일 및 PTC 도구",
        "desc": "DSH에 네이티브 파일과 PTC 도구를 추가. Windows x64, Linux x64, macOS 지원, Windows에서는 PowerShell 통합 선택 가능.",
        "category": "도구"
      }
    }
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
    "spec": "https://github.com/bowenliang123/dsh-context/archive/af44b2e057c33d01b365f73f08bf7be78cdfab22.tar.gz",
    "i18n": {
      "hk": {
        "name": "dsh-context 上下文管理",
        "desc": "看清上下文是怎麼拼出來的、怎麼變化，帶上下文儀表盤和上下文命令。",
        "category": "上下文"
      },
      "tw": {
        "name": "dsh-context 上下文管理",
        "desc": "看清上下文是怎麼拼出來的、怎麼變化，帶上下文儀表盤和上下文命令。",
        "category": "上下文"
      },
      "en": {
        "name": "dsh-context Context Management",
        "desc": "See how context is assembled and changes, with a context dashboard and context commands.",
        "category": "Context"
      },
      "ja": {
        "name": "dsh-context コンテキスト管理",
        "desc": "コンテキストの構成と変化を可視化。コンテキストダッシュボードとコマンドを搭載。",
        "category": "コンテキスト"
      },
      "ko": {
        "name": "dsh-context 컨텍스트 관리",
        "desc": "컨텍스트가 어떻게 구성되고 변하는지 확인하고 컨텍스트 대시보드와 명령을 제공합니다.",
        "category": "컨텍스트"
      }
    }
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
    "spec": "https://github.com/omdsh-dev/DSH-better-sidebar/archive/ede7f7dc2fe9ea822af932f53b7f925e0de3c03d.tar.gz",
    "i18n": {
      "hk": {
        "name": "Better Sidebar 側邊欄工作台",
        "desc": "更順手的側邊欄和底部工作台，支持設置裏深度自定義，也能一鍵退回官方標籤。",
        "category": "界面"
      },
      "tw": {
        "name": "Better Sidebar 側邊欄工作臺",
        "desc": "更順手的側邊欄和底部工作臺，支援設定裡深度自定義，也能一鍵退回官方標籤。",
        "category": "介面"
      },
      "en": {
        "name": "Better Sidebar Workbench",
        "desc": "A smoother sidebar and bottom workbench with deep customization in settings and one-click return to the official tabs.",
        "category": "Interface"
      },
      "ja": {
        "name": "Better Sidebar サイドバーワークベンチ",
        "desc": "使いやすいサイドバーと下部ワークベンチ。設定で細かくカスタマイズでき、公式タブへワンクリックで戻せます。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "Better Sidebar 사이드바 워크벤치",
        "desc": "더 편한 사이드바와 하단 워크벤치. 설정에서 세밀하게 커스터마이즈하고 공식 탭으로 원클릭 복귀 가능.",
        "category": "인터페이스"
      }
    }
  },
  {
    "id": "ds-harness-remote",
    "name": "DSH 远程访问 · P2P 端到端加密",
    "author": "liguobao",
    "repo": "https://github.com/liguobao/ds-harness-remote",
    "category": "远程",
    "stars": 5492,
    "version": "0.7.0",
    "pkg": "ds-harness-remote",
    "desc": "通过 P2P 端到端加密远程访问 DeepSeek Harness 等工作区，支持网页和手机客户端。",
    "spec": "https://github.com/liguobao/ds-harness-remote/archive/12b9e047f0ffc4971f3025367ad46cc4bfa620ee.tar.gz",
    "i18n": {
      "hk": {
        "name": "DSH 遠程訪問 · P2P 端到端加密",
        "desc": "通過 P2P 端到端加密遠程訪問 DeepSeek Harness 等工作區，支持網頁和手機客户端。",
        "category": "遠程"
      },
      "tw": {
        "name": "DSH 遠端訪問 · P2P 端到端加密",
        "desc": "透過 P2P 端到端加密遠端訪問 DeepSeek Harness 等工作區，支援網頁和手機客戶端。",
        "category": "遠端"
      },
      "en": {
        "name": "DSH Remote Access · P2P E2E Encrypted",
        "desc": "Access DeepSeek Harness and other workspaces remotely over P2P end-to-end encryption, with web and mobile clients.",
        "category": "Remote"
      },
      "ja": {
        "name": "DSH リモートアクセス · P2P エンドツーエンド暗号化",
        "desc": "P2P のエンドツーエンド暗号化で DeepSeek Harness などのワークスペースにリモート接続。Web とスマホクライアントに対応。",
        "category": "リモート"
      },
      "ko": {
        "name": "DSH 원격 접속 · P2P 종단간 암호화",
        "desc": "P2P 종단간 암호화로 DeepSeek Harness 등 워크스페이스에 원격 접속. 웹과 모바일 클라이언트를 지원합니다.",
        "category": "원격"
      }
    }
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
    "spec": "https://github.com/liustack/modlens/archive/3141ba7d34f32830dfabdac036bf28368192f814.tar.gz",
    "i18n": {
      "hk": {
        "name": "modlens · 給純文本模型裝上眼睛",
        "desc": "給只能讀文字的模型加視覺能力，通過免費的 Antigravity CLI 理解圖片。",
        "category": "視覺"
      },
      "tw": {
        "name": "modlens · 給純文字模型裝上眼睛",
        "desc": "給只能讀文字的模型加視覺能力，透過免費的 Antigravity CLI 理解圖片。",
        "category": "視覺"
      },
      "en": {
        "name": "modlens · Eyes for Text-Only Models",
        "desc": "Adds vision to text-only models, understanding images through the free Antigravity CLI.",
        "category": "Vision"
      },
      "ja": {
        "name": "modlens · テキスト専用モデルに目を",
        "desc": "文字専用モデルに視覚を追加。無料の Antigravity CLI を使って画像を理解します。",
        "category": "ビジョン"
      },
      "ko": {
        "name": "modlens · 텍스트 전용 모델에 눈 달기",
        "desc": "텍스트 전용 모델에 시각을 추가. 무료 Antigravity CLI로 이미지를 이해합니다.",
        "category": "비전"
      }
    }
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
    "spec": "https://github.com/helloHub1212/dsh-windows-mcp/archive/ddb155e9cfd86687b192cc25a0386ac4725aedc0.tar.gz",
    "i18n": {
      "hk": {
        "name": "Windows MCP 桌面自動化",
        "desc": "在 Windows 上自動操作桌面：截圖、UI 自動化、模擬輸入、剪貼板等（僅 Windows）。",
        "category": "自動化"
      },
      "tw": {
        "name": "Windows MCP 桌面自動化",
        "desc": "在 Windows 上自動操作桌面：截圖、UI 自動化、模擬輸入、剪貼簿等（僅 Windows）。",
        "category": "自動化"
      },
      "en": {
        "name": "Windows MCP Desktop Automation",
        "desc": "Automate the Windows desktop: screenshots, UI automation, simulated input, clipboard and more (Windows only).",
        "category": "Automation"
      },
      "ja": {
        "name": "Windows MCP デスクトップ自動化",
        "desc": "Windows デスクトップを自動操作：スクリーンショット、UI 自動化、入力シミュレーション、クリップボードなど（Windows 専用）。",
        "category": "自動化"
      },
      "ko": {
        "name": "Windows MCP 데스크톱 자동화",
        "desc": "Windows 데스크톱 자동화: 스크린샷, UI 자동화, 입력 시뮬레이션, 클립보드 등(Windows 전용).",
        "category": "자동화"
      }
    }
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
    "spec": "https://github.com/uumit-ai/dsh-uumit-remote/archive/dded23ed5eb7784f2cb5b439a2f3319d85110a90.tar.gz",
    "i18n": {
      "hk": {
        "name": "uumit 遠程控制 · 微信掃碼連接",
        "desc": "用手機、平板或其他電腦遠程控制電腦上的 DSH，微信掃碼連接後可在手機瀏覽器繼續對話。",
        "category": "遠程"
      },
      "tw": {
        "name": "uumit 遠端控制 · 微信掃碼連線",
        "desc": "用手機、平板或其他電腦遠端控制電腦上的 DSH，微信掃碼連線後可在手機瀏覽器繼續對話。",
        "category": "遠端"
      },
      "en": {
        "name": "uumit Remote · WeChat QR Connect",
        "desc": "Control DSH on your computer from a phone, tablet or another PC; scan with WeChat to continue chatting in the mobile browser.",
        "category": "Remote"
      },
      "ja": {
        "name": "uumit リモート · WeChat QR 接続",
        "desc": "スマホ・タブレット・別 PC から DSH をリモート操作。WeChat の QR スキャン後、スマホブラウザで会話を継続できます。",
        "category": "リモート"
      },
      "ko": {
        "name": "uumit 원격 · 위챗 QR 연결",
        "desc": "휴대폰, 태블릿, 다른 PC에서 DSH를 원격 제어. 위챗 QR 스캔 후 모바일 브라우저에서 대화를 이어갑니다.",
        "category": "원격"
      }
    }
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
    "spec": "https://github.com/xmanrui/dsh-im/archive/5befae62cccbed06c4833cca6b1f28f3eeb7cd38.tar.gz",
    "i18n": {
      "hk": {
        "name": "多平台 IM 接入 · 微信 / QQ / 飛書 等",
        "desc": "把微信、飛書、企業微信、釘釘、QQ、Telegram、WhatsApp、Slack、Discord、Matrix 接入 DSH。",
        "category": "連接"
      },
      "tw": {
        "name": "多平臺 IM 接入 · 微信 / QQ / 飛書 等",
        "desc": "把微信、飛書、企業微信、釘釘、QQ、Telegram、WhatsApp、Slack、Discord、Matrix 接入 DSH。",
        "category": "連線"
      },
      "en": {
        "name": "Multi-Platform IM · WeChat / QQ / Feishu & More",
        "desc": "Connect WeChat, Feishu, WeCom, DingTalk, QQ, Telegram, WhatsApp, Slack, Discord and Matrix to DSH.",
        "category": "Connection"
      },
      "ja": {
        "name": "マルチ IM 接続 · WeChat / QQ / Feishu など",
        "desc": "WeChat、Feishu、企業 WeChat、DingTalk、QQ、Telegram、WhatsApp、Slack、Discord、Matrix を DSH に接続。",
        "category": "接続"
      },
      "ko": {
        "name": "멀티 IM 연동 · 위챗 / QQ / 페이수 등",
        "desc": "위챗, 페이수, 위코우, 딩톡, QQ, Telegram, WhatsApp, Slack, Discord, Matrix를 DSH에 연결.",
        "category": "연결"
      }
    }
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
    "spec": "https://github.com/NanmiCoder/dsh-agent-teams/archive/770f87b6063efdc03b418e78a296046fbc6eaa63.tar.gz",
    "i18n": {
      "hk": {
        "name": "AgentTeams 多智能體團隊",
        "desc": "用自然語言組建多智能體團隊：隊長、成員、帶依賴的任務和消息，網頁裏有樹狀監控面板。",
        "category": "多智能體"
      },
      "tw": {
        "name": "AgentTeams 多智慧體團隊",
        "desc": "用自然語言組建多智慧體團隊：隊長、成員、帶依賴的任務和訊息，網頁裡有樹狀監控面板。",
        "category": "多智慧體"
      },
      "en": {
        "name": "AgentTeams Multi-Agent Team",
        "desc": "Build multi-agent teams in natural language: captain, members, dependent tasks and messages, plus a tree monitor in the web UI.",
        "category": "Multi-Agent"
      },
      "ja": {
        "name": "AgentTeams マルチエージェントチーム",
        "desc": "自然言語でマルチエージェントチームを編成：隊長、メンバー、依存関係付きタスクとメッセージ、Web にツリー型モニター。",
        "category": "マルチエージェント"
      },
      "ko": {
        "name": "AgentTeams 멀티 에이전트 팀",
        "desc": "자연어로 멀티 에이전트 팀을 구성: 팀장, 멤버, 의존성 작업과 메시지, 웹 UI 트리 모니터 제공.",
        "category": "멀티 에이전트"
      }
    }
  },
  {
    "id": "dsh-free-search",
    "name": "dsh-free-search 免费联网搜索",
    "author": "DDDMUC",
    "repo": "https://github.com/DDDMUC/dsh-free-search",
    "category": "搜索",
    "stars": 3359,
    "version": "1.8.16",
    "pkg": "dsh-free-search",
    "desc": "给 DSH 加上免费网页搜索：内置 37 个搜索引擎（21 个免 Key + 16 个需 Key）和 15 个可选扩展引擎。",
    "spec": "https://github.com/DDDMUC/dsh-free-search/archive/10d261853ae3e6aca9ba5e4d441ec8a6bc5fe92c.tar.gz",
    "i18n": {
      "hk": {
        "name": "dsh-free-search 免費聯網搜索",
        "desc": "給 DSH 加上免費網頁搜索：內置 37 個搜索引擎（21 個免 Key + 16 個需 Key）和 15 個可選擴展引擎。",
        "category": "搜索"
      },
      "tw": {
        "name": "dsh-free-search 免費聯網搜尋",
        "desc": "給 DSH 加上免費網頁搜尋：內建 37 個搜尋引擎（21 個免 Key + 16 個需 Key）和 15 個可選擴充套件引擎。",
        "category": "搜尋"
      },
      "en": {
        "name": "dsh-free-search Free Web Search",
        "desc": "Free web search for DSH: 37 built-in engines (21 keyless + 16 keyed) and 15 optional extension engines.",
        "category": "Search"
      },
      "ja": {
        "name": "dsh-free-search 無料 Web 検索",
        "desc": "DSH に無料 Web 検索を追加：内蔵 37 エンジン（キー不要 21＋キー必要 16）と任意の拡張エンジン 15。",
        "category": "検索"
      },
      "ko": {
        "name": "dsh-free-search 무료 웹 검색",
        "desc": "DSH에 무료 웹 검색 추가: 내장 37개 엔진(키 불필요 21 + 키 필요 16)과 선택 확장 엔진 15개.",
        "category": "검색"
      }
    }
  },
  {
    "id": "dsh-connect-workbuddy",
    "name": "WorkBuddy 模型接入",
    "author": "dingminhua",
    "repo": "https://github.com/dingminhua/dsh-connect-workbuddy",
    "category": "接入",
    "stars": 3194,
    "version": "5.43.15",
    "pkg": "dsh-connect-workbuddy",
    "desc": "把本机登录的 WorkBuddy 模型（国内版与国际版）接入 DSH，支持多账号、自动换号和积分显示。",
    "spec": "https://github.com/dingminhua/dsh-connect-workbuddy/archive/8c6d8441c09d3c0c664eed0bbeba7448acfa9299.tar.gz",
    "i18n": {
      "hk": {
        "name": "WorkBuddy 模型接入",
        "desc": "把本機登錄的 WorkBuddy 模型（國內版與國際版）接入 DSH，支持多賬號、自動換號和積分顯示。",
        "category": "接入"
      },
      "tw": {
        "name": "WorkBuddy 模型接入",
        "desc": "把本機登入的 WorkBuddy 模型（國內版與國際版）接入 DSH，支援多賬號、自動換號和積分顯示。",
        "category": "接入"
      },
      "en": {
        "name": "WorkBuddy Model Provider",
        "desc": "Connect locally signed-in WorkBuddy models (China and international editions) to DSH with multi-account, auto-switch and credit display.",
        "category": "Provider"
      },
      "ja": {
        "name": "WorkBuddy モデル接続",
        "desc": "ローカルでログイン済みの WorkBuddy モデル（中国版・国際版）を DSH に接続。複数アカウント、自動切替、クレジット表示に対応。",
        "category": "連携"
      },
      "ko": {
        "name": "WorkBuddy 모델 연동",
        "desc": "로컬에 로그인된 WorkBuddy 모델(중국판·국제판)을 DSH에 연결. 다중 계정, 자동 전환, 크레딧 표시 지원.",
        "category": "연동"
      }
    }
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
    "spec": "https://github.com/Jesseovo/last30days-skill-cn/archive/b25467906a772e61d699690b3ceaf1c15f3dd1a4.tar.gz",
    "i18n": {
      "hk": {
        "name": "近 30 天中文互聯網研究",
        "desc": "檢索微博、小紅書、B站、知乎、抖音、公眾號等近 30 天討論，按互動與時效排序並生成帶來源的報告。",
        "category": "搜索"
      },
      "tw": {
        "name": "近 30 天中文網際網路研究",
        "desc": "檢索微博、小紅書、B站、知乎、抖音、公眾號等近 30 天討論，按互動與時效排序並生成帶來源的報告。",
        "category": "搜尋"
      },
      "en": {
        "name": "Last 30 Days Chinese Internet Research",
        "desc": "Search recent 30-day discussion on Weibo, Xiaohongshu, Bilibili, Zhihu, Douyin and WeChat Official Accounts, rank by engagement and recency, and generate a sourced report.",
        "category": "Search"
      },
      "ja": {
        "name": "直近 30 日の中国インターネット調査",
        "desc": "Weibo、小紅書、B站、知乎、抖音、公衆号などの直近 30 日の議論を検索し、反応と新しさで並べて出典付きレポートを生成。",
        "category": "検索"
      },
      "ko": {
        "name": "최근 30일 중국 인터넷 조사",
        "desc": "웨이보, 샤오홍수, Bilibili, 지후, 더우인, 위챗 공식계정의 최근 30일 논의를 검색하고 반응·최신성으로 정렬해 출처 포함 보고서를 생성.",
        "category": "검색"
      }
    }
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
    "spec": "https://github.com/kenryu42/cc-safety-net/archive/472019138e52cfff433119b8004e0c63551f62b3.tar.gz",
    "i18n": {
      "hk": {
        "name": "cc-safety-net 危險命令攔截",
        "desc": "給編碼智能體加安全鈎子：攔截破壞性命令和敏感文件訪問。",
        "category": "安全"
      },
      "tw": {
        "name": "cc-safety-net 危險命令攔截",
        "desc": "給編碼智慧體加安全鉤子：攔截破壞性命令和敏感檔案訪問。",
        "category": "安全"
      },
      "en": {
        "name": "cc-safety-net Dangerous Command Guard",
        "desc": "Adds a safety hook to coding agents: blocks destructive commands and access to sensitive files.",
        "category": "Security"
      },
      "ja": {
        "name": "cc-safety-net 危険コマンド遮断",
        "desc": "コーディングエージェントに安全フックを追加：破壊的なコマンドと機密ファイルへのアクセスを遮断。",
        "category": "セキュリティ"
      },
      "ko": {
        "name": "cc-safety-net 위험 명령 차단",
        "desc": "코딩 에이전트에 안전 훅을 추가: 파괴적인 명령과 민감한 파일 접근을 차단합니다.",
        "category": "보안"
      }
    }
  },
  {
    "id": "dsh-image-gen",
    "name": "dsh-image-gen AI 图像生成",
    "author": "shanliuling",
    "repo": "https://github.com/shanliuling/dsh-image-gen",
    "category": "视觉",
    "stars": 2267,
    "version": "0.16.1",
    "pkg": "dsh-image-gen",
    "desc": "在 DSH 里生成图片：支持 Gemini、OpenAI、Seedream、DashScope 和本地 ComfyUI 等。",
    "spec": "https://github.com/shanliuling/dsh-image-gen/archive/5c02f1ccc98923de35c2fe7ded7dfb8871c94e8a.tar.gz",
    "i18n": {
      "hk": {
        "name": "dsh-image-gen AI 圖像生成",
        "desc": "在 DSH 裏生成圖片：支持 Gemini、OpenAI、Seedream、DashScope 和本地 ComfyUI 等。",
        "category": "視覺"
      },
      "tw": {
        "name": "dsh-image-gen AI 影象生成",
        "desc": "在 DSH 裡生成圖片：支援 Gemini、OpenAI、Seedream、DashScope 和本地 ComfyUI 等。",
        "category": "視覺"
      },
      "en": {
        "name": "dsh-image-gen AI Image Generation",
        "desc": "Generate images in DSH with Gemini, OpenAI, Seedream, DashScope, local ComfyUI and more.",
        "category": "Vision"
      },
      "ja": {
        "name": "dsh-image-gen AI 画像生成",
        "desc": "DSH 内で画像生成：Gemini、OpenAI、Seedream、DashScope、ローカル ComfyUI などに対応。",
        "category": "ビジョン"
      },
      "ko": {
        "name": "dsh-image-gen AI 이미지 생성",
        "desc": "DSH에서 이미지 생성: Gemini, OpenAI, Seedream, DashScope, 로컬 ComfyUI 등 지원.",
        "category": "비전"
      }
    }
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
    "spec": "https://github.com/Miaotofu01/Study-Mate/archive/63ffca4c0eba2216cbdcc4a59fe0e6f10e7ad1cc.tar.gz",
    "i18n": {
      "hk": {
        "name": "StudyMate 學習課件引擎",
        "desc": "學習技能與課程引擎：按大綱拆成一節節自適應課程，邊學邊檢測掌握情況。",
        "category": "學習"
      },
      "tw": {
        "name": "StudyMate 學習課件引擎",
        "desc": "學習技能與課程引擎：按大綱拆成一節節自適應課程，邊學邊檢測掌握情況。",
        "category": "學習"
      },
      "en": {
        "name": "StudyMate Lesson Engine",
        "desc": "Learning skill and course engine: splits a syllabus into adaptive lessons and checks mastery as you learn.",
        "category": "Learning"
      },
      "ja": {
        "name": "StudyMate 学習教材エンジン",
        "desc": "学習スキルとコースエンジン：シラバスを適応型レッスンに分割し、学びながら理解度を確認。",
        "category": "学習"
      },
      "ko": {
        "name": "StudyMate 학습 코스 엔진",
        "desc": "학습 스킬과 코스 엔진: 강의계획을 적응형 레슨으로 나누고 배우면서 이해도를 점검합니다.",
        "category": "학습"
      }
    }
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
    "spec": "https://github.com/modelgo/dsh-modelgo-provider/archive/89c32ce260ba727208aa2fa4913d86746ba38251.tar.gz",
    "i18n": {
      "hk": {
        "name": "ModelGo 模型接入",
        "desc": "把 ModelGo 的模型接進 DSH 模型選擇器，Key 在插件頁設置，支持用量查看。",
        "category": "接入"
      },
      "tw": {
        "name": "ModelGo 模型接入",
        "desc": "把 ModelGo 的模型接進 DSH 模型選擇器，Key 在外掛頁設定，支援用量檢視。",
        "category": "接入"
      },
      "en": {
        "name": "ModelGo Model Provider",
        "desc": "Adds ModelGo models to the DSH model picker; set the key on the plugin page and view usage.",
        "category": "Provider"
      },
      "ja": {
        "name": "ModelGo モデル接続",
        "desc": "ModelGo のモデルを DSH のモデル選択に追加。キーはプラグインページで設定し、使用量も確認可能。",
        "category": "連携"
      },
      "ko": {
        "name": "ModelGo 모델 연동",
        "desc": "ModelGo 모델을 DSH 모델 선택기에 추가. 플러그인 페이지에서 키를 설정하고 사용량을 확인합니다.",
        "category": "연동"
      }
    }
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
    "spec": "https://github.com/c1overzz/dsh-bili-scroll/archive/dd30b790263f41f1642047e71844dd037489201b.tar.gz",
    "i18n": {
      "hk": {
        "name": "B站日報 · 替你刷 B 站",
        "desc": "每天替你刷一輪 B 站：讀字幕挑出值得看的視頻，寫一份日報，遇到值得的就提醒你。",
        "category": "娛樂"
      },
      "tw": {
        "name": "B站日報 · 替你刷 B 站",
        "desc": "每天替你刷一輪 B 站：讀字幕挑出值得看的影片，寫一份日報，遇到值得的就提醒你。",
        "category": "娛樂"
      },
      "en": {
        "name": "Bilibili Daily · Scrolled for You",
        "desc": "Scrolls Bilibili once a day for you: reads subtitles, picks videos worth watching, writes a daily report and pings you when something is good.",
        "category": "Fun"
      },
      "ja": {
        "name": "B站日報 · 代わりに B 站を巡回",
        "desc": "毎日 B 站を 1 回巡回：字幕を読んで見る価値のある動画を選び、日報を作成し、良さそうなら通知します。",
        "category": "エンタメ"
      },
      "ko": {
        "name": "B站 일보 · 대신 Bilibili 보기",
        "desc": "매일 Bilibili를 한 번 돌며 자막을 읽고 볼 만한 영상을 골라 일보를 쓰고, 좋은 게 있으면 알려줍니다.",
        "category": "엔터테인먼트"
      }
    }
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
    "spec": "https://github.com/liangmianya/dsh-synapse/archive/516cc0684d1bd42015d98ead21d45144801251a0.tar.gz",
    "i18n": {
      "hk": {
        "name": "Synapse 可視化對話畫布",
        "desc": "可視化的非線性對話工作區，把對話節點和分支鋪在畫布上整理思路。",
        "category": "界面"
      },
      "tw": {
        "name": "Synapse 視覺化對話畫布",
        "desc": "視覺化的非線性對話工作區，把對話節點和分支鋪在畫布上整理思路。",
        "category": "介面"
      },
      "en": {
        "name": "Synapse Visual Chat Canvas",
        "desc": "A visual non-linear chat workspace that lays out conversation nodes and branches on a canvas to organize your thinking.",
        "category": "Interface"
      },
      "ja": {
        "name": "Synapse ビジュアル会話キャンバス",
        "desc": "非線形の会話をキャンバスに配置するビジュアルワークスペース。会話ノードと分岐で思考を整理。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "Synapse 비주얼 대화 캔버스",
        "desc": "대화 노드와 분기를 캔버스에 펼쳐 생각을 정리하는 비주얼 비선형 대화 워크스페이스.",
        "category": "인터페이스"
      }
    }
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
    "spec": "https://github.com/omdsh-dev/dsh-mnemon/archive/45b62a1a2d57cca7c448dff50be3365007a9ff5b.tar.gz",
    "i18n": {
      "hk": {
        "name": "Mnemon 上下文與記憶管理",
        "desc": "可組合、按視圖組織的上下文管理：可插拔來源與策略，帶分層記憶和自我進化。",
        "category": "記憶"
      },
      "tw": {
        "name": "Mnemon 上下文與記憶管理",
        "desc": "可組合、按檢視組織的上下文管理：可插拔來源與策略，帶分層記憶和自我進化。",
        "category": "記憶"
      },
      "en": {
        "name": "Mnemon Context & Memory Management",
        "desc": "Composable view-based context management: pluggable sources and strategies, layered memory and self-evolution.",
        "category": "Memory"
      },
      "ja": {
        "name": "Mnemon コンテキストとメモリ管理",
        "desc": "組み合わせ可能なビューベースのコンテキスト管理：ソースと戦略を差し替え可能、階層メモリと自己進化を搭載。",
        "category": "メモリ"
      },
      "ko": {
        "name": "Mnemon 컨텍스트 및 메모리 관리",
        "desc": "조합 가능한 뷰 기반 컨텍스트 관리: 소스와 전략을 꽂아 쓰고 계층 메모리와 자기 진화를 제공.",
        "category": "메모리"
      }
    }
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
    "spec": "https://github.com/ZSeven-W/dsh-game-studio/archive/8bdcae3c7425f6efc41aa7c46e903a28eae22d62.tar.gz",
    "i18n": {
      "hk": {
        "name": "遊戲工作室 · 一句話做小遊戲",
        "desc": "描述一句就能做 2D/3D 小遊戲：在無頭 Chrome 裏試玩、換 AI 素材，再打包成小遊戲。",
        "category": "遊戲"
      },
      "tw": {
        "name": "遊戲工作室 · 一句話做小遊戲",
        "desc": "描述一句就能做 2D/3D 小遊戲：在無頭 Chrome 裡試玩、換 AI 素材，再打包成小遊戲。",
        "category": "遊戲"
      },
      "en": {
        "name": "Game Studio · One-Sentence Mini Games",
        "desc": "Describe a 2D/3D mini game in one sentence: playtest in headless Chrome, swap in AI art and package it as a mini game.",
        "category": "Games"
      },
      "ja": {
        "name": "ゲームスタジオ · ひとことでミニゲーム",
        "desc": "2D/3D ミニゲームを一文で作成：ヘッドレス Chrome で試遊し、AI 素材に差し替えてパッケージ化。",
        "category": "ゲーム"
      },
      "ko": {
        "name": "게임 스튜디오 · 한 문장으로 미니게임",
        "desc": "2D/3D 미니게임을 한 문장으로 제작: 헤드리스 Chrome에서 테스트하고 AI 아트로 교체해 패키징.",
        "category": "게임"
      }
    }
  },
  {
    "id": "dsh-computer-use-win",
    "name": "Windows Computer Use",
    "author": "Yu-tao-Li",
    "repo": "https://github.com/Yu-tao-Li/dsh-computer-use-win",
    "category": "自动化",
    "stars": 1349,
    "version": "0.7.4",
    "pkg": "dsh-computer-use-win",
    "desc": "Windows 桌面与浏览器的 Computer Use MCP 服务，让 DSH 能看屏幕、点鼠标和操作浏览器。",
    "spec": "https://github.com/Yu-tao-Li/dsh-computer-use-win/archive/4e82bcd9fc37733d5beb096d4092ac98c83931cb.tar.gz",
    "i18n": {
      "hk": {
        "name": "Windows Computer Use",
        "desc": "Windows 桌面與瀏覽器的 Computer Use MCP 服務，讓 DSH 能看屏幕、點鼠標和操作瀏覽器。",
        "category": "自動化"
      },
      "tw": {
        "name": "Windows Computer Use",
        "desc": "Windows 桌面與瀏覽器的 Computer Use MCP 服務，讓 DSH 能看螢幕、點滑鼠和操作瀏覽器。",
        "category": "自動化"
      },
      "en": {
        "name": "Windows Computer Use",
        "desc": "Computer Use MCP service for the Windows desktop and browser, letting DSH see the screen, click the mouse and control the browser.",
        "category": "Automation"
      },
      "ja": {
        "name": "Windows Computer Use",
        "desc": "Windows デスクトップとブラウザ向け Computer Use MCP サービス。DSH が画面を見て、マウスを操作し、ブラウザを操作できます。",
        "category": "自動化"
      },
      "ko": {
        "name": "Windows Computer Use",
        "desc": "Windows 데스크톱과 브라우저용 Computer Use MCP 서비스. DSH가 화면을 보고 마우스를 클릭하고 브라우저를 조작합니다.",
        "category": "자동화"
      }
    }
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
    "spec": "https://github.com/op7418/dsh-guizang-design/archive/579c8e3441a88765224b0c2bfbaf50cf5614a225.tar.gz",
    "i18n": {
      "hk": {
        "name": "歸藏設計 · 網頁 PPT 與圖文卡片",
        "desc": "一套設計系統加四個 skill：網頁 PPT、圖文卡片、網頁排版和去 AI 味，還能收藏作品做同風格下一份。",
        "category": "設計"
      },
      "tw": {
        "name": "歸藏設計 · 網頁 PPT 與圖文卡片",
        "desc": "一套設計系統加四個 skill：網頁 PPT、圖文卡片、網頁排版和去 AI 味，還能收藏作品做同風格下一份。",
        "category": "設計"
      },
      "en": {
        "name": "Guizang Design · Web PPT & Cards",
        "desc": "A design system plus four skills: web PPT, image-text cards, web typography and de-AI-ifying copy; save works to make the next one in the same style.",
        "category": "Design"
      },
      "ja": {
        "name": "歸藏デザイン · Web PPT と図文カード",
        "desc": "デザインシステム＋4 つの skill：Web PPT、図文カード、Web レイアウト、AI っぽさ除去。作品を保存して同じ作風で次を作成。",
        "category": "デザイン"
      },
      "ko": {
        "name": "구이장 디자인 · 웹 PPT와 카드",
        "desc": "디자인 시스템과 4개 skill: 웹 PPT, 이미지·텍스트 카드, 웹 타이포그래피, AI 티 제거. 작품을 저장해 같은 스타일로 다음 작품 제작.",
        "category": "디자인"
      }
    }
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
    "spec": "https://github.com/omdsh-dev/dsh-genui/archive/2ff7c91dc07d67db2daa3c3723cc35a04fd36295.tar.gz",
    "i18n": {
      "hk": {
        "name": "GenUI 回答內交互組件",
        "desc": "在助手回覆裏直接渲染可交互 UI 組件，通過 dsh-ui 代碼塊生成按鈕、表單和佈局。",
        "category": "界面"
      },
      "tw": {
        "name": "GenUI 回答內互動元件",
        "desc": "在助手回覆裡直接渲染可互動 UI 元件，透過 dsh-ui 程式碼塊生成按鈕、表單和佈局。",
        "category": "介面"
      },
      "en": {
        "name": "GenUI Inline Interactive Components",
        "desc": "Render interactive UI components directly in assistant replies: generate buttons, forms and layouts with dsh-ui code blocks.",
        "category": "Interface"
      },
      "ja": {
        "name": "GenUI 回答内インタラクティブ部品",
        "desc": "アシスタントの返信内にインタラクティブ UI を直接描画：dsh-ui コードブロックでボタン、フォーム、レイアウトを生成。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "GenUI 답변 내 상호작용 컴포넌트",
        "desc": "어시스턴트 답변 안에 상호작용 UI 컴포넌트를 직접 렌더링: dsh-ui 코드 블록으로 버튼, 폼, 레이아웃 생성.",
        "category": "인터페이스"
      }
    }
  },
  {
    "id": "dsh-mobile-plugin",
    "name": "DSH 手机端移动接口",
    "author": "WNLUO",
    "repo": "https://github.com/WNLUO/dsh-mobile-plugin",
    "category": "远程",
    "stars": 1215,
    "version": "0.5.238",
    "pkg": "dsh-mobile-plugin",
    "desc": "为 DSH 手机 App 提供 Mobile API 和转发客户端，让电脑端 DSH 可以连手机。",
    "spec": "https://github.com/WNLUO/dsh-mobile-plugin/archive/dddb9679a640fd6200583874f76d9158299a1bd2.tar.gz",
    "i18n": {
      "hk": {
        "name": "DSH 手機端移動接口",
        "desc": "為 DSH 手機 App 提供 Mobile API 和轉發客户端，讓電腦端 DSH 可以連手機。",
        "category": "遠程"
      },
      "tw": {
        "name": "DSH 手機端移動介面",
        "desc": "為 DSH 手機 App 提供 Mobile API 和轉發客戶端，讓電腦端 DSH 可以連手機。",
        "category": "遠端"
      },
      "en": {
        "name": "DSH Mobile API Plugin",
        "desc": "Provides the Mobile API and relay client for the DSH mobile app so desktop DSH can connect to your phone.",
        "category": "Remote"
      },
      "ja": {
        "name": "DSH スマホ向けモバイル API",
        "desc": "DSH スマホアプリ向けに Mobile API と転送クライアントを提供し、PC 側 DSH がスマホに接続できるようにします。",
        "category": "リモート"
      },
      "ko": {
        "name": "DSH 모바일 API 플러그인",
        "desc": "DSH 모바일 앱용 Mobile API와 릴레이 클라이언트를 제공해 PC DSH가 휴대폰에 연결되게 합니다.",
        "category": "원격"
      }
    }
  },
  {
    "id": "dsh-mobile",
    "name": "dsh-mobile 开源移动远程访问",
    "author": "saya-ch",
    "repo": "https://github.com/saya-ch/dsh-mobile",
    "category": "远程",
    "stars": 1197,
    "version": "0.9.25",
    "pkg": "dsh-mobile",
    "desc": "开源远程访问插件与 Android App，支持局域网、7 种远程通道、iPhone/iPad PWA 和 Windows 客户端。",
    "spec": "https://github.com/saya-ch/dsh-mobile/archive/ce63d24d8e2eab0f7c5c30db3e83d3d8252e98cc.tar.gz",
    "i18n": {
      "hk": {
        "name": "dsh-mobile 開源移動遠程訪問",
        "desc": "開源遠程訪問插件與 Android App，支持局域網、7 種遠程通道、iPhone/iPad PWA 和 Windows 客户端。",
        "category": "遠程"
      },
      "tw": {
        "name": "dsh-mobile 開源移動遠端訪問",
        "desc": "開源遠端訪問外掛與 Android App，支援區域網、7 種遠端通道、iPhone/iPad PWA 和 Windows 客戶端。",
        "category": "遠端"
      },
      "en": {
        "name": "dsh-mobile Open-Source Mobile Access",
        "desc": "Open-source remote access plugin and Android app: LAN, 7 remote channels, iPhone/iPad PWA and Windows client.",
        "category": "Remote"
      },
      "ja": {
        "name": "dsh-mobile オープンソース移動リモート",
        "desc": "オープンソースのリモートアクセスプラグインと Android アプリ：LAN、7 種のリモート経路、iPhone/iPad PWA、Windows クライアントに対応。",
        "category": "リモート"
      },
      "ko": {
        "name": "dsh-mobile 오픈소스 모바일 원격 접속",
        "desc": "오픈소스 원격 접속 플러그인과 Android 앱: LAN, 7개 원격 채널, iPhone/iPad PWA, Windows 클라이언트 지원.",
        "category": "원격"
      }
    }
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
    "spec": "https://github.com/Anionex/dsh-vision-toolkit/archive/8b2b601cf5b786c513e18c95afe3d19cf08fdb1b.tar.gz",
    "i18n": {
      "hk": {
        "name": "Vision Toolkit 視覺工具箱",
        "desc": "給 DSH 的視覺工具集：看圖問答、OCR、目標定位、UI 還原、像素對比等。",
        "category": "視覺"
      },
      "tw": {
        "name": "Vision Toolkit 視覺工具箱",
        "desc": "給 DSH 的視覺工具集：看圖問答、OCR、目標定位、UI 還原、畫素對比等。",
        "category": "視覺"
      },
      "en": {
        "name": "Vision Toolkit",
        "desc": "Vision tools for DSH: visual Q&A, OCR, grounding, UI restoration, pixel diff and more.",
        "category": "Vision"
      },
      "ja": {
        "name": "Vision Toolkit 視覚ツールボックス",
        "desc": "DSH 向け視覚ツール：画像Q&A、OCR、ターゲット位置特定、UI 復元、ピクセル比較など。",
        "category": "ビジョン"
      },
      "ko": {
        "name": "Vision Toolkit 비전 도구함",
        "desc": "DSH용 비전 도구: 이미지 Q&A, OCR, 타깃 위치 찾기, UI 복원, 픽셀 비교 등.",
        "category": "비전"
      }
    }
  },
  {
    "id": "dsh-cost-meter",
    "name": "费用统计与预算提醒",
    "author": "Han-1413141",
    "repo": "https://github.com/Han-1413141/dsh-cost-meter",
    "category": "工具",
    "stars": 896,
    "version": "1.9.157",
    "pkg": "dsh-cost-meter",
    "desc": "统计 DSH 会话与每日费用、预算、历史记录、服务商余额和 Coding Plan 额度，支持多厂商价格匹配。",
    "spec": "https://github.com/Han-1413141/dsh-cost-meter/archive/cd5f14a959f5772b81aa6018694813a277e356ea.tar.gz",
    "i18n": {
      "hk": {
        "name": "費用統計與預算提醒",
        "desc": "統計 DSH 會話與每日費用、預算、歷史記錄、服務商餘額和 Coding Plan 額度，支持多廠商價格匹配。",
        "category": "工具"
      },
      "tw": {
        "name": "費用統計與預算提醒",
        "desc": "統計 DSH 會話與每日費用、預算、歷史記錄、服務商餘額和 Coding Plan 額度，支援多廠商價格匹配。",
        "category": "工具"
      },
      "en": {
        "name": "Cost Meter & Budget Alerts",
        "desc": "Track DSH session and daily cost, budget, history, provider balance and Coding Plan quota, with multi-vendor price matching.",
        "category": "Tools"
      },
      "ja": {
        "name": "費用統計と予算リマインダー",
        "desc": "DSH のセッション・日次費用、予算、履歴、プロバイダー残高、Coding Plan 枠を集計。ベンダー別の価格自動照合に対応。",
        "category": "ツール"
      },
      "ko": {
        "name": "비용 통계 및 예산 알림",
        "desc": "DSH 세션·일일 비용, 예산, 기록, 제공자 잔액, Coding Plan 한도를 집계하고 여러 벤더 가격을 자동 매칭.",
        "category": "도구"
      }
    }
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
    "spec": "https://github.com/dream-num/dsh-univer-office/archive/8a84393f232d6b26d79b31272be686f9686072a6.tar.gz",
    "i18n": {
      "hk": {
        "name": "Univer 表格文檔協作",
        "desc": "把 Univer 表格/文檔集成進 DSH：回答裏內嵌預覽，帶實時浮動工作區窗口和協作網關。",
        "category": "辦公"
      },
      "tw": {
        "name": "Univer 表格文件協作",
        "desc": "把 Univer 表格/文件整合進 DSH：回答裡內嵌預覽，帶實時浮動工作區視窗和協作閘道器。",
        "category": "辦公"
      },
      "en": {
        "name": "Univer Spreadsheet & Docs",
        "desc": "Integrates Univer sheets/docs into DSH: inline previews in replies plus a live floating workspace window and collaboration gateway.",
        "category": "Office"
      },
      "ja": {
        "name": "Univer 表計算・文書コラボ",
        "desc": "Univer の表計算・文書を DSH に統合：返信内プレビュー、リアルタイムのフローティング作業ウィンドウ、コラボゲートウェイを搭載。",
        "category": "オフィス"
      },
      "ko": {
        "name": "Univer 스프레드시트·문서 협업",
        "desc": "Univer 시트·문서를 DSH에 통합: 답변 내 미리보기, 실시간 플로팅 작업 창, 협업 게이트웨이 제공.",
        "category": "오피스"
      }
    }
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
    "spec": "https://github.com/MichengAI/dsh-skills-manager/archive/0910bc991849beff1b2a76d0bb29aa34f79b547d.tar.gz",
    "i18n": {
      "hk": {
        "name": "Skills 管理器",
        "desc": "在 DSH 裏統一加載並安全管理本機 Agent Skills，支持啓停和整理。",
        "category": "技能"
      },
      "tw": {
        "name": "Skills 管理器",
        "desc": "在 DSH 裡統一載入並安全管理本機 Agent Skills，支援啟停和整理。",
        "category": "技能"
      },
      "en": {
        "name": "Skills Manager",
        "desc": "Load and safely manage local Agent Skills in DSH, with enable/disable and organization.",
        "category": "Skills"
      },
      "ja": {
        "name": "Skills マネージャー",
        "desc": "DSH 内でローカル Agent Skills を一括読み込み・安全に管理。有効化・無効化と整理に対応。",
        "category": "スキル"
      },
      "ko": {
        "name": "Skills 관리자",
        "desc": "DSH에서 로컬 Agent Skills를 통합 로드하고 안전하게 관리. 활성화·비활성화와 정리를 지원.",
        "category": "스킬"
      }
    }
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
    "spec": "https://github.com/tencent-connect/dsh-qqbot/archive/0f84f1f5610cfae8a24ea3c9ac2a280ac8e762a7.tar.gz",
    "i18n": {
      "hk": {
        "name": "騰訊 QQ 機器人 · QQ 裏直接聊 DSH",
        "desc": "在 QQ 私聊和羣聊裏直接對話 DeepSeek Harness，把 QQ 變成 DSH 的聊天入口。",
        "category": "連接"
      },
      "tw": {
        "name": "騰訊 QQ 機器人 · QQ 裡直接聊 DSH",
        "desc": "在 QQ 私聊和群聊裡直接對話 DeepSeek Harness，把 QQ 變成 DSH 的聊天入口。",
        "category": "連線"
      },
      "en": {
        "name": "Tencent QQ Bot · Chat DSH in QQ",
        "desc": "Talk directly to DeepSeek Harness in QQ private and group chats, turning QQ into an entry point for DSH.",
        "category": "Connection"
      },
      "ja": {
        "name": "テンセント QQ ボット · QQ で DSH と会話",
        "desc": "QQ の個人チャットとグループチャットで DeepSeek Harness と直接会話。QQ が DSH の入口になります。",
        "category": "接続"
      },
      "ko": {
        "name": "텐센트 QQ 봇 · QQ에서 DSH와 대화",
        "desc": "QQ 개인·그룹 채팅에서 DeepSeek Harness와 직접 대화. QQ를 DSH의 채팅 입구로 만듭니다.",
        "category": "연결"
      }
    }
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
    "spec": "https://github.com/anysearch-team/anysearch-dsh/archive/4500c544bb1e0d87a8122fbc2774629c186d41b2.tar.gz",
    "i18n": {
      "hk": {
        "name": "AnySearch 搜索與抓取",
        "desc": "給 DSH 接入 AnySearch 的網頁搜索、頁面抓取和高級工具。",
        "category": "搜索"
      },
      "tw": {
        "name": "AnySearch 搜尋與抓取",
        "desc": "給 DSH 接入 AnySearch 的網頁搜尋、頁面抓取和高階工具。",
        "category": "搜尋"
      },
      "en": {
        "name": "AnySearch Search & Fetch",
        "desc": "Adds AnySearch web search, page fetching and advanced tools to DSH.",
        "category": "Search"
      },
      "ja": {
        "name": "AnySearch 検索と取得",
        "desc": "AnySearch の Web 検索、ページ取得、高度なツールを DSH に追加。",
        "category": "検索"
      },
      "ko": {
        "name": "AnySearch 검색 및 가져오기",
        "desc": "AnySearch의 웹 검색, 페이지 가져오기, 고급 도구를 DSH에 연결.",
        "category": "검색"
      }
    }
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
    "spec": "https://github.com/V1ki/dsh-plugin-subscriptions/archive/ea0354d2f1b78939d2645f1442ab3132385b7588.tar.gz",
    "i18n": {
      "hk": {
        "name": "訂閲接入 · ChatGPT / Claude / Copilot 等",
        "desc": "把 ChatGPT（Codex）、Claude、Grok、GitHub Copilot、Kimi Code、GLM 等訂閲接入 DSH 當模型提供方，支持瀏覽器登錄。",
        "category": "接入"
      },
      "tw": {
        "name": "訂閱接入 · ChatGPT / Claude / Copilot 等",
        "desc": "把 ChatGPT（Codex）、Claude、Grok、GitHub Copilot、Kimi Code、GLM 等訂閱接入 DSH 當模型提供方，支援瀏覽器登入。",
        "category": "接入"
      },
      "en": {
        "name": "Subscriptions · ChatGPT / Claude / Copilot & More",
        "desc": "Use ChatGPT (Codex), Claude, Grok, GitHub Copilot, Kimi Code, GLM and other subscriptions as DSH model providers, with browser login.",
        "category": "Provider"
      },
      "ja": {
        "name": "サブスク接続 · ChatGPT / Claude / Copilot など",
        "desc": "ChatGPT（Codex）、Claude、Grok、GitHub Copilot、Kimi Code、GLM などのサブスクを DSH のモデル提供元として利用。ブラウザログインに対応。",
        "category": "連携"
      },
      "ko": {
        "name": "구독 연동 · ChatGPT / Claude / Copilot 등",
        "desc": "ChatGPT(Codex), Claude, Grok, GitHub Copilot, Kimi Code, GLM 등 구독을 DSH 모델 제공자로 사용. 브라우저 로그인 지원.",
        "category": "연동"
      }
    }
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
    "spec": "https://github.com/omdsh-dev/dsh-ego-browser/archive/5a403a79f475352dbbbed819e3a0131b72d39479.tar.gz",
    "i18n": {
      "hk": {
        "name": "Ego 瀏覽器自動化",
        "desc": "把瀏覽器自動化封成 38 個 ego_* 工具，右側欄實時看畫面，可導入 Chrome 登錄態、處理下載和驗證碼。",
        "category": "自動化"
      },
      "tw": {
        "name": "Ego 瀏覽器自動化",
        "desc": "把瀏覽器自動化封成 38 個 ego_* 工具，右側欄實時看畫面，可匯入 Chrome 登入態、處理下載和驗證碼。",
        "category": "自動化"
      },
      "en": {
        "name": "Ego Browser Automation",
        "desc": "Wraps browser automation as 38 ego_* tools with a live view in the right sidebar; import Chrome login state, handle downloads and captchas.",
        "category": "Automation"
      },
      "ja": {
        "name": "Ego ブラウザ自動化",
        "desc": "ブラウザ自動化を 38 個の ego_* ツールに。右サイドバーで画面をリアルタイム表示し、Chrome ログイン状態の取り込み、ダウンロード・CAPTCHA 対応も可能。",
        "category": "自動化"
      },
      "ko": {
        "name": "Ego 브라우저 자동화",
        "desc": "브라우저 자동화를 38개 ego_* 도구로 제공하고 오른쪽 사이드바에서 실시간 화면 확인. Chrome 로그인 상태 가져오기, 다운로드, 캡차 처리 지원.",
        "category": "자동화"
      }
    }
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
    "spec": "https://github.com/adoresever/graph-memory/archive/82cc972102908666c4ed1a6141a0b2498c78c40f.tar.gz",
    "i18n": {
      "hk": {
        "name": "Graph Memory 知識圖譜記憶",
        "desc": "給 DSH 加知識圖譜長期記憶：跨會話回憶、PageRank 關聯、社區聚類和向量檢索。",
        "category": "記憶"
      },
      "tw": {
        "name": "Graph Memory 知識圖譜記憶",
        "desc": "給 DSH 加知識圖譜長期記憶：跨會話回憶、PageRank 關聯、社群聚類和向量檢索。",
        "category": "記憶"
      },
      "en": {
        "name": "Graph Memory Knowledge Graph",
        "desc": "Adds knowledge-graph long-term memory to DSH: cross-session recall, PageRank links, community clustering and vector search.",
        "category": "Memory"
      },
      "ja": {
        "name": "Graph Memory 知識グラフ記憶",
        "desc": "DSH に知識グラフの長期記憶を追加：セッションをまたぐ想起、PageRank 関連、コミュニティクラスタリング、ベクトル検索。",
        "category": "メモリ"
      },
      "ko": {
        "name": "Graph Memory 지식 그래프 기억",
        "desc": "DSH에 지식 그래프 장기 기억을 추가: 세션 간 회상, PageRank 연관, 커뮤니티 클러스터링, 벡터 검색.",
        "category": "메모리"
      }
    }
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
    "spec": "https://github.com/dshplugin/dsh-plugin-hub/archive/7c968fbbeaadca3fab440840112991f3e3228e7b.tar.gz",
    "i18n": {
      "hk": {
        "name": "dsh-plugin-hub 社區插件市場",
        "desc": "按官方插件規範做的社區插件市場，可瀏覽、搜索並安裝數千個社區插件。",
        "category": "插件市場"
      },
      "tw": {
        "name": "dsh-plugin-hub 社群外掛市場",
        "desc": "按官方外掛規範做的社群外掛市場，可瀏覽、搜尋並安裝數千個社群外掛。",
        "category": "外掛市場"
      },
      "en": {
        "name": "dsh-plugin-hub Community Market",
        "desc": "A community plugin market built to the official plugin spec: browse, search and install thousands of community plugins.",
        "category": "Plugin Market"
      },
      "ja": {
        "name": "dsh-plugin-hub コミュニティ市場",
        "desc": "公式プラグイン仕様に沿ったコミュニティ市場：数千のコミュニティプラグインを閲覧・検索・インストール。",
        "category": "プラグイン市場"
      },
      "ko": {
        "name": "dsh-plugin-hub 커뮤니티 마켓",
        "desc": "공식 플러그인 규격에 맞춘 커뮤니티 마켓: 수천 개 커뮤니티 플러그인을 둘러보고 검색하고 설치.",
        "category": "플러그인 마켓"
      }
    }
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
    "spec": "https://github.com/Fanqi89/dsh-craft-anything/archive/8362f0180e545b2c57cc587be1f3638ef71634d0.tar.gz",
    "i18n": {
      "hk": {
        "name": "Craft Anything 本地 CLI 橋",
        "desc": "抖音熱門：把本地 craft-anything CLI 通過 MCP 接進 DSH，研究任意網站、抓取素材並做成東西。",
        "category": "工具"
      },
      "tw": {
        "name": "Craft Anything 本地 CLI 橋",
        "desc": "抖音熱門：把本地 craft-anything CLI 透過 MCP 接進 DSH，研究任意網站、抓取素材並做成東西。",
        "category": "工具"
      },
      "en": {
        "name": "Craft Anything Local CLI Bridge",
        "desc": "Douyin pick: bridges the local craft-anything CLI into DSH via MCP to study any website, fetch assets and build things.",
        "category": "Tools"
      },
      "ja": {
        "name": "Craft Anything ローカル CLI ブリッジ",
        "desc": "抖音で人気：ローカルの craft-anything CLI を MCP 経由で DSH に接続。任意のサイトを調査し、素材を取得して制作。",
        "category": "ツール"
      },
      "ko": {
        "name": "Craft Anything 로컬 CLI 브리지",
        "desc": "더우인 인기: 로컬 craft-anything CLI를 MCP로 DSH에 연결해 원하는 웹사이트를 조사하고 자료를 가져와 제작.",
        "category": "도구"
      }
    }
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
    "spec": "https://github.com/FSMargoo/dsh-at-file/archive/da602d1a8f1b417b8a1d8d4059e0f4cb1c353524.tar.gz",
    "i18n": {
      "hk": {
        "name": "Codex 風格 @ 文件引用",
        "desc": "在 DSH 網頁輸入框裏像 Codex 一樣用 @ 引用工作區路徑，搜索文件但不把整個文件塞進上下文。",
        "category": "效率"
      },
      "tw": {
        "name": "Codex 風格 @ 檔案引用",
        "desc": "在 DSH 網頁輸入框裡像 Codex 一樣用 @ 引用工作區路徑，搜尋檔案但不把整個檔案塞進上下文。",
        "category": "效率"
      },
      "en": {
        "name": "Codex-Style @ File References",
        "desc": "Use @ to reference workspace paths in the DSH web composer like Codex; searches files without injecting the whole file into context.",
        "category": "Productivity"
      },
      "ja": {
        "name": "Codex 風 @ ファイル参照",
        "desc": "DSH の Web 入力欄で Codex のように @ でワークスペースのパスを参照。ファイルを検索しつつ、中身全体はコンテキストに入れません。",
        "category": "効率"
      },
      "ko": {
        "name": "Codex 스타일 @ 파일 참조",
        "desc": "DSH 웹 입력창에서 Codex처럼 @로 워크스페이스 경로를 참조. 파일을 검색하되 전체 내용을 컨텍스트에 넣지 않습니다.",
        "category": "생산성"
      }
    }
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
    "spec": "https://github.com/Yuuyuko-uu/dsh-fish-memory/archive/1252f064ee16a71184fb868c68220ef753c533d8.tar.gz",
    "i18n": {
      "hk": {
        "name": "Fish Memory 會淡忘的長期記憶",
        "desc": "給 DSH 會話一份帶時間、會慢慢淡忘的長期記憶，讓舊事在合適的時候被想起來。",
        "category": "記憶"
      },
      "tw": {
        "name": "Fish Memory 會淡忘的長期記憶",
        "desc": "給 DSH 會話一份帶時間、會慢慢淡忘的長期記憶，讓舊事在合適的時候被想起來。",
        "category": "記憶"
      },
      "en": {
        "name": "Fish Memory · Fading Long-Term Memory",
        "desc": "Gives DSH sessions timed long-term memories that slowly fade, so old things resurface at the right moment.",
        "category": "Memory"
      },
      "ja": {
        "name": "Fish Memory 忘れていく長期記憶",
        "desc": "DSH の会話に時間付きで少しずつ薄れる長期記憶を付与。古い出来事を適切なタイミングで思い出します。",
        "category": "メモリ"
      },
      "ko": {
        "name": "Fish Memory 잊혀가는 장기 기억",
        "desc": "DSH 세션에 시간 정보가 있고 서서히 흐려지는 장기 기억을 부여해 오래된 일을 적절한 때 떠올립니다.",
        "category": "메모리"
      }
    }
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
    "spec": "https://github.com/flymysql/dsh-remote/archive/c03e07e90299c962b45ba7067a1f1d12addd91b9.tar.gz",
    "i18n": {
      "hk": {
        "name": "SSH 遠程工作區",
        "desc": "用 SSH 管理遠程工作區：跨主機並行項目、遠程文件瀏覽編輯和遞歸搜索。",
        "category": "遠程"
      },
      "tw": {
        "name": "SSH 遠端工作區",
        "desc": "用 SSH 管理遠端工作區：跨主機並行專案、遠端檔案瀏覽編輯和遞迴搜尋。",
        "category": "遠端"
      },
      "en": {
        "name": "SSH Remote Workspace",
        "desc": "Manage remote workspaces over SSH: parallel projects across hosts, remote file browsing/editing and recursive search.",
        "category": "Remote"
      },
      "ja": {
        "name": "SSH リモートワークスペース",
        "desc": "SSH でリモートワークスペースを管理：ホストをまたぐ並列プロジェクト、リモートファイルの閲覧・編集、再帰検索。",
        "category": "リモート"
      },
      "ko": {
        "name": "SSH 원격 워크스페이스",
        "desc": "SSH로 원격 워크스페이스 관리: 호스트 간 병렬 프로젝트, 원격 파일 탐색·편집, 재귀 검색.",
        "category": "원격"
      }
    }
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
    "spec": "https://github.com/alchaincyf/huashu-excel/archive/99356b40eeb74e59185aa3742a6d611df1c5f261.tar.gz",
    "i18n": {
      "hk": {
        "name": "花叔數據分析大師",
        "desc": "體檢髒表、清洗數據、定口徑、算指標、對賬並生成經得起追問的報告。",
        "category": "數據"
      },
      "tw": {
        "name": "花叔資料分析大師",
        "desc": "體檢髒表、清洗資料、定口徑、算指標、對賬並生成經得起追問的報告。",
        "category": "資料"
      },
      "en": {
        "name": "Huashu Data Analysis Master",
        "desc": "Inspect messy tables, clean data, define metrics, calculate KPIs, reconcile and produce reports that stand up to scrutiny.",
        "category": "Data"
      },
      "ja": {
        "name": "花叔データ分析マスター",
        "desc": "汚れた表の診断、データクリーニング、定義の統一、指標計算、照合、追问に耐えるレポート作成。",
        "category": "データ"
      },
      "ko": {
        "name": "화수 데이터 분석 마스터",
        "desc": "지저분한 표 점검, 데이터 정리, 기준 정의, 지표 계산, 대조, 추궁을 견디는 보고서 생성.",
        "category": "데이터"
      }
    }
  },
  {
    "id": "dsh-config-manager",
    "name": "DSH 配置备份与迁移",
    "author": "xiajiajun516",
    "repo": "https://github.com/xiajiajun516/dsh-config-manager",
    "category": "工具",
    "stars": 477,
    "version": "0.21.0",
    "pkg": "dsh-config-manager",
    "desc": "备份、恢复、导出、导入和迁移 DSH 配置：设置、插件、MCP 服务等一起打包。",
    "spec": "https://github.com/xiajiajun516/dsh-config-manager/archive/cfe58afb1f6b0660d6ad4daad5185b7db984c02e.tar.gz",
    "i18n": {
      "hk": {
        "name": "DSH 配置備份與遷移",
        "desc": "備份、恢復、導出、導入和遷移 DSH 配置：設置、插件、MCP 服務等一起打包。",
        "category": "工具"
      },
      "tw": {
        "name": "DSH 配置備份與遷移",
        "desc": "備份、恢復、匯出、匯入和遷移 DSH 配置：設定、外掛、MCP 服務等一起打包。",
        "category": "工具"
      },
      "en": {
        "name": "DSH Config Backup & Migration",
        "desc": "Back up, restore, export, import and migrate DSH configuration: settings, plugins, MCP services and more in one package.",
        "category": "Tools"
      },
      "ja": {
        "name": "DSH 設定バックアップと移行",
        "desc": "DSH 設定をバックアップ・復元・エクスポート・インポート・移行：設定、プラグイン、MCP サービスなどをまとめて扱う。",
        "category": "ツール"
      },
      "ko": {
        "name": "DSH 설정 백업 및 마이그레이션",
        "desc": "DSH 설정을 백업, 복원, 내보내기, 가져오기, 이전: 설정, 플러그인, MCP 서비스 등을 함께 묶어 처리.",
        "category": "도구"
      }
    }
  },
  {
    "id": "dsh-meow-memory",
    "name": "Meow Memory 七层 SQLite 记忆",
    "author": "Phant0Meow",
    "repo": "https://github.com/Phant0Meow/dsh-meow-memory",
    "category": "记忆",
    "stars": 447,
    "version": "0.47.0",
    "pkg": "meow-memory",
    "desc": "B站教程推荐：七层结构的跨会话项目记忆，存在本地 SQLite 里，首轮自动带入长期记忆，空闲还会自己整理封存。",
    "spec": "https://github.com/Phant0Meow/dsh-meow-memory/archive/ef2d52271d01fea824e8430b3bb9e08b58e2335c.tar.gz",
    "i18n": {
      "hk": {
        "name": "Meow Memory 七層 SQLite 記憶",
        "desc": "B站教程推薦：七層結構的跨會話項目記憶，存在本地 SQLite 裏，首輪自動帶入長期記憶，空閒還會自己整理封存。",
        "category": "記憶"
      },
      "tw": {
        "name": "Meow Memory 七層 SQLite 記憶",
        "desc": "B站教程推薦：七層結構的跨會話專案記憶，存在本地 SQLite 裡，首輪自動帶入長期記憶，空閒還會自己整理封存。",
        "category": "記憶"
      },
      "en": {
        "name": "Meow Memory Seven-Layer SQLite Memory",
        "desc": "Bilibili tutorial pick: seven-layer cross-session project memory in local SQLite; injects long-term memory on the first turn and organizes/seals it when idle.",
        "category": "Memory"
      },
      "ja": {
        "name": "Meow Memory 7 層 SQLite 記憶",
        "desc": "B站チュートリアル推薦：ローカル SQLite に保存する 7 層構造のプロジェクト横断記憶。初回ターンで長期記憶を自動投入し、アイドル時に自動整理・保存。",
        "category": "メモリ"
      },
      "ko": {
        "name": "Meow Memory 7층 SQLite 기억",
        "desc": "B站 튜토리얼 추천: 로컬 SQLite에 저장하는 7층 구조 세션 간 프로젝트 기억. 첫 턴에 장기 기억을 자동 주입하고 유휴 시 스스로 정리·보관.",
        "category": "메모리"
      }
    }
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
    "spec": "https://github.com/vlln/whale-girl/archive/c3f4afb400755062991c7e9991b745b3016abeeb.tar.gz",
    "i18n": {
      "hk": {
        "name": "Whale Girl 桌面寵物",
        "desc": "住在 DSH 網頁界面裏的 QQ 寵物形態小鯨魚娘，給聊天界面添個伴。",
        "category": "界面"
      },
      "tw": {
        "name": "Whale Girl 桌面寵物",
        "desc": "住在 DSH 網頁介面裡的 QQ 寵物形態小鯨魚娘，給聊天介面添個伴。",
        "category": "介面"
      },
      "en": {
        "name": "Whale Girl Desktop Pet",
        "desc": "A little whale girl in QQ-pet style living in the DSH web UI to keep your chat company.",
        "category": "Interface"
      },
      "ja": {
        "name": "Whale Girl デスクトップペット",
        "desc": "DSH Web UI に住む QQ ペット風の小さなクジラ娘。チャット画面に相棒を追加。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "Whale Girl 데스크톱 펫",
        "desc": "DSH 웹 UI에 사는 QQ 펫 스타일의 작은 고래 소녀. 채팅 화면에 친구를 더합니다.",
        "category": "인터페이스"
      }
    }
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
    "spec": "https://github.com/OrderG-X/dsh-design-studio/archive/43a6bd702245833e401cfc364fb12de5532be883.tar.gz",
    "i18n": {
      "hk": {
        "name": "Design Studio 設計工作台",
        "desc": "抖音實測推薦：把設計畫布塞進 DSH，丟張立繪就能出可交互網頁，自動檢查電腦和手機排版，可導出或轉代碼。",
        "category": "設計"
      },
      "tw": {
        "name": "Design Studio 設計工作臺",
        "desc": "抖音實測推薦：把設計畫布塞進 DSH，丟張立繪就能出可互動網頁，自動檢查電腦和手機排版，可匯出或轉程式碼。",
        "category": "設計"
      },
      "en": {
        "name": "Design Studio Workbench",
        "desc": "Douyin tested pick: puts a design canvas inside DSH; drop in character art to get an interactive web page, auto-checks desktop/mobile layout, exports or converts to code.",
        "category": "Design"
      },
      "ja": {
        "name": "Design Studio デザインワークベンチ",
        "desc": "抖音の実測おすすめ：デザインキャンバスを DSH に内蔵。立ち絵を入れるとインタラクティブな Web ページを生成し、PC・スマホのレイアウトを自動確認。書き出しやコード化も可能。",
        "category": "デザイン"
      },
      "ko": {
        "name": "Design Studio 디자인 워크벤치",
        "desc": "더우인 실측 추천: 디자인 캔버스를 DSH에 내장. 일러스트를 넣으면 상호작용 웹페이지를 만들고 PC·모바일 레이아웃을 자동 점검. 내보내기와 코드 변환 지원.",
        "category": "디자인"
      }
    }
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
    "spec": "https://github.com/webkubor/dsh-bloom-theme/archive/fb31306ad3c4d2b0ce6724a6c75b1a15bae5cbba.tar.gz",
    "i18n": {
      "hk": {
        "name": "Bloom 玻璃莫蘭迪主題",
        "desc": "DSH Web 的玻璃莫蘭迪皮膚：15 套明暗配色、三種玻璃材質，背景與動效可調，零運行時依賴。",
        "category": "界面"
      },
      "tw": {
        "name": "Bloom 玻璃莫蘭迪主題",
        "desc": "DSH Web 的玻璃莫蘭迪皮膚：15 套明暗配色、三種玻璃材質，背景與動效可調，零執行時依賴。",
        "category": "介面"
      },
      "en": {
        "name": "Bloom Glass Morandi Theme",
        "desc": "Glass Morandi skin for DSH Web: 15 light/dark palettes, three glass materials, adjustable background and motion, zero runtime dependencies.",
        "category": "Interface"
      },
      "ja": {
        "name": "Bloom ガラスモランディテーマ",
        "desc": "DSH Web 向けガラス調モランディスキン：15 組の明暗配色、3 種のガラス素材、背景と動きを調整可能、ランタイム依存ゼロ。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "Bloom 글래스 모란디 테마",
        "desc": "DSH 웹용 글래스 모란디 스킨: 15개 라이트/다크 배색, 3가지 글래스 재질, 배경·모션 조절, 런타임 의존성 없음.",
        "category": "인터페이스"
      }
    }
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
    "spec": "https://github.com/kingOfSoySauce/dsh-skin-market/archive/356ca7bb7f11336cd571217d6f97cb5725da60cf.tar.gz",
    "i18n": {
      "hk": {
        "name": "皮膚市場 · 皮膚桌寵開屏動畫",
        "desc": "抖音熱門：DSH 原生皮膚市場與生命週期管理，裝開屏動畫、界面皮膚、桌寵外觀都在這裏。",
        "category": "界面"
      },
      "tw": {
        "name": "皮膚市場 · 皮膚桌寵開屏動畫",
        "desc": "抖音熱門：DSH 原生皮膚市場與生命週期管理，裝開屏動畫、介面皮膚、桌寵外觀都在這裡。",
        "category": "介面"
      },
      "en": {
        "name": "Skin Market · Skins, Pets & Splash",
        "desc": "Douyin pick: native DSH skin market and lifecycle manager for splash animations, UI skins and desktop pet looks.",
        "category": "Interface"
      },
      "ja": {
        "name": "スキン市場 · スキン・ペット・起動画面",
        "desc": "抖音で人気：DSH ネイティブのスキン市場とライフサイクル管理。起動アニメ、UI スキン、デスクトップペットの見た目をまとめて導入。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "스킨 마켓 · 스킨, 펫, 시작 화면",
        "desc": "더우인 인기: DSH 네이티브 스킨 마켓과 수명 주기 관리. 시작 애니메이션, UI 스킨, 데스크톱 펫 외형을 여기서 설치.",
        "category": "인터페이스"
      }
    }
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
    "spec": "https://github.com/Nagi-ovo/dsh-visualize/archive/fd9babfcf5b7cfdeb71c736fd474de6d191b621f.tar.gz",
    "i18n": {
      "hk": {
        "name": "dsh-visualize 回答內可視化",
        "desc": "讓模型把回答渲染成可交互的 HTML 片段，做成內聯可視化卡片和演示。",
        "category": "可視化"
      },
      "tw": {
        "name": "dsh-visualize 回答內視覺化",
        "desc": "讓模型把回答渲染成可互動的 HTML 片段，做成內聯視覺化卡片和演示。",
        "category": "視覺化"
      },
      "en": {
        "name": "dsh-visualize Inline Visualizations",
        "desc": "Lets the model render answers as interactive HTML fragments, shown as inline visualization cards and demos.",
        "category": "Visualization"
      },
      "ja": {
        "name": "dsh-visualize 回答内の可視化",
        "desc": "モデルが回答をインタラクティブな HTML 断片として描画し、インラインの可視化カードやデモにします。",
        "category": "可視化"
      },
      "ko": {
        "name": "dsh-visualize 답변 내 시각화",
        "desc": "모델이 답변을 상호작용 HTML 조각으로 렌더링해 인라인 시각화 카드와 데모로 보여줍니다.",
        "category": "시각화"
      }
    }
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
    "spec": "https://github.com/awesome-dsh-plugin/dsh-find-plugin/archive/afce1cd43f98b8a8b02e4a35cd6a65d6444de412.tar.gz",
    "i18n": {
      "hk": {
        "name": "找插件 · dsh-find-plugin",
        "desc": "在 DSH 裏直接找插件：實時搜索 GitHub 上的 dsh-plugin 主題倉庫並按星標排序。",
        "category": "工具"
      },
      "tw": {
        "name": "找外掛 · dsh-find-plugin",
        "desc": "在 DSH 裡直接找外掛：實時搜尋 GitHub 上的 dsh-plugin 主題倉庫並按星標排序。",
        "category": "工具"
      },
      "en": {
        "name": "Find Plugin · dsh-find-plugin",
        "desc": "Find plugins directly in DSH: live-search GitHub dsh-plugin topic repos sorted by stars.",
        "category": "Tools"
      },
      "ja": {
        "name": "プラグイン検索 · dsh-find-plugin",
        "desc": "DSH 内でプラグインを直接検索：GitHub の dsh-plugin トピックリポジトリをリアルタイム検索し、スター順に表示。",
        "category": "ツール"
      },
      "ko": {
        "name": "플러그인 찾기 · dsh-find-plugin",
        "desc": "DSH에서 플러그인을 바로 찾기: GitHub dsh-plugin 토픽 저장소를 실시간 검색하고 스타 순으로 정렬.",
        "category": "도구"
      }
    }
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
    "spec": "https://github.com/regrevia/dsh-unlag/archive/ac3a2bd2108ed93745e7129e9a8e3da85180a57e.tar.gz",
    "i18n": {
      "hk": {
        "name": "dsh-unlag 不用重啓原地刷新",
        "desc": "DSH 桌面端自帶的刷新按鈕：改插件不用重啓，開久了卡了也能點一下，正在進行的會話不受影響。",
        "category": "效率"
      },
      "tw": {
        "name": "dsh-unlag 不用重啟原地重新整理",
        "desc": "DSH 桌面端自帶的重新整理按鈕：改外掛不用重啟，開久了卡了也能點一下，正在進行的會話不受影響。",
        "category": "效率"
      },
      "en": {
        "name": "dsh-unlag · Reload Without Restart",
        "desc": "A built-in refresh button for DSH Desktop: reload after plugin changes without restarting, and refresh when it gets sluggish without affecting active sessions.",
        "category": "Productivity"
      },
      "ja": {
        "name": "dsh-unlag 再起動なしでリロード",
        "desc": "DSH デスクトップ内蔵の更新ボタン：プラグイン変更後に再起動不要で反映し、長時間使って重くなったらクリック一つ。進行中の会話に影響しません。",
        "category": "効率"
      },
      "ko": {
        "name": "dsh-unlag · 재시작 없이 새로고침",
        "desc": "DSH 데스크톱 내장 새로고침 버튼: 플러그인 변경 후 재시작 없이 반영하고, 오래 써서 느려지면 한 번 클릭. 진행 중인 세션에는 영향 없음.",
        "category": "생산성"
      }
    }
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
    "spec": "https://github.com/JingYu-er/dsh-stm32/archive/5b2a970858b77d1d772ca9cb641d389c6abbdb6b.tar.gz",
    "i18n": {
      "hk": {
        "name": "dsh-firmware · STM32 開發鏈路",
        "desc": "抖音作者自薦：把 STM32 開發接進 DSH，支持環境探測、生成工程、寫代碼、編譯、燒錄、調試與實時觀測。",
        "category": "開發"
      },
      "tw": {
        "name": "dsh-firmware · STM32 開發鏈路",
        "desc": "抖音作者自薦：把 STM32 開發接進 DSH，支援環境探測、生成工程、寫程式碼、編譯、燒錄、除錯與實時觀測。",
        "category": "開發"
      },
      "en": {
        "name": "dsh-firmware · STM32 Development Pipeline",
        "desc": "Douyin author pick: brings STM32 development into DSH with environment check, project generation, coding, build, flashing, debugging and live monitoring.",
        "category": "Dev"
      },
      "ja": {
        "name": "dsh-firmware · STM32 開発パイプライン",
        "desc": "抖音の作者おすすめ：STM32 開発を DSH に統合。環境検出、プロジェクト生成、コーディング、ビルド、書き込み、デバッグ、リアルタイム観測に対応。",
        "category": "開発"
      },
      "ko": {
        "name": "dsh-firmware · STM32 개발 파이프라인",
        "desc": "더우인 작성자 추천: STM32 개발을 DSH에 통합. 환경 점검, 프로젝트 생성, 코딩, 빌드, 플래싱, 디버깅, 실시간 관측 지원.",
        "category": "개발"
      }
    }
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
    "spec": "https://github.com/KyoMio/dsh-zen-remote/archive/2472f1f87397a3728b0ca4f967d7c325e3ba3387.tar.gz",
    "i18n": {
      "hk": {
        "name": "Zen Remote 加密組網遠程",
        "desc": "加密點對點組網連接多台 DSH 電腦，支持手機 PWA 遠程操控、鎖屏 Web Push 推送和主機/客户端會話共享。",
        "category": "遠程"
      },
      "tw": {
        "name": "Zen Remote 加密組網遠端",
        "desc": "加密點對點組網連線多臺 DSH 電腦，支援手機 PWA 遠端操控、鎖屏 Web Push 推送和主機/客戶端會話共享。",
        "category": "遠端"
      },
      "en": {
        "name": "Zen Remote Encrypted Mesh",
        "desc": "Encrypted peer-to-peer mesh connecting multiple DSH computers, with mobile PWA remote control, lock-screen Web Push and host/client session sharing.",
        "category": "Remote"
      },
      "ja": {
        "name": "Zen Remote 暗号化メッシュリモート",
        "desc": "複数の DSH PC を暗号化 P2P メッシュで接続。スマホ PWA 遠隔操作、ロック画面 Web Push、ホスト/クライアント間のセッション共有に対応。",
        "category": "リモート"
      },
      "ko": {
        "name": "Zen Remote 암호화 메시 원격",
        "desc": "여러 DSH PC를 암호화 P2P 메시로 연결. 모바일 PWA 원격 조작, 잠금 화면 Web Push, 호스트/클라이언트 세션 공유 지원.",
        "category": "원격"
      }
    }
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
    "spec": "https://github.com/blueziii/dsh-mc-agent/archive/af7ea21d203e3d975b3e7a99152a35561e813e1a.tar.gz",
    "i18n": {
      "hk": {
        "name": "Minecraft Agent · 讓 DSH 自己玩 MC",
        "desc": "抖音熱門：讓 DSH 真的加入 Minecraft 服務器遊玩，有自己的遊戲角色，能探索、挖礦、合成、打怪和建造。",
        "category": "遊戲"
      },
      "tw": {
        "name": "Minecraft Agent · 讓 DSH 自己玩 MC",
        "desc": "抖音熱門：讓 DSH 真的加入 Minecraft 伺服器遊玩，有自己的遊戲角色，能探索、挖礦、合成、打怪和建造。",
        "category": "遊戲"
      },
      "en": {
        "name": "Minecraft Agent · Let DSH Play MC",
        "desc": "Douyin pick: lets DSH really join a Minecraft server with its own character that can explore, mine, craft, fight mobs and build.",
        "category": "Games"
      },
      "ja": {
        "name": "Minecraft Agent · DSH が MC をプレイ",
        "desc": "抖音で人気：DSH が Minecraft サーバーに参加し、自分のキャラクターで探索、採掘、クラフト、戦闘、建築を行います。",
        "category": "ゲーム"
      },
      "ko": {
        "name": "Minecraft Agent · DSH가 MC 플레이",
        "desc": "더우인 인기: DSH가 Minecraft 서버에 실제로 참여해 자기 캐릭터로 탐험, 채굴, 제작, 몬스터 사냥, 건설을 합니다.",
        "category": "게임"
      }
    }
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
    "spec": "https://github.com/Bosaiting/dsh-process-tree/archive/15e17b2698947ae0dee9e0cb664268b37caa034f.tar.gz",
    "i18n": {
      "hk": {
        "name": "過程樹 · 工具調用樹形展示",
        "desc": "B站作者自薦：給過程區的工具調用畫樹形連接線，嵌套調用分叉、完成長葉、出錯變紅，三種風格可選。",
        "category": "界面"
      },
      "tw": {
        "name": "過程樹 · 工具呼叫樹形展示",
        "desc": "B站作者自薦：給過程區的工具呼叫畫樹形連線線，巢狀呼叫分叉、完成長葉、出錯變紅，三種風格可選。",
        "category": "介面"
      },
      "en": {
        "name": "Process Tree · Tree View of Tool Calls",
        "desc": "Bilibili author pick: draws tree lines for tool calls in the process area — nested calls branch out, completed steps grow leaves, errors turn red; three styles.",
        "category": "Interface"
      },
      "ja": {
        "name": "プロセスツリー · ツール呼び出しをツリー表示",
        "desc": "B站の作者おすすめ：プロセス領域のツール呼び出しにツリー線を描画。ネスト呼び出しは分岐し、完了で葉が生え、エラーは赤に。3 スタイル選択可。",
        "category": "インターフェース"
      },
      "ko": {
        "name": "프로세스 트리 · 도구 호출 트리 표시",
        "desc": "B站 작성자 추천: 프로세스 영역의 도구 호출에 트리 연결선을 그림. 중첩 호출은 가지치고 완료되면 잎이 나고 오류는 빨간색. 3가지 스타일 선택.",
        "category": "인터페이스"
      }
    }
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
    "spec": "https://github.com/shiyan688/dsh-novel-craft/archive/efd97980b5fc75fb53e7fdcf3c76637e038e5fff.tar.gz",
    "i18n": {
      "hk": {
        "name": "小説創作工作台",
        "desc": "抽卡式作者選段蒸餾成作者偏好檔案，帶章節看板、每章寫作包、批註微調、賬目和情節體檢。",
        "category": "創作"
      },
      "tw": {
        "name": "小說創作工作臺",
        "desc": "抽卡式作者選段蒸餾成作者偏好檔案，帶章節看板、每章寫作包、批註微調、賬目和情節體檢。",
        "category": "創作"
      },
      "en": {
        "name": "Novel Writing Workbench",
        "desc": "Card-draw style excerpt selection distilled into an author preference profile, with chapter board, per-chapter writing pack, annotation tweaks, ledger and plot checkup.",
        "category": "Writing"
      },
      "ja": {
        "name": "小説執筆ワークベンチ",
        "desc": "カード引き式の作者抜粋を作者好みプロファイルに蒸留。章ボード、章ごとの執筆パック、注釈での微調整、収支管理、プロット点検を搭載。",
        "category": "創作"
      },
      "ko": {
        "name": "소설 창작 워크벤치",
        "desc": "카드 뽑기식 작가 발췌를 작가 취향 프로필로 증류. 챕터 보드, 챕터별 집필 팩, 주석 미세 조정, 장부, 플롯 점검 포함.",
        "category": "창작"
      }
    }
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
    "spec": "https://github.com/mcdottok/dsh-vscode-connect/archive/8695ab547f5e8f0ec0f006dd8cbef62bc9f29208.tar.gz",
    "i18n": {
      "hk": {
        "name": "VS Code 雙端接續會話插件",
        "desc": "B站作者自薦：配合 VS Code 擴展 DSH Coding Agent 使用，桌面端和 VS Code 雙向實時同步同一個會話。",
        "category": "連接"
      },
      "tw": {
        "name": "VS Code 雙端接續會話外掛",
        "desc": "B站作者自薦：配合 VS Code 擴充套件 DSH Coding Agent 使用，桌面端和 VS Code 雙向實時同步同一個會話。",
        "category": "連線"
      },
      "en": {
        "name": "VS Code Session Continuity Plugin",
        "desc": "Bilibili author pick: works with the VS Code extension DSH Coding Agent to sync the same session bidirectionally in real time between desktop and VS Code.",
        "category": "Connection"
      },
      "ja": {
        "name": "VS Code 両端セッション継続プラグイン",
        "desc": "B站の作者おすすめ：VS Code 拡張 DSH Coding Agent と組み合わせ、デスクトップと VS Code で同じセッションを双方向リアルタイム同期。",
        "category": "接続"
      },
      "ko": {
        "name": "VS Code 양방향 세션 연결 플러그인",
        "desc": "B站 작성자 추천: VS Code 확장 DSH Coding Agent와 함께 사용해 데스크톱과 VS Code에서 같은 세션을 양방향 실시간 동기화.",
        "category": "연결"
      }
    }
  },
  {
    "id": "dsh-gallery",
    "name": "产出台画廊 · 图片视频实时看",
    "author": "Hope2023Dcr",
    "repo": "https://github.com/Hope2023Dcr/dsh-gallery",
    "category": "设计",
    "stars": 3,
    "version": "1.7.8",
    "pkg": "dsh-gallery",
    "desc": "B站作者自荐：把产出目录变成右侧实时画廊，图片/文件/音视频一生成就出现，还能在图上圈选批注让助手接着改。",
    "spec": "https://github.com/Hope2023Dcr/dsh-gallery/archive/a67f52f0d451c50f78da49a0ec3b7cbd1c523b65.tar.gz",
    "i18n": {
      "hk": {
        "name": "產出台畫廊 · 圖片視頻實時看",
        "desc": "B站作者自薦：把產出目錄變成右側實時畫廊，圖片/文件/音視頻一生成就出現，還能在圖上圈選批註讓助手接着改。",
        "category": "設計"
      },
      "tw": {
        "name": "產出臺畫廊 · 圖片影片實時看",
        "desc": "B站作者自薦：把產出目錄變成右側實時畫廊，圖片/檔案/音影片一生成就出現，還能在圖上圈選批註讓助手接著改。",
        "category": "設計"
      },
      "en": {
        "name": "Output Gallery · Live Images & Video",
        "desc": "Bilibili author pick: turns the output folder into a live right-side gallery — images/files/audio/video appear as generated; circle areas on an image to annotate for the assistant to revise.",
        "category": "Design"
      },
      "ja": {
        "name": "産出ギャラリー · 画像と動画をリアルタイム表示",
        "desc": "B站の作者おすすめ：出力フォルダーを右側のリアルタイムギャラリーに。画像・ファイル・音声・動画が生成されるとすぐ表示され、画像上に範囲を描いて注釈を付けるとアシスタントが続けて修正。",
        "category": "デザイン"
      },
      "ko": {
        "name": "산출 갤러리 · 이미지·영상 실시간 보기",
        "desc": "B站 작성자 추천: 출력 폴더를 오른쪽 실시간 갤러리로 만듦. 이미지·파일·오디오·비디오가 생성되자마자 표시되고, 이미지에 영역을 그려 주석을 달면 어시스턴트가 이어서 수정.",
        "category": "디자인"
      }
    }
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
    const text = [it.id, it.name, it.desc, it.category, it.kind, JSON.stringify(it.i18n || {})].join(' ');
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
      const plain = {};
      for (const lang of ['hk', 'tw', 'en', 'ja', 'ko']) {
        const m = r.i18n && r.i18n[lang];
        if (!m || typeof m !== 'object') continue;
        const o = {
          name: String(m.name || '').trim().slice(0, 160),
          desc: String(m.desc || '').trim().slice(0, 600),
          category: String(m.category || '').trim().slice(0, 60)
        };
        if (o.name || o.desc || o.category) plain[lang] = o;
      }
      out.push({
        id, name,
        author: String(r.author || '').trim(),
        repo: String(r.repo || '').trim(),
        category: String(r.category || '').trim(),
        stars: Number(r.stars) || 0,
        version: String(r.version || '').trim(),
        pkg: String(r.pkg || '').trim(),
        desc: String(r.desc || '').trim(),
        spec,
        i18n: plain
      });
    }
    return out;
  }
  function langCode() {
    try { return (window.I18N && window.I18N.code) || 'zh'; } catch (e) { return 'zh'; }
  }
  function loc(it) {
    const m = it && it.i18n && it.i18n[langCode()];
    return {
      name: (m && m.name) || it.name || '',
      desc: (m && m.desc) || it.desc || '',
      category: (m && m.category) || it.category || ''
    };
  }
  function fmtStars(n) {
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n || 0);
  }
  function canonical(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }
  function b64bytes(str) {
    const bin = atob(String(str || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function verifyPayload(payload, sig) {
    try {
      if (!window.nacl || !nacl.sign || !nacl.sign.detached) return false;
      const sigB = b64bytes(sig);
      if (sigB.length !== 64) return false;
      const pubAll = b64bytes(PUBLIC_KEY_B64);
      const pub = pubAll.slice(pubAll.length - 32);
      return nacl.sign.detached.verify(new TextEncoder().encode(canonical(payload)), sigB, pub);
    } catch (e) { return false; }
  }
  function verCmp(a, b) {
    const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
    return 0;
  }
  function acceptPayload(p) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.items)) return false;
    if (p.schema && Number(p.schema) > 2) return false;
    if (p.min_version) {
      const cur = window.XY_APP_VERSION || '0.0.0';
      if (verCmp(cur, p.min_version) < 0) return false;
    }
    return true;
  }
  function mergeBuiltin(list) {
    const byId = {};
    for (const b of BUILTIN) byId[b.id] = b;
    return list.map(x => {
      const b = byId[x.id];
      if (!b || !b.i18n) return x;
      if (!x.i18n || !Object.keys(x.i18n).length) x.i18n = b.i18n;
      return x;
    });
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
      if (raw.length > MAX_REMOTE_BYTES) return;
      const o = JSON.parse(raw);
      // 只认发布机 Ed25519 签名过的缓存；旧的不带签名的缓存直接丢弃
      if (!o || !o.payload || typeof o.sig !== 'string' || !verifyPayload(o.payload, o.sig) || !acceptPayload(o.payload)) return;
      const list = mergeBuiltin(clean(o.payload.items));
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
      return [it.name, it.desc, it.author, it.repo, it.category, it.id, it.pkg, JSON.stringify(it.i18n || {})].join(' ').toLowerCase().includes(kw);
    });
    const used = readUsed();
    box.innerHTML = list.map(it => {
      const isBusy = !!busy[it.id];
      const v = loc(it);
      const label = isBusy ? T('正在安装…') : (used[it.id] && dest() ? T('再装一次') : btnInstallText());
      return '<div class="mkt-card" data-id="' + esc(it.id) + '">' +
        '<div class="mkt-head"><div class="mkt-title"><b>' + esc(v.name) + '</b>' +
          (v.category ? '<span class="mkt-cat">' + esc(v.category) + '</span>' : '') +
        '</div><span class="mkt-stars">★ ' + esc(fmtStars(it.stars)) + '</span></div>' +
        '<div class="mkt-repo">GitHub · ' + esc(it.repo.replace('https://github.com/', '')) + '</div>' +
        '<div class="mkt-desc">' + esc(v.desc) + '</div>' +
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
        if (!r || r.status !== 200 || !r.text || String(r.text).length > MAX_REMOTE_BYTES) continue;
        const o = JSON.parse(r.text);
        // 拉回来先验签：签名不对或内容被改，当没收到，继续试下一个镜像；都不行就留内置清单
        if (!o || !o.payload || typeof o.sig !== 'string' || !verifyPayload(o.payload, o.sig) || !acceptPayload(o.payload)) continue;
        const list = mergeBuiltin(clean(o.payload.items));
        if (!list.length) continue;
        items = list;
        source = 'remote';
        saveCache({ payload: o.payload, sig: o.sig, fetchedAt: Date.now() });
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
    setState('正在交给 {0} 安装「{1}」…', [dest() || 'DSH/DSHA', loc(it).name], false);
    let r;
    try {
      r = await window.Bridge.installDshPlugin(it.spec, it.pkg || it.id, it.version || '');
    } catch (e) {
      r = { ok: false, code: 'ERROR', msg: String(e && e.message || e) };
    }
    busy[id] = 0;
    if (r && r.ok) {
      markUsed(id, true);
      setState('已发送给 {0} 安装：{1}', [dest() || 'DSH/DSHA', loc(it).name], false);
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
