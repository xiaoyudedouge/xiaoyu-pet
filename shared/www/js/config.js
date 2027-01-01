/* 配置：本地持久化（Windows 存在 userData，Android 存在 App 私有目录） */
(function () {
  const KEY = 'xiaoyu.pet.config.v1';

  const PRESETS = {
    dsh:    { base: 'http://127.0.0.1:8000/v1', model: 'deepseek-chat' },
    dsha:   { base: 'http://127.0.0.1:8080/v1', model: 'deepseek-chat' },
    deepseek:{ base: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    ollama: { base: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' },
    local:  { base: 'http://127.0.0.1:18082/v1', model: 'xiaoyu-local' },   // 内置本地小模型（llama.cpp + Qwen2.5-0.5B-Instruct，本机离线跑）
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
    apiBase: '', apiModel: '', apiKey: '', dsKey: '', dshConv: '',
    preset: '', persona: DEFAULT_PERSONA,
    agentOn: true, agentConfirm: true, ttsOn: true,
    autoListen: true, showListen: true,
    asrProvider: 'auto', asrBase: '', asrModel: 'whisper-1', asrKey: '', sens: 1.0,
    ttsRate: 1.0,
    ttsEngine: 'auto',   // auto：优先内置离线语音，失败回退系统；piper：只用内置；system：只用系统
    voiceClipOn: true,   // 「语音素材」按钮是否显示（素材来源见关于页）
    roaming: true, alwaysTop: true, autoSleep: true,
    petSize: 220,
    petSkin: 'video',
    perf: true,
    lowfx: true,
    onlyDesktop: true,
    glassHd: false,       // 安卓默认静态玻璃；开了才是实时模糊          // 关实时模糊（安卓低端机建议开），Windows 可关掉换满血玻璃
    clickThrough: false,  // 默认不点穿：悬浮窗很小，留着才能捏它
    apiOkUrl: '',
    convList: [],
    liveOn: false, liveSource: 'clipboard', livePort: '47653', liveRead: true, liveFilter: true,
    alphaHit: true,
    firstRun: true,
    memory: [],
    endpoints: [],   // 接入端点表：[{key,label,base,model,kind,conv}]
    convMap: {},     // 每个端点各自的对话绑定：{endpointKey: conversationId}
    gongyiUrl: '', // 公益页「前往官方公益平台」：留空 = 按所在地区推荐；手动改过才存这里
    gyRegion: '', // 手动选的地区代码（cn/hk/tw/jp/kr/intl），空 = 自动识别
    gyPicked: false, // 是否手动钉过链接（兼容旧版默认值）
    wxOn: true,     // 天气特效开关（2.9.0）：按实时天气在背景下雨/下雪/起雾/打雷
    wxGeo: null,    // 上次定位（只存两位小数经纬度，7 天有效）
    wxData: null    // 上次天气缓存（约 30 分钟有效）
  };

  let cfg = Object.assign({}, DEFAULTS);

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) cfg = Object.assign({}, DEFAULTS, JSON.parse(raw));
    } catch (e) {}
    window.CFG = cfg;   // load 会换新对象，这里必须同步引用，否则各模块拿到的还是启动时的旧对象（设置存了也读不回）
    return cfg;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {}
    if (window.Bridge && Bridge.saveConfig) Bridge.saveConfig(JSON.stringify(cfg));
  }
  function reset() { cfg = Object.assign({}, DEFAULTS); window.CFG = cfg; save(); }

  /* 端点标识：把 base 规范化成稳定的 key（去掉协议、末尾斜杠，统一小写） */
  function epKey(base) {
    return String(base || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
  }

  window.CFG = cfg;
  window.CONFIG = { load, save, reset, DEFAULTS, PRESETS, KEY, epKey, get personaText() {
    return (cfg.persona || DEFAULT_PERSONA).replace(/\{name\}/g, cfg.petName || '小鱼');
  } };
})();
