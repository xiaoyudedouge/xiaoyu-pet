# dsh-xiaoyu-plugin

[简体中文](README.md) | [繁體中文（HK）](README.zh-HK.md) | [繁體中文（TW）](README.zh-TW.md) | [English](README.en.md) | **日本語**

デスクトップペット「小魚」を、自分の DSH / DeepSeek / Ollama につなぐプラグインです。

**DSH バンドル**として動き、インストールすると固定ポートで OpenAI 互換サービスを立ち上げます。アプリは `/pet/info` で自動検出するので、アドレス・キー・ポートを入力する必要はありません。

```
小魚アプリ  ──自動検出──▶  dsh-xiaoyu-plugin :8000  ──▶  DSH / DeepSeek / Ollama
（Windows / Android）        （本リポジトリ・依存ゼロ）      （OpenAI 互換なら何でも）
```

## v1.x がインストールできない理由

v1.x は `package.json` を持たない Python 単体サービスでした。DSH は `dsh.bundle` を解決できず、
`dsh: cannot resolve profile bundle "dsh-xiaoyu-plugin"` で失敗します。

**v2.0.0 以降、リポジトリ直下が標準の npm パッケージ**（`package.json` + `dsh.bundle` + `cordis.patch.yml` + `index.js`）なので、
プラグイン画面にリポジトリ URL を貼るだけで入ります。旧 Python 版は [`python/`](python/) に残っており、単体でも動きます。

## DSH に入れる（推奨）

**UI から** —— プラグイン → プラグイン追加 → Git リポジトリ：

```
https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin
```

**コマンドラインから**

```bash
dsh plugin --profile web add github:xiaoyudedouge/dsh-xiaoyu-plugin
```

確認：

```bash
dsh --profile web --dump-config | grep xiaoyu   # `# == dsh-xiaoyu-plugin` の層が見えればOK
```

デスクトップ版に入れる場合は `--profile desktop` に置き換えてください（インストール前にデスクトップ版を終了）。

> 本リポジトリは純 JavaScript で、`prepare` ビルドも npm 依存もありません。
> pnpm の `allowBuilds` 許可を求められることなく、そのまま動きます。

## 単体で動かす（DSH なし）

Node 18+ があれば動きます：

```bash
git clone https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin
cd dsh-xiaoyu-plugin
node index.js
# [xiaoyu] http://0.0.0.0:8000 で稼働中（全インターフェース）
```

アプリの「頭脳」タブで「PC の DSH を探す」を押すか、ブラウザで `http://PCのIP:8000` を開くとステータスページが見えます。

## バージョンの対応：プラグイン ↔ クライアント

プラグインとアプリは同じリリース単位で対応します。対応するアプリのバージョンは `package.json` の
`xiaoyu.clientVersion` に書かれ、`/pet/info` と `/health` がそのまま `client_version` として返します。
アプリの「このアプリ」ページで自分のバージョンと比べれば、遅れているか分かります。

| プラグイン | クライアント | 内容 |
|---|---|---|
| 2.3.25 | 2.9.2 | CHANGELOG 参照 —— 2.3.25 項目（プラグイン API 変更なし・版のみ追従。クライアント 2.9.2：接続テストがローカル/LAN のプラグインを自動発見して token 付きで再接続、自動検索の LAN アドレス修正、ドラッグ境界を本体基準に戻し横ドラッグ復活、テスト文言の多言語化） |
| 2.3.27 | 2.9.4 | CHANGELOG の 2.3.27 を参照（インターフェース変更なし・バージョン追従。クライアント 2.9.4：「オフライン版」パッケージを追加、Qwen3-0.6B / 1.7B を同梱しダウンロード不要。標準版は小さいまま、UI が版を自動表示） |
| 2.3.26 | 2.9.3 | CHANGELOG の 2.3.26 を参照（インターフェース変更なし・版のみ追従。クライアント 2.9.3：内蔵ローカル小型モデル Qwen3-0.6B 高速 / Qwen3-1.7B 高品質の 2 段階、既定で思考オフ、Android arm64-v8a + Windows + Linux にエンジン同梱、ローカルモデルと明示） |
| 2.3.24 | 2.9.1 | CHANGELOG 参照 —— 2.3.24（状態ページに token 表示＋コピーボタン、クロスサイト/トンネルでは非表示、`/pet/info` に `auth_required`。クライアント 2.9.1：401 で token 自動取得・再試行、祭りスキン連続ローテーション、動作名 6 言語化、言語切替後の日本語残留修正、ペットが画面外に出ない） |
| 2.3.23 | 2.9.0 | CHANGELOG 参照 —— 2.3.23（既定 127.0.0.1、空 token 自動生成、ペアリングに token 付与。クライアント 2.9.0：動作名表示、祭り複数動作ローテーション、天気エフェクト、版番号単一ソース） |
| 2.3.22 | 2.8.9 | CHANGELOG 参照 —— 2.3.22（API 変更なし。クライアント 2.8.9：祭りスキンは 1 回再生→休憩の繰り返しに、ランダム/クリック動作の連続同一を回避、状態切替でアニメが隠れる不具合修正） |
| 2.3.21 | 2.8.8 | CHANGELOG 参照 —— 2.3.21（API 変更なし。クライアント 2.8.8：祭りスキンを dsh-pet 元の季節アニメのループに変更、スキン表示中は絵文字スタンプを隠す、聞き取りチップは 5 秒で自動非表示、アクセシビリティ案内は必要時のみ） |
| 2.3.20 | 2.8.7 | CHANGELOG 参照 —— 2.3.20（API 変更なし。クライアント 2.8.7：公益リストの署名付き遠隔取得、改ざん/サプライチェーン対策、地域別公益プラットフォーム（位置情報権限は任意）、祭り限定スキン 13 種、韓国語 UI、バックグラウンド復帰後の不具合修正） |
| 2.3.19 | 2.8.6 | CHANGELOG 参照 —— 2.3.19（API 変更なし。クライアント 2.8.6 でクリック不発/二重発火・ダンス動作を修正、公益タブ追加） |
| 2.3.18 | 2.8.5 | CHANGELOG 参照 —— 2.3.18（API 変更なし。クライアント 2.8.5 でプル閉じ/更新、祭り頭飾り、音声/テキスト指示、ドラッグ投げ） |
| 2.3.17 | 2.8.4 | CHANGELOG 参照 —— 2.3.17（API 変更なし。クライアント 2.8.4 で UI 遷移を HyperOS4 の弱バネ风格に統一） |
| 2.3.16 | 2.8.3 | CHANGELOG 参照 —— 2.3.16（API 変更なし。クライアント 2.8.3 でペットの重影を修正） |
| 2.3.15 | 2.8.2 | CHANGELOG 参照 —— 2.3.15（API 変更なし。クライアント 2.8.2 で全アニメ復元・右クリックメニュー・節日連動、Linux 版を追加） |
| 2.3.10 | 2.7.8 | CHANGELOG 参照 —— 2.3.10（パネルの左右スワイプ、引っ張って更新、ペットをどこへでもドラッグ） |
| 2.3.11 | 2.7.9 | CHANGELOG 参照 —— 2.3.11（スワイプのトランジション刷新、方向修正、中国語ラベル修正、ストリーミングのフォールバックが null にならない） |
| 2.3.14 | 2.8.1 | CHANGELOG 参照 —— 2.3.14（API 変更なし。クライアント 2.8.1 でタップ時の吹き出し null を修正） |
| 2.3.13 | 2.8.0 | CHANGELOG 参照 —— 2.3.13（API 変更なし。クライアント 2.8.0 で季節スキンと傾きセンサーをメジャー版に） |
| 2.3.12 | 2.7.10 | CHANGELOG 参照 —— 2.3.12（API 変更なし。クライアントの `body` 初期化エラーと `/api/chat` パス誤りを修正し、季節限定の見た目・旧暦祝日の計算・スマホのカレンダー読み取り・傾きセンサーを追加） |
| 2.3.9 | 2.7.7 | CHANGELOG 参照 —— 2.3.9（「会話を選ぶ」の「閉じる ×」を修正、macOS / iOS 版を終了） |
| 2.3.8 | 2.7.6 | クライアントに macOS 版と iOS 版を追加。プラグイン API は変更なし |
| 2.3.7 | 2.7.5 | 縦方向しか動かないドラッグ、キャラの二重表示、繁体字 UI に残る簡体字を修正。プラグイン API は変更なし |
| 2.3.6 | 2.7.4 | CHANGELOG の 2.3.6 を参照 |
| 2.3.5 | 2.7.3 | UI・動的な状態表示・ネイティブのトレイメニュー / Android Toast・読み上げ音声・モデル返答まですべて選択言語に追従（中 / 繁HK / 繁TW / 日 / 英）。プラグイン API 変更なし |
| 2.3.4 | 2.7.2 | アプリの会話リストが探活の残骸（ping 十数件）を 1 件に畳む、端点ポップオーバーに「閉じる ×」と高さ上限を追加、内蔵ブラウザと Agent 検索の既定を Baidu に。プラグイン API は変更なし |
| 2.3.3 | 2.7.1 | アプリの立ち絵を 1 セットに統一（dsh-pet の立ち絵＋アニメ）。旧立ち絵とまばたき画像はパッケージから削除。プラグイン API は変更なし |
| 2.3.2 | 2.7.0 | アプリの繁體中文を HK／TW に分割（5 言語）、ドラッグの手応えを dsh-pet と同一に、右下グリップでサイズ変更。プラグイン API は変更なし |
| 2.3.1 | 2.6.0 | アプリに繁體中文／日本語 UI と「小魚の実声」を追加。プラグイン API は変更なし（版番号とドキュメントのみ） |
| 2.3.0 | 2.5.0 | アプリの音声素材を自社素材へ変更。プラグイン API は変更なし |
| 2.2.9 | 2.4.10 | 疎通確認で会話を作らない（`X-No-Store`）。空・重複の会話を一覧から除外 |
| 2.2.8 | 2.4.9 | `/pet/info` が上流状態を返す。LAN の base、会話検出、端点一覧の更新を修正 |
| ≤ 2.2.7 | ≤ 2.4.8 | 全表は簡体字中国語 README を参照 |

自分で確認する場合：

```bash
curl -s http://127.0.0.1:8000/pet/info | grep -o '"version":"[^"]*"\|"client_version":"[^"]*"'
```

## API

| メソッド | パス | 説明 |
|---|---|---|
| GET | `/` | ブラウザで見られる稼働状況ページ |
| GET | `/healthz`、`/pet/ping` | 生存確認 |
| GET | `/pet/info` | **アプリの自動検出用**：`ok` / `name` / `version` / `client_version` / `base` / `model`、認証不要 |
| GET | `/health` | つながらない時にまずこれ：バージョン、`client_version`、稼働時間、待受アドレス、PID、メモリ、設定の出所、DSH 接続状態、トンネル URL |
| GET | `/v1/models` | 上流があればプロキシ、なければローカルの既定モデル |
| GET | `/v1/conversations` | 会話一覧（DSH 本体を優先、次にプラグイン独自。各行に `source`） |
| GET | `/v1/conversations/{id}` | 単体取得：`title` / `created` / `count` / `source`。不明なら 404 |
| GET | `/v1/dsh-sessions` | 診断：DSH 内か、認識した会話サービスの名前、取得件数 |
| POST | `/v1/conversations` | 作成 `{"title":"..."}` |
| POST | `/v1/chat/completions` | OpenAI 互換。`X-Conversation-Id` で会話継続、`stream` 対応 |
| POST | `/pet/chat` | 簡易入口 `{"text":"...","conversation_id":"..."}` |

会話は `~/.xiaoyu-dsh/conversations.json`（80 セッション × 40 件）に保存され、Python 版と同じファイルなので更新しても履歴は残ります。

### 会話一覧の取得元（v2.2.0 以降）

DSH 内で動く場合、`apply(ctx)` の `ctx` には DSH の全サービスが載っています。`lib/dsh-bridge.js` がそこから会話サービスを特定し、
読み取り専用メソッドを直接呼びます。ローカルファイルを読んだり、形式を推測したりはしません。

インストール後に `http://127.0.0.1:8000/v1/dsh-sessions` を開いて確認：

| 応答 | 意味 |
|---|---|
| `in_dsh: true` + `service: "xxx"` | 接続成功。`count` が DSH 内の会話数 |
| `in_dsh: true`、`service` が空 | DSH 内だがサービス名を特定できず。`candidates` に関連サービスが出る |
| `in_dsh: false` | `node index.js` の単体起動。ctx が無く DSH の会話は読めない |

## 設定

上から順に探し、最初に見つかったものが使われます：

1. 環境変数 `XIAOYU_CONFIG` が指すファイル
2. カレントディレクトリの `config.json`
3. プラグインディレクトリの `config.json`、`config.local.json`
4. `~/.config/xiaoyu-dsh/config.json`
5. `~/.xiaoyu-dsh/config.json`

[`config.example.json`](config.example.json) をコピーして `config.json` に改名：

| 項目 | 既定値 | 説明 |
|---|---|---|
| `host` | `0.0.0.0` | **`0.0.0.0` でないとスマホから繋がりません**。ローカルのみなら `127.0.0.1` |
| `port` | `8000` | 使用中なら 8001、8002… と自動でずれます |
| `upstream_base` | `http://127.0.0.1:8080/v1` | 上流の OpenAI 互換ベース |
| `upstream_key` | `""` | 上流キー。ローカルの DSH/Ollama なら通常空 |
| `model` | `deepseek-chat` | 既定のモデル名 |
| `pet_system` | 小魚の設定 | システムプロンプト |
| `timeout` | `90` | 上流タイムアウト（秒） |
| `auth_token` | `""` | LAN に鍵をかけたい時に設定。空＝認証なし |

よく使う `upstream_base`：

| 上流 | 値 |
|---|---|
| ローカル DSH | `http://127.0.0.1:8080/v1` |
| ローカル Ollama | `http://127.0.0.1:11434/v1` |
| DeepSeek 公式 | `https://api.deepseek.com/v1`（`upstream_key` 必須） |

## トラブルシューティング

| 症状 | 原因 |
|---|---|
| `cannot resolve profile bundle "dsh-xiaoyu-plugin"` | v1.x（`package.json` なし）を入れている。v2.0.0+ に更新 |
| PC では開けるがスマホから繋がらない | `host` が `127.0.0.1` のまま。`0.0.0.0` にして、ファイアウォールで 8000 を許可 |
| 「頭脳が未接続」としか返らない | `upstream_base` が未設定か到達不可。`curl <上流>/v1/models` で確認 |
| ポートが使用中 | 自動で +1 され、ログに切り替え先が記録されます |

## 開発

```bash
node index.js          # 起動
node tests/smoke.mjs   # スモークテスト：実サーバー + 偽の上流で全 API を叩く
```

CI は Node 18/20/22（Linux）と 20（Windows/macOS）、さらに `python/` 側のテストも実行します。

## ライセンス

MIT
