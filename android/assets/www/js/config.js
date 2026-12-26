/* 配置：本地持久化（Windows 存在 userData，Android 存在 App 私有目录） */
(function () {
  const KEY = 'xiaoyu.pet.config.v1';

  const PRESETS = {
    dsh:    { base: 'http://127.0.0.1:8000/v1', model: 'deepseek-chat' },
    dsha:   { base: 'http://127.0.0.1:8080/v1', model: 'deepseek-chat' },
    deepseek:{ base: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    ollama: { base: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' },
    custom: { base: '', model: '' }
  };

  const DEFAULT_PERSONA =
`你是「{name}」，一条蓝色的大肥鱼，住在用户电脑桌面上，陪他打《三角洲行动》。
自称"本鱼"。嘴硬心软、爱摆烂、超爱睡觉、被念了会小声哈气但马上又怂。
规矩：
1. 说话短，一般 1~2 句，最多 40 字，像微信语音那样口语。
2. 不用 emoji 堆砌，不用列表，不说"作为一个AI"。
3. 用户说累/烦/考差了就先哄一句，再给一句特别具体的建议。
4. 被叫去干活（开网页、开程序、记事、做动作）就干脆照做，做完用一句话汇报。`;

  const DEFAULTS = {
    petName: '小鱼',
    apiBase: '', apiModel: '', apiKey: '', dshConv: '',
    preset: '', persona: DEFAULT_PERSONA,
    agentOn: true, ttsOn: true,
    autoListen: true, showListen: true,
    asrProvider: 'auto', asrBase: '', asrModel: 'whisper-1', asrKey: '', sens: 1.0,
    ttsRate: 1.0,
    roaming: true, alwaysTop: true, autoSleep: true,
    petSize: 220,
    liveOn: false, liveSource: 'clipboard', livePort: '47653', liveRead: true, liveFilter: true,
    alphaHit: true,
    firstRun: true,
    memory: []
  };

  let cfg = Object.assign({}, DEFAULTS);

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) cfg = Object.assign({}, DEFAULTS, JSON.parse(raw));
    } catch (e) {}
    return cfg;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {}
    if (window.Bridge && Bridge.saveConfig) Bridge.saveConfig(JSON.stringify(cfg));
  }
  function reset() { cfg = Object.assign({}, DEFAULTS); save(); }

  window.CFG = cfg;
  window.CONFIG = { load, save, reset, DEFAULTS, PRESETS, KEY, get personaText() {
    return (cfg.persona || DEFAULT_PERSONA).replace(/\{name\}/g, cfg.petName || '小鱼');
  } };
})();
