# Xiaoyu — Your Desktop Buddy

[简体中文](README.md) | [繁體中文（HK）](README.zh-HK.md) | [繁體中文（TW）](README.zh-TW.md) | **English** | [日本語](README.ja.md)

A big blue fish that lives on your desktop — **Android + Windows + Linux, feature parity**. It hangs out while you play games, talks with you, and can plug into a local LLM running on your own PC.

The UI ships in five languages: Simplified Chinese, Traditional Chinese (HK), Traditional Chinese (TW), English and Japanese. It follows your system language by default and can be locked manually under **About → Language**.

## Download

Grab it from [Releases](../../releases):

| Platform | File | How to use |
|---|---|---|
| Windows | `xiaoyu-pet-x.x.x-win-x64-setup.exe` | Double-click to install, then launch from the desktop or Start menu |
| Android | `xiaoyu-pet-x.x.x-android.apk` | Install directly (updates must be signed with the same key) |
| Linux | `xiaoyu-pet-x.x.x-linux-x64.tar.gz` | Extract and run the `小鱼陪你打游戏` binary inside |
> This repo's Releases carry the Windows installer, the Android APK and the source zip. The DSH plugin lives in [dsh-xiaoyu-plugin](https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin/releases).

## What it does

- A fish on your desktop: tap it to talk, drag it anywhere, resize it freely
- Connect a local DSH / DeepSeek / Ollama and chat with your own model — no tokens to buy
- Live mic conversation and typing; replies can be read aloud (TTS)
- **Xiaoyu voice**: a bundled real recording opens each line (pre-recorded clip — not voice cloning)
- Live mode that reads chat comments, a built-in browser, and a shortcut to the official QQ group
- Account sign-in and API keys stay on two separate paths, never mixed together

## Languages

UI text is stored as "Chinese source → translation table" (`shared/www/js/i18n.js`) and the whole DOM is translated at runtime. To localise a new screen, just add its Chinese source text to the table.

| Language | Code | Notes |
|---|---|---|
| 简体中文 | `zh` | Source strings |
| 繁體中文（HK） | `hk` | Hong Kong wording (軟件 / 網絡 / 打印機 / 影片 …), built on OpenCC `s2hk` |
| 繁體中文（TW） | `tw` | Taiwan wording (軟體 / 網路 / 影片 / 權限 / 帳號 / 網址列 …) |
| English | `en` | Polished, not a literal translation |
| 日本語 | `ja` | UI phrasing, not a literal translation |

## Layout

```
android/        Android app (native shell + WebView)
windows/        Windows app (Electron 32)
shared/www/     UI and logic shared by both platforms (single source of truth)
shared/www/assets/voice/  Voice assets (dafayu.mp3 + clips/ openers)
promo/          Tutorial / promo video project
```

> `windows/www` is a copy of `shared/www`, synced by `npm run copy:www`.
>
> **This repo ships no large binaries**: the piper voice models under `windows/tts/` (~80 MB), the `.exe` / `.apk` installers and the promo `.mp4` are not committed. Character assets under `shared/www/assets/dshpet/` come from upstream dsh-pet via `npm run fetch:assets`.
> `windows/www` and `android/app/assets/www` are build outputs and are not committed either; one run of `npm run copy:www` or `bash android/build-apk.sh` regenerates them.
> **Edit UI and styles only in `shared/www`**, otherwise the next build overwrites them.

## Run from source

### Windows

```bash
cd windows
npm install
npm run start     # dev
npm run dist      # build the installer (cross-building on Linux needs wine)
```

### Android

Open `android/` in Android Studio, or build with Gradle directly.

## Companion plugin (local LLM)

https://github.com/xiaoyudedouge/dsh-xiaoyu-plugin

Once installed into DSH it serves an OpenAI-compatible endpoint on port 8000, and the app discovers it through `/pet/info` — no address or port to type.

No DSH? Unzip the plugin, run `启动.bat`, and it serves through `node index.js`.

## Voice assets and licensing

`shared/www/assets/voice/dafayu.mp3` is a first-party recording supplied by the author. It powers "Play a clip" and the six 1.8-second openers in `clips/` used by the **Xiaoyu voice** option.

- Playback and as an opener only — **no voice cloning**, and that voice is never applied to arbitrary text
- The spoken text itself is still read by the bundled piper engine (Windows) or the system TTS (Android)

## Changelog

### 2.9.12 (plugin 2.3.35)

- **Android overlay drag/size/landscape**: fixed reversed dragging, feeling stuck and snapping back; the overlay is now 65% size; in landscape the pet and bubble rotate 90° with the screen.
- **Language flags & notice**: flag images added before language options (none for Follow System); 繁體中文（TW） uses a neutral globe icon; choosing English shows a notice that DeepSeek is banned in the U.S.
- **Tap-through / random exit & background-clear fixes**: foreground service type changed from microphone to specialUse; all WindowManager layout updates moved to the main thread; WebView renderer loss no longer finishes the task; main UI animations pause in background.
- **Panel swipe & overlay timing**: restored the missing Plugin Market page in the swipe order; the overlay now appears immediately when leaving the app instead of waiting tens of seconds.
- Pet movement is clamped to the system safe area and plays the dsh-pet walking animation pool while dragging or roaming.
- Click-response videos now stay hidden until the `playing` event, removing WebView grey/play-button placeholders; standard and offline APKs ship the same VP8 alpha click animations.
- Overlay freeze/white-flash fix: the overlay page now loads only 8 core scripts, the WebView fades in only after `overlayReady()`, and WebView destruction is deferred; toggling overlay/touch-through no longer stalls the whole app.
- Settings-page swipe fix: swiping now works even when starting on switches/buttons/selects (except range sliders and textareas), taps are preserved, and in-flight slide animations are committed before a new gesture starts.
- Plugin market check updated 7 plugins and re-signed with Ed25519; offline edition shows `Offline Ver-2.9.12`.

### 2.9.11 (plugin 2.3.34)

- **Android desktop overlay fixed**: the overlay page now identifies itself via native `Bridge.isOverlay()` instead of rendering as the main app — no dark gradient, bottom bar or welcome screen, and no second window layered on top of the app; the window and root are fully transparent, showing only the pet and bubble, and the bubble stays inside the window instead of being clipped at the top.
- **The overlay can be dragged**: dragging moves the whole native window via `moveWindow` instead of shifting the image inside the page; `fitWindow` no longer stretches the overlay to a 341×390dp full-screen dark box.
- The overlay hides while the app is in the foreground and reappears on the home screen after leaving the app.
- Marketplace check found 18 plugins with new versions/commits; `version` and pinned-commit `spec` were updated and the list re-signed with Ed25519, with the built-in fallback synced.
- Offline edition shows `Offline Ver-2.9.11`.

### 2.9.10 (plugin 2.3.33)

- The plugin-market registry `app-market.json` is now an Ed25519-signed envelope `{payload, sig}`: the app verifies the signature before use, discards tampered / unsigned / oversized lists, and falls back to the 68 built-in plugins; cached lists are stored as signed envelopes and re-verified on read.
- All 68 plugins localized in six languages; the offline edition shows `Offline Ver-2.9.10`.
- Pet click reactions no longer show the grey video placeholder on some Android WebViews: the 5 click animations are re-encoded as VP8 with alpha, and failures are skipped with a static PNG fallback.

### 2.9.9 (plugin 2.3.32)

- **Plugin market content localized**: all 68 plugins now have translated names, categories and descriptions for 繁體中文 (HK), 繁體中文 (TW), English, 日本語 and 한국어; cards re-render instantly when the language changes, and Japanese / English / Korean UIs no longer show Chinese descriptions. Search matches any language.
- The remote registry adds an `i18n` field with fallback to Chinese; the offline edition shows `Offline Ver-2.9.9`.

### 2.9.8 (plugin 2.3.31)

- **Plugin market expanded from 16 to 68 GitHub DSH community plugins**: kept the original 16 picks, added 38 high-star/practical plugins, and included the popular Douyin / Bilibili picks — dsh-pet desktop pet, billion-context long-context compression, dsh-unlag in-place reload, skin market, process tree, output gallery, Minecraft Agent, STM32 firmware toolkit, meow-memory, Design Studio and more.
- Every added entry was verified installable and its spec is pinned to a specific commit; the monorepo dsh-pet uses a pinned npm tarball of the same version; Qwen local models, jailbreak and NSFW plugins remain excluded.
- The update checker now handles monorepo subdirectory manifests and npm tarballs; the offline edition shows `Offline Ver-2.9.8`.

### 2.9.7 (plugin 2.3.30)

- **New "Plugins" tab (six languages synced)**: collects community DSH plugins from GitHub (16 built-in picks plus a remote list update). Cards show the source repo, stars, version and description, with search, refresh and copy-address controls.
- **Install goes straight to DSHA / DSH**: on Android it opens DSHA's native install entry via `dsha://install`; on Windows / Linux it runs `dsh plugin --profile ... add <tarball>`. Clear hints appear when DSHA is missing, the dsh command is not found, or DSH Desktop is holding the profile.
- The Qwen local model is excluded from the plugin market (it remains the app's built-in "Local mini model" feature). The offline edition shows `Offline Ver-2.9.7`.

### 2.9.6 (plugin 2.3.29)

- **The "Public Service" tab is now "Blue Whale Plan · Safeguard"**: the tab label, section heading and bottom note use the new name in all six languages (Simplified Chinese / Traditional Chinese HK / Traditional Chinese TW / English / Japanese / Korean); the tab bar gives the longer label its own width and wraps cleanly on narrow phones without squeezing other tabs. The public-service content, source notes, charity platform links and the "Go to an official charity platform" button are unchanged.
- **Offline edition version now reads `Offline Ver-2.9.6`**: the About page shows `Offline Ver-x.y.z` in the offline edition, and the Android offline build's system version name is `Offline Ver-2.9.6`; the standard edition still shows `v2.9.6`. Both editions still ship together and remain two separate apps (separate package IDs, app names and user data directories).



### 2.9.5 (plugin 2.3.28)

- **Standard and Offline editions are now two separate apps** (released together, same version 2.9.5 / versionCode 66 / same signature, but both can be installed side by side, never overwrite each other):
  - Android: Standard package `com.xiaoyu.gamepet`, launcher name "小鱼陪你打游戏"; Offline package `com.xiaoyu.gamepet.offline`, launcher name "小鱼陪你打游戏·离线版", accessibility service label also tagged "(离线版)". Each APK has its own data, permissions, launcher icon, accessibility grant and notifications — installing the Offline Edition no longer replaces the Standard Edition.
  - Windows: Offline installs to its own folder `%LOCALAPPDATA%\Programs\小鱼陪你打游戏 离线版`, main exe `小鱼陪你打游戏·离线版.exe`, its own AppUserModelID, shortcuts and uninstall entry; the Standard portable exe is unchanged.
  - Linux: Offline executable `xiaoyu-game-pet-offline`, app name "小鱼陪你打游戏·离线版"; Standard unchanged.
  - User data directories are separate too (`%APPDATA%\小鱼陪你打游戏` vs `%APPDATA%\小鱼陪你打游戏·离线版`; Linux `~/.config/...`), so config, memory and extracted models are not shared; both instances can run at the same time.
- **Fixed the local model "only says 一" / repeating the same line every turn**:
  - Cause: local requests previously sent only `temperature 0.75` with no top_k or repeat penalty; Qwen3-0.6B/1.7B tend to repeat one sentence under the persona prompt, and once it answered "一。" the chat history dragged it deeper.
  - Now local requests use recommended Qwen3 sampling (temp 0.75 / top_p 0.9 / top_k 30 / repeat_penalty 1.15 / presence_penalty 1.2); in local mode an "answer rules" line is appended to the system prompt (answer the user's last message, change with each new question); degenerate one-character/repeated replies are stripped from history before sending; if a one-character or duplicate reply still appears, bad history is cleared and it retries once with stronger penalties.
  - Launch flag switched to `--reasoning off` (`--chat-template-kwargs enable_thinking` is deprecated and ignored since b13880).
  - Verified on the packaged Linux build with real 1.7B and 0.6B: four consecutive questions got different, on-topic answers, no more "一。", and history polluted with "一。" recovers. Note: 0.6B / 1.7B are small models — complex questions and math (especially 0.6B) can still be wrong.
- Plugin 2.3.28: no interface changes, version follow only (`clientVersion` = 2.9.5).
- Package names/sizes unchanged: small Standard Edition; Offline Edition bundles Qwen3-0.6B + 1.7B (Android ~1.5GB / Windows installer ~1.6GB / Linux ~1.6GB).

### 2.9.4 (plugin 2.3.27)

- **New "Offline Edition" installer: both local models are bundled, no more waiting for downloads.** The two GGUF tiers, Qwen3-0.6B (Fast, ~378 MB) and Qwen3-1.7B (Better, ~1.03 GB), ship inside the Offline Edition package and work right away; the Standard Edition stays small (downloads the tier you pick on first enable, once only). Both editions are functionally identical, share the same signature and version number — install whichever you need.
  - Offline Edition file names all carry "离线版" (offline edition): Android `小鱼陪你打游戏-v2.9.4-离线版.apk` (launcher name "小鱼陪你打游戏·离线版"), Windows `小鱼陪你打游戏-2.9.4-离线版-安装版.exe` (NSIS installer), Linux `xiaoyu-pet-2.9.4-linux-x64-offline.tar.gz` (extract and run).
  - Android Offline Edition: both GGUFs are stored uncompressed in the APK's `assets/models/`; on first enable the chosen tier is unpacked from the APK into the app's private directory (offline, one time only, with progress; >1 GB files use `openFd` chunked copy), then llama-server starts on it.
  - Windows Offline Edition: NSIS installer with both models in `resources/models/`, enabling is instant (the portable exe re-extracts 1.5 GB on every launch, so the Offline Edition ships as an installer only); its shortcuts and install dir are labelled "离线版" and it can coexist with the Standard Edition.
  - Linux Offline Edition: both models in `resources/models/`, extract and run.
  - Offline Edition sizes: APK ~1.5 GB, Windows installer ~1.6 GB, Linux tarball ~1.6 GB (GGUF itself barely compresses). Leave enough free space: Android install + first-tier unpack takes up to APK + 1.03 GB.
  - The UI detects the edition automatically: Offline Edition marks both tiers "✓ bundled" and the brain line reads "Local model (offline edition · on-device · no network)"; the Standard Edition keeps "Download & enable / downloaded" and becomes fully offline after the one-time download. All six UI languages updated.
  - Fallback kept: if a Standard/dev package has no models, it still downloads and verifies size + sha256.
- Engine/runtime flags unchanged: llama.cpp (MIT) + Qwen3 (Apache-2.0), thinking off by default (`--reasoning-budget 0` + `enable_thinking=false`), local `127.0.0.1:18082/v1`, `model = xiaoyu-local`.
- Plugin 2.3.27: no interface changes, version follow only (`clientVersion` = 2.9.4).

### 2.9.3 (plugin 2.3.26)
- **Chat without DSH / DSHA: built-in local mini model**. The Brain tab adds "Local mini model (no DSH/DSHA)": bundled llama.cpp engine (MIT) + Qwen3 mini model (Apache-2.0). The model downloads on one tap the first time (once only), then runs fully offline on the device — nothing you say is uploaded. **All three platforms ship the engine** (Android arm64-v8a, Windows x64, Linux x64), so phones can run it too.
- **Two tiers**: Fast Qwen3-0.6B (~378 MB, quicker) and Better Qwen3-1.7B (~1.03 GB, noticeably better Chinese). Tapping the other tier while running switches to it (downloading first if needed).
- **Thinking disabled**: llama-server always starts with `--reasoning-budget 0` and `enable_thinking=false`, so Qwen3 answers directly instead of "thinking" for ages; any leaked thinking tags are stripped client-side too.
- **Clearly labelled "local model"**: Brain tab block, "currently connected to", and a persistent line at the top of the chat pane — "🧠 Current brain: local model · Qwen3-… · runs on this device, offline, no DSH/DSHA needed" (six languages).
- **Download & self-heal**: model URL order is this project's Release asset → hf-mirror → huggingface, verified by size + sha256. For the local model the client sends no tools and caps reply length; on restart it launches the local engine automatically, and retries once if a chat fails.

### 2.9.2 (plugin 2.3.25)
- **"Can't connect" heals itself**: if nothing answers at the saved address (for example a stale `127.0.0.1:8080` preset left after a reinstall, while the plugin is on `8000`), the test now scans local `8000` and the LAN for the Xiaoyu plugin / DSH, switches to it, grabs the token into API Key and retries.
- **Auto-find no longer writes 127.0.0.1**: when the plugin is found over the LAN, the address uses the actual `IP:port` that answered instead of the plugin's self-reported `127.0.0.1`; the find buttons also save the token they got.
- **Free dragging restored**: bounds are now computed from the visible character body, not the whole 16:9 frame whose transparent side padding left zero horizontal room (fixes the "vertical-only drag" regression from 2.9.1); the body still stays inside the screen and above the bottom bar.
- **Test results follow the UI language**: no more Simplified Chinese mixed into 繁體 / English / 日本語 / 한국어 result lines.

### 2.9.1 (plugin 2.3.24)
- **Festival skin never freezes anymore**: the festival animation no longer plays once and then sits on a still PNG for 9–18 s (introduced in 2.8.9, it looked stuck). The 2–4 seasonal actions now play back-to-back in rotation, and rotation resumes after random acts or click responses. The still image is only a fallback when every animation fails to load.
- **Action names in all six languages**: all 115 action names and 13 group names in the action panel are now translated into Traditional Chinese (TW/HK), English, Japanese and Korean — previously most stayed Simplified Chinese in other languages.
- **Fixed Japanese leftovers after switching language**: switching from Japanese back to Traditional Chinese left labels such as 「耳朵嘴巴」「直播」「前往官方公益平台」 (whose Traditional form equals the Simplified source) stuck as 「声」「ライブ」「公式の公益プラットフォームへ」; now restored correctly, including input placeholders, titles and values.
- **Pet stays inside the screen**: after dragging, flinging, resizing, rotating or loading an old stored position, the whole character is clamped back into the visible area (bottom never goes past the toolbar), and clamped again after landing.
- **Plugin status page shows the token with a copy button**: shown only when opened directly from localhost/LAN without a cross-site Origin or tunnel headers, so web pages cannot steal it.
- **No manual token copying for old configs**: when the plugin demands auth, the client (including the old keyless `127.0.0.1:8000` setup) fetches the token from the status page on a 401, stores it as the API key and retries; 6-digit pairing and auto-discovery carry the token too.
- **Docs fixed**: restored the missing 2.8.9 / 2.8.8 / 2.8.7 headings in the READMEs; rewrote the GitHub Release notes for v2.8.7–v2.9.1 per release with the real changes (including security changes).

### 2.9.0 (plugin 2.3.23)
- **Action panel shows real names**: the panel used to render before the name table loaded and showed internal slugs like `click-hop` / `anim-073`; names are now embedded in `js/pet-names.js` (offline, first frame) and re-rendered after the async load.
- **Each festival rotates several actions**: instead of one action repeating, every festival has 2–4 related actions (New Year: fireworks/lantern/福 calligraphy/rice cake; Spring Festival: lion head/dumplings/red packet/福…) cycling after each rest.
- **Weather effects**: reads live weather (Open-Meteo free public API, no key) and renders rain/snow/fog/clouds/thunder in the background; a "Weather effects" switch in Actions can turn it off anytime. Location uses system geolocation (only 2-decimal lat/lon kept 7 days), falling back to coarse IP location if denied; refreshed ~30 min.
- **Security fix (plugin)**: the 8000 port no longer runs "0.0.0.0 + empty token" — defaults to 127.0.0.1, generates a random token on first start and writes it back; the 6-digit pairing message now carries the token so the client fills it automatically.
- **Single source of version**: `gongyi.js` no longer hard-codes `APP_VERSION`; `scripts/stamp-version.mjs` generates `js/version.js` from `windows/package.json`, and the build checks the Android manifest version too.


### 2.8.9 (plugin 2.3.22)
- **Festival skin no longer loops the same action forever**: the seasonal animation plays once (~10 s for the New Year fireworks), then the still festival skin is shown for a random 9–18 s rest while random little actions can interleave, and then it plays again.
- **Random acts and click responses no longer pick the same action twice in a row** (30 rapid clicks: 0 adjacent repeats, all 5 responses seen).
- **Fixed a display bug found along the way**: resetting the pet wrapper's className on every state change also wiped the "video playing" marker, hiding the animation mid-play back to the static image; it now uses a `data-hasvid` attribute, so state changes no longer interrupt playback.


### 2.8.8 (plugin 2.3.21)
- **Festival skins now animate**: during festival days the pet's idle is the **looping original dsh-pet seasonal animation** (New Year fireworks wand fires, Spring Festival lion head bobs, Mid-Autumn/Lantern Festival eats mooncakes and tangyuan… 13 festivals). Only if the animation fails to load does it fall back to the still PNG skin / normal idle.
- **No more duplicate emoji stickers when a skin is active**: the corner badge and the emoji headpiece are hidden while a skin is shown; background tones and snow stay.
- **The listening chip no longer stays on screen**: 「正在倾听…」 auto-hides after 5 s without speech (12 s while transcribing) and reappears when you speak or a result arrives, so it stops covering the pet.
- **Accessibility prompt is now on demand**: the "Agent needs Accessibility" banner no longer shows on every launch; it pops only when the Agent actually tries to tap/navigate for you without the permission.


### 2.8.7 (plugin 2.3.20)
- **Charity list now fetched remotely**: `gongyi/ads.json` lives on GitHub, pulled at most once a day (24 h cache + ETag/304). Anything with a bad Ed25519 signature, unknown fields, non-whitelisted image hosts (SVG rejected) or `min_version` above the running app is dropped; primary source falls back to the jsDelivr mirror, then last cache, then the 9 built-in items.
- **Tamper checks (Android)**: native start-up verifies the hard-coded APK signing cert SHA-256 plus the hashes of `index.html` and `js/gongyi.js`; a mismatch only disables remote content updates — no root-blocking.
- **Supply-chain hygiene**: Windows deps pinned (no `^`, with `package-lock.json`), `actions/checkout` pinned to a commit SHA; remote text is treated as data only.
- **Charity platform by region**: the new "Use my location" button asks for location permission (converted to a region on-device only — never uploaded, coordinates not stored); if denied/unavailable it falls back to system time zone + language. Regions: Chinese mainland, Hong Kong, Taiwan, Japan, South Korea, International/other; region and link stay manually editable. Confirmation dialog and "we never handle donations" note unchanged.
- **Festival-limited skins**: 13 still-frame skins cut from dsh-pet's seasonal actions (lion-dance head for Spring Festival, tangyuan for Lantern Festival, mooncake for Mid-Autumn, Christmas tree for Christmas…). During festivals the pet idles in that skin instead of the looping idle video; missing skin files fall back to the old look + emoji headwear.
- **Fix "stuck after returning from background"**: on resume the page is told to re-play animations the system paused (tapping the pet also resumes them); if the WebView renderer was reclaimed in background the screen is rebuilt instead of showing a dead image.
- **New Korean UI** (6th language): main UI, buttons and charity/festival/location hints in Korean; long-tail sentences fall back to English.

### 2.8.6 (plugin 2.3.19)
- **Fix missed taps & double-fire**: panel buttons/switches no longer get swallowed by the pull gesture; pet clicks no longer fire twice from the pointer + touch paths.
- **Fix dance/twirl animation**: the `dance` state now maps to a real animation — "dance" commands and the "twirl" pill actually play.
- **Fix settings lost on restart**: loading config swapped in a new object without updating `window.CFG`, so saved settings (size, always-on-top, charity link…) weren't read back next launch — reference is now synced.
- **New public-service tab**: four themes — anti-fraud/cybersecurity, environment/energy/recycling, fire/traffic safety, elder & child protection — each noting its source country/region, with global topics marked "Global". Sources cover China, Japan and the UN; UN entries (HeForShe, #BeatPlasticPollution, Zero Hunger) add a multilingual note and applicable countries/regions. Original illustrations + five-language copy, no third-party ads copied.
- **"Go to an official charity platform" button** on that tab: not labelled "donate" (individuals may not raise funds publicly); tapping opens a confirm showing the target domain and "This app never handles donations — your gift goes directly to that platform"; only then does it open. Defaults to Tencent Gongyi; the link lives in config and can be edited on the page.
- Wider tap threshold to reduce "tapped but nothing happened" from tiny finger jitter.

### 2.8.5 (plugin 2.3.18)
- **Pull gesture**: pull down far to close the panel, pull slightly to refresh; indicator follows the finger, springs back, spins while refreshing.
- **Festival mood**: festival colors + corner decoration + snow + festival animation; a festival headwear prop sits on top (character model unchanged); snow is no longer disabled by performance/lite FX mode.
- **Voice / text action commands**: say "dance, sleep, happy, wave, eat, stretch..." to trigger the matching action locally, no LLM round-trip.
- **Drag / throw reaction**: play the lifted-drag pose on pickup, a scared reaction on a hard throw; click feedback routed to the reliable touch path to fix occasional missed taps.
### 2.8.4 (plugin 2.3.17)
- **Unify UI transitions in the HyperOS4 style**: soft spring, standard ease-out, entry with a slight scale and fade. Covers panel open/close, tab swipes, popovers/bubbles/right-click menu, switch slides, button press, pull-to-refresh.
- Pet idle sway, talk/dance/hop character animations and the drag squash spring stay as before.

### 2.8.3 (plugin 2.3.16)
- **Fix pet ghosting**: once the video takes over, the fallback static PNG is hidden so it no longer stacks on the video; the two videos switch to front only after the new video's first frame is ready, avoiding two frames overlaid.
- Video horizontal centering no longer uses the transform reserved for drag tilt, so the drag pose stays aligned.

### 2.8.2 (plugin 2.3.15)
- **Full animation set restored**: 115 transparent dsh-pet webm clips, two videos cross-fading to avoid black frames; idle, tap response, drag feedback, movement and random idle loops play automatically.
- **Original-style right-click menu**: on desktop, right-click the pet to open the cascading menu (chat, mumble, sleep, wake, actions, reset position); “Actions” has 13 categories with 100+ clips to pick; on Android, pick actions by group in the panel.
- **Festival action linkage**: a seasonal clip plays automatically on festival days (red envelope, moon viewing, Halloween trick-or-treat, Christmas decoration, etc.).
- **New Linux build**: a Linux x64 tarball, alongside Windows and Android.

### 2.8.1 (plugin 2.3.14)
- Fix the pet bubble showing only `null` when tapped: Chinese is the source language, so `I18N.tr()` returns `null` there to mean “keep the original”, but the bubble ran it through `String()` and printed `"null"`. Added `I18N.tx()` (falls back to the original text) for the bubble and the FPS status line, plus a `"null"` guard in `Pet.say` / `sayQuiet`.

### 2.8.0 (plugin 2.3.13)
> Festival skins plus tilt sensing make this a larger feature generation, so the version moves from 2.7.10 to 2.8.0. The content matches the 2.7.10 build — installing over it is fine.

- Fixed `Cannot access 'body' before initialization`: the response-parsing variable shadowed the request body, so every chat failed before it was sent
- Fixed candidate paths: with a `/v1` base the client no longer builds `.../v1/api/chat` (a guaranteed 404); `/api/chat` now uses the origin
- 404 candidates in the connection test now read "no endpoint here, ignore it"
- Festival look: 13 festivals in one table — only the three background glows, one corner ornament and the snow change; the layout never moves. It switches in 3 days early and lingers 1 day
- Lunar festivals are no longer hard-coded to solar dates: a built-in 1900–2098 lunar table computes Spring Festival, Lantern, Dragon Boat, Qixi and Mid-Autumn on the fly (2027 New Year's Day = Feb 6, Intl/ICU not used)
- Phone calendar on Android: `READ_CALENDAR` is requested, festivals are recognised from event titles ("Spring Festival", "Mid-Autumn", plus aliases like "New Year's Eve" or "Christmas Eve"); if nothing is found or permission is denied the local table takes over
- Tilt sensing: tilt the phone and the snow drifts downhill while the pet slides a few pixels; axes are corrected by `screen.orientation.angle`, with dead zone, low-pass and clamping so a small wobble won't send everything flying

### 2.7.9 (plugin 2.3.11)
- Rebuilt the tab swipe transition: the current page follows your finger 1:1 and the neighbour slides in from the other side; release past the threshold and it glides through, otherwise it springs back (260 ms, fast-out slow-in)
- Fixed swipe direction: swipe left goes to the next tab, swipe right goes back; first/last tab only rubber-bands 14% instead of hard-cutting
- Fixed empty pull-to-refresh text on the Chinese UI (Chinese is the source language, so `I18N.tr` returns null there — now uses `I18N.t`)
- No more stray horizontal scrollbar while the transition plays
- Fixed the null bubble: when the upstream sent `[DONE]` first, the plugin's fallback chunk landed after it and the client had already stopped reading; the fallback now goes out before the single `[DONE]`, and `content: null` from reasoning models falls back to `reasoning_content`

### 2.7.8 (plugin 2.3.10)
- Swipe the panel to switch tabs: swipe left on the Brain tab to get back to Chat, right for the next tab; edge tabs only rubber-band
- Pull to refresh (only when scrolled to top): re-scan endpoints, ping once, or reconnect danmaku; other tabs say there is nothing to refresh
- The pet can be dragged anywhere and always keeps 26px grabbable; thrown past the edge it bounces back with dsh-pet's physics
- The Android floating window can finally be dragged (it was pinned by its own bounds)

### 2.7.7 (plugin 2.3.9)
- Fixed the "Collapse ×" button on the conversation picker: the `#epPop.hidden` rule was missing, so the pop-up stuck on screen and never collapsed
- Added the missing `.sec.hidden` rule (pairing box, DeepSeek account box and scan output were affected too)
- Dropped the macOS and iOS builds: removed `ios/`, the `docs/` web build and the mac build config; back to Windows + Android

### 2.7.5 (plugin 2.3.7)
- Dragging now uses the sprite's real bounds, so all four directions reach the screen edge (horizontal used to be clamped to 6px)
- Removed the legacy idle-animation video layer and 115 webm files; the double image is gone and the Android package drops from 60MB to 4.2MB
- Bubble lines are translated before being typed out, so Traditional UI no longer shows Simplified text; window title, FPS line and license notes are covered too

### 2.7.4 (plugin 2.3.6)
- Search engines as a list: Baidu / Bing / Google / DuckDuckGo, pick your own and the choice is remembered locally
- The built-in browser is now part of the language system: toolbar, placeholder and error page follow the selected language, and the error page can retry with another engine

### 2.7.3 (plugin 2.3.5)
- UI, runtime-built status lines, About-page credits and licence notes, the Windows tray and context menus, and Android toasts / notifications / browser error page all follow the selected language
- TTS voice and model replies follow the language too (the system prompt tells the model to answer in the current UI language)
- Only one character art set remains; the old artwork was removed, and the corner handle resizes the window
- The endpoint chat popup can be collapsed, a wall of ping results folds itself, and the built-in search defaults to Baidu

### 2.7.2 (plugin 2.3.4)

- The "Brain → Endpoints" conversation pop-over used to cover most of the screen and run past the bottom edge, so there was nowhere left to tap to close it. It is now capped at 62% of the screen height, keeps a pinned "Collapse ×" header, and also closes when you tap its empty area.
- The pile of `ping` / `在吗？一句话回我` rows came from early "test connection" runs that opened a new session on every tap. Those — and sessions with no messages — are now collapsed automatically, with "N probe leftovers folded" shown in the header. Real conversations (e.g.「小鱼」) stay visible and selectable.
- The built-in browser, the Agent's `web_search`, and the panel's search shortcut now default to Baidu instead of Google. Bing and Google are still selectable inside the browser.

### 2.7.1 (plugin 2.3.3)

- One character set only: the pet is the dsh-pet artwork plus its transparent animations. The old fish artwork (`fish_idle` / `fish_blink`) and its source files are gone from the package and from the code.
- The fallback still image shown when the video layer cannot start is now a transparent first frame pulled from `idle.webm` (`assets/dshpet/idle.png`), so offline or on old WebViews you still see the new character.
- No more two-image blink trick — the new character animates itself.
- Promo and tutorial pages use the new art too.

### 2.7.0 (plugin 2.3.2)

- **Five UI languages**: Simplified Chinese, Traditional Chinese (HK), Traditional Chinese (TW), English, Japanese. HK is generated with OpenCC `s2hk` (軟件 / 網絡 / 打印機 / 影片), TW keeps Taiwan wording; `zh-HK` / `zh-MO` resolve to HK, `zh-TW` / `Hant` to TW
- **Drag feel now matches dsh-pet**: over-damped spring follow (K=200 / C=30), release velocity estimated from the pointer trail, gravity 1400 px/s², 0.78 bounce on edges, 2.5 contact friction, landing squash driven by impact speed (220 ms down to 55%), body tilts toward the velocity in flight and eases back at 18 Hz once it lands
- Throw it hard and it really flies: the Windows main process moves the window frame by frame; Android throws inside the page (settles within 3 s). No click-through while airborne
- **New bottom-right drag grip**: drag it to resize (window bounds on Windows, character height / overlay on Android); it springs back and remembers the size
- Dragging itself is softer — pointer jitter is absorbed by the spring instead of snapping 1:1


### 2.6.0 (plugin 2.3.1)

- Added **Traditional Chinese** and **Japanese** to the UI, and polished the English copy; the language switcher lives under About → Language and follows the system by default
- New **Xiaoyu voice** option under "Speaking voice": every line opens with a 1.8-second real clip, then the engine reads the text; clips are pre-recorded, no voice cloning
- New `assets/voice/clips/` (6 clips, ~15 KB each) — APK size essentially unchanged
- About page now explains the voice option: the clip is an opener only and is never used for synthesis

### 2.5.0 (plugin 2.3.0)

- Voice asset switched to the first-party recording `dafayu.mp3` (supplied by the author); "Play a clip" is back under Voice
- Plugin: `/pet/info` reports upstream state, `X-No-Store` probes stop creating sessions, the conversation list hides empty and duplicate entries

### 2.3.1

Fixed three long-standing Windows-only problems, all traced to code:

- **Black rectangle around the window**: `html,body` painted `#0d1830` while the window was created with `transparent: true`, so the whole window turned into a near-black box. Desktop builds now add a `desk` class to make `html` + `body` transparent.
- **Even worse black edges**: the glass effect used `backdrop-filter`, but a transparent window has no desktop content behind it to sample, so Chromium degraded it into a grey block. `backdrop-filter` is now off on desktop in favour of a solid glass colour.
- **Window could not be dragged**: click-through used a 70 ms throttle, so a fast mouse beat the restore call and the press was swallowed. Now the hot zone restores instantly, click-through re-arms 180 ms after leaving, the zone is padded by 18 px, and it never arms while the button is held.
- **Window could not be closed**: `close` was intercepted with `preventDefault() + hide()` on top of `skipTaskbar: true`, leaving no taskbar icon and no context menu. Added a right-click menu (quit), a tray balloon on first close, a taskbar fallback when the tray is unavailable, and off-screen window recovery.

## License

MIT (code). The voice recording is first-party material distributed with the app — keep the attribution if you redistribute it.
