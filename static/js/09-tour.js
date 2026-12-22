// =====================================================================
// 新手聚光燈導覽（對齊 2A 雙欄／直屏／手機與播放舞台）：
// - 嚴格判定目標可見性（過濾 hidden / display:none / visibility:hidden / opacity<=0.05 / <12px / 移出視口保活元素）
// - 明確區分「優先取第一個可見備援」與「多選合併框」兩種模式
// - 智慧四向擺位＋clamp 鎖定視口內，並透過 rAF 監聽 resize / scroll 即時動態跟隨
// - 若當前頁無任何可見目標，優雅顯示置中操作速覽卡，絕不畫出 (0,0) 歪框
// =====================================================================
(function(){
  const VIEW_MARGIN = 12;
  const SPOT_PAD = 6;
  const SPOT_MARGIN = 6;
  const CARD_GAP = 14;
  const MIN_SIZE = 12;
  const OFFSCREEN_LIMIT = 500;

  const $t = id => document.getElementById(id);
  const clamp = (v, lo, hi) => (hi < lo ? lo : Math.max(lo, Math.min(hi, v)));

  function getApp(){ return $t('app'); }
  function isStageActive(){
    const app = getApp();
    if (!app) return false;
    const st = app.dataset.state || '';
    if (app.classList.contains('other')) return false;
    if (st === 'ready' || st === 'singing') return true;
    const ls = $t('listenStage');
    return !!(ls && isTourTargetVisible(ls, { requireInView: false }));
  }
  function isHomeActive(){
    const app = getApp();
    if (!app) return false;
    if (app.classList.contains('other')) return false;
    return (app.dataset.state || 'empty') === 'empty';
  }
  function isSingTabActive(){
    const app = getApp();
    if (!app) return false;
    if (app.classList.contains('lmSingOn')) return true;
    const sp = $t('lmSingPanel');
    if (sp && isTourTargetVisible(sp, { requireInView: false })) return true;
    return !app.classList.contains('listenMode') && !app.classList.contains('other')
      && (app.dataset.state === 'ready' || app.dataset.state === 'singing');
  }
  function isGuitarTabActive(){
    const app = getApp();
    if (!app) return false;
    if (app.classList.contains('gtrListenOn')) return true;
    const gh = $t('gtrHost');
    return !!(gh && isTourTargetVisible(gh, { requireInView: false }));
  }

  // ---- 步驟定義（明確區分 mode:'first' 備援挑選 vs {union:[...]} 相鄰多選合併） ----
  const HOME_STEPS = [
    {
      id: 'home-search',
      mode: 'first',
      sel: ['#search', '#kSong'],
      title: '搜尋歌曲與版本',
      text: '搜歌名、歌手、合唱或 Cover（例：輸入「晚餐歌 yuri」），按 Enter 展開清單任選版本。'
    },
    {
      id: 'home-hero',
      mode: 'first',
      sel: ['#homeHeroCard'],
      title: '繼續練唱',
      text: '上次練過或正在聽的歌都在這，點「繼續練唱」一鍵直進音高條舞台。'
    },
    {
      id: 'home-pl-cats',
      mode: 'first',
      sel: ['.anPlSec', '#appNavPlList', '#homeTabsScroll'],
      title: '歌單分類與探索',
      text: '切換自訂歌單分類、最近常聽或探索新歌，快速整理想聽與想練的歌。',
      alt: {
        '.anPlSec': {
          title: '我的歌單分類',
          text: '左側隨時切換自訂歌單分類、點「＋」新增分類，整理最近常聽與想練的歌。'
        },
        '#appNavPlList': {
          title: '我的歌單分類',
          text: '左側隨時切換自訂歌單分類，整理最近常聽與想練的歌。'
        },
        '#homeTabsScroll': {
          title: '歌單分類與探索',
          text: '左右滑動切換自訂歌單分類、最近常聽或探索新歌，快速篩選曲庫。'
        }
      }
    },
    {
      id: 'home-grid',
      mode: 'first',
      sel: ['#homeVinylGrid'],
      title: '曲庫封面牆',
      text: '點任意歌曲封面直接開播進舞台；上方可切換封面牆／列表檢視或隨機聽歌。'
    },
    {
      id: 'home-nav',
      mode: 'first',
      sel: ['#appNav .anNav', '#topRight'],
      title: '頁面導覽',
      text: '左側快速切換首頁、正在播放、練習紀錄、探索新歌與管理歌單。',
      alt: {
        '#topRight': {
          title: '導覽與設定',
          text: '頂列切換練習紀錄、聽歌舞台與設定（主題／封面樣式／延遲補償）；點「⋯」可隨時重看本教學。'
        }
      }
    },
    {
      id: 'home-settings',
      mode: 'first',
      sel: ['#navSetBtn'],
      title: '設定與個人偏好',
      text: '在這裡調整主題色調、封面樣式、麥克風與延遲補償；旁邊「⋯」可隨時重看本教學。'
    },
    {
      id: 'home-dock',
      mode: 'first',
      sel: ['#miniDock'],
      title: '底部統一播控條',
      text: '全寬拖拉進度條、錄音、收藏、音量與懸浮／透明歌詞；點歌名或展開鈕立即回舞台。'
    }
  ];

  const STAGE_STEPS = [
    {
      id: 'stage-tabs',
      mode: 'first',
      sel: ['#lmTabs'],
      title: '三頁無縫切換',
      text: '「歌詞／練唱／吉他譜」一鍵切換、零位移且全程不斷音；切到練唱或吉他譜時，吉他譜正右側會出現「專注」鈕（快捷鍵 F）。'
    },
    {
      id: 'stage-body',
      mode: 'first',
      sel: [
        { union: ['#lmSingRecBar', '#laneWrap'], key: 'sing', when: isSingTabActive },
        { sel: '#laneWrap', key: 'sing', when: isSingTabActive },
        { sel: '#gtrHost', key: 'guitar', when: isGuitarTabActive },
        { sel: '#listenLyrics', key: 'lyrics' }
      ],
      title: '舞台主畫面',
      text: '純淨大字同步歌詞，點任一句立即跳轉播放。',
      alt: {
        sing: {
          title: '練唱音高條與左邊歌詞',
          text: 'Studio 三層音階線即時對照音準；上方操作列可開麥克風、錄音分析；左邊整首歌詞點一句就跳過去，按 ↻ 可選多句反覆練。'
        },
        guitar: {
          title: '吉他譜與精細變速',
          text: '和弦刷法與歌詞同步捲動，支援 0.05× 精細倍速、移調與 2fr 把位自動對齊。'
        },
        lyrics: {
          title: '純淨大字歌詞',
          text: '專心聽歌的大字同步歌詞，點任一句立即跳轉；想看音高條或選多句反覆練，切到「練唱」分頁即可原地展開。'
        }
      }
    },
    {
      id: 'stage-focus',
      mode: 'first',
      when: () => isSingTabActive() || isGuitarTabActive(),
      sel: ['#lmFocusBtn'],
      title: '放大中間／換回三欄（快捷鍵 F）',
      text: '練唱預設放到最大，右邊只留封面；按「還原」看完整的待播歌單。吉他譜按「專注」也能放大。'
    },
    {
      id: 'stage-dock',
      mode: 'first',
      sel: ['#miniDock'],
      title: '底部統一播控條',
      text: '全寬拖拉進度條、錄音、收藏、音量與懸浮／透明歌詞都在這裡隨手控制。'
    }
  ];

  const GENERIC_STEPS = [
    HOME_STEPS[0],
    HOME_STEPS[4],
    HOME_STEPS[5],
    HOME_STEPS[6]
  ];

  const FALLBACK_STEP = {
    id: 'fallback-overview',
    title: 'VocalRoom 操作速覽',
    text: '頂部搜尋欄可搜歌名、歌手或 Cover（按 Enter 展開清單）；進歌後可零位移切換「歌詞／練唱／吉他譜」，練唱頁內建 Studio 音高條與整首歌詞（點句跳轉、選句重複），練唱／吉他譜並支援「專注」大舞台（快捷鍵 F）。'
  };

  let activeSteps = HOME_STEPS;
  let idx = -1;
  let fallbackMode = false;
  let layer = null;
  let hole = null;
  let card = null;
  let curTargets = [];
  let curMatchKey = '';
  let rafId = 0;
  let listenersBound = false;

  // ---- 嚴格可見性與可視裁切矩形計算 ----
  function hasHiddenStyle(el){
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.documentElement){
      if (cur.hasAttribute('hidden')) return true;
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden') return true;
      const op = parseFloat(cs.opacity);
      if (!Number.isNaN(op) && op <= 0.05) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function getVisibleRect(el){
    if (!el || !el.isConnected) return null;
    if (hasHiddenStyle(el)) return null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw < MIN_SIZE || vh < MIN_SIZE) return null;

    const raw = el.getBoundingClientRect();
    if (raw.width < MIN_SIZE || raw.height < MIN_SIZE) return null;
    // 排除移出視口的保活元素（如舊 #rail left:-10000px）
    if (raw.left < -OFFSCREEN_LIMIT || raw.right < -OFFSCREEN_LIMIT || raw.left > vw + OFFSCREEN_LIMIT) return null;
    if (raw.top < -50000 || raw.bottom < -50000) return null;

    let left = raw.left;
    let top = raw.top;
    let right = raw.right;
    let bottom = raw.bottom;

    // 依序對具裁切語意的祖先容器做交集裁切（遇到 position:fixed 即停止）
    let cur = el;
    let isFixed = false;
    while (cur && cur !== document.body && cur !== document.documentElement){
      const cs = getComputedStyle(cur);
      if (cs.position === 'fixed'){ isFixed = true; break; }
      const parent = cur.parentElement;
      if (!parent || parent === document.body || parent === document.documentElement) break;
      const pcs = getComputedStyle(parent);
      const ox = pcs.overflowX;
      const oy = pcs.overflowY;
      const clipX = ox === 'hidden' || ox === 'clip' || ox === 'auto' || ox === 'scroll';
      const clipY = oy === 'hidden' || oy === 'clip' || oy === 'auto' || oy === 'scroll';
      if (clipX || clipY){
        const pr = parent.getBoundingClientRect();
        if (pr.width < MIN_SIZE || pr.height < MIN_SIZE) return null;
        if (clipX){
          left = Math.max(left, pr.left);
          right = Math.min(right, pr.right);
        }
        if (clipY){
          top = Math.max(top, pr.top);
          bottom = Math.min(bottom, pr.bottom);
        }
      }
      cur = parent;
    }

    // 非 #miniDock 本體時，避免捲動區塊底緣與固定底部播控條重疊
    if (!isFixed && el.id !== 'miniDock' && !el.closest('#miniDock')){
      const dock = $t('miniDock');
      if (dock && !dock.hasAttribute('hidden')){
        const dcs = getComputedStyle(dock);
        if (dcs.display !== 'none' && dcs.visibility !== 'hidden'){
          const dr = dock.getBoundingClientRect();
          if (dr.width >= MIN_SIZE && dr.height >= MIN_SIZE && dr.top < vh && dr.bottom > 0){
            bottom = Math.min(bottom, dr.top - 4);
          }
        }
      }
    }

    const vLeft = Math.max(0, left);
    const vTop = Math.max(0, top);
    const vRight = Math.min(vw, right);
    const vBottom = Math.min(vh, bottom);
    return {
      left: vLeft,
      top: vTop,
      right: vRight,
      bottom: vBottom,
      width: vRight - vLeft,
      height: vBottom - vTop,
      raw: raw
    };
  }

  function isTourTargetVisible(el, opts){
    const o = opts || {};
    const vr = getVisibleRect(el);
    if (!vr) return false;
    if (o.requireInView !== false){
      return vr.width >= MIN_SIZE && vr.height >= MIN_SIZE;
    }
    // 預檢模式（未捲動前）：元素本身具備有效尺寸且水平未被裁切歸零，垂直允許先捲入視口
    const vw = window.innerWidth;
    const raw = vr.raw;
    const hVis = Math.min(vw, raw.right) - Math.max(0, raw.left);
    return hVis >= MIN_SIZE && raw.height >= MIN_SIZE;
  }

  function querySafe(sel){
    try { return document.querySelector(sel); } catch(e){ return null; }
  }

  function bringIntoViewIfNeeded(el){
    if (!el || !el.isConnected) return;
    const vr = getVisibleRect(el);
    if (!vr) return;
    const vh = window.innerHeight;
    const needScroll = vr.height < Math.min(vr.raw.height * 0.6, 80)
      || vr.raw.bottom < MIN_SIZE
      || vr.raw.top > vh - MIN_SIZE;
    if (!needScroll) return;
    try {
      const block = vr.raw.height > vh * 0.6 ? 'start' : 'center';
      el.scrollIntoView({ block, inline: 'nearest' });
    } catch(e){}
  }

  function resolveCandidate(cand, opts){
    const doScroll = !!(opts && opts.scroll);
    if (typeof cand === 'string'){
      const el = querySafe(cand);
      if (!isTourTargetVisible(el, { requireInView: false })) return null;
      if (doScroll) bringIntoViewIfNeeded(el);
      if (doScroll && !isTourTargetVisible(el, { requireInView: true })) return null;
      return { elements: [el], matchKey: cand };
    }
    if (!cand || typeof cand !== 'object') return null;
    if (typeof cand.when === 'function' && !cand.when()) return null;

    // 明確的多選合併模式：{ union: ['#a', '#b'], key: '...' }
    if (Array.isArray(cand.union)){
      const found = [];
      for (const s of cand.union){
        const el = querySafe(s);
        if (isTourTargetVisible(el, { requireInView: false })) found.push(el);
      }
      if (!found.length) return null;
      if (doScroll) bringIntoViewIfNeeded(found[0]);
      const valid = found.filter(el => isTourTargetVisible(el, { requireInView: doScroll }));
      if (!valid.length) return null;
      return { elements: valid, matchKey: cand.key || cand.union.join('+') };
    }

    // 單一選擇器物件：{ sel: '#x', key: '...', when: fn }
    if (typeof cand.sel === 'string'){
      const el = querySafe(cand.sel);
      if (!isTourTargetVisible(el, { requireInView: false })) return null;
      if (doScroll) bringIntoViewIfNeeded(el);
      if (doScroll && !isTourTargetVisible(el, { requireInView: true })) return null;
      return { elements: [el], matchKey: cand.key || cand.sel };
    }
    return null;
  }

  function resolveStep(step, opts){
    if (!step) return null;
    if (typeof step.when === 'function' && !step.when()) return null;
    const list = Array.isArray(step.sel) ? step.sel : [];
    if (!list.length) return null;

    if (step.mode === 'union'){
      return resolveCandidate({ union: list, key: step.id || list.join('+') }, opts);
    }
    // 預設 mode:'first' —— 依序挑選第一個真正可見的候選目標
    for (const cand of list){
      const hit = resolveCandidate(cand, opts);
      if (hit) return hit;
    }
    return null;
  }

  function computeUnionVisibleRect(elements){
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    let count = 0;
    for (const el of elements){
      const vr = getVisibleRect(el);
      if (!vr || vr.width < MIN_SIZE || vr.height < MIN_SIZE) continue;
      if (vr.left < left) left = vr.left;
      if (vr.top < top) top = vr.top;
      if (vr.right > right) right = vr.right;
      if (vr.bottom > bottom) bottom = vr.bottom;
      count++;
    }
    if (!count) return null;
    const width = right - left;
    const height = bottom - top;
    if (width < MIN_SIZE || height < MIN_SIZE) return null;
    return { left, top, right, bottom, width, height };
  }

  // ---- 智慧四向卡片擺位與視口內 clamp ----
  function pickCardPosition(spot, cw, ch, vw, vh){
    const maxL = Math.max(VIEW_MARGIN, vw - cw - VIEW_MARGIN);
    const maxT = Math.max(VIEW_MARGIN, vh - ch - VIEW_MARGIN);
    const cx = spot.x + spot.w / 2;
    const cy = spot.y + spot.h / 2;

    const candidates = {
      bottom: {
        left: clamp(cx - cw / 2, VIEW_MARGIN, maxL),
        top: clamp(spot.b + CARD_GAP, VIEW_MARGIN, maxT)
      },
      top: {
        left: clamp(cx - cw / 2, VIEW_MARGIN, maxL),
        top: clamp(spot.y - CARD_GAP - ch, VIEW_MARGIN, maxT)
      },
      right: {
        left: clamp(spot.r + CARD_GAP, VIEW_MARGIN, maxL),
        top: clamp(cy - ch / 2, VIEW_MARGIN, maxT)
      },
      left: {
        left: clamp(spot.x - CARD_GAP - cw, VIEW_MARGIN, maxL),
        top: clamp(cy - ch / 2, VIEW_MARGIN, maxT)
      }
    };

    // 依目標位置決定自然優先方向
    let order;
    if (spot.x < vw * 0.25 && spot.w < vw * 0.36 && spot.h > 100){
      order = ['right', 'bottom', 'top', 'left'];
    } else if (spot.y > vh * 0.62){
      order = ['top', 'left', 'right', 'bottom'];
    } else if (spot.x > vw * 0.22 && spot.h > vh * 0.45){
      order = ['left', 'top', 'bottom', 'right'];
    } else {
      order = ['bottom', 'top', 'right', 'left'];
    }

    let best = null;
    let bestOverlap = Infinity;
    for (const dir of order){
      const pos = candidates[dir];
      const ox = Math.max(0, Math.min(pos.left + cw, spot.r) - Math.max(pos.left, spot.x));
      const oy = Math.max(0, Math.min(pos.top + ch, spot.b) - Math.max(pos.top, spot.y));
      const overlap = ox * oy;
      if (overlap === 0) return pos;
      if (overlap < bestOverlap){
        bestOverlap = overlap;
        best = pos;
      }
    }
    return best || candidates.bottom;
  }

  function tour_place(opts){
    if (!layer || layer.hidden) return;
    const instant = !!(opts && opts.instant);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cw = Math.min(card.offsetWidth || 320, Math.max(160, vw - VIEW_MARGIN * 2));
    const ch = card.offsetHeight || 160;

    const rect = (!fallbackMode && curTargets.length) ? computeUnionVisibleRect(curTargets) : null;
    if (rect){
      const x = clamp(rect.left - SPOT_PAD, SPOT_MARGIN, Math.max(SPOT_MARGIN, vw - SPOT_MARGIN - MIN_SIZE));
      const y = clamp(rect.top - SPOT_PAD, SPOT_MARGIN, Math.max(SPOT_MARGIN, vh - SPOT_MARGIN - MIN_SIZE));
      const r2 = clamp(rect.right + SPOT_PAD, x + MIN_SIZE, vw - SPOT_MARGIN);
      const b2 = clamp(rect.bottom + SPOT_PAD, y + MIN_SIZE, vh - SPOT_MARGIN);
      const w = r2 - x;
      const h = b2 - y;

      hole.classList.remove('none');
      hole.style.transition = instant ? 'none' : '';
      hole.style.left = Math.round(x) + 'px';
      hole.style.top = Math.round(y) + 'px';
      hole.style.width = Math.round(w) + 'px';
      hole.style.height = Math.round(h) + 'px';

      const pos = pickCardPosition({ x, y, r: r2, b: b2, w, h }, cw, ch, vw, vh);
      card.style.left = Math.round(pos.left) + 'px';
      card.style.top = Math.round(pos.top) + 'px';
    } else {
      // 優雅置中，絕不畫左上角 0,0 歪框
      hole.classList.add('none');
      hole.removeAttribute('style');
      const cx = clamp((vw - cw) / 2, VIEW_MARGIN, Math.max(VIEW_MARGIN, vw - cw - VIEW_MARGIN));
      const cy = clamp((vh - ch) / 2, VIEW_MARGIN, Math.max(VIEW_MARGIN, vh - ch - VIEW_MARGIN));
      card.style.left = Math.round(cx) + 'px';
      card.style.top = Math.round(cy) + 'px';
    }
  }

  function onViewportChange(isResize){
    if (!layer || layer.hidden) return;
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (!layer || layer.hidden) return;
      if (isResize && !fallbackMode && idx >= 0 && idx < activeSteps.length){
        const step = activeSteps[idx];
        const hit = resolveStep(step, { scroll: false });
        if (hit){
          const keyChanged = hit.matchKey !== curMatchKey;
          curTargets = hit.elements;
          curMatchKey = hit.matchKey;
          if (keyChanged){ tour_render({ instant: true }); return; }
        } else {
          curTargets = [];
          curMatchKey = '';
        }
      }
      tour_place({ instant: true });
    });
  }

  const onResize = () => onViewportChange(true);
  const onScroll = () => onViewportChange(false);

  function tour_build(){
    if (layer) return;
    layer = document.createElement('div');
    layer.id = 'tourLayer';
    layer.hidden = true;
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    layer.setAttribute('aria-label', '操作教學');

    hole = document.createElement('div');
    hole.id = 'tourHole';

    card = document.createElement('div');
    card.id = 'tourCard';

    layer.append(hole, card);
    document.body.appendChild(layer);
    layer.addEventListener('click', e => { if (!card.contains(e.target)) e.stopPropagation(); });
  }

  function bindViewportListeners(){
    if (listenersBound) return;
    listenersBound = true;
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, true);
  }

  function unbindViewportListeners(){
    if (!listenersBound) return;
    listenersBound = false;
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', onScroll, true);
    if (rafId){ cancelAnimationFrame(rafId); rafId = 0; }
  }

  function pickStepCopy(step){
    let title = step.title;
    let text = step.text;
    if (step.alt && curMatchKey && step.alt[curMatchKey]){
      title = step.alt[curMatchKey].title || title;
      text = step.alt[curMatchKey].text || text;
    } else if (step.alt && curTargets.length){
      const primary = curTargets[0];
      for (const k of Object.keys(step.alt)){
        let matched = false;
        try { matched = primary.matches(k); } catch(e){}
        if (matched){
          title = step.alt[k].title || title;
          text = step.alt[k].text || text;
          break;
        }
      }
    }
    return { title, text };
  }

  function tour_render(opts){
    const step = fallbackMode ? FALLBACK_STEP : activeSteps[idx];
    if (!step) return;
    card.textContent = '';
    const mk = (tag, cls, txt) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (txt != null) e.textContent = txt;
      return e;
    };

    let pos = 1, total = 1, hasPrev = false;
    if (!fallbackMode){
      const avail = activeSteps.map((st, k) => k === idx || !!resolveStep(st, { scroll: false }));
      total = avail.filter(Boolean).length;
      pos = avail.slice(0, idx + 1).filter(Boolean).length;
      hasPrev = pos > 1;
    }

    const copy = pickStepCopy(step);
    card.append(
      mk('div', 'tcStep', pos + ' / ' + total),
      mk('div', 'tcTitle', copy.title),
      mk('div', 'tcText', copy.text)
    );

    const acts = mk('div', 'tcActs');
    const skip = mk('button', 'tcSkip', '略過');
    skip.type = 'button';
    skip.onclick = () => tour_finish();
    const sp = mk('span', 'sp');
    acts.append(skip, sp);

    if (hasPrev){
      const pv = mk('button', 'tcPrev', '上一步');
      pv.type = 'button';
      pv.onclick = () => tour_go(-1);
      acts.append(pv);
    }
    const nx = mk('button', 'tcNext', pos === total ? '開始使用' : '下一步');
    nx.type = 'button';
    nx.onclick = () => (fallbackMode ? tour_finish() : tour_go(1));
    acts.append(nx);

    card.appendChild(acts);
    tour_place(opts);
    requestAnimationFrame(() => tour_place(opts));
    if (!(opts && opts.instant)){
      setTimeout(() => { try { nx.focus(); } catch(e){} }, 30);
    }
  }

  function tour_go(dir){
    if (fallbackMode){
      if (dir > 0) tour_finish();
      return;
    }
    let i = idx + dir;
    while (i >= 0 && i < activeSteps.length){
      const hit = resolveStep(activeSteps[i], { scroll: true });
      if (hit){
        idx = i;
        curTargets = hit.elements;
        curMatchKey = hit.matchKey;
        tour_render();
        return;
      }
      i += dir;
    }
    if (dir > 0){
      if (idx === -1){
        // 當前頁所有候選步驟皆不可見：優雅顯示置中操作速覽卡
        fallbackMode = true;
        curTargets = [];
        curMatchKey = '';
        tour_render();
      } else {
        tour_finish();
      }
    }
  }

  function tour_onKey(e){
    if (!layer || layer.hidden) return;
    e.stopPropagation();
    if (e.key === 'Escape'){ e.preventDefault(); tour_finish(); }
    else if (e.key === 'ArrowRight'){ e.preventDefault(); tour_go(1); }
    else if (e.key === 'ArrowLeft'){ e.preventDefault(); tour_go(-1); }
    else if (e.key === 'Tab'){ /* 讓焦點留在卡片按鈕間 */ }
    else if (e.key === ' ' || e.key === 'Enter'){
      if (!(e.target && card.contains(e.target))){
        e.preventDefault();
        tour_go(1);
      }
    }
  }

  function pickDeck(){
    if (isStageActive()) return STAGE_STEPS;
    if (isHomeActive()) return HOME_STEPS;
    return GENERIC_STEPS;
  }

  function tour_start(){
    if (typeof ui !== 'undefined' && (ui.state === 'singing' || ui.state === 'drill')){
      if (typeof toast === 'function') toast('唱完再看教學', 1600, 'now');
      return;
    }
    if (typeof closeFloats === 'function'){ try { closeFloats(); } catch(e){} }
    tour_build();
    activeSteps = pickDeck();
    fallbackMode = false;
    idx = -1;
    curTargets = [];
    curMatchKey = '';
    layer.hidden = false;
    bindViewportListeners();
    document.addEventListener('keydown', tour_onKey, true);
    tour_go(1);
  }

  function tour_syncServerDone(){
    window.__singUserTourDone = true;
    try {
      fetch('/api/auth/tour_done', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({done: true})
      }).catch(() => {});
    } catch(e){}
  }

  function tour_finish(){
    if (layer) layer.hidden = true;
    unbindViewportListeners();
    document.removeEventListener('keydown', tour_onKey, true);
    idx = -1;
    fallbackMode = false;
    curTargets = [];
    curMatchKey = '';
    try { if (typeof sset === 'function') sset('sing-tour-done', 1); } catch(e){}
    tour_syncServerDone();
  }

  function tour_autoStart(tries){
    try {
      if (window.__singUserTourDone) return;
      if (typeof sget === 'function' && sget('sing-tour-done', 0)){
        tour_syncServerDone();
        return;
      }
      const gate = $t('uGate'), app = getApp();
      const busy = (gate && !gate.hidden) || (app && app.classList.contains('booting'))
        || (typeof ui !== 'undefined' && ui.state !== 'empty') || (layer && !layer.hidden);
      if (busy){
        if (tries < 40) setTimeout(() => tour_autoStart(tries + 1), 1500);
        return;
      }
      tour_start();
    } catch(e){}
  }

  window.__singTour = {
    start: tour_start,
    finish: tour_finish,
    steps: HOME_STEPS,
    homeSteps: HOME_STEPS,
    stageSteps: STAGE_STEPS,
    isTargetVisible: isTourTargetVisible
  };

  const b = $t('kTour');
  if (b) b.onclick = () => tour_start();

  const ready = window.__singReady && typeof window.__singReady.then === 'function'
    ? window.__singReady
    : Promise.resolve();
  ready.then(() => setTimeout(() => tour_autoStart(0), 1200));
})();
