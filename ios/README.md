# 小鱼陪你打游戏 · iOS 版

网页桌宠 + 原生外壳。界面、语言、对话逻辑和 Windows / 安卓版完全共用 `shared/www`，原生层只补 iOS 拿不到的能力：发 HTTP、取本机局域网 IP、系统通知、打开外部链接。

## 需要什么

- 一台 Mac（macOS 13+），装 Xcode 15 或更新（App Store 免费）
- iPhone / iPad 一根数据线，或同一 Wi-Fi 下无线调试
- 一个 Apple ID（免费签名 7 天有效，到期重新 Run 一次即可）

## 三步装上手机

```bash
bash ios/sync-www.sh              # 把最新前端同步进工程
open ios/XiaoyuPet.xcodeproj      # 打开 Xcode
```

在 Xcode 里：

1. 选中左侧 `XiaoyuPet` 工程 → `Signing & Capabilities`
2. `Team` 选自己的 Apple ID（没有就 Add an Account）
3. `Bundle Identifier` 改成唯一值，例如 `com.你的名字.xiaoyupet`
4. 顶部选自己的 iPhone，点 ▶ Run

第一次装到手机后，去 `设置 → 通用 → VPN 与设备管理` 信任自己的开发者证书，再回桌面打开「小鱼陪你打游戏」。

命令行编译（可选）：

```bash
TEAM=你的TeamID bash ios/build.sh     # 出 archive
bash ios/build.sh                     # 只做无签名编译检查
```

## 和桌面版的差别

| 能力 | iOS 版 |
|---|---|
| 界面 / 五语切换 / 搜索四引擎 / 关于页 | 与桌面版同一份 `shared/www`，完全一致 |
| 拖动、甩抛、点它说话 | 页面内拖动（不移动系统窗口），手感与安卓悬浮模式同源 |
| 朗读 | 走系统语音（`speechSynthesis`），中文音色由 iOS 自带，无需下载模型 |
| 发请求 / 连自己电脑的 DSH | 通过原生 `URLSession` 代发，避开 `file://` 的跨域限制；已在 Info.plist 放开局域网与 ATS |
| 麦克风语音输入 | 暂未接入（`SFSpeechRecognizer` 需要额外授权流程），用打字对话 |
| 托盘 / 悬浮窗 / 开机自启 | iOS 没有这些概念，对应按钮会静默跳过 |

## 代码结构

```
ios/
├─ XiaoyuPet.xcodeproj/          工程（Xcode 15 格式，可直接打开）
├─ XiaoyuPet/
│  ├─ App.swift                  @main 入口
│  ├─ RootView.swift             SwiftUI ↔ UIKit 桥
│  ├─ PetViewController.swift    全屏 WKWebView，加载 www，关滚动/长按菜单
│  ├─ Bridge.swift               postMessage 桥 + URLSession + 局域网 IP + 通知
│  ├─ Info.plist                 权限文案、ATS、竖屏、隐藏状态栏
│  ├─ Assets.xcassets/           AppIcon（1024 由 shared/www/assets/icon.png 生成）
│  └─ www/                       由 sync-www.sh 从 shared/www 拷入，勿手改
├─ sync-www.sh
└─ build.sh
```

网页侧不需要为 iOS 写分支：`Bridge.swift` 注入的 `window.NativeBridge` 形状与桌面端 preload 一致，`js/bridge.js` 直接复用。

## 已知限制

- 必须自己签名编译，本仓库不提供 `.ipa`（需要 Apple 开发者账号导出，且免费证书只有 7 天）。
- 未在 App Store 上架，也没有公证；只用于自己和朋友的设备。
- 语音输入、直播弹幕桥、内置浏览器标签页在 iOS 上不可用（前者要额外授权，后两者 iOS 没有对应窗口模型）。
