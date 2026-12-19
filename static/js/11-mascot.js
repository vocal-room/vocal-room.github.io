// =====================================================================
// VocalRoom 桌寵「小哼」——「跟著你的輸入動」那一類的桌寵（玩法像 Bongo Cat，角色和畫是原創的）
//  - 全部是程式畫的向量部件（MASCOT_CHAR）：身體、音符觸角、眼睛（眨眼／瞇眼笑）、嘴巴（閉／小 o／張大）、
//    兩隻小手（放著／舉起／拍下）、小打擊墊桌。每個動作都是同一組部件變形，所以永遠是同一隻。
//  - 你唱歌：嘴巴跟音量開合、音高往上往下身體跟著歪；唱準了瞇眼笑、輕輕跳一下。
//  - 放歌沒唱：兩隻手跟著拍子輪流拍墊子（有拍點資料就照拍點，沒有就照歌的速度）。
//  - 按鍵盤、點畫面：拍一下（鍵盤左半邊用左手、右半邊用右手；點畫面用靠近的那隻手）。
//  - 沒事：呼吸、隨機眨眼；很久沒事會打瞌睡；唱完分析出來有一個小反應；點牠會開心一下。
//  - 只坐在「底下沒有字、按鈕、封面、會捲動的清單」的空位，每頁自己找；找不到就先藏起來。從不走動。
//  - 不推動版面：掛在 body、position:fixed；分頁藏起來就全停；系統「減少動態」時只留嘴巴、手、眼睛的變化。
//  - 頂層宣告一律 mc / MASCOT_ 開頭；不出聲、不碰歌詞、不寫任何紀錄。
// =====================================================================
(() => {
'use strict';

const MASCOT_STORE_KEY = 'sing-mascot-v2';   // 新角色小哼用新鍵：不沿用舊桌寵的「關」(12-19)

// ---------- 角色定義（換角色只換這一塊；部件名稱、錨點照這個格式給，引擎就照樣能動） ----------
// 座標都在 viewBox 裡（寬 120、高 102）。顏色一律用 CSS class（mascot.css 依三種主題給顏色），不要寫死在這裡。
// 必備部件：antenna、body、eyesOpen、eyesHappy、cheeks、mouth0（閉）、mouth1（小 o）、mouth2（張大）、
//           desk、padL、padR、pawL、pawR；defs 放漸層／裁切（id 一律 mcg 開頭，整頁不能重複）。
// pivots：各部件轉動／縮放的中心點。hit：可以點的範圍（佔整個框的百分比）。
const MASCOT_BODY_D = 'M60 30C83 30 98 46 98 67C98 81 93 91 85 97L35 97C27 91 22 81 22 67C22 46 37 30 60 30Z';
const MASCOT_CHAR = {
  id: 'xiaoheng',
  name: '小哼',
  viewBox: [0, 0, 120, 102],
  miniViewBox: [19, 6, 82, 82],          // 收起時只露出頭（不畫桌子和手）
  hit: { left: 17, top: 22, width: 66, height: 64 },
  pivots: {
    sway: [60, 96],      // 整隻歪頭、跳的支點（屁股）
    antenna: [60, 31],   // 觸角根部
    eyes: [60, 61],
    mouth: [60, 66],
    pawL: [42, 84],
    pawR: [78, 84]
  },
  parts: {
    defs:
      '<linearGradient id="mcgNote" gradientUnits="userSpaceOnUse" x1="58" y1="8" x2="74" y2="30">' +
        '<stop offset="0" class="mcStopA"/><stop offset="1" class="mcStopB"/></linearGradient>' +
      '<clipPath id="mcgBodyClip"><path d="' + MASCOT_BODY_D + '"/></clipPath>',
    // 觸角＝一個八分音符的符尾，跟著拍子彈
    antenna:
      '<path class="mcNoteLine" d="M60 31.5C59.4 25 60.2 17.5 61.2 10.5" fill="none" stroke-width="3.2" stroke-linecap="round"/>' +
      '<path class="mcNoteFill" d="M61.2 9.2C66.5 10.2 72.6 13.6 73.4 19.6C73.8 22.8 72.2 25.6 69.4 26.8C70.8 24.4 70.9 21.6 69.2 19.4C67.4 17 64.4 15.8 61.4 15.6Z"/>',
    // 圓滾滾的麻糬身體：底色、下半部陰影、左上亮點、外框
    body:
      '<path class="mcFillBody" d="' + MASCOT_BODY_D + '"/>' +
      '<g clip-path="url(#mcgBodyClip)"><ellipse class="mcFillShade" cx="60" cy="93" rx="44" ry="19"/></g>' +
      '<ellipse class="mcFillHi" cx="45" cy="42" rx="9.5" ry="5.2" transform="rotate(-24 45 42)"/>' +
      '<path class="mcRimLine" d="' + MASCOT_BODY_D + '" fill="none" stroke-width="2.4"/>',
    eyesOpen:
      '<ellipse class="mcFillInk" cx="47.5" cy="61" rx="3.9" ry="5.1"/>' +
      '<ellipse class="mcFillInk" cx="72.5" cy="61" rx="3.9" ry="5.1"/>' +
      '<circle class="mcFillWhite" cx="48.9" cy="59" r="1.35"/>' +
      '<circle class="mcFillWhite" cx="73.9" cy="59" r="1.35"/>',
    eyesHappy:
      '<path class="mcInkLine" d="M43.2 62.6Q47.5 56.4 51.8 62.6" fill="none" stroke-width="2.5" stroke-linecap="round"/>' +
      '<path class="mcInkLine" d="M68.2 62.6Q72.5 56.4 76.8 62.6" fill="none" stroke-width="2.5" stroke-linecap="round"/>',
    cheeks:
      '<ellipse class="mcFillCheek" cx="38.5" cy="69" rx="5.4" ry="3.3"/>' +
      '<ellipse class="mcFillCheek" cx="81.5" cy="69" rx="5.4" ry="3.3"/>',
    mouth0: '<path class="mcInkLine" d="M56 69.2Q60 72.6 64 69.2" fill="none" stroke-width="2" stroke-linecap="round"/>',
    mouth1: '<ellipse class="mcFillMouth" cx="60" cy="71" rx="2.7" ry="3.1"/>',
    mouth2: '<ellipse class="mcFillMouth" cx="60" cy="72" rx="5.2" ry="6.4"/><ellipse class="mcFillTongue" cx="60" cy="75.8" rx="3.3" ry="2.1"/>',
    // 小打擊墊桌：細長的檯面＋兩塊圓墊（拍到會亮）
    desk:
      '<rect class="mcFillDesk" x="8" y="84" width="104" height="15" rx="7.5"/>' +
      '<rect class="mcFillDeskTop" x="11" y="84" width="98" height="3.2" rx="1.6"/>',
    padL: '<ellipse class="mcFillPad" cx="42" cy="85.8" rx="12.6" ry="2.9"/>',
    padR: '<ellipse class="mcFillPad" cx="78" cy="85.8" rx="12.6" ry="2.9"/>',
    pawL:
      '<ellipse class="mcFillBody mcRimLine" cx="42" cy="83.2" rx="8.2" ry="5.8" stroke-width="2"/>' +
      '<path class="mcToe" d="M38.6 85.6v-1.7M42 86.1v-1.9M45.4 85.6v-1.7" fill="none" stroke-width="1.3" stroke-linecap="round"/>',
    pawR:
      '<ellipse class="mcFillBody mcRimLine" cx="78" cy="83.2" rx="8.2" ry="5.8" stroke-width="2"/>' +
      '<path class="mcToe" d="M74.6 85.6v-1.7M78 86.1v-1.9M81.4 85.6v-1.7" fill="none" stroke-width="1.3" stroke-linecap="round"/>'
  }
};

// ---------- 大小與時間（理由都寫在 tools/design/桌寵BongoCat式進度.md） ----------
// 三種大小：放得下就用大的；連最小都放不下就先藏起來（不硬擠到字或按鈕上）
const MASCOT_SIZES = [
  { k: 'full', w: 120 },
  { k: 'small', w: 86 },
  { k: 'tiny', w: 58 }
];
const MASCOT_MINI = { k: 'mini', w: 44, h: 44 };
const MASCOT_TIMING = {
  checkMs: 1500,        // 每 1.5 秒確認一次現在的位置底下還是空的（約 110 個點、1 毫秒內）
  quickGapMs: 90,       // 腳下的畫面一變就確認；只是字或樣式一直在變（計時、歌詞變色）時最多每 0.09 秒一次
  searchGapMs: 700,     // 兩次「整頁找空位」最少間隔
  searchBackoffMaxMs: 6000, // 整頁都沒空位時，越等越久再找（1.5 → 3 → 6 秒），換頁／改視窗大小就重來
  sleepAfterMs: 120000, // 2 分鐘沒聲音、沒放歌、沒按鍵 → 打瞌睡（醒著時才眨眼、呼吸）
  blinkGapS: [2.2, 6.0],
  voiceHoldMs: 600      // 停一下換氣不算停唱，免得嘴巴、手一直切換
};
// 鍵盤左半邊（左手打的那些鍵）用左手拍，其他用右手；空白鍵兩手一起
const MASCOT_LEFT_KEYS = new Set([
  'Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT',
  'CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB',
  'ControlLeft', 'AltLeft', 'MetaLeft', 'Escape', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6'
]);
// 「底下有東西」：可以點的、圖片／封面、畫布（音高條）、影片框、播放條、頂列、浮出的選單
const MASCOT_BUSY_SEL = 'a[href],button,input,select,textarea,label,summary,details,' +
  '[role="button"],[role="link"],[role="tab"],[role="slider"],[role="checkbox"],[role="switch"],[role="radio"],' +
  '[role="option"],[role="menuitem"],[role="listbox"],[role="dialog"],[onclick],[tabindex]:not([tabindex="-1"]),' +
  '[contenteditable="true"],canvas,video,iframe,img,svg,picture,audio,#miniDock,#top,.float';


// ---------- 設定（只存開／關、收起、兩個玩法開關；舊版其他欄位原樣保留，不會弄丟） ----------
const mcCfg = { enabled: true, minimized: false, keyTaps: true, beatTaps: true };
let mcRawCfg = {};

// ---------- 執行期狀態 ----------
const mcRt = {
  booted: false,
  reduced: false,
  syncTimer: 0,
  rafId: 0,
  lastFrame: 0,
  blinkTimer: 0,
  moreTimer: 0,
  scrollTimer: 0,
  resizeTimer: 0,
  moveTimer: 0,
  quickTimer: 0,
  lastQuickAt: -1e9,
  spotVW: 0,             // 找到位置時的視窗大小
  spotVH: 0,
  burstN: 0,             // 同一段程式裡已經馬上確認了幾次
  burstArmed: false,
  quickN: 0,             // 測試用：馬上確認做了幾次、共花幾毫秒
  quickMs: 0,
  quickMax: 0,
  mutTargets: new Set(), // 上次確認之後變動過的元素
  mutAll: false,
  mutSeenAt: new WeakMap(), // 每個元素上次改 class／樣式的時間（分辨「一直在變」和「忽然冒出來」）
  pickBest: false,
  happyTimer: 0,
  // 位置
  spot: null,            // {x, y, w, h, k}
  shown: false,
  sig: '',
  nextCheckAt: 0,
  lastSearchAt: 0,
  backoff: MASCOT_TIMING.checkMs,
  lastScrollAt: 0,
  scrollHidden: false,
  hover: false,
  popOpen: false,
  // 讀到的網站狀態
  playing: false,
  singState: false,      // 錄音中、唱歌中、練這一句
  micOn: false,
  line: -1,
  lastOut: undefined,
  lastSingEndAt: 0,
  // 動作
  level: 0,
  mouth: -1,
  mouthScale: '',
  pitchCenter: null,
  tilt: 0,
  faceY: 0,
  lastVoiceAt: -1e9,
  happyUntil: 0,
  happyOn: false,
  hopStart: -1e9,
  hopN: 0,
  flick: 0,
  sway: 0,
  swayDir: 1,
  pawsUp: false,
  pawT1: [0, 0],
  pawT2: [0, 0],
  nextPaw: 0,
  beatVid: '',
  beatList: null,
  beatBpm: 0,
  beatIdx: -1,
  beatSongT: null,
  onsetGraph: null,
  onsetAn: null,
  onsetBuf: null,
  onsetAvg: 0,
  onsetLast: 0,
  tuneFrame: 0,
  lastHeartAt: 0,
  lastInputAt: Date.now(),
  sleeping: false,
  lastZAt: 0,
  fxCount: 0,
  outSway: '',
  outAnt: '',
  outFace: ''
};

const mcDom = { root: null, svg: null, sway: null, antenna: null, face: null, mouth2: null, fx: null, hit: null, more: null, pop: null };

// ---------- 小工具 ----------
function mcClamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function mcRand(lo, hi) { return lo + Math.random() * (hi - lo); }
function mcEl(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function mcToast(msg) {
  try { if (typeof toast === 'function') toast(msg, 2200, 'now'); } catch (_) {}
}

// ---------- 設定存取 ----------
function mcLoadCfg() {
  try {
    const raw = (typeof sget === 'function')
      ? sget(MASCOT_STORE_KEY, null)
      : JSON.parse(localStorage.getItem(MASCOT_STORE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      mcRawCfg = raw;
      if (typeof raw.enabled === 'boolean') mcCfg.enabled = raw.enabled;
      if (typeof raw.minimized === 'boolean') mcCfg.minimized = raw.minimized;
      if (typeof raw.keyTaps === 'boolean') mcCfg.keyTaps = raw.keyTaps;
      if (typeof raw.beatTaps === 'boolean') mcCfg.beatTaps = raw.beatTaps;
    }
  } catch (_) {}
}
function mcSaveCfg() {
  const payload = Object.assign({}, mcRawCfg, {
    enabled: mcCfg.enabled,
    minimized: mcCfg.minimized,
    keyTaps: mcCfg.keyTaps,
    beatTaps: mcCfg.beatTaps
  });
  mcRawCfg = payload;
  try {
    if (typeof sset === 'function') sset(MASCOT_STORE_KEY, payload);
    else localStorage.setItem(MASCOT_STORE_KEY, JSON.stringify(payload));
  } catch (_) {}
}

// ---------- 用角色定義組出 SVG ----------
function mcOrigin(p) { return 'transform-origin:' + p[0] + 'px ' + p[1] + 'px'; }
function mcBuildSvg(ch) {
  const P = ch.parts, V = ch.pivots;
  const g = (cls, inner, pivot) => '<g class="' + cls + '"' + (pivot ? ' style="' + mcOrigin(pivot) + '"' : '') + '>' + inner + '</g>';
  return '<svg class="mcSvg" xmlns="http://www.w3.org/2000/svg" viewBox="' + ch.viewBox.join(' ') +
    '" aria-hidden="true" focusable="false"><defs>' + P.defs + '</defs>' +
    g('mcSway',
      g('mcBreath',
        g('mcAntenna', P.antenna, V.antenna) +
        P.body +
        g('mcFace',
          g('mcEyes', g('mcEyesOpen', P.eyesOpen, V.eyes) + g('mcEyesHappy', P.eyesHappy)) +
          P.cheeks +
          g('mcMouth mcM0', P.mouth0) + g('mcMouth mcM1', P.mouth1) + g('mcMouth mcM2', P.mouth2, V.mouth)
        ), V.sway),
      V.sway) +
    g('mcDesk', P.desk + g('mcPad mcPadL', P.padL) + g('mcPad mcPadR', P.padR)) +
    g('mcPaw mcPawL', P.pawL, V.pawL) + g('mcPaw mcPawR', P.pawR, V.pawR) +
    '</svg>';
}

function mcBuildDom() {
  if (mcDom.root) return;
  const root = mcEl('div');
  root.id = 'mcRoot';
  root.dataset.mouth = '0';
  const poke = mcEl('div', 'mcPoke');
  const tpl = document.createElement('template');
  tpl.innerHTML = mcBuildSvg(MASCOT_CHAR);
  const svg = tpl.content.firstChild;
  poke.appendChild(svg);
  const fx = mcEl('div', 'mcFx');
  fx.setAttribute('aria-hidden', 'true');
  const hit = mcEl('button', 'mcHit');
  hit.type = 'button';
  hit.setAttribute('aria-label', '桌寵' + MASCOT_CHAR.name + '（點一下打招呼，按右鍵開設定）');
  const H = MASCOT_CHAR.hit;
  hit.style.cssText = 'left:' + H.left + '%;top:' + H.top + '%;width:' + H.width + '%;height:' + H.height + '%';
  const more = mcEl('button', 'mcMore');
  more.type = 'button';
  more.setAttribute('aria-label', MASCOT_CHAR.name + '的設定');
  more.title = MASCOT_CHAR.name + '的設定';
  more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/></svg>';
  root.appendChild(poke);
  root.appendChild(fx);
  root.appendChild(hit);
  root.appendChild(more);
  document.body.appendChild(root);

  mcDom.root = root;
  mcDom.svg = svg;
  mcDom.sway = svg.querySelector('.mcSway');
  mcDom.antenna = svg.querySelector('.mcAntenna');
  mcDom.face = svg.querySelector('.mcFace');
  mcDom.mouth2 = svg.querySelector('.mcM2');
  mcDom.fx = fx;
  mcDom.hit = hit;
  mcDom.more = more;

  hit.addEventListener('click', ev => {
    ev.stopPropagation();
    if (mcCfg.minimized) { mcSetMinimized(false); return; }
    mcPoke();
    if (ev.pointerType !== 'mouse') mcShowMore(3200);
  });
  hit.addEventListener('contextmenu', ev => { ev.preventDefault(); mcOpenPop(); });
  more.addEventListener('click', ev => { ev.stopPropagation(); mcTogglePop(); });
  root.addEventListener('pointerenter', ev => {
    if (ev.pointerType !== 'mouse') return;
    mcRt.hover = true;
    mcShowMore(0);
  });
  root.addEventListener('pointerleave', ev => {
    if (ev.pointerType !== 'mouse') return;
    mcRt.hover = false;
    if (!mcRt.popOpen) mcHideMoreSoon(900);
  });
}

// ---------- 迷你播放條在哪（地板） ----------

// 效能（12-18）：找空位時要知道迷你播放條在哪（舊版 mcFloorY 每幀都問）；以前每次 getBoundingClientRect，別的程式這一幀改過樣式後再讀
// ＝逼瀏覽器當場重排整頁（約 0.9 ms／幀）。改成記住上次量到的 top／height，只在「可能改變」時重量：
//   * 播放條自己或上層（#app、body、html）任何屬性變了（class、hidden、style、data-*…）
//     ——MutationObserver，而且每次讀之前先 takeRecords()，同一段程式剛改的也馬上算數；
//   * <head> 裡的樣式表有增減或改動；整頁樣式表的數量或停用狀態變了（document.styleSheets）；
//     播放條被搬到別的上層、或換成另一個元素；
//   * 視窗大小變了（innerWidth／innerHeight，媒體查詢跟著變）；播放條大小變了（ResizeObserver，保險用）。
// 播放條是 position:fixed、高度寫死（modes.css），top／height 只跟上面這些有關，所以跟每次量一樣
// （tools/checks/perf_cache.py 用假的頁面逐項改過比對；實機每幀新舊並排比對）。沒有 MutationObserver 的瀏覽器照舊每次量。
const _mcDock = { el: null, chain: null, mo: null, ro: null, dirty: true, top: 0, height: 0, w: -1, h: -1, sheets: '' };
function _mcSheetSig() {
  const ss = document.styleSheets;
  let sig = String(ss.length);
  for (let i = 0; i < ss.length; i++) if (ss[i].disabled) sig += ',' + i;
  return sig;
}
function _mcDockChainOk(dock, chain) {
  let n = dock.parentElement;
  for (let i = 0; i < chain.length; i++, n = n && n.parentElement) {
    if (n !== chain[i]) return false;
  }
  return n == null;
}
function _mcDockWatch(dock) {
  const st = _mcDock;
  if (st.mo) st.mo.disconnect();
  if (st.ro) st.ro.disconnect();
  st.el = dock;
  st.chain = [];
  st.mo = st.ro = null;
  st.dirty = true;
  for (let n = dock.parentElement; n; n = n.parentElement) st.chain.push(n);
  if (typeof MutationObserver !== 'function') return;
  st.mo = new MutationObserver(() => { st.dirty = true; });
  st.mo.observe(dock, { attributes: true });
  for (let i = 0; i < st.chain.length; i++) st.mo.observe(st.chain[i], { attributes: true });
  if (document.head) st.mo.observe(document.head, { attributes: true, childList: true, subtree: true, characterData: true });
  if (typeof ResizeObserver === 'function') {
    st.ro = new ResizeObserver(() => { st.dirty = true; });
    st.ro.observe(dock);
  }
}
function _mcDockBox(dock) {
  const st = _mcDock;
  if (st.el !== dock || !_mcDockChainOk(dock, st.chain)) _mcDockWatch(dock);
  if (!st.mo) return dock.getBoundingClientRect();
  if (st.mo.takeRecords().length) st.dirty = true;
  const w = window.innerWidth, h = window.innerHeight, sheets = _mcSheetSig();
  if (st.dirty || w !== st.w || h !== st.h || sheets !== st.sheets) {
    const r = dock.getBoundingClientRect();
    st.top = r.top;
    st.height = r.height;
    st.w = w;
    st.h = h;
    st.sheets = sheets;
    st.dirty = false;
  }
  return st;
}

function mcMiniDockClearance() {
  const dock = document.getElementById('miniDock');
  if (dock && !dock.hidden) {
    const r = _mcDockBox(dock);
    if (r.height > 10 && r.top < window.innerHeight) {
      return Math.max(84, Math.round(window.innerHeight - r.top + 8));
    }
  }
  const appEl = document.getElementById('app');
  const hasDock = document.body.classList.contains('hasMiniDock') ||
    (appEl && appEl.classList.contains('hasMiniDock'));
  return hasDock ? 88 : 14;
}

// ---------- 找空位：底下不能有字、按鈕、封面、畫布、會捲動的清單 ----------
// 這一點最上面的東西（桌寵自己在找的時候整隻點擊穿透，不會擋到自己）
function mcOwnText(el) {
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 3 && /\S/.test(n.data)) return true;
  }
  return false;
}
// 在會捲動（內容比框大）的區塊裡 → 內容會從底下滑過去，不能坐；整頁本身會捲動時，除非在固定位置的東西裡
function mcInScroller(el, sc, docScrolls) {
  let p = el;
  while (p && p !== document.body && p !== document.documentElement) {
    let r = sc.get(p);
    if (r === undefined) {
      const cs = getComputedStyle(p);
      const oy = cs.overflowY, ox = cs.overflowX;
      r = ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 2) ||
          ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth + 2) ? 1
        : (cs.position === 'fixed' ? 2 : 0);
      sc.set(p, r);
    }
    if (r === 1) return true;
    if (r === 2) return false;
    p = p.parentElement;
  }
  return docScrolls;
}
function mcElBusy(el, ctx) {
  const c = ctx.el.get(el);
  if (c !== undefined) return c;
  let v = false;
  try {
    if (el.closest(MASCOT_BUSY_SEL)) v = true;
    else {
      const cs = getComputedStyle(el);
      const cur = cs.cursor;
      if (cur === 'pointer' || cur === 'grab' || cur === 'move' || cur === 'text') v = true;
      else if (cs.backgroundImage && cs.backgroundImage.indexOf('url(') >= 0) v = true;
      else if (mcOwnText(el)) v = true;
      else if (mcInScroller(el, ctx.sc, ctx.docScrolls)) v = true;
    }
  } catch (_) { v = true; }
  ctx.el.set(el, v);
  return v;
}
// 桌寵自己擋在這個點上（量現在的位置時）：往下看，拿桌寵底下第一個東西。
// 不用「暫時改成點擊穿透」：改 pointer-events 會讓瀏覽器整頁重算（唱歌中的聽歌模式實測一次 0.4～0.8 秒）
function mcPointEl(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el || !el.closest || !el.closest('#mcRoot,#mcPop')) return el;
  const all = document.elementsFromPoint(x, y);
  for (let i = 0; i < all.length; i++) if (!all[i].closest('#mcRoot,#mcPop')) return all[i];
  return null;
}
function mcPointBusy(x, y, ctx) {
  const el = mcPointEl(x, y);
  if (!el || el === document.body || el === document.documentElement) return ctx.docScrolls;
  if (mcElBusy(el, ctx)) return true;
  if (ctx.hit) ctx.hit.add(el);
  return false;
}
// 設成點擊穿透（pointer-events:none）的字、圖示、封面點不到 → 從框裡點到的空白元素往下找，只看跟框重疊的子元素
function mcHiddenContent(x, y, w, h, hit) {
  const R = x + w, B = y + h, seen = new Set();
  const visit = (el, depth) => {
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (seen.has(c) || c.id === 'mcRoot' || c.id === 'mcPop') continue;
      seen.add(c);
      const r = c.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0 && r.left < R && r.right > x && r.top < B && r.bottom > y)) continue;
      const cs = getComputedStyle(c);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      if (cs.pointerEvents === 'none' && (mcOwnText(c) || /^(img|svg|canvas|video|picture|iframe)$/i.test(c.tagName) ||
          cs.backgroundImage.indexOf('url(') >= 0)) return true;
      if (depth < 40 && visit(c, depth + 1)) return true;
    }
    return false;
  };
  for (const el of hit) if (visit(el, 0)) return true;
  return false;
}
function mcNewCtx() {
  const se = document.scrollingElement || document.documentElement;
  return { el: new Map(), sc: new Map(), docScrolls: !!(se && se.scrollHeight > se.clientHeight + 2) };
}
// 整個框每 12 px 取一點（最小的按鈕、圖示、一行字都會被取到）；先查最下、最上兩排，擋到就很快放棄
function mcBoxFree(x, y, w, h, ctx) {
  const vw = window.innerWidth, vh = window.innerHeight;
  if (x < 2 || y < 2 || x + w > vw - 2 || y + h > vh - 2) return false;
  const cols = Math.max(2, Math.ceil(w / 12) + 1), rows = Math.max(2, Math.ceil(h / 12) + 1);
  const x0 = x + 2, y0 = y + 2, dx = (w - 4) / (cols - 1), dy = (h - 4) / (rows - 1);
  const order = [rows - 1, 0];
  for (let r = 1; r < rows - 1; r++) order.push(r);
  ctx.hit = new Set();
  for (let k = 0; k < order.length; k++) {
    const py = y0 + order[k] * dy;
    for (let c = 0; c < cols; c++) {
      if (mcPointBusy(x0 + c * dx, py, ctx)) return false;
    }
  }
  return !mcHiddenContent(x, y, w, h, ctx.hit);
}
function mcSizeList() {
  if (mcCfg.minimized) return [MASCOT_MINI];
  const vb = MASCOT_CHAR.viewBox;
  return MASCOT_SIZES.map(s => ({ k: s.k, w: s.w, h: Math.round(s.w * vb[3] / vb[2]) }));
}
// 找的順序：左邊選單欄底部（由下往上，放不下就縮小）→ 播放條上方那一排（由左往右）
function mcFindSpot() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const floorY = vh - mcMiniDockClearance();
  let nr = null;
  const nav = document.getElementById('appNav');
  if (nav) {
    const r = nav.getBoundingClientRect();
    if (r.width > 40 && r.height > 200 && r.right > 0 && r.left < vw) nr = r;
  }
  const ctx = mcNewCtx();
  const sizes = mcSizeList();
  // 0) 左欄留給小哼的固定座位（#anMascotSlot）：有就坐這裡，歌單分類再多也不會沒位子
  const slot = document.getElementById('anMascotSlot');
  if (slot) {
    const r = slot.getBoundingClientRect();
    if (r.height > 30 && r.width > 40) {
      for (let i = 0; i < sizes.length; i++) {
        const S = sizes[i];
        if (S.w > r.width - 4 || S.h > r.height) continue;
        const x = Math.round(r.left + (r.width - S.w) / 2), y = Math.round(r.bottom - S.h - 2);
        if (mcBoxFree(x, y, S.w, S.h, ctx)) return { x, y, w: S.w, h: S.h, k: S.k };
      }
    }
  }
  // 1) 左邊選單欄：能放多大放多大（窄欄就縮小），同一頁的各分頁（歌詞／練唱／吉他譜）都坐同一個地方，不亂跑
  if (nr) {
    for (let i = 0; i < sizes.length; i++) {
      const S = sizes[i];
      if (nr.width < S.w + 4) continue;
      const x = Math.round(nr.left + (nr.width - S.w) / 2);
      for (let y = Math.round(Math.min(nr.bottom, floorY) - S.h - 4); y >= nr.top + 24; y -= 10) {
        if (mcBoxFree(x, y, S.w, S.h, ctx)) return { x, y, w: S.w, h: S.h, k: S.k };
      }
    }
  }
  // 2) 沒有選單欄（手機）或欄裡都滿了：播放條正上方那一排，由左往右
  for (let i = 0; i < sizes.length; i++) {
    const S = sizes[i];
    const y = Math.round(floorY - S.h - 2);
    for (let x = nr ? Math.round(nr.right + 10) : 6; x + S.w <= vw - 6; x += 16) {
      if (mcBoxFree(x, y, S.w, S.h, ctx)) return { x, y, w: S.w, h: S.h, k: S.k };
    }
  }
  return null;
}
function mcSetShown(on) {
  if (mcRt.shown === on) return;
  mcRt.shown = on;
  if (typeof mcSyncMenuAndSettings === 'function' && mcDom.root) mcSyncMenuAndSettings();
  if (on) mcDom.root.classList.remove('mc-now');
  mcDom.root.classList.toggle('mc-on', on);
  // 12-19：隱藏時過渡若被瀏覽器凍結（背景分頁／窗格被隱藏）會卡在半透明影子 → 過渡時間後強制全隱藏
  clearTimeout(mcRt.ghostT);
  if (on){ mcDom.root.style.removeProperty('opacity'); mcDom.root.style.removeProperty('visibility'); }
  else mcRt.ghostT = setTimeout(() => { if (!mcRt.shown && mcDom.root){ mcDom.root.style.opacity = '0'; mcDom.root.style.visibility = 'hidden'; } }, 320);
  if (!on) { mcRt.hover = false; mcHideMore(); if (mcRt.popOpen) mcClosePop(); }
  else mcStartRaf();   // 出現時跑幾格，把手、嘴巴對回現在的狀態
}
// 腳下冒出東西：立刻消失（不淡出，一格都不蓋到）；之後照平常規則找新位置
function mcHideNow() {
  clearTimeout(mcRt.moveTimer);
  if (!mcRt.shown) return;
  mcDom.root.classList.add('mc-now');
  mcSetShown(false);
}
function mcSpotFree(s) {
  return mcBoxFree(s.x, s.y, s.w, s.h, mcNewCtx());
}
// 腳下的畫面有變（按鈕冒出來、換頁、結束錄音、彈出說明）→ 不等例行的 1.5 秒，馬上確認一次。
// 變動很多時（唱歌中計時、歌詞逐字變色）最多每 0.09 秒確認一次：先看變動的元素有沒有碰到桌寵的位置（便宜），碰到了才逐點確認
function mcQuickCheck() {
  mcRt.quickTimer = 0;
  const P = mcRt.mutTargets, all = mcRt.mutAll, s = mcRt.spot;
  mcRt.mutAll = false;
  if (!mcRt.shown || !s || !mcDom.root || !mcCfg.enabled || document.hidden) { P.clear(); return; }
  const t0 = performance.now();
  mcRt.lastQuickAt = t0;
  const L = s.x, T = s.y, R = s.x + s.w, B = s.y + s.h;   // 變動的元素要真的碰到桌寵的框（貼在旁邊的播放條計時不算）
  let near = all;
  if (!near) {
    for (const t of P) {
      if (!t.isConnected) continue;
      const r = t.getBoundingClientRect();
      if (r.left < R && r.right > L && r.top < B && r.bottom > T) { near = true; break; }
    }
  }
  P.clear();
  const free = !near || mcSpotFree(s);
  const dt = performance.now() - t0;
  mcRt.quickN++;
  mcRt.quickMs += dt;
  if (dt > mcRt.quickMax) mcRt.quickMax = dt;
  if (free) return;
  mcHideNow();
  mcRt.nextCheckAt = Math.min(mcRt.nextCheckAt, performance.now() + 260);   // 等版面穩定再找新位置
}
// 這裡只記下「哪些元素變了」，再決定要多快確認：
//   * 會讓東西冒出來、換版面的變動（hidden、data-state、open、aria-*、加進新元素、整頁換 class）
//     → 馬上整個框逐點確認（這一格畫出來之前）；
//   * 一陣子沒動的元素忽然改了 class／樣式／字 → 馬上看它有沒有碰到桌寵的框，碰到才逐點確認；
//   * 一直在變的（唱歌中的計時、歌詞逐字變色、進度條）→ 最多每 0.09 秒看一次有沒有碰到框。
// 同一段程式連續改很多次（換頁時常見）：確認 4 次後就先讓開（立刻消失），等版面穩定再回來，免得一直逼瀏覽器重排
// 視窗大小變了、resize 事件還沒送到（瀏覽器要到下一格才送）：版面已經換了，舊位置不算數 → 立刻消失、重找
function mcViewportMoved() {
  if (window.innerWidth === mcRt.spotVW && window.innerHeight === mcRt.spotVH) return false;
  mcHideNow();
  mcRt.spot = null;
  mcRt.nextCheckAt = Math.min(mcRt.nextCheckAt, performance.now() + 260);
  return true;
}
function mcBurstReset() { mcRt.burstN = 0; mcRt.burstArmed = false; }
function mcOnMutate(recs) {
  if (!mcRt.shown || !mcRt.spot || mcViewportMoved()) return;
  const root = mcDom.root, pop = mcDom.pop, P = mcRt.mutTargets, app = document.getElementById('app');
  const now = performance.now(), seenAt = mcRt.mutSeenAt;
  let layout = false, fresh = false;
  for (let i = 0; i < recs.length; i++) {
    const rec = recs[i];
    let t = rec.target;
    if (t && t.nodeType === 3) t = t.parentElement;   // 字改了：看它所在的元素
    if (!t || t.nodeType !== 1 || t === root) continue;
    if (root.contains(t) || (pop && pop.contains(t))) continue;
    if (rec.type === 'attributes') {
      const n = rec.attributeName;
      if (rec.oldValue === t.getAttribute(n)) continue;   // 設成一樣的值（有些程式每格都設一次 hidden）：什麼都沒變
      if (n !== 'class' && n !== 'style') layout = true;
      else if (n === 'class' && (t === app || t === document.body)) layout = true;
    } else if (rec.type === 'childList' && !layout) {
      const add = rec.addedNodes;
      for (let k = 0; k < add.length; k++) if (add[k].nodeType === 1) { layout = true; break; }
    }
    const last = seenAt.get(t);
    seenAt.set(t, now);
    if (last === undefined || now - last > 600) fresh = true;   // 這個元素一陣子沒動了
    if (mcRt.mutAll || P.has(t)) continue;
    if (P.size >= 64) { mcRt.mutAll = true; continue; }   // 一次變很多：直接逐點確認
    P.add(t);
  }
  if (layout) mcRt.mutAll = true;   // 版面可能整個動了（被推過來的按鈕自己沒變）：整個框逐點確認
  if (!P.size && !mcRt.mutAll) return;
  if (layout || fresh) {
    if (mcRt.burstN < 4) {
      mcRt.burstN++;
      if (!mcRt.burstArmed) {   // 這段程式跑完就重算（MessageChannel 不會被背景計時器拖慢）
        mcRt.burstArmed = true;
        if (mcBurstChan) mcBurstChan.port2.postMessage(0); else setTimeout(mcBurstReset, 0);
      }
      clearTimeout(mcRt.quickTimer);
      mcQuickCheck();
      return;
    }
    if (layout) {   // 還在大改版面：先讓開
      clearTimeout(mcRt.quickTimer);
      mcRt.quickTimer = 0;
      P.clear();
      mcRt.mutAll = false;
      mcHideNow();
      mcRt.nextCheckAt = Math.min(mcRt.nextCheckAt, now + 260);
      return;
    }
  }
  if (mcRt.quickTimer) return;
  const wait = mcRt.lastQuickAt + MASCOT_TIMING.quickGapMs - now;
  if (wait <= 0) mcQuickCheck();
  else mcRt.quickTimer = setTimeout(mcQuickCheck, wait);
}
const mcBurstChan = typeof MessageChannel === 'function' ? new MessageChannel() : null;
if (mcBurstChan) mcBurstChan.port1.onmessage = mcBurstReset;
function mcPlaceAt(s) {
  const root = mcDom.root;
  const prev = mcRt.spot;
  const sizeChanged = !prev || prev.w !== s.w || prev.h !== s.h;
  const move = () => {
    if (sizeChanged) {
      root.style.width = s.w + 'px';
      root.style.height = s.h + 'px';
      root.dataset.size = s.k;
    }
    root.style.transform = 'translate3d(' + s.x + 'px,' + s.y + 'px,0)';
    mcRt.spot = s;
    mcRt.spotVW = window.innerWidth;
    mcRt.spotVH = window.innerHeight;
    mcSetShown(true);
  };
  if (prev && mcRt.shown && (prev.x !== s.x || prev.y !== s.y || sizeChanged)) {
    // 換位置：淡出再淡入，不走過畫面
    mcSetShown(false);
    clearTimeout(mcRt.moveTimer);
    mcRt.moveTimer = setTimeout(move, 190);
    mcRt.spot = s;
  } else {
    move();
  }
}
// 確認現在的位置（便宜）；不行才整頁找（貴一點，所以有間隔、找不到時越等越久）
function mcCheckSpot(forceSearch) {
  if (!mcDom.root || !mcCfg.enabled || document.hidden) return;
  const now = performance.now();
  const s = mcRt.spot;
  const ok = !!s && mcSpotFree(s);
  if (s && !ok) mcHideNow();   // 原位被蓋住：先立刻消失，不在字或按鈕上淡出
  if (mcRt.popOpen || mcRt.hover) { mcRt.nextCheckAt = now + MASCOT_TIMING.checkMs; return; }
  if (ok && !forceSearch) {
    mcRt.spotVW = window.innerWidth;   // 在現在的視窗大小下確認過
    mcRt.spotVH = window.innerHeight;
    if (!mcRt.shown) mcSetShown(true);
    mcRt.backoff = MASCOT_TIMING.checkMs;
    mcRt.nextCheckAt = now + MASCOT_TIMING.checkMs;
    return;
  }
  if (now - mcRt.lastSearchAt < MASCOT_TIMING.searchGapMs) {
    if (s && mcRt.shown) mcSetShown(false);
    mcRt.nextCheckAt = mcRt.lastSearchAt + MASCOT_TIMING.searchGapMs;
    return;
  }
  mcRt.lastSearchAt = now;
  const spot = mcFindSpot();
  if (spot) {
    mcPlaceAt(spot);
    mcRt.backoff = MASCOT_TIMING.checkMs;
    mcRt.nextCheckAt = now + MASCOT_TIMING.checkMs;
  } else {
    mcSetShown(false);
    mcRt.nextCheckAt = now + mcRt.backoff;
    mcRt.backoff = Math.min(mcRt.backoff * 2, MASCOT_TIMING.searchBackoffMaxMs);
  }
}
function mcResetSearch(delayMs) {
  mcRt.backoff = MASCOT_TIMING.checkMs;
  mcRt.lastSearchAt = 0;
  mcRt.nextCheckAt = performance.now() + (delayMs || 0);
}
// 底下的清單開始捲動、而且就在桌寵下面 → 先藏起來，停下來再確認
function mcOnScroll(ev) {
  if (!mcRt.shown || !mcRt.spot) return;
  const now = performance.now();
  if (now - mcRt.lastScrollAt > 200 && !mcRt.scrollHidden) {
    const t = ev.target;
    const el = (t === document || t === window || !t || !t.getBoundingClientRect) ? null : t;
    const s = mcRt.spot;
    const r = el ? el.getBoundingClientRect() : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    if (r.left < s.x + s.w && r.right > s.x && r.top < s.y + s.h && r.bottom > s.y) {
      mcRt.scrollHidden = true;
      mcSetShown(false);
    }
  }
  mcRt.lastScrollAt = now;
  if (mcRt.scrollHidden) {
    clearTimeout(mcRt.scrollTimer);
    mcRt.scrollTimer = setTimeout(() => {
      mcRt.scrollHidden = false;
      mcRt.lastSearchAt = 0;
      mcCheckSpot(false);
    }, 240);
  }
}

// ---------- 小動作 ----------
function mcFx(kind, n) {
  if (!mcDom.fx || mcRt.reduced || !mcRt.shown) return;
  const glyph = kind === 'heart' ? '♥' : (kind === 'z' ? 'z' : '♪');
  for (let i = 0; i < (n || 1) && mcRt.fxCount < 5; i++) {
    const p = mcEl('span', 'mcFxP mcFx-' + kind, glyph);
    p.style.left = (kind === 'z' ? mcRand(58, 70) : mcRand(54, 78)).toFixed(1) + '%';
    p.style.top = mcRand(14, 26).toFixed(1) + '%';
    p.style.setProperty('--dx', mcRand(-8, 10).toFixed(1) + 'px');
    p.style.animationDelay = (i * 0.16).toFixed(2) + 's';
    mcRt.fxCount++;
    const done = () => { mcRt.fxCount--; p.remove(); };
    p.addEventListener('animationend', done, { once: true });
    mcDom.fx.appendChild(p);
  }
}
function mcSetHappy(ms) {
  mcRt.happyUntil = Math.max(mcRt.happyUntil, performance.now() + ms);
  if (!mcRt.happyOn) {
    mcRt.happyOn = true;
    mcDom.root.classList.add('mc-happy');
  }
  clearTimeout(mcRt.happyTimer);
  mcRt.happyTimer = setTimeout(mcHappyTick, ms + 20);
}
function mcHappyTick() {
  if (performance.now() >= mcRt.happyUntil) {
    mcRt.happyOn = false;
    if (mcDom.root) mcDom.root.classList.remove('mc-happy');
  } else {
    mcRt.happyTimer = setTimeout(mcHappyTick, mcRt.happyUntil - performance.now() + 20);
  }
}
function mcHop(n) {
  if (mcRt.reduced) return;
  mcRt.hopStart = performance.now();
  mcRt.hopN = n || 1;
  mcWake();
  mcStartRaf();
}
function mcFlick(deg) {
  if (mcRt.reduced) return;
  mcRt.flick = deg;
  mcStartRaf();
}
// 手：放著（預設）／舉起（放歌時兩拍之間）／拍下（約 0.11 秒）
function mcTap(side) {
  const root = mcDom.root;
  if (!root || !mcRt.shown || mcCfg.minimized) return;
  const L = side ? 'R' : 'L';
  const up = 'mc-p' + L + '-up', tap = 'mc-p' + L + '-tap';
  clearTimeout(mcRt.pawT1[side]);
  clearTimeout(mcRt.pawT2[side]);
  const end = () => {
    root.classList.remove(tap);
    if (mcRt.pawsUp) root.classList.add(up);
  };
  const hit = () => {
    root.classList.remove(up);
    root.classList.add(tap);
    mcRt.pawT2[side] = setTimeout(end, 110);
  };
  if (!mcRt.pawsUp && !mcRt.reduced && !root.classList.contains(tap)) {
    root.classList.add(up);
    mcRt.pawT1[side] = setTimeout(hit, 55);
  } else {
    hit();
  }
}
function mcSetPawsUp(on) {
  if (mcRt.pawsUp === on) return;
  mcRt.pawsUp = on;
  const cl = mcDom.root.classList;
  for (const L of ['L', 'R']) {
    if (on) { if (!cl.contains('mc-p' + L + '-tap')) cl.add('mc-p' + L + '-up'); }
    else cl.remove('mc-p' + L + '-up');
  }
}
function mcClap(n) {
  for (let i = 0; i < n; i++) {
    setTimeout(() => { mcTap(0); mcTap(1); }, i * 260);
  }
}
function mcPoke() {
  mcWake();
  const poke = mcDom.root.firstChild;
  if (!mcRt.reduced && poke && poke.animate) {
    // 被點：壓扁再彈回（Web Animations，不用量版面）
    poke.animate([
      { transform: 'scale(1,1)' }, { transform: 'scale(1.07,.88)' },
      { transform: 'scale(.96,1.06)' }, { transform: 'scale(1,1)' }
    ], { duration: 380, easing: 'ease-out' });
  }
  mcSetHappy(900);
  mcFlick(12);
  mcFx('note', 1);
}
function mcBlink() {
  clearTimeout(mcRt.blinkTimer);
  if (!mcDom.root || !mcCfg.enabled || document.hidden) return;
  const root = mcDom.root;
  if (!mcRt.happyOn && mcRt.shown) {
    root.classList.add('mc-blink');
    setTimeout(() => root.classList.remove('mc-blink'), mcRt.sleeping ? 380 : 130);
  }
  const g = MASCOT_TIMING.blinkGapS;
  mcRt.blinkTimer = setTimeout(mcBlink, Math.round(mcRand(g[0], g[1]) * (mcRt.sleeping ? 1800 : 1000)));
}
function mcWake() {
  mcRt.lastInputAt = Date.now();
  if (mcRt.sleeping) {
    mcRt.sleeping = false;
    if (mcDom.root) mcDom.root.classList.remove('mc-sleep');
    mcFlick(10);
  }
}

// ---------- 輸入：鍵盤、點畫面 ----------
function mcOnKey(ev) {
  if (!mcCfg.enabled || !mcCfg.keyTaps || ev.repeat || ev.isComposing || !mcRt.shown) return;
  mcWake();
  if (ev.code === 'Space') { mcTap(0); mcTap(1); return; }
  mcTap(MASCOT_LEFT_KEYS.has(ev.code) ? 0 : 1);
}
function mcOnPointerDown(ev) {
  if (!mcDom.root) return;
  const t = ev.target;
  if (mcDom.root.contains(t) || (mcDom.pop && mcDom.pop.contains(t))) return;
  if (mcRt.popOpen) mcClosePop();
  if (!mcCfg.enabled || !mcCfg.keyTaps || !mcRt.shown || !mcRt.spot) return;
  mcWake();
  const s = mcRt.spot;
  mcTap(ev.clientX < s.x + s.w / 2 ? 0 : 1);
}

// ---------- 拍子：拍點資料（吉他譜那邊背景算好的）→ 拆軌音量起伏 → 歌的速度 ----------
function mcSongTime() {
  try {
    if (typeof ltNow !== 'function') return null;
    const lt = ltNow();
    if (lt == null || !isFinite(lt)) return null;
    return lt + ((typeof ktv !== 'undefined' && ktv && isFinite(ktv.offset)) ? ktv.offset : 0);
  } catch (_) { return null; }
}
function mcBeatData(vid) {
  if (vid === mcRt.beatVid && mcRt.beatList) return;
  let data = null;
  try {
    const cs = window.__singChords && window.__singChords.state;
    if (cs) {
      if (cs.cache && typeof cs.cache.get === 'function') data = cs.cache.get(vid) || null;
      if (!data && cs.vid === vid) data = cs.data;
    }
  } catch (_) {}
  const raw = data && Array.isArray(data.beats) ? data.beats : null;
  mcRt.beatBpm = data && isFinite(Number(data.bpm)) && Number(data.bpm) > 30 ? Number(data.bpm) : 0;
  if (raw && raw.length >= 4) {
    mcRt.beatList = raw.filter(t => isFinite(t) && t > 0.01);
    mcRt.beatVid = vid;
    mcRt.beatIdx = -1;
  } else {
    mcRt.beatList = null;
    mcRt.beatVid = '';
  }
}
function mcBeatIndex(list, t) {
  let lo = 0, hi = list.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
// 開了升降 Key（拆軌）時歌是在這頁自己播的，可以聽音量起伏；只多接一個分析節點，不接喇叭、不改聲音
function mcStemsOnset(ts) {
  try {
    if (typeof mix === 'undefined' || !mix || !mix.stemsActive || !mix.pitchGraph || !mix.pitchGraph.lim) return null;
    const pg = mix.pitchGraph;
    if (mcRt.onsetGraph !== pg) {
      mcRt.onsetGraph = pg;
      mcRt.onsetAn = null;
      const an = pg.ctx.createAnalyser();
      an.fftSize = 512;
      pg.lim.connect(an);
      mcRt.onsetAn = an;
      mcRt.onsetBuf = new Float32Array(an.fftSize);
      mcRt.onsetAvg = 0;
    }
    const an = mcRt.onsetAn;
    if (!an) return null;
    an.getFloatTimeDomainData(mcRt.onsetBuf);
    let s = 0;
    const b = mcRt.onsetBuf;
    for (let i = 0; i < b.length; i++) s += b[i] * b[i];
    const rms = Math.sqrt(s / b.length);
    const avg = mcRt.onsetAvg;
    mcRt.onsetAvg = avg ? avg * 0.92 + rms * 0.08 : rms;
    if (rms > 0.02 && rms > avg * 1.35 && ts - mcRt.onsetLast > 220) {
      mcRt.onsetLast = ts;
      return true;
    }
    return false;
  } catch (_) { return null; }
}
function mcOnBeat(singing) {
  mcRt.swayDir = -mcRt.swayDir;
  // 減少動態：不甩觸角、不晃，但手照樣跟拍子按下（不舉高、沒有過場，就是牠在做的事）
  if (!mcRt.reduced) mcRt.flick = 9 * mcRt.swayDir;
  if (!singing && mcCfg.beatTaps) {
    mcTap(mcRt.nextPaw);
    mcRt.nextPaw = 1 - mcRt.nextPaw;
  }
}
function mcBeatTick(ts, singing) {
  const t = mcSongTime();
  if (t == null) return;
  const list = mcRt.beatList;
  let idx;
  if (list) {
    idx = mcBeatIndex(list, t);
  } else {
    const on = mcStemsOnset(ts);
    if (on !== null) {
      if (on) mcOnBeat(singing);
      mcRt.beatSongT = t;
      return;
    }
    idx = Math.floor(t * (mcRt.beatBpm || 96) / 60);
  }
  const prevT = mcRt.beatSongT;
  if (idx !== mcRt.beatIdx) {
    // 往前走了一拍才拍；拖進度條、換歌（跳很多）只對齊不拍
    if (prevT != null && idx === mcRt.beatIdx + 1 && t >= prevT && t - prevT < 1) mcOnBeat(singing);
    mcRt.beatIdx = idx;
  }
  mcRt.beatSongT = t;
}

// ---------- 每一格（只在唱歌、放歌、有動作還沒停時跑；約每秒 30 格；只改 transform，不量版面） ----------
function mcStartRaf() {
  if (mcRt.rafId || !mcRt.shown || document.hidden || !mcCfg.enabled) return;
  mcRt.lastFrame = 0;
  mcRt.rafId = requestAnimationFrame(mcFrame);
}
function mcStopRaf() {
  if (mcRt.rafId) cancelAnimationFrame(mcRt.rafId);
  mcRt.rafId = 0;
}
function mcInTuneNow() {
  if (typeof ktv === 'undefined' || !ktv || !Array.isArray(ktv.pts)) return false;
  const pts = ktv.pts, now = performance.now();
  let good = 0, judged = 0;
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    if (!p || now - p.t > 900) break;
    if (p.m == null || !p.cls || p.cls === 'neutral' || p.cls === 'tail' || p.cls === 'slide') continue;
    judged++;
    if (p.cls === 'good') good++;
  }
  return judged >= 6 && good / judged >= 0.7;
}
function mcFrame(ts) {
  if (!mcRt.shown) { mcRt.rafId = 0; return; }
  mcRt.rafId = requestAnimationFrame(mcFrame);
  if (mcRt.lastFrame && ts - mcRt.lastFrame < 31) return;
  const dt = mcRt.lastFrame ? Math.min(0.1, (ts - mcRt.lastFrame) / 1000) : 0.033;
  mcRt.lastFrame = ts;
  const red = mcRt.reduced;

  // 1) 麥克風：音量 → 嘴巴；音高 → 歪頭
  let lvlT = 0, midi = null;
  try {
    if (mcRt.micOn && typeof st !== 'undefined' && st && st.rms > 0) {
      const db = 20 * Math.log10(st.rms + 1e-7);
      lvlT = mcClamp((db + 46) / 30, 0, 1);
      midi = typeof st.midi === 'number' && isFinite(st.midi) ? st.midi : null;
    }
  } catch (_) {}
  if (midi != null || lvlT > 0.35) {
    mcRt.lastVoiceAt = ts;
    mcRt.lastInputAt = Date.now();
    if (mcRt.sleeping) mcWake();
  }
  const singing = mcRt.singState || (ts - mcRt.lastVoiceAt < MASCOT_TIMING.voiceHoldMs);
  mcRt.level += (lvlT - mcRt.level) * (lvlT > mcRt.level ? 0.55 : 0.22);
  const lv = mcRt.level;
  const mouth = lv < 0.12 ? 0 : (lv < 0.42 ? 1 : 2);
  if (mouth !== mcRt.mouth) {
    mcRt.mouth = mouth;
    mcDom.root.dataset.mouth = String(mouth);
  }
  if (mouth === 2) {
    const ms = 'scale(' + (0.92 + lv * 0.12).toFixed(3) + ',' + (0.72 + (lv - 0.42) * 0.85).toFixed(3) + ')';
    if (ms !== mcRt.mouthScale) { mcRt.mouthScale = ms; mcDom.mouth2.style.transform = ms; }
  }
  let tiltT = 0, faceT = 0;
  if (midi != null) {
    mcRt.pitchCenter = mcRt.pitchCenter == null ? midi : mcRt.pitchCenter + (midi - mcRt.pitchCenter) * Math.min(1, dt / 2.5);
    const d = midi - mcRt.pitchCenter;
    tiltT = mcClamp(d * 2.2, -8, 8);
    faceT = mcClamp(-d * 0.55, -2.5, 2.5);
  }
  mcRt.tilt += (tiltT - mcRt.tilt) * 0.2;
  mcRt.faceY += (faceT - mcRt.faceY) * 0.2;

  // 2) 唱準：瞇眼笑＋輕輕跳（每 4 格看一次最近 0.9 秒的判斷）
  if (singing && (++mcRt.tuneFrame & 3) === 0 && mcInTuneNow()) {
    const wasHappy = mcRt.happyOn;
    mcSetHappy(500);
    if (!wasHappy) {
      mcHop(1);
      if (ts - mcRt.lastHeartAt > 6000) { mcRt.lastHeartAt = ts; mcFx('heart', 1); }
    }
  }

  // 3) 放歌：跟著拍子
  if (mcRt.playing) mcBeatTick(ts, singing);
  mcSetPawsUp(!!(mcRt.playing && !singing && mcCfg.beatTaps && !red));

  // 4) 組合動作（減少動態時不歪、不跳、不晃，只留嘴巴、眼睛、手）
  let rot = 0, ty = 0, ant = 0;
  if (!red) {
    mcRt.flick *= Math.exp(-dt * 7);
    if (Math.abs(mcRt.flick) < 0.05) mcRt.flick = 0;
    const swayT = (mcRt.playing && !singing) ? 1.6 * mcRt.swayDir : 0;
    mcRt.sway += (swayT - mcRt.sway) * Math.min(1, dt * 8);
    rot = mcRt.tilt + mcRt.sway;
    const hopDur = 0.26;
    const ht = (ts - mcRt.hopStart) / 1000;
    if (ht < hopDur * mcRt.hopN) {
      const f = (ht % hopDur) / hopDur;
      ty = -4 * Math.sin(Math.PI * f);
    }
    ant = mcRt.flick + (singing ? lv * 6 * Math.sin(ts / 95) : 0);
  }
  const sw = 'rotate(' + rot.toFixed(2) + 'deg) translateY(' + ty.toFixed(2) + 'px)';
  if (sw !== mcRt.outSway) { mcRt.outSway = sw; mcDom.sway.style.transform = sw; }
  const an = 'rotate(' + ant.toFixed(2) + 'deg)';
  if (an !== mcRt.outAnt) { mcRt.outAnt = an; mcDom.antenna.style.transform = an; }
  const fc = 'translateY(' + mcRt.faceY.toFixed(2) + 'px)';
  if (fc !== mcRt.outFace) { mcRt.outFace = fc; mcDom.face.style.transform = fc; }

  // 5) 沒事做了就停下 rAF（呼吸交給 CSS、眨眼交給計時器）
  const busy = mcRt.playing || singing || mcRt.micOn && lv > 0.01 ||
    Math.abs(mcRt.tilt) > 0.05 || Math.abs(mcRt.sway) > 0.05 || Math.abs(mcRt.faceY) > 0.05 ||
    mcRt.flick !== 0 || ts - mcRt.hopStart < 260 * mcRt.hopN || mcRt.mouth !== 0;
  if (!busy) mcStopRaf();
}

// ---------- 設定小面板（點 ⋯ 或在牠身上按右鍵） ----------
function mcShowMore(ms) {
  if (!mcDom.root || mcCfg.minimized) return;
  clearTimeout(mcRt.moreTimer);
  mcDom.root.classList.add('mc-more');
  if (ms) mcRt.moreTimer = setTimeout(mcHideMore, ms);
}
function mcHideMore() {
  clearTimeout(mcRt.moreTimer);
  if (mcDom.root && !mcRt.popOpen) mcDom.root.classList.remove('mc-more');
}
function mcHideMoreSoon(ms) {
  clearTimeout(mcRt.moreTimer);
  mcRt.moreTimer = setTimeout(mcHideMore, ms);
}
function mcBuildPop() {
  if (mcDom.pop) return mcDom.pop;
  const pop = mcEl('div');
  pop.id = 'mcPop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', '桌寵' + MASCOT_CHAR.name + '設定');
  const head = mcEl('div', 'mcPopHead');
  head.appendChild(mcEl('b', '', MASCOT_CHAR.name));
  const x = mcEl('button', 'mcPopX');
  x.type = 'button';
  x.setAttribute('aria-label', '關閉設定');
  x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  x.addEventListener('click', mcClosePop);
  head.appendChild(x);
  pop.appendChild(head);
  pop.appendChild(mcEl('p', 'mcPopTip', '你唱歌，牠跟著張嘴、歪頭；唱準會開心跳。'));
  const mkChk = (key, label) => {
    const row = mcEl('label', 'mcPopRow');
    const c = document.createElement('input');
    c.type = 'checkbox';
    c.dataset.k = key;
    c.addEventListener('change', () => {
      mcCfg[key] = c.checked;
      mcSaveCfg();
      if (key === 'beatTaps' && !c.checked) mcSetPawsUp(false);
    });
    row.appendChild(c);
    row.appendChild(mcEl('span', '', label));
    pop.appendChild(row);
  };
  mkChk('keyTaps', '按鍵盤、點畫面時拍一下');
  mkChk('beatTaps', '放歌時跟著拍子拍墊子');
  const btns = mcEl('div', 'mcPopBtns');
  const bMini = mcEl('button', 'mcPopBtn', '收成小頭像');
  bMini.type = 'button';
  bMini.dataset.act = 'mini';
  bMini.addEventListener('click', () => { mcClosePop(); mcSetMinimized(!mcCfg.minimized); });
  const bOff = mcEl('button', 'mcPopBtn', '暫時關掉');
  bOff.type = 'button';
  bOff.addEventListener('click', () => { mcClosePop(); mcSetEnabled(false); });
  btns.appendChild(bMini);
  btns.appendChild(bOff);
  pop.appendChild(btns);
  document.body.appendChild(pop);
  mcDom.pop = pop;
  return pop;
}
function mcOpenPop() {
  if (!mcDom.root || !mcRt.spot) return;
  const pop = mcBuildPop();
  pop.querySelectorAll('input[data-k]').forEach(c => { c.checked = !!mcCfg[c.dataset.k]; });
  const bMini = pop.querySelector('[data-act="mini"]');
  if (bMini) bMini.textContent = mcCfg.minimized ? '放回原本大小' : '收成小頭像';
  pop.hidden = false;
  mcRt.popOpen = true;
  mcShowMore(0);
  // 只在打開時量一次面板大小，放在桌寵上方（放不下就放旁邊），整個夾在畫面內
  const s = mcRt.spot, pw = pop.offsetWidth, ph = pop.offsetHeight;
  const vw = window.innerWidth, vh = window.innerHeight;
  let left = s.x + s.w / 2 - pw / 2, top = s.y - ph - 8;
  if (top < 8) { top = mcClamp(s.y, 8, vh - ph - 8); left = s.x + s.w + 8; if (left + pw > vw - 8) left = s.x - pw - 8; }
  pop.style.left = Math.round(mcClamp(left, 8, Math.max(8, vw - pw - 8))) + 'px';
  pop.style.top = Math.round(mcClamp(top, 8, Math.max(8, vh - ph - 8))) + 'px';
  const first = pop.querySelector('input');
  if (first) try { first.focus({ preventScroll: true }); } catch (_) {}
}
function mcClosePop() {
  if (!mcDom.pop || mcDom.pop.hidden) { mcRt.popOpen = false; return; }
  mcDom.pop.hidden = true;
  mcRt.popOpen = false;
  mcHideMoreSoon(600);
}
function mcTogglePop() { if (mcRt.popOpen) mcClosePop(); else mcOpenPop(); }

// ---------- 唱完分析出來的反應（只對這次在這頁剛唱完的，看舊紀錄不算） ----------
function mcOnTakeResult(out) {
  if (!out || out.error || !mcRt.shown) return;
  let v = null;
  try { v = typeof inTuneOf === 'function' ? inTuneOf(out.result) : null; } catch (_) {}
  if (v == null && out.result && typeof out.result.in_tune === 'number') v = out.result.in_tune;
  mcWake();
  if (v != null && v >= 0.75) {
    mcSetHappy(2400);
    mcHop(2);
    mcFx('note', 3);
  } else if (v != null && v >= 0.5) {
    mcSetHappy(1500);
    mcHop(1);
    mcFx('note', 1);
  } else {
    // 還不夠準：不難過，點點頭拍拍手鼓勵
    mcFlick(12);
    mcClap(2);
  }
}

// ---------- 每 0.25 秒讀一次網站狀態（只讀 JS 變數；位置確認每 1.5 秒一次） ----------
function mcViewSig() {
  const app = document.getElementById('app');
  let s = window.innerWidth + 'x' + window.innerHeight + '|' + (app ? app.className + '|' + (app.dataset.state || '') : '') +
    '|' + document.body.className;
  try {
    if (typeof ui !== 'undefined' && ui) s += '|' + ui.state + '|' + (ui.other ? 1 : 0) + '|' + (ui.listenSingTab ? 1 : 0);
  } catch (_) {}
  return s;
}
function mcSync() {
  if (!mcCfg.enabled || document.hidden || !mcDom.root) return;
  if (mcRt.shown && mcRt.spot) mcViewportMoved();
  const now = performance.now();
  const hasK = typeof ktv !== 'undefined' && !!ktv;
  const hasU = typeof ui !== 'undefined' && !!ui;
  let rec = false, stateNow = '', micOn = false, playing = false, vid = '', line = -1, out;
  try {
    rec = hasK && !!ktv.rec;
    stateNow = hasU ? String(ui.state || '') : '';
    micOn = typeof st !== 'undefined' && !!st && !!st.started && st.rms > 0;
    if (typeof pipIsPlaying === 'function') playing = !!pipIsPlaying();
    else if (hasK) playing = !!(ktv.playing && !ktv.paused);
    if (hasK) {
      if (ktv.paused) playing = false;
      vid = String(ktv.videoId || '');
      line = typeof ktv.i === 'number' ? ktv.i : -1;
      out = ktv.lastOut;
    }
  } catch (_) {}
  const singState = rec || stateNow === 'singing' || stateNow === 'drill';

  // 唱完那一下拍拍手；之後分析結果回來再一個反應
  if (mcRt.singState && !singState) {
    mcRt.lastSingEndAt = now;
    setTimeout(() => mcClap(2), 300);
  }
  mcRt.singState = singState;
  mcRt.micOn = micOn;
  if (out !== mcRt.lastOut) {
    const fresh = mcRt.lastOut !== undefined && out && now - mcRt.lastSingEndAt < 300000 &&
      !(hasK && ktv.viewing);
    mcRt.lastOut = out;
    if (fresh) setTimeout(() => mcOnTakeResult(out), 250);
  }
  if (playing !== mcRt.playing) {
    mcRt.playing = playing;
    mcRt.beatIdx = -1;
    mcRt.beatSongT = null;
    mcDom.root.classList.toggle('mc-music', playing);
    if (playing) mcWake();
  }
  if (playing && vid) mcBeatData(vid);
  if (line !== mcRt.line) {
    const changed = mcRt.line !== -1 && line >= 0;
    mcRt.line = line;
    if (changed && playing && !singState) mcFlick(7 * mcRt.swayDir);
  }
  if (playing || singState || micOn) {
    mcRt.lastInputAt = Date.now();
    if (mcRt.sleeping) mcWake();
    mcStartRaf();
  }

  // 打瞌睡：很久沒唱、沒放歌、沒按鍵
  if (!mcRt.sleeping && Date.now() - mcRt.lastInputAt > MASCOT_TIMING.sleepAfterMs) {
    mcRt.sleeping = true;
    mcDom.root.classList.add('mc-sleep');
  }
  if (mcRt.sleeping && mcRt.shown && Date.now() - mcRt.lastZAt > 7000) {
    mcRt.lastZAt = Date.now();
    mcFx('z', 1);
  }

  // 換頁、換模式：重新挑最好的位置（可能換大一點的）；唱歌、練句中只確認原位，不擋才不動
  const sig = mcViewSig();
  if (sig !== mcRt.sig) {
    mcRt.sig = sig;
    mcRt.pickBest = !singState;
    mcResetSearch(220);
  }
  if (now >= mcRt.nextCheckAt) {
    const best = mcRt.pickBest;
    mcRt.pickBest = false;
    mcCheckSpot(best);
  }
}

// ---------- 開關、收起、設定與 ⋯ 選單同步 ----------
function mcNavShown() {
  const nav = document.getElementById('appNav');
  if (!nav) return false;
  const r = nav.getBoundingClientRect();
  return r.width > 40 && r.height > 200;
}
function mcSyncMenuAndSettings() {
  const chk = document.getElementById('optMascot');
  if (chk) chk.checked = mcCfg.enabled;
  const mBtn = document.getElementById('mMascot');
  if (mBtn) mBtn.textContent = '桌寵' + MASCOT_CHAR.name + '：' + (mcCfg.enabled ? ('開' + (mcRt.shown ? '' : (mcNavShown() ? '（這個畫面太擠或正在忙，暫時藏起來）' : '（視窗太窄沒位子坐；把視窗拉寬就會出現在左欄）'))) : '關');
}
function mcStartTimers() {
  clearInterval(mcRt.syncTimer);
  mcRt.syncTimer = 0;
  if (!mcCfg.enabled || document.hidden) return;
  mcRt.syncTimer = setInterval(mcSync, 250);
  mcResetSearch(0);
  mcSync();
  mcBlink();
}
function mcStopTimers() {
  clearInterval(mcRt.syncTimer);
  mcRt.syncTimer = 0;
  clearTimeout(mcRt.blinkTimer);
  mcStopRaf();
}
function mcApplyMini() {
  const root = mcDom.root;
  mcSyncSlot();
  root.classList.toggle('mc-mini', mcCfg.minimized);
  const vb = mcCfg.minimized ? MASCOT_CHAR.miniViewBox : MASCOT_CHAR.viewBox;
  mcDom.svg.setAttribute('viewBox', vb.join(' '));
  mcDom.hit.setAttribute('aria-label', mcCfg.minimized
    ? '展開桌寵' + MASCOT_CHAR.name
    : '桌寵' + MASCOT_CHAR.name + '（點一下打招呼，按右鍵開設定）');
  mcRt.spot = null;
  mcSetPawsUp(false);
}
function mcSyncSlot() {   // 開著才在左欄留座位；收成小頭像時座位變小
  const app = document.getElementById('app');
  if (!app) return;
  app.classList.toggle('mcSlotOn', !!mcCfg.enabled);
  app.classList.toggle('mcSlotMini', !!(mcCfg.enabled && mcCfg.minimized));
}
function mcApplyVisibility() {
  if (!mcDom.root) return;
  mcSyncSlot();
  if (!mcCfg.enabled) {
    mcSetShown(false);
    mcDom.root.hidden = true;
    mcClosePop();
    mcStopTimers();
  } else {
    mcDom.root.hidden = false;
    mcApplyMini();
    mcSetShown(false);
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
    mcToast(mcCfg.enabled
      ? '桌寵' + MASCOT_CHAR.name + '來了（會找不擋東西的空位坐）'
      : '桌寵' + MASCOT_CHAR.name + '先休息（設定 → 外觀與排版，或 ⋯ 選單最下面可以再叫牠）');
  }
}
function mcSetMinimized(min) {
  mcCfg.minimized = !!min;
  mcSaveCfg();
  mcApplyVisibility();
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

// ---------- 啟動 ----------
function mcBoot() {
  if (mcRt.booted) return;
  mcRt.booted = true;
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const setReduced = () => {
    mcRt.reduced = !!(mq && mq.matches);
    if (mcDom.root) mcDom.root.classList.toggle('mc-reduced', mcRt.reduced);
  };
  mcLoadCfg();
  mcBuildDom();
  setReduced();
  if (mq && mq.addEventListener) mq.addEventListener('change', setReduced);
  mcBindControls();
  try { mcRt.lastOut = (typeof ktv !== 'undefined' && ktv) ? ktv.lastOut : undefined; } catch (_) {}

  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && mcRt.popOpen) { mcClosePop(); return; }
    mcOnKey(ev);
  }, { capture: true, passive: true });
  document.addEventListener('pointerdown', mcOnPointerDown, { capture: true, passive: true });
  document.addEventListener('scroll', mcOnScroll, { capture: true, passive: true });
  if (typeof MutationObserver === 'function') {
    new MutationObserver(mcOnMutate).observe(document.body, {
      subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true,
      attributeFilter: ['class', 'hidden', 'style', 'open', 'data-state', 'data-cover', 'data-theme', 'data-density',
        'data-lysize', 'data-lm-pos', 'aria-hidden', 'aria-expanded', 'aria-pressed']
    });
  }
  window.addEventListener('resize', () => {
    mcHideNow();   // 版面正在變：先藏起來，停下來再找位置
    clearTimeout(mcRt.resizeTimer);
    mcRt.resizeTimer = setTimeout(() => { mcRt.spot = null; mcResetSearch(0); mcCheckSpot(true); }, 200);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) mcStopTimers();
    else if (mcCfg.enabled) mcStartTimers();
  });

  mcApplyVisibility();

  window.__singMascot = {
    getState: () => ({
      name: MASCOT_CHAR.name,
      enabled: mcCfg.enabled,
      minimized: mcCfg.minimized,
      keyTaps: mcCfg.keyTaps,
      beatTaps: mcCfg.beatTaps,
      shown: mcRt.shown,
      spot: mcRt.spot ? Object.assign({}, mcRt.spot) : null,
      playing: mcRt.playing,
      singing: mcRt.singState || (performance.now() - mcRt.lastVoiceAt < MASCOT_TIMING.voiceHoldMs),
      micOn: mcRt.micOn,
      level: Math.round(mcRt.level * 100) / 100,
      mouth: mcRt.mouth,
      tilt: Math.round(mcRt.tilt * 10) / 10,
      happy: mcRt.happyOn,
      sleeping: mcRt.sleeping,
      pawsUp: mcRt.pawsUp,
      beatSource: mcRt.beatList ? 'beats' : (mcRt.onsetAn ? 'stems' : 'tempo'),
      reduced: mcRt.reduced,
      raf: !!mcRt.rafId,
      quick: { n: mcRt.quickN, ms: Math.round(mcRt.quickMs * 10) / 10, max: Math.round(mcRt.quickMax * 10) / 10 }
    }),
    setEnabled: on => mcSetEnabled(on, true),
    setMinimized: mcSetMinimized,
    relocate: () => { mcRt.spot = null; mcResetSearch(0); mcCheckSpot(true); return mcRt.spot; },
    poke: mcPoke,
    tap: side => mcTap(side ? 1 : 0),
    // 只給測試用：這個框底下哪些點被判成「有東西」（回傳最多 8 個）
    probe: (x, y, w, h) => {
      const ctx = mcNewCtx(), busy = [];
      for (let py = y + 2; py <= y + h - 2 && busy.length < 8; py += 12) {
        for (let px = x + 2; px <= x + w - 2 && busy.length < 8; px += 12) {
          if (mcPointBusy(px, py, ctx)) {
            const e = mcPointEl(px, py);
            busy.push(Math.round(px) + ',' + Math.round(py) + ' ' + (e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className || '').split(' ')[0] : '?'));
          }
        }
      }
      return busy;
    },
    // 只給測試用：畫面沒在顯示時瀏覽器不跑 rAF，用這個手動跑 n 格（每格當作過了 33 毫秒）
    step: n => {
      if (mcRt.rafId) cancelAnimationFrame(mcRt.rafId);
      mcRt.rafId = 0;
      const t = performance.now();
      for (let i = 0; i < (n || 1); i++) {
        mcRt.lastFrame = t - 33;
        mcFrame(t);
        if (mcRt.rafId) cancelAnimationFrame(mcRt.rafId);
        mcRt.rafId = 0;
      }
      mcStartRaf();
      return window.__singMascot.getState();
    },
    // 只給測試用：測試瀏覽器開了「減少動態」時，暫時看得到歪頭／跳／晃（重新整理就恢復跟系統一樣）
    testMotion: on => {
      mcRt.reduced = !on;
      mcDom.root.classList.toggle('mc-reduced', mcRt.reduced);
    },
    react: out => mcOnTakeResult(out),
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
