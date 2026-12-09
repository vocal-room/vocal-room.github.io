// =====================================================================
// VocalRoom 歌姬桌寵（Live2D 2D 網格骨骼變形＋真實 Shimeji 物理桌寵引擎）
//  - Canvas 2D 6×10 紋理三角網格骨骼變形（自然眨眼、滑鼠視線追蹤、頭髮＆裙擺彈簧物理、
//    連續走路跨步、手腳交替爬牆、手滑摔落、坐地喊痛、拎起擺盪／抱滑鼠大哭、重力落地擠壓）
//  - 5 位成員完全獨立人設性格、專屬表情、日系動漫特效與全狀態台詞
//  - 零瞬移真實爬上 Logo / 黑膠 CD、零瞬移夥伴步行串門子、5 人同台迷你演唱會
//  - 嚴格遵守 check_all.py（所有頂層識別字以 mc / MASCOT_ 開頭、零音訊、零歌詞）與 0px 零位移紅線
// =====================================================================
(() => {
'use strict';

const MASCOT_STORE_KEY = 'sing-mascot-v1';
const MASCOT_ORDER = ['hoshine', 'yoha', 'momo', 'hizuki', 'riko'];

// 6×10 解剖學對齊三角網格（7 欄 × 11 列 = 77 頂點、120 三角形）
// v 列精準對齊：眉(0.25) / 上眼皮(0.28) / 眼中(0.32) / 下眼皮(0.36) / 嘴(0.41) / 頸(0.47) / 腰(0.62) / 裙擺(0.76) / 腳(1.0)
const MASCOT_MESH_U = [0.00, 0.16, 0.32, 0.50, 0.68, 0.84, 1.00];
const MASCOT_MESH_V = [0.00, 0.14, 0.25, 0.28, 0.32, 0.36, 0.41, 0.47, 0.62, 0.76, 1.00];
const MASCOT_MESH_UC = MASCOT_MESH_U.length;
const MASCOT_MESH_VC = MASCOT_MESH_V.length;
const MASCOT_MESH_NV = MASCOT_MESH_UC * MASCOT_MESH_VC;

const MASCOT_ROSTER = {
  hoshine: {
    id: 'hoshine',
    name: '星音',
    title: '元氣王牌主唱',
    archetype: 'genki',
    accent: '#b8a4ff',
    glow: 'rgba(184,164,255,.36)',
    defaultLook: 'waifu',
    stageLook: 'stage',
    dailyLook: 'daily',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 140,
      climbSpeed: 94,
      slipChance: 0.34,
      sleepDelayMs: 46000,
      roamMinS: 11,
      roamMaxS: 18,
      flailAmp: 1.35,
      pendStiff: 28,
      pendDamp: 4.5,
      cursorDrift: false
    },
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
    greet:   ['今天由我陪你唱～', '星音值班中♪', '一起衝高音吧！'],
    pet:     ['嘿嘿再誇我兩句♪', '好癢喔哈哈哈♡', '元氣補滿啦！', '王牌能量滿格♪'],
    rub:     ['嘿嘿好舒服～再摸♡', '星音被摸開心了♪', '這摸頭給一百分！'],
    cheer:   ['這句超穩！', '高音衝呀！', '音準太強了♡', '全場最亮星♪'],
    drag:    ['別拎我衣領啦！', '王牌形象沒了！', '放我下來我要唱！'],
    dizzy:   ['頭轉起來了啦！', '星星都在飛啦！', '快停下好暈喔！'],
    climb:   ['小意思…呼…才不累！', '看我一口氣爬上去！', '差一點點就登頂了！'],
    slip:    ['手滑了！！', '呀啊啊—不是我！', '哇啊牆壁太滑啦！'],
    pokeSlip:['嚇我一跳！呀—！', '別在半空中戳我啦！'],
    hurt:    ['剛才是地板太滑！', '才沒有哭嗚…', '剛才不算重來！'],
    comfort: ['復活！繼續唱！', '嘿嘿再誇我兩句♪', '元氣回來一百倍！'],
    sitLogo: ['上面視野超棒♪', '王牌佔領制高點！', '偷偷看你挑歌♪'],
    sitCd:   ['CD 搖起來超嗨♪', '跟上這個節奏囉♡', '站在封面開唱啦！'],
    sitFloor:['稍息三秒鐘～', '翹腳聽你唱♪'],
    sleep:   ['呼…充電五分鐘…', '醒來再飆高音…zZ'],
    hopDown: ['王牌完美落地！', '咻—跳下來囉♪'],
    spin:    ['轉圈圈華麗登場♪', '閃亮轉身！']
  },
  yoha: {
    id: 'yoha',
    name: '夜羽',
    title: '軟綿嗜睡耳機系',
    archetype: 'sleepy',
    accent: '#7ca8ff',
    glow: 'rgba(124,168,255,.36)',
    defaultLook: 'waifu',
    stageLook: 'stage',
    dailyLook: 'daily',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 92,
      climbSpeed: 76,
      slipChance: 0.22,
      sleepDelayMs: 22000,
      roamMinS: 15,
      roamMaxS: 23,
      flailAmp: 0.14,
      pendStiff: 14,
      pendDamp: 3.3,
      cursorDrift: false
    },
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
    greet:   ['耳機戴好，陪你聽～', '今天夜羽值班喔', '慢慢唱就好♪'],
    pet:     ['嗯～好暖…別停…♡', '臉紅了啦…', '再摸就要睡著了…'],
    rub:     ['嗯～好暖…別停…♡', '摸頭好催眠喔…zZ', '呼嚕呼嚕好舒服…'],
    cheer:   ['尾音超溫柔♡', '這段好治癒！', '音色好好聽♪', '穩穩的真好～'],
    drag:    ['嗯…免費搭便車…', '飄起來了好想睡…zZ', '搖籃晃呀晃的…'],
    dizzy:   ['暈乎乎…剛好入睡…', '世界在轉圈圈…zZ'],
    climb:   ['好遠喔…想直接睡…', '再一格就到了…呼…', '手好軟喔…'],
    slip:    ['欸…手鬆開了…', '慢慢掉下去…'],
    pokeSlip:['唔哇…嚇醒了…', '手沒抓穩啦…'],
    hurt:    ['…欸？摔了嗎…好痛…', '地板好硬喔…', '想回軟被窩了…'],
    comfort: ['嗯～好暖…不痛了♡', '謝謝拍拍…再睡一下', '被摸頭就好多了…'],
    sitLogo: ['這裡剛好能打盹…zZ', '上面風好舒服…', '趴著聽你挑歌～'],
    sitCd:   ['CD 搖籃剛剛好…zZ', '跟著轉好催眠…♪', '軟綿綿坐著聽～'],
    sitFloor:['坐著發呆真好…', '地板有點涼涼的…'],
    sleep:   ['呼呼…休息一下', '等你播歌喔…zZ', '小小打個盹～'],
    hopDown: ['飄下來了…', '軟綿綿著陸～'],
    spin:    ['慢悠悠轉一圈～', '嗯…有點暈…']
  },
  momo: {
    id: 'momo',
    name: '櫻桃',
    title: '黏人愛哭甜心',
    archetype: 'clingy_crybaby',
    accent: '#ff9ec6',
    glow: 'rgba(255,158,198,.36)',
    defaultLook: 'stage',
    stageLook: 'stage',
    dailyLook: 'stage',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 112,
      climbSpeed: 84,
      slipChance: 0.30,
      sleepDelayMs: 38000,
      roamMinS: 12,
      roamMaxS: 19,
      flailAmp: 0.95,
      pendStiff: 22,
      pendDamp: 4.2,
      cursorDrift: true
    },
    looks: [
      { key: 'stage',  label: '大波浪蕾絲復古麥', src: '/static/img/mascot/m3_stage.png' },
      { key: 'guitar', label: '側馬尾微露肩吉他', src: '/static/img/mascot/m3_guitar.png' }
    ],
    rx: null,
    greet:   ['櫻桃來應援囉♡', '要一直看著我喔♡', '甜度滿分開唱♪'],
    pet:     ['最喜歡你了♡', '哇呀害羞啦♡', '給你滿滿愛心♡', '再多陪我一下嘛♡'],
    rub:     ['好舒服～再摸一下嘛♡', '最喜歡被摸頭了♡', '櫻桃融化了啦♡'],
    cheer:   ['太好聽了吧♡', '這句甜到心裡！', '拍手拍手♪', '加油加油♡'],
    drag:    ['嗚嗚不要甩掉我！', '抱緊滑鼠不放手啦嗚…', '太快了眼淚飛出去了嗚！', '不要丟下櫻桃啦嗚…'],
    dizzy:   ['嗚嗚轉太快了啦！', '眼淚甩成圈圈了嗚！'],
    climb:   ['為了看你我會爬上去…嗚…', '抓緊了不要滑掉…', '好高可是想靠近你…'],
    slip:    ['嗚哇手滑了！救我！', '呀啊啊抱不住了嗚！'],
    pokeSlip:['嗚哇嚇哭我了啦！', '不要趁我爬牆戳我嗚！'],
    hurt:    ['好痛喔嗚嗚嗚…要抱抱…', '快摸我頭啦不然不起來！', '屁股好痛嗚嗚…'],
    comfort: ['最喜歡你了♡ 不哭了！', '謝謝摸摸♡ 不痛了！', '再多陪我一下嘛♡'],
    sitLogo: ['在上面一直看著你喔♡', '這樣就能盯著你唱♡', '櫻桃乖乖等你喔♡'],
    sitCd:   ['坐在封面上陪你唱♡', '這首歌好甜喔♡', '跟著搖好幸福♡'],
    sitFloor:['坐等你來摸摸♡', '離你近一點真好♡'],
    sleep:   ['夢裡也聽你唱…zZ', '櫻桃先瞇一下喔…'],
    hopDown: ['跳下來找你啦♡', '接住我喔♡'],
    spin:    ['轉圈送你大愛心♡', '嘿嘿開心轉圈♡']
  },
  hizuki: {
    id: 'hizuki',
    name: '緋月',
    title: '冷豔傲嬌御姐',
    archetype: 'tsundere',
    accent: '#ff6e7f',
    glow: 'rgba(255,110,127,.36)',
    defaultLook: 'stage',
    stageLook: 'stage',
    dailyLook: 'stage',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 128,
      climbSpeed: 98,
      slipChance: 0.14,
      sleepDelayMs: 52000,
      roamMinS: 14,
      roamMaxS: 22,
      flailAmp: 0.42,
      pendStiff: 34,
      pendDamp: 5.4,
      cursorDrift: false
    },
    looks: [
      { key: 'stage',  label: '黑長直哥德蕾絲', src: '/static/img/mascot/m4_stage.png' },
      { key: 'guitar', label: '高馬尾皮衣電吉他', src: '/static/img/mascot/m4_guitar.png' }
    ],
    rx: null,
    greet:   ['今晚我來壓場。', '拿出氣勢唱吧♪', '緋月就位了。'],
    pet:     ['笨蛋…只准摸一下喔…', '別鬧，專心唱！', '…算了，隨便你吧♡', '臉才沒紅呢…'],
    rub:     ['笨蛋…手拿開啦…', '…就准你多摸兩秒', '哼，別得意忘形喔♡'],
    cheer:   ['氣場全開！', '這句夠帥氣♪', '飆上去別怕！', '不愧是你。'],
    drag:    ['放手，誰准你碰的？', '再晃我就不客氣了喔…', '別這樣拎著我！'],
    dizzy:   ['停下…別讓我暈啊！', '可惡…等我站穩看你！'],
    climb:   ['這點高度…哼…', '別在下面盯著看！', '輕而易舉…呼…'],
    slip:    ['嘖…失手了？！', '不准看！閉眼！'],
    pokeSlip:['喂！偷襲算什麼！', '可惡…手滑了！'],
    hurt:    ['看什麼看！剛才沒看見！', '哼…才沒多痛…', '只是剛好想坐下！'],
    comfort: ['笨蛋…只准摸一下喔…', '…算了，隨便你吧♡', '哼，下不為例喔…'],
    sitLogo: ['高處視野才配得上我', '勉為其難在上面壓場', '這首歌…算有品味'],
    sitCd:   ['這張專輯還行嘛♪', '節奏不錯，繼續唱', '哼，算你挑得好'],
    sitFloor:['別管我，休息一下', '坐著聽也一樣壓場'],
    sleep:   ['只是閉目養神而已…', '沒睡，在聽節奏…'],
    hopDown: ['哼，輕鬆落地。', '看好了，這才叫降落'],
    spin:    ['哼，華麗轉身。', '別看呆了。']
  },
  riko: {
    id: 'riko',
    name: '璃光',
    title: '優雅天然大小姐',
    archetype: 'ojousama',
    accent: '#f0cc82',
    glow: 'rgba(240,204,130,.36)',
    defaultLook: 'stage',
    stageLook: 'stage',
    dailyLook: 'stage',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 108,
      climbSpeed: 82,
      slipChance: 0.25,
      sleepDelayMs: 44000,
      roamMinS: 13,
      roamMaxS: 21,
      flailAmp: 0.52,
      pendStiff: 24,
      pendDamp: 4.8,
      cursorDrift: false
    },
    looks: [
      { key: 'stage',  label: '側編辮星空禮服', src: '/static/img/mascot/m5_stage.png' },
      { key: 'guitar', label: '緞帶半紮木吉他', src: '/static/img/mascot/m5_guitar.png' }
    ],
    rx: null,
    greet:   ['請容我伴您高歌♪', '今日由璃光值班', '優雅地唱完吧♡'],
    pet:     ['哎呀真失禮♡', '謝謝你的溫柔♡', '真是拿你沒辦法～', '心情變好了呢♪'],
    rub:     ['哎呀頭髮會亂的啦♡', '被溫柔對待好開心♡', '真是拿你沒辦法呢♪'],
    cheer:   ['真是優雅的一句！', '音準無可挑剔♡', '宛如星光般動人', '精彩極了♪'],
    drag:    ['呀！裙子要飛起來了！', '請、請輕一點放下我嘛～', '哎呀這樣太失禮了！'],
    dizzy:   ['哎呀星光都在轉呢…', '頭暈目眩了啦…'],
    climb:   ['呼呼…淑女爬牆有點難…', '差一點就優雅登頂了！', '請別看裙擺喔…'],
    slip:    ['哎呀！失禮了—！', '呀啊啊請接住我！'],
    pokeSlip:['哎呀嚇了一跳！', '淑女不能被突襲呀！'],
    hurt:    ['痛痛…真不好意思失態了…', '還好沒被太多人看見…', '嗚…裙子都弄皺了…'],
    comfort: ['謝謝你的溫柔♡ 一起加油吧♪', '被你安慰就沒事了呢♡', '您真溫柔呢♡'],
    sitLogo: ['在這裡聽你唱歌真幸福♪', '星光下的席位真優雅♡', '請讓我為您伴聽♪'],
    sitCd:   ['坐在旋律上真浪漫♪', '宛如星光般動人♡', '這張專輯好典雅♪'],
    sitFloor:['優雅地歇息片刻♪', '靜靜等待開唱呢♡'],
    sleep:   ['容我稍微小憩片刻…', '在星光裡打個盹…zZ'],
    hopDown: ['優雅著陸囉♪', '輕輕飄落下來呢♡'],
    spin:    ['如華爾滋般旋轉♪', '星光迴旋曲♡']
  }
};

const MASCOT_CAMEO_LINES = [
  '偷看一下～',
  '這句超穩♡',
  '我也要聽這首♪',
  '加油加油♪',
  '高音衝呀！',
  '換我應援啦♪',
  '串門子來囉～'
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
const MASCOT_GUITAR_LINES = [
  '換我刷吉他♪',
  '一起自彈自唱吧！',
  '吉他準備好囉♪'
];

// ---------- 持久化設定與執行期狀態 ----------
const mcCfg = {
  enabled: true,
  dutyMode: 'daily',
  member: 'hoshine',
  squadMode: false,
  autoRoam: true,
  cameoOn: true,
  minimized: false,
  looks: {},
  pos: null // { x: number }，相容舊版 { right, bottom }
};

const mcRt = {
  booted: false,
  rafId: 0,
  lastTs: 0,
  syncTimer: 0,
  cameoSchedTimer: 0,
  bubbleTimer: 0,
  rxTimer: 0,
  touchBarTimer: 0,
  popOpen: false,
  playing: false,
  guitarOn: false,
  highNote: false,
  vocalActive: false,
  sleepy: false,
  beatMs: 600,
  effBpm: 100,
  beatPhase: 0,
  lastActiveAt: Date.now(),
  lastVideoId: '',
  lastOutfitAt: 0,
  lastHighFxAt: 0,
  lastGoodCheerAt: 0,
  lastGoodCameoAt: 0,
  lastBadShockAt: 0,
  lastCameoEndAt: 0,
  lastCameoMember: '',
  lastPerchEndAt: 0,
  lastHomePerchAt: 0,
  lastCdPerchAt: 0,
  goodStreakStart: 0,
  badStreakStart: 0,
  wasHome: false,
  activeLookByMember: {},
  pointerX: -9999,
  pointerY: -9999,
  pointerAt: 0,
  reducedMotion: false,
  drag: null,
  lastTapAt: 0,
  rub: { lastX: 0, lastDir: 0, flips: [], lastSpeakAt: 0, activeUntil: 0 }
};

// 主角色物理狀態機（單人模式為全畫面自由 Shimeji，5 人同台時共用地板與重力）
const mcMain = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  facing: -1, // -1 朝左，1 朝右
  state: 'idle', // idle | walk | walk_to_target | climb | slip_fail | vault | sit | hurt_sit | drag | fall | land | wave | sing
  stateT: 0,
  nextRoamAt: 0,
  walkTargetX: 0,
  sitDuration: 0,
  hurtDuration: 0,
  fallStartY: 0,
  fromSlip: false,
  // 爬牆＆棲息目標
  climbTarget: null, // { kind, id, selector, climbX, sitX, sitY, startY, willSlip, slipProg, manual, stayMs }
  perchTarget: null, // { kind, id, selector, stayUntil, manual }
  vaultFrom: null,   // { x, y, tx, ty, peakY }
  // 拖曳搖晃／暈眩
  shakeEnergy: 0,
  shakeLastDir: 0,
  dizzyUntil: 0,
  // 最後一次套用的 DOM 位置（減少無意義樣式重寫）
  domX: -9999,
  domY: -9999
};

// 串門子夥伴物理狀態機（步行進場 → 揮手打氣 → 步行退場，零瞬移）
const mcCameoSt = {
  active: false,
  memberId: '',
  lookSrc: '',
  state: 'idle', // walk_in | greet | walk_out | climb_in | climb | vault | sit | fall
  stateT: 0,
  x: -100,
  y: 0,
  vx: 0,
  vy: 0,
  facing: 1,
  targetX: 0,
  exitX: -100,
  stayUntil: 0,
  actor: null,
  domX: -9999,
  domY: -9999
};

// DOM 參考與圖片快取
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
  cameoBub: null,
  cameoFx: null,
  pop: null,
  units: [] // [{ unit, canvas, ctx, memberId, actor, dispH, cw, ch, padX, padTop, padBot }]
};

const mcImgCache = new Map();

// ---------- 數學與基礎工具 ----------
function mcClamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function mcLerp(a, b, t) {
  return a + (b - a) * t;
}

function mcSmoothstep(edge0, edge1, x) {
  const t = mcClamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mcBell(x, lo, hi) {
  if (x <= lo || x >= hi) return 0;
  const t = (x - lo) / (hi - lo);
  return Math.sin(t * Math.PI);
}

function mcPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function mcRand(lo, hi) {
  return lo + Math.random() * (hi - lo);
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

function mcMiniDockClearance() {
  const dock = document.getElementById('miniDock');
  if (dock && !dock.hidden) {
    const r = dock.getBoundingClientRect();
    if (r.height > 10 && r.top < window.innerHeight) {
      return Math.max(84, Math.round(window.innerHeight - r.top + 8));
    }
  }
  const appEl = document.getElementById('app');
  const hasDock = document.body.classList.contains('hasMiniDock') ||
    (appEl && appEl.classList.contains('hasMiniDock'));
  return hasDock ? 88 : 14;
}

function mcFloorY() {
  return Math.max(120, window.innerHeight - mcMiniDockClearance());
}

function mcMainDispH() {
  const narrow = window.innerWidth <= 700;
  if (mcCfg.squadMode) return narrow ? 72 : 104;
  return narrow ? 98 : 132;
}

function mcMainHalfW() {
  if (mcCfg.squadMode) {
    return window.innerWidth <= 700 ? 112 : 148;
  }
  return Math.round(mcMainDispH() * 0.36);
}

// ---------- 圖片非同步快取 ----------
function mcGetImage(src, onReady) {
  let rec = mcImgCache.get(src);
  if (rec) {
    if (rec.ready && onReady) onReady(rec);
    else if (!rec.failed && onReady) rec.cbs.push(onReady);
    return rec;
  }
  const img = new Image();
  img.decoding = 'async';
  rec = { src, img, ready: false, failed: false, cbs: onReady ? [onReady] : [] };
  mcImgCache.set(src, rec);
  img.onload = () => {
    rec.ready = true;
    const list = rec.cbs.splice(0);
    for (let i = 0; i < list.length; i++) list[i](rec);
  };
  img.onerror = () => {
    rec.failed = true;
    const list = rec.cbs.splice(0);
    for (let i = 0; i < list.length; i++) list[i](rec);
  };
  img.src = src;
  return rec;
}

// ---------- 設定讀寫 ----------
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
      if (typeof raw.autoRoam === 'boolean') mcCfg.autoRoam = raw.autoRoam;
      if (typeof raw.cameoOn === 'boolean') mcCfg.cameoOn = raw.cameoOn;
      if (typeof raw.minimized === 'boolean') mcCfg.minimized = raw.minimized;
      if (raw.looks && typeof raw.looks === 'object') mcCfg.looks = Object.assign({}, raw.looks);
      if (raw.pos && typeof raw.pos.x === 'number' && isFinite(raw.pos.x)) {
        mcCfg.pos = { x: raw.pos.x };
      } else if (raw.pos && typeof raw.pos.right === 'number' && isFinite(raw.pos.right)) {
        mcCfg.pos = { x: window.innerWidth - raw.pos.right - 55 };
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
    autoRoam: mcCfg.autoRoam,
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

// ---------- 造型決策 ----------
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

// ---------- 粒子飄浮與落地煙塵 ----------
function mcSpawnParticles(container, kind, count) {
  if (!container) return;
  if (kind === 'dust') {
    const dirs = [-18, 18];
    for (let i = 0; i < dirs.length; i++) {
      const p = mcEl('span', 'mcPt dust');
      p.style.setProperty('--mc-dx', dirs[i] + 'px');
      container.appendChild(p);
      setTimeout(() => { if (p.parentNode) p.parentNode.removeChild(p); }, 500);
    }
    return;
  }
  const glyphs = kind === 'heart' ? ['♡', '♥']
    : kind === 'star' ? ['✦', '♪', '✧']
    : kind === 'dizzy' ? ['✦', '◎', '✧']
    : kind === 'zzz' ? ['z', 'Z']
    : ['♪', '♫'];
  const n = Math.min(5, count || 2);
  for (let i = 0; i < n; i++) {
    const p = mcEl('span', 'mcPt ' + (kind || 'note'), glyphs[i % glyphs.length]);
    const dx = Math.round((Math.random() - 0.5) * 44);
    const delay = i * 90;
    p.style.setProperty('--mc-dx', dx + 'px');
    p.style.animationDelay = delay + 'ms';
    container.appendChild(p);
    setTimeout(() => { if (p.parentNode) p.parentNode.removeChild(p); }, 1650 + delay);
  }
}

// ---------- 對話氣泡 & 表情小貼紙 ----------
function mcSay(text, ms) {
  if (!mcDom.bubble || !mcCfg.enabled || mcCfg.minimized || !text) return;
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
    const sym = kind === 'happy' ? '♡' : kind === 'shock' ? '!' : 'zZ';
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

// ---------- 建立單一角色骨骼動畫控制器（零 GC 頂點緩衝＋彈簧＋表情＋飛淚粒子） ----------
function mcCreateActor(memberId, slotOffset) {
  return {
    memberId,
    slotOffset: slotOffset || 0,
    src: '',
    imgRec: null,
    dirty: true,
    // 預配置頂點緩衝（77 頂點）
    vx: new Float32Array(MASCOT_MESH_NV),
    vy: new Float32Array(MASCOT_MESH_NV),
    // 眨眼狀態
    blink: 0,
    blinkPhase: 0, // 0=open, 1=closing, 2=hold, 3=opening
    blinkT: 0,
    nextBlinkIn: mcRand(2.4, 5.2),
    doubleBlink: false,
    // 游標視線追蹤彈簧
    gazeX: 0,
    gazeY: 0,
    gazeVx: 0,
    gazeVy: 0,
    // 頭髮＆裙擺次級物理彈簧
    hairX: 0,
    hairVx: 0,
    hairY: 0,
    hairVy: 0,
    skirtX: 0,
    skirtVx: 0,
    skirtY: 0,
    skirtVy: 0,
    // 拎起擺盪單擺
    pendAngle: 0,
    pendVel: 0,
    // 動作循環相位
    walkPhase: 0,
    climbPhase: 0,
    kickPhase: mcRand(0, 6.28),
    flailPhase: 0,
    wavePhase: 0,
    emoteT: mcRand(0, 10),
    // 短促衝擊／反應計時
    landT: 0,
    petT: 0,
    spinT: 0,
    swapT: 0,
    turnT: 0,
    lastFacing: -1,
    // 表情數值（0..1 平滑過渡）
    blushAmt: 0,
    happyAmt: 0,
    winceAmt: 0,
    startleAmt: 0,
    dizzyAmt: 0,
    sweatAmt: 0,
    angerAmt: 0,
    sleepBubAmt: 0,
    tearAmt: 0,
    mouthOpen: 0,
    // 櫻桃抱滑鼠飛淚粒子池（輕量內建 Canvas 粒子）
    tears: [],
    tearCooldown: 0,
    // 上一幀繪製快照（待機 0% 重繪檢查用）
    lastSig: ''
  };
}

// ---------- 更新單一角色的 Live2D 骨骼彈簧與表情 ----------
function mcStepActor(actor, dt, ctxInfo) {
  const m = mcGetMember(actor.memberId);
  const arch = m.archetype;
  const phys = m.phys;
  const st = ctxInfo.state;
  const playing = ctxInfo.playing;
  const vx = ctxInfo.vx || 0;
  const vy = ctxInfo.vy || 0;
  const dragAx = ctxInfo.dragAx || 0;
  const facing = ctxInfo.facing || 1;
  const headScreenX = ctxInfo.headX;
  const headScreenY = ctxInfo.headY;
  const now = ctxInfo.now;

  actor.emoteT += dt;

  // 轉身輕微擠壓回彈
  if (facing !== actor.lastFacing) {
    actor.lastFacing = facing;
    actor.turnT = 0.14;
  }
  if (actor.turnT > 0) actor.turnT = Math.max(0, actor.turnT - dt);
  if (actor.landT > 0) actor.landT = Math.max(0, actor.landT - dt);
  if (actor.petT > 0) actor.petT = Math.max(0, actor.petT - dt);
  if (actor.spinT > 0) actor.spinT = Math.max(0, actor.spinT - dt);
  if (actor.swapT > 0) actor.swapT = Math.max(0, actor.swapT - dt);

  // 1. 狀態相應循環相位
  if (st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out') {
    actor.walkPhase += dt * (9.5 + Math.abs(vx) * 0.018);
  }
  if (st === 'climb') {
    actor.climbPhase += dt * (8.6 + phys.climbSpeed * 0.012);
  }
  if (st === 'sit' || st === 'hurt_sit') {
    actor.kickPhase += dt * (arch === 'sleepy' ? 2.2 : 3.7);
  }
  if (st === 'drag') {
    actor.flailPhase += dt * (arch === 'sleepy' ? 5.5 : 15.5);
  }
  if (st === 'wave' || st === 'greet') {
    actor.wavePhase += dt * 9.5;
  }

  // 2. 拎起單擺物理
  if (st === 'drag') {
    const targetTorque = arch === 'clingy_crybaby'
      ? mcClamp(-dragAx * 0.016, -0.35, 0.35)
      : mcClamp(-dragAx * 0.032, -0.58, 0.58);
    const acc = targetTorque * phys.pendStiff - phys.pendStiff * actor.pendAngle - phys.pendDamp * actor.pendVel;
    actor.pendVel += acc * dt;
    actor.pendAngle = mcClamp(actor.pendAngle + actor.pendVel * dt, -0.58, 0.58);
  } else {
    // 放下後快速自然歸零
    const acc = -45 * actor.pendAngle - 9 * actor.pendVel;
    actor.pendVel += acc * dt;
    actor.pendAngle += actor.pendVel * dt;
    if (Math.abs(actor.pendAngle) < 0.001 && Math.abs(actor.pendVel) < 0.001) {
      actor.pendAngle = 0;
      actor.pendVel = 0;
    }
  }

  // 3. 游標視線追蹤（320px 內平滑跟隨，平時自然回正）
  let tGazeX = 0;
  let tGazeY = 0;
  const pointerFresh = (now - mcRt.pointerAt) < 4000;
  if (pointerFresh && !ctxInfo.sleepy && st !== 'climb' && st !== 'hurt_sit') {
    const dx = mcRt.pointerX - headScreenX;
    const dy = mcRt.pointerY - headScreenY;
    const dist = Math.hypot(dx, dy);
    if (dist < 320 && dist > 2) {
      const falloff = 1 - mcSmoothstep(190, 320, dist);
      tGazeX = mcClamp(dx / 150, -1, 1) * falloff * (facing < 0 ? -1 : 1);
      tGazeY = mcClamp(dy / 140, -0.85, 0.85) * falloff;
    }
  }
  const gxAcc = (tGazeX - actor.gazeX) * 58 - actor.gazeVx * 11;
  const gyAcc = (tGazeY - actor.gazeY) * 58 - actor.gazeVy * 11;
  actor.gazeVx += gxAcc * dt;
  actor.gazeVy += gyAcc * dt;
  actor.gazeX += actor.gazeVx * dt;
  actor.gazeY += actor.gazeVy * dt;
  if (Math.abs(actor.gazeX) < 0.001 && Math.abs(actor.gazeVx) < 0.002 && tGazeX === 0) {
    actor.gazeX = 0;
    actor.gazeVx = 0;
  }
  if (Math.abs(actor.gazeY) < 0.001 && Math.abs(actor.gazeVy) < 0.002 && tGazeY === 0) {
    actor.gazeY = 0;
    actor.gazeVy = 0;
  }

  // 4. 頭髮＆裙擺次級彈簧物理（真正對速度、擺盪與跳躍產生滯後慣性）
  const localVx = vx * (facing < 0 ? -1 : 1);
  let hTargetX = mcClamp(-localVx * 0.0065 - actor.pendAngle * 1.1, -1.35, 1.35);
  let hTargetY = mcClamp(-vy * 0.0024, -1.1, 1.1);
  let sTargetX = mcClamp(-localVx * 0.0055 - actor.pendAngle * 1.3, -1.35, 1.35);
  let sTargetY = mcClamp(-vy * 0.0028, -1.15, 1.15);

  // 璃光被拎起時會壓住裙擺，減緩裙擺飛起！
  if (st === 'drag' && arch === 'ojousama') {
    sTargetX *= 0.28;
    sTargetY *= 0.22;
  }
  // 唱歌律動驅動微微髮絲飄動
  if (st === 'sing' || (st === 'sit' && playing)) {
    const bp = mcRt.beatPhase + actor.slotOffset;
    hTargetX += Math.sin(bp * 0.5) * 0.24;
    sTargetX += Math.sin(bp * 0.5 - 0.5) * 0.20;
  }
  if (st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out') {
    hTargetX += Math.sin(actor.walkPhase - 0.7) * 0.22;
    sTargetX += Math.sin(actor.walkPhase - 0.9) * 0.18;
  }

  // 彈簧積分 (k=135, c=13.5 頭髮; k=105, c=11.5 裙擺)
  const hax = (hTargetX - actor.hairX) * 135 - actor.hairVx * 13.5;
  const hay = (hTargetY - actor.hairY) * 135 - actor.hairVy * 13.5;
  actor.hairVx += hax * dt;
  actor.hairVy += hay * dt;
  actor.hairX += actor.hairVx * dt;
  actor.hairY += actor.hairVy * dt;

  const sax = (sTargetX - actor.skirtX) * 105 - actor.skirtVx * 11.5;
  const say = (sTargetY - actor.skirtY) * 105 - actor.skirtVy * 11.5;
  actor.skirtVx += sax * dt;
  actor.skirtVy += say * dt;
  actor.skirtX += actor.skirtVx * dt;
  actor.skirtY += actor.skirtVy * dt;

  if (Math.abs(actor.hairX) < 0.002 && Math.abs(actor.hairVx) < 0.004 && Math.abs(hTargetX) < 0.002) {
    actor.hairX = 0; actor.hairVx = 0;
  }
  if (Math.abs(actor.hairY) < 0.002 && Math.abs(actor.hairVy) < 0.004 && Math.abs(hTargetY) < 0.002) {
    actor.hairY = 0; actor.hairVy = 0;
  }
  if (Math.abs(actor.skirtX) < 0.002 && Math.abs(actor.skirtVx) < 0.004 && Math.abs(sTargetX) < 0.002) {
    actor.skirtX = 0; actor.skirtVx = 0;
  }
  if (Math.abs(actor.skirtY) < 0.002 && Math.abs(actor.skirtVy) < 0.004 && Math.abs(sTargetY) < 0.002) {
    actor.skirtY = 0; actor.skirtVy = 0;
  }

  // 5. 自然眨眼計時器（3.2–5.8s 一次，75ms 閉、25ms 停、95ms 開，18% 雙眨眼）
  const isSleepyEyes = ctxInfo.sleepy || (st === 'drag' && arch === 'sleepy');
  if (isSleepyEyes) {
    const targetClose = ctxInfo.sleepy ? 0.94 : 0.72;
    actor.blink = mcLerp(actor.blink, targetClose, Math.min(1, dt * 6));
  } else {
    if (actor.blinkPhase === 0) {
      actor.nextBlinkIn -= dt;
      if (actor.nextBlinkIn <= 0) {
        actor.blinkPhase = 1;
        actor.blinkT = 0;
        actor.doubleBlink = Math.random() < 0.18;
      } else {
        actor.blink = Math.max(0, actor.blink - dt * 10);
      }
    } else if (actor.blinkPhase === 1) {
      actor.blinkT += dt;
      actor.blink = mcClamp(actor.blinkT / 0.075, 0, 1);
      if (actor.blinkT >= 0.075) { actor.blinkPhase = 2; actor.blinkT = 0; }
    } else if (actor.blinkPhase === 2) {
      actor.blinkT += dt;
      actor.blink = 1;
      if (actor.blinkT >= 0.025) { actor.blinkPhase = 3; actor.blinkT = 0; }
    } else if (actor.blinkPhase === 3) {
      actor.blinkT += dt;
      actor.blink = 1 - mcClamp(actor.blinkT / 0.095, 0, 1);
      if (actor.blinkT >= 0.095) {
        actor.blink = 0;
        if (actor.doubleBlink) {
          actor.doubleBlink = false;
          actor.blinkPhase = 1;
          actor.blinkT = 0;
        } else {
          actor.blinkPhase = 0;
          actor.nextBlinkIn = mcRand(3.2, 5.8);
        }
      }
    }
  }

  // 6. 各狀態與人設專屬表情目標值
  const isRubbing = ctxInfo.rubbing;
  const isDizzy = ctxInfo.dizzy;
  let tBlush = 0;
  let tHappy = 0;
  let tWince = 0;
  let tStartle = 0;
  let tDizzy = isDizzy ? 1 : 0;
  let tSweat = 0;
  let tAnger = 0;
  let tSleepBub = 0;
  let tTear = 0;
  let tMouth = 0;

  if (actor.petT > 0 || isRubbing) {
    tBlush = arch === 'tsundere' ? 1.0 : 0.85;
    tHappy = arch === 'tsundere' ? 0.35 : 0.95;
  } else if (st === 'climb') {
    tWince = arch === 'tsundere' ? 0.35 : 0.78;
    tSweat = 0.95;
    tBlush = 0.45;
  } else if (st === 'slip_fail' || st === 'fall') {
    tStartle = 1.0;
    tSweat = 0.85;
    if (arch === 'clingy_crybaby') tTear = 0.85;
  } else if (st === 'hurt_sit') {
    tWince = 0.95;
    tBlush = arch === 'tsundere' ? 0.95 : 0.55;
    tTear = arch === 'tsundere' ? 0.18 : (arch === 'clingy_crybaby' ? 1.0 : 0.75);
    tAnger = arch === 'tsundere' ? 0.85 : 0;
  } else if (st === 'drag') {
    if (isDizzy) {
      tDizzy = 1.0;
      tBlush = 0.45;
    } else if (arch === 'clingy_crybaby') {
      // 櫻桃招牌：抱著滑鼠被拖著大哭！
      tWince = 0.92;
      tBlush = 0.85;
      tTear = 1.0;
    } else if (arch === 'tsundere') {
      // 緋月招牌：冷豔傲嬌怒筋＋微臉紅
      tAnger = 1.0;
      tBlush = 0.52;
    } else if (arch === 'sleepy') {
      // 夜羽招牌：軟綿搭便車快睡著
      tSleepBub = 0.72;
      tBlush = 0.25;
    } else if (arch === 'ojousama') {
      // 璃光招牌：壓裙擺害羞驚慌
      tStartle = 0.78;
      tBlush = 0.82;
      tSweat = 0.65;
    } else {
      // 星音招牌：掙扎抗議＋冒汗
      tWince = 0.45;
      tBlush = 0.60;
      tSweat = 0.85;
    }
  } else if (st === 'land') {
    tWince = 0.55;
  } else if (st === 'sit') {
    // 坐著時週期性露出幸福 ^ ^ 笑眼
    const smileCycle = Math.sin(actor.emoteT * 0.75);
    if (smileCycle > 0.45 && !ctxInfo.sleepy) {
      tHappy = arch === 'tsundere' ? 0.25 : 0.78;
      tBlush = 0.35;
    }
    if (arch === 'sleepy' && smileCycle < -0.35) {
      tSleepBub = 0.65;
    }
  } else if (st === 'wave' || st === 'greet') {
    tHappy = arch === 'tsundere' ? 0.3 : 0.82;
    tBlush = 0.45;
  } else if (st === 'sing') {
    if (mcRt.vocalActive) {
      tMouth = 0.55 + 0.45 * Math.sin(actor.emoteT * 13.5 + actor.slotOffset);
    }
    if (mcRt.highNote) {
      tHappy = 0.65;
      tBlush = 0.45;
    }
  }

  if (ctxInfo.sleepy && st !== 'drag' && st !== 'hurt_sit') {
    tSleepBub = 0.95;
  }

  const eLerp = Math.min(1, dt * 11);
  actor.blushAmt = mcLerp(actor.blushAmt, tBlush, eLerp);
  actor.happyAmt = mcLerp(actor.happyAmt, tHappy, eLerp);
  actor.winceAmt = mcLerp(actor.winceAmt, tWince, eLerp);
  actor.startleAmt = mcLerp(actor.startleAmt, tStartle, eLerp);
  actor.dizzyAmt = mcLerp(actor.dizzyAmt, tDizzy, eLerp);
  actor.sweatAmt = mcLerp(actor.sweatAmt, tSweat, eLerp);
  actor.angerAmt = mcLerp(actor.angerAmt, tAnger, eLerp);
  actor.sleepBubAmt = mcLerp(actor.sleepBubAmt, tSleepBub, eLerp);
  actor.tearAmt = mcLerp(actor.tearAmt, tTear, eLerp);
  actor.mouthOpen = mcLerp(actor.mouthOpen, tMouth, Math.min(1, dt * 18));

  // 7. 櫻桃拖曳飛淚粒子更新（與滑鼠速度反向飛出！）
  if (st === 'drag' && arch === 'clingy_crybaby') {
    actor.tearCooldown -= dt;
    if (actor.tearCooldown <= 0 && actor.tears.length < 14) {
      actor.tearCooldown = 0.09;
      const side = Math.random() < 0.5 ? -1 : 1;
      const speedX = mcClamp(-vx * 0.18, -95, 95) + side * mcRand(22, 48);
      const speedY = mcClamp(-vy * 0.14, -60, 40) - mcRand(12, 34);
      actor.tears.push({
        ox: side * 0.16,
        oy: 0.33,
        dx: 0,
        dy: 0,
        vx: speedX,
        vy: speedY,
        life: 0,
        maxLife: mcRand(0.45, 0.72),
        sz: mcRand(2.4, 3.8)
      });
    }
  }
  for (let i = actor.tears.length - 1; i >= 0; i--) {
    const p = actor.tears[i];
    p.life += dt;
    p.vy += 170 * dt;
    p.dx += p.vx * dt;
    p.dy += p.vy * dt;
    if (p.life >= p.maxLife) actor.tears.splice(i, 1);
  }
}

// ---------- 計算 6×10 Live2D 變形後頂點（零配置、極速純浮點運算） ----------
function mcEvalMesh(actor, dispW, dispH, ox, oy, ctxInfo) {
  const m = mcGetMember(actor.memberId);
  const arch = m.archetype;
  const st = ctxInfo.state;
  const facing = ctxInfo.facing || 1;
  const playing = ctxInfo.playing;
  const flipX = facing < 0 ? -1 : 1;

  // 整體角色位移、旋轉、擠壓伸展
  let bodyDx = 0;
  let bodyDy = 0;
  let bodyRot = 0;
  let scaleX = 1;
  let scaleY = 1;
  let pivotY = 0.94; // 預設腳底為軸心

  // 轉身輕微擠壓（不崩縮成 0）
  if (actor.turnT > 0) {
    scaleX *= 1 - 0.18 * Math.sin((actor.turnT / 0.14) * Math.PI);
  }
  // 換裝彈出
  if (actor.swapT > 0) {
    const p = 1 - actor.swapT / 0.24;
    scaleX *= 0.92 + 0.08 * p;
    scaleY *= 0.92 + 0.08 * p;
  }
  // 摸頭開心小跳＋點頭
  if (actor.petT > 0) {
    const p = 1 - actor.petT / 0.44;
    const bounce = Math.sin(p * Math.PI);
    bodyDy -= bounce * 10;
    scaleX *= 1 - 0.05 * bounce;
    scaleY *= 1 + 0.05 * bounce;
    bodyRot += Math.sin(p * Math.PI * 2) * 0.05;
  }
  // 搓頭呼嚕微點頭
  if (ctxInfo.rubbing) {
    bodyRot += Math.sin(actor.emoteT * 9) * 0.04;
    bodyDy += Math.abs(Math.sin(actor.emoteT * 9)) * 1.5;
  }
  // 雙擊華麗轉圈跳
  if (actor.spinT > 0) {
    const p = 1 - actor.spinT / 0.50;
    bodyDy -= Math.sin(p * Math.PI) * 26;
    const spinCos = Math.cos(p * Math.PI * 2);
    scaleX *= (spinCos >= 0 ? 1 : -1) * Math.max(0.24, Math.abs(spinCos));
  }

  // 狀態主體動作
  if (st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out') {
    const s = Math.sin(actor.walkPhase);
    bodyDy -= Math.abs(s) * 4.0;
    bodyDx += s * 1.6;
    bodyRot += (0.055 + s * 0.032) * flipX;
  } else if (st === 'climb') {
    const s = Math.sin(actor.climbPhase);
    // 吃力微抖
    const strainJitter = Math.sin(actor.emoteT * 42) * 0.65;
    bodyDx += s * 2.4 + strainJitter;
    bodyRot += s * 0.11;
    pivotY = 0.52;
  } else if (st === 'slip_fail') {
    // 0.28s 手滑驚嚇定格抖動
    bodyDx += Math.sin(actor.emoteT * 65) * 2.5;
    bodyRot -= 0.14;
    scaleY *= 1.05;
    scaleX *= 0.96;
    pivotY = 0.5;
  } else if (st === 'vault') {
    const p = mcClamp(ctxInfo.stateT / 0.36, 0, 1);
    bodyRot += Math.sin(p * Math.PI) * 0.18;
    scaleY *= 1 + Math.sin(p * Math.PI) * 0.06;
    scaleX *= 1 - Math.sin(p * Math.PI) * 0.05;
  } else if (st === 'drag') {
    pivotY = arch === 'clingy_crybaby' ? 0.22 : 0.15;
    bodyRot += actor.pendAngle;
    if (arch === 'clingy_crybaby') {
      // 櫻桃緊緊抱著滑鼠被拖著走，身體微縮微抖
      bodyDx += Math.sin(actor.emoteT * 36) * 1.2;
      scaleY *= 0.96;
      scaleX *= 1.03;
    } else if (arch === 'sleepy') {
      scaleY *= 1.03;
    }
  } else if (st === 'fall') {
    const stretch = mcClamp(Math.abs(ctxInfo.vy || 0) / 1500, 0, 0.12);
    scaleY *= 1 + stretch;
    scaleX *= 1 / Math.sqrt(1 + stretch);
    if (ctxInfo.fromSlip) {
      bodyRot += Math.sin(actor.emoteT * 10) * 0.26;
      pivotY = 0.5;
    }
  } else if (st === 'land') {
    const p = 1 - actor.landT / 0.24;
    const env = Math.exp(-p * 5.2) * Math.cos(p * 11.5);
    scaleX *= 1 + 0.13 * env;
    scaleY *= 1 - 0.14 * env;
  } else if (st === 'hurt_sit') {
    // 坐地喊痛：屁股著地微蹲＋左右委屈搖晃
    const rock = Math.sin(actor.emoteT * 6.5);
    bodyDy += dispH * 0.065;
    scaleY *= 0.92;
    scaleX *= 1.06;
    bodyRot += rock * 0.055;
  } else if (st === 'sit') {
    bodyDy += dispH * 0.03;
    if (playing) {
      const bp = mcRt.beatPhase + actor.slotOffset;
      bodyRot += Math.sin(bp * 0.5) * 0.065;
      bodyDy -= Math.max(0, Math.sin(bp)) * 3.5;
    }
  } else if (st === 'sing') {
    const bp = mcRt.beatPhase + actor.slotOffset;
    const s = Math.sin(bp);
    const jumpAmp = mcRt.highNote ? 10.5 : 5.0;
    bodyDy -= Math.max(0, s) * jumpAmp;
    bodyRot += Math.sin(bp * 0.5) * (mcRt.highNote ? 0.075 : 0.048);
    if (s < -0.35) {
      const sq = (-s - 0.35) * 0.07;
      scaleY *= 1 - sq;
      scaleX *= 1 + sq * 0.7;
    }
  } else if (st === 'wave' || st === 'greet') {
    bodyRot += Math.sin(actor.wavePhase * 0.5) * 0.045;
  }
  // 注意：st === 'idle' 時完全不加任何假晃（bodyDx=0, bodyDy=0, bodyRot=0）！

  const cosB = Math.cos(bodyRot);
  const sinB = Math.sin(bodyRot);
  const headRot = actor.gazeX * 0.095 + (st === 'hurt_sit' ? Math.sin(actor.emoteT * 8) * 0.04 : 0);
  const cosH = Math.cos(headRot);
  const sinH = Math.sin(headRot);

  const walkSin = Math.sin(actor.walkPhase);
  const walkCos = Math.cos(actor.walkPhase);
  const climbSin = Math.sin(actor.climbPhase);
  const kickL = Math.sin(actor.kickPhase);
  const kickR = Math.sin(actor.kickPhase + 2.4);
  const flailAmp = m.phys.flailAmp;
  const flailS = Math.sin(actor.flailPhase);
  const strumS = (st === 'sing' && mcRt.guitarOn) ? Math.sin((mcRt.beatPhase + actor.slotOffset) * 2) : 0;

  // 眼睛閉合與表情變形總量
  const effBlink = mcClamp(Math.max(actor.blink, actor.happyAmt * 0.72, actor.winceAmt * 0.78), 0, 1);
  const eyeWiden = actor.startleAmt * 0.018;

  const pxBase = ox;
  const pyPivot = oy - dispH * (1 - pivotY);
  const neckX = 0;
  const neckY = (0.46 - pivotY) * dispH;

  let idx = 0;
  for (let r = 0; r < MASCOT_MESH_VC; r++) {
    const v0 = MASCOT_MESH_V[r];
    const headW = mcSmoothstep(0.50, 0.40, v0);
    const legW = mcSmoothstep(0.68, 0.96, v0);
    const skirtV = mcBell(v0, 0.58, 0.89);
    const hairV = mcBell(v0, 0.12, 0.65);
    const armV = mcBell(v0, 0.44, 0.72);

    for (let c = 0; c < MASCOT_MESH_UC; c++) {
      const u0 = MASCOT_MESH_U[c];
      let u = u0;
      let v = v0;

      // 1. 眼部網格變形（自然眨眼 / 笑眼 ^ ^ / 痛哭 > < / 驚嚇睜大）
      if (v0 >= 0.27 && v0 <= 0.37 && u0 >= 0.16 && u0 <= 0.84) {
        const eyeU = Math.pow(mcBell(u0, 0.14, 0.86), 0.7);
        const eyeCenterDist = Math.min(Math.abs(u0 - 0.32), Math.abs(u0 - 0.68));
        const eyeArch = mcClamp(1 - eyeCenterDist / 0.18, 0, 1);

        if (effBlink > 0.005) {
          if (r === 3) v += effBlink * 0.042 * eyeU;      // 上眼皮向下闔上
          else if (r === 4) v += effBlink * 0.006 * eyeU; // 眼中線微調
          else if (r === 5) v -= effBlink * 0.026 * eyeU; // 下眼皮微提
        }
        // 笑眼 (^ ^)：眼中拱起，眼角微降
        if (actor.happyAmt > 0.05) {
          v -= actor.happyAmt * 0.012 * eyeArch;
        }
        // 痛／吃力／哭 (> <)：內眼角向中心微縮
        if (actor.winceAmt > 0.05) {
          const pull = (0.5 - u0) * 0.05 * actor.winceAmt * eyeU;
          u += pull;
        }
        // 驚嚇微睜大
        if (eyeWiden > 0.001) {
          if (r === 3) v -= eyeWiden * eyeU;
          else if (r === 5) v += eyeWiden * 0.8 * eyeU;
        }
      }

      // 2. 唱歌嘴部微動（v=0.41）
      if (r === 6 && actor.mouthOpen > 0.02 && u0 >= 0.30 && u0 <= 0.70) {
        const mU = mcBell(u0, 0.28, 0.72);
        v += actor.mouthOpen * 0.015 * mU;
      }

      // 轉成角色局部像素座標（以腳底中心為基準）
      let lx = (u - 0.5) * dispW;
      let ly = (v - pivotY) * dispH;

      // 3. 頭部 2.5D 視線追蹤與傾斜
      if (headW > 0.001) {
        const rx = lx - neckX;
        const ry = ly - neckY;
        const rotX = rx * cosH - ry * sinH;
        const rotY = rx * sinH + ry * cosH;
        lx = mcLerp(lx, neckX + rotX, headW);
        ly = mcLerp(ly, neckY + rotY, headW);
        // 臉部內圈 2.5D 視差
        const faceMask = mcBell(u0, 0.16, 0.84) * mcBell(v0, 0.14, 0.47);
        lx += actor.gazeX * (2.6 * headW + 2.0 * faceMask);
        ly += actor.gazeY * (1.8 * headW + 1.3 * faceMask);
      }

      // 4. 次級物理：外層頭髮翼＆裙擺彈簧
      const outerU = mcSmoothstep(0.18, 0.44, Math.abs(u0 - 0.5));
      if (hairV > 0.01 && outerU > 0.01) {
        const hw = hairV * outerU;
        lx += actor.hairX * hw * 13.5;
        ly += actor.hairY * hw * 6.5 - Math.abs(actor.hairX) * hw * 2.2;
      }
      if (skirtV > 0.01) {
        const sw = skirtV * (0.45 + 0.55 * outerU);
        lx += actor.skirtX * sw * 11.5 + (u0 - 0.5) * Math.abs(actor.skirtX) * skirtV * 6.0;
        ly += actor.skirtY * sw * 5.0;
      }

      // 5. 走路連續跨步變形
      if (st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out') {
        if (legW > 0.01) {
          if (u0 < 0.49) {
            ly -= Math.max(0, walkSin) * 9.5 * legW;
            lx += walkCos * 7.5 * legW;
          } else if (u0 > 0.51) {
            ly -= Math.max(0, -walkSin) * 9.5 * legW;
            lx -= walkCos * 7.5 * legW;
          } else {
            ly -= Math.abs(walkSin) * 2.5 * legW;
          }
        }
        // 手臂反相擺動
        if (armV > 0.01 && outerU > 0.15) {
          const dir = u0 < 0.5 ? -1 : 1;
          lx += walkCos * dir * 3.8 * armV * outerU;
          ly -= walkSin * dir * 2.6 * armV * outerU;
        }
      }

      // 6. 手腳交替爬牆變形
      if (st === 'climb') {
        const sideW = mcSmoothstep(0.06, 0.34, Math.abs(u0 - 0.5)) * mcSmoothstep(0.38, 0.52, v0);
        if (sideW > 0.01) {
          if (u0 < 0.5) {
            ly += climbSin * 8.5 * sideW;
            lx -= Math.abs(climbSin) * 2.0 * sideW;
          } else {
            ly -= climbSin * 8.5 * sideW;
            lx += Math.abs(climbSin) * 2.0 * sideW;
          }
        }
      }

      // 7. 坐姿＆雙腳輕輕搖晃
      if (st === 'sit' && legW > 0.01) {
        ly -= 3.8 * legW;
        if (u0 < 0.49) {
          lx += kickL * 4.4 * legW;
          ly -= Math.max(0, kickL) * 3.8 * legW;
        } else if (u0 > 0.51) {
          lx += kickR * 4.4 * legW;
          ly -= Math.max(0, kickR) * 3.8 * legW;
        }
      }

      // 8. 坐地喊痛（雙腿微開微縮）
      if (st === 'hurt_sit' && legW > 0.01) {
        ly -= 5.2 * legW;
        lx += (u0 - 0.5) * 9.0 * legW;
      }

      // 9. 被拎起／抱滑鼠大哭（人設專屬姿勢！）
      if (st === 'drag') {
        if (arch === 'clingy_crybaby') {
          // 櫻桃：雙手往頂部滑鼠點抱緊，雙腳委屈亂蹬
          if (armV > 0.01 && outerU > 0.15) {
            ly -= 10.5 * armV * outerU;
            lx += (0.5 - u0) * 14 * armV * outerU;
          }
          if (legW > 0.01) {
            const kick = u0 < 0.5 ? flailS : -flailS;
            lx += kick * 6.5 * legW;
            ly -= Math.max(0, kick) * 4.8 * legW;
          }
        } else if (arch === 'ojousama') {
          // 璃光：雙手往裙擺壓住，小腳害羞收攏
          if (armV > 0.01 && outerU > 0.15) {
            ly += 5.5 * armV * outerU;
            lx += (0.5 - u0) * 9 * armV * outerU;
          }
          if (legW > 0.01) {
            lx += (0.5 - u0) * 4 * legW + flailS * 2.2 * legW;
          }
        } else if (legW > 0.01) {
          const kick = u0 < 0.5 ? flailS : -flailS;
          lx += kick * 7.2 * flailAmp * legW;
          ly -= Math.max(0, kick) * 5.4 * flailAmp * legW;
        }
      }

      // 10. 墜落腿部揮動
      if (st === 'fall' && legW > 0.01) {
        const fl = Math.sin(actor.emoteT * 18);
        const side = u0 < 0.5 ? 1 : -1;
        lx += fl * side * 6.2 * legW;
        ly -= Math.max(0, fl * side) * 4.5 * legW;
      }

      // 11. 揮手打招呼
      if ((st === 'wave' || st === 'greet') && armV > 0.01 && u0 < 0.36) {
        const wMask = armV * mcSmoothstep(0.36, 0.14, u0);
        ly -= (6.5 + Math.sin(actor.wavePhase) * 5.2) * wMask;
        lx -= (2.5 + Math.cos(actor.wavePhase) * 2.5) * wMask;
      }

      // 12. 吉他模式刷弦手部節奏微動
      if (strumS !== 0 && v0 >= 0.48 && v0 <= 0.72 && u0 >= 0.18 && u0 <= 0.58) {
        const sm = mcBell(v0, 0.46, 0.74) * mcBell(u0, 0.16, 0.60);
        ly += strumS * 4.2 * sm;
        lx += strumS * 1.4 * sm;
      }

      // 套用整體擠壓／旋轉／翻轉／位移
      const sx = lx * scaleX * flipX;
      const sy = ly * scaleY;
      const fx = sx * cosB - sy * sinB;
      const fy = sx * sinB + sy * cosB;

      actor.vx[idx] = pxBase + fx + bodyDx * flipX;
      actor.vy[idx] = pyPivot + fy + bodyDy;
      idx++;
    }
  }

  // 回傳頭部即時世界座標（給動漫表情繪製對齊用）
  const headCenterIdx = 4 * MASCOT_MESH_UC + 3; // row=4 (v=0.32), col=3 (u=0.50)
  const topCrownIdx = 0 * MASCOT_MESH_UC + 3;   // row=0 (v=0.00), col=3 (u=0.50)
  return {
    eyeCx: actor.vx[headCenterIdx],
    eyeCy: actor.vy[headCenterIdx],
    crownX: actor.vx[topCrownIdx],
    crownY: actor.vy[topCrownIdx],
    rot: bodyRot + headRot * flipX,
    flipX
  };
}

// ---------- 繪製單一零縫隙仿射紋理三角形（clip 路徑外擴 0.6px 徹底消除細縫） ----------
function mcDrawTexturedTri(ctx, img, u0, v0, u1, v1, u2, v2, x0, y0, x1, y1, x2, y2) {
  const denom = (u0 - u2) * (v1 - v2) - (u1 - u2) * (v0 - v2);
  if (Math.abs(denom) < 1e-4) return;
  // 過小或退化三角形直接跳過
  const area = Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0));
  if (area < 0.25) return;

  const inv = 1 / denom;
  const a = ((x0 - x2) * (v1 - v2) - (x1 - x2) * (v0 - v2)) * inv;
  const b = ((y0 - y2) * (v1 - v2) - (y1 - y2) * (v0 - v2)) * inv;
  const c = ((u0 - u2) * (x1 - x2) - (u1 - u2) * (x0 - x2)) * inv;
  const d = ((u0 - u2) * (y1 - y2) - (u1 - u2) * (y0 - y2)) * inv;
  const e = x2 - a * u2 - c * v2;
  const f = y2 - b * u2 - d * v2;

  // Clip 頂點從重心向外擴張 0.6px，完全消除相鄰三角形反鋸齒細線
  const cx = (x0 + x1 + x2) / 3;
  const cy = (y0 + y1 + y2) / 3;
  const pad = 0.6;
  const l0 = Math.hypot(x0 - cx, y0 - cy) || 1;
  const l1 = Math.hypot(x1 - cx, y1 - cy) || 1;
  const l2 = Math.hypot(x2 - cx, y2 - cy) || 1;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0 + ((x0 - cx) / l0) * pad, y0 + ((y0 - cy) / l0) * pad);
  ctx.lineTo(x1 + ((x1 - cx) / l1) * pad, y1 + ((y1 - cy) / l1) * pad);
  ctx.lineTo(x2 + ((x2 - cx) / l2) * pad, y2 + ((y2 - cy) / l2) * pad);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

// ---------- 繪製日系賽璐璐風動漫表情＆人設專屬特效（精準錨定頭部） ----------
function mcDrawAnimeEmotes(ctx, actor, dispW, dispH, headInfo, ctxInfo) {
  const m = mcGetMember(actor.memberId);
  const arch = m.archetype;
  const st = ctxInfo.state;
  const t = actor.emoteT;
  const s = dispH / 132; // 以 132px 基準等比縮放

  ctx.save();
  ctx.translate(headInfo.eyeCx, headInfo.eyeCy);
  ctx.rotate(headInfo.rot);

  const eyeOffX = dispW * 0.21;
  const cheekOffX = dispW * 0.24;
  const cheekOffY = 7.5 * s;

  // 1. 臉紅紅暈與 /// 斜線
  if (actor.blushAmt > 0.08) {
    ctx.save();
    ctx.globalAlpha = mcClamp(actor.blushAmt * 0.85, 0, 0.9);
    for (let side = -1; side <= 1; side += 2) {
      const bx = side * cheekOffX;
      const grad = ctx.createRadialGradient(bx, cheekOffY, 0, bx, cheekOffY, 10 * s);
      grad.addColorStop(0, 'rgba(255,112,158,0.58)');
      grad.addColorStop(1, 'rgba(255,112,158,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, cheekOffY, 10 * s, 0, Math.PI * 2);
      ctx.fill();

      // 細緻動漫臉紅斜線 ///
      if (actor.blushAmt > 0.45) {
        ctx.strokeStyle = 'rgba(255,98,148,0.78)';
        ctx.lineWidth = Math.max(1, 1.25 * s);
        ctx.lineCap = 'round';
        for (let k = -1; k <= 1; k++) {
          const sx = bx + k * 3.1 * s;
          ctx.beginPath();
          ctx.moveTo(sx + 1.2 * s, cheekOffY - 2.4 * s);
          ctx.lineTo(sx - 1.4 * s, cheekOffY + 2.4 * s);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // 2. 強調眼部表情線（> < 痛哭／吃力；＠ 暈眩漩渦；高強度才浮現，平時保持原畫清澈大眼）
  if (actor.dizzyAmt > 0.25) {
    ctx.save();
    ctx.globalAlpha = mcClamp(actor.dizzyAmt * 0.9, 0, 0.92);
    ctx.strokeStyle = '#fff4c2';
    ctx.lineWidth = Math.max(1.1, 1.5 * s);
    ctx.lineCap = 'round';
    for (let side = -1; side <= 1; side += 2) {
      ctx.save();
      ctx.translate(side * eyeOffX, 0);
      ctx.rotate(t * 7 * side);
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 3.5; a += 0.35) {
        const rad = a * 0.62 * s;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (actor.winceAmt > 0.62 && (st === 'hurt_sit' || (st === 'drag' && arch === 'clingy_crybaby') || st === 'climb')) {
    // 細緻 > < 緊閉眼線強調
    ctx.save();
    ctx.globalAlpha = mcClamp((actor.winceAmt - 0.55) * 2.1, 0, 0.85);
    ctx.strokeStyle = 'rgba(64,34,54,0.88)';
    ctx.lineWidth = Math.max(1.3, 1.7 * s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const ew = 5.2 * s;
    const eh = 3.2 * s;
    // 左眼 >
    ctx.beginPath();
    ctx.moveTo(-eyeOffX - ew * 0.6, -eh);
    ctx.lineTo(-eyeOffX + ew * 0.5, 0);
    ctx.lineTo(-eyeOffX - ew * 0.6, eh);
    ctx.stroke();
    // 右眼 <
    ctx.beginPath();
    ctx.moveTo(eyeOffX + ew * 0.6, -eh);
    ctx.lineTo(eyeOffX - ew * 0.5, 0);
    ctx.lineTo(eyeOffX + ew * 0.6, eh);
    ctx.stroke();
    ctx.restore();
  }

  // 3. 晶瑩眼角淚珠（坐地喊痛 / 櫻桃被拖著哭）
  if (actor.tearAmt > 0.2) {
    ctx.save();
    ctx.globalAlpha = mcClamp(actor.tearAmt * 0.92, 0, 0.95);
    const pulse = 1 + 0.14 * Math.sin(t * 11);
    for (let side = -1; side <= 1; side += 2) {
      const tx = side * (eyeOffX + 5.2 * s);
      const ty = 3.2 * s;
      ctx.fillStyle = 'rgba(130,218,255,0.88)';
      ctx.beginPath();
      ctx.ellipse(tx, ty, 3.0 * s * pulse, 2.2 * s * pulse, side * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(tx - side * 0.6 * s, ty - 0.7 * s, 0.9 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. 滑落動漫大汗滴（爬牆吃力 / 拎起慌張 / 墜落）
  if (actor.sweatAmt > 0.18) {
    ctx.save();
    const slide = (t * 0.85) % 1;
    const sx = (headInfo.flipX > 0 ? 1 : -1) * (dispW * 0.36);
    const sy = (-15 + slide * 13) * s;
    const alpha = actor.sweatAmt * (slide < 0.15 ? slide / 0.15 : (slide > 0.8 ? (1 - slide) / 0.2 : 1));
    ctx.globalAlpha = mcClamp(alpha * 0.92, 0, 0.95);
    ctx.fillStyle = 'rgba(138,216,255,0.92)';
    ctx.strokeStyle = 'rgba(42,84,132,0.75)';
    ctx.lineWidth = Math.max(0.9, 1.1 * s);
    ctx.beginPath();
    ctx.moveTo(sx, sy - 6.2 * s);
    ctx.bezierCurveTo(sx + 4.4 * s, sy + 0.4 * s, sx + 4.0 * s, sy + 5.5 * s, sx, sy + 5.5 * s);
    ctx.bezierCurveTo(sx - 4.0 * s, sy + 5.5 * s, sx - 4.4 * s, sy + 0.4 * s, sx, sy - 6.2 * s);
    ctx.fill();
    ctx.stroke();
    // 高光白點
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(sx - 1.1 * s, sy + 1.4 * s, 1.0 * s, 1.8 * s, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. 緋月招牌：日系動漫傲嬌怒筋（額角脈動）
  if (actor.angerAmt > 0.2) {
    ctx.save();
    const pulse = 1 + 0.12 * Math.sin(t * 14);
    ctx.translate(dispW * 0.26, -16 * s);
    ctx.scale(pulse * s, pulse * s);
    ctx.globalAlpha = mcClamp(actor.angerAmt * 0.94, 0, 0.96);
    ctx.strokeStyle = '#ff576d';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    const d = 2.4;
    const L = 6.2;
    for (let q = 0; q < 4; q++) {
      ctx.save();
      ctx.rotate(q * Math.PI * 0.5);
      ctx.beginPath();
      ctx.moveTo(d, L);
      ctx.quadraticCurveTo(d, d, L, d);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 6. 驚嚇「！」（手滑 / 墜落 / 璃光裙擺驚慌）
  if (actor.startleAmt > 0.35 && st !== 'hurt_sit') {
    ctx.save();
    const pop = 0.9 + 0.12 * Math.sin(t * 18);
    ctx.translate(-dispW * 0.38, -22 * s);
    ctx.scale(pop * s, pop * s);
    ctx.globalAlpha = mcClamp(actor.startleAmt * 0.94, 0, 0.96);
    ctx.fillStyle = '#ffe17d';
    ctx.strokeStyle = 'rgba(60,36,16,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(-2.0, -10, 4.0, 9.5, 2);
    else ctx.rect(-2.0, -10, 4.0, 9.5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 3.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 7. 睡眠透明鼻涕泡（打盹 / 夜羽搭便車）
  if (actor.sleepBubAmt > 0.2) {
    ctx.save();
    const breath = 0.72 + 0.28 * Math.sin(t * 2.4);
    const r = 6.5 * s * breath;
    const bx = dispW * 0.14;
    const by = 10 * s;
    ctx.globalAlpha = mcClamp(actor.sleepBubAmt * 0.78, 0, 0.82);
    const grad = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.3, r * 0.1, bx, by, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.65, 'rgba(186,224,255,0.34)');
    grad.addColorStop(1, 'rgba(145,198,255,0.68)');
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(215,238,255,0.82)';
    ctx.lineWidth = Math.max(0.8, 1.0 * s);
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 8. 頭頂旋轉痛痛星星（坐地喊痛 / 暈眩）
  if (st === 'hurt_sit' || actor.dizzyAmt > 0.3) {
    ctx.save();
    const orbitY = -36 * s;
    const orbitRx = 22 * s;
    const orbitRy = 6.5 * s;
    ctx.globalAlpha = st === 'hurt_sit' ? 0.92 : mcClamp(actor.dizzyAmt, 0, 0.92);
    for (let k = 0; k < 3; k++) {
      const ang = t * 4.4 + (k * Math.PI * 2) / 3;
      const sx = Math.cos(ang) * orbitRx;
      const sy = orbitY + Math.sin(ang) * orbitRy;
      const sz = (3.8 + 1.2 * Math.sin(ang)) * s;
      mcDrawStar4(ctx, sx, sy, sz, k === 1 ? '#ffd0e6' : '#ffe680');
    }
    ctx.restore();
  }

  // 9. 璃光專屬金色星芒（摸頭／坐著時微閃）
  if (arch === 'ojousama' && (actor.happyAmt > 0.4 || st === 'sit') && !ctxInfo.sleepy) {
    const twinkle = 0.45 + 0.55 * Math.sin(t * 5.2);
    ctx.save();
    ctx.globalAlpha = twinkle * 0.85;
    mcDrawStar4(ctx, -dispW * 0.40, -18 * s, 4.2 * s, '#ffe599');
    mcDrawStar4(ctx, dispW * 0.38, -26 * s, 3.2 * s, '#fff3c4');
    ctx.restore();
  }

  ctx.restore();

  // 10. 櫻桃抱滑鼠飛出的晶瑩淚滴（畫在世界畫布座標，隨拖曳慣性往後飛！）
  if (actor.tears.length > 0) {
    ctx.save();
    for (let i = 0; i < actor.tears.length; i++) {
      const p = actor.tears[i];
      const alpha = 1 - p.life / p.maxLife;
      const px = headInfo.eyeCx + p.ox * dispW + p.dx;
      const py = headInfo.eyeCy + p.dy;
      const ang = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = 'rgba(136,220,255,0.92)';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.sz * 1.45 * s, p.sz * 0.78 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.arc(p.sz * 0.35 * s, -p.sz * 0.2 * s, p.sz * 0.32 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

function mcDrawStar4(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

// ---------- 將單一骨骼單元渲染到 HiDPI Canvas ----------
function mcRenderUnitCanvas(unitObj, ctxInfo, forceDraw) {
  const actor = unitObj.actor;
  const rec = actor.imgRec;
  if (!rec || !rec.ready || !rec.img.naturalWidth) return;

  const img = rec.img;
  const imgW = img.naturalWidth;
  const imgH = img.naturalHeight;
  const dispH = unitObj.dispH;
  const dispW = Math.round(dispH * (imgW / imgH));

  // 視需要調整畫布與實體寬度（含四邊防裁切外擴 padding）
  const padX = Math.round(dispH * 0.42);
  const padTop = Math.round(dispH * 0.30);
  const padBot = Math.round(dispH * 0.16);
  const cw = dispW + padX * 2;
  const ch = dispH + padTop + padBot;
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  if (unitObj.cw !== cw || unitObj.ch !== ch || unitObj.dpr !== dpr) {
    unitObj.cw = cw;
    unitObj.ch = ch;
    unitObj.dpr = dpr;
    unitObj.padBot = padBot;
    unitObj.dispW = dispW;
    unitObj.canvas.width = Math.round(cw * dpr);
    unitObj.canvas.height = Math.round(ch * dpr);
    unitObj.canvas.style.width = cw + 'px';
    unitObj.canvas.style.height = ch + 'px';
    unitObj.canvas.style.bottom = (-padBot) + 'px';
    if (!mcCfg.squadMode && unitObj.unit) {
      unitObj.unit.style.width = dispW + 'px';
      unitObj.unit.style.height = dispH + 'px';
    }
    forceDraw = true;
  }

  // 待機零浪費髒檢查（若完全靜止、沒眨眼、沒視線偏移、沒彈簧殘留，跳過重繪 → 0% 待機 CPU）
  const isMovingState = ctxInfo.state !== 'idle' || ctxInfo.playing || ctxInfo.sleepy || ctxInfo.rubbing || ctxInfo.dizzy;
  const hasActiveAnim = actor.blink > 0.002 || actor.petT > 0 || actor.spinT > 0 || actor.landT > 0 ||
    actor.swapT > 0 || actor.turnT > 0 || actor.tears.length > 0 ||
    Math.abs(actor.gazeX) > 0.002 || Math.abs(actor.gazeY) > 0.002 ||
    Math.abs(actor.hairX) > 0.002 || Math.abs(actor.hairY) > 0.002 ||
    Math.abs(actor.skirtX) > 0.002 || Math.abs(actor.skirtY) > 0.002 ||
    Math.abs(actor.pendAngle) > 0.002 ||
    actor.blushAmt > 0.01 || actor.happyAmt > 0.01 || actor.winceAmt > 0.01 ||
    actor.sweatAmt > 0.01 || actor.angerAmt > 0.01 || actor.sleepBubAmt > 0.01 || actor.tearAmt > 0.01;

  const sig = isMovingState || hasActiveAnim ? '' : ('S:' + ctxInfo.facing + ':' + actor.src);
  if (!forceDraw && !actor.dirty && sig && sig === actor.lastSig) {
    return;
  }
  actor.dirty = false;
  actor.lastSig = sig;

  const ctx = unitObj.ctx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const ox = cw * 0.5;
  const oy = ch - padBot;
  const headInfo = mcEvalMesh(actor, dispW, dispH, ox, oy, ctxInfo);

  // 逐格繪製 6×10 = 120 個紋理三角形
  const vx = actor.vx;
  const vy = actor.vy;
  for (let r = 0; r < MASCOT_MESH_VC - 1; r++) {
    const sv0 = MASCOT_MESH_V[r] * imgH;
    const sv1 = MASCOT_MESH_V[r + 1] * imgH;
    const row0 = r * MASCOT_MESH_UC;
    const row1 = (r + 1) * MASCOT_MESH_UC;
    for (let c = 0; c < MASCOT_MESH_UC - 1; c++) {
      const su0 = MASCOT_MESH_U[c] * imgW;
      const su1 = MASCOT_MESH_U[c + 1] * imgW;
      const i00 = row0 + c;
      const i10 = row0 + c + 1;
      const i01 = row1 + c;
      const i11 = row1 + c + 1;

      mcDrawTexturedTri(ctx, img, su0, sv0, su1, sv0, su0, sv1,
        vx[i00], vy[i00], vx[i10], vy[i10], vx[i01], vy[i01]);
      mcDrawTexturedTri(ctx, img, su1, sv0, su1, sv1, su0, sv1,
        vx[i10], vy[i10], vx[i11], vy[i11], vx[i01], vy[i01]);
    }
  }

  // 疊加日系動漫賽璐璐表情＆人設特效
  mcDrawAnimeEmotes(ctx, actor, dispW, dispH, headInfo, ctxInfo);
}

// ---------- 建立 DOM 骨架（全掛 document.body，對 #app 0px 零位移） ----------
function mcBuildDom() {
  if (mcDom.root) return;

  // 1. 主看板娘容器
  const root = mcEl('div');
  root.id = 'mcRoot';
  root.setAttribute('aria-label', 'VocalRoom 歌姬桌寵');

  const fx = mcEl('div', 'mcFxLayer');
  const bubble = mcEl('div', 'mcBubble');
  bubble.setAttribute('role', 'status');
  bubble.setAttribute('aria-live', 'polite');

  const rx = mcEl('div', 'mcRx');
  rx.setAttribute('aria-hidden', 'true');

  const bar = mcEl('div', 'mcBar');
  const gearBtn = mcEl('button', 'mcToolBtn');
  gearBtn.type = 'button';
  gearBtn.title = '換人／換髮型／動作設定';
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

  stage.addEventListener('contextmenu', ev => {
    ev.preventDefault();
    mcOpenPop();
  });

  mcBindPointerInteractions(stage);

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

  // 3. 隨機夥伴步行串門子容器（零瞬移，同款 2D 網格畫布）
  const cameo = mcEl('div');
  cameo.id = 'mcCameo';
  cameo.hidden = true;
  const cameoBody = mcEl('div', 'mcCameoBody');
  const cameoCanvas = document.createElement('canvas');
  cameoCanvas.className = 'mcCanvas';
  const cameoBub = mcEl('div', 'mcCameoBub');
  const cameoFx = mcEl('div', 'mcFxLayer');
  cameoBody.appendChild(cameoFx);
  cameoBody.appendChild(cameoBub);
  cameoBody.appendChild(cameoCanvas);
  cameo.appendChild(cameoBody);
  cameoBody.addEventListener('click', ev => {
    ev.stopPropagation();
    mcOnCameoClick();
  });
  document.body.appendChild(cameo);

  mcCameoSt.unitObj = {
    unit: cameoBody,
    canvas: cameoCanvas,
    ctx: cameoCanvas.getContext('2d'),
    memberId: 'yoha',
    actor: mcCreateActor('yoha', 0),
    dispH: window.innerWidth <= 700 ? 82 : 106,
    dispW: 72,
    cw: 0,
    ch: 0,
    dpr: 0,
    padBot: 0
  };

  // 4. 控制彈窗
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
  mcDom.cameoBub = cameoBub;
  mcDom.cameoFx = cameoFx;
  mcDom.pop = pop;

  // 全域游標追蹤（視線跟隨）
  document.addEventListener('pointermove', ev => {
    mcRt.pointerX = ev.clientX;
    mcRt.pointerY = ev.clientY;
    mcRt.pointerAt = Date.now();
  }, { passive: true });

  // 點彈窗外部自動收起
  document.addEventListener('pointerdown', ev => {
    if (!mcRt.popOpen) return;
    if (mcDom.pop.contains(ev.target) || mcDom.root.contains(ev.target)) return;
    mcClosePop();
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && mcRt.popOpen) mcClosePop();
  });
  window.addEventListener('resize', mcOnResize);
}

// ---------- 建立與更新舞台單元（單人看板娘 或 5 人同台） ----------
function mcSquadSlotHeight(slotIdx) {
  const narrow = window.innerWidth <= 700;
  if (slotIdx === 2) return narrow ? 78 : 110;
  if (slotIdx === 1 || slotIdx === 3) return narrow ? 68 : 94;
  return narrow ? 60 : 84;
}

function mcBuildUnit(memberId, slotIdx) {
  const m = mcGetMember(memberId);
  const unit = mcEl('div', 'mcUnit');
  unit.dataset.member = memberId;
  if (slotIdx != null) unit.dataset.slot = String(slotIdx);
  unit.style.setProperty('--mc-accent', m.accent);
  unit.style.setProperty('--mc-glow', m.glow);

  const aura = mcEl('span', 'mcAura');
  const blush = mcEl('span', 'mcBlush');
  const canvas = document.createElement('canvas');
  canvas.className = 'mcCanvas';
  canvas.setAttribute('aria-hidden', 'true');
  const fb = mcEl('div', 'mcFallback', m.name);

  unit.appendChild(aura);
  unit.appendChild(blush);
  unit.appendChild(canvas);
  unit.appendChild(fb);

  const dispH = (slotIdx != null) ? mcSquadSlotHeight(slotIdx) : mcMainDispH();
  const actor = mcCreateActor(memberId, slotIdx != null ? slotIdx * 0.65 : 0);
  return {
    unit,
    canvas,
    ctx: canvas.getContext('2d'),
    memberId,
    slotIdx,
    actor,
    dispH,
    dispW: Math.round(dispH * 0.7),
    cw: 0,
    ch: 0,
    dpr: 0,
    padBot: 0
  };
}

function mcSquadOrder() {
  const center = mcActiveMemberId();
  const others = MASCOT_ORDER.filter(id => id !== center);
  return [others[0], others[1], center, others[2], others[3]];
}

function mcAssignUnitSrc(unitObj, src, animateSwap) {
  const actor = unitObj.actor;
  if (actor.src === src && actor.imgRec) return;
  const hadPrev = !!actor.src;
  actor.src = src;
  actor.dirty = true;
  if (animateSwap && hadPrev) actor.swapT = 0.24;
  actor.imgRec = mcGetImage(src, rec => {
    if (actor.src !== src) return;
    if (rec.failed) {
      const m = mcGetMember(unitObj.memberId);
      const defSrc = mcLookObj(m, m.defaultLook).src;
      if (src !== defSrc) {
        mcAssignUnitSrc(unitObj, defSrc, false);
      } else if (unitObj.unit) {
        unitObj.unit.classList.add('mc-img-err');
      }
    } else {
      if (unitObj.unit) unitObj.unit.classList.remove('mc-img-err');
      actor.dirty = true;
    }
  });
}

function mcRenderStage(animateSwap) {
  if (!mcDom.root) return;
  const activeId = mcActiveMemberId();
  const activeMem = mcGetMember(activeId);

  mcDom.root.style.setProperty('--mc-accent', activeMem.accent);
  mcDom.root.style.setProperty('--mc-glow', activeMem.glow);
  mcDom.root.classList.toggle('mc-squad', mcCfg.squadMode);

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
  } else {
    for (let i = 0; i < mcDom.units.length; i++) {
      const u = mcDom.units[i];
      u.dispH = mcCfg.squadMode ? mcSquadSlotHeight(i) : mcMainDispH();
    }
  }

  const vid = (typeof ktv !== 'undefined' && ktv && ktv.videoId) ? ktv.videoId : '';
  for (let i = 0; i < mcDom.units.length; i++) {
    const u = mcDom.units[i];
    const m = mcGetMember(u.memberId);
    let lookKey = mcResolveLookKey(u.memberId, mcRt.guitarOn, mcRt.highNote, mcRt.effBpm, mcRt.playing, vid);
    // 爬上黑膠 CD 坐著時，若未手動鎖定造型，優先用吉他／坐姿造型更有韻味
    if (!mcCfg.squadMode && mcMain.perchTarget && mcMain.perchTarget.kind === 'cd' &&
        (!mcCfg.looks[u.memberId] || mcCfg.looks[u.memberId] === 'auto')) {
      lookKey = m.guitarLook;
    }
    const look = mcLookObj(m, lookKey);
    const prevLook = mcRt.activeLookByMember[u.memberId];
    mcAssignUnitSrc(u, look.src, animateSwap && prevLook && prevLook !== lookKey);
    mcRt.activeLookByMember[u.memberId] = lookKey;
  }

  // 若切到 5 人同台而原本在高處，讓大家降落回地板
  if (mcCfg.squadMode && (mcMain.perchTarget || mcMain.climbTarget || mcMain.state === 'climb')) {
    mcMain.perchTarget = null;
    mcMain.climbTarget = null;
    if (mcMain.y < mcFloorY() - 6) {
      mcEnterState('fall');
    } else {
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
    }
  }
}

// ---------- 目標偵測（VocalRoom Logo 與黑膠 CD / 專輯封面） ----------
function mcIsVisibleRect(node, minW, minH) {
  if (!node) return null;
  const st = getComputedStyle(node);
  if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.1) return null;
  const r = node.getBoundingClientRect();
  if (r.width < (minW || 24) || r.height < (minH || 14)) return null;
  if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return null;
  return r;
}

function mcIsHomeState() {
  return typeof ui !== 'undefined' && ui && ui.state === 'empty' && !ui.other;
}

function mcResolveTargetRect(tInfo) {
  if (!tInfo) return null;
  const node = tInfo.id ? document.getElementById(tInfo.id)
    : (tInfo.selector ? document.querySelector(tInfo.selector) : null);
  const minW = tInfo.kind === 'cd' ? 52 : 48;
  const minH = tInfo.kind === 'cd' ? 52 : 16;
  return mcIsVisibleRect(node, minW, minH);
}

function mcFindClimbTarget(preferKind, excludeId) {
  const checkCd = () => {
    const cdIds = ['lmDisc', 'ytCdDisc'];
    for (let i = 0; i < cdIds.length; i++) {
      if (excludeId && cdIds[i] === excludeId) continue;
      const elNode = document.getElementById(cdIds[i]);
      const r = mcIsVisibleRect(elNode, 52, 52);
      if (r) return { kind: 'cd', id: cdIds[i], selector: '', rect: r };
    }
    const cov = document.querySelector('.lm-cov');
    const rc = mcIsVisibleRect(cov, 52, 52);
    if (rc && excludeId !== '.lm-cov') return { kind: 'cd', id: '', selector: '.lm-cov', rect: rc };
    return null;
  };
  const checkLogo = () => {
    const logoIds = ['navBrandBtn', 'brand'];
    for (let i = 0; i < logoIds.length; i++) {
      if (excludeId && logoIds[i] === excludeId) continue;
      const elNode = document.getElementById(logoIds[i]);
      const r = mcIsVisibleRect(elNode, 48, 16);
      if (r) return { kind: 'logo', id: logoIds[i], selector: '', rect: r };
    }
    return null;
  };

  if (preferKind === 'cd') return checkCd();
  if (preferKind === 'logo') return checkLogo();
  if (mcIsHomeState()) return checkLogo() || checkCd();
  return checkCd() || checkLogo();
}

function mcComputeTargetAnchors(tInfo, r, curX) {
  const halfW = mcMainHalfW();
  const dispH = mcMainDispH();
  const vw = window.innerWidth;

  // 選擇較方便且不切出螢幕的爬牆側邊
  const leftEdgeX = r.left - halfW * 0.35;
  const rightEdgeX = r.right + halfW * 0.35;
  const leftOk = leftEdgeX >= halfW + 6;
  const rightOk = rightEdgeX <= vw - halfW - 6;

  let climbX;
  if (leftOk && rightOk) {
    climbX = Math.abs(curX - leftEdgeX) <= Math.abs(curX - rightEdgeX) ? leftEdgeX : rightEdgeX;
  } else if (rightOk) {
    climbX = rightEdgeX;
  } else {
    climbX = mcClamp(leftEdgeX, halfW + 6, vw - halfW - 6);
  }

  let sitX = mcClamp(r.left + r.width * 0.5, halfW + 8, vw - halfW - 8);
  let sitY;

  if (tInfo.kind === 'cd') {
    sitY = Math.max(dispH * 0.72, r.top + 14);
  } else {
    // Logo 若上方空間足夠就坐正上方；若緊貼螢幕最頂端則緊靠 Logo 右尾坐著，保證完整露臉
    if (r.top >= dispH * 0.64) {
      sitY = r.top + 10;
    } else {
      sitY = Math.max(dispH * 0.88, r.bottom + 8);
      sitX = mcClamp(r.right + halfW * 0.35, halfW + 8, vw - halfW - 8);
    }
  }
  return { climbX, sitX, sitY };
}

// ---------- 主角色狀態切換與零瞬移導航 ----------
function mcScheduleNextRoam() {
  const m = mcGetMember(mcActiveMemberId());
  const minS = m.phys.roamMinS;
  const maxS = m.phys.roamMaxS;
  mcMain.nextRoamAt = Date.now() + Math.round(mcRand(minS, maxS) * 1000);
}

function mcEnterState(nextState) {
  mcMain.state = nextState;
  mcMain.stateT = 0;
  if (mcDom.root) {
    mcDom.root.classList.toggle('mc-air', nextState === 'fall' || nextState === 'drag' || nextState === 'vault' || nextState === 'slip_fail');
    mcDom.root.classList.toggle('mc-climb', nextState === 'climb');
    mcDom.root.classList.toggle('mc-perched', !!mcMain.perchTarget);
  }
}

function mcStartWalkTo(targetX, silent) {
  if (mcCfg.squadMode) return;
  const halfW = mcMainHalfW();
  const clamped = mcClamp(targetX, halfW + 10, window.innerWidth - halfW - 10);
  if (mcMain.perchTarget) {
    mcHopOffPerch(true);
    return;
  }
  mcMain.climbTarget = null;
  mcMain.walkTargetX = clamped;
  mcMain.facing = clamped >= mcMain.x ? 1 : -1;
  mcEnterState('walk');
  mcRt.lastActiveAt = Date.now();
  if (!silent) {
    const m = mcGetMember(mcActiveMemberId());
    if (mcRt.sleepy) {
      mcRt.sleepy = false;
      mcHideRx();
    }
    mcSay(m.archetype === 'sleepy' ? '慢慢走過去喔…' : '散步去囉♪', 1800);
  }
}

function mcTriggerClimb(manual, preferKind) {
  if (!mcCfg.enabled || mcCfg.minimized) return false;
  if (mcCfg.squadMode) {
    if (manual) mcToast('5 人同台模式無法爬牆，請先切回單人看板娘喔～');
    return false;
  }

  // 若已經棲息在目標上，手動再點一次就嘗試換爬另一個目標，或直接俏皮跳下
  const curId = mcMain.perchTarget ? (mcMain.perchTarget.id || mcMain.perchTarget.selector) : '';
  const target = mcFindClimbTarget(preferKind, manual ? curId : '');
  if (!target) {
    if (mcMain.perchTarget && manual) {
      mcHopOffPerch(false);
      return true;
    }
    if (manual) mcToast('目前畫面找不到 Logo 或專輯封面可爬喔～');
    return false;
  }

  if (mcRt.sleepy) {
    mcRt.sleepy = false;
    mcHideRx();
  }
  mcRt.lastActiveAt = Date.now();

  // 若目前在另一個高處上，先跳回地面再排程走過去爬（絕不瞬移！）
  if (mcMain.perchTarget) {
    mcMain.perchTarget = null;
    mcMain.vx = (target.rect.left > mcMain.x ? 1 : -1) * 90;
    mcMain.vy = -170;
    mcMain.fallStartY = mcMain.y;
    mcMain.fromSlip = false;
    mcEnterState('fall');
    mcRenderStage(false);
  }

  const m = mcGetMember(mcActiveMemberId());
  const anchors = mcComputeTargetAnchors(target, target.rect, mcMain.x);
  const slipChance = m.phys.slipChance * (manual ? 0.72 : 1.0);

  mcMain.climbTarget = {
    kind: target.kind,
    id: target.id,
    selector: target.selector,
    climbX: anchors.climbX,
    sitX: anchors.sitX,
    sitY: anchors.sitY,
    startY: mcFloorY(),
    willSlip: Math.random() < slipChance,
    slipProg: mcRand(0.45, 0.74),
    manual: !!manual,
    stayMs: target.kind === 'cd' ? 36000 : 26000
  };

  // 如果還在空中，等落地後會直接接續 walk_to_target；若在地板上立刻起步走路！
  if (mcMain.state !== 'fall') {
    mcMain.facing = anchors.climbX >= mcMain.x ? 1 : -1;
    mcEnterState('walk_to_target');
    if (manual) {
      mcSay(target.kind === 'cd' ? '走去爬黑膠 CD 囉♪' : '走去爬 Logo 囉♪', 2000);
    }
  }
  return true;
}

function mcHopOffPerch(silent) {
  if (!mcMain.perchTarget) return;
  const m = mcGetMember(mcActiveMemberId());
  mcMain.perchTarget = null;
  mcMain.climbTarget = null;
  mcRt.lastPerchEndAt = Date.now();
  mcMain.vx = (mcMain.x > window.innerWidth * 0.5 ? -1 : 1) * mcRand(65, 115);
  mcMain.vy = -210;
  mcMain.fallStartY = mcMain.y;
  mcMain.fromSlip = false;
  mcEnterState('fall');
  mcRenderStage(false);
  if (!silent) {
    mcSay(mcPick(m.hopDown), 2000);
  }
}

function mcTriggerSlip(fromPoke) {
  const m = mcGetMember(mcActiveMemberId());
  mcMain.climbTarget = null;
  mcMain.perchTarget = null;
  mcMain.fromSlip = true;
  mcMain.fallStartY = mcMain.y;
  mcEnterState('slip_fail');
  mcSay(mcPick(fromPoke ? m.pokeSlip : m.slip), 2400);
  mcShowRx('shock', 2200);
}

function mcComfortFromHurt() {
  if (mcMain.state !== 'hurt_sit') return;
  const m = mcGetMember(mcActiveMemberId());
  const u = mcDom.units[0];
  if (u) {
    u.actor.petT = 0.44;
    u.unit.classList.add('mc-blush');
    setTimeout(() => { if (u.unit) u.unit.classList.remove('mc-blush'); }, 900);
  }
  mcSpawnParticles(mcDom.fx, 'heart', m.archetype === 'tsundere' ? 1 : 4);
  if (m.archetype === 'ojousama' || m.archetype === 'genki') {
    mcSpawnParticles(mcDom.fx, 'star', 2);
  }
  mcSay(mcPick(m.comfort), 2800);
  mcShowRx('happy', 2200);
  mcEnterState(mcRt.playing ? 'sing' : 'idle');
  mcScheduleNextRoam();
}

// ---------- 拖曳、摸頭搓揉、點一下、雙擊互動 ----------
function mcBindPointerInteractions(stageEl) {
  // 1. 游標滑過頭頂搓揉偵測（不需按鍵即可溫柔摸頭！）
  stageEl.addEventListener('pointermove', ev => {
    if (mcRt.drag || ev.buttons !== 0 || mcCfg.squadMode) return;
    if (mcMain.state === 'climb' || mcMain.state === 'fall' || mcMain.state === 'slip_fail' || mcMain.state === 'vault') return;

    const r = stageEl.getBoundingClientRect();
    // 判定是否在頭頂區域（上半 52%）
    if (ev.clientY < r.top - 8 || ev.clientY > r.top + r.height * 0.54) return;

    const now = Date.now();
    const dx = ev.clientX - mcRt.rub.lastX;
    if (Math.abs(dx) < 6) return;
    const dir = dx > 0 ? 1 : -1;
    mcRt.rub.lastX = ev.clientX;

    if (mcRt.rub.lastDir !== 0 && dir !== mcRt.rub.lastDir) {
      mcRt.rub.flips.push(now);
      // 保留 850ms 內來回搓揉次數
      while (mcRt.rub.flips.length && now - mcRt.rub.flips[0] > 850) {
        mcRt.rub.flips.shift();
      }
      if (mcRt.rub.flips.length >= 2) {
        mcRt.rub.activeUntil = now + 520;
        mcRt.lastActiveAt = now;
        if (mcRt.sleepy) {
          mcRt.sleepy = false;
          mcHideRx();
        }
        // 正在坐地喊痛時，輕輕搓頭立刻安慰好！
        if (mcMain.state === 'hurt_sit') {
          mcRt.rub.flips = [];
          mcComfortFromHurt();
          return;
        }
        if (now - mcRt.rub.lastSpeakAt > 2600) {
          mcRt.rub.lastSpeakAt = now;
          const m = mcGetMember(mcActiveMemberId());
          mcSpawnParticles(mcDom.fx, 'heart', m.archetype === 'tsundere' ? 1 : 3);
          mcSay(mcPick(m.rub), 2300);
          mcShowRx('happy', 1800);
        }
      }
    }
    mcRt.rub.lastDir = dir;
  }, { passive: true });

  // 2. 按下／拖曳／拋投／單擊／雙擊
  stageEl.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    mcRt.lastActiveAt = Date.now();
    mcRt.drag = {
      pid: ev.pointerId,
      sx: ev.clientX,
      sy: ev.clientY,
      lastX: ev.clientX,
      lastY: ev.clientY,
      lastT: performance.now(),
      vx: 0,
      vy: 0,
      ax: 0,
      downAt: Date.now(),
      moved: false,
      targetUnit: ev.target.closest('.mcUnit')
    };
    try { stageEl.setPointerCapture(ev.pointerId); } catch (_) {}
  });

  stageEl.addEventListener('pointermove', ev => {
    const d = mcRt.drag;
    if (!d || d.pid !== ev.pointerId) return;
    const nowPerf = performance.now();
    const dt = Math.max(0.008, (nowPerf - d.lastT) / 1000);
    const stepDx = ev.clientX - d.lastX;
    const stepDy = ev.clientY - d.lastY;
    const totalDist = Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy);

    if (!d.moved && totalDist >= 6) {
      d.moved = true;
      mcDom.root.classList.add('mc-dragging');
      if (mcRt.popOpen) mcClosePop();
      if (mcRt.sleepy) {
        mcRt.sleepy = false;
        mcHideRx();
      }
      // 脫離爬牆或棲息，立刻進入拎起單擺狀態
      mcMain.climbTarget = null;
      mcMain.perchTarget = null;
      mcMain.shakeEnergy = 0;
      mcMain.shakeLastDir = 0;
      mcEnterState('drag');
      const m = mcGetMember(mcActiveMemberId());
      mcSay(mcPick(m.drag), 2600);
    }

    if (!d.moved) return;

    const instVx = stepDx / dt;
    const instVy = stepDy / dt;
    const prevVx = d.vx;
    d.vx = mcLerp(d.vx, instVx, 0.38);
    d.vy = mcLerp(d.vy, instVy, 0.38);
    d.ax = mcClamp((d.vx - prevVx) / dt, -5500, 5500);
    d.lastX = ev.clientX;
    d.lastY = ev.clientY;
    d.lastT = nowPerf;

    // 讓角色從衣領／頭頂附近被游標拎著
    const dispH = mcMainDispH();
    const halfW = mcMainHalfW();
    mcMain.x = mcClamp(ev.clientX, halfW + 4, window.innerWidth - halfW - 4);
    mcMain.y = mcClamp(ev.clientY + dispH * 0.80, dispH * 0.65, window.innerHeight - 6);
    mcMain.vx = d.vx;
    mcMain.vy = d.vy;

    // 偵測劇烈搖晃 → 觸發暈眩
    if (Math.abs(stepDx) > 8 && Math.abs(instVx) > 520) {
      const sDir = stepDx > 0 ? 1 : -1;
      if (mcMain.shakeLastDir !== 0 && sDir !== mcMain.shakeLastDir) {
        mcMain.shakeEnergy += 0.34;
        if (mcMain.shakeEnergy >= 1.0 && Date.now() > mcMain.dizzyUntil) {
          mcMain.dizzyUntil = Date.now() + 2600;
          mcMain.shakeEnergy = 0;
          const m = mcGetMember(mcActiveMemberId());
          mcSay(mcPick(m.dizzy), 2400);
          mcShowRx('shock', 2200);
          mcSpawnParticles(mcDom.fx, 'dizzy', 3);
        }
      }
      mcMain.shakeLastDir = sDir;
    }
  });

  function mcEndDrag(ev) {
    const d = mcRt.drag;
    if (!d || d.pid !== ev.pointerId) return;
    mcRt.drag = null;
    mcDom.root.classList.remove('mc-dragging');
    try { stageEl.releasePointerCapture(ev.pointerId); } catch (_) {}

    if (d.moved) {
      // 放手後繼承輕柔拋投速度進入重力墜落
      const floorY = mcFloorY();
      if (mcMain.y >= floorY - 5 && d.vy >= -40) {
        mcMain.y = floorY;
        mcMain.vx = 0;
        mcMain.vy = 0;
        mcSaveFloorPos();
        mcLandImpact(false, 120);
      } else {
        mcMain.vx = mcClamp(d.vx * 0.55, -420, 420);
        mcMain.vy = mcClamp(d.vy * 0.55, -520, 260);
        mcMain.fallStartY = mcMain.y;
        mcMain.fromSlip = false;
        mcEnterState('fall');
      }
      return;
    }

    // 沒移動視為快速點擊（區分單擊／雙擊）
    const now = Date.now();
    const isDouble = (now - mcRt.lastTapAt) < 300;
    mcRt.lastTapAt = isDouble ? 0 : now;
    if (isDouble) {
      mcOnDoubleClick();
    } else {
      mcOnSingleClick(d.targetUnit, ev.pointerType === 'touch');
    }
  }

  stageEl.addEventListener('pointerup', mcEndDrag);
  stageEl.addEventListener('pointercancel', mcEndDrag);
}

function mcOnSingleClick(unitEl, isTouch) {
  mcRt.lastActiveAt = Date.now();
  if (mcRt.sleepy) {
    mcRt.sleepy = false;
    mcHideRx();
  }

  // 爬牆中戳她 → 嚇到直接手滑摔下去！！
  if (mcMain.state === 'climb') {
    mcTriggerSlip(true);
    return;
  }
  // 坐地喊痛中點她 → 立刻溫柔安慰好！
  if (mcMain.state === 'hurt_sit') {
    mcComfortFromHurt();
    return;
  }

  const uObj = (unitEl && mcDom.units.find(u => u.unit === unitEl)) || mcDom.units[0];
  const memId = uObj ? uObj.memberId : mcActiveMemberId();
  const m = mcGetMember(memId);

  if (uObj) {
    uObj.actor.petT = 0.44;
    uObj.unit.classList.add('mc-blush');
    setTimeout(() => { if (uObj.unit) uObj.unit.classList.remove('mc-blush'); }, 760);
  }

  mcSpawnParticles(mcDom.fx, 'heart', m.archetype === 'tsundere' ? 1 : 3);
  if (m.archetype === 'ojousama') mcSpawnParticles(mcDom.fx, 'star', 2);
  mcSay(mcPick(m.pet), 2500);
  if (!mcCfg.squadMode) mcShowRx('happy', 1900);

  // 若坐著被點，延長棲息時間
  if (mcMain.perchTarget) {
    mcMain.perchTarget.stayUntil = Date.now() + 22000;
  }

  if (isTouch && mcDom.root) {
    mcDom.root.classList.add('mc-touch-bar');
    clearTimeout(mcRt.touchBarTimer);
    mcRt.touchBarTimer = setTimeout(() => {
      if (mcDom.root) mcDom.root.classList.remove('mc-touch-bar');
    }, 3600);
  }
}

function mcOnDoubleClick() {
  if (mcMain.perchTarget) {
    mcHopOffPerch(false);
    return;
  }
  if (mcMain.state === 'climb') {
    mcTriggerSlip(true);
    return;
  }
  if (mcMain.state === 'hurt_sit') {
    mcComfortFromHurt();
    return;
  }
  const m = mcGetMember(mcActiveMemberId());
  for (let i = 0; i < mcDom.units.length; i++) {
    mcDom.units[i].actor.spinT = 0.50;
  }
  mcSpawnParticles(mcDom.fx, 'star', 3);
  mcSay(mcPick(m.spin), 2200);
}

function mcSaveFloorPos() {
  if (mcMain.perchTarget) return;
  mcCfg.pos = { x: Math.round(mcMain.x) };
  mcSaveCfg();
}

function mcLandImpact(checkHurt, impactVy) {
  const dropDist = Math.max(0, mcMain.y - mcMain.fallStartY);
  const hardFall = !mcCfg.squadMode && checkHurt && (mcMain.fromSlip || dropDist > 160 || impactVy > 560);

  mcSpawnParticles(mcDom.fx, 'dust', 2);
  for (let i = 0; i < mcDom.units.length; i++) {
    mcDom.units[i].actor.landT = 0.24;
  }
  mcMain.vx = 0;
  mcMain.vy = 0;

  if (hardFall) {
    const m = mcGetMember(mcActiveMemberId());
    mcMain.fromSlip = false;
    mcMain.hurtDuration = 3.2;
    mcEnterState('hurt_sit');
    mcSay(mcPick(m.hurt), 3100);
    mcShowRx('shock', 2400);
    return;
  }

  mcMain.fromSlip = false;
  // 若落地前已有待執行的爬牆指令，落地緩衝完立刻出發！
  if (mcMain.climbTarget) {
    mcMain.facing = mcMain.climbTarget.climbX >= mcMain.x ? 1 : -1;
    mcEnterState('walk_to_target');
    return;
  }
  mcEnterState('land');
}

// ---------- 主角色 Shimeji 物理步進 ----------
function mcStepMainPhysics(dt, now) {
  const m = mcGetMember(mcActiveMemberId());
  const floorY = mcFloorY();
  const halfW = mcMainHalfW();
  const minX = halfW + 8;
  const maxX = Math.max(minX, window.innerWidth - halfW - 8);

  mcMain.stateT += dt;
  if (mcMain.shakeEnergy > 0) mcMain.shakeEnergy = Math.max(0, mcMain.shakeEnergy - dt * 0.65);

  // 播放音樂時自動切入跟拍唱歌模式（除非正在拖曳、墜落、爬牆、坐著或喊痛）
  if (mcRt.playing && mcMain.state === 'idle') {
    mcEnterState('sing');
  } else if (!mcRt.playing && mcMain.state === 'sing') {
    mcEnterState('idle');
    mcScheduleNextRoam();
  }

  if (mcMain.state === 'idle') {
    // 緊貼地板，完全靜止不晃動；定時觸發自主 Shimeji 行為
    mcMain.y = mcLerp(mcMain.y, floorY, Math.min(1, dt * 14));
    mcMain.x = mcClamp(mcMain.x, minX, maxX);
    mcMain.vx = 0;
    mcMain.vy = 0;

    if (mcCfg.autoRoam && !mcCfg.squadMode && !mcRt.reducedMotion && !mcRt.playing && !mcRt.sleepy && now >= mcMain.nextRoamAt) {
      mcRunAutonomousAction(now);
    }
  } else if (mcMain.state === 'sing') {
    mcMain.y = mcLerp(mcMain.y, floorY, Math.min(1, dt * 14));
    mcMain.x = mcClamp(mcMain.x, minX, maxX);
    mcMain.vx = 0;
    mcMain.vy = 0;
  } else if (mcMain.state === 'wave') {
    mcMain.y = mcLerp(mcMain.y, floorY, Math.min(1, dt * 14));
    if (mcMain.stateT >= 1.7) {
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
      mcScheduleNextRoam();
    }
  } else if (mcMain.state === 'land') {
    mcMain.y = floorY;
    if (mcMain.stateT >= 0.24) {
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
      mcScheduleNextRoam();
    }
  } else if (mcMain.state === 'hurt_sit') {
    mcMain.y = floorY;
    mcMain.x = mcClamp(mcMain.x, minX, maxX);
    if (mcMain.stateT >= mcMain.hurtDuration) {
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
      mcScheduleNextRoam();
    }
  } else if (mcMain.state === 'walk') {
    mcMain.y = mcLerp(mcMain.y, floorY, Math.min(1, dt * 14));
    const dx = mcMain.walkTargetX - mcMain.x;
    const spd = m.phys.walkSpeed;
    if (Math.abs(dx) <= spd * dt + 2) {
      mcMain.x = mcMain.walkTargetX;
      mcMain.vx = 0;
      mcSaveFloorPos();
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
      mcScheduleNextRoam();
    } else {
      const dir = dx > 0 ? 1 : -1;
      mcMain.facing = dir;
      mcMain.vx = dir * spd;
      mcMain.x = mcClamp(mcMain.x + mcMain.vx * dt, minX, maxX);
    }
  } else if (mcMain.state === 'walk_to_target') {
    const ct = mcMain.climbTarget;
    const r = ct ? mcResolveTargetRect(ct) : null;
    if (!ct || !r) {
      mcMain.climbTarget = null;
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
      mcScheduleNextRoam();
      return;
    }
    const anchors = mcComputeTargetAnchors(ct, r, mcMain.x);
    ct.climbX = anchors.climbX;
    ct.sitX = anchors.sitX;
    ct.sitY = anchors.sitY;

    mcMain.y = mcLerp(mcMain.y, floorY, Math.min(1, dt * 14));
    const dx = ct.climbX - mcMain.x;
    const spd = m.phys.walkSpeed;
    if (Math.abs(dx) <= spd * dt + 4) {
      mcMain.x = ct.climbX;
      mcMain.vx = 0;
      mcMain.facing = ct.sitX >= ct.climbX ? 1 : -1;
      ct.startY = mcMain.y;
      mcEnterState('climb');
      mcSay(mcPick(m.climb), 2600);
    } else {
      const dir = dx > 0 ? 1 : -1;
      mcMain.facing = dir;
      mcMain.vx = dir * spd;
      mcMain.x = mcClamp(mcMain.x + mcMain.vx * dt, minX, maxX);
    }
  } else if (mcMain.state === 'climb') {
    const ct = mcMain.climbTarget;
    const r = ct ? mcResolveTargetRect(ct) : null;
    if (!ct || !r) {
      mcMain.climbTarget = null;
      mcMain.fallStartY = mcMain.y;
      mcEnterState('fall');
      return;
    }
    const anchors = mcComputeTargetAnchors(ct, r, mcMain.x);
    ct.climbX = anchors.climbX;
    ct.sitX = anchors.sitX;
    ct.sitY = anchors.sitY;

    mcMain.x = mcLerp(mcMain.x, ct.climbX, Math.min(1, dt * 10));
    const goalY = ct.sitY + 14;
    const totalClimb = Math.max(40, ct.startY - goalY);
    const climbed = Math.max(0, ct.startY - mcMain.y);
    const prog = climbed / totalClimb;

    // 機率性手滑摔落！
    if (ct.willSlip && totalClimb > 110 && prog >= ct.slipProg) {
      mcTriggerSlip(false);
      return;
    }

    const climbSpd = m.phys.climbSpeed;
    mcMain.vy = -climbSpd;
    mcMain.y -= climbSpd * dt;

    if (mcMain.y <= goalY) {
      // 爬到頂緣 → 俐落翻跳上頂部坐好！
      mcMain.y = goalY;
      mcMain.vy = 0;
      mcMain.vaultFrom = {
        x: mcMain.x,
        y: mcMain.y,
        tx: ct.sitX,
        ty: ct.sitY,
        peakY: Math.min(mcMain.y, ct.sitY) - 24
      };
      mcEnterState('vault');
    }
  } else if (mcMain.state === 'slip_fail') {
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcMain.stateT >= 0.28) {
      // 驚嚇定格結束，往外彈出並自由落體！
      mcMain.vx = -mcMain.facing * mcRand(55, 95);
      mcMain.vy = -85;
      mcMain.fallStartY = mcMain.y;
      mcMain.fromSlip = true;
      mcEnterState('fall');
    }
  } else if (mcMain.state === 'vault') {
    const ct = mcMain.climbTarget;
    const vf = mcMain.vaultFrom;
    if (!ct || !vf) {
      mcEnterState('fall');
      return;
    }
    const p = mcClamp(mcMain.stateT / 0.36, 0, 1);
    mcMain.x = mcLerp(vf.x, vf.tx, p);
    // 二次貝茲拋物線翻越頂緣
    const inv = 1 - p;
    mcMain.y = inv * inv * vf.y + 2 * inv * p * vf.peakY + p * p * vf.ty;

    if (p >= 1) {
      mcMain.x = vf.tx;
      mcMain.y = vf.ty;
      mcMain.perchTarget = {
        kind: ct.kind,
        id: ct.id,
        selector: ct.selector,
        stayUntil: now + ct.stayMs,
        manual: ct.manual
      };
      mcMain.climbTarget = null;
      mcMain.vaultFrom = null;
      mcEnterState('sit');
      mcRenderStage(true);
      for (let i = 0; i < mcDom.units.length; i++) mcDom.units[i].actor.landT = 0.20;
      mcSpawnParticles(mcDom.fx, 'note', 2);
      mcSay(mcPick(ct.kind === 'cd' ? m.sitCd : m.sitLogo), 3000);
    }
  } else if (mcMain.state === 'sit') {
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcMain.perchTarget) {
      const r = mcResolveTargetRect(mcMain.perchTarget);
      if (!r) {
        // 目標消失（例如切離首頁或關掉大封面）→ 自然跳下摔回地板，絕不瞬移消失！
        mcHopOffPerch(true);
        return;
      }
      const anchors = mcComputeTargetAnchors(mcMain.perchTarget, r, mcMain.x);
      mcMain.x = mcLerp(mcMain.x, anchors.sitX, Math.min(1, dt * 10));
      mcMain.y = mcLerp(mcMain.y, anchors.sitY, Math.min(1, dt * 10));
      if (now >= mcMain.perchTarget.stayUntil) {
        mcHopOffPerch(false);
      }
    } else {
      // 坐在地板上歇息
      mcMain.y = mcLerp(mcMain.y, floorY, Math.min(1, dt * 14));
      if (mcMain.stateT >= mcMain.sitDuration || mcRt.playing) {
        mcEnterState(mcRt.playing ? 'sing' : 'idle');
        mcScheduleNextRoam();
      }
    }
  } else if (mcMain.state === 'fall') {
    const prevY = mcMain.y;
    mcMain.vy += 1750 * dt;
    mcMain.x += mcMain.vx * dt;
    mcMain.y += mcMain.vy * dt;

    // 撞到螢幕左右牆壁柔和反彈
    if (mcMain.x < minX) {
      mcMain.x = minX;
      mcMain.vx = Math.abs(mcMain.vx) * 0.45;
    } else if (mcMain.x > maxX) {
      mcMain.x = maxX;
      mcMain.vx = -Math.abs(mcMain.vx) * 0.45;
    }

    // 往下掉時如果剛好落在 Logo 或黑膠 CD 頂緣，穩穩接住坐上去！（非手滑失足才接）
    if (!mcCfg.squadMode && !mcMain.fromSlip && mcMain.vy > 0) {
      const catchKinds = ['cd', 'logo'];
      for (let k = 0; k < catchKinds.length; k++) {
        const cand = mcFindClimbTarget(catchKinds[k]);
        if (!cand) continue;
        const r = cand.rect;
        const surfY = cand.kind === 'cd' ? r.top + 14 : r.top + 10;
        if (mcMain.x >= r.left - 14 && mcMain.x <= r.right + 14 &&
            prevY <= surfY + 12 && mcMain.y >= surfY - 8 && surfY < floorY - 40) {
          mcMain.y = surfY;
          mcMain.vx = 0;
          mcMain.vy = 0;
          mcMain.perchTarget = {
            kind: cand.kind,
            id: cand.id,
            selector: cand.selector,
            stayUntil: now + 30000,
            manual: true
          };
          mcEnterState('sit');
          mcRenderStage(true);
          for (let i = 0; i < mcDom.units.length; i++) mcDom.units[i].actor.landT = 0.22;
          mcSpawnParticles(mcDom.fx, 'note', 2);
          mcSay(mcPick(cand.kind === 'cd' ? m.sitCd : m.sitLogo), 2600);
          return;
        }
      }
    }

    // 落回地板
    if (mcMain.y >= floorY) {
      const impVy = mcMain.vy;
      mcMain.y = floorY;
      mcSaveFloorPos();
      mcLandImpact(true, impVy);
    }
  }
}

function mcRunAutonomousAction(now) {
  const m = mcGetMember(mcActiveMemberId());
  const roll = Math.random();

  // 22% 機率自己走去爬 Logo 或黑膠 CD
  if (roll < 0.22 && (now - mcRt.lastPerchEndAt > 35000)) {
    if (mcTriggerClimb(false)) return;
  }
  // 22% 機率坐下休息踢腳
  if (roll < 0.44) {
    mcMain.sitDuration = mcRand(8, 14);
    mcEnterState('sit');
    if (Math.random() < 0.55) mcSay(mcPick(m.sitFloor), 2400);
    return;
  }
  // 14% 機率開朗揮手
  if (roll < 0.58) {
    mcEnterState('wave');
    mcSpawnParticles(mcDom.fx, 'note', 1);
    return;
  }
  // 42% 機率在地板散步（櫻桃偏好朝滑鼠靠近！）
  const halfW = mcMainHalfW();
  const minX = halfW + 18;
  const maxX = Math.max(minX, window.innerWidth - halfW - 18);
  let targetX;
  if (m.phys.cursorDrift && (now - mcRt.pointerAt) < 5000 && Math.abs(mcRt.pointerX - mcMain.x) > 85) {
    targetX = mcClamp(mcRt.pointerX + (mcMain.x > mcRt.pointerX ? 55 : -55), minX, maxX);
  } else {
    const step = mcRand(150, 360) * (Math.random() < 0.5 ? -1 : 1);
    targetX = mcClamp(mcMain.x + step, minX, maxX);
    if (Math.abs(targetX - mcMain.x) < 70) {
      targetX = mcMain.x > window.innerWidth * 0.5 ? minX + mcRand(40, 160) : maxX - mcRand(40, 160);
    }
  }
  mcStartWalkTo(targetX, true);
}

// ---------- 套用主角色 DOM 固定座標與智慧氣泡邊緣避讓 ----------
function mcSyncMainDomPosition() {
  if (!mcDom.root) return;
  const stageH = mcDom.stage.offsetHeight || mcMainDispH();
  const stageW = mcDom.stage.offsetWidth || (mcMainHalfW() * 2);
  const left = Math.round(mcMain.x - stageW * 0.5);
  const top = Math.round(mcMain.y - stageH);

  if (left !== mcMain.domX || top !== mcMain.domY) {
    mcMain.domX = left;
    mcMain.domY = top;
    mcDom.root.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
  }

  // 氣泡智慧避讓螢幕上／左／右邊緣
  mcDom.root.classList.toggle('mc-edge-top', top < 54);
  mcDom.root.classList.toggle('mc-edge-left', left < 110);
  mcDom.root.classList.toggle('mc-edge-right', (left + stageW) > window.innerWidth - 110);
}

// ---------- 夥伴步行串門子（零瞬移進場 → 揮手打氣 → 步行退場） ----------
function mcScheduleNextCameo() {
  clearTimeout(mcRt.cameoSchedTimer);
  if (!mcCfg.enabled || !mcCfg.cameoOn || mcCfg.squadMode || mcCfg.minimized || document.hidden) return;
  const waitMs = 75000 + Math.floor(Math.random() * 75000);
  mcRt.cameoSchedTimer = setTimeout(() => {
    mcTriggerCameo(false);
  }, waitMs);
}

function mcTriggerCameo(force, customLine) {
  if (!mcDom.cameo || !mcCfg.enabled || mcCfg.minimized || mcCfg.squadMode) return;
  if (!force && (!mcCfg.cameoOn || document.hidden)) return;
  const now = Date.now();
  if (!force && (mcCameoSt.active || now - mcRt.lastCameoEndAt < 45000)) {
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

  // 從較遠的螢幕側邊外步行進場（完全零瞬移！）
  const fromLeft = mcMain.x > window.innerWidth * 0.48;
  const startX = fromLeft ? -54 : window.innerWidth + 54;
  let stopX;
  if (fromLeft) {
    stopX = Math.min(mcMain.x - 115, Math.max(76, window.innerWidth * mcRand(0.16, 0.34)));
  } else {
    stopX = Math.max(mcMain.x + 115, Math.min(window.innerWidth - 76, window.innerWidth * mcRand(0.66, 0.84)));
  }
  stopX = mcClamp(stopX, 64, Math.max(64, window.innerWidth - 64));

  mcCameoSt.active = true;
  mcCameoSt.memberId = pickId;
  mcCameoSt.lookSrc = look.src;
  mcCameoSt.state = 'walk_in';
  mcCameoSt.stateT = 0;
  mcCameoSt.x = startX;
  mcCameoSt.y = mcFloorY();
  mcCameoSt.facing = fromLeft ? 1 : -1;
  mcCameoSt.targetX = stopX;
  mcCameoSt.exitX = startX;
  mcCameoSt.stayUntil = 0;
  mcCameoSt.customLine = customLine || mcPick(MASCOT_CAMEO_LINES);
  mcRt.lastCameoMember = pickId;

  const u = mcCameoSt.unitObj;
  u.memberId = pickId;
  u.actor.memberId = pickId;
  u.dispH = window.innerWidth <= 700 ? 82 : 106;
  mcAssignUnitSrc(u, look.src, false);

  mcDom.cameo.style.setProperty('--mc-accent', m.accent);
  mcDom.cameo.style.setProperty('--mc-glow', m.glow);
  mcDom.cameo.classList.remove('mc-blush');
  mcDom.cameoBub.classList.remove('show');
  mcDom.cameoBub.textContent = mcCameoSt.customLine;
  mcDom.cameo.hidden = false;
}

function mcOnCameoClick() {
  if (!mcCameoSt.active || !mcDom.cameo) return;
  const u = mcCameoSt.unitObj;
  u.actor.petT = 0.44;
  mcDom.cameo.classList.add('mc-blush');
  setTimeout(() => { if (mcDom.cameo) mcDom.cameo.classList.remove('mc-blush'); }, 750);
  mcDom.cameoBub.textContent = mcPick(MASCOT_CAMEO_CLICK_LINES);
  mcDom.cameoBub.classList.add('show');
  mcSpawnParticles(mcDom.cameoFx, 'heart', 3);
  if (mcCameoSt.state === 'greet') {
    mcCameoSt.stayUntil = Date.now() + 4800;
  } else if (mcCameoSt.state === 'walk_out') {
    // 正在離開時被點到會害羞回頭多留一下！
    mcCameoSt.state = 'greet';
    mcCameoSt.stateT = 0;
    mcCameoSt.facing = mcMain.x >= mcCameoSt.x ? 1 : -1;
    mcCameoSt.stayUntil = Date.now() + 4200;
  }
}

function mcHideCameo(immediate) {
  if (!mcCameoSt.active || !mcDom.cameo) return;
  if (immediate) {
    mcCameoSt.active = false;
    mcRt.lastCameoEndAt = Date.now();
    mcDom.cameo.hidden = true;
    mcDom.cameoBub.classList.remove('show');
    mcScheduleNextCameo();
  } else if (mcCameoSt.state !== 'walk_out') {
    mcCameoSt.state = 'walk_out';
    mcCameoSt.stateT = 0;
    mcDom.cameoBub.classList.remove('show');
  }
}

function mcStepCameo(dt, now) {
  if (!mcCameoSt.active || !mcDom.cameo) return;
  const m = mcGetMember(mcCameoSt.memberId);
  const floorY = mcFloorY();
  const spd = m.phys.walkSpeed;
  mcCameoSt.stateT += dt;
  mcCameoSt.y = mcLerp(mcCameoSt.y, floorY, Math.min(1, dt * 14));

  let vx = 0;
  if (mcCameoSt.state === 'walk_in') {
    const dx = mcCameoSt.targetX - mcCameoSt.x;
    if (Math.abs(dx) <= spd * dt + 3) {
      mcCameoSt.x = mcCameoSt.targetX;
      mcCameoSt.state = 'greet';
      mcCameoSt.stateT = 0;
      mcCameoSt.facing = mcMain.x >= mcCameoSt.x ? 1 : -1;
      mcCameoSt.stayUntil = now + mcRand(6200, 8200);
      mcDom.cameoBub.classList.add('show');
      mcSpawnParticles(mcDom.cameoFx, 'heart', 2);
    } else {
      const dir = dx > 0 ? 1 : -1;
      mcCameoSt.facing = dir;
      vx = dir * spd;
      mcCameoSt.x += vx * dt;
    }
  } else if (mcCameoSt.state === 'greet') {
    if (now >= mcCameoSt.stayUntil) {
      mcCameoSt.state = 'walk_out';
      mcCameoSt.stateT = 0;
      mcDom.cameoBub.classList.remove('show');
      mcCameoSt.exitX = mcCameoSt.x < window.innerWidth * 0.5 ? -62 : window.innerWidth + 62;
    }
  } else if (mcCameoSt.state === 'walk_out') {
    const dx = mcCameoSt.exitX - mcCameoSt.x;
    const dir = dx > 0 ? 1 : -1;
    mcCameoSt.facing = dir;
    vx = dir * spd;
    mcCameoSt.x += vx * dt;
    if ((dir < 0 && mcCameoSt.x <= mcCameoSt.exitX) || (dir > 0 && mcCameoSt.x >= mcCameoSt.exitX)) {
      mcHideCameo(true);
      return;
    }
  }

  const u = mcCameoSt.unitObj;
  const bodyH = mcDom.cameoBody.offsetHeight || u.dispH;
  const bodyW = mcDom.cameoBody.offsetWidth || u.dispW;
  const left = Math.round(mcCameoSt.x - bodyW * 0.5);
  const top = Math.round(mcCameoSt.y - bodyH);
  if (left !== mcCameoSt.domX || top !== mcCameoSt.domY) {
    mcCameoSt.domX = left;
    mcCameoSt.domY = top;
    mcDom.cameo.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
  }

  const cameoInfo = {
    state: mcCameoSt.state,
    stateT: mcCameoSt.stateT,
    playing: mcRt.playing && mcCameoSt.state === 'greet',
    sleepy: false,
    rubbing: false,
    dizzy: false,
    fromSlip: false,
    vx,
    vy: 0,
    dragAx: 0,
    facing: mcCameoSt.facing,
    headX: mcCameoSt.x,
    headY: mcCameoSt.y - u.dispH * 0.68,
    now
  };
  mcStepActor(u.actor, dt, cameoInfo);
  mcRenderUnitCanvas(u, cameoInfo, false);
}

// ---------- 統一 RAF 驅動迴圈（單一迴圈、背景 0% CPU、待機零多餘繪製） ----------
function mcTick(ts) {
  mcRt.rafId = 0;
  if (!mcCfg.enabled || mcCfg.minimized || document.hidden) return;

  const dt = mcRt.lastTs ? mcClamp((ts - mcRt.lastTs) / 1000, 0.001, 0.05) : 0.016;
  mcRt.lastTs = ts;
  const now = Date.now();

  if (mcRt.playing) {
    mcRt.beatPhase += dt * (mcRt.effBpm / 60) * Math.PI * 2;
  }

  // 1. 步進主角色物理與座標
  mcStepMainPhysics(dt, now);
  mcSyncMainDomPosition();

  // 2. 步進主舞台所有歌姬的 2D 網格骨骼並繪製
  const isRubbing = now < mcRt.rub.activeUntil;
  const isDizzy = now < mcMain.dizzyUntil;
  let dragAx = 0;
  if (mcRt.drag && mcRt.drag.moved) {
    dragAx = mcRt.drag.ax;
    const damp = Math.exp(-dt * 12);
    mcRt.drag.ax *= damp;
    if (performance.now() - mcRt.drag.lastT > 45) {
      mcRt.drag.vx *= damp;
      mcRt.drag.vy *= damp;
      mcMain.vx = mcRt.drag.vx;
      mcMain.vy = mcRt.drag.vy;
    }
  }
  const mainUnits = mcDom.units;
  for (let i = 0; i < mainUnits.length; i++) {
    const u = mainUnits[i];
    const slotShiftX = mcCfg.squadMode ? (i - 2) * 52 : 0;
    const info = {
      state: mcMain.state,
      stateT: mcMain.stateT,
      playing: mcRt.playing,
      sleepy: mcRt.sleepy,
      rubbing: isRubbing,
      dizzy: isDizzy,
      fromSlip: mcMain.fromSlip,
      vx: mcMain.vx,
      vy: mcMain.vy,
      dragAx,
      facing: mcCfg.squadMode ? 1 : mcMain.facing,
      headX: mcMain.x + slotShiftX,
      headY: mcMain.y - u.dispH * 0.68,
      now
    };
    mcStepActor(u.actor, dt, info);
    mcRenderUnitCanvas(u, info, false);
  }

  // 3. 步進步行串門子夥伴
  if (mcCameoSt.active) {
    mcStepCameo(dt, now);
  }

  mcRt.rafId = requestAnimationFrame(mcTick);
}

function mcStartRaf() {
  if (mcRt.rafId || !mcCfg.enabled || mcCfg.minimized || document.hidden) return;
  mcRt.lastTs = 0;
  mcRt.rafId = requestAnimationFrame(mcTick);
}

function mcStopRaf() {
  if (mcRt.rafId) {
    cancelAnimationFrame(mcRt.rafId);
    mcRt.rafId = 0;
  }
}

// ---------- 控制彈窗渲染與定位（質感極簡黑 OLED） ----------
function mcPositionPop() {
  if (!mcDom.pop || !mcDom.root) return;
  const r = mcDom.root.getBoundingClientRect();
  const pw = mcDom.pop.offsetWidth || 280;
  const ph = mcDom.pop.offsetHeight || 380;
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

  // Section 1: 輪班 & 5人同台 & 5 位歌姬選擇
  const s1 = mcEl('div', 'mcSec');
  const s1h = mcEl('div', 'mcSecHead');
  s1h.appendChild(mcEl('span', null, '值班歌姬'));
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

  // Section 3: Shimeji 即時動作與自主行動開關
  const s3 = mcEl('div', 'mcSec');
  const s3h = mcEl('div', 'mcSecHead');
  s3h.appendChild(mcEl('span', null, '互動動作＆自由行動'));
  s3h.appendChild(mcEl('span', null, '可拎起／搓頭／雙擊'));
  s3.appendChild(s3h);

  const actRow1 = mcEl('div', 'mcActRow');
  const walkBtn = mcEl('button', 'mcPill', '散步一下');
  walkBtn.type = 'button';
  walkBtn.onclick = () => {
    if (mcCfg.squadMode) {
      mcToast('5 人同台模式不單獨散步喔～');
      return;
    }
    const halfW = mcMainHalfW();
    const minX = halfW + 24;
    const maxX = Math.max(minX, window.innerWidth - halfW - 24);
    const dir = mcMain.x > window.innerWidth * 0.5 ? -1 : 1;
    mcStartWalkTo(mcClamp(mcMain.x + dir * mcRand(180, 360), minX, maxX), false);
  };
  const climbBtn = mcEl('button', 'mcPill', mcMain.perchTarget ? '跳回地板' : '爬上 Logo / CD');
  climbBtn.type = 'button';
  climbBtn.onclick = () => {
    if (mcMain.perchTarget) {
      mcHopOffPerch(false);
    } else {
      mcTriggerClimb(true);
    }
    mcRenderPop();
  };
  actRow1.appendChild(walkBtn);
  actRow1.appendChild(climbBtn);
  s3.appendChild(actRow1);

  const actRow2 = mcEl('div', 'mcActRow');
  const cameoBtn = mcEl('button', 'mcPill', '叫夥伴來串門子');
  cameoBtn.type = 'button';
  cameoBtn.onclick = () => {
    if (mcCfg.squadMode) {
      mcToast('5 人已經全部同台囉！');
      return;
    }
    mcTriggerCameo(true);
  };
  const minQuickBtn = mcEl('button', 'mcPill', '縮小收起');
  minQuickBtn.type = 'button';
  minQuickBtn.onclick = () => { mcClosePop(); mcSetMinimized(true); };
  actRow2.appendChild(cameoBtn);
  actRow2.appendChild(minQuickBtn);
  s3.appendChild(actRow2);

  const roamRow = mcEl('label', 'mcToggleRow');
  roamRow.appendChild(mcEl('span', null, '自動自由行動＆偷爬'));
  const roamChk = document.createElement('input');
  roamChk.type = 'checkbox';
  roamChk.checked = mcCfg.autoRoam;
  roamChk.onchange = () => {
    mcCfg.autoRoam = roamChk.checked;
    mcSaveCfg();
    if (mcCfg.autoRoam) mcScheduleNextRoam();
  };
  roamRow.appendChild(roamChk);
  s3.appendChild(roamRow);

  const cameoRow = mcEl('label', 'mcToggleRow');
  cameoRow.appendChild(mcEl('span', null, '夥伴隨機串門子'));
  const cameoChk = document.createElement('input');
  cameoChk.type = 'checkbox';
  cameoChk.checked = mcCfg.cameoOn;
  cameoChk.onchange = () => {
    mcCfg.cameoOn = cameoChk.checked;
    mcSaveCfg();
    if (!mcCfg.cameoOn) mcHideCameo(false);
    else mcScheduleNextCameo();
  };
  cameoRow.appendChild(cameoChk);
  s3.appendChild(cameoRow);

  pop.appendChild(s3);

  // Footer
  const foot = mcEl('div', 'mcFootRow');
  const fReset = mcEl('button', null, '重置位置');
  fReset.type = 'button';
  fReset.onclick = () => {
    mcCfg.pos = null;
    mcSaveCfg();
    mcMain.perchTarget = null;
    mcMain.climbTarget = null;
    mcMain.x = Math.max(mcMainHalfW() + 18, window.innerWidth - mcMainHalfW() - 24);
    mcMain.y = mcFloorY();
    mcEnterState(mcRt.playing ? 'sing' : 'idle');
    mcSyncMainDomPosition();
    mcPositionPop();
    mcToast('已重設歌姬位置');
  };
  const fOff = mcEl('button', null, '暫時關閉');
  fOff.type = 'button';
  fOff.onclick = () => { mcClosePop(); mcSetEnabled(false); };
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

// ---------- 視窗縮放同步 ----------
function mcOnResize() {
  const halfW = mcMainHalfW();
  mcMain.x = mcClamp(mcMain.x, halfW + 8, Math.max(halfW + 8, window.innerWidth - halfW - 8));
  if (!mcMain.perchTarget && mcMain.state !== 'climb' && mcMain.state !== 'fall' && mcMain.state !== 'drag') {
    mcMain.y = mcFloorY();
  }
  mcRenderStage(false);
  mcSyncMainDomPosition();
  if (mcRt.popOpen) mcPositionPop();
}

// ---------- 低頻 250ms VocalRoom 狀態即時連動 ----------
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
  mcRt.effBpm = effBpm;
  mcRt.beatMs = Math.round(60000 / effBpm);

  // 4. 高音與人聲旋律口型偵測
  let highNote = false;
  let vocalActive = false;
  if (playing && hasKtv && typeof targetAt === 'function' && typeof ltNow === 'function') {
    try {
      const tgt = targetAt(ltNow());
      if (tgt && typeof tgt.midi === 'number') {
        vocalActive = true;
        if (ktv.laneHi > ktv.laneLo) {
          const shifted = tgt.midi + (ktv.melShift || 0);
          const hiThr = ktv.laneLo + (ktv.laneHi - ktv.laneLo) * 0.78;
          if (shifted >= hiThr) highNote = true;
        }
      }
    } catch (_) {}
  }

  // 5. 切歌偵測（開唱新歌時機率讓夥伴步行串門子，或讓主歌姬走去爬黑膠 CD）
  const curVid = hasKtv ? String(ktv.videoId || '') : '';
  if (curVid && curVid !== mcRt.lastVideoId) {
    const prevVid = mcRt.lastVideoId;
    mcRt.lastVideoId = curVid;
    if (prevVid && !mcCfg.minimized) {
      setTimeout(() => {
        if (!mcCfg.enabled || document.hidden) return;
        const tNow = Date.now();
        if (mcCfg.autoRoam && !mcCfg.squadMode && !mcMain.perchTarget && mcMain.state === 'sing' &&
            tNow - mcRt.lastCdPerchAt > 65000 && Math.random() < 0.30) {
          if (mcTriggerClimb(false, 'cd')) {
            mcRt.lastCdPerchAt = tNow;
            return;
          }
        }
        if (mcCfg.cameoOn && !mcCfg.squadMode && !mcCameoSt.active &&
            tNow - mcRt.lastCameoEndAt >= 45000 && Math.random() < 0.45) {
          mcTriggerCameo(false, mcPick(['我也要聽這首♪', '新歌開唱囉！', '偷看一下～']));
        }
      }, 3200);
    }
  }

  // 6. 首頁切換偵測
  const isHome = mcIsHomeState();
  if (isHome && !mcRt.wasHome) {
    if (mcMain.perchTarget && mcMain.perchTarget.kind === 'cd') {
      mcHopOffPerch(true);
    }
    if (mcCfg.autoRoam && !mcCfg.squadMode && !mcMain.perchTarget &&
        (now - mcRt.lastHomePerchAt > 28000) && Math.random() < 0.32) {
      mcRt.lastHomePerchAt = now;
      setTimeout(() => {
        if (mcIsHomeState() && mcCfg.enabled && mcCfg.autoRoam && !mcMain.perchTarget && mcMain.state === 'idle') {
          mcTriggerClimb(false, 'logo');
        }
      }, 1100);
    }
  } else if (!isHome && mcRt.wasHome) {
    if (mcMain.perchTarget && mcMain.perchTarget.kind === 'logo' && !mcMain.perchTarget.manual) {
      mcHopOffPerch(true);
    }
  }
  mcRt.wasHome = isHome;

  // 7. 音準連準／偏音回饋
  let isScoringNow = false;
  try { isScoringNow = (typeof scoring === 'function') && !!scoring(); } catch (_) {}
  if (isScoringNow && hasKtv && Array.isArray(ktv.pts) && ktv.pts.length >= 8) {
    const pts = ktv.pts;
    let gCnt = 0, tot = 0, firstT = 0, lastT = 0;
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
      if (age <= 2000) {
        bTot++;
        if (p.cls === 'bad') {
          bRecent++;
          bFirstT = p.t;
        }
      }
    }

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
          !mcCameoSt.active && now - mcRt.lastGoodCameoAt >= 50000 &&
          now - mcRt.lastCameoEndAt >= 45000) {
        mcRt.lastGoodCameoAt = now;
        mcTriggerCameo(false, mcPick(['唱得超好聽！', '這句超穩♡', '高音衝呀！']));
      }
    } else {
      mcRt.goodStreakStart = 0;
    }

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

  // 8. 活動時間＆依人設待機打盹（夜羽 22 秒、緋月 52 秒、其餘 ~42 秒）
  const activeMem = mcGetMember(mcActiveMemberId());
  if (playing || isScoringNow || mcMain.state === 'walk' || mcMain.state === 'walk_to_target' ||
      mcMain.state === 'climb' || mcMain.state === 'drag' || mcMain.state === 'hurt_sit') {
    mcRt.lastActiveAt = now;
    if (mcRt.sleepy) {
      mcRt.sleepy = false;
      mcHideRx();
    }
  } else if (!mcRt.sleepy && now - mcRt.lastActiveAt > activeMem.phys.sleepDelayMs) {
    mcRt.sleepy = true;
    mcShowRx('sleep', 0);
    if (!mcCfg.minimized) {
      mcSpawnParticles(mcDom.fx, 'zzz', 2);
      mcSay(mcPick(activeMem.sleep), 2800);
    }
  }

  // 9. 更新主狀態 class & 高音星光
  const prevGuitar = mcRt.guitarOn;
  const prevHigh = mcRt.highNote;
  const prevPlay = mcRt.playing;
  mcRt.playing = playing;
  mcRt.guitarOn = guitarOn;
  mcRt.highNote = highNote;
  mcRt.vocalActive = vocalActive;

  if (mcDom.root) {
    mcDom.root.classList.toggle('mc-play', playing);
    mcDom.root.classList.toggle('mc-sleep', !playing && mcRt.sleepy);
    mcDom.root.classList.toggle('mc-high', playing && highNote);
  }

  if (playing && highNote && !mcCfg.minimized && now - mcRt.lastHighFxAt >= 1400) {
    mcRt.lastHighFxAt = now;
    mcSpawnParticles(mcDom.fx, 'star', 2);
  }

  // 10. 自動換裝檢查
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
  if (!mcCfg.minimized) mcStartRaf();
}

function mcStopTimers() {
  clearInterval(mcRt.syncTimer);
  mcRt.syncTimer = 0;
  clearTimeout(mcRt.cameoSchedTimer);
  mcRt.cameoSchedTimer = 0;
  mcStopRaf();
}

function mcApplyVisibility() {
  if (!mcDom.root) return;
  if (!mcCfg.enabled) {
    mcDom.root.hidden = true;
    mcDom.fab.hidden = true;
    mcClosePop();
    mcHideCameo(true);
    mcStopTimers();
  } else if (mcCfg.minimized) {
    mcDom.root.hidden = true;
    mcDom.fab.hidden = false;
    mcClosePop();
    mcHideCameo(true);
    mcStopRaf();
    mcStartTimers();
  } else {
    mcDom.root.hidden = false;
    mcDom.fab.hidden = true;
    mcRenderStage(false);
    mcSyncMainDomPosition();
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
  mcRt.reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  mcLoadCfg();
  mcBuildDom();
  mcBindControls();

  // 初始化角色地板座標（優先讀上次位置，否則穩站右下角）
  const halfW = mcMainHalfW();
  const defX = Math.max(halfW + 18, window.innerWidth - halfW - 24);
  mcMain.x = (mcCfg.pos && typeof mcCfg.pos.x === 'number')
    ? mcClamp(mcCfg.pos.x, halfW + 10, Math.max(halfW + 10, window.innerWidth - halfW - 10))
    : defX;
  mcMain.y = mcFloorY();
  mcMain.facing = mcMain.x > window.innerWidth * 0.5 ? -1 : 1;
  mcScheduleNextRoam();

  mcApplyVisibility();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      mcStopTimers();
    } else if (mcCfg.enabled) {
      mcRt.lastActiveAt = Date.now();
      mcStartTimers();
    }
  });

  if (mcCfg.enabled && !mcCfg.minimized) {
    setTimeout(() => {
      if (!mcCfg.enabled || mcCfg.minimized) return;
      const m = mcGetMember(mcActiveMemberId());
      mcSay(mcPick(m.greet), 2800);
    }, 900);
  }

  // 對外唯讀／除錯與互動控制介面
  window.__singMascot = {
    getState: () => ({
      enabled: mcCfg.enabled,
      dutyMode: mcCfg.dutyMode,
      dailyMember: mcDailyMemberId(),
      activeMember: mcActiveMemberId(),
      archetype: mcGetMember(mcActiveMemberId()).archetype,
      squadMode: mcCfg.squadMode,
      autoRoam: mcCfg.autoRoam,
      cameoOn: mcCfg.cameoOn,
      minimized: mcCfg.minimized,
      playing: mcRt.playing,
      guitarOn: mcRt.guitarOn,
      beatMs: mcRt.beatMs,
      physState: mcMain.state,
      x: Math.round(mcMain.x),
      y: Math.round(mcMain.y),
      perchActive: !!mcMain.perchTarget,
      perchKind: mcMain.perchTarget ? mcMain.perchTarget.kind : '',
      cameoActive: mcCameoSt.active
    }),
    setEnabled: mcSetEnabled,
    triggerWalk: tx => mcStartWalkTo(typeof tx === 'number' ? tx : mcRand(100, Math.max(200, window.innerWidth - 100)), false),
    triggerCameo: () => mcTriggerCameo(true),
    triggerPerch: kind => mcTriggerClimb(true, kind),
    dismissPerch: () => mcHopOffPerch(false),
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
