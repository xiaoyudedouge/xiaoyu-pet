/* 本地指令：语音识别 / 打字输入进来的句子，先在这里短路成桌宠动作。
   命中就直接点播动作 + 气泡回应，不再发给大模型；未命中才走 AI 对话。
   动作素材来自 dsh-pet webm（assets/dshpet/webm），方法由 PetAct / Pet 提供。 */
(function () {
  /* 规范化：去标点、空格、转小写，方便「包含」匹配 */
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[\s，。！？、,.!?!~～·…'"“”‘’]/g, '');
  }
  const P = () => window.PetAct;

  /* 每条：keys 触发词；run 执行动作；reply 气泡回应 */
  const RULES = [
    { keys: ['睡觉', '睡了', '睡一会', '躺一会', '小憩', '困了想睡'],
      run: () => P() && P().sleep(), reply: '好，本鱼眯一会～' },
    { keys: ['起床', '醒来', '醒醒', '睡醒了', '起来了', '起来吧'],
      run: () => P() && P().wake(), reply: '起来啦！' },
    { keys: ['跳舞', '跳个舞', '跳支舞', '扭一下', '蹦迪'],
      run: () => { if (window.Pet && Pet.dance) Pet.dance(); }, reply: '跳一段！' },
    { keys: ['开心', '高兴', '庆祝', '加油', '欢呼', '雀跃', '高兴点'],
      run: () => P() && P().cheer(), reply: '开心！' },
    { keys: ['挥手', '打招呼', '招手', '拜拜', '再见'],
      run: () => P() && P().play('click-wave'), reply: '嗨～' },
    { keys: ['你好', '您好'],
      run: () => P() && P().play('click-wave'), reply: '你好呀！' },
    { keys: ['害羞', '不好意思', '羞答答'],
      run: () => P() && P().play('click-shy'), reply: '哎呀…' },
    { keys: ['生气', '傲娇', '噘嘴', '气鼓鼓', '闹脾气', '不高兴'],
      run: () => P() && P().play('click-pout'), reply: '哼！' },
    { keys: ['挠痒', '痒痒', '逗我', '咯咯笑'],
      run: () => P() && P().play('click-tickle'), reply: '咯咯咯，别挠啦～' },
    { keys: ['跳一下', '跳跃', '蹦跳', '抓东西', '抓头顶'],
      run: () => P() && P().play('jump-catch'), reply: '接住啦！' },
    { keys: ['吐泡泡', '泡泡'],
      run: () => P() && P().play('bubbles'), reply: '咕噜咕噜～' },
    { keys: ['吃饭', '吃点', '饿了', '吃米饭', '吃白饭', '喂我'],
      run: () => P() && P().play('eat-rice'), reply: '真香！' },
    { keys: ['伸懒腰', '伸个懒腰'],
      run: () => P() && P().play('stretch'), reply: '舒展一下～' },
    { keys: ['打哈欠', '哈欠', '困困'],
      run: () => P() && P().play('yawn'), reply: '啊呜——' },
    { keys: ['东张西望', '看看四周', '张望', '到处看看'],
      run: () => P() && P().play('look-around'), reply: '看看有啥呢。' },
    { keys: ['深度思考', '沉思', '想一想', '思考一下', '想想看'],
      run: () => P() && P().play('thinking-deep'), reply: '让本鱼想想…' },
    { keys: ['碎碎念', '念叨', '碎碎念一下'],
      run: () => P() && P().mumble(), reply: '念叨念叨～' },
    { keys: ['小跑', '跑步', '跑一跑', '跑起来'],
      run: () => P() && P().play('run-happy'), reply: '溜达小跑一下！' },
    { keys: ['害怕', '吓一跳', '被吓', '胆小', '受惊'],
      run: () => P() && P().scared(), reply: '吓我一跳！' },
    { keys: ['忙起来', '工作', '忙碌'],
      run: () => P() && P().busy(), reply: '忙起来咯。' },
    { keys: ['思考', '想想', '想问题'],
      run: () => P() && P().think(), reply: '在想问题呢。' },
    { keys: ['累了', '疲惫', '累得', '休息下', '好累'],
      run: () => P() && P().tired(), reply: '有点累啦…' },
    { keys: ['回原位', '回到原位', '复位', '回桌面', '回来', '回到中间'],
      run: () => { if (window.Pet && Pet.resetPos) Pet.resetPos(); }, reply: '回来啦。' },
    { keys: ['随机', '随便', '随便来一个', '来一个动作', '随便跳'],
      run: () => P() && P().random(), reply: '随机来一个！' },
  ];

  /* 关键词长的优先，避免「想想」被短词抢走 */
  RULES.forEach(r => r._keys = r.keys.map(norm));
  RULES.sort((a, b) => Math.max(...b._keys).length - Math.max(...a._keys).length);

  function exec(text) {
    const t = norm(text);
    if (!t) return null;
    for (const r of RULES) {
      if (r._keys.some(k => k && t.indexOf(k) >= 0)) return r;
    }
    return null;
  }

  window.XY_CMD = { exec, rules: RULES };
})();
