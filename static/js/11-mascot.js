// =====================================================================
// VocalRoom 歌姬桌寵（獨立零侵入模組）
//  - 每日／每週自動輪班 5 位看板娘＋5 人同台迷你演唱會＋手動換髮型／造型
//  - 跟歌自動換裝（吉他譜換吉他裝、副歌／高音換舞台裝、平時自然切換）
//  - 節奏律動（純 CSS transform + --mc-beat-ms，低頻 250ms 狀態同步，零 RAF）
//  - 夥伴偷偷亂入彩蛋＋爬上 Logo／黑膠 CD 坐著搖擺彩蛋
//  - 所有頂層識別字均以 mc / MASCOT_ 開頭，完全遵守 check_all.py 與 0px 零位移紅線
// =====================================================================
(() => {
'use strict';

const MASCOT_STORE_KEY = 'sing-mascot-v1';
const MASCOT_ORDER = ['hoshine', 'yoha', 'momo', 'hizuki', 'riko'];

const MASCOT_ROSTER = {
  hoshine: {
    id: 'hoshine',
    name: '星音',
    title: '元氣王牌主唱',
    accent: '#b8a4ff',
    glow: 'rgba(184,164,255,.36)',
    defaultLook: 'waifu',
    stageLook: 'stage',
    dailyLook: 'daily',
    guitarLook: 'guitar',
    looks: [
      { key: 'waifu',    label: '微編髮星空禮服', src: '/static/img/mascot/m1_waifu.png' },
      { key: 'daily',    label: '雙馬尾黑紫帽 T', src: '/static/img/mascot/m1_daily.png' },
      { key: 'guitar',   label: '雙馬尾木吉他',   src: '/static/img/mascot/m1_guitar.png' },
      { key: 'stage',    label: '雙馬尾星空裝',   src: '/static/img/mascot/m1_stage.png' },
      { key: 'straight', label: '氣質長直髮',     src: '/static/img/mascot/m1_straight.png' },
      { key: 'ponytail', label: '活力高馬尾',     src: '/static/img/mascot/m1_ponytail.png' }
    ],
    rx: {
      happy: '/static/img/mascot/m1_rx_happy.png',
      shock: '/static/img/mascot/m1_rx_shock.png',
      sleep: '/static/img/mascot/m1_rx_sleep.png'
    },
    greet: ['今天由我陪你唱～', '星音值班中♪', '一起衝高音吧！'],
    pet:   ['嘿嘿好癢喔♡', '再摸就要臉紅了…', '元氣補滿啦！', '這句交給你囉♪'],
    cheer: ['這句超穩！', '高音衝呀！', '音準太強了♡', '全場最亮星♪']
  },
  yoha: {
    id: 'yoha',
    name: '夜羽',
    title: '治癒耳機系',
    accent: '#7ca8ff',
    glow: 'rgba(124,168,255,.36)',
    defaultLook: 'waifu',
    stageLook: 'stage',
    dailyLook: 'daily',
    guitarLook: 'guitar',
    looks: [
      { key: 'waifu',  label: '微露肩音波帽 T', src: '/static/img/mascot/m2_waifu.png' },
      { key: 'daily',  label: '短髮耳機帽 T',   src: '/static/img/mascot/m2_daily.png' },
      { key: 'guitar', label: '坐墊抱木吉他',   src: '/static/img/mascot/m2_guitar.png' },
      { key: 'stage',  label: '短髮星空洋裝',   src: '/static/img/mascot/m2_stage.png' },
      { key: 'buns',   label: '俏皮雙丸子頭',   src: '/static/img/mascot/m2_buns.png' },
      { key: 'wavy',   label: '浪漫長波浪',     src: '/static/img/mascot/m2_wavy.png' }
    ],
    rx: {
      happy: '/static/img/mascot/m2_rx_happy.png',
      shock: '/static/img/mascot/m2_rx_shock.png',
      sleep: '/static/img/mascot/m2_rx_sleep.png'
    },
    greet: ['耳機戴好，陪你聽～', '今天夜羽值班喔', '慢慢唱就好♪'],
    pet:   ['嗯…好舒服～', '臉紅了啦…', '陪你多練一首♡', '節奏很舒服喔♪'],
    cheer: ['尾音超溫柔♡', '這段好治癒！', '音色好好聽♪', '穩穩的真好～']
  },
  momo: {
    id: 'momo',
    name: '櫻桃',
    title: '甜心溫柔系',
    accent: '#ff9ec6',
    glow: 'rgba(255,158,198,.36)',
    defaultLook: 'stage',
    stageLook: 'stage',
    dailyLook: 'stage',
    guitarLook: 'guitar',
    looks: [
      { key: 'stage',  label: '大波浪蕾絲復古麥', src: '/static/img/mascot/m3_stage.png' },
      { key: 'guitar', label: '側馬尾微露肩吉他', src: '/static/img/mascot/m3_guitar.png' }
    ],
    rx: null,
    greet: ['櫻桃來應援囉♡', '今天也要開心唱！', '甜度滿分開唱♪'],
    pet:   ['哇呀害羞啦♡', '被誇獎好開心～', '給你滿滿愛心♡', '好喜歡聽你唱！'],
    cheer: ['太好聽了吧♡', '這句甜到心裡！', '拍手拍手♪', '加油加油♡']
  },
  hizuki: {
    id: 'hizuki',
    name: '緋月',
    title: '冷豔搖滾御姐',
    accent: '#ff6e7f',
    glow: 'rgba(255,110,127,.36)',
    defaultLook: 'stage',
    stageLook: 'stage',
    dailyLook: 'stage',
    guitarLook: 'guitar',
    looks: [
      { key: 'stage',  label: '黑長直哥德蕾絲', src: '/static/img/mascot/m4_stage.png' },
      { key: 'guitar', label: '高馬尾皮衣電吉他', src: '/static/img/mascot/m4_guitar.png' }
    ],
    rx: null,
    greet: ['今晚我來壓場。', '拿出氣勢唱吧♪', '緋月就位了。'],
    pet:   ['…就准你摸一下', '別鬧，專心唱！', '哼，還不錯嘛♡', '臉才沒紅呢…'],
    cheer: ['氣場全開！', '這句夠帥氣♪', '飆上去別怕！', '不愧是你。']
  },
  riko: {
    id: 'riko',
    name: '璃光',
    title: '高貴大小姐',
    accent: '#f0cc82',
    glow: 'rgba(240,204,130,.36)',
    defaultLook: 'stage',
    stageLook: 'stage',
    dailyLook: 'stage',
    guitarLook: 'guitar',
    looks: [
      { key: 'stage',  label: '側編辮星空禮服', src: '/static/img/mascot/m5_stage.png' },
      { key: 'guitar', label: '緞帶半紮木吉他', src: '/static/img/mascot/m5_guitar.png' }
    ],
    rx: null,
    greet: ['請容我伴您高歌♪', '今日由璃光值班', '優雅地唱完吧♡'],
    pet:   ['哎呀真失禮♡', '這份心意收下囉', '真是拿你沒辦法～', '心情變好了呢♪'],
    cheer: ['真是優雅的一句！', '音準無可挑剔♡', '宛如星光般動人', '精彩極了♪']
  }
};

const MASCOT_CAMEO_LINES = [
  '偷看一下～',
  '唱得超好聽！',
  '我也要聽這首♪',
  '加油加油♡',
  '高音衝呀！',
  '換我應援啦♪',
  '剛剛那句超穩！'
];
const MASCOT_CAMEO_CLICK_LINES = [
  '被你發現了♡',
  '好啦多陪你一下～',
  '嘿嘿被抓包了！',
  '別趕我走嘛♪'
];
const MASCOT_OFF_LINES = [
  '再拉高一點點！',
  '差一點就準了～',
  '深呼吸再試一次！',
  '穩住氣息喔♪'
];
const MASCOT_PERCH_LOGO_LINES = [
  '偷偷坐 Logo 上♪',
  '上面風景好好♡',
  '不要趕我下去啦～',
  'Logo 好軟好好坐♪',
  '我在偷看你挑歌～'
];
const MASCOT_PERCH_CD_LINES = [
  'CD 上面搖好舒服♪',
  '跟著封面一起搖♡',
  '這張專輯好好聽！',
  '爬上來佔位子囉♪',
  '旋轉節奏好開心～'
];
const MASCOT_PERCH_CLICK_LINES = [
  '被抓到了♡',
  '再讓我坐一下嘛～',
  '雙擊我就跳下去喔',
  '這邊視野最棒了♪'
];
const MASCOT_GUITAR_LINES = [
  '換我刷吉他♪',
  '一起自彈自唱吧！',
  '吉他準備好囉♪'
];
const MASCOT_SLEEP_LINES = [
  '呼呼…休息一下',
  '等你播歌喔…zZ',
  '小小打個盹～'
];

// ---------- 持久化設定與執行期狀態 ----------
const mcCfg = {
  enabled: true,
  dutyMode: 'daily',
  member: 'hoshine',
  squadMode: false,
  cameoOn: true,
  minimized: false,
  looks: {},
  pos: null
};

const mcRt = {
  booted: false,
  syncTimer: 0,
  cameoSchedTimer: 0,
  cameoHideTimer: 0,
  bubbleTimer: 0,
  rxTimer: 0,
  perchHideTimer: 0,
  perchBubbleTimer: 0,
  perchClimbTimer: 0,
  perchNoteTimer: 0,
  touchBarTimer: 0,
  popOpen: false,
  playing: false,
  guitarOn: false,
  highNote: false,
  sleepy: false,
  beatMs: 600,
  effBpm: 100,
  lastActiveAt: Date.now(),
  lastVideoId: '',
  lastOutfitAt: 0,
  lastHighFxAt: 0,
  lastGoodCheerAt: 0,
  lastGoodCameoAt: 0,
  lastBadShockAt: 0,
  lastCameoEndAt: 0,
  lastCameoMember: '',
  cameoActive: false,
  cameoMember: '',
  goodStreakStart: 0,
  badStreakStart: 0,
  wasHome: false,
  perchActive: false,
  perchKind: '',
  perchMember: '',
  perchLook: '',
  perchTargetId: '',
  perchManual: false,
  lastPerchEndAt: 0,
  lastHomePerchAt: 0,
  lastCdPerchAt: 0,
  activeLookByMember: {},
  drag: null
};

// DOM 節點參考（全掛在 document.body）
const mcDom = {
  root: null,
  stage: null,
  bubble: null,
  rx: null,
  fx: null,
  bar: null,
  fab: null,
  fabImg: null,
  cameo: null,
  cameoBody: null,
  cameoImg: null,
  cameoBub: null,
  cameoFx: null,
  perch: null,
  perchWrap: null,
  perchImg: null,
  perchBub: null,
  perchFx: null,
  pop: null,
  units: []
};

// ---------- 工具函式 ----------
function mcPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function mcStrHash(str) {
  const s = String(str || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function mcDailyMemberId(dateObj) {
  const d = dateObj || new Date();
  const localDay = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const weekIdx = Math.floor((localDay + 3) / 7);
  const idx = ((localDay + weekIdx) % MASCOT_ORDER.length + MASCOT_ORDER.length) % MASCOT_ORDER.length;
  return MASCOT_ORDER[idx];
}

function mcActiveMemberId() {
  if (mcCfg.dutyMode === 'manual' && MASCOT_ROSTER[mcCfg.member]) return mcCfg.member;
  return mcDailyMemberId();
}

function mcGetMember(id) {
  return MASCOT_ROSTER[id] || MASCOT_ROSTER.hoshine;
}

function mcLookObj(member, lookKey) {
  const list = member.looks;
  for (let i = 0; i < list.length; i++) {
    if (list[i].key === lookKey) return list[i];
  }
  return list[0];
}

function mcLoadCfg() {
  try {
    const raw = (typeof sget === 'function')
      ? sget(MASCOT_STORE_KEY, null)
      : JSON.parse(localStorage.getItem(MASCOT_STORE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (typeof raw.enabled === 'boolean') mcCfg.enabled = raw.enabled;
      if (raw.dutyMode === 'daily' || raw.dutyMode === 'manual') mcCfg.dutyMode = raw.dutyMode;
      if (typeof raw.member === 'string' && MASCOT_ROSTER[raw.member]) mcCfg.member = raw.member;
      if (typeof raw.squadMode === 'boolean') mcCfg.squadMode = raw.squadMode;
      if (typeof raw.cameoOn === 'boolean') mcCfg.cameoOn = raw.cameoOn;
      if (typeof raw.minimized === 'boolean') mcCfg.minimized = raw.minimized;
      if (raw.looks && typeof raw.looks === 'object') mcCfg.looks = Object.assign({}, raw.looks);
      if (raw.pos && typeof raw.pos.right === 'number' && typeof raw.pos.bottom === 'number') {
        mcCfg.pos = { right: raw.pos.right, bottom: raw.pos.bottom };
      } else {
        mcCfg.pos = null;
      }
    }
  } catch (_) {}
}

function mcSaveCfg() {
  const payload = {
    enabled: mcCfg.enabled,
    dutyMode: mcCfg.dutyMode,
    member: mcCfg.member,
    squadMode: mcCfg.squadMode,
    cameoOn: mcCfg.cameoOn,
    minimized: mcCfg.minimized,
    looks: mcCfg.looks,
    pos: mcCfg.pos
  };
  try {
    if (typeof sset === 'function') sset(MASCOT_STORE_KEY, payload);
    else localStorage.setItem(MASCOT_STORE_KEY, JSON.stringify(payload));
  } catch (_) {}
}

function mcToast(msg) {
  try {
    if (typeof toast === 'function') toast(msg, 1800, 'now');
  } catch (_) {}
}

function mcEl(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function mcSvg(pathHtml) {
  const t = document.createElement('template');
  t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + pathHtml + '</svg>';
  return t.content.firstChild;
}

// ---------- 決定每位成員當前該穿哪套造型 ----------
function mcResolveLookKey(memberId, guitarOn, highNote, effBpm, playing, videoId) {
  const m = mcGetMember(memberId);
  const pinned = mcCfg.looks[memberId];
  if (pinned && pinned !== 'auto') {
    return mcLookObj(m, pinned).key;
  }
  if (guitarOn) return m.guitarLook;
  if (highNote || effBpm >= 122) return m.stageLook;
  if (playing) {
    if (m.dailyLook && m.dailyLook !== m.defaultLook && videoId) {
      const h = mcStrHash(videoId + ':' + memberId) % 3;
      if (h === 1) return m.dailyLook;
      if (h === 2) return m.stageLook;
    }
    return m.defaultLook;
  }
  return m.defaultLook;
}

// ---------- 粒子飄浮特效（純 DOM + CSS Keyframe，播完自動清除） ----------
function mcSpawnParticles(container, kind, count) {
  if (!container) return;
  const glyphs = kind === 'heart' ? ['♡', '♥']
    : kind === 'star' ? ['✦', '♪', '✧']
    : kind === 'zzz' ? ['z', 'Z']
    : ['♪', '♫'];
  const n = Math.min(5, count || 2);
  for (let i = 0; i < n; i++) {
    const p = mcEl('span', 'mcPt ' + (kind || 'note'), glyphs[i % glyphs.length]);
    const dx = Math.round((Math.random() - 0.5) * 42);
    const delay = i * 95;
    p.style.setProperty('--mc-dx', dx + 'px');
    p.style.animationDelay = delay + 'ms';
    container.appendChild(p);
    setTimeout(() => { if (p.parentNode) p.parentNode.removeChild(p); }, 1650 + delay);
  }
}

// ---------- 主看板娘對話氣泡 & 表情貼紙 ----------
function mcSay(text, ms) {
  if (!mcDom.bubble || !mcCfg.enabled || mcCfg.minimized) return;
  mcDom.bubble.textContent = text;
  mcDom.bubble.classList.add('show');
  clearTimeout(mcRt.bubbleTimer);
  mcRt.bubbleTimer = setTimeout(() => {
    if (mcDom.bubble) mcDom.bubble.classList.remove('show');
  }, ms || 2600);
}

function mcShowRx(kind, ms) {
  if (!mcDom.rx || !mcCfg.enabled || mcCfg.minimized || mcCfg.squadMode) return;
  const m = mcGetMember(mcActiveMemberId());
  mcDom.rx.textContent = '';
  const rxUrl = m.rx && m.rx[kind];
  if (rxUrl) {
    const img = document.createElement('img');
    img.src = rxUrl;
    img.alt = '';
    img.decoding = 'async';
    img.onerror = () => {
      if (mcDom.rx) {
        mcDom.rx.textContent = '';
        mcDom.rx.appendChild(mcEl('span', 'mcRxTxt', kind === 'happy' ? '♡' : kind === 'shock' ? '!' : 'zZ'));
      }
    };
    mcDom.rx.appendChild(img);
  } else {
    const sym = kind === 'happy' ? '♡' : kind === 'shock' ? '!?' : 'zZ';
    mcDom.rx.appendChild(mcEl('span', 'mcRxTxt', sym));
  }
  mcDom.rx.classList.add('show');
  clearTimeout(mcRt.rxTimer);
  if (ms > 0) {
    mcRt.rxTimer = setTimeout(() => {
      if (mcDom.rx) mcDom.rx.classList.remove('show');
    }, ms);
  }
}

function mcHideRx() {
  clearTimeout(mcRt.rxTimer);
  if (mcDom.rx) mcDom.rx.classList.remove('show');
}

// ---------- 建立 DOM 骨架（全部直接掛 document.body，對 #app 零位移） ----------
function mcBuildDom() {
  if (mcDom.root) return;

  // 1. 主看板娘容器
  const root = mcEl('div');
  root.id = 'mcRoot';
  root.setAttribute('aria-label', 'VocalRoom 歌姬桌寵');
  root.className = 'mc-idle';

  const fx = mcEl('div', 'mcFxLayer');
  const bubble = mcEl('div', 'mcBubble');
  bubble.setAttribute('role', 'status');
  bubble.setAttribute('aria-live', 'polite');

  const rx = mcEl('div', 'mcRx');
  rx.setAttribute('aria-hidden', 'true');

  const bar = mcEl('div', 'mcBar');
  const gearBtn = mcEl('button', 'mcToolBtn');
  gearBtn.type = 'button';
  gearBtn.title = '換人／換髮型／亂入設定';
  gearBtn.setAttribute('aria-label', '歌姬桌寵設定');
  gearBtn.appendChild(mcSvg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'));
  gearBtn.addEventListener('click', ev => {
    ev.stopPropagation();
    mcTogglePop();
  });

  const minBtn = mcEl('button', 'mcToolBtn');
  minBtn.type = 'button';
  minBtn.title = '縮小成角落圓鈕';
  minBtn.setAttribute('aria-label', '縮小歌姬桌寵');
  minBtn.appendChild(mcSvg('<path d="M5 12h14"/>'));
  minBtn.addEventListener('click', ev => {
    ev.stopPropagation();
    mcSetMinimized(true);
  });

  bar.appendChild(gearBtn);
  bar.appendChild(minBtn);

  const stage = mcEl('div', 'mcStage');

  root.appendChild(fx);
  root.appendChild(bubble);
  root.appendChild(rx);
  root.appendChild(bar);
  root.appendChild(stage);
  document.body.appendChild(root);

  // 右鍵也可直接開控制面板
  stage.addEventListener('contextmenu', ev => {
    ev.preventDefault();
    mcOpenPop();
  });

  // 拖曳與點擊摸頭
  mcBindDragAndPet(stage);

  // 2. 縮小圓形頭像鈕
  const fab = mcEl('button');
  fab.id = 'mcMiniFab';
  fab.type = 'button';
  fab.hidden = true;
  fab.title = '叫出歌姬桌寵';
  fab.setAttribute('aria-label', '展開歌姬桌寵');
  const fabImg = document.createElement('img');
  fabImg.alt = '';
  fabImg.decoding = 'async';
  const fabDot = mcEl('span', 'mcFabDot');
  fab.appendChild(fabImg);
  fab.appendChild(fabDot);
  fab.addEventListener('click', () => mcSetMinimized(false));
  document.body.appendChild(fab);

  // 3. 隨機夥伴偷偷亂入容器
  const cameo = mcEl('div');
  cameo.id = 'mcCameo';
  cameo.hidden = true;
  const cameoBody = mcEl('div', 'mcCameoBody');
  const cameoImg = document.createElement('img');
  cameoImg.className = 'mcCameoImg';
  cameoImg.alt = '';
  cameoImg.decoding = 'async';
  const cameoBub = mcEl('div', 'mcCameoBub');
  const cameoFx = mcEl('div', 'mcFxLayer');
  cameoBody.appendChild(cameoFx);
  cameoBody.appendChild(cameoBub);
  cameoBody.appendChild(cameoImg);
  cameo.appendChild(cameoBody);
  cameoBody.addEventListener('click', ev => {
    ev.stopPropagation();
    mcOnCameoClick();
  });
  document.body.appendChild(cameo);

  // 4. 爬上 Logo / 黑膠 CD 彩蛋容器
  const perch = mcEl('div');
  perch.id = 'mcLogoPerch';
  perch.hidden = true;
  const perchWrap = mcEl('div', 'mcPerchWrap');
  const perchFx = mcEl('div', 'mcFxLayer');
  const perchBub = mcEl('div', 'mcPerchBub');
  const perchImg = document.createElement('img');
  perchImg.className = 'mcPerchImg';
  perchImg.alt = '';
  perchImg.decoding = 'async';
  perchWrap.appendChild(perchFx);
  perchWrap.appendChild(perchBub);
  perchWrap.appendChild(perchImg);
  perch.appendChild(perchWrap);
  perchWrap.addEventListener('click', ev => {
    ev.stopPropagation();
    mcOnPerchClick();
  });
  perchWrap.addEventListener('dblclick', ev => {
    ev.stopPropagation();
    mcDismissPerch(true);
  });
  document.body.appendChild(perch);

  // 5. 控制彈窗
  const pop = mcEl('div');
  pop.id = 'mcPop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', '歌姬桌寵控制台');
  document.body.appendChild(pop);

  mcDom.root = root;
  mcDom.stage = stage;
  mcDom.bubble = bubble;
  mcDom.rx = rx;
  mcDom.fx = fx;
  mcDom.bar = bar;
  mcDom.fab = fab;
  mcDom.fabImg = fabImg;
  mcDom.cameo = cameo;
  mcDom.cameoBody = cameoBody;
  mcDom.cameoImg = cameoImg;
  mcDom.cameoBub = cameoBub;
  mcDom.cameoFx = cameoFx;
  mcDom.perch = perch;
  mcDom.perchWrap = perchWrap;
  mcDom.perchImg = perchImg;
  mcDom.perchBub = perchBub;
  mcDom.perchFx = perchFx;
  mcDom.pop = pop;

  // 點彈窗外部自動收起
  document.addEventListener('pointerdown', ev => {
    if (!mcRt.popOpen) return;
    if (mcDom.pop.contains(ev.target) || mcDom.root.contains(ev.target)) return;
    mcClosePop();
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && mcRt.popOpen) mcClosePop();
  });
  window.addEventListener('resize', () => {
    mcApplyPos();
    if (mcRt.popOpen) mcPositionPop();
    if (mcRt.perchActive) mcPositionPerch();
  });
}

// ---------- 建立與更新舞台（單人看板娘 或 5 人同台） ----------
function mcBuildUnit(memberId, slotIdx) {
  const m = mcGetMember(memberId);
  const unit = mcEl('div', 'mcUnit');
  unit.dataset.member = memberId;
  if (slotIdx != null) unit.dataset.slot = String(slotIdx);
  unit.style.setProperty('--mc-accent', m.accent);
  unit.style.setProperty('--mc-glow', m.glow);

  const aura = mcEl('span', 'mcAura');
  const blush = mcEl('span', 'mcBlush');
  const img = document.createElement('img');
  img.className = 'mcSprite';
  img.alt = m.name;
  img.decoding = 'async';
  img.draggable = false;
  img.onerror = () => {
    const defSrc = mcLookObj(m, m.defaultLook).src;
    if (img.dataset.fallbackTried !== '1' && img.getAttribute('src') !== defSrc) {
      img.dataset.fallbackTried = '1';
      img.src = defSrc;
    } else {
      unit.classList.add('mc-img-err');
    }
  };
  img.onload = () => {
    unit.classList.remove('mc-img-err');
  };

  const fb = mcEl('div', 'mcFallback', m.name);

  unit.appendChild(aura);
  unit.appendChild(blush);
  unit.appendChild(img);
  unit.appendChild(fb);
  return { unit, img, memberId };
}

function mcSquadOrder() {
  // 主看板娘站 C 位（slot 2），其餘 4 位對稱分列兩側
  const center = mcActiveMemberId();
  const others = MASCOT_ORDER.filter(id => id !== center);
  return [others[0], others[1], center, others[2], others[3]];
}

function mcRenderStage(animateSwap) {
  if (!mcDom.root) return;
  const activeId = mcActiveMemberId();
  const activeMem = mcGetMember(activeId);

  mcDom.root.style.setProperty('--mc-accent', activeMem.accent);
  mcDom.root.style.setProperty('--mc-glow', activeMem.glow);
  mcDom.root.classList.toggle('mc-squad', mcCfg.squadMode);

  // 更新縮小圓鈕頭像
  if (mcDom.fab && mcDom.fabImg) {
    mcDom.fab.style.setProperty('--mc-accent', activeMem.accent);
    const favSrc = mcLookObj(activeMem, activeMem.defaultLook).src;
    if (mcDom.fabImg.getAttribute('src') !== favSrc) mcDom.fabImg.src = favSrc;
  }

  const desired = mcCfg.squadMode ? mcSquadOrder() : [activeId];
  const needRebuild = mcDom.units.length !== desired.length ||
    mcDom.units.some((u, idx) => u.memberId !== desired[idx]);

  if (needRebuild) {
    mcDom.stage.textContent = '';
    mcDom.units = [];
    for (let i = 0; i < desired.length; i++) {
      const built = mcBuildUnit(desired[i], mcCfg.squadMode ? i : null);
      mcDom.stage.appendChild(built.unit);
      mcDom.units.push(built);
    }
  }

  const vid = (typeof ktv !== 'undefined' && ktv && ktv.videoId) ? ktv.videoId : '';
  for (let i = 0; i < mcDom.units.length; i++) {
    const u = mcDom.units[i];
    const m = mcGetMember(u.memberId);
    const lookKey = mcResolveLookKey(u.memberId, mcRt.guitarOn, mcRt.highNote, mcRt.effBpm, mcRt.playing, vid);
    const look = mcLookObj(m, lookKey);
    const prevLook = mcRt.activeLookByMember[u.memberId];
    if (u.img.getAttribute('src') !== look.src) {
      u.img.dataset.fallbackTried = '0';
      u.img.src = look.src;
      if (animateSwap && prevLook && prevLook !== lookKey) {
        u.img.classList.remove('mc-swap');
        void u.img.offsetWidth;
        u.img.classList.add('mc-swap');
      }
    }
    mcRt.activeLookByMember[u.memberId] = lookKey;
  }

  mcApplyPos();
}

// ---------- 位置套用與視窗夾限（閃避 #miniDock，絕不跑出畫面） ----------
function mcMiniDockClearance() {
  const hasDock = document.body.classList.contains('hasMiniDock') ||
    (document.getElementById('app') && document.getElementById('app').classList.contains('hasMiniDock'));
  return hasDock ? 88 : 14;
}

function mcApplyPos() {
  if (!mcDom.root) return;
  if (!mcCfg.pos) {
    mcDom.root.classList.remove('mc-custom-pos');
    mcDom.root.style.right = '';
    mcDom.root.style.bottom = '';
    return;
  }
  const rect = mcDom.root.getBoundingClientRect();
  const w = Math.max(84, rect.width || 110);
  const h = Math.max(84, rect.height || 132);
  const minB = mcMiniDockClearance();
  const maxR = Math.max(8, window.innerWidth - w - 8);
  const maxB = Math.max(minB, window.innerHeight - h - 10);
  const r = Math.max(8, Math.min(maxR, Math.round(mcCfg.pos.right)));
  const b = Math.max(minB, Math.min(maxB, Math.round(mcCfg.pos.bottom)));
  mcDom.root.classList.add('mc-custom-pos');
  mcDom.root.style.right = r + 'px';
  mcDom.root.style.bottom = b + 'px';
}

// ---------- 拖曳與點擊摸頭 ----------
function mcBindDragAndPet(stageEl) {
  stageEl.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    const rect = mcDom.root.getBoundingClientRect();
    mcRt.drag = {
      pid: ev.pointerId,
      sx: ev.clientX,
      sy: ev.clientY,
      startRight: window.innerWidth - rect.right,
      startBottom: window.innerHeight - rect.bottom,
      moved: false,
      targetUnit: ev.target.closest('.mcUnit')
    };
    try { stageEl.setPointerCapture(ev.pointerId); } catch (_) {}
  });

  stageEl.addEventListener('pointermove', ev => {
    const d = mcRt.drag;
    if (!d || d.pid !== ev.pointerId) return;
    const dx = ev.clientX - d.sx;
    const dy = ev.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) >= 6) {
      d.moved = true;
      mcDom.root.classList.add('mc-dragging');
      if (mcRt.popOpen) mcClosePop();
    }
    if (!d.moved) return;
    mcCfg.pos = {
      right: d.startRight - dx,
      bottom: d.startBottom - dy
    };
    mcApplyPos();
  });

  function mcEndDrag(ev) {
    const d = mcRt.drag;
    if (!d || d.pid !== ev.pointerId) return;
    mcRt.drag = null;
    mcDom.root.classList.remove('mc-dragging');
    try { stageEl.releasePointerCapture(ev.pointerId); } catch (_) {}
    if (d.moved) {
      mcApplyPos();
      mcSaveCfg();
    } else {
      mcOnPet(d.targetUnit, ev.pointerType === 'touch');
    }
  }

  stageEl.addEventListener('pointerup', mcEndDrag);
  stageEl.addEventListener('pointercancel', mcEndDrag);
}

function mcOnPet(unitEl, isTouch) {
  mcRt.lastActiveAt = Date.now();
  if (mcRt.sleepy) {
    mcRt.sleepy = false;
    mcDom.root.classList.remove('mc-sleep');
    mcHideRx();
  }
  const uEl = unitEl || (mcDom.units[0] && mcDom.units[0].unit);
  const memId = (uEl && uEl.dataset.member) ? uEl.dataset.member : mcActiveMemberId();
  const m = mcGetMember(memId);

  if (uEl) {
    uEl.classList.remove('mc-pet', 'mc-blush');
    void uEl.offsetWidth;
    uEl.classList.add('mc-pet', 'mc-blush');
    setTimeout(() => {
      uEl.classList.remove('mc-pet', 'mc-blush');
    }, 680);
  }

  mcSpawnParticles(mcDom.fx, 'heart', 3);
  mcSay(mcPick(m.pet), 2500);
  if (!mcCfg.squadMode) mcShowRx('happy', 1900);

  // 觸控裝置點一下同時短暫顯示齒輪工具列，方便開啟換裝面板
  if (isTouch && mcDom.root) {
    mcDom.root.classList.add('mc-touch-bar');
    clearTimeout(mcRt.touchBarTimer);
    mcRt.touchBarTimer = setTimeout(() => {
      if (mcDom.root) mcDom.root.classList.remove('mc-touch-bar');
    }, 3600);
  }
}

// ---------- 控制彈窗渲染與定位 ----------
function mcPositionPop() {
  if (!mcDom.pop || !mcDom.root) return;
  const r = mcDom.root.getBoundingClientRect();
  const pw = mcDom.pop.offsetWidth || 274;
  const ph = mcDom.pop.offsetHeight || 340;
  let left = r.right - pw;
  if (left < 10) left = 10;
  if (left + pw > window.innerWidth - 10) left = window.innerWidth - pw - 10;
  let top = r.top - ph - 10;
  if (top < 12) top = Math.min(window.innerHeight - ph - 12, r.bottom + 10);
  if (top < 12) top = 12;
  mcDom.pop.style.left = Math.round(left) + 'px';
  mcDom.pop.style.top = Math.round(top) + 'px';
}

function mcRenderPop() {
  if (!mcDom.pop) return;
  const pop = mcDom.pop;
  pop.textContent = '';

  const dailyId = mcDailyMemberId();
  const dailyMem = mcGetMember(dailyId);
  const activeId = mcActiveMemberId();
  const activeMem = mcGetMember(activeId);
  pop.style.setProperty('--mc-accent', activeMem.accent);

  // Header
  const head = mcEl('div', 'mcPopHead');
  const tw = mcEl('div', 'mcPopTitleWrap');
  const titleTxt = mcCfg.squadMode
    ? '5 人迷你演唱會'
    : activeMem.name + ' · ' + activeMem.title;
  const subTxt = mcCfg.squadMode
    ? '全員同台應援中（今日值班：' + dailyMem.name + '）'
    : (mcCfg.dutyMode === 'daily' ? '今日自動輪班看板娘' : '手動指定（今日值班：' + dailyMem.name + '）');
  tw.appendChild(mcEl('div', 'mcPopTitle', titleTxt));
  tw.appendChild(mcEl('div', 'mcPopSub', subTxt));
  const closeBtn = mcEl('button', 'mcPopClose', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '關閉');
  closeBtn.onclick = mcClosePop;
  head.appendChild(tw);
  head.appendChild(closeBtn);
  pop.appendChild(head);

  // Section 1: 輪班 & 5人同台 & 頭像挑選
  const s1 = mcEl('div', 'mcSec');
  const s1h = mcEl('div', 'mcSecHead');
  s1h.appendChild(mcEl('span', null, '值班看板娘'));
  s1h.appendChild(mcEl('span', null, '今日：' + dailyMem.name));
  s1.appendChild(s1h);

  const modeRow = mcEl('div', 'mcModeRow');
  const dailyBtn = mcEl('button', 'mcPill' + (mcCfg.dutyMode === 'daily' && !mcCfg.squadMode ? ' on' : ''), '每日自動輪班');
  dailyBtn.type = 'button';
  dailyBtn.onclick = () => {
    mcCfg.dutyMode = 'daily';
    mcCfg.squadMode = false;
    mcSaveCfg();
    mcRenderStage(true);
    mcRenderPop();
    mcSay(mcPick(mcGetMember(mcActiveMemberId()).greet), 2400);
  };
  const squadBtn = mcEl('button', 'mcPill' + (mcCfg.squadMode ? ' on' : ''), '5 人同台');
  squadBtn.type = 'button';
  squadBtn.onclick = () => {
    mcCfg.squadMode = !mcCfg.squadMode;
    mcSaveCfg();
    if (mcCfg.squadMode) mcHideCameo(true);
    mcRenderStage(true);
    mcRenderPop();
    mcSay(mcCfg.squadMode ? '全員登台開唱♪' : '切回單人值班～', 2400);
  };
  modeRow.appendChild(dailyBtn);
  modeRow.appendChild(squadBtn);
  s1.appendChild(modeRow);

  const roster = mcEl('div', 'mcRoster');
  for (let i = 0; i < MASCOT_ORDER.length; i++) {
    const mid = MASCOT_ORDER[i];
    const m = mcGetMember(mid);
    const isSel = !mcCfg.squadMode && activeId === mid;
    const mb = mcEl('button', 'mcMemBtn' + (isSel ? ' on' : ''));
    mb.type = 'button';
    mb.title = m.name + '（' + m.title + '）' + (mid === dailyId ? ' · 今日值班' : '');
    const ava = mcEl('span', 'mcMemAva');
    const aImg = document.createElement('img');
    aImg.src = mcLookObj(m, m.defaultLook).src;
    aImg.alt = m.name;
    aImg.loading = 'lazy';
    aImg.decoding = 'async';
    aImg.onerror = () => { ava.textContent = m.name.slice(0, 1); };
    ava.appendChild(aImg);
    mb.appendChild(ava);
    mb.appendChild(mcEl('span', 'mcMemName', m.name));
    if (mid === dailyId) mb.appendChild(mcEl('span', 'mcDutyDot'));
    mb.onclick = () => {
      mcCfg.dutyMode = 'manual';
      mcCfg.member = mid;
      mcCfg.squadMode = false;
      mcSaveCfg();
      mcRenderStage(true);
      mcRenderPop();
      mcSay(mcPick(m.greet), 2400);
    };
    roster.appendChild(mb);
  }
  s1.appendChild(roster);
  pop.appendChild(s1);

  // Section 2: 髮型／造型切換
  const s2 = mcEl('div', 'mcSec');
  const s2h = mcEl('div', 'mcSecHead');
  s2h.appendChild(mcEl('span', null, activeMem.name + ' 的髮型與造型'));
  const curPin = mcCfg.looks[activeId] || 'auto';
  s2h.appendChild(mcEl('span', null, curPin === 'auto' ? '跟歌自動換' : '固定造型'));
  s2.appendChild(s2h);

  const lookGrid = mcEl('div', 'mcLookGrid');
  const autoBtn = mcEl('button', 'mcLookBtn' + (curPin === 'auto' ? ' on' : ''), '自動跟歌換裝');
  autoBtn.type = 'button';
  autoBtn.onclick = () => {
    mcCfg.looks[activeId] = 'auto';
    mcSaveCfg();
    mcRenderStage(true);
    mcRenderPop();
    mcSay('交給我隨歌換裝♪', 2200);
  };
  lookGrid.appendChild(autoBtn);

  for (let i = 0; i < activeMem.looks.length; i++) {
    const lk = activeMem.looks[i];
    const lb = mcEl('button', 'mcLookBtn' + (curPin === lk.key ? ' on' : ''), lk.label);
    lb.type = 'button';
    lb.onclick = () => {
      mcCfg.looks[activeId] = lk.key;
      mcSaveCfg();
      mcRenderStage(true);
      mcRenderPop();
      mcSay('換好新造型囉♡', 2200);
    };
    lookGrid.appendChild(lb);
  }
  s2.appendChild(lookGrid);
  pop.appendChild(s2);

  // Section 3: 夥伴偷偷亂入 & 爬上 Logo / CD 彩蛋
  const s3 = mcEl('div', 'mcSec');
  const togRow = mcEl('label', 'mcToggleRow');
  togRow.appendChild(mcEl('span', null, '夥伴偷偷亂入＆爬 Logo／CD'));
  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.checked = mcCfg.cameoOn;
  chk.onchange = () => {
    mcCfg.cameoOn = chk.checked;
    mcSaveCfg();
    if (!mcCfg.cameoOn) {
      mcHideCameo(true);
      mcDismissPerch(false);
    } else {
      mcScheduleNextCameo();
    }
  };
  togRow.appendChild(chk);
  s3.appendChild(togRow);

  const actRow = mcEl('div', 'mcActRow');
  const callBtn = mcEl('button', 'mcPill', '叫一位來亂入');
  callBtn.type = 'button';
  callBtn.onclick = () => {
    if (mcCfg.squadMode) {
      mcToast('5 人已經全部同台囉！');
      return;
    }
    mcTriggerCameo(true);
  };
  const perchBtn = mcEl('button', 'mcPill', mcRt.perchActive ? '換人爬上去' : '爬上 Logo / CD');
  perchBtn.type = 'button';
  perchBtn.onclick = () => {
    mcTriggerPerch(true);
    mcRenderPop();
  };
  actRow.appendChild(callBtn);
  actRow.appendChild(perchBtn);
  s3.appendChild(actRow);
  pop.appendChild(s3);

  // Footer
  const foot = mcEl('div', 'mcFootRow');
  const fMin = mcEl('button', null, '縮小收起');
  fMin.type = 'button';
  fMin.onclick = () => { mcClosePop(); mcSetMinimized(true); };
  const fReset = mcEl('button', null, '重置位置');
  fReset.type = 'button';
  fReset.onclick = () => {
    mcCfg.pos = null;
    mcSaveCfg();
    mcApplyPos();
    mcPositionPop();
    mcToast('已重設歌姬位置');
  };
  const fOff = mcEl('button', null, '暫時關閉');
  fOff.type = 'button';
  fOff.onclick = () => { mcClosePop(); mcSetEnabled(false); };
  foot.appendChild(fMin);
  foot.appendChild(fReset);
  foot.appendChild(fOff);
  pop.appendChild(foot);
}

function mcOpenPop() {
  if (!mcDom.pop || !mcCfg.enabled || mcCfg.minimized) return;
  mcRt.popOpen = true;
  mcDom.root.classList.add('mc-pop-open');
  mcRenderPop();
  mcDom.pop.hidden = false;
  mcPositionPop();
}

function mcClosePop() {
  mcRt.popOpen = false;
  if (mcDom.root) mcDom.root.classList.remove('mc-pop-open');
  if (mcDom.pop) mcDom.pop.hidden = true;
}

function mcTogglePop() {
  if (mcRt.popOpen) mcClosePop();
  else mcOpenPop();
}

// ---------- 夥伴偷偷亂入彩蛋 ----------
function mcScheduleNextCameo() {
  clearTimeout(mcRt.cameoSchedTimer);
  if (!mcCfg.enabled || !mcCfg.cameoOn || mcCfg.squadMode || mcCfg.minimized || document.hidden) return;
  const waitMs = 75000 + Math.floor(Math.random() * 75000); // 75s - 150s
  mcRt.cameoSchedTimer = setTimeout(() => {
    mcTriggerCameo(false);
  }, waitMs);
}

function mcTriggerCameo(force, customLine) {
  if (!mcDom.cameo || !mcCfg.enabled || mcCfg.minimized || mcCfg.squadMode) return;
  if (!force && (!mcCfg.cameoOn || document.hidden)) return;
  const now = Date.now();
  if (!force && (mcRt.cameoActive || now - mcRt.lastCameoEndAt < 45000)) {
    mcScheduleNextCameo();
    return;
  }

  const mainId = mcActiveMemberId();
  let pool = MASCOT_ORDER.filter(id => id !== mainId);
  if (pool.length > 1 && mcRt.lastCameoMember) {
    pool = pool.filter(id => id !== mcRt.lastCameoMember);
  }
  const pickId = mcPick(pool);
  const m = mcGetMember(pickId);
  const lookKey = mcRt.guitarOn ? m.guitarLook : m.defaultLook;
  const look = mcLookObj(m, lookKey);

  mcRt.cameoActive = true;
  mcRt.cameoMember = pickId;
  mcRt.lastCameoMember = pickId;

  const cameo = mcDom.cameo;
  cameo.style.setProperty('--mc-accent', m.accent);
  cameo.style.setProperty('--mc-glow', m.glow);
  cameo.className = '';
  cameo.style.left = '';
  cameo.style.right = '';
  cameo.style.top = '';
  cameo.style.bottom = '';

  const spots = ['mc-left-peek', 'mc-tr-peek', 'mc-buddy-slide'];
  const spot = mcPick(spots);
  cameo.classList.add(spot);

  if (spot === 'mc-buddy-slide' && mcDom.root) {
    const r = mcDom.root.getBoundingClientRect();
    const buddyLeft = Math.max(8, r.left - 82);
    const buddyBottom = Math.max(mcMiniDockClearance(), window.innerHeight - r.bottom);
    cameo.style.left = Math.round(buddyLeft) + 'px';
    cameo.style.bottom = Math.round(buddyBottom) + 'px';
  }

  mcDom.cameoImg.src = look.src;
  mcDom.cameoImg.alt = m.name;
  mcDom.cameoBub.textContent = customLine || mcPick(MASCOT_CAMEO_LINES);
  cameo.hidden = false;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (mcRt.cameoActive) {
        cameo.classList.add('show');
        mcSpawnParticles(mcDom.cameoFx, 'note', 2);
      }
    });
  });

  const stayMs = 9000 + Math.floor(Math.random() * 2200);
  clearTimeout(mcRt.cameoHideTimer);
  mcRt.cameoHideTimer = setTimeout(() => mcHideCameo(false), stayMs);
}

function mcOnCameoClick() {
  if (!mcRt.cameoActive || !mcDom.cameo) return;
  mcDom.cameo.classList.remove('mc-blush');
  void mcDom.cameo.offsetWidth;
  mcDom.cameo.classList.add('mc-blush');
  mcDom.cameoBub.textContent = mcPick(MASCOT_CAMEO_CLICK_LINES);
  mcSpawnParticles(mcDom.cameoFx, 'heart', 3);
  clearTimeout(mcRt.cameoHideTimer);
  mcRt.cameoHideTimer = setTimeout(() => mcHideCameo(false), 6200);
}

function mcHideCameo(immediate) {
  clearTimeout(mcRt.cameoHideTimer);
  if (!mcDom.cameo) return;
  mcRt.cameoActive = false;
  mcRt.lastCameoEndAt = Date.now();
  mcDom.cameo.classList.remove('show', 'mc-blush');
  if (immediate) {
    mcDom.cameo.hidden = true;
  } else {
    setTimeout(() => {
      if (!mcRt.cameoActive && mcDom.cameo) mcDom.cameo.hidden = true;
    }, 520);
  }
  mcScheduleNextCameo();
}

// ---------- 爬上 Logo / 黑膠 CD 坐著搖擺彩蛋 ----------
function mcIsVisibleRect(node, minW, minH) {
  if (!node) return null;
  const st = getComputedStyle(node);
  if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.1) return null;
  const r = node.getBoundingClientRect();
  if (r.width < (minW || 24) || r.height < (minH || 14)) return null;
  if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return null;
  return r;
}

function mcFindPerchTarget(preferKind) {
  // 1. 檢查黑膠 CD / 專輯封面（#lmDisc 或 #ytCdDisc）
  const checkCd = () => {
    const cdIds = ['lmDisc', 'ytCdDisc'];
    for (let i = 0; i < cdIds.length; i++) {
      const elNode = document.getElementById(cdIds[i]);
      const r = mcIsVisibleRect(elNode, 52, 52);
      if (r) return { kind: 'cd', id: cdIds[i], rect: r };
    }
    return null;
  };
  // 2. 檢查 VocalRoom Logo（#navBrandBtn 桌面側欄，#brand 頂欄／手機）
  const checkLogo = () => {
    const logoIds = ['navBrandBtn', 'brand'];
    for (let i = 0; i < logoIds.length; i++) {
      const elNode = document.getElementById(logoIds[i]);
      const r = mcIsVisibleRect(elNode, 48, 18);
      if (r) return { kind: 'logo', id: logoIds[i], rect: r };
    }
    return null;
  };

  if (preferKind === 'cd') return checkCd();
  if (preferKind === 'logo') return checkLogo();
  // 自動優先：非首頁有大封面就爬 CD，否則爬 Logo
  const isHome = mcIsHomeState();
  if (isHome) return checkLogo() || checkCd();
  return checkCd() || checkLogo();
}

function mcIsHomeState() {
  return typeof ui !== 'undefined' && ui && ui.state === 'empty' && !ui.other;
}

function mcPickPerchCharacter() {
  // 優先挑坐姿抱吉他（尤其夜羽坐墊抱吉他 m2_guitar），並盡量跟主看板娘不同人
  const mainId = mcActiveMemberId();
  const candidates = [
    { id: 'yoha',    look: 'guitar', w: 4 },
    { id: 'hoshine', look: 'guitar', w: 2 },
    { id: 'momo',    look: 'guitar', w: 2 },
    { id: 'riko',    look: 'guitar', w: 2 },
    { id: 'hizuki',  look: 'guitar', w: 1 },
    { id: 'yoha',    look: 'waifu',  w: 1 },
    { id: 'momo',    look: 'stage',  w: 1 }
  ].filter(c => !(mcRt.perchActive && c.id === mcRt.perchMember && c.look === mcRt.perchLook));

  const nonMain = candidates.filter(c => c.id !== mainId);
  const bag = [];
  const src = nonMain.length ? nonMain : candidates;
  for (let i = 0; i < src.length; i++) {
    for (let k = 0; k < src[i].w; k++) bag.push(src[i]);
  }
  return mcPick(bag);
}

function mcPositionPerch() {
  if (!mcRt.perchActive || !mcDom.perch) return false;
  const targetNode = mcRt.perchTargetId ? document.getElementById(mcRt.perchTargetId) : null;
  const minSz = mcRt.perchKind === 'cd' ? 52 : 48;
  const r = mcIsVisibleRect(targetNode, minSz, 18);
  if (!r) {
    mcDismissPerch(false);
    return false;
  }

  const narrow = window.innerWidth <= 700;
  const pH = mcRt.perchKind === 'cd' ? (narrow ? 58 : 70) : (narrow ? 50 : 60);
  const pW = Math.round(pH * 0.85);
  let left = 0;
  let top = 0;

  if (mcRt.perchKind === 'cd') {
    // 坐在封面／黑膠 CD 正上方邊緣
    left = r.left + r.width * 0.5 - pW * 0.5;
    top = r.top - pH + 14;
    if (top < 4) top = 4;
  } else {
    // Logo：若上方有空間就坐正上方，若貼頂則緊靠 VocalRoom 字尾坐著（完整露臉零裁切）
    if (r.top >= pH - 8) {
      left = r.left + Math.min(r.width * 0.48, 56);
      top = r.top - pH + 12;
    } else {
      left = r.left + Math.min(r.width - 12, narrow ? 92 : 104);
      top = Math.max(2, r.top - 4);
    }
  }

  left = Math.max(4, Math.min(window.innerWidth - pW - 4, Math.round(left)));
  top = Math.max(2, Math.min(window.innerHeight - pH - 4, Math.round(top)));
  mcDom.perch.style.left = left + 'px';
  mcDom.perch.style.top = top + 'px';
  return true;
}

function mcTriggerPerch(manual, preferKind) {
  if (!mcDom.perch || !mcCfg.enabled) return false;
  if (!manual && (!mcCfg.cameoOn || document.hidden)) return false;

  const target = mcFindPerchTarget(preferKind);
  if (!target) {
    if (manual) mcToast('目前畫面找不到 Logo 或專輯封面可爬喔～');
    return false;
  }

  clearTimeout(mcRt.perchHideTimer);
  clearTimeout(mcRt.perchClimbTimer);
  clearTimeout(mcRt.perchBubbleTimer);
  clearInterval(mcRt.perchNoteTimer);

  const pick = mcPickPerchCharacter();
  const m = mcGetMember(pick.id);
  const lk = mcLookObj(m, pick.look);

  mcRt.perchActive = true;
  mcRt.perchKind = target.kind;
  mcRt.perchMember = pick.id;
  mcRt.perchLook = lk.key;
  mcRt.perchTargetId = target.id;
  mcRt.perchManual = !!manual;

  const elPerch = mcDom.perch;
  elPerch.style.setProperty('--mc-accent', m.accent);
  elPerch.style.setProperty('--mc-glow', m.glow);
  elPerch.style.setProperty('--mc-beat-ms', mcRt.beatMs + 'ms');
  elPerch.className = (target.kind === 'cd' ? 'mc-perch-cd' : 'mc-perch-logo');
  if (mcRt.playing) elPerch.classList.add('mc-perch-playing');

  mcDom.perchImg.src = lk.src;
  mcDom.perchImg.alt = m.name;
  mcDom.perchBub.classList.remove('show');
  mcDom.perchBub.textContent = target.kind === 'cd'
    ? mcPick(MASCOT_PERCH_CD_LINES)
    : mcPick(MASCOT_PERCH_LOGO_LINES);

  elPerch.hidden = false;
  if (!mcPositionPerch()) return false;

  // 啟動真實爬行進場動畫
  const climbCls = target.kind === 'cd' ? 'mc-climbing-cd' : 'mc-climbing-logo';
  void elPerch.offsetWidth;
  elPerch.classList.add(climbCls);

  const climbDur = target.kind === 'cd' ? 1260 : 1160;
  mcRt.perchClimbTimer = setTimeout(() => {
    if (!mcRt.perchActive || !mcDom.perch) return;
    mcDom.perch.classList.remove('mc-climbing-cd', 'mc-climbing-logo');
    mcDom.perch.classList.add('mc-swaying');
    mcDom.perchBub.classList.add('show');
    mcSpawnParticles(mcDom.perchFx, 'note', 2);

    // 氣泡停留 4.2 秒後淡出，人繼續坐著搖擺
    mcRt.perchBubbleTimer = setTimeout(() => {
      if (mcDom.perchBub) mcDom.perchBub.classList.remove('show');
    }, 4200);
  }, climbDur);

  // 播放時偶爾飄出小小發光音符
  mcRt.perchNoteTimer = setInterval(() => {
    if (!mcRt.perchActive || document.hidden) return;
    if (mcRt.playing && Math.random() < 0.65) {
      mcSpawnParticles(mcDom.perchFx, 'note', 1);
    }
  }, 3600);

  // 自動停留時間（Logo 28s / CD 38s，點她會延長）
  const stayMs = target.kind === 'cd' ? 38000 : 28000;
  mcRt.perchHideTimer = setTimeout(() => mcDismissPerch(true), stayMs);
  return true;
}

function mcOnPerchClick() {
  if (!mcRt.perchActive || !mcDom.perch) return;
  mcDom.perch.classList.remove('mc-perch-pet');
  void mcDom.perch.offsetWidth;
  mcDom.perch.classList.add('mc-perch-pet');
  mcSpawnParticles(mcDom.perchFx, 'heart', 3);
  mcDom.perchBub.textContent = mcPick(MASCOT_PERCH_CLICK_LINES);
  mcDom.perchBub.classList.add('show');

  clearTimeout(mcRt.perchBubbleTimer);
  mcRt.perchBubbleTimer = setTimeout(() => {
    if (mcDom.perchBub) mcDom.perchBub.classList.remove('show');
  }, 3000);

  setTimeout(() => {
    if (mcDom.perch) mcDom.perch.classList.remove('mc-perch-pet');
  }, 520);

  clearTimeout(mcRt.perchHideTimer);
  mcRt.perchHideTimer = setTimeout(() => mcDismissPerch(true), 22000);
}

function mcDismissPerch(hopAnim) {
  clearTimeout(mcRt.perchHideTimer);
  clearTimeout(mcRt.perchClimbTimer);
  clearTimeout(mcRt.perchBubbleTimer);
  clearInterval(mcRt.perchNoteTimer);
  if (!mcDom.perch) return;
  if (!mcRt.perchActive) {
    mcDom.perch.hidden = true;
    return;
  }
  mcRt.perchActive = false;
  mcRt.lastPerchEndAt = Date.now();
  mcDom.perchBub.classList.remove('show');
  if (hopAnim) {
    mcDom.perch.classList.remove('mc-swaying', 'mc-climbing-cd', 'mc-climbing-logo', 'mc-perch-pet');
    mcDom.perch.classList.add('mc-hopping-off');
    setTimeout(() => {
      if (!mcRt.perchActive && mcDom.perch) {
        mcDom.perch.hidden = true;
        mcDom.perch.classList.remove('mc-hopping-off');
      }
    }, 430);
  } else {
    mcDom.perch.hidden = true;
    mcDom.perch.className = '';
  }
}

// ---------- 低頻 250ms VocalRoom 狀態即時連動（零額外 CPU） ----------
function mcSyncVocalRoom() {
  if (!mcCfg.enabled || document.hidden) return;
  const now = Date.now();

  // 1. 讀取播放狀態
  const hasKtv = (typeof ktv !== 'undefined' && !!ktv);
  const hasUi = (typeof ui !== 'undefined' && !!ui);
  const inSing = (hasUi && ui.state === 'singing') || (hasKtv && !!ktv.rec);
  let playing = false;
  try {
    if (inSing) {
      playing = hasKtv ? !ktv.paused : false;
    } else if (typeof pipIsPlaying === 'function') {
      playing = !!pipIsPlaying();
    } else if (hasKtv) {
      playing = !!ktv.playing;
    }
  } catch (_) {}

  // 2. 讀取吉他模式
  const appEl = document.getElementById('app');
  const chSt = window.__singChords && window.__singChords.state;
  const guitarOn = !!(
    (appEl && appEl.classList.contains('gtrListenOn')) ||
    (chSt && (chSt.openListen || chSt.openSing))
  );

  // 3. 讀取 BPM 與倍速
  const rate = (typeof mix !== 'undefined' && mix && mix.playRate) ? Number(mix.playRate) : 1;
  const safeRate = (isFinite(rate) && rate > 0.3 && rate < 3) ? rate : 1;
  const rawBpm = (chSt && hasKtv && chSt.vid === ktv.videoId && chSt.data && chSt.data.bpm)
    ? Number(chSt.data.bpm)
    : 100;
  const effBpm = Math.max(55, Math.min(200, (isFinite(rawBpm) && rawBpm > 30 ? rawBpm : 100) * safeRate));
  const beatMs = Math.round(60000 / effBpm);

  if (Math.abs(beatMs - mcRt.beatMs) >= 15) {
    mcRt.beatMs = beatMs;
    if (mcDom.root) mcDom.root.style.setProperty('--mc-beat-ms', beatMs + 'ms');
    if (mcDom.perch) mcDom.perch.style.setProperty('--mc-beat-ms', beatMs + 'ms');
  }
  mcRt.effBpm = effBpm;

  // 4. 高音偵測
  let highNote = false;
  if (playing && hasKtv && typeof targetAt === 'function' && typeof ltNow === 'function') {
    try {
      const tgt = targetAt(ltNow());
      if (tgt && typeof tgt.midi === 'number' && ktv.laneHi > ktv.laneLo) {
        const shifted = tgt.midi + (ktv.melShift || 0);
        const hiThr = ktv.laneLo + (ktv.laneHi - ktv.laneLo) * 0.78;
        if (shifted >= hiThr) highNote = true;
      }
    } catch (_) {}
  }

  // 5. 切歌偵測（開唱新歌時機率觸發夥伴亂入或爬上黑膠 CD）
  const curVid = hasKtv ? String(ktv.videoId || '') : '';
  if (curVid && curVid !== mcRt.lastVideoId) {
    const prevVid = mcRt.lastVideoId;
    mcRt.lastVideoId = curVid;
    if (prevVid && mcCfg.cameoOn && !mcCfg.minimized) {
      setTimeout(() => {
        if (!mcCfg.enabled || !mcCfg.cameoOn || document.hidden) return;
        const tNow = Date.now();
        // 35% 機率爬上黑膠 CD 坐著搖
        if (!mcRt.perchActive && tNow - mcRt.lastCdPerchAt > 60000 && Math.random() < 0.35) {
          if (mcTriggerPerch(false, 'cd')) {
            mcRt.lastCdPerchAt = tNow;
            return;
          }
        }
        // 否則 50% 機率偷偷亂入
        if (!mcCfg.squadMode && !mcRt.cameoActive && tNow - mcRt.lastCameoEndAt >= 45000 && Math.random() < 0.5) {
          mcTriggerCameo(false, mcPick(['我也要聽這首♪', '新歌開唱囉！', '偷看一下～']));
        }
      }, 3200);
    }
  }

  // 6. 首頁切換偵測（進首頁 ~40% 機率爬上 Logo；離開首頁若在 Logo 上自動跳下）
  const isHome = mcIsHomeState();
  if (isHome && !mcRt.wasHome) {
    if (mcRt.perchActive && mcRt.perchKind === 'cd') {
      mcDismissPerch(true);
    }
    if (mcCfg.cameoOn && !mcRt.perchActive && (now - mcRt.lastHomePerchAt > 20000) && Math.random() < 0.40) {
      mcRt.lastHomePerchAt = now;
      setTimeout(() => {
        if (mcIsHomeState() && mcCfg.enabled && mcCfg.cameoOn && !mcRt.perchActive) {
          mcTriggerPerch(false, 'logo');
        }
      }, 650);
    }
  } else if (!isHome && mcRt.wasHome) {
    if (mcRt.perchActive && mcRt.perchKind === 'logo' && !mcRt.perchManual) {
      mcDismissPerch(true);
    }
  }
  mcRt.wasHome = isHome;

  // 若正在爬 Logo / CD，同步座標與播放搖擺節奏
  if (mcRt.perchActive && mcDom.perch) {
    mcDom.perch.classList.toggle('mc-perch-playing', playing);
    mcPositionPerch();
  }

  // 7. 音準連準／偏音回饋
  let isScoringNow = false;
  try { isScoringNow = (typeof scoring === 'function') && !!scoring(); } catch (_) {}
  if (isScoringNow && hasKtv && Array.isArray(ktv.pts) && ktv.pts.length >= 8) {
    const pts = ktv.pts;
    let gCnt = 0, bCnt = 0, tot = 0, firstT = 0, lastT = 0;
    let bRecent = 0, bTot = 0, bFirstT = 0;
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      if (!p || p.m == null || p.cls === 'neutral') continue;
      const age = now - p.t;
      if (age > 3500) break;
      if (!lastT) lastT = p.t;
      firstT = p.t;
      tot++;
      if (p.cls === 'good') gCnt++;
      if (p.cls === 'bad') bCnt++;
      if (age <= 2000) {
        bTot++;
        if (p.cls === 'bad') {
          bRecent++;
          bFirstT = p.t;
        }
      }
    }

    // 連準判定
    if (tot >= 14 && (lastT - firstT) >= 2200 && gCnt / tot >= 0.80) {
      if (!mcRt.goodStreakStart) mcRt.goodStreakStart = now;
      const streakMs = now - mcRt.goodStreakStart;
      if (streakMs >= 800 && now - mcRt.lastGoodCheerAt >= 18000) {
        mcRt.lastGoodCheerAt = now;
        const m = mcGetMember(mcActiveMemberId());
        mcShowRx('happy', 2400);
        mcSpawnParticles(mcDom.fx, 'heart', 3);
        mcSay(mcPick(m.cheer), 2500);
      }
      if (streakMs >= 2600 && !mcCfg.squadMode && mcCfg.cameoOn &&
          !mcRt.cameoActive && now - mcRt.lastGoodCameoAt >= 50000 &&
          now - mcRt.lastCameoEndAt >= 45000) {
        mcRt.lastGoodCameoAt = now;
        mcTriggerCameo(false, mcPick(['唱得超好聽！', '剛剛那句超穩！', '高音衝呀！']));
      }
    } else {
      mcRt.goodStreakStart = 0;
    }

    // 連續偏音（>1.6 秒，25 秒長冷卻，溫柔鼓勵不煩人）
    if (bTot >= 12 && bRecent / bTot >= 0.75 && (lastT - bFirstT) >= 1600) {
      if (now - mcRt.lastBadShockAt >= 25000) {
        mcRt.lastBadShockAt = now;
        mcShowRx('shock', 2400);
        mcSay(mcPick(MASCOT_OFF_LINES), 2400);
      }
    }
  } else {
    mcRt.goodStreakStart = 0;
  }

  // 8. 活動時間＆待機打盹（>45 秒未播放）
  if (playing || isScoringNow) {
    mcRt.lastActiveAt = now;
    if (mcRt.sleepy) {
      mcRt.sleepy = false;
      mcHideRx();
    }
  } else if (!mcRt.sleepy && now - mcRt.lastActiveAt > 45000) {
    mcRt.sleepy = true;
    mcShowRx('sleep', 0);
    if (!mcCfg.minimized) {
      mcSpawnParticles(mcDom.fx, 'zzz', 2);
      mcSay(mcPick(MASCOT_SLEEP_LINES), 2800);
    }
  }

  // 9. 套用主舞台動畫 class & 高音星光
  const prevGuitar = mcRt.guitarOn;
  const prevHigh = mcRt.highNote;
  const prevPlay = mcRt.playing;
  mcRt.playing = playing;
  mcRt.guitarOn = guitarOn;
  mcRt.highNote = highNote;

  if (mcDom.root) {
    mcDom.root.classList.toggle('mc-play', playing);
    mcDom.root.classList.toggle('mc-idle', !playing && !mcRt.sleepy);
    mcDom.root.classList.toggle('mc-sleep', !playing && mcRt.sleepy);
    mcDom.root.classList.toggle('mc-high', playing && highNote);
  }

  if (playing && highNote && !mcCfg.minimized && now - mcRt.lastHighFxAt >= 1400) {
    mcRt.lastHighFxAt = now;
    mcSpawnParticles(mcDom.fx, 'star', 2);
  }

  // 10. 自動換裝檢查（切吉他立刻換；其餘保留 2.5 秒防抖避免快速閃爍）
  if (guitarOn !== prevGuitar) {
    mcRt.lastOutfitAt = now;
    mcRenderStage(true);
    if (guitarOn && !mcCfg.minimized) {
      mcSay(mcPick(MASCOT_GUITAR_LINES), 2200);
    }
  } else if ((highNote !== prevHigh || playing !== prevPlay) && now - mcRt.lastOutfitAt >= 2500) {
    mcRt.lastOutfitAt = now;
    mcRenderStage(true);
  }
}

// ---------- 開關、縮小、設定與 ⋯ 選單同步 ----------
function mcSyncMenuAndSettings() {
  const chk = document.getElementById('optMascot');
  if (chk) chk.checked = mcCfg.enabled;
  const mBtn = document.getElementById('mMascot');
  if (mBtn) mBtn.textContent = '歌姬桌寵：' + (mcCfg.enabled ? '開' : '關');
}

function mcStartTimers() {
  clearInterval(mcRt.syncTimer);
  if (!mcCfg.enabled || document.hidden) return;
  mcSyncVocalRoom();
  mcRt.syncTimer = setInterval(mcSyncVocalRoom, 250);
  mcScheduleNextCameo();
}

function mcStopTimers() {
  clearInterval(mcRt.syncTimer);
  mcRt.syncTimer = 0;
  clearTimeout(mcRt.cameoSchedTimer);
  mcRt.cameoSchedTimer = 0;
}

function mcApplyVisibility() {
  if (!mcDom.root) return;
  if (!mcCfg.enabled) {
    mcDom.root.hidden = true;
    mcDom.fab.hidden = true;
    mcClosePop();
    mcHideCameo(true);
    mcDismissPerch(false);
    mcStopTimers();
  } else if (mcCfg.minimized) {
    mcDom.root.hidden = true;
    mcDom.fab.hidden = false;
    mcClosePop();
    mcHideCameo(true);
    mcStartTimers();
  } else {
    mcDom.root.hidden = false;
    mcDom.fab.hidden = true;
    mcRenderStage(false);
    mcStartTimers();
  }
  mcSyncMenuAndSettings();
}

function mcSetEnabled(on, silent) {
  mcCfg.enabled = !!on;
  if (mcCfg.enabled) mcCfg.minimized = false;
  mcSaveCfg();
  mcApplyVisibility();
  if (!silent) {
    if (mcCfg.enabled) {
      const m = mcGetMember(mcActiveMemberId());
      mcSay(mcPick(m.greet), 2600);
      mcToast('歌姬桌寵已開啟（今日值班：' + mcGetMember(mcDailyMemberId()).name + '）');
    } else {
      mcToast('歌姬桌寵已暫時關閉（可在設定或 ⋯ 選單重新開啟）');
    }
  }
}

function mcSetMinimized(min) {
  mcCfg.minimized = !!min;
  mcSaveCfg();
  mcApplyVisibility();
  if (!mcCfg.minimized && mcCfg.enabled) {
    mcSay(mcPick(mcGetMember(mcActiveMemberId()).greet), 2200);
  }
}

function mcBindControls() {
  const chk = document.getElementById('optMascot');
  if (chk) {
    chk.addEventListener('change', () => {
      mcSetEnabled(chk.checked);
    });
  }
  const mBtn = document.getElementById('mMascot');
  if (mBtn) {
    mBtn.addEventListener('click', () => {
      if (typeof closeFloats === 'function') {
        try { closeFloats(); } catch (_) {}
      }
      mcSetEnabled(!mcCfg.enabled);
    });
  }
}

// ---------- 啟動流程 ----------
function mcBoot() {
  if (mcRt.booted) return;
  mcRt.booted = true;
  mcLoadCfg();
  mcBuildDom();
  mcBindControls();
  mcApplyVisibility();

  // 頁面背景時完全暫停定時器（0% CPU）
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      mcStopTimers();
    } else if (mcCfg.enabled) {
      mcRt.lastActiveAt = Date.now();
      mcStartTimers();
    }
  });

  // 首次啟動輕聲打招呼＋首頁 40% 機率爬上 Logo
  if (mcCfg.enabled && !mcCfg.minimized) {
    setTimeout(() => {
      if (!mcCfg.enabled || mcCfg.minimized) return;
      const m = mcGetMember(mcActiveMemberId());
      mcSay(mcPick(m.greet), 2800);
    }, 900);

    mcRt.wasHome = mcIsHomeState();
    if (mcRt.wasHome && mcCfg.cameoOn && Math.random() < 0.40) {
      mcRt.lastHomePerchAt = Date.now();
      setTimeout(() => {
        if (mcIsHomeState() && mcCfg.enabled && mcCfg.cameoOn && !mcRt.perchActive) {
          mcTriggerPerch(false, 'logo');
        }
      }, 1400);
    }
  }

  // 對外唯讀／除錯與互動控制介面
  window.__singMascot = {
    getState: () => ({
      enabled: mcCfg.enabled,
      dutyMode: mcCfg.dutyMode,
      dailyMember: mcDailyMemberId(),
      activeMember: mcActiveMemberId(),
      squadMode: mcCfg.squadMode,
      cameoOn: mcCfg.cameoOn,
      minimized: mcCfg.minimized,
      playing: mcRt.playing,
      guitarOn: mcRt.guitarOn,
      beatMs: mcRt.beatMs,
      perchActive: mcRt.perchActive,
      perchKind: mcRt.perchKind
    }),
    setEnabled: mcSetEnabled,
    triggerCameo: () => mcTriggerCameo(true),
    triggerPerch: kind => mcTriggerPerch(true, kind),
    dismissPerch: () => mcDismissPerch(true),
    openPop: mcOpenPop,
    closePop: mcClosePop
  };
}

if (typeof _onReady === 'function') {
  _onReady(mcBoot);
} else if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mcBoot);
} else {
  mcBoot();
}
})();
