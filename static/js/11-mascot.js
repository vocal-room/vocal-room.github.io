// =====================================================================
// VocalRoom 歌姬桌寵 — 3D 動漫 VRM 偶像引擎＋零變形 1:1 2D 輕量模式
//  - 預設 3D VRM 模式（Three.js + @pixiv/three-vrm 3.6.1，純本機 ESM，零 CDN）
//  - 即時跟唱嘴型同步（aa/ih/ou/ee/oh）、4 小節啦啦隊加油舞、4 段副歌偶像編舞、吉他彈唱
//  - 5 種人設性格（3D 與 2D 通用，含 5 種專屬拎起反應）、支援拖放匯入自訂 .vrm 老婆（IndexedDB 永久保存）
//  - 零變形 1:1 2D 輕量模式（完全移除網格扭曲與非等比拉伸，保留精準等比原畫＋OLED 光暈＋5 人同台＆串門子）
//  - 嚴格遵守 check_all.py（頂層宣告一律 mc / MASCOT_ 開頭、零音訊、零歌詞）與 0px 零位移紅線
// =====================================================================
(() => {
'use strict';

const MASCOT_STORE_KEY = 'sing-mascot-v1';
const MASCOT_ORDER = ['hoshine', 'yoha', 'momo', 'hizuki', 'riko'];

// 2D 模式各角色造型 headRatio 歸一化倍率（補償不同服裝寬高比，確保切換造型頭身比一致且 1:1 零變形）
const MASCOT_HEAD_SCALE = {
  'hoshine:waifu': 1.00,
  'hoshine:daily': 1.00,
  'hoshine:guitar': 1.02,
  'hoshine:stage': 0.99,
  'hoshine:straight': 1.02,
  'hoshine:ponytail': 1.00,
  'yoha:waifu': 1.03,
  'yoha:daily': 1.02,
  'yoha:guitar': 1.04,
  'yoha:stage': 1.02,
  'yoha:buns': 1.01,
  'yoha:wavy': 1.00,
  'momo:stage': 1.00,
  'momo:guitar': 1.01,
  'hizuki:stage': 1.00,
  'hizuki:guitar': 0.99,
  'riko:stage': 1.02,
  'riko:guitar': 1.00
};

// 預設內建 VRM 模型清單（與 vrm-mascot.js 一致，供未載入 ESM 前也能立即渲染 UI）
const MASCOT_VRM_FALLBACK_LIST = [
  { id: 'victoria', label: '櫻光 3D（偶像裝）', subtitle: 'VRoid CC0 偶像歌姬', url: '/static/vendor/vrm/Victoria_Rubin.vrm' },
  { id: 'shiori', label: '星織 3D（休閒裝）', subtitle: 'VRM 1.0 官方歌姬', url: '/static/vendor/vrm/VRM1_Constraint_Twist_Sample.vrm' }
];

// 5 種人設性格定義（3D VRM 與 2D 模式完全共用）
const MASCOT_PERSONALITIES = [
  { id: 'hoshine', arch: 'genki',          label: '元氣逞強' },
  { id: 'yoha',    arch: 'sleepy',         label: '軟綿嗜睡' },
  { id: 'momo',    arch: 'clingy_crybaby', label: '抱滑鼠哭哭' },
  { id: 'hizuki',  arch: 'tsundere',       label: '高冷傲嬌' },
  { id: 'riko',    arch: 'ojousama',       label: '優雅大小姐' }
];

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
      walkSpeed: 138,
      climbSpeed: 94,
      slipChance: 0.30,
      sleepDelayMs: 48000,
      roamMinS: 18,
      roamMaxS: 28,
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
    greet:   ['今天由我陪你練唱～', '歌姬就位，開唱囉♪', '一起衝高音吧！'],
    pet:     ['嘿嘿再誇我兩句♪', '好癢喔哈哈哈♡', '元氣補滿啦！', '王牌能量滿格♪'],
    rub:     ['嘿嘿好舒服～再摸♡', '被摸頭超開心的♪', '這摸頭給一百分！'],
    cheer:   ['這句超穩！加油！', '高音衝呀！超棒！', '音準太強了♡', '全場最亮星♪'],
    dance:   ['跟上節奏一起跳♪', '副歌舞台全開♡', '看我偶像舞步♪'],
    drag:    ['別拎我衣領啦！', '王牌形象沒了！', '放我下來我要唱！'],
    dizzy:   ['頭轉起來了啦！', '星星都在飛啦！', '快停下好暈喔！'],
    climb:   ['小意思…才不累！', '一口氣爬上去！', '差一點就登頂了！'],
    slip:    ['手滑了！！', '呀啊啊—不是我！', '哇啊太滑啦！'],
    pokeSlip:['嚇我一跳！呀—！', '別在半空中戳我啦！'],
    hurt:    ['好痛喔嗚嗚…地板太滑！', '才沒有哭嗚…', '剛才不算重來！'],
    comfort: ['復活！繼續唱！', '嘿嘿不痛了啦♡', '元氣回來一百倍！'],
    sitCard: ['上面視野超棒♪', '王牌佔領制高點！', '偷偷看你挑歌♪'],
    sitCd:   ['CD 搖起來超嗨♪', '跟上這個節奏囉♡', '坐在封面應援啦！'],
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
      walkSpeed: 94,
      climbSpeed: 76,
      slipChance: 0.22,
      sleepDelayMs: 26000,
      roamMinS: 20,
      roamMaxS: 32,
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
    greet:   ['耳機戴好，陪你聽～', '慢慢唱就好喔♪', '一起放鬆練唱吧～'],
    pet:     ['嗯～好暖…別停…♡', '臉紅了啦…', '再摸就要睡著了…'],
    rub:     ['嗯～好暖…別停…♡', '摸頭好催眠喔…zZ', '呼嚕呼嚕好舒服…'],
    cheer:   ['尾音超溫柔♡', '這段好治癒！', '音色好好聽♪', '穩穩的真好～'],
    dance:   ['軟綿綿跟著晃～♪', '節奏好舒服喔♡', '慢慢搖起來♪'],
    drag:    ['免費搭便車…zZ', '飄起來了好想睡…zZ', '搖籃晃呀晃的…'],
    dizzy:   ['暈乎乎…剛好入睡…', '世界在轉圈圈…zZ'],
    climb:   ['好遠喔…想直接睡…', '再一格就到了…呼…', '手好軟喔…'],
    slip:    ['欸…手鬆開了…', '慢慢掉下去…'],
    pokeSlip:['唔哇…嚇醒了…', '手沒抓穩啦…'],
    hurt:    ['好痛喔嗚嗚…地板好硬…', '…欸？摔了嗎…', '想回軟被窩了…'],
    comfort: ['嗯～好暖…不痛了♡', '謝謝拍拍…再睡一下', '被摸頭就好多了…'],
    sitCard: ['這裡剛好能打盹…zZ', '上面風好舒服…', '趴著聽你挑歌～'],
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
      walkSpeed: 114,
      climbSpeed: 84,
      slipChance: 0.28,
      sleepDelayMs: 40000,
      roamMinS: 18,
      roamMaxS: 28,
      pendStiff: 22,
      pendDamp: 4.2,
      cursorDrift: true
    },
    looks: [
      { key: 'stage',  label: '大波浪蕾絲復古麥', src: '/static/img/mascot/m3_stage.png' },
      { key: 'guitar', label: '側馬尾微露肩吉他', src: '/static/img/mascot/m3_guitar.png' }
    ],
    rx: null,
    greet:   ['應援甜心報到囉♡', '要一直看著我喔♡', '甜度滿分開唱♪'],
    pet:     ['最喜歡你了♡', '哇呀害羞啦♡', '給你滿滿愛心♡', '再多陪我一下嘛♡'],
    rub:     ['好舒服～再摸一下♡', '最喜歡被摸頭了♡', '整個人融化啦♡'],
    cheer:   ['太好聽了吧♡', '這句甜到心裡！', '拍手拍手♪', '加油加油♡'],
    dance:   ['為你跳專屬應援舞♡', '揮揮雙手好開心♪', '一起搖擺吧♡'],
    drag:    ['嗚嗚不要甩掉我！', '抱緊滑鼠不放手嗚…', '眼淚飛出去了嗚！', '不要丟下我啦嗚…'],
    dizzy:   ['嗚嗚轉太快了啦！', '眼淚甩成圈圈嗚！'],
    climb:   ['為了看你我會爬上去…', '抓緊了不要滑掉…', '好高可是想靠近你…'],
    slip:    ['嗚哇手滑了！救我！', '呀啊啊抱不住了嗚！'],
    pokeSlip:['嗚哇嚇哭我了啦！', '不要趁我爬牆戳我嗚！'],
    hurt:    ['好痛喔嗚嗚…要抱抱…', '快摸我頭啦嗚嗚！', '屁股好痛嗚嗚…'],
    comfort: ['最喜歡你了♡ 不哭了！', '謝謝摸摸♡ 不痛了！', '再多陪我一下嘛♡'],
    sitCard: ['在上面一直看著你♡', '這樣就能盯著你唱♡', '乖乖等你開唱喔♡'],
    sitCd:   ['坐在封面上陪你唱♡', '這首歌好甜喔♡', '跟著搖好幸福♡'],
    sitFloor:['坐等你來摸摸♡', '離你近一點真好♡'],
    sleep:   ['夢裡也聽你唱…zZ', '先瞇一下下喔…'],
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
      sleepDelayMs: 54000,
      roamMinS: 20,
      roamMaxS: 32,
      pendStiff: 34,
      pendDamp: 5.4,
      cursorDrift: false
    },
    looks: [
      { key: 'stage',  label: '黑長直哥德蕾絲', src: '/static/img/mascot/m4_stage.png' },
      { key: 'guitar', label: '高馬尾皮衣電吉他', src: '/static/img/mascot/m4_guitar.png' }
    ],
    rx: null,
    greet:   ['今晚我來壓場。', '拿出氣勢唱吧♪', '別讓我等太久喔。'],
    pet:     ['笨蛋…只准摸一下…', '別鬧，專心唱！', '…算了，隨便你♡', '臉才沒紅呢…'],
    rub:     ['笨蛋…手拿開啦…', '…就准你多摸兩秒', '哼，別得意忘形♡'],
    cheer:   ['氣場全開！', '這句夠帥氣♪', '飆上去別怕！', '哼，不愧是你。'],
    dance:   ['勉為其難跳一段♪', '看好我的節奏感。', '別看呆了喔♪'],
    drag:    ['放手，誰准你碰的？', '再晃我就不客氣了…', '別這樣拎著我！'],
    dizzy:   ['停下…別讓我暈啊！', '可惡…等我站穩！'],
    climb:   ['這點高度…哼…', '別在下面盯著看！', '輕而易舉…呼…'],
    slip:    ['嘖…失手了？！', '不准看！閉眼！'],
    pokeSlip:['喂！偷襲算什麼！', '可惡…手滑了！'],
    hurt:    ['看什麼看！沒看見！', '哼…才沒多痛…', '只是剛好想坐下！'],
    comfort: ['笨蛋…只准摸一下…', '…算了，隨便你♡', '哼，下不為例喔…'],
    sitCard: ['高處視野才配得上我', '勉為其難在上面壓場', '這首歌…算有品味'],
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
      slipChance: 0.24,
      sleepDelayMs: 46000,
      roamMinS: 19,
      roamMaxS: 30,
      pendStiff: 24,
      pendDamp: 4.8,
      cursorDrift: false
    },
    looks: [
      { key: 'stage',  label: '側編辮星空禮服', src: '/static/img/mascot/m5_stage.png' },
      { key: 'guitar', label: '緞帶半紮木吉他', src: '/static/img/mascot/m5_guitar.png' }
    ],
    rx: null,
    greet:   ['請容我伴您高歌♪', '優雅地開唱吧♡', '今日由我為您應援♪'],
    pet:     ['哎呀真失禮♡', '謝謝你的溫柔♡', '真是拿你沒辦法～', '心情變好了呢♪'],
    rub:     ['哎呀頭髮會亂的♡', '被溫柔對待好開心♡', '真是拿你沒辦法呢♪'],
    cheer:   ['真是優雅的一句！', '音準無可挑剔♡', '宛如星光般動人', '精彩極了♪'],
    dance:   ['請欣賞星光圓舞曲♪', '優雅地跟上節拍♡', '為您獻上應援舞♪'],
    drag:    ['呀！裙子要飛起來了！', '請輕一點放下我嘛～', '哎呀這樣太失禮了！'],
    dizzy:   ['哎呀星光都在轉呢…', '頭暈目眩了啦…'],
    climb:   ['呼呼…淑女爬牆好難…', '差一點就優雅登頂了！', '請別看裙擺喔…'],
    slip:    ['哎呀！失禮了—！', '呀啊啊請接住我！'],
    pokeSlip:['哎呀嚇了一跳！', '淑女不能被突襲呀！'],
    hurt:    ['好痛喔嗚嗚…失態了…', '還好沒被太多人看見…', '嗚…裙子都弄皺了…'],
    comfort: ['謝謝你的溫柔♡', '被你安慰就不痛了♡', '您真溫柔呢♡'],
    sitCard: ['在這裡聽歌真幸福♪', '星光下的席位真優雅♡', '請讓我為您伴聽♪'],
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

// ---------- 持久化設定 ----------
const mcCfg = {
  enabled: true,
  renderMode: 'vrm', // 'vrm' (預設 3D 動漫) | '2d' (零變形 1:1 2D 輕量)
  vrmModelId: 'victoria', // 'victoria' | 'shiori' | 'usr_...'
  dutyMode: 'daily',
  member: 'hoshine', // 同時決定 3D/2D 的性格人設
  squadMode: false,
  autoRoam: true,
  cameoOn: true,
  minimized: false,
  looks: {},
  pos: null
};

// ---------- 3D VRM 引擎執行期狀態 ----------
const mcVrm = {
  mod: null,          // dynamic import('/static/js/vrm-mascot.js')
  modPromise: null,
  stage: null,        // createVrmMascotStage(...)
  canvas: null,
  wrap: null,
  loadingEl: null,
  angerEl: null,
  hurtEl: null,
  builtinList: MASCOT_VRM_FALLBACK_LIST,
  customList: [],     // IndexedDB [{ id, name, size, addedAt }]
  loadedModelId: '',
  loading: false,
  failed: false,
  loadSeq: 0,
  tearCooldown: 0,
  cheerFxCooldown: 0
};

// ---------- 執行期同步狀態 ----------
const mcRt = {
  booted: false,
  bootGraceUntil: 0, // 啟動前 45 秒冷靜可見，絕不自動亂爬跑掉！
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
  rms: 0,
  sleepy: false,
  beatMs: 600,
  effBpm: 100,
  beatPhase: 0,
  speakingT: 0,
  cheerUntil: 0,
  danceUntil: 0,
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
  lastCdPerchAt: 0,
  goodStreakStart: 0,
  wasHome: false,
  activeLookByMember: {},
  pointerX: -9999,
  pointerY: -9999,
  pointerAt: 0,
  reducedMotion: false,
  drag: null,
  lastTapAt: 0,
  rub: { lastX: 0, lastDir: 0, flips: [], lastSpeakAt: 0, activeUntil: 0 },
  // 共享視線／單擺／互動計時（3D 與 2D 共用）
  gazeX: 0,
  gazeY: 0,
  pendAngle: 0,
  pendVel: 0,
  walkPhase: 0,
  climbPhase: 0,
  kickPhase: 0,
  petT: 0,
  spinT: 0,
  landT: 0
};

// ---------- 主角色 Shimeji 物理狀態機 ----------
const mcMain = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  facing: -1,
  state: 'idle', // idle | wave | sing | cheer | dance | walk | walk_to_target | climb | slip_fail | vault | sit | hurt_sit | drag | fall | land
  stateT: 0,
  nextRoamAt: 0,
  walkTargetX: 0,
  sitDuration: 0,
  hurtDuration: 0,
  fallStartY: 0,
  fromSlip: false,
  climbTarget: null,
  perchTarget: null,
  vaultFrom: null,
  shakeEnergy: 0,
  shakeLastDir: 0,
  dizzyUntil: 0,
  domX: -9999,
  domY: -9999
};

// ---------- 2D 串門子夥伴狀態機 ----------
const mcCameoSt = {
  active: false,
  memberId: '',
  lookSrc: '',
  state: 'idle',
  stateT: 0,
  x: -100,
  y: 0,
  vx: 0,
  vy: 0,
  facing: 1,
  targetX: 0,
  exitX: -100,
  stayUntil: 0,
  unitObj: null,
  domX: -9999,
  domY: -9999
};

// ---------- DOM 參考與圖片快取 ----------
const mcDom = {
  root: null,
  stage: null,
  bubble: null,
  rx: null,
  fx: null,
  bar: null,
  dropHint: null,
  fileInput: null,
  fab: null,
  fabImg: null,
  cameo: null,
  cameoBody: null,
  cameoBub: null,
  cameoFx: null,
  pop: null,
  units: [] // 2D 單元
};

const mcImgCache = new Map();

// ---------- 基礎數學與輔助工具 ----------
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

function mcIsVrmMode() {
  return mcCfg.renderMode === 'vrm' && !mcVrm.failed;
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
  return Math.max(180, window.innerHeight - mcMiniDockClearance());
}

function mcMainDispH() {
  const narrow = window.innerWidth <= 700;
  if (mcIsVrmMode()) return narrow ? 178 : 230;
  if (mcCfg.squadMode) return narrow ? 80 : 112;
  return narrow ? 112 : 152;
}

function mcMainDispW() {
  const narrow = window.innerWidth <= 700;
  if (mcIsVrmMode()) return narrow ? 144 : 186;
  if (mcCfg.squadMode) return narrow ? 228 : 296;
  return Math.round(mcMainDispH() * 0.72);
}

function mcMainHalfW() {
  return Math.round(mcMainDispW() * 0.5);
}

function mcVrmModelLabel(modelId) {
  for (let i = 0; i < mcVrm.builtinList.length; i++) {
    if (mcVrm.builtinList[i].id === modelId) return mcVrm.builtinList[i].label;
  }
  for (let i = 0; i < mcVrm.customList.length; i++) {
    if (mcVrm.customList[i].id === modelId) return mcVrm.customList[i].name + ' (自訂)';
  }
  return mcVrm.builtinList[0] ? mcVrm.builtinList[0].label : '櫻光 3D';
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

// ---------- 設定持久化 ----------
function mcLoadCfg() {
  try {
    const raw = (typeof sget === 'function')
      ? sget(MASCOT_STORE_KEY, null)
      : JSON.parse(localStorage.getItem(MASCOT_STORE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (typeof raw.enabled === 'boolean') mcCfg.enabled = raw.enabled;
      if (raw.renderMode === 'vrm' || raw.renderMode === '2d') mcCfg.renderMode = raw.renderMode;
      if (typeof raw.vrmModelId === 'string' && raw.vrmModelId) mcCfg.vrmModelId = raw.vrmModelId;
      if (raw.dutyMode === 'daily' || raw.dutyMode === 'manual') mcCfg.dutyMode = raw.dutyMode;
      if (typeof raw.member === 'string' && MASCOT_ROSTER[raw.member]) mcCfg.member = raw.member;
      if (typeof raw.squadMode === 'boolean') mcCfg.squadMode = raw.squadMode;
      if (typeof raw.autoRoam === 'boolean') mcCfg.autoRoam = raw.autoRoam;
      if (typeof raw.cameoOn === 'boolean') mcCfg.cameoOn = raw.cameoOn;
      if (typeof raw.minimized === 'boolean') mcCfg.minimized = raw.minimized;
      if (raw.looks && typeof raw.looks === 'object') mcCfg.looks = Object.assign({}, raw.looks);
      if (raw.pos && typeof raw.pos.x === 'number' && isFinite(raw.pos.x)) {
        mcCfg.pos = { x: raw.pos.x };
      } else {
        mcCfg.pos = null;
      }
    }
  } catch (_) {}
}

function mcSaveCfg() {
  const payload = {
    enabled: mcCfg.enabled,
    renderMode: mcCfg.renderMode,
    vrmModelId: mcCfg.vrmModelId,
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
    if (typeof toast === 'function') toast(msg, 2200, 'now');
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

// ---------- 造型決策（2D 模式） ----------
function mcResolveLookKey(memberId, guitarOn, highNote, effBpm, playing, videoId) {
  const m = mcGetMember(memberId);
  const pinned = mcCfg.looks[memberId];
  if (pinned && pinned !== 'auto') return mcLookObj(m, pinned).key;
  if (guitarOn) return m.guitarLook;
  if (highNote || effBpm >= 122) return m.stageLook;
  if (playing && m.dailyLook && m.dailyLook !== m.defaultLook && videoId) {
    const h = mcStrHash(videoId + ':' + memberId) % 3;
    if (h === 1) return m.dailyLook;
    if (h === 2) return m.stageLook;
  }
  return m.defaultLook;
}

// ---------- 粒子飄浮、飛淚與落地煙塵 ----------
function mcSpawnParticles(container, kind, count) {
  if (!container) return;
  if (kind === 'dust') {
    const dirs = [-20, 20];
    for (let i = 0; i < dirs.length; i++) {
      const p = mcEl('span', 'mcPt dust');
      p.style.setProperty('--mc-dx', dirs[i] + 'px');
      container.appendChild(p);
      setTimeout(() => { if (p.parentNode) p.parentNode.removeChild(p); }, 500);
    }
    return;
  }
  if (kind === 'tear') {
    const n = Math.min(3, count || 2);
    for (let i = 0; i < n; i++) {
      const p = mcEl('span', 'mcPt tear');
      const dir = (i % 2 === 0 ? -1 : 1) * Math.round(mcRand(26, 52));
      p.style.setProperty('--mc-dx', dir + 'px');
      container.appendChild(p);
      setTimeout(() => { if (p.parentNode) p.parentNode.removeChild(p); }, 740);
    }
    return;
  }
  const glyphs = kind === 'heart' ? ['♡', '♥']
    : kind === 'star' ? ['✦', '♪', '✧']
    : kind === 'dizzy' ? ['✦', '◎', '✧']
    : kind === 'zzz' ? ['z', 'Z']
    : ['♪', '♫'];
  const n = Math.min(6, count || 2);
  for (let i = 0; i < n; i++) {
    const p = mcEl('span', 'mcPt ' + (kind || 'note'), glyphs[i % glyphs.length]);
    const dx = Math.round((Math.random() - 0.5) * 56);
    const delay = i * 85;
    p.style.setProperty('--mc-dx', dx + 'px');
    p.style.animationDelay = delay + 'ms';
    container.appendChild(p);
    setTimeout(() => { if (p.parentNode) p.parentNode.removeChild(p); }, 1650 + delay);
  }
}

// ---------- 對話氣泡 & 表情小貼紙（同步觸發 3D 說話嘴型） ----------
function mcSay(text, ms) {
  if (!mcDom.bubble || !mcCfg.enabled || mcCfg.minimized || !text) return;
  mcDom.bubble.textContent = text;
  mcDom.bubble.classList.add('show');
  // 觸發 3D 角色說話嘴型同步
  mcRt.speakingT = mcClamp(text.length * 0.14, 0.7, 2.2);
  clearTimeout(mcRt.bubbleTimer);
  mcRt.bubbleTimer = setTimeout(() => {
    if (mcDom.bubble) mcDom.bubble.classList.remove('show');
  }, ms || 2800);
}

function mcShowRx(kind, ms) {
  if (!mcDom.rx || !mcCfg.enabled || mcCfg.minimized || (mcCfg.squadMode && !mcIsVrmMode())) return;
  const m = mcGetMember(mcActiveMemberId());
  mcDom.rx.textContent = '';
  const rxUrl = (!mcIsVrmMode() && m.rx) ? m.rx[kind] : null;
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

// ---------- 3D VRM 動態模組載入與管理 ----------
function mcEnsureVrmModule() {
  if (mcVrm.mod) return Promise.resolve(mcVrm.mod);
  if (mcVrm.modPromise) return mcVrm.modPromise;
  mcVrm.modPromise = import('/static/js/vrm-mascot.js').then(mod => {
    mcVrm.mod = mod;
    if (Array.isArray(mod.VRM_BUILTIN_MODELS) && mod.VRM_BUILTIN_MODELS.length) {
      mcVrm.builtinList = mod.VRM_BUILTIN_MODELS;
    }
    return mod.vrmDbList().then(list => {
      mcVrm.customList = Array.isArray(list) ? list : [];
      return mod;
    }).catch(() => mod);
  });
  return mcVrm.modPromise;
}

function mcFallbackTo2D(reason) {
  mcVrm.failed = true;
  mcVrm.loading = false;
  if (mcVrm.stage) {
    try { mcVrm.stage.dispose(); } catch (_) {}
    mcVrm.stage = null;
  }
  mcRenderStage(false);
  mcSyncMainDomPosition();
  if (mcRt.popOpen) mcRenderPop();
  if (reason) mcToast('3D 引擎無法啟動，已自動切換為 2D 零變形模式');
}

function mcSetVrmLoading(on, label) {
  mcVrm.loading = !!on;
  if (!mcVrm.loadingEl) return;
  mcVrm.loadingEl.hidden = !on;
  if (label) {
    const sp = mcVrm.loadingEl.querySelector('.mcLoadTxt');
    if (sp) sp.textContent = label;
  }
}

function mcInitOrSwapVrmModel(modelId, rawBuffer) {
  if (!mcIsVrmMode() || !mcVrm.canvas) return;
  const seq = ++mcVrm.loadSeq;
  mcSetVrmLoading(true, '載入 3D 動漫歌姬…');

  mcEnsureVrmModule().then(async mod => {
    if (seq !== mcVrm.loadSeq || !mcIsVrmMode()) return;

    if (!mcVrm.stage) {
      try {
        mcVrm.stage = mod.createVrmMascotStage(mcVrm.canvas, {
          width: mcMainDispW(),
          height: mcMainDispH()
        });
      } catch (_) {
        mcFallbackTo2D(true);
        return;
      }
    }

    const activeMem = mcGetMember(mcActiveMemberId());
    mcVrm.stage.setAccent(activeMem.accent);

    let source = rawBuffer || null;
    let targetId = modelId || mcCfg.vrmModelId || 'victoria';

    if (!source) {
      // 查找內建模型
      const built = mcVrm.builtinList.find(x => x.id === targetId);
      if (built) {
        source = built.url;
      } else {
        // 查找 IndexedDB 自訂 .vrm
        const buf = await mod.vrmDbLoad(targetId);
        if (buf) {
          source = buf;
        } else {
          // 找不到時回退預設模型
          targetId = mcVrm.builtinList[0].id;
          mcCfg.vrmModelId = targetId;
          mcSaveCfg();
          source = mcVrm.builtinList[0].url;
        }
      }
    }

    if (seq !== mcVrm.loadSeq || !mcIsVrmMode()) return;

    await mcVrm.stage.loadModel(source);
    if (seq !== mcVrm.loadSeq) return;

    mcVrm.loadedModelId = targetId;
    mcSetVrmLoading(false);
    if (mcRt.popOpen) mcRenderPop();
  }).catch(() => {
    if (seq !== mcVrm.loadSeq) return;
    mcSetVrmLoading(false);
    if (!mcVrm.loadedModelId) {
      mcFallbackTo2D(true);
    } else {
      mcToast('此 .vrm 檔案無法解析，請確認為標準 VRM 0.x 或 1.0 模型');
    }
  });
}

// ---------- 拖放／選檔匯入自訂 .vrm 老婆（IndexedDB 永久保存） ----------
async function mcHandleVrmFileImport(file) {
  if (!file) return;
  if (!/\.vrm$/i.test(file.name || '')) {
    mcToast('請匯入副檔名為 .vrm 的 3D 動漫模型檔案喔！');
    return;
  }
  if (file.size < 1024) {
    mcToast('檔案過小，這似乎不是有效的 .vrm 模型');
    return;
  }

  let ab;
  try {
    ab = await file.arrayBuffer();
  } catch (_) {
    mcToast('讀取 .vrm 檔案失敗');
    return;
  }

  // 驗證 glTF Binary Magic Header ("glTF" = 0x67 0x6C 0x54 0x46)
  const head = new Uint8Array(ab, 0, 4);
  if (head[0] !== 0x67 || head[1] !== 0x6C || head[2] !== 0x54 || head[3] !== 0x46) {
    mcToast('檔案格式錯誤：請使用標準 VRM（glTF binary）模型');
    return;
  }

  // 若原本在 2D 模式，自動切到 3D VRM 模式
  if (mcCfg.renderMode !== 'vrm') {
    mcCfg.renderMode = 'vrm';
    mcVrm.failed = false;
    mcCfg.squadMode = false;
    mcHideCameo(true);
  }

  try {
    const mod = await mcEnsureVrmModule();
    let savedId = 'usr_tmp_' + Date.now();
    try {
      const meta = await mod.vrmDbSave(file.name, ab);
      savedId = meta.id;
      mcVrm.customList = await mod.vrmDbList();
    } catch (_) {
      // IndexedDB 不可用時仍允許當次瀏覽直接載入
    }

    mcCfg.vrmModelId = savedId;
    mcSaveCfg();
    mcRenderStage(false);
    mcSyncMainDomPosition();
    mcInitOrSwapVrmModel(savedId, ab);
    mcEnterState('wave');
    mcSpawnParticles(mcDom.fx, 'heart', 5);
    mcSpawnParticles(mcDom.fx, 'star', 3);
    mcSay('新老婆報到！♡', 3600);
    mcToast('已匯入並永久保存：' + file.name.replace(/\.vrm$/i, ''));
    if (mcRt.popOpen) mcRenderPop();
  } catch (_) {
    mcToast('載入 3D 引擎失敗，請確認瀏覽器已啟用 WebGL');
  }
}

// ---------- 零變形 1:1 2D 輕量模式控制器（100% 刪除網格變形與非等比拉伸！） ----------
function mcCreate2DActor(memberId, slotOffset) {
  return {
    memberId,
    slotOffset: slotOffset || 0,
    src: '',
    lookKey: '',
    imgRec: null,
    dirty: true,
    emoteT: mcRand(0, 10),
    walkPhase: 0,
    climbPhase: 0,
    kickPhase: mcRand(0, 6.28),
    wavePhase: 0,
    pendAngle: 0,
    pendVel: 0,
    petT: 0,
    spinT: 0,
    landT: 0,
    blushAmt: 0,
    happyAmt: 0,
    tearAmt: 0,
    sweatAmt: 0,
    angerAmt: 0,
    sleepBubAmt: 0,
    dizzyAmt: 0,
    lastSig: ''
  };
}

function mcStep2DActor(actor, dt, info) {
  const m = mcGetMember(actor.memberId);
  const arch = m.archetype;
  const st = info.state;

  actor.emoteT += dt;
  if (actor.petT > 0) actor.petT = Math.max(0, actor.petT - dt);
  if (actor.spinT > 0) actor.spinT = Math.max(0, actor.spinT - dt);
  if (actor.landT > 0) actor.landT = Math.max(0, actor.landT - dt);

  if (st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out') {
    actor.walkPhase += dt * (9.2 + Math.abs(info.vx || 0) * 0.015);
  }
  if (st === 'climb') actor.climbPhase += dt * 8.4;
  if (st === 'sit' || st === 'hurt_sit') actor.kickPhase += dt * (arch === 'sleepy' ? 2.2 : 3.6);
  if (st === 'wave' || st === 'greet') actor.wavePhase += dt * 9.0;

  // 拎起單擺旋轉（純剛體旋轉，絕不壓扁拉長）
  if (st === 'drag') {
    const targetTorque = arch === 'clingy_crybaby'
      ? mcClamp(-(info.dragAx || 0) * 0.015, -0.32, 0.32)
      : mcClamp(-(info.dragAx || 0) * 0.028, -0.48, 0.48);
    const acc = targetTorque * m.phys.pendStiff - m.phys.pendStiff * actor.pendAngle - m.phys.pendDamp * actor.pendVel;
    actor.pendVel += acc * dt;
    actor.pendAngle = mcClamp(actor.pendAngle + actor.pendVel * dt, -0.48, 0.48);
  } else {
    const acc = -42 * actor.pendAngle - 9 * actor.pendVel;
    actor.pendVel += acc * dt;
    actor.pendAngle += actor.pendVel * dt;
    if (Math.abs(actor.pendAngle) < 0.001 && Math.abs(actor.pendVel) < 0.002) {
      actor.pendAngle = 0;
      actor.pendVel = 0;
    }
  }

  let tBlush = 0, tHappy = 0, tTear = 0, tSweat = 0, tAnger = 0, tSleepBub = 0;
  const tDizzy = info.dizzy ? 1 : 0;

  if (actor.petT > 0 || info.rubbing) {
    tBlush = arch === 'tsundere' ? 1.0 : 0.85;
    tHappy = arch === 'tsundere' ? 0.35 : 0.95;
  } else if (st === 'climb') {
    tSweat = 0.95;
    tBlush = 0.40;
  } else if (st === 'fall' || st === 'slip_fail') {
    tSweat = 0.85;
    if (arch === 'clingy_crybaby') tTear = 0.85;
  } else if (st === 'hurt_sit') {
    tTear = arch === 'tsundere' ? 0.2 : 0.95;
    tBlush = 0.65;
    tAnger = arch === 'tsundere' ? 0.85 : 0;
  } else if (st === 'drag') {
    if (arch === 'clingy_crybaby') { tTear = 1.0; tBlush = 0.8; }
    else if (arch === 'tsundere') { tAnger = 1.0; tBlush = 0.45; }
    else if (arch === 'sleepy') { tSleepBub = 0.75; }
    else if (arch === 'ojousama') { tBlush = 0.8; tSweat = 0.65; }
    else { tSweat = 0.8; tBlush = 0.5; }
  } else if (st === 'cheer' || st === 'wave' || st === 'greet') {
    tHappy = 0.9;
    tBlush = 0.45;
  }
  if (info.sleepy && st !== 'drag' && st !== 'hurt_sit') tSleepBub = 0.95;

  const k = Math.min(1, dt * 11);
  actor.blushAmt = mcLerp(actor.blushAmt, tBlush, k);
  actor.happyAmt = mcLerp(actor.happyAmt, tHappy, k);
  actor.tearAmt = mcLerp(actor.tearAmt, tTear, k);
  actor.sweatAmt = mcLerp(actor.sweatAmt, tSweat, k);
  actor.angerAmt = mcLerp(actor.angerAmt, tAnger, k);
  actor.sleepBubAmt = mcLerp(actor.sleepBubAmt, tSleepBub, k);
  actor.dizzyAmt = mcLerp(actor.dizzyAmt, tDizzy, k);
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

// 嚴格 1:1 等比剛體繪製（ZERO mesh shearing, ZERO scaleX != scaleY distortion!）
function mcRender2DUnit(unitObj, info, forceDraw) {
  const actor = unitObj.actor;
  const rec = actor.imgRec;
  if (!rec || !rec.ready || !rec.img.naturalWidth) return;

  const img = rec.img;
  const ratio = img.naturalWidth / img.naturalHeight;
  const headNorm = MASCOT_HEAD_SCALE[actor.memberId + ':' + actor.lookKey] || 1.0;
  const dispH = Math.round(unitObj.dispH * headNorm);
  const dispW = Math.round(dispH * ratio);

  const padX = Math.round(dispH * 0.36);
  const padTop = Math.round(dispH * 0.28);
  const padBot = Math.round(dispH * 0.12);
  const cw = dispW + padX * 2;
  const ch = dispH + padTop + padBot;
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  if (unitObj.cw !== cw || unitObj.ch !== ch || unitObj.dpr !== dpr) {
    unitObj.cw = cw;
    unitObj.ch = ch;
    unitObj.dpr = dpr;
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

  const st = info.state;
  const activeAnim = st !== 'idle' || info.playing || info.sleepy || info.rubbing || info.dizzy ||
    actor.petT > 0 || actor.spinT > 0 || actor.landT > 0 || Math.abs(actor.pendAngle) > 0.002 ||
    actor.blushAmt > 0.01 || actor.tearAmt > 0.01 || actor.sweatAmt > 0.01 ||
    actor.angerAmt > 0.01 || actor.sleepBubAmt > 0.01;

  const sig = activeAnim ? '' : ('S:' + info.facing + ':' + actor.src);
  if (!forceDraw && !actor.dirty && sig && sig === actor.lastSig) return;
  actor.dirty = false;
  actor.lastSig = sig;

  const ctx = unitObj.ctx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const ox = cw * 0.5;
  const oy = ch - padBot;
  const flipX = (info.facing || 1) < 0 ? -1 : 1;

  // 純剛體位移與旋轉（永遠等比 1:1，絕不扭曲比例！）
  let dx = 0;
  let dy = 0;
  let rot = 0;
  let pivotY = 0; // 0 = 腳底, -dispH*0.85 = 頭頂衣領

  if (actor.petT > 0) {
    const p = 1 - actor.petT / 0.44;
    dy -= Math.sin(p * Math.PI) * 10;
    rot += Math.sin(p * Math.PI * 2) * 0.05;
  }
  if (info.rubbing) {
    rot += Math.sin(actor.emoteT * 9) * 0.04;
  }
  if (actor.spinT > 0) {
    const p = 1 - actor.spinT / 0.50;
    dy -= Math.sin(p * Math.PI) * 22;
    rot += p * Math.PI * 2;
    pivotY = -dispH * 0.5;
  }

  const bp = mcRt.beatPhase + actor.slotOffset;
  if (st === 'cheer') {
    const barIdx = Math.floor(bp / (Math.PI * 8)) % 4;
    const hop = Math.max(0, Math.sin(bp));
    if (barIdx === 1) {
      dy -= hop * 16;
      rot += Math.sin(bp * 0.5) * 0.09;
    } else if (barIdx === 2) {
      dx += Math.sin(bp) * 7;
      rot += Math.sin(bp) * 0.10;
      dy -= Math.abs(Math.cos(bp)) * 5;
    } else {
      dy -= hop * 11;
      rot += Math.sin(bp * 0.5) * 0.07;
    }
  } else if (st === 'sing' || st === 'dance') {
    const phrase = Math.floor(bp / (Math.PI * 8)) % 4;
    const hop = Math.max(0, Math.sin(bp));
    if (!mcRt.vocalActive && st !== 'dance') {
      rot += Math.sin(bp * 0.5) * 0.035;
      dy -= hop * 2.5;
    } else if (phrase === 1) {
      dx += Math.sin(bp * 0.5) * 8;
      dy -= hop * 7;
      rot += Math.sin(bp * 0.5) * 0.06;
    } else if (phrase === 2) {
      dy -= Math.abs(Math.sin(bp)) * 9;
      rot += Math.sin(bp) * 0.06;
    } else if (phrase === 3) {
      dy -= hop * (mcRt.highNote ? 14 : 9);
      rot += Math.sin(bp * 0.5) * 0.08;
    } else {
      dy -= hop * 5;
      rot += Math.sin(bp * 0.5) * 0.045;
    }
  } else if (st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out') {
    const sw = Math.sin(actor.walkPhase);
    dy -= Math.abs(sw) * 4.5;
    rot += (0.045 + sw * 0.04) * flipX;
  } else if (st === 'climb') {
    const cs = Math.sin(actor.climbPhase);
    dx += cs * 2.6;
    rot += cs * 0.09;
    pivotY = -dispH * 0.5;
  } else if (st === 'drag') {
    pivotY = -dispH * 0.84;
    rot += actor.pendAngle;
    if (mcGetMember(actor.memberId).archetype === 'clingy_crybaby') {
      dx += Math.sin(actor.emoteT * 34) * 1.4;
    }
  } else if (st === 'hurt_sit') {
    dy += dispH * 0.05;
    rot += Math.sin(actor.emoteT * 6) * 0.06;
  } else if (st === 'sit') {
    dy += dispH * 0.02;
    if (info.playing) {
      rot += Math.sin(bp * 0.5) * 0.055;
      dy -= Math.max(0, Math.sin(bp)) * 3.5;
    }
  } else if (st === 'wave' || st === 'greet') {
    rot += Math.sin(actor.wavePhase * 0.5) * 0.05;
  }

  ctx.save();
  ctx.translate(ox + dx, oy + dy + pivotY);
  ctx.rotate(rot);
  ctx.scale(flipX, 1); // 純左右翻轉，絕對保持 1:1 等比！
  ctx.drawImage(img, -dispW * 0.5, -dispH - pivotY, dispW, dispH);

  // 疊加精簡動漫特效（錨定於頭部區域）
  const s = dispH / 152;
  const eyeY = -dispH * 0.68 - pivotY;
  if (actor.blushAmt > 0.1) {
    ctx.save();
    ctx.globalAlpha = mcClamp(actor.blushAmt * 0.72, 0, 0.8);
    for (let side = -1; side <= 1; side += 2) {
      const bx = side * dispW * 0.21;
      const by = eyeY + 8 * s;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, 9 * s);
      g.addColorStop(0, 'rgba(255,112,158,0.55)');
      g.addColorStop(1, 'rgba(255,112,158,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, 9 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (actor.tearAmt > 0.2) {
    ctx.save();
    ctx.globalAlpha = mcClamp(actor.tearAmt * 0.9, 0, 0.95);
    for (let side = -1; side <= 1; side += 2) {
      ctx.fillStyle = 'rgba(136,220,255,0.9)';
      ctx.beginPath();
      ctx.ellipse(side * dispW * 0.24, eyeY + 3 * s, 3.2 * s, 2.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (actor.angerAmt > 0.25) {
    ctx.save();
    ctx.translate(dispW * 0.24, eyeY - 16 * s);
    ctx.scale(s, s);
    ctx.globalAlpha = mcClamp(actor.angerAmt, 0, 0.95);
    ctx.strokeStyle = '#ff576d';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    for (let q = 0; q < 4; q++) {
      ctx.save();
      ctx.rotate(q * Math.PI * 0.5);
      ctx.beginPath();
      ctx.moveTo(2.4, 6.2);
      ctx.quadraticCurveTo(2.4, 2.4, 6.2, 2.4);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  if (actor.sweatAmt > 0.2) {
    ctx.save();
    const slide = (actor.emoteT * 0.85) % 1;
    const sx = dispW * 0.34;
    const sy = eyeY + (-14 + slide * 12) * s;
    ctx.globalAlpha = mcClamp(actor.sweatAmt * 0.9, 0, 0.92);
    ctx.fillStyle = 'rgba(138,216,255,0.92)';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 5.5 * s);
    ctx.bezierCurveTo(sx + 4 * s, sy + 0.4 * s, sx + 3.6 * s, sy + 5 * s, sx, sy + 5 * s);
    ctx.bezierCurveTo(sx - 3.6 * s, sy + 5 * s, sx - 4 * s, sy + 0.4 * s, sx, sy - 5.5 * s);
    ctx.fill();
    ctx.restore();
  }
  if (st === 'hurt_sit' || actor.dizzyAmt > 0.3) {
    ctx.save();
    const oyStar = eyeY - 34 * s;
    for (let k = 0; k < 3; k++) {
      const ang = actor.emoteT * 4.4 + (k * Math.PI * 2) / 3;
      mcDrawStar4(ctx, Math.cos(ang) * 22 * s, oyStar + Math.sin(ang) * 6 * s, 4 * s, k === 1 ? '#ffd0e6' : '#ffe680');
    }
    ctx.restore();
  }
  ctx.restore();
}

// ---------- 建立 DOM 骨架（全掛 document.body，對 #app 0px 零位移） ----------
function mcBuildDom() {
  if (mcDom.root) return;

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
  gearBtn.title = '切換 3D / 2D、匯入 .vrm 老婆、啦啦隊加油與人設設定';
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
  const dropHint = mcEl('div', 'mcDropHint', '放開匯入 .vrm 老婆 ♡');

  // 隱藏 .vrm 檔案選擇器
  const fileInput = document.createElement('input');
  fileInput.id = 'mcVrmFile';
  fileInput.type = 'file';
  fileInput.accept = '.vrm';
  fileInput.hidden = true;
  fileInput.addEventListener('change', () => {
    const f = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (f) mcHandleVrmFileImport(f);
  });

  root.appendChild(fx);
  root.appendChild(bubble);
  root.appendChild(rx);
  root.appendChild(bar);
  root.appendChild(stage);
  root.appendChild(dropHint);
  root.appendChild(fileInput);
  document.body.appendChild(root);

  stage.addEventListener('contextmenu', ev => {
    ev.preventDefault();
    mcOpenPop();
  });

  // 拖放 .vrm 檔案到角色身上即時換老婆！
  let dragDepth = 0;
  root.addEventListener('dragenter', ev => {
    if (!ev.dataTransfer || !ev.dataTransfer.types || !Array.from(ev.dataTransfer.types).includes('Files')) return;
    ev.preventDefault();
    dragDepth++;
    root.classList.add('mc-vrm-drop');
  });
  root.addEventListener('dragover', ev => {
    if (!ev.dataTransfer || !ev.dataTransfer.types || !Array.from(ev.dataTransfer.types).includes('Files')) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'copy';
  });
  root.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) root.classList.remove('mc-vrm-drop');
  });
  root.addEventListener('drop', ev => {
    dragDepth = 0;
    root.classList.remove('mc-vrm-drop');
    if (!ev.dataTransfer || !ev.dataTransfer.files || !ev.dataTransfer.files.length) return;
    ev.preventDefault();
    ev.stopPropagation();
    mcHandleVrmFileImport(ev.dataTransfer.files[0]);
  });

  mcBindPointerInteractions(stage);

  // 縮小圓形頭像鈕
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

  // 2D 隨機夥伴步行串門子容器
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
    actor: mcCreate2DActor('yoha', 0),
    dispH: window.innerWidth <= 700 ? 84 : 112,
    dispW: 78,
    cw: 0,
    ch: 0,
    dpr: 0
  };

  // 控制彈窗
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
  mcDom.dropHint = dropHint;
  mcDom.fileInput = fileInput;
  mcDom.fab = fab;
  mcDom.fabImg = fabImg;
  mcDom.cameo = cameo;
  mcDom.cameoBody = cameoBody;
  mcDom.cameoBub = cameoBub;
  mcDom.cameoFx = cameoFx;
  mcDom.pop = pop;

  // 全域游標追蹤（3D 頭部／眼神追蹤）
  document.addEventListener('pointermove', ev => {
    mcRt.pointerX = ev.clientX;
    mcRt.pointerY = ev.clientY;
    mcRt.pointerAt = Date.now();
  }, { passive: true });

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

// ---------- 建立與切換 3D VRM / 2D 舞台 ----------
function mcSquadSlotHeight(slotIdx) {
  const narrow = window.innerWidth <= 700;
  if (slotIdx === 2) return narrow ? 86 : 118;
  if (slotIdx === 1 || slotIdx === 3) return narrow ? 74 : 102;
  return narrow ? 66 : 92;
}

function mcBuild2DUnit(memberId, slotIdx) {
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
  return {
    unit,
    canvas,
    ctx: canvas.getContext('2d'),
    memberId,
    slotIdx,
    actor: mcCreate2DActor(memberId, slotIdx != null ? slotIdx * 0.65 : 0),
    dispH,
    dispW: Math.round(dispH * 0.72),
    cw: 0,
    ch: 0,
    dpr: 0
  };
}

function mcSquadOrder() {
  const center = mcActiveMemberId();
  const others = MASCOT_ORDER.filter(id => id !== center);
  return [others[0], others[1], center, others[2], others[3]];
}

function mcAssign2DSrc(unitObj, src, lookKey) {
  const actor = unitObj.actor;
  actor.lookKey = lookKey || actor.lookKey;
  if (actor.src === src && actor.imgRec) return;
  actor.src = src;
  actor.dirty = true;
  actor.imgRec = mcGetImage(src, rec => {
    if (actor.src !== src) return;
    if (rec.failed) {
      const m = mcGetMember(unitObj.memberId);
      const def = mcLookObj(m, m.defaultLook);
      if (src !== def.src) mcAssign2DSrc(unitObj, def.src, def.key);
      else if (unitObj.unit) unitObj.unit.classList.add('mc-img-err');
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
  const vrmMode = mcIsVrmMode();

  mcDom.root.style.setProperty('--mc-accent', activeMem.accent);
  mcDom.root.style.setProperty('--mc-glow', activeMem.glow);
  mcDom.root.classList.toggle('mc-vrm', vrmMode);
  mcDom.root.classList.toggle('mc-2d', !vrmMode);
  mcDom.root.classList.toggle('mc-squad', !vrmMode && mcCfg.squadMode);

  if (mcDom.fab && mcDom.fabImg) {
    mcDom.fab.style.setProperty('--mc-accent', activeMem.accent);
    const favSrc = mcLookObj(activeMem, activeMem.defaultLook).src;
    if (mcDom.fabImg.getAttribute('src') !== favSrc) mcDom.fabImg.src = favSrc;
  }

  if (vrmMode) {
    // 3D VRM 透明 WebGL 舞台
    if (!mcVrm.wrap || !mcDom.stage.contains(mcVrm.wrap)) {
      mcDom.stage.textContent = '';
      mcDom.units = [];

      const wrap = mcEl('div', 'mcVrmWrap');
      const aura = mcEl('span', 'mcAura');
      const blush = mcEl('span', 'mcBlush');
      const canvas = document.createElement('canvas');
      canvas.className = 'mcVrmCanvas';
      canvas.setAttribute('aria-hidden', 'true');

      const loadingEl = mcEl('div', 'mcVrmLoading');
      loadingEl.appendChild(mcEl('span', 'mcSpinner'));
      loadingEl.appendChild(mcEl('span', 'mcLoadTxt', '載入 3D 動漫歌姬…'));

      // 傲嬌怒筋 SVG 標記
      const angerEl = mcEl('div', 'mcAnimeMark');
      angerEl.setAttribute('aria-hidden', 'true');
      angerEl.innerHTML = '<svg viewBox="0 0 24 24"><g stroke="#ff576d" stroke-width="2.3" stroke-linecap="round" fill="none"><path d="M9 3 Q9 9 3 9"/><path d="M15 3 Q15 9 21 9"/><path d="M9 21 Q9 15 3 15"/><path d="M15 21 Q15 15 21 15"/></g></svg>';

      // 摔倒頭頂旋轉星星標記
      const hurtEl = mcEl('div', 'mcHurtOrbit');
      hurtEl.setAttribute('aria-hidden', 'true');
      hurtEl.appendChild(mcEl('span', null, '✦'));
      hurtEl.appendChild(mcEl('span', null, '✧'));
      hurtEl.appendChild(mcEl('span', null, '✦'));

      wrap.appendChild(aura);
      wrap.appendChild(blush);
      wrap.appendChild(canvas);
      wrap.appendChild(loadingEl);
      wrap.appendChild(angerEl);
      wrap.appendChild(hurtEl);
      mcDom.stage.appendChild(wrap);

      mcVrm.wrap = wrap;
      mcVrm.canvas = canvas;
      mcVrm.loadingEl = loadingEl;
      mcVrm.angerEl = angerEl;
      mcVrm.hurtEl = hurtEl;

      if (mcVrm.stage) {
        try { mcVrm.stage.dispose(); } catch (_) {}
        mcVrm.stage = null;
        mcVrm.loadedModelId = '';
      }
    }

    if (mcVrm.stage) {
      mcVrm.stage.resize(mcMainDispW(), mcMainDispH());
      mcVrm.stage.setAccent(activeMem.accent);
    }
    if (!mcVrm.stage || mcVrm.loadedModelId !== mcCfg.vrmModelId) {
      mcInitOrSwapVrmModel(mcCfg.vrmModelId, null);
    } else {
      mcSetVrmLoading(false);
    }
    return;
  }

  // 切到 2D 模式時釋放 WebGL Context（0% GPU 佔用）
  if (mcVrm.stage) {
    try { mcVrm.stage.dispose(); } catch (_) {}
    mcVrm.stage = null;
    mcVrm.loadedModelId = '';
  }
  mcVrm.wrap = null;
  mcVrm.canvas = null;

  const desired = mcCfg.squadMode ? mcSquadOrder() : [activeId];
  const needRebuild = mcDom.units.length !== desired.length ||
    mcDom.units.some((u, idx) => u.memberId !== desired[idx]);

  if (needRebuild) {
    mcDom.stage.textContent = '';
    mcDom.units = [];
    for (let i = 0; i < desired.length; i++) {
      const built = mcBuild2DUnit(desired[i], mcCfg.squadMode ? i : null);
      mcDom.stage.appendChild(built.unit);
      mcDom.units.push(built);
    }
  } else {
    for (let i = 0; i < mcDom.units.length; i++) {
      mcDom.units[i].dispH = mcCfg.squadMode ? mcSquadSlotHeight(i) : mcMainDispH();
    }
  }

  const vid = (typeof ktv !== 'undefined' && ktv && ktv.videoId) ? ktv.videoId : '';
  for (let i = 0; i < mcDom.units.length; i++) {
    const u = mcDom.units[i];
    const m = mcGetMember(u.memberId);
    let lookKey = mcResolveLookKey(u.memberId, mcRt.guitarOn, mcRt.highNote, mcRt.effBpm, mcRt.playing, vid);
    if (!mcCfg.squadMode && mcMain.perchTarget && mcMain.perchTarget.kind === 'cd' &&
        (!mcCfg.looks[u.memberId] || mcCfg.looks[u.memberId] === 'auto')) {
      lookKey = m.guitarLook;
    }
    const look = mcLookObj(m, lookKey);
    mcAssign2DSrc(u, look.src, look.key);
    mcRt.activeLookByMember[u.memberId] = lookKey;
  }

  if (mcCfg.squadMode && (mcMain.perchTarget || mcMain.climbTarget || mcMain.state === 'climb')) {
    mcMain.perchTarget = null;
    mcMain.climbTarget = null;
    if (mcMain.y < mcFloorY() - 6) mcEnterState('fall');
    else mcEnterState(mcRt.playing ? 'sing' : 'idle');
  }
}

// ---------- 棲息目標偵測（嚴格保證 sitY >= dispH + 12px，絕不切頭！） ----------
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

function mcHasPerchHeadroom(sitY) {
  return sitY >= mcMainDispH() + 12;
}

function mcResolveTargetRect(tInfo) {
  if (!tInfo) return null;
  const node = tInfo.id ? document.getElementById(tInfo.id)
    : (tInfo.selector ? document.querySelector(tInfo.selector) : null);
  const minW = tInfo.kind === 'cd' ? 52 : 80;
  const minH = tInfo.kind === 'cd' ? 52 : 24;
  return mcIsVisibleRect(node, minW, minH);
}

function mcFindClimbTarget(preferKind, excludeId) {
  const checkCd = () => {
    const cdIds = ['lmDisc', 'ytCdDisc'];
    for (let i = 0; i < cdIds.length; i++) {
      if (excludeId && cdIds[i] === excludeId) continue;
      const r = mcIsVisibleRect(document.getElementById(cdIds[i]), 52, 52);
      if (r && mcHasPerchHeadroom(r.top + 14)) {
        return { kind: 'cd', id: cdIds[i], selector: '', rect: r };
      }
    }
    const cov = document.querySelector('.lm-cov');
    const rc = mcIsVisibleRect(cov, 52, 52);
    if (rc && excludeId !== '.lm-cov' && mcHasPerchHeadroom(rc.top + 14)) {
      return { kind: 'cd', id: '', selector: '.lm-cov', rect: rc };
    }
    return null;
  };
  const checkHomeCard = () => {
    const cardIds = ['homeHeroCard', 'miniDock'];
    for (let i = 0; i < cardIds.length; i++) {
      if (excludeId && cardIds[i] === excludeId) continue;
      const r = mcIsVisibleRect(document.getElementById(cardIds[i]), 100, 36);
      if (r && mcHasPerchHeadroom(r.top + 10)) {
        return { kind: 'card', id: cardIds[i], selector: '', rect: r };
      }
    }
    return null;
  };

  if (preferKind === 'cd') return checkCd();
  if (preferKind === 'card') return checkHomeCard();
  if (mcIsHomeState()) return checkHomeCard() || checkCd();
  return checkCd() || checkHomeCard();
}

function mcComputeTargetAnchors(tInfo, r, curX) {
  const halfW = mcMainHalfW();
  const vw = window.innerWidth;
  const minSitY = mcMainDispH() + 12;

  const leftEdgeX = r.left - halfW * 0.25;
  const rightEdgeX = r.right + halfW * 0.25;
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

  const sitX = mcClamp(r.left + r.width * 0.5, halfW + 10, vw - halfW - 10);
  const rawSitY = tInfo.kind === 'cd' ? (r.top + 14) : (r.top + 10);
  const sitY = Math.max(minSitY, rawSitY);
  return { climbX, sitX, sitY };
}

// ---------- 主角色狀態切換與行動 ----------
function mcScheduleNextRoam() {
  const m = mcGetMember(mcActiveMemberId());
  const nextAt = Date.now() + Math.round(mcRand(m.phys.roamMinS, m.phys.roamMaxS) * 1000);
  mcMain.nextRoamAt = Math.max(nextAt, mcRt.bootGraceUntil);
}

function mcEnterState(nextState) {
  mcMain.state = nextState;
  mcMain.stateT = 0;
  if (mcDom.root) {
    mcDom.root.classList.toggle('mc-air', nextState === 'fall' || nextState === 'drag' || nextState === 'vault' || nextState === 'slip_fail');
    mcDom.root.classList.toggle('mc-climb', nextState === 'climb');
    mcDom.root.classList.toggle('mc-cheer', nextState === 'cheer');
    mcDom.root.classList.toggle('mc-perched', !!mcMain.perchTarget);
  }
}

function mcTriggerCheer(durationMs, customLine) {
  if (!mcCfg.enabled || mcCfg.minimized) return;
  const m = mcGetMember(mcActiveMemberId());
  mcRt.lastActiveAt = Date.now();
  if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
  if (mcMain.perchTarget) mcHopOffPerch(true);
  mcMain.climbTarget = null;
  mcRt.danceUntil = 0;
  mcRt.cheerUntil = Date.now() + (durationMs || 12000);
  mcEnterState('cheer');
  mcSpawnParticles(mcDom.fx, 'star', 4);
  mcSpawnParticles(mcDom.fx, 'heart', 3);
  mcSay(customLine || mcPick(m.cheer), 3200);
  mcShowRx('happy', 2600);
}

function mcTriggerDance(durationMs) {
  if (!mcCfg.enabled || mcCfg.minimized) return;
  const m = mcGetMember(mcActiveMemberId());
  mcRt.lastActiveAt = Date.now();
  if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
  if (mcMain.perchTarget) mcHopOffPerch(true);
  mcMain.climbTarget = null;
  mcRt.cheerUntil = 0;
  mcRt.danceUntil = Date.now() + (durationMs || 14000);
  mcEnterState('dance');
  mcSpawnParticles(mcDom.fx, 'note', 4);
  mcSay(mcPick(m.dance), 3000);
}

function mcStartWalkTo(targetX, silent) {
  if (!mcIsVrmMode() && mcCfg.squadMode) return;
  const halfW = mcMainHalfW();
  const clamped = mcClamp(targetX, halfW + 10, Math.max(halfW + 10, window.innerWidth - halfW - 10));
  if (mcMain.perchTarget) {
    mcHopOffPerch(true);
    return;
  }
  mcRt.cheerUntil = 0;
  mcRt.danceUntil = 0;
  mcMain.climbTarget = null;
  mcMain.walkTargetX = clamped;
  mcMain.facing = clamped >= mcMain.x ? 1 : -1;
  mcEnterState('walk');
  mcRt.lastActiveAt = Date.now();
  if (!silent) {
    const m = mcGetMember(mcActiveMemberId());
    if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
    mcSay(m.archetype === 'sleepy' ? '慢慢走過去喔…' : '散步去囉♪', 2000);
  }
}

function mcTriggerClimb(manual, preferKind) {
  if (!mcCfg.enabled || mcCfg.minimized) return false;
  if (!mcIsVrmMode() && mcCfg.squadMode) {
    if (manual) mcToast('5 人同台模式無法爬牆，請先切回單人喔～');
    return false;
  }

  const curId = mcMain.perchTarget ? (mcMain.perchTarget.id || mcMain.perchTarget.selector) : '';
  const target = mcFindClimbTarget(preferKind, manual ? curId : '');
  if (!target) {
    if (mcMain.perchTarget && manual) {
      mcHopOffPerch(false);
      return true;
    }
    if (manual) mcToast('目前畫面沒有足夠頂部空間的卡片或黑膠 CD 可爬喔～');
    return false;
  }

  if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
  mcRt.lastActiveAt = Date.now();
  mcRt.cheerUntil = 0;
  mcRt.danceUntil = 0;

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
  const slipChance = m.phys.slipChance * (manual ? 0.65 : 1.0);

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

  if (mcMain.state !== 'fall') {
    mcMain.facing = anchors.climbX >= mcMain.x ? 1 : -1;
    mcEnterState('walk_to_target');
    if (manual) {
      mcSay(target.kind === 'cd' ? '走去爬黑膠 CD 囉♪' : '走去爬封面卡片囉♪', 2200);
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
  if (!silent) mcSay(mcPick(m.hopDown), 2000);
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
  mcRt.petT = 0.44;
  if (mcVrm.wrap) {
    mcVrm.wrap.classList.add('mc-blush');
    setTimeout(() => { if (mcVrm.wrap) mcVrm.wrap.classList.remove('mc-blush'); }, 900);
  }
  const u = mcDom.units[0];
  if (u) {
    u.actor.petT = 0.44;
    u.unit.classList.add('mc-blush');
    setTimeout(() => { if (u.unit) u.unit.classList.remove('mc-blush'); }, 900);
  }
  mcSpawnParticles(mcDom.fx, 'heart', m.archetype === 'tsundere' ? 1 : 4);
  if (m.archetype === 'ojousama' || m.archetype === 'genki') mcSpawnParticles(mcDom.fx, 'star', 2);
  mcSay(mcPick(m.comfort), 2800);
  mcShowRx('happy', 2200);
  mcEnterState(mcRt.playing ? 'sing' : 'idle');
  mcScheduleNextRoam();
}

// ---------- 拖曳、摸頭搓揉、點一下、雙擊互動 ----------
function mcBindPointerInteractions(stageEl) {
  stageEl.addEventListener('pointermove', ev => {
    if (mcRt.drag || ev.buttons !== 0 || (!mcIsVrmMode() && mcCfg.squadMode)) return;
    if (mcMain.state === 'climb' || mcMain.state === 'fall' || mcMain.state === 'slip_fail' || mcMain.state === 'vault') return;

    const r = stageEl.getBoundingClientRect();
    if (ev.clientY < r.top - 8 || ev.clientY > r.top + r.height * 0.50) return;

    const now = Date.now();
    const dx = ev.clientX - mcRt.rub.lastX;
    if (Math.abs(dx) < 6) return;
    const dir = dx > 0 ? 1 : -1;
    mcRt.rub.lastX = ev.clientX;

    if (mcRt.rub.lastDir !== 0 && dir !== mcRt.rub.lastDir) {
      mcRt.rub.flips.push(now);
      while (mcRt.rub.flips.length && now - mcRt.rub.flips[0] > 850) mcRt.rub.flips.shift();
      if (mcRt.rub.flips.length >= 2) {
        mcRt.rub.activeUntil = now + 540;
        mcRt.lastActiveAt = now;
        if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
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
      if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
      mcRt.cheerUntil = 0;
      mcRt.danceUntil = 0;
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

    const dispH = mcMainDispH();
    const halfW = mcMainHalfW();
    mcMain.x = mcClamp(ev.clientX, halfW + 4, window.innerWidth - halfW - 4);
    mcMain.y = mcClamp(ev.clientY + dispH * 0.78, dispH * 0.68, window.innerHeight - 6);
    mcMain.vx = d.vx;
    mcMain.vy = d.vy;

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

    const now = Date.now();
    const isDouble = (now - mcRt.lastTapAt) < 300;
    mcRt.lastTapAt = isDouble ? 0 : now;
    if (isDouble) mcOnDoubleClick();
    else mcOnSingleClick(d.targetUnit, ev.pointerType === 'touch');
  }

  stageEl.addEventListener('pointerup', mcEndDrag);
  stageEl.addEventListener('pointercancel', mcEndDrag);
}

function mcOnSingleClick(unitEl, isTouch) {
  mcRt.lastActiveAt = Date.now();
  if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
  if (mcMain.state === 'climb') { mcTriggerSlip(true); return; }
  if (mcMain.state === 'hurt_sit') { mcComfortFromHurt(); return; }

  const uObj = (unitEl && mcDom.units.find(u => u.unit === unitEl)) || mcDom.units[0];
  const memId = uObj ? uObj.memberId : mcActiveMemberId();
  const m = mcGetMember(memId);

  mcRt.petT = 0.44;
  if (mcVrm.wrap) {
    mcVrm.wrap.classList.add('mc-blush');
    setTimeout(() => { if (mcVrm.wrap) mcVrm.wrap.classList.remove('mc-blush'); }, 760);
  }
  if (uObj) {
    uObj.actor.petT = 0.44;
    uObj.unit.classList.add('mc-blush');
    setTimeout(() => { if (uObj.unit) uObj.unit.classList.remove('mc-blush'); }, 760);
  }

  mcSpawnParticles(mcDom.fx, 'heart', m.archetype === 'tsundere' ? 1 : 3);
  if (m.archetype === 'ojousama') mcSpawnParticles(mcDom.fx, 'star', 2);
  mcSay(mcPick(m.pet), 2500);
  if (mcIsVrmMode() || !mcCfg.squadMode) mcShowRx('happy', 1900);

  if (mcMain.perchTarget) mcMain.perchTarget.stayUntil = Date.now() + 22000;

  if (isTouch && mcDom.root) {
    mcDom.root.classList.add('mc-touch-bar');
    clearTimeout(mcRt.touchBarTimer);
    mcRt.touchBarTimer = setTimeout(() => {
      if (mcDom.root) mcDom.root.classList.remove('mc-touch-bar');
    }, 3600);
  }
}

function mcOnDoubleClick() {
  if (mcMain.perchTarget) { mcHopOffPerch(false); return; }
  if (mcMain.state === 'climb') { mcTriggerSlip(true); return; }
  if (mcMain.state === 'hurt_sit') { mcComfortFromHurt(); return; }

  const m = mcGetMember(mcActiveMemberId());
  mcRt.spinT = 0.52;
  for (let i = 0; i < mcDom.units.length; i++) mcDom.units[i].actor.spinT = 0.50;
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
  const hardFall = (mcIsVrmMode() || !mcCfg.squadMode) && checkHurt &&
    (mcMain.fromSlip || dropDist > 165 || impactVy > 560);

  mcSpawnParticles(mcDom.fx, 'dust', 2);
  mcRt.landT = 0.24;
  for (let i = 0; i < mcDom.units.length; i++) mcDom.units[i].actor.landT = 0.24;
  mcMain.vx = 0;
  mcMain.vy = 0;

  if (hardFall) {
    const m = mcGetMember(mcActiveMemberId());
    mcMain.fromSlip = false;
    mcMain.hurtDuration = 3.6;
    mcEnterState('hurt_sit');
    mcSay(mcPick(m.hurt), 3200);
    mcShowRx('shock', 2400);
    return;
  }

  mcMain.fromSlip = false;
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

  // 啦啦隊／跳舞限時狀態到期自動切回 sing 或 idle
  if (mcMain.state === 'cheer' && mcRt.cheerUntil > 0 && now >= mcRt.cheerUntil) {
    mcRt.cheerUntil = 0;
    mcEnterState(mcRt.playing ? 'sing' : 'idle');
    mcScheduleNextRoam();
  } else if (mcMain.state === 'dance' && mcRt.danceUntil > 0 && now >= mcRt.danceUntil) {
    mcRt.danceUntil = 0;
    mcEnterState(mcRt.playing ? 'sing' : 'idle');
    mcScheduleNextRoam();
  }

  // 播放音樂時自動切入跟拍演唱編舞
  if (mcRt.playing && mcMain.state === 'idle') {
    mcEnterState('sing');
  } else if (!mcRt.playing && mcMain.state === 'sing') {
    mcEnterState('idle');
    mcScheduleNextRoam();
  }

  if (mcMain.state === 'idle') {
    mcMain.y = mcLerp(mcMain.y, floorY, Math.min(1, dt * 14));
    mcMain.x = mcClamp(mcMain.x, minX, maxX);
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcCfg.autoRoam && (mcIsVrmMode() || !mcCfg.squadMode) && !mcRt.reducedMotion &&
        !mcRt.playing && !mcRt.sleepy && now >= mcRt.bootGraceUntil && now >= mcMain.nextRoamAt) {
      mcRunAutonomousAction(now);
    }
  } else if (mcMain.state === 'sing' || mcMain.state === 'cheer' || mcMain.state === 'dance') {
    mcMain.y = mcLerp(mcMain.y, floorY, Math.min(1, dt * 14));
    mcMain.x = mcClamp(mcMain.x, minX, maxX);
    mcMain.vx = 0;
    mcMain.vy = 0;
  } else if (mcMain.state === 'wave') {
    mcMain.y = mcLerp(mcMain.y, floorY, Math.min(1, dt * 14));
    if (mcMain.stateT >= 2.2) {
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
    if (!ct || !r || !mcHasPerchHeadroom(ct.kind === 'cd' ? r.top + 14 : r.top + 10)) {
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

    if (ct.willSlip && totalClimb > 110 && prog >= ct.slipProg) {
      mcTriggerSlip(false);
      return;
    }

    const climbSpd = m.phys.climbSpeed;
    mcMain.vy = -climbSpd;
    mcMain.y -= climbSpd * dt;

    if (mcMain.y <= goalY) {
      mcMain.y = goalY;
      mcMain.vy = 0;
      mcMain.vaultFrom = {
        x: mcMain.x,
        y: mcMain.y,
        tx: ct.sitX,
        ty: ct.sitY,
        peakY: Math.max(mcMainDispH() + 4, Math.min(mcMain.y, ct.sitY) - 22)
      };
      mcEnterState('vault');
    }
  } else if (mcMain.state === 'slip_fail') {
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcMain.stateT >= 0.28) {
      mcMain.vx = -mcMain.facing * mcRand(55, 95);
      mcMain.vy = -85;
      mcMain.fallStartY = mcMain.y;
      mcMain.fromSlip = true;
      mcEnterState('fall');
    }
  } else if (mcMain.state === 'vault') {
    const ct = mcMain.climbTarget;
    const vf = mcMain.vaultFrom;
    if (!ct || !vf) { mcEnterState('fall'); return; }
    const p = mcClamp(mcMain.stateT / 0.36, 0, 1);
    mcMain.x = mcLerp(vf.x, vf.tx, p);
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
      mcRt.landT = 0.20;
      mcSpawnParticles(mcDom.fx, 'note', 2);
      mcSay(mcPick(ct.kind === 'cd' ? m.sitCd : m.sitCard), 3000);
    }
  } else if (mcMain.state === 'sit') {
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcMain.perchTarget) {
      const r = mcResolveTargetRect(mcMain.perchTarget);
      if (!r || !mcHasPerchHeadroom(mcMain.perchTarget.kind === 'cd' ? r.top + 14 : r.top + 10)) {
        mcHopOffPerch(true);
        return;
      }
      const anchors = mcComputeTargetAnchors(mcMain.perchTarget, r, mcMain.x);
      mcMain.x = mcLerp(mcMain.x, anchors.sitX, Math.min(1, dt * 10));
      mcMain.y = mcLerp(mcMain.y, anchors.sitY, Math.min(1, dt * 10));
      if (now >= mcMain.perchTarget.stayUntil) mcHopOffPerch(false);
    } else {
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

    if (mcMain.x < minX) {
      mcMain.x = minX;
      mcMain.vx = Math.abs(mcMain.vx) * 0.45;
    } else if (mcMain.x > maxX) {
      mcMain.x = maxX;
      mcMain.vx = -Math.abs(mcMain.vx) * 0.45;
    }

    // 往下掉時若落在有足夠頂部空間的 CD 或卡片頂緣，順勢坐穩
    if ((mcIsVrmMode() || !mcCfg.squadMode) && !mcMain.fromSlip && mcMain.vy > 0) {
      const catchKinds = ['cd', 'card'];
      for (let k = 0; k < catchKinds.length; k++) {
        const cand = mcFindClimbTarget(catchKinds[k]);
        if (!cand) continue;
        const r = cand.rect;
        const surfY = cand.kind === 'cd' ? r.top + 14 : r.top + 10;
        if (mcHasPerchHeadroom(surfY) && mcMain.x >= r.left - 12 && mcMain.x <= r.right + 12 &&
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
          mcSpawnParticles(mcDom.fx, 'note', 2);
          mcSay(mcPick(cand.kind === 'cd' ? m.sitCd : m.sitCard), 2600);
          return;
        }
      }
    }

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

  if (roll < 0.18 && (now - mcRt.lastPerchEndAt > 45000)) {
    if (mcTriggerClimb(false)) return;
  }
  if (roll < 0.40) {
    mcMain.sitDuration = mcRand(8, 14);
    mcEnterState('sit');
    if (Math.random() < 0.50) mcSay(mcPick(m.sitFloor), 2400);
    return;
  }
  if (roll < 0.56) {
    mcEnterState('wave');
    mcSpawnParticles(mcDom.fx, 'note', 1);
    return;
  }
  const halfW = mcMainHalfW();
  const minX = halfW + 18;
  const maxX = Math.max(minX, window.innerWidth - halfW - 18);
  let targetX;
  if (m.phys.cursorDrift && (now - mcRt.pointerAt) < 5000 && Math.abs(mcRt.pointerX - mcMain.x) > 90) {
    targetX = mcClamp(mcRt.pointerX + (mcMain.x > mcRt.pointerX ? 60 : -60), minX, maxX);
  } else {
    const step = mcRand(140, 320) * (Math.random() < 0.5 ? -1 : 1);
    targetX = mcClamp(mcMain.x + step, minX, maxX);
    if (Math.abs(targetX - mcMain.x) < 65) {
      targetX = mcMain.x > window.innerWidth * 0.5 ? minX + mcRand(40, 140) : maxX - mcRand(40, 140);
    }
  }
  mcStartWalkTo(targetX, true);
}

// ---------- 套用主角色 DOM 座標與邊緣氣泡避讓 ----------
function mcSyncMainDomPosition() {
  if (!mcDom.root) return;
  const stageH = mcDom.stage.offsetHeight || mcMainDispH();
  const stageW = mcDom.stage.offsetWidth || mcMainDispW();
  const left = Math.round(mcMain.x - stageW * 0.5);
  const top = Math.max(8, Math.round(mcMain.y - stageH)); // 嚴格不裁切頭頂

  if (left !== mcMain.domX || top !== mcMain.domY) {
    mcMain.domX = left;
    mcMain.domY = top;
    mcDom.root.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
  }

  mcDom.root.classList.toggle('mc-edge-top', top < 56);
  mcDom.root.classList.toggle('mc-edge-left', left < 120);
  mcDom.root.classList.toggle('mc-edge-right', (left + stageW) > window.innerWidth - 120);
}

// ---------- 2D 夥伴步行串門子 ----------
function mcScheduleNextCameo() {
  clearTimeout(mcRt.cameoSchedTimer);
  if (!mcCfg.enabled || !mcCfg.cameoOn || mcIsVrmMode() || mcCfg.squadMode || mcCfg.minimized || document.hidden) return;
  const waitMs = 75000 + Math.floor(Math.random() * 75000);
  mcRt.cameoSchedTimer = setTimeout(() => mcTriggerCameo(false), waitMs);
}

function mcTriggerCameo(force, customLine) {
  if (!mcDom.cameo || !mcCfg.enabled || mcCfg.minimized || mcIsVrmMode() || mcCfg.squadMode) return;
  if (!force && (!mcCfg.cameoOn || document.hidden)) return;
  const now = Date.now();
  if (!force && (mcCameoSt.active || now - mcRt.lastCameoEndAt < 45000)) {
    mcScheduleNextCameo();
    return;
  }

  const mainId = mcActiveMemberId();
  let pool = MASCOT_ORDER.filter(id => id !== mainId);
  if (pool.length > 1 && mcRt.lastCameoMember) pool = pool.filter(id => id !== mcRt.lastCameoMember);
  const pickId = mcPick(pool);
  const m = mcGetMember(pickId);
  const lookKey = mcRt.guitarOn ? m.guitarLook : m.defaultLook;
  const look = mcLookObj(m, lookKey);

  const fromLeft = mcMain.x > window.innerWidth * 0.48;
  const startX = fromLeft ? -56 : window.innerWidth + 56;
  let stopX = fromLeft
    ? Math.min(mcMain.x - 120, Math.max(76, window.innerWidth * mcRand(0.16, 0.34)))
    : Math.max(mcMain.x + 120, Math.min(window.innerWidth - 76, window.innerWidth * mcRand(0.66, 0.84)));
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
  u.dispH = window.innerWidth <= 700 ? 84 : 112;
  mcAssign2DSrc(u, look.src, look.key);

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
      mcCameoSt.exitX = mcCameoSt.x < window.innerWidth * 0.5 ? -64 : window.innerWidth + 64;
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
    playing: mcRt.playing && mcCameoSt.state === 'greet',
    sleepy: false,
    rubbing: false,
    dizzy: false,
    vx,
    dragAx: 0,
    facing: mcCameoSt.facing
  };
  mcStep2DActor(u.actor, dt, cameoInfo);
  mcRender2DUnit(u, cameoInfo, false);
}

// ---------- 統一 RAF 驅動迴圈（背景／縮小／停用完全 0% GPU/CPU） ----------
function mcTick(ts) {
  mcRt.rafId = 0;
  if (!mcCfg.enabled || mcCfg.minimized || document.hidden) return;

  const dt = mcRt.lastTs ? mcClamp((ts - mcRt.lastTs) / 1000, 0.001, 0.05) : 0.016;
  mcRt.lastTs = ts;
  const now = Date.now();

  // 節拍推進（播放音樂、啦啦隊加油或偶像跳舞皆以即時 BPM 推進！）
  if (mcRt.playing || mcMain.state === 'cheer' || mcMain.state === 'dance') {
    mcRt.beatPhase += dt * (mcRt.effBpm / 60) * Math.PI * 2;
  }
  if (mcRt.speakingT > 0) mcRt.speakingT = Math.max(0, mcRt.speakingT - dt);
  if (mcRt.petT > 0) mcRt.petT = Math.max(0, mcRt.petT - dt);
  if (mcRt.spinT > 0) mcRt.spinT = Math.max(0, mcRt.spinT - dt);
  if (mcRt.landT > 0) mcRt.landT = Math.max(0, mcRt.landT - dt);

  mcStepMainPhysics(dt, now);
  mcSyncMainDomPosition();

  const m = mcGetMember(mcActiveMemberId());
  const arch = m.archetype;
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

  // 更新 3D 共享狀態（視線追蹤、單擺、動作循環相位）
  const headScreenX = mcMain.x;
  const headScreenY = mcMain.y - mcMainDispH() * 0.72;
  let tGazeX = 0;
  let tGazeY = 0;
  if ((now - mcRt.pointerAt) < 4200 && !mcRt.sleepy && mcMain.state !== 'climb' && mcMain.state !== 'hurt_sit') {
    const dx = mcRt.pointerX - headScreenX;
    const dy = mcRt.pointerY - headScreenY;
    const dist = Math.hypot(dx, dy);
    if (dist < 420 && dist > 2) {
      const falloff = 1 - mcSmoothstep(240, 420, dist);
      tGazeX = mcClamp(dx / 180, -1, 1) * falloff;
      tGazeY = mcClamp(dy / 180, -0.85, 0.85) * falloff;
    }
  }
  const gAlpha = Math.min(1, dt * 8);
  mcRt.gazeX = mcLerp(mcRt.gazeX, tGazeX, gAlpha);
  mcRt.gazeY = mcLerp(mcRt.gazeY, tGazeY, gAlpha);

  if (mcMain.state === 'drag') {
    const torque = mcClamp(-dragAx * 0.025, -0.52, 0.52);
    const acc = torque * m.phys.pendStiff - m.phys.pendStiff * mcRt.pendAngle - m.phys.pendDamp * mcRt.pendVel;
    mcRt.pendVel += acc * dt;
    mcRt.pendAngle = mcClamp(mcRt.pendAngle + mcRt.pendVel * dt, -0.52, 0.52);
  } else {
    mcRt.pendAngle = mcLerp(mcRt.pendAngle, 0, Math.min(1, dt * 10));
    mcRt.pendVel *= Math.exp(-dt * 10);
  }

  if (mcMain.state === 'walk' || mcMain.state === 'walk_to_target') mcRt.walkPhase += dt * 9.5;
  if (mcMain.state === 'climb') mcRt.climbPhase += dt * 8.6;
  if (mcMain.state === 'sit' || mcMain.state === 'hurt_sit') mcRt.kickPhase += dt * (arch === 'sleepy' ? 2.2 : 3.6);

  if (mcIsVrmMode()) {
    // 3D 動漫標記（傲嬌怒筋 / 摔倒頭頂痛痛星 / 抱滑鼠哭哭飛淚 / 啦啦隊閃耀粒子）
    if (mcVrm.angerEl) {
      mcVrm.angerEl.classList.toggle('show', arch === 'tsundere' && (mcMain.state === 'drag' || mcMain.state === 'hurt_sit'));
    }
    if (mcVrm.hurtEl) {
      mcVrm.hurtEl.classList.toggle('show', mcMain.state === 'hurt_sit' || isDizzy);
    }
    if (mcMain.state === 'drag' && arch === 'clingy_crybaby') {
      mcVrm.tearCooldown -= dt;
      if (mcVrm.tearCooldown <= 0) {
        mcVrm.tearCooldown = 0.24;
        mcSpawnParticles(mcDom.fx, 'tear', 2);
      }
    }
    if (mcMain.state === 'cheer') {
      mcVrm.cheerFxCooldown -= dt;
      if (mcVrm.cheerFxCooldown <= 0) {
        mcVrm.cheerFxCooldown = 1.15;
        mcSpawnParticles(mcDom.fx, Math.random() < 0.5 ? 'star' : 'heart', 2);
      }
    }

    if (mcVrm.stage) {
      mcVrm.stage.renderFrame(dt, {
        state: mcMain.state,
        stateT: mcMain.stateT,
        archetype: arch,
        playing: mcRt.playing,
        guitarOn: mcRt.guitarOn,
        vocalActive: mcRt.vocalActive,
        highNote: mcRt.highNote,
        rms: mcRt.rms,
        sleepy: mcRt.sleepy,
        rubbing: isRubbing,
        dizzy: isDizzy,
        beatPhase: mcRt.beatPhase,
        speakingT: mcRt.speakingT,
        facing: mcMain.facing,
        gazeX: mcRt.gazeX,
        gazeY: mcRt.gazeY,
        pendAngle: mcRt.pendAngle,
        walkPhase: mcRt.walkPhase,
        climbPhase: mcRt.climbPhase,
        kickPhase: mcRt.kickPhase,
        petT: mcRt.petT,
        spinT: mcRt.spinT
      });
    }
  } else {
    // 零變形 1:1 2D 輕量渲染
    const mainUnits = mcDom.units;
    for (let i = 0; i < mainUnits.length; i++) {
      const u = mainUnits[i];
      const info = {
        state: mcMain.state,
        playing: mcRt.playing,
        sleepy: mcRt.sleepy,
        rubbing: isRubbing,
        dizzy: isDizzy,
        vx: mcMain.vx,
        dragAx,
        facing: mcCfg.squadMode ? 1 : mcMain.facing
      };
      mcStep2DActor(u.actor, dt, info);
      mcRender2DUnit(u, info, false);
    }
    if (mcCameoSt.active) mcStepCameo(dt, now);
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
  const pw = mcDom.pop.offsetWidth || 296;
  const ph = mcDom.pop.offsetHeight || 420;
  let left = r.right - pw;
  if (left < 10) left = 10;
  if (left + pw > window.innerWidth - 10) left = window.innerWidth - pw - 10;
  let top = r.top - ph - 10;
  if (top < 12) top = Math.min(window.innerHeight - ph - 12, r.bottom + 10);
  if (top < 12) top = 12;
  mcDom.pop.style.left = Math.round(left) + 'px';
  mcDom.pop.style.top = Math.round(top) + 'px';
}

function mcSetRenderMode(mode) {
  const next = mode === '2d' ? '2d' : 'vrm';
  if (mcCfg.renderMode === next && (next === '2d' || !mcVrm.failed)) return;
  mcCfg.renderMode = next;
  if (next === 'vrm') {
    mcVrm.failed = false;
    mcCfg.squadMode = false;
    mcHideCameo(true);
  }
  mcSaveCfg();
  mcRenderStage(true);
  mcMain.x = mcClamp(mcMain.x, mcMainHalfW() + 10, Math.max(mcMainHalfW() + 10, window.innerWidth - mcMainHalfW() - 10));
  if (!mcMain.perchTarget) mcMain.y = mcFloorY();
  mcSyncMainDomPosition();
  if (mcRt.popOpen) {
    mcRenderPop();
    mcPositionPop();
  }
  mcSay(next === 'vrm' ? '3D 動漫模式啟動♪' : '切換為 2D 零變形模式♪', 2400);
}

function mcSelectVrmModel(modelId) {
  mcCfg.vrmModelId = modelId;
  mcCfg.renderMode = 'vrm';
  mcVrm.failed = false;
  mcSaveCfg();
  mcRenderStage(false);
  mcInitOrSwapVrmModel(modelId, null);
  if (mcRt.popOpen) mcRenderPop();
  mcSay(mcPick(mcGetMember(mcActiveMemberId()).greet), 2600);
}

function mcRenderPop() {
  if (!mcDom.pop) return;
  const pop = mcDom.pop;
  pop.textContent = '';

  const dailyId = mcDailyMemberId();
  const activeId = mcActiveMemberId();
  const activeMem = mcGetMember(activeId);
  const vrmMode = mcIsVrmMode();
  pop.style.setProperty('--mc-accent', activeMem.accent);

  // Header
  const head = mcEl('div', 'mcPopHead');
  const tw = mcEl('div', 'mcPopTitleWrap');
  const titleTxt = vrmMode
    ? mcVrmModelLabel(mcCfg.vrmModelId)
    : (mcCfg.squadMode ? '5 人迷你演唱會' : activeMem.name + ' · ' + activeMem.title);
  const subTxt = vrmMode
    ? '3D VRM 動漫引擎 · 性格：' + activeMem.title
    : '2D 輕量零變形（今日值班：' + mcGetMember(dailyId).name + '）';
  tw.appendChild(mcEl('div', 'mcPopTitle', titleTxt));
  tw.appendChild(mcEl('div', 'mcPopSub', subTxt));
  const closeBtn = mcEl('button', 'mcPopClose', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '關閉');
  closeBtn.onclick = mcClosePop;
  head.appendChild(tw);
  head.appendChild(closeBtn);
  pop.appendChild(head);

  // Section 0: 顯示引擎切換（3D VRM / 2D 輕量）
  const s0 = mcEl('div', 'mcSec');
  const s0h = mcEl('div', 'mcSecHead');
  s0h.appendChild(mcEl('span', null, '顯示引擎'));
  s0h.appendChild(mcEl('span', null, vrmMode ? '即時跟唱嘴型＋3D 編舞' : '1:1 零變形原畫'));
  s0.appendChild(s0h);
  const engRow = mcEl('div', 'mcModeRow');
  const bVrm = mcEl('button', 'mcPill' + (vrmMode ? ' on' : ''), '3D 動漫 (VRM)');
  bVrm.type = 'button';
  bVrm.onclick = () => mcSetRenderMode('vrm');
  const b2d = mcEl('button', 'mcPill' + (!vrmMode ? ' on' : ''), '2D 輕量 (零變形)');
  b2d.type = 'button';
  b2d.onclick = () => mcSetRenderMode('2d');
  engRow.appendChild(bVrm);
  engRow.appendChild(b2d);
  s0.appendChild(engRow);
  pop.appendChild(s0);

  if (vrmMode) {
    // Section 1 (3D): 內建與自訂 .vrm 模型庫
    const sVrm = mcEl('div', 'mcSec');
    const sVh = mcEl('div', 'mcSecHead');
    sVh.appendChild(mcEl('span', null, '3D 動漫模型（.vrm）'));
    sVh.appendChild(mcEl('span', null, '拖放即匯入'));
    sVrm.appendChild(sVh);

    const vList = mcEl('div', 'mcVrmList');
    for (let i = 0; i < mcVrm.builtinList.length; i++) {
      const bm = mcVrm.builtinList[i];
      const item = mcEl('div', 'mcVrmItem' + (mcCfg.vrmModelId === bm.id ? ' on' : ''));
      const btn = mcEl('button', 'mcVrmPick', bm.label);
      btn.type = 'button';
      btn.title = bm.subtitle || bm.label;
      btn.onclick = () => mcSelectVrmModel(bm.id);
      item.appendChild(btn);
      vList.appendChild(item);
    }
    for (let i = 0; i < mcVrm.customList.length; i++) {
      const cm = mcVrm.customList[i];
      const item = mcEl('div', 'mcVrmItem' + (mcCfg.vrmModelId === cm.id ? ' on' : ''));
      const btn = mcEl('button', 'mcVrmPick', cm.name);
      btn.type = 'button';
      btn.onclick = () => mcSelectVrmModel(cm.id);
      const del = mcEl('button', 'mcVrmDel', '×');
      del.type = 'button';
      del.title = '移除此自訂模型';
      del.onclick = ev => {
        ev.stopPropagation();
        mcEnsureVrmModule().then(async mod => {
          await mod.vrmDbDelete(cm.id);
          mcVrm.customList = await mod.vrmDbList();
          if (mcCfg.vrmModelId === cm.id) {
            mcSelectVrmModel(mcVrm.builtinList[0].id);
          } else if (mcRt.popOpen) {
            mcRenderPop();
          }
        });
      };
      item.appendChild(btn);
      item.appendChild(del);
      vList.appendChild(item);
    }
    sVrm.appendChild(vList);

    const impBtn = mcEl('button', 'mcImportBtn', '＋ 匯入 .vrm 老婆');
    impBtn.type = 'button';
    impBtn.onclick = () => { if (mcDom.fileInput) mcDom.fileInput.click(); };
    sVrm.appendChild(impBtn);
    sVrm.appendChild(mcEl('div', 'mcHint', '支援 VRoid Studio / BOOTH 免費 .vrm，也可直接拖放到角色身上（永久保存於本機）'));
    pop.appendChild(sVrm);

    // Section 2 (3D): 5 種性格人設（控制互動台詞與 5 種專屬拎起動作）
    const sPers = mcEl('div', 'mcSec');
    const sPh = mcEl('div', 'mcSecHead');
    sPh.appendChild(mcEl('span', null, '性格人設（含拎起反應）'));
    sPh.appendChild(mcEl('span', null, activeMem.name));
    sPers.appendChild(sPh);

    const pGrid = mcEl('div', 'mcPersGrid');
    for (let i = 0; i < MASCOT_PERSONALITIES.length; i++) {
      const p = MASCOT_PERSONALITIES[i];
      const pb = mcEl('button', 'mcPersBtn' + (activeId === p.id ? ' on' : ''), p.label);
      pb.type = 'button';
      pb.onclick = () => {
        mcCfg.dutyMode = 'manual';
        mcCfg.member = p.id;
        mcSaveCfg();
        mcRenderStage(false);
        mcRenderPop();
        mcSay(mcPick(mcGetMember(p.id).greet), 2400);
      };
      pGrid.appendChild(pb);
    }
    sPers.appendChild(pGrid);
    pop.appendChild(sPers);
  } else {
    // Section 1 (2D): 輪班、5 人同台、5 位歌姬與造型
    const s1 = mcEl('div', 'mcSec');
    const s1h = mcEl('div', 'mcSecHead');
    s1h.appendChild(mcEl('span', null, '值班歌姬＆性格'));
    s1h.appendChild(mcEl('span', null, '今日：' + mcGetMember(dailyId).name));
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
      mb.title = m.name + '（' + m.title + '）';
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

    const s2 = mcEl('div', 'mcSec');
    const s2h = mcEl('div', 'mcSecHead');
    s2h.appendChild(mcEl('span', null, activeMem.name + ' 的造型'));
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
  }

  // Section 3: 即時應援動作＆自由行動（3D 與 2D 共用）
  const s3 = mcEl('div', 'mcSec');
  const s3h = mcEl('div', 'mcSecHead');
  s3h.appendChild(mcEl('span', null, '互動應援＆動作'));
  s3h.appendChild(mcEl('span', null, '可拎起／搓頭／雙擊'));
  s3.appendChild(s3h);

  const actRow0 = mcEl('div', 'mcActRow');
  const cheerBtn = mcEl('button', 'mcPill' + (mcMain.state === 'cheer' ? ' on' : ''), '啦啦隊加油');
  cheerBtn.type = 'button';
  cheerBtn.onclick = () => { mcTriggerCheer(12000); mcRenderPop(); };
  const danceBtn = mcEl('button', 'mcPill' + (mcMain.state === 'dance' ? ' on' : ''), '偶像跳舞');
  danceBtn.type = 'button';
  danceBtn.onclick = () => { mcTriggerDance(14000); mcRenderPop(); };
  actRow0.appendChild(cheerBtn);
  actRow0.appendChild(danceBtn);
  s3.appendChild(actRow0);

  const actRow1 = mcEl('div', 'mcActRow');
  const walkBtn = mcEl('button', 'mcPill', '散步一下');
  walkBtn.type = 'button';
  walkBtn.onclick = () => {
    if (!vrmMode && mcCfg.squadMode) { mcToast('5 人同台模式不單獨散步喔～'); return; }
    const halfW = mcMainHalfW();
    const minX = halfW + 24;
    const maxX = Math.max(minX, window.innerWidth - halfW - 24);
    const dir = mcMain.x > window.innerWidth * 0.5 ? -1 : 1;
    mcStartWalkTo(mcClamp(mcMain.x + dir * mcRand(160, 320), minX, maxX), false);
  };
  const climbBtn = mcEl('button', 'mcPill', mcMain.perchTarget ? '跳回地板' : '爬上封面／CD');
  climbBtn.type = 'button';
  climbBtn.onclick = () => {
    if (mcMain.perchTarget) mcHopOffPerch(false);
    else mcTriggerClimb(true);
    mcRenderPop();
  };
  actRow1.appendChild(walkBtn);
  actRow1.appendChild(climbBtn);
  s3.appendChild(actRow1);

  if (!vrmMode) {
    const actRow2 = mcEl('div', 'mcActRow');
    const cameoBtn = mcEl('button', 'mcPill', '叫夥伴來串門子');
    cameoBtn.type = 'button';
    cameoBtn.onclick = () => {
      if (mcCfg.squadMode) { mcToast('5 人已經全部同台囉！'); return; }
      mcTriggerCameo(true);
    };
    const minQuickBtn = mcEl('button', 'mcPill', '縮小收起');
    minQuickBtn.type = 'button';
    minQuickBtn.onclick = () => { mcClosePop(); mcSetMinimized(true); };
    actRow2.appendChild(cameoBtn);
    actRow2.appendChild(minQuickBtn);
    s3.appendChild(actRow2);
  }

  const roamRow = mcEl('label', 'mcToggleRow');
  roamRow.appendChild(mcEl('span', null, '自動散步＆自由行動'));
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

  if (!vrmMode) {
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
  }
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

// ---------- 低頻 220ms VocalRoom 狀態即時連動（含多源跟唱嘴型偵測） ----------
function mcSyncVocalRoom() {
  if (!mcCfg.enabled || document.hidden) return;
  const now = Date.now();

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

  const appEl = document.getElementById('app');
  const chSt = window.__singChords && window.__singChords.state;
  const guitarOn = !!(
    (appEl && appEl.classList.contains('gtrListenOn')) ||
    (chSt && (chSt.openListen || chSt.openSing))
  );

  const rate = (typeof mix !== 'undefined' && mix && mix.playRate) ? Number(mix.playRate) : 1;
  const safeRate = (isFinite(rate) && rate > 0.3 && rate < 3) ? rate : 1;
  const rawBpm = (chSt && hasKtv && chSt.vid === ktv.videoId && chSt.data && chSt.data.bpm)
    ? Number(chSt.data.bpm)
    : 100;
  const effBpm = Math.max(55, Math.min(200, (isFinite(rawBpm) && rawBpm > 30 ? rawBpm : 100) * safeRate));
  mcRt.effBpm = effBpm;
  mcRt.beatMs = Math.round(60000 / effBpm);

  // 多源人聲與高音偵測（targetAt / refPitchAt / ktv.words / st.rms）
  let highNote = false;
  let vocalActive = false;
  let rmsVal = 0;
  try {
    if (typeof st !== 'undefined' && st && typeof st.rms === 'number' && isFinite(st.rms)) {
      rmsVal = st.rms;
      if (rmsVal > 0.018 && inSing) vocalActive = true;
    }
  } catch (_) {}

  if (playing && hasKtv && typeof ltNow === 'function') {
    let curT = 0;
    try { curT = Number(ltNow()) || 0; } catch (_) {}

    if (typeof targetAt === 'function') {
      try {
        const tgt = targetAt(curT);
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

    if (!vocalActive && typeof refPitchAt === 'function') {
      try {
        const rp = refPitchAt(curT);
        if (rp && (typeof rp === 'number' || typeof rp.midi === 'number')) vocalActive = true;
      } catch (_) {}
    }

    if (!vocalActive && Array.isArray(ktv.words) && ktv.words.length) {
      for (let i = 0; i < ktv.words.length; i++) {
        const w = ktv.words[i];
        if (!w) continue;
        const ws = Number(w.t != null ? w.t : w.s);
        const we = Number(w.e != null ? w.e : (ws + (w.d || 0.35)));
        if (curT >= ws - 0.08 && curT <= we + 0.12) {
          vocalActive = true;
          break;
        }
      }
    }
  }
  mcRt.rms = rmsVal;

  // 切歌偵測（45 秒啟動冷靜期後才觸發自主爬 CD／串門子）
  const curVid = hasKtv ? String(ktv.videoId || '') : '';
  if (curVid && curVid !== mcRt.lastVideoId) {
    const prevVid = mcRt.lastVideoId;
    mcRt.lastVideoId = curVid;
    if (prevVid && !mcCfg.minimized && now >= mcRt.bootGraceUntil) {
      setTimeout(() => {
        if (!mcCfg.enabled || document.hidden) return;
        const tNow = Date.now();
        if (mcCfg.autoRoam && (mcIsVrmMode() || !mcCfg.squadMode) && !mcMain.perchTarget &&
            mcMain.state === 'sing' && tNow - mcRt.lastCdPerchAt > 75000 && Math.random() < 0.28) {
          if (mcTriggerClimb(false, 'cd')) {
            mcRt.lastCdPerchAt = tNow;
            return;
          }
        }
        if (!mcIsVrmMode() && mcCfg.cameoOn && !mcCfg.squadMode && !mcCameoSt.active &&
            tNow - mcRt.lastCameoEndAt >= 45000 && Math.random() < 0.45) {
          mcTriggerCameo(false, mcPick(['我也要聽這首♪', '新歌開唱囉！', '偷看一下～']));
        }
      }, 3600);
    }
  }

  // 首頁切換清理（不再於載入後 1.1s 偷爬跑掉！）
  const isHome = mcIsHomeState();
  if (isHome && !mcRt.wasHome) {
    if (mcMain.perchTarget && mcMain.perchTarget.kind === 'cd') mcHopOffPerch(true);
  } else if (!isHome && mcRt.wasHome) {
    if (mcMain.perchTarget && mcMain.perchTarget.kind === 'card' && !mcMain.perchTarget.manual) {
      mcHopOffPerch(true);
    }
  }
  mcRt.wasHome = isHome;

  // 音準連準 → 自動跳啦啦隊加油舞！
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
        if (p.cls === 'bad') { bRecent++; bFirstT = p.t; }
      }
    }

    if (tot >= 14 && (lastT - firstT) >= 2200 && gCnt / tot >= 0.80) {
      if (!mcRt.goodStreakStart) mcRt.goodStreakStart = now;
      const streakMs = now - mcRt.goodStreakStart;
      if (streakMs >= 800 && now - mcRt.lastGoodCheerAt >= 20000) {
        mcRt.lastGoodCheerAt = now;
        const m = mcGetMember(mcActiveMemberId());
        if (mcMain.state === 'sing' || mcMain.state === 'idle') {
          mcTriggerCheer(8000, mcPick(m.cheer));
        } else {
          mcShowRx('happy', 2400);
          mcSpawnParticles(mcDom.fx, 'heart', 3);
          mcSay(mcPick(m.cheer), 2500);
        }
      }
      if (!mcIsVrmMode() && streakMs >= 2600 && !mcCfg.squadMode && mcCfg.cameoOn &&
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

  // 待機打盹
  const activeMem = mcGetMember(mcActiveMemberId());
  if (playing || isScoringNow || mcMain.state === 'walk' || mcMain.state === 'walk_to_target' ||
      mcMain.state === 'climb' || mcMain.state === 'drag' || mcMain.state === 'hurt_sit' ||
      mcMain.state === 'cheer' || mcMain.state === 'dance') {
    mcRt.lastActiveAt = now;
    if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
  } else if (!mcRt.sleepy && now >= mcRt.bootGraceUntil && now - mcRt.lastActiveAt > activeMem.phys.sleepDelayMs) {
    mcRt.sleepy = true;
    mcShowRx('sleep', 0);
    if (!mcCfg.minimized) {
      mcSpawnParticles(mcDom.fx, 'zzz', 2);
      mcSay(mcPick(activeMem.sleep), 2800);
    }
  }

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

  if (guitarOn !== prevGuitar) {
    mcRt.lastOutfitAt = now;
    if (!mcIsVrmMode()) mcRenderStage(true);
    if (guitarOn && !mcCfg.minimized) mcSay(mcPick(MASCOT_GUITAR_LINES), 2200);
  } else if (!mcIsVrmMode() && (highNote !== prevHigh || playing !== prevPlay) && now - mcRt.lastOutfitAt >= 2500) {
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
  mcRt.syncTimer = setInterval(mcSyncVocalRoom, 220);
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
      mcEnterState('wave');
      mcSay(mcPick(mcGetMember(mcActiveMemberId()).greet), 3200);
      mcToast('歌姬桌寵已開啟（' + (mcIsVrmMode() ? '3D 動漫模式' : '2D 零變形模式') + '）');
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
    mcEnterState('wave');
    mcSay(mcPick(mcGetMember(mcActiveMemberId()).greet), 2600);
  }
}

function mcBindControls() {
  const chk = document.getElementById('optMascot');
  if (chk) chk.addEventListener('change', () => mcSetEnabled(chk.checked));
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

// ---------- 啟動流程（保證清晰右下角登場＋45 秒冷靜可見＋歡迎揮手） ----------
function mcBoot() {
  if (mcRt.booted) return;
  mcRt.booted = true;
  mcRt.reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  mcRt.bootGraceUntil = Date.now() + 45000;

  mcLoadCfg();
  mcBuildDom();
  mcBindControls();

  // 穩站右下角（嚴格夾進可視區，高於 miniDock，絕不跑出畫面外）
  const halfW = mcMainHalfW();
  const defX = Math.max(halfW + 18, window.innerWidth - halfW - 24);
  mcMain.x = (mcCfg.pos && typeof mcCfg.pos.x === 'number')
    ? mcClamp(mcCfg.pos.x, halfW + 16, Math.max(halfW + 16, window.innerWidth - halfW - 16))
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

  // 登場歡迎揮手＋4 秒氣泡（讓使用者第一眼就看到她在右下角打招呼！）
  if (mcCfg.enabled && !mcCfg.minimized) {
    mcEnterState('wave');
    setTimeout(() => {
      if (!mcCfg.enabled || mcCfg.minimized) return;
      mcSay(mcPick(mcGetMember(mcActiveMemberId()).greet), 4000);
    }, 650);
  }

  // 對外唯讀／除錯與互動控制介面
  window.__singMascot = {
    getState: () => ({
      enabled: mcCfg.enabled,
      renderMode: mcIsVrmMode() ? 'vrm' : '2d',
      vrmModelId: mcCfg.vrmModelId,
      vrmLoaded: !!(mcVrm.stage && mcVrm.loadedModelId),
      vrmInfo: mcVrm.stage ? mcVrm.stage.getInfo() : null,
      dutyMode: mcCfg.dutyMode,
      dailyMember: mcDailyMemberId(),
      activeMember: mcActiveMemberId(),
      archetype: mcGetMember(mcActiveMemberId()).archetype,
      squadMode: mcCfg.squadMode,
      autoRoam: mcCfg.autoRoam,
      minimized: mcCfg.minimized,
      playing: mcRt.playing,
      guitarOn: mcRt.guitarOn,
      vocalActive: mcRt.vocalActive,
      beatMs: mcRt.beatMs,
      physState: mcMain.state,
      x: Math.round(mcMain.x),
      y: Math.round(mcMain.y),
      perchActive: !!mcMain.perchTarget,
      perchKind: mcMain.perchTarget ? mcMain.perchTarget.kind : ''
    }),
    setEnabled: mcSetEnabled,
    setRenderMode: mcSetRenderMode,
    selectVrmModel: mcSelectVrmModel,
    triggerCheer: ms => mcTriggerCheer(ms || 12000),
    triggerDance: ms => mcTriggerDance(ms || 14000),
    triggerWalk: tx => mcStartWalkTo(typeof tx === 'number' ? tx : mcRand(120, Math.max(220, window.innerWidth - 120)), false),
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
