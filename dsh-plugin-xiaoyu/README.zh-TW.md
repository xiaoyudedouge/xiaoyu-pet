# dsh-xiaoyu-plugin

[简体中文](README.md) | [繁體中文（HK）](README.zh-HK.md) | **繁體中文（TW）** | [English](README.en.md) | [日本語](README.ja.md)

把「小魚陪你打遊戲」這隻桌寵，接上你自己的 DSH / DeepSeek / Ollama。

它是一個 **DSH 組合包（bundle）**：裝進 DSH 之後，會在固定埠開一個 OpenAI 相容服務，
桌寵靠 `/pet/info` 自動發現它，不用你填位址、填 Key、猜埠號。

```
小魚 App  ──自動發現──▶  dsh-xiaoyu-plugin :8000  ──▶  DSH / DeepSeek / Ollama
（Windows / 安卓）        （就是本倉庫，零依賴）        （任何 OpenAI 相容服務）
```

## 為什麼 v1.x 裝不上

v1.x 是純 Python 的獨立服務，倉庫裡沒有 `package.json`，DSH 裝外掛時解析不到 `dsh.bundle`，會報
`dsh: cannot resolve profile bundle "dsh-xiaoyu-plugin"`。

**v2.0.0 起根目錄就是標準 npm 套件**（`package.json` + `dsh.bundle` + `cordis.patch.yml` + `index.js`），
外掛頁直接填倉庫位址就能裝。原本的 Python 版移到 [`python/`](python/)，仍可單獨跑。

## 裝法一：裝進 DSH（推薦）

**介面裡裝** —— 外掛 → 新增外掛 → Git 倉庫：

```
https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin
```

**命令列裝**

```bash
dsh plugin --profile web add github:xiaoyudedouge/dsh-xiaoyu-plugin
```

裝完確認一下：

```bash
dsh --profile web --dump-config | grep xiaoyu   # 能看到 `# == dsh-xiaoyu-plugin` 這一層
```

桌面端要裝到 `desktop` profile，把 `--profile web` 換成 `--profile desktop`（裝之前先把桌面端完全結束）。

> 本倉庫是純 JavaScript，沒有 `prepare` 建置腳本、沒有 npm 依賴，
> 所以不會觸發 pnpm 的 `allowBuilds` 授權，裝上就能用。

## 裝法二：不裝 DSH，單獨跑

有 Node 18+ 就行：

```bash
git clone https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin
cd dsh-xiaoyu-plugin
node index.js
# [xiaoyu] v2.x 在 http://0.0.0.0:8000 上跑著（本機所有網卡）
```

然後用手機 App「大腦」頁點「識別電腦 DSH」，或在瀏覽器打開 `http://電腦IP:8000` 看狀態頁。

## 版本對照：外掛 ↔ 客戶端

同一個發布批次裡，外掛和桌寵客戶端要配對升級。外掛配哪個客戶端，只認 `package.json` 裡的
`xiaoyu.clientVersion`，`/pet/info` 和 `/health` 都會原樣回出來（欄位 `client_version`），
客戶端「關於」頁拿自己的版本一比就知道有沒有落後。

| 外掛版本 | 配套客戶端 | 說明 |
|---|---|---|
| 2.3.35 | 2.9.12 | 見 CHANGELOG —— 2.3.35 條目（介面零改動、版本跟隨；客戶端 2.9.12：安卓懸浮窗拖曳方向/65% 尺寸/橫向旋轉；語言選項國旗與 English 提醒；點穿與其他點擊閃退、清後臺修復；外掛市場巡檢同步 7 個外掛並重新簽章；離線版顯示 `Offline Ver-2.9.12`） |
| 2.3.34 | 2.9.11 | 見 CHANGELOG —— 2.3.34 條目（介面零改動、版本跟隨；客戶端 2.9.11：修復安卓桌面懸浮窗疊在主介面、顯示完整 App 介面和拖不動的問題——懸浮窗只顯示透明桌寵與氣泡，觸控拖曳走原生視窗移動；外掛市集清單巡檢同步 18 個外掛新版並重新簽名；離線版顯示 `Offline Ver-2.9.11`） |
| 2.3.33 | 2.9.10 | 見 CHANGELOG —— 2.3.33 條目（介面零改動、版本跟隨；客戶端 2.9.10：外掛市集清單 Ed25519 簽名＋驗簽，驗不過退回內建清單；68 個外掛六語翻譯；離線版顯示 `Offline Ver-2.9.10`） |
| 2.3.32 | 2.9.9 | 見 CHANGELOG —— 2.3.32 條目（介面零改動、版本跟隨；客戶端 2.9.9：外掛市集 68 個外掛的名稱/分類/說明補齊六種語言，離線版顯示 `Offline Ver-2.9.9`） |
|---|---|---|
| 2.3.31 | 2.9.8 | 見 CHANGELOG —— 2.3.31 條目（介面零改動、版本跟隨；客戶端 2.9.8：外掛市集擴充到 68 個 GitHub DSH 外掛並收錄抖音/B 站熱門外掛；離線版顯示 `Offline Ver-2.9.8`） |
| 2.3.25 | 2.9.2 | 見 CHANGELOG —— 2.3.25 條目（外掛介面零改動、版本跟隨；客戶端 2.9.2：測試連線自動找回本機/同網段外掛並帶 token、自動找 DSH 修正區網位址、拖曳邊界按人物本體算恢復橫向拖曳、測試文案多語言） |
| 2.3.29 | 2.9.6 | 見 CHANGELOG —— 2.3.29 條目（介面零改動、版本跟隨；用戶端 2.9.6：「公益」分頁改名「藍鯨守護計劃·護航」六語同步；離線版版本號顯示為 `Offline Ver-2.9.6`） |
| 2.3.28 | 2.9.5 | 見 CHANGELOG —— 2.3.28 條目（介面零改動、版本跟隨；用戶端 2.9.5：標準版/離線版改為兩個獨立應用可同時安裝；修本地小模型「只會說一」/複讀，啟動改 `--reasoning off`） |
| 2.3.27 | 2.9.4 | 見 CHANGELOG —— 2.3.27 條目（介面零改動、版本跟隨；客戶端 2.9.4：新增「離線版」安裝包，Qwen3-0.6B / 1.7B 兩檔模型隨離線版自帶不用下載，標準版保持小體積、介面自動標註版本） |
| 2.3.26 | 2.9.3 | 見 CHANGELOG —— 2.3.26 條目（介面零改動、版本跟隨；用戶端 2.9.3：內建本地小模型 Qwen3-0.6B 極速 / Qwen3-1.7B 好一點兩檔、預設關思考、Android arm64-v8a + Windows + Linux 三端帶引擎、介面標註本地模型） |
| 2.3.24 | 2.9.1 | 見 CHANGELOG —— 2.3.24 條目（狀態頁顯示 token + 複製按鈕、跨站／隧道隱藏、`/pet/info` 加 `auth_required`；用戶端 2.9.1：401 自動取 token 重試、節日皮膚連續輪播、動作名六語補齊、修切語言殘留日文、桌寵不出介面） |
| 2.3.23 | 2.9.0 | 見 CHANGELOG —— 2.3.23 條目（預設只聽 127.0.0.1、空 token 自動產生、配對帶 token；用戶端 2.9.0：動作中文名、節日多動作輪換、天氣特效、版本號單一來源） |
| 2.3.22 | 2.8.9 | 見 CHANGELOG —— 2.3.22 條目（介面零改動；用戶端 2.8.9：節日皮膚改「播一遍歇一會」不再死循環、隨機／點擊動作不連抽同一個、修切狀態藏動畫） |
| 2.3.21 | 2.8.8 | 見 CHANGELOG —— 2.3.21 條目（介面零改動；用戶端 2.8.8：節日皮膚改播 dsh-pet 原動畫、皮膚生效時收起 emoji 貼紙、聆聽條 5 秒自動收起、無障礙提示按需彈） |
| 2.3.20 | 2.8.7 | 見 CHANGELOG —— 2.3.20 條目（介面零改動；用戶端 2.8.7：公益清單遠端簽章拉取、防篡改／防投毒、公益平台依地區推薦（可選定位權限）、13 張節日限定皮膚、韓語介面、修退背景回來動不了） |
| 2.3.19 | 2.8.6 | 見 CHANGELOG —— 2.3.19 條目（介面零改動；客戶端 2.8.6 修點擊失效/重複觸發、修跳舞動作、新增公益標籤頁） |
| 2.3.18 | 2.8.5 | 見 CHANGELOG —— 2.3.18 條目（介面零改動；客戶端 2.8.5 下拉關閉/刷新、節日頭飾、語音打字點播動作、拖拽甩飛） |
| 2.3.17 | 2.8.4 | 見 CHANGELOG —— 2.3.17 條目（介面零改動；客戶端 2.8.4 UI 過渡統一 HyperOS4 弱回彈風格） |
| 2.3.16 | 2.8.3 | 見 CHANGELOG —— 2.3.16 條目（介面零改動；客戶端 2.8.3 修桌寵重影） |
| 2.3.15 | 2.8.2 | 見 CHANGELOG —— 2.3.15 條目（介面零改動；客戶端 2.8.2 接回全套動作動畫、右鍵級聯選單、節日聯動，新增 Linux 版） |
| 2.3.10 | 2.7.8 | 見 CHANGELOG —— 2.3.10 條目（面板左右滑動切頁、下拉重新整理、桌寵拖到任意位置） |
| 2.3.11 | 2.7.9 | 見 CHANGELOG —— 2.3.11 條目（滑動切頁過渡動畫重做、方向修正、中文下拉提示修復、串流兜底不再出現 null 氣泡） |
| 2.3.14 | 2.8.1 | 見 CHANGELOG —— 2.3.14 條目（介面零改動；客戶端 2.8.1 修點擊氣泡只顯示 null） |
| 2.3.13 | 2.8.0 | 見 CHANGELOG —— 2.3.13 條目（介面零改動；客戶端 2.8.0 將節日皮膚 + 重力感應抬成主版本） |
| 2.3.12 | 2.7.10 | 見 CHANGELOG —— 2.3.12 條目（介面零改動；配套客戶端修 `body` 初始化報錯與 `/api/chat` 路徑拼錯，新增節日限定介面 / 農曆節日換算 / 讀手機日曆 / 重力感應） |
| 2.3.9 | 2.7.7 | 見 CHANGELOG —— 2.3.9 條目（修「選對話」彈層的「收起 ×」；取消 macOS 與 iOS 兩版） |
| 2.3.8 | 2.7.6 | 見 CHANGELOG —— 2.3.8 條目（客戶端新增 macOS 與 iOS 兩版） |
| 2.3.7 | 2.7.5 | 見 CHANGELOG —— 2.3.7 條目 |
| 2.3.6 | 2.7.4 | 見 CHANGELOG —— 2.3.6 條目 |
| 2.3.5 | 2.7.3 | 介面文字、動態狀態提示、原生系統匣選單 / Android Toast、朗讀音色、模型回覆全部跟隨所選語言（簡 / 繁HK / 繁TW / 日 / 英）；外掛介面零改動 |
| 2.3.4 | 2.7.2 | 客戶端對話下拉折疊探活殘留（十幾條 ping 只留一條）、端點彈層帶「收起 ×」且限高；內建瀏覽器與 Agent 搜尋預設百度；外掛介面零改動 |
| 2.3.3 | 2.7.1 | 客戶端只保留一套形象（dsh-pet 立繪 + 動畫），舊立繪與眨眼圖已從包內移除；外掛介面零改動 |
| 2.3.2 | 2.7.0 | 客戶端拆出繁體中文（HK）／（TW）五語、拖曳手感對齊 dsh-pet、右下角拖曳改大小；外掛介面零改動 |
| 2.3.1 | 2.6.0 | 客戶端介面加繁體中文／日本語、「本魚原聲」音色；外掛介面零改動，只跟版本與文件 |
| 2.3.0 | 2.5.0 | 換上專案自有原聲素材；外掛介面零改動 |
| 2.2.9 | 2.4.10 | 探活請求不再建會話（`X-No-Store`）；對話列表隱藏空會話、同名去重 |
| 2.2.8 | 2.4.9 | `/pet/info` 報上游狀態；修區域網路 base、對話識別、端點列表不重新整理 |
| ≤ 2.2.7 | ≤ 2.4.8 | 完整對照表看簡體中文 README |

自己核對版本：

```bash
curl -s http://127.0.0.1:8000/pet/info | grep -o '"version":"[^"]*"\|"client_version":"[^"]*"'
```

## 介面

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET | `/` | 瀏覽器能看的執行狀態頁 |
| GET | `/healthz`、`/pet/ping` | 活著沒 |
| GET | `/pet/info` | **桌寵自動發現用**：`ok` / `name` / `version` / `client_version` / `base` / `model`，不需驗證 |
| GET | `/health` | 連不上時先打這個：版本、`client_version`、執行時間、監聽位址、PID、記憶體、設定檔來源、DSH 對接狀態、通道位址 |
| GET | `/v1/models` | 有上游就代理上游，沒有就報本地預設模型 |
| GET | `/v1/conversations` | 對話列表（優先問 DSH 本體，其次外掛自建；每列帶 `source`） |
| GET | `/v1/conversations/{id}` | 單筆查詢：`title` / `created` / `count` / `source`；查不到回 404 |
| GET | `/v1/dsh-sessions` | 診斷：有沒有進 DSH、認出的會話服務名、拿到幾筆 |
| POST | `/v1/conversations` | 新建對話 `{"title":"..."}` |
| POST | `/v1/chat/completions` | OpenAI 相容；帶 `X-Conversation-Id` 續聊；支援 `stream` |
| POST | `/pet/chat` | 更簡單的入口 `{"text":"...","conversation_id":"..."}` |

對話存在 `~/.xiaoyu-dsh/conversations.json`（80 個會話 × 40 筆），和 Python 版是同一份檔案，換版本不會丟。

### 對話列表從哪來（v2.2.0 起）

外掛跑在 DSH 裡時，`apply(ctx)` 拿到的 `ctx` 上掛著 DSH 的全部服務，`lib/dsh-bridge.js` 會從裡面認出會話服務，
直接呼叫它的唯讀方法要列表 —— 這是正路，不讀本機檔案、不猜格式。

裝好後打開 `http://127.0.0.1:8000/v1/dsh-sessions` 看三件事：

| 回傳 | 含義 |
|---|---|
| `in_dsh: true` + `service: "xxx"` | 對接成功，`count` 就是 DSH 裡的對話數 |
| `in_dsh: true`，`service` 為空 | 進了 DSH 但沒認出服務名，`candidates` 會列出它看到的相關服務 |
| `in_dsh: false` | 外掛是 `node index.js` 單獨跑的，沒有 ctx，讀不到 DSH 會話 |

## 設定

設定按順序找，第一個找到的生效：

1. 環境變數 `XIAOYU_CONFIG` 指向的檔案
2. 目前工作目錄 `config.json`
3. 外掛目錄 `config.json`、`config.local.json`
4. `~/.config/xiaoyu-dsh/config.json`
5. `~/.xiaoyu-dsh/config.json`

從 [`config.example.json`](config.example.json) 複製一份改名 `config.json`：

| 欄位 | 預設值 | 說明 |
|---|---|---|
| `host` | `0.0.0.0` | **`0.0.0.0` 手機才連得上**；只想本機用改 `127.0.0.1` |
| `port` | `8000` | 被佔用會自動往後試 8001、8002… |
| `upstream_base` | `http://127.0.0.1:8080/v1` | 上游 OpenAI 相容位址 |
| `upstream_key` | `""` | 上游 Key；本機 DSH/Ollama 一般留空 |
| `model` | `deepseek-chat` | 預設模型名 |
| `pet_system` | 小魚的設定 | 系統提示詞 |
| `timeout` | `90` | 上游逾時（秒） |
| `auth_token` | `""` | 想給區域網路加把鎖就填；空 = 不驗證 |

幾個常見的 `upstream_base`：

| 上游 | 值 |
|---|---|
| 本機 DSH | `http://127.0.0.1:8080/v1` |
| 本機 Ollama | `http://127.0.0.1:11434/v1` |
| DeepSeek 官方 | `https://api.deepseek.com/v1`（要填 `upstream_key`） |

## 排錯

| 現象 | 原因 |
|---|---|
| `cannot resolve profile bundle "dsh-xiaoyu-plugin"` | 裝的是 v1.x（沒有 `package.json`），升級到 v2.0.0+ |
| 手機連不上，電腦上能打開 | `host` 還是 `127.0.0.1`，改 `0.0.0.0`；再看防火牆有沒有放行 8000 |
| 回的都是「本魚在，但腦子還沒接上」 | `upstream_base` 沒設或連不上，`curl 上游位址/v1/models` 自己驗一下 |
| 埠被佔用 | 會自動 +1，日誌裡會寫換了哪個埠 |

## 開發

```bash
node index.js          # 直接跑
node tests/smoke.mjs   # 冒煙測試：真起服務 + 假上游，把介面全打一遍
```

CI 會跑 Node 18/20/22（Linux）和 20（Windows/macOS），外加 `python/` 那份的測試。

## License

MIT
