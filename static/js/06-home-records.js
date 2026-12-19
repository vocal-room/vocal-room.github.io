// =====================================================================
// empty state, menus, wiring
// =====================================================================
function syncHomeRangeToggle(){
  const lbl = $('homeRangeLbl'), dot = $('homeRangeDot'), btnEl = $('homeRangeToggle');
  if (!lbl || !btnEl) return;
  const r = ui.userRange;
  const lo = r && isNum(r.low) && r.low >= 20 && r.low <= 110 ? r.low : null;
  const rawHi = r ? (isNum(r.comfort_high) && r.comfort_high >= 20 && r.comfort_high <= 110 ? r.comfort_high : (isNum(r.high) && r.high >= 20 && r.high <= 110 ? r.high : null)) : null;
  const loTxt = lo != null ? name(lo) : '';
  const hiTxt = rawHi != null ? name(rawHi) : '';
  if (lo != null && rawHi != null && rawHi > lo && loTxt && hiTxt && !/undefined|NaN/.test(loTxt + hiTxt)){
    lbl.textContent = '音域 ' + loTxt + '–' + hiTxt;
  } else {
    lbl.textContent = '測音域';
  }
  const rt = $('retestBtn');
  if (dot) dot.hidden = !(rt && !rt.hidden && rt.classList.contains('due'));
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
}
function syncHomeViewMode(){
  const mode = sget('sing-home-view', 'grid') === 'list' ? 'list' : 'grid';
  const grid = $('homeVinylGrid'), btnEl = $('homeViewToggle');
  if (grid) grid.classList.toggle('listMode', mode === 'list');
  if (btnEl){
    btnEl.innerHTML = mode === 'list'
      ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>'
      : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>';
    btnEl.title = mode === 'list' ? '切換為黑膠封面牆' : '切換為極簡列表';
  }
}
function toggleHomeViewMode(){
  const cur = sget('sing-home-view', 'grid') === 'list' ? 'list' : 'grid';
  sset('sing-home-view', cur === 'list' ? 'grid' : 'list');
  syncHomeViewMode();
}
function toggleHomeRange(force){
  const dr = $('homeMetaDrawer'), tg = $('homeRangeToggle');
  if (!dr || !tg) return;
  const next = typeof force === 'boolean' ? force : dr.hidden;
  dr.hidden = !next;
  tg.classList.toggle('open', next);
  tg.setAttribute('aria-expanded', next ? 'true' : 'false');
}
function getHomeTabsSpec(opts){
  const data = pl.data, withEmpty = !!(opts && opts.withEmpty);
  const allItems = (data && Array.isArray(data.items)) ? data.items : [];
  const rawLists = (data && Array.isArray(data.lists) && data.lists.length) ? data.lists : ((data && data.playlists) || []);
  const tabs = [];
  if (allItems.length){
    tabs.push({ key: 'pl:', label: '全部', lid: '' });
  }
  rawLists.forEach(p => {
    if (!p) return;
    const lid = String(p.list_id || p.id || '').trim();
    if (!lid) return;
    const rows = plRowsFor(data, lid);
    if (!rows.length && !withEmpty) return;
    tabs.push({
      key: 'pl:' + lid,
      label: p.title || p.name || (lid === 'fav' ? '我的收藏' : lid),
      lid
    });
  });
  const hasPlTabs = tabs.length > 0;
  tabs.push({ key: 'recent', label: '最近', sepBefore: hasPlTabs });
  tabs.push({ key: 'explore', label: '探索' });
  return tabs;
}
function getHomeCurrentItems(){
  const key = ui.homeTab || 'explore';
  if (key.startsWith('pl:')){
    const lid = key.slice(3);
    const items = inlinePlaylistItems(pl.data, lid, '', '');
    const tabs = getHomeTabsSpec();
    const cur = tabs.find(t => t.key === key);
    return { source: 'playlist', label: (cur && cur.label) || '我的歌單', items };
  }
  if (key === 'recent'){
    const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
    const rec = loadRecent();
    const src = hist.length ? hist : rec;
    const seen = new Set(), items = [];
    src.forEach(r => {
      const vid = String(r.vid || (r.v && r.v.id) || '').trim();
      if (!vid || seen.has(vid)) return;
      seen.add(vid);
      items.push({
        vid,
        song: r.song || '',
        artist: r.artist || '',
        title: (r.v && r.v.title) || r.song || '',
        dur: (r.v && r.v.duration) || r.dur || null,
        channel: (r.v && r.v.channel) || r.artist || '',
        mode: r.mode || 'orig'
      });
    });
    return { source: 'recent', label: '最近播放', items };
  }
  const lang = (ui.charts && ui.charts.lang) || 'mix_all';
  const em = typeof ExploreMod !== 'undefined' ? ExploreMod : null;
  if (em){
    const meta = em.getCatMeta(lang);
    const items = em.getItems(lang);
    const loading = em.isLoading(lang);
    const err = em.getErr(lang);
    return { source: 'explore', exploreCat: lang, isBgm: !!meta.bgm, label: meta.label, items, loading, err, lang };
  }
  const data = ui.charts.data;
  const hot = normChartItems(data && data.hot), ready = normChartItems(data && data.ready);
  const items = lang === 'ready' ? (ready.length ? ready : hot) : (hot.length ? hot : ready);
  return { source: 'explore', exploreCat: lang, isBgm: false, label: '探索', items, loading: !!ui.charts.loading, err: ui.charts.err, lang };
}
function renderHomeTabs(){
  const bar = $('homeTabsScroll');
  if (!bar) return;
  if (!ui.homeTabManual && pl.data == null){
    if ($('homeLangBar')) $('homeLangBar').hidden = true;
    return;
  }
  const tabs = getHomeTabsSpec();
  const validKeys = new Set(tabs.map(t => t.key));
  if (!ui.homeTab || !validKeys.has(ui.homeTab)){
    if (tabs[0] && tabs[0].key.startsWith('pl:')) ui.homeTab = tabs[0].key;
    else {
      const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
      ui.homeTab = (hist.length || loadRecent().length) ? 'recent' : 'explore';
    }
  }
  bar.textContent = '';
  tabs.forEach(t => {
    if (t.sepBefore){
      const sep = el('span', 'homeTabSep');
      sep.setAttribute('aria-hidden', 'true');
      bar.appendChild(sep);
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'homeTab' + (ui.homeTab === t.key ? ' on' : '');
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', ui.homeTab === t.key ? 'true' : 'false');
    b.textContent = t.label;
    b.onclick = () => setHomeTab(t.key, { manual: true });
    bar.appendChild(b);
  });
}
function setHomeTab(key, opts){
  const o = opts || {};
  if (o.manual) ui.homeTabManual = true;
  if (ui.homeTab !== key){ ui.homeLimit = 0; ui.homeExtraRows = 0; }
  ui.homeTab = key;
  renderHomeTabs();
  if (key === 'explore'){
    const lang = (ui.charts && ui.charts.lang) || 'mix_all';
    if (typeof ExploreMod !== 'undefined') ExploreMod.load(lang);
    else if (!pickChartTab(ui.charts.data, ui.charts.tab)) loadCharts(false);
  }
  renderHomeGrid();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
  /* 不再自動同步 YouTube 喜歡（會耗使用者 API 額度）：只有按愛心或手動「立即同步」才送 */
}
function renderHomeGrid(){
  const grid = $('homeVinylGrid'), moreBtn = $('homeMoreBtn'), langBar = $('homeLangBar'), cntEl = $('homeLangCount');
  if (!grid) return;
  if (!ui.homeTabManual && pl.data == null){
    if (langBar) langBar.hidden = true;
    if (moreBtn) moreBtn.hidden = true;
    if (typeof renderAppSidebar === 'function') renderAppSidebar();
    return;
  }
  renderHomeHero();
  renderHomeQuickRec();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
  const key = ui.homeTab || 'explore';
  const isExplore = key === 'explore';
  const res = getHomeCurrentItems();
  const rawItems = res.items || [];
  const seenVid = new Set(), seenPair = new Set(), items = [];
  for (const it of rawItems){
    if (!it) continue;
    const vid = String(it.vid || '').trim();
    if (!vid || seenVid.has(vid)) continue;
    const cleanSong = String(it.song || it.title || '')
      .replace(/[（(【\[][^）)】\]]*(?:official|music\s*video|\bmv\b|lyric|歌詞|歌词|官方|audio|hd|4k|完整版|動態|动态)[^）)】\]]*[）)】\]]/ig, '')
      .trim();
    const ns = normSearch(cleanSong);
    const na = normSearch(plArtistCanon(it.artist || it.channel || ''));
    const pairKey = ns ? (ns + '|' + na) : '';
    if (pairKey && seenPair.has(pairKey)) continue;
    seenVid.add(vid);
    if (pairKey) seenPair.add(pairKey);
    items.push(it);
  }
  if (langBar) langBar.hidden = !isExplore;
  if (isExplore && langBar && typeof ExploreMod !== 'undefined'){
    const lang = (ui.charts && ui.charts.lang) || 'mix_all';
    ExploreMod.renderBar(langBar, {
      activeCat: lang,
      compact: false,
      countText: items.length ? (items.length + ' 首') : '',
      onPick: cat => setExploreLang(cat),
      onRefresh: () => {
        ui.homeExtraRows = 0;
        ExploreMod.load(lang, { refresh: true }).then(() => {
          if (typeof toast === 'function') toast('已換一批「' + ExploreMod.getCatMeta(lang).label + '」新歌', 1500, 'now');
        });
      },
    });
  } else if (cntEl) {
    cntEl.textContent = isExplore && items.length ? items.length + ' 首' : '';
  }
  const isList = grid.classList.contains('listMode');
  const cols = getHomeGridCols(grid);
  const baseRows = getHomeBaseRows(grid, cols, isList);
  _lastHomeGridCols = cols;
  _lastHomeGridRows = baseRows;
  grid.textContent = '';
  if (!items.length){
    if (moreBtn) moreBtn.hidden = true;
    const box = el('div', 'homeStatusBox');
    if (res.loading){
      box.appendChild(el('span', null, res.label + '載入中…'));
    } else if (isExplore){
      box.appendChild(el('span', null, res.err || '暫時找不到' + res.label));
      box.appendChild(btn('重新載入', () => {
        if (typeof ExploreMod !== 'undefined') ExploreMod.load(res.lang || 'mix_all', { refresh: true });
        else loadCharts(true);
      }));
    } else if (key === 'recent'){
      box.appendChild(el('span', null, '還沒有最近播放紀錄'));
      box.appendChild(btn('去探索熱門歌', () => setHomeTab('explore', { manual: true })));
    } else {
      box.appendChild(el('span', null, '這個歌單目前是空的'));
      box.appendChild(btn('去探索熱門歌', () => setHomeTab('explore', { manual: true })));
      box.appendChild(btn('匯入歌單', () => openPl()));
    }
    grid.appendChild(box);
    return;
  }
  const totalRows = baseRows + (ui.homeExtraRows || 0);
  const lim = Math.max(cols, totalRows * cols);
  ui.homeLimit = lim;
  const shown = items.slice(0, lim);
  const curVid = String(ktv.videoId || '');
  const frag = document.createDocumentFragment();
  shown.forEach(it => {
    const vid = String(it.vid || '').trim();
    if (!vid) return;
    const isNow = curVid && curVid === vid;
    const card = document.createElement('div');
    card.className = 'vCard' + (isNow ? ' playing' : '');
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    const playItem = () => {
      ui.quickQueue = isExplore
        ? { source: 'explore', exploreCat: res.exploreCat || (ui.charts && ui.charts.lang) || 'mix_all', label: res.label, items }
        : { source: res.source, label: res.label, items };
      if (!it.is_bgm && !res.isBgm && (it.dur || 0) > 480 && (it.mode || 'orig') === 'orig'){
        $('kSong').value = it.song; $('kArtist').value = it.artist || ''; setVersionUI('orig');
        ktvSearch();
        return;
      }
      if (isNow && ktv.ready && String(ktv.videoId || '') === vid){
        if (typeof lmTogglePlay === 'function') lmTogglePlay();
        if (typeof syncMiniDock === 'function') syncMiniDock();
        return;
      }
      ui.listenAutoPlay = true;
      openRecent({
        song: it.song,
        artist: it.artist || '',
        mode: it.mode || 'orig',
        v: { id: vid, title: it.title || it.song, duration: it.dur || null, channel: it.channel || it.artist || '' }
      }, { keepView: true });
    };
    card.onclick = playItem;
    card.onkeydown = e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); playItem(); } };
    const sleeve = el('div', 'vSleeve');
    const artWrap = el('div', 'vArtWrap');
    const img = document.createElement('img');
    img.className = 'vArt';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    // 12-04 使用者：探索也用滿版方形封面（模糊底＋整張放進去不好看），跟「全部」一樣
    {
      img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/hqdefault.jpg';
      img.onerror = () => { img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg'; img.onerror = null; };
    }
    artWrap.appendChild(img);
    if (isNow){
      const dot = el('span', 'vNowDot');
      dot.title = '目前播放中';
      artWrap.appendChild(dot);
    }
    const fab = el('span', 'vPlayFab');
    fab.setAttribute('aria-hidden', 'true');
    fab.innerHTML = '<svg class="ico fill" viewBox="0 0 24 24"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>';
    artWrap.appendChild(fab);
    const actBar = el('div', 'vActBar');
    const aBtn = document.createElement('button');
    aBtn.type = 'button';
    const inAnyPl = (pl.data && typeof plMemberLists === 'function' && plMemberLists(pl.data, vid).size > 0) || (ui.favVids && ui.favVids.has(vid));
    aBtn.className = 'vAddFab' + (inAnyPl ? ' inPl' : '');
    aBtn.innerHTML = inAnyPl
      ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>'
      : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    aBtn.title = inAnyPl ? '改分類' : '加入分類';
    aBtn.setAttribute('aria-label', (inAnyPl ? '改分類 ' : '加入分類 ') + (it.song || ''));
    aBtn.onclick = ev => {
      ev.stopPropagation();
      if (typeof openFavCatPop === 'function'){
        openFavCatPop(aBtn, { vid, song: it.song || '', artist: it.artist || '', title: it.title || it.song || '', dur: it.dur || null });
      }
    };
    const nBtn = document.createElement('button');
    nBtn.type = 'button';
    nBtn.className = 'vNextFab';
    nBtn.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12M4 11h12M4 16h8M17 14v6M14 17h6"/></svg>';
    nBtn.title = '下一首插播';
    nBtn.setAttribute('aria-label', '下一首插播 ' + (it.song || ''));
    nBtn.onclick = ev => {
      ev.stopPropagation();
      if (typeof enqueuePlayNext === 'function'){
        enqueuePlayNext({ vid, song: it.song, artist: it.artist || '', title: it.title || it.song, dur: it.dur || null, channel: it.channel || '', mode: it.mode || 'orig' });
      }
    };
    actBar.append(aBtn, nBtn);
    if (!isList) artWrap.appendChild(actBar);
    let delBtn = null;
    if (key === 'recent'){
      delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'vDelFab';
      delBtn.textContent = '✕';
      delBtn.title = '從最近播放移除這首';
      delBtn.setAttribute('aria-label', '從最近播放移除 ' + (it.song || ''));
      delBtn.onclick = ev => {
        ev.stopPropagation();
        removePlayHistoryItem(vid, it.song || '');
      };
      if (!isList) artWrap.appendChild(delBtn);
    } else if (isExplore && typeof ExploreMod !== 'undefined'){
      delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'vDelFab';
      delBtn.textContent = '✕';
      delBtn.title = '不想聽這首（以後少推這首與同風格）';
      delBtn.setAttribute('aria-label', '不想聽 ' + (it.song || ''));
      delBtn.onclick = ev => {
        ev.stopPropagation();
        ExploreMod.sendFeedback('dislike', it, res.exploreCat || (ui.charts && ui.charts.lang) || 'mix_all');
      };
      if (!isList) artWrap.appendChild(delBtn);
    }
    sleeve.appendChild(artWrap);
    const meta = el('div', 'vMeta');
    meta.appendChild(el('div', 'vSong', it.song || ''));
    const subArtist = it.artist || it.channel || '';
    if (subArtist || (isExplore && it.tag)){
      const subEl = el('div', 'vArtist');
      if (subArtist) subEl.appendChild(makeArtistEl('', subArtist));
      if (isExplore && it.tag){
        subEl.append(document.createTextNode((subArtist ? ' · ' : '') + it.tag));
      }
      meta.appendChild(subEl);
    }
    card.append(sleeve, meta);
    if (isList) card.appendChild(actBar);
    if (isList && delBtn) card.appendChild(delBtn);
    frag.appendChild(card);
  });
  grid.appendChild(frag);
  if (moreBtn){
    const remain = items.length - shown.length;
    const canExploreMore = isExplore && typeof ExploreMod !== 'undefined' && ExploreMod.hasMore(res.lang || 'mix_all');
    const isLoadMore = isExplore && typeof ExploreMod !== 'undefined' && ExploreMod.isLoading(res.lang || 'mix_all');
    moreBtn.hidden = remain <= 0 && !canExploreMore;
    moreBtn.disabled = !!isLoadMore;
    if (remain > 0){
      moreBtn.textContent = '顯示更多（剩餘 ' + remain + ' 首）';
      moreBtn.onclick = () => { ui.homeExtraRows = (ui.homeExtraRows || 0) + 4; renderHomeGrid(); };
    } else if (canExploreMore){
      moreBtn.textContent = isLoadMore ? '正在探索下一批新歌…' : '繼續探索更多（再撈下一批）';
      moreBtn.onclick = () => {
        const cat = res.lang || 'mix_all';
        ui.homeExtraRows = (ui.homeExtraRows || 0) + 6;
        ExploreMod.load(cat, { more: true }).then(info => {
          if (info && info.added > 0 && typeof toast === 'function') toast('再補進 ' + info.added + ' 首新歌！', 1600, 'now');
        });
      };
    }
  }
}
var _lastHomeGridCols = 0, _lastHomeGridRows = 0, _lastQuickRecCols = 0, _lastHistCardCols = 0, _lastHistChartW = 0, _homeGridResizeT = 0;
function calcGridCols(el, minW, gap, opts){
  const o = opts || {};
  const g = isFinite(gap) ? gap : 12;
  const mw = Math.max(40, isFinite(minW) ? minW : 160);
  const wEl = (el && el.clientWidth > 0) ? el.clientWidth : 0;
  if (!o.useCapacity && el && wEl > 0){
    try {
      const cs = getComputedStyle(el);
      const tpl = (cs.gridTemplateColumns || '').trim();
      const tracks = tpl.split(/\s+/).filter(s => s && s !== 'none');
      if (tracks.length >= 1 && !/repeat|auto-fill|auto-fit/i.test(tpl)) return tracks.length;
    } catch(e){}
  }
  let w = wEl;
  if (w > 0){
    try {
      const cs = getComputedStyle(el);
      const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      w = Math.max(0, w - pad);
    } catch(e){}
  }
  if (w <= 0 && el && el.parentElement){
    try {
      const ps = getComputedStyle(el.parentElement);
      const pad = (parseFloat(ps.paddingLeft) || 0) + (parseFloat(ps.paddingRight) || 0);
      w = Math.max(0, (el.parentElement.clientWidth || 0) - pad);
    } catch(e){}
  }
  if (w <= 0 && typeof window !== 'undefined'){
    const vw = window.innerWidth || 1280;
    const navW = (vw >= 1080 && vw > (window.innerHeight || 0)) ? 228 : 0;
    w = Math.max(300, vw - navW - 64);
  }
  if (w <= 0) w = 1000;
  return Math.max(1, Math.floor((w + g) / (mw + g)));
}
function getHomeBaseRows(grid, cols, isList){
  const vh = typeof window !== 'undefined' ? (window.innerHeight || 900) : 900;
  const availH = Math.max(460, vh - 170);
  if (isList){
    return Math.max(6, Math.ceil(availH / 62) + 1);
  }
  const fallbackW = typeof window !== 'undefined' ? Math.max(300, (window.innerWidth || 1280) - ((window.innerWidth >= 1080 && window.innerWidth > (window.innerHeight || 0)) ? 292 : 64)) : 1000;
  const w = (grid && grid.clientWidth) ? grid.clientWidth : fallbackW;
  const cardW = Math.max(130, (w - Math.max(0, cols - 1) * 18) / Math.max(1, cols));
  const rowH = cardW + 64;
  return Math.max(Math.ceil(18 / Math.max(1, cols)), Math.ceil(availH / rowH) + 1);
}
function getHomeGridCols(grid){
  if (!grid) return 5;
  const isList = grid.classList.contains('listMode');
  if (typeof window !== 'undefined' && window.innerWidth <= 700) return isList ? 1 : 2;
  return isList ? calcGridCols(grid, 360, 14) : calcGridCols(grid, 166, 18);
}
function checkAllResponsiveGridsResnap(){
  if (ui.state === 'empty' && !ui.other){
    const g = $('homeVinylGrid');
    if (g && g.offsetWidth > 0){
      const isList = g.classList.contains('listMode');
      const cols = getHomeGridCols(g);
      const baseRows = getHomeBaseRows(g, cols, isList);
      if ((cols && cols !== _lastHomeGridCols) || (baseRows && baseRows !== _lastHomeGridRows)) renderHomeGrid();
    }
    const qg = $('homeQuickGrid'), qsec = $('homeQuickRec');
    if (qg && qsec && !qsec.hidden && qg.offsetWidth > 0){
      const qCols = (typeof window !== 'undefined' && window.innerWidth <= 700) ? 2 : calcGridCols(qg, 248, 10, { useCapacity: true });
      if (qCols && qCols !== _lastQuickRecCols) renderHomeQuickRec();
    }
  }
  const hv = $('histView'), hc = $('histCards');
  if (hv && !hv.hidden){
    if (hc && hc.offsetWidth > 0 && Array.isArray(ui.histSongCards) && ui.histSongCards.length){
      const hCols = calcGridCols(hc, (typeof window !== 'undefined' && window.innerWidth <= 700) ? 156 : 196, 8);
      if (hCols && hCols !== _lastHistCardCols) renderHistCards(ui.histSongCards, ui.histSong);
    }
    const cv = $('histChart');
    if (cv && !cv.hidden && cv.clientWidth > 0 && cv.clientWidth !== _lastHistChartW && ui.hist && typeof drawHistChart === 'function'){
      _lastHistChartW = cv.clientWidth;
      drawHistChart(ui.hist);
    }
  }
  const pv = $('plView'), plBox = $('plList');
  if (pv && !pv.hidden && plBox && plBox.classList.contains('plGridMode') && typeof plBox._plSnapGrid === 'function'){
    plBox._plSnapGrid();
  }
}
if (typeof window !== 'undefined' && !window._homeGridResizeBound){
  window._homeGridResizeBound = true;
  const sched = () => { clearTimeout(_homeGridResizeT); _homeGridResizeT = setTimeout(checkAllResponsiveGridsResnap, 80); };
  window.addEventListener('resize', sched);
  _onReady(() => {
    if (typeof ResizeObserver === 'function'){
      const ro = new ResizeObserver(sched);
      ['homeVinylGrid', 'homeQuickGrid', 'histCards', 'plList'].forEach(id => {
        const node = $(id);
        if (node) ro.observe(node);
      });
    }
  });
}
function renderHomePlaylists(){
  renderHomeTabs();
  if (ui.state === 'empty' && !ui.other) renderHomeGrid();
}
var _homePlWaitTm = null;
function syncHomeDefaultTab(){
  // 進站剛啟動、個人歌單尚未回傳前（pl.data == null），不搶跑落入「探索／為你推薦」造成首屏閃跳；
  // 僅設 900ms 保底（離線或無歌單時才自動回退至最近／探索），本機一般 30–100ms 歌單一到即一步到位渲染。
  if (!ui.homeTabManual && pl.data == null){
    if ($('homeLangBar')) $('homeLangBar').hidden = true;
    if (!_homePlWaitTm){
      _homePlWaitTm = setTimeout(() => {
        _homePlWaitTm = null;
        if (pl.data == null && !ui.homeTabManual){
          plEnsureDataShape();
          syncHomeDefaultTab();
        }
      }, 900);
    }
    return;
  }
  if (_homePlWaitTm){ clearTimeout(_homePlWaitTm); _homePlWaitTm = null; }
  if (!ui.homeTabManual){
    const tabs = getHomeTabsSpec();
    if (tabs[0] && tabs[0].key.startsWith('pl:')) ui.homeTab = tabs[0].key;
    else {
      const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
      ui.homeTab = (hist.length || loadRecent().length) ? 'recent' : 'explore';
    }
  }
  renderHomeTabs();
  if (ui.homeTab === 'explore'){
    const lang = (ui.charts && ui.charts.lang) || 'mix_all';
    if (typeof ExploreMod !== 'undefined') ExploreMod.load(lang);
    else if (!pickChartTab(ui.charts.data, ui.charts.tab)) loadCharts(false);
  }
  renderHomeGrid();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
  /* 不再自動同步 YouTube 喜歡（會耗使用者 API 額度）：只有按愛心或手動「立即同步」才送 */
}
function renderHomeHero(){
  const card = $('homeHeroCard');
  if (!card) return;
  const key = ui.homeTab || 'explore';
  const searching = !!($('kSong') && $('kSong').value.trim());
  const allowShow = ui.state === 'empty' && !ui.other && key !== 'explore' && key !== 'recent' && !searching;
  if (!allowShow){
    card.hidden = true;
    return;
  }
  const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
  const rec = loadRecent();
  let hero = null;
  let fromHistory = false;
  if (hist.length && (hist[0].vid || (hist[0].v && hist[0].v.id))){
    const h = hist[0];
    hero = {
      vid: String(h.vid || (h.v && h.v.id) || '').trim(),
      song: String(h.song || '').trim(),
      artist: String(h.artist || (h.v && h.v.channel) || '').trim(),
      title: String((h.v && h.v.title) || h.song || ''),
      dur: (h.v && h.v.duration) || h.dur || null,
      channel: String((h.v && h.v.channel) || h.artist || ''),
      mode: h.mode || 'orig',
      ts: h.ts || null,
      d: h.d || ''
    };
    fromHistory = true;
  } else if (rec.length && rec[0] && rec[0].v && rec[0].v.id){
    const r = rec[0];
    hero = {
      vid: String(r.v.id || '').trim(),
      song: String(r.song || '').trim(),
      artist: String(r.artist || r.v.channel || '').trim(),
      title: String(r.v.title || r.song || ''),
      dur: r.v.duration || null,
      channel: String(r.v.channel || r.artist || ''),
      mode: r.mode || 'orig',
      ts: r.ts || null,
      d: r.d || ''
    };
    fromHistory = true;
  } else {
    const lid = key.startsWith('pl:') ? key.slice(3) : '';
    const plItems = inlinePlaylistItems(pl.data, lid, '', '');
    const fb = plItems[0] || (pl.data && Array.isArray(pl.data.items) ? pl.data.items[0] : null);
    if (fb && fb.vid){
      hero = {
        vid: String(fb.vid || '').trim(),
        song: String(fb.song || fb.title || '').trim(),
        artist: String(fb.artist || fb.channel || '').trim(),
        title: String(fb.title || fb.song || ''),
        dur: fb.dur || null,
        channel: String(fb.channel || fb.artist || ''),
        mode: fb.mode || 'orig',
        ts: null,
        d: ''
      };
    }
  }
  if (!hero || !hero.vid || !hero.song){
    card.hidden = true;
    return;
  }
  // 僅首次靜默補一次練習紀錄摘要（快取於 ui.histSongCards），讓首頁 Hero 能顯示真實練過次數與直達按鈕
  if (ktv.server && !Array.isArray(ui.histSongCards) && !ui._homeHeroHistLoading){
    ui._homeHeroHistLoading = true;
    fetch('/api/takes?song=&auto=1')
      .then(r => r.ok ? r.json() : null)
      .then(j => {
        if (j && Array.isArray(j.song_cards)){
          ui.histSongCards = j.song_cards;
          if (ui.state === 'empty' && !ui.other) renderHomeHero();
        }
      })
      .catch(() => {});
  }
  const vid = hero.vid;
  const song = hero.song;
  let artist = hero.artist || '';
  let plItem = null;
  if (pl && pl.data && Array.isArray(pl.data.items)){
    plItem = pl.data.items.find(it => it && String(it.vid || '') === vid)
      || pl.data.items.find(it => it && norm(it.song || it.title || '') === norm(song))
      || null;
    if (!artist && plItem && plItem.artist) artist = String(plItem.artist || '').trim();
  }
  const histCard = Array.isArray(ui.histSongCards)
    ? (ui.histSongCards.find(c => c && norm(c.song) === norm(song)) || null)
    : null;
  card.hidden = false;
  const artEl = $('hhArt');
  if (artEl && artEl.dataset.vid !== vid){
    artEl.dataset.vid = vid;
    artEl.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/hqdefault.jpg';
    artEl.onerror = () => {
      artEl.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg';
      artEl.onerror = null;
    };
  }
  if (!ktv.videoId && typeof syncVinylAmbient === 'function'){
    syncVinylAmbient(vid);
  }
  if (typeof vinylRgbCache !== 'undefined' && vinylRgbCache && vinylRgbCache.has(vid)){
    card.style.setProperty('--vinyl-rgb', vinylRgbCache.get(vid));
  } else {
    card.style.removeProperty('--vinyl-rgb');
  }
  const isNow = !!(ktv.videoId && String(ktv.videoId) === vid);
  const badgeEl = $('hhBadge');
  if (badgeEl){
    badgeEl.textContent = isNow ? '正在播放' : (histCard ? '上次練習' : (fromHistory ? '最近播放' : '推薦開唱'));
  }
  const agoTxt = (histCard && histCard.latest_ts)
    ? fmtHistRelTime(histCard.latest_ts)
    : ((hero.ts || hero.d) && typeof fmtPlayAgo === 'function' ? fmtPlayAgo(hero.ts, hero.d) : '');
  const subMetaEl = $('hhSubMeta');
  if (subMetaEl){
    subMetaEl.textContent = agoTxt || '';
  }
  const titleEl = $('hhTitle');
  if (titleEl) titleEl.textContent = song;
  const statsEl = $('hhStats');
  if (statsEl){
    const parts = [];
    if (artist){
      parts.push({ cls: 'hhStat hhStatArtist', text: artist, title: '', isArtist: true });
    }
    if (plItem && plItem.diff && typeof plItem.diff === 'object' && plItem.diff.level){
      const d = plItem.diff;
      const lvl = String(d.level || '');
      const baseLbl = String(d.label || DIFF_LABEL_MAP[lvl] || '');
      const sh = Number(d.suggest_shift);
      let fitTxt = baseLbl;
      if (isFinite(sh) && sh !== 0){
        fitTxt += sh < 0 ? (' · 建議降 ' + Math.abs(Math.round(sh)) + ' Key') : (' · 建議升 ' + Math.abs(Math.round(sh)) + ' Key');
      }
      if (fitTxt){
        parts.push({ cls: 'hhStat hhStatFit ' + lvl, text: fitTxt, title: diffBadgeTitle(d) });
      }
    }
    if (histCard){
      const recBits = [];
      if (histCard.count) recBits.push('練過 ' + histCard.count + ' 次');
      if (histCard.latest_pct != null) recBits.push('最近 ' + histCard.latest_pct + '%');
      if (recBits.length){
        parts.push({ cls: 'hhStat hhStatRec', text: recBits.join(' · '), title: '' });
      }
    }
    if (!parts.length && agoTxt){
      parts.push({ cls: 'hhStat', text: '上次：' + agoTxt, title: '' });
    }
    const statSig = parts.map(p => p.cls + '|' + p.text).join(';;');
    if (statsEl.dataset.sig !== statSig){
      statsEl.dataset.sig = statSig;
      statsEl.textContent = '';
      parts.forEach((p, idx) => {
        if (idx > 0){
          const sep = el('span', 'hhStatSep', '·');
          sep.setAttribute('aria-hidden', 'true');
          statsEl.appendChild(sep);
        }
        const sp = p.isArtist ? makeArtistEl(p.cls, p.text) : el('span', p.cls, p.text);
        if (p.title) sp.title = p.title;
        statsEl.appendChild(sp);
      });
    }
  }
  const recPayload = {
    song,
    artist,
    mode: hero.mode || 'orig',
    v: { id: vid, title: hero.title || song, duration: hero.dur || null, channel: hero.channel || artist || '' }
  };
  const openHeroInto = targetTab => {
    const wantSing = targetTab === 'sing';
    ui.listenAutoPlay = true;
    ui.listenMainTab = wantSing ? 'sing' : 'lyrics';
    ui.listenSingTab = wantSing;
    ui.listenTab = wantSing ? 'sing' : 'lyrics';
    if (typeof setListenMode === 'function') setListenMode(true, { silent: true });
    if (ktv.videoId && String(ktv.videoId) === vid && ktv.song){
      if (ui.other) closeOther(true);
      if (ui.state === 'empty') setState('ready');
      if (typeof setListenTab === 'function') setListenTab(wantSing ? 'sing' : 'lyrics');
      if (typeof syncListenStage === 'function') syncListenStage();
      return;
    }
    openRecent(recPayload);
  };
  const singBtn = $('hhSingBtn');
  if (singBtn) singBtn.onclick = () => openHeroInto('sing');
  const listenBtn = $('hhListenBtn');
  if (listenBtn) listenBtn.onclick = () => openHeroInto('lyrics');
  const histBtn = $('hhHistBtn');
  if (histBtn){
    histBtn.hidden = !histCard;
    histBtn.onclick = () => { if (typeof openHist === 'function') openHist(song); };
  }
}
function renderHomeQuickRec(){
  const sec = $('homeQuickRec'), grid = $('homeQuickGrid');
  if (!sec || !grid) return;
  const key = ui.homeTab || 'explore';
  const searching = !!($('kSong') && $('kSong').value.trim());
  const allowShow = ui.state === 'empty' && !ui.other && key !== 'explore' && key !== 'recent' && !searching;
  if (!allowShow){
    sec.hidden = true;
    return;
  }
  const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
  const rec = loadRecent();
  const seenVid = new Set(), seenName = new Set(), allItems = [];
  for (const r of [...hist, ...rec]){
    if (!r) continue;
    const vid = String(r.vid || (r.v && r.v.id) || '').trim();
    const song = String(r.song || '').trim();
    if (!vid || !song) continue;
    const nk = typeof recentNorm === 'function' ? recentNorm(song) : norm(song);
    if (seenVid.has(vid) || (nk && seenName.has(nk))) continue;
    seenVid.add(vid);
    if (nk) seenName.add(nk);
    allItems.push({
      vid,
      song,
      artist: String(r.artist || (r.v && r.v.channel) || '').trim(),
      title: String((r.v && r.v.title) || r.title || song),
      dur: (r.v && r.v.duration) || r.dur || null,
      channel: String((r.v && r.v.channel) || r.artist || ''),
      mode: r.mode || 'orig',
      ts: r.ts || null,
      d: r.d || ''
    });
    if (allItems.length >= 24) break;
  }
  if (allItems.length < 2){
    sec.hidden = true;
    return;
  }
  sec.hidden = false;
  const cols = (typeof window !== 'undefined' && window.innerWidth <= 700)
    ? 2
    : calcGridCols(grid, 248, 10, { useCapacity: true });
  _lastQuickRecCols = cols;
  const maxRows = cols <= 2 ? 3 : 2;
  let lim;
  if (allItems.length >= cols * maxRows) lim = cols * maxRows;
  else if (allItems.length >= cols) lim = Math.floor(allItems.length / cols) * cols;
  else lim = allItems.length;
  const items = allItems.slice(0, lim);
  const allBtn = $('hqrAllBtn');
  if (allBtn) allBtn.onclick = () => setHomeTab('recent', { manual: true });
  const curVid = String(ktv.videoId || '');
  const sig = cols + ':' + lim + ':' + curVid + '::' + items.map(it => {
    const ago = (it.ts || it.d) && typeof fmtPlayAgo === 'function' ? fmtPlayAgo(it.ts, it.d) : '';
    return it.vid + '|' + it.song + '|' + it.artist + '|' + ago;
  }).join(';;');
  if (grid.dataset.sig === sig) return;
  grid.dataset.sig = sig;
  grid.textContent = '';
  const frag = document.createDocumentFragment();
  items.forEach(it => {
    const isNow = !!(curVid && curVid === it.vid);
    const card = el('div', 'hqrCard' + (isNow ? ' playing' : ''));
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.onkeydown = e => {
      if (e.target !== card) return;
      if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); card.click(); }
    };
    const artWrap = el('div', 'hqrCovWrap');
    const img = document.createElement('img');
    img.className = 'hqrCov';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(it.vid) + '/hqdefault.jpg';
    img.onerror = () => {
      img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(it.vid) + '/mqdefault.jpg';
      img.onerror = null;
    };
    artWrap.appendChild(img);
    const meta = el('div', 'hqrInfo');
    meta.appendChild(el('div', 'hqrName', it.song));
    const ago = (it.ts || it.d) && typeof fmtPlayAgo === 'function' ? fmtPlayAgo(it.ts, it.d) : '';
    const qArtist = it.artist || it.channel || '';
    if (qArtist || ago){
      const subEl = el('div', 'hqrSub');
      if (qArtist) subEl.appendChild(makeArtistEl('hqrArt', qArtist));
      if (ago) subEl.append(document.createTextNode((qArtist ? ' · ' : '') + ago));
      meta.appendChild(subEl);
    }
    const playIc = el('span', 'hqrPlay');
    playIc.setAttribute('aria-hidden', 'true');
    playIc.innerHTML = '<svg class="ico fill" viewBox="0 0 24 24"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>';
    card.append(artWrap, meta, playIc);
    card.onclick = () => {
      ui.quickQueue = { source: 'recent', label: '最近播放', items: allItems };
      ui.listenAutoPlay = true;
      if (isNow && ktv.song){
        if (typeof toggleListenMode === 'function') toggleListenMode();
        if (typeof pipIsPlaying === 'function' && !pipIsPlaying() && typeof lmTogglePlay === 'function') lmTogglePlay();
        return;
      }
      if (typeof setListenMode === 'function') setListenMode(true, { silent: true });
      openRecent({
        song: it.song,
        artist: it.artist || '',
        mode: it.mode || 'orig',
        v: { id: it.vid, title: it.title || it.song, duration: it.dur || null, channel: it.channel || it.artist || '' }
      });
    };
    frag.appendChild(card);
  });
  grid.appendChild(frag);
}
function renderAppSidebar(){
  const nav = $('appNav');
  if (!nav) return;
  const onPl = !!(ui.other && (($('plView') && !$('plView').hidden) || ui.other === 'pl'));
  const tv = (typeof currentTopView === 'function') ? currentTopView() : '';   // 08：現在顯示哪個畫面的唯一判斷（從紀錄點「看這次」算紀錄）
  const onHist = tv === 'hist' || !!(ui.other && (($('histView') && !$('histView').hidden) || ui.other === 'hist'));
  const onHomeExplore = !ui.other && ui.state === 'empty' && ui.homeTab === 'explore';
  const onHomeMain = !ui.other && ui.state === 'empty' && ui.homeTab !== 'explore';
  const onStage = !ui.other && ui.state !== 'empty' && tv !== 'hist';
  const pairs = [
    ['navGoHome', onHomeMain],
    ['navGoStage', onStage],
    ['navGoHist', onHist],
    ['navGoExplore', onHomeExplore],
    ['navGoPlMgr', onPl]
  ];
  for (const [id, on] of pairs){
    const b = $(id);
    if (!b) continue;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  const hasSong = !!(ktv.videoId || ktv.song);
  const playing = hasSong && ((ktv.rec || ui.state === 'singing') ? !ktv.paused : (typeof pipIsPlaying === 'function' ? pipIsPlaying() : !!ktv.playing));
  const dot = $('navLiveDot');
  if (dot){
    dot.hidden = !hasSong;
    dot.classList.toggle('playing', playing);
  }
  const stageBtn = $('navGoStage');
  if (stageBtn){
    stageBtn.title = ktv.song ? ('正在播放：' + ktv.song) : '正在播放 / 練唱';
  }
  const rangeBtn = $('navRangeBtn');
  if (rangeBtn){
    const lbl = $('homeRangeLbl');
    const rawLbl = (lbl && lbl.textContent || '').trim();
    const dispRange = rawLbl && rawLbl !== '音域' ? rawLbl.replace(/^音域\s+/, '') : '測音域';
    if (rangeBtn.textContent !== dispRange) rangeBtn.textContent = dispRange;
    const rt = $('retestBtn');
    rangeBtn.classList.toggle('due', !!(rt && !rt.hidden && rt.classList.contains('due')));
    rangeBtn.title = dispRange !== '測音域' ? ('舒適音域：' + dispRange + '（點擊重新測量）') : '查看或測試你的舒適音域';
  }
  const uNameEl = $('navUserName'), uAvaEl = $('navUserAva'), uBtn = $('navUserBtn');
  if (uNameEl || uAvaEl || uBtn){
    const uObj = (typeof window !== 'undefined' && window.__singUser && window.__singUser.user) || null;
    const uc = $('userChip');
    let dispName = (uObj && (uObj.name || uObj.id)) || '';
    if (!dispName && uc){
      const al = uc.getAttribute('aria-label') || '';
      const m = al.match(/^使用者：(.+)$/);
      if (m) dispName = m[1].trim();
    }
    if (!dispName) dispName = '我';
    const ini = Array.from(dispName.trim())[0] || '我';
    if (uNameEl && uNameEl.textContent !== dispName) uNameEl.textContent = dispName;
    if (uAvaEl && uAvaEl.textContent !== ini) uAvaEl.textContent = ini;
    if (uBtn && uc){
      uBtn.classList.toggle('uNeedSetup', uc.classList.contains('uNeedSetup'));
      if (uc.title) uBtn.title = uc.title;
    }
  }
  const micBtn = $('navMicBtn'), micChip = $('micChip');
  if (micBtn){
    const started = !!(typeof st !== 'undefined' && st && st.started);
    const isErr = !started && !!(micChip && micChip.classList.contains('err'));
    const micState = started ? 'on' : (isErr ? 'err' : 'off');
    micBtn.classList.toggle('on', started);
    micBtn.classList.toggle('err', isErr);
    micBtn.setAttribute('aria-pressed', started ? 'true' : 'false');
    micBtn.title = (micChip && micChip.title) || (started ? '麥克風已開啟（點擊關閉）' : '麥克風未開（點擊開啟）');
    if (micBtn.dataset.micState !== micState){
      micBtn.dataset.micState = micState;
      if (typeof ICO !== 'undefined' && ICO.set) ICO.set(micBtn, started ? 'mic' : 'micOff', '');
    }
  }
  const plListEl = $('appNavPlList');
  if (plListEl){
    // 空分類也列出來（12-18 愛聽音樂的人複評：剛建好的分類左欄看不到，以為沒建成功）；點了到「管理歌單」那個分類，說怎麼加歌
    const plTabs = getHomeTabsSpec({withEmpty: true}).filter(t => t && t.key && t.key.startsWith('pl:'));
    // 現在打開的分類亮起來：首頁看的那個分類頁籤，或「管理歌單」頁選的分類（12-18 評審：左欄看不出現在開的是哪個歌單）
    const curKey = onPl ? (pl.list === '__recent__' ? '' : 'pl:' + (pl.list || ''))
      : ((!ui.other && ui.state === 'empty') ? (ui.homeTab || '') : '');
    const rows = plTabs.map(t => ({
      key: t.key,
      label: t.label,
      lid: t.lid || '',
      cnt: inlinePlaylistItems(pl.data, t.lid || '', '', '').length,
      on: curKey === t.key
    }));
    const plSig = rows.map(r => r.key + '|' + r.label + '|' + r.cnt + '|' + (r.on ? '1' : '0')).join(';;');
    if (plListEl.dataset.sig !== plSig){
      plListEl.dataset.sig = plSig;
      plListEl.textContent = '';
      if (!rows.length){
        plListEl.appendChild(el('div', 'anPlEmpty', '尚未建立歌單'));
      } else {
        const frag = document.createDocumentFragment();
        rows.forEach(r => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'anPlItem' + (r.on ? ' on' : '');
          b.setAttribute('role', 'listitem');
          if (r.on) b.setAttribute('aria-current', 'true');
          b.title = r.label + '（' + r.cnt + ' 首）';
          b.append(el('span', 'anPlName', r.label), el('span', 'anPlCnt', String(r.cnt)));
          b.onclick = () => {
            if (typeof closeFloats === 'function') closeFloats();
            if (!r.cnt && r.lid){ pl.list = r.lid; pl.artist = ''; openPl(); return; }
            if (ui.other || ui.state !== 'empty') goPickSong();
            setHomeTab(r.key, { manual: true });
          };
          frag.appendChild(b);
        });
        plListEl.appendChild(frag);
      }
    }
  }
}
(function initAppSidebar(){
  const goHomeMain = () => {
    if (typeof closeFloats === 'function') closeFloats();
    if (ui.other || ui.state !== 'empty') goPickSong();
    if (ui.homeTab === 'explore'){
      const tabs = getHomeTabsSpec();
      const firstPl = tabs.find(t => t && t.key && t.key.startsWith('pl:'));
      const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
      const fallback = firstPl ? firstPl.key : ((hist.length || loadRecent().length) ? 'recent' : 'explore');
      if (fallback !== ui.homeTab) setHomeTab(fallback, { manual: true });
    }
    renderAppSidebar();
  };
  const bind = () => {
    const brandBtn = $('navBrandBtn');
    if (brandBtn) brandBtn.onclick = goHomeMain;
    const homeBtn = $('navGoHome');
    if (homeBtn) homeBtn.onclick = goHomeMain;
    const stageBtn = $('navGoStage');
    if (stageBtn) stageBtn.onclick = () => {
      if (typeof closeFloats === 'function') closeFloats();
      if (ktv.song || ktv.videoId){
        if (typeof toggleListenMode === 'function') toggleListenMode();
        else { if (ui.other) closeOther(); if (ui.state === 'empty') setState('ready'); }
        renderAppSidebar();
        return;
      }
      const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
      const rec = loadRecent();
      let pick = null;
      if (hist.length && (hist[0].vid || (hist[0].v && hist[0].v.id))){
        const h = hist[0];
        const vid = String(h.vid || (h.v && h.v.id) || '').trim();
        pick = { song: h.song, artist: h.artist || '', mode: h.mode || 'orig', v: { id: vid, title: (h.v && h.v.title) || h.song, duration: (h.v && h.v.duration) || h.dur || null, channel: (h.v && h.v.channel) || h.artist || '' } };
      } else if (rec.length && rec[0] && rec[0].v && rec[0].v.id){
        pick = rec[0];
      } else if (pl && pl.data && Array.isArray(pl.data.items) && pl.data.items.length){
        const it = pl.data.items.find(x => x && x.vid);
        if (it) pick = { song: it.song || it.title, artist: it.artist || '', mode: it.mode || 'orig', v: { id: String(it.vid), title: it.title || it.song, duration: it.dur || null, channel: it.channel || it.artist || '' } };
      }
      if (pick){
        ui.listenAutoPlay = true;
        if (typeof setListenMode === 'function') setListenMode(true, { silent: true });
        openRecent(pick);
        return;
      }
      if (ui.other) closeOther();
      const inp = $('kSong');
      if (inp){ try { inp.focus(); } catch(e){} }
      toast('先選一首歌，或搜尋歌名開始播放', 2400, 'now');
    };
    const histBtn = $('navGoHist');
    if (histBtn) histBtn.onclick = () => {
      if (ui.other && $('histView') && !$('histView').hidden) return;
      if ($('kHist')) $('kHist').click();
      else if (typeof openHist === 'function') openHist('');
    };
    const expBtn = $('navGoExplore');
    if (expBtn) expBtn.onclick = () => {
      if (typeof closeFloats === 'function') closeFloats();
      if (ui.other || ui.state !== 'empty') goPickSong();
      setHomeTab('explore', { manual: true });
    };
    const plMgrBtn = $('navGoPlMgr');
    if (plMgrBtn) plMgrBtn.onclick = () => {
      if (ui.other && $('plView') && !$('plView').hidden) return;
      if (ui.other) closeOther(true);
      openPl();
    };
    const plAddBtn = $('navPlAdd');
    if (plAddBtn) plAddBtn.onclick = () => {
      const alreadyPl = !!(ui.other && $('plView') && !$('plView').hidden);
      if (!alreadyPl){
        if (ui.other) closeOther(true);
        openPl();
      }
      openPlCatForm('create', '', '');
    };
    const rangeBtn = $('navRangeBtn');
    if (rangeBtn) rangeBtn.onclick = () => {
      if (typeof openRangeModal === 'function') openRangeModal();
      else toggleHomeRange();
    };
    const userBtn = $('navUserBtn');
    if (userBtn) userBtn.onclick = e => {
      if (e) e.stopPropagation();
      const uc = $('userChip');
      if (uc) uc.click();
    };
    const micBtn = $('navMicBtn');
    if (micBtn) micBtn.onclick = () => {
      const mc = $('micChip');
      if (mc) mc.click();
      else if (typeof st !== 'undefined' && st.started) stopMic();
      else start();
    };
    const setBtn = $('navSetBtn');
    if (setBtn) setBtn.onclick = e => {
      if (e){ e.stopPropagation(); if (typeof e.preventDefault === 'function') e.preventDefault(); }
      _toggleSettingsDrawer();
    };
    const moreBtn = $('navMoreBtn');
    if (moreBtn) moreBtn.onclick = e => {
      if (e) e.stopPropagation();
      if ($('kMore')) $('kMore').click();
    };
    if (typeof MutationObserver === 'function'){
      let _sbTm = 0;
      const schedSync = () => {
        if (_sbTm) return;
        _sbTm = requestAnimationFrame(() => { _sbTm = 0; renderAppSidebar(); });
      };
      const obs = new MutationObserver(schedSync);
      for (const tid of ['micChip', 'userChip']){
        const elNode = $(tid);
        if (elNode) obs.observe(elNode, { attributes: true, attributeFilter: ['class', 'title', 'aria-label', 'hidden'] });
      }
    }
    renderAppSidebar();
    renderHomeHero();
    renderHomeQuickRec();
  };
  _onReady(bind);
})();
function renderRecent(){
  const rec = loadRecent(), hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
  const cb = $('contBtn'); cb.disabled = false; $('fullBtn').disabled = false; $('retestBtn').disabled = false;
  const last = rec[0] && rec[0].v ? rec[0] : (hist[0] && hist[0].v ? hist[0] : null);
  cb.hidden = !last;
  if (last){
    ICO.set(cb, 'play', '繼續〈' + last.song + '〉');
    cb.title = (last.artist ? last.artist + '・' : '') + (last.mode === 'kara' ? '伴奏・' : '') + (last.ts ? fmtPlayAgo(last.ts, last.d) : '上次：' + (last.d || '').slice(5).replace('-', '/')) + (noKeys() ? '' : '（空白鍵）');
    cb.onclick = () => { if (typeof leaveListenForSing === 'function') leaveListenForSing(); openRecent(last); };
  }
  refreshHome(last);
  syncHomeRangeToggle();
  syncHomeDefaultTab();
  renderHomeHero();
  renderHomeQuickRec();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
}
function openRecent(r, opts){
  ui.backTo = '';
  const homeStay = !!(opts && opts.keepView && ui.state === 'empty' && !ui.other);
  $('kSong').value = homeStay ? '' : r.song; $('kArtist').value = r.artist || ''; setVersionUI(r.mode || 'orig');
  if (homeStay && typeof sugSyncClearBtn === 'function') sugSyncClearBtn();
  ktv.searchSong = r.song; ktv.searchArtist = r.artist || ''; ktv.searchLrc = null; ktv.searchWl = null; ktv.results = [];
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能播歌。', 8000); return; }
  if (!opts || !opts.keepView){
    const cb = $('contBtn'); cb.disabled = true; cb.textContent = '載入中…〈' + r.song + '〉';
    [...$('recent').querySelectorAll('button')].forEach(b => b.disabled = true); $('fullBtn').disabled = true; $('retestBtn').disabled = true;
    setTimeout(() => { if (ui.state === 'empty' && !ktv.loading) renderRecent(); }, 20000);   // 萬一沒載入成功，按鈕不要一直停用
  }
  pickVersion(r.v, r.mode || 'orig', opts);
}
function floatOpen(){ return ['pop','favCatPop','mixPop','plRowMore','plSelPop','menu','drawer','editor','melPanel','reportBox','rangeModal','artistModal'].some(id => $(id) && !$(id).hidden) || !!($('sug') && !$('sug').hidden); }
function closeFloats(){ if ($('pop') && !$('pop').hidden) setVersionUI(ktv.mode); if ($('pop')) $('pop').hidden = true; if (typeof sugHide === 'function') sugHide(); if ($('favCatPop')) $('favCatPop').hidden = true; if ($('favCatBtn')) $('favCatBtn').setAttribute('aria-expanded', 'false'); if ($('mixPop')) $('mixPop').hidden = true; if ($('plRowMore')) $('plRowMore').hidden = true; if ($('plSelPop')) $('plSelPop').hidden = true; for (const id of ['mixBtn','railMixCfg','lmMixCfg']){ if ($(id)) $(id).setAttribute('aria-expanded', 'false'); } if ($('menu')) $('menu').hidden = true; document.body.classList.remove('menuOpen'); if ($('drawer')) $('drawer').hidden = true; if ($('kSettings')) $('kSettings').setAttribute('aria-expanded', 'false'); if ($('editor')) $('editor').hidden = true; if ($('melPanel')) $('melPanel').hidden = true; if ($('reportBox')) $('reportBox').hidden = true; }
function hideAllViews(){
  ['emptyView','focusBar','stripRow','lyrics','review','transport','other','plView','histView','mvListView','listenStage'].forEach(id => { if ($(id)) $(id).hidden = true; });
}
function syncNavAriaPressed(){
  if (typeof syncTopNav === 'function') syncTopNav();   // 頂列各鈕一律照 08 的 currentTopView（頂列「練唱」kSingTop 已由 renderTitle 固定藏起來）
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
}
function openOther(mode){
  if (ktv.rec || ktv.beginning) return;
  closeFloats(); stopPlayback(); pauseSong(); stopTracks(cancelQuick()); if (ui.state === 'drill') exitDrill();
  if (typeof stopMvPreview === 'function') stopMvPreview();
  ui.other = true; $('app').classList.add('other'); placeSearch(ui.state); st.mode = mode;
  hideAllViews();
  $('other').hidden = false; $('testPanel').hidden = mode !== 'test'; $('matchControls').hidden = mode !== 'match'; $('targetRow').hidden = false;
  $('otherTitle').textContent = mode === 'test' ? '1 分鐘測驗' : '對音練習：聽一個音，唱出同一個音';
  if (typeof syncListenStage === 'function') syncListenStage();
  syncNavAriaPressed();
  renderTitle();
  if (mode === 'match'){ applyPreset($('preset').value === 'custom' ? 'w1' : $('preset').value); newTarget(st.started); }
  else { setKey(11, false); st.target = null; renderTarget(); }
  start();
}
// =====================================================================
// 📒 練習紀錄：進步曲線、每一次的列表、點回任一次的結果畫面
// =====================================================================
function fmtHistRelTime(ts){
  const s = String(ts || '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
  if (!m) return s.slice(5, 16);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  const now = new Date();
  const diffMin = Math.round((now - d) / 60000);
  if (diffMin >= 0 && diffMin < 5) return '剛剛';
  if (diffMin >= 0 && diffMin < 60) return diffMin + ' 分鐘前';
  if (d.toDateString() === now.toDateString()) return '今天 ' + m[4] + ':' + m[5];
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return '昨天 ' + m[4] + ':' + m[5];
  return m[2] + '/' + m[3] + ' ' + m[4] + ':' + m[5];
}
function renderHistCards(cards, activeSong){
  const wrap = $('histCardsWrap'), grid = $('histCards'), cntEl = $('histSubCount');
  if (!wrap || !grid) return;
  const q = String(($('histSearch') && $('histSearch').value) || '').trim().toLowerCase();
  const all = Array.isArray(cards) ? cards : [];
  const totalTakes = all.reduce((a, c) => a + (c.count || 0), 0);
  if (cntEl) cntEl.textContent = all.length ? (all.length + ' 首歌 · 共 ' + totalTakes + ' 次練習') : '';
  const filt = q ? all.filter(c => String(c.song || '').toLowerCase().includes(q)) : all;
  grid.textContent = '';
  const oldMore = wrap.querySelector('.histMoreBtn');
  if (oldMore) oldMore.remove();
  if (!filt.length){
    grid.appendChild(el('div', 'small', q ? ('找不到包含「' + q + '」的練習紀錄') : '還沒有練習紀錄'));
    return;
  }
  const cols = calcGridCols(grid, (typeof window !== 'undefined' && window.innerWidth <= 700) ? 156 : 196, 8);
  _lastHistCardCols = cols;
  const collapsedRows = cols === 1 ? 4 : (cols === 2 ? 3 : 2);
  const collapsedLim = cols * collapsedRows;
  const lim = ui.histCardsAll || q ? filt.length : Math.min(collapsedLim, filt.length);
  const shown = filt.slice(0, lim);
  // 若目前選中的歌在後段且沒展開，取代最後一格顯示（維持整齊滿行、不產生多出 1 張的孤兒列）
  if (!ui.histCardsAll && !q && activeSong && shown.length > 0 && !shown.some(c => norm(c.song) === norm(activeSong))){
    const hit = filt.find(c => norm(c.song) === norm(activeSong));
    if (hit) shown[shown.length - 1] = hit;
  }
  const newestSong = all.length ? all[0].song : '';
  // 前端備援歌名 -> vid 查找（補上歌單／最近播放／原唱測試尾綴歌曲的封面縮圖）
  const fbVidMap = new Map();
  const putFbVid = (sName, vid) => {
    const v = String(vid || '').trim();
    const k = norm(sName);
    if (k && v && !fbVidMap.has(k)) fbVidMap.set(k, v);
  };
  if (pl && pl.data && Array.isArray(pl.data.items)){
    for (const it of pl.data.items) if (it && it.vid) putFbVid(it.song || it.title, it.vid);
  }
  try {
    for (const r of (sget('sing-recent', []) || [])) if (r && r.v && r.v.id) putFbVid(r.song, r.v.id);
    if (typeof loadPlayHistory === 'function'){
      for (const h of (loadPlayHistory() || [])) if (h && h.vid) putFbVid(h.song, h.vid);
    }
  } catch(e){}
  const resolveCardVid = c => {
    const direct = String((c && c.vid) || '').trim();
    if (direct) return direct;
    const raw = String((c && c.song) || '').trim();
    if (!raw) return '';
    return fbVidMap.get(norm(raw)) || fbVidMap.get(norm(raw.replace(/\s*原唱測試\s*$/,''))) || '';
  };
  shown.forEach((c, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'histCard' + (norm(c.song) === norm(activeSong) ? ' on' : '');
    const vid = resolveCardVid(c);
    if (vid){
      const img = document.createElement('img');
      img.className = 'histCov'; img.alt = '';
      img.style.display = 'block';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.loading = idx < 12 ? 'eager' : 'lazy';
      img.onerror = () => {
        if (!img.dataset.histFb){
          img.dataset.histFb = 'hq';
          img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/hqdefault.jpg';
        } else {
          img.onerror = null;
          img.replaceWith(el('span', 'histCov', '♪'));
        }
      };
      img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg';
      b.appendChild(img);
    } else {
      b.appendChild(el('span', 'histCov', '♪'));
    }
    const body = el('div', 'histCardBody');
    const top = el('div', 'histCardTop');
    top.appendChild(el('span', 'histCardName', c.song));
    if (c.song === newestSong) top.appendChild(el('span', 'histNewTag', '最新'));
    body.appendChild(top);
    const sub = el('div', 'histCardSub');
    if (c.latest_pct != null){
      const dc = c.latest_pct >= 80 ? 'good' : (c.latest_pct >= 60 ? 'warn' : 'bad');
      sub.appendChild(el('span', 'histScoreDot ' + dc, ''));
      sub.appendChild(document.createTextNode(c.latest_pct + '%'));
    }
    const metaParts = [(c.count || 0) + ' 次', fmtHistRelTime(c.latest_ts)].filter(Boolean).join(' · ');
    if (metaParts){
      if (c.latest_pct != null) sub.appendChild(document.createTextNode(' · '));
      sub.appendChild(document.createTextNode(metaParts));
    }
    body.appendChild(sub);
    b.appendChild(body);
    b.onclick = () => renderHist(c.song);
    grid.appendChild(b);
  });
  if (!q && filt.length > collapsedLim){
    const mb = el('button', 'histMoreBtn', ui.histCardsAll ? ('收起只看最近 ' + collapsedLim + ' 首') : ('展開全部 ' + filt.length + ' 首歌'));
    mb.type = 'button';
    mb.onclick = () => { ui.histCardsAll = !ui.histCardsAll; renderHistCards(cards, ui.histSong); };
    wrap.appendChild(mb);
  }
}
async function openHist(song){
  if (ktv.beginning) return;
  song = typeof song === 'string' ? song : '';
  if (ktv.rec && typeof saveTakeInBackgroundIfRec === 'function') saveTakeInBackgroundIfRec();
  closeFloats(); stopPlayback(); stopTracks(cancelQuick()); if (ui.state === 'drill') exitDrill();
  if (typeof stopMvPreview === 'function') stopMvPreview();
  ui.other = true; $('app').classList.add('other'); placeSearch(ui.state);
  hideAllViews();
  $('histView').hidden = false; syncNavAriaPressed(); renderTitle();
  if (typeof saveTabCur === 'function') saveTabCur();
  if (typeof syncListenStage === 'function') syncListenStage();
  if (typeof updCdDeck === 'function') updCdDeck();
  ui.histCache = {};
  ui.histMvLoaded = false;
  if ($('trashDet').open) renderTrash();
  await renderHist(song, { force: true });
}
let _histReqSeq = 0;
async function renderHist(song, opts){
  const o = opts || {};
  const reqSeq = ++_histReqSeq;
  if (o.force) ui.histCache = {};
  // 點不同歌當下 0ms 立刻更新歌卡選中狀態，不再讓使用者以為沒點到
  if (song && Array.isArray(ui.histSongCards) && ui.histSongCards.length){
    ui.histSong = song;
    renderHistCards(ui.histSongCards, song);
  }
  const cacheKey = song ? norm(song) : '';
  const cached = (!o.force && cacheKey && ui.histCache) ? ui.histCache[cacheKey] : null;
  let j = cached;
  if (!j){
    // 並行抓 takes（首次空歌名改走 auto=1，省去 627KB 全量下載與第二次遞迴！）與僅抓一次的 AI 素材清單
    const mvP = (!ui.histMvLoaded)
      ? fetch('/api/myvoice/train_list').then(r => r.ok ? r.json() : null).then(mj => {
          ui.histMvLoaded = true;
          ui.histMvFiles = new Set((mj && Array.isArray(mj.items) ? mj.items : []).map(x => String(x && x.file || '')).filter(Boolean));
        }).catch(() => {})
      : Promise.resolve();
    const url = song ? ('/api/takes?song=' + encodeURIComponent(song)) : '/api/takes?song=&auto=1';
    try {
      const [tr] = await Promise.all([fetch(url).then(r => r.json()), mvP]);
      if (reqSeq !== _histReqSeq) return;
      j = tr;
    } catch(e){
      if (reqSeq === _histReqSeq) $('histList').textContent = '讀不到紀錄（練唱小幫手沒開？）';
      return;
    }
    const cards0 = Array.isArray(j.song_cards) ? j.song_cards : [];
    if (song && !(j.takes && j.takes.length) && cards0.length && !o.keepEmpty){
      // 若傳入的歌還沒有任何紀錄，自動改開最新一筆有紀錄的歌，避免進「練習紀錄」看到空畫面
      return renderHist(cards0[0].song, { force: !!o.force, keepEmpty: true });
    }
    if (!song && j.selected_song) song = j.selected_song;
    else if (!song && cards0.length) song = cards0[0].song;
    else if (!song && j.songs && j.songs.length) song = j.songs[0];
    if (song){
      if (!ui.histCache) ui.histCache = {};
      ui.histCache[norm(song)] = j;
    }
  }
  if (reqSeq !== _histReqSeq) return;
  const cards = Array.isArray(j.song_cards) ? j.song_cards : (ui.histSongCards || []);
  ui.histSong = song;
  ui.histSongCards = cards;
  const sel = $('histSong'); sel.textContent = '';
  const seenS = new Set(), list = [];
  for (const n of j.songs || []){ const k = norm(n); if (seenS.has(k)) continue; seenS.add(k); list.push(n); }
  for (const n of list){
    const oEl = el('option', null, n); oEl.value = n; if (norm(n) === norm(song)) oEl.selected = true; sel.appendChild(oEl);
  }
  if (song && ![...sel.options].some(oEl => !oEl.disabled && norm(oEl.value) === norm(song))){ const oEl = el('option', null, song + '（還沒有紀錄）'); oEl.value = song; oEl.selected = true; sel.prepend(oEl); }
  sel.onchange = () => renderHist(sel.value);
  const hs = $('histSearch');
  if (hs && !hs._bound){ hs._bound = true; hs.oninput = () => renderHistCards(ui.histSongCards || [], ui.histSong); }
  renderHistCards(cards, song);
  ui.hist = j; drawHistChart(j); renderHistList(j); renderDrillMap(song);
}
// ===== TRASH-BEGIN =====
// 「已刪除」面板：列出搬到已刪除資料夾的東西；勾選後可以復原或永久刪除（要再確認）。
// TR3（使用者 11-28）：小幫手會把放滿 3 天的自動永久刪除，練習錄音（keep）除外；每項顯示「X 天後自動刪」或「不會自動刪」。
function fmtBytes(b){ b = +b || 0; return b >= 1e9 ? (b/1e9).toFixed(2)+' GB' : b >= 1e6 ? (b/1e6).toFixed(1)+' MB' : b >= 1e3 ? Math.round(b/1e3)+' KB' : b+' B'; }
// 永久刪除前的確認文字（純函式）：選到練習錄音另外加警告
function purgeConfirmText(items){
  const n = items.length, tot = items.reduce((a, x) => a + (+x.bytes || 0), 0), rec = items.filter(x => x.kind === '練習錄音').length;
  return {text: '要永久刪除 ' + n + ' 個檔案（' + fmtBytes(tot) + '）嗎？\n刪了就救不回來。' + (rec ? '\n\n⚠ 其中 ' + rec + ' 個是你的練習錄音：刪掉之後就不能再聽、也不能拿來比較進步了。' : ''), rec};
}
async function renderTrash(){
  const box = $('trashBox'); box.textContent = ''; box.appendChild(el('span', 'small', '讀取中…'));
  let j;
  try {
    const r = await fetch('/api/trash');
    if (!r.ok){ box.textContent = ''; box.appendChild(el('p', 'small', r.status === 404 ? '小幫手還沒更新（沒有「已刪除」功能），重開「開啟練唱調音器」之後再看。' : '讀不到已刪除的檔案（' + r.status + '）。')); return; }
    j = await r.json();
  } catch(e){ box.textContent = ''; box.appendChild(el('p', 'small', '讀不到已刪除的檔案（練唱小幫手沒開？）')); return; }
  box.textContent = '';
  const items = (j && Array.isArray(j.items)) ? j.items : [];
  if (!items.length){ box.appendChild(el('p', 'small', '已刪除裡面沒有東西。')); return; }
  box.appendChild(el('div', 'small', '共 ' + items.length + ' 個，' + fmtBytes(j.total_bytes != null ? j.total_bytes : items.reduce((a, x) => a + (+x.bytes || 0), 0)) + '。放 ' + (isNum(j.auto_purge_days) ? j.auto_purge_days : 3) + ' 天會自動永久刪除（練習錄音不會，要你自己刪）。'));
  // RE2 M7：每項兩行（第一行 名稱＋大小、第二行 類別・日期・能不能復原），抽屜和手機都排得下
  const allL = el('label', 'trItem'), all = el('input'); all.type = 'checkbox'; all.title = '全選'; allL.append(all, el('b', null, '全選'));
  const list = el('div', 'trList'); const boxes = [];
  for (const it of items){
    const row = el('label', 'trItem'), cb = el('input'); cb.type = 'checkbox'; cb.dataset.id = it.id; boxes.push([cb, it]);
    const body = el('div'); body.style.minWidth = '0'; body.style.flex = '1';
    const main = el('div', 'trMain'); main.append(el('span', 'trName', it.name || it.id), el('span', 'trSize', fmtBytes(it.bytes)));
    const sub = el('div', 'trSub', [it.kind || '其他', it.date || ''].filter(Boolean).join('・') + (it.restorable === false ? '・不能自動復原' : ''));
    if (it.keep) sub.appendChild(el('span', 'keep', '不會自動刪'));
    else if (isNum(it.auto_purge_days)) sub.appendChild(el('span', 'old', it.auto_purge_days < 1 ? '1 天內自動刪' : Math.ceil(it.auto_purge_days) + ' 天後自動刪'));
    body.append(main, sub); row.append(cb, body); list.appendChild(row);
  }
  all.onchange = () => { boxes.forEach(([c]) => c.checked = all.checked); upd(); };
  box.append(allL, list);
  const row = el('div', 'row'), msg = el('span', 'small');
  const picked = () => boxes.filter(([c]) => c.checked).map(([, it]) => it);
  const bRes = btn('復原', async () => {
    const all = picked(); if (!all.length) return;
    const ps = all.filter(x => x.restorable !== false), skip = all.length - ps.length;   // 不能復原的先排除並說明
    if (!ps.length){ msg.textContent = '選到的 ' + skip + ' 個都不能自動復原（沒有記原本的位置）。'; return; }
    if (skip && !confirm('選到的有 ' + skip + ' 個不能自動復原（沒有記原本的位置），只復原其他 ' + ps.length + ' 個？')) return;
    msg.textContent = '復原中…';
    try { const r = await fetch('/api/trash/restore', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ids: ps.map(x => x.id)})}); const k = await r.json().catch(() => ({}));
      const done = Array.isArray(k.restored) ? k.restored.length : 0;
      if (done){ renderTrash(); if (ui.histSong != null) renderHist(ui.histSong, {force: true}); }   // 部分成功也重新整理
      if (!r.ok || k.error){ (done ? toast : (t => { msg.textContent = t; }))((done ? '已復原 ' + done + ' 個；' : '復原失敗：') + (k.error || r.status), 9000); return; }
      toast('已復原 ' + (done || ps.length) + ' 個'); if (!done){ renderTrash(); if (ui.histSong != null) renderHist(ui.histSong, {force: true}); }
    } catch(e){ msg.textContent = '復原失敗：' + e; }
  });
  const bDel = btn('永久刪除', async () => {
    const ps = picked(); if (!ps.length) return;
    if (!confirm(purgeConfirmText(ps).text)) return;
    msg.textContent = '刪除中…';
    try { const r = await fetch('/api/trash/purge', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ids: ps.map(x => x.id)})}); const k = await r.json().catch(() => ({}));
      const done = Array.isArray(k.deleted) ? k.deleted.length : 0;
      if (done){ renderTrash(); if (ui.histSong != null) renderHist(ui.histSong, {force: true}); }   // 部分成功也重新整理；紀錄列表也重畫（刪掉的練習會從「已刪除的練習」消失）
      if (!r.ok || k.error){ (done ? toast : (t => { msg.textContent = t; }))((done ? '' : '刪除失敗：') + (k.error || r.status), 9000); return; }
      toast('已永久刪除 ' + (done || ps.length) + ' 個'); if (!done){ renderTrash(); if (ui.histSong != null) renderHist(ui.histSong, {force: true}); }
    } catch(e){ msg.textContent = '刪除失敗：' + e; }
  }, 'del');
  const warn = el('span', 'warn');
  const upd = () => { const ps = picked(); bRes.disabled = bDel.disabled = !ps.length; const n = ps.filter(x => x.kind === '練習錄音').length; warn.textContent = n ? '⚠ 選到 ' + n + ' 個練習錄音（要看進步就不要刪）' : ''; msg.textContent = ps.length ? '選了 ' + ps.length + ' 個（' + fmtBytes(ps.reduce((a, x) => a + (+x.bytes || 0), 0)) + '）' : ''; };
  boxes.forEach(([c]) => c.onchange = upd);
  row.append(bRes, bDel, msg, warn); box.appendChild(row); upd();
}
// ===== TRASH-END =====
// ===== 進步曲線：哪些點可以互相比（新手 12-04：〈一夜一夜一夜〉24 次幾乎都是「只唱一段」＋「時間沒確認」，整首音準只剩 3 點、全部不連線，看不出有沒有進步）=====
// 規則：整首（可比）的有 2 次以上 → 照舊只比整首；不夠 → 找「大多數練習都有唱到的那幾句」，每次只算那幾句的在音上 %，這些點之間連線比較。
// 外放、清唱、整首移調的不比（數字本身不準）；「只唱一段」「時間只能大概對」「音不到 30 個」照樣可以拿同一段來比。
const HIST_SEG_BAD = ['leak', 'solo', 'transposed'];
function histSegLines(p){
  const r = p && p.ref; if (!r || !Array.isArray(r.lines)) return null;
  if (Array.isArray(r.not_comparable) && r.not_comparable.some(k => HIST_SEG_BAD.includes(k))) return null;
  const m = new Map();
  for (const L of r.lines) if (L && Number.isInteger(L.line) && isNum(L.in_tune) && (+L.n || 0) > 0) m.set(L.line, [L.in_tune, +L.n]);
  return m.size ? m : null;
}
function segRangeTxt(S){
  if (!S.length) return '';
  const contig = S.every((v, i) => !i || v === S[i - 1] + 1);
  return contig ? (S.length === 1 ? '第 ' + (S[0] + 1) + ' 句' : '第 ' + (S[0] + 1) + '–' + (S[S.length - 1] + 1) + ' 句') : '同樣的 ' + S.length + ' 句';
}
// 回傳 {mode:'rt'|'full'|'seg'|'none', vals:[每個點的值或 null], seg:'第 1–6 句'}（純函式，測試可抽）
function histPlan(pts, isLeak, isRt){
  const n = pts.length;
  if (pts.filter(isRt).length >= 2) return {mode: 'rt', vals: pts.map(p => { if (!isRt(p)) return null; const ip = inTunePoint(p); return ip ? ip.v : null; }), seg: ''};
  const full = pts.map(p => isLeak(p) ? null : inTuneOf(p));
  if (full.filter(v => v != null).length >= 2) return {mode: 'full', vals: full, seg: ''};
  const maps = pts.map(p => isLeak(p) ? null : histSegLines(p)), M = maps.filter(Boolean).length;
  if (M < 2) return {mode: 'none', vals: new Array(n).fill(null), seg: ''};
  const cnt = new Map(); maps.forEach(m => { if (m) for (const k of m.keys()) cnt.set(k, (cnt.get(k) || 0) + 1); });
  const need = Math.max(2, Math.ceil(M * 0.5));
  const S = [...cnt.entries()].filter(([, c]) => c >= need).map(([k]) => k).sort((a, b) => a - b);
  if (!S.length) return {mode: 'none', vals: new Array(n).fill(null), seg: ''};
  const vals = maps.map(m => {
    if (!m) return null;
    let cov = 0, sn = 0, sv = 0;
    for (const k of S){ const x = m.get(k); if (!x) continue; cov++; sn += x[1]; sv += x[0] * x[1]; }
    return cov >= Math.ceil(S.length * 0.6) && sn >= 8 ? sv / sn : null;
  });
  if (vals.filter(v => v != null).length < 2) return {mode: 'none', vals: new Array(n).fill(null), seg: ''};
  return {mode: 'seg', vals, seg: segRangeTxt(S)};
}
// 曲線上方一句白話結論（純函式）
function histVerdictTxt(plan){
  const v = (plan.vals || []).filter(x => x != null), n = v.length, pc = x => Math.round(x * 100) + '%';
  const scope = plan.mode === 'seg' ? '（都比' + plan.seg + '）' : plan.mode === 'rt' ? '（每週重測）' : '';
  const what = plan.mode === 'seg' ? '音準' : '整首音準';
  if (n < 2) return n === 1 ? '目前只有 1 次可以比：先到下面每句地圖點一句練（有亮框「從這裡開始」就從那句起），練完再唱 1 次整首就能開始比較。' : '還看不出趨勢：再唱 2 次整首（或 2 次唱同一段）就能比較。';
  if (n < 4){
    const d = Math.round((v[n - 1] - v[0]) * 100);
    return '目前 ' + n + ' 次可以比' + scope + '：第一次 ' + pc(v[0]) + '、最近 ' + pc(v[n - 1]) + (Math.abs(d) <= 2 ? '（差不多）' : d > 0 ? '（高 ' + d + '%）' : '（低 ' + (-d) + '%）') + '。再唱 ' + (4 - n) + ' 次就能看出趨勢。';
  }
  const k = Math.min(5, Math.floor(n / 2)), avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  const rec = avg(v.slice(n - k)), prev = avg(v.slice(n - 2 * k, n - k)), d = Math.round((rec - prev) * 100);
  return '最近 ' + k + ' 次' + scope + what + '平均 ' + pc(rec) + '，' + (Math.abs(d) <= 2 ? '跟前 ' + k + ' 次差不多（持平）。' : d > 0 ? '比前 ' + k + ' 次高 ' + d + '%，有進步。' : '比前 ' + k + ' 次低 ' + (-d) + '%。');
}
const histLabel = h => { const m = /(\d{4})-(\d\d)-(\d\d) (\d\d):?(\d\d)/.exec((h.file || '')+' '+(h.recorded || '')); return m ? (+m[2])+'/'+(+m[3])+' '+m[4]+':'+m[5] : (h.file || ''); };
function _renderHistKpi(hp, j, pts, plan){
  if (!hp) return;
  let row = hp.querySelector('.histKpiRow');
  const totalTakes = Array.isArray(j && j.takes) ? j.takes.length : 0;
  if (!totalTakes){
    if (row){ row.textContent = ''; row.hidden = true; }
    return;
  }
  if (!row){
    row = el('div', 'histKpiRow');
    const vd = $('histVerdict');
    if (vd && vd.parentNode === hp) vd.after(row);
    else hp.prepend(row);
  }
  row.hidden = false;
  row.textContent = '';
  const compVals = plan && Array.isArray(plan.vals) ? plan.vals.filter(x => x != null) : [];
  let latestVal = compVals.length ? compVals[compVals.length - 1] : null;
  let latestSub = compVals.length ? (plan.mode === 'seg' ? plan.seg : plan.mode === 'rt' ? '重測' : '整首') : '';
  if (latestVal == null && Array.isArray(pts)){
    for (let i = pts.length - 1; i >= 0; i--){
      const ip = inTunePoint(pts[i]);
      if (ip && isNum(ip.v)){ latestVal = ip.v; latestSub = ip.part ? '片段' : '整首'; break; }
    }
  }
  const latestTxt = latestVal != null ? (Math.round(latestVal * 100) + '%') : '–';
  const latestCls = latestVal == null ? 'dim' : (latestVal >= 0.8 ? 'good' : (latestVal < 0.6 ? 'warn' : ''));
  let deltaTxt = '–', deltaCls = 'dim';
  if (compVals.length >= 2){
    const d = Math.round((compVals[compVals.length - 1] - compVals[compVals.length - 2]) * 100);
    deltaTxt = d > 0 ? ('+' + d + '%') : (d < 0 ? (d + '%') : '持平');
    deltaCls = d > 0 ? 'good' : (d < 0 ? 'bad' : 'dim');
  }
  const addCard = (lbl, val, cls, sub) => {
    const c = el('div', 'histKpi');
    c.appendChild(el('span', 'histKpiLbl', lbl));
    c.appendChild(el('strong', 'histKpiVal' + (cls ? ' ' + cls : ''), val));
    if (sub) c.appendChild(el('span', 'histKpiSub', sub));
    row.appendChild(c);
  };
  addCard('最新音準', latestTxt, latestCls, latestSub);
  addCard('較上次', deltaTxt, deltaCls, compVals.length >= 2 ? '可比基準' : '');
  addCard('可比／總練習', compVals.length + ' / ' + totalTakes, compVals.length >= 2 ? '' : 'dim', '次');
}
function _segHitsRect(x1, y1, x2, y2, rx0, ry0, rx1, ry1){
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const clip = (p, q) => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0){ if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  return clip(-dx, x1 - rx0) && clip(dx, rx1 - x1) && clip(-dy, y1 - ry0) && clip(dy, ry1 - y1);
}
function drawHistChart(j){
  const hp0 = $('histPanel');
  { const c0 = $('histChart'), n0 = (j.takes || []).filter(okEntry).length;
    c0.hidden = n0 < 2; if (hp0) hp0.classList.toggle('few', n0 < 2); }   // 先決定顯示與否再量寬度（隱藏時寬度是 0）
  const cv = $('histChart'), dpr = window.devicePixelRatio || 1, W = Math.round(cv.clientWidth*dpr), H = Math.round(cv.clientHeight*dpr);
  if (cv.clientWidth > 0) _lastHistChartW = cv.clientWidth;
  cv.width = W; cv.height = H; const g = cv.getContext('2d'), font = cssVar('--font'); g.clearRect(0, 0, W, H);
  ui.histHits = []; const tip = $('histTip'); if (tip) tip.hidden = true;
  const pts = (j.takes || []).filter(okEntry);
  const vd = $('histVerdict');
  // 少於 2 筆能比的：不畫曲線（不留一大片空框），只留一句白話；那一筆在下面列表可以「看這次」
  if (!pts.length){
    ui.histPlanFiles = new Set();
    _renderHistKpi(hp0, j, pts, null);
    const nAll = (j.takes || []).length;
    if (vd) vd.textContent = nAll ? ('這首練過 ' + nAll + ' 次，但還沒有能打分的整首（太短、量不到或外放）。下面可以按「看這次」回顧；再唱 2 次整首就能看出進步。') : '這首還沒有練習紀錄：唱完一次就會出現在這裡。';
    return;
  }
  // E2：只把「整首」的點連起來；只唱一段＝空心不連線；外放（quality.label＝外放）＝灰點不連線、標「外放」
  // 整首／片段：小幫手標了 partial 就照它；舊紀錄沒有就看長度（比這首最長那次短 4 成以上＝片段，最長那次要 2 分鐘以上才這樣判）
  const longest = Math.max(0, ...pts.map(p => +p.duration || 0));
  const isPart = p => !!(p.ref && Array.isArray(p.ref.not_comparable) && p.ref.not_comparable.includes('partial')) || !!(p.duration && longest >= 120 && p.duration < longest * 0.6);
  const isLeak = p => !!(p.quality && p.quality.label === '外放');
  // 每週重測的點：菱形；有 2 個以上時線只連重測的點（同一段 8 句、同樣的條件，才是真的能比）
  const isRt = p => !!p.retest, rtMode = pts.filter(isRt).length >= 2;
  const plan = histPlan(pts, isLeak, isRt), segMode = plan.mode === 'seg';
  ui.histPlanFiles = new Set(pts.filter((p, i) => plan.vals[i] != null).map(p => p.file));
  if (vd) vd.textContent = histVerdictTxt(plan);
  _renderHistKpi(hp0, j, pts, plan);
  // [名稱, 欄位, 最大值, 格式, 說明, 往哪邊好（1＝越高越好）, 好的範圍 [下, 上]]
  // 參考值用這首標準音裡原唱自己的數字（orig_stats；紀錄的歌＝現在載入的歌才有），沒有就不畫參考線
  const os = norm(ui.histSong || '') === norm(ktv.song || '') && ktv.melody && ktv.melody.orig_stats ? ktv.melody.orig_stats : null;
  const ov = k => os && isNum(os[k]) ? os[k] : null, pc = v => Math.round(v*100)+'%';
  const invP = v => v == null ? null : Math.max(0, Math.min(1, 1 - v));
  const stabP = v => v == null ? null : Math.max(0, Math.min(1, 1 - v / 40));
  const oSlide = invP(ov('slide_in_frac')), oFall = invP(ov('fall_frac')), oStab = stabP(ov('local_dev'));
  // 四項指標全部統一標準化為 0–100% 越高越好（跟左下角評分完全同一把尺）
  const rows = [
    ['整首音準（現在最要練的）', 'in_tune', v => v, pc, '在原唱標準音上的比例（原唱約 96–99%）', [0.85, 1], null],
    ['起音乾脆度', 'slide_in_frac', invP, pc, oSlide != null ? '100% 減開口滑音（原唱這首 ' + pc(oSlide) + '）' : '100% 減開口滑上去比例', oSlide != null ? [Math.max(0, oSlide - 0.1), 1] : [0.75, 1], oSlide],
    ['句尾收音穩度', 'fall_frac', invP, pc, oFall != null ? '100% 減句尾往下掉（原唱這首 ' + pc(oFall) + '）' : '100% 減句尾往下掉比例', oFall != null ? [Math.max(0, oFall - 0.15), 1] : [0.7, 1], oFall],
    ['音高穩定度', 'local_dev', stabP, pc, '0 音分=100%、40 音分=0%' + (oStab != null ? '（原唱這首 ' + pc(oStab) + '）' : ''), [0.5, 1], oStab]
  ];
  const small = W / dpr < 560;
  const padL = (small ? 104 : 178)*dpr, padR = (small ? 54 : 80)*dpr, plotR = W - padR - 10*dpr;
  const lblMaxW = Math.max(48*dpr, padL - 36*dpr);
  const weights = [1.5, 1, 1, 1], wsum = weights.reduce((a, b) => a + b, 0), avail = H - 26*dpr;
  const x = i => pts.length === 1 ? padL + (plotR - padL)/2 : padL + i / (pts.length - 1) * (plotR - padL);
  let y0 = 0;
  rows.forEach(([name, key, xform, fmt, hint, good, orig], r) => {
    const rowH = avail * weights[r] / wsum, top = y0 + 24*dpr, bot = y0 + rowH - 16*dpr, yTop = y0; y0 += rowH;
    const ip = key === 'in_tune' ? pts.map(inTunePoint) : null;
    const inPlan = i => plan.vals[i] != null;
    const part = i => (segMode && inPlan(i)) ? false : (key === 'in_tune' ? !!(ip[i] && ip[i].part) || isPart(pts[i]) : isPart(pts[i]));
    const vals = pts.map((p, i) => key === 'in_tune' ? (inPlan(i) && plan.mode !== 'rt' ? plan.vals[i] : (ip[i] ? ip[i].v : null)) : xform(p[key])), have = vals.filter(v => v != null);
    if (key === 'in_tune' && segMode) name = '音準（比' + plan.seg + '）';
    const hi = 1, y = v => bot - Math.max(0, Math.min(v, hi)) / hi * (bot - top);
    const short = name.replace(/（.*/, '');
    g.fillStyle = '#eef2f8'; g.font = '600 '+((r === 0 ? 15 : 14)*dpr)+'px '+font; g.textBaseline = 'top'; g.fillText(small ? short : name, 8*dpr, yTop + 4*dpr, lblMaxW);
    g.fillStyle = '#3ccf8a'; g.font = '700 '+(12*dpr)+'px '+font; g.fillText('↑ 越高越好', 8*dpr, yTop + 22*dpr, lblMaxW);
    if (!small){ g.fillStyle = '#93a1b8'; g.font = (11*dpr)+'px '+font; g.fillText(hint, 8*dpr, yTop + 38*dpr, lblMaxW); }
    // 好的範圍：淡綠色一塊；3 條極細淡灰水平參考線（0%、50%、100%）與 Y 軸刻度；原唱自己的數字：虛線
    const gy0 = good ? y(Math.min(good[1], hi)) : null;
    if (good){ const gy1 = y(good[0]);
      g.fillStyle = 'rgba(60,207,138,.10)'; g.fillRect(padL, gy0, plotR - padL, gy1 - gy0);
      g.fillStyle = 'rgba(60,207,138,.75)'; g.font = (10*dpr)+'px '+font; g.textBaseline = 'top'; g.fillText('好的範圍', padL + 4*dpr, gy0 + 2*dpr); }
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1*dpr;
    for (const tv of [0, 0.5, 1]){
      const ty = y(tv);
      g.beginPath(); g.moveTo(padL, ty); g.lineTo(plotR, ty); g.stroke();
    }
    g.save();
    g.fillStyle = 'rgba(180,192,212,0.58)'; g.font = (9.5*dpr)+'px '+font; g.textAlign = 'right'; g.textBaseline = 'middle';
    const yTicks = r === 0 ? [1, 0.5, 0] : [1, 0];
    for (const tv of yTicks) g.fillText(Math.round(tv * 100) + '%', padL - 4*dpr, y(tv));
    g.restore();
    if (orig != null){ g.setLineDash([4*dpr, 4*dpr]); g.strokeStyle = 'rgba(200,150,255,.7)'; g.lineWidth = 1*dpr; g.beginPath(); g.moveTo(padL, y(orig)); g.lineTo(plotR, y(orig)); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(200,150,255,.9)'; g.font = (10*dpr)+'px '+font; g.textBaseline = 'bottom'; g.fillText('原唱 ' + fmt(orig), plotR - 52*dpr, y(orig) - 1*dpr); }
    if (key === 'in_tune' && have.length < 2){   // 新版小幫手才開始記，點太少畫不出曲線
      g.fillStyle = '#93a1b8'; g.font = (13*dpr)+'px '+font; g.textBaseline = 'middle';
      g.fillText(have.length ? '還沒有足夠紀錄（目前只有 1 次：' + fmt(have[0]) + '）' : '還沒有足夠紀錄（有標準音的歌，唱完會開始記）', padL + 4*dpr, (top + bot) / 2, plotR - padL);
      return;
    }
    const lineOk = i => vals[i] != null && (rtMode ? isRt(pts[i]) : segMode ? inPlan(i) : (!part(i) && !isLeak(pts[i])));
    const lineSegs = [], dotPts = [], placedBoxes = [];
    if (gy0 != null) placedBoxes.push([padL, gy0 - 1*dpr, padL + 58*dpr, gy0 + 16*dpr]);
    if (orig != null) placedBoxes.push([plotR - 58*dpr, y(orig) - 14*dpr, plotR, y(orig) + 2*dpr]);
    g.strokeStyle = rtMode ? '#3ccf8a' : '#7d9cff'; g.lineWidth = 2*dpr; g.beginPath(); let started = false, prevLx = 0, prevLy = 0;
    vals.forEach((v, i) => {
      if (v != null) dotPts.push([x(i), y(v), i]);
      if (!lineOk(i)) return;
      const cx = x(i), cy = y(v);
      if (!started){ g.moveTo(cx, cy); started = true; }
      else { g.lineTo(cx, cy); lineSegs.push([prevLx, prevLy, cx, cy]); }
      prevLx = cx; prevLy = cy;
    }); g.stroke();   // 只連整首、乾淨的點
    const placeAvoidLabel = (txt, color, idx, cx, cy) => {
      g.font = (10*dpr)+'px '+font;
      const tw = Math.max(20*dpr, g.measureText(txt).width), th = 11.5*dpr, pad = 3*dpr;
      const minX = padL + 3*dpr, maxX = Math.max(minX, plotR - tw - 3*dpr);
      const minY = top - 2*dpr, maxY = Math.max(minY, bot - th + 2*dpr);
      const rawCands = [
        [cx - tw/2, cy - 8*dpr - th],
        [cx - tw/2, cy + 8*dpr],
        [cx - tw/2, cy - 19*dpr - th],
        [cx - tw/2, cy + 19*dpr],
        [cx + 8*dpr, cy - th/2],
        [cx - 8*dpr - tw, cy - th/2],
        [cx + 9*dpr, cy - 14*dpr - th],
        [cx + 9*dpr, cy + 12*dpr],
        [cx - 9*dpr - tw, cy - 14*dpr - th],
        [cx - 9*dpr - tw, cy + 12*dpr]
      ];
      let best = null, bestPen = 1e9;
      for (const [rx, ry] of rawCands){
        const lx = Math.max(minX, Math.min(maxX, rx));
        const ly = Math.max(minY, Math.min(maxY, ry));
        const bx0 = lx - pad, by0 = ly - pad, bx1 = lx + tw + pad, by1 = ly + th + pad;
        let pen = Math.abs(lx - rx) * 0.4 + Math.abs(ly - ry) * 0.4;
        for (const [sx1, sy1, sx2, sy2] of lineSegs){
          if (_segHitsRect(sx1, sy1, sx2, sy2, bx0, by0, bx1, by1)) pen += 120;
        }
        for (const [px0, py0, px1, py1] of placedBoxes){
          if (!(bx1 < px0 || bx0 > px1 || by1 < py0 || by0 > py1)) pen += 70;
        }
        for (const [dx0, dy0, di] of dotPts){
          const rPad = (di === idx ? 5.5 : 6.5) * dpr;
          if (dx0 + rPad >= bx0 && dx0 - rPad <= bx1 && dy0 + rPad >= by0 && dy0 - rPad <= by1) pen += (di === idx ? 80 : 45);
        }
        if (pen < bestPen){ bestPen = pen; best = [lx, ly]; if (pen === 0) break; }
      }
      if (!best || bestPen >= 120) return;   // 空間過度擁擠會撞折線時寧可不壓字（滑鼠／點擊仍看得到完整提示）
      const [lx, ly] = best;
      placedBoxes.push([lx - 2*dpr, ly - 1*dpr, lx + tw + 2*dpr, ly + th + 1*dpr]);
      g.save();
      g.font = (10*dpr)+'px '+font; g.textBaseline = 'top'; g.textAlign = 'left';
      g.strokeStyle = 'rgba(13,20,38,0.88)'; g.lineWidth = 3*dpr; g.lineJoin = 'round';
      g.strokeText(txt, lx, ly);
      g.fillStyle = color;
      g.fillText(txt, lx, ly);
      g.restore();
    };
    vals.forEach((v, i) => { if (v == null) return;
      const p = pts[i], shortTake = p.duration && p.duration < 45;
      let tag;
      if (isRt(p)){   // 每週重測：綠色菱形
        const r0 = 6*dpr; g.beginPath(); g.moveTo(x(i), y(v) - r0); g.lineTo(x(i) + r0, y(v)); g.lineTo(x(i), y(v) + r0); g.lineTo(x(i) - r0, y(v)); g.closePath(); g.fillStyle = '#3ccf8a'; g.fill(); tag = '每週重測';
      } else if (isLeak(p)){   // 外放：灰點、不連線（避開折線本體、「好的範圍」與其他標註）
        g.beginPath(); g.arc(x(i), y(v), 4.5*dpr, 0, Math.PI*2); g.fillStyle = '#6b7891'; g.fill(); tag = '外放';
        placeAvoidLabel('外放', '#93a1b8', i, x(i), y(v));
      } else if (part(i)){   // 只唱一段（而且不在可比的那一組）：橘色空心點
        g.beginPath(); g.arc(x(i), y(v), 5*dpr, 0, Math.PI*2); g.fillStyle = '#0d1426'; g.fill(); g.strokeStyle = '#f0b43c'; g.lineWidth = 1.8*dpr; g.stroke(); tag = '只唱一段';
        if (r === 0 && pts.length <= 12){   // 點多時不逐點寫字，且動態避開折線本體與其他標籤絕不壓字
          placeAvoidLabel('只唱一段', '#f0b43c', i, x(i), y(v));
        }
      } else {
        g.beginPath(); g.arc(x(i), y(v), 4.5*dpr, 0, Math.PI*2); if (shortTake){ g.fillStyle = '#0d1426'; g.fill(); g.strokeStyle = '#7d9cff'; g.lineWidth = 1.5*dpr; g.stroke(); } else { g.fillStyle = '#7d9cff'; g.fill(); }
        tag = segMode && inPlan(i) ? '比' + plan.seg : '整首';
      }
      ui.histHits.push({x: x(i)/dpr, y: y(v)/dpr, txt: histLabel(p) + '（' + tag + (p.duration ? '・' + mmss(p.duration) : '') + '）　' + short + '：' + fmt(v)});
    });
    const li = vals.map((v, i) => lineOk(i)).lastIndexOf(true), last = li >= 0 ? vals[li] : null;   // 右邊標的是最後一次「整首、乾淨」的
    if (last != null){ g.fillStyle = '#eef2f8'; g.font = '700 '+(13*dpr)+'px '+font; g.textBaseline = 'middle'; g.fillText(fmt(last), plotR + 12*dpr, y(last)); }
  });
  // 日期：同一天只標一次，且相鄰標籤至少間隔 44px 防疊字（右側防截斷）
  g.fillStyle = '#93a1b8'; g.font = (11*dpr)+'px '+font; g.textBaseline = 'bottom'; let lastDay = '', lastDx = -1e9;
  pts.forEach((p, i) => {
    const d = histLabel(p).split(' ')[0];
    if (d !== lastDay){
      const dx = Math.max(padL, Math.min(plotR - 36*dpr, x(i) - 10*dpr));
      if (dx - lastDx >= 44*dpr){ g.fillText(d, dx, H - 2*dpr); lastDx = dx; }
      lastDay = d;
    }
  });
}
// 曲線上的點：滑鼠移上去或點一下（手機）顯示那次的數字
function histTipAt(e){
  const cv = $('histChart'), tip = $('histTip'); if (!cv || !tip) return;
  const b = cv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
  let best = null, bd = e.pointerType === 'touch' || e.type === 'click' ? 26 : 16;
  for (const h of ui.histHits || []){ const dd = Math.hypot(h.x - mx, h.y - my); if (dd < bd){ bd = dd; best = h; } }
  if (!best){ tip.hidden = true; return; }
  tip.textContent = best.txt; tip.hidden = false;
  const pw = cv.parentElement.getBoundingClientRect();
  const tw = Math.min(pw.width - 16, tip.offsetWidth || 260);
  tip.style.maxWidth = Math.max(180, pw.width - 16) + 'px';
  tip.style.left = Math.max(6, Math.min(pw.width - tw - 8, best.x + (b.left - pw.left) - tw / 2)) + 'px';
  tip.style.top = Math.max(2, best.y + (b.top - pw.top) - 36) + 'px';
}
function renderHistList(j){
  const box = $('histList'); box.textContent = '';
  if (ktv.uploading > 0){
    const pendingName = ktv.uploadingSong ? ('〈' + ktv.uploadingSong + '〉') : '剛剛那首';
    box.appendChild(el('div', 'small', '⏳ 剛錄完的' + pendingName + '正在背景分析中（約 5–10 秒），完成後會自動出現在最上方…'));
  }
  const takes = (j.takes || []).slice().reverse();
  if (!takes.length){ if (!$('histVerdict')) box.appendChild(el('p', 'small', '這首還沒有練習紀錄。')); return; }   // 第四批：上面 histVerdict 已經說過，不再說第二次
  box.appendChild(el('div', 'small', '共 ' + takes.length + ' 次練習，新的在上面（四項皆為 0–100%，越高越好）。'));
  const list = el('div', 'histTakeList');
  const pc = v => v == null ? '–' : Math.round(v * 100) + '%';
  const invP = v => v == null ? null : Math.max(0, Math.min(1, 1 - v));
  const stabP = v => v == null ? null : Math.max(0, Math.min(1, 1 - v / 40));
  const valCls = v => v == null ? 'dim' : (v >= 0.8 ? 'good' : (v < 0.55 ? 'warn' : ''));
  for (const h of takes){
    const row = el('div', 'histTakeRow');
    if (ktv.viewing && ktv.viewing.file === h.file) row.classList.add('cur');
    const top = el('div', 'htTop');
    const meta = el('div', 'htMeta');
    meta.appendChild(el('span', 'htTime', histLabel(h)));
    if (h.duration) meta.appendChild(el('span', 'htDur', Math.round(h.duration) + ' 秒'));
    // 新手 12-04：每筆只留一個最重要的標籤，其他原因收進「詳細」（以前一筆掛 5 個：起點／完整紀錄／可能外放／不進曲線／局部）
    const tags = [];
    const addTag = (txt, cls, title) => { tags.push({txt, cls, title: title || ''}); };
    const q = h.quality && typeof h.quality === 'object' ? h.quality : null;
    if (notScored(h)){
      addTag(notScoredTxt(h), 'ns', (q && q.detail) || (h.note || '這一筆收到的大多不是你的聲音，數字不畫進進步曲線。'));
      row.classList.add('ns');
    }
    if (h.type !== 'song') addTag(h.type === 'test' ? '測驗' : '無法分析');
    if (h.retest) addTag('每週重測', 'st');
    if (!notScored(h) && q && q.label && q.label !== '乾淨') addTag(String(q.label), '', q.detail ? String(q.detail) : '');
    if (!notScored(h) && maybeLeak(h)) addTag('可能外放', '', '唱的時候聽起來音樂可能從喇叭出來（猜測分數 ' + Math.round(h.speaker_guess * 100) + '%），數字可能偏高；戴耳機數字才準。');
    if (j.start && j.start.file === h.file) addTag('起點', 'st', '第一次留下可以比的紀錄，之後都跟它比');
    const inCurve = !!(ui.histPlanFiles && ui.histPlanFiles.has(h.file));
    if (!notScored(h) && !inCurve && h.ref && h.ref.comparable === false){
      const why = Array.isArray(h.ref.not_comparable) ? h.ref.not_comparable : [];
      addTag(why.length && why.every(k => k === 'partial') ? '只唱一段' : '沒連線', '', '這次沒有跟其他次連線比較：' + (ncTxt(why) || '這次的數字不能跟其他次比') + '。');
    }
    if (tags.length){
      const t0 = tags[0], sp = el('span', 'htTag' + (t0.cls ? ' ' + t0.cls : ''), t0.txt);
      if (t0.title) sp.title = t0.title;
      meta.appendChild(sp);
      const rest = tags.slice(t0.title ? 0 : 1).filter(x => x.title || x !== t0);
      if (rest.length){
        const more = btn('詳細', () => { det.hidden = !det.hidden; more.textContent = det.hidden ? '詳細' : '收起'; }, 'htTagMore');
        const det = el('div', 'small htTagDet'); det.hidden = true;
        rest.forEach(x => det.appendChild(el('div', null, x.txt + (x.title ? '：' + x.title : ''))));
        meta.appendChild(more); row._tagDet = det;
      }
    }
    const acts = el('div', 'htActs');
    if (h.has_audio) acts.appendChild(btn('看這次', () => openPast(h)));
    if (h.has_audio && h.file){
      const inMv = !!(ui.histMvFiles && ui.histMvFiles.has(h.file));
      const mb = btn(inMv ? '✓ AI素材' : '＋ AI素材', () => toggleHistMyVoice(h, mb), inMv ? 'primary' : '');
      mb.title = inMv ? '已在 AI 訓練素材中（點擊可移出，不會刪原錄音）' : '將這段練習錄音加入 AI 聲音訓練素材';
      acts.appendChild(mb);
    }
    acts.appendChild(btn('刪除', () => delTake(h), 'link del'));
    top.append(meta, acts);
    row.appendChild(top);
    if (row._tagDet) row.appendChild(row._tagDet);

    const ip = inTunePoint(h);
    const vIn = ip ? ip.v : null;
    const vSlide = invP(h.slide_in_frac);
    const vFall = invP(h.fall_frac);
    const vStab = stabP(h.local_dev);
    const mets = el('div', 'htMetrics');
    const items = [
      ['整首音準', ip ? pc(vIn) + (ip.part ? ' 局部' : '') : '–', valCls(vIn)],
      ['起音乾脆度', pc(vSlide), valCls(vSlide)],
      ['句尾收音', pc(vFall), valCls(vFall)],
      ['音高穩定度', pc(vStab), valCls(vStab)]
    ];
    for (const [k, vTxt, cls] of items){
      const cell = el('div', 'htMet');
      cell.append(el('span', 'htMetK', k), el('span', 'htMetV' + (cls ? ' ' + cls : ''), vTxt));
      mets.appendChild(cell);
    }
    row.appendChild(mets);
    list.appendChild(row);
  }
  box.appendChild(list);
  // 刪掉的練習：收在最下面，按「復原」就回來
  const dl = (j.deleted || []).slice().reverse();
  if (dl.length){
    const det = el('details');
    det.appendChild(el('summary', 'small', '已刪除的練習（' + dl.length + ' 次，可以復原）'));
    const dlist = el('div', 'histDelList');
    for (const h of dl){
      const dr = el('div', 'histDelRow');
      const info = histLabel(h) + (h.duration ? ' · ' + Math.round(h.duration) + ' 秒' : '') + ' · ' + (h.type === 'song' ? '起音乾脆度 ' + (h.slide_in_frac == null ? '–' : Math.round((1 - h.slide_in_frac) * 100) + '%') : '沒錄到聲音或太短');
      dr.append(el('span', null, info), btn('復原', () => restoreTake(h)));
      dlist.appendChild(dr);
    }
    det.appendChild(dlist);
    box.appendChild(det);
  }
}
async function toggleHistMyVoice(h, b){
  if (!h || !h.file || b.disabled) return;
  const set = ui.histMvFiles || (ui.histMvFiles = new Set());
  const inMv = set.has(h.file);
  b.disabled = true;
  const prevTxt = b.textContent;
  b.textContent = inMv ? '移出中…' : '檢查中…';
  try {
    if (inMv){
      const r = await fetch('/api/myvoice/train_remove?file=' + encodeURIComponent(h.file), {method: 'POST'});
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error){ toast('移出 AI 素材失敗：' + (j.error || r.status), 5000); b.textContent = prevTxt; return; }
      set.delete(h.file);
      b.textContent = '＋ AI素材';
      b.className = '';
      b.title = '將這段練習錄音加入 AI 聲音訓練素材';
      toast('已從 AI 素材移出（原錄音保留）', 2400, 'now');
    } else {
      let r = await fetch('/api/myvoice/train_add?file=' + encodeURIComponent(h.file) + '&by=practice', {method: 'POST'});
      let j = await r.json().catch(() => ({}));
      if (!r.ok && (r.status === 422 || j.need_force || /不建議|外放|雜音|太短/.test(String(j.error || '')))){
        const okForce = confirm((j.error || '系統檢查覺得這段素材雜音或原唱較多') + '\n\n確定還是要加入 AI 素材嗎？');
        if (!okForce){ b.textContent = prevTxt; return; }
        b.textContent = '加入中…';
        r = await fetch('/api/myvoice/train_add?file=' + encodeURIComponent(h.file) + '&by=practice&force=1', {method: 'POST'});
        j = await r.json().catch(() => ({}));
      }
      if (!r.ok || j.error){ toast('加入 AI 素材失敗：' + (j.error || r.status), 5000); b.textContent = prevTxt; return; }
      set.add(h.file);
      b.textContent = '✓ AI素材';
      b.className = 'primary';
      b.title = '已在 AI 訓練素材中（點擊可移出，不會刪原錄音）';
      toast(typeof myVoiceAddedTxt === 'function' ? myVoiceAddedTxt(j) : '已加入 AI 素材 ✓', 3200, 'now');
    }
  } catch(e){
    toast('操作失敗：' + (e && e.message || e), 5000);
    b.textContent = prevTxt;
  } finally {
    b.disabled = false;
  }
}
async function delTake(h){
  const isStart = ui.hist && ui.hist.start && ui.hist.start.file === h.file;
  const msg = '要刪掉 ' + histLabel(h) + (h.duration ? '（' + Math.round(h.duration) + ' 秒）' : '') + ' 這次練習嗎？\n\n會從列表和進步曲線拿掉；錄音和分析搬到「已刪除」資料夾，之後在列表最下面可以復原。'
            + (isStart ? '\n\n⚠ 這次是「起點」，刪掉後起點會改成下一次練習。' : '');
  if (!confirm(msg)) return;
  let r; try { r = await (await fetch('/api/deletetake?file=' + encodeURIComponent(h.file), {method: 'POST'})).json(); } catch(e){ r = {error: String(e)}; }
  if (r.error){ toast('刪除失敗：' + r.error, 7000); return; }
  if (ktv.viewing && ktv.viewing.file === h.file) ktv.viewing = null;
  if (demoSt.take && demoSt.take === h.file) demoReset();
  toast('已刪除 ' + histLabel(h) + '。列表最下面可以復原。', 6000);
  if (ktv.song) loadHistory();   // 左邊的「起點 → 上次 → 這次」也跟著更新
  renderHist(ui.histSong, {force: true});
}
async function restoreTake(h){
  let r; try { r = await (await fetch('/api/restoretake?file=' + encodeURIComponent(h.file), {method: 'POST'})).json(); } catch(e){ r = {error: String(e)}; }
  if (r.error){ toast('復原失敗：' + r.error, 7000); return; }
  toast('已復原 ' + histLabel(h) + '。', 5000);
  if (ktv.song) loadHistory();
  renderHist(ui.histSong, {force: true});
}
let _openPastSeq = 0;
async function openPast(h){
  const myPast = ++_openPastSeq;
  ui.openingPast = myPast;
  ui.backTo = 'hist';
  toast('載入這次練習紀錄中…', 4000);
  try {
  let info = null;
  if (h.has_take){ try { const r = await fetch('/api/takeinfo?file='+encodeURIComponent(h.file)); if (r.ok) info = await r.json(); } catch(e){} }
  if (myPast !== _openPastSeq) return;
  if (info && info.vid && info.vid !== ktv.videoId){   // 那次唱的是另一首或另一個版本：先留在原頁載好再切回顧，避免先閃進練唱主頁
    const sameBadSong = ktv.badYtIds && ktv.badYtIds.has(info.vid) && norm(ktv.song || '') === norm(info.song || '') && ktv.lines && ktv.lines.length;
    if (!sameBadSong){
      ktv.searchSong = info.song; ktv.searchArtist = info.artist || ''; ktv.searchLrc = null; ktv.searchWl = null;
      $('kSong').value = info.song || ''; $('kArtist').value = info.artist || ''; ktv.results = [];   // RE2 M1：「換版本」要列這首的
      await pickVersion({id: info.vid, title: info.vtitle || '', duration: info.vdur || null}, info.mode || 'orig', {noRecent: true, keepView: true});
      if (myPast !== _openPastSeq) return;
    }
  }
  if (typeof leaveListenForSing === 'function') leaveListenForSing();
  ui.listenMode = false; $('app').classList.remove('listenMode'); if ($('listenStage')) $('listenStage').hidden = true;
  closeOther(true);
  ktv.takeSeq++; const id = ktv.takeSeq;
  const C = {g:'good', w:'warn', b:'bad', n:'neutral', t:'tail', s:'slide'};
  if (info && info.stats && info.stats.length === ktv.lines.length){
    if (info.offset != null) ktv.offset = info.offset;
    ktv.stats = info.stats; ktv.wstats = info.wstats || []; ktv.lfr = []; ktv.lfrAt = [];   // 舊紀錄：對時間用存好的 stats[k].al，不拿這次的逐格紀錄去算
    ktv.takePts = (info.pts || []).map(a => ({lt: a[0], m: a[1], cls: C[a[2]] || 'neutral'}));
    ktv.live = info.live; ktv.lastOut = info.lastOut || {result: h, previous: h.previous, start: ui.hist && ui.hist.start, coach: h.coach};
  } else {
    if (info) toast('這次練習的歌詞版本跟現在載入的不一樣，只能看數字和錄音。', 8000);
    ktv.takePts = []; ktv.live = {rows: [], cards: [], solo: false, past: true};
    ktv.lastOut = {result: h, previous: h.previous, start: ui.hist && ui.hist.start, coach: h.coach};
  }
  // 跟原唱比的六項：完整紀錄裡存的是唱完當下的回覆；沒有（或後來才補算）就用紀錄那一筆的 ref
  const lo = ktv.lastOut;
  if (lo && !lo.error && h.ref && !(lo.result && lo.result.ref)) ktv.lastOut = Object.assign({}, lo, {result: Object.assign({}, lo.result || h, {ref: h.ref, in_tune: inTuneOf(h)})});
  else if (lo && !lo.error && !h.ref && h.ref_fail && !(lo.result && (lo.result.ref || lo.result.ref_fail))) ktv.lastOut = Object.assign({}, lo, {result: Object.assign({}, lo.result || h, {ref_fail: h.ref_fail})});   // 紀錄裡存了比不了的原因：直接說
  const vsong = (info && info.song) || h.song || ui.histSong || ktv.song;
  ktv.viewing = {label: histLabel(h), file: h.file, full: !!(info && !ktv.live.past), quality: h.quality || null, note: h.note || '', song: vsong, artist: (info && info.artist) || ''};
  demoReset();
  ktv.take = null; setState('review'); renderReview(ktv.live);
  if (ktv.server && h.file && !ktv.live.past){
    const dl = workList().lines.slice(0, 3);
    if (dl.length) demoCheckStatus(h.file, dl, demoSemi());
  }
  try { const blob = await (await fetch('/api/audio?file='+encodeURIComponent(h.file))).blob(); keepTake(blob, id, info && !ktv.live.past ? info.sync : []); }
  catch(e){ toast('讀不到這次的錄音檔。', 6000); }
  } finally {
    if (ui.openingPast === myPast) ui.openingPast = 0;
  }
}
function closeOther(skipSetState){
  if (!ui.other) return;
  if (typeof stopMvPreview === 'function') stopMvPreview();
  ui.other = false; $('app').classList.remove('other'); st.mode = 'ktv'; st.test = null; st.target = null; $('testStart').disabled = false;
  $('other').hidden = true; $('histView').hidden = true; $('plView').hidden = true; clearTimeout(pl.timer); if ($('mvListView')) $('mvListView').hidden = true; if (typeof stopMvTrainPoll === 'function') stopMvTrainPoll();
  syncNavAriaPressed();
  if (ktv.song){ const k = SONG_KEYS[norm(ktv.song)]; if (ktv.melody && Number.isInteger(ktv.melody.key) && k == null) setKey(ktv.melody.key, false); else if (k != null) setKey(k, false); else setKey(null, true); }
  if (!skipSetState) setState(ktv.song ? (ui.state === 'review' && ktv.live ? 'review' : 'ready') : 'empty');
  if (typeof saveTabCur === 'function') saveTabCur();
}

// =====================================================================
// 🎵 我的歌單（E6）：貼連結匯入 YouTube／YouTube Music 歌單、整批預備標準音、點一首直接練
// API 見 tools/design/歌單P進度.md
// =====================================================================
const PL_SKIP = {japanese: '日文，先跳過', not_chinese: '不是中文歌', variant: '伴奏／翻唱／現場版', duplicate: '重複', name_clash: '同名不同歌手', pinyin: '拼音標題', unavailable: '影片不能看'};
// 一首的狀態標籤：{txt, cls（ok／run／wait／bad／skip）, why（點開看的原因）, ready（可以直接練、有標準音）}
function plStatus(it){
  const s = (it && it.status) || 'pending', k = it && it.skip_kind;
  if (s === 'done') return {txt: '✓ 標準音好了', cls: 'ok', why: '', ready: true};
  if (s === 'skipped' && k === 'has_melody') return {txt: '✓ 已經有標準音', cls: 'ok', why: '', ready: true};
  if (s === 'running') return {txt: '準備中…', cls: 'run', why: '', ready: false};
  const rawErr = (it && it.error) || '';
  const cleanErr = (k === 'name_clash' || /改程式/.test(rawErr)) ? '同名不同歌手，暫不自動建標準音' : rawErr;
  if (s === 'failed') return {txt: '沒做成 ▾', cls: 'bad', why: cleanErr || '沒有留下原因', ready: false};
  if (s === 'skipped') return {txt: '跳過：' + (PL_SKIP[k] || '其他'), cls: 'skip', why: cleanErr, ready: false};
  return {txt: '排隊中', cls: 'wait', why: '', ready: false};
}
// 篩選：all＝全部、zh＝中文、ja＝日文、en＝英文、ko＝韓文、ok＝已經好了、fail＝沒做成
const JA_ARTISTS = /king\s*gnu|yoasobi|kenshi\s*yonezu|米津玄師|official\s*髭男dism|higedan|aimyon|あいみょん|radwimps|\blisa\b|aimer|\beve\b|vaundy|\bado\b|mrs\.?\s*green\s*apple|back\s*number|spitz|スピッツ|宇多田|utada|one\s*ok\s*rock|藤井風|fujii\s*kaze|yorushika|ヨルシカ|zutomayo|ずっと真夜中|man\s*with\s*a\s*mission|sekai\s*no\s*owari|優里|yuuri|milet|tuyu|creepy\s*nuts|ayase|中島みゆき|椎名林檎|sheena\s*ringo|安室奈美恵|星野源|hoshino\s*gen/i;
function plItemLang(it){
  if (!it) return 'other';
  const blob = [it.title, it.song, it.artist, it.channel].map(x => String(x || '')).join(' ');
  if (/[぀-ヿ]/.test(blob) || JA_ARTISTS.test(blob) || /hakujitsu/i.test(blob)) return 'ja';   // 有假名或已知日文歌手：一定是日文（〈白日〉King Gnu 只有漢字也算）
  const lg = String(it.lang || '').toLowerCase();
  if (lg === 'zh' || lg === 'ja' || lg === 'en' || lg === 'ko') return lg;
  if (it.skip_kind === 'japanese') return 'ja';
  if (it.chinese) return 'zh';
  return 'other';
}
function plFilter(items, f){
  return (items || []).filter(it => {
    if (f === 'all') return true;
    if (f === 'ok') return plStatus(it).ready;
    if (f === 'fail') return (it && it.status) === 'failed';
    if (f === 'zh' || f === 'ja' || f === 'en' || f === 'ko') return plItemLang(it) === f;
    return plItemLang(it) === 'zh';
  });
}
// 排序：可以練的在前 → 準備中 → 排隊中 → 沒做成 → 跳過；同一組照歌單原本順序
function plRank(it){ const c = plStatus(it).cls; return {ok: 0, run: 1, wait: 2, bad: 3, skip: 4}[c]; }
function plSort(items){ return (items || []).map((it, i) => [it, i]).sort((a, b) => plRank(a[0]) - plRank(b[0]) || a[1] - b[1]).map(x => x[0]); }
const _plArtistAlbumMap = new Map();
const _plArtistAlbumBusy = new Set();
function plAlbumOf(it, artistHint){
  if (!it) return '';
  const direct = String(it.album || '').trim();
  if (direct) return direct;
  const art = String(artistHint || it.artist || '').trim();
  const map = art ? _plArtistAlbumMap.get(art.toLowerCase()) : null;
  if (map){
    const byVid = it.vid ? map.get('v:' + String(it.vid)) : '';
    if (byVid) return byVid;
    const ns = norm(it.song || it.title || '');
    if (ns && map.has('s:' + ns)) return map.get('s:' + ns);
  }
  return '';
}
function plSortByAlbum(items, artistHint){
  return (items || []).map((it, i) => [it, i, plAlbumOf(it, artistHint)]).sort((a, b) => {
    const alA = a[2], alB = b[2];
    if (alA && !alB) return -1;
    if (!alA && alB) return 1;
    if (alA !== alB) return alA.localeCompare(alB, 'zh-Hant');
    return plRank(a[0]) - plRank(b[0]) || a[1] - b[1];
  }).map(x => x[0]);
}
async function plEnsureArtistAlbumMap(artistName){
  const nm = String(artistName || '').trim();
  if (!nm || !ktv.server) return;
  const key = nm.toLowerCase();
  if (_plArtistAlbumMap.has(key) || _plArtistAlbumBusy.has(key)) return;
  _plArtistAlbumBusy.add(key);
  try {
    const r = await fetch('/api/artist_page?name=' + encodeURIComponent(nm));
    if (!r.ok) return;
    const j = await r.json().catch(() => null);
    if (!j) return;
    const m = new Map();
    const reg = (tr, fallbackAl) => {
      if (!tr) return;
      const al = String(tr.album || fallbackAl || '').trim();
      if (!al) return;
      if (tr.id) m.set('v:' + String(tr.id), al);
      const ns = norm(tr.song || '');
      if (ns && !m.has('s:' + ns)) m.set('s:' + ns, al);
    };
    (j.songs || []).forEach(tr => reg(tr, ''));
    (j.latest_songs || []).forEach(tr => reg(tr, ''));
    _plArtistAlbumMap.set(key, m);
    if (pl.sortMode === 'album' && m.size) renderPl();
    // 補查此歌手各張專輯曲目（後端有 7 天磁碟快取），讓非 Top 20 的歌也能精準歸到所屬專輯
    const als = Array.isArray(j.albums) ? j.albums.filter(a => a && a.browse_id && !String(a.browse_id).startsWith('__') && a.title).slice(0, 12) : [];
    if (als.length){
      const batches = await Promise.all(als.map(al => {
        const hit = artPage && artPage.albumCache && artPage.albumCache.get(al.browse_id);
        if (hit && Array.isArray(hit.tracks)) return Promise.resolve({ al, tracks: hit.tracks });
        return fetch('/api/album_tracks?id=' + encodeURIComponent(al.browse_id) + '&artist=' + encodeURIComponent(nm))
          .then(res => res.ok ? res.json().catch(() => null) : null)
          .then(aj => {
            const trs = (aj && Array.isArray(aj.tracks)) ? aj.tracks : [];
            if (trs.length && artPage && artPage.albumCache) artPage.albumCache.set(al.browse_id, { ts: Date.now(), tracks: trs });
            return { al, tracks: trs };
          })
          .catch(() => ({ al, tracks: [] }));
      }));
      let added = 0;
      batches.forEach(({ al, tracks }) => {
        tracks.forEach(tr => {
          const before = m.size;
          reg(tr, al.title);
          if (m.size > before) added++;
        });
      });
      if (added > 0 && pl.sortMode === 'album') renderPl();
    }
  } catch(e){} finally {
    _plArtistAlbumBusy.delete(key);
  }
}
// 歌單分類相容輔助（同時支援後端 lists 與 playlists、list_id 與 id）
function plListId(p){ return p ? String(p.list_id || p.id || '').trim() : ''; }
function plAllLists(d){
  if (!d || typeof d !== 'object') return [];
  if (Array.isArray(d.lists) && d.lists.length) return d.lists;
  if (Array.isArray(d.playlists)) return d.playlists;
  if (Array.isArray(d.lists)) return d.lists;
  return [];
}
function plIsFavList(p){
  if (!p) return false;
  const k = String(p.kind || '').toLowerCase(), lid = plListId(p).toLowerCase(), t = String(p.title || '');
  return k === 'favorites' || k === 'fav' || lid === 'favorites' || lid === 'fav' || lid === '__favorites__' || lid === 'my_favorites' || /所有最愛|我的收藏|我的最愛/.test(t);
}
function plIsCustomList(p){ return !!(p && String(p.kind || '').toLowerCase() === 'custom'); }
function plSortedLists(d){
  const raw = plAllLists(d);
  const favs = [], customs = [], others = [];
  raw.forEach(p => {
    if (!p || !plListId(p)) return;
    if (plIsFavList(p)) favs.push(p);
    else if (plIsCustomList(p)) customs.push(p);
    else others.push(p);
  });
  return [...favs, ...customs, ...others];
}
function plCustomLists(d){ return plSortedLists(d).filter(plIsCustomList); }
// 可以把歌加進去的所有分類（自訂＋匯入的 YouTube／Spotify 歌單；不含我的收藏）
function plAssignableLists(d){ return plSortedLists(d).filter(p => !plIsFavList(p)); }
function plFindList(d, listId){
  const lid = String(listId || '').trim();
  if (!lid) return null;
  return plAllLists(d).find(p => plListId(p) === lid) || null;
}
function plCanReorder(d, listId){
  return !!plFindList(d, listId);
}
function plListItemVid(x){
  if (!x) return '';
  if (typeof x === 'string') return x.trim();
  return String(x.vid || x.id || '').trim();
}
// 12-18 評審：搜尋時「＋」會在還沒讀到歌單前先用本機暫存的殘缺資料（只有 1 首）；這時頁面上的首數不能顯示那個 1。
// 規則：還沒從小幫手讀到完整歌單（pl.loaded 為假）→ 顯示上次記住的數字，沒有就顯示「…」；讀到之後才算真數字並記住。
let _plCntMem = null, _plCntT = 0;
function plCntCache(){ if (!_plCntMem) _plCntMem = sget('pl-cnt', {}) || {}; return _plCntMem; }
function plCntShown(key, n){
  const c = plCntCache();
  if (typeof pl !== 'undefined' && pl && pl.loaded){
    if (c[key] !== n){ c[key] = n; clearTimeout(_plCntT); _plCntT = setTimeout(() => sset('pl-cnt', c), 800); }
    return n;
  }
  if (typeof ktv !== 'undefined' && ktv && !ktv.server) return n;   // 沒小幫手＝本來就讀不到，照實顯示
  return c[key] != null ? c[key] : '…';
}
function plListItemCount(p, d){
  if (!p) return 0;
  const data = d || (typeof pl !== 'undefined' && pl ? pl.data : null);
  const lid = plListId(p);
  let n;
  if (data && lid && typeof plRowsFor === 'function' && typeof plDedupRows === 'function'){
    n = plDedupRows(plRowsFor(data, lid), data).length;
  } else n = Array.isArray(p.items) ? p.items.length : 0;
  return d ? n : plCntShown('l:' + lid, n);
}
// 效能（12-18）：歌單頁／首頁每一列都會問「這首在哪些分類」，以前每問一次就把整份歌單掃一遍（285 列 × 全部歌＝7 ms）。
// 改成建一次索引（影片 id → 在第幾個分類、同一首的另一支影片 id），資料一變就重建。
// 歌單資料的改法只有：換新物件（小幫手回傳）、陣列 push、整個陣列換掉（filter／排序）；
// 所以「每個陣列是不是同一個、長度一不一樣」就能完整判斷有沒有變（tools/checks/perf_js.py 有測）。
let _plMemIdx = null;
function _plMemSig(d){
  const lists = plAllLists(d), items = Array.isArray(d.items) ? d.items : null;
  const sig = [d, items, items ? items.length : -1, lists, lists.length];
  for (let i = 0; i < lists.length; i++){
    const p = lists[i], its = p && Array.isArray(p.items) ? p.items : null;
    sig.push(p, plListId(p), its, its ? its.length : -1);
  }
  return sig;
}
function _plMemIndex(d){
  const sig = _plMemSig(d), c = _plMemIdx;
  if (c && c.sig.length === sig.length){
    let same = true;
    for (let i = 0; i < sig.length; i++) if (c.sig[i] !== sig[i]){ same = false; break; }
    if (same) return c;
  }
  // 同一首歌的不同影片版本（12-18 評審：合併成一列的歌，移出分類只動到其中一個版本）：
  // 總清單那筆的影片 ↔ 標準音用的影片、重複匯入的 ↔ 原本那筆（dup_of），連起來的全部算同一首（一路連下去）
  const par = new Map(), byVid = new Map(), lists = plAllLists(d), lids = [];
  const find = x => { let r = x; while (par.get(r) !== r) r = par.get(r); while (x !== r){ const n = par.get(x); par.set(x, r); x = n; } return r; };
  const uni = (a, b) => {
    if (!a || !b || a === b) return;
    if (!par.has(a)) par.set(a, a); if (!par.has(b)) par.set(b, b);
    const ra = find(a), rb = find(b); if (ra !== rb) par.set(ra, rb);
  };
  (Array.isArray(d.items) ? d.items : []).forEach(it => {
    if (!it) return;
    const iv = String(it.vid || '').trim();
    const mv = plMelVid(it.melody_file);
    uni(iv, mv && mv[1] ? String(mv[1]).trim() : '');
    uni(iv, String(it.dup_of || '').trim());
  });
  const comp = new Map(), grp = new Map();
  par.forEach((_, v) => { const r = find(v); let a = comp.get(r); if (!a) comp.set(r, a = []); a.push(v); });
  comp.forEach(a => { if (a.length > 1) a.forEach(v => grp.set(v, a)); });
  lists.forEach((p, li) => {
    const lid = plListId(p);
    lids.push(lid);
    if (!lid || !Array.isArray(p.items)) return;
    p.items.forEach(x => {
      const xv = plListItemVid(x);
      let s = byVid.get(xv); if (!s) byVid.set(xv, s = []);
      if (s[s.length - 1] !== li) s.push(li);
    });
  });
  return (_plMemIdx = {sig, grp, byVid, lids});
}
// 這首歌所有的影片版本（第一個是傳進來的那支）；加入／移出分類、收藏都要對全部版本一起做
function plSongVids(d, vid){
  const v = String(vid || '').trim();
  if (!v) return [];
  if (!d || typeof d !== 'object') return [v];
  const g = _plMemIndex(d).grp.get(v);
  return g ? [v].concat(g.filter(x => x !== v)) : [v];
}
function plMemberLists(d, vid){
  const v = String(vid || '').trim(), out = new Set();
  if (!v) return out;
  if (!d || typeof d !== 'object') return out;
  const ix = _plMemIndex(d);
  const vids = ix.grp.get(v) || [v], hit = [];
  vids.forEach(x => { const s = ix.byVid.get(x); if (s) hit.push(...s); });
  if (!hit.length) return out;
  hit.sort((a, b) => a - b);
  hit.forEach(li => out.add(ix.lids[li]));   // 跟原本一樣照分類順序加進 Set
  return out;
}
// 原本的寫法（不用索引）：只給 tools/checks/perf_js.py 比對結果一模一樣用
function _plMemberListsScan(d, vid){
  const v = String(vid || '').trim(), out = new Set();
  if (!v) return out;
  const all = (d && Array.isArray(d.items)) ? d.items : [];
  const altVids = new Set([v]);
  const links = [];
  all.forEach(it => {
    if (!it) return;
    const iv = String(it.vid || '').trim();
    const mv = plMelVid(it.melody_file);
    links.push([iv, mv && mv[1] ? String(mv[1]).trim() : ''], [iv, String(it.dup_of || '').trim()]);
  });
  for (let grew = true; grew;){   // 一路連下去，直到沒有新的版本
    grew = false;
    links.forEach(([a, b]) => {
      if (!a || !b || a === b) return;
      if (altVids.has(a) && !altVids.has(b)){ altVids.add(b); grew = true; }
      else if (altVids.has(b) && !altVids.has(a)){ altVids.add(a); grew = true; }
    });
  }
  plAllLists(d).forEach(p => {
    const lid = plListId(p);
    if (!lid || !Array.isArray(p.items)) return;
    if (p.items.some(x => altVids.has(plListItemVid(x)))) out.add(lid);
  });
  return out;
}
// 歌手別名合併：周杰倫／Jay Chou、林俊傑／JJ Lin… 篩選時視為同一人，顯示中文名
const ARTIST_ALIAS = (() => {
  const t = {
    '周杰倫': ['jay chou', '周杰伦', 'jay'], '林俊傑': ['jj lin', '林俊杰', 'jj lin 林俊傑', 'jjlin'], '五月天': ['mayday'],
    '蔡依林': ['jolin tsai', 'jolin'], '鄧紫棋': ['g.e.m.', 'gem', 'g.e.m', '邓紫棋'], '陳奕迅': ['eason chan', '陈奕迅'],
    '田馥甄': ['hebe tien', 'hebe'], '張惠妹': ['a-mei', 'amei', 'a mei', '张惠妹'], '王力宏': ['leehom wang', 'wang leehom'],
    '蕭敬騰': ['jam hsiao', '萧敬腾'], '楊丞琳': ['rainie yang', '杨丞琳'], '告五人': ['accusefive', 'accuse five'],
    '周興哲': ['eric chou', '周兴哲'], '盧廣仲': ['crowd lu', '卢广仲'], '吳青峰': ['qingfeng wu', '吴青峰'],
    '孫燕姿': ['stefanie sun', '孙燕姿'], '梁靜茹': ['fish leong', '梁静茹'], '張學友': ['jacky cheung', '张学友'],
    '莫文蔚': ['karen mok'], '李榮浩': ['ronghao li', 'li ronghao', '李荣浩'], '薛之謙': ['joker xue', '薛之谦'],
    '韋禮安': ['william wei', '韦礼安'], '曹格': ['gary chaw', 'gary cao'], '陶喆': ['david tao'], '方大同': ['khalil fong'],
    '艾怡良': ['eve ai'], '魏如萱': ['waa wei'], '徐佳瑩': ['lala hsu', '徐佳莹'], '動力火車': ['power station', '动力火车'],
    '蘇打綠': ['sodagreen', '苏打绿'], '伍佰': ['wu bai', 'wubai'], 'S.H.E': ['she', 's.h.e'], '張震嶽': ['a-yue', 'ayue', '张震岳'],
    '林宥嘉': ['yoga lin'], '戴佩妮': ['penny tai'], '光良': ['michael wong'], '品冠': ['victor wong'], '范瑋琪': ['christine fan', '范玮琪'],
    '郭靜': ['claire kuo', '郭静'], '楊宗緯': ['aska yang', '杨宗纬'], '蔡健雅': ['tanya chua'], '王菲': ['faye wong'],
    '李宗盛': ['jonathan lee'], '周華健': ['wakin chau', '周华健'], '任賢齊': ['richie jen', '任贤齐'], '郭頂': ['guo ding', '郭顶'],
    '毛不易': ['mao buyi'], '汪蘇瀧': ['silence wang', '汪苏泷'], '八三夭': ['831'], '茄子蛋': ['eggplantegg'], '理想混蛋': ['bestards']
  };
  const m = new Map();
  for (const [zh, al] of Object.entries(t)){ m.set(zh.toLowerCase(), zh); al.forEach(x => m.set(x, zh)); }
  return m;
})();
function plArtistCanon(a){
  let r = String(a || '').trim();
  if (!r) return '';
  r = r.replace(/\s*-\s*topic$/i, '').replace(/\s*(official|官方頻道|官方频道|vevo|music|channel)\s*$/ig, '').trim();
  const lo = r.toLowerCase();
  if (ARTIST_ALIAS.has(lo)) return ARTIST_ALIAS.get(lo);
  // 「JJ Lin 林俊傑」「周杰倫 Jay Chou」這種中英並列：取中文那段
  const cjk = r.match(/[\u3400-\u9fff][\u3400-\u9fff·・．.]*/g);
  if (cjk && /[a-z]/i.test(r)){
    const zh = cjk.sort((x, y) => y.length - x.length)[0];
    if (zh.length >= 2) return ARTIST_ALIAS.get(zh.toLowerCase()) || zh;
  }
  const lat = lo.replace(/[^a-z0-9.\- ]/g, '').trim();
  if (lat && ARTIST_ALIAS.has(lat)) return ARTIST_ALIAS.get(lat);
  return r;
}
function plArtistKey(a){ return plArtistCanon(a).toLowerCase(); }
function plArtistStats(items){
  const map = new Map();
  (items || []).forEach(it => {
    if (!it) return;
    const raw = String(it.artist || it.channel || '').trim();
    if (!raw) return;
    const key = plArtistKey(raw);
    if (!key) return;
    const cur = map.get(key);
    if (cur) cur.count++;
    else map.set(key, {key, name: plArtistCanon(raw), count: 1});
  });
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-Hant'));
}
function plFilterByArtist(items, artistKey){
  const ak = plArtistKey(artistKey);
  if (!ak) return items || [];
  return (items || []).filter(it => it && plArtistKey(it.artist || it.channel || '') === ak);
}
// 選了某個歌單：照那個歌單自己的順序，對回總清單那一筆（總清單沒有的給一筆排隊中的）
function plRowsFor(data, listId){
  const all = (data && data.items) || [];
  if (!listId) return all;
  const lid = String(listId).trim();
  if (lid === '__recent__'){
    const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
    const by = {}; all.forEach(it => { if (it && it.vid) by[String(it.vid)] = it; });
    const seen = new Set(), out = [];
    hist.forEach(h => {
      const vid = String(h.vid || (h.v && h.v.id) || '').trim();
      if (!vid || seen.has(vid)) return;
      seen.add(vid);
      if (by[vid]){ out.push(by[vid]); return; }
      out.push({vid, title: h.song || vid, song: h.song || vid, artist: h.artist || '', dur: h.dur || null, status: 'pending', chinese: true});
    });
    return out;
  }
  const rawLists = (data && Array.isArray(data.lists) && data.lists.length) ? data.lists : ((data && data.playlists) || []);
  const lst = rawLists.find(p => p && String(p.list_id || p.id || '').trim() === lid);
  if (!lst) return lid === 'fav' ? [] : all;
  const by = {}; all.forEach(it => { if (it && it.vid) by[String(it.vid)] = it; });
  const seen = new Set(), out = [];
  (lst.items || []).forEach(x => {
    if (!x) return;
    const vid = typeof x === 'string' ? x.trim() : String(x.vid || x.id || '').trim();
    if (!vid || seen.has(vid)) return;
    seen.add(vid);
    if (by[vid]){ out.push(by[vid]); return; }
    const o = typeof x === 'object' ? x : {vid};
    out.push({vid, title: o.title || o.song || vid, song: o.song || o.title || vid, artist: o.artist || o.channel || '', dur: o.dur || null, status: 'pending', chinese: true});
  });
  return out;
}
// 標準音檔名「歌名__影片id.json」→ [歌名, 影片id]
function plMelVid(f){
  if (!f) return null; const s = String(f).replace(/\.json$/i, ''), i = s.indexOf('__');
  return i > 0 && i + 2 < s.length ? [s.slice(0, i), s.slice(i + 2)] : null;
}
// 點一首要載入哪個影片：{vid, song, artist, title, dur, channel} 或 {msg}（不能載入的原因）
// 驗收第三批第 5 項：同一首歌（重複匯入、或標準音指到同一支影片）只列一次，歌單頁、待播、快切都用同一個首數
function plDedupRows(rows, data){
  const all = (data && Array.isArray(data.items)) ? data.items : [];
  const by = {}; all.forEach(it => { if (it && it.vid) by[it.vid] = it; });
  const seen = new Set(), out = [];
  for (const it of (rows || [])){
    const t = plTarget(it, by), v = t && !t.msg && t.vid ? String(t.vid) : '';
    if (v){ if (seen.has(v)) continue; seen.add(v); }
    out.push(it);
  }
  return out;
}
function plAllCount(data){ const n = plDedupRows((data && data.items) || [], data).length; return data === pl.data ? plCntShown('all', n) : n; }
function plTarget(it, byVid, depth){
  if (!it) return {msg: '找不到這首'};
  const k = it.status === 'skipped' ? it.skip_kind : null;
  if (k === 'pinyin') return {msg: '這首的標題是拼音，請用中文歌名搜尋。'};
  if (k === 'unavailable') return {msg: '這個影片已刪除或是私人的，請用歌名搜尋別的版本。'};
  if (k === 'variant') return {msg: '這是伴奏／翻唱／現場版，不拿來當原唱。請用歌名搜尋原唱版。'};
  if (k === 'duplicate' && it.dup_of && byVid && byVid[it.dup_of] && (depth || 0) < 3) return plTarget(byVid[it.dup_of], byVid, (depth || 0) + 1);
  const mv = plMelVid(it.melody_file);
  const mvSong = mv && mv[0] ? mv[0] : '';
  const hasZh = s => /[\u4e00-\u9fff]/.test(String(s || ''));
  const pickSong = (hasZh(it.song) && !hasZh(mvSong)) ? it.song : (mvSong || it.song || it.title || '');
  return {vid: mv ? mv[1] : it.vid, song: pickSong, artist: it.artist || '', title: it.title || '', dur: it.dur || null, channel: it.channel || ''};
}
// 進度列：{txt, frac, busy}
function plProgress(st, items){
  if (!st) return {txt: '還沒匯入歌單', frac: 0, busy: false};
  const sm = st.summary || {}, c = sm.counts || {}, sk = sm.skip_kinds || {};
  const ready = (c.done || 0) + (sk.has_melody || 0), zh = sm.chinese || 0;
  if (!sm.total) return {txt: '還沒匯入歌單', frac: 0, busy: false};
  let txt = '中文歌 ' + zh + ' 首裡，' + ready + ' 首可以練了';
  if ((c.failed || 0) > 0) txt += '、' + c.failed + ' 首沒做成';
  const busy = !!st.running || (c.running || 0) > 0;
  if (busy){
    const n = (st.done || 0) + (st.skipped || 0) + (st.failed || 0);
    // E7（RE4 N1）：小幫手沒給 current（整批是命令列開的）→ 用清單裡「準備中」那首
    const ri = !(st.current && st.current.song) && Array.isArray(items) ? items.find(it => it && it.status === 'running') : null;
    const cs = st.current && st.current.song ? st.current.song : ri ? (ri.song || ri.title || '') : '';
    const cur = cs ? '正在做〈' + cs + '〉' : '正在預備';
    txt = cur + (st.running && st.total ? '（這一輪 ' + n + '／' + st.total + ' 首）' : '') + (st.stop ? '，做完這首就暫停' : '') + '。' + txt;
    // E7（RE4 N3）：進度條固定畫「可以練的／中文歌」，這一輪第幾首只放在文字裡
    return {txt, frac: zh ? ready / zh : 0, busy: true, outside: !st.running};
  }
  return {txt, frac: zh ? ready / zh : 0, busy: false};
}
function plSummaryOf(d){ const c = {}, k = {}, its = (d && d.items) || []; its.forEach(it => { const s = it.status || 'pending'; c[s] = (c[s] || 0) + 1; if (it.skip_kind) k[it.skip_kind] = (k[it.skip_kind] || 0) + 1; }); return {total: its.length, chinese: its.filter(it => it.chinese).length, counts: c, skip_kinds: k}; }
const pl = {data: null, status: null, list: '', artist: '', diff: '', filt: 'zh', search: '', timer: 0, sig: '', open: {}, wasBusy: false, formMode: '', formId: '', dragVid: '', dragSong: null,
            selMode: false, sel: new Set(), selAnchor: '', selList: '', mgrOpen: false};
async function openPl(){
  if (ktv.beginning) return;
  if (ktv.rec && typeof saveTakeInBackgroundIfRec === 'function') saveTakeInBackgroundIfRec();
  closeFloats(); stopPlayback(); stopTracks(cancelQuick()); if (ui.state === 'drill') exitDrill();
  if (typeof stopMvPreview === 'function') stopMvPreview();
  ui.other = true; $('app').classList.add('other'); placeSearch(ui.state);
  hideAllViews();
  $('plView').hidden = false; plMsg(''); syncNavAriaPressed(); renderTitle();
  // 12-18 愛聽音樂的人（複評）：手機從首頁往下捲到「管理歌單」再點，歌單頁沿用首頁捲到的位置，頂列和篩選都在畫面外 → 一律從最上面開始；
  // 分類列重新捲到選中的那個（renderPlCatBar）
  plScrollTop();
  if ($('plCatBar')) $('plCatBar')._centered = null;
  pl.mgrOpen = false; pl.selMode = false; pl.sel.clear(); $('plView').classList.remove('selOn');
  if ($('plSelBtn')){ $('plSelBtn').textContent = '選取'; $('plSelBtn').setAttribute('aria-pressed', 'false'); $('plSelBtn').classList.remove('accent'); }
  if (typeof saveTabCur === 'function') saveTabCur();
  if (typeof syncListenStage === 'function') syncListenStage();
  if (typeof updCdDeck === 'function') updCdDeck();
  renderPl();
  if (!ktv.server){ plMsg('要用「開啟練唱調音器」打開，才能匯入歌單。', true); return; }
  await plLoad(); plPoll();
  /* 不再自動同步 YouTube 喜歡（會耗使用者 API 額度）：只有按愛心或手動「立即同步」才送 */
}
function plScrollTop(){
  try { window.scrollTo(0, 0); } catch(e){}
  for (const n of [document.scrollingElement, document.body, $('main'), $('plView'), $('plList')]) if (n && n.scrollTop) n.scrollTop = 0;
}
// 分類列（手機要橫滑）：把選中的分類捲到看得到的中間；同一個分類只捲一次，不跟使用者自己滑的打架
function plCenterOnPill(bar){
  const on = bar && bar.querySelector('.plCatPill.on');
  if (!on || bar._centered === pl.list || bar.scrollWidth <= bar.clientWidth + 1) return;
  const br = bar.getBoundingClientRect(), pr = on.getBoundingClientRect();
  if (!br.width) return;   // 還沒顯示：等下一次重畫
  bar.scrollLeft = Math.max(0, bar.scrollLeft + (pr.left - br.left) - (br.width - pr.width) / 2);
  bar._centered = pl.list;
}
function plMsg(t, err){ const m = $('plMsg'); m.textContent = t || ''; m.classList.toggle('err', !!err); }
function plApplyServerData(d){
  if (!d || typeof d !== 'object') return;
  const prev = pl.data || {};
  const next = Object.assign({}, prev, d);
  const lists = plAllLists(d);
  if (Array.isArray(d.lists) || Array.isArray(d.playlists)){
    next.playlists = lists;
    next.lists = lists;
  }
  pl.data = next; pl.loaded = true;
  if (d.user_range !== undefined && typeof applyUserRange === 'function') applyUserRange(d.user_range);
  syncFavVidsFromPlaylist(next);
  if (d.run) pl.status = d.run;
  if (pl.list && !plFindList(next, pl.list)) pl.list = '';
  if (ui.plCatFilter && !plFindList(next, ui.plCatFilter)) ui.plCatFilter = '';
}
function plEnsureDataShape(){
  if (!pl.data || typeof pl.data !== 'object') pl.data = {playlists: [], lists: [], items: []};
  if (!Array.isArray(pl.data.items)) pl.data.items = [];
  const lists = plAllLists(pl.data);
  pl.data.playlists = lists;
  pl.data.lists = lists;
  return pl.data;
}
function plApplyLocalAssign(listId, inList, songObj, memberLists, groupVids){
  const d = plEnsureDataShape();
  const vid = String((songObj && songObj.vid) || '').trim();
  if (!vid) return;
  const grpSet = new Set((Array.isArray(groupVids) && groupVids.length ? groupVids : [vid]).map(x => String(x)));
  const lists = plAllLists(d);
  const entry = {
    vid,
    song: (songObj && songObj.song) || (songObj && songObj.title) || vid,
    artist: (songObj && songObj.artist) || '',
    title: (songObj && songObj.title) || (songObj && songObj.song) || vid,
    dur: (songObj && songObj.dur) != null ? songObj.dur : null,
    status: ktv.videoId === vid && ktv.melody ? 'done' : 'pending',
    chinese: true
  };
  if (Array.isArray(memberLists)){
    const memSet = new Set(memberLists.map(x => String(x)));
    lists.forEach(p => {
      const lid = plListId(p);
      if (!Array.isArray(p.items)) p.items = [];
      const has = p.items.some(x => plListItemVid(x) === vid);
      if (memSet.has(lid) && !has) p.items.push(Object.assign({}, entry));
      else if (!memSet.has(lid) && has) p.items = p.items.filter(x => plListItemVid(x) !== vid);
    });
  } else {
    const target = plFindList(d, listId);
    if (target){
      if (!Array.isArray(target.items)) target.items = [];
      if (inList){
        if (!target.items.some(x => grpSet.has(plListItemVid(x)))) target.items.push(Object.assign({}, entry));
      } else {
        target.items = target.items.filter(x => !grpSet.has(plListItemVid(x)));
      }
    }
    if (inList){
      const favLst = lists.find(plIsFavList);
      if (favLst){
        if (!Array.isArray(favLst.items)) favLst.items = [];
        if (!favLst.items.some(x => grpSet.has(plListItemVid(x)))) favLst.items.push(Object.assign({}, entry));
      }
    } else if (target && plIsFavList(target) && ui.favVids){
      grpSet.forEach(v => ui.favVids.delete(v));
    }
  }
  const inAny = lists.some(p => Array.isArray(p.items) && p.items.some(x => plListItemVid(x) === vid));
  if (inList || inAny){
    if (!d.items.some(it => it && String(it.vid) === vid)) d.items.push(entry);
    if (!ui.favVids) ui.favVids = new Set();
    ui.favVids.add(vid);
  } else {
    d.items = d.items.filter(it => it && String(it.vid) !== vid);
    if (ui.favVids) ui.favVids.delete(vid);
  }
  ui.favLoaded = true;
}
function plApplyLocalReorder(listId, vids){
  const d = plEnsureDataShape();
  const lst = plFindList(d, listId);
  if (!lst || !Array.isArray(lst.items)) return;
  const by = new Map();
  lst.items.forEach(x => { const v = plListItemVid(x); if (v && !by.has(v)) by.set(v, x); });
  const next = [], seen = new Set();
  (vids || []).forEach(v => {
    const sv = String(v || '').trim();
    if (!sv || seen.has(sv)) return;
    seen.add(sv);
    if (by.has(sv)) next.push(by.get(sv));
  });
  lst.items.forEach(x => {
    const v = plListItemVid(x);
    if (v && !seen.has(v)){ seen.add(v); next.push(x); }
  });
  lst.items = next;
}
function plRefreshAllViews(){
  renderFavBtn();
  if (typeof syncMiniDock === 'function') syncMiniDock();
  if (typeof syncMiniPip === 'function' && typeof pipMode !== 'undefined' && pipMode === 'mini') syncMiniPip();
  if (DesktopMiniMod && DesktopMiniMod.isOpen()){ DesktopMiniMod.syncState(true); DesktopMiniMod.syncQueue(); }
  if ($('miniQueuePop') && !$('miniQueuePop').hidden && typeof renderMiniQueuePop === 'function') renderMiniQueuePop();
  if (!$('plView').hidden) renderPl();
  if (ui.state === 'empty'){
    if (typeof renderHomePlaylists === 'function') renderHomePlaylists();
    if (typeof syncHomeDefaultTab === 'function') syncHomeDefaultTab();
    if (!ui.other){ renderHomeHero(); renderHomeQuickRec(); }
  }
  if (ui.state === 'ready') renderTransport();
  if (isListenActive()) renderListenQueue();
  if ($('favCatPop') && !$('favCatPop').hidden) renderFavCatPop();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
}
async function plLoad(){
  const d = await fetchJSON('/api/playlist');
  if (!d){ plMsg('讀不到歌單（練唱小幫手沒開？）', true); return; }
  plApplyServerData(d);
  plRefreshAllViews();
}
function plPoll(){
  clearTimeout(pl.timer);
  if ($('plView').hidden || !ktv.server) return;   // 畫面開著才問
  pl.timer = setTimeout(async () => {
    if ($('plView').hidden) return;
    const st = await fetchJSON('/api/playlist/status');
    if (st && !$('plView').hidden){
      pl.status = st; renderPlProg();
      const sig = JSON.stringify([st.summary && st.summary.counts, st.current && st.current.vid, st.last && st.last.vid]);
      if (sig !== pl.sig){ pl.sig = sig; await plLoad(); }
    }
    plPoll();
  }, 5000);
}
function renderPlProg(){
  const d = pl.data, st = pl.status || (d && d.items && d.items.length ? {summary: plSummaryOf(d)} : null);
  const p = plProgress(st && !st.summary && d ? Object.assign({}, st, {summary: plSummaryOf(d)}) : st, d && d.items);
  if (pl.wasBusy && !p.busy) plMsg('');   // E7（RE4 N2）：整批停了，「做完這首就暫停」之類的話清掉
  pl.wasBusy = !!p.busy;
  $('plProgTxt').textContent = p.txt; $('plBar').firstChild.style.width = Math.round(Math.max(0, Math.min(1, p.frac)) * 100) + '%';
  const s2 = st || {}, c = (s2.summary && s2.summary.counts) || {};
  const has = !!(d && d.items && d.items.length);
  $('plStart').hidden = !!p.busy || !has; $('plStop').hidden = !s2.running; $('plStop').disabled = !!s2.stop;
  $('plRetry').hidden = !!p.busy || !(c.failed > 0);
  $('plImp').disabled = !!p.busy;
  $('plImpWhy').hidden = !p.busy;   // E7（RE4 N1／N14）：匯入鈕變灰要說為什麼
  $('plImpWhy').textContent = p.outside ? '整批預備中，做完才能匯入（這一批不是從這個畫面開始的，這裡不能暫停）。' : '整批預備中，做完才能匯入（或先按「暫停」）。';
}
async function plCategoryAction(action, payload){
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能管理分類。', 2200, 'now'); return null; }
  const body = Object.assign({action}, payload || {});
  const r = await plPost('/api/playlist/category', body);
  if (!r.ok){ toast((r.j && r.j.error) || '分類更新失敗，請稍後再試', 2400, 'err'); return null; }
  const j = r.j || {};
  if (Array.isArray(j.lists) || Array.isArray(j.playlists)){
    plApplyServerData(j);
  } else {
    const d = plEnsureDataShape();
    const lists = plAllLists(d);
    if (action === 'create'){
      const nid = String(j.id || j.list_id || (j.category && (j.category.list_id || j.category.id)) || ('cat_' + Date.now()));
      const ntitle = String(j.title || (j.category && j.category.title) || body.title || '新分類');
      if (!lists.some(p => plListId(p) === nid)) lists.push({list_id: nid, id: nid, title: ntitle, kind: 'custom', items: []});
      d.playlists = lists; d.lists = lists;
    } else if (action === 'rename'){
      const tgt = plFindList(d, body.id);
      if (tgt) tgt.title = String(j.title || body.title || tgt.title);
    } else if (action === 'delete'){
      const next = lists.filter(p => plListId(p) !== String(body.id));
      d.playlists = next; d.lists = next;
      if (pl.list === String(body.id)) pl.list = '';
      if (ui.plCatFilter === String(body.id)) ui.plCatFilter = '';
    }
  }
  plRefreshAllViews();
  return j;
}
async function plAssignSong(listId, inList, songObj, opts){
  opts = opts || {};
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能歸類歌曲。', 2200, 'now'); return false; }
  const vid = String((songObj && songObj.vid) || '').trim();
  if (!vid || !listId) return false;
  // 合併成一列的歌（不同影片版本）：勾勾是看全部版本，加入／移出也要對全部版本一起做，不然會「說已移出、其實還在」
  const alsoVids = plSongVids(pl.data, vid).slice(1, 21);
  const payload = {
    list_id: String(listId),
    in_list: !!inList,
    vid,
    also_vids: alsoVids,
    song: (songObj && songObj.song) || '',
    artist: (songObj && songObj.artist) || '',
    album: (songObj && songObj.album) || '',
    title: (songObj && songObj.title) || (songObj && songObj.song) || '',
    dur: (songObj && songObj.dur) != null ? songObj.dur : null
  };
  const r = await plPost('/api/playlist/assign', payload);
  if (!r.ok){ toast((r.j && r.j.error) || '歸類更新失敗，請稍後再試', 2200, 'err'); return false; }
  const j = r.j || {};
  if (Array.isArray(j.lists) || Array.isArray(j.playlists)) plApplyServerData(j);
  else {
    plApplyLocalAssign(listId, !!inList, payload, null, [vid].concat(alsoVids));
    try {
      const fr = await fetch('/api/playlist', {cache: 'no-store'});
      if (fr.ok){ const fd = await fr.json(); if (fd && typeof fd === 'object') plApplyServerData(fd); }
    } catch(e){}
  }
  plRefreshAllViews();
  // 重新讀回來的歌單才是真的：跟要做的事對不上就說實話，不說「已移出」
  const nowIn = plMemberLists(pl.data, vid).has(String(listId));
  const lst = plFindList(pl.data, listId);
  const nm = (lst && lst.title) || (String(listId) === 'fav' ? '我的收藏' : '分類');
  if (nowIn !== !!inList){
    toast((inList ? '沒加進〈' : '沒移出〈') + nm + '〉，請再試一次', 2600, 'err');
    return false;
  }
  if (!opts.silent) toast(inList ? ('已加入〈' + nm + '〉✓') : ('已移出〈' + nm + '〉'), 1600, 'now');
  return true;
}
async function plReorderList(listId, vids){
  if (!ktv.server || !listId || !Array.isArray(vids)) return false;
  plApplyLocalReorder(listId, vids);
  plRefreshAllViews();
  const r = await plPost('/api/playlist/reorder', {list_id: String(listId), vids});
  if (!r.ok){ toast((r.j && r.j.error) || '排序儲存失敗', 2200, 'err'); return false; }
  if (r.j && (Array.isArray(r.j.lists) || Array.isArray(r.j.playlists))){
    plApplyServerData(r.j);
    plRefreshAllViews();
  }
  toast('已更新排序 ✓', 1300, 'now');
  return true;
}
function openPlCatForm(mode, id, initVal){
  pl.formMode = mode || '';
  pl.formId = id || '';
  const form = $('plCatForm'), inp = $('plCatInp'), ok = $('plCatOk');
  if (!form || !inp) return;
  if (!mode){ form.hidden = true; return; }
  inp.value = initVal || '';
  inp.placeholder = mode === 'rename' ? '輸入新的分類名稱…' : '輸入新分類名稱…';
  if (ok) ok.textContent = mode === 'rename' ? '儲存改名' : '建立分類';
  form.hidden = false;
  setTimeout(() => { try { inp.focus(); inp.select(); } catch(e){} }, 10);
}
async function submitPlCatForm(){
  const inp = $('plCatInp');
  const title = inp ? inp.value.trim() : '';
  if (!title){ toast('請輸入分類名稱', 1600, 'now'); if (inp) inp.focus(); return; }
  const mode = pl.formMode, id = pl.formId;
  openPlCatForm('');
  if (mode === 'create'){
    const j = await plCategoryAction('create', {title});
    if (j){
      const nid = String(j.id || j.list_id || (j.category && (j.category.list_id || j.category.id)) || '');
      if (nid){ pl.list = nid; pl.artist = ''; renderPl(); }
      toast('已建立分類〈' + title + '〉✓', 1700, 'now');
    }
  } else if (mode === 'rename' && id){
    const j = await plCategoryAction('rename', {id, title});
    if (j) toast('已改名為〈' + title + '〉✓', 1600, 'now');
  }
}
function clearPlDragUI(){
  const bar = $('plCatBar');
  if (bar){
    bar.classList.remove('dragActive');
    bar.querySelectorAll('.dragOver').forEach(x => x.classList.remove('dragOver'));
  }
  const box = $('plList');
  if (box) box.querySelectorAll('.dragging,.dropBefore,.dropAfter').forEach(x => x.classList.remove('dragging', 'dropBefore', 'dropAfter'));
  pl.dragVid = '';
  pl.dragSong = null;
}
function renderPlCatBar(){
  const d = pl.data || {}, bar = $('plCatBar'), act = $('plCatActions');
  if (!bar) return;
  const keepX = bar.scrollLeft;   // 重畫不要把橫滑位置歸零
  bar.textContent = '';
  const lists = plSortedLists(d);
  const allCnt = plAllCount(d);   // 跟待播、快切同一個首數（重複的只算一次）
  const mkPill = (lid, label, iconName, cnt, dropOk, extraCls) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'plCatPill' + (extraCls ? ' ' + extraCls : '') + (lid === pl.list && !extraCls ? ' on' : '');
    b.dataset.lid = lid;
    if (dropOk) b.dataset.drop = '1';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', lid === pl.list && !extraCls ? 'true' : 'false');
    if (iconName){ const ic = ICO.node(iconName); if (ic) b.appendChild(ic); }
    b.appendChild(document.createTextNode(label));
    if (cnt != null) b.appendChild(el('span', 'pcCnt', String(cnt)));
    if (dropOk){
      b.addEventListener('dragover', e => {
        if (!pl.dragVid) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        b.classList.add('dragOver');
      });
      b.addEventListener('dragleave', () => b.classList.remove('dragOver'));
      b.addEventListener('drop', async e => {
        e.preventDefault();
        b.classList.remove('dragOver');
        const vid = pl.dragVid || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
        const sObj = pl.dragSong || ((d.items || []).find(it => it && String(it.vid) === String(vid))) || {vid};
        clearPlDragUI();
        if (vid && lid) await plAssignSong(lid, true, sObj);
      });
    }
    return b;
  };
  const allBtn = mkPill('', '全部', 'music', allCnt, false);
  allBtn.onclick = () => { pl.list = ''; pl.artist = ''; openPlCatForm(''); renderPl(); };
  bar.appendChild(allBtn);
  const recHist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
  if (recHist.length){
    const recBtn = mkPill('__recent__', '最近播放', 'play', recHist.length, false);
    recBtn.onclick = () => { pl.list = '__recent__'; pl.artist = ''; pl.filt = 'all'; openPlCatForm(''); renderPl(); };
    bar.appendChild(recBtn);
  }
  if (!lists.some(plIsFavList)){
    const favEmpty = mkPill('fav', '我的收藏', 'heartOn', 0, true);
    favEmpty.onclick = () => { pl.list = 'fav'; pl.artist = ''; openPlCatForm(''); renderPl(); };
    bar.appendChild(favEmpty);
  }
  lists.forEach(p => {
    const lid = plListId(p);
    const isFav = plIsFavList(p), isCust = plIsCustomList(p);
    const ico = isFav ? 'heartOn' : (isCust ? 'folder' : 'music');
    const b = mkPill(lid, p.title || lid, ico, plListItemCount(p), isFav || isCust);
    b.onclick = () => { pl.list = lid; pl.artist = ''; openPlCatForm(''); renderPl(); };
    bar.appendChild(b);
  });
  // 選中的分類旁邊一顆「從第一首播」；雙擊任一分類也直接播（沿用 pl.list＋renderPl＋plPick，不另寫一套）
  const playCat = lid => { if (pl.list !== lid){ pl.list = lid; pl.artist = ''; openPlCatForm(''); renderPl(); } plPlayFirstRow(); };
  const onPill = bar.querySelector('.plCatPill.on');
  if (onPill){
    const nm = (onPill.childNodes[1] && onPill.childNodes[1].nodeType === 3) ? onPill.childNodes[1].textContent : '這個歌單';
    const pb = document.createElement('button');
    pb.type = 'button'; pb.className = 'plCatPlay';
    pb.title = '從第一首播放「' + nm + '」（也可以雙擊分類）';
    pb.setAttribute('aria-label', '從第一首播放「' + nm + '」');
    pb.innerHTML = '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>';
    pb.onclick = () => playCat(onPill.dataset.lid || '');
    onPill.after(pb);
  }
  // 雙擊：第一下就重畫了分類列（按鈕換了新的），瀏覽器不一定發 dblclick，改用「同一分類 450ms 內點兩下」判斷
  if (!bar._dblPlay){
    bar._dblPlay = { lid: null, t: 0 };
    bar.addEventListener('click', e => {
      const p = e.target.closest('.plCatPill[data-lid]');
      if (!p || p.classList.contains('addBtn')) return;
      const lid = p.dataset.lid || '', now = performance.now(), st = bar._dblPlay;
      if (st.lid === lid && now - st.t < 450){ st.lid = null; setTimeout(plPlayFirstRow, 0); return; }   // 等分類本身的 onclick 重畫完再播
      st.lid = lid; st.t = now;
    }, true);
  }
  const addBtn = mkPill('__add__', '新建分類', 'plus', null, false, 'addBtn');
  addBtn.id = 'plCatAddBtn';
  addBtn.onclick = () => openPlCatForm('create', '', '');
  bar.appendChild(addBtn);
  const dupN = plDupGroups(d).length;
  if (dupN){
    const mg = mkPill('__merge__', '合併重複分類（' + dupN + '）', 'folder', null, false, 'addBtn warnBtn');
    mg.id = 'plCatMergeBtn';
    mg.title = '名稱一樣的分類合成一個，歌不會少';
    mg.onclick = () => plMergeDupCats();
    bar.appendChild(mg);
  }
  const mgrBtn = mkPill('__mgr__', pl.mgrOpen ? '完成管理' : '管理分類', 'edit', null, false, 'addBtn' + (pl.mgrOpen ? ' on' : ''));
  mgrBtn.id = 'plCatMgrBtn';
  mgrBtn.title = '改名或刪除分類';
  mgrBtn.setAttribute('aria-expanded', pl.mgrOpen ? 'true' : 'false');
  mgrBtn.onclick = () => { pl.mgrOpen = !pl.mgrOpen; openPlCatForm(''); renderPlCatBar(); renderPlCatMgr(); };
  bar.appendChild(mgrBtn);
  bar.scrollLeft = keepX;
  plCenterOnPill(bar);

  if (act){
    act.textContent = '';
    const curList = plFindList(d, pl.list);
    // 手機：分類列太長要橫滑，「管理分類」「合併重複分類」會被擠到看不到的地方 → 手機另外放一排看得到的（.mOnly，桌機藏起來）
    const mMgr = ibtn('edit', pl.mgrOpen ? '完成管理' : '管理分類', () => mgrBtn.onclick(), 'mOnly' + (pl.mgrOpen ? ' on' : ''));
    mMgr.id = 'plCatMgrBtnM'; mMgr.setAttribute('aria-expanded', pl.mgrOpen ? 'true' : 'false');
    act.appendChild(mMgr);
    if (dupN){
      const mMg = ibtn('folder', '合併重複分類（' + dupN + '）', () => plMergeDupCats(), 'mOnly warn');
      mMg.id = 'plCatMergeBtnM';
      act.appendChild(mMg);
    }
    if (curList && !plIsFavList(curList) && !pl.mgrOpen){
      const ren = ibtn('edit', '改名', () => openPlCatForm('rename', plListId(curList), curList.title || ''), '');
      ren.id = 'plCatRenBtn';
      const del = ibtn('trash', '刪除分類', () => plDeleteCat(curList), 'del');
      del.id = 'plCatDelBtn';
      act.append(ren, del);
      act.classList.remove('onlyM');
    } else {
      act.classList.add('onlyM');   // 只有手機那排：桌機整排藏起來（跟以前一樣不佔位）
    }
    act.hidden = false;
  }
}
// ---------- 分類管理（改名／刪除／合併重複；手機不靠右鍵或長按）＋多選整理 ----------
function plTitleKey(t){ let s = String(t || ''); try { s = s.normalize('NFKC'); } catch(e){} return s.replace(/\s+/g, ' ').trim().toLowerCase(); }
function plDupGroups(d){
  const m = new Map();
  plSortedLists(d).forEach(p => {
    if (plIsFavList(p)) return;
    const k = plTitleKey(p.title || '');
    if (!k) return;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(p);
  });
  return [...m.values()].filter(g => g.length > 1);
}
async function plMergeDupCats(){
  const gs = plDupGroups(pl.data || {});
  if (!gs.length){ toast('沒有重複的分類', 1600, 'now'); return; }
  const names = gs.map(g => '「' + (g[0].title || '') + '」×' + g.length).join('、');
  if (!(await siteConfirm('把同名的分類合成一個：' + names, {sub: '歌會全部留著，不會少；合錯了可以馬上按「復原」。', ok: '合併'}))) return;
  const r = await plPost('/api/playlist/category', {action: 'merge_dups'});
  if (!r.ok){ toast((r.j && r.j.error) || '合併失敗，請稍後再試', 2400, 'err'); return; }
  pl.list = ''; await plLoad();
  plShowUndo('已合併 ' + ((r.j && r.j.merged) || 0) + ' 個重複分類');
}
async function plDeleteCat(p){
  if (!p || plIsFavList(p)) return;
  const nm = p.title || plListId(p);
  if (!(await siteConfirm('刪除分類「' + nm + '」？', {sub: '錄音和練習紀錄都不會動；刪錯了可以馬上按「復原」。', ok: '刪除分類', danger: true}))) return;
  const r = await plPost('/api/playlist/category', {action: 'delete', id: plListId(p)});
  if (!r.ok){ toast((r.j && r.j.error) || '刪除失敗，請稍後再試', 2400, 'err'); return; }
  if (pl.list === plListId(p)) pl.list = '';
  if (ui.plCatFilter === plListId(p)) ui.plCatFilter = '';
  await plLoad();
  plShowUndo('已刪除分類〈' + nm + '〉');
}
// 網站自己的確認框（取代瀏覽器原生 confirm：跟網站同一種黑色風格、按鈕夠大好點）；回傳 Promise<是否確定>
// Esc／點外面／取消＝不要；Enter＝確定。同時只會有一個，開新的時舊的當作「不要」。
let _scDone = null;
function siteConfirm(msg, o){
  o = o || {};
  if (_scDone) _scDone(false);
  return new Promise(resolve => {
    let wrap = $('siteConfirm');
    if (!wrap){
      wrap = el('div'); wrap.id = 'siteConfirm'; wrap.hidden = true;
      wrap.setAttribute('role', 'alertdialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'scTitle');
      document.body.appendChild(wrap);
    }
    const prevFocus = document.activeElement;
    wrap.textContent = '';
    const card = el('div', 'scCard');
    const t = el('div', 'scTitle', msg); t.id = 'scTitle';
    card.appendChild(t);
    if (o.sub) card.appendChild(el('div', 'scSub', o.sub));
    const row = el('div', 'scBtns');
    const no = el('button', 'scBtn', o.cancel || '取消'); no.type = 'button';
    const yes = el('button', 'scBtn ' + (o.danger ? 'danger' : 'primary'), o.ok || '確定'); yes.type = 'button';
    row.append(no, yes); card.appendChild(row); wrap.appendChild(card);
    const onKey = e => {
      if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); e.stopPropagation(); done(document.activeElement !== no); }
      else if (e.key === ' ' || e.key === 'Spacebar') e.stopPropagation();   // 空白鍵不要穿過去變成播放／暫停
    };
    const done = v => {
      if (_scDone !== done) return;
      _scDone = null; wrap.hidden = true;
      document.removeEventListener('keydown', onKey, true);
      try { if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus(); } catch(e){}
      resolve(!!v);
    };
    _scDone = done;
    no.onclick = () => done(false); yes.onclick = () => done(true);
    wrap.onclick = e => { if (e.target === wrap) done(false); };
    document.addEventListener('keydown', onKey, true);
    wrap.hidden = false;
    setTimeout(() => { try { yes.focus(); } catch(e){} }, 0);
  });
}
function plShowUndo(msg){
  let bar = $('plUndoBar');
  if (!bar){ bar = el('div'); bar.id = 'plUndoBar'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
  bar.textContent = '';
  bar.appendChild(el('span', 'puTxt', msg));
  const ub = el('button', 'puBtn', '復原');
  ub.type = 'button';
  ub.onclick = async () => {
    bar.hidden = true;
    const r = await plPost('/api/playlist/category', {action: 'undo'});
    if (!r.ok){ toast((r.j && r.j.error) || '復原失敗', 2400, 'err'); return; }
    await plLoad();
    toast('已復原 ✓', 1500, 'now');
  };
  const xb = el('button', 'puX', '✕');
  xb.type = 'button'; xb.setAttribute('aria-label', '關閉'); xb.onclick = () => { bar.hidden = true; };
  bar.append(ub, xb);
  const sb = $('plSelBar');
  bar.style.bottom = (sb && !sb.hidden && !$('plView').hidden ? sb.getBoundingClientRect().height + 24 : 76) + 'px';
  bar.hidden = false;
  clearTimeout(plShowUndo.t);
  plShowUndo.t = setTimeout(() => { bar.hidden = true; }, 12000);
}
function renderPlCatMgr(){
  const box = $('plCatMgr'); if (!box) return;
  if (!pl.mgrOpen || $('plView').hidden){ box.hidden = true; box.textContent = ''; return; }
  const d = pl.data || {};
  box.textContent = ''; box.hidden = false;
  const head = el('div', 'pcmHead');
  head.appendChild(el('b', null, '管理分類'));
  head.appendChild(el('span', 'small', '改名或刪除；「我的收藏」固定保留'));
  box.appendChild(head);
  const lists = plSortedLists(d).filter(p => !plIsFavList(p));
  if (!lists.length){ box.appendChild(el('p', 'small', '還沒有分類。按「新建分類」或匯入歌單。')); return; }
  const dupKeys = new Set(plDupGroups(d).map(g => plTitleKey(g[0].title)));
  lists.forEach(p => {
    const row = el('div', 'pcmRow' + (dupKeys.has(plTitleKey(p.title)) ? ' dup' : ''));
    const nm = el('span', 'pcmName');
    const ic = ICO.node(plIsCustomList(p) ? 'folder' : 'music'); if (ic) nm.appendChild(ic);
    nm.appendChild(document.createTextNode(p.title || plListId(p)));
    nm.appendChild(el('span', 'pcCnt', String(plListItemCount(p))));
    if (dupKeys.has(plTitleKey(p.title))) nm.appendChild(el('span', 'pcmDup', '重複'));
    const ren = ibtn('edit', '改名', () => openPlCatForm('rename', plListId(p), p.title || ''), 'pcmBtn');
    const del = ibtn('trash', '刪除', () => plDeleteCat(p), 'pcmBtn del');
    row.append(nm, ren, del);
    box.appendChild(row);
  });
}
// 多選
function plSetSelMode(on){
  pl.selMode = !!on; pl.sel.clear(); pl.selAnchor = ''; pl.selList = pl.list;
  const b = $('plSelBtn');
  if (b){ b.textContent = pl.selMode ? '完成' : '選取'; b.setAttribute('aria-pressed', pl.selMode ? 'true' : 'false'); b.classList.toggle('accent', pl.selMode); }
  if ($('plSelPop')) $('plSelPop').hidden = true;
  if ($('plView')) $('plView').classList.toggle('selOn', pl.selMode);
  renderPl();
}
function plSelSyncRow(vid){
  const box = $('plList'); if (!box) return;
  const r = box.querySelector('.plRow[data-vid="' + String(vid).replace(/"/g, '') + '"]');
  if (!r) return;
  const on = pl.sel.has(vid);
  r.classList.toggle('sel', on);
  const c = r.querySelector('.plChk'); if (c) c.setAttribute('aria-checked', on ? 'true' : 'false');
}
function plSelToggle(vid, shift){
  if (!vid) return;
  const rows = (pl.lastRenderedRows || []).map(x => String(x.vid || ''));
  if (shift && pl.selAnchor && rows.includes(pl.selAnchor)){
    const a = rows.indexOf(pl.selAnchor), b = rows.indexOf(vid);
    const [lo, hi] = a < b ? [a, b] : [b, a];
    for (let i = lo; i <= hi; i++){ if (rows[i]){ pl.sel.add(rows[i]); plSelSyncRow(rows[i]); } }
  } else {
    if (pl.sel.has(vid)) pl.sel.delete(vid); else pl.sel.add(vid);
    plSelSyncRow(vid);
    pl.selAnchor = vid;
  }
  try { const s = window.getSelection && window.getSelection(); if (s && shift) s.removeAllRanges(); } catch(e){}
  renderPlSelBar();
}
function plSelAll(){
  const rows = (pl.lastRenderedRows || []).map(x => String(x.vid || '')).filter(Boolean);
  const all = rows.length && rows.every(v => pl.sel.has(v));
  if (all) rows.forEach(v => pl.sel.delete(v)); else rows.forEach(v => pl.sel.add(v));
  rows.forEach(plSelSyncRow);
  renderPlSelBar();
}
function renderPlSelBar(){
  const bar = $('plSelBar'); if (!bar) return;
  if (!pl.selMode || $('plView').hidden){ bar.hidden = true; if ($('plSelPop')) $('plSelPop').hidden = true; return; }
  const d = pl.data || {};
  const n = pl.sel.size;
  const rows = (pl.lastRenderedRows || []).map(x => String(x.vid || '')).filter(Boolean);
  const allOn = rows.length > 0 && rows.every(v => pl.sel.has(v));
  bar.textContent = ''; bar.hidden = false;
  bar.appendChild(el('span', 'psCnt', n ? ('已選 ' + n + ' 首') : '點歌來勾選'));
  const mk = (txt, fn, cls, dis) => { const b = el('button', 'psBtn' + (cls ? ' ' + cls : ''), txt); b.type = 'button'; b.disabled = !!dis; b.onclick = fn; return b; };
  bar.appendChild(mk(allOn ? '全不選' : '全選', plSelAll, '', !rows.length));
  const add = mk('加入分類…', e => { e.stopPropagation(); openPlSelPop(add); }, 'primary', !n);
  add.id = 'plSelAdd';
  bar.appendChild(add);
  const cur = plFindList(d, pl.list);
  if (cur){
    const rm = mk(plIsFavList(cur) ? '從我的收藏移除' : '移出這個分類', () => plSelRun(plIsFavList(cur) ? 'unfav' : 'remove', plListId(cur)), 'warn', !n);
    rm.id = 'plSelRemove';
    bar.appendChild(rm);
  }
  if (!cur || !plIsFavList(cur)){
    const favLst = plSortedLists(d).find(plIsFavList);
    const favSet = new Set(((favLst && favLst.items) || []).map(plListItemVid));
    const nFav = [...pl.sel].filter(v => favSet.has(v)).length;
    const uf = mk('從我的收藏移除' + (nFav && nFav !== n ? '（' + nFav + '）' : ''), () => plSelRun('unfav', 'fav'), 'warn', !nFav);
    uf.id = 'plSelUnfav';
    bar.appendChild(uf);
  }
  bar.appendChild(mk('取消', () => plSetSelMode(false), 'ghost'));
  plSyncSelPad();
}
// 12-18 評審2：多選動作列浮在列表上，最後一兩首會被蓋住。留白不再猜固定數字：量動作列頂端到列表底部的實際距離，列表底部就留那麼多
function plSyncSelPad(){
  const bar = $('plSelBar'), box = $('plList'); if (!bar || !box) return;
  if (bar.hidden){ box.style.removeProperty('--plSelPad'); return; }
  const br = bar.getBoundingClientRect(), lr = box.getBoundingClientRect();
  const need = Math.max(0, lr.bottom - br.top) + 16;
  box.style.setProperty('--plSelPad', Math.ceil(need) + 'px');
}
(function(){
  const bar = $('plSelBar'); if (!bar) return;
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => plSyncSelPad()).observe(bar);
  window.addEventListener('resize', () => plSyncSelPad());
  if (typeof MutationObserver === 'function') new MutationObserver(() => requestAnimationFrame(plSyncSelPad)).observe(document.body, {attributes: true, attributeFilter: ['class']});
})();
function openPlSelPop(anchor){
  const pop = $('plSelPop'); if (!pop) return;
  if (!pop.hidden){ pop.hidden = true; return; }
  const d = pl.data || {};
  pop.textContent = '';
  pop.appendChild(el('div', 'pspHead', '把 ' + pl.sel.size + ' 首加入…（打勾＝都已在裡面，再點移出）'));
  const opts = [];
  const fav = plSortedLists(d).find(plIsFavList);
  const selV = [...pl.sel];
  // 驗收第三批第 8 項：跟單首浮層同一套判斷（plMemberLists 會把標準音影片／歌單影片兩種 vid 都認）
  const memOf = selV.map(v => plMemberLists(d, v));
  const allIn = lst => { const id = lst ? plListId(lst) : ''; return !!id && memOf.length > 0 && memOf.every(m => m.has(id)); };
  opts.push({id: 'fav', title: '我的收藏', ico: 'heartOn', on: allIn(fav)});
  plAssignableLists(d).forEach(p => opts.push({id: plListId(p), title: p.title || plListId(p), ico: 'folder', on: allIn(p)}));
  const list = el('div', 'pspList');
  opts.forEach(o => {
    const b = el('button', 'pspItem' + (o.on ? ' on' : '')); b.type = 'button';
    b.setAttribute('role', 'menuitemcheckbox'); b.setAttribute('aria-checked', o.on ? 'true' : 'false');
    b.title = o.on ? '這幾首都已在〈' + o.title + '〉，再點＝移出' : '加入〈' + o.title + '〉';
    b.appendChild(el('span', 'pspChk', o.on ? '✓' : ''));
    const ic = ICO.node(o.ico); if (ic) b.appendChild(ic);
    b.appendChild(document.createTextNode(o.title));
    b.onclick = () => { pop.hidden = true; if (o.on) plSelRun(o.id === 'fav' ? 'unfav' : 'remove', o.id, o.title); else plSelRun('add', o.id, o.title); };
    list.appendChild(b);
  });
  pop.appendChild(list);
  const nr = el('div', 'pspNew');
  const inp = document.createElement('input');
  inp.type = 'text'; inp.maxLength = 30; inp.placeholder = '新分類名稱'; inp.setAttribute('aria-label', '新分類名稱');
  const ok = el('button', 'pspNewBtn', '建立並加入'); ok.type = 'button';
  const go = async () => {
    const t = inp.value.trim(); if (!t){ inp.focus(); return; }
    pop.hidden = true;
    const j = await plCategoryAction('create', {title: t});
    const nid = j && String(j.id || j.list_id || (j.category && (j.category.list_id || j.category.id)) || '');
    if (nid) plSelRun('add', nid, t);
  };
  ok.onclick = go;
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); go(); } if (e.key === 'Escape') pop.hidden = true; });
  nr.append(inp, ok);
  pop.appendChild(nr);
  const sb = $('plSelBar');
  pop.style.bottom = (sb && !sb.hidden ? Math.round(window.innerHeight - sb.getBoundingClientRect().top + 8) : 74) + 'px';   // 永遠浮在動作列上方（動作列又在底部播放條上方）   // 永遠浮在動作列上方，不蓋住按鈕
  pop.hidden = false;
}
async function plSelRun(op, listId, title){
  const vids = [...pl.sel];
  if (!vids.length) return;
  const d = pl.data || {};
  const lst = plFindList(d, listId);
  const nm = title || (lst && lst.title) || (listId === 'fav' ? '我的收藏' : '分類');
  if (op === 'unfav' && !(await siteConfirm('把選取的 ' + vids.length + ' 首從「我的收藏」移除？', {sub: '歌不會被刪掉，移錯了可以馬上按「復原」。', ok: '移除', danger: true}))) return;
  // 移出時連同一首歌的其他影片版本一起移（合併成一列的歌）
  const sendVids = op === 'add' ? vids : [...new Set(vids.flatMap(v => plSongVids(d, v)))].slice(0, 2000);
  const r = await plPost('/api/playlist/batch', {op, list_id: listId, vids: sendVids});
  if (!r.ok){ toast((r.j && r.j.error) || '整理失敗，請稍後再試', 2400, 'err'); return; }
  const n = (r.j && r.j.changed) || 0;
  pl.sel.clear(); pl.selAnchor = '';
  await plLoad();
  if (op === 'add') toast('已把 ' + vids.length + ' 首加入〈' + nm + '〉✓', 1800, 'now');
  else if (n) plShowUndo((op === 'unfav' ? '已從我的收藏移除 ' : '已移出〈' + nm + '〉 ') + n + ' 首');
  else toast('選取的歌本來就不在〈' + nm + '〉', 1800, 'now');
}
function renderPlArtistBar(baseRows){
  const bar = $('plArtistBar'); if (!bar) return;
  const artBtn = $('plArtPageBtn');
  const setArtBtn = name => {
    if (!artBtn) return;
    const a = String(name || '').trim();
    if (!a){ artBtn.hidden = true; artBtn.textContent = ''; artBtn.onclick = null; return; }
    artBtn.hidden = false;
    artBtn.textContent = a + '・熱門歌與專輯 ↗';
    artBtn.title = '查看「' + a + '」完整熱門歌與專輯';
    artBtn.onclick = e => { e.stopPropagation(); openArtistPage(a); };
  };
  const stats = plArtistStats(baseRows);
  if (stats.length < 2){
    if (pl.artist) pl.artist = '';
    pl.artistName = '';
    bar.hidden = true;
    bar.textContent = '';
    setArtBtn('');
    return;
  }
  if (pl.artist && !stats.some(s => s.key === pl.artist)) pl.artist = '';
  const curSt0 = pl.artist ? stats.find(s => s.key === pl.artist) : null;
  pl.artistName = (curSt0 && curSt0.name) ? curSt0.name : '';
  setArtBtn(pl.artistName);
  bar.hidden = false;
  bar.textContent = '';
  bar.appendChild(el('span', 'plArtLbl', '歌手：'));
  const allB = document.createElement('button');
  allB.type = 'button';
  allB.className = 'plMiniPill' + (!pl.artist ? ' on' : '');
  allB.textContent = '全部歌手';
  allB.onclick = () => { pl.artist = ''; renderPl(); };
  bar.appendChild(allB);
  const topN = 8;
  const shown = stats.slice(0, topN);
  if (pl.artist && !shown.some(s => s.key === pl.artist)){
    const curSt = stats.find(s => s.key === pl.artist);
    if (curSt) shown.push(curSt);
  }
  shown.forEach(st => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'plMiniPill' + (pl.artist === st.key ? ' on' : '');
    b.dataset.artist = st.key;
    b.appendChild(document.createTextNode(st.name + ' '));
    b.appendChild(el('span', 'pmCnt', '(' + st.count + ')'));
    b.onclick = () => { pl.artist = pl.artist === st.key ? '' : st.key; renderPl(); };
    bar.appendChild(b);
  });
  if (stats.length > topN){
    const sel = document.createElement('select');
    sel.className = 'plArtistMore';
    sel.setAttribute('aria-label', '更多歌手篩選');
    const o0 = document.createElement('option');
    o0.value = '';
    o0.textContent = '更多歌手 (' + (stats.length - topN) + ')';
    sel.appendChild(o0);
    stats.slice(topN).forEach(st => {
      const o = document.createElement('option');
      o.value = st.key;
      o.textContent = st.name + ' (' + st.count + ')';
      if (pl.artist === st.key) o.selected = true;
      sel.appendChild(o);
    });
    sel.onchange = () => { pl.artist = sel.value || ''; renderPl(); };
    bar.appendChild(sel);
  }
}
const DIFF_OPTS = [
  {key: '', label: '全部'},
  {key: 'easy', label: '好唱'},
  {key: 'medium', label: '適中'},
  {key: 'hard', label: '偏難'}
];
const DIFF_LABEL_MAP = {easy: '好唱', medium: '適中', hard: '偏難'};
function diffBadgeTitle(diff){
  if (!diff || typeof diff !== 'object') return '';
  const lvl = String(diff.level || '');
  const span = Number(diff.span);
  const shift = Number(diff.suggest_shift);
  let txt = '';
  if (isFinite(shift) && shift !== 0){
    txt = shift < 0
      ? ('高音較多（建議降 ' + Math.abs(Math.round(shift)) + ' 個半音更好唱）')
      : ('低音偏低（建議升 ' + Math.abs(Math.round(shift)) + ' 個半音更好唱）');
  } else if (lvl === 'easy'){
    txt = '與你的音域相符' + (isFinite(span) && span > 0 ? '（跨度 ' + Math.round(span) + ' 半音）' : '');
  } else if (lvl === 'medium'){
    txt = '音域大致適合，少數句子偏高或偏低' + (isFinite(span) && span > 0 ? '（跨度 ' + Math.round(span) + ' 半音）' : '');
  } else if (lvl === 'hard'){
    txt = '高音或跨度較具挑戰' + (isFinite(span) && span > 0 ? '（跨度 ' + Math.round(span) + ' 半音）' : '');
  }
  if (diff.personal === false){
    txt += (txt ? '；' : '') + '依歌曲客觀難度估算，測音域後會更準';
  }
  return txt;
}
function diffBadgeEl(diff){
  if (!diff || typeof diff !== 'object') return null;
  const lvl = String(diff.level || '');
  if (!DIFF_LABEL_MAP[lvl]) return null;
  const sp = el('span', 'diffBadge ' + lvl, String(diff.label || DIFF_LABEL_MAP[lvl]));
  sp.dataset.diff = lvl;
  const tip = diffBadgeTitle(diff);
  if (tip) sp.title = tip;
  return sp;
}
function plFilterByDiff(rows, diffKey){
  const dk = String(diffKey || '');
  if (!dk) return rows || [];
  return (rows || []).filter(it => it && it.diff && String(it.diff.level || '') === dk);
}
function renderPlDiffBar(){
  const bar = $('plDiffBar'); if (!bar) return;
  bar.textContent = '';
  bar.appendChild(el('span', 'plDiffLbl', '難易度：'));
  DIFF_OPTS.forEach(opt => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'plDiffPill' + (opt.key ? (' diff-' + opt.key) : '') + (pl.diff === opt.key ? ' on' : '');
    b.dataset.diff = opt.key;
    b.setAttribute('aria-pressed', pl.diff === opt.key ? 'true' : 'false');
    b.textContent = opt.label;
    b.onclick = () => { pl.diff = (pl.diff === opt.key && opt.key) ? '' : opt.key; renderPl(); };
    bar.appendChild(b);
  });
  const rBtn = document.createElement('button');
  rBtn.type = 'button';
  rBtn.id = 'plRangeBtn';
  const r = ui.userRange;
  const rTxt = (r && isNum(r.low) && isNum(r.comfort_high || r.high))
    ? ('測音域（' + name(r.low) + '–' + name(r.comfort_high != null ? r.comfort_high : r.high) + '）')
    : '測音域';
  rBtn.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" style="width:13px;height:13px;flex:none"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg><span>' + rTxt + '</span>';
  rBtn.title = '30 秒測我的舒適音域，自動標出好唱／適中／偏難';
  rBtn.onclick = () => openRangeModal();
  bar.appendChild(rBtn);
  const exBtn = document.createElement('button');
  exBtn.type = 'button';
  exBtn.id = 'plExportYtBtn';
  exBtn.className = 'plDiffPill';
  exBtn.style.marginLeft = '4px';
  exBtn.textContent = '↗ 匯出到 YouTube';
  exBtn.title = '把目前篩選出的歌單轉成 YouTube 清單連結，點開按「儲存到播放清單」即可同步進 YouTube Music';
  exBtn.onclick = () => openPlExportYt(exBtn);
  bar.appendChild(exBtn);
}
function openPlExportYt(anchorEl){
  const rows = pl.lastRenderedRows || [];
  const vids = [];
  const seen = new Set();
  rows.forEach((it, idx) => {
    const v = String((it && it.vid) || '').trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(v) && !seen.has(v)){ seen.add(v); vids.push(v); }
  });
  if (!vids.length){ toast('目前清單裡沒有可匯出的歌曲', 2000, 'now'); return; }
  const pop = $('favCatPop'); if (!pop) return;
  closeFloats();
  pop.textContent = '';
  const head = el('div', 'fcpHead');
  const hTxt = el('div');
  hTxt.append(
    el('div', 'fcpTitle', '匯出到 YouTube / YT Music（共 ' + vids.length + ' 首）'),
    el('div', 'fcpSub', '打開連結後點右上角「儲存到播放清單」，YT Music 會自動同步')
  );
  const cls = el('button', 'fcpClose', '✕');
  cls.type = 'button'; cls.title = '關閉'; cls.setAttribute('aria-label', '關閉');
  cls.onclick = () => closeFloats();
  head.append(hTxt, cls);
  pop.appendChild(head);
  const listBox = el('div', 'fcpList');
  for (let i = 0; i < vids.length; i += 50){
    const chunk = vids.slice(i, i + 50);
    const url = 'https://www.youtube.com/watch_videos?video_ids=' + chunk.join(',');
    const batchLbl = vids.length <= 50 ? ('全部 ' + chunk.length + ' 首') : ('第 ' + (Math.floor(i / 50) + 1) + ' 批（' + (i + 1) + '–' + (i + chunk.length) + ' 首）');
    const row = el('div', 'fcpItem');
    row.style.justifyContent = 'space-between';
    row.appendChild(el('span', 'fcpName', batchLbl));
    const acts = el('span');
    acts.style.cssText = 'display:inline-flex;gap:5px;flex:none';
    const openB = el('button', null, '打開 YT');
    openB.type = 'button';
    openB.style.cssText = 'min-height:28px;padding:2px 9px;font-size:12px;border-radius:7px;border:1px solid var(--accent);background:rgba(125,156,255,.18);color:#eef3ff;cursor:pointer;font-weight:700';
    openB.onclick = () => { try { window.open(url, '_blank', 'noopener'); } catch(e){ location.href = url; } };
    const cpB = el('button', null, '複製');
    cpB.type = 'button';
    cpB.style.cssText = 'min-height:28px;padding:2px 8px;font-size:12px;border-radius:7px;cursor:pointer';
    cpB.onclick = async () => {
      try { await navigator.clipboard.writeText(url); toast('已複製第 ' + (Math.floor(i / 50) + 1) + ' 批 YouTube 連結 ✓', 1800, 'now'); }
      catch(e){ prompt('複製這串連結到瀏覽器打開：', url); }
    };
    acts.append(openB, cpB);
    row.appendChild(acts);
    listBox.appendChild(row);
  }
  pop.appendChild(listBox);
  pop.hidden = false;
  const r = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : {bottom: 80, left: 20, top: 80};
  const pw = Math.min(340, window.innerWidth - 16);
  let left = Math.min(r.left, window.innerWidth - pw - 8);
  if (left < 8) left = 8;
  let top = r.bottom + 6;
  if (top + 260 > window.innerHeight - 10) top = Math.max(8, r.top - 260);
  pop.style.left = Math.round(left) + 'px';
  pop.style.top = Math.round(top) + 'px';
}
// 12-18 評審：同一份清單（分類／篩選都沒換）重畫時，列表捲動位置要留住（以前每次重畫都跳回最上面，打開「加入分類」時畫面自己亂捲）
function plViewKey(){ return [pl.list, pl.filt, pl.diff, pl.artist, pl.search, pl.sortMode, pl.selMode ? 1 : 0].join('|'); }
function renderPl(){
  const box0 = $('plList'), key = plViewKey();
  const keep = (box0 && pl._scrollKey === key && !$('plView').hidden) ? box0.scrollTop : 0;
  renderPlImpl();
  pl._scrollKey = key;
  const box = $('plList');
  if (keep > 0 && box){
    for (let i = 0; i < 60 && box._plLoadMore && box.scrollHeight < keep + box.clientHeight; i++){ const h = box.scrollHeight; box._plLoadMore(); if (box.scrollHeight === h) break; }
    box.scrollTop = keep;
  }
}
function renderPlImpl(){
  const d = pl.data || {}, sel = $('plSel');
  const ps = plSortedLists(d);
  if (pl.selList !== pl.list){
    pl.sel.clear(); pl.selAnchor = ''; pl.selList = pl.list;   // 換分類＝清掉勾選，免得動到看不到的歌
    // 換分類＝清掉「搜尋這個歌單」（12-18 愛聽音樂的人複評：新建的空分類顯示上一次留下的「找不到包含…」）
    if (pl.search){ pl.search = ''; if ($('plSearchInp')) $('plSearchInp').value = ''; if ($('plSearchClr')) $('plSearchClr').hidden = true; }
  }
  pl.lastRenderedRows = [];
  renderPlSelBar();
  renderPlCatMgr();
  if (sel){
    sel.textContent = '';
    sel.appendChild(new Option('全部歌單（' + plAllCount(d) + ' 首，重複的只列一次）', ''));
    ps.forEach(p => sel.appendChild(new Option((p.title || plListId(p)) + '（' + plListItemCount(p) + ' 首）', plListId(p))));
    sel.value = pl.list;
  }
  renderPlCatBar();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();   // 左欄跟著亮目前選的分類
  const baseAll = plRowsFor(d, pl.list);
  const hasKo = baseAll.some(it => plItemLang(it) === 'ko');
  const koBtn = $('plFilt') ? $('plFilt').querySelector('button[data-f="ko"]') : null;
  if (koBtn){
    koBtn.hidden = !hasKo;
    if (!hasKo && pl.filt === 'ko') pl.filt = 'all';
  }
  [...$('plFilt').querySelectorAll('button')].forEach(b => { b.classList.toggle('on', b.dataset.f === pl.filt); b.setAttribute('aria-pressed', b.dataset.f === pl.filt ? 'true' : 'false'); });
  renderPlDiffBar();
  renderPlProg();
  const box = $('plList'); box.textContent = '';
  if (!ps.length && !(d.items || []).length){
    renderPlArtistBar([]);
    $('plCount').textContent = '';
    const fn0 = $('plFiltNotice'); if (fn0){ fn0.hidden = true; fn0.style.display = 'none'; fn0.textContent = ''; }
    box.appendChild(el('p', 'small', pl.data ? '還沒有歌單。把 YouTube、YouTube Music 或 Spotify 的公開歌單連結貼在上面，按「匯入」。' : '讀取中…'));
    return;
  }
  const base = plDedupRows(plRowsFor(d, pl.list), d);
  renderPlArtistBar(base);
  const artistFiltered = plFilterByArtist(base, pl.artist);
  const diffFiltered = plFilterByDiff(artistFiltered, pl.diff);
  const qPl = String(pl.search || '').trim().toLowerCase();
  const searchFiltered = qPl ? diffFiltered.filter(it => textMatchesQuery([it.song, it.artist, it.title, it.channel], qPl)) : diffFiltered;
  const canReorder = plCanReorder(d, pl.list) && !pl.artist && !pl.diff && !qPl && pl.sortMode !== 'album';
  const filtered = plFilter(searchFiltered, pl.filt);
  const _alBtn = $('plAlbumSortBtn');
  if (_alBtn){
    _alBtn.classList.toggle('on', pl.sortMode === 'album');
    _alBtn.setAttribute('aria-pressed', pl.sortMode === 'album' ? 'true' : 'false');
  }
  if (pl.sortMode === 'album' && pl.artistName){
    plEnsureArtistAlbumMap(pl.artistName);
  }
  const rows = pl.sortMode === 'album'
    ? plSortByAlbum(filtered, pl.artistName)
    : (canReorder ? filtered : plSort(filtered));
  pl.lastRenderedRows = rows;
  renderPlSelBar();
  const curListObj = plFindList(d, pl.list);
  $('plCount').textContent = (!pl.loaded && ktv.server) ? '' : rows.length + ' 首' + (rows.length !== base.length ? (' / 共 ' + base.length + ' 首') : '');
  $('plCount').title = canReorder && rows.length >= 2 ? '可拖曳排序或拖到上方分類' : '可拖曳歌曲到上方分類';
  if (typeof syncPlFiltNotice === 'function') syncPlFiltNotice(rows.length, base.length);
  if (typeof syncPlFiltBtn === 'function') syncPlFiltBtn();
  if (typeof syncPlViewMode === 'function') syncPlViewMode();
  if (!rows.length){
    const emptyCat = !qPl && !pl.diff && !pl.artist && pl.filt !== 'fail' && pl.filt !== 'ok' && !!pl.list && !plRowsFor(d, pl.list).length;
    if (emptyCat){   // 剛建好的空分類：說清楚怎麼把歌加進來（不是「找不到」）
      const p = el('p', 'small plEmptyCat', '這個分類還沒有歌。到「全部」或其他分類，按歌曲右邊的「＋」把歌加進來。');
      const go = btn('到「全部」找歌', () => { pl.list = ''; pl.artist = ''; openPlCatForm(''); renderPl(); }, 'plEmptyGo');
      box.append(p, go); return;
    }
    box.appendChild(el('p', 'small', qPl ? ('歌單裡找不到包含「' + String(pl.search).trim() + '」的歌。') : pl.diff ? ('目前沒有「' + (DIFF_LABEL_MAP[pl.diff] || pl.diff) + '」的歌。') : pl.filt === 'fail' ? '沒有沒做成的歌。' : pl.filt === 'ok' ? '還沒有做好的歌，按「開始預備」。' : '這個分類裡還沒有歌。')); return;
  }
  const by = {}; (d.items || []).forEach(it => { if (it && it.vid) by[it.vid] = it; });
  const customIds = new Set(plCustomLists(d).map(plListId));
  const frag = document.createDocumentFragment();
  let lastAlbumGrp = null;
  const albumCounts = pl.sortMode === 'album' ? (() => {
    const m = new Map();
    rows.forEach(r => { const a = plAlbumOf(r, pl.artistName) || '其他／單曲'; m.set(a, (m.get(a) || 0) + 1); });
    return m;
  })() : null;
  const getPlGridCols = () => {
    if (!box.classList.contains('plGridMode')) return 1;
    if (typeof window !== 'undefined' && window.innerWidth <= 700) return 2;
    return calcGridCols(box, 154, 16);
  };
  const getPlBatchSize = () => {
    const cols = getPlGridCols();
    if (cols <= 1) return 54;
    return Math.max(cols * 4, Math.ceil(48 / cols) * cols);
  };
  let plRendered = 0;
  const buildPlRow = (it, idx) => {
    const out = document.createDocumentFragment();
    if (pl.sortMode === 'album'){
      const grp = plAlbumOf(it, pl.artistName) || '其他／單曲';
      if (grp !== lastAlbumGrp){
        lastAlbumGrp = grp;
        const hd = el('div', 'plAlbumHead');
        hd.append(el('span', 'plAlbumName', grp === '其他／單曲' ? grp : ('《' + grp + '》')), el('span', 'plAlbumCnt', (albumCounts.get(grp) || 0) + ' 首'));
        out.appendChild(hd);
      }
    }
    const s = plStatus(it);
    const isLangSkip = it.status === 'skipped' && (it.skip_kind === 'japanese' || it.skip_kind === 'not_chinese');
    const isDimmed = it.status === 'skipped' && it.skip_kind === 'unavailable';
    const selOn = !!pl.selMode;
    const isSel = selOn && pl.sel.has(String(it.vid || ''));
    const row = el('div', 'plRow hasGrip' + (isDimmed ? ' skip' : '') + (it.vid && it.vid === ktv.videoId ? ' playing' : '') + (selOn ? ' selMode' : '') + (isSel ? ' sel' : ''));
    row.draggable = !selOn;
    row.dataset.vid = String(it.vid || '');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;

    const grip = el('span', 'plGrip');
    grip.title = canReorder ? '拖曳排序或拖到上方分類' : '拖曳到上方分類';
    const gIco = ICO.node('grip'); if (gIco) grip.appendChild(gIco);

    const left = el('div', 'plRowMain');
    const isPlayingRow = !!(it.vid && ktv.videoId && it.vid === ktv.videoId);
    if (it.vid){
      const sleeve = el('span', 'plSleeve');
      const covWrap = el('span', 'plCovWrap');
      const cov = document.createElement('img');
      cov.className = 'plCov'; cov.alt = ''; cov.loading = (idx < 24) ? 'eager' : 'lazy';
      cov.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(it.vid) + '/mqdefault.jpg';
      cov.onerror = () => { cov.style.visibility = 'hidden'; };
      covWrap.appendChild(cov);
      if (isPlayingRow){
        const ov = el('span', 'lmQEqOv'); ov.setAttribute('aria-hidden', 'true');
        const eq = el('span', 'lmQEq'); eq.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
        ov.appendChild(eq); covWrap.appendChild(ov);
      }
      sleeve.appendChild(covWrap);
      left.appendChild(sleeve);
    }
    const titleWrap = el('div', 'plTxtWrap');
    titleWrap.append(el('span', 'pt', it.song || it.title || it.vid));
    const aTxt = String(it.artist || it.channel || '').trim();
    if (aTxt){ titleWrap.append(makeArtistEl('pa', aTxt)); }
    left.appendChild(titleWrap);

    const rangeTxt = (Array.isArray(it.range) && it.range.length === 2) ? (it.range[0] + '–' + it.range[1]) : '';
    const tagWrap = el('span', 'plRowTags');
    const db = diffBadgeEl(it.diff);
    if (db){
      const lbl = DIFF_LABEL_MAP[String((it.diff && it.diff.level) || '')] || db.textContent;
      db.setAttribute('aria-label', lbl);
      db.title = (lbl ? lbl + ' · ' : '') + (rangeTxt ? ('音域 ' + rangeTxt + ' · ') : '') + (db.title || '');
      tagWrap.appendChild(db);
    }
    // 已做好標準音與正常的日／英／韓歌曲都屬常態，不重複掛醜膠囊；只在處理中／沒做成／影片失效時顯示低調狀態
    if (s.cls !== 'ok' && !isLangSkip && s.cls !== 'wait'){
      tagWrap.appendChild(el('span', 'plTag ' + s.cls, s.txt));
    }
    if (it.dur && isFinite(it.dur) && typeof mmss === 'function'){
      tagWrap.appendChild(el('span', 'plRowDur', mmss(it.dur)));
    }

    const mem = plMemberLists(d, it.vid);
    const hasCustom = [...mem].some(id => customIds.has(id));
    const isFav = !!(ui.favVids && ui.favVids.has(String(it.vid || ''))) || mem.has('fav');
    const actWrap = el('span', 'plRowActs');
    // 按鈕旁邊的空隙也不要變成「播這首」（複評：點偏一點就開播）
    actWrap.addEventListener('click', e => e.stopPropagation());
    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'plFavBtn' + (isFav ? ' on' : '');
    favBtn.title = isFav ? '已加入我的收藏（再點取消）' : '加入我的收藏';
    favBtn.setAttribute('aria-label', (isFav ? '取消收藏〈' : '收藏〈') + (it.song || it.title || it.vid) + '〉');
    favBtn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
    ICO.set(favBtn, isFav ? 'heartOn' : 'heart', '');
    favBtn.addEventListener('click', e => {
      e.stopPropagation();
      toggleSongFav(it, favBtn);
    });
    const addPlBtn = document.createElement('button');
    addPlBtn.type = 'button';
    addPlBtn.className = 'plMoreBtn' + (hasCustom ? ' hasCat' : '');
    addPlBtn.textContent = '＋';
    addPlBtn.title = '加入其他分類或新建分類';
    addPlBtn.setAttribute('aria-label', '加入分類〈' + (it.song || it.title || it.vid) + '〉');
    addPlBtn.addEventListener('click', e => {
      e.stopPropagation();
      openFavCatPop(addPlBtn, {
        vid: String(it.vid || ''),
        song: it.song || it.title || '',
        artist: it.artist || it.channel || '',
        album: it.album || '',
        title: it.title || it.song || '',
        dur: it.dur != null ? it.dur : null
      });
    });
    // 「⋯ 更多」：排在下一首等進階動作
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'plMoreBtn';
    moreBtn.textContent = '⋯';
    moreBtn.title = '更多動作（排在下一首、移出分類）';
    moreBtn.setAttribute('aria-label', '更多動作〈' + (it.song || it.title || it.vid) + '〉');
    moreBtn.setAttribute('aria-haspopup', 'menu');
    moreBtn.addEventListener('click', e => {
      e.stopPropagation();
      openPlRowMore(moreBtn, it);
    });
    actWrap.append(favBtn, addPlBtn, moreBtn);
    if (pl.list === '__recent__'){
      const rmRec = document.createElement('button');
      rmRec.type = 'button';
      rmRec.className = 'plNextBtn';
      rmRec.textContent = '✕';
      rmRec.title = '從最近播放移除這首';
      rmRec.setAttribute('aria-label', '從最近播放移除〈' + (it.song || it.title || it.vid) + '〉');
      rmRec.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof removePlayHistoryItem === 'function') removePlayHistoryItem(it.vid, it.song || it.title || '');
      });
      actWrap.appendChild(rmRec);
    }

    if (selOn){
      const chk = el('span', 'plChk');
      chk.setAttribute('role', 'checkbox');
      chk.setAttribute('aria-checked', isSel ? 'true' : 'false');
      chk.setAttribute('aria-label', '選取〈' + (it.song || it.title || it.vid) + '〉');
      row.append(chk, left, tagWrap);
    } else {
      row.append(grip, left, tagWrap, actWrap);
    }

    // 技術音域碼（如 D#3–G4）收入 tooltip，畫面減噪；僅異常說明（重複／失效原因）直接顯示
    const tipParts = [];
    if (rangeTxt) tipParts.push('音域 ' + rangeTxt);
    if (it.notes > 0 && it.solid != null) tipParts.push('標準音就緒 ' + Math.round(100 * it.solid / it.notes) + '%');
    if (tipParts.length) row.title = tipParts.join(' · ');
    const meta = [];
    if (it.status === 'skipped' && it.skip_kind === 'duplicate' && it.dup_of && by[it.dup_of]) meta.push('同〈' + (by[it.dup_of].song || by[it.dup_of].title) + '〉');
    else if (s.cls === 'skip' && s.why && !isLangSkip) meta.push(s.why);
    if (meta.length){
      titleWrap.appendChild(el('span', 'pm', meta.join(' · ')));
    }
    const cw = plConfirmWhy(it);
    if (cw && pl.open[it.vid]) row.appendChild(el('span', 'plWhy', cw));

    const activateRow = e => {
      if (pl.selMode){ plSelToggle(String(it.vid || ''), !!(e && e.shiftKey)); return; }   // 選取模式：點一列＝勾／取消（Shift＝連選）
      // 驗收第三批第 11 項：點在右邊愛心／⋯ 那一區（含按鈕旁 8px）一律不播歌；就算畫面還沒重畫、命中判定偏到整列也一樣
      if (e && e.type === 'click' && isFinite(e.clientX) && actWrap.isConnected){
        const ar = actWrap.getBoundingClientRect();
        if (ar.width && e.clientX >= ar.left - 8 && e.clientX <= ar.right + 8 && e.clientY >= ar.top - 8 && e.clientY <= ar.bottom + 8){
          const mb = e.clientX >= moreBtn.getBoundingClientRect().left - 8 ? moreBtn : favBtn;
          if (mb === moreBtn) setTimeout(() => openPlRowMore(moreBtn, it), 0);   // 等「點別處就收起」的全域處理跑完再開
          else toggleSongFav(it, favBtn);
          return;
        }
      }
      if (cw && !pl.open[it.vid]){ pl.open[it.vid] = true; renderPl(); return; }   // 沒做成／跳過：第一次點＝看原因（不載入、不下載）
      if (it.vid && String(it.vid) === String(ktv.videoId || '') && typeof lmTogglePlay === 'function'){
        lmTogglePlay();
        return;
      }
      plPick(it, by);
    };
    row.addEventListener('click', activateRow);
    row.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); activateRow(e); }
    });

    row.addEventListener('contextmenu', e => {
      if (pl.selMode) return;
      e.preventDefault();
      openFavCatPop(row, it, {x: e.clientX, y: e.clientY});
    });
    row.addEventListener('dragstart', e => {
      pl.dragVid = String(it.vid || '');
      pl.dragSong = {vid: it.vid, song: it.song || it.title || '', artist: it.artist || it.channel || '', title: it.title || it.song || '', dur: it.dur || null};
      row.classList.add('dragging');
      if ($('plCatBar')) $('plCatBar').classList.add('dragActive');
      if (e.dataTransfer){
        e.dataTransfer.effectAllowed = 'copyMove';
        e.dataTransfer.setData('text/plain', pl.dragVid);
      }
    });
    row.addEventListener('dragend', () => clearPlDragUI());
    if (canReorder){
      row.addEventListener('dragover', e => {
        if (!pl.dragVid || pl.dragVid === String(it.vid)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        const r = row.getBoundingClientRect();
        const before = (e.clientY - r.top) < (r.height / 2);
        row.classList.toggle('dropBefore', before);
        row.classList.toggle('dropAfter', !before);
      });
      row.addEventListener('dragleave', () => { row.classList.remove('dropBefore', 'dropAfter'); });
      row.addEventListener('drop', async e => {
        e.preventDefault();
        const before = row.classList.contains('dropBefore');
        row.classList.remove('dropBefore', 'dropAfter');
        const fromVid = pl.dragVid || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
        const toVid = String(it.vid || '');
        clearPlDragUI();
        if (!fromVid || !toVid || fromVid === toVid) return;
        const fullRows = plRowsFor(d, pl.list);
        const vids = fullRows.map(x => String(x.vid || '')).filter(Boolean);
        const fi = vids.indexOf(fromVid), ti = vids.indexOf(toVid);
        if (fi < 0 || ti < 0) return;
        vids.splice(fi, 1);
        const ni = vids.indexOf(toVid);
        vids.splice(before ? ni : ni + 1, 0, fromVid);
        await plReorderList(pl.list, vids);
      });
    }
    out.appendChild(row);
    return out;
  };
  const appendPlBatch = targetEnd => {
    const cols = getPlGridCols();
    let end = typeof targetEnd === 'number'
      ? Math.min(rows.length, targetEnd)
      : Math.min(rows.length, plRendered + getPlBatchSize());
    if (cols > 1 && pl.sortMode !== 'album' && end < rows.length && (end % cols) !== 0){
      end = Math.min(rows.length, Math.ceil(end / cols) * cols);
    }
    const bf = document.createDocumentFragment();
    for (let idx = plRendered; idx < end; idx++) bf.appendChild(buildPlRow(rows[idx], idx));
    plRendered = end;
    return bf;
  };
  frag.appendChild(appendPlBatch());
  box.appendChild(frag);
  const plScrollHost = $('plView') || window;
  if (plRendered < rows.length){
    const moreBtn = el('button', 'plLoadMoreBtn', '顯示更多歌曲（還有 ' + (rows.length - plRendered) + ' 首）');
    moreBtn.type = 'button';
    const syncMoreBtn = () => {
      if (plRendered < rows.length){
        moreBtn.textContent = '顯示更多歌曲（還有 ' + (rows.length - plRendered) + ' 首）';
      } else {
        moreBtn.remove();
        box._plLoadMore = null;
        box._plSnapGrid = null;
      }
    };
    const loadMorePl = () => {
      if (!moreBtn.isConnected) return;
      const bf = appendPlBatch();
      box.insertBefore(bf, moreBtn);
      syncMoreBtn();
    };
    const snapPlGrid = () => {
      if (!moreBtn.isConnected || pl.sortMode === 'album' || plRendered >= rows.length) return;
      const cols = getPlGridCols();
      if (cols <= 1) return;
      const rem = plRendered % cols;
      if (rem === 0) return;
      const bf = appendPlBatch(plRendered + (cols - rem));
      box.insertBefore(bf, moreBtn);
      syncMoreBtn();
    };
    moreBtn.onclick = loadMorePl;
    box.appendChild(moreBtn);
    box._plLoadMore = loadMorePl;
    box._plSnapGrid = snapPlGrid;
    if (!plScrollHost._plScrollMoreBound){
      plScrollHost._plScrollMoreBound = true;
      const onScrollPl = () => {
        const b = $('plList');
        if (!b || !b._plLoadMore) return;
        const pv = $('plView');
        if (!pv || pv.hidden) return;
        const listScrollable = b.scrollHeight > b.clientHeight + 20;
        const nearBot = listScrollable
          ? (b.scrollTop + b.clientHeight >= b.scrollHeight - 420)
          : ((plScrollHost === window)
            ? (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 420)
            : (pv.scrollTop + pv.clientHeight >= pv.scrollHeight - 420));
        if (nearBot) b._plLoadMore();
      };
      box.addEventListener('scroll', onScrollPl, { passive: true });
      plScrollHost.addEventListener('scroll', onScrollPl, { passive: true });
      window.addEventListener('scroll', onScrollPl, { passive: true });
    }
  } else {
    box._plLoadMore = null;
    box._plSnapGrid = null;
  }
}
// E7（RE4 N12）：點下去會直接下載、要先說明一次的列 → 說明文字；不用說明的回 ''（純函式）
// 沒做成：原因；跳過（日文／不是中文歌／同名不同歌手…）：沒有預備，不會自動下載。拼音、伴奏、不能看、重複、已經有標準音不在這裡
function plConfirmWhy(it){
  if (!it) return '';
  const ext = typeof isExtFriend === 'function' && isExtFriend();
  if (it.status === 'failed') return '原因：' + (it.error || '沒有留下原因') + (ext ? '（再點一次就先載入歌和歌詞，按「開始唱」後才下載並計算額度）' : '（再點一次就直接載入試試）');
  if (it.status !== 'skipped') return '';
  const k = it.skip_kind;
  if (['has_melody', 'duplicate', 'pinyin', 'unavailable', 'variant', 'japanese', 'not_chinese'].includes(k)) return '';
  return '這首' + (PL_SKIP[k] ? '是「' + PL_SKIP[k] + '」' : '跳過了') + '，沒有預備，點了不會自動下載。再點一次就' + (ext ? '先載入這首歌和歌詞，按「開始唱」後才開始下載原唱抓標準音並計算額度（大約 1～2 分鐘）。' : '直接載入試試（會開始下載原唱、抓標準音，大約 1～2 分鐘）。');
}
function syncPlPlayingRow(vid){
  const list = $('plList'); if (!list) return;
  const v = String(vid != null ? vid : (ktv.videoId || '')).replace(/"/g, '');
  [...list.querySelectorAll('.plRow.playing')].forEach(r => {
    r.classList.remove('playing');
    const oldOv = r.querySelector('.lmQEqOv');
    if (oldOv) oldOv.remove();
  });
  if (!v) return;
  const hit = list.querySelector('.plRow[data-vid="' + v + '"]');
  if (hit){
    hit.classList.add('playing');
    const cw = hit.querySelector('.plCovWrap');
    if (cw && !cw.querySelector('.lmQEqOv')){
      const ov = el('span', 'lmQEqOv'); ov.setAttribute('aria-hidden', 'true');
      const eq = el('span', 'lmQEq'); eq.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
      ov.appendChild(eq); cw.appendChild(ov);
    }
  }
}
// 歌單頁「從第一首播」：照目前畫面上的順序（含篩選）找第一首能播的，跟點那一列完全一樣
function plPlayFirstRow(){
  const d = pl.data || {}, by = {};
  (d.items || []).forEach(x => { if (x && x.vid) by[x.vid] = x; });
  for (const it of (pl.lastRenderedRows || [])){
    const t = plTarget(it, by);
    if (t && !t.msg && t.vid){ plPick(it, by); return true; }
  }
  toast('這個歌單裡還沒有能播的歌', 1800, 'now');
  return false;
}
function plPick(it, by){
  const t = plTarget(it, by);
  if (t.msg){ toast(t.msg, 8000); return; }
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能播歌。', 8000); return; }
  clearTimeout(pl.timer);
  ui.quickQueue = null;
  // 同步歌單頁當下的分類／歌手／難易度篩選到連播佇列，播完自然接著播同篩選的下一首
  ui.plCatFilter = String(pl.list || '');
  ui.plArtistFilter = String(pl.artist || '');
  ui.plArtistName = (pl.artist && t.artist) ? String(t.artist) : '';
  ui.plDiffFilter = String(pl.diff || '');
  ui.backTo = 'pl';
  ui.listenAutoPlay = true;
  // 驗收第三批第 5 項：待播＝歌單頁現在看到的清單（含「中文／日文…」篩選），不再混進篩掉的歌
  ui.plPageQueue = null;
  if (pl.filt && pl.filt !== 'all' && Array.isArray(pl.lastRenderedRows) && pl.lastRenderedRows.length){
    const byv = {}; ((pl.data && pl.data.items) || []).forEach(x => { if (x && x.vid) byv[x.vid] = x; });
    const qi = [];
    pl.lastRenderedRows.forEach(x => { const tt = plTarget(x, byv); if (tt && !tt.msg && tt.vid) qi.push({vid: tt.vid, song: tt.song, artist: tt.artist, title: tt.title, dur: tt.dur, channel: tt.channel, mode: 'orig', diff: x.diff || null}); });
    const fb = $('plFilt') && $('plFilt').querySelector('button[data-f="' + pl.filt + '"]');
    const fl = fb ? fb.textContent.trim() : '';
    const items = dedupQuickItems(qi);
    if (items.length) ui.plPageQueue = {source: 'playlist', listId: String(pl.list || ''), label: activePlFilterLabel(pl.data, pl.list, pl.artist, pl.diff).replace(/^我的歌單$/, '全部歌單') + (fl ? '・' + fl : ''), items};
  }
  // 電腦版留在歌單頁原地開播（既不硬切進聽歌模式，也不硬切進練唱畫面；想切時點頂部「練歌」或「聽歌」即可）
  const stayInPl = !narrow() && ui.other && $('plView') && !$('plView').hidden;
  // 留在歌單頁時頂列搜尋框不填歌名（不像搜過一樣）；載歌只看 ktv.searchSong
  $('kSong').value = stayInPl ? '' : t.song; $('kArtist').value = t.artist || ''; setVersionUI('orig');
  if (typeof sugSyncClearBtn === 'function') sugSyncClearBtn();
  ktv.searchSong = t.song; ktv.searchArtist = t.artist || ''; ktv.searchLrc = null; ktv.searchWl = null; ktv.results = [];
  if (stayInPl) syncPlPlayingRow(t.vid);
  pickVersion({id: t.vid, title: t.title, duration: t.dur, channel: t.channel}, 'orig', stayInPl ? { keepView: true } : undefined);
}
async function plPost(path, body){
  try {
    const r = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body || {})});
    let j = null; try { j = await r.json(); } catch(e){}
    return {ok: r.ok, code: r.status, j: j || {}};
  } catch(e){ return {ok: false, code: 0, j: {error: '連不到練唱小幫手（沒開？）'}}; }
}
async function plImport(){
  const url = $('plUrl').value.trim();
  if (!url){ plMsg('先貼上歌單連結。', true); $('plUrl').focus(); return; }
  $('plImp').disabled = true; plMsg('讀取歌單中…（一個歌單約 10～30 秒）');
  const r = await plPost('/api/playlist/import', {url});
  $('plImp').disabled = false;
  if (r.code === 409){ plMsg('正在預備中，等一下再匯入（或先按「暫停」，做完目前這首就停）。', true); renderPlProg(); return; }
  if (!r.ok){ plMsg(r.j.error || '讀不到這個歌單。', true); renderPlProg(); return; }
  plApplyServerData(r.j); $('plUrl').value = '';
  const sm = r.j.summary || plSummaryOf(r.j);
  plMsg('匯入好了：共 ' + (sm.total || 0) + ' 首（中文 ' + (sm.chinese || 0) + ' 首）。按「開始預備」先把標準音做好。');
  const st = await fetchJSON('/api/playlist/status'); if (st) pl.status = st;
  renderPl(); renderFavBtn();
}
async function plStart(retry){
  const r = await plPost('/api/playlist/prepare', retry ? {retry_failed: true} : {});
  if (r.code === 409){ plMsg(r.j.error || '還沒有匯入歌單。', true); return; }
  if (!r.ok){ plMsg(r.j.error || '開始不了。', true); return; }
  pl.status = r.j; plMsg(r.j.started === false ? '本來就在預備了。' : '開始預備了，在背景做，畫面可以關掉。');
  renderPlProg(); plPoll();
}
async function plStop(){
  const r = await plPost('/api/playlist/stop', {});
  if (!r.ok){ plMsg(r.j.error || '停不了。', true); return; }
  pl.status = Object.assign({}, pl.status || {}, r.j); plMsg('做完目前這首就暫停。'); renderPlProg();
}

// =====================================================================
// 一鍵收藏（♡/♥）、同清單快速切歌（⏮/⏭）、首頁熱門榜（🔥/✨）
// =====================================================================
function syncFavVidsFromPlaylist(d){
  if (!d || typeof d !== 'object') return;
  const s = new Set();
  for (const it of (d.items || [])){
    if (!it) continue;
    const lsts = Array.isArray(it.lists) ? it.lists : [];
    const srcs = Array.isArray(it.sources) ? it.sources : [];
    // 愛心只代表「我的收藏 (fav)」，不再把匯入歌單（超扯超扯／老歌）誤判成已按愛心
    if (!lsts.includes('fav') && !srcs.includes('fav')) continue;
    if (it.vid) s.add(String(it.vid));
    const mv = plMelVid(it.melody_file);
    if (mv && mv[1]) s.add(String(mv[1]));
  }
  ui.favVids = s;
  ui.favLoaded = true;
}
async function ensureFavLoaded(){
  if (!ktv.server || ui.favLoaded || ui._favLoading) return;
  ui._favLoading = true;
  try {
    const d = await fetchJSON('/api/playlist');
    if (d){
      plApplyServerData(d);
      plRefreshAllViews();
    }
  } finally {
    ui._favLoading = false;
  }
}
function renderFavBtn(){
  if (typeof syncRailCtrl === 'function') syncRailCtrl();
  const b = $('favBtn'), grp = $('favGrp'), catBtn = $('favCatBtn');
  if (!b) return;
  const inEmpty = ui.state === 'empty';
  const recNow = !!(ktv.rec || ui.state === 'singing');
  const show = !inEmpty && !ui.other && !!ktv.videoId && !recNow;
  if (grp) grp.hidden = !show;
  b.hidden = !show;
  if (catBtn) catBtn.hidden = !show;
  const vid = ktv.videoId ? String(ktv.videoId) : '';
  const on = !!(vid && ui.favVids && ui.favVids.has(vid));
  const lb = $('lmFavBtn');
  if (lb){
    ICO.set(lb, on ? 'heartOn' : 'heart', '');
    lb.classList.toggle('on', on);
    lb.setAttribute('aria-pressed', on ? 'true' : 'false');
    lb.title = on ? '已收藏到我的收藏（再點取消）' : '加入我的收藏';
  }
  if (!show){
    // 只有從「這首歌」的分類鈕打開的浮層才跟著收；首頁／歌單列打開的不要動（12-18 評審：手機首頁勾一個分類浮層就自己關掉）
    if ($('favCatPop') && !$('favCatPop').hidden && !ui.other && catBtn && catBtn.getAttribute('aria-expanded') === 'true'){
      $('favCatPop').hidden = true;
      if (catBtn) catBtn.setAttribute('aria-expanded', 'false');
    }
    return;
  }
  ICO.set(b, on ? 'heartOn' : 'heart', '');
  b.classList.toggle('on', on);
  if (grp) grp.classList.toggle('on', on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  b.title = on ? '已收藏到我的收藏（再點取消）' : '加入我的收藏';
  if (catBtn){
    const customIds = new Set(plAssignableLists(pl.data).map(plListId));
    const mem = plMemberLists(pl.data, vid);
    const hasCat = [...mem].some(id => customIds.has(id));
    catBtn.classList.toggle('hasCat', hasCat);
    catBtn.title = hasCat ? '已加入分類（點此調整）' : '加入歌單分類';
  }
}
// ---- 歌單分類浮層（#favCatPop：歌曲頁 #favCatBtn 與歌單頁右側分類鈕共用） ----
let favCatTarget = null;
// 歌單列「⋯」小選單：加入分類…／排在下一首播放
function closePlRowMore(){ const m = $('plRowMore'); if (m) m.hidden = true; }
function openPlRowMore(anchorEl, it){
  let m = $('plRowMore');
  const wasFor = m && !m.hidden && m.dataset.vid === String(it.vid || '');
  closeFloats(); closePlRowMore();
  if (wasFor) return;
  if (!m){
    m = document.createElement('div'); m.id = 'plRowMore'; m.setAttribute('role', 'menu'); m.hidden = true;
    document.body.appendChild(m);
    document.addEventListener('click', e => { if (!e.target.closest('#plRowMore') && !e.target.closest('.plMoreBtn')) closePlRowMore(); });
    window.addEventListener('scroll', closePlRowMore, true);
  }
  m.textContent = ''; m.dataset.vid = String(it.vid || '');
  const song = {vid: it.vid, song: it.song || it.title || '', artist: it.artist || it.channel || '', title: it.title || it.song || '', dur: it.dur || null};
  const add = (txt, fn) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = txt; b.onclick = e => { e.stopPropagation(); closePlRowMore(); fn(); }; m.appendChild(b); };
  add('加入分類／移出分類…', () => openFavCatPop(anchorEl, song));
  add('排在下一首播放', () => { if (typeof enqueuePlayNext === 'function') enqueuePlayNext(Object.assign({diff: it.diff || null}, song)); });
  m.hidden = false;
  const r = anchorEl.getBoundingClientRect(), mw = m.offsetWidth || 200, mh = m.offsetHeight || 96;
  let left = Math.min(window.innerWidth - mw - 8, Math.max(8, r.right - mw));
  let top = r.bottom + 4; if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 4);
  m.style.left = Math.round(left) + 'px'; m.style.top = Math.round(top) + 'px';
  const f = m.querySelector('button'); if (f) try { f.focus(); } catch(e){}
}
async function plBatchAssignTracks(listId, addOn, tracks, titleHint, opts){
  opts = opts || {};
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能加入歌單。', 2200, 'now'); return false; }
  const clean = (tracks || []).filter(t => t && t.vid);
  if (!clean.length || !listId) return false;
  const vids = clean.map(t => String(t.vid));
  const payload = addOn
    ? { op: 'add', list_id: String(listId), vids, items: clean.map(t => ({ vid: String(t.vid), song: t.song || '', artist: t.artist || '', album: t.album || '', title: t.title || t.song || '', dur: t.dur != null ? t.dur : null })) }
    : { op: listId === 'fav' ? 'unfav' : 'remove', list_id: String(listId), vids: [...new Set(vids.flatMap(v => plSongVids(pl.data, v)))] };
  const r = await plPost('/api/playlist/batch', payload);
  if (!r.ok){ toast((r.j && r.j.error) || '更新歌單失敗，請稍後再試', 2400, 'err'); return false; }
  if (listId === 'fav' && ui.favVids){
    vids.forEach(v => { if (addOn) ui.favVids.add(v); else ui.favVids.delete(v); });
  }
  await plLoad();
  if (artPage && artPage.open) renderArtistModal();
  if (!opts.silent){
    const lst = plFindList(pl.data, listId);
    const nm = titleHint || (lst && lst.title) || (listId === 'fav' ? '我的收藏' : '歌單');
    toast(addOn ? ('已把 ' + clean.length + ' 首加入〈' + nm + '〉✓') : ('已從〈' + nm + '〉移出 ' + clean.length + ' 首'), 2000, 'now');
  }
  return true;
}
function openFavCatPop(anchorEl, songObj, pt){
  const pop = $('favCatPop'); if (!pop) return;
  const isBatch = !!(songObj && songObj.isBatch && Array.isArray(songObj.tracks) && songObj.tracks.length);
  const target = isBatch ? songObj : (songObj || (ktv.videoId ? {
    vid: String(ktv.videoId),
    song: ktv.song || '',
    artist: ktv.artist || '',
    album: (typeof smSt !== 'undefined' && smSt && smSt.cur && smSt.cur.vid === String(ktv.videoId)) ? (smSt.cur.album || '') : '',
    title: ktv.vtitle || ktv.song || '',
    dur: ktv.videoDur || null
  } : null));
  if (!target || (!isBatch && !target.vid)) return;
  const sameToggle = !pop.hidden && favCatTarget && !isBatch && !favCatTarget.isBatch && favCatTarget.vid === target.vid && anchorEl === $('favCatBtn');
  // 必須在 closeFloats() 關閉 #sug 之前先量測按鈕座標，避免從搜尋清單點「＋」時座標歸零跑到左上角被播放器擋住
  let preRect = null;
  if (!pt && anchorEl && anchorEl.getBoundingClientRect){
    const rc0 = anchorEl.getBoundingClientRect();
    if (rc0 && (rc0.width > 0 || rc0.height > 0)) preRect = { left: rc0.left, right: rc0.right, top: rc0.top, bottom: rc0.bottom };
  }
  // 12-18 評審：按鈕所在的列在這之前被重畫過（歌單每 5 秒會重讀）→ 舊按鈕已脫離畫面、座標全是 0，浮窗就跑到左上角。改找同一首歌現在的那一列
  if (!preRect && !pt && target.vid && $('plList')){
    const row = $('plList').querySelector('.plRow[data-vid="' + String(target.vid).replace(/"/g, '') + '"]');
    const hit = row && (row.querySelector('.plMoreBtn') || row.querySelector('.plAddBtn') || row);
    const rc1 = hit && hit.getBoundingClientRect();
    if (rc1 && (rc1.width > 0 || rc1.height > 0)) preRect = { left: rc1.left, right: rc1.right, top: rc1.top, bottom: rc1.bottom };
  }
  closeFloats();
  if (sameToggle) return;
  favCatTarget = target;
  if (!ui.favLoaded && ktv.server) ensureFavLoaded();
  renderFavCatPop();
  pop.hidden = false;
  if (anchorEl === $('favCatBtn') && $('favCatBtn')) $('favCatBtn').setAttribute('aria-expanded', 'true');
  favCatAnchor = { el: anchorEl || null, pt: pt || null, rect: preRect, vid: String(target.vid || ''), batch: isBatch };
  placeFavCatPop();
}
// 12-18 評審2：浮窗一律貼著被點的那一列（寬螢幕不能跑到右上角）：每次重畫浮窗內容、捲動、縮放都重新對一次位置；
// 下面放不下就翻到上面，兩邊都放不下就限制高度（清單在窗內捲），最後夾在畫面內
let favCatAnchor = null;
function placeFavCatPop(){
  const pop = $('favCatPop'); if (!pop || pop.hidden || !favCatAnchor) return;
  const A = favCatAnchor;
  let r = null;
  if (A.pt) r = {left: A.pt.x, right: A.pt.x, top: A.pt.y, bottom: A.pt.y};
  else {
    let el0 = A.el && A.el.isConnected ? A.el : null;
    if (!el0 && A.vid && $('plList')){
      const row = $('plList').querySelector('.plRow[data-vid="' + A.vid.replace(/"/g, '') + '"]');
      el0 = row && (row.querySelector('.plMoreBtn') || row);
    }
    const rc = el0 && el0.getBoundingClientRect();
    if (rc && (rc.width > 0 || rc.height > 0)) r = {left: rc.left, right: rc.right, top: rc.top, bottom: rc.bottom};
    else if (A.rect) r = A.rect;
  }
  if (!r) r = {bottom: 52, right: window.innerWidth - 12, left: 12, top: 52};
  const vw = window.innerWidth, vh = window.innerHeight, M = 8, GAP = 6;
  pop.style.maxHeight = '';
  const lst = pop.querySelector('.fcpList'); if (lst) lst.style.maxHeight = '';
  const pw = Math.min(310, vw - 16);
  pop.style.width = pw + 'px';
  let ph = pop.offsetHeight || 260;
  const below = vh - M - (r.bottom + GAP), above = (r.top - GAP) - M;
  let top;
  if (ph <= below) top = r.bottom + GAP;
  else if (ph <= above) top = r.top - GAP - ph;
  else {
    const useBelow = below >= above;
    const avail = Math.max(160, useBelow ? below : above);
    pop.style.maxHeight = avail + 'px';
    if (lst){ const extra = ph - lst.offsetHeight; lst.style.maxHeight = Math.max(72, avail - extra) + 'px'; }
    ph = pop.offsetHeight || avail;
    top = useBelow ? r.bottom + GAP : r.top - GAP - ph;
  }
  let left = r.right - pw;                 // 按鈕在列尾：浮窗右緣對齊按鈕右緣
  if (A.pt || r.right - r.left > 200) left = r.left;
  if (left + pw > vw - M) left = vw - pw - M;
  if (left < M) left = M;
  top = Math.max(M, Math.min(top, vh - ph - M));
  pop.style.left = Math.round(left) + 'px';
  pop.style.top = Math.round(top) + 'px';
}
window.addEventListener('resize', () => placeFavCatPop());
document.addEventListener('scroll', () => { const p = $('favCatPop'); if (p && !p.hidden) placeFavCatPop(); }, true);
function renderFavCatPop(){
  const pop = $('favCatPop'); if (!pop || !favCatTarget) return;
  const target = favCatTarget;
  const isBatch = !!(target.isBatch && Array.isArray(target.tracks) && target.tracks.length);
  const d = pl.data || {};
  const customs = plAssignableLists(d);
  const favLst = plAllLists(d).find(plIsFavList);
  const favId = favLst ? plListId(favLst) : 'fav';
  const mem = isBatch ? null : plMemberLists(d, target.vid);
  const batchMems = isBatch ? target.tracks.map(t => plMemberLists(d, t.vid)) : null;
  const inListChk = id => isBatch
    ? (batchMems.length > 0 && batchMems.every((m, idx) => m.has(id) || (id === favId && ui.favVids && ui.favVids.has(String(target.tracks[idx].vid)))))
    : (mem.has(id) || (id === favId && ui.favVids && ui.favVids.has(String(target.vid))));
  const prevInpVal = ($('fcNewInput') && document.activeElement === $('fcNewInput')) ? $('fcNewInput').value : '';
  pop.textContent = '';

  const head = el('div', 'fcpHead');
  head.append(el('div', 'fcpTitle', isBatch ? '整張加入分類' : '加入分類（可勾好幾個）'));
  const cls = el('button', 'fcpClose', '✕');
  cls.type = 'button'; cls.title = '關閉'; cls.setAttribute('aria-label', '關閉');
  cls.onclick = () => closeFloats();
  head.appendChild(cls);
  pop.appendChild(head);

  const tRow = el('div', 'fcpTarget');
  const covVid = isBatch ? (target.tracks[0] && target.tracks[0].vid) : target.vid;
  if (covVid){
    const cw = el('div', 'fcpCovWrap');
    const ci = document.createElement('img');
    ci.className = 'fcpCov'; ci.alt = ''; ci.decoding = 'async';
    ci.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(covVid) + '/mqdefault.jpg';
    ci.onerror = () => { ci.style.visibility = 'hidden'; };
    cw.appendChild(ci);
    tRow.appendChild(cw);
  }
  const tTxt = el('div', 'fcpTargetTxt');
  if (isBatch){
    tTxt.append(el('div', 'fcpSongName', target.label || '整張專輯'), el('div', 'fcpSongSub', '共 ' + target.tracks.length + ' 首'));
  } else {
    tTxt.append(el('div', 'fcpSongName', target.song || target.title || target.vid));
    if (target.artist) tTxt.append(el('div', 'fcpSongSub', target.artist));
  }
  tRow.appendChild(tTxt);
  pop.appendChild(tRow);

  const listBox = el('div', 'fcpList');
  {
    const checked = inListChk(favId);
    const lbl = el('label', 'fcpItem' + (checked ? ' on' : ''));
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = checked;
    chk.dataset.cid = favId;
    chk.addEventListener('change', async () => {
      chk.disabled = true;
      const ok = isBatch
        ? await plBatchAssignTracks(favId, chk.checked, target.tracks, '我的收藏')
        : await plAssignSong(favId, chk.checked, target);
      chk.disabled = false;
      if (!ok) chk.checked = !chk.checked;
      else renderFavCatPop();
    });
    const hIco = document.createElement('span');
    hIco.innerHTML = '<svg class="fcpHeartIco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    lbl.append(chk, hIco.firstChild, el('span', 'fcpName', '我的收藏'), el('span', 'fcpCnt', String(favLst ? plListItemCount(favLst) : ui.favVids.size)));
    listBox.appendChild(lbl);
  }
  if (!customs.length){
    listBox.appendChild(el('div', 'fcpEmpty', '在下方輸入名稱即可新建分類'));
  } else {
    customs.forEach(cat => {
      const cid = plListId(cat);
      const checked = inListChk(cid);
      const lbl = el('label', 'fcpItem' + (checked ? ' on' : ''));
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = checked;
      chk.dataset.cid = cid;
      chk.addEventListener('change', async () => {
        chk.disabled = true;
        const ok = isBatch
          ? await plBatchAssignTracks(cid, chk.checked, target.tracks, cat.title || cid)
          : await plAssignSong(cid, chk.checked, target);
        chk.disabled = false;
        if (!ok) chk.checked = !chk.checked;
        else renderFavCatPop();
      });
      lbl.append(chk, el('span', 'fcpName', cat.title || cid), el('span', 'fcpCnt', String(plListItemCount(cat))));
      listBox.appendChild(lbl);
    });
  }
  pop.appendChild(listBox);
  const curPl = plFindList(d, pl.list);
  if (!isBatch && curPl && (plIsFavList(curPl) || plIsCustomList(curPl)) && mem.has(plListId(curPl))){
    const rm = el('button', 'fcpRmBtn', '移出〈' + (curPl.title || '目前歌單') + '〉');
    rm.type = 'button';
    rm.onclick = async () => { await plAssignSong(plListId(curPl), false, target); closeFloats(); };
    pop.appendChild(rm);
  }

  const newRow = el('div', 'fcpNew');
  const inp = document.createElement('input');
  inp.id = 'fcNewInput';
  inp.type = 'text';
  inp.maxLength = 30;
  inp.placeholder = isBatch && target.defaultNewName ? ('新分類（' + target.defaultNewName + '）') : '+ 新建分類…';
  inp.setAttribute('aria-label', '新建分類名稱');
  inp.autocomplete = 'off';
  if (prevInpVal) inp.value = prevInpVal;
  const addB = document.createElement('button');
  addB.id = 'fcNewBtn';
  addB.type = 'button';
  addB.textContent = '建立';
  const doCreateAndAssign = async () => {
    const title = inp.value.trim() || (isBatch ? String(target.defaultNewName || '').trim() : '');
    if (!title){ toast('請先輸入新分類名稱', 1500, 'now'); inp.focus(); return; }
    addB.disabled = true; inp.disabled = true;
    try {
      const j = await plCategoryAction('create', {title});
      if (!j) return;
      const nid = String(j.id || j.list_id || (j.category && (j.category.list_id || j.category.id)) || '');
      let targetId = nid;
      if (!targetId){
        const found = plCustomLists(pl.data).find(c => (c.title || '') === title);
        if (found) targetId = plListId(found);
      }
      inp.value = '';
      if (targetId){
        if (isBatch){
          await plBatchAssignTracks(targetId, true, target.tracks, title, {silent: true});
          toast('已建立新分類〈' + title + '〉並加入全部 ' + target.tracks.length + ' 首 ✓', 2200, 'now');
        } else {
          await plAssignSong(targetId, true, target, {silent: true});
          toast('已建立新分類〈' + title + '〉並加入歌曲 ✓', 1800, 'now');
        }
      } else {
        toast('已建立〈' + title + '〉✓', 1600, 'now');
      }
      renderFavCatPop();
    } finally {
      addB.disabled = false; inp.disabled = false;
    }
  };
  addB.onclick = doCreateAndAssign;
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); doCreateAndAssign(); }
    else if (e.key === 'Escape'){ e.preventDefault(); closeFloats(); }
  });
  newRow.append(inp, addB);
  pop.appendChild(newRow);
  // 明確的「完成」：可以連續勾好幾個分類，勾完再按這裡收起來
  const doneRow = el('div', 'fcpDoneRow');
  const doneB = el('button', 'fcpDone', '完成');
  doneB.type = 'button'; doneB.id = 'fcDoneBtn';
  doneB.onclick = () => closeFloats();
  doneRow.appendChild(doneB);
  pop.appendChild(doneRow);
  if (!pop.hidden && typeof placeFavCatPop === "function") placeFavCatPop();
}
async function toggleFav(){
  const vid = ktv.videoId ? String(ktv.videoId) : '';
  if (!vid || ui.favBusy) return;
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能收藏歌單。', 2000, 'now'); return; }
  const b = $('favBtn'), rc = $('rcFav'), mf = $('miniFav'), lf = $('lmFavBtn');
  ui.favBusy = true;
  [b, rc, mf, lf].forEach(el => { if (el) el.disabled = true; });
  try {
    const r = await plPost('/api/playlist/toggle', {
      vid,
      also_vids: plSongVids(pl.data, vid).slice(1, 21),   // 同一首的其他影片版本：任一版本在收藏裡就算已收藏，取消時一起取消
      song: ktv.song || '',
      artist: ktv.artist || '',
      title: ktv.vtitle || '',
      dur: ktv.videoDur || null
    });
    if (r.code === 404){ toast('重開小幫手後即可使用收藏', 2000, 'now'); return; }
    if (!r.ok){ toast((r.j && r.j.error) || '收藏更新失敗，請稍後再試', 2000, 'err'); return; }
    const added = r.j.saved != null ? !!r.j.saved
      : (r.j.added != null ? !!r.j.added
      : (r.j.favorited != null ? !!r.j.favorited
      : (r.j.in_playlist != null ? !!r.j.in_playlist : !(ui.favVids && ui.favVids.has(vid)))));
    if (!ui.favVids) ui.favVids = new Set();
    if (added) ui.favVids.add(vid); else ui.favVids.delete(vid);
    ui.favLoaded = true;
    plRefreshAllViews();
    toast(added ? '已加入我的收藏 ♥' : '已取消收藏', 1500, 'now');
    fetchJSON('/api/playlist').then(fresh => {
      if (fresh){ plApplyServerData(fresh); plRefreshAllViews(); }
    }).catch(() => {});
  } finally {
    ui.favBusy = false;
    [b, rc, mf, lf].forEach(el => { if (el) el.disabled = false; });
  }
}
async function toggleSongFav(it, btn){
  const vid = it && it.vid ? String(it.vid) : '';
  if (!vid || (btn && btn.disabled)) return;
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能收藏歌單。', 2000, 'now'); return; }
  if (btn) btn.disabled = true;
  try {
    const r = await plPost('/api/playlist/toggle', {
      vid,
      also_vids: plSongVids(pl.data, vid).slice(1, 21),
      song: it.song || it.title || '',
      artist: it.artist || it.channel || '',
      title: it.title || it.song || '',
      dur: it.dur || null
    });
    if (!r.ok){ toast((r.j && r.j.error) || '收藏更新失敗，請稍後再試', 2000, 'err'); return; }
    const added = r.j.saved != null ? !!r.j.saved
      : (r.j.added != null ? !!r.j.added : !(ui.favVids && ui.favVids.has(vid)));
    const fresh = await fetchJSON('/api/playlist');
    if (fresh){
      plApplyServerData(fresh);
    } else {
      if (!ui.favVids) ui.favVids = new Set();
      if (added) ui.favVids.add(vid); else ui.favVids.delete(vid);
    }
    plRefreshAllViews();
    toast(added ? '已加入我的收藏 ♥' : '已取消收藏', 1500, 'now');
  } finally {
    if (btn) btn.disabled = false;
  }
}

// ---- 快速切歌（⏮ 上一首 / ⏭ 下一首）純函式 ----
function normQuickItem(raw){
  if (!raw || typeof raw !== 'object') return null;
  const v = raw.v && typeof raw.v === 'object' ? raw.v : null;
  const vid = String(raw.vid || (v && v.id) || raw.id || '').trim();
  if (!vid) return null;
  const song = String(raw.song || raw.title || (v && v.title) || vid).trim();
  const artist = String(raw.artist || raw.channel || (v && v.channel) || '').trim();
  const title = String(raw.title || (v && v.title) || song).trim();
  const dur = raw.dur != null ? raw.dur : (v && v.duration != null ? v.duration : (raw.duration != null ? raw.duration : null));
  const channel = String(raw.channel || (v && v.channel) || '').trim();
  const mode = raw.mode === 'kara' ? 'kara' : 'orig';
  const diff = (raw.diff && typeof raw.diff === 'object') ? raw.diff : null;
  const tag = raw.tag ? String(raw.tag) : '';
  const is_bgm = !!raw.is_bgm;
  return {vid, song, artist, title, dur, channel, mode, diff, tag, is_bgm};
}
function dedupQuickItems(list){
  const seen = new Set(), out = [];
  for (const x of (list || [])){
    const it = normQuickItem(x);
    if (!it || seen.has(it.vid)) continue;
    seen.add(it.vid); out.push(it);
  }
  return out;
}
function playlistQuickItems(plData, listId, artistKey, diffKey){
  const lid = listId !== undefined ? String(listId || '') : String(ui.plCatFilter || '');
  const ak = artistKey !== undefined ? plArtistKey(artistKey) : plArtistKey(ui.plArtistFilter || '');
  const dk = diffKey !== undefined ? String(diffKey || '') : String(ui.plDiffFilter || '');
  const all = (plData && Array.isArray(plData.items)) ? plData.items : [];
  if (!all.length && !lid) return [];
  const rows = lid ? plRowsFor(plData, lid) : all;
  const by = {}; all.forEach(it => { if (it && it.vid) by[it.vid] = it; });
  const raw = [];
  for (const it of rows){
    const t = plTarget(it, by);
    if (!t || t.msg || !t.vid) continue;
    const diff = (it && it.diff) || (by[t.vid] && by[t.vid].diff) || null;
    raw.push({vid: t.vid, song: t.song, artist: t.artist, title: t.title, dur: t.dur, channel: t.channel, mode: 'orig', diff});
  }
  let res = dedupQuickItems(raw);
  if (ak) res = plFilterByArtist(res, ak);
  if (dk) res = plFilterByDiff(res, dk);
  return res;
}
function activePlFilterLabel(plData, listId, artistKey, diffKey){
  const lid = listId !== undefined ? String(listId || '') : String(ui.plCatFilter || '');
  const ak = artistKey !== undefined ? plArtistKey(artistKey) : plArtistKey(ui.plArtistFilter || '');
  const dk = diffKey !== undefined ? String(diffKey || '') : String(ui.plDiffFilter || '');
  const lst = lid ? plFindList(plData, lid) : null;
  const parts = [];
  if (lst) parts.push(lst.title || lid);
  if (ak){
    const baseItems = inlinePlaylistItems(plData, lid, '', '');
    const st = plArtistStats(baseItems).find(s => s.key === ak);
    parts.push(st ? st.name : (ui.plArtistName || ak));
  }
  if (dk && DIFF_LABEL_MAP[dk]) parts.push(DIFF_LABEL_MAP[dk]);
  return parts.length ? parts.join('・') : '我的歌單';
}
function resolveQuickQueue(ctx){
  ctx = ctx || {};
  const curVid = String(ctx.curVid != null ? ctx.curVid : (ktv.videoId || '')).trim();
  if (!curVid) return null;
  const curSong = String(ctx.curSong != null ? ctx.curSong : (ktv.song || '')).trim();
  const curArtist = String(ctx.curArtist != null ? ctx.curArtist : (ktv.artist || '')).trim();
  const plData = ctx.plData !== undefined ? ctx.plData : pl.data;
  const qSaved = ctx.quickQueue !== undefined ? ctx.quickQueue : ui.quickQueue;
  const recent = ctx.recent !== undefined ? ctx.recent : loadRecent();
  const catFilter = ctx.listId !== undefined ? String(ctx.listId || '') : String(ui.plCatFilter || '');
  const artFilter = ctx.artistKey !== undefined ? plArtistKey(ctx.artistKey) : plArtistKey(ui.plArtistFilter || '');
  const diffFilter = ctx.diffKey !== undefined ? String(ctx.diffKey || '') : String(ui.plDiffFilter || '');

  // 聽歌頁「探索／未聽熱門」隨機探索清單優先（即使目前播的歌在個人歌單裡，按下一首仍沿探索清單走）
  if (qSaved && (qSaved.source === 'explore' || qSaved.source === 'unheard_hot') && Array.isArray(qSaved.items) && qSaved.items.length){
    return {source: qSaved.source, exploreCat: qSaved.exploreCat || '', label: qSaved.label || '探索', items: dedupQuickItems(qSaved.items)};
  }
  // 驗收第三批第 5 項：從歌單頁（有語言篩選）點的歌，沿那份篩選後的清單走
  const pq = ctx.plData === undefined && ui.plPageQueue;
  if (pq && Array.isArray(pq.items) && pq.items.some(x => x.vid === curVid)) return pq;
  // 若使用者在待播／快切歌單指定了分類、歌手或難易度，優先沿該篩選清單走
  if (catFilter || artFilter || diffFilter){
    const filteredItems = playlistQuickItems(plData, catFilter, artFilter, diffFilter);
    if (filteredItems.length >= 1){
      return {source: 'playlist', listId: catFilter, artist: artFilter, diff: diffFilter, label: activePlFilterLabel(plData, catFilter, artFilter, diffFilter), items: filteredItems};
    }
  }

  // (a) 個人歌單優先：若這首歌在個人歌單裡（支援 YouTube 自動換備用版本後以歌名對回歌單），沿個人歌單順切
  const plItems = playlistQuickItems(plData, '', '', '');
  const nCurSong = recentNorm(curSong);
  const inPl = plItems.length >= 2 && (plItems.some(x => x.vid === curVid) || (nCurSong && plItems.some(x => recentNorm(x.song) === nCurSong)));
  if (inPl){
    return {source: 'playlist', label: '全部歌單', items: plItems};   // 跟待播下拉的「全部歌單 (N)」同名同數
  }
  // (b) 首頁熱門榜：若從首頁熱門榜點進來，沿該熱門榜順切
  if (qSaved && Array.isArray(qSaved.items)){
    const cItems = dedupQuickItems(qSaved.items);
    if (cItems.length >= 2 && (cItems.some(x => x.vid === curVid) || (nCurSong && cItems.some(x => recentNorm(x.song) === nCurSong)))){
      return {source: qSaved.source || 'chart', label: qSaved.label || '熱門榜', items: cItems};
    }
  }
  // (c) 最近唱過或同歌手歌曲
  const recItems = dedupQuickItems(recent);
  if (recItems.length >= 2 && recItems.some(x => x.vid === curVid)){
    return {source: 'recent', label: '最近唱過', items: recItems};
  }
  const na = recentNorm(curArtist);
  if (na){
    const seenSong = new Set();
    const pool = dedupQuickItems([
      {vid: curVid, song: curSong, artist: curArtist, title: ktv.vtitle || curSong, dur: ktv.videoDur || null, channel: ktv.vchan || '', mode: ktv.mode || 'orig'},
      ...recItems,
      ...plItems
    ]).filter(x => {
      if (recentNorm(x.artist) !== na) return false;
      const sk = recentNorm(x.song);
      if (sk && seenSong.has(sk)) return false;
      if (sk) seenSong.add(sk);
      return true;
    });
    if (pool.length >= 2 && pool.some(x => x.vid === curVid)){
      return {source: 'artist', label: curArtist, items: pool};
    }
  }
  return null;
}
function stepQuickQueue(items, curVid, delta, curSong){
  const list = dedupQuickItems(items);
  if (list.length < 2) return null;
  const v = String(curVid || '').trim();
  let idx = list.findIndex(x => x.vid === v);
  if (idx < 0){
    const ns = recentNorm(curSong != null ? curSong : (ktv.song || ''));
    if (ns) idx = list.findIndex(x => recentNorm(x.song) === ns);
  }
  const d = delta >= 0 ? 1 : -1;
  const nextIdx = idx < 0 ? (d > 0 ? 0 : list.length - 1) : (idx + d + list.length) % list.length;
  if (nextIdx === idx) return null;
  return {item: list[nextIdx], index: nextIdx, total: list.length};
}
function quickSwitchSong(delta){
  if (ktv.rec || ktv.beginning || ktv.loading) return;
  const q = resolveQuickQueue();
  if (!q) return;
  const step = stepQuickQueue(q.items, ktv.videoId, delta);
  if (!step || !step.item) return;
  const nx = step.item;
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能播歌。', 6000); return; }
  $('kSong').value = nx.song; $('kArtist').value = nx.artist || ''; setVersionUI(nx.mode || 'orig');
  ktv.searchSong = nx.song; ktv.searchArtist = nx.artist || ''; ktv.searchLrc = null; ktv.searchWl = null; ktv.results = [];
  const vObj = {id: nx.vid, title: nx.title || nx.song, duration: nx.dur || null, channel: nx.channel || ''};
  ui.listenAutoPlay = true;
  if (typeof saveTabCur === 'function') saveTabCur({song: nx.song, artist: nx.artist || '', mode: nx.mode || 'orig', v: vObj, pos: 0, playing: true});
  pickVersion(vObj, nx.mode || 'orig');
}
function appendQuickNav(container){
  if (!container) return;
  let q = resolveQuickQueue();
  if (!q || !q.items || q.items.length < 2){
    const plItems = playlistQuickItems(pl.data);
    const curVid = String(ktv.videoId || '').trim();
    if (plItems.length >= 2 || (plItems.length === 1 && plItems[0].vid !== curVid)){
      q = {source: 'playlist', label: '我的歌單', items: plItems, fallback: true};
    } else return;
  }
  const curVid = String(ktv.videoId || '').trim();
  const idx = q.items.findIndex(x => x.vid === curVid);
  const row = el('div', 'qnavRow');
  const goStep = delta => {
    if (!q.fallback){ quickSwitchSong(delta); return; }
    if (ktv.rec || ktv.beginning || ktv.loading) return;
    const step = stepQuickQueue(q.items, curVid, delta);
    const nx = step ? step.item : (delta < 0 ? q.items[q.items.length - 1] : q.items[0]);
    if (nx) switchToQuickItem(nx);
  };
  const prevBtn = ibtn('prev', '上一首', () => goStep(-1), 'qnavBtn');
  const nextBtn = ibtn('next', '下一首', () => goStep(1), 'qnavBtn', true);
  prevBtn.title = '切到上一首（' + q.label + '）';
  nextBtn.title = '切到下一首（' + q.label + '）';
  const lbl = el('span', 'qnavLbl', q.label + (idx >= 0 ? ' ' + (idx + 1) + '/' + q.items.length : '（' + q.items.length + ' 首）'));
  row.append(prevBtn, lbl, nextBtn);
  container.appendChild(row);
}
var listenNavHistory = [];
function switchToQuickItem(nx, opts){
  if (!nx || !nx.vid) return;
  if (ktv.beginning) return;
  opts = opts || {};
  if (ktv.rec && typeof saveTakeInBackgroundIfRec === 'function') saveTakeInBackgroundIfRec();
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能播歌。', 6000); return; }
  if (!opts.fromBack && ktv.videoId && String(ktv.videoId) !== String(nx.vid)){
    const prev = {
      vid: String(ktv.videoId), song: ktv.song || ktv.vtitle || String(ktv.videoId),
      artist: ktv.artist || '', title: ktv.vtitle || ktv.song || '', dur: ktv.videoDur || null,
      channel: ktv.vchan || '', mode: ktv.mode || 'orig'
    };
    const last = listenNavHistory[listenNavHistory.length - 1];
    if (!last || last.vid !== prev.vid){
      listenNavHistory.push(prev);
      if (listenNavHistory.length > 40) listenNavHistory.shift();
    }
  }
  if (ui.state === 'review' || ui.state === 'drill'){ ktv.viewing = null; ktv.drill = null; stopPlayback(); }
  // 播完自動換歌時使用者正在搜尋框打字：不改寫他打到一半的字（12-18 評審 D20）
  if (!(opts.auto && searchBoxInUse())){ $('kSong').value = nx.song; $('kArtist').value = nx.artist || ''; }
  setVersionUI(nx.mode || 'orig');
  ktv.searchSong = nx.song; ktv.searchArtist = nx.artist || ''; ktv.searchLrc = null; ktv.searchWl = null; ktv.results = [];
  const vObj = {id: nx.vid, title: nx.title || nx.song, duration: nx.dur || null, channel: nx.channel || ''};
  ui.listenAutoPlay = true;
  if (typeof saveTabCur === 'function') saveTabCur({song: nx.song, artist: nx.artist || '', mode: nx.mode || 'orig', v: vObj, pos: 0, playing: true});
  pickVersion(vObj, nx.mode || 'orig', opts);
}
function inlinePlaylistItems(plData, listId, artistKey, diffKey){
  const lid = listId !== undefined ? String(listId || '') : String(ui.plCatFilter || '');
  const ak = artistKey !== undefined ? plArtistKey(artistKey) : plArtistKey(ui.plArtistFilter || '');
  const dk = diffKey !== undefined ? String(diffKey || '') : String(ui.plDiffFilter || '');
  const all = (plData && Array.isArray(plData.items)) ? plData.items : [];
  if (!all.length && !lid) return [];
  const rows = lid ? plRowsFor(plData, lid) : all;
  const by = {}; all.forEach(it => { if (it && it.vid) by[it.vid] = it; });
  const seen = new Set(), out = [];
  for (const it of rows){
    const t = plTarget(it, by);
    if (!t || t.msg || !t.vid || seen.has(t.vid)) continue;
    seen.add(t.vid);
    const ready = !!(it.status === 'done' || (it.status === 'skipped' && it.skip_kind === 'has_melody') || it.has_melody || it.melody_file);
    const diff = (it && it.diff) || (by[t.vid] && by[t.vid].diff) || null;
    out.push({vid: t.vid, song: t.song || t.title || t.vid, artist: t.artist || t.channel || '', title: t.title || t.song || t.vid, dur: t.dur || null, channel: t.channel || '', mode: 'orig', ready, diff});
  }
  let res = ak ? plFilterByArtist(out, ak) : out;
  if (dk) res = plFilterByDiff(res, dk);
  return res;
}
function setSharedPlFilter(listId, artistKey, artistName, diffKey){
  // 使用者主動點了我的歌單分類／歌手／難度：立即退出「華語熱門」等臨時佇列，切回完整個人歌單
  ui.quickQueue = null; ui.plPageQueue = null;
  if (listId !== undefined){
    const nextLid = String(listId || '');
    if (nextLid !== (ui.plCatFilter || '')){
      ui.plCatFilter = nextLid;
      ui.plArtistFilter = '';
      ui.plArtistName = '';
      sset('sing-pl-cat', ui.plCatFilter);
    }
  }
  if (artistKey !== undefined){
    ui.plArtistFilter = plArtistKey(artistKey);
    ui.plArtistName = artistName || '';
  }
  if (diffKey !== undefined){
    ui.plDiffFilter = String(diffKey || '');
  }
  if (ui.state === 'ready') renderTransport();
  if (isListenActive() || ($('lmQueuePanel') && !$('lmQueuePanel').hidden)) renderListenQueue();
}
function appendMiniCatArtistBars(container, plData, opts){
  opts = opts || {};
  const lists = plSortedLists(plData);
  const curLid = String(ui.plCatFilter || '');
  if (curLid && !plFindList(plData, curLid)) ui.plCatFilter = '';
  const inTempQueue = !!(ui.quickQueue && Array.isArray(ui.quickQueue.items) && ui.quickQueue.items.length);
  const allBase = inlinePlaylistItems(plData, '', '', '');
  if (lists.length >= 1){
    const catBar = el('div', 'plMiniBar catBar');
    catBar.setAttribute('role', 'tablist');
    catBar.setAttribute('aria-label', '歌單分類切換');
    const mkCat = (lid, label, ico, cnt) => {
      const active = !inTempQueue && (ui.plCatFilter || '') === lid;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'plMiniPill' + (active ? ' on' : '');
      b.dataset.lid = lid;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      if (ico){ const n = ICO.node(ico); if (n) b.appendChild(n); }
      b.appendChild(document.createTextNode(label));
      if (cnt != null) b.appendChild(el('span', 'pmCnt', String(cnt)));
      b.onclick = () => setSharedPlFilter(lid, undefined, undefined, undefined);
      return b;
    };
    catBar.appendChild(mkCat('', '全部', 'music', allBase.length));
    lists.forEach(p => {
      const lid = plListId(p);
      const ico = plIsFavList(p) ? 'heartOn' : (plIsCustomList(p) ? 'folder' : 'music');
      catBar.appendChild(mkCat(lid, p.title || lid, ico, inlinePlaylistItems(plData, lid, '', '').length));   // 跟待播數同一種算法（只算能播的、去重），數字才對得起來
    });
    // 選中的分類旁邊「從第一首播」＋雙擊分類直接播（沿用 setSharedPlFilter＋switchToQuickItem）
    const playCat = lid => {
      setSharedPlFilter(lid, undefined, undefined, undefined);
      const its = inlinePlaylistItems(pl.data, lid, '', '');
      if (!its.length){ toast('這個歌單裡還沒有能播的歌', 1800, 'now'); return; }
      ui.listenAutoPlay = true;
      switchToQuickItem(its[0]);
    };
    const onPill = catBar.querySelector('.plMiniPill.on');
    if (onPill){
      const pb = document.createElement('button');
      pb.type = 'button'; pb.className = 'plCatPlay';
      pb.title = '從第一首播放這個歌單（也可以雙擊分類）';
      pb.setAttribute('aria-label', '從第一首播放這個歌單');
      pb.innerHTML = '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>';
      pb.onclick = () => playCat(onPill.dataset.lid || '');
      onPill.after(pb);
    }
    if (!container._catDblPlay){
      container._catDblPlay = { lid: null, t: 0 };
      container.addEventListener('click', e => {
        const p = e.target.closest('.catBar .plMiniPill[data-lid]');
        if (!p) return;
        const lid = p.dataset.lid || '', now = performance.now(), st = container._catDblPlay;
        if (st.lid === lid && now - st.t < 450){ st.lid = null; setTimeout(() => playCat(lid), 0); return; }
        st.lid = lid; st.t = now;
      }, true);
    }
    container.appendChild(catBar);
  }
  const catBaseItems = inlinePlaylistItems(plData, ui.plCatFilter || '', '', '');
  const aStats = plArtistStats(catBaseItems);
  if (ui.plArtistFilter && !aStats.some(s => s.key === ui.plArtistFilter)){
    ui.plArtistFilter = '';
    ui.plArtistName = '';
  }
  let selectedArtistName = '';
  if (aStats.length >= 2){
    const aBar = el('div', 'plMiniBar artistBar');
    aBar.setAttribute('aria-label', '依歌手篩選');
    const allA = document.createElement('button');
    allA.type = 'button';
    allA.className = 'plMiniPill' + (!ui.plArtistFilter ? ' on' : '');
    allA.textContent = '全部歌手';
    allA.onclick = () => setSharedPlFilter(undefined, '', '', undefined);
    aBar.appendChild(allA);
    if (ui.plArtistFilter){
      const curSt0 = aStats.find(s => s.key === ui.plArtistFilter);
      selectedArtistName = (curSt0 && curSt0.name) || ui.plArtistName || '';
    }
    const topN = 8;
    const shownA = aStats.slice(0, topN);
    if (ui.plArtistFilter && !shownA.some(s => s.key === ui.plArtistFilter)){
      const curSt = aStats.find(s => s.key === ui.plArtistFilter);
      if (curSt) shownA.push(curSt);
    }
    shownA.forEach(st => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'plMiniPill' + (ui.plArtistFilter === st.key ? ' on' : '');
      b.dataset.artist = st.key;
      b.appendChild(document.createTextNode(st.name + ' '));
      b.appendChild(el('span', 'pmCnt', '(' + st.count + ')'));
      b.onclick = () => setSharedPlFilter(undefined, ui.plArtistFilter === st.key ? '' : st.key, ui.plArtistFilter === st.key ? '' : st.name, undefined);
      aBar.appendChild(b);
    });
    if (aStats.length > topN){
      const sel = document.createElement('select');
      sel.className = 'plArtistMore';
      sel.setAttribute('aria-label', '更多歌手篩選');
      const o0 = document.createElement('option');
      o0.value = '';
      o0.textContent = '更多歌手 (' + (aStats.length - topN) + ')';
      sel.appendChild(o0);
      aStats.slice(topN).forEach(st => {
        const o = document.createElement('option');
        o.value = st.key;
        o.textContent = st.name + ' (' + st.count + ')';
        if (ui.plArtistFilter === st.key) o.selected = true;
        sel.appendChild(o);
      });
      sel.onchange = () => {
        const k = sel.value || '';
        const found = aStats.find(s => s.key === k);
        setSharedPlFilter(undefined, k, found ? found.name : '', undefined);
      };
      aBar.appendChild(sel);
    }
    container.appendChild(aBar);
  }
  if (allBase.length >= 1){
    const dBar = el('div', 'plMiniBar diffBar');
    dBar.setAttribute('role', 'group');
    dBar.setAttribute('aria-label', '依難易度篩選');
    DIFF_OPTS.forEach(opt => {
      const b = document.createElement('button');
      b.type = 'button';
      const curD = String(ui.plDiffFilter || '');
      b.className = 'plMiniPill' + (opt.key ? (' diff-' + opt.key) : '') + (curD === opt.key ? ' on' : '');
      b.dataset.diff = opt.key;
      b.setAttribute('aria-pressed', curD === opt.key ? 'true' : 'false');
      b.textContent = opt.label;
      b.onclick = () => setSharedPlFilter(undefined, undefined, undefined, (curD === opt.key && opt.key) ? '' : opt.key);
      dBar.appendChild(b);
    });
    container.appendChild(dBar);
  }
  if (selectedArtistName){
    const linkBar = el('div', 'plArtSubLink');
    const ab = document.createElement('button');
    ab.type = 'button';
    ab.textContent = '查看「' + selectedArtistName + '」熱門歌與專輯 ↗';
    ab.onclick = e => { e.stopPropagation(); openArtistPage(selectedArtistName); };
    linkBar.appendChild(ab);
    container.appendChild(linkBar);
  }
}
function appendInlinePlaylist(container){
  if (!container || ui.state !== 'ready') return;
  if (ui.inlinePlOpen === undefined) ui.inlinePlOpen = narrow();
  if (ui.plCatFilter === undefined) ui.plCatFilter = sget('sing-pl-cat', '') || '';
  const items = inlinePlaylistItems(pl.data, ui.plCatFilter || '', ui.plArtistFilter || '', ui.plDiffFilter || '');
  const curVid = String(ktv.videoId || '').trim();
  const box = el('div', ui.inlinePlOpen ? '' : 'collapsed');
  box.id = 'inlinePlBox';
  const head = el('button', 'iplHead');
  head.type = 'button';
  head.setAttribute('aria-expanded', ui.inlinePlOpen ? 'true' : 'false');
  const title = el('span', 'iplTitle');
  const ic = ICO.node('music');
  if (ic) title.appendChild(ic);
  const activeLbl = (ui.plCatFilter || ui.plArtistFilter || ui.plDiffFilter) ? ('我的歌單・' + activePlFilterLabel(pl.data)) : '我的歌單快速切歌';
  title.appendChild(document.createTextNode(activeLbl));
  const cnt = el('span', 'iplCnt', items.length ? '（' + items.length + ' 首）' : '');
  const chev = el('span', 'iplChev', '▾');
  head.append(title, cnt, chev);
  head.onclick = ev => {
    ev.stopPropagation();
    ui.inlinePlOpen = !ui.inlinePlOpen;
    box.classList.toggle('collapsed', !ui.inlinePlOpen);
    head.setAttribute('aria-expanded', ui.inlinePlOpen ? 'true' : 'false');
  };
  if (!window._inlinePlOutsideBound){
    window._inlinePlOutsideBound = true;
    document.addEventListener('click', ev => {
      if (narrow() || !ui.inlinePlOpen) return;
      const elBox = $('inlinePlBox');
      if (!elBox || elBox.classList.contains('collapsed')) return;
      if (ev.target && ev.target.closest && ev.target.closest('#inlinePlBox')) return;
      ui.inlinePlOpen = false;
      elBox.classList.add('collapsed');
      const h = elBox.querySelector('.iplHead');
      if (h) h.setAttribute('aria-expanded', 'false');
    });
  }
  const body = el('div', 'iplBody');
  appendMiniCatArtistBars(body, pl.data);
  if (!items.length){
    const msg = (!ui.favLoaded && ktv.server && ui._favLoading)
      ? '讀取歌單中…'
      : ((ui.plCatFilter || ui.plArtistFilter || ui.plDiffFilter) ? '這個篩選條件下目前沒有歌' : '尚無歌單，點頂部愛心可收藏歌曲');
    body.appendChild(el('div', 'iplEmpty', msg));
  } else {
    items.forEach(it => {
      const isCur = !!(curVid && it.vid === curVid);
      const row = el('button', 'iplRow' + (isCur ? ' cur' : ''));
      row.type = 'button';
      if (it.vid){
        const img = document.createElement('img');
        img.className = 'iplCov';
        img.alt = '';
        img.loading = 'lazy';
        img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(it.vid) + '/mqdefault.jpg';
        row.appendChild(img);
      }
      const info = el('span', 'iplInfo');
      info.appendChild(el('span', 'iplSong', it.song));
      if (it.artist) info.appendChild(makeArtistEl('iplArtist', it.artist));
      const badges = el('span', 'iplBadges');
      const db = diffBadgeEl(it.diff);
      if (db) badges.appendChild(db);
      if (isCur) badges.appendChild(el('span', 'iplTag curTag', '目前'));
      row.append(info, badges);
      row.onclick = () => {
        if (isCur){ toast('已經在這首歌了', 1400, 'now'); return; }
        switchToQuickItem(it);
      };
      body.appendChild(row);
    });
  }
  box.append(head, body);
  container.appendChild(box);
}

// ---- 首頁極簡深炭黑「熱門榜」（🔥 華語熱門 / ✨ 站內秒開）----
function normChartItems(arr){
  const seen = new Set(), out = [];
  for (const raw of (Array.isArray(arr) ? arr : [])){
    if (!raw || typeof raw !== 'object') continue;
    const vid = String(raw.vid || raw.id || '').trim();
    if (!vid || seen.has(vid)) continue;
    seen.add(vid);
    const song = String(raw.song || raw.title || vid).trim();
    const artist = String(raw.artist || raw.channel || '').trim();
    out.push({
      vid,
      song,
      artist,
      title: String(raw.title || song).trim(),
      dur: raw.dur != null ? raw.dur : (raw.duration != null ? raw.duration : null),
      channel: String(raw.channel || '').trim(),
      has_melody: !!(raw.has_melody || raw.ready),
      is_bgm: !!raw.is_bgm,
      tag: String(raw.tag || '').trim(),
      src_cat: String(raw.src_cat || '').trim(),
      plays_num: Number(raw.plays_num || 0) || 0,
      diff: (raw.diff && typeof raw.diff === 'object') ? raw.diff : null
    });
    if (out.length >= 120) break;
  }
  return out;
}
function pickChartTab(data, curTab){
  if (!data || typeof data !== 'object') return null;
  const hot = normChartItems(data.hot), ready = normChartItems(data.ready);
  if (!hot.length && !ready.length) return null;
  if (curTab === 'ready') return ready.length ? 'ready' : 'hot';
  return hot.length ? 'hot' : 'ready';
}
async function loadCharts(force){
  const canFetch = ktv.server || /^https?:$/i.test(location.protocol || '');
  if (!canFetch || ui.charts.loading) return;
  const hasData = !!pickChartTab(ui.charts.data, ui.charts.tab);
  if (!force && hasData && ui.charts.loadedAt && (Date.now() - ui.charts.loadedAt) < 60000) return;
  if (force){ ui.charts.retries = 0; clearTimeout(ui.charts.retryTimer); ui.charts.retryTimer = 0; }
  ui.charts.loading = true;
  ui.charts.err = '';
  if (!hasData) renderCharts();
  let ok = false;
  try {
    const r = await fetch('/api/charts');
    if (r.ok){
      const d = await r.json();
      if (d && typeof d === 'object' && d.user_range !== undefined && typeof applyUserRange === 'function'){
        applyUserRange(d.user_range);
      }
      if (d && typeof d === 'object' && pickChartTab(d, ui.charts.tab)){
        ui.charts.data = d;
        ui.charts.loadedAt = Date.now();
        ui.charts.retries = 0;
        ui.charts.err = '';
        if (typeof ExploreMod !== 'undefined' && Array.isArray(d.cats) && d.cats.length){
          ExploreMod.syncCats(d.cats);
        }
        ok = true;
      }
    }
  } catch(e){}
  ui.charts.loading = false;
  if (!ok && !pickChartTab(ui.charts.data, ui.charts.tab)){
    ui.charts.err = '熱門榜載入較慢，稍後自動重試';
    if (ui.charts.retries < 3){
      const delay = [1500, 3000, 6000][ui.charts.retries] || 6000;
      ui.charts.retries++;
      clearTimeout(ui.charts.retryTimer);
      ui.charts.retryTimer = setTimeout(() => {
        if (ui.state === 'empty' && !ui.other && !pickChartTab(ui.charts.data, ui.charts.tab)) loadCharts(false);
      }, delay);
    } else {
      ui.charts.err = '熱門榜暫時讀不到';
    }
  }
  renderCharts();
}
// ---- 單一共用「探索」模組 v3（首頁探索與聽歌頁待播歌單 100% 共用：個人口味、全類型混合、官方真熱門、4 種純音樂 BGM、每次開站自動換批） ----
const ExploreMod = (() => {
  let cats = [
    { id: 'mix_all',      label: '全部輪播',   group: 'mix',   bgm: false },
    { id: 'for_you',      label: '為你推薦',   group: 'mix',   bgm: false },
    { id: 'new_hits',     label: '最新熱門',   group: 'mix',   bgm: false },
    { id: 'classic_hits', label: '經典熱門',   group: 'mix',   bgm: false },
    { id: 'zh',           label: '華語',       group: 'vocal', bgm: false },
    { id: 'jp',           label: '日語',       group: 'vocal', bgm: false },
    { id: 'kr',           label: '韓語',       group: 'vocal', bgm: false },
    { id: 'en',           label: '西洋',       group: 'vocal', bgm: false },
    { id: 'bgm_mix',      label: '純音樂混合', group: 'bgm',   bgm: true },
    { id: 'bgm_jazz',     label: '爵士咖啡',   group: 'bgm',   bgm: true },
    { id: 'bgm_lofi',     label: 'Lo-Fi',      group: 'bgm',   bgm: true },
    { id: 'bgm_piano',    label: '鋼琴輕音',   group: 'bgm',   bgm: true },
    { id: 'bgm_focus',    label: '專注環境',   group: 'bgm',   bgm: true },
    { id: 'ready',        label: '站內',       group: 'local', bgm: false },
  ];
  const st = Object.create(null);
  const subs = new Set();
  // 每次開站自動順移 sessionSeed（存 localStorage 遞增），保證每次開網站都會換全新一批歌，同一趟瀏覽內切換分頁則保持穩定不亂跳
  const sessionSeed = (() => {
    try {
      const prev = parseInt(localStorage.getItem('sing-explore-seed') || '0', 10);
      const next = (isFinite(prev) && prev >= 0 ? (prev + 1) : 1) % 900000 || 1;
      localStorage.setItem('sing-explore-seed', String(next));
      return next;
    } catch (_) {
      return Math.floor(Math.random() * 90000) + 1;
    }
  })();

  function getSt(cat){
    const raw = String(cat || 'mix_all').trim().toLowerCase();
    const k = raw === 'unheard' ? 'mix_all' : raw;
    if (!st[k]) st[k] = { items: [], page: 0, seed: sessionSeed, loading: false, loaded: false, poolCount: 6, hasMore: true, err: '' };
    return st[k];
  }
  function notify(cat){
    subs.forEach(fn => { try { fn(cat); } catch (_) {} });
    if (typeof renderCharts === 'function') renderCharts();
  }
  function getCats(){ return cats; }
  function getGroupedCats(){
    return [
      { key: 'mix',   title: '推薦與混合',         items: cats.filter(c => c.group === 'mix') },
      { key: 'vocal', title: '人聲熱門',           items: cats.filter(c => c.group === 'vocal' || c.group === 'local') },
      { key: 'bgm',   title: '純音樂 BGM（無歌詞）', items: cats.filter(c => c.group === 'bgm') },
    ].filter(g => g.items.length > 0);
  }
  function syncCats(serverCats){
    if (!Array.isArray(serverCats) || !serverCats.length) return;
    const ok = serverCats.filter(c => c && c.id && c.label);
    if (ok.length >= 6) cats = ok;
  }
  function isValidCat(cat){
    const k = String(cat || '').trim().toLowerCase();
    return k === 'unheard' || cats.some(c => c.id === k);
  }
  function getCatMeta(cat){
    const k = String(cat || 'mix_all').trim().toLowerCase();
    const norm = k === 'unheard' ? 'mix_all' : k;
    return cats.find(c => c.id === norm) || { id: norm, label: '探索', group: 'mix', bgm: false };
  }
  function isBgmCat(cat){ return !!getCatMeta(cat).bgm; }
  function isLoading(cat){ return !!getSt(cat).loading; }
  function getErr(cat){ return String(getSt(cat).err || ''); }
  function hasMore(cat){ return !!getSt(cat).hasMore; }
  function normItems(raw, bgmFlag){
    const arr = typeof normChartItems === 'function' ? normChartItems(raw) : (Array.isArray(raw) ? raw : []);
    if (!bgmFlag) return arr;
    return arr.map(x => Object.assign({}, x, { is_bgm: true }));
  }
  function dedupMerge(base, extra){
    const seen = new Set();
    const out = [];
    for (const it of (base || [])){
      const v = String((it && it.vid) || '').trim();
      if (!v || seen.has(v)) continue;
      seen.add(v); out.push(it);
    }
    let added = 0;
    for (const it of (extra || [])){
      const v = String((it && it.vid) || '').trim();
      if (!v || seen.has(v)) continue;
      seen.add(v); out.push(it); added++;
    }
    return { items: out, added };
  }
  function getItems(cat){
    const k = String(cat || 'mix_all').trim().toLowerCase();
    const s = getSt(k);
    return s.items.length ? s.items : [];
  }
  async function load(cat, opts){
    const o = opts || {};
    const raw = String(cat || 'mix_all').trim().toLowerCase();
    const k = isValidCat(raw) ? (raw === 'unheard' ? 'mix_all' : raw) : 'mix_all';
    const canFetch = (typeof ktv !== 'undefined' && ktv && ktv.server) || /^https?:$/i.test(location.protocol || '');
    const s = getSt(k);
    if (!canFetch) return { items: getItems(k), added: 0 };
    if (s.loading) return { items: getItems(k), added: 0 };
    if (!o.more && !o.refresh && s.loaded && s.items.length) return { items: s.items, added: 0 };

    if (o.refresh){
      s.seed = (s.seed || sessionSeed) + 1;
      s.page = 0;
    } else if (o.more){
      s.page = (s.page || 0) + 1;
    }
    s.loading = true;
    s.err = '';
    if (ui && ui.charts) ui.charts.langLoading = k;
    notify(k);

    let added = 0;
    try {
      const bgm = isBgmCat(k);
      const r = await fetch('/api/charts?lang=' + encodeURIComponent(k) + '&page=' + s.page + '&seed=' + s.seed);
      if (r.ok){
        const d = await r.json();
        const incoming = normItems(d && d.items, bgm);
        if (o.more && s.items.length){
          const m = dedupMerge(s.items, incoming);
          s.items = m.items;
          added = m.added;
        } else {
          s.items = dedupMerge([], incoming).items;
          added = s.items.length;
        }
        if (d && typeof d.pool_count === 'number') s.poolCount = d.pool_count;
        s.hasMore = d ? (d.has_more !== false) : true;
        s.loaded = true;
        if (ui && ui.charts && ui.charts.langCache) ui.charts.langCache[k] = s.items;
      } else {
        s.err = '暫時讀不到' + getCatMeta(k).label;
      }
    } catch (_) {
      s.err = '探索載入較慢，請再試一次';
    }
    s.loading = false;
    if (ui && ui.charts && ui.charts.langLoading === k) ui.charts.langLoading = '';
    notify(k);
    return { items: s.items, added };
  }
  function sendFeedback(action, item, cat){
    const vid = String((item && item.vid) || '').trim();
    const artist = String((item && item.artist) || '').trim();
    const k = String(cat || 'mix_all').trim().toLowerCase();
    if (action === 'dislike' && vid){
      for (const ck of Object.keys(st)){
        if (st[ck] && Array.isArray(st[ck].items)){
          st[ck].items = st[ck].items.filter(x => x && x.vid !== vid);
        }
      }
      if (ui && ui.quickQueue && ui.quickQueue.source === 'explore' && Array.isArray(ui.quickQueue.items)){
        ui.quickQueue.items = ui.quickQueue.items.filter(x => x && x.vid !== vid);
      }
      notify(k);
      if (typeof renderListenQueue === 'function') renderListenQueue(true);
      if (typeof toast === 'function') toast('已移除〈' + ((item && item.song) || vid) + '〉，之後會少推這類歌', 1800, 'now');
    }
    try {
      fetch('/api/explore/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, vid, artist, cat: k }),
      }).catch(() => {});
    } catch (_) {}
  }
  function renderBar(host, opts){
    if (!host) return;
    const o = opts || {};
    const activeCat = isValidCat(o.activeCat) ? (o.activeCat === 'unheard' ? 'mix_all' : o.activeCat) : 'mix_all';
    const compact = !!o.compact;
    const busy = isLoading(activeCat);
    host.textContent = '';
    host.classList.add('expBar');
    host.classList.toggle('compact', compact);

    const chips = el('div', 'expChips');
    chips.setAttribute('role', 'tablist');
    chips.setAttribute('aria-label', '探索分類');
    let prevGroup = '', activeEl = null;
    cats.forEach(c => {
      const grp = c.group === 'local' ? 'vocal' : (c.group || '');
      if (prevGroup && grp !== prevGroup){
        const sep = el('span', 'expSep');
        sep.setAttribute('aria-hidden', 'true');
        chips.appendChild(sep);
      }
      prevGroup = grp;
      const b = document.createElement('button');
      b.type = 'button';
      const isOn = c.id === activeCat;
      b.className = 'expChip' + (isOn ? ' on' : '') + (c.bgm ? ' bgm' : '');
      b.dataset.elang = c.id;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', isOn ? 'true' : 'false');
      b.textContent = c.label;
      b.title = c.bgm ? ('純音樂 BGM（無歌詞）：' + c.label) : ('探索' + c.label);
      b.onclick = () => { if (typeof o.onPick === 'function') o.onPick(c.id); };
      chips.appendChild(b);
      if (isOn) activeEl = b;
    });
    host.appendChild(chips);

    const acts = el('div', 'expActs');
    if (typeof o.onRefresh === 'function'){
      const refBtn = document.createElement('button');
      refBtn.type = 'button';
      refBtn.className = 'expActBtn' + (busy ? ' busy' : '');
      refBtn.disabled = busy;
      refBtn.title = '換全新一批歌曲並洗牌';
      refBtn.innerHTML = '<svg class="ico' + (busy ? ' spin' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg><span>換一批</span>';
      refBtn.onclick = () => o.onRefresh();
      acts.appendChild(refBtn);
    }
    if (o.countText){
      const ce = el('span', 'homeLangCount', o.countText);
      if (!compact) ce.id = 'homeLangCount';
      acts.appendChild(ce);
    }
    host.appendChild(acts);
    if (activeEl) requestAnimationFrame(() => { try { activeEl.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (_) {} });
  }
  function subscribe(fn){ if (typeof fn === 'function') subs.add(fn); }
  return { getCats, getGroupedCats, syncCats, isValidCat, getCatMeta, isBgmCat, isLoading, getErr, hasMore, getItems, load, sendFeedback, renderBar, subscribe };
})();
async function loadExploreLang(lang, force){
  return ExploreMod.load(lang, { refresh: !!force });
}
function setExploreLang(lang){
  const next = ExploreMod.isValidCat(lang) ? (lang === 'unheard' ? 'mix_all' : lang) : 'mix_all';
  ui.charts.lang = next;
  ui.charts.expanded = false;
  ui.homeLimit = 18;
  ui.homeExtraRows = 0;
  if (next === 'ready') ui.charts.tab = 'ready';
  else if (next === 'zh') ui.charts.tab = 'hot';
  ExploreMod.load(next);
  renderCharts();
}
function renderCharts(){
  if (ui.state === 'empty' && !ui.other && ui.homeTab === 'explore' && typeof renderHomeGrid === 'function'){
    renderHomeGrid();
  }
}

// ---- 統一秒搜下拉（0ms 本機即搜 ＋ 150ms 並行 YT Music 歌手與官方歌曲，點一下直接開）----
const sug = { items: [], on: -1, seq: 0, timer: 0, abort: null, cache: new Map() };
// 計算 #sug 位置（純函式）：優先往下展開；下方空間不足時往上展開且底邊嚴格停在 r.top - 6 之上（絕不重疊 #kSong 任何 1px）
function calcSugRect(r, vp, boxH){
  const vTop = (vp && typeof vp.offsetTop === 'number') ? vp.offsetTop : 0;
  const vH = (vp && vp.height) || 600;
  const vW = (vp && vp.width) || 375;
  const vBot = vTop + vH;
  const gap = 6, pad = 8;
  const spaceBelow = Math.max(0, vBot - r.bottom - gap - pad);
  const spaceAbove = Math.max(0, r.top - vTop - gap - pad);
  const placeAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(80, Math.min(600, Math.floor(placeAbove ? spaceAbove : spaceBelow)));
  const h = Math.min(boxH && boxH > 0 ? boxH : maxHeight, maxHeight);
  const top = placeAbove ? Math.max(vTop + pad, Math.floor(r.top - gap - h)) : Math.round(r.bottom + gap);
  const left = Math.max(pad, Math.min(Math.round(r.left), Math.max(pad, vW - 220)));
  return { above: placeAbove, top, maxHeight, left, bottomEdge: top + h };
}
function sugPos(){
  const box = $('sug'), inp = $('kSong'), wrap = $('search');
  if (!box || box.hidden || !inp) return;
  const anchor = (wrap && wrap.getBoundingClientRect().width > 20) ? wrap : inp;
  const r = anchor.getBoundingClientRect();
  // 若搜尋欄目前被隱藏，立即收起避免卡在左上角點不掉
  if (r.width < 10 || r.height < 10){ sugHide(); return; }
  const vv = window.visualViewport;
  const vp = vv ? { offsetTop: vv.offsetTop, height: vv.height, width: vv.width } : { offsetTop: 0, height: window.innerHeight, width: window.innerWidth };
  const pre = calcSugRect(r, vp, 0);
  const boxW = Math.min(480, vp.width - 16);
  const alignedLeft = Math.max(8, Math.min(Math.round(r.left), Math.max(8, Math.floor(vp.width - boxW - 8))));
  // 往下展開（99% 情境）不讀 box.scrollHeight，零強制重排！僅在往上展開時量實際高度避免擋住輸入框
  let top = pre.top;
  if (pre.above){
    box.style.maxHeight = pre.maxHeight + 'px';
    const actualH = Math.min(box.scrollHeight || pre.maxHeight, pre.maxHeight);
    top = calcSugRect(r, vp, actualH).top;
  }
  box.style.left = alignedLeft + 'px';
  box.style.top = top + 'px';
  box.style.maxHeight = pre.maxHeight + 'px';
}
// ==================== 輕量歌手頁（熱門歌＋播放數＋專輯展開） ====================
const _ART_COLLAB_RE = /(\s+(?:feat\.?|ft\.?|featuring)\s+|\s*[×✕、／]\s*)/i;
function cleanArtistQuery(name){
  let a = String(name || '').trim();
  if (!a) return '';
  a = a.replace(/\s*-\s*topic$/i, '')
       .replace(/(?:\s+|-)(?:official|官方頻道|官方频道|vevo|channel)\s*$/ig, '')
       .trim();
  if (a.length > 80){
    const parts = a.split(_ART_COLLAB_RE).map(x => x.trim()).filter(Boolean);
    if (parts.length && parts[0].length <= 80) a = parts[0];
    else a = a.slice(0, 80).trim();
  }
  return a;
}
function makeArtistEl(cls, name, opts){
  opts = opts || {};
  const disp = String(name || '').trim();
  const raw = String(opts.rawName || disp).trim();
  const bid = String(opts.bid || '').trim();
  const bindLink = (node, label, queryName, nodeBid) => {
    const q = cleanArtistQuery(queryName || label);
    node.title = '查看「' + (q || label) + '」熱門歌與專輯';
    if (opts.stopMouseDown) node.onmousedown = e => { e.preventDefault(); e.stopPropagation(); };
    node.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      if (typeof opts.onOpen === 'function') opts.onOpen(q || label);
      openArtistPage(q || label, nodeBid || '');
    };
  };
  const segs = disp ? disp.split(_ART_COLLAB_RE) : [];
  if (segs.length >= 3 && !bid){
    const wrap = el('span', (cls ? cls + ' ' : '') + 'artLinks');
    for (let i = 0; i < segs.length; i++){
      const part = segs[i];
      if (!part) continue;
      if (i % 2 === 1){
        wrap.append(document.createTextNode(part));
      } else {
        const nm = part.trim();
        if (!nm) continue;
        const s = el('span', 'artLink', nm);
        bindLink(s, nm, nm, '');
        wrap.appendChild(s);
      }
    }
    return wrap;
  }
  const s = el('span', (cls ? cls + ' ' : '') + 'artLink', disp);
  bindLink(s, disp, raw, bid);
  return s;
}
const artPage = {open:false, name:'', bid:'', tab:'songs', onlyReady:false, loading:false, err:'', data:null, album:null, albumTracks:null, albumLoading:false, cache:new Map(), albumCache:new Map()};
const ART_CACHE_TTL = 5 * 60 * 1000;
function closeArtistPage(){
  artPage.open = false;
  const m = $('artistModal');
  if (m){ m.hidden = true; m.textContent = ''; }
}
async function fetchArtistLatest(ck, a, b){
  try {
    const q = '/api/artist_latest?name=' + encodeURIComponent(a) + (b ? '&bid=' + encodeURIComponent(b) : '');
    const r = await fetch(q, {cache: 'no-store'});
    const j = await r.json();
    const hit = artPage.cache.get(ck);
    const list = (r.ok && j && j.ok && Array.isArray(j.latest_songs)) ? j.latest_songs : [];
    if (hit && hit.data){
      hit.data.latest_songs = list;
      hit.data.latest_loading = false;
    }
    if (artPage.open && artPage.name === a && artPage.bid === b && artPage.data){
      artPage.data.latest_songs = list;
      artPage.data.latest_loading = false;
      renderArtistModal();
    }
  } catch(e){
    const hit = artPage.cache.get(ck);
    if (hit && hit.data) hit.data.latest_loading = false;
    if (artPage.open && artPage.name === a && artPage.bid === b && artPage.data){
      artPage.data.latest_loading = false;
      renderArtistModal();
    }
  }
}
async function openArtistPage(name, bid){
  const a = cleanArtistQuery(name);
  const b = String(bid || '').trim();
  if (!a && !b) return;
  if (!ktv.server){ toast('請用「開啟練唱調音器」開啟後再查看歌手頁。', 2600, 'now'); return; }
  const m = $('artistModal'); if (!m) return;
  const ck = b ? ('bid:' + b) : a;
  const hit = artPage.cache.get(ck);
  const fresh = hit && (Date.now() - hit.ts < ART_CACHE_TTL);
  artPage.open = true; artPage.name = a; artPage.bid = b; artPage.tab = 'songs'; artPage.onlyReady = false;
  artPage.loading = !fresh; artPage.err = ''; artPage.data = fresh ? hit.data : null; artPage.album = null; artPage.albumTracks = null;
  m.hidden = false;
  m.onclick = e => { if (e.target === m) closeArtistPage(); };
  renderArtistModal();
  if (fresh){
    if (hit.data && hit.data.latest_loading) fetchArtistLatest(ck, a, b);
    return;
  }
  try {
    const q = '/api/artist_page?name=' + encodeURIComponent(a) + (b ? '&bid=' + encodeURIComponent(b) : '');
    const r = await fetch(q, {cache: 'no-store'});
    const j = await r.json();
    if (!artPage.open || artPage.name !== a || artPage.bid !== b) return;
    if (!r.ok || !j || !j.ok){ artPage.err = (j && j.error) || '載入歌手資料失敗'; }
    else {
      artPage.data = j;
      artPage.cache.set(ck, {ts: Date.now(), data: j});
      if (j.latest_loading) fetchArtistLatest(ck, a, b);
    }
  } catch(e){
    if (!artPage.open || artPage.name !== a || artPage.bid !== b) return;
    artPage.err = '連線失敗，請稍後再試';
  }
  artPage.loading = false;
  renderArtistModal();
}
async function openArtistAlbum(al){
  if (!al) return;
  if (Array.isArray(al.tracks)){
    artPage.album = al; artPage.albumTracks = al.tracks; artPage.albumLoading = false;
    renderArtistModal();
    return;
  }
  if (!al.browse_id) return;
  const hit = artPage.albumCache.get(al.browse_id);
  if (hit && (Date.now() - hit.ts < ART_CACHE_TTL)){
    artPage.album = al; artPage.albumTracks = hit.tracks; artPage.albumLoading = false;
    renderArtistModal();
    return;
  }
  artPage.album = al; artPage.albumTracks = null; artPage.albumLoading = true;
  renderArtistModal();
  try {
    const r = await fetch('/api/album_tracks?id=' + encodeURIComponent(al.browse_id) + '&artist=' + encodeURIComponent(artPage.name), {cache: 'no-store'});
    const j = await r.json();
    if (!artPage.open || !artPage.album || artPage.album.browse_id !== al.browse_id) return;
    const tracks = (r.ok && j && j.ok && Array.isArray(j.tracks)) ? j.tracks : [];
    artPage.albumTracks = tracks;
    if (tracks.length) artPage.albumCache.set(al.browse_id, {ts: Date.now(), tracks});
  } catch(e){
    if (!artPage.open) return;
    artPage.albumTracks = [];
  }
  artPage.albumLoading = false;
  renderArtistModal();
}
// ---- 唯一共用「歌曲資訊（歌手 · 專輯）」連結模組（黑膠舞台、聽歌模式全站共用）----
var songMetaSt = { key: '', cur: null, cache: new Map(), seq: 0 };
function _getSongMetaSt(){
  if (!songMetaSt) songMetaSt = { key: '', cur: null, cache: new Map(), seq: 0 };
  return songMetaSt;
}
async function openSongAlbum(artist, artistBid, albumTitle, albumBid){
  const a = String(artist || '').trim(), ab = String(artistBid || '').trim();
  const al = String(albumTitle || '').trim(), alb = String(albumBid || '').trim();
  if (!alb){ if (a || ab) openArtistPage(a, ab); return; }
  const p = openArtistPage(a, ab);
  artPage.tab = 'albums';
  openArtistAlbum({ title: al || '專輯', browse_id: alb, type: '專輯', year: '' });
  await p;
  if (artPage.open && (!artPage.album || artPage.album.browse_id !== alb)){
    artPage.tab = 'albums';
    openArtistAlbum({ title: al || '專輯', browse_id: alb, type: '專輯', year: '' });
  }
}
function renderSongMeta(boxEl, opts){
  if (!boxEl) return;
  const o = opts || {};
  const smSt = _getSongMetaSt();
  const meta = (smSt.cur && smSt.cur.vid === (ktv.videoId || '') && smSt.cur.song === (ktv.song || '')) ? smSt.cur : null;
  const song = String(ktv.song || '').trim();
  const artist = String((meta && meta.artist) || ktv.artist || '').trim();
  const artistBid = String((meta && meta.artist_bid) || '').trim();
  const album = String((meta && meta.album) || '').trim();
  const albumBid = String((meta && meta.album_bid) || '').trim();
  const showSong = !!(o.showSong && song);
  const savedTog = (boxEl.id === 'ytCdMeta') ? (boxEl.querySelector('#ytCdToggle') || $('ytCdToggle')) : null;
  boxEl.classList.add('songMeta');
  boxEl.classList.toggle('hasTitle', showSong);
  boxEl.textContent = '';
  if (savedTog && !showSong){
    const rail = $('rail');
    if (rail) rail.appendChild(savedTog);
  }
  const vid = String(ktv.videoId || '').trim();
  const hasYt = !!(o.showYt !== false && vid);
  const hasAny = !!(showSong || artist || (o.showAlbum !== false && album) || hasYt);
  if (!hasAny){
    if (o.hideIfEmpty) boxEl.hidden = true;
    return;
  }
  if (o.hideIfEmpty) boxEl.hidden = false;
  const mkYtIco = () => {
    const yt = document.createElement('a');
    yt.className = 'smYtIco';
    yt.href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(vid);
    yt.target = '_blank'; yt.rel = 'noopener noreferrer';
    yt.title = '在 YouTube 開啟原影片';
    yt.setAttribute('aria-label', '在 YouTube 開啟原影片');
    yt.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
    yt.onclick = e => e.stopPropagation();
    return yt;
  };
  let subHost = boxEl;
  if (showSong){
    const head = el('div', 'smHeadRow');
    head.appendChild(el('span', 'smTitle', song));
    const tog = savedTog || $('ytCdToggle');
    if (tog && boxEl.id === 'ytCdMeta') head.appendChild(tog);
    if (hasYt) head.appendChild(mkYtIco());
    boxEl.appendChild(head);
    subHost = el('div', 'smSubRow');
    boxEl.appendChild(subHost);
  }
  let added = 0;
  if (artist){
    const ab = document.createElement('button');
    ab.type = 'button'; ab.className = 'smLink smArtist';
    ab.textContent = artist;
    ab.title = '查看「' + artist + '」熱門歌與專輯';
    ab.onclick = e => { e.stopPropagation(); openArtistPage(artist, artistBid); };
    subHost.appendChild(ab);
    added++;
  }
  if (o.showAlbum !== false && album){
    if (added) subHost.appendChild(el('span', 'smSep', '·'));
    if (albumBid || artist || artistBid){
      const alb = document.createElement('button');
      alb.type = 'button'; alb.className = 'smLink smAlbum';
      alb.textContent = album;
      alb.title = albumBid ? ('查看專輯《' + album + '》曲目') : ('查看「' + artist + '」專輯');
      alb.onclick = e => { e.stopPropagation(); openSongAlbum(artist, artistBid, album, albumBid); };
      subHost.appendChild(alb);
    } else {
      subHost.appendChild(el('span', 'smPlain', album));
    }
    added++;
  }
  if (!showSong && hasYt){
    subHost.appendChild(mkYtIco());
  }
  if (showSong && !added) subHost.remove();
}
function applySongMetaTargets(){
  const hasSong = !!(ktv.song && (ui.state !== 'empty' || ktv.videoId));
  const cdMeta = $('ytCdMeta');
  if (cdMeta){
    if (!hasSong) { cdMeta.textContent = ''; cdMeta.hidden = true; }
    else renderSongMeta(cdMeta, { showSong: true, showAlbum: true, hideIfEmpty: true });
  }
  const lmArt = $('lmArtist');
  if (lmArt && hasSong) renderSongMeta(lmArt, { showAlbum: true });
}
async function syncSongMetaUI(){
  const smSt = _getSongMetaSt();
  const vid = String(ktv.videoId || '').trim();
  const song = String(ktv.song || '').trim();
  const artist = String(ktv.artist || '').trim();
  if (!song || (ui.state === 'empty' && !vid)){
    smSt.key = ''; smSt.cur = null;
    applySongMetaTargets();
    return;
  }
  const key = vid + '|' + song + '|' + artist;
  if (smSt.key === key){
    applySongMetaTargets();
    return;
  }
  smSt.key = key;
  const hit = smSt.cache.get(key);
  if (hit){
    smSt.cur = hit;
    applySongMetaTargets();
    return;
  }
  smSt.cur = { vid, song, artist, artist_bid: '', album: '', album_bid: '' };
  applySongMetaTargets();
  if (!ktv.server) return;
  const my = ++smSt.seq;
  try {
    const q = '/api/song_info?vid=' + encodeURIComponent(vid) + '&song=' + encodeURIComponent(song) + '&artist=' + encodeURIComponent(artist);
    const r = await fetch(q, { cache: 'no-store' });
    const j = await r.json();
    if (my !== smSt.seq || smSt.key !== key) return;
    if (r.ok && j && j.ok){
      const entry = {
        vid, song,
        artist: String(j.artist || artist || '').trim(),
        artist_bid: String(j.artist_bid || '').trim(),
        album: String(j.album || '').trim(),
        album_bid: String(j.album_bid || '').trim(),
      };
      if (smSt.cache.size > 120) smSt.cache.clear();
      smSt.cache.set(key, entry);
      smSt.cur = entry;
      if (!ktv.artist && entry.artist){ ktv.artist = entry.artist; renderTitle(); }
      else applySongMetaTargets();
    }
  } catch(e){}
}
async function toggleArtistSongFav(tr, btnEl){
  if (!tr || !tr.id || btnEl.disabled) return;
  btnEl.disabled = true;
  try {
    const r = await plPost('/api/playlist/toggle', {
      vid: tr.id,
      also_vids: plSongVids(pl.data, tr.id).slice(1, 21),
      song: tr.song || '',
      artist: tr.artist || artPage.name || '',
      title: tr.song || '',
      duration: tr.duration || null,
      channel: (tr.artist || artPage.name || '') + ' - Topic'
    });
    if (r && r.ok){
      const j = r.j || {};
      const added = j.saved != null ? !!j.saved : (j.in_playlist != null ? !!j.in_playlist : !tr.fav);
      tr.fav = added;
      btnEl.classList.toggle('on', tr.fav);
      btnEl.textContent = tr.fav ? '♥' : '♡';
      if (!ui.favVids) ui.favVids = new Set();
      if (added) ui.favVids.add(String(tr.id)); else ui.favVids.delete(String(tr.id));
      plRefreshAllViews();
      if (typeof plLoad === 'function') plLoad();
      toast(tr.fav ? ('已加入我的收藏：' + tr.song) : ('已從我的收藏移出：' + tr.song), 1800, 'now');
    } else {
      toast((r && r.j && r.j.error) || '收藏操作失敗', 2000, 'err');
    }
  } catch(e){ toast('收藏操作失敗', 2000, 'now'); }
  btnEl.disabled = false;
}
function playFromArtistPage(tr){
  const vid = String((tr && (tr.id || tr.vid)) || '').trim();
  if (!vid) return;
  const artist = (tr && tr.artist) || (artPage.data && artPage.data.artist) || artPage.name || '';
  const song = (tr && tr.song) || vid;
  closeArtistPage();
  if (ui.other && typeof closeOther === 'function') closeOther();
  ui.listenAutoPlay = true;
  openRecent({
    song,
    artist,
    mode: 'orig',
    v: {id: vid, title: song, duration: (tr && tr.duration) || null, channel: artist ? (artist + ' - Topic') : 'YouTube Music'}
  });
}
function renderArtistTrackList(body, list, opts){
  opts = opts || {};
  const shown = artPage.onlyReady ? list.filter(x => x.has_melody) : list;
  if (!shown.length){
    body.appendChild(el('div', 'artEmpty', artPage.onlyReady ? '這份清單目前沒有已建立標準音的歌，取消篩選即可看全部。' : '找不到歌曲資料。'));
    return;
  }
  const curArtistName = (artPage.data && artPage.data.artist) || artPage.name || '';
  shown.forEach((tr, i) => {
    const row = document.createElement('div');
    row.className = 'artRow';
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    row.onclick = () => playFromArtistPage(tr);
    row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); playFromArtistPage(tr); } };
    row.appendChild(el('span', 'artRank' + (i < 3 ? ' top3' : ''), String(i + 1)));
    const img = document.createElement('img');
    img.className = 'artThumb'; img.alt = ''; img.loading = 'lazy';
    img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(tr.id) + '/mqdefault.jpg';
    img.onerror = () => { if (tr.thumb && img.src !== tr.thumb) img.src = tr.thumb; else img.style.visibility = 'hidden'; };
    row.appendChild(img);
    const info = el('div', 'artInfo');
    info.appendChild(el('div', 'artSong', tr.song || ''));
    const subParts = [];
    if (opts.showYear && tr.year) subParts.push(tr.year);
    if (tr.album){
      if (opts.showYear && tr.album.trim().toLowerCase() === (tr.song || '').trim().toLowerCase()){
        if (tr.release_type) subParts.push(tr.release_type);
      } else {
        subParts.push(tr.album);
      }
    } else if (opts.showYear && tr.release_type) {
      subParts.push(tr.release_type);
    }
    if (tr.duration){ const mm = Math.floor(tr.duration / 60), ss = String(tr.duration % 60).padStart(2, '0'); subParts.push(mm + ':' + ss); }
    if (subParts.length) info.appendChild(el('div', 'artAl', subParts.join(' · ')));
    row.appendChild(info);
    const right = el('div', 'artRight');
    if (tr.plays_text) right.appendChild(el('span', 'artPlays', tr.plays_text));
    const db = diffBadgeEl(tr.diff);
    if (db) right.appendChild(db);
    const nxtB = document.createElement('button');
    nxtB.type = 'button'; nxtB.className = 'artNextBtn';
    nxtB.title = '排在下一首播放'; nxtB.setAttribute('aria-label', '下一首播放〈' + (tr.song || '') + '〉');
    nxtB.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12M4 11h12M4 16h8M17 14v6M14 17h6"/></svg>';
    nxtB.onclick = e => {
      e.stopPropagation();
      if (typeof enqueuePlayNext === 'function') enqueuePlayNext({ vid: tr.id, song: tr.song || '', artist: curArtistName, title: tr.song || '', dur: tr.duration || null, diff: tr.diff || null });
    };
    right.appendChild(nxtB);
    const favB = document.createElement('button');
    favB.type = 'button'; favB.className = 'artFav' + (tr.fav ? ' on' : '');
    favB.textContent = tr.fav ? '♥' : '♡';
    favB.title = tr.fav ? '從我的收藏移出' : '收藏到我的最愛';
    favB.onclick = e => { e.stopPropagation(); toggleArtistSongFav(tr, favB); };
    const addB = document.createElement('button');
    addB.type = 'button'; addB.className = 'artAddBtn';
    addB.textContent = '＋';
    addB.title = '加入指定歌單或新建歌單';
    addB.setAttribute('aria-label', '把〈' + (tr.song || '') + '〉加入歌單');
    addB.onclick = e => {
      e.stopPropagation();
      const alTitle = tr.album || (artPage.album && artPage.album.title) || '';
      openFavCatPop(addB, {
        vid: String(tr.id || ''),
        song: tr.song || '',
        artist: curArtistName,
        album: alTitle,
        title: tr.song || '',
        dur: tr.duration || null
      });
    };
    right.append(favB, addB);
    row.appendChild(right);
    body.appendChild(row);
  });
}
function renderArtistModal(){
  const m = $('artistModal'); if (!m || !artPage.open) return;
  m.textContent = '';
  const card = el('div', 'artCard');
  const d = artPage.data;
  const head = el('div', 'artHead');
  const ava = document.createElement('img');
  ava.className = 'artAva'; ava.alt = '';
  const firstVid = d && d.songs && d.songs[0] && d.songs[0].id;
  if (d && d.avatar) ava.src = d.avatar;
  else if (firstVid) ava.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(firstVid) + '/mqdefault.jpg';
  else ava.style.visibility = 'hidden';
  head.appendChild(ava);
  const hm = el('div', 'artHeadMeta');
  hm.appendChild(el('div', 'artName', (d && d.artist) || artPage.name));
  const sub = el('div', 'artSub');
  if (artPage.loading){ sub.textContent = '載入熱門歌、播放次數與專輯中…'; }
  else if (artPage.err){ sub.textContent = artPage.err; }
  else if (d){
    if (d.top_plays_text){ const s1 = document.createElement('span'); s1.append('最高播放 ', el('b', null, d.top_plays_text)); sub.appendChild(s1); }
    const s2 = document.createElement('span'); s2.append('熱門 ', el('b', null, String((d.songs || []).length)), ' 首 · 專輯 ', el('b', null, String((d.albums || []).length)), ' 張'); sub.appendChild(s2);
    if (Array.isArray(d.alt_artists) && d.alt_artists.length){
      d.alt_artists.slice(0, 2).forEach(alt => {
        const ab = document.createElement('button');
        ab.type = 'button';
        ab.style.cssText = 'padding:1px 8px;min-height:22px;border-radius:999px;font-size:11.5px;border:1px solid rgba(108,140,255,.45);background:rgba(108,140,255,.12);color:#cddbff;cursor:pointer';
        ab.textContent = '切換同名：' + alt.name + (alt.sub ? '（' + alt.sub.replace(/^藝人\s*[•·]\s*/, '') + '）' : '');
        ab.onclick = () => openArtistPage(alt.name, alt.browse_id);
        sub.appendChild(ab);
      });
    }
  }
  hm.appendChild(sub);
  head.appendChild(hm);
  const cls = document.createElement('button');
  cls.type = 'button'; cls.className = 'artClose'; cls.textContent = '✕'; cls.title = '關閉 (Esc)';
  cls.onclick = closeArtistPage;
  head.appendChild(cls);
  card.appendChild(head);

  if (!artPage.loading && d){
    const bar = el('div', 'artBar');
    const tabs = el('div', 'artTabs');
    const mkT = (k, lbl) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'artTab' + (artPage.tab === k ? ' on' : '');
      b.textContent = lbl;
      b.onclick = () => { artPage.tab = k; if (k === 'songs' || k === 'latest') artPage.album = null; renderArtistModal(); };
      tabs.appendChild(b);
    };
    mkT('songs', '熱門歌 Top ' + ((d.songs || []).length || 20));
    mkT('latest', d.latest_loading ? '最新新歌 …' : ('最新新歌 (' + ((d.latest_songs || []).length) + ')'));
    mkT('albums', '專輯 (' + ((d.albums || []).length) + ')');
    bar.appendChild(tabs);
    if (artPage.tab === 'songs' || artPage.tab === 'latest' || artPage.album){
      const rb = document.createElement('button');
      rb.type = 'button'; rb.className = 'artReadyBtn' + (artPage.onlyReady ? ' on' : '');
      rb.textContent = '已有標準音';
      rb.onclick = () => { artPage.onlyReady = !artPage.onlyReady; renderArtistModal(); };
      bar.appendChild(rb);
    }
    card.appendChild(bar);
  }

  const body = el('div', 'artBody');
  if (artPage.loading){
    body.appendChild(el('div', 'artEmpty', '正在查詢 YouTube Music 熱門排行與專輯…'));
  } else if (artPage.err){
    body.appendChild(el('div', 'artEmpty', artPage.err));
  } else if (d){
    if (artPage.tab === 'songs'){
      renderArtistTrackList(body, d.songs || []);
    } else if (artPage.tab === 'latest'){
      if (d.latest_loading) body.appendChild(el('div', 'artEmpty', '正在背景整理最新 20 首新歌…'));
      else renderArtistTrackList(body, d.latest_songs || [], { showYear: true });
    } else if (artPage.album){
      const bb = el('div', 'artBackBar');
      const bk = document.createElement('button');
      bk.type = 'button'; bk.className = 'artBackBtn';
      bk.innerHTML = '<svg class="ico" style="width:14px;height:14px" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>所有專輯</span>';
      bk.onclick = () => { artPage.album = null; artPage.albumTracks = null; renderArtistModal(); };
      bb.appendChild(bk);
      const hero = el('div', 'artAlHero');
      const trs = Array.isArray(artPage.albumTracks) ? artPage.albumTracks : [];
      const covUrl = artPage.album.thumb || (trs[0] && trs[0].id ? ('https://i.ytimg.com/vi/' + encodeURIComponent(trs[0].id) + '/mqdefault.jpg') : '');
      if (covUrl){
        const hc = document.createElement('img');
        hc.className = 'artAlHeroCov'; hc.alt = ''; hc.src = covUrl;
        hc.onerror = () => { hc.style.display = 'none'; };
        hero.appendChild(hc);
      }
      const hm2 = el('div', 'artAlHeroMeta');
      hm2.appendChild(el('div', 'artAlHeroTitle', artPage.album.title || ''));
      const amParts = [artPage.album.type, artPage.album.year, trs.length ? (trs.length + ' 首') : ''].filter(Boolean);
      if (amParts.length) hm2.appendChild(el('div', 'artAlHeroSub', amParts.join(' · ')));
      hero.appendChild(hm2);
      if (trs.length){
        const curArt = (d && d.artist) || artPage.name || '';
        const alTitle = artPage.album.title || '';
        const alTracks = trs.filter(t => t && t.id).map(t => ({
          vid: String(t.id), song: t.song || '', artist: curArt, album: alTitle,
          title: t.song || '', dur: t.duration || null
        }));
        const allFav = alTracks.length > 0 && alTracks.every(t => ui.favVids && ui.favVids.has(t.vid));
        const acts = el('div', 'artAlActs');
        const pb = document.createElement('button');
        pb.type = 'button'; pb.className = 'artAlPlayBtn';
        pb.innerHTML = '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg><span>播放整張</span>';
        pb.onclick = () => {
          const rest = trs.slice(1).map(t => ({ vid: t.id, song: t.song || '', artist: curArt, title: t.song || '', dur: t.duration || null, diff: t.diff || null }));
          if (typeof playNextQueue !== 'undefined' && Array.isArray(playNextQueue)){
            playNextQueue = rest.concat(playNextQueue.filter(x => !rest.some(r => r.vid === x.vid)));
          }
          playFromArtistPage(trs[0]);
        };
        const favAl = document.createElement('button');
        favAl.type = 'button'; favAl.className = 'artAlActBtn' + (allFav ? ' on' : '');
        favAl.textContent = allFav ? '♥ 已收藏整張' : '♡ 收藏整張';
        favAl.title = allFav ? '將整張專輯從我的收藏移出' : '把這張專輯全部曲目加入我的收藏';
        favAl.onclick = async () => {
          favAl.disabled = true;
          await plBatchAssignTracks('fav', !allFav, alTracks, '我的收藏');
          trs.forEach(t => { t.fav = !allFav; });
          favAl.disabled = false;
          renderArtistModal();
        };
        const addAl = document.createElement('button');
        addAl.type = 'button'; addAl.className = 'artAlActBtn';
        addAl.textContent = '＋ 加入歌單';
        addAl.title = '選擇要把整張專輯加入哪個歌單，或直接新建歌單';
        addAl.onclick = e => {
          e.stopPropagation();
          openFavCatPop(addAl, {
            isBatch: true,
            label: '專輯《' + alTitle + '》（共 ' + alTracks.length + ' 首）',
            defaultNewName: alTitle,
            tracks: alTracks
          });
        };
        acts.append(pb, favAl, addAl);
        hero.appendChild(acts);
      }
      bb.appendChild(hero);
      body.appendChild(bb);
      if (artPage.albumLoading) body.appendChild(el('div', 'artEmpty', '載入專輯曲目與播放次數中…'));
      else renderArtistTrackList(body, trs);
    } else {
      const als = d.albums || [];
      if (!als.length){
        body.appendChild(el('div', 'artEmpty', '找不到這位歌手的專輯列表。'));
      } else {
        const grid = el('div', 'artAlGrid');
        const curArt = (d && d.artist) || artPage.name || '';
        als.forEach(al => {
          const wrap = el('div', 'artAlWrap');
          const ac = document.createElement('button');
          ac.type = 'button'; ac.className = 'artAlCard';
          ac.onclick = () => openArtistAlbum(al);
          const cov = document.createElement('img');
          cov.className = 'artAlCov'; cov.alt = ''; cov.loading = 'lazy';
          if (al.thumb) cov.src = al.thumb;
          cov.onerror = () => { cov.style.visibility = 'hidden'; };
          ac.appendChild(cov);
          ac.appendChild(el('div', 'artAlTitle', al.title || ''));
          ac.appendChild(el('div', 'artAlMeta', [al.year, al.type].filter(Boolean).join(' · ')));
          const cFav = document.createElement('button');
          cFav.type = 'button'; cFav.className = 'artAlFavChip';
          cFav.textContent = '♡';
          cFav.title = '把整張專輯《' + (al.title || '') + '》加入我的收藏（點進去也可選指定歌單）';
          cFav.setAttribute('aria-label', '收藏整張專輯《' + (al.title || '') + '》');
          cFav.onclick = async e => {
            e.stopPropagation();
            cFav.disabled = true; cFav.textContent = '…';
            try {
              let tracks = Array.isArray(al.tracks) ? al.tracks : null;
              if (!tracks && al.browse_id){
                const hit = artPage.albumCache.get(al.browse_id);
                if (hit && Array.isArray(hit.tracks) && hit.tracks.length) tracks = hit.tracks;
                else {
                  const r = await fetch('/api/album_tracks?id=' + encodeURIComponent(al.browse_id) + '&artist=' + encodeURIComponent(curArt), {cache: 'no-store'});
                  const j = r.ok ? await r.json().catch(() => null) : null;
                  tracks = (j && Array.isArray(j.tracks)) ? j.tracks : [];
                  if (tracks.length) artPage.albumCache.set(al.browse_id, {ts: Date.now(), tracks});
                }
              }
              const list = (tracks || []).filter(t => t && t.id).map(t => ({
                vid: String(t.id), song: t.song || '', artist: curArt, album: al.title || '',
                title: t.song || '', dur: t.duration || null
              }));
              if (!list.length){ toast('找不到這張專輯的曲目', 2000, 'now'); cFav.textContent = '♡'; return; }
              const ok = await plBatchAssignTracks('fav', true, list, '我的收藏', {silent: true});
              if (ok){
                cFav.textContent = '♥'; cFav.classList.add('on');
                toast('已收藏整張《' + (al.title || '專輯') + '》（' + list.length + ' 首）✓', 2200, 'now');
              } else { cFav.textContent = '♡'; }
            } finally { cFav.disabled = false; }
          };
          wrap.append(ac, cFav);
          grid.appendChild(wrap);
        });
        body.appendChild(grid);
      }
    }
  }
  card.appendChild(body);
  m.appendChild(card);
}

function sugSyncClearBtn(){
  const cl = $('kClear'), inp = $('kSong');
  if (cl && inp) cl.hidden = !inp.value.trim();
}
// 繁簡↔日文新字體統一搜尋正規化（含 晚→晩、怪獸→怪獣 等常用繁簡日字，0ms 精準比對）
const _SUG_JP_FROM = '獸兽櫻樱淚泪氣气聲廣广澤泽藝艺繪绘國學樂乐邊边實实變变戀關关轉转龍龙劍剑黑萬當對对傳传鐵铁聽听點獨發发賣卖殘壞坏歸归應应總总續续讀读譯译證证讓让讚赞輕轻遲迟醉隱隐靜顏颜驅驱驗验驛驿體髮鬥斗黃螢萤戰战惡恶寶數歲岁樣样權权畫經经藥药觀观覺觉豐丰雜杂靈灵騷骚齡龄晚呗說说來會步沒每滿满无爲为兩两價价假餘佛兒儿黨圓圆寫處处區醫單单嚴严圖图團团壓压禮亂歷历淺溫燈燒烧營营爭狀狹獻盡眞稱穩稳絲丝綠绿繼继與舉举舊藏號蟲裝裡覽览賴赖贊辭鄉乡釋释錄录錢钱隨險险雙雞鸡顯显麥默齊齐齒齿龜龟曉晓晝亞亚戶麵爱梦风云电车鸟鱼马门开间时书语话红莲华蓝银错镜钟离难雾优伤傑伦邓张陈东飞见问闻阳阴长闪闭愿头题鸣丽记词诗谁请谢认叶线练达远选还铃钢键锁惊响师';
const _SUG_JP_TO   = '獣獣桜桜涙涙気気声広広沢沢芸芸絵絵国学楽楽辺辺実実変変恋関関転転竜竜剣剣黒万当対対伝伝鉄鉄聴聴点独発発売売残壊壊帰帰応応総総続続読読訳訳証証譲譲賛賛軽軽遅遅酔隠隠静顔顔駆駆験験駅駅体髪闘闘黄蛍蛍戦戦悪悪宝数歳歳様様権権画経経薬薬観観覚覚豊豊雑雑霊霊騒騒齢齢晩唄説説来会歩没毎満満無為為両両価価仮余仏児児党円円写処処区医単単厳厳図図団団圧圧礼乱歴歴浅温灯焼焼営営争状狭献尽真称穏穏糸糸緑緑継継与挙挙旧蔵号虫装裏覧覧頼頼賛辞郷郷釈釈録録銭銭随険険双鶏鶏顕顕麦黙斉斉歯歯亀亀暁暁昼亜亜戸麺愛夢風雲電車鳥魚馬門開間時書語話紅蓮華藍銀錯鏡鐘離難霧優傷杰倫鄧張陳東飛見問聞陽陰長閃閉願頭題鳴麗記詞詩誰請謝認葉線練達遠選還鈴鋼鍵鎖驚響師';
const _SUG_KANJI_MAP = (() => {
  const m = Object.create(null);
  for (let i = 0; i < _SUG_JP_FROM.length; i++) m[_SUG_JP_FROM[i]] = _SUG_JP_TO[i];
  return m;
})();
function normSearch(s){
  const b = norm(s);
  if (!b) return '';
  let out = '';
  for (let i = 0; i < b.length; i++) out += _SUG_KANJI_MAP[b[i]] || b[i];
  return out;
}
// 清單裡的搜尋（歌單頁、待播清單、迷你歌單）共用：繁簡／日文字體互通（打「間距」也找得到寫成「间距」的歌，反過來也行），
// 空白分開的每個字詞都要出現在歌名／歌手／標題其中一欄（12-18 評審）
function textMatchesQuery(parts, q){
  const toks = String(q || '').trim().split(/\s+/).map(normSearch).filter(Boolean);
  if (!toks.length) return true;
  const hs = (parts || []).map(x => normSearch(x)).filter(Boolean);
  const all = hs.join('');
  return toks.every(t => all.includes(t) || hs.some(h => h.includes(t)));
}
// 常用歌手別名比對表（日／英／中多寫法互通）
const _SUG_ARTIST_ALIAS_MAP = (() => {
  const groups = [
    ['yuri', 'yuuri', '優里', '优里'],
    ['tuki', 'tuki.', 'ツキ'],
    ['yoasobi', 'ヨアソビ', '夜遊'],
    ['vaundy', 'バウンディ'],
    ['higedan', 'official髭男dism', 'officialhigedandism', '髭男', '官髭', 'ひげだん'],
    ['yorushika', 'ヨルシカ', '夜鹿'],
    ['aimyon', 'あいみょん', '愛繆', '爱缪'],
    ['kenshi', 'kenshiyonezu', 'yonezukenshi', '米津玄師', '米津玄师', '米津', 'hachi'],
    ['ado', 'アド'],
    ['lisa', 'リサ'],
    ['jay', 'jaychou', '周杰倫', '周杰伦', '周董'],
    ['jj', 'jjlin', '林俊傑', '林俊杰'],
    ['gem', 'g.e.m', 'g.e.m.', '鄧紫棋', '邓紫棋'],
    ['kinggnu', 'キングヌー'],
    ['backnumber', 'バックナンバー'],
    ['mrsgreenapple', 'mrs.greenapple', 'mga', 'ミセス'],
    ['radwimps', 'ラッドウィンプス'],
    ['oneokrock', 'oor', 'ワンオク'],
    ['fujiikaze', '藤井風', '藤井风'],
    ['imase', 'イマセ'],
    ['creepynuts', 'クリーピーナッツ'],
    ['zutomayo', 'ずっと真夜中でいいのに'],
    ['eason', 'easonchan', '陳奕迅', '陈奕迅'],
    ['mayday', '五月天'],
    ['ericchou', '周興哲', '周兴哲'],
    ['crowdlu', '盧廣仲', '卢广仲'],
    ['yogalin', '林宥嘉'],
    ['hebe', 'hebetien', '田馥甄'],
    ['amei', 'a-mei', '張惠妹', '张惠妹', '阿妹'],
    ['jolin', 'jolintsai', '蔡依林'],
    ['iu', '아이유', '李知恩']
  ];
  const m = Object.create(null);
  for (const g of groups){
    const nList = [...new Set(g.map(x => normSearch(x)).filter(Boolean))];
    for (const k of nList){
      const cur = m[k] ? new Set(m[k]) : new Set();
      nList.forEach(v => cur.add(v));
      m[k] = [...cur];
    }
  }
  return m;
})();
function _sugAliasTerms(tok){
  const t = normSearch(tok);
  if (!t) return [];
  const stripped = t.replace(/^\.+|\.+$/g, '');
  return _SUG_ARTIST_ALIAS_MAP[t] || (stripped && _SUG_ARTIST_ALIAS_MAP[stripped]) || [t];
}
function _sugQueryTokens(q){
  return String(q || '').trim()
    .split(/[\s/／,，、+＋&＆×|｜]+/)
    .map(t => normSearch(t.replace(/^[.\-–—_()（）【】「」『』]+|[.\-–—_()（）【】「」『』]+$/g, '')))
    .filter(Boolean);
}
function _sugTokMatches(tok, normText, rawLower){
  const alts = _sugAliasTerms(tok);
  for (const a of alts){
    if (!a) continue;
    if (/^[a-z0-9]{1,2}$/.test(a)){
      const esc = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (rawLower && new RegExp('(?:^|[^a-z0-9])' + esc + '(?:$|[^a-z0-9])').test(rawLower)) return true;
      continue;
    }
    if (normText.includes(a)) return true;
  }
  return false;
}
function sugLocalMatches(q){
  const nq = normSearch(q);
  if (!nq) return { artists: [], songs: [] };
  const toks = _sugQueryTokens(q);
  const songMap = new Map();
  const artMap = new Map();
  const addSong = (id, song, artist, dur, hasMel, baseBoost) => {
    const s = String(song || '').trim();
    if (!s) return;
    const a = String(artist || '').trim();
    const ns = normSearch(s), na = normSearch(a), comb = ns + ' ' + na;
    const rawLower = (s + ' ' + a).toLowerCase();
    let sc = 0;
    if (ns === nq) sc = 100;
    else if (na === nq || (na && _sugTokMatches(nq, na, a.toLowerCase()))) sc = 72;
    else if (ns.startsWith(nq)) sc = 82;
    else if (ns.includes(nq)) sc = 64;
    else if (na.includes(nq)) sc = 48;
    else if (toks.length >= 2 && toks.every(t => _sugTokMatches(t, comb, rawLower))) sc = 88;
    if (sc <= 0) return;
    sc += (baseBoost || 0) + (hasMel ? 10 : 0);
    const key = id || (ns + '|' + na);
    const prev = songMap.get(key);
    if (!prev || sc > prev._sc){
      songMap.set(key, {
        kind: 'song', id: id || '', song: s, artist: a,
        title: a ? (s + ' - ' + a) : s,
        duration: dur || null,
        thumb: id ? ('https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/mqdefault.jpg') : '',
        has_melody: !!hasMel, _sc: sc
      });
    }
    if (a && (na === nq || na.includes(nq) || _sugTokMatches(nq, na, a.toLowerCase()))){
      const ak = na;
      const cur = artMap.get(ak);
      artMap.set(ak, { kind: 'artist', name: a, thumb: '', subs: '', _cnt: (cur ? cur._cnt : 0) + 1, _exact: na === nq ? 1 : 0 });
    }
  };
  // 1. 最近唱過
  for (const r of (loadRecent() || [])){
    addSong(r.v && r.v.id, r.song, r.artist, r.v && r.v.duration, false, 6);
  }
  // 2. 我的歌單／收藏（含所有日文／英文／韓文歌，0ms 必中！）
  for (const it of ((pl && pl.data && pl.data.items) || [])){
    if (!it || (it.status === 'skipped' && it.skip_kind === 'unavailable')) continue;
    addSong(it.vid, it.song || it.title, it.artist || it.channel, it.dur, !!(it.has_melody || it.status === 'done'), 5);
  }
  // 3. 首頁熱門與已備好標準音清單（記憶體既有，0ms）
  const cd = ui && ui.charts && ui.charts.data;
  if (cd){
    for (const it of [...(cd.ready || []), ...(cd.hot || [])]){
      if (!it) continue;
      addSong(it.vid || it.id, it.song || it.title, it.artist, it.dur || it.duration, !!it.has_melody, 2);
    }
  }
  const songs = [...songMap.values()].sort((a, b) => b._sc - a._sc).slice(0, 18);
  const artists = [...artMap.values()].sort((a, b) => (b._exact - a._exact) || (b._cnt - a._cnt)).slice(0, 3);
  return { artists, songs };
}
// 歌手列去重：「Jay Chou」「周杰倫」「周杰倫 」顯示出來是同一位，只留一列（比對用顯示名）
function dedupSugArtists(list){
  const seen = new Set(), out = [];
  for (const a of (list || [])){
    if (!a) continue;
    const k = normSearch(plArtistCanon(a.name) || a.name || '');
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(a);
  }
  return out;
}
function sugMergeLocalAndOnline(q, onlineArtists, onlineSongs, maxSongs){
  const cap = maxSongs || 20;
  const loc = sugLocalMatches(q);
  const artists = [], seenArt = new Set();
  for (const a of [...(onlineArtists || []), ...loc.artists]){
    if (!a || !a.name) continue;
    const k = normSearch(plArtistCanon(a.name) || a.name);
    if (!k || seenArt.has(k)) continue;
    seenArt.add(k);
    artists.push({ kind: 'artist', name: a.name, thumb: a.thumb || '', subs: a.subs || '', browseId: a.browseId || '' });
    if (artists.length >= 3) break;
  }
  const songs = [], seenVid = new Set(), seenKey = new Set();
  const pushSong = s => {
    if (!s || !s.song) return;
    const vid = String(s.id || '').trim();
    const sk = normSearch(s.song) + '|' + normSearch(s.artist || '');
    if (vid && seenVid.has(vid)) return;
    if (!vid && seenKey.has(sk)) return;
    if (vid) seenVid.add(vid);
    seenKey.add(sk);
    songs.push({
      kind: 'song', id: vid, song: s.song, artist: s.artist || '',
      title: s.title || (s.artist ? (s.song + ' - ' + s.artist) : s.song),
      duration: s.duration || null,
      thumb: s.thumb || (vid ? ('https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg') : ''),
      has_melody: !!s.has_melody
    });
  };
  // 本機精準命中（含歌單內日文／英文歌！）優先排前，再排 YT Music 官方歌曲，最後補其餘本機命中
  for (const s of loc.songs) if (s._sc >= 68) pushSong(s);
  for (const s of (onlineSongs || [])) pushSong(s);
  for (const s of loc.songs) if (songs.length < cap) pushSong(s);
  return { artists, songs: songs.slice(0, cap) };
}
async function sugQueryOnline(q, expand){
  q = String(q || '').trim();
  if (!q || !ktv.server) return null;
  const ck = q.toLowerCase() + (expand ? '|exp' : '');
  const hit = sug.cache.get(ck);
  if (hit && Date.now() - hit.ts < 300000) return hit.data;
  if (sug.inflight && sug.inflight.ck === ck) return sug.inflight.promise;
  if (sug.abort){ try { sug.abort.abort(); } catch(e){} }
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  sug.abort = ac;
  const p = (async () => {
    try {
      const url = '/api/quick_search?q=' + encodeURIComponent(q) + (expand ? '&expand=1' : '');
      const r = await fetch(url, ac ? { signal: ac.signal } : undefined);
      if (!r.ok) return null;
      const j = await r.json();
      if (j && j.ok){
        if (sug.cache.size > 160) sug.cache.delete(sug.cache.keys().next().value);
        sug.cache.set(ck, { ts: Date.now(), data: j });
        return j;
      }
    } catch(e){
      return null;
    } finally {
      if (sug.inflight && sug.inflight.ck === ck) sug.inflight = null;
    }
    return null;
  })();
  sug.inflight = { ck, promise: p };
  return p;
}
// 12-18 評審2：點搜尋結果卻播到隔壁那首 → 原因＝網路結果晚到、在手指按下去和放開之間把整張清單換掉，原本按的那列（依順序編號）變成別首。
// 修法：(1) 每一列的點擊直接綁「那一列的歌」，不再靠順序編號；(2) 滑鼠／手指在清單上（按著、或剛動過 0.35 秒內）時，同一個搜尋字的重畫先等一下再畫
const sugPtr = { down: false, ts: 0 };
(function(){
  const bx = $('sug'); if (!bx) return;
  const touch = () => { sugPtr.ts = Date.now(); };
  bx.addEventListener('pointerdown', () => { sugPtr.down = true; touch(); }, true);
  const up = () => { sugPtr.down = false; touch(); };
  bx.addEventListener('pointerup', up, true);
  bx.addEventListener('pointercancel', up, true);
  bx.addEventListener('pointermove', touch, true);
  bx.addEventListener('pointerover', touch, true);
})();
function sugShowRich(artists, songs, q, head, loading, expanded){
  const bx = $('sug');
  const busy = bx && !bx.hidden && sug.lay && sug.lay.q === q && ((sugPtr.down && Date.now() - sugPtr.ts < 1500) || Date.now() - sugPtr.ts < 350);
  clearTimeout(sug.deferT);
  if (busy){
    const my = sug.seq;
    sug.deferT = setTimeout(() => { if (my === sug.seq) sugShowRich(artists, songs, q, head, loading, expanded); }, 380);
    return;
  }
  const keepTop = (bx && !bx.hidden && sug.lay && sug.lay.q === q) ? bx.scrollTop : 0;
  sugShowRichNow(artists, songs, q, head, loading, expanded);
  if (keepTop && bx) bx.scrollTop = keepTop;
}
function sugShowRichNow(artists, songs, q, head, loading, expanded){
  const box = $('sug'); box.textContent = ''; sug.items = []; sug.on = -1;
  artists = dedupSugArtists(artists);
  const aList = artists || [], sList = songs || [];
  if (!aList.length && !sList.length && !loading && !q){ box.hidden = true; return; }
  const frag = document.createDocumentFragment();
  if (!q && ktv.song && ui.state !== 'empty'){
    const idx = sug.items.length;
    sug.items.push({ kind: 'switch_ver' });
    const vb = el('button', 'siMore', '換〈' + ktv.song + '〉的其他影片版本（MV／現場／伴奏）');
    vb.type = 'button'; vb.setAttribute('role', 'option'); vb.tabIndex = -1;
    vb.style.marginTop = '0'; vb.style.marginBottom = '4px';
    vb.onmousedown = e => e.preventDefault();
    { const itRef = sug.items[idx]; vb.onclick = () => sugPickItem(itRef); }
    frag.appendChild(vb);
  }
  const addArtists = (list, hd) => {
    if (!list.length) return;
    frag.appendChild(el('div', 'hd', hd || '歌手'));
    list.forEach(a => {
      const idx = sug.items.length;
      sug.items.push(Object.assign({ kind: 'artist' }, a));
      const b = el('button', 'si'); b.type = 'button'; b.setAttribute('role', 'option'); b.tabIndex = -1;
      const img = document.createElement('img'); img.className = 'siAva'; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
      if (a.thumb) img.src = a.thumb;
      else img.style.opacity = '.25';
      img.onerror = () => { img.style.visibility = 'hidden'; };
      const info = el('div', 'siInfo');
      info.appendChild(el('span', 't', plArtistCanon(a.name) || a.name));
      info.appendChild(el('span', 'a', a.subs ? ('歌手 · ' + a.subs) : '查看熱門排行與全部專輯'));
      const badge = el('span', 'siBadge art', '歌手 ↗');
      b.append(img, info, badge);
      b.onmousedown = e => e.preventDefault();
      const itRef = sug.items[idx];
      b.onclick = () => sugPickItem(itRef);
      frag.appendChild(b);
    });
  };
  // 12-18 想學唱歌的人（複評）：本機的歌先出來，約 1 秒後網路的「歌手」列插在最上面，整個清單往下推約 90 像素，點到歌手頁。
  // 同一個搜尋字：歌第一次出現在畫面上時，上面有哪幾位歌手就固定那幾位；之後才到的歌手放在歌的下面，已經在畫面上的歌不動
  const ak = a => normSearch((a && a.name) || '');
  if (!sug.lay || sug.lay.q !== q) sug.lay = {q, top: null};
  if (!sug.lay.top && sList.length) sug.lay.top = new Set(aList.map(ak));
  const topSet = sug.lay.top;
  const aTop = topSet ? aList.filter(a => topSet.has(ak(a))) : aList, aLate = topSet ? aList.filter(a => !topSet.has(ak(a))) : [];
  addArtists(aTop);
  if (sList.length){
    frag.appendChild(el('div', 'hd', head || ('歌曲 · ' + sList.length)));
    let otherHd = '';
    sugOrderSongs(sList, q).forEach(s => {
      if (s._other && otherHd !== s._other){ otherHd = s._other; frag.appendChild(el('div', 'hd', s._other === 'same' ? '同歌手其他歌' : '其他相關的歌')); }
      const idx = sug.items.length;
      sug.items.push(Object.assign({ kind: 'song' }, s));
      const b = el('div', 'si'); b.setAttribute('role', 'option'); b.tabIndex = -1;
      if (s.thumb || s.id){
        const img = document.createElement('img'); img.className = 'siCov'; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
        img.src = s.thumb || ('https://i.ytimg.com/vi/' + encodeURIComponent(s.id) + '/mqdefault.jpg');
        img.onerror = () => { img.style.visibility = 'hidden'; };
        b.appendChild(img);
      }
      const info = el('div', 'siInfo');
      info.appendChild(el('span', 't', s.song));
      const artDisp = s.artist ? plArtistCanon(s.artist) : '';
      const durTxt = s.duration ? mmss(s.duration) : '';
      if (artDisp || durTxt){
        const subEl = el('span', 'a');
        if (artDisp){
          subEl.appendChild(makeArtistEl('', artDisp, {
            rawName: s.artist,
            stopMouseDown: true,
            onOpen: () => { sugHide(); if (typeof setSearchOpen === 'function') setSearchOpen(false); }
          }));
        }
        if (durTxt) subEl.append(document.createTextNode((artDisp ? ' · ' : '') + durTxt));
        info.appendChild(subEl);
      }
      b.appendChild(info);
      if (s.id){
        const ab = el('span', 'siBadge addPl', '＋');
        ab.setAttribute('role', 'button');
        ab.title = '加入歌單或新建歌單';
        ab.onmousedown = e => { e.preventDefault(); e.stopPropagation(); };
        ab.onclick = e => {
          e.preventDefault(); e.stopPropagation();
          openFavCatPop(ab, { vid: String(s.id), song: s.song || '', artist: s.artist || '', title: s.title || s.song || '', dur: s.duration || null });
        };
        b.appendChild(ab);
      }
      if (sugListenHere()){
        const pb = el('span', 'siBadge prac', '練唱這首');
        pb.setAttribute('role', 'button'); pb.title = '進練唱頁唱這首（有音高線與評分）';
        pb.onmousedown = e => { e.preventDefault(); e.stopPropagation(); };
        pb.onclick = e => { e.preventDefault(); e.stopPropagation(); sugPickItem(sug.items[idx], {practice: true}); };
        b.appendChild(pb);
      } else if (s.has_melody) b.appendChild(el('span', 'siBadge mel', '可練唱'));
      b.title = sugListenHere() ? '點一下直接播放' : '換成這首來練';
      b.onmousedown = e => e.preventDefault();
      const itRef = sug.items[idx];
      b.onclick = () => sugPickItem(itRef);
      frag.appendChild(b);
    });
  }
  addArtists(aLate, aTop.length ? '其他歌手' : '歌手');
  if (loading && !aList.length && !sList.length){
    frag.appendChild(el('div', 'hd', '搜尋「' + q + '」中…'));
  }
  if (q && !expanded){
    const idx = sug.items.length;
    sug.items.push({ kind: 'expand_more', q });
    const mb = el('button', 'siMore', '展開更多「' + q + '」相關歌曲與音樂影片 ↓');
    mb.type = 'button'; mb.setAttribute('role', 'option'); mb.tabIndex = -1;
    mb.onmousedown = e => e.preventDefault();
    { const itRef = sug.items[idx]; mb.onclick = () => sugPickItem(itRef); }
    frag.appendChild(mb);
  }
  box.appendChild(frag);
  const wasHidden = box.hidden;
  box.hidden = false;
  if (wasHidden) sugPos();
}
function sugShow(items, head, artistBanner){
  const artists = artistBanner ? [{ name: artistBanner, thumb: '', subs: '' }] : [];
  sugShowRich(artists, items || [], '', head || '', false);
}
function sugHide(){
  $('sug').hidden = true; sug.items = []; sug.on = -1; sug.seq++; sug.lay = null;
  clearTimeout(sug.timer);
  if (sug.abort){ try { sug.abort.abort(); } catch(e){} sug.abort = null; }
}
function sugMark(k){
  sug.on = k;
  const rows = [...$('sug').querySelectorAll('.si, .siMore')];
  rows.forEach((b, i) => { b.classList.toggle('on', i === k); if (i === k) b.scrollIntoView({block: 'nearest'}); });
}
// 首頁／歌單等非練唱畫面：點搜尋結果＝留在原頁直接播（跟首頁榜單一樣）；練唱頁裡搜尋＝換歌留在練唱頁
// 首頁、其他頁、聽歌模式點搜尋結果：留在原頁直接播（12-18 評審：聽歌模式點了只載入不播，跟首頁不一致）
function sugListenHere(){ return (ui.state === 'empty' || !!ui.other || (typeof isListenActive === 'function' && isListenActive())) && !ktv.rec; }
// 搜尋排序：尊重後端全詞命中結果，將「歌名＋歌手／標題合起來命中所有查詢詞（含異體字與歌手別名、合唱與 Cover）」排最前面，絕不壓到 other
function sugOrderSongs(list, q){
  const nq = normSearch(String(q || '').replace(/\s+/g, ''));
  if (!nq || !Array.isArray(list)) return list || [];
  const toks = _sugQueryTokens(q);
  const close = (a, b) => {
    if (!a || !b) return false;
    if (a.includes(b) || b.includes(a)) return true;
    const bs = [...b]; let n = 0; const as = [...a];
    bs.forEach(c => { if (as.includes(c)) n++; });
    return bs.length >= 2 && n / bs.length >= 0.70 && Math.abs(as.length - bs.length) <= 3;
  };
  const allHit = [], closeHit = [], other = [];
  list.forEach(x => {
    const rawS = String((x && x.song) || ''), rawA = String((x && x.artist) || ''), rawT = String((x && x.title) || '');
    const ns = normSearch(rawS), na = normSearch(rawA), nt = normSearch(rawT);
    const comb = ns + ' ' + na + ' ' + nt;
    const rawLower = (rawS + ' ' + rawA + ' ' + rawT).toLowerCase();
    let tokHits = 0;
    for (const t of toks){
      if (_sugTokMatches(t, comb, rawLower) || (ns && close(ns, t))) tokHits++;
    }
    const isAllTok = toks.length >= 1 && tokHits === toks.length;
    if (isAllTok){ allHit.push(x); return; }
    const rest = na && nq.includes(na) ? nq.replace(na, '') : '';
    const artMatch = !!(na && (nq === na || _sugTokMatches(nq, na, rawA.toLowerCase())));
    const isClose = !ns || close(ns, nq) || (rest && close(ns, rest)) || artMatch || (toks.length >= 2 && tokHits >= Math.ceil(toks.length * 0.6));
    (isClose ? closeHit : other).push(x);
  });
  const top = allHit.concat(closeHit);
  if (!top.length) return list.map(x => Object.assign({}, x, {_other: false}));
  const hitArts = new Set(top.map(x => plArtistKey(x && x.artist)).filter(Boolean));
  const sameOther = [], relOther = [];
  other.forEach(x => {
    const isSame = hitArts.has(plArtistKey(x && x.artist));
    (isSame ? sameOther : relOther).push(Object.assign({}, x, {_other: isSame ? 'same' : 'rel'}));
  });
  return top.map(x => Object.assign({}, x, {_other: false})).concat(sameOther, relOther);
}
function sugPick(k, popts){ return sugPickItem(sug.items[k], popts); }
function sugPickItem(it, popts){
  popts = popts || {};
  if (!it) return;
  if (it.kind === 'artist' || it._artistOnly){
    const nm = it.name || it.song;
    sugHide(); setSearchOpen(false); openArtistPage(nm, it.browse_id || '');
    return;
  }
  if (it.kind === 'switch_ver'){
    sugHide(); setSearchOpen(false);
    if (typeof openVersionList === 'function') openVersionList();
    return;
  }
  if (it.kind === 'expand_more'){
    const qExp = it.q || $('kSong').value.trim();
    const my = ++sug.seq;
    const box = $('sug');
    const mb = box && box.querySelector('.siMore');
    if (mb) mb.textContent = '正在擴大搜尋更多「' + qExp + '」相關歌曲…';
    sugQueryOnline(qExp, true).then(j => {
      if (my !== sug.seq) return;
      const merged = sugMergeLocalAndOnline(qExp, (j && j.artists) || [], (j && j.songs) || [], 40);
      const prevScroll = box ? box.scrollTop : 0;
      sugShowRich(merged.artists, merged.songs, qExp, '全部相關結果 · ' + merged.songs.length, false, true);
      if (box) box.scrollTop = prevScroll;
    });
    return;
  }
  if (it.kind === 'more_yt'){
    sugHide(); setSearchOpen(false);
    ktvSearchYtFallback(it.q || $('kSong').value.trim(), '', { showList: true });
    return;
  }
  const listenHere = !popts.practice && sugListenHere();
  if (listenHere && it.id){
    // 跟首頁榜單同一套：留在原頁直接播，底部播放條出現；下一首＝這次搜尋結果的下一首
    const songs = sug.items.filter(x => x && x.kind === 'song' && x.id).map(x => ({vid: String(x.id), song: x.song, artist: x.artist || '', title: x.title || x.song, dur: x.duration || null, mode: 'orig'}));
    sugHide(); setSearchOpen(false);
    $('kSong').value = ''; sugSyncClearBtn();
    if (String(ktv.videoId || '') === String(it.id) && ktv.ready){
      if (typeof lmTogglePlay === 'function') lmTogglePlay();
      return;
    }
    ui.quickQueue = {source: 'search', label: '搜尋結果', items: songs};
    ui.listenAutoPlay = true;
    openRecent({song: it.song || '', artist: it.artist || '', mode: 'orig',
      v: {id: it.id, title: it.title || (it.artist ? (it.song + ' - ' + it.artist) : it.song), duration: it.duration || null, channel: it.artist || ''}}, {keepView: true});
    return;
  }
  $('kSong').value = it.song || ''; $('kArtist').value = it.artist || '';
  sugSyncClearBtn();
  sugHide(); setSearchOpen(false);
  if (popts.practice){ if (typeof leaveListenForSing === 'function') leaveListenForSing(); }
  if (popts.practice && it.id){ ui.listenAutoPlay = false; if (ui.other && typeof closeOther === 'function') closeOther(); }
  // 已有精準官方影片 ID：直接秒開，不再浪費時間跑第二次搜尋！
  if (it.id){
    const mode = ktv.uiMode || 'orig';
    const v = {
      id: it.id,
      title: it.title || (it.artist ? (it.song + ' - ' + it.artist) : it.song),
      channel: it.artist || '',
      duration: it.duration || null,
      has_melody: !!it.has_melody,
      tags: it.has_melody ? ['✓ 有標準音'] : [],
      score: 10, mode
    };
    ktv.searchSong = it.song; ktv.searchArtist = it.artist || '';
    ktv.searchLrc = null; ktv.searchWl = null;
    ktv.results = [v];
    ui.backTo = '';
    pickVersion(v, mode);
    return;
  }
  ktvSearch();
}
function sugRecent(){
  const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
  const src = hist.length ? hist : loadRecent();
  const items = src.map(r => {
    const vid = String(r.vid || (r.v && r.v.id) || '').trim();
    return {
      kind: 'song',
      id: vid,
      song: r.song,
      artist: r.artist || '',
      title: (r.v && r.v.title) || r.song,
      duration: r.dur || (r.v && r.v.duration) || null,
      thumb: vid ? ('https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg') : '',
      has_melody: false
    };
  }).filter(x => x.song);
  sugShowRich([], items.slice(0, 8), '', items.length ? '最近播放' : '', false);
}
async function sugFetch(){
  const q = $('kSong').value.trim(), my = ++sug.seq;
  if (!q){ sugRecent(); return; }
  if (!ktv.server) return;
  const j = await sugQueryOnline(q, false);
  if (my !== sug.seq || document.activeElement !== $('kSong')) return;
  const merged = sugMergeLocalAndOnline(q, (j && j.artists) || [], (j && j.songs) || [], 20);
  sugShowRich(merged.artists, merged.songs, q, '', false, false);
}
let _kSongComposing = false;
const _onKSongInput = () => {
  $('kArtist').value = '';
  sugSyncClearBtn();
  clearTimeout(sug.timer);
  const q = $('kSong').value.trim();
  if (!q){ sugRecent(); return; }
  const hit = sug.cache.get(q.toLowerCase());
  if (hit && Date.now() - hit.ts < 300000){
    const merged = sugMergeLocalAndOnline(q, hit.data.artists || [], hit.data.songs || [], 20);
    sugShowRich(merged.artists, merged.songs, q, '', false, false);
    return;
  }
  const loc = sugLocalMatches(q);
  sugShowRich(loc.artists, loc.songs, q, loc.songs.length ? '本機與歌單' : '', true, false);
  sug.timer = setTimeout(sugFetch, q.length >= 2 ? 90 : 140);
};
$('kSong').addEventListener('compositionstart', () => { _kSongComposing = true; });
$('kSong').addEventListener('compositionend', () => { _kSongComposing = false; _onKSongInput(); });
$('kSong').addEventListener('input', () => {
  sugSyncClearBtn();
  if (ui.state === 'empty' && !ui.other){ renderHomeHero(); renderHomeQuickRec(); }
  if (_kSongComposing) return;
  _onKSongInput();
});
if ($('kClear')){
  $('kClear').onmousedown = e => e.preventDefault();
  $('kClear').onclick = () => {
    $('kSong').value = ''; $('kArtist').value = '';
    sugSyncClearBtn();
    if (ui.state === 'empty' && !ui.other){ renderHomeHero(); renderHomeQuickRec(); }
    $('kSong').focus();
    sugRecent();
  };
}
// 12-18 愛聽音樂的人（複評）：自動換歌後點搜尋框直接打字，字接在歌名後面（「我們停損吧abc」）。
// 已經在框裡時再點一下不會有 focus（不會全選）、全選也可能被放開滑鼠那一下取消 → 改成：框裡的字是程式放的（換歌填的歌名，不是你打的），
// 第一個字打下去之前先全選，直接取代。你自己打過的字照常編輯（dataset.typed＝你最後打出來的字）
function kSongSelectIfAuto(e){
  const inp = $('kSong');
  if (!inp.value || inp.dataset.typed === inp.value || inp.selectionStart !== inp.selectionEnd) return;
  if (e.type === 'keydown'){
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key || '';
    if (!(k.length === 1 || k === 'Process' || k === 'Unidentified' || k === 'Backspace' || k === 'Delete')) return;
  }
  inp.select();
}
$('kSong').addEventListener('keydown', kSongSelectIfAuto, true);
$('kSong').addEventListener('beforeinput', kSongSelectIfAuto);
$('kSong').addEventListener('input', () => { $('kSong').dataset.typed = $('kSong').value; });
$('kSong').addEventListener('focus', () => {   // 點進來：字全選（直接打就取代），先列最近唱過的
  sugSyncClearBtn();
  const v = $('kSong').value.trim();
  if (!v || norm(v) === norm(ktv.song || '')){ const v0 = $('kSong').value; setTimeout(() => { if ($('kSong').value === v0 && document.activeElement === $('kSong')) $('kSong').select(); }, 0); sugRecent(); }   // 延遲期間你已經打字：不要再全選把你打的字蓋掉
  else {
    const hit = sug.cache.get(v.toLowerCase());
    if (hit && Date.now() - hit.ts < 300000){
      const merged = sugMergeLocalAndOnline(v, hit.data.artists || [], hit.data.songs || []);
      sugShowRich(merged.artists, merged.songs, v, '', false);
    } else {
      const loc = sugLocalMatches(v);
      sugShowRich(loc.artists, loc.songs, v, loc.songs.length ? '本機與歌單' : '', true);
      clearTimeout(sug.timer);
      sug.timer = setTimeout(sugFetch, 120);
    }
  }
  if (narrow()) setTimeout(() => { try { $('kSong').scrollIntoView({block: 'center', behavior: 'smooth'}); } catch(e){} sugPos(); }, 120);
});
if (window.visualViewport){
  window.visualViewport.addEventListener('resize', sugPos);
  window.visualViewport.addEventListener('scroll', sugPos);
}
window.addEventListener('resize', sugPos);
$('kSong').addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== $('kSong')) sugHide(); }, 150));
document.addEventListener('pointerdown', e => {
  const box = $('sug');
  if (!box || box.hidden) return;
  const t = e.target;
  if (t && t.closest && (t.closest('#sug') || t.closest('#search'))) return;
  sugHide();
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('sug') && !$('sug').hidden) sugHide();
});
$('kSong').addEventListener('keydown', e=>{
  if (e.isComposing || e.keyCode === 229) return;     // 注音／倉頡輸入法還在選字，Enter 是選字不是搜尋
  const open = !$('sug').hidden && sug.items.length;
  if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')){ e.preventDefault(); const n = sug.items.length; sugMark(e.key === 'ArrowDown' ? (sug.on + 1) % n : (sug.on <= 0 ? n - 1 : sug.on - 1)); return; }
  if (open && e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); sugHide(); return; }
  if (e.key === 'Enter'){
    e.preventDefault();
    const q = $('kSong').value.trim();
    // 1. 貼上 YouTube 網址：直接播該影片
    if (q && typeof _extractYtUrlVid === 'function' && _extractYtUrlVid(q)){
      ktvSearch();
      return;
    }
    // 2. 已用鍵盤上下鍵明確選中某筆建議：播放／打開該筆
    if (open && sug.on >= 0){ sugPick(sug.on); return; }
    // 3. 否則保持／打開建議下拉清單讓使用者一眼點選，絕不盲播第 1 筆！
    if (!q){ sugRecent(); return; }
    const hit = sug.cache.get(q.toLowerCase());
    if (open && hit && Date.now() - hit.ts < 300000){
      sugPos();
      return;
    }
    ktvSearch({ fromEnter: true, showList: true });
  }
});
$('kArtist').addEventListener('keydown', e=>{ if (e.isComposing || e.keyCode === 229) return; if (e.key==='Enter'){ e.preventDefault(); ktvSearch({ fromEnter: true, showList: true }); } });
// ===== E2：選歌畫面的搜尋框、左上角「練唱」回選歌、手機的歌詞抽屜 =====
// 搜尋框只有一個：桌機常駐在頂列左側（與 VocalRoom 同排、去白色搜尋按鈕）；手機選歌頁放在頂部 slot
function placeSearch(s){
  const sr = $('search'), slot = $('searchSlot'); if (!sr || !slot) return;
  const inEmpty = s === 'empty' && !ui.other;
  const wantSlot = inEmpty && narrow();
  if (wantSlot){
    if (sr.parentNode !== slot) slot.appendChild(sr);
    sr.hidden = false;
    sr.style.display = '';
    setSearchOpen(false);
  } else {
    const rb = $('railBtn');
    if (sr.parentNode !== $('top')){
      if (rb && rb.parentNode) rb.after(sr);
      else { const top = $('top'); if (top) top.appendChild(sr); }
    }
    sr.hidden = false;
    sr.style.display = '';
    if (inEmpty) setSearchOpen(false);
  }
  $('railBtn').hidden = !(ktv.song && !inEmpty && !ui.other);
  if (!inEmpty || !ktv.song) setLyDrawer(false);
}
function goPickSong(){
  if (ktv.beginning) return;
  if (ktv.rec && typeof saveTakeInBackgroundIfRec === 'function') saveTakeInBackgroundIfRec();
  ui.backTo = '';
  if (typeof leaveListenForSing === 'function') leaveListenForSing();   // 驗收第三批第 6 項：切到紀錄／歌單／首頁就關聽歌模式（不中斷音樂），頂列「聽歌」不再亮
  closeFloats(); setLyDrawer(false); setSearchOpen(false);
  if (ui.other) closeOther();
  ui.other = false; $('app').classList.remove('other');
  if (ui.state === 'drill') exitDrill();
  stopPlayback(); stopTracks(cancelQuick()); demoReset();
  $('kSong').value = ''; $('kArtist').value = ''; sugSyncClearBtn();   // RE2 N14：搜尋框不要留著上一首（大按鈕已經是「繼續練」）
  setState('empty');
  $('app').classList.remove('booting');
  if (typeof saveTabCur === 'function') saveTabCur({ view: 'home' });
}
const narrow = () => !!(window.matchMedia && window.matchMedia('(max-width:700px)').matches);
function placeLyView(){
  const lv = $('lyView'), slot = $('mobLySlot'), dr = $('lyDrawer'), pr = $('progress'), bar = $('lyLoopBar');
  if (!lv || !slot || !dr) return;
  const wantMob = narrow() && !ui.other && (ui.state === 'ready' || ui.state === 'singing') && ktv.lines.length > 0;
  if (wantMob){
    if (bar && bar.parentNode !== slot) slot.appendChild(bar);
    if (lv.parentNode !== slot) slot.appendChild(lv);
    slot.hidden = false;
    requestAnimationFrame(() => scrollListTo(ktv.i));
  } else {
    if (lv.parentNode !== dr){
      if (pr && pr.parentNode === dr) dr.insertBefore(lv, pr);
      else dr.appendChild(lv);
    }
    if (bar && bar.parentNode !== dr) dr.insertBefore(bar, lv);
    slot.hidden = true;
  }
  if (typeof fitBigList === 'function') requestAnimationFrame(fitBigList);
}
function setLyDrawer(open){
  const a = $('app'); if (!a) return; open = !!open;
  if (a.classList.contains('lyOpen') === open) return;
  a.classList.toggle('lyOpen', open); $('railBtn').setAttribute('aria-expanded', String(open));
  if (open){ listHold = 0; requestAnimationFrame(() => scrollListTo(ktv.i)); }
}
function setSearchOpen(open){
  const a = $('app'), cl = $('searchClose');
  open = !!open && (ui.state !== 'empty' || !!ui.other);
  if (a) a.classList.toggle('searchOpen', open);
  if (cl) cl.hidden = !open;
  if (!open) sugHide();
}
$('brand').onclick = () => {
  if (ui.state === 'empty'){ goPickSong(); return; }
  if (ktv.rec || ktv.beginning){ toast('錄音中：先按「■ 結束並看結果」，再換歌。', 3000, 'now'); return; }
  // 不跳轉回首頁：原地展開頂部搜尋列，同一點擊事件裡同步 focus 叫出鍵盤
  setSearchOpen(true);
  const inp = $('kSong');
  if (inp){ inp.focus(); try { inp.select(); } catch(e){} }
  sugPos();
};
$('homeBtn').onclick = goPickSong;
if ($('navBackBtn')) $('navBackBtn').onclick = () => {
  if (ktv.rec || ui.state === 'singing') return;
  if (ui.other){ closeOther(); return; }
  if (ui.state === 'drill'){ exitDrill(); return; }
  if (ui.state === 'review'){ backToThisSong(); return; }
  if (ui.state !== 'empty'){
    if (ui.backTo === 'pl'){ ui.backTo = ''; openPl(); return; }
    if (ui.backTo === 'hist'){ ui.backTo = ''; openHist(); return; }
    goPickSong();
  }
};
$('searchClose').onclick = () => setSearchOpen(false);
$('playMusicBtn').onclick = () => {
  // 點擊事件同步呼叫 playVideo()，解鎖 iOS Safari 播放且不中斷錄音、不跳去 YouTube App
  try { if (ktv.player && ktv.ready) ktv.player.playVideo(); } catch(e){}
};
if ($('ytTapGuard')){
  $('ytTapGuard').onclick = () => {
    if (typeof lmTogglePlay === 'function') lmTogglePlay();
  };
}
if ($('ytCdCover')){
  $('ytCdCover').onclick = () => { if ($('ytTapGuard')) $('ytTapGuard').click(); };
}
if ($('ytCdToggle')){
  $('ytCdToggle').onclick = e => {
    e.stopPropagation();
    const cur = sget('sing-desk-cd', true) !== false;
    sset('sing-desk-cd', !cur);
    updCdDeck();
  };
}
if ($('topSpeakerBtn')){
  $('topSpeakerBtn').onclick = () => setSpeakerMode(!speakerOn());
  syncTopSpeakerBtn();
}
ui.legManual = false;
$('legBtn').onclick = () => { ui.legManual = true; ui.legOpen = !ui.legOpen; if (!ui.legOpen) sset('sing-legseen', true); updTechLegend(); };
_onReady(() => { ui.legOpen = false; });   // 第四批：圖例平常只一行，完整說明對新手也預設收起（按「？」才展開）
window.addEventListener('resize', () => {
  if (narrow() && !ui.legManual && ui.legOpen){ ui.legOpen = false; updTechLegend(); }
  placeLyView();
});
$('railBtn').onclick = e => { e.stopPropagation(); setLyDrawer(!$('app').classList.contains('lyOpen')); };
$('lyClose').onclick = () => setLyDrawer(false);
$('kGo').onclick = () => { sugHide(); setSearchOpen(false); ktvSearch(); };
for (const [id, m] of [['kModeOrig','orig'],['kModeKara','kara']]) $(id).onclick = () => { if (ktv.uiMode === m) return; setVersionUI(m); if ($('kSong').value.trim()) ktvSearch({mode: m}); };
$('kVer').onclick=(e)=>{ e.stopPropagation(); if (!$('pop').hidden){ closeFloats(); return; } openVersionList(); };
$('favBtn').onclick=()=>toggleFav();
if ($('favCatBtn')) $('favCatBtn').onclick=(e)=>{ e.stopPropagation(); openFavCatPop($('favCatBtn')); };
if ($('topAddPlBtn')) $('topAddPlBtn').onclick=(e)=>{ e.stopPropagation(); openFavCatPop($('topAddPlBtn')); };
if ($('lmAddPlBtn')) $('lmAddPlBtn').onclick=(e)=>{ e.stopPropagation(); openFavCatPop($('lmAddPlBtn')); };
if ($('plCatOk')) $('plCatOk').onclick=()=>submitPlCatForm();
if ($('plCatCancel')) $('plCatCancel').onclick=()=>openPlCatForm('');
if ($('plCatInp')) $('plCatInp').addEventListener('keydown', e=>{
  if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); submitPlCatForm(); }
  else if (e.key === 'Escape'){ e.preventDefault(); openPlCatForm(''); }
});
$('micChip').onclick=()=> st.started ? stopMic() : start();
if ($('kSingTop')) $('kSingTop').onclick = () => {
  if (ui.other) closeOther();
  if (ktv.song){
    if (ui.state === 'empty') setState('ready');
    if (typeof setListenMode === 'function' && typeof setListenTab === 'function'){
      ui.listenMainTab = 'sing';
      ui.listenSingTab = true;
      setListenMode(true, { silent: true });
      setListenTab('sing');
      renderTitle();
      return;
    }
    if (typeof leaveListenForSing === 'function') leaveListenForSing();
  }
  if (ui.state === 'empty' || !ktv.song) {   // 還沒選歌：帶到搜尋框，一句話說下一步
    const q = $('kSong');
    if (q) { try { q.focus(); } catch (e) {} }
    toast('先搜一首歌，點一下就能開始練唱', 2600);
  }
  renderTitle();
};
$('kPlTop').onclick=()=>{ if (ui.other && !$('plView').hidden){ closeOther(); return; } if (ui.other) closeOther(); openPl(); };
$('kHist').onclick=()=>{
  if (ui.other && !$('histView').hidden){ closeOther(); return; }
  if (ui.other) closeOther();
  // 2026-12-09：點右上角「練習紀錄」一律直接打開最新錄的那一首，避免顯示正在聽但沒紀錄或很久以前的舊紀錄
  openHist('');
};
const mvTrain = { timer: null, busy: false, last: null };
function stopMvTrainPoll(){
  if (mvTrain.timer){ clearTimeout(mvTrain.timer); mvTrain.timer = null; }
}
function mvTrainStageText(st){
  const m = {
    starting: '啟動背景訓練程序中…',
    preprocess: '整理與切分個人歌聲素材中…',
    extract: '正在分析你的音色與音高特徵…',
    wait_gpu: '等待顯卡記憶體釋放中' + (isNum(st && st.gpu_free_mb) ? '（目前可用 ' + Math.round(st.gpu_free_mb) + ' MB）' : '…'),
    backup: '備份先前訓練存檔中…',
    train: 'GPU 加速訓練模型中',
    check: '產出試聽並進行音準與音色把關中…',
    done: '上一輪訓練已完成',
    interrupted: '上次訓練意外中斷',
    error: '上次訓練發生錯誤',
    idle: '訓練環境待命中'
  };
  return m[(st && st.state) || 'idle'] || '訓練環境待命中';
}
function renderMvTrain(st){
  const badge = $('mvTrainBadge'), stat = $('mvTrainStat'), fill = $('mvTrainFill'), mark = $('mvTrainMark'),
        detail = $('mvTrainDetail'), btn = $('mvTrainBtn'), btnTxt = $('mvTrainBtnTxt'), note = $('mvTrainNote');
  if (!badge || !stat || !fill || !btn || !btnTxt) return;
  mvTrain.last = st;
  const mins = isNum(st.total_min) ? +st.total_min : 0;
  const startMin = isNum(st.min_start_min) ? +st.min_start_min : 5;
  const recMin = isNum(st.rec_min) ? +st.rec_min : 15;
  const cnt = isNum(st.count) ? +st.count : 0;
  const running = !!st.running;
  const curVer = st.current_version || null;
  const okVers = Array.isArray(st.versions) ? st.versions.filter(v => v && v.ok) : [];
  stat.textContent = '目前累積 ' + mins.toFixed(1) + ' 分鐘乾淨素材（' + cnt + ' 筆錄音・起步門檻 ' + startMin.toFixed(0) + ' 分鐘・推薦 ' + recMin.toFixed(0) + ' 分鐘）';
  if (running){
    const ep = isNum(st.epoch) ? +st.epoch : 0;
    const tot = isNum(st.total_epoch) && +st.total_epoch > 0 ? +st.total_epoch : 0;
    const pct = tot > 0 ? Math.max(4, Math.min(100, Math.round(ep / tot * 100))) : (st.state === 'extract' ? 18 : st.state === 'check' ? 96 : 8);
    fill.style.width = pct + '%';
    fill.style.background = 'linear-gradient(90deg,#4ea1ff,#7cf0bd)';
    if (mark) mark.hidden = true;
    badge.textContent = '訓練進行中';
    badge.style.color = '#7cf0bd';
    badge.style.borderColor = 'rgba(60,207,138,.45)';
    badge.style.background = 'rgba(60,207,138,.12)';
    const parts = [mvTrainStageText(st)];
    if (st.version) parts.push('版本 ' + st.version);
    if (tot > 0) parts.push('第 ' + ep + ' / ' + tot + ' 輪（' + pct + '%）');
    if (isNum(st.eta_s) && st.eta_s > 0){
      const m = Math.max(1, Math.round(st.eta_s / 60));
      parts.push('預估剩餘約 ' + m + ' 分鐘');
    }
    if (st.queue_len > 0) parts.push('排隊中 ' + st.queue_len + ' 筆');
    if (detail){ detail.hidden = false; detail.style.color = '#d9e6ff'; detail.textContent = parts.join('・'); }
    btn.disabled = true;
    btnTxt.textContent = '專屬 AI 聲音訓練進行中…';
    if (note) note.textContent = '訓練於背景執行，可照常練歌或關閉此頁，系統會自動每 4 秒更新進度。';
    return;
  }
  const pctMat = Math.max(0, Math.min(100, Math.round(mins / recMin * 100)));
  fill.style.width = pctMat + '%';
  fill.style.background = st.enough_starter ? 'linear-gradient(90deg,#4ea1ff,#3ccf8a)' : 'linear-gradient(90deg,#6c7a93,#4ea1ff)';
  if (mark){ mark.hidden = false; mark.style.left = Math.min(95, Math.round(startMin / recMin * 1000) / 10) + '%'; }
  const infoBits = [];
  if (curVer){
    const curObj = okVers.find(v => v.version === curVer);
    const simStr = (curObj && isNum(curObj.sim_pct)) ? ('・真聲相似度 ' + Math.round(+curObj.sim_pct) + '%') : '';
    infoBits.push('目前啟用模型：' + curVer + (curObj ? '（' + (+curObj.minutes || 0).toFixed(1) + ' 分鐘・' + (curObj.epochs_total || 0) + ' 輪' + simStr + '）' : ''));
  }
  if (st.state === 'error' && st.error) infoBits.push('上次訓練錯誤：' + st.error);
  else if (st.state === 'interrupted' && st.error) infoBits.push(st.error);
  else if (st.last && st.last.version){
    const lm = st.last;
    const lSim = isNum(lm.sim_pct) ? ('・真聲相似度 ' + Math.round(+lm.sim_pct) + '%') : '';
    infoBits.push('最近完成：' + lm.version + '（' + (+lm.minutes || 0).toFixed(1) + ' 分鐘・' + (lm.epochs_total || 0) + ' 輪' + lSim + (lm.worse ? '・未勝出故保留舊版' : '') + '）');
  }
  if (detail){
    detail.hidden = !infoBits.length;
    detail.style.color = (st.state === 'error' || st.state === 'interrupted') ? '#ffb3a8' : 'var(--muted)';
    detail.textContent = infoBits.join('｜');
  }
  renderMvModels(st);
  if (!st.can_train){
    badge.textContent = '僅限主人';
    badge.style.color = 'var(--muted)';
    badge.style.borderColor = 'rgba(255,255,255,.14)';
    badge.style.background = 'rgba(255,255,255,.05)';
    btn.hidden = true;
    if (note) note.textContent = '個人專屬 AI 聲音模型訓練目前僅開放伺服器主人啟用。';
    return;
  }
  btn.hidden = false;
  if (!st.env_ready){
    badge.textContent = '環境未就緒';
    badge.style.color = '#f0b43c';
    badge.style.borderColor = 'rgba(240,180,60,.4)';
    badge.style.background = 'rgba(240,180,60,.10)';
    btn.disabled = true;
    btnTxt.textContent = '訓練環境尚未安裝';
    if (note) note.textContent = '訓練環境尚未就緒，請聯絡管理員。';
    return;
  }
  if (!st.enough_starter){
    const lack = Math.max(0.1, startMin - mins).toFixed(1);
    badge.textContent = '素材累積中';
    badge.style.color = '#b9c6db';
    badge.style.borderColor = 'rgba(255,255,255,.16)';
    badge.style.background = 'rgba(255,255,255,.05)';
    btn.disabled = true;
    btnTxt.textContent = '素材還差 ' + lack + ' 分鐘才能訓練';
    if (note) note.textContent = '環境已就緒待命，戴耳機唱完歌在分析頁按「加入」累積滿 ' + startMin.toFixed(0) + ' 分鐘即可一鍵開練。';
    return;
  }
  const maxV = isNum(st.max_versions) ? +st.max_versions : 3;
  const actCnt = isNum(st.active_count) ? +st.active_count : okVers.length;
  const fullSlots = actCnt >= maxV;
  badge.textContent = fullSlots ? ('已滿 ' + actCnt + '/' + maxV + ' 版') : (st.enough_rec ? '環境就緒・素材充足' : '已達起步門檻');
  badge.style.color = fullSlots ? '#eac473' : '#3ccf8a';
  badge.style.borderColor = fullSlots ? 'rgba(232,179,73,.42)' : 'rgba(60,207,138,.45)';
  badge.style.background = fullSlots ? 'rgba(232,179,73,.12)' : 'rgba(60,207,138,.12)';
  btn.disabled = mvTrain.busy || fullSlots;
  btnTxt.textContent = fullSlots ? ('已達 ' + maxV + ' 版上限・請先移出 1 版') : (curVer ? '用目前素材訓練新版本' : '開始訓練我的 AI 聲音');
  if (note) note.textContent = fullSlots
    ? '每人最多保留 ' + maxV + ' 版模型以維持硬碟健康；請先試聽並移出 1 個非啟用版本（移至回收區可復原），再訓練新版。'
    : (st.enough_rec
      ? '重訓會產生新版本（絕不覆蓋舊版），訓練完自動算真聲相似度並清理訓練暫存檔。'
      : '已達 ' + startMin.toFixed(0) + ' 分鐘起步門檻可直接開練，或繼續累積至 ' + recMin.toFixed(0) + ' 分鐘再練效果更佳。');
}
let mvPvAudio = null, mvPvVer = '';
function stopMvPreview(){
  if (mvPvAudio){ try { mvPvAudio.pause(); } catch(e){} mvPvAudio = null; }
  mvPvVer = '';
}
function toggleMvPreview(ver, btnEl){
  if (mvPvVer === ver && mvPvAudio){
    stopMvPreview();
    if (btnEl) btnEl.textContent = '▶ 試聽';
    return;
  }
  stopMvPreview();
  const apiUrl = '/api/myvoice/model_preview?version=' + encodeURIComponent(ver) + '&t=' + Date.now();
  const a = new Audio();
  mvPvAudio = a; mvPvVer = ver;
  if (btnEl) btnEl.textContent = '■ 停止';
  a.onended = () => { if (mvPvVer === ver){ stopMvPreview(); if (mvTrain.last) renderMvModels(mvTrain.last); } };
  a.onerror = () => { if (mvPvAudio === a){ stopMvPreview(); toast('無法播放此版本試聽檔', 2200, 'now'); if (mvTrain.last) renderMvModels(mvTrain.last); } };
  const startPlay = srcUrl => {
    if (mvPvAudio !== a) return;
    a.src = srcUrl;
    a.play().catch(() => { if (mvPvAudio === a){ stopMvPreview(); toast('瀏覽器阻擋播放，請再點一次', 2200, 'now'); } });
  };
  if (window.__SING_IS_PORTAL__ && window.__SING_API_BASE__ && typeof window.vrResolveMediaUrl === 'function'){
    window.vrResolveMediaUrl(apiUrl, 'mv-preview').then(startPlay).catch(() => {
      if (mvPvAudio === a){ stopMvPreview(); toast('無法播放此版本試聽檔', 2200, 'now'); if (mvTrain.last) renderMvModels(mvTrain.last); }
    });
  } else {
    startPlay(apiUrl);
  }
}
function renderMvModels(st){
  const box = $('mvModelList'); if (!box) return;
  const okVers = Array.isArray(st && st.versions) ? st.versions.filter(v => v && v.ok) : [];
  if (!okVers.length){ box.hidden = true; box.textContent = ''; return; }
  box.hidden = false;
  box.textContent = '';
  const maxV = isNum(st.max_versions) ? +st.max_versions : 3;
  const head = el('div', 'small', '已訓練模型（' + okVers.length + ' / ' + maxV + ' 版・新訓會保留舊版不覆蓋）');
  head.style.cssText = 'color:var(--dim);font-size:11.5px;margin-bottom:2px';
  box.appendChild(head);
  okVers.slice().reverse().forEach(v => {
    const row = el('div');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 9px;border-radius:9px;background:' + (v.is_current ? 'var(--accent-bg)' : 'rgba(255,255,255,.025)') + ';border:1px solid ' + (v.is_current ? 'rgba(124,155,255,.28)' : 'var(--line)');
    const left = el('div');
    left.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0';
    const verEl = el('b', null, v.version || '');
    verEl.style.cssText = 'font-size:13px;color:' + (v.is_current ? '#fff' : 'var(--fg)');
    left.appendChild(verEl);
    if (v.is_current){
      const curTag = el('span', null, '啟用中');
      curTag.style.cssText = 'font-size:11px;font-weight:600;color:var(--accent-fg)';
      left.appendChild(curTag);
    } else if (v.worse){
      const wTag = el('span', null, '評測偏弱');
      wTag.style.cssText = 'font-size:11px;color:#eac473';
      if (Array.isArray(v.worse_reasons) && v.worse_reasons.length) wTag.title = v.worse_reasons.join('；');
      left.appendChild(wTag);
    }
    if (isNum(v.sim_pct)){
      const simEl = el('span', null, '真聲相似度 ' + Math.round(+v.sim_pct) + '%');
      simEl.style.cssText = 'font-size:12px;font-weight:600;color:' + (+v.sim_pct >= 65 ? '#6dd4a3' : (+v.sim_pct >= 50 ? '#eac473' : 'var(--muted)'));
      const tips = [];
      if (isNum(v.sim_raw)) tips.push('CAM++ 餘弦 ' + v.sim_raw + (isNum(v.sim_self) ? ('（自我基準 ' + v.sim_self + '）') : ''));
      if (Array.isArray(v.epoch_scores) && v.epoch_scores.length >= 2){
        tips.push('各輪自動挑優：' + v.epoch_scores.map(e => e.epoch + 'e:' + e.sim_pct + '%' + (e.epoch === v.best_epoch ? '★' : '')).join(' → '));
      }
      if (tips.length) simEl.title = tips.join('\n');
      left.appendChild(simEl);
    }
    const epTxt = isNum(v.best_epoch) ? ('最佳 ' + v.best_epoch + ' 輪') : ((v.epochs_total || 0) + ' 輪');
    const meta = el('span', 'small', (+v.minutes || 0).toFixed(1) + ' 分鐘・' + epTxt + (v.date ? '・' + String(v.date).slice(5, 16) : ''));
    meta.style.cssText = 'font-size:11.5px;color:var(--dim)';
    left.appendChild(meta);
    const acts = el('div');
    acts.style.cssText = 'display:inline-flex;align-items:center;gap:5px;flex:none';
    if (v.has_preview){
      const pvBtn = el('button', null, mvPvVer === v.version ? '■ 停止' : '▶ 試聽');
      pvBtn.type = 'button';
      pvBtn.style.cssText = 'height:26px;min-height:26px;padding:0 9px;font-size:11.5px;border:none;border-radius:7px;background:rgba(255,255,255,.07);color:var(--fg);cursor:pointer';
      pvBtn.onclick = () => toggleMvPreview(v.version, pvBtn);
      acts.appendChild(pvBtn);
    }
    if (st.can_train && !v.is_current){
      const useBtn = el('button', null, '設為啟用');
      useBtn.type = 'button';
      useBtn.style.cssText = 'height:26px;min-height:26px;padding:0 9px;font-size:11.5px;border:none;border-radius:7px;background:var(--accent-bg);color:var(--accent-fg);cursor:pointer;font-weight:600';
      useBtn.onclick = async () => {
        const r = await fetch('/api/myvoice/model_use?version=' + encodeURIComponent(v.version), {method: 'POST'});
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok){ toast('已切換 AI 聲音至 ' + v.version, 1800, 'now'); if (j.status) renderMvTrain(j.status); }
        else toast((j && j.error) || '切換失敗', 2400, 'now');
      };
      acts.appendChild(useBtn);
      if (okVers.length > 1){
        const rmBtn = el('button', null, '移出');
        rmBtn.type = 'button';
        rmBtn.style.cssText = 'height:26px;min-height:26px;padding:0 8px;font-size:11.5px;border:none;border-radius:7px;background:transparent;color:var(--muted);cursor:pointer';
        rmBtn.onclick = async () => {
          if (!confirm('要移出模型 ' + v.version + ' 嗎？（會移到「已刪除」資料夾，可復原）')) return;
          if (mvPvVer === v.version) stopMvPreview();
          const r = await fetch('/api/myvoice/model_remove?version=' + encodeURIComponent(v.version), {method: 'POST'});
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.ok){ toast('已移出 ' + v.version + '（可至已刪除區復原）', 2200, 'now'); if (j.status) renderMvTrain(j.status); }
          else toast((j && j.error) || '移出失敗', 2400, 'now');
        };
        acts.appendChild(rmBtn);
      }
    }
    row.append(left, acts);
    box.appendChild(row);
  });
}
async function loadMvTrainStatus(silent){
  stopMvTrainPoll();
  if (!$('mvTrainCard')) return;
  try {
    const r = await fetch('/api/myvoice/train_status', {cache: 'no-store'});
    if (!r.ok){
      if (!silent && $('mvTrainStat')) $('mvTrainStat').textContent = '讀取訓練狀態失敗（' + r.status + '）';
      return;
    }
    const st = await r.json();
    renderMvTrain(st);
    if (st && st.running && $('mvListView') && !$('mvListView').hidden){
      mvTrain.timer = setTimeout(() => loadMvTrainStatus(true), 4000);
    }
  } catch(e){
    if (!silent && $('mvTrainStat')) $('mvTrainStat').textContent = '讀取訓練狀態失敗：' + e;
  }
}
async function startMvTrain(){
  const st = mvTrain.last;
  if (!st || !st.can_train || !st.env_ready || st.running || !st.enough_starter || mvTrain.busy) return;
  const mins = isNum(st.total_min) ? (+st.total_min).toFixed(1) : '0.0';
  const msg = (st.current_version
    ? '要用目前累積的 ' + mins + ' 分鐘乾淨素材，接著訓練下一版個人 AI 聲音模型嗎？'
    : '要用目前累積的 ' + mins + ' 分鐘乾淨素材，啟動專屬 AI 聲音訓練嗎？')
    + '\n（將於背景執行，訓練期間仍可正常練歌）';
  if (!confirm(msg)) return;
  mvTrain.busy = true;
  if ($('mvTrainBtn')) $('mvTrainBtn').disabled = true;
  if ($('mvTrainBtnTxt')) $('mvTrainBtnTxt').textContent = '正在啟動訓練…';
  try {
    const r = await fetch('/api/myvoice/train_start', {method: 'POST'});
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok){
      toast('無法啟動訓練：' + (j.error || r.status), 3200, 'err');
      mvTrain.busy = false;
      loadMvTrainStatus(true);
      return;
    }
    toast(j.queued ? '已加入訓練排隊 ✓' : '已啟動 GPU 加速背景訓練 ✓', 2400, 'now');
    mvTrain.busy = false;
    if (j.status) renderMvTrain(j.status);
    loadMvTrainStatus(true);
  } catch(e){
    toast('啟動訓練失敗：' + e, 3200, 'err');
    mvTrain.busy = false;
    loadMvTrainStatus(true);
  }
}
if ($('mvTrainBtn')) $('mvTrainBtn').onclick = () => startMvTrain();

async function loadMvList(){
  const sum = $('mvListSum'), body = $('mvListBody');
  if (!sum || !body) return;
  sum.textContent = '讀取中…'; body.textContent = '';
  loadMvTrainStatus(false);
  try {
    const r = await fetch('/api/myvoice/train_list', {cache: 'no-store'});
    if (!r.ok){ sum.textContent = '讀取失敗（' + r.status + '），請稍後再試'; return; }
    const j = await r.json();
    const items = Array.isArray(j.items) ? j.items : [];
    const mins = isNum(j.total_min) ? (+j.total_min).toFixed(1) : '0.0';
    sum.textContent = '共 ' + items.length + ' 筆素材・合計 ' + mins + ' 分鐘（建議累積 10–15 分鐘乾淨歌聲）';
    if (!items.length){
      body.appendChild(el('div', 'card', '目前還沒有加入任何 AI 訓練素材。唱完歌後在分析頁點「加入」即可累積。'));
      return;
    }
    items.forEach(it => {
      const card = el('div', 'card');
      card.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px';
      const left = el('div');
      left.style.cssText = 'display:flex;flex-direction:column;gap:4px;min-width:0;flex:1 1 240px';
      const title = String(it.file || '').replace(/\.[^.]+$/, '').replace(/^\d{4}-\d{2}-\d{2}\s+\d{6}\s*/, '') || it.file;
      left.appendChild(el('b', null, title));
      const meta = [];
      if (it.added) meta.push('加入時間：' + it.added);
      if (isNum(it.seconds)) meta.push('乾淨素材 ' + (+it.seconds).toFixed(0) + ' 秒' + (it.n_clips ? '（' + it.n_clips + ' 段）' : ''));
      if (it.bleed_text) meta.push(it.bleed_text);
      left.appendChild(el('span', 'small', meta.join('・')));
      const acts = el('div');
      acts.style.cssText = 'display:flex;gap:8px;align-items:center;flex:none';
      const rm = el('button', null, '✕ 移出素材');
      rm.type = 'button';
      rm.style.cssText = 'min-height:36px;padding:4px 12px;border-color:rgba(255,116,102,.5);color:#ffb3a8;background:rgba(255,116,102,.10);font-weight:700';
      rm.onclick = async () => {
        if (!confirm('把〈' + title + '〉移出 AI 訓練素材？\n（只移出 AI 素材，原練習錄音保留不動）')) return;
        rm.disabled = true; rm.textContent = '移出中…';
        try {
          const rr = await fetch('/api/myvoice/train_remove?file=' + encodeURIComponent(it.file), {method: 'POST'});
          const jj = await rr.json().catch(() => ({}));
          if (!rr.ok || jj.error){ toast('移出失敗：' + (jj.error || rr.status), 2500, 'err'); rm.disabled = false; rm.textContent = '✕ 移出素材'; return; }
          toast('已移出〈' + title + '〉✓', 1800, 'now');
          loadMvList();
        } catch(e){ toast('移出失敗：' + e, 2500, 'err'); rm.disabled = false; rm.textContent = '✕ 移出素材'; }
      };
      acts.appendChild(rm);
      card.append(left, acts);
      body.appendChild(card);
    });
  } catch(e){ sum.textContent = '讀取失敗：' + e; }
}
function openMvList(){
  if (ktv.rec || ktv.beginning) return;
  closeFloats(); stopPlayback(); stopTracks(cancelQuick()); if (ui.state === 'drill') exitDrill();
  ui.other = true; $('app').classList.add('other'); placeSearch(ui.state);
  hideAllViews();
  $('mvListView').hidden = false; syncNavAriaPressed(); renderTitle();
  if (typeof saveTabCur === 'function') saveTabCur();
  if (typeof syncListenStage === 'function') syncListenStage();
  if (typeof updCdDeck === 'function') updCdDeck();
  loadMvList();
}
if ($('kMvTop')) $('kMvTop').onclick = () => { if (ui.other && !$('mvListView').hidden){ closeOther(); return; } if (ui.other) closeOther(); openMvList(); };
if ($('mvListBack')) $('mvListBack').onclick = () => closeOther();
$('histBack').onclick=()=>{ closeOther(); };
$('plBtn').onclick=()=>openPl();
if ($('homeRangeToggle')) $('homeRangeToggle').onclick = () => toggleHomeRange();
if ($('homeViewToggle')) $('homeViewToggle').onclick = () => { toggleHomeViewMode(); renderHomeGrid(); };
syncHomeViewMode();
// 首頁探索分類列改由共用 ExploreMod.renderBar 動態建立，不需寫死重複監聽
window.addEventListener('resize', () => { if (ui.state === 'empty' && !ui.other) placeSearch('empty'); });
$('plOpen2').onclick=()=>{ closeFloats(); openPl(); };
$('plBack').onclick=()=>{ closeOther(); };
if ($('plSelBtn')) $('plSelBtn').onclick = () => plSetSelMode(!pl.selMode);
document.addEventListener('click', e => {   // 點別的地方就收起「加入分類…」小選單
  const pop = $('plSelPop');
  if (pop && !pop.hidden && !pop.contains(e.target) && e.target.id !== 'plSelAdd') pop.hidden = true;
});
document.addEventListener('keydown', e => {   // 選取模式：Esc＝結束選取（不穿到練唱頁）
  if (e.key === 'Escape' && pl.selMode && !$('plView').hidden){
    const pop = $('plSelPop');
    if (pop && !pop.hidden){ pop.hidden = true; } else plSetSelMode(false);
    e.stopPropagation();
  }
}, true);
function plActiveFilterParts(){
  const FILT_LBL = {zh:'中文', ja:'日文', en:'英文', ko:'韓文', ok:'已好', fail:'沒做成'};
  const parts = [];
  if (pl.filt && pl.filt !== 'all' && FILT_LBL[pl.filt]) parts.push(FILT_LBL[pl.filt]);
  if (pl.diff && pl.diff !== 'all' && DIFF_LABEL_MAP[pl.diff]) parts.push(DIFF_LABEL_MAP[pl.diff]);
  if (pl.artist) parts.push(pl.artistName || pl.artist);
  if (pl.search && String(pl.search).trim()) parts.push('「' + String(pl.search).trim() + '」');
  return parts;
}
function plResetAllFilters(){
  pl.filt = 'all';
  pl.diff = '';
  pl.artist = '';
  pl.artistName = '';
  if ('search' in pl) pl.search = '';
  if ($('plSearchInp')) $('plSearchInp').value = '';
  if ($('plSearchClr')) $('plSearchClr').hidden = true;
  renderPl();
}
if ($('plSearchInp')){
  const inp = $('plSearchInp'), clr = $('plSearchClr');
  const syncPlSearch = () => {
    pl.search = inp.value || '';
    if (clr) clr.hidden = !pl.search.trim();
    renderPl();
  };
  inp.addEventListener('input', syncPlSearch);
  inp.addEventListener('keydown', e => { if (e.key === 'Escape' && inp.value){ inp.value = ''; syncPlSearch(); e.stopPropagation(); } });
  if (clr) clr.addEventListener('click', () => { inp.value = ''; syncPlSearch(); inp.focus(); });
}
function syncPlFiltNotice(shownCount, totalCount){
  const box = $('plFiltNotice');
  if (!box) return;
  const parts = plActiveFilterParts();
  // 12-18 評審2：只有真的藏了歌才顯示（以前沒藏任何歌也亮一顆藍色大膠囊，手機佔兩行、讓人以為有歌不見）；
  // 沒藏歌時篩選狀態仍由「篩選」鈕旁的小字顯示，這裡完全不佔位
  const hiddenN = (shownCount != null && totalCount != null) ? (totalCount - shownCount) : 1;
  const show = parts.length > 0 && hiddenN > 0;
  box.textContent = '';
  box.hidden = !show;
  box.style.display = show ? 'inline-flex' : 'none';
  if (!show) return;
  box.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:2px 4px 2px 9px;border-radius:999px;background:var(--accent-bg,rgba(124,155,255,.14));border:1px solid rgba(124,155,255,.28);color:var(--accent-fg,#c8d8ff);font-size:12px;font-weight:600;line-height:1.3;max-width:100%';
  const cnt = (shownCount != null && totalCount != null) ? ('　' + shownCount + '／全部 ' + totalCount) : '';   // 12-18 評審：一眼看出「藏了幾首」
  const lbl = el('span', 'plFiltNoticeTxt', '篩選中：' + parts.join('・') + cnt);
  lbl.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:min(300px,60vw)';
  const clr = document.createElement('button');
  clr.type = 'button';
  clr.className = 'plFiltClearBtn';
  clr.textContent = '看全部';
  clr.title = '清除目前篩選，顯示此分類全部歌曲';
  clr.style.cssText = 'height:28px;min-height:28px;padding:0 12px;border-radius:999px;border:1px solid rgba(124,155,255,.36);background:rgba(124,155,255,.18);color:#eef3ff;font-size:11.5px;font-weight:700;cursor:pointer;line-height:1;white-space:nowrap';
  clr.onclick = e => { e.stopPropagation(); plResetAllFilters(); };
  box.append(lbl, clr);
}
function syncPlFiltBtn(){
  const btn = $('plFiltTog'), meta = $('plFiltMeta');
  if (!btn || !meta) return;
  const parts = plActiveFilterParts();
  meta.textContent = parts.length ? ('· ' + (parts.length <= 2 ? parts.join(' / ') : (parts.length + ' 項'))) : '';
  btn.classList.toggle('hasFilt', parts.length > 0);
}
function syncPlViewMode(){
  const isGrid = sget('sing-pl-view', 'list') === 'grid' && !pl.selMode;   // 選取模式一律用列表（勾選框才好點）
  const box = $('plList'), btn = $('plViewTog');
  if (box) box.classList.toggle('plGridMode', isGrid);
  if (btn){
    btn.classList.toggle('on', isGrid);
    btn.setAttribute('aria-pressed', isGrid ? 'true' : 'false');
    btn.title = isGrid ? '切換為極簡列表' : '切換為黑膠封面牆';
    btn.innerHTML = isGrid
      ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>'
      : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>';
  }
}
function syncPlQuickCtrl(){
  const shuf = !!ui.listenShuffle;
  const rep = (typeof LM_REPEAT_MODES !== 'undefined' && LM_REPEAT_MODES.includes(ui.listenRepeat)) ? ui.listenRepeat : 'all';
  const repTitle = (typeof LM_REPEAT_TITLE !== 'undefined' && LM_REPEAT_TITLE[rep]) || '循環模式';
  const qsb = $('lmQShufBtn');
  if (qsb){
    qsb.classList.toggle('on', shuf);
    qsb.setAttribute('aria-pressed', shuf ? 'true' : 'false');
    qsb.title = shuf ? '隨機播放：開（點擊切回順序）' : '順序播放（點擊開啟隨機）';
  }
  const qrb = $('lmQRepBtn');
  if (qrb){
    qrb.classList.toggle('on', rep !== 'off');
    qrb.classList.toggle('repOne', rep === 'one');
    qrb.title = repTitle;
    const rTxt = qrb.querySelector('.lmQRepTxt');
    if (rTxt) rTxt.textContent = rep === 'one' ? '單曲' : '循環';
  }
}
if ($('plFiltTog')) $('plFiltTog').onclick = () => {
  const dr = $('plFiltDrawer'), b = $('plFiltTog');
  if (!dr || !b) return;
  dr.hidden = !dr.hidden;
  b.setAttribute('aria-expanded', dr.hidden ? 'false' : 'true');
};
if ($('plViewTog')) $('plViewTog').onclick = () => {
  const cur = sget('sing-pl-view', 'list');
  sset('sing-pl-view', cur === 'grid' ? 'list' : 'grid');
  syncPlViewMode();
  const box = $('plList');
  if (box && box.classList.contains('plGridMode') && typeof box._plSnapGrid === 'function') box._plSnapGrid();
};
syncPlViewMode();
if ($('plToolsBtn')) $('plToolsBtn').onclick = () => {
  const dr = $('plToolsDrawer'), b = $('plToolsBtn');
  if (!dr || !b) return;
  dr.hidden = !dr.hidden;
  b.setAttribute('aria-expanded', dr.hidden ? 'false' : 'true');
  b.textContent = dr.hidden ? '＋ 匯入' : '收起';
  if (!dr.hidden && typeof loadYtOauthBox === 'function') loadYtOauthBox();
};
// ==================== 全員開放：YouTube 快速連結＋5 步點點點精靈＋一鍵取消連結 ====================
const YT_WIZ_STORE_KEY = 'vr_yt_wizard_steps_v1';
let _ytJustSavedSecret = false;

function _ytWizLoadSteps(){
  try {
    const raw = localStorage.getItem(YT_WIZ_STORE_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return (obj && typeof obj === 'object') ? obj : {};
  } catch(_){ return {}; }
}
function _ytWizSaveSteps(map){
  try { localStorage.setItem(YT_WIZ_STORE_KEY, JSON.stringify(map || {})); } catch(_){}
}
function _ytUriMeta(uri){
  const u = String(uri || '');
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(u)) return {label: '本機永久網址', perm: true};
  if (/^https:\/\/vocal-room\.github\.io\//i.test(u) || /\/oauth_callback\.html$/i.test(u)) return {label: '外網永久網址（終生免改）', perm: true};
  return {label: '公網重新導向 URI', perm: false};
}
function updateDrawerYtStatus(st){
  const badge = $('drawerYtStatus');
  if (!badge) return;
  if (st && st.ok && st.connected){
    badge.textContent = '已連結';
    badge.className = 'drawerYtStatus on';
  } else if (st && st.ok && st.has_secret){
    badge.textContent = '未連結';
    badge.className = 'drawerYtStatus';
  } else if (st && st.ok && !st.has_secret){
    badge.textContent = st.is_owner ? '待設定' : '前往匯入';
    badge.className = 'drawerYtStatus warn';
  } else {
    badge.textContent = '前往設定';
    badge.className = 'drawerYtStatus';
  }
}
async function refreshDrawerYtStatus(){
  if (!ktv.server || !$('drawerYtStatus')) return;
  try {
    const r = await fetch('/api/yt_oauth/status', {cache: 'no-store'});
    if (!r.ok){ updateDrawerYtStatus(null); return; }
    const st = await r.json().catch(() => null);
    updateDrawerYtStatus(st);
  } catch(_){ updateDrawerYtStatus(null); }
}
function _ytCopyText(txt, okMsg){
  const done = () => toast(okMsg || '已複製 ✓', 2200, 'now');
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(done).catch(() => {
      try {
        const ta = document.createElement('textarea');
        ta.value = txt; ta.style.cssText = 'position:fixed;left:-9999px;top:0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        done();
      } catch(e){ prompt('請手動複製這段內容：', txt); }
    });
  } else {
    prompt('請手動複製這段內容：', txt);
  }
}
function appendYtQuickLinksRow(box, extraLinks){
  const qRow = el('div', 'ytQuickRow');
  const mkLink = (href, text, title) => {
    const a = document.createElement('a');
    a.className = 'ytQuickLink';
    a.href = href; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = text;
    if (title) a.title = title;
    return a;
  };
  const bExp = document.createElement('button');
  bExp.type = 'button';
  bExp.className = 'ytQuickBtn';
  bExp.textContent = '↗ 匯出收藏至 YouTube';
  bExp.title = '把本站收藏的歌打包成 YouTube 播放清單（免設 API 即可用）';
  bExp.onclick = () => { if (typeof openPlExportYt === 'function') openPlExportYt(bExp); };
  qRow.append(
    mkLink('https://www.youtube.com/feed/playlists', '我的 YouTube 歌單 ↗', '直接開你的 YouTube 播放清單頁複製網址'),
    mkLink('https://music.youtube.com/library/playlists', 'YT Music 媒體庫 ↗', '直接開你的 YouTube Music 歌單頁複製網址'),
    bExp
  );
  if (Array.isArray(extraLinks)){
    extraLinks.forEach(item => {
      if (item && item.href) qRow.appendChild(mkLink(item.href, item.text, item.title));
    });
  }
  box.appendChild(qRow);
}
function _mkCopyPillRow(label, value, copyTip, isPerm){
  const r = el('div', 'ytCopyPill');
  const lb = el('span', 'ytCopyLbl' + (isPerm ? ' perm' : ''), label);
  const cd = document.createElement('code');
  cd.className = 'ytCopyCode';
  cd.textContent = value;
  const cp = document.createElement('button');
  cp.type = 'button';
  cp.className = 'ytCopyBtn';
  cp.textContent = '一鍵複製';
  cp.onclick = () => _ytCopyText(value, copyTip || ('已複製：' + value));
  r.append(lb, cd, cp);
  return r;
}
function _mkStepText(parts){
  const p = document.createElement('p');
  p.className = 'ytStepDesc';
  parts.forEach(item => {
    if (typeof item === 'string'){ p.appendChild(document.createTextNode(item)); return; }
    if (item && item.b){ const s = document.createElement('strong'); s.textContent = item.b; p.appendChild(s); return; }
    if (item && item.c){ const c = document.createElement('code'); c.textContent = item.c; p.appendChild(c); return; }
    if (item && item.w){ const w = document.createElement('span'); w.className = 'ytWarnTxt'; w.textContent = item.w; p.appendChild(w); return; }
  });
  return p;
}
function buildYtSecretForm(st, onCancel, opts){
  const opt = opts || {};
  const canEdit = opt.canEdit !== undefined ? !!opt.canEdit : !!(st && st.is_owner && !st.is_ext);
  const wrap = el('div', 'ytSecEditor' + (opt.inStep5 ? '' : ' standalone'));

  if (!canEdit){
    const dzOff = el('div', 'ytDropZone disabled');
    dzOff.append(
      el('b', null, '請於主機本機 http://localhost:8765 上傳 client_secret_*.json'),
      el('span', null, '為保護 API 憑證安全，外網連線僅提供預覽 5 步教學，不開放上傳憑證檔。')
    );
    wrap.appendChild(dzOff);
    return wrap;
  }

  const submitPayload = async payload => {
    const rr = await fetch('/api/yt_oauth/secret', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    });
    const jj = await rr.json().catch(() => ({}));
    if (!rr.ok || !jj.ok){
      toast(jj.error || '憑證格式不正確，請確認已選擇 Google 下載的 client_secret_*.json', 3800, 'err');
      return;
    }
    const doneMap = _ytWizLoadSteps();
    doneMap['5'] = true;
    _ytWizSaveSteps(doneMap);
    _ytJustSavedSecret = true;
    toast('✓ 憑證已存好！現在點「立即連結我的 YouTube 帳號」即可完成授權', 3200, 'now');
    loadYtOauthBox();
  };

  const handleFile = async f => {
    if (!f) return;
    try {
      const txt = (await f.text() || '').trim();
      if (!txt){ toast('這個檔案是空的，請確認是否選錯檔案', 2600, 'err'); return; }
      await submitPayload({raw_json: txt});
    } catch(_){ toast('讀取檔案失敗', 2400, 'err'); }
  };

  const fileInp = document.createElement('input');
  fileInp.type = 'file';
  fileInp.accept = '.json,application/json';
  fileInp.hidden = true;
  fileInp.onchange = () => {
    const f = fileInp.files && fileInp.files[0];
    if (f) handleFile(f);
    fileInp.value = '';
  };

  const dz = document.createElement('div');
  dz.className = 'ytDropZone';
  dz.tabIndex = 0;
  dz.setAttribute('role', 'button');
  dz.setAttribute('aria-label', '拖曳或選擇 client_secret JSON 檔案');
  dz.append(
    el('b', null, '把 client_secret_*.json 拖到這裡，或點此選檔'),
    el('span', null, '免開記事本、免手動複製貼上，選好檔案立即存妥')
  );
  dz.onclick = () => fileInp.click();
  dz.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); fileInp.click(); }
  };
  dz.ondragenter = e => { e.preventDefault(); dz.classList.add('dragOver'); };
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('dragOver'); };
  dz.ondragleave = e => { if (!dz.contains(e.relatedTarget)) dz.classList.remove('dragOver'); };
  dz.ondrop = e => {
    e.preventDefault();
    dz.classList.remove('dragOver');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
  };
  wrap.append(fileInp, dz);

  const det = document.createElement('details');
  det.className = 'ytManualDet';
  const sum = document.createElement('summary');
  sum.textContent = '改用貼上剪貼簿／手動輸入 Client ID & Secret ▾';
  det.appendChild(sum);

  const idInp = document.createElement('input');
  idInp.type = 'text';
  idInp.id = opt.inStep5 ? 'ytClientIdInp' : 'ytClientIdEditInp';
  idInp.placeholder = '貼上 Client ID（或整段 client_secret JSON）';
  const secInp = document.createElement('input');
  secInp.type = 'password';
  secInp.id = opt.inStep5 ? 'ytClientSecInp' : 'ytClientSecEditInp';
  secInp.placeholder = '貼上 Client Secret（若左格已貼 JSON 可留空）';

  const bClip = document.createElement('button');
  bClip.type = 'button';
  bClip.className = 'ytGhostBtn';
  bClip.textContent = '一鍵貼上剪貼簿 JSON';
  bClip.onclick = async () => {
    if (!navigator.clipboard || !navigator.clipboard.readText){
      toast('瀏覽器不支援自動讀取剪貼簿，請直接貼到下方欄位', 2600, 'now');
      return;
    }
    try {
      const txt = (await navigator.clipboard.readText() || '').trim();
      if (!txt){ toast('剪貼簿是空的，請先複製憑證 JSON', 2200, 'now'); return; }
      if (txt.startsWith('{')) await submitPayload({raw_json: txt});
      else { idInp.value = txt; idInp.focus(); toast('偵測到非 JSON 文字，已先貼到 Client ID 欄', 2400, 'now'); }
    } catch(_){ toast('請允許剪貼簿權限，或直接按 Ctrl+V 貼到下方欄位', 2600, 'now'); }
  };

  const sv = document.createElement('button');
  sv.type = 'button';
  sv.className = 'primary';
  sv.textContent = '儲存憑證';
  sv.onclick = async () => {
    const v1 = idInp.value.trim(), v2 = secInp.value.trim();
    if (!v1){ toast('請先拖入 .json 檔或貼上 Client ID / JSON', 2400, 'now'); idInp.focus(); return; }
    if (v1.startsWith('{')) await submitPayload({raw_json: v1});
    else if (!v2){ toast('請繼續貼上 Client Secret（或改用上方拖入 .json 檔）', 2600, 'now'); secInp.focus(); }
    else await submitPayload({client_id: v1, client_secret: v2});
  };

  const mRow = el('div', 'ytManualRow');
  mRow.append(idInp, secInp, sv);
  det.append(bClip, mRow);
  wrap.appendChild(det);

  if ((st && st.has_secret) || typeof onCancel === 'function'){
    const actRow = el('div', 'ytActBar');
    if (st && st.has_secret){
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'ytDangerBtn';
      clr.textContent = '清除目前已存 API 憑證';
      clr.title = '移除站台已儲存的 Google OAuth API 憑證設定';
      clr.onclick = async () => {
        if (!confirm('確定要清除全站 Google OAuth API 憑證嗎？\n\n已匯入的歌單與歌曲都會安全保留，之後可隨時重新匯入 JSON。')) return;
        clr.disabled = true;
        const rr = await fetch('/api/yt_oauth/secret', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({clear: true})
        });
        if (rr.ok){
          toast('已清除 API 憑證設定（已匯入歌單不受影響）', 2400, 'now');
          loadYtOauthBox();
        } else {
          clr.disabled = false;
          toast('清除憑證失敗', 2400, 'err');
        }
      };
      actRow.appendChild(clr);
    }
    if (typeof onCancel === 'function'){
      const can = document.createElement('button');
      can.type = 'button';
      can.className = 'ytGhostBtn';
      can.textContent = '收起';
      can.onclick = onCancel;
      actRow.appendChild(can);
    }
    wrap.appendChild(actRow);
  }
  return wrap;
}
function appendYtGuideToggle(hdrRight, box, st, defaultOpen){
  const canEditSecret = !!(st && st.is_owner && !st.is_ext);
  const gBtn = document.createElement('button');
  gBtn.type = 'button';
  gBtn.id = 'ytGuideToggleBtn';
  gBtn.className = 'ytGhostBtn';

  const gBox = el('div', 'ytWizard');
  gBox.id = 'ytOauthGuideBox';
  gBox.hidden = !defaultOpen;
  const syncToggleLabel = () => {
    gBtn.textContent = gBox.hidden ? '設定精靈 / 排查 ▾' : '收起設定精靈 ▴';
    gBtn.setAttribute('aria-expanded', gBox.hidden ? 'false' : 'true');
  };
  syncToggleLabel();

  const stepState = _ytWizLoadSteps();
  const top = el('div', 'ytWizTop');
  const wizTitle = el('span', 'ytWizTitle', '5 步完成一次性 Google OAuth 設定（照順序點，總計約 1 分鐘）');
  const progWrap = el('div', 'ytWizProg');
  const progTxt = el('span', null, '0 / 5 完成');
  const progBar = el('div', 'ytWizBar');
  const progFill = document.createElement('i');
  progBar.appendChild(progFill);
  progWrap.append(progTxt, progBar);
  top.append(wizTitle, progWrap);
  gBox.appendChild(top);

  const updateProgress = () => {
    let done = 0;
    for (let i = 1; i <= 5; i++){ if (stepState[String(i)]) done++; }
    progTxt.textContent = done + ' / 5 完成';
    progFill.style.width = Math.round((done / 5) * 100) + '%';
  };

  if (st && st.is_owner && st.is_ext){
    const banner = el('div', 'ytWizBanner');
    banner.append(
      document.createTextNode('目前從外網瀏覽預覽精靈：你可以先照步驟 1–4 在 Google Cloud 建好憑證並下載 JSON；為保護安全，第 5 步上傳 JSON 需回到主機電腦開啟 '),
      (() => { const c = document.createElement('code'); c.textContent = 'http://localhost:8765'; return c; })(),
      document.createTextNode(' 後操作。')
    );
    gBox.appendChild(banner);
  }

  const mkDeepLink = (href, txt) => {
    const a = document.createElement('a');
    a.className = 'ytDeepLink';
    a.href = href; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = txt;
    return a;
  };

  const stepList = el('div', 'ytStepList');
  const mkStepCard = (num, title, timeLabel, buildBody) => {
    const key = String(num);
    const card = el('div', 'ytStep' + (stepState[key] ? ' done' : ''));
    const head = el('div', 'ytStepHead');
    const lbl = document.createElement('label');
    lbl.className = 'ytStepChkLbl';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.className = 'ytStepChk';
    chk.checked = !!stepState[key];
    chk.onchange = () => {
      stepState[key] = chk.checked;
      card.classList.toggle('done', chk.checked);
      _ytWizSaveSteps(stepState);
      updateProgress();
    };
    const numEl = el('span', 'ytStepNum', key);
    const nameEl = el('span', 'ytStepName', title);
    const timeEl = el('span', 'ytStepTime', timeLabel);
    lbl.append(chk, numEl, nameEl, timeEl);
    head.appendChild(lbl);
    card.appendChild(head);
    buildBody(card);
    return card;
  };

  // Step 1
  stepList.appendChild(mkStepCard(1, '建立 Google 專案', '約 10 秒', card => {
    const links = el('div', 'ytStepLinks');
    links.appendChild(mkDeepLink('https://console.cloud.google.com/projectcreate', '1. 前往建立專案 ↗'));
    card.append(
      links,
      _mkCopyPillRow('專案名稱', 'VocalRoom', '已複製專案名稱：VocalRoom', false),
      _mkStepText(['名稱貼上 ', {c: 'VocalRoom'}, ' → 按藍色「', {b: '建立'}, '」→ 等右上角通知完成後點「', {b: '選取專案'}, '」。'])
    );
  }));

  // Step 2
  stepList.appendChild(mkStepCard(2, '啟用 YouTube 功能', '約 5 秒', card => {
    const links = el('div', 'ytStepLinks');
    links.appendChild(mkDeepLink('https://console.cloud.google.com/apis/library/youtube.googleapis.com', '2. 啟用 YouTube Data API v3 ↗'));
    card.append(
      links,
      _mkStepText(['確認左上角已選 ', {c: 'VocalRoom'}, ' → 按藍色「', {b: '啟用'}, '」。'])
    );
  }));

  // Step 3
  stepList.appendChild(mkStepCard(3, '設定同意畫面 & 加自己 Gmail', '約 30 秒', card => {
    const links = el('div', 'ytStepLinks');
    links.append(
      mkDeepLink('https://console.cloud.google.com/auth/overview', '3A. 初始化同意畫面 ↗'),
      mkDeepLink('https://console.cloud.google.com/auth/audience', '3B. 加入測試使用者 Gmail ↗')
    );
    card.append(
      links,
      _mkCopyPillRow('應用程式名稱', 'VocalRoom', '已複製應用程式名稱：VocalRoom', false),
      _mkStepText([{b: '3A：'}, '點「', {b: '開始使用'}, '」→ 應用程式名稱貼 ', {c: 'VocalRoom'}, ' → 選你的 Gmail → 對象選「', {b: '外部'}, '」→ 完成建立。']),
      _mkStepText([{b: '3B：'}, '在「測試使用者」點「+ ADD USERS」加入你（和共用親友）的 Gmail → 儲存（', {w: '沒加一定會出現 403 拒絕存取！'}, '）'])
    );
  }));

  // Step 4
  stepList.appendChild(mkStepCard(4, '建立憑證並下載 JSON', '約 20 秒', card => {
    const links = el('div', 'ytStepLinks');
    links.appendChild(mkDeepLink('https://console.cloud.google.com/apis/credentials/oauthclient', '4. 建立網頁應用程式憑證 ↗'));
    card.append(
      links,
      _mkStepText(['應用程式類型選「', {b: '網頁應用程式'}, '」→ 在「已授權的重新導向 URI」按「+ 新增 URI」，分別貼上下方永久網址 → 按「', {b: '建立'}, '」→ 跳出視窗按「', {b: '下載 JSON'}, '」。'])
    );
    const uris = (st && Array.isArray(st.redirect_uris) && st.redirect_uris.length)
      ? st.redirect_uris
      : [(st && st.redirect_uri) || (location.origin + '/api/yt_oauth/callback')];
    const seen = new Set();
    uris.forEach(ru => {
      const s = String(ru || '').trim();
      if (!s || seen.has(s)) return;
      seen.add(s);
      const meta = _ytUriMeta(s);
      card.appendChild(_mkCopyPillRow(meta.label, s, '已複製 ' + meta.label + '：' + s, meta.perm));
    });
  }));

  // Step 5 (placed strictly AFTER Steps 1-4)
  stepList.appendChild(mkStepCard(5, '丟入剛下載的 JSON 檔', '3 秒完成', card => {
    card.appendChild(buildYtSecretForm(st, null, {inStep5: true, canEdit: canEditSecret}));
  }));

  gBox.appendChild(stepList);
  updateProgress();

  // Collapsed troubleshooting tips
  const tsDet = document.createElement('details');
  tsDet.className = 'ytTroubleshoot';
  const tsSum = document.createElement('summary');
  tsSum.textContent = '遇到 403 拒絕存取或 redirect_uri_mismatch 排查 ▾';
  const tsUl = document.createElement('ul');
  const li1 = document.createElement('li');
  li1.textContent = '出現「403 存取權遭拒 / 應用程式尚未完成驗證」：請回步驟 3B 把要登入的 Gmail 加進「測試使用者」；登入時若出現紅字警告，點左下角「進階」→「前往 VocalRoom（不安全）」即可放行。';
  const li2 = document.createElement('li');
  li2.textContent = '出現「400 redirect_uri_mismatch」：請確認步驟 4 選的是「網頁應用程式」（非電腦版），並將上方每一條永久網址都貼進「已授權的重新導向 URI」後儲存（存檔後約等 1 分鐘生效）。';
  tsUl.append(li1, li2);
  tsDet.append(tsSum, tsUl);
  gBox.appendChild(tsDet);

  gBtn.onclick = () => {
    gBox.hidden = !gBox.hidden;
    syncToggleLabel();
  };
  gBox._syncToggleBtn = syncToggleLabel;
  hdrRight.appendChild(gBtn);
  return gBox;
}
function renderGuestYtQuickGuide(box){
  if (!box) return;
  updateDrawerYtStatus(null);
  box.hidden = false;
  box.textContent = '';
  const hdr = el('div', 'ytHead');
  const left = el('div', 'ytHeadLeft');
  left.append(
    el('span', 'plPathBadge path2', '方式 2'),
    el('span', 'ytHeadTitle', 'YouTube 歌單快速連結')
  );
  hdr.appendChild(left);
  box.appendChild(hdr);
  appendYtQuickLinksRow(box);
  box.appendChild(el('p', 'ytNote', '點上方連結可直接開啟你的 YouTube 歌單並複製網址貼回上方「方式 1」匯入；若要同步私人歌單與自動按讚，請先登入帳號並連結 YouTube。'));
}
async function loadYtOauthBox(){
  const box = $('ytOauthBox'); if (!box || !ktv.server) return;
  try {
    const r = await fetch('/api/yt_oauth/status', {cache: 'no-store'});
    if (!r.ok){ renderGuestYtQuickGuide(box); return; }
    const st = await r.json();
    if (!st || !st.ok){ renderGuestYtQuickGuide(box); return; }
    updateDrawerYtStatus(st);
    box.hidden = false;
    box.textContent = '';

    const canEditSecret = !!(st.is_owner && !st.is_ext);
    const showGuide = !!st.is_owner;
    const autoOpenGuide = !!(canEditSecret && !st.has_secret);

    const hdr = el('div', 'ytHead');
    const leftH = el('div', 'ytHeadLeft');
    leftH.append(
      el('span', 'plPathBadge path2', '方式 2'),
      el('span', 'ytHeadTitle', '連結 YouTube 帳號')
    );
    if (st.connected){
      const badge = el('span', 'ytConnBadge');
      badge.append(
        el('i', 'ytConnDot'),
        document.createTextNode('已連結' + (st.channel_title ? ('：' + st.channel_title) : ''))
      );
      leftH.appendChild(badge);
    } else {
      leftH.appendChild(el('span', 'ytHeadSub', '私人歌單 & 按 ♥ 自動同步'));
    }
    const rightH = el('div', 'ytHeadRight');

    const secEditorSlot = el('div', null);
    secEditorSlot.hidden = true;
    const toggleSecEditor = () => {
      secEditorSlot.hidden = !secEditorSlot.hidden;
      if (!secEditorSlot.hidden){
        secEditorSlot.textContent = '';
        secEditorSlot.appendChild(buildYtSecretForm(st, () => { secEditorSlot.hidden = true; }, {canEdit: canEditSecret}));
      }
    };

    if (st.connected){
      const disB = document.createElement('button');
      disB.type = 'button';
      disB.id = 'ytOauthDisconnectBtn';
      disB.className = 'ytDangerBtn';
      disB.textContent = '取消連結 YouTube';
      disB.title = '取消連結你的 YouTube 帳號並向 Google 撤銷授權（已匯入歌單安全保留）';
      disB.onclick = async () => {
        if (!confirm('確定要取消連結 YouTube 帳號並撤銷 Google 授權嗎？\n\n已匯入到本站的歌單與歌曲都會安全保留，不會被刪除。')) return;
        disB.disabled = true;
        disB.textContent = '取消中…';
        try {
          await fetch('/api/yt_oauth/disconnect', {method: 'POST'});
          toast('已取消連結 YouTube 帳號並撤銷授權（已匯入歌單安全保留）', 2600, 'now');
        } finally {
          await loadYtOauthBox();
        }
      };
      rightH.appendChild(disB);

      if (canEditSecret){
        const reSec = document.createElement('button');
        reSec.type = 'button';
        reSec.id = 'ytOauthResetSecBtn';
        reSec.className = 'ytGhostBtn';
        reSec.textContent = '更換／清除憑證';
        reSec.onclick = toggleSecEditor;
        const audA = document.createElement('a');
        audA.className = 'ytGhostBtn';
        audA.href = 'https://console.cloud.google.com/auth/audience';
        audA.target = '_blank';
        audA.rel = 'noopener';
        audA.textContent = '管理親友測試名單 ↗';
        audA.title = '前往 Google Cloud 新增或移除可使用連結功能的親友 Gmail';
        rightH.append(reSec, audA);
      }
    }

    const gBox = showGuide ? appendYtGuideToggle(rightH, box, st, autoOpenGuide) : null;
    hdr.append(leftH, rightH);
    box.appendChild(hdr);

    // 情境 A：尚未設定 API 憑證
    if (!st.has_secret){
      appendYtQuickLinksRow(box);
      if (canEditSecret){
        box.appendChild(el('p', 'ytNote', '尚未設定 Google API 憑證：只要一次照下方步驟 1 → 5 點完並丟入 JSON，自己和親友以後都能一鍵連結私人歌單。'));
        if (gBox) box.appendChild(gBox);
      } else if (st.is_owner && st.is_ext){
        box.appendChild(el('p', 'ytNote', '目前從外網瀏覽：你可點上方「設定精靈 / 排查 ▾」先照步驟 1–4 建好憑證並下載 JSON；最後上傳 JSON 請回到主機電腦開啟 http://localhost:8765 操作。'));
        if (gBox) box.appendChild(gBox);
      } else {
        box.appendChild(el('p', 'ytNote', '站主尚未完成一次性 Google 帳號同步設定。你現在就能直接用上方「方式 1」貼上公開或不公開的 YouTube / YT Music 歌單網址，免設 API、3 秒匯入。'));
      }
      return;
    }

    // 情境 B：已設定憑證，但此使用者尚未連結自己的 YouTube 帳號
    if (!st.connected){
      appendYtQuickLinksRow(box);
      const actBar = el('div', 'ytActBar');
      const authB = document.createElement('button');
      authB.type = 'button';
      authB.id = 'ytOauthLinkBtn';
      authB.className = 'primary ytPrimaryCta' + (_ytJustSavedSecret ? ' ytPulseReady' : '');
      authB.textContent = _ytJustSavedSecret ? '立即連結我的 YouTube 帳號' : '連結我的 YouTube 帳號';
      const shouldHighlight = _ytJustSavedSecret;
      _ytJustSavedSecret = false;
      authB.onclick = async () => {
        const rr = await fetch('/api/yt_oauth/auth_url', {cache: 'no-store'});
        const jj = await rr.json().catch(() => ({}));
        if (!rr.ok || !jj.url){ toast(jj.error || '無法取得授權連結', 3000, 'err'); return; }
        window.open(jj.url, 'yt_oauth', 'width=540,height=680');
      };
      actBar.appendChild(authB);

      if (showGuide && gBox){
        const reGuide = document.createElement('button');
        reGuide.type = 'button';
        reGuide.className = 'ytGhostBtn';
        reGuide.textContent = '重看 5 步教學';
        reGuide.onclick = () => {
          gBox.hidden = !gBox.hidden;
          if (typeof gBox._syncToggleBtn === 'function') gBox._syncToggleBtn();
        };
        actBar.appendChild(reGuide);
      }
      if (canEditSecret){
        const reSec = document.createElement('button');
        reSec.type = 'button';
        reSec.id = 'ytOauthResetSecBtn';
        reSec.className = 'ytGhostBtn';
        reSec.textContent = '清除／更換憑證';
        reSec.onclick = toggleSecEditor;
        actBar.appendChild(reSec);
      }
      box.appendChild(actBar);
      if (!st.is_owner){
        box.appendChild(el('p', 'ytNote', '免建 Google 專案！直接點上方連結；若遇 403 請把 Gmail 給站主加進測試名單。'));
      }
      box.appendChild(secEditorSlot);
      if (gBox) box.appendChild(gBox);
      if (shouldHighlight) requestAnimationFrame(() => { try { authB.focus(); } catch(_){} });
      return;
    }

    // 情境 C：已連結 YouTube 帳號
    appendYtQuickLinksRow(box, [
      {href: 'https://myaccount.google.com/permissions', text: 'Google 權限管理 ↗', title: '前往 Google 帳號第三方權限頁面確認或管理授權'}
    ]);

    const cfg = st.cfg || {};
    const optRow = el('div', 'ytSyncBar');
    const lbl = document.createElement('label');
    lbl.className = 'ytSyncChk';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = cfg.sync_like !== false;
    cb.onchange = async () => {
      await fetch('/api/yt_oauth/cfg', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({sync_like: cb.checked})
      });
      toast(cb.checked ? '已開啟：按 ♥ 自動同步「喜歡的音樂」' : '已關閉自動按讚同步', 1800, 'now');
    };
    lbl.append(cb, document.createTextNode('按 ♥ 自動同步 YouTube「喜歡的音樂」'));

    const sel = document.createElement('select');
    const o0 = document.createElement('option');
    o0.value = '';
    o0.textContent = '不同步到特定歌單（只按讚）';
    sel.appendChild(o0);
    if (cfg.sync_playlist_id){
      const o1 = document.createElement('option');
      o1.value = cfg.sync_playlist_id;
      o1.textContent = cfg.sync_playlist_title || cfg.sync_playlist_id;
      o1.selected = true;
      sel.appendChild(o1);
    }
    sel.onfocus = async () => {
      if (sel.dataset.loaded) return;
      sel.dataset.loaded = '1';
      try {
        const pr = await fetch('/api/yt_oauth/playlists', {cache: 'no-store'});
        const pj = await pr.json();
        if (pj && pj.ok && Array.isArray(pj.playlists)){
          sel.textContent = '';
          sel.appendChild(o0);
          pj.playlists.forEach(p => {
            const op = document.createElement('option');
            op.value = p.id;
            op.textContent = p.title + ' (' + p.count + ')';
            if (p.id === cfg.sync_playlist_id) op.selected = true;
            sel.appendChild(op);
          });
        }
      } catch(_){}
    };
    sel.onchange = async () => {
      const optSel = sel.options[sel.selectedIndex];
      await fetch('/api/yt_oauth/cfg', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({sync_playlist_id: sel.value, sync_playlist_title: sel.value && optSel ? optSel.textContent : ''})
      });
      toast(sel.value ? ('按 ♥ 時將同時加入歌單：' + (optSel ? optSel.textContent : '')) : '已改為只同步「喜歡的音樂」', 2200, 'now');
    };

    const syncB = document.createElement('button');
    syncB.type = 'button';
    syncB.className = 'ytGhostBtn';
    syncB.textContent = '立即同步喜歡的音樂';
    syncB.onclick = async () => {
      syncB.disabled = true;
      syncB.textContent = '同步中…';
      await syncYtLikedToFav(true);
      syncB.disabled = false;
      syncB.textContent = '立即同步喜歡的音樂';
    };
    optRow.append(lbl, sel, syncB);

    const impWrap = el('div', 'ytPlsWrap');
    const impHead = el('div', 'ytActBar');
    const impBtn = document.createElement('button');
    impBtn.type = 'button';
    impBtn.id = 'ytOauthLoadPlsBtn';
    impBtn.className = 'primary';
    impBtn.textContent = '載入我的 YouTube 歌單（支援私人歌單）';
    const impList = el('div', null);
    impList.id = 'ytOauthPlsList';
    impList.hidden = true;
    impBtn.onclick = async () => {
      impBtn.disabled = true;
      impBtn.textContent = '讀取 YouTube 歌單中…';
      try {
        const pr = await fetch('/api/yt_oauth/playlists', {cache: 'no-store'});
        const pj = await pr.json().catch(() => ({}));
        impList.textContent = '';
        impList.hidden = false;
        const listItems = [{id: 'LM', title: '♥ 喜歡的音樂（YouTube Music）', count: null}];
        if (pj && pj.ok && Array.isArray(pj.playlists)){
          pj.playlists.forEach(p => listItems.push(p));
        } else if (pj && pj.error){
          impList.appendChild(el('p', 'ytNote', '讀取失敗：' + pj.error));
        }
        listItems.forEach(p => {
          const itemRow = el('div', 'ytPlItem');
          const nm = el('span', 'ytPlItemTitle', p.title + (p.count != null ? ('（' + p.count + ' 首）') : ''));
          const ib = document.createElement('button');
          ib.type = 'button';
          ib.className = 'ytGhostBtn';
          ib.textContent = '一鍵匯入';
          ib.onclick = async () => {
            ib.disabled = true;
            ib.textContent = '匯入中…';
            const ir = await fetch('/api/yt_oauth/import_playlist', {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({playlist_id: p.id, title: p.title})
            });
            const ij = await ir.json().catch(() => ({}));
            if (ir.ok && ij.ok){
              ib.textContent = '已匯入 ✓';
              toast('✓ 已從 YouTube 匯入〈' + (ij.title || p.title) + '〉（共 ' + (ij.total || 0) + ' 首）', 2600, 'now');
              if (typeof plLoad === 'function') await plLoad();
              if (typeof renderHomePlaylists === 'function') renderHomePlaylists();
            } else {
              ib.disabled = false;
              ib.textContent = '重試匯入';
              toast((ij && ij.error) || '匯入失敗', 3000, 'err');
            }
          };
          itemRow.append(nm, ib);
          impList.appendChild(itemRow);
        });
      } finally {
        impBtn.disabled = false;
        impBtn.textContent = '重新整理我的 YouTube 歌單';
      }
    };
    impHead.appendChild(impBtn);
    impWrap.append(impHead, impList);
    box.append(optRow, impWrap, secEditorSlot);
    if (gBox) box.appendChild(gBox);
  } catch(_){ renderGuestYtQuickGuide(box); }
}
let _ytLikeSyncBusy = false;
async function syncYtLikedToFav(force){
  if (!ktv.server || _ytLikeSyncBusy) return;
  _ytLikeSyncBusy = true;
  try {
    const r = await fetch('/api/yt_oauth/sync_likes', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({force: !!force})
    });
    const j = await r.json().catch(() => null);
    if (j && j.ok && !j.skipped){
      if (j.changed || force){
        if (typeof plLoad === 'function') await plLoad();
        if (typeof renderHomePlaylists === 'function') renderHomePlaylists();
      }
      if (force || j.added > 0 || j.removed > 0){
        const parts = [];
        if (j.added) parts.push('+' + j.added + ' 首');
        if (j.removed) parts.push('-' + j.removed + ' 首');
        toast('已同步 YouTube 喜歡的音樂（共 ' + (j.total || 0) + ' 首' + (parts.length ? '，' + parts.join(' / ') : '') + '）', 2600, 'now');
      }
    } else if (force && j && j.error){
      toast('同步失敗：' + j.error, 3500, 'err');
    }
  } catch(e){
    if (force) toast('同步喜歡的音樂時連線失敗', 3000, 'err');
  } finally {
    _ytLikeSyncBusy = false;
  }
}
window.addEventListener('message', e => {
  if (!e || !e.origin) return;
  const samePortLocal = (location.hostname === '127.0.0.1' || location.hostname === 'localhost')
    && (e.origin === ('http://localhost:' + location.port) || e.origin === ('http://127.0.0.1:' + location.port));
  let apiOrigin = '';
  try {
    if (window.__SING_API_BASE__) apiOrigin = new URL(window.__SING_API_BASE__, location.href).origin;
  } catch(_){}
  if (e.origin !== location.origin && !samePortLocal && (!apiOrigin || e.origin !== apiOrigin)) return;
  if (e.data && e.data.type === 'yt_oauth_done'){
    loadYtOauthBox();
    if (e.data.ok) syncYtLikedToFav(true);
    if (e.data.ok) toast('✓ 已成功授權連結你的 YouTube 帳號！', 2800, 'now');
  }
});
$('plImp').onclick=()=>plImport();
if ($('plPasteImp')) $('plPasteImp').onclick = async () => {
  if (!navigator.clipboard || !navigator.clipboard.readText){
    $('plUrl').focus(); toast('請按 Ctrl+V 貼上歌單連結後按 Enter', 2200, 'now'); return;
  }
  try {
    const txt = (await navigator.clipboard.readText() || '').trim();
    if (!txt){ $('plUrl').focus(); toast('剪貼簿目前是空的，請先複製歌單網址', 2200, 'now'); return; }
    $('plUrl').value = txt;
    plImport();
  } catch(e){
    $('plUrl').focus(); toast('請允許讀取剪貼簿，或直接按 Ctrl+V 貼上', 2400, 'now');
  }
};
$('plUrl').addEventListener('keydown', e=>{ if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); plImport(); } });
$('plStart').onclick=()=>plStart(false);
$('plRetry').onclick=()=>plStart(true);
$('plStop').onclick=()=>plStop();
$('plSel').onchange=()=>{ pl.list = $('plSel').value; renderPl(); };
[...$('plFilt').querySelectorAll('button')].forEach(b => b.onclick = () => { pl.filt = b.dataset.f; renderPl(); });
if ($('plAlbumSortBtn')) $('plAlbumSortBtn').onclick = () => {
  pl.sortMode = (pl.sortMode === 'album') ? '' : 'album';
  renderPl();
};
$('histChart').addEventListener('pointermove', histTipAt);
$('histChart').addEventListener('click', histTipAt);
$('histChart').addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') $('histTip').hidden = true; });
function _toggleSettingsDrawer(forceOpen){
  const d = $('drawer');
  if (!d) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : (d.hidden || d.hasAttribute('hidden'));
  closeFloats();
  if (open){
    d.hidden = false;
    d.removeAttribute('hidden');
    d.style.display = '';
    d.style.visibility = '';
    d.scrollTop = 0;
    refreshDrawerYtStatus();
  } else {
    d.hidden = true;
  }
  document.body.classList.toggle('menuOpen', open);
  if ($('kSettings')) $('kSettings').setAttribute('aria-expanded', open ? 'true' : 'false');
}
if ($('drawerYtBtn')) $('drawerYtBtn').onclick = async () => {
  closeFloats();
  await openPl();
  const dr = $('plToolsDrawer'), b = $('plToolsBtn');
  if (dr && b){
    dr.hidden = false;
    b.setAttribute('aria-expanded', 'true');
    b.textContent = '收起';
  }
  await loadYtOauthBox();
  const yBox = $('ytOauthBox');
  if (yBox && !yBox.hidden && typeof yBox.scrollIntoView === 'function'){
    requestAnimationFrame(() => yBox.scrollIntoView({behavior: 'smooth', block: 'nearest'}));
  }
};
$('kSettings').onclick=(e)=>{ if (e){ e.stopPropagation(); if (typeof e.preventDefault === 'function') e.preventDefault(); } _toggleSettingsDrawer(); };
$('drawerClose').onclick=closeFloats;
(function initUiPrefs(){
  const defs = [
    { id: 'prefThemeSeg',   attr: 'theme',   ls: 'sing-ui-theme',   def: 'oled' },
    { id: 'prefDensitySeg', attr: 'density', ls: 'sing-ui-density', def: 'comfy' },
    { id: 'prefLySizeSeg',  attr: 'lysize',  ls: 'sing-ui-lysize',  def: 'md' },
    { id: 'prefCoverSeg',   attr: 'cover',   ls: 'sing-ui-cover',   def: 'sleeve', extraIds: ['lmCoverSwitch'] }
  ];
  const root = document.documentElement;
  const applyOne = (d, v, save) => {
    const val = (typeof v === 'string' && v) ? v : d.def;
    root.dataset[d.attr] = val;
    if (save) sset(d.ls, val);
    [d.id, ...(d.extraIds || [])].forEach(sid => {
      const seg = $(sid);
      if (!seg) return;
      [...seg.querySelectorAll('button')].forEach(b => {
        const on = b.dataset.val === val;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    });
    if (d.attr === 'theme'){
      if (typeof drawLane === 'function') requestAnimationFrame(() => drawLane(performance.now()));
      if (typeof redrawLineCards === 'function') requestAnimationFrame(() => redrawLineCards());
    }
  };
  defs.forEach(d => {
    const ids = [d.id, ...(d.extraIds || [])];
    applyOne(d, root.dataset[d.attr] || d.def, false);
    ids.forEach(sid => {
      const seg = $(sid); if (!seg) return;
      seg.addEventListener('click', e => {
        const b = e.target && e.target.closest ? e.target.closest('button[data-val]') : null;
        if (b) applyOne(d, b.dataset.val, true);
      });
    });
  });
  _onReady(() => {
    const uid = (window.__singUser && window.__singUser.id) || 'me';
    defs.forEach(d => {
      let saved = sget(d.ls, null);
      if (saved == null && uid === 'me'){
        try {
          const legacy = localStorage.getItem(d.ls);
          if (legacy) saved = legacy;
        } catch(e){}
      }
      applyOne(d, typeof saved === 'string' && saved ? saved : d.def, false);
    });
  });
})();
(function initProgCollapse(){
  const box = $('progress'), btn = $('progToggle'), hint = $('progHint');
  if (!box || !btn) return;
  const syncAria = () => {
    const expanded = box.classList.contains('pinned') || box.classList.contains('open');
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    if (hint) hint.textContent = expanded ? '點一下收合' : '點開查看';
  };
  btn.addEventListener('click', () => {
    const next = !box.classList.contains('open');
    box.classList.toggle('pinned', next);
    box.classList.toggle('open', next);
    syncAria();
  });
  syncAria();
})();
$('kMore').onclick=(e)=>{ e.stopPropagation(); const m = $('menu'), open = m.hidden; closeFloats(); m.hidden = !open; document.body.classList.toggle('menuOpen', open); if (open) syncMenuNav(); };
// 新手 12-04：右上一排只有圖示的按鈕，手機上沒有滑鼠移上去看說明 →「⋯」選單裡列出同樣的功能（有字），點了等於按那顆圖示
function syncMenuNav(){ document.querySelectorAll('#menu .menuNav button[data-go]').forEach(b => { const t = $(b.dataset.go); b.hidden = !t || (b.dataset.always ? false : (t.hidden || (t.offsetParent === null && !t.classList.contains('mHideTop')))); }); }   // mHideTop＝手機頂列收進「⋯」的圖示，選單裡照樣要有
if ($('homeMgrBtn')) $('homeMgrBtn').onclick = e => { e.stopPropagation(); openPl(); };   // 手機的「管理歌單」（data-always：頂列那顆藏起來時選單裡照樣要有）
document.querySelectorAll('#menu .menuNav button[data-go]').forEach(b => { b.onclick = e => { e.stopPropagation(); $('menu').hidden = true; document.body.classList.remove('menuOpen'); const t = $(b.dataset.go); if (t) t.click(); }; });
// E2：點頂列「標準音」標籤＝這首的標準音狀態＋重新抓（先問一次）；從「⋯」搬過來
function openMelPanel(tip){
  const p = $('melPanel'), open = p.hidden; closeFloats(); if (!open) return;
  $('melPanelTxt').textContent = tip || '';
  const building = !!(ktv.melBusy || ktv.syncBusy);
  const rc = $('melRecap'), can = !!(ktv.server && ktv.videoId && ktv.words && ktv.mode !== 'kara' && !building && !ktv.rec && !ktv.beginning);
  rc.disabled = !can; rc.title = can ? '' : (building ? '正在建立標準音中' : ktv.mode === 'kara' ? '伴奏版沒有人聲，切到「原唱」才能抓' : !ktv.words ? '這首只有整句的歌詞時間，抓不到每個字的標準音' : '現在不能抓');
  $('melQuick').hidden = !(ktv.melFail && needsMelody() && can && !isExtFriend());   // 自動下載失敗、還沒有新版時才給「聽一遍」的備案
  const r = $('melChip').getBoundingClientRect();
  p.style.top = (r.bottom + 6) + 'px'; p.style.left = Math.max(8, Math.min(window.innerWidth - Math.min(420, window.innerWidth - 16) - 8, r.left)) + 'px';
  p.hidden = false;
}
$('melRecap').onclick = async () => {
  if (!confirm('重新抓〈' + (ktv.song || '這首') + '〉的標準音？\n會重新下載原唱的聲音、分離人聲再分析，大約 1 分鐘；這段時間可以繼續練，抓好會自動換上。')) return;
  closeFloats(); if (ui.other) closeOther();
  const ok = await autoMelody({force: true}); if (ok === false && !ktv.melBusy && !ktv.noCap && !isExtFriend()) quickListen({force: true});
};
$('melQuick').onclick = () => { closeFloats(); if (ui.other) closeOther(); quickListen(); };
$('melClose').onclick = closeFloats;
if ($('melBuildClose')) $('melBuildClose').onclick = e => { e.stopPropagation(); ui.melCardDismissed = ktv.videoId || '__cur__'; renderMelBuildCard(); };
function buildReportPayload(kind, note){
  const curPage = ui.other
    ? (($('plView') && !$('plView').hidden) ? 'playlist' : ($('histView') && !$('histView').hidden) ? 'history' : ($('mvListView') && !$('mvListView').hidden) ? 'myvoice' : 'other')
    : (ui.listenMode ? 'listen' : (ui.state || 'empty'));
  return {
    song: ktv.song || '',
    vid: ktv.videoId || '',
    kind: kind || 'lyrics',
    note: String(note || '').trim(),
    page: curPage,
    lyrics_id: ktv.lyricsId || '',
    melody_version: (ktv.melody && ktv.melody.summary && ktv.melody.summary.version) || null
  };
}
function openReportBox(){
  closeFloats();
  const box = $('reportBox'); if (!box) return;
  const stxt = $('reportSongTxt');
  if (stxt) stxt.textContent = ktv.song ? ('目前歌曲：〈' + ktv.song + '〉') : '回報目前頁面的問題';
  const defKind = (!ui.other && !ui.listenMode && (ui.state === 'ready' || ui.state === 'review')) ? 'melody' : (ktv.song ? 'lyrics' : 'bug');
  const def = box.querySelector('input[name="repKind"][value="' + defKind + '"]') || box.querySelector('input[name="repKind"]');
  if (def) def.checked = true;
  const inp = $('reportNote'); if (inp) inp.value = '';
  const sb = $('reportSend'); if (sb){ sb.disabled = false; sb.textContent = '送出回報'; }
  box.hidden = false;
  document.body.classList.add('menuOpen');
}
async function submitReport(){
  const box = $('reportBox'); if (!box) return;
  const sel = box.querySelector('input[name="repKind"]:checked');
  const kind = (sel && sel.value) || 'melody';
  const note = ($('reportNote') && $('reportNote').value) || '';
  const payload = buildReportPayload(kind, note);
  const sb = $('reportSend');
  if (sb){ sb.disabled = true; sb.textContent = '送出中…'; }
  try {
    const r = await fetch('/api/report', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)});
    if (r.status === 404){
      toast('小幫手還沒有更新回報功能，請重新開啟練唱小幫手。', 4000, 'err');
      if (sb){ sb.disabled = false; sb.textContent = '送出回報'; }
      return false;
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error){
      toast('回報送出失敗：' + (j.error || ('HTTP ' + r.status)), 4000, 'err');
      if (sb){ sb.disabled = false; sb.textContent = '送出回報'; }
      return false;
    }
    box.hidden = true;
    document.body.classList.remove('menuOpen');
    toast('已記下回報，謝謝提醒 ✓', 1800, 'now');
    // 回報「歌詞」不準：這首立刻改顯示全部歌詞（之前是 08 包一層 submitReport，12-18 搬回這裡）
    if (kind === 'lyrics' && typeof lyFullOnReport === 'function'){ try { lyFullOnReport(); } catch(e){ console.error(e); } }
    return true;
  } catch(e){
    toast('回報送出失敗：連不到練唱小幫手。', 4000, 'err');
    if (sb){ sb.disabled = false; sb.textContent = '送出回報'; }
    return false;
  }
}
if ($('reviewBackTop')) $('reviewBackTop').onclick = backToThisSong;
if ($('kReportTop')) $('kReportTop').onclick = e => { e.stopPropagation(); openReportBox(); };
if ($('reviewReportBtn')) $('reviewReportBtn').onclick = openReportBox;
if ($('melReport')) $('melReport').onclick = openReportBox;
if ($('reportCancel')) $('reportCancel').onclick = closeFloats;
if ($('reportSend')) $('reportSend').onclick = submitReport;
if ($('reportNote')) $('reportNote').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); submitReport(); } });
$('mSolo').onclick=()=>{ closeFloats(); if (ui.other) closeOther(); if (ui.state === 'drill') exitDrill(); if (!ktv.lines.length) toast('沒有歌詞也可以直接清唱；想要歌詞就先選歌，或在 ⋯ 裡自己貼歌詞。'); beginTake(true); };
$('mPaste').onclick=()=>{ closeFloats(); $('lyText').value = ktv.lines.join('\n'); $('editor').hidden = false; document.body.classList.add('menuOpen'); $('lyText').focus(); };
$('mMatch').onclick=()=>openOther('match');
$('mTest').onclick=()=>openOther('test');
if ($('mReport')) $('mReport').onclick = () => {
  closeFloats();
  if (!ktv.song && !ktv.videoId){ toast('請先選一首歌再回報', 2200, 'now'); return; }
  openReportBox();
};
if ($('mKline')) $('mKline').onclick = () => { closeFloats(); toggleKlineMode(); };
if ($('klineChip')) $('klineChip').onclick = () => toggleKlineMode();
function syncMobVidToggle(){
  const rail = $('rail'), b = $('mobVidToggle');
  if (!rail || !b) return;
  const col = !!sget('sing-mob-vid-col', false);
  rail.classList.toggle('mobVidCollapsed', col);
  b.textContent = col ? '展開影片' : '收起影片';
  b.setAttribute('aria-expanded', col ? 'false' : 'true');
}
if ($('mobVidToggle')) $('mobVidToggle').onclick = () => {
  const next = !sget('sing-mob-vid-col', false);
  sset('sing-mob-vid-col', next);
  syncMobVidToggle();
};
_onReady(() => { ui.klineMode = !!sget('sing-kline-mode', false); syncKlineUI(); syncMobVidToggle(); });
$('backToSong').onclick=()=>{ if (typeof leaveListenForSing === 'function') leaveListenForSing(); closeOther(); };
$('lyCancel').onclick=closeFloats;
$('lySave').onclick=()=>{
  if (ktv.rec) return;
  stopPlayback(); pauseSong(); stopTracks(cancelQuick()); demoReset(); if (ui.state === 'drill') exitDrill();
  setLyrics(cleanLyrics($('lyText').value).split('\n').filter(Boolean), null, null); closeFloats();
  if (!ktv.song) ktv.song = '自己的歌詞';
  ktv.live = null; ktv.take = null; buildMap();
  if (ui.other) closeOther(); else setState('ready');
};
$('lyClip').onclick=async ()=>{ try { const t = await navigator.clipboard.readText(); if (t && t.trim()) $('lyText').value = cleanLyrics(t); } catch(e){ $('lyText').focus(); toast('瀏覽器不讓我讀剪貼簿。請在框裡按 Ctrl+V。'); } };
$('keySel').onchange=e=>{ if (e.target.value==='auto') setKey(null, true); else setKey(+e.target.value, false); };
$('tolSel').onchange=e=>{ st.tol=+e.target.value; renderTarget(); };
// lyric offset: bigger = lyrics later. Remembered per video, because every upload (伴奏, MV) has its own intro length.
function nudgeOffset(d){ ktv.offset = Math.round((ktv.offset + d) * 10) / 10; ktv.userNudged = true; if (ktv.videoId) sset(ktv.offKey || ('sing-off:'+ktv.videoId), ktv.offset); renderOffset(); }
function resetOffset(){ ktv.offset = 0; ktv.userNudged = true; if (ktv.videoId) sset(ktv.offKey || ('sing-off:'+ktv.videoId), 0); renderOffset(); if (typeof renderKtv === 'function') renderKtv(); }
// 背景自動對時：這個影片的歌詞整體要挪幾秒（第一次用原唱版時，也會順便把每一句的歌詞時間校正好）
async function autoSync(v, my, song0, artist, uSeq){
  const mySeq = uSeq != null ? uSeq : ktv._loadSeq;
  const myVid = v && v.id;
  const isAlive = () => my === ktv.loadSeq && (mySeq == null || mySeq === ktv._loadSeq) && myVid === ktv.videoId;
  ktv.syncBusy = true; melodyInfo();
  try { await autoSyncCore(v, my, song0, artist, mySeq); }
  finally { if (isAlive()){ ktv.syncBusy = false; melodyInfo(); if (ui.state === 'ready') renderTransport(); } }
}
async function autoSyncCore(v, my, song0, artist, uSeq){
  const mySeq = uSeq != null ? uSeq : ktv._loadSeq;
  const myVid = v && v.id;
  const isAlive = () => my === ktv.loadSeq && (mySeq == null || mySeq === ktv._loadSeq) && myVid === ktv.videoId;
  let j; try { j = await (await fetch('/api/autosync?vid='+encodeURIComponent(v.id)+'&song='+encodeURIComponent(song0)+'&artist='+encodeURIComponent(artist||'')+'&dur='+(v.duration||''))).json(); } catch(e){ return; }
  noteStorageWarn(j);
  refreshDlQuota();
  if (!isAlive() || !j || !j.ok || ktv.userNudged) return;
  const recBusy = () => !!(ktv.rec || ui.state === 'singing' || ui.state === 'drill');
  const nextOff = +j.offset || 0;
  // 校正檔可能是別的請求（/api/melody_dl）先做好的，小幫手就不會給 reload：頁面還是沒校正的歌詞也要換
  const needReload = j.reload || (j.synced && !ktv.lyricsSynced);
  if (needReload){
    if (recBusy()){
      ktv.lyricsPending = true;
      ktv.pendingSyncOffset = { offset: nextOff, vid: myVid, seq: my, uSeq: mySeq };
      ktv.pendingSyncOffsetVid = myVid; ktv.pendingSyncOffsetSeq = mySeq;
      return;
    }
    const wl = await fetchWordLyrics(song0, artist, v.duration, (v.title||'')+' '+(v.channel||''), v.id);
    if (!isAlive() || !wl || ktv.userNudged) return;
    if (recBusy()){
      ktv.lyricsPending = wl;
      ktv.pendingSyncOffset = { offset: nextOff, vid: myVid, seq: my, uSeq: mySeq };
      ktv.pendingSyncOffsetVid = myVid; ktv.pendingSyncOffsetSeq = mySeq;
      return;
    }
    applyLyrics(wl);
  }
  if (recBusy()){
    ktv.pendingSyncOffset = { offset: nextOff, vid: myVid, seq: my, uSeq: mySeq };
    ktv.pendingSyncOffsetVid = myVid; ktv.pendingSyncOffsetSeq = mySeq;
    return;
  }
  // 只要目前不在錄音／單句練唱且使用者沒手動微調，立刻套用新 offset 並刷新畫面
  ktv.offset = nextOff;
  renderOffset();
  renderKtv();
  if (typeof markList === 'function') markList(true);
  if (typeof syncDesktopLyrics === 'function' && typeof dlOpen !== 'undefined' && dlOpen) syncDesktopLyrics(true);
}
$('kSyncLate').onclick=()=>nudgeOffset(0.1);    // 精細 0.1 秒往後調
$('kSyncEarly').onclick=()=>nudgeOffset(-0.1);
$('kSyncReset').onclick=resetOffset;
if ($('syncReopenBtn')){
  $('syncReopenBtn').onclick = () => {
    if (!ktv.videoId || !ktv.times || ktv.solo){ toast('這首歌沒有可調整的同步歌詞', 1600, 'now'); return; }
    if (typeof lyFull === 'function' && lyFull()){ toast('現在是「全部歌詞」：歌詞不跟著時間跑，不用對時；要對時先按「跟唱」', 3200, 'now'); return; }
    ui.syncHintVid = ui.syncHintVid === ktv.videoId ? null : ktv.videoId;
    sset('sing-syncwarn-off', false);
    if (typeof renderSyncWarn === 'function') renderSyncWarn();
  };
}
if ($('micGainVol')){
  const mgInp = $('micGainVol');
  const initMg = typeof micGainVal === 'function' ? micGainVal() : 100;
  mgInp.value = String(initMg);
  if ($('micGainTxt')) $('micGainTxt').textContent = initMg + '%';
  mgInp.oninput = () => { if (typeof applyMicGain === 'function') applyMicGain(mgInp.value); };
}
$('latSel').onchange=e=>{ const v = e.target.value; if (v === 'auto'){ ui.latMode = 'auto'; sset('sing-lat-mode', 'auto'); ui.lat = latAutoValue(); } else { ui.latMode = 'manual'; sset('sing-lat-mode', 'manual'); ui.lat = +v; sset('sing-lat', ui.lat); } };
function renderOffset(){
  const t = ktv.offset ? '歌詞'+(ktv.offset>0?'晚':'早')+' '+Math.abs(ktv.offset).toFixed(1)+' 秒' : '';
  $('kOffset').textContent = t || '沒有調過';
  $('kSyncTxt').textContent = t ? '已調：'+t : (ktv.lenDiff > 1.5 ? '這個版本長度跟歌詞差 '+Math.round(ktv.lenDiff)+' 秒，可能要調' : '歌詞對不上？');
  const rb = $('kSyncReset'); if (rb) rb.disabled = !ktv.offset;
  if (typeof renderSyncWarn === 'function') renderSyncWarn();   // 第四批：調過就收起「歌詞時間可能不準」提示
  updateSkipIntroBtn();
}
$('optCents').onchange=e=>{ ui.showCents = e.target.checked; };
$('optWords').onchange=e=>{ ui.wordLabels = e.target.checked; };
$('trashDet').addEventListener('toggle', () => { if ($('trashDet').open) renderTrash(); });   // 打開「已刪除」才去讀
$('optPurple').onchange=e=>{ ui.showPurple = e.target.checked; sset('sing-purple-v3', ui.showPurple); renderKtv(); redrawLineCards(); };
$('optTech').onchange=e=>{ ui.showTech = e.target.checked; sset('sing-tech-v2', ui.showTech); updTechLegend(); renderKtv(); };
$('optSpeaker').onchange = e => setSpeakerMode(e.target.checked);
$('optBlind').onchange = e => { sset('sing-blind', e.target.checked); };
$('optStartTone').onchange = e => { sset('sing-starttone', e.target.checked); };
$('optMonitor').onchange = e => { monitorSet(e.target.checked); };
$('monVol').addEventListener('input', e => { sset('sing-monvol', +e.target.value); $('monVolTxt').textContent = e.target.value; if (monitor.gain) monitor.gain.gain.value = monVol(); });
_onReady(() => {
  ui.showTech = !!sget('sing-tech-v2', false); $('optTech').checked = ui.showTech;
  ui.showPurple = !!sget('sing-purple-v3', false); $('optPurple').checked = ui.showPurple;   // 預設關閉紫線讓音高條最乾淨（打分仍照常比對，需要時可於設定開啟）
  $('optSpeaker').checked = speakerOn();
  $('optBlind').checked = blindOn();
  $('optStartTone').checked = !!sget('sing-starttone', true);
  $('optMonitor').checked = !!sget('sing-monitor', false);
  const v = Math.round(monVol() / 1.2 * 100); $('monVol').value = v; $('monVolTxt').textContent = v;
  $('optSep').checked = !!sget('sing-sep', true);
});
$('optSep').onchange=e=>{ sset('sing-sep', e.target.checked); };
$('optNoCap').onchange=e=>{ ktv.noCap = e.target.checked; if (ui.state === 'ready') renderTransport(); };
$('kVol').addEventListener('input', e=>{ ktv.vol = +e.target.value; sset('sing-vol', ktv.vol); applyVol(); renderLadder(); });
$('preset').onchange=e=>{ if(e.target.value!=='custom') applyPreset(e.target.value); };
$('lowSel').onchange=e=>{ st.low=+e.target.value; if(st.low>st.high-2){st.high=st.low+2;$('highSel').value=st.high;} $('preset').value='custom'; st.seqIdx=0; if (st.mode==='match') newTarget(false); };
$('highSel').onchange=e=>{ st.high=+e.target.value; if(st.high<st.low+2){st.low=st.high-2;$('lowSel').value=st.low;} $('preset').value='custom'; st.seqIdx=0; if (st.mode==='match') newTarget(false); };
$('orderSel').onchange=e=>{ st.order=e.target.value; st.seqIdx=0; if (st.mode==='match') newTarget(false); };
$('holdSel').onchange=e=>{ st.hold=+e.target.value; renderTarget(); };
$('volSel').onchange=e=>{ st.vol=+e.target.value; };
$('playTarget').onclick=()=>{ if(st.target!=null) playTone(st.target,1.6); };
$('skipTarget').onclick=()=>{ if (st.mode==='match') newTarget(true); };
$('testStart').onclick=testBegin;
$('lyView').addEventListener('wheel', ()=>{ listHold = performance.now() + 5000; }, {passive:true});
$('lyView').addEventListener('pointerdown', e=>{ if (e.target === $('lyView')) listHold = performance.now() + 5000; });
if ($('lyLoopLock')) $('lyLoopLock').onclick = () => { const lp = lyLoopState(); setLyLoopLocked(!lp.locked); };
if ($('lyLoopClear')) $('lyLoopClear').onclick = () => clearLyLoop();
document.addEventListener('click', e=>{ if ($('app').classList.contains('lyOpen') && !e.target.closest('#lyDrawer') && !e.target.closest('#railBtn')) setLyDrawer(false); });
document.addEventListener('click', e=>{ if (!$('melPanel').hidden && !e.target.closest('#melPanel') && !e.target.closest('#melChip')) $('melPanel').hidden = true; });
document.addEventListener('click', e=>{ if ($('reportBox') && !$('reportBox').hidden && !e.target.closest('#reportBox') && !e.target.closest('#melReport') && !e.target.closest('#reviewReportBtn') && !e.target.closest('#mReport') && !e.target.closest('#kReportTop')){ $('reportBox').hidden = true; document.body.classList.remove('menuOpen'); } });
document.addEventListener('click', e=>{ if ($('favCatPop') && !$('favCatPop').hidden && !e.target.closest('#favCatPop') && !e.target.closest('#favCatBtn') && !e.target.closest('.plCatTagBtn')){ $('favCatPop').hidden = true; if ($('favCatBtn')) $('favCatBtn').setAttribute('aria-expanded', 'false'); } });
document.addEventListener('click', e=>{
  const mp = $('mixPop');
  if (!mp || mp.hidden) return;
  const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
  const inPop = path.includes(mp) || (e.target && e.target.closest && e.target.closest('#mixPop'));
  const inBtn = e.target && e.target.closest && (e.target.closest('#mixBtn') || e.target.closest('#railMixCfg') || e.target.closest('#lmMixCfg'));
  if (!inPop && !inBtn){
    mp.hidden = true;
    for (const id of ['mixBtn','railMixCfg','lmMixCfg']){ if ($(id)) $(id).setAttribute('aria-expanded', 'false'); }
  }
});
document.addEventListener('click', e=>{ const t = e && e.target; if (!t || !t.closest) return; if (!t.closest('.float') && !t.closest('.seg') && !t.closest('#kVer') && !t.closest('#kMore') && !t.closest('#kSettings') && !t.closest('#navSetBtn') && !t.closest('#navMoreBtn')){ if ($('pop') && !$('pop').hidden){ $('pop').hidden = true; setVersionUI(ktv.mode); } if ($('menu')) $('menu').hidden = true; if ($('drawer') && !$('drawer').hidden){ $('drawer').hidden = true; if ($('kSettings')) $('kSettings').setAttribute('aria-expanded', 'false'); } document.body.classList.remove('menuOpen'); } });
document.addEventListener('keydown', e=>{
  const tag = (e.target && e.target.tagName) || '';
  if (e.repeat && (e.key === ' ' || e.key === 'Escape' || /^[lLmM]$/.test(e.key))){ if (e.key === ' ' && tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault(); return; }   // holding a key must not start and stop takes
  if (e.key === 'Escape'){
    if ($('sug') && !$('sug').hidden){ sugHide(); return; }
    if ($('artistModal') && !$('artistModal').hidden){ closeArtistPage(); return; }
    if ($('rangeModal') && !$('rangeModal').hidden){ closeRangeModal(); return; }
    if ($('miniQueuePop') && !$('miniQueuePop').hidden){ if (typeof closeMiniQueuePop === 'function') closeMiniQueuePop(); return; }
    if ($('plRowMore') && !$('plRowMore').hidden){ closePlRowMore(); return; }
    if ($('plSelPop') && !$('plSelPop').hidden){ $('plSelPop').hidden = true; return; }
    if (!$('pop').hidden || ($('favCatPop') && !$('favCatPop').hidden) || ($('mixPop') && !$('mixPop').hidden) || !$('menu').hidden || !$('drawer').hidden || !$('editor').hidden || !$('melPanel').hidden || ($('reportBox') && !$('reportBox').hidden)){ closeFloats(); return; }
    if ($('app') && $('app').classList.contains('searchOpen')){ setSearchOpen(false); return; }
    if ($('app').classList.contains('lyOpen')){ setLyDrawer(false); return; }   // 先關浮出視窗，免得想關設定卻把錄音結束掉
    if (ktv.rec){ endTake(); return; }   // a recording can always be ended with Esc (暫停中也可以)
    if (ui.lmQSrcPopOpen || ui.lmQFiltOpen || ui.lmQSearchOpen || ui.lmQSearch){
      ui.lmQSrcPopOpen = false; ui.lmQFiltOpen = false; ui.lmQSearchOpen = false; ui.lmQSearch = '';
      if (typeof renderListenQueue === 'function') renderListenQueue(true);
      return;
    }
    if (ui.other){ closeOther(); return; }
    if (ui.state === 'drill'){ exitDrill(); return; }
    return;
  }
  const typing = tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !['range','checkbox'].includes(e.target.type));
  // 全站快速搜尋快捷鍵：Ctrl+K / Cmd+K 或非輸入中按 '/'
  if (((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) || (!typing && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey)){
    e.preventDefault();
    if ((ui.state !== 'empty' || ui.other) && typeof setSearchOpen === 'function') setSearchOpen(true);
    const inp = $('kSong');
    if (inp){ inp.focus(); try { inp.select(); } catch(_e){} }
    return;
  }
  if (typing || ui.other || e.ctrlKey || e.metaKey || e.altKey) return;
  // 聽歌模式專屬直覺快捷鍵（Space 播放/暫停不誤觸錄音、左右鍵快轉/倒退、Shift+左右切歌、上下鍵調音量、M 靜音）
  const inListen = typeof isListenActive === 'function' && isListenActive() && !ktv.rec && !floatOpen();
  if (inListen){
    if (e.key === ' '){
      e.preventDefault();
      if (tag === 'BUTTON' || tag === 'INPUT') e.target.blur();
      if (typeof lmTogglePlay === 'function') lmTogglePlay();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight'){
      e.preventDefault();
      if (e.shiftKey){
        if (typeof listenStepSong === 'function') listenStepSong(e.key === 'ArrowRight' ? 1 : -1, true);
      } else {
        const cur = ytTime() || 0, dur = ytDur() || 0;
        const nextT = Math.max(0, Math.min(dur > 0 ? dur : cur + 5, cur + (e.key === 'ArrowRight' ? 5 : -5)));
        seekPlay(nextT, typeof pipIsPlaying === 'function' ? pipIsPlaying() : true);
      }
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown'){
      e.preventDefault();
      ktv.vol = Math.max(0, Math.min(100, (Number(ktv.vol) || 0) + (e.key === 'ArrowUp' ? 5 : -5)));
      sset('sing-vol', ktv.vol);
      applyVol();
      toast('音量 ' + ktv.vol + '%', 900, 'now');
      return;
    }
    if (e.key === 'm' || e.key === 'M'){
      e.preventDefault();
      if (ktv.vol > 0){ ui._mutePrevVol = ktv.vol; ktv.vol = 0; }
      else { ktv.vol = ui._mutePrevVol || 80; }
      sset('sing-vol', ktv.vol);
      applyVol();
      toast(ktv.vol === 0 ? '已靜音' : '已恢復音量 ' + ktv.vol + '%', 1000, 'now');
      return;
    }
  }
  // 浮出來的視窗（換版本、⋯、設定、貼歌詞、建議清單）開著，或焦點在裡面：空白鍵照瀏覽器原本的（勾選框照勾），不穿過去按主按鈕
  if (e.key === ' ' && (floatOpen() || (e.target && e.target.closest && e.target.closest('.float, #pop, #menu, #drawer, #editor, #sug')))){ if (!['BUTTON','INPUT','SUMMARY','A'].includes(tag)) e.preventDefault(); return; }   // 焦點在勾選框／按鈕上照常作用，其他不捲頁面
  // 2026-12-09：在練習檢討／聽練習紀錄畫面按空白鍵＝原地播放／暫停錄音，絕不誤觸「練這一句」跳回舊版介面！
  if (e.key === ' ' && ui.state === 'review'){
    e.preventDefault();
    if (tag === 'BUTTON' || tag === 'INPUT') e.target.blur();
    if (typeof toggleReviewPlay === 'function') toggleReviewPlay();
    return;
  }
  if (e.key === ' '){ e.preventDefault(); if (tag === 'BUTTON' || tag === 'INPUT') e.target.blur(); if (window.innerWidth > 700 && (window.scrollX || window.scrollY)) window.scrollTo(0, 0); pressPrimary(); return; }
  if ((e.key === '[' || e.key === ']') && ktv.times && ktv.videoId && !ktv.solo && ['ready','singing','drill'].includes(ui.state)){ e.preventDefault(); nudgeOffset(e.key === '[' ? 0.5 : -0.5); return; }
  if (ui.state === 'ready' || ui.state === 'review' || ui.state === 'drill'){
    const k = Math.max(0, ui.state === 'drill' && ktv.drill ? ktv.drill.k : ktv.i);
    if (e.key === 'ArrowRight' && tag !== 'INPUT'){ e.preventDefault(); onLineClick(Math.min(ktv.lines.length-1, k+1)); }
    else if (e.key === 'ArrowLeft' && tag !== 'INPUT'){ e.preventDefault(); onLineClick(Math.max(0, k-1)); }
    else if ((e.key === 'l' || e.key === 'L') && ui.state !== 'drill') playOriginal(k);
    else if ((e.key === 'm' || e.key === 'M') && ui.state === 'review') playMine(k, false);
  }
});
// a click on the video moves keyboard focus into YouTube's frame; take it back so Space / Esc / L / M keep working
window.addEventListener('blur', () => setTimeout(() => { const a = document.activeElement; if (a && a.tagName === 'IFRAME'){ a.blur(); window.focus(); } }, 0));
// keep the local helper alive while this page is open; tell it when the page closes
// 2026-12-19：小幫手中途停了（開它的 AI 對話被關掉），網頁還以為連著，標準音說成「只有整句歌詞」、唱完的錄音直接不見。
// 現在：連兩次 ping 不到（或上傳時連不到）就標成斷線、頂部明講；斷線時唱的錄音先留在頁面，接回後自動補存。
const HELPER_DOWN_TXT = '練唱小幫手斷線了（電腦那邊的練唱程式停了），標準音和唱完分析暫時用不了；接回後會自動恢復，這段時間錄的音先留在這頁，別重新整理。';
let helperPingFail = 0;
function helperDownSet(down){
  if (!!ktv.helperDown === down) return;
  ktv.helperDown = down;
  if (down) toast(HELPER_DOWN_TXT, 20000, 'err');
  else {
    const n = (ktv.uploadRetry || []).length;
    toast('練唱小幫手接回來了' + (n ? '，正在補存剛剛的 ' + n + ' 次錄音' : '') + '。這首歌沒出現標準音的話，重新點一次歌。', 7000, 'now');
    flushUploadRetry();
  }
  if (typeof renderMelChip === 'function') renderMelChip();
  if (typeof renderNoRefChip === 'function') renderNoRefChip();
}
async function flushUploadRetry(){
  const q = ktv.uploadRetry || []; ktv.uploadRetry = [];
  for (const args of q) await upload(...args);   // 一筆一筆補（還是連不到的話 upload 會自己再排回去）
}
function helperPing(){
  if (!ktv.server || (document.hidden && !ktv.helperDown)) return;
  fetch('/api/ping', {cache: 'no-store'})
    .then(r => { if (helperGone(r.status)) throw 0; helperPingFail = 0; helperDownSet(false); })
    .catch(() => { if (++helperPingFail >= 2) helperDownSet(true); });
}
setInterval(() => { if (!ktv.helperDown) helperPing(); }, 25000);
setInterval(() => { if (ktv.helperDown) helperPing(); }, 5000);   // 斷線時問勤一點，接回後馬上恢復
window.addEventListener('pagehide', ()=>{ try { if (ktv.server && !window.__SING_API_BASE__) navigator.sendBeacon('/api/bye', 'bye'); } catch(e){} });
