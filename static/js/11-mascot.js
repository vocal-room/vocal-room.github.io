// =====================================================================
// VocalRoom 歌姬桌寵 — 純 2D 零變形 Q 版多幀 Shimeji 桌面寵物引擎
//  - 100% 零非等比拉伸、零網格扭曲（僅 HiDPI 1:1 ctx.drawImage ＋純剛體旋轉／水平鏡像）
//  - 嚴格地面／牆面／重力 2D 物理：X 軸走路／奔跑／蹦跳，Y 軸爬牆／拋物線起跳／重力落下（絕不空中飄浮）
//  - 多幀連續動作（walk_a↔b、climb_a↔b、sit_a↔b 踢腳跟唱、cheer 啦啦隊、hurt 摔痛／哭哭抱）
//  - 5 人完整性格反應＆專屬手繪表情貼紙、4 小節多段偶像編舞、吉他彈唱、5 人同台＆夥伴串門子
//  - 嚴格遵守 check_all.py（頂層宣告一律 mc / MASCOT_ 開頭、零音訊、零歌詞）與 0px 零位移紅線
// =====================================================================
(() => {
'use strict';

const MASCOT_STORE_KEY = 'sing-mascot-v1';
const MASCOT_GRAVITY = 1750;
const MASCOT_ORDER = ['hoshine', 'momo', 'yoha', 'hizuki', 'riko'];

// 頭身比歸一化倍率（依實測 headRatio 歸一化，確保站立／走路／爬牆／坐姿／啦啦隊／摔倒切幀時頭部大小 100% 一致且 1:1 零變形）
const MASCOT_HEAD_SCALE = {
  'hoshine:waifu': 1.00,
  'hoshine:daily': 1.00,
  'hoshine:guitar': 1.02,
  'hoshine:stage': 0.99,
  'hoshine:straight': 1.02,
  'hoshine:ponytail': 1.00,
  'hoshine:walk_a': 1.10,
  'hoshine:walk_b': 1.10,
  'hoshine:climb_a': 1.17,
  'hoshine:climb_b': 1.18,
  'hoshine:sit_a': 1.03,
  'hoshine:sit_b': 1.04,
  'hoshine:cheer': 1.10,
  'hoshine:hurt': 0.90,
  'momo:stage': 1.00,
  'momo:guitar': 1.01,
  'momo:walk_a': 1.03,
  'momo:walk_b': 1.03,
  'momo:climb_a': 1.18,
  'momo:climb_b': 1.22,
  'momo:sit_a': 1.07,
  'momo:sit_b': 1.07,
  'momo:cheer': 1.02,
  'momo:hurt': 0.91,
  'yoha:waifu': 1.03,
  'yoha:daily': 1.02,
  'yoha:guitar': 0.92,
  'yoha:stage': 1.02,
  'yoha:buns': 1.01,
  'yoha:wavy': 1.00,
  'yoha:walk_a': 1.12,
  'yoha:walk_b': 1.13,
  'yoha:climb_a': 1.15,
  'yoha:climb_b': 1.12,
  'yoha:sit_a': 1.10,
  'yoha:sit_b': 1.10,
  'yoha:cheer': 1.11,
  'yoha:hurt': 0.98,
  'hizuki:stage': 1.00,
  'hizuki:guitar': 0.99,
  'hizuki:walk_a': 1.20,
  'hizuki:walk_b': 1.20,
  'hizuki:climb_a': 1.22,
  'hizuki:climb_b': 1.22,
  'hizuki:sit_a': 1.13,
  'hizuki:sit_b': 1.12,
  'hizuki:cheer': 1.07,
  'hizuki:hurt': 0.96,
  'riko:stage': 1.02,
  'riko:guitar': 1.00,
  'riko:walk_a': 1.18,
  'riko:walk_b': 1.19,
  'riko:climb_a': 1.22,
  'riko:climb_b': 1.22,
  'riko:sit_a': 0.97,
  'riko:sit_b': 0.97,
  'riko:cheer': 0.97,
  'riko:hurt': 0.90
};

const MASCOT_ROSTER = {
  hoshine: {
    id: 'hoshine',
    name: '星音',
    title: '元氣逞強王牌主唱',
    archetype: 'genki',
    accent: '#b8a4ff',
    glow: 'rgba(184,164,255,.38)',
    defaultLook: 'daily',
    waifuLook: 'waifu',
    stageLook: 'stage',
    dailyLook: 'daily',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 84,
      runSpeed: 150,
      climbSpeed: 74,
      slipChance: 0.28,
      sleepDelayMs: 48000,
      roamMinS: 75,
      roamMaxS: 135,
      pendStiff: 28,
      pendDamp: 4.5,
      danceAmp: 1.16,
      cursorChase: true
    },
    looks: [
      { key: 'waifu',    label: '微編髮星空禮服', src: '/static/img/mascot/m1_waifu.png' },
      { key: 'daily',    label: '雙馬尾黑紫帽 T', src: '/static/img/mascot/m1_daily.png' },
      { key: 'guitar',   label: '雙馬尾木吉他',   src: '/static/img/mascot/m1_guitar.png' },
      { key: 'stage',    label: '雙馬尾星空裝',   src: '/static/img/mascot/m1_stage.png' },
      { key: 'straight', label: '氣質長直髮',     src: '/static/img/mascot/m1_straight.png' },
      { key: 'ponytail', label: '活力高馬尾',     src: '/static/img/mascot/m1_ponytail.png' }
    ],
    frames: {
      walk:  ['/static/img/mascot/m1_walk_a.png',  '/static/img/mascot/m1_walk_b.png'],
      climb: ['/static/img/mascot/m1_climb_a.png', '/static/img/mascot/m1_climb_b.png'],
      sit:   ['/static/img/mascot/m1_sit_a.png',   '/static/img/mascot/m1_sit_b.png'],
      cheer: '/static/img/mascot/m1_cheer.png',
      hurt:  '/static/img/mascot/m1_hurt.png'
    },
    rx: {
      happy: '/static/img/mascot/m1_rx_happy.png',
      shock: '/static/img/mascot/m1_rx_shock.png',
      sleep: '/static/img/mascot/m1_rx_sleep.png'
    },
    greet:   ['今天由我陪你練唱～', '王牌就位，開唱囉♪', '一起衝高音吧！'],
    pet:     ['嘿嘿再誇我兩句♪', '好癢喔哈哈哈♡', '元氣補滿啦！', '王牌能量滿格♪'],
    rub:     ['嘿嘿好舒服～再摸♡', '被摸頭超開心的♪', '這摸頭給一百分！'],
    cheer:   ['這句超穩！加油！', '高音衝呀！超棒！', '音準太強了♡', '全場最亮星♪'],
    dance:   ['跟上節奏一起跳♪', '副歌舞台全開♡', '看我偶像舞步♪'],
    drag:    ['別拎我衣領啦！', '王牌形象沒了！', '放我下來我要唱！'],
    dizzy:   ['頭轉起來了啦！', '星星都在飛啦！', '快停下好暈喔！'],
    climb:   ['小意思…才不累！', '一口氣爬上去！', '差一點就登頂了！'],
    jumpUp:  ['看我一躍登頂！', '咻—飛身上去囉♪'],
    slip:    ['手滑了！！', '呀啊啊—不是我！', '哇啊太滑啦！'],
    pokeSlip:['嚇我一跳！呀—！', '別在半空中戳我啦！'],
    hurt:    ['好痛喔嗚嗚…地板太滑！', '才沒有哭嗚…', '剛才不算重來！'],
    comfort: ['復活！繼續唱！', '嘿嘿不痛了啦♡', '元氣回來一百倍！'],
    sitCard: ['上面視野超棒♪', '王牌佔領制高點！', '翹腳看你挑歌♪'],
    sitCd:   ['CD 搖起來超嗨♪', '跟上這個節奏囉♡', '坐在封面應援啦！'],
    sitFloor:['稍息三秒鐘～', '翹腳踢踢聽你唱♪'],
    sleep:   ['呼…充電五分鐘…', '醒來再飆高音…zZ'],
    hopDown: ['王牌完美落地！', '咻—跳下來囉♪'],
    hop:     ['蹦蹦跳跳前進♪', '地板好彈好好玩！', '看我二段跳！'],
    chase:   ['嘿嘿抓到滑鼠啦！', '別跑！陪我玩嘛♪', '王牌衝刺抵達！'],
    spin:    ['轉圈圈華麗登場♪', '閃亮轉身！']
  },
  momo: {
    id: 'momo',
    name: '櫻桃',
    title: '黏人愛哭甜心',
    archetype: 'clingy_crybaby',
    accent: '#ff9ec6',
    glow: 'rgba(255,158,198,.38)',
    defaultLook: 'stage',
    stageLook: 'stage',
    dailyLook: 'stage',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 80,
      runSpeed: 144,
      climbSpeed: 70,
      slipChance: 0.26,
      sleepDelayMs: 40000,
      roamMinS: 75,
      roamMaxS: 135,
      pendStiff: 22,
      pendDamp: 4.2,
      danceAmp: 1.08,
      cursorChase: true
    },
    looks: [
      { key: 'stage',  label: '大波浪蕾絲復古麥', src: '/static/img/mascot/m3_stage.png' },
      { key: 'guitar', label: '側馬尾微露肩吉他', src: '/static/img/mascot/m3_guitar.png' }
    ],
    frames: {
      walk:  ['/static/img/mascot/m3_walk_a.png',  '/static/img/mascot/m3_walk_b.png'],
      climb: ['/static/img/mascot/m3_climb_a.png', '/static/img/mascot/m3_climb_b.png'],
      sit:   ['/static/img/mascot/m3_sit_a.png',   '/static/img/mascot/m3_sit_b.png'],
      cheer: '/static/img/mascot/m3_cheer.png',
      hurt:  '/static/img/mascot/m3_hurt.png'
    },
    rx: {
      happy: '/static/img/mascot/m3_rx_happy.png',
      shock: '/static/img/mascot/m3_rx_shock.png',
      sleep: '/static/img/mascot/m3_rx_sleep.png'
    },
    greet:   ['應援甜心報到囉♡', '要一直看著我喔♡', '甜度滿分開唱♪'],
    pet:     ['最喜歡你了♡', '哇呀害羞啦♡', '給你滿滿愛心♡', '再多陪我一下嘛♡'],
    rub:     ['好舒服～再摸一下♡', '最喜歡被摸頭了♡', '整個人融化啦♡'],
    cheer:   ['太好聽了吧♡', '這句甜到心裡！', '揮揮彩球加油♡', '拍手拍手♪'],
    dance:   ['為你跳專屬應援舞♡', '揮揮雙手好開心♪', '一起搖擺吧♡'],
    drag:    ['嗚嗚不要甩掉我！', '抱緊滑鼠不放手嗚…', '眼淚飛出去了嗚！', '不要丟下我啦嗚…'],
    dizzy:   ['嗚嗚轉太快了啦！', '眼淚甩成圈圈嗚！'],
    climb:   ['為了看你我會爬上去…', '抓緊了不要滑掉…', '好高可是想靠近你…'],
    jumpUp:  ['跳上去離你近一點♡', '咻—我跳上來囉♡'],
    slip:    ['嗚哇手滑了！救我！', '呀啊啊抱不住了嗚！'],
    pokeSlip:['嗚哇嚇哭我了啦！', '不要趁我爬牆戳我嗚！'],
    hurt:    ['好痛喔嗚嗚…要抱抱…', '快摸我頭啦嗚嗚！', '屁股好痛嗚嗚…'],
    comfort: ['最喜歡你了♡ 不哭了！', '謝謝摸摸♡ 不痛了！', '再多陪我一下嘛♡'],
    sitCard: ['在上面一直看著你♡', '這樣就能盯著你唱♡', '踢踢腳等你開唱♡'],
    sitCd:   ['坐在封面上陪你唱♡', '這首歌好甜喔♡', '跟著搖好幸福♡'],
    sitFloor:['坐等你來摸摸♡', '離你近一點真好♡'],
    sleep:   ['夢裡也聽你唱…zZ', '先瞇一下下喔…'],
    hopDown: ['跳下來找你啦♡', '接住我喔♡'],
    hop:     ['蹦蹦跳跳找你玩♡', '好開心喔跳高高♪'],
    chase:   ['等等我嘛不要跑♡', '抓到你旁邊囉♡', '想黏在你附近嘛♡'],
    spin:    ['轉圈送你大愛心♡', '嘿嘿開心轉圈♡']
  },
  yoha: {
    id: 'yoha',
    name: '夜羽',
    title: '軟綿嗜睡耳機系',
    archetype: 'sleepy',
    accent: '#7ca8ff',
    glow: 'rgba(124,168,255,.38)',
    defaultLook: 'daily',
    waifuLook: 'waifu',
    stageLook: 'stage',
    dailyLook: 'daily',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 72,
      runSpeed: 128,
      climbSpeed: 66,
      slipChance: 0.22,
      sleepDelayMs: 26000,
      roamMinS: 75,
      roamMaxS: 135,
      pendStiff: 14,
      pendDamp: 3.3,
      danceAmp: 0.66,
      cursorChase: false
    },
    looks: [
      { key: 'waifu',  label: '微露肩音波帽 T', src: '/static/img/mascot/m2_waifu.png' },
      { key: 'daily',  label: '短髮耳機帽 T',   src: '/static/img/mascot/m2_daily.png' },
      { key: 'guitar', label: '坐墊抱木吉他',   src: '/static/img/mascot/m2_guitar.png' },
      { key: 'stage',  label: '短髮星空洋裝',   src: '/static/img/mascot/m2_stage.png' },
      { key: 'buns',   label: '俏皮雙丸子頭',   src: '/static/img/mascot/m2_buns.png' },
      { key: 'wavy',   label: '浪漫長波浪',     src: '/static/img/mascot/m2_wavy.png' }
    ],
    frames: {
      walk:  ['/static/img/mascot/m2_walk_a.png',  '/static/img/mascot/m2_walk_b.png'],
      climb: ['/static/img/mascot/m2_climb_a.png', '/static/img/mascot/m2_climb_b.png'],
      sit:   ['/static/img/mascot/m2_sit_a.png',   '/static/img/mascot/m2_sit_b.png'],
      cheer: '/static/img/mascot/m2_cheer.png',
      hurt:  '/static/img/mascot/m2_hurt.png'
    },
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
    jumpUp:  ['輕輕跳上去打盹…', '咻…上來躺平囉…'],
    slip:    ['欸…手鬆開了…', '慢慢掉下去…'],
    pokeSlip:['唔哇…嚇醒了…', '手沒抓穩啦…'],
    hurt:    ['好痛喔嗚嗚…地板好硬…', '…欸？摔了嗎…', '想回軟被窩了…'],
    comfort: ['嗯～好暖…不痛了♡', '謝謝拍拍…再睡一下', '被摸頭就好多了…'],
    sitCard: ['這裡剛好能打盹…zZ', '上面風好舒服…', '坐著聽你挑歌～'],
    sitCd:   ['CD 搖籃剛剛好…zZ', '跟著轉好催眠…♪', '軟綿綿坐著聽～'],
    sitFloor:['坐著發呆真好…', '地板有點涼涼的…'],
    sleep:   ['呼呼…休息一下', '等你播歌喔…zZ', '小小打個盹～'],
    hopDown: ['輕輕跳下來了…', '軟綿綿著陸～'],
    hop:     ['小小蹦一下…呼…', '慢動作彈跳中…'],
    chase:   ['慢吞吞走過來囉…', '靠近一點好溫暖…'],
    spin:    ['慢悠悠轉一圈～', '嗯…有點暈…']
  },
  hizuki: {
    id: 'hizuki',
    name: '緋月',
    title: '高冷嘴硬傲嬌御姐',
    archetype: 'tsundere',
    accent: '#ff6e7f',
    glow: 'rgba(255,110,127,.38)',
    defaultLook: 'stage',
    stageLook: 'stage',
    dailyLook: 'stage',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 82,
      runSpeed: 148,
      climbSpeed: 76,
      slipChance: 0.16,
      sleepDelayMs: 54000,
      roamMinS: 75,
      roamMaxS: 135,
      pendStiff: 34,
      pendDamp: 5.4,
      danceAmp: 0.88,
      cursorChase: false
    },
    looks: [
      { key: 'stage',  label: '黑長直哥德蕾絲', src: '/static/img/mascot/m4_stage.png' },
      { key: 'guitar', label: '高馬尾皮衣電吉他', src: '/static/img/mascot/m4_guitar.png' }
    ],
    frames: {
      walk:  ['/static/img/mascot/m4_walk_a.png',  '/static/img/mascot/m4_walk_b.png'],
      climb: ['/static/img/mascot/m4_climb_a.png', '/static/img/mascot/m4_climb_b.png'],
      sit:   ['/static/img/mascot/m4_sit_a.png',   '/static/img/mascot/m4_sit_b.png'],
      cheer: '/static/img/mascot/m4_cheer.png',
      hurt:  '/static/img/mascot/m4_hurt.png'
    },
    rx: {
      happy: '/static/img/mascot/m4_rx_happy.png',
      shock: '/static/img/mascot/m4_rx_shock.png',
      sleep: '/static/img/mascot/m4_rx_sleep.png'
    },
    greet:   ['今晚我來壓場。', '拿出氣勢唱吧♪', '別讓我等太久喔。'],
    pet:     ['笨蛋…只准摸一下…', '別鬧，專心唱！', '…算了，隨便你♡', '臉才沒紅呢…'],
    rub:     ['笨蛋…手拿開啦…', '…就准你多摸兩秒', '哼，別得意忘形♡'],
    cheer:   ['氣場全開！', '這句夠帥氣♪', '飆上去別怕！', '哼，不愧是你。'],
    dance:   ['勉為其難跳一段♪', '看好我的節奏感。', '別看呆了喔♪'],
    drag:    ['誰准你碰的？', '再晃我就不客氣了…', '別這樣拎著我！'],
    dizzy:   ['停下…別讓我暈啊！', '可惡…等我站穩！'],
    climb:   ['這點高度…哼…', '別在下面盯著看！', '輕而易舉…呼…'],
    jumpUp:  ['看好了，一躍而上。', '哼，這點高度輕鬆。'],
    slip:    ['嘖…失手了？！', '不准看！閉眼！'],
    pokeSlip:['喂！偷襲算什麼！', '可惡…手滑了！'],
    hurt:    ['看什麼看！沒看見！', '哼…才沒多痛…', '只是剛好想坐下！'],
    comfort: ['笨蛋…只准摸一下…', '…算了，隨便你♡', '哼，下不為例喔…'],
    sitCard: ['高處視野才配得上我', '勉為其難在上面壓場', '這首歌…算有品味'],
    sitCd:   ['這張專輯還行嘛♪', '節奏不錯，繼續唱', '哼，算你挑得好'],
    sitFloor:['別管我，休息一下', '坐著聽也一樣壓場'],
    sleep:   ['只是閉目養神而已…', '沒睡，在聽節奏…'],
    hopDown: ['哼，輕鬆落地。', '看好了，這才叫降落'],
    hop:     ['哼，熱身而已。', '別以為我在玩喔！'],
    chase:   ['才不是在追滑鼠呢…', '只是順路走過來！'],
    spin:    ['哼，華麗轉身。', '別看呆了。']
  },
  riko: {
    id: 'riko',
    name: '璃光',
    title: '優雅天然呆大小姐',
    archetype: 'ojousama',
    accent: '#f0cc82',
    glow: 'rgba(240,204,130,.38)',
    defaultLook: 'stage',
    stageLook: 'stage',
    dailyLook: 'stage',
    guitarLook: 'guitar',
    phys: {
      walkSpeed: 76,
      runSpeed: 138,
      climbSpeed: 70,
      slipChance: 0.24,
      sleepDelayMs: 46000,
      roamMinS: 75,
      roamMaxS: 135,
      pendStiff: 24,
      pendDamp: 4.8,
      danceAmp: 0.94,
      cursorChase: false
    },
    looks: [
      { key: 'stage',  label: '側編辮星空禮服', src: '/static/img/mascot/m5_stage.png' },
      { key: 'guitar', label: '緞帶半紮木吉他', src: '/static/img/mascot/m5_guitar.png' }
    ],
    frames: {
      walk:  ['/static/img/mascot/m5_walk_a.png',  '/static/img/mascot/m5_walk_b.png'],
      climb: ['/static/img/mascot/m5_climb_a.png', '/static/img/mascot/m5_climb_b.png'],
      sit:   ['/static/img/mascot/m5_sit_a.png',   '/static/img/mascot/m5_sit_b.png'],
      cheer: '/static/img/mascot/m5_cheer.png',
      hurt:  '/static/img/mascot/m5_hurt.png'
    },
    rx: {
      happy: '/static/img/mascot/m5_rx_happy.png',
      shock: '/static/img/mascot/m5_rx_shock.png',
      sleep: '/static/img/mascot/m5_rx_sleep.png'
    },
    greet:   ['請容我伴您高歌♪', '優雅地開唱吧♡', '今日由我為您應援♪'],
    pet:     ['哎呀真失禮♡', '謝謝你的溫柔♡', '真是拿你沒辦法～', '心情變好了呢♪'],
    rub:     ['哎呀頭髮會亂的♡', '被溫柔對待好開心♡', '真是拿你沒辦法呢♪'],
    cheer:   ['真是優雅的一句！', '音準無可挑剔♡', '宛如星光般動人', '精彩極了♪'],
    dance:   ['請欣賞星光圓舞曲♪', '優雅地跟上節拍♡', '為您獻上應援舞♪'],
    drag:    ['呀！裙子要飛起來了！', '請輕一點放下我嘛～', '哎呀這樣太失禮了！'],
    dizzy:   ['哎呀星光都在轉呢…', '頭暈目眩了啦…'],
    climb:   ['呼呼…淑女爬牆好難…', '差一點就優雅登頂了！', '請別看裙擺喔…'],
    jumpUp:  ['優雅地輕輕一躍♪', '失禮了，我要上去囉♡'],
    slip:    ['哎呀！失禮了—！', '呀啊啊請接住我！'],
    pokeSlip:['哎呀嚇了一跳！', '淑女不能被突襲呀！'],
    hurt:    ['好痛喔嗚嗚…失態了…', '還好沒被太多人看見…', '嗚…裙子都弄皺了…'],
    comfort: ['謝謝你的溫柔♡', '被你安慰就不痛了♡', '您真溫柔呢♡'],
    sitCard: ['在這裡聽歌真幸福♪', '星光下的席位真優雅♡', '請讓我為您伴聽♪'],
    sitCd:   ['坐在旋律上真浪漫♪', '宛如星光般動人♡', '這張專輯好典雅♪'],
    sitFloor:['優雅地歇息片刻♪', '靜靜等待開唱呢♡'],
    sleep:   ['容我稍微小憩片刻…', '在星光裡打個盹…zZ'],
    hopDown: ['優雅著陸囉♪', '輕輕躍落下來呢♡'],
    hop:     ['輕盈地跳一步♪', '像華爾滋一樣呢♡'],
    chase:   ['請等等我呀～♪', '哎呀不小心跑起來了♡'],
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

// ---------- 持久化設定（純 2D Shimeji） ----------
const mcCfg = {
  enabled: true,
  dutyMode: 'daily', // 'daily' | 'manual'
  member: 'hoshine',
  squadMode: false,
  autoRoam: true,
  cameoOn: true,
  minimized: false,
  looks: {},
  pos: null
};

// ---------- 執行期同步狀態 ----------
const mcRt = {
  booted: false,
  bootGraceUntil: 0, // 啟動前 38 秒冷靜可見，絕不自動亂爬跑掉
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
  stepDustCooldown: 0,
  tearCooldown: 0,
  sleepZzzCooldown: 0,
  vocalNoteCooldown: 0,
  cheerFxCooldown: 0,
  danceAnchorX: 0,
  dancePhrase: 0
};

// ---------- 主角色 Shimeji 地面／牆面／重力物理狀態機 ----------
const mcMain = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  facing: -1, // -1 面朝左, +1 面朝右
  state: 'idle', // idle | wave | sing | cheer | dance | walk | run | chase | hop | walk_to_target | climb | slip_fail | jump_up | vault | sit | hurt_sit | drag | fall | land
  stateT: 0,
  nextRoamAt: 0,
  walkTargetX: 0,
  hopsLeft: 0,
  hopDir: -1,
  sitDuration: 0,
  hurtDuration: 0,
  fallStartY: 0,
  fromSlip: false,
  climbTarget: null,
  perchTarget: null,
  vaultFrom: null,
  jumpTarget: null,
  shakeEnergy: 0,
  shakeLastDir: 0,
  dizzyUntil: 0,
  domX: -9999,
  domY: -9999
};

// ---------- 隨機夥伴步行串門子狀態機 ----------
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
  customLine: '',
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
  fab: null,
  fabImg: null,
  cameo: null,
  cameoBody: null,
  cameoBub: null,
  cameoFx: null,
  pop: null,
  units: []
};

const mcImgCache = new Map();

// ---------- 基礎數學與輔助工具 ----------
function mcClamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function mcLerp(a, b, t) {
  return a + (b - a) * t;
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
  const idx = (((localDay + weekIdx + 2) % MASCOT_ORDER.length) + MASCOT_ORDER.length) % MASCOT_ORDER.length;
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
  return Math.max(180, window.innerHeight - mcMiniDockClearance());
}

function mcMainDispH() {
  const narrow = window.innerWidth <= 700;
  if (mcCfg.squadMode) return narrow ? 80 : 112;
  return narrow ? 110 : 152;
}

function mcMainDispW() {
  const narrow = window.innerWidth <= 700;
  if (mcCfg.squadMode) return narrow ? 228 : 296;
  return Math.round(mcMainDispH() * 0.72);
}

function mcMainHalfW() {
  return Math.round(mcMainDispW() * 0.5);
}

// ---------- 圖片非同步快取與多幀預載 ----------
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

function mcPreloadMemberFrames(memberId) {
  const m = mcGetMember(memberId);
  if (!m) return;
  if (m.frames) {
    if (Array.isArray(m.frames.walk)) m.frames.walk.forEach(s => mcGetImage(s));
    if (Array.isArray(m.frames.climb)) m.frames.climb.forEach(s => mcGetImage(s));
    if (Array.isArray(m.frames.sit)) m.frames.sit.forEach(s => mcGetImage(s));
    if (m.frames.cheer) mcGetImage(m.frames.cheer);
    if (m.frames.hurt) mcGetImage(m.frames.hurt);
  }
  if (m.rx) {
    if (m.rx.happy) mcGetImage(m.rx.happy);
    if (m.rx.shock) mcGetImage(m.rx.shock);
    if (m.rx.sleep) mcGetImage(m.rx.sleep);
  }
}

// ---------- 設定持久化 ----------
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

// ---------- 造型決策 ----------
function mcResolveLookKey(memberId, guitarOn, highNote, effBpm, playing, videoId) {
  const m = mcGetMember(memberId);
  const pinned = mcCfg.looks[memberId];
  if (pinned && pinned !== 'auto') return mcLookObj(m, pinned).key;
  if (guitarOn) return m.guitarLook;
  if (highNote || effBpm >= 122) return m.stageLook;
  if (playing && videoId) {
    const altLook = (m.waifuLook && m.waifuLook !== m.defaultLook)
      ? m.waifuLook
      : (m.dailyLook && m.dailyLook !== m.defaultLook ? m.dailyLook : '');
    const h = mcStrHash(videoId + ':' + memberId) % 3;
    if (h === 1 && altLook) return altLook;
    if (h === 2 && m.stageLook && m.stageLook !== m.defaultLook) return m.stageLook;
  }
  return m.defaultLook;
}

// ---------- 粒子飄浮、飛淚、落地與腳步煙塵 ----------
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
  if (kind === 'stepDust') {
    const dir = (count || -1) * Math.round(mcRand(10, 18));
    const p = mcEl('span', 'mcPt stepDust');
    p.style.setProperty('--mc-dx', dir + 'px');
    container.appendChild(p);
    setTimeout(() => { if (p.parentNode) p.parentNode.removeChild(p); }, 380);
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

// ---------- 對話氣泡 & 專屬手繪表情貼紙 ----------
function mcSay(text, ms) {
  if (!mcDom.bubble || !mcCfg.enabled || mcCfg.minimized || !text) return;
  mcDom.bubble.textContent = text;
  mcDom.bubble.classList.add('show');
  clearTimeout(mcRt.bubbleTimer);
  mcRt.bubbleTimer = setTimeout(() => {
    if (mcDom.bubble) mcDom.bubble.classList.remove('show');
  }, ms || 2800);
}

function mcShowRx(kind, ms) {
  if (!mcDom.rx || !mcCfg.enabled || mcCfg.minimized || mcCfg.squadMode) return;
  const m = mcGetMember(mcActiveMemberId());
  mcDom.rx.textContent = '';
  const rxUrl = m.rx ? m.rx[kind] : null;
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

// ---------- 純 2D 多幀零變形控制器 ----------
function mcCreate2DActor(memberId, slotOffset) {
  return {
    memberId,
    slotOffset: slotOffset || 0,
    src: '',
    lookKey: '',
    imgRec: null,
    dirty: true,
    emoteT: mcRand(0, 10),
    walkFrameT: 0,
    walkPhase: 0,
    climbFrameT: 0,
    climbPhase: 0,
    sitFrameT: 0,
    wavePhase: 0,
    pendAngle: 0,
    pendVel: 0,
    petT: 0,
    spinT: 0,
    landT: 0,
    blushAmt: 0,
    tearAmt: 0,
    sweatAmt: 0,
    angerAmt: 0,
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

  if (st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out' || st === 'run' || st === 'chase') {
    const isRun = (st === 'run' || st === 'chase');
    actor.walkFrameT += dt;
    actor.walkPhase += dt * (isRun ? 10.5 : 7.2);
  }
  if (st === 'climb') {
    actor.climbFrameT += dt;
    actor.climbPhase += dt * 6.2;
  }
  if (st === 'sit') {
    actor.sitFrameT += dt;
  }
  if (st === 'wave' || st === 'greet') {
    actor.wavePhase += dt * 9.0;
  }

  // 拎起單擺旋轉（純剛體旋轉，絕不壓扁拉長）
  if (st === 'drag') {
    const targetTorque = arch === 'clingy_crybaby'
      ? mcClamp(-(info.dragAx || 0) * 0.015, -0.30, 0.30)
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

  let tBlush = 0, tTear = 0, tSweat = 0, tAnger = 0;
  const tDizzy = info.dizzy ? 1 : 0;

  if (actor.petT > 0 || info.rubbing) {
    tBlush = arch === 'tsundere' ? 1.0 : 0.85;
  } else if (st === 'climb') {
    tSweat = 0.95;
    tBlush = 0.35;
  } else if (st === 'fall' || st === 'slip_fail') {
    tSweat = 0.85;
    if (arch === 'clingy_crybaby') tTear = 0.85;
  } else if (st === 'hurt_sit') {
    tTear = arch === 'tsundere' ? 0.15 : 0.85;
    tBlush = 0.55;
    tAnger = arch === 'tsundere' ? 0.90 : 0;
  } else if (st === 'drag') {
    if (arch === 'clingy_crybaby') { tTear = 1.0; tBlush = 0.80; }
    else if (arch === 'tsundere') { tAnger = 1.0; tBlush = 0.45; }
    else if (arch === 'ojousama') { tBlush = 0.82; tSweat = 0.65; }
    else if (arch === 'genki') { tSweat = 0.78; tBlush = 0.50; }
  } else if (st === 'cheer' || st === 'wave' || st === 'greet') {
    tBlush = 0.42;
  }

  const k = Math.min(1, dt * 11);
  actor.blushAmt = mcLerp(actor.blushAmt, tBlush, k);
  actor.tearAmt = mcLerp(actor.tearAmt, tTear, k);
  actor.sweatAmt = mcLerp(actor.sweatAmt, tSweat, k);
  actor.angerAmt = mcLerp(actor.angerAmt, tAnger, k);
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

// =====================================================================
// 7A 星音 60 FPS 分層 2D 骨架（Nano Banana 拆件 ＋ 間隔校準的關節座標）
//  - 純剛體旋轉／平移，每個零件等比 1:1，絕不拉伸變形
//  - 眨眼、眼珠追滑鼠（裁切在眼白內）、雙馬尾阻尼彈簧、對嘴、呼吸
// =====================================================================
const MASCOT_RIG_HOSHINE = {
  dir: '/static/img/mascot/rig_hoshine/',
  height: 531,
  foot: 126,
  parts: {
    head_clean:   { w: 286, h: 293, s: 1.00, p: [143, 272] },
    hair_back:    { w: 290, h: 302, s: 0.96, p: [145, 250] },
    torso:        { w: 180, h: 287, s: 0.68, p: [90, 248] },
    twin_l:       { w: 165, h: 302, s: 0.88, p: [128, 34] },
    twin_r:       { w: 163, h: 304, s: 0.88, p: [35, 34] },
    arm_r:        { w: 138, h: 241, s: 0.64, p: [108, 22] },
    arm_l:        { w: 139, h: 240, s: 0.64, p: [31, 22] },
    leg_r:        { w: 88,  h: 274, s: 0.56, p: [44, 24] },
    leg_l:        { w: 88,  h: 275, s: 0.56, p: [44, 24] },
    eye_lash_r:   { w: 186, h: 151, s: 0.42, p: [110, 86] },
    eye_sclera_r: { w: 186, h: 151, s: 0.42, p: [110, 86] },
    eye_lash_l:   { w: 186, h: 152, s: 0.42, p: [75, 87] },
    eye_sclera_l: { w: 186, h: 152, s: 0.42, p: [75, 87] },
    iris_r:       { w: 116, h: 131, s: 0.40, p: [58, 66] },
    iris_l:       { w: 116, h: 131, s: 0.40, p: [58, 66] },
    eyes_half:    { w: 252, h: 73,  s: 0.74, p: [126, 36] },
    eyes_closed:  { w: 240, h: 36,  s: 0.73, p: [120, 18] },
    eyes_happy:   { w: 241, h: 47,  s: 0.73, p: [120, 24] },
    eyes_effort:  { w: 200, h: 61,  s: 0.76, p: [100, 30] },
    mouth_smile:  { w: 71,  h: 24,  s: 0.52, p: [35, 12] },
    mouth_a:      { w: 80,  h: 63,  s: 0.50, p: [40, 31] },
    mouth_open:   { w: 90,  h: 72,  s: 0.50, p: [45, 36] },
    mouth_o:      { w: 51,  h: 64,  s: 0.50, p: [25, 32] },
    mouth_wavy:   { w: 67,  h: 32,  s: 0.54, p: [33, 16] },
    pom_r:        { w: 197, h: 191, s: 0.54, p: [98, 96] },
    pom_l:        { w: 196, h: 191, s: 0.54, p: [98, 96] },
    bump:         { w: 203, h: 136, s: 0.52, p: [101, 118] }
  },
  joints: {
    head: [0, -133], hairBack: [0, -14],
    twinL: [-103, -184], twinR: [103, -184],
    armR: [-44, -114], armL: [44, -114],
    legR: [-22, -14], legL: [22, -14],
    pomR: [-70, 132], pomL: [70, 132],
    bump: [0, -218]
  },
  face: {
    eyeR: [-52, -78], eyeL: [52, -78],
    irisBase: [0, -2], irisRX: 16, irisRY: 8,
    eyesPair: [0, -76], mouth: [0, -37]
  }
};
const mcRigImgs = {};
const mcRigEyeBuf = { r: null, l: null };
let mcRigLoadState = 0; // 0 未載入、 1 載入中、 2 全部就緒、 -1 失敗（安靜回退 2D 立繪）

function mcRigEnsureLoaded() {
  if (mcRigLoadState !== 0) return;
  mcRigLoadState = 1;
  const keys = Object.keys(MASCOT_RIG_HOSHINE.parts);
  let left = keys.length;
  let failed = false;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    mcRigImgs[k] = mcGetImage(MASCOT_RIG_HOSHINE.dir + k + '.png', rec => {
      if (rec.failed) {
        failed = true;
        try { console.warn('[mascot-rig] failed to load part:', k); } catch (_) {}
      }
      left--;
      if (left <= 0) mcRigLoadState = failed ? -1 : 2;
    });
  }
}

function mcRigActive(actor) {
  if (!actor || actor.memberId !== 'hoshine' || actor.lookKey !== 'daily') return false;
  if (mcRigLoadState === 0) mcRigEnsureLoaded();
  return mcRigLoadState === 2;
}

function mcRigSpring(cur, vel, target, k, c, dt) {
  const acc = (target - cur) * k - vel * c;
  vel += acc * dt;
  cur += vel * dt;
  return [cur, vel];
}

function mcRigState(actor) {
  if (!actor.rig) {
    actor.rig = {
      lastMs: 0,
      blinkAt: performance.now() + mcRand(1800, 4200),
      blinkT: -1,
      doubleBlink: false,
      lookX: 0, lookY: 0, lookVX: 0, lookVY: 0,
      wanderX: 0, wanderY: 0, wanderAt: 0,
      twinL: 4, twinLV: 0, twinR: -4, twinRV: 0,
      mouthE: 0, mouthKey: 'mouth_smile'
    };
  }
  return actor.rig;
}

// 依狀態算出骨架姿勢（角度：度，位移：骨架單位）
function mcRigPose(actor, info, rs, t, bp) {
  const st = info.state;
  const P = {
    bodyX: 0, bodyY: 0, bodyRot: 0, headRot: 0,
    armR: 8, armL: -8, legR: 3, legL: -3, liftR: 0, liftL: 0,
    eyes: 'open', mouth: 'smile', poms: false, bump: false,
    lookX: null, dragPivot: false
  };
  const breathe = Math.sin(t * Math.PI * 2 * 0.32);
  const facing = info.facing || 1;

  if (st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out' || st === 'run' || st === 'chase') {
    const isRun = (st === 'run' || st === 'chase');
    const s1 = Math.sin(actor.walkPhase);
    const lift = isRun ? 30 : 22;
    P.liftR = Math.max(0, s1) * lift;
    P.liftL = Math.max(0, -s1) * lift;
    P.legR = 3 + s1 * 12;
    P.legL = -3 - s1 * 12;
    P.armR = (isRun ? 20 : 12) - s1 * (isRun ? 16 : 12);
    P.armL = -(isRun ? 20 : 12) + s1 * (isRun ? 16 : 12);
    P.bodyY = -Math.abs(s1) * (isRun ? 6 : 4);
    P.bodyRot = facing * (isRun ? 4 : 2.2);
    P.headRot = -facing * 1.2 + s1 * 0.8;
    P.lookX = facing * 0.75;
  } else if (st === 'climb') {
    const s1 = Math.sin(actor.climbPhase);
    P.armR = 148 + s1 * 16;
    P.armL = -(148 - s1 * 16);
    P.liftR = Math.max(0, -s1) * 34;
    P.liftL = Math.max(0, s1) * 34;
    P.legR = 6 - s1 * 8; P.legL = -6 + s1 * 8;
    P.bodyRot = s1 * 2;
    P.headRot = -s1 * 2;
    P.eyes = 'effort'; P.mouth = 'wavy';
  } else if (st === 'slip_fail') {
    P.armR = 118 + Math.sin(t * 40) * 6;
    P.armL = -118 - Math.sin(t * 40) * 6;
    P.eyes = 'effort'; P.mouth = 'o';
  } else if (st === 'fall' || st === 'hop' || st === 'jump_up' || st === 'vault') {
    const up = mcClamp(-(info.vy || 0) / 600, -1, 1);
    P.armR = 40 + up * 18; P.armL = -40 - up * 18;
    P.legR = 8; P.legL = -8;
    P.liftR = 10; P.liftL = 4;
    P.mouth = (st === 'fall' && (info.vy || 0) > 320) ? 'o' : 'a';
    if (st === 'hop' || st === 'jump_up') P.eyes = 'happy';
  } else if (st === 'land') {
    P.bodyY = Math.sin(mcClamp(actor.landT / 0.22, 0, 1) * Math.PI) * 8;
    P.armR = 18; P.armL = -18;
  } else if (st === 'sit') {
    const kick = Math.sin(t * 1.5);
    if (info.perched) {
      // 坐在封面邊緣：臀部壓在卡片頂緣、大腿縮進短褲（正面前縮）、小腿垂在封面前輕輕踢
      P.bodyY = 28;
      P.liftR = 34; P.liftL = 34;
      P.legR = 6 + kick * 10;
      P.legL = -6 - kick * 10;
      P.armR = 30; P.armL = -30;
    } else {
      P.bodyY = 70;
      P.legR = 58 + kick * 5; P.legL = -58 + kick * 5;
      P.liftR = 8; P.liftL = 8;
      P.armR = 20; P.armL = -20;
    }
    P.bodyY += breathe * 3;
    if (info.playing) {
      P.headRot = Math.sin(bp * 0.5) * 4;
      if (info.vocalActive) P.mouth = 'sing';
    }
  } else if (st === 'hurt_sit') {
    P.bodyY = 70;
    P.legR = 60; P.legL = -60; P.liftR = 8; P.liftL = 8;
    P.armR = 18;
    P.armL = -152 + Math.sin(t * 6) * 8;
    P.headRot = Math.sin(t * 6.5) * 2.5;
    P.eyes = 'effort'; P.mouth = 'wavy'; P.bump = true;
  } else if (st === 'drag') {
    P.dragPivot = true;
    P.armR = 42 + Math.sin(t * 8) * 10;
    P.armL = -42 - Math.sin(t * 8 + 1) * 10;
    P.legR = 4 + Math.sin(t * 5) * 4; P.legL = -4 + Math.sin(t * 5 + 1.4) * 4;
    P.eyes = 'effort'; P.mouth = 'wavy';
  } else if (st === 'cheer') {
    const b = Math.max(0, Math.sin(bp));
    P.armR = 104 + Math.sin(bp) * 8;
    P.armL = -104 - Math.sin(bp) * 8;
    P.bodyY = -b * 12;
    P.legR = 6; P.legL = -6;
    P.poms = true; P.eyes = 'happy';
    P.mouth = Math.sin(bp * 0.5) > 0 ? 'open' : 'a';
  } else if (st === 'dance') {
    const s1 = Math.sin(bp * 0.5);
    P.armR = 60 + s1 * 36; P.armL = -(60 - s1 * 36);
    P.bodyY = -Math.abs(Math.sin(bp)) * 6;
    P.bodyRot = s1 * 2.5; P.headRot = s1 * 3;
    P.eyes = 'happy'; P.mouth = 'a';
  } else if (st === 'sing') {
    if (info.vocalActive) {
      const s1 = Math.sin(bp * 0.5);
      P.headRot = s1 * 4;
      P.bodyRot = s1 * 2;
      P.bodyY = -Math.max(0, Math.sin(bp)) * 3;
      P.armR = 28 + s1 * 10; P.armL = -14;
      P.mouth = 'sing';
      if (info.highNote) P.eyes = 'happy';
    } else {
      P.headRot = Math.sin(bp * 0.5) * 2.5;
      P.bodyY = breathe * 4;
    }
  } else if (st === 'wave' || st === 'greet') {
    P.armL = -112 + Math.sin(actor.wavePhase) * 16;
    P.eyes = 'happy'; P.mouth = 'a';
  } else {
    // idle：極安靜呼吸＋眼神跟著滑鼠
    P.bodyY = breathe * 4;
    P.armR = 8 + breathe * 1.5; P.armL = -8 - breathe * 1.5;
    P.headRot = rs.lookX * 3 + Math.sin(t * 0.7) * 0.8;
  }

  if (actor.petT > 0 || info.rubbing) {
    P.eyes = 'happy';
    if (P.mouth === 'smile') P.mouth = 'a';
    P.headRot += Math.sin(t * 10) * 3;
  }
  if (info.sleepy && (st === 'idle' || st === 'sit') && Date.now() - mcRt.pointerAt > 4000) {
    P.eyes = 'closed'; P.mouth = 'smile';
    P.headRot += 6;
  }
  if (info.dizzy) P.eyes = 'effort';
  return P;
}

function mcRigDrawPart(ctx, key) {
  const sp = MASCOT_RIG_HOSHINE.parts[key];
  const rec = mcRigImgs[key];
  if (!sp || !rec || !rec.ready) return;
  ctx.drawImage(rec.img, -sp.p[0] * sp.s, -sp.p[1] * sp.s, sp.w * sp.s, sp.h * sp.s);
}

// 眼白內裁切眼珠：先畫在小畫布（眼白 source-atop 眼珠），再貼回臉上，眼珠移動絕不溢出到皮膚
function mcRigDrawEye(ctx, side, lookX, lookY) {
  const R = MASCOT_RIG_HOSHINE;
  const sc = R.parts['eye_sclera_' + side];
  const ir = R.parts['iris_' + side];
  const scRec = mcRigImgs['eye_sclera_' + side];
  const irRec = mcRigImgs['iris_' + side];
  if (!scRec || !irRec) return;
  let buf = mcRigEyeBuf[side];
  if (!buf) {
    buf = document.createElement('canvas');
    buf.width = sc.w;
    buf.height = sc.h;
    mcRigEyeBuf[side] = buf;
  }
  const bctx = buf.getContext('2d');
  bctx.globalCompositeOperation = 'source-over';
  bctx.clearRect(0, 0, sc.w, sc.h);
  bctx.drawImage(scRec.img, 0, 0, sc.w, sc.h);
  bctx.globalCompositeOperation = 'source-atop';
  const ixHead = R.face.irisBase[0] + lookX * R.face.irisRX - ir.p[0] * ir.s;
  const iyHead = R.face.irisBase[1] + lookY * R.face.irisRY - ir.p[1] * ir.s;
  bctx.drawImage(irRec.img,
    (ixHead + sc.p[0] * sc.s) / sc.s, (iyHead + sc.p[1] * sc.s) / sc.s,
    ir.w * ir.s / sc.s, ir.h * ir.s / sc.s);
  bctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(buf, -sc.p[0] * sc.s, -sc.p[1] * sc.s, sc.w * sc.s, sc.h * sc.s);
  mcRigDrawPart(ctx, 'eye_lash_' + side);
}

function mcDrawRigUnit(unitObj, info, cw, ch, padBot, dpr) {
  const actor = unitObj.actor;
  const R = MASCOT_RIG_HOSHINE;
  const J = R.joints;
  const F = R.face;
  const rs = mcRigState(actor);
  const nowMs = performance.now();
  const isIdleCalm = info.state === 'idle' && !info.playing && !info.rubbing &&
    actor.petT <= 0 && actor.spinT <= 0 && actor.landT <= 0 && rs.blinkT < 0 &&
    Math.abs(rs.lookVX) < 0.06 && Math.abs(rs.twinLV) < 0.6;
  if (isIdleCalm && rs.lastDrawMs && (nowMs - rs.lastDrawMs) < 33) return;
  rs.lastDrawMs = nowMs;
  const dt = rs.lastMs ? mcClamp((nowMs - rs.lastMs) / 1000, 0.001, 0.05) : 0.016;
  rs.lastMs = nowMs;
  const t = actor.emoteT;
  const bp = mcRt.beatPhase + actor.slotOffset;
  const s = unitObj.dispH / R.height;

  const P = mcRigPose(actor, info, rs, t, bp);

  // 眼神：滑鼠 6 秒內有動就看滑鼠，否則偶爾自己飄一下眼神
  let headX = 0, headY = 0;
  if (unitObj === mcCameoSt.unitObj) {
    headX = mcCameoSt.x; headY = mcCameoSt.y - unitObj.dispH * 0.72;
  } else if (!info.isSquad) {
    headX = mcMain.x; headY = mcMain.y - unitObj.dispH * 0.72;
  }
  let tx = 0, ty = 0;
  if (P.lookX != null) {
    tx = P.lookX; ty = 0.1;
  } else if (headX && Date.now() - mcRt.pointerAt < 6000) {
    tx = mcClamp((mcRt.pointerX - headX) / 280, -1, 1);
    ty = mcClamp((mcRt.pointerY - headY) / 280, -1, 1);
  } else {
    if (nowMs >= rs.wanderAt) {
      rs.wanderAt = nowMs + mcRand(2600, 5200);
      const r = Math.random();
      rs.wanderX = r < 0.45 ? 0 : mcRand(-0.55, 0.55);
      rs.wanderY = r < 0.45 ? 0 : mcRand(-0.2, 0.35);
    }
    tx = rs.wanderX; ty = rs.wanderY;
  }
  [rs.lookX, rs.lookVX] = mcRigSpring(rs.lookX, rs.lookVX, tx, 90, 15, dt);
  [rs.lookY, rs.lookVY] = mcRigSpring(rs.lookY, rs.lookVY, ty, 90, 15, dt);

  // 雙馬尾阻尼彈簧：移動時往後飄、輕微微風、拎起時跟著晃
  const trail = mcClamp((info.vx || 0) * 0.05, -12, 12);
  const breeze = Math.sin(t * 1.3) * 1.4;
  const pend = P.dragPivot ? (actor.pendAngle || 0) * -40 : 0;
  const bounce = (info.state === 'cheer' ? Math.sin(bp) * 6 : 0);
  [rs.twinL, rs.twinLV] = mcRigSpring(rs.twinL, rs.twinLV, 4 + trail + breeze + pend + P.headRot * 0.5 - bounce, 70, 8, dt);
  [rs.twinR, rs.twinRV] = mcRigSpring(rs.twinR, rs.twinRV, -4 + trail + breeze + pend + P.headRot * 0.5 + bounce, 70, 8, dt);

  // 眨眼：3~5.8 秒一次，偶爾可愛連眨兩下（半閉→全閉→半閉 0.16 秒）
  let eyeMode = P.eyes;
  if (eyeMode === 'open') {
    if (rs.blinkT < 0 && nowMs >= rs.blinkAt) rs.blinkT = 0;
    if (rs.blinkT >= 0) {
      rs.blinkT += dt;
      if (rs.blinkT < 0.045) eyeMode = 'half';
      else if (rs.blinkT < 0.11) eyeMode = 'closed';
      else if (rs.blinkT < 0.16) eyeMode = 'half';
      else {
        rs.blinkT = -1;
        if (!rs.doubleBlink && Math.random() < 0.18) {
          rs.doubleBlink = true;
          rs.blinkAt = nowMs + 90;
        } else {
          rs.doubleBlink = false;
          rs.blinkAt = nowMs + mcRand(3000, 5800);
        }
      }
    }
  }

  // 對嘴：人聲段落以節拍＋音節律動開合，平滑滯後避免閃爍
  let mouthKey = 'mouth_' + P.mouth;
  if (P.mouth === 'sing') {
    const target = 0.5 + 0.5 * Math.sin(bp * 2 + t * 3.1);
    rs.mouthE = mcLerp(rs.mouthE, target, Math.min(1, dt * 14));
    const cur = rs.mouthKey;
    if (rs.mouthE > 0.68 || (cur === 'mouth_open' && rs.mouthE > 0.56)) mouthKey = 'mouth_open';
    else if (rs.mouthE > 0.30 || (cur === 'mouth_a' && rs.mouthE > 0.20)) mouthKey = 'mouth_a';
    else mouthKey = 'mouth_smile';
  }
  rs.mouthKey = mouthKey;

  const ctx = unitObj.ctx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const deg = Math.PI / 180;
  ctx.save();
  ctx.translate(cw * 0.5, ch - padBot - R.foot * s);
  ctx.scale(s, s);
  if (P.dragPivot) {
    const pv = -320;
    ctx.translate(0, pv);
    ctx.rotate(actor.pendAngle || 0);
    ctx.translate(0, -pv);
  }
  ctx.translate(P.bodyX, P.bodyY);
  ctx.rotate(P.bodyRot * deg);

  // 1. 後層頭髮（雙馬尾＋後髮）
  ctx.save();
  ctx.translate(J.head[0], J.head[1]);
  ctx.rotate(P.headRot * deg);
  ctx.save(); ctx.translate(J.twinL[0], J.twinL[1]); ctx.rotate(rs.twinL * deg); mcRigDrawPart(ctx, 'twin_l'); ctx.restore();
  ctx.save(); ctx.translate(J.twinR[0], J.twinR[1]); ctx.rotate(rs.twinR * deg); mcRigDrawPart(ctx, 'twin_r'); ctx.restore();
  ctx.save(); ctx.translate(J.hairBack[0], J.hairBack[1]); mcRigDrawPart(ctx, 'hair_back'); ctx.restore();
  ctx.restore();

  // 2. 雙腳（大腿頂端藏在短褲後，抬腿時往上滑入褲管）
  ctx.save(); ctx.translate(J.legR[0], J.legR[1] - P.liftR); ctx.rotate(P.legR * deg); mcRigDrawPart(ctx, 'leg_r'); ctx.restore();
  ctx.save(); ctx.translate(J.legL[0], J.legL[1] - P.liftL); ctx.rotate(P.legL * deg); mcRigDrawPart(ctx, 'leg_l'); ctx.restore();

  // 3. 雙臂（在身體後方，肩部零縫雙）
  ctx.save(); ctx.translate(J.armR[0], J.armR[1]); ctx.rotate(P.armR * deg); mcRigDrawPart(ctx, 'arm_r'); ctx.restore();
  ctx.save(); ctx.translate(J.armL[0], J.armL[1]); ctx.rotate(P.armL * deg); mcRigDrawPart(ctx, 'arm_l'); ctx.restore();

  // 4. 身體
  mcRigDrawPart(ctx, 'torso');

  // 5. 頭＋臉
  ctx.save();
  ctx.translate(J.head[0], J.head[1]);
  ctx.rotate(P.headRot * deg);
  mcRigDrawPart(ctx, 'head_clean');
  if (eyeMode === 'open') {
    ctx.save(); ctx.translate(F.eyeR[0], F.eyeR[1]); mcRigDrawEye(ctx, 'r', rs.lookX, rs.lookY); ctx.restore();
    ctx.save(); ctx.translate(F.eyeL[0], F.eyeL[1]); mcRigDrawEye(ctx, 'l', rs.lookX, rs.lookY); ctx.restore();
  } else {
    ctx.save(); ctx.translate(F.eyesPair[0], F.eyesPair[1]); mcRigDrawPart(ctx, 'eyes_' + eyeMode); ctx.restore();
  }
  ctx.save(); ctx.translate(F.mouth[0], F.mouth[1]); mcRigDrawPart(ctx, mouthKey); ctx.restore();
  if (P.bump) { ctx.save(); ctx.translate(J.bump[0], J.bump[1]); mcRigDrawPart(ctx, 'bump'); ctx.restore(); }
  ctx.restore();

  // 6. 彩球（掛在手尖）
  if (P.poms) {
    ctx.save(); ctx.translate(J.armR[0], J.armR[1]); ctx.rotate(P.armR * deg); ctx.translate(J.pomR[0], J.pomR[1]); mcRigDrawPart(ctx, 'pom_r'); ctx.restore();
    ctx.save(); ctx.translate(J.armL[0], J.armL[1]); ctx.rotate(P.armL * deg); ctx.translate(J.pomL[0], J.pomL[1]); mcRigDrawPart(ctx, 'pom_l'); ctx.restore();
  }
  ctx.restore();
}

// 依物理與演唱狀態即時挑選多幀圖檔（找不到或尚未載完時自動回退至基礎立繪，絕不空白閃爍）
function mcResolveActionSprite(actor, info) {
  const m = mcGetMember(actor.memberId);
  const f = m.frames;
  const st = info.state;
  const bp = mcRt.beatPhase + actor.slotOffset;

  if (f) {
    // 1. 摔痛坐地（星音／櫻桃專屬 m1_hurt / m3_hurt）
    if (st === 'hurt_sit' && f.hurt) {
      return { src: f.hurt, scaleKey: 'hurt', naturalFacing: 1, hasWalkFrame: false };
    }
    // 2. 櫻桃被拎起：哭哭伸手抱緊（m3_hurt）
    if (st === 'drag' && m.archetype === 'clingy_crybaby' && f.hurt) {
      return { src: f.hurt, scaleKey: 'hurt', naturalFacing: 1, hasWalkFrame: false };
    }
    // 3. 啦啦隊加油（星音／櫻桃專屬彩球 m1_cheer / m3_cheer）
    if (st === 'cheer' && f.cheer) {
      return { src: f.cheer, scaleKey: 'cheer', naturalFacing: 1, hasWalkFrame: false };
    }
    // 4. 爬牆（climb_a ↔ climb_b 5.0 FPS，自然面朝左牆 naturalFacing = -1）
    if (st === 'climb' && Array.isArray(f.climb) && f.climb.length) {
      const idx = Math.floor(actor.climbFrameT * 3.0) % f.climb.length;
      return { src: f.climb[idx], scaleKey: idx === 0 ? 'climb_a' : 'climb_b', naturalFacing: -1, hasWalkFrame: false };
    }
    // 5. 地面走路（6.5 FPS）與奔跑／追滑鼠（9.5 FPS），自然面朝左 naturalFacing = -1
    if ((st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out' ||
         st === 'run' || st === 'chase') && Array.isArray(f.walk) && f.walk.length) {
      const fps = (st === 'run' || st === 'chase') ? 4.8 : 3.2;
      const idx = Math.floor(actor.walkFrameT * fps) % f.walk.length;
      return { src: f.walk[idx], scaleKey: idx === 0 ? 'walk_a' : 'walk_b', naturalFacing: -1, hasWalkFrame: true };
    }
    // 6. 坐姿踢腳＋跟唱張嘴（sit_a 微笑踢左腳 ↔ sit_b 張嘴唱歌踢右腳）
    if (st === 'sit' && !info.guitarOn && Array.isArray(f.sit) && f.sit.length) {
      if (f.sit.length >= 2) {
        let idx;
        if (info.playing && info.vocalActive) {
          // 歌詞人聲發音時以音節韻律張嘴(sit_b)↔微笑(sit_a)跟唱
          idx = Math.sin(bp * 1.5 + actor.emoteT * 6.5) > -0.22 ? 1 : 0;
        } else if (info.playing) {
          idx = Math.floor(bp / Math.PI) % 2;
        } else {
          idx = Math.floor(actor.sitFrameT * 2.2) % 2;
        }
        return { src: f.sit[idx], scaleKey: idx === 0 ? 'sit_a' : 'sit_b', naturalFacing: 1, hasWalkFrame: false };
      }
      // 夜羽盤腿抱吉他坐姿（僅在自動造型時使用）
      const pinned = mcCfg.looks[m.id];
      if (!pinned || pinned === 'auto') {
        return { src: f.sit[0], scaleKey: 'guitar', naturalFacing: 1, hasWalkFrame: false };
      }
    }
    // 7. 演唱／偶像編舞中：two_step 地面踏步切走路幀、副歌高音衝刺切啦啦隊張嘴幀
    if ((st === 'sing' || st === 'dance') && !info.guitarOn && !info.isSquad) {
      if (info.dancePhrase === 1 && (info.vocalActive || st === 'dance') && Array.isArray(f.walk) && f.walk.length) {
        const idx = Math.floor(bp / Math.PI) % f.walk.length;
        return { src: f.walk[idx], scaleKey: idx === 0 ? 'walk_a' : 'walk_b', naturalFacing: -1, hasWalkFrame: true };
      }
      if ((info.highNote || (info.dancePhrase === 3 && info.vocalActive)) && f.cheer) {
        return { src: f.cheer, scaleKey: 'cheer', naturalFacing: 1, hasWalkFrame: false };
      }
    }
  }

  return { src: actor.src, scaleKey: actor.lookKey, naturalFacing: 1, hasWalkFrame: false };
}

// 嚴格 1:1 等比剛體繪製（ZERO mesh shearing, ZERO scaleX != scaleY distortion!）
function mcRender2DUnit(unitObj, info, forceDraw) {
  const actor = unitObj.actor;
  const baseRec = actor.imgRec;
  if (!baseRec || !baseRec.ready || !baseRec.img.naturalWidth) return;

  const picked = mcResolveActionSprite(actor, info);
  let activeRec = baseRec;
  let scaleKey = actor.lookKey;
  let naturalFacing = 1;
  let hasWalkFrame = false;

  if (picked.src && picked.src !== actor.src) {
    const fRec = mcGetImage(picked.src);
    if (fRec && fRec.ready && fRec.img.naturalWidth) {
      activeRec = fRec;
      scaleKey = picked.scaleKey;
      naturalFacing = picked.naturalFacing;
      hasWalkFrame = picked.hasWalkFrame;
    }
  }

  const img = activeRec.img;
  const ratio = img.naturalWidth / img.naturalHeight;
  const headNorm = MASCOT_HEAD_SCALE[actor.memberId + ':' + scaleKey] || 1.0;
  const dispH = Math.round(unitObj.dispH * headNorm);
  const dispW = Math.round(dispH * ratio);

  // 預留穩定邊距（涵蓋最高 1.22x 爬牆幀與啦啦隊跳躍高度），切換幀時 canvas 不反覆重設造成抖動
  const baseBoxH = Math.round(unitObj.dispH * 1.24);
  const baseBoxW = Math.max(dispW, Math.round(baseBoxH * 1.08));
  const padX = Math.round(baseBoxH * 0.30);
  const padTop = Math.round(baseBoxH * 0.28);
  const padBot = Math.round(baseBoxH * 0.10);
  const cw = baseBoxW + padX * 2;
  const ch = baseBoxH + padTop + padBot;
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  if (unitObj.cw !== cw || unitObj.ch !== ch || unitObj.dpr !== dpr) {
    unitObj.cw = cw;
    unitObj.ch = ch;
    unitObj.dpr = dpr;
    unitObj.dispW = Math.round(unitObj.dispH * 0.72);
    unitObj.canvas.width = Math.round(cw * dpr);
    unitObj.canvas.height = Math.round(ch * dpr);
    unitObj.canvas.style.width = cw + 'px';
    unitObj.canvas.style.height = ch + 'px';
    unitObj.canvas.style.bottom = (-padBot) + 'px';
    if (!mcCfg.squadMode && unitObj.unit) {
      unitObj.unit.style.width = Math.round(unitObj.dispH * 0.72) + 'px';
      unitObj.unit.style.height = unitObj.dispH + 'px';
    }
    forceDraw = true;
  }

  // 7A：星音日常帽 T 造型改用 60 FPS 分層 2D 骨架（眨眼、眼珠追滑鼠、雙馬尾彈簧、對嘴、關節連續動作）
  if (mcRigActive(actor)) {
    mcDrawRigUnit(unitObj, info, cw, ch, padBot, dpr);
    return;
  }

  const st = info.state;
  const activeAnim = st !== 'idle' || info.playing || info.sleepy || info.rubbing || info.dizzy ||
    actor.petT > 0 || actor.spinT > 0 || actor.landT > 0 || Math.abs(actor.pendAngle) > 0.002 ||
    actor.blushAmt > 0.01 || actor.tearAmt > 0.01 || actor.sweatAmt > 0.01 || actor.angerAmt > 0.01;

  const sig = activeAnim ? '' : ('S:' + info.facing + ':' + activeRec.src);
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
  const desiredFacing = info.facing || -1;
  // 嚴格純水平鏡像：naturalFacing === -1（左向圖）在朝右(+1)時翻轉；朝左(-1)不翻轉
  let flipX = (naturalFacing === -1)
    ? (desiredFacing > 0 ? -1 : 1)
    : (desiredFacing < 0 ? -1 : 1);

  const m = mcGetMember(actor.memberId);
  const dAmp = m.phys.danceAmp || 1.0;
  const bp = mcRt.beatPhase + actor.slotOffset;

  // 純剛體平移與旋轉（永遠等比 1:1，絕不 scaleX != scaleY！）
  let dx = 0;
  let dy = 0;
  let rot = 0;
  let pivotY = 0; // 0 = 腳底, -dispH * 0.84 = 衣領拎起點

  if (actor.petT > 0) {
    const p = 1 - actor.petT / 0.44;
    dy -= Math.sin(p * Math.PI) * 10;
    rot += Math.sin(p * Math.PI * 2) * 0.055;
  }
  if (info.rubbing) {
    rot += Math.sin(actor.emoteT * 10) * 0.045;
  }
  if (actor.spinT > 0) {
    const p = 1 - actor.spinT / 0.52;
    dy -= Math.sin(p * Math.PI) * 20;
    rot += p * Math.PI * 2;
    pivotY = -dispH * 0.5;
  }

  if (st === 'cheer') {
    // 4 小節啦啦隊加油編舞（每 2 小節切換動作，100% 著地彈跳）
    const barIdx = Math.floor(bp / (Math.PI * 8)) % 4;
    const hop = Math.max(0, Math.sin(bp));
    if (barIdx === 0) {
      dy -= hop * 11 * dAmp;
      rot += Math.sin(bp * 0.5) * 0.08;
    } else if (barIdx === 1) {
      dx += Math.sin(bp * 0.5) * 9;
      dy -= hop * 14 * dAmp;
      rot += Math.sin(bp * 0.5) * 0.10;
    } else if (barIdx === 2) {
      dy -= Math.abs(Math.sin(bp)) * 13 * dAmp;
      rot += Math.sin(bp) * 0.09;
    } else {
      dy -= hop * 18 * dAmp;
      rot += Math.sin(bp * 0.5) * 0.11;
    }
  } else if (st === 'sing' || st === 'dance') {
    const hop = Math.max(0, Math.sin(bp));
    if (info.guitarOn) {
      // 吉他彈唱模式：精準 BPM 刷弦點頭＋腳打拍子
      dy -= hop * 3.5;
      rot += Math.sin(bp * 0.5) * 0.045 + Math.sin(bp * 2) * 0.018;
    } else if (!info.vocalActive && st !== 'dance') {
      // 前奏／間奏：溫柔輕搖聆聽，不亂跳
      rot += Math.sin(bp * 0.5) * 0.032 * dAmp;
      dy -= hop * 2.2;
    } else if (info.dancePhrase === 1) {
      // Phrase 1 (two_step)：真實地面左右踏步（walk 幀或可愛剛體踏步）
      dy -= Math.abs(Math.sin(bp)) * (hasWalkFrame ? 4.5 : 6.5) * dAmp;
      rot += Math.sin(bp) * (hasWalkFrame ? 0.045 : 0.075) * dAmp;
    } else if (info.dancePhrase === 2) {
      // Phrase 2 (double_pop)：俐落雙拍彈跳＋俏皮歪頭
      dy -= Math.abs(Math.sin(bp)) * 9.5 * dAmp;
      rot += Math.sin(bp) * 0.075 * dAmp;
    } else if (info.dancePhrase === 3) {
      // Phrase 3 (chorus_star)：副歌鏡像轉身跳＋星光爆發
      dy -= hop * (info.highNote ? 15 : 10.5) * dAmp;
      rot += Math.sin(bp * 0.5) * 0.085 * dAmp;
    } else {
      // Phrase 0 (sway8)：輕快八分音符律動搖擺
      dy -= hop * 5.2 * dAmp;
      rot += Math.sin(bp * 0.5) * 0.055 * dAmp;
    }
  } else if (st === 'walk' || st === 'walk_to_target' || st === 'walk_in' || st === 'walk_out' || st === 'run' || st === 'chase') {
    const isRun = (st === 'run' || st === 'chase');
    const sw = Math.sin(actor.walkPhase);
    if (hasWalkFrame) {
      // 多幀行走／跑步：乾淨微幅腳步彈跳（4px / 5.5px）＋微微前傾
      dy -= Math.abs(sw) * (isRun ? 5.5 : 4.0);
      rot += (isRun ? 0.065 : 0.028) * desiredFacing + sw * 0.025;
    } else {
      // 夜羽／緋月／璃光：乾淨剛體可愛小碎步彈跳（±4.5° / ±6.5°，零比例變形！）
      dy -= Math.abs(sw) * (isRun ? 7.2 : 5.2);
      rot += sw * (isRun ? 0.11 : 0.078) + (isRun ? 0.045 : 0.02) * desiredFacing;
    }
  } else if (st === 'hop' || st === 'jump_up' || st === 'vault') {
    // 真實拋物線空中姿勢：依垂直速度微傾，落地回歸水平
    rot += mcClamp(info.vy * 0.00022, -0.14, 0.14) * desiredFacing;
  } else if (st === 'climb') {
    const cs = Math.sin(actor.climbPhase);
    dy += cs * 2.4;
    rot += cs * 0.06;
    pivotY = -dispH * 0.5;
  } else if (st === 'slip_fail') {
    dx += Math.sin(actor.emoteT * 42) * 2.2;
    rot += -0.14 * desiredFacing;
    pivotY = -dispH * 0.5;
  } else if (st === 'drag') {
    pivotY = -dispH * 0.84;
    rot += actor.pendAngle;
    if (m.archetype === 'clingy_crybaby') {
      dx += Math.sin(actor.emoteT * 34) * 1.5;
    }
  } else if (st === 'hurt_sit') {
    dy += dispH * 0.03;
    rot += Math.sin(actor.emoteT * 6.5) * 0.045;
  } else if (st === 'sit') {
    if (!info.perched) dy += dispH * 0.02;
    if (info.playing) {
      rot += Math.sin(bp * 0.5) * 0.048 * dAmp;
      dy -= Math.max(0, Math.sin(bp)) * 3.0;
    }
  } else if (st === 'wave' || st === 'greet') {
    rot += Math.sin(actor.wavePhase * 0.5) * 0.055;
  } else if (st === 'land') {
    dy += Math.sin(mcClamp(actor.landT / 0.22, 0, 1) * Math.PI) * 3.0;
  }

  // 安靜模式：演唱／跳舞／啦啦隊的彈跳與搖擺幅度一律減半，不再過動抖動
  if (st === 'sing' || st === 'dance' || st === 'cheer') { dx *= 0.5; dy *= 0.5; rot *= 0.5; }

  ctx.save();
  ctx.translate(ox + dx, oy + dy + pivotY);
  ctx.rotate(rot);
  ctx.scale(flipX, 1); // 僅純 ±1 水平鏡像，100% 保持 1:1 原圖比例！
  ctx.drawImage(img, -dispW * 0.5, -dispH - pivotY, dispW, dispH);

  // 疊加精簡動漫特效（嚴格錨定頭部區域，不遮五官）
  const s = dispH / 152;
  const eyeY = -dispH * 0.68 - pivotY;
  if (actor.blushAmt > 0.1) {
    ctx.save();
    ctx.globalAlpha = mcClamp(actor.blushAmt * 0.65, 0, 0.72);
    for (let side = -1; side <= 1; side += 2) {
      const bx = side * dispW * 0.20;
      const by = eyeY + 8 * s;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, 8.5 * s);
      g.addColorStop(0, 'rgba(255,112,158,0.52)');
      g.addColorStop(1, 'rgba(255,112,158,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, 8.5 * s, 0, Math.PI * 2);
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
    const oyStar = eyeY - 32 * s;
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
  gearBtn.title = '切換歌姬、造型、啦啦隊加油與互動設定';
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

  // 隨機夥伴步行串門子容器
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
    memberId: 'momo',
    actor: mcCreate2DActor('momo', 0),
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
  mcDom.fab = fab;
  mcDom.fabImg = fabImg;
  mcDom.cameo = cameo;
  mcDom.cameoBody = cameoBody;
  mcDom.cameoBub = cameoBub;
  mcDom.cameoFx = cameoFx;
  mcDom.pop = pop;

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

// ---------- 建立與同步 2D 舞台 ----------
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

function mcRenderStage() {
  if (!mcDom.root) return;
  const activeId = mcActiveMemberId();
  const activeMem = mcGetMember(activeId);

  mcPreloadMemberFrames(activeId);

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
    const lookKey = mcResolveLookKey(u.memberId, mcRt.guitarOn, mcRt.highNote, mcRt.effBpm, mcRt.playing, vid);
    const look = mcLookObj(m, lookKey);
    mcAssign2DSrc(u, look.src, look.key);
    mcRt.activeLookByMember[u.memberId] = lookKey;
  }

  if (mcCfg.squadMode && (mcMain.perchTarget || mcMain.climbTarget || mcMain.state === 'climb' || mcMain.state === 'jump_up')) {
    mcMain.perchTarget = null;
    mcMain.climbTarget = null;
    mcMain.jumpTarget = null;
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

function mcTargetSitY(tInfo, r) {
  if (!tInfo || !r) return 0;
  const dispH = mcMainDispH();
  const legHang = Math.round(dispH * 0.24);
  if (tInfo.edge === 'bottom') return r.bottom + Math.round(dispH * 0.20);
  return (tInfo.kind === 'cd' ? (r.top + 4) : r.top) + legHang;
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
  const floorY = mcFloorY();
  const dispH = mcMainDispH();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const checkCd = () => {
    const cdIds = ['lmDisc', 'ytCdDisc'];
    for (let i = 0; i < cdIds.length; i++) {
      if (excludeId && cdIds[i] === excludeId) continue;
      const r = mcIsVisibleRect(document.getElementById(cdIds[i]), 52, 52);
      if (r && mcHasPerchHeadroom(mcTargetSitY({ kind: 'cd', edge: 'top' }, r))) {
        return { kind: 'cd', id: cdIds[i], selector: '', edge: 'top', rect: r };
      }
    }
    const cov = document.querySelector('.lm-cov');
    const rc = mcIsVisibleRect(cov, 52, 52);
    if (rc && excludeId !== '.lm-cov' && mcHasPerchHeadroom(mcTargetSitY({ kind: 'cd', edge: 'top' }, rc))) {
      return { kind: 'cd', id: '', selector: '.lm-cov', edge: 'top', rect: rc };
    }
    return null;
  };

  const checkHomeCard = () => {
    const cardIds = ['homeHeroCard', 'miniDock'];
    for (let i = 0; i < cardIds.length; i++) {
      if (excludeId && cardIds[i] === excludeId) continue;
      const r = mcIsVisibleRect(document.getElementById(cardIds[i]), 100, 36);
      const sitY = r ? mcTargetSitY({ kind: 'card', edge: 'top' }, r) : 0;
      if (r && mcHasPerchHeadroom(sitY) && sitY < floorY - 36) {
        return { kind: 'card', id: cardIds[i], selector: '', edge: 'top', rect: r };
      }
    }

    // 首頁專輯封面卡片牆（優先選最高可見列中離主歌姬最近的一張，踩側邊爬上封面頂端！）
    const vCards = document.querySelectorAll('#homeVinylGrid .vCard');
    const cands = [];
    for (let i = 0; i < vCards.length; i++) {
      const sel = '#homeVinylGrid .vCard:nth-child(' + (i + 1) + ')';
      if (excludeId && sel === excludeId) continue;
      const r = mcIsVisibleRect(vCards[i], 88, 88);
      if (!r) continue;
      const sitY = mcTargetSitY({ kind: 'card', edge: 'top' }, r);
      if (!mcHasPerchHeadroom(sitY)) continue;
      if (sitY >= floorY - 36) continue;
      if (r.bottom > vh - 20) continue;
      if (r.left < 4 || r.right > vw - 4) continue;
      cands.push({ selector: sel, rect: r, cx: r.left + r.width * 0.5 });
    }
    if (cands.length) {
      let minTop = cands[0].rect.top;
      for (let i = 1; i < cands.length; i++) {
        if (cands[i].rect.top < minTop) minTop = cands[i].rect.top;
      }
      const topRow = cands.filter(c => c.rect.top <= minTop + 40);
      topRow.sort((a, b) => Math.abs(a.cx - mcMain.x) - Math.abs(b.cx - mcMain.x));
      const pool = topRow.slice(0, Math.min(3, topRow.length));
      const chosen = (Math.abs(pool[0].cx - mcMain.x) < 160 || pool.length === 1)
        ? pool[0]
        : pool[Math.floor(Math.random() * pool.length)];
      return { kind: 'card', id: '', selector: chosen.selector, edge: 'top', rect: chosen.rect };
    }

    // 若卡片頂緣空間皆不足，退而攀爬 #homeHeroCard 下緣（r.bottom）
    if (excludeId !== 'homeHeroCard') {
      const rh = mcIsVisibleRect(document.getElementById('homeHeroCard'), 100, 36);
      const sitBot = rh ? mcTargetSitY({ kind: 'card', edge: 'bottom' }, rh) : 0;
      if (rh && sitBot >= dispH + 12 && sitBot <= Math.min(vh - 76, floorY - 36)) {
        return { kind: 'card', id: 'homeHeroCard', selector: '', edge: 'bottom', rect: rh };
      }
    }
    return null;
  };

  if (preferKind === 'cd') return checkCd();
  if (preferKind === 'card') return checkHomeCard();
  if (mcIsHomeState()) return checkHomeCard() || checkCd();
  return checkCd() || checkHomeCard();
}

function mcFindCatchableLedge(x, prevY, curY, floorY) {
  const cands = [];
  const cdIds = ['lmDisc', 'ytCdDisc'];
  for (let i = 0; i < cdIds.length; i++) {
    const r = mcIsVisibleRect(document.getElementById(cdIds[i]), 52, 52);
    if (r) cands.push({ kind: 'cd', id: cdIds[i], selector: '', edge: 'top', rect: r });
  }
  const cov = document.querySelector('.lm-cov');
  const rc = mcIsVisibleRect(cov, 52, 52);
  if (rc) cands.push({ kind: 'cd', id: '', selector: '.lm-cov', edge: 'top', rect: rc });

  const cardIds = ['homeHeroCard', 'miniDock'];
  for (let i = 0; i < cardIds.length; i++) {
    const r = mcIsVisibleRect(document.getElementById(cardIds[i]), 100, 36);
    if (r) cands.push({ kind: 'card', id: cardIds[i], selector: '', edge: 'top', rect: r });
  }
  const vCards = document.querySelectorAll('#homeVinylGrid .vCard');
  for (let i = 0; i < vCards.length; i++) {
    const r = mcIsVisibleRect(vCards[i], 88, 88);
    if (r) cands.push({ kind: 'card', id: '', selector: '#homeVinylGrid .vCard:nth-child(' + (i + 1) + ')', edge: 'top', rect: r });
  }

  for (let i = 0; i < cands.length; i++) {
    const cand = cands[i];
    const r = cand.rect;
    const surfY = mcTargetSitY(cand, r);
    if (mcHasPerchHeadroom(surfY) && surfY < floorY - 36 &&
        x >= r.left - 12 && x <= r.right + 12 &&
        prevY <= surfY + 14 && curY >= surfY - 8) {
      return { cand, surfY };
    }
  }
  return null;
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
  const rawSitY = mcTargetSitY(tInfo, r);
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
  if (nextState === 'sing' || nextState === 'dance') {
    mcRt.danceAnchorX = mcMain.x;
  }
  if (mcDom.root) {
    const inAir = nextState === 'fall' || nextState === 'drag' || nextState === 'vault' ||
      nextState === 'slip_fail' || nextState === 'hop' || nextState === 'jump_up';
    mcDom.root.classList.toggle('mc-air', inAir);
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
  mcMain.jumpTarget = null;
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
  mcMain.jumpTarget = null;
  mcRt.cheerUntil = 0;
  mcRt.danceUntil = Date.now() + (durationMs || 14000);
  mcEnterState('dance');
  mcSpawnParticles(mcDom.fx, 'note', 4);
  mcSay(mcPick(m.dance), 3000);
}

function mcStartWalkTo(targetX, silent, fastRun) {
  if (mcCfg.squadMode) return;
  const halfW = mcMainHalfW();
  const clamped = mcClamp(targetX, halfW + 10, Math.max(halfW + 10, window.innerWidth - halfW - 10));
  if (mcMain.perchTarget) {
    mcHopOffPerch(true);
    return;
  }
  mcRt.cheerUntil = 0;
  mcRt.danceUntil = 0;
  mcMain.climbTarget = null;
  mcMain.jumpTarget = null;
  mcMain.walkTargetX = clamped;
  mcMain.facing = clamped >= mcMain.x ? 1 : -1;
  mcEnterState(fastRun ? 'run' : 'walk');
  mcRt.lastActiveAt = Date.now();
  if (!silent) {
    const m = mcGetMember(mcActiveMemberId());
    if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
    mcSay(fastRun ? '衝刺跑起來囉♪' : (m.archetype === 'sleepy' ? '慢慢走過去喔…' : '散步去囉♪'), 2000);
  }
}

// 地面 X 軸拋物線蹦跳（可連續蹦跳 1~3 次，100% 重力物理，零漂浮！）
function mcTriggerHop(hopsCount, dirOverride, silent) {
  if (!mcCfg.enabled || mcCfg.minimized) return;
  if (mcMain.perchTarget) {
    mcHopOffPerch(silent);
    return;
  }
  const m = mcGetMember(mcActiveMemberId());
  mcRt.lastActiveAt = Date.now();
  if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
  mcRt.cheerUntil = 0;
  mcRt.danceUntil = 0;
  mcMain.climbTarget = null;
  mcMain.jumpTarget = null;

  const halfW = mcMainHalfW();
  let dir = dirOverride;
  if (!dir) {
    if (mcMain.x < halfW + 140) dir = 1;
    else if (mcMain.x > window.innerWidth - halfW - 140) dir = -1;
    else dir = Math.random() < 0.5 ? -1 : 1;
  }
  mcMain.hopsLeft = Math.max(1, hopsCount || 1);
  mcMain.hopDir = dir;
  mcMain.facing = dir;
  mcMain.y = mcFloorY();
  mcMain.vx = dir * mcRand(115, 165);
  mcMain.vy = -mcRand(380, 445);
  mcEnterState('hop');
  mcSpawnParticles(mcDom.fx, 'dust', 2);
  if (!silent) {
    mcSay(mcPick(m.hop), 2200);
    mcSpawnParticles(mcDom.fx, 'note', 2);
  }
}

// 可愛追滑鼠衝刺（跑到滑鼠旁約 72px 煞車臉紅，絕不擋住點擊！）
function mcTriggerCursorChase() {
  if (mcCfg.squadMode || mcMain.perchTarget) return false;
  const now = Date.now();
  if ((now - mcRt.pointerAt) > 4500) return false;
  const dist = Math.abs(mcRt.pointerX - mcMain.x);
  if (dist < 110 || dist > 520) return false;

  const halfW = mcMainHalfW();
  const minX = halfW + 14;
  const maxX = Math.max(minX, window.innerWidth - halfW - 14);
  const stopX = mcClamp(mcRt.pointerX + (mcMain.x > mcRt.pointerX ? 74 : -74), minX, maxX);
  mcMain.walkTargetX = stopX;
  mcMain.facing = stopX >= mcMain.x ? 1 : -1;
  mcMain.climbTarget = null;
  mcMain.jumpTarget = null;
  mcEnterState('chase');
  return true;
}

function mcTriggerClimb(manual, preferKind) {
  if (!mcCfg.enabled || mcCfg.minimized) return false;
  if (mcCfg.squadMode) {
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
    mcRenderStage();
  }

  const m = mcGetMember(mcActiveMemberId());
  const anchors = mcComputeTargetAnchors(target, target.rect, mcMain.x);
  const floorY = mcFloorY();
  const heightDelta = floorY - anchors.sitY;
  // 低於 180px 的台階可選擇真實拋物線起跳（Y 軸爬／跳皆可，絕不空中飄！手動攀爬高度 > 90px 時必走爬牆展示連續攀登）
  const useJumpUp = (manual && heightDelta > 90)
    ? false
    : (heightDelta > 28 && heightDelta <= 180 && Math.random() < 0.45);
  const slipChance = m.phys.slipChance * (manual ? 0.2 : 1.0);

  mcMain.climbTarget = {
    kind: target.kind,
    id: target.id,
    selector: target.selector,
    edge: target.edge || 'top',
    climbX: anchors.climbX,
    sitX: anchors.sitX,
    sitY: anchors.sitY,
    startY: floorY,
    useJumpUp,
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

function mcLaunchJumpUp(ct) {
  const m = mcGetMember(mcActiveMemberId());
  const dy = ct.sitY - mcMain.y; // 負值（往上跳）
  const apexClear = 42;
  const peakY = Math.max(mcMainDispH() + 4, ct.sitY - apexClear);
  const upH = Math.max(24, mcMain.y - peakY);
  const downH = Math.max(12, ct.sitY - peakY);
  const vy0 = -Math.sqrt(2 * MASCOT_GRAVITY * upH);
  const tUp = -vy0 / MASCOT_GRAVITY;
  const tDown = Math.sqrt((2 * downH) / MASCOT_GRAVITY);
  const tTotal = Math.max(0.28, tUp + tDown);
  const vx0 = (ct.sitX - mcMain.x) / tTotal;

  mcMain.vx = vx0;
  mcMain.vy = vy0;
  mcMain.facing = ct.sitX >= mcMain.x ? 1 : -1;
  mcMain.jumpTarget = {
    kind: ct.kind,
    id: ct.id,
    selector: ct.selector,
    edge: ct.edge || 'top',
    sitX: ct.sitX,
    sitY: ct.sitY,
    stayMs: ct.stayMs,
    manual: ct.manual,
    tTotal,
    dy
  };
  mcMain.climbTarget = null;
  mcEnterState('jump_up');
  mcSpawnParticles(mcDom.fx, 'dust', 2);
  mcSay(mcPick(m.jumpUp), 2200);
}

function mcHopOffPerch(silent) {
  if (!mcMain.perchTarget) return;
  const m = mcGetMember(mcActiveMemberId());
  mcMain.perchTarget = null;
  mcMain.climbTarget = null;
  mcMain.jumpTarget = null;
  mcMain.skipCatchUntil = Date.now() + 650;
  mcRt.lastPerchEndAt = Date.now();
  mcMain.vx = (mcMain.x > window.innerWidth * 0.5 ? -1 : 1) * mcRand(65, 115);
  mcMain.vy = -210;
  mcMain.fallStartY = mcMain.y;
  mcMain.fromSlip = false;
  mcEnterState('fall');
  mcRenderStage();
  if (!silent) mcSay(mcPick(m.hopDown), 2000);
}

function mcTriggerSlip(fromPoke) {
  const m = mcGetMember(mcActiveMemberId());
  mcMain.climbTarget = null;
  mcMain.perchTarget = null;
  mcMain.jumpTarget = null;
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
  if (m.archetype === 'ojousama' || m.archetype === 'genki') mcSpawnParticles(mcDom.fx, 'star', 2);
  mcSay(mcPick(m.comfort), 2800);
  mcShowRx('happy', 2200);
  mcEnterState(mcRt.playing ? 'sing' : 'idle');
  mcScheduleNextRoam();
}

// ---------- 拖曳、摸頭搓揉、點一下、雙擊互動 ----------
function mcBindPointerInteractions(stageEl) {
  stageEl.addEventListener('pointermove', ev => {
    if (mcRt.drag || ev.buttons !== 0 || mcCfg.squadMode) return;
    if (mcMain.state === 'climb' || mcMain.state === 'fall' || mcMain.state === 'slip_fail' ||
        mcMain.state === 'vault' || mcMain.state === 'jump_up') return;

    const r = stageEl.getBoundingClientRect();
    if (ev.clientY < r.top - 8 || ev.clientY > r.top + r.height * 0.52) return;

    const now = Date.now();
    const dx = ev.clientX - mcRt.rub.lastX;
    if (Math.abs(dx) < 6) return;
    const dir = dx > 0 ? 1 : -1;
    mcRt.rub.lastX = ev.clientX;

    if (mcRt.rub.lastDir !== 0 && dir !== mcRt.rub.lastDir) {
      mcRt.rub.flips.push(now);
      while (mcRt.rub.flips.length && now - mcRt.rub.flips[0] > 850) mcRt.rub.flips.shift();
      if (mcRt.rub.flips.length >= 2) {
        mcRt.rub.activeUntil = now + 560;
        mcRt.lastActiveAt = now;
        if (mcRt.sleepy) { mcRt.sleepy = false; mcHideRx(); }
        if (mcMain.state === 'hurt_sit') {
          mcRt.rub.flips = [];
          mcComfortFromHurt();
          return;
        }
        const u = mcDom.units[0];
        if (u) {
          u.unit.classList.add('mc-blush');
          setTimeout(() => { if (u.unit) u.unit.classList.remove('mc-blush'); }, 700);
        }
        if (now - mcRt.rub.lastSpeakAt > 2500) {
          mcRt.rub.lastSpeakAt = now;
          const m = mcGetMember(mcActiveMemberId());
          mcSpawnParticles(mcDom.fx, 'heart', m.archetype === 'tsundere' ? 1 : 3);
          mcSay(mcPick(m.rub), 2400);
          mcShowRx('happy', 2000);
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
      mcMain.jumpTarget = null;
      mcMain.shakeEnergy = 0;
      mcMain.shakeLastDir = 0;
      mcEnterState('drag');
      const m = mcGetMember(mcActiveMemberId());
      mcSay(mcPick(m.drag), 2600);
      // 5 種性格專屬拎起貼紙反應
      if (m.archetype === 'sleepy') {
        mcShowRx('sleep', 2600);
        mcSpawnParticles(mcDom.fx, 'zzz', 2);
      } else {
        mcShowRx('shock', 2400);
      }
      if (m.archetype === 'clingy_crybaby') {
        mcSpawnParticles(mcDom.fx, 'tear', 2);
      }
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

  if (uObj) {
    uObj.actor.petT = 0.44;
    uObj.unit.classList.add('mc-blush');
    setTimeout(() => { if (uObj.unit) uObj.unit.classList.remove('mc-blush'); }, 760);
  }

  mcSpawnParticles(mcDom.fx, 'heart', m.archetype === 'tsundere' ? 1 : 3);
  if (m.archetype === 'ojousama') mcSpawnParticles(mcDom.fx, 'star', 2);
  mcSay(mcPick(m.pet), 2500);
  if (!mcCfg.squadMode) mcShowRx('happy', 1900);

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
  for (let i = 0; i < mcDom.units.length; i++) mcDom.units[i].actor.spinT = 0.52;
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
  const hardFall = !mcCfg.squadMode && checkHurt &&
    (mcMain.fromSlip || dropDist > 160 || impactVy > 560);

  mcSpawnParticles(mcDom.fx, 'dust', 2);
  for (let i = 0; i < mcDom.units.length; i++) mcDom.units[i].actor.landT = 0.22;
  mcMain.vx = 0;
  mcMain.vy = 0;

  if (hardFall) {
    const m = mcGetMember(mcActiveMemberId());
    mcMain.fromSlip = false;
    mcMain.hurtDuration = 3.8;
    mcEnterState('hurt_sit');
    mcSay(mcPick(m.hurt), 3200);
    mcShowRx('shock', 2600);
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

// ---------- 主角色 Shimeji 物理步進（100% 著地／爬牆／真實重力，零飄浮） ----------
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
    mcMain.y = floorY;
    mcMain.x = mcClamp(mcMain.x, minX, maxX);
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcCfg.autoRoam && !mcCfg.squadMode && !mcRt.reducedMotion &&
        !mcRt.playing && !mcRt.sleepy && now >= mcRt.bootGraceUntil && now >= mcMain.nextRoamAt) {
      mcRunAutonomousAction(now);
    }
  } else if (mcMain.state === 'sing' || mcMain.state === 'dance') {
    mcMain.y = floorY;
    mcMain.vy = 0;
    // 4 小節多段編舞：Phrase 1 (two_step) 在地板上真實左右踏步！
    if (!mcCfg.squadMode && !mcRt.guitarOn && mcMain.state === 'dance' && mcRt.dancePhrase === 1) {
      const targetX = mcClamp(mcRt.danceAnchorX + Math.sin(mcRt.beatPhase * 0.25) * 42, minX, maxX);
      const prevX = mcMain.x;
      mcMain.x = mcLerp(mcMain.x, targetX, Math.min(1, dt * 8));
      mcMain.vx = (mcMain.x - prevX) / dt;
      if (Math.abs(mcMain.vx) > 12) {
        mcMain.facing = mcMain.vx > 0 ? 1 : -1;
        mcRt.stepDustCooldown -= dt;
        if (mcRt.stepDustCooldown <= 0) {
          mcRt.stepDustCooldown = 0.36;
          mcSpawnParticles(mcDom.fx, 'stepDust', -mcMain.facing);
        }
      }
    } else {
      mcMain.x = mcClamp(mcMain.x, minX, maxX);
      mcMain.vx = 0;
    }
  } else if (mcMain.state === 'cheer') {
    mcMain.y = floorY;
    mcMain.x = mcClamp(mcMain.x, minX, maxX);
    mcMain.vx = 0;
    mcMain.vy = 0;
  } else if (mcMain.state === 'wave') {
    mcMain.y = floorY;
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcMain.stateT >= 2.2) {
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
      mcScheduleNextRoam();
    }
  } else if (mcMain.state === 'land') {
    mcMain.y = floorY;
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcMain.stateT >= 0.22) {
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
      mcScheduleNextRoam();
    }
  } else if (mcMain.state === 'hurt_sit') {
    mcMain.y = floorY;
    mcMain.x = mcClamp(mcMain.x, minX, maxX);
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcMain.stateT >= mcMain.hurtDuration) {
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
      mcScheduleNextRoam();
    }
  } else if (mcMain.state === 'walk' || mcMain.state === 'run' || mcMain.state === 'chase') {
    mcMain.y = floorY;
    mcMain.vy = 0;
    const isFast = (mcMain.state === 'run' || mcMain.state === 'chase');
    const dx = mcMain.walkTargetX - mcMain.x;
    const spd = isFast ? m.phys.runSpeed : m.phys.walkSpeed;
    if (Math.abs(dx) <= spd * dt + 3) {
      const wasChase = mcMain.state === 'chase';
      mcMain.x = mcMain.walkTargetX;
      mcMain.vx = 0;
      mcSaveFloorPos();
      if (wasChase) {
        mcSpawnParticles(mcDom.fx, 'dust', 2);
        const u = mcDom.units[0];
        if (u) {
          u.unit.classList.add('mc-blush');
          setTimeout(() => { if (u.unit) u.unit.classList.remove('mc-blush'); }, 900);
        }
        mcMain.facing = mcRt.pointerX >= mcMain.x ? 1 : -1;
        mcSay(mcPick(m.chase), 2400);
        mcShowRx('happy', 1800);
        mcEnterState('wave');
      } else {
        mcEnterState(mcRt.playing ? 'sing' : 'idle');
        mcScheduleNextRoam();
      }
    } else {
      const dir = dx > 0 ? 1 : -1;
      mcMain.facing = dir;
      mcMain.vx = dir * spd;
      mcMain.x = mcClamp(mcMain.x + mcMain.vx * dt, minX, maxX);
      mcRt.stepDustCooldown -= dt;
      if (mcRt.stepDustCooldown <= 0) {
        mcRt.stepDustCooldown = isFast ? 0.16 : 0.30;
        mcSpawnParticles(mcDom.fx, 'stepDust', -dir);
      }
    }
  } else if (mcMain.state === 'hop') {
    // 地面真實拋物線蹦跳（支持連跳 1~3 次）
    mcMain.vy += MASCOT_GRAVITY * dt;
    mcMain.x += mcMain.vx * dt;
    mcMain.y += mcMain.vy * dt;
    if (mcMain.x < minX) {
      mcMain.x = minX;
      mcMain.vx = Math.abs(mcMain.vx) * 0.6;
      mcMain.hopDir = 1;
      mcMain.facing = 1;
    } else if (mcMain.x > maxX) {
      mcMain.x = maxX;
      mcMain.vx = -Math.abs(mcMain.vx) * 0.6;
      mcMain.hopDir = -1;
      mcMain.facing = -1;
    }
    if (mcMain.y >= floorY) {
      mcMain.y = floorY;
      mcSpawnParticles(mcDom.fx, 'dust', 2);
      mcMain.hopsLeft--;
      if (mcMain.hopsLeft > 0) {
        mcMain.vx = mcMain.hopDir * mcRand(115, 165);
        mcMain.vy = -mcRand(340, 410);
        mcMain.facing = mcMain.hopDir;
      } else {
        mcMain.vx = 0;
        mcMain.vy = 0;
        mcSaveFloorPos();
        for (let i = 0; i < mcDom.units.length; i++) mcDom.units[i].actor.landT = 0.20;
        mcEnterState('land');
      }
    }
  } else if (mcMain.state === 'walk_to_target') {
    const ct = mcMain.climbTarget;
    const r = ct ? mcResolveTargetRect(ct) : null;
    if (!ct || !r || !mcHasPerchHeadroom(mcTargetSitY(ct, r))) {
      mcMain.climbTarget = null;
      mcEnterState(mcRt.playing ? 'sing' : 'idle');
      mcScheduleNextRoam();
      return;
    }
    const anchors = mcComputeTargetAnchors(ct, r, mcMain.x);
    ct.climbX = anchors.climbX;
    ct.sitX = anchors.sitX;
    ct.sitY = anchors.sitY;

    mcMain.y = floorY;
    const dx = ct.climbX - mcMain.x;
    const spd = m.phys.walkSpeed;
    if (Math.abs(dx) <= spd * dt + 4) {
      mcMain.x = ct.climbX;
      mcMain.vx = 0;
      mcMain.facing = ct.sitX >= ct.climbX ? 1 : -1;
      ct.startY = mcMain.y;
      if (ct.useJumpUp && (floorY - ct.sitY) <= 180) {
        mcLaunchJumpUp(ct);
      } else {
        mcEnterState('climb');
        mcSay(mcPick(m.climb), 2600);
      }
    } else {
      const dir = dx > 0 ? 1 : -1;
      mcMain.facing = dir;
      mcMain.vx = dir * spd;
      mcMain.x = mcClamp(mcMain.x + mcMain.vx * dt, minX, maxX);
      mcRt.stepDustCooldown -= dt;
      if (mcRt.stepDustCooldown <= 0) {
        mcRt.stepDustCooldown = 0.30;
        mcSpawnParticles(mcDom.fx, 'stepDust', -dir);
      }
    }
  } else if (mcMain.state === 'jump_up') {
    const jt = mcMain.jumpTarget;
    if (!jt) { mcEnterState('fall'); return; }
    mcMain.vy += MASCOT_GRAVITY * dt;
    mcMain.x = mcClamp(mcMain.x + mcMain.vx * dt, minX, maxX);
    mcMain.y += mcMain.vy * dt;

    if (mcMain.vy > 0 && mcMain.y >= jt.sitY - 4) {
      mcMain.x = jt.sitX;
      mcMain.y = jt.sitY;
      mcMain.vx = 0;
      mcMain.vy = 0;
      mcMain.perchTarget = {
        kind: jt.kind,
        id: jt.id,
        selector: jt.selector,
        edge: jt.edge || 'top',
        stayUntil: now + jt.stayMs,
        manual: jt.manual
      };
      mcMain.jumpTarget = null;
      mcEnterState('sit');
      mcRenderStage();
      mcSpawnParticles(mcDom.fx, 'dust', 2);
      mcSpawnParticles(mcDom.fx, 'note', 2);
      mcSay(mcPick(jt.kind === 'cd' ? m.sitCd : m.sitCard), 3000);
    } else if (mcMain.y >= floorY) {
      mcMain.y = floorY;
      mcMain.jumpTarget = null;
      mcLandImpact(false, mcMain.vy);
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
    mcMain.facing = ct.sitX >= ct.climbX ? 1 : -1;
    const goalY = ct.sitY + 14;
    const totalClimb = Math.max(40, ct.startY - goalY);
    const climbed = Math.max(0, ct.startY - mcMain.y);
    const prog = climbed / totalClimb;

    if (ct.willSlip && totalClimb > 105 && prog >= ct.slipProg) {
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
    const p = mcClamp(mcMain.stateT / 0.34, 0, 1);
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
        edge: ct.edge || 'top',
        stayUntil: now + ct.stayMs,
        manual: ct.manual
      };
      mcMain.climbTarget = null;
      mcMain.vaultFrom = null;
      mcEnterState('sit');
      mcRenderStage();
      mcSpawnParticles(mcDom.fx, 'note', 2);
      mcSay(mcPick(ct.kind === 'cd' ? m.sitCd : m.sitCard), 3000);
    }
  } else if (mcMain.state === 'sit') {
    mcMain.vx = 0;
    mcMain.vy = 0;
    if (mcMain.perchTarget) {
      const r = mcResolveTargetRect(mcMain.perchTarget);
      if (!r || !mcHasPerchHeadroom(mcTargetSitY(mcMain.perchTarget, r))) {
        mcHopOffPerch(true);
        return;
      }
      const anchors = mcComputeTargetAnchors(mcMain.perchTarget, r, mcMain.x);
      mcMain.x = mcLerp(mcMain.x, anchors.sitX, Math.min(1, dt * 10));
      mcMain.y = mcLerp(mcMain.y, anchors.sitY, Math.min(1, dt * 10));
      if (now >= mcMain.perchTarget.stayUntil) mcHopOffPerch(false);
    } else {
      mcMain.y = floorY;
      if (mcMain.stateT >= mcMain.sitDuration || mcRt.playing) {
        mcEnterState(mcRt.playing ? 'sing' : 'idle');
        mcScheduleNextRoam();
      }
    }
  } else if (mcMain.state === 'fall') {
    const prevY = mcMain.y;
    mcMain.vy += MASCOT_GRAVITY * dt;
    mcMain.x += mcMain.vx * dt;
    mcMain.y += mcMain.vy * dt;

    if (mcMain.x < minX) {
      mcMain.x = minX;
      mcMain.vx = Math.abs(mcMain.vx) * 0.45;
    } else if (mcMain.x > maxX) {
      mcMain.x = maxX;
      mcMain.vx = -Math.abs(mcMain.vx) * 0.45;
    }

    // 往下掉時若落在有足夠頂部空間的 CD 或任一排卡片頂緣，順勢坐穩
    if (!mcCfg.squadMode && !mcMain.fromSlip && mcMain.vy > 0 && now >= (mcMain.skipCatchUntil || 0)) {
      const caught = mcFindCatchableLedge(mcMain.x, prevY, mcMain.y, floorY);
      if (caught) {
        const cand = caught.cand;
        mcMain.y = caught.surfY;
        mcMain.vx = 0;
        mcMain.vy = 0;
        mcMain.perchTarget = {
          kind: cand.kind,
          id: cand.id,
          selector: cand.selector,
          edge: cand.edge || 'top',
          stayUntil: now + 30000,
          manual: true
        };
        mcEnterState('sit');
        mcRenderStage();
        mcSpawnParticles(mcDom.fx, 'note', 2);
        mcSay(mcPick(cand.kind === 'cd' ? m.sitCd : m.sitCard), 2600);
        return;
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

// 自主可愛日常行動（散步 / 連跳蹦蹦跳 / 追滑鼠煞車 / 爬封面或 CD / 坐地踢腳 / 隨機應援）
function mcRunAutonomousAction(now) {
  // 安靜桌寵：偶爾慢慢散步、坐下休息或懶懶爬上封面；不再主動亂跳、亂應援、追滑鼠
  const m = mcGetMember(mcActiveMemberId());
  const roll = Math.random();

  if (roll < 0.14 && (now - mcRt.lastPerchEndAt > 120000)) {
    if (mcTriggerClimb(false)) return;
  }
  if (roll < 0.40) {
    mcMain.sitDuration = mcRand(14, 26);
    mcEnterState('sit');
    if (Math.random() < 0.3) mcSay(mcPick(m.sitFloor), 2400);
    return;
  }
  if (roll < 0.55) {
    mcScheduleNextRoam();
    return;
  }

  const halfW = mcMainHalfW();
  const minX = halfW + 18;
  const maxX = Math.max(minX, window.innerWidth - halfW - 18);
  const step = mcRand(150, 340) * (Math.random() < 0.5 ? -1 : 1);
  let targetX = mcClamp(mcMain.x + step, minX, maxX);
  if (Math.abs(targetX - mcMain.x) < 65) {
    targetX = mcMain.x > window.innerWidth * 0.5 ? minX + mcRand(40, 140) : maxX - mcRand(40, 140);
  }
  mcStartWalkTo(targetX, true, false);
}

// ---------- 套用主角色 DOM 座標與邊緣氣泡避讓 ----------
function mcSyncMainDomPosition() {
  if (!mcDom.root) return;
  const stageH = mcDom.stage.offsetHeight || mcMainDispH();
  const stageW = mcDom.stage.offsetWidth || mcMainDispW();
  const left = Math.round(mcMain.x - stageW * 0.5);
  const top = Math.max(4, Math.round(mcMain.y - stageH));

  if (left !== mcMain.domX || top !== mcMain.domY) {
    mcMain.domX = left;
    mcMain.domY = top;
    mcDom.root.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
  }

  mcDom.root.classList.toggle('mc-edge-top', top < 56);
  mcDom.root.classList.toggle('mc-edge-left', left < 120);
  mcDom.root.classList.toggle('mc-edge-right', (left + stageW) > window.innerWidth - 120);
}

// ---------- 隨機夥伴步行串門子 ----------
function mcScheduleNextCameo() {
  clearTimeout(mcRt.cameoSchedTimer);
  if (!mcCfg.enabled || !mcCfg.cameoOn || mcCfg.squadMode || mcCfg.minimized || document.hidden) return;
  const waitMs = 75000 + Math.floor(Math.random() * 75000);
  mcRt.cameoSchedTimer = setTimeout(() => mcTriggerCameo(false), waitMs);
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
  if (pool.length > 1 && mcRt.lastCameoMember) pool = pool.filter(id => id !== mcRt.lastCameoMember);
  const pickId = mcPick(pool);
  const m = mcGetMember(pickId);
  mcPreloadMemberFrames(pickId);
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
  mcCameoSt.y = floorY;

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
    guitarOn: mcRt.guitarOn,
    vocalActive: mcRt.vocalActive,
    highNote: mcRt.highNote,
    dancePhrase: mcRt.dancePhrase,
    isSquad: false,
    perched: false,
    sleepy: false,
    rubbing: false,
    dizzy: false,
    vx,
    vy: 0,
    dragAx: 0,
    facing: mcCameoSt.facing
  };
  mcStep2DActor(u.actor, dt, cameoInfo);
  mcRender2DUnit(u, cameoInfo, false);
}

// ---------- 統一 RAF 驅動迴圈（背景／縮小／停用完全 0% CPU/GPU） ----------
function mcTick(ts) {
  mcRt.rafId = 0;
  if (!mcCfg.enabled || mcCfg.minimized || document.hidden) return;

  const dt = mcRt.lastTs ? mcClamp((ts - mcRt.lastTs) / 1000, 0.001, 0.05) : 0.016;
  mcRt.lastTs = ts;
  const now = Date.now();

  if (mcRt.playing || mcMain.state === 'cheer' || mcMain.state === 'dance') {
    mcRt.beatPhase += dt * (mcRt.effBpm / 60) * Math.PI * 2;
  }
  // 每 2 小節（8 拍）自動切換 4 段偶像編舞：sway8 → two_step → double_pop → chorus_star
  mcRt.dancePhrase = Math.floor(mcRt.beatPhase / (Math.PI * 16)) % 4;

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

  // 角色專屬即時粒子效果（櫻桃拎起飛淚 / 夜羽拎起 zZ / 啦啦隊閃光 / 跟唱音符）
  if (mcMain.state === 'drag' && arch === 'clingy_crybaby') {
    mcRt.tearCooldown -= dt;
    if (mcRt.tearCooldown <= 0) {
      mcRt.tearCooldown = 0.24;
      mcSpawnParticles(mcDom.fx, 'tear', 2);
    }
  }
  if (mcMain.state === 'drag' && arch === 'sleepy') {
    mcRt.sleepZzzCooldown -= dt;
    if (mcRt.sleepZzzCooldown <= 0) {
      mcRt.sleepZzzCooldown = 1.05;
      mcSpawnParticles(mcDom.fx, 'zzz', 1);
    }
  }
  if (mcMain.state === 'cheer') {
    mcRt.cheerFxCooldown -= dt;
    if (mcRt.cheerFxCooldown <= 0) {
      mcRt.cheerFxCooldown = 1.05;
      mcSpawnParticles(mcDom.fx, Math.random() < 0.5 ? 'star' : 'heart', 2);
    }
  }
  if (mcRt.playing && mcRt.vocalActive && (mcMain.state === 'sing' || mcMain.state === 'sit')) {
    mcRt.vocalNoteCooldown -= dt;
    if (mcRt.vocalNoteCooldown <= 0) {
      mcRt.vocalNoteCooldown = 0.95;
      mcSpawnParticles(mcDom.fx, 'note', 1);
    }
  }

  const mainUnits = mcDom.units;
  for (let i = 0; i < mainUnits.length; i++) {
    const u = mainUnits[i];
    const info = {
      state: mcMain.state,
      playing: mcRt.playing,
      guitarOn: mcRt.guitarOn,
      vocalActive: mcRt.vocalActive,
      highNote: mcRt.highNote,
      dancePhrase: mcRt.dancePhrase,
      isSquad: mcCfg.squadMode,
      perched: !!mcMain.perchTarget,
      sleepy: mcRt.sleepy,
      rubbing: isRubbing,
      dizzy: isDizzy,
      vx: mcMain.vx,
      vy: mcMain.vy,
      dragAx,
      facing: mcCfg.squadMode ? 1 : mcMain.facing
    };
    mcStep2DActor(u.actor, dt, info);
    mcRender2DUnit(u, info, false);
  }
  if (mcCameoSt.active) mcStepCameo(dt, now);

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

// ---------- 控制彈窗渲染與定位（質感極簡黑 OLED，零 VRM 雜訊） ----------
function mcPositionPop() {
  if (!mcDom.pop || !mcDom.root) return;
  const r = mcDom.root.getBoundingClientRect();
  const pw = mcDom.pop.offsetWidth || 292;
  const ph = mcDom.pop.offsetHeight || 400;
  let left = r.right - pw;
  if (left < 10) left = 10;
  if (left + pw > window.innerWidth - 10) left = window.innerWidth - pw - 10;
  let top = r.top - ph - 10;
  if (top < 12) top = Math.min(window.innerHeight - ph - 12, r.bottom + 10);
  if (top < 12) top = 12;
  mcDom.pop.style.left = Math.round(left) + 'px';
  mcDom.pop.style.top = Math.round(top) + 'px';
}

function mcSelectMember(mid) {
  if (!MASCOT_ROSTER[mid]) return;
  mcCfg.dutyMode = 'manual';
  mcCfg.member = mid;
  mcCfg.squadMode = false;
  mcSaveCfg();
  mcRenderStage();
  if (mcRt.popOpen) mcRenderPop();
  mcSay(mcPick(mcGetMember(mid).greet), 2600);
}

function mcRenderPop() {
  if (!mcDom.pop) return;
  const pop = mcDom.pop;
  pop.textContent = '';

  const dailyId = mcDailyMemberId();
  const activeId = mcActiveMemberId();
  const activeMem = mcGetMember(activeId);
  pop.style.setProperty('--mc-accent', activeMem.accent);

  // Header
  const head = mcEl('div', 'mcPopHead');
  const tw = mcEl('div', 'mcPopTitleWrap');
  const titleTxt = mcCfg.squadMode ? '5 人迷你演唱會' : activeMem.name + ' · ' + activeMem.title;
  const subTxt = '今日值班：' + mcGetMember(dailyId).name + '（5 人每日輪班）';
  tw.appendChild(mcEl('div', 'mcPopTitle', titleTxt));
  tw.appendChild(mcEl('div', 'mcPopSub', subTxt));
  const closeBtn = mcEl('button', 'mcPopClose', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '關閉');
  closeBtn.onclick = mcClosePop;
  head.appendChild(tw);
  head.appendChild(closeBtn);
  pop.appendChild(head);

  // Section 1: 5 位歌姬選角、每日輪班、5 人同台
  const s1 = mcEl('div', 'mcSec');
  const s1h = mcEl('div', 'mcSecHead');
  s1h.appendChild(mcEl('span', null, '值班歌姬'));
  s1h.appendChild(mcEl('span', null, '可拎起／搓頭／雙擊'));
  s1.appendChild(s1h);

  const modeRow = mcEl('div', 'mcModeRow');
  const dailyBtn = mcEl('button', 'mcPill' + (mcCfg.dutyMode === 'daily' && !mcCfg.squadMode ? ' on' : ''), '每日輪班');
  dailyBtn.type = 'button';
  dailyBtn.onclick = () => {
    mcCfg.dutyMode = 'daily';
    mcCfg.squadMode = false;
    mcSaveCfg();
    mcRenderStage();
    mcRenderPop();
    mcSay(mcPick(mcGetMember(mcActiveMemberId()).greet), 2400);
  };
  const squadBtn = mcEl('button', 'mcPill' + (mcCfg.squadMode ? ' on' : ''), '5 人同台');
  squadBtn.type = 'button';
  squadBtn.onclick = () => {
    mcCfg.squadMode = !mcCfg.squadMode;
    mcSaveCfg();
    if (mcCfg.squadMode) mcHideCameo(true);
    mcRenderStage();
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
    mb.onclick = () => mcSelectMember(mid);
    roster.appendChild(mb);
  }
  s1.appendChild(roster);
  pop.appendChild(s1);

  // Section 2: 髮型／服裝切換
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
    mcRenderStage();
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
      mcRenderStage();
      mcRenderPop();
      mcSay('換好新造型囉♡', 2200);
    };
    lookGrid.appendChild(lb);
  }
  s2.appendChild(lookGrid);
  pop.appendChild(s2);

  // Section 3: 即時動作與自由行動開關
  const s3 = mcEl('div', 'mcSec');
  const s3h = mcEl('div', 'mcSecHead');
  s3h.appendChild(mcEl('span', null, '即時互動動作'));
  s3h.appendChild(mcEl('span', null, '走路／跑跳／爬牆'));
  s3.appendChild(s3h);

  const actRow0 = mcEl('div', 'mcActRow');
  const cheerBtn = mcEl('button', 'mcPill' + (mcMain.state === 'cheer' ? ' on' : ''), '啦啦隊加油');
  cheerBtn.type = 'button';
  cheerBtn.onclick = () => { mcTriggerCheer(12000); mcRenderPop(); };
  const walkBtn = mcEl('button', 'mcPill', '散步 / 跑一跑');
  walkBtn.type = 'button';
  walkBtn.onclick = () => {
    if (mcCfg.squadMode) { mcToast('5 人同台模式不單獨散步喔～'); return; }
    const halfW = mcMainHalfW();
    const minX = halfW + 24;
    const maxX = Math.max(minX, window.innerWidth - halfW - 24);
    const dir = mcMain.x > window.innerWidth * 0.5 ? -1 : 1;
    mcStartWalkTo(mcClamp(mcMain.x + dir * mcRand(180, 360), minX, maxX), false, Math.random() < 0.45);
    mcClosePop();
  };
  actRow0.appendChild(cheerBtn);
  actRow0.appendChild(walkBtn);
  s3.appendChild(actRow0);

  const actRow1 = mcEl('div', 'mcActRow');
  const hopBtn = mcEl('button', 'mcPill', '跳一下');
  hopBtn.type = 'button';
  hopBtn.onclick = () => { mcTriggerHop(2, 0, false); mcClosePop(); };
  const climbBtn = mcEl('button', 'mcPill', mcMain.perchTarget ? '跳回地板' : '爬上封面／CD');
  climbBtn.type = 'button';
  climbBtn.onclick = () => {
    if (mcMain.perchTarget) {
      mcHopOffPerch(false);
      mcClosePop();
    } else if (mcTriggerClimb(true)) {
      mcClosePop();
    } else {
      mcRenderPop();
    }
  };
  actRow1.appendChild(hopBtn);
  actRow1.appendChild(climbBtn);
  s3.appendChild(actRow1);

  const actRow2 = mcEl('div', 'mcActRow');
  const danceBtn = mcEl('button', 'mcPill' + (mcMain.state === 'dance' ? ' on' : ''), '偶像跳舞');
  danceBtn.type = 'button';
  danceBtn.onclick = () => { mcTriggerDance(14000); mcRenderPop(); };
  const cameoBtn = mcEl('button', 'mcPill', '叫夥伴串門子');
  cameoBtn.type = 'button';
  cameoBtn.onclick = () => {
    if (mcCfg.squadMode) { mcToast('5 人已經全部同台囉！'); return; }
    mcTriggerCameo(true);
  };
  actRow2.appendChild(danceBtn);
  actRow2.appendChild(cameoBtn);
  s3.appendChild(actRow2);

  const roamRow = mcEl('label', 'mcToggleRow');
  roamRow.appendChild(mcEl('span', null, '自動自由行動'));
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
    mcMain.jumpTarget = null;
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
  if (!mcMain.perchTarget && mcMain.state !== 'climb' && mcMain.state !== 'fall' &&
      mcMain.state !== 'drag' && mcMain.state !== 'hop' && mcMain.state !== 'jump_up') {
    mcMain.y = mcFloorY();
  }
  mcRenderStage();
  mcSyncMainDomPosition();
  if (mcRt.popOpen) mcPositionPop();
}

// ---------- 低頻 220ms VocalRoom 狀態即時連動 ----------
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

  // 切歌偵測（冷靜期後才觸發自主爬 CD／串門子）
  const curVid = hasKtv ? String(ktv.videoId || '') : '';
  if (curVid && curVid !== mcRt.lastVideoId) {
    const prevVid = mcRt.lastVideoId;
    mcRt.lastVideoId = curVid;
    if (prevVid && !mcCfg.minimized && now >= mcRt.bootGraceUntil) {
      setTimeout(() => {
        if (!mcCfg.enabled || document.hidden) return;
        const tNow = Date.now();
        if (mcCfg.autoRoam && !mcCfg.squadMode && !mcMain.perchTarget &&
            mcMain.state === 'sing' && tNow - mcRt.lastCdPerchAt > 75000 && Math.random() < 0.28) {
          if (mcTriggerClimb(false, 'cd')) {
            mcRt.lastCdPerchAt = tNow;
            return;
          }
        }
        if (mcCfg.cameoOn && !mcCfg.squadMode && !mcCameoSt.active &&
            tNow - mcRt.lastCameoEndAt >= 45000 && Math.random() < 0.45) {
          mcTriggerCameo(false, mcPick(['我也要聽這首♪', '新歌開唱囉！', '偷看一下～']));
        }
      }, 3600);
    }
  }

  const isHome = mcIsHomeState();
  if (isHome && !mcRt.wasHome) {
    if (mcMain.perchTarget && mcMain.perchTarget.kind === 'cd') mcHopOffPerch(true);
  } else if (!isHome && mcRt.wasHome) {
    if (mcMain.perchTarget && mcMain.perchTarget.kind === 'card' && !mcMain.perchTarget.manual) {
      mcHopOffPerch(true);
    }
  }
  mcRt.wasHome = isHome;

  // 音準連準 → 自動切換彩球啦啦隊加油！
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
      if (streakMs >= 800 && now - mcRt.lastGoodCheerAt >= 45000) {
        mcRt.lastGoodCheerAt = now;
        const m = mcGetMember(mcActiveMemberId());
        if (mcMain.state === 'sing' || mcMain.state === 'idle') {
          mcTriggerCheer(5500, mcPick(m.cheer));
        } else {
          mcShowRx('happy', 2400);
          mcSpawnParticles(mcDom.fx, 'heart', 3);
          mcSay(mcPick(m.cheer), 2500);
        }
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

  // 待機打盹
  const activeMem = mcGetMember(mcActiveMemberId());
  if (playing || isScoringNow || mcMain.state === 'walk' || mcMain.state === 'run' ||
      mcMain.state === 'chase' || mcMain.state === 'hop' || mcMain.state === 'walk_to_target' ||
      mcMain.state === 'climb' || mcMain.state === 'jump_up' || mcMain.state === 'drag' ||
      mcMain.state === 'hurt_sit' || mcMain.state === 'cheer' || mcMain.state === 'dance') {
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
    mcDom.root.classList.toggle('mc-sing-vocal', playing && vocalActive);
  }

  if (playing && highNote && !mcCfg.minimized && now - mcRt.lastHighFxAt >= 1400) {
    mcRt.lastHighFxAt = now;
    mcSpawnParticles(mcDom.fx, 'star', 2);
  }

  if (guitarOn !== prevGuitar) {
    mcRt.lastOutfitAt = now;
    mcRenderStage();
    if (guitarOn && !mcCfg.minimized) mcSay(mcPick(MASCOT_GUITAR_LINES), 2200);
  } else if ((highNote !== prevHigh || playing !== prevPlay) && now - mcRt.lastOutfitAt >= 2500) {
    mcRt.lastOutfitAt = now;
    mcRenderStage();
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
    mcRenderStage();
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
      mcToast('歌姬桌寵已開啟');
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

// ---------- 啟動流程（右下角清晰登場＋歡迎小跳＋4.2s 氣泡＋38s 穩定可見） ----------
function mcBoot() {
  if (mcRt.booted) return;
  mcRt.booted = true;
  mcRt.reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  mcRt.bootGraceUntil = Date.now() + 38000;

  mcLoadCfg();
  mcBuildDom();
  mcBindControls();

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

  // 登場歡迎小跳＋4.2 秒問候氣泡
  if (mcCfg.enabled && !mcCfg.minimized) {
    mcMain.hopsLeft = 1;
    mcMain.hopDir = mcMain.facing;
    mcMain.vx = 0;
    mcMain.vy = -290;
    mcEnterState('hop');
    setTimeout(() => {
      if (!mcCfg.enabled || mcCfg.minimized) return;
      mcSay(mcPick(mcGetMember(mcActiveMemberId()).greet), 4200);
      mcSpawnParticles(mcDom.fx, 'note', 2);
    }, 520);
  }

  window.__singMascot = {
    getState: () => ({
      enabled: mcCfg.enabled,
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
      dancePhrase: mcRt.dancePhrase,
      beatMs: mcRt.beatMs,
      physState: mcMain.state,
      facing: mcMain.facing,
      x: Math.round(mcMain.x),
      y: Math.round(mcMain.y),
      floorY: Math.round(mcFloorY()),
      perchActive: !!mcMain.perchTarget,
      perchKind: mcMain.perchTarget ? mcMain.perchTarget.kind : ''
    }),
    setEnabled: mcSetEnabled,
    selectMember: mcSelectMember,
    triggerCheer: ms => mcTriggerCheer(ms || 12000),
    triggerDance: ms => mcTriggerDance(ms || 14000),
    triggerWalk: tx => mcStartWalkTo(typeof tx === 'number' ? tx : mcRand(120, Math.max(220, window.innerWidth - 120)), false, false),
    triggerRun: tx => mcStartWalkTo(typeof tx === 'number' ? tx : mcRand(120, Math.max(220, window.innerWidth - 120)), false, true),
    triggerHop: n => mcTriggerHop(n || 2, 0, false),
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
