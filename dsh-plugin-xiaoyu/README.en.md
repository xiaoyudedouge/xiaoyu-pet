# dsh-xiaoyu-plugin

[简体中文](README.md) | [繁體中文（HK）](README.zh-HK.md) | [繁體中文（TW）](README.zh-TW.md) | **English** | [日本語](README.ja.md)

Connects the **Xiaoyu desktop buddy** to your own DSH / DeepSeek / Ollama.

It is a **DSH bundle**: once installed it serves an OpenAI-compatible API on a fixed port, and the app discovers it through `/pet/info` — no base URL to type, no key to guess, no port to hunt for.

```
Xiaoyu app  ──auto-discovery──▶  dsh-xiaoyu-plugin :8000  ──▶  DSH / DeepSeek / Ollama
(Windows / Android)               (this repo, zero deps)        (any OpenAI-compatible service)
```

## Why v1.x would not install

v1.x was a standalone Python service with no `package.json`, so DSH could not resolve `dsh.bundle` and failed with `dsh: cannot resolve profile bundle "dsh-xiaoyu-plugin"`.

**From v2.0.0 the repo root is a standard npm package** (`package.json` + `dsh.bundle` + `cordis.patch.yml` + `index.js`), so you can paste the repo URL straight into the plugin page. The old Python service still lives in [`python/`](python/) and runs on its own.

## Install into DSH (recommended)

**From the UI** — Plugins → Add plugin → Git repository:

```
https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin
```

**From the CLI**

```bash
dsh plugin --profile web add github:xiaoyudedouge/dsh-xiaoyu-plugin
```

Verify:

```bash
dsh --profile web --dump-config | grep xiaoyu   # you should see the `# == dsh-xiaoyu-plugin` layer
```

For the desktop app use `--profile desktop` (quit the desktop app first).

> This repo is plain JavaScript: no `prepare` build step, no npm dependencies — so no pnpm `allowBuilds` prompt. It just works.

## Run standalone (no DSH)

Requires Node 18+:

```bash
git clone https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin
cd dsh-xiaoyu-plugin
node index.js
# [xiaoyu] running on http://0.0.0.0:8000 (all interfaces)
```

Then in the app's **Brain** tab tap "Find DSH on my PC", or open `http://<pc-ip>:8000` in a browser to see the status page.

## Version pairing: plugin ↔ client

Plugin and app ship as a matched pair. The plugin declares the matching app version in `xiaoyu.clientVersion`; `/pet/info` and `/health` both return it verbatim as `client_version`, so the app's About page can tell whether it is behind.

| Plugin | Client | Notes |
|---|---|---|
| 2.3.35 | 2.9.12 | See CHANGELOG — 2.3.35 (no API changes, version follows; client 2.9.12: Android overlay drag direction, 65% size and landscape rotation; language flags and English ban notice; fixes tap-through/random exit and background clearing; marketplace check synced 7 plugins and re-signed; offline edition shows `Offline Ver-2.9.12`) |
| 2.3.34 | 2.9.11 | See CHANGELOG — 2.3.34 (no API changes, version follows; client 2.9.11: fixes the Android desktop overlay stacking over the main UI, showing the full app chrome and refusing to drag — the overlay now shows only the transparent pet and bubble, and dragging moves the native window; the marketplace registry check synced 18 updated plugins and re-signed the list; offline edition shows `Offline Ver-2.9.11`) |
| 2.3.33 | 2.9.10 | See CHANGELOG — 2.3.33 (no API changes, version follows; client 2.9.10: plugin-market registry is Ed25519-signed and verified by the app, falling back to the built-in list on failure; all 68 plugins localized in six languages; offline edition shows `Offline Ver-2.9.10`) |
| 2.3.32 | 2.9.9 | See CHANGELOG — 2.3.32 (no API changes, version follows; client 2.9.9: all 68 market plugins localized in six languages; offline edition shows `Offline Ver-2.9.9`) |
|---|---|---|
| 2.3.31 | 2.9.8 | See CHANGELOG — 2.3.31 (no API changes, version follows; client 2.9.8: plugin market expanded to 68 GitHub DSH plugins incl. Douyin/Bilibili picks; offline edition shows `Offline Ver-2.9.8`) |
|---|---|---|
| 2.3.25 | 2.9.2 | see CHANGELOG — 2.3.25 entry (plugin API unchanged, version sync; client 2.9.2: connection test auto-discovers the plugin and adopts token, LAN auto-find uses the real host:port + token, drag bounds use the visible body so horizontal dragging is free again, probe text localized) |
| 2.3.29 | 2.9.6 | See CHANGELOG — 2.3.29 (no API changes, version follows; client 2.9.6: "Public Service" tab renamed to "Blue Whale Plan · Safeguard" in all six languages; offline edition version shows `Offline Ver-2.9.6`) |
| 2.3.28 | 2.9.5 | See CHANGELOG — 2.3.28 (no API changes, version follows; client 2.9.5: Standard and Offline editions are now two separate apps that can be installed side by side; fixed local model "only says 一"/repetition, launch flag `--reasoning off`) |
| 2.3.27 | 2.9.4 | See CHANGELOG — 2.3.27 (no API changes, version follows; client 2.9.4: new "Offline Edition" package with both Qwen3-0.6B / 1.7B models bundled — no download needed; the Standard Edition stays small; the UI labels the edition automatically) |
| 2.3.26 | 2.9.3 | See CHANGELOG — 2.3.26 (no API changes, version follows; client 2.9.3: built-in local mini model with Qwen3-0.6B Fast / Qwen3-1.7B Better tiers, thinking off by default, engine shipped on Android arm64-v8a + Windows + Linux, clearly labelled as local model) |
| 2.3.24 | 2.9.1 | See CHANGELOG — 2.3.24 (status page shows the token with a copy button, hidden from cross-site/tunnel requests, `/pet/info` adds `auth_required`; client 2.9.1: auto-fetch token on 401, festival skin keeps rotating, action names in six languages, fixed Japanese leftovers after language switch, pet stays inside the screen) |
| 2.3.23 | 2.9.0 | See CHANGELOG — 2.3.23 (bind 127.0.0.1 by default, auto-generate token on first start, pairing carries token; client 2.9.0: action names, festival action rotation, weather effects, single-source version) |
| 2.3.22 | 2.8.9 | See CHANGELOG — 2.3.22 (no API change; client 2.8.9: festival skin plays once then rests instead of looping the same action forever, random/click actions never repeat back-to-back, fixed animation hidden on state change) |
| 2.3.21 | 2.8.8 | See CHANGELOG — 2.3.21 (no API change; client 2.8.8: festival skins play the original looping dsh-pet seasonal animation, emoji stickers hidden while a skin is active, listening chip auto-hides after 5 s, accessibility prompt shown only on demand) |
| 2.3.20 | 2.8.7 | See CHANGELOG — 2.3.20 (no API change; client 2.8.7: signed remote charity list, tamper/supply-chain guards, charity platform by region incl. optional location permission, 13 festival skins, Korean UI, fix stuck-after-background) |
| 2.3.19 | 2.8.6 | See CHANGELOG — 2.3.19 (no API change; client 2.8.6 fixes missed/double clicks and the dance animation, adds a public-service tab) |
| 2.3.18 | 2.8.5 | See CHANGELOG — 2.3.18 (no API change; client 2.8.5 pull-to-close/refresh, festival headwear, voice/typed action commands, drag/throw) |
| 2.3.17 | 2.8.4 | See CHANGELOG — 2.3.17 (no API change; client 2.8.4 unifies UI transitions in the HyperOS4 soft-spring style) |
| 2.3.16 | 2.8.3 | See CHANGELOG — 2.3.16 (no API change; client 2.8.3 fixes pet ghosting) |
| 2.3.15 | 2.8.2 | See CHANGELOG — 2.3.15 (no API change; client 2.8.2 restores the full animation set, cascading right-click menu, festival linkage, adds a Linux build) |
| 2.3.10 | 2.7.8 | See CHANGELOG — 2.3.10 (swipe between tabs, pull to refresh, drag the pet anywhere) |
| 2.3.11 | 2.7.9 | See CHANGELOG — 2.3.11 (rebuilt swipe transition, corrected direction, Chinese pull-to-refresh label, streaming fallback no longer yields a null bubble) |
| 2.3.14 | 2.8.1 | See CHANGELOG — 2.3.14 (no API change; client 2.8.1 fixes the tap bubble showing null) |
| 2.3.13 | 2.8.0 | See CHANGELOG — 2.3.13 (no API change; client 2.8.0 promotes festival skins + tilt sensing to a major version) |
| 2.3.12 | 2.7.10 | See CHANGELOG — 2.3.12 (no API change; client fixed the `body` init error and the mangled `/api/chat` path, and adds festival looks, lunar festival dates, phone-calendar reading and tilt sensing) |
| 2.3.9 | 2.7.7 | See CHANGELOG — 2.3.9 (fixed the "Collapse ×" on the conversation picker; macOS and iOS builds dropped) |
| 2.3.8 | 2.7.6 | Client gains macOS and iOS builds; plugin API unchanged |
| 2.3.7 | 2.7.5 | Client fixes vertical-only drag, ghost image and leftover Simplified text in Traditional UI; plugin API unchanged |
| 2.3.6 | 2.7.4 | See the CHANGELOG entry for 2.3.6 |
| 2.3.5 | 2.7.3 | Every UI string, dynamic status line, native tray menu / Android toast, TTS voice and model reply now follows the chosen language (zh / zh-Hant-HK / zh-Hant-TW / ja / en); no plugin API change |
| 2.3.4 | 2.7.2 | Client collapses leftover probe sessions (a dozen `ping` rows become one), endpoint pop-over gains a "Collapse ×" header and a height cap; built-in browser and Agent search default to Baidu; plugin API unchanged |
| 2.3.3 | 2.7.1 | Client keeps only one character set (dsh-pet art + animations); the old art and blink frames are gone from the package; plugin API unchanged |
| 2.3.2 | 2.7.0 | Client splits Traditional Chinese into HK/TW (five languages), drag feel matches dsh-pet, bottom-right drag grip for resizing; plugin API unchanged |
| 2.3.1 | 2.6.0 | Client gains Traditional Chinese + Japanese UI and the "Xiaoyu voice" option; plugin API unchanged, version/doc bump only |
| 2.3.0 | 2.5.0 | Client switches to first-party voice asset; plugin API unchanged |
| 2.2.9 | 2.4.10 | Probes no longer create sessions (`X-No-Store`); empty and duplicate conversations hidden |
| 2.2.8 | 2.4.9 | `/pet/info` reports upstream state; LAN base, conversation detection and endpoint refresh fixed |
| ≤ 2.2.7 | ≤ 2.4.8 | See the Chinese README for the full table |

Check it yourself:

```bash
curl -s http://127.0.0.1:8000/pet/info | grep -o '"version":"[^"]*"\|"client_version":"[^"]*"'
```

## API

| Method | Path | Description |
|---|---|---|
| GET | `/` | Human-readable status page |
| GET | `/healthz`, `/pet/ping` | Liveness |
| GET | `/pet/info` | **Used for auto-discovery**: `ok` / `name` / `version` / `client_version` / `base` / `model`, no auth |
| GET | `/health` | Start here when the app cannot connect: version, `client_version`, uptime, bind address, PID, memory, config source, DSH status, tunnel URL |
| GET | `/v1/models` | Proxies upstream, or reports the local default model |
| GET | `/v1/conversations` | Conversation list (DSH first, then the plugin's own; each row carries `source`) |
| GET | `/v1/conversations/{id}` | Single lookup: `title` / `created` / `count` / `source`; 404 when unknown |
| GET | `/v1/dsh-sessions` | Diagnostics: whether it is inside DSH, which session service it found, how many conversations |
| POST | `/v1/conversations` | Create: `{"title":"..."}` |
| POST | `/v1/chat/completions` | OpenAI-compatible; `X-Conversation-Id` continues a chat; supports `stream` |
| POST | `/pet/chat` | Simpler entry: `{"text":"...","conversation_id":"..."}` |

Conversations are stored in `~/.xiaoyu-dsh/conversations.json` (80 sessions × 40 messages), the same file the Python version used, so upgrades keep history.

### Where the conversation list comes from (v2.2.0+)

Inside DSH, `apply(ctx)` receives a `ctx` carrying every DSH service. `lib/dsh-bridge.js` identifies the session service and calls its read-only methods — no local file reading, no format guessing.

Open `http://127.0.0.1:8000/v1/dsh-sessions` after installing:

| Response | Meaning |
|---|---|
| `in_dsh: true` + `service: "xxx"` | Bridged; `count` is the number of DSH conversations |
| `in_dsh: true`, empty `service` | Inside DSH but the service was not identified; `candidates` lists what it saw |
| `in_dsh: false` | Running standalone via `node index.js`, so no ctx and no DSH sessions |

## Configuration

First match wins:

1. `XIAOYU_CONFIG` env var pointing at a file
2. `config.json` in the working directory
3. `config.json` / `config.local.json` in the plugin directory
4. `~/.config/xiaoyu-dsh/config.json`
5. `~/.xiaoyu-dsh/config.json`

Copy [`config.example.json`](config.example.json) to `config.json`:

| Field | Default | Meaning |
|---|---|---|
| `host` | `0.0.0.0` | **`0.0.0.0` is required for the phone to connect**; use `127.0.0.1` for local only |
| `port` | `8000` | Falls forward to 8001, 8002… if taken |
| `upstream_base` | `http://127.0.0.1:8080/v1` | Upstream OpenAI-compatible base |
| `upstream_key` | `""` | Upstream key; usually empty for local DSH/Ollama |
| `model` | `deepseek-chat` | Default model name |
| `pet_system` | Xiaoyu persona | System prompt |
| `timeout` | `90` | Upstream timeout (seconds) |
| `auth_token` | `""` | Set to lock down LAN access; empty = no auth |

Common `upstream_base` values:

| Upstream | Value |
|---|---|
| Local DSH | `http://127.0.0.1:8080/v1` |
| Local Ollama | `http://127.0.0.1:11434/v1` |
| DeepSeek API | `https://api.deepseek.com/v1` (needs `upstream_key`) |

## Troubleshooting

| Symptom | Cause |
|---|---|
| `cannot resolve profile bundle "dsh-xiaoyu-plugin"` | You installed v1.x (no `package.json`); upgrade to v2.0.0+ |
| Works on the PC, phone cannot connect | `host` is still `127.0.0.1`; set `0.0.0.0` and allow port 8000 in the firewall |
| Replies say the brain is not connected | `upstream_base` is unset or unreachable; test with `curl <upstream>/v1/models` |
| Port already in use | It moves to the next port automatically and logs which one |

## Development

```bash
node index.js          # run it
node tests/smoke.mjs   # smoke test: real server + fake upstream, hits every endpoint
```

CI runs Node 18/20/22 (Linux) and 20 (Windows/macOS), plus the tests for `python/`.

## License

MIT
