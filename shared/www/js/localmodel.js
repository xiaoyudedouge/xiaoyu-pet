/* 内置本地小模型：给没有 DSH / DSHA 的用户用。
 * 引擎是 llama.cpp（MIT），模型是 Qwen3 两档（Apache-2.0，GGUF Q4_K_M）：
 *   fast   = Qwen3-0.6B（极速，约 378MB）
 *   better = Qwen3-1.7B（好一点，约 1.03GB，中文更顺）
 * 引擎启动带 --reasoning off（新版本已弃用 --chat-template-kwargs enable_thinking），不让 Qwen3 一直「想」。
 * 两个版本：离线版安装包自带两档模型（直接释放/直接读）；标准版首次用时联网下载（只下一次，选哪档下哪档）。
 * 两版都能完全在本机离线跑：
 * 127.0.0.1:18082/v1，model = xiaoyu-local。界面上凡是它出现的地方都明确标「本地模型（本机运行 · 不联网）」。 */
(function () {
  const PORT = 18082;
  const BASE = 'http://127.0.0.1:18082/v1';
  const MODEL_ID = 'xiaoyu-local';
  const TIERS = [
    { id: 'fast', name: 'Qwen3-0.6B', size: 396705472, sizeText: '378MB', sizeTextEn: '378 MB' },
    { id: 'better', name: 'Qwen3-1.7B', size: 1107409472, sizeText: '1.03GB', sizeTextEn: '1.03 GB' }
  ];
  const tierOf = id => TIERS.find(t => t.id === id) || TIERS[0];

  // 动态状态文案（跟随界面语言；i18n 的静态表管 HTML，这里管运行时拼出来的行）
  const TXT = {
    zh: {
      acct: '🧠 本地模型（本机运行 · 不联网）',
      acct_b: '🧠 本地模型（离线版 · 本机运行 · 不联网）',
      tag: '🧠 当前大脑：本地模型 · {0} · 本机运行，不联网，不用 DSH/DSHA',
      badge_run: '● 本地模型运行中 · {0}（本机）', badge_idle: '{0} 模型已下载 · 未启用', badge_idle_b: '{0} 已内置 · 未启用', badge_none: '未启用（首次约需下载 {1}）',
      badge_busy: '正在准备本地模型…', badge_err: '本地模型出错', badge_off: '这个平台暂不支持内置本地小模型', badge_noeng: '安装包缺少本地模型引擎',
      run_line: '本地模型已启动：127.0.0.1:18082 · {0} · llama.cpp · 完全在本机跑，不联网（已关思考，直接出话）',
      tiers_line: '两档：极速 Qwen3-0.6B（约 378MB）{0} ｜ 好一点 Qwen3-1.7B（约 1.03GB）{1}',
      tiers_line_b: '离线版 · 安装包自带两档：极速 Qwen3-0.6B（378MB）{0} ｜ 好一点 Qwen3-1.7B（1.03GB）{1} · 不用联网下载',
      dl: '正在下载 {0} {1}%（共约 {2}）',
      cp: '正在从安装包释放 {0} {1}%（不用联网，只这一次）',
      prep: '正在准备本地模型…', starting: '正在启动本地模型（{0}）…', err: '启动失败：{0}',
      btn_dl: '下载并启用 {0}', btn_en: '启用 {0}', btn_ready: '已启用（点一下重新连接）', btn_busy: '正在准备，请稍候…',
      btn_switch: '切换到 {0}', btn_stop: '停止本地小模型',
      say_on: '本地小模型装好了（{0}），现在不联网也能聊。', say_fail: '本地模型没启动成功，看看大脑页写的出错原因。'
    },
    tw: {
      acct: '🧠 本地模型（本機執行 · 不連網）',
      acct_b: '🧠 本地模型（離線版 · 本機執行 · 不連網）',
      tag: '🧠 目前大腦：本地模型 · {0} · 本機執行，不連網，不用 DSH/DSHA',
      badge_run: '● 本地模型執行中 · {0}（本機）', badge_idle: '{0} 模型已下載 · 未啟用', badge_idle_b: '{0} 已內建 · 未啟用', badge_none: '未啟用（首次約需下載 {1}）',
      badge_busy: '正在準備本地模型…', badge_err: '本地模型出錯', badge_off: '這個平台暫不支援內建本地小模型', badge_noeng: '安裝包缺少本地模型引擎',
      run_line: '本地模型已啟動：127.0.0.1:18082 · {0} · llama.cpp · 完全在本機跑，不連網（已關思考，直接出話）',
      tiers_line: '兩檔：極速 Qwen3-0.6B（約 378MB）{0} ｜ 好一點 Qwen3-1.7B（約 1.03GB）{1}',
      tiers_line_b: '離線版 · 安裝包自帶兩檔：極速 Qwen3-0.6B（378MB）{0} ｜ 好一點 Qwen3-1.7B（1.03GB）{1} · 不用連網下載',
      dl: '正在下載 {0} {1}%（共約 {2}）',
      cp: '正在從安裝包釋放 {0} {1}%（不用連網，只這一次）',
      prep: '正在準備本地模型…', starting: '正在啟動本地模型（{0}）…', err: '啟動失敗：{0}',
      btn_dl: '下載並啟用 {0}', btn_en: '啟用 {0}', btn_ready: '已啟用（點一下重新連線）', btn_busy: '正在準備，請稍候…',
      btn_switch: '切換到 {0}', btn_stop: '停止本地小模型',
      say_on: '本地小模型裝好了（{0}），現在不連網也能聊。', say_fail: '本地模型沒啟動成功，看看大腦頁寫的出錯原因。'
    },
    hk: {
      acct: '🧠 本地模型（本機運行 · 不連網）',
      acct_b: '🧠 本地模型（離線版 · 本機運行 · 不連網）',
      tag: '🧠 目前大腦：本地模型 · {0} · 本機運行，不連網，不用 DSH/DSHA',
      badge_run: '● 本地模型運行中 · {0}（本機）', badge_idle: '{0} 模型已下載 · 未啟用', badge_idle_b: '{0} 已內置 · 未啟用', badge_none: '未啟用（首次約需下載 {1}）',
      badge_busy: '正在準備本地模型…', badge_err: '本地模型出錯', badge_off: '這個平台暫不支援內置本地小模型', badge_noeng: '安裝包缺少本地模型引擎',
      run_line: '本地模型已啟動：127.0.0.1:18082 · {0} · llama.cpp · 完全在本機跑，不連網（已關思考，直接出話）',
      tiers_line: '兩檔：極速 Qwen3-0.6B（約 378MB）{0} ｜ 好一點 Qwen3-1.7B（約 1.03GB）{1}',
      tiers_line_b: '離線版 · 安裝包自帶兩檔：極速 Qwen3-0.6B（378MB）{0} ｜ 好一點 Qwen3-1.7B（1.03GB）{1} · 不用連網下載',
      dl: '正在下載 {0} {1}%（共約 {2}）',
      cp: '正在從安裝包釋放 {0} {1}%（不用連網，只這一次）',
      prep: '正在準備本地模型…', starting: '正在啟動本地模型（{0}）…', err: '啟動失敗：{0}',
      btn_dl: '下載並啟用 {0}', btn_en: '啟用 {0}', btn_ready: '已啟用（點一下重新連接）', btn_busy: '正在準備，請稍候…',
      btn_switch: '切換到 {0}', btn_stop: '停止本地小模型',
      say_on: '本地小模型裝好了（{0}），現在不連網也能聊。', say_fail: '本地模型沒啟動成功，看看大腦頁寫的出錯原因。'
    },
    en: {
      acct: '🧠 Local model (on-device · offline)',
      acct_b: '🧠 Local model (offline edition · on-device · no network)',
      tag: '🧠 Current brain: local model · {0} · runs on this device, offline, no DSH/DSHA needed',
      badge_run: '● Local model running · {0} (on-device)', badge_idle: '{0} downloaded · not enabled', badge_idle_b: '{0} bundled · not enabled', badge_none: 'Not enabled (first time downloads {1})',
      badge_busy: 'Preparing local model…', badge_err: 'Local model error', badge_off: 'Built-in local model is not supported on this platform', badge_noeng: 'This package is missing the local model engine',
      run_line: 'Local model is running: 127.0.0.1:18082 · {0} · llama.cpp · runs entirely on this device, offline (thinking disabled)',
      tiers_line: 'Two tiers: Fast Qwen3-0.6B (~378 MB){0} | Better Qwen3-1.7B (~1.03 GB){1}',
      tiers_line_b: 'Offline edition · both tiers bundled: Fast Qwen3-0.6B (378 MB){0} | Better Qwen3-1.7B (1.03 GB){1} · no download needed',
      dl: 'Downloading {0} {1}% (~{2} in total)',
      cp: 'Unpacking {0} from the installer {1}% (offline, one time only)',
      prep: 'Preparing local model…', starting: 'Starting local model ({0})…', err: 'Failed to start: {0}',
      btn_dl: 'Download & enable {0}', btn_en: 'Enable {0}', btn_ready: 'Enabled (tap to reconnect)', btn_busy: 'Preparing, please wait…',
      btn_switch: 'Switch to {0}', btn_stop: 'Stop local model',
      say_on: 'Local mini model is ready ({0}) — chat works offline now.', say_fail: 'The local model did not start; check the error on the Brain tab.'
    },
    ja: {
      acct: '🧠 ローカルモデル（この端末で実行 · オフライン）',
      acct_b: '🧠 ローカルモデル（オフライン版 · この端末で実行 · ネット不要）',
      tag: '🧠 現在のブレイン：ローカルモデル · {0} · この端末内で実行、オフライン、DSH/DSHA 不要',
      badge_run: '● ローカルモデル実行中 · {0}（この端末）', badge_idle: '{0} ダウンロード済み · 未起動', badge_idle_b: '{0} 同梱済み · 未起動', badge_none: '未起動（初回は約 {1} をダウンロード）',
      badge_busy: 'ローカルモデルを準備中…', badge_err: 'ローカルモデルでエラー', badge_off: 'このプラットフォームは内蔵ローカルモデルに非対応です', badge_noeng: 'パッケージにローカルモデルエンジンが入っていません',
      run_line: 'ローカルモデル起動済み：127.0.0.1:18082 · {0} · llama.cpp · 完全にこの端末内で動作、オフライン（思考オフ）',
      tiers_line: '2 段階：高速 Qwen3-0.6B（約 378MB）{0} ｜ 高品質 Qwen3-1.7B（約 1.03GB）{1}',
      tiers_line_b: 'オフライン版 · インストーラーに 2 段階とも同梱：高速 Qwen3-0.6B（378MB）{0} ｜ 高品質 Qwen3-1.7B（1.03GB）{1} · ダウンロード不要',
      dl: '{0} をダウンロード中 {1}%（合計約 {2}）',
      cp: 'インストーラーから {0} を展開中 {1}%（オフライン・初回のみ）',
      prep: 'ローカルモデルを準備中…', starting: 'ローカルモデルを起動中（{0}）…', err: '起動失敗：{0}',
      btn_dl: '{0} をダウンロードして有効化', btn_en: '{0} を有効化', btn_ready: '有効（タップで再接続）', btn_busy: '準備中、少々お待ちください…',
      btn_switch: '{0} に切替', btn_stop: 'ローカルモデルを停止',
      say_on: 'ローカル小型モデルの準備ができました（{0}）。オフラインでも会話できます。', say_fail: 'ローカルモデルを起動できませんでした。ブレインタブのエラーを確認してください。'
    },
    ko: {
      acct: '🧠 로컬 모델(이 기기에서 실행 · 오프라인)',
      acct_b: '🧠 로컬 모델(오프라인 버전 · 이 기기에서 실행 · 네트워크 불필요)',
      tag: '🧠 현재 브레인: 로컬 모델 · {0} · 이 기기에서 실행, 오프라인, DSH/DSHA 불필요',
      badge_run: '● 로컬 모델 실행 중 · {0}(이 기기)', badge_idle: '{0} 다운로드됨 · 미사용', badge_idle_b: '{0} 내장됨 · 미사용', badge_none: '미사용(처음에는 약 {1} 다운로드)',
      badge_busy: '로컬 모델 준비 중…', badge_err: '로컬 모델 오류', badge_off: '이 플랫폼은 내장 로컬 모델을 지원하지 않습니다', badge_noeng: '패키지에 로컬 모델 엔진이 없습니다',
      run_line: '로컬 모델 실행 중: 127.0.0.1:18082 · {0} · llama.cpp · 전부 이 기기에서 실행, 오프라인(생각 끔)',
      tiers_line: '2단계: 고속 Qwen3-0.6B(약 378MB){0} | 고품질 Qwen3-1.7B(약 1.03GB){1}',
      tiers_line_b: '오프라인 버전 · 설치 파일에 2단계 모두 내장: 고속 Qwen3-0.6B(378MB){0} | 고품질 Qwen3-1.7B(1.03GB){1} · 다운로드 불필요',
      dl: '{0} 다운로드 중 {1}%(총 약 {2})',
      cp: '설치 파일에서 {0} 꺼내는 중 {1}%(오프라인, 이번 한 번만)',
      prep: '로컬 모델 준비 중…', starting: '로컬 모델 시작 중({0})…', err: '시작 실패: {0}',
      btn_dl: '{0} 다운로드 및 활성화', btn_en: '{0} 활성화', btn_ready: '활성화됨(탭하여 다시 연결)', btn_busy: '준비 중, 잠시만 기다려 주세요…',
      btn_switch: '{0}(으)로 전환', btn_stop: '로컬 모델 중지',
      say_on: '로컬 소형 모델 준비 완료({0}). 이제 오프라인에서도 대화됩니다.', say_fail: '로컬 모델이 시작되지 않았습니다. 브레인 탭의 오류를 확인하세요.'
    }
  };
  function lang() { const c = (window.I18N && window.I18N.code) || 'zh'; return TXT[c] ? c : 'zh'; }
  function T(key, a, b, c2) {
    let s = (TXT[lang()] && TXT[lang()][key]) || TXT.zh[key] || key;
    if (a != null) s = s.replace('{0}', String(a));
    if (b != null) s = s.replace('{1}', String(b));
    if (c2 != null) s = s.replace('{2}', String(c2));
    return s;
  }
  const sizeText = t => lang() === 'en' ? t.sizeTextEn : t.sizeText;
  const doneMark = (yes, bundled) => {
    const c = lang();
    if (c === 'en') return bundled ? (yes ? ' ✓ bundled' : ' · not bundled') : (yes ? ' ✓ downloaded' : ' · not downloaded');
    if (c === 'tw') return bundled ? (yes ? ' ✓ 已內建' : ' · 未內建') : (yes ? ' ✓ 已下載' : ' · 未下載');
    if (c === 'hk') return bundled ? (yes ? ' ✓ 已內置' : ' · 未內置') : (yes ? ' ✓ 已下載' : ' · 未下載');
    if (c === 'ja') return bundled ? (yes ? ' ✓ 同梱済み' : ' · 未同梱') : (yes ? ' ✓ ダウンロード済み' : ' · 未ダウンロード');
    if (c === 'ko') return bundled ? (yes ? ' ✓ 내장됨' : ' · 미내장') : (yes ? ' ✓ 다운로드됨' : ' · 미다운로드');
    if (bundled) return yes ? ' ✓ 已内置' : ' · 未内置';
    return yes ? ' ✓ 已下载' : ' · 未下载';
  };

  const LM = {
    PORT, BASE, MODEL_ID, TIERS,
    _last: { supported: true, engine: true, running: false, tiers: [], tier: 'fast' },
    _busy: false,
    _wired: false,

    t(key, a, b, c2) { return T(key, a, b, c2); },
    tierId() { const c = window.CFG || {}; return tierOf(c.localTier).id; },
    tierInfo(id) { return tierOf(id || this.tierId()); },
    modelName(id) {
      const st = this._last || {};
      if (!id && st.running && st.modelName) return st.modelName;
      if (!id && st.modelName && st.phase && st.phase !== 'idle' && st.phase !== 'error') return st.modelName;
      return this.tierInfo(id).name;
    },

    isLocalCfg() {
      const c = window.CFG || {};
      return c.preset === 'local' || /:18082(\/|$)/.test(String(c.apiBase || ''));
    },

    _wire() {
      if (this._wired) return;
      this._wired = true;
      try { Bridge.onLlm(d => this._onEvent(d)); } catch (e) {}
    },

    _onEvent(d) {
      if (!d || !d.phase) return;
      if (d.phase === 'download' || d.phase === 'extract') {
        this._last.phase = d.phase; this._last.progress = d.progress | 0; this._last.dlTier = d.tier || this.tierId();
        this._render({ phase: d.phase, progress: d.progress | 0, tier: this._last.dlTier, tiers: this._last.tiers || [], engine: true, supported: true });
      } else if (d.phase === 'starting' || d.phase === 'prepare') {
        this._render({ phase: d.phase, tier: d.tier || this.tierId(), tiers: this._last.tiers || [], engine: true, supported: true });
      } else if (d.phase === 'error') {
        this._last.error = d.error || '';
        this._render({ phase: 'error', error: d.error || '', tiers: this._last.tiers || [], engine: true, supported: true });
      }
    },

    async refresh() {
      this._wire();
      let st = {};
      try { st = await Bridge.llmStatus(); } catch (e) { st = {}; }
      st = st || {};
      if ((this._last.phase === 'download' || this._last.phase === 'extract') && !st.running && st.phase !== this._last.phase) {
        st.phase = this._last.phase; st.progress = this._last.progress; st.tier = this._last.dlTier || st.tier;
      }
      this._last = Object.assign({}, st);
      this._render(st);
      this._syncTierPills();
      this._syncEditionVersion(st);
      return st;
    },

    // 离线版在「关于」页把版本号显示成 Offline Ver-x.y.z，标准版仍显示 vX.Y.Z
    _syncEditionVersion(st) {
      const el = document.getElementById('aboutVer');
      if (!el) return;
      const v = window.XY_APP_VERSION || '';
      el.textContent = this.isOffline(st) ? ('Offline Ver-' + v) : ('v' + v);
    },

    _syncTierPills() {
      const sel = this.tierId();
      document.querySelectorAll('#llmTiers .pill').forEach(p => p.classList.toggle('on', p.dataset.tier === sel));
    },

    isOffline(st) {
      const x = st || this._last || {};
      const tiers = x.tiers || [];
      return !!x.modelBundled || (tiers.length > 0 && tiers.every(t => !!t.bundled));
    },

    _tierLine(st) {
      const tiers = st.tiers || [];
      const info = id => { const x = tiers.find(t => t.id === id); return x ? x : tierOf(id); };
      const bundled = this.isOffline(st);
      const mark = id => { const x = info(id); return doneMark(!!x.present, !!(x.bundled || bundled)); };
      return T(bundled ? 'tiers_line_b' : 'tiers_line', mark('fast'), mark('better'));
    },

    _render(st) {
      const badge = document.getElementById('llmState');
      const out = document.getElementById('llmOut');
      const go = document.getElementById('llmGo');
      const stop = document.getElementById('llmStop');
      if (!badge) return;
      const sel = this.tierId();
      const selInfo = tierOf(sel);
      const selState = (st.tiers || []).find(t => t.id === sel);
      const selPresent = selState ? !!selState.present : !!st.modelPresent;
      const phase = st.phase || (this._busy ? 'prepare' : 'idle');
      const runningName = st.modelName || tierOf(st.tier || sel).name;
      if (this._busy && phase === 'idle') { badge.textContent = T('badge_busy'); if (go) { go.textContent = T('btn_busy'); go.disabled = true; } return; }
      if (st.supported === false && st.engine === false) {
        badge.textContent = T('badge_off');
        if (go) { go.disabled = true; go.textContent = T('btn_dl', selInfo.name); }
        if (stop) stop.disabled = true;
        return;
      }
      if (st.engine === false) {
        badge.textContent = T('badge_noeng');
        if (go) { go.disabled = true; go.textContent = T('btn_dl', selInfo.name); }
        return;
      }
      if (go) go.disabled = this._busy;
      if (stop) stop.disabled = !st.running && phase !== 'download' && phase !== 'extract' && phase !== 'starting' && phase !== 'prepare';
      if (phase === 'download' || phase === 'extract') {
        const p = st.progress == null ? 0 : (st.progress | 0);
        const dt = tierOf(st.tier || sel);
        const txt = phase === 'extract' ? T('cp', dt.name, p) : T('dl', dt.name, p, sizeText(dt));
        badge.textContent = (phase === 'extract' ? dt.name + ' · ' : dt.name + ' · ') + p + '%';
        if (out) out.textContent = txt;
        if (go) { go.textContent = T('btn_busy'); go.disabled = true; }
        return;
      }
      if (phase === 'starting' || phase === 'prepare') {
        badge.textContent = T('badge_busy');
        if (out) out.textContent = phase === 'starting' ? T('starting', tierOf(st.tier || sel).name) : T('prep');
        if (go) { go.textContent = T('btn_busy'); go.disabled = true; }
        return;
      }
      if (phase === 'error' || (st.error && !st.running)) {
        badge.textContent = T('badge_err');
        if (out) out.textContent = T('err', st.error || '');
        if (go) { go.textContent = T('btn_dl', selInfo.name); go.disabled = !!this._busy; }
        return;
      }
      if (st.running) {
        badge.textContent = T('badge_run', runningName);
        if (out) out.textContent = T('run_line', runningName) + '\n' + this._tierLine(st);
        if (go) {
          const same = (st.tier || sel) === sel;
          go.textContent = same ? T('btn_ready') : T('btn_switch', selInfo.name);
          go.disabled = false;
        }
        if (stop) stop.disabled = false;
        return;
      }
      if (selPresent) {
        badge.textContent = T((selState && selState.bundled) ? 'badge_idle_b' : 'badge_idle', selInfo.name);
        if (go) { go.textContent = T('btn_en', selInfo.name); go.disabled = false; }
        if (stop) stop.disabled = true;
      } else {
        badge.textContent = T('badge_none', selInfo.name, sizeText(selInfo));
        if (go) { go.textContent = T('btn_dl', selInfo.name); go.disabled = false; }
        if (stop) stop.disabled = true;
      }
      if (out) out.textContent = this._tierLine(st);
    },

    /** 把当前端点切到本地小模型并落盘（打上「本地模型」标记） */
    apply() {
      const st = this._last || {};
      const base = st.base || BASE;
      const model = st.model || MODEL_ID;
      const name = this.modelName();
      const label = '本地模型 · ' + name + (this.isOffline() ? '（离线版 · 本机运行）' : '（本机运行）');
      if (window.AI && AI.applyEndpoint) {
        AI.applyEndpoint({ base, model, key: '', preset: 'local', label, conv: '' });
      } else {
        window.CFG.apiBase = base; window.CFG.apiModel = model; window.CFG.apiKey = ''; window.CFG.preset = 'local';
        try { window.CONFIG.save(); } catch (e) {}
      }
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set('apiBase', base); set('apiModel', model); set('apiKey', '');
      try { window.__syncAcct && window.__syncAcct(); } catch (e) {}
      return { base, model, label };
    },

    /** 下载（如果所选档还没下）+ 启动 + 把客户端切到本地模型。返回最终状态对象。 */
    async enable(tierId) {
      this._wire();
      if (tierId) { window.CFG.localTier = tierOf(tierId).id; try { window.CONFIG.save(); } catch (e) {} }
      const sel = this.tierId();
      this._syncTierPills();
      if (!Bridge.llmSupported || !Bridge.llmSupported()) {
        const st = { supported: false, engine: false, error: 'unsupported' };
        this._render(st);
        return { ok: false, supported: false, error: 'unsupported' };
      }
      if (this._busy) return { ok: false, busy: true };
      this._busy = true;
      this._last.phase = 'prepare'; this._last.tier = sel;
      this._render({ supported: true, engine: true, phase: 'prepare', tier: sel, tiers: this._last.tiers || [] });
      let r = null;
      try { r = await Bridge.llmStart(sel); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
      this._busy = false;
      if (r && r.ok) {
        window.CFG.localTier = r.tier || sel;
        this._last = Object.assign({}, r);
        this.apply();
        this._render(r);
        try { window.__syncAcct && window.__syncAcct(); } catch (e) {}
        return r;
      }
      const err = (r && r.error) || 'unknown';
      this._last = Object.assign({}, this._last, r || {}, { running: false, phase: 'error', error: err });
      this._render(this._last);
      return Object.assign({}, r || {}, { ok: false, error: err });
    },

    /** 启动时/聊天失败时静默拉起（不下载、只启动所选档已下好的模型） */
    async autoStart(tierId) {
      this._wire();
      if (!Bridge.llmSupported || !Bridge.llmSupported()) return { ok: false, error: 'unsupported' };
      const sel = tierOf(tierId || this.tierId()).id;
      try {
        const st0 = await Bridge.llmStatus();
        this._last = Object.assign({}, st0 || {});
        this._render(st0 || { supported: false });
        if (st0 && st0.running && (st0.tier || 'fast') === sel) { if (this.isLocalCfg()) this.apply(); return Object.assign({ ok: true }, st0); }
        const tinfo = (st0.tiers || []).find(t => t.id === sel);
        const present = tinfo ? !!tinfo.present : !!st0.modelPresent;
        if (!st0 || !st0.engine || !present) { return { ok: false, error: 'model_missing' }; }
      } catch (e) {}
      this._busy = true;
      let r = null;
      try { r = await Bridge.llmStart(sel); } catch (e) { r = { ok: false, error: String(e) }; }
      this._busy = false;
      if (r && r.ok) {
        this._last = Object.assign({}, r);
        if (this.isLocalCfg() || (window.CFG && window.CFG.preset === 'local')) this.apply();
        this._render(r);
        return r;
      }
      this._last = Object.assign({}, this._last, r || {}, { running: false, phase: 'error', error: (r && r.error) || 'unknown' });
      this._render(this._last);
      return this._last;
    },

    async stop() {
      try { await Bridge.llmStop(); } catch (e) {}
      this._last = Object.assign({}, this._last, { running: false, phase: 'idle' });
      await this.refresh();
    }
  };

  window.LocalModel = LM;
})();
