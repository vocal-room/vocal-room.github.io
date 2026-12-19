// =====================================================================
// states and the primary button
// =====================================================================
// 音高條上「為什麼沒有標準音」的那一行（setState 和小幫手斷線／接回時都會重畫）
function renderNoRefChip(){
  const nr = $('noRefChip'); if (!nr) return;
  const s = ui.state, strip = s === 'ready' || s === 'singing' || s === 'drill';
  const melBuilding = !!(ktv.melBusy || ktv.syncBusy);
  nr.hidden = !(ktv.song && !ktv.melody && strip && ktv.times && !ktv.solo);
  nr.textContent = ktv.helperDown ? '練唱小幫手斷線了，標準音暫時讀不到（接回後重新點一次歌）'
    : melBuilding ? '正在建立標準音…（約 1～2 分鐘，完成會自動出現）' : (!ktv.words ? '這首只有整句的歌詞時間，沒有標準音' : (ktv.mode === 'kara' ? '伴奏版還沒有標準音，先用原唱版唱一次' : (deferMelodyDownload() ? '這首還沒有標準音，按「開始唱」才會抓' : '這首還沒有標準音，選原唱版會自動抓')));
}
function setState(s){
  if (s === 'ready' && !ktv.rec && !ktv.beginning) applyPendingLyrics();
  if (s === 'ready' || s === 'review') applyPendingMelody();
  if (s !== 'review' && s !== 'drill') demoStopPoll();
  ui.state = s; $('app').dataset.state = s;
  if (s !== 'singing') setTimeout(flushToasts, 300);
  if (s === 'ready' && ktv.todayStale) refreshToday();   // 練完句子回來：今天的功課重新問一次   // 唱歌中存起來的提示，唱完再說
  if (ui.other){ if (typeof syncNavAriaPressed === 'function') syncNavAriaPressed(); return; }   // 對音練習 / 測驗 own the screen; closeOther() draws this state when it closes
  const show = (id, on) => { $(id).hidden = !on; };
  const song = !!ktv.song, strip = s === 'ready' || s === 'singing' || s === 'drill';
  show('emptyView', s === 'empty');
  show('focusBar', strip); show('stripRow', strip); show('lyrics', strip);
  show('review', s === 'review');
  show('transport', s !== 'empty');
  show('progress', song && (s === 'ready' || s === 'review'));
  if (s === 'singing' && ui.legOpen){ ui.legOpen = false; sset('sing-legseen', true); }   // 圖例：準備畫面第一次展開，開始唱就收起來
  placeSearch(s);
  placeLyView();
  updCdDeck();
  $('app').classList.toggle('lanely', !!(ktv.times && !ktv.solo && ktv.lines.length));   // 歌詞畫在音高條底部時，不再另外畫大字歌詞
  if (typeof PerfSched !== 'undefined') PerfSched.wake(true);
  $('kVer').hidden = !song || s === 'singing' || s === 'empty' || !ktv.results.length && !ktv.videoId;
  $('kSettings').hidden = $('kMore').hidden = $('kHist').hidden = $('kPlTop').hidden = $('kMvTop').hidden = false;
  if ($('listenModeBtn')) $('listenModeBtn').hidden = false;
  $('recChip').hidden = s !== 'singing';
  $('drillMsg').hidden = s !== 'drill';
  updTechLegend();
  renderNoRefChip();
  renderMelBuildCard();
  if (s !== 'singing' && s !== 'drill') $('octChip').hidden = true;
  if (s !== 'singing'){ $('kVerdict').hidden = true; ui.pendingVerdict = null; }   // 上一句的判定標籤只在唱歌中
  $('rdEdge').textContent = ''; clearTimeout(ui.edgeT);
  if (s !== 'drill'){ $('rdDots').textContent = ''; $('kFocus').textContent = ktv.focusText; }
  if (s === 'singing' || s === 'drill') ui.cueTxt = focusCue(ktv.focusObj);   // E10：一次練習只講同一件事（開唱時定下來，唱到一半不換）
  if (s !== 'singing' && s !== 'drill') hideBigCue();
  if (s !== 'singing'){ $('app').classList.remove('singLive'); hidePlayMusicBtn(); }
  const br = $('brand');
  if (br){
    if (!br._brandHtml) br._brandHtml = br.innerHTML;
    if (s === 'empty'){
      if (!br.querySelector('.brandNoteOO')) br.innerHTML = br._brandHtml;
      br.title = '回到選歌畫面';
    } else {
      ICO.set(br, 'search', '換歌');
      br.title = '原地展開搜尋框換歌';
    }
  }
  if (strip){
    ui.cue = cueNew(); ui.cueBuf = []; $('rdMain').textContent = s === 'drill' ? '先聽' : ''; $('rdMain').className = ''; setCue(s === 'drill' ? '先聽' : '…'); $('cueEdge').textContent = '';
    $('rdYou').textContent = '';
    const tipEl = $('laneStartTip');
    if (tipEl){ tipEl.textContent = ''; tipEl.hidden = true; }
    $('rdTarget').textContent = '';
  } else {
    const tipEl = $('laneStartTip'); if (tipEl) tipEl.hidden = true;
  }
  $('kSync').hidden = !(ktv.times && ktv.videoId && !ktv.solo); renderOffset();
  const seekRow = $('songSeekRow');
  if (seekRow){
    const showSeek = (s === 'ready' || s === 'singing') && !ktv.solo && !!ktv.videoId;
    seekRow.hidden = !showSeek;
    if (showSeek) updateSongSeek(ytTime() || 0, true);
  }
  if (s === 'empty') renderRecent();
  renderTransport(); renderTitle();
  if (s === 'review' && ktv.ytErrVid && ktv.ytErrVid === ktv.videoId && typeof reviewYtErr === 'function') reviewYtErr(ktv.ytErrVid);   // 手機看這次：這支影片先前已報過不能播，頁面開好就直接縮成一行
  if (typeof syncListenStage === 'function') syncListenStage();
  // 手機（一次只看一個分頁）：練唱面板開著，頂上分頁卻亮「歌詞」＝狀態沒同步，補上（12-18 評審）
  if (ui.listenMode && ui.listenSingTab && typeof narrow === 'function' && narrow() && ui.listenTab !== 'sing' && typeof setListenTab === 'function') setListenTab('sing');
}
// 沒有標準音，或標準音是舊版（version < 10：10＝八度改全頻＋連續性決定、虛線不跟合音跳八度、紫線以音為錨、沒人聲的字不給音；尚未用伴奏聯合判調＋轉調複驗＋深顫音穩音升級）：開啟時背景自動重抓
function needsMelody(){ const sm = ktv.melody && ktv.melody.summary; return !sm || !(sm.version >= 10) || !!sm.extras_error; }   // 9：伴奏精準調音＋伴奏聯合判調＋伴奏轉調複驗＋臨時升降音＋深顫音穩音保留；extras_error＝紫線／技巧沒做成，也重抓
function isExtFriend(u){
  u = u || (typeof window !== 'undefined' && window.__singUser) || null;
  if (!u || !u.external) return false;
  const me = u.me, usr = u.user || (me && me.user);
  return !((me && (me.owner || me.role === 'owner')) || (usr && usr.role === 'owner'));
}
// 使用者 2026-11-28 19:16 決定：點進歌就立刻背景對時與抓標準音（不延後到按開始唱），單人每日上限放寬至 100 首
function deferAutoSync(){ return false; }
function deferMelodyDownload(){ return false; }
function deferMelodyTip(u){
  u = u || (typeof window !== 'undefined' && window.__singUser) || null;
  const q = u && u.me && u.me.dl_quota;
  const limit = q && typeof q.limit === 'number' && q.limit > 0 ? q.limit : 100;
  const used = q && typeof q.used === 'number' && q.used >= 0 ? q.used : null;
  return '每天最多可準備 ' + limit + ' 首新歌' + (used != null ? '（今天已用 ' + used + '／' + limit + ' 首）' : '') + '。';
}
function canLearn(){ return false; }   // 2026-12-09：按下錄音只錄麥克風人聲，絕不自動彈出 getDisplayMedia 螢幕錄影視窗（標準音一律交由背景 autoMelody 抓）
function renderTopActSlot(){
  const slot = $('topActSlot');
  if (!slot) return;
  slot.textContent = '';
  const s = ui.state;
  if (s === 'ready'){
    const hasVideo = !!ktv.videoId, timed = !!ktv.times;
    if (ktv.quick){
      slot.append(primary(ibtn('stop', '停快速聽', () => { stopTracks(cancelQuick()); pauseSong(); renderTransport(); }, 'primary')));
      return;
    }
    const rt = ktv.retestReady;
    if (rt && hasVideo && timed && norm(rt.song) === norm(ktv.song)){
      slot.append(primary(btn('● 開始重測', () => beginTake(false, {retest: rt}), 'primary')));
      return;
    }
    if (hasVideo){
      slot.append(ibtn(ktv.playing ? 'pause' : 'play', ktv.playing ? '停' : '繼續', () => {
        if (ktv.playing){ stopPlayback(); pauseSong(); }
        else {
          const cur = typeof ytTime === 'function' ? (ytTime() || 0) : 0;
          const dur = (ktv.player && ktv.ready && typeof ktv.player.getDuration === 'function' ? ktv.player.getDuration() : 0) || ktv.videoDur || 0;
          if (dur > 2 && cur >= dur - 0.5 && typeof seekPlay === 'function') seekPlay(0, true);
          else if (typeof pipTogglePlay === 'function') pipTogglePlay();
          else { try { ktv.player.playVideo(); } catch(e){} }
        }
      }, 'topListenBtn'));
    }
    // 新手 12-04：只有這一顆是主動作；從中間開始時直接寫「從 0:31 開始唱」（會從現在的位置接著錄，不是從頭）
    const sb = primary(ibtn('play', startLblFor(hasVideo ? (ytTime() || 0) : 0), () => beginTake(!hasVideo), 'primary startMainBtn'));
    sb.dataset.lbl = sb.textContent;
    slot.append(sb);
  } else if (s === 'singing'){
    slot.append(
      ibtn('stop', '結束', endTake, 'primary mobOnlyTopAct'),
      btn('✕ 放棄', cancelTake, 'topCancelBtn mobOnlyTopAct')
    );
  } else if (s === 'drill'){
    const d = ktv.drill, fin = !!(d && (d.done || d.capped || d.unmeasured));
    if (d && d.onset){
      const O = d.onset, over = O.phase === 'show' && O.done;
      if (O.phase === 'show' && !over) slot.append(ibtn('play', '再一次', () => onsetNext(), 'primary'));
      slot.append(btn('← 回整句', () => onsetExit()));
    } else {
      slot.append(
        ibtn('repeat', '再唱', () => { if (!d) return; if (fin) enterDrill(d.k); else if (d.paused) resumeDrill(); else enterDrill(d.k); }, 'primary'),
        btn('← 回總覽', exitDrill)
      );
    }
  }
}
// 主按鈕的字：跟 beginTake 的「無縫接錄」條件一致（>1.5 秒、不在結尾）→「從 m:ss 開始唱」，否則「開始練唱」
function startLblFor(t){
  const dur = (ktv.player && ktv.ready && typeof ktv.player.getDuration === 'function' ? ktv.player.getDuration() : 0) || ktv.videoDur || 0;
  return (ktv.videoId && t > 1.5 && !(dur > 10 && t >= dur - 2)) ? '從 ' + mmss(t) + ' 開始唱' : '開始練唱';
}
function updStartLbl(t){
  if (ui.state !== 'ready') return;
  const sec = isFinite(t) ? t : (ytTime() || 0);
  const lbl = startLblFor(sec);
  const b = document.querySelector('#topActSlot .startMainBtn');
  if (b && b.dataset.lbl !== lbl){ b.dataset.lbl = lbl; ICO.set(b, 'play', lbl); }
  const lb = $('lmSingStart');
  if (lb && lb.dataset.lbl !== lbl){
    lb.dataset.lbl = lbl;
    const sp = lb.querySelector('span');
    if (sp) sp.textContent = lbl;
  }
  const fs = $('lmSingFromStart');
  if (fs) fs.hidden = !(ktv.videoId && !ktv.rec && sec > 1.5);
}
function renderTransport(){
  renderTopActSlot();
  if (typeof renderEarTip === 'function') renderEarTip();
  const t = $('transport'); t.textContent = ''; const s = ui.state;
  if (s === 'ready'){
    const hasVideo = !!ktv.videoId, timed = !!ktv.times;
    if (ktv.quick){
      t.append(el('div', 'small tnote', (ktv.rate > 1 ? '正在用 2 倍速聽一遍抓標準音，前奏和間奏會跳過，大約 2 分鐘…' : '正在用正常速度聽一遍重新抓標準音，前奏和間奏會跳過，大約 4 分鐘…')),
               primary(btn('■ 停止快速聽（空白鍵）', () => { stopTracks(cancelQuick()); pauseSong(); renderTransport(); }, 'primary big')));
      keyHints(t); return;
    }
    // 每週重測：只唱固定那 8 句、只錄一次
    const rt = ktv.retestReady;
    if (rt && hasVideo && timed && norm(rt.song) === norm(ktv.song)){
      const sg = rt.segment || {}, ls = sg.lines || [];
      t.append(el('div', 'small tnote', '每週重測：只唱第 ' + (ls.length ? (ls[0] + 1) + '–' + (ls[ls.length-1] + 1) : '?') + ' 句（約 ' + Math.round((sg.t1 || 0) - (sg.t0 || 0)) + ' 秒），戴耳機、只錄一次就好，唱完會自動停。'),
               primary(btn('● 開始重測（空白鍵）', () => beginTake(false, {retest: rt}), 'rec big')),
               btn('不重測了', () => { ktv.retestReady = null; renderTransport(); }));
      keyHints(t); return;
    }
    if (hasVideo && timed && needsMelody() && !ktv.melBusy && !ktv.syncBusy && !ktv.noCap){
      const n = el('div', 'small tnote');
      if (ktv.mode === 'kara') n.appendChild(document.createTextNode('伴奏版無法抓標準音，切原唱版即可。'));
      else if (!ktv.words) n.appendChild(document.createTextNode('這首無逐字時間，僅偵測音準穩定度。'));
      else if (isExtFriend()){
        if (ktv.melFail) n.appendChild(document.createTextNode(ktv.melFail));
        else if (deferMelodyDownload()) n.appendChild(document.createTextNode('尚無標準音，按「開始練唱」才自動抓。'));
      }
      else if (ktv.melFail){
        n.appendChild(document.createTextNode(ktv.melFail));
        n.appendChild(btn('快速聽一遍抓音', quickListen, 'link'));
      }
      if (n.childNodes.length) t.appendChild(n);
    }
    // 今天的功課提示與練句快捷
    const td = todayFor(ktv.song), tk = hasVideo && timed && td && !td.need_full && ktv.preferFull !== norm(ktv.song) ? todayLine(td) : null;
    if (td && td.need_full && hasVideo) t.append(el('div', 'small tnote tnote-today', '今天的功課：先唱一次整首（老師要先聽過整首，才挑得出該練哪幾句）。'));
    else if (tk != null && td.text) t.append(el('div', 'small tnote tnote-today', '今天的功課：' + td.text));
    if (hasVideo && !ktv.rec && !ktv.beginning) appendQuickNav(t);
    // 次要開始方式：外觀降一級（主動作只有上面那顆「開始練唱／從 m:ss 開始唱」）
    if (tk != null) t.append(ibtn('repeat', '接著練第 ' + (tk + 1) + ' 句', () => enterDrill(tk), 'secAct'));
    if (hasVideo && timed) t.append(ibtn('repeat', '只練這一句', () => enterDrill(Math.max(0, ktv.i)), 'secAct'));
    if (hasVideo && (ytTime() || 0) > 1.5) t.append(ibtn('repeat', '改從頭錄整首', () => beginTake(false, {fromStart: true}), 'secAct'));
    if (!ktv.rec && !ktv.beginning) appendInlinePlaylist(t);
    if (hasVideo) appendSpeakerToggle(t);
    if (ktv.server && !ui.favLoaded && !ui._favLoading) ensureFavLoaded();
  } else if (s === 'singing'){
    // 空白鍵＝暫停／繼續（音樂和錄音一起停）；電腦版結束與放棄放底部操作列不擠頂列，手機版在頂列
    if (ktv.paused) t.append(ICO.set(el('span', 'small tnote'), 'pause', '暫停中：音樂和錄音都停了，暫停的時間不算進這次。'), primary(ibtn('play', '繼續（空白鍵）', () => takeResume(false), 'primary big')));
    else t.append(primary(ibtn('pause', '暫停（空白鍵）', takePause, 'primary big')));
    t.append(
      ibtn('stop', window.innerWidth <= 700 ? '結束並分析' : '結束並分析（Esc）', endTake, 'big'),
      ibtn('repeat', '從頭重錄', restartTakeFromStart, 'big'),
      btn('✕ 放棄', cancelTake, 'big topCancelBtn deskOnlyTransAct')
    );
    appendSpeakerToggle(t);
  } else if (s === 'review'){
    // RE2 M3：看的是別首歌的舊紀錄（沒換歌）→ 不叫「再唱一次」，改成「回到〈現在這首〉」「改練〈那首〉」
    const vw = ktv.viewing;
    if (vw && vw.song && norm(vw.song) !== norm(ktv.song)){
      t.append(primary(ibtn('play', '改練〈' + vw.song + '〉', () => practiceSong(vw.song, vw.artist), 'primary big')));
      if (ktv.song) t.append(btn('← 回到這首歌', backToThisSong, 'big reviewBackBtn'));
      keyHints(t); return;
    }
    // 第四批：逐句結果是空的（沒有收到足夠的聲音／前奏就結束）→ 主按鈕只給「● 再唱一次」，不要叫你練第 N 句（跟上面的說明打架）
    const lv = ktv.live, noRows = !!(lv && !lv.past && (lv.notStarted || !(lv.rows && lv.rows.length)));
    const wl = lv && ktv.times && !noRows ? workList().lines : [];
    // RE2 N5：學會了的句子跳過，主按鈕指向清單裡下一個還沒學會的
    const f0 = wl.find(k => !lineLearned(k)), first = f0 === undefined ? null : f0;
    if (first != null) t.append(primary(ibtn('repeat', '練第 ' + (first + 1) + ' 句', () => enterDrill(first), 'primary big')));
    const again = btn('● 再唱一次', () => beginTake(!ktv.videoId), first == null ? 'rec big' : 'big');
    if (first == null) primary(again);
    t.append(again);
    if (first != null && ktv.videoId) t.append(ibtn('play', '先聽第 ' + (first + 1) + ' 句原唱', e => toggle(e.currentTarget, () => playOriginal(first))));
    t.append(btn('← 回到這首歌', backToThisSong, 'reviewBackBtn'));
  } else if (s === 'drill'){
    const d = ktv.drill, fin = !!(d && (d.done || d.capped || d.unmeasured));
    const only = el('label', 'row small'); const c = el('input'); c.type = 'checkbox'; c.checked = !!(d && d.onlySing);
    c.onchange = () => { if (ktv.drill) ktv.drill.onlySing = c.checked; sset('sing-onlysing', c.checked); }; only.append(c, document.createTextNode('只唱不聽'));
    if (d && d.onset){   // 起音模式
      const O = d.onset, over = O.phase === 'show' && O.done;
      if (O.phase === 'show' && !over) t.append(primary(ibtn('play', '再一次（空白鍵）', () => onsetNext(), 'primary big')));
      t.append(btn('← 回到整句練習', () => onsetExit(), over ? 'primary big' : null)); if (over) primary(t.lastChild);
      t.append(ibtn('stop', '練完，回結果（Esc）', exitDrill));
      keyHints(t); return;
    }
    const mineBtn = ibtn('play', '聽我剛剛唱的', drillPlayMine, d && d.lastUrl ? 'big' : '');
    if (!d || !d.lastUrl){ mineBtn.disabled = true; mineBtn.title = '唱完一遍就會自動錄好，點這裡聽自己剛剛唱得怎樣'; }
    const origBtn = ibtn('play', '聽原唱這一句', drillPlayOriginal, 'big');
    t.append(mineBtn, origBtn);
    if (d && d.paused){
      const lbl = fin ? '這句再練' : (d.afterSing ? '再唱一次（空白鍵）' : (d.userPaused ? '繼續練這句（空白鍵）' : '這句再練'));
      const again = ibtn(d.userPaused && !fin && !d.afterSing ? 'play' : 'repeat', lbl, () => fin ? enterDrill(d.k) : resumeDrill(), fin ? 'big' : 'primary big');
      if (!fin) primary(again);
      t.append(again);
    } else if (d && !fin){
      t.append(primary(ibtn('pause', '暫停（空白鍵）', drillPause, 'big')));
    }
    const next = btn('下一句 →', () => nextDrillLine(d ? d.k : 0), fin ? 'primary big' : null); if (fin) primary(next); t.append(next);
    t.append(only);
    if (d && demoReadyItem(d.k)){
      const dd = el('span', 'drillDemo');
      const playing = !!(demoSt.audio && demoSt.playingLine === d.k);
      dd.append(ibtn(playing ? 'stop' : 'play', playing ? '停' : '聽我的聲音唱對', () => {
        if (demoSt.audio && demoSt.playingLine === d.k){ demoStopAudio(); return; }
        drillRecStop(true); d.paused = false; d.userPaused = false; d.afterSing = false; d.previewOrig = false; d.useDemo = true; d.phase = 'listen'; pauseSong();
        playDemoLine(d.k, {
          force: true,
          onEnded: () => { if (ktv.drill === d && d.phase === 'listen' && !d.paused) drillPassEnd(); }
        });
        drillMsg('先聽我的聲音唱對，播完直接換你唱。');
        renderTransport();
      }), makeDemoRateEl(), el('span', 'demoNote', '原唱唱法配您的音色'));
      t.append(dd);
    }
    if (onsetTarget0(d ? d.k : -1)) t.append(ibtn('target', '只練第一個音', () => onsetStart()));
    t.append(ibtn('stop', '練完，回結果（Esc）', exitDrill));
  }
  keyHints(t);
}
// RE2 N8／M9：手機、觸控螢幕沒有鍵盤：按鈕上不寫「（空白鍵）」「（Esc）」
const noKeys = () => narrow() || !!(window.matchMedia && window.matchMedia('(hover:none) and (pointer:coarse)').matches);
function keyHints(box){
  if (!noKeys() || !box) return;
  box.querySelectorAll('button').forEach(b => {
    for (const n of b.childNodes){ if (n.nodeType === 3 && /（(空白鍵|Esc)）/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/（(空白鍵|Esc)）/g, ''); }
  });
}
function primary(b){ b.dataset.primary = '1'; return b; }
// 整首錄音的「錄音秒」：扣掉暫停的時間（MediaRecorder 暫停時不收音，錄音檔裡沒有那一段）
function recSecs(nowMs){ return Math.max(0, (nowMs - ktv.recT0 - (ktv.pausedMs || 0)) / 1000); }
function takePause(){
  if (!ktv.rec || ktv.paused || ktv.ending || ui.state !== 'singing') return;
  try { if (ktv.rec.state === 'recording') ktv.rec.pause(); } catch(e){}
  ktv.paused = performance.now(); pauseSong(); stopPlayback();
  if (ktv.retestTake) ktv.retestTake.paused = true;   // E5：重測規則是只錄一次，中途暫停過就不算重測
  clearLiveCues(); ui.pendingVerdict = null; $('kVerdict').hidden = true;
  $('recChip').textContent = '⏸ 暫停中 ' + mmss(recSecs(ktv.paused));
  renderTransport();
  if (typeof syncRailCtrl === 'function') syncRailCtrl();
  if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
}
function takeResume(fromPlayer){
  if (!ktv.rec || !ktv.paused) return;
  if (fromPlayer && performance.now() - ktv.paused < 500) return;   // 剛暫停 0.5 秒內 YouTube 補發的「播放中」不算（ktv.paused＝暫停的時間點）
  ktv.pausedMs = (ktv.pausedMs || 0) + performance.now() - ktv.paused; ktv.paused = null;
  try { if (ktv.rec.state === 'paused') ktv.rec.resume(); } catch(e){}
  st.run = null; st.silentEdge = performance.now();   // 暫停前那個音不接到繼續後
  if (!fromPlayer && !ktv.solo){ try { ktv.player.playVideo(); } catch(e){} }
  renderTransport();
  if (typeof syncRailCtrl === 'function') syncRailCtrl();
  if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
}
// 跳句、間奏、暫停、換畫面：把即時提示和上一句的判定標籤清掉（不要留著跟現在無關的字）
function clearLiveCues(){
  ui.cue = cueNew(); ui.cueBuf = []; ui.offSince = 0;
  const rd = $('rdMain'); if (rd){ rd.textContent = ''; rd.className = ''; }
  setCue('…'); $('cueEdge').textContent = ''; $('rdEdge').textContent = ''; clearTimeout(ui.edgeT);
  $('octChip').hidden = true; ui.octSign = 0;
}
function pressPrimary(){
  if (ui.state === 'empty' && !ui.other){ const c = $('contBtn'); if (c && !c.hidden) c.click(); return; }   // 選歌畫面：空白鍵＝繼續練上一首
  const b = ($('topActSlot') && $('topActSlot').querySelector('[data-primary="1"]'))
    || $('transport').querySelector('[data-primary="1"]');
  if (b && !b.disabled) b.click();
}

// =====================================================================
// a take: sing along (and learn the melody the first time)
// =====================================================================
function pickMime(){ for (const m of ['audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus','audio/mp4']) if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m; return ''; }
async function beginTake(solo, opts){
  opts = opts || {};
  if (ktv.rec || ktv.beginning) return;
  if (ktv.loading){ toast('歌還在載入，等一下再按。'); if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.isOpen()) DesktopMiniMod.syncState(true); return; }
  if (!solo && !(ktv.player && ktv.ready)){ toast('歌還沒載入好，等一下再按。'); if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.isOpen()) DesktopMiniMod.syncState(true); return; }
  if (ui.other && !opts.stayHere) closeOther();
  hidePlayMusicBtn();
  const rt = opts.retest && opts.retest.segment && ktv.times && !solo ? opts.retest : null;
  const fromReview = ui.state === 'review';
  const wasPlaying = !!(ktv.playing || ktv.ytStateCode === 1 || ktv.ytStateCode === 3);
  const curT = !solo ? (ytTime() || 0) : 0;
  const vidDur = (!solo && ktv.player && typeof ktv.player.getDuration === 'function' ? ktv.player.getDuration() : 0) || ktv.videoDur || 0;
  // 聽歌聽到一半、或跳到某一句停著按錄製：直接從現在的位置無縫接著錄，不倒回 0 秒重來（除非明確選 fromStart）
  const seamless = !solo && !rt && !fromReview && !opts.fromStart && curT > 1.5 && !(vidDur > 10 && curT >= vidDur - 2);
  // iOS Safari 規定 playVideo() 必須在點擊事件的同步堆疊裡呼叫，才能解鎖自動播放
  let unlockedPlay = false;
  if (!solo && ktv.player && ktv.ready && !wasPlaying){
    try { ktv.player.playVideo(); unlockedPlay = true; } catch(e){}
  }
  ktv.beginning = true; ktv.takePts = []; ktv.viewing = null;
  let cap = null;
  try {
    const keep = cancelQuick();          // a running 2x listen ends here; its tab sharing is reused so nobody is asked twice
    applyPendingMelody();
    // 2026-12-09：按下任何錄音鍵只錄麥克風人聲，絕不自動呼叫 getDisplayMedia 彈出瀏覽器錄影／分享畫面視窗
    if (!solo && keep) cap = captureFrom(keep);
    else stopTracks(keep);
    if (!st.started && !(await start())){ if (!solo) pauseSong(); renderTransport(); dropCapture(cap); return; }   // 新手 12-04：麥克風開不了就把音樂停下（不然看起來像在錄）
    await syncMicEco(true);
    if (!ktv.server){ if (unlockedPlay) pauseSong(); toast('要用「開啟練唱調音器」打開，錄音才能自動分析。'); dropCapture(cap); return; }
    closeFloats(); stopPlayback(); drillRecStop(true); demoReset();
    const mime = pickMime(), chunks = [];
    // E5（RE3 N1）：麥克風斷線（拔掉、藍牙斷了）時 MediaRecorder 會丟錯 → 重開一次麥克風再試，還是不行就留說明＋「再試一次」
    let rec = null, openFail = false;
    for (let tryN = 0; tryN < 2 && !rec; tryN++){
      if (tryN || !micTrackLive(st.stream)){ if (!(await reopenMic())){ openFail = true; break; } }
      try { const r = new MediaRecorder(micRecStream(), mime ? {mimeType:mime} : undefined); r.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); }; r.start(1000); rec = r; } catch(e){ rec = null; }
    }
    if (!rec){
      if (unlockedPlay) pauseSong();
      if (!openFail) showMicErr('麥克風斷線了，開始不了：檢查麥克風或耳機有沒有插好（藍牙耳機有沒有連上），再按「再試一次」。', () => { showMicErr(null); beginTake(solo, opts); });
      return;
    }
    showMicErr(null);
    ktv.rec = rec; ktv.chunks = chunks; ktv.recT0 = performance.now(); ktv.pausedMs = 0; ktv.paused = null; ktv.ending = false; ktv.solo = !!solo;
    ktv.sync = []; ktv.lastSync = 0; ktv.capture = cap; cap = null; ktv.pin = null; ktv.hold = null; ktv.lastOut = null; ktv.live = null;
    ktv.takeSeq++; ktv.drillLog = {}; ktv.sing = -1; ui.pendingVerdict = null; st.run = null;
    resetStats(); markList(); $('kVerdict').hidden = true;
    if (ktv.capture) melodyInfo();
    setState('singing');
    if (solo || !ktv.times){ ktv.i = ktv.lines.length ? 0 : -1; renderKtv(); }
    else if (!seamless) ktv.i = -2;
    rememberRecent();   // RE2 M2：真的開始唱才排到「繼續練」
    // 每週重測：只唱那 8 句（前面留 2 秒預備），唱完自動停
    ktv.retestTake = rt ? {song: rt.song || ktv.song, end: (+rt.segment.t1 || 0) + ktv.offset + 1.2} : null;
    if (rt) ktv.retestReady = null;
    ktv.leakGuess = null; $('leakChip').hidden = true;
    ktv.leakProbe = solo ? null : {base: [], play: [], t0: performance.now(), playT0: 0};
    if (!solo){
      const takeId = ktv.takeSeq;
      if (seamless){
        // 無縫接錄：統一用 activePlayTime()（跟 ktvTick 同一個時鐘，避免 3 軌分軌與 YT 差 2 秒），且等真正播放中才記錨點
        const nowT = (typeof activePlayTime === 'function' ? activePlayTime() : null) ?? ytTime() ?? curT;
        if (ktv.playing && isFinite(nowT) && nowT > 0) ktv.sync.push([0, nowT]);
        try { if (ktv.player && ktv.ready && !ktv.playing && ktv.ytStateCode !== 1 && ktv.ytStateCode !== 3) ktv.player.playVideo(); } catch(e){}
      } else {
        seekPlay(rt ? Math.max(0, +rt.segment.t0 + ktv.offset - 2.5) : 0, true);
      }
      setTimeout(() => {
        if (ktv.rec && ktv.takeSeq === takeId && !ktv.paused && !ktv.solo && ui.state === 'singing' && !ktv.playing && ktv.ytStateCode !== 1 && ktv.ytStateCode !== 3){
          showPlayMusicBtn();
        }
      }, 1800);
    }
    if (!solo && ktv.videoId) startDeferredMelody();
  } finally {
    ktv.beginning = false; dropCapture(cap);
    if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.isOpen()) DesktopMiniMod.syncState(true);
  }
}
function startDeferredMelody(){
  if (!ktv.videoId || ktv.solo) return;
  if (ktv.pendingAutoSync && ktv.pendingAutoSync.my === ktv.loadSeq){
    const pas = ktv.pendingAutoSync; ktv.pendingAutoSync = null;
    autoSync(pas.v, pas.my, pas.song0, pas.artist);
  }
  autoMelody();
}
function restartTakeFromStart(){
  if (!ktv.rec && ui.state !== 'singing') return;
  const wasSolo = !!ktv.solo;
  cancelTake();
  setTimeout(() => beginTake(wasSolo, {fromStart: true}), 80);
}
function cancelTake(opts){
  if (!ktv.rec && ui.state !== 'singing') return;
  const keepPlaying = !!((opts && opts.keepPlaying) || ui.listenMode);
  const rec = ktv.rec;
  ktv.rec = null;
  ktv.chunks = [];
  ktv.paused = null;
  ktv.ending = false;
  syncMicEco(false);
  ktv.retestTake = null;
  ktv.leakProbe = null;
  ktv.leakGuess = null;
  ktv.solo = false;
  if (rec){
    rec.ondataavailable = null;
    rec.onstop = null;
    try { if (rec.state !== 'inactive') rec.stop(); } catch(e){}
  }
  const cap = ktv.capture;
  ktv.capture = null;
  dropCapture(cap);
  if (!keepPlaying) pauseSong();
  hidePlayMusicBtn();
  clearLiveCues();
  if ($('leakChip')) $('leakChip').hidden = true;
  setState('ready');
  if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.isOpen()) DesktopMiniMod.syncState(true);
  toast(keepPlaying ? '已取消這次錄音，音樂繼續播放' : '已放棄這次錄音，回到這首歌', 1500, 'now');
}
function endTake(opts){
  if (!ktv.rec || ktv.ending) return;
  const silentSwitch = !!(opts && opts.silentSwitch);
  const bgOnly = !!(opts && opts.keepPlaying);
  const showReview = !!(opts && opts.showReview);
  // 2026-12-09：在「練唱」分頁主動按「■ 結束並分析」直接進分析畫面；只在換歌背景自動儲存、或從歌單／歌詞／吉他譜按底部錄音鍵時才背景靜默保存
  const inSingNow = !!(ui.listenSingTab && !ui.other && ui.listenMode);
  const keepPlaying = silentSwitch || bgOnly || (!showReview && ui.listenMode && !inSingNow);
  ktv.ending = true;
  syncMicEco(false);
  if (ktv.paused){ ktv.pausedMs += performance.now() - ktv.paused; ktv.paused = null; }
  const rec = ktv.rec, chunks = ktv.chunks, id = ktv.takeSeq, song = ktv.song, key = (st.keyAuto && ktv.melody && Number.isInteger(ktv.melody.key)) ? ktv.melody.key : (st.keyKnown ? st.key : ''), kauto = st.keyAuto ? 1 : 0, sync = ktv.sync.slice();
  const keyShift = (typeof mix !== 'undefined' && mix) ? (Math.round(mix.keyShift || 0) || 0) : 0;
  const qx = (ktv.solo ? '&solo=1' : '') + (ktv.videoId && !ktv.solo ? '&vid=' + encodeURIComponent(ktv.videoId) : '') + (ktv.lyricsId != null ? '&lid=' + encodeURIComponent(ktv.lyricsId) : '') + '&key_shift=' + encodeURIComponent(keyShift);   // 小幫手挑對應的標準音
  let snap = null;   // 這次的完整紀錄，錄音上傳拿到檔名後存到伺服器
  let hdrs = {};     // 錄音秒→歌詞秒、每句開始時間：小幫手拿來把你唱的音對到標準音（現在就算好，之後 ktv 會變）
  try { hdrs = uploadHeaders(sync, ui.lat, ktv.offset, ktv.solo, ktv.times); } catch(e){ hdrs = {}; }
  hdrs['X-Key-Shift'] = String(keyShift);
  // 每週重測：小幫手那筆直接標 retest。E5（RE3 M3）：沒唱到自動停（差 3 秒以上）或中途暫停過 → 不算重測，錄音照樣存
  let retestMiss = false, retestPaused = false;
  if (ktv.retestTake){
    if (retestFinished(ktv.retestTake, sync)){ hdrs['X-Retest'] = '1'; hdrs._retestSong = ktv.retestTake.song; }
    else { retestMiss = true; retestPaused = !!ktv.retestTake.paused; }
  }
  if (ktv.leakGuess != null) hdrs['X-Speaker-Guess'] = ktv.leakGuess ? '1' : '0';   // 開唱前 3 秒的外放判斷（1＝聽起來音樂從喇叭出來）
  ktv.retestTake = null; ktv.leakProbe = null;
  let uploaded = false, stopFallbackT = 0;
  const finishBlob = () => {
    if (uploaded) return;
    uploaded = true;
    clearTimeout(stopFallbackT);
    const mt = (rec && rec.mimeType) || (chunks[0] && chunks[0].type) || 'audio/webm';
    const blob = new Blob(chunks, {type: mt});
    keepTake(blob, id, sync);
    upload(blob, id, song, key, snap, kauto, hdrs, qx);
  };
  ktv.rec = null;
  if (rec){
    rec.onstop = finishBlob;
    try {
      if (rec.state === 'paused'){ try { rec.resume(); } catch(e){} }
      if (rec.state !== 'inactive'){
        try { if (typeof rec.requestData === 'function') rec.requestData(); } catch(e){}
        rec.stop();
        stopFallbackT = setTimeout(finishBlob, 1800);   // iOS Safari 偶發不觸發 onstop 時保底送出已收到的 chunks
      } else {
        setTimeout(finishBlob, 0);                      // 系統中斷已先變 inactive：直接把已收到的 chunks 接手分析，絕不拋 InvalidStateError 卡死
      }
    } catch(e){
      setTimeout(finishBlob, 0);
    }
  } else {
    setTimeout(finishBlob, 0);
  }
  if (!keepPlaying) pauseSong();
  if (ktv.capture) finishCapture();
  const live = liveSummary(); ktv.live = live; ui.pendingVerdict = null; ktv.viewing = null;
  // E5（RE3 N2）：前奏就結束（還沒唱到第一句）→ 前奏收到的聲音不算進任何一句
  if (!ktv.solo && !takeReachedLyrics(sync, ktv.offset, ktv.times)){ live.rows = []; live.cards = []; live.inZone = null; live.slide = null; live.tot = 0; live.notStarted = true; }
  if (retestMiss) toast(retestMissMsg(retestPaused), 8000);
  try { snap = takeSnapshot(live, sync); } catch(e){ snap = null; }
  if (live.rows.length){   // a take stopped in the intro does not count as today's first take
    setMapStates(live.rows.map(r => r.k), 'sung');
    const s = ktv.session;
    if (s){
      if (s.step === 2 && s.drilled > 0) s.step = 3; else if (s.step === 1){ s.step = 2; s.drilled = 0; }   // warm-up drills before take ① do not count as step ②
      s.takes++;
      if (!s.firstLive || s.firstLive.inZone == null) s.firstLive = {inZone: live.inZone, slide: live.slide, ref: live.refUsed, tol: live.refUsed ? st.tol : NOREF_TOL};
      saveSession();
    }
    const days = sget('sing-days', []); if (!days.includes(today)){ days.push(today); sset('sing-days', days.slice(-60)); }
    if (ktv.lines.length && live.rows.filter(r => r.diag.type === 'good').length / ktv.lines.length >= 0.7){
      const gk = 'sing-green:'+norm(ktv.song)+':'+ladderStep(), g = sget(gk, []); if (!g.includes(today)){ g.push(today); sset(gk, g.slice(-10)); } renderLadder();
    }
  }
  if (keepPlaying){
    setState('ready');
    const bgMsg = (opts && opts.silentSwitch)
      ? ('正在於背景儲存〈' + (song || '上一首') + '〉錄音…')
      : '錄音正在背景上傳與分析…';
    toast(bgMsg, 2400, 'now');
  } else {
    setState('review'); renderReview(live);
  }
  if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
  ktv.solo = false; ktv.ending = false;
  if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.isOpen()) DesktopMiniMod.syncState(true);
}
function saveTakeInBackgroundIfRec(){
  if (!ktv.rec || ktv.ending) return false;
  const pausedNow = ktv.paused ? (performance.now() - ktv.paused) : 0;
  const elapsed = performance.now() - (ktv.recT0 || 0) - (ktv.pausedMs || 0) - pausedNow;
  if (elapsed >= 2500){
    endTake({ keepPlaying: true, silentSwitch: true });
  } else {
    cancelTake({ keepPlaying: true });
  }
  return true;
}
// the analysis reply is used only if it belongs to the take on screen
// 一次練習的完整紀錄（之後在「📒 紀錄」點回來，就能還原成當時的結果畫面）
function takeSnapshot(live, sync){
  const P = {good:'g', warn:'w', bad:'b', neutral:'n', tail:'t', slide:'s'};
  return {v: 1, song: ktv.song, artist: ktv.artist, vid: ktv.videoId, vtitle: ktv.vtitle, vdur: ktv.videoDur, mode: ktv.mode,
    lyricsId: ktv.lyricsId, offset: ktv.offset, lat: ui.lat, solo: !!ktv.solo, key: st.key, keyKnown: st.keyKnown, tol: st.tol,
    melVer: ktv.melody && ktv.melody.summary ? ktv.melody.summary.version || null : null,
    sync, live, stats: ktv.stats, wstats: ktv.wstats,
    pts: (ktv.takePts || []).map(p => [Math.round(p.lt*100)/100, Math.round(p.m*100)/100, P[p.cls] || 'n']),
    saved: new Date().toISOString()};
}
async function saveTakeInfo(file, snap, out){
  if (!file || !snap) return;
  try { await fetch('/api/takeinfo?file='+encodeURIComponent(file), {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(Object.assign({}, snap, {lastOut: out}))}); } catch(e){}
}
// 上傳時一起送的對時資料（給小幫手把錄音對到標準音的時間軸）：
// ktv.sync 是 [錄音秒, 影片秒]；人聲比聽到的音樂晚 lat 秒、歌詞秒＝影片秒 − offset → 送 [錄音秒 + lat, 影片秒 − offset]。
// 跳句、暫停會讓對應「斷開」，斷開前後的點一定留著；太長（超過 60 KB）就每 0.5／1／2／4 秒取一點。
const XSYNC_MAX = 60000;
function buildXSync(sync, lat, offset){
  const s = cleanSync(sync); if (s.length < 2) return null;
  const r2 = v => Math.round(v * 100) / 100, L = +lat || 0, O = +offset || 0;
  const pts = s.filter(p => p && isFinite(p[0]) && isFinite(p[1])).map(([r, t]) => [r2(r + L), r2(t - O)]);
  if (pts.length < 2) return null;
  const brk = (a, b) => Math.abs((b[1] - a[1]) - (b[0] - a[0])) > 0.15;   // 歌詞時間跟錄音時間走的速度不一樣＝跳句或暫停
  for (const step of [0, 0.5, 1, 2, 4]){
    const keep = [];
    for (let i = 0; i < pts.length; i++){
      const p = pts[i];
      if (!step || !keep.length || i === pts.length - 1 || (i > 0 && brk(pts[i-1], p)) || (i + 1 < pts.length && brk(p, pts[i+1])) || p[0] - keep[keep.length-1][0] >= step - 1e-6) keep.push(p);
    }
    const j = JSON.stringify(keep);
    if (j.length <= XSYNC_MAX) return j;
  }
  return null;
}
function uploadHeaders(sync, lat, offset, solo, times){
  const h = {};
  if (!solo){ const xs = buildXSync(sync, lat, offset); if (xs) h['X-Sync'] = xs; }   // 清唱沒有影片時間，不送
  if (Array.isArray(times) && times.length && times.every(t => typeof t === 'number' && isFinite(t))){
    const xl = JSON.stringify(times.map(t => Math.round(t * 100) / 100)); if (xl.length <= XSYNC_MAX) h['X-Lines'] = xl;
  }
  return h;
}
async function upload(blob, id, song, key, snap, kauto, hdrs, qx){
  const bt = (blob && blob.type || '').toLowerCase();
  const ext = bt.includes('mp4') ? 'm4a' : (bt.includes('ogg') ? 'ogg' : 'webm');
  const retryArgs = [blob, id, song, key, snap, kauto, hdrs, qx];   // 小幫手斷線時原封不動留著，接回後重送
  hdrs = Object.assign({}, hdrs || {}); const rtSong = hdrs._retestSong; delete hdrs._retestSong;
  const keyShift = (hdrs['X-Key-Shift'] != null) ? (Math.round(Number(hdrs['X-Key-Shift']) || 0) || 0) : ((typeof mix !== 'undefined' && mix) ? (Math.round(mix.keyShift || 0) || 0) : 0);
  hdrs['X-Key-Shift'] = String(keyShift);
  const qxStr = String(qx || '');
  const ksQ = /[?&]key_shift=/.test(qxStr) ? '' : ('&key_shift=' + encodeURIComponent(keyShift));
  ktv.uploading = (ktv.uploading || 0) + 1;
  ktv.uploadingSong = song || '';
  let out;
  try {
    const r = await fetch('/api/recording?song='+encodeURIComponent(song||'')+'&key='+key+'&kauto='+(kauto ? 1 : 0)+'&ext='+ext+'&sep='+(sget('sing-sep', true) ? 1 : 0)+qxStr+ksQ, {method:'POST', body:blob, headers: hdrs || {}});
    out = await r.json().catch(() => ({}));
    if (!r.ok || out.error) out = {error: errTxt(r.status, out), limited: isLimitCode(r.status), gone: !r.ok && helperGone(r.status)};
  } catch(e){ out = {error: String(e && e.message || e), gone: true}; }
  finally {
    ktv.uploading = Math.max(0, (ktv.uploading || 1) - 1);
  }
  if (out.error && out.gone && blob){
    (ktv.uploadRetry = ktv.uploadRetry || []).push(retryArgs);
    if (typeof helperDownSet === 'function') helperDownSet(true);
    if (ui.state !== 'review') toast('練唱小幫手斷線了：這次錄音先留在這頁，接回後自動補存（別重新整理）。', 6000, 'now');
  } else if (out.error){
    if (ui.state !== 'review') toast('錄音未能存進紀錄：' + out.error, 4200, 'now');
  } else if (out.file){
    saveTakeInfo(out.file, snap, out);   // 就算已經開始下一次，也要把這次存好
    ui.histCache = {};
    if (ui.state !== 'review') toast('〈' + (song || '這首歌') + '〉錄音已存進練習紀錄', 2600, 'now');
    if (ui.other && $('histView') && !$('histView').hidden && typeof renderHist === 'function'){
      renderHist(song || ui.histSong || '', { force: true });
    }
  }
  if (!out.error && out.file && rtSong) retestDone(rtSong, out.file);
  if (song && ktv.songLabels && !ktv.songLabels.includes(song)) ktv.songLabels.push(song);
  if (!out.error && out.result && out.result.ref && out.coach) rememberCoachFocus(song, out.result.file || out.file, out.coach);
  if (id !== ktv.takeSeq || song !== ktv.song){ if (song === ktv.song && !out.error) loadHistory(); return; }
  ktv.lastOut = out;
  if (!out.error) learnLat(out, ktv.take && ktv.take.lat);
  if (!out.error && okEntry(out.result)) setFocusFrom(out.result, out.coach);
  if (!out.error) loadHistory();
  if (ui.state === 'review'){
    renderTeacher();
    // E5（RE3 M1）：老師挑的句子回來了 → 「今天練這幾句」和主按鈕一起換（看舊紀錄時不動）
    if (!ktv.viewing){ renderCards(ktv.live, {ifChanged: true}); renderTransport(); }
  }
  if (!out.error && out.file && out.result && out.result.type === 'song' && !ktv.solo) renderMyVoice(out.file); else renderMyVoice(null);
  if (!out.error && out.file && !ktv.viewing && !ktv.solo){
    const dl = workList().lines.slice(0, 3);
    if (dl.length) demoStartMake(out.file, dl, demoSemi());
  }
}
// ===== MYVOICE-BEGIN =====
// 唱完問「要不要加入 AI 訓練素材？」：小幫手檢查這次錄音（有唱的長度、混到多少原唱）給建議，使用者自己決定。
// 小幫手還沒有這些 API（404）或出錯時，整個區塊安靜地不顯示。
function durTxt(s){ s = Math.max(0, Math.round(+s || 0)); const m = Math.floor(s / 60), r = s % 60; return m ? m + ' 分 ' + r + ' 秒' : r + ' 秒'; }
// 檢查結果 → 顯示用（純函式）：直接用小幫手給的 level／head／bleed_text／reasons（門檻跟理由都在小幫手，網頁不自己套門檻）
// 舊版小幫手沒有 level／head 時才用 suggest 換算
function myVoiceText(c){
  c = c || {};
  const lv = ['good', 'meh', 'bad'].includes(c.level) ? c.level : (c.suggest === '適合' ? 'good' : c.suggest === '不適合' ? 'bad' : 'meh');
  const head = c.head ? String(c.head) : (lv === 'good' ? '這段適合加入 ✓' : lv === 'bad' ? '⚠ 這段不建議加入' : '這段勉強可以，自己決定');
  const bits = [];
  if (isNum(c.sung_s)) bits.push('有唱的部分 ' + durTxt(c.sung_s));
  if (c.bleed_text) bits.push(String(c.bleed_text));
  return {ok: lv, head, bits: bits.join('、'), lines: (Array.isArray(c.reasons) ? c.reasons : []).map(String), ask: c.ask !== false, inList: !!c.in_list, choice: c.choice || null};
}
// 加入成功的回覆 → 一句白話（純函式）
function myVoiceAddedTxt(j){
  j = j || {}; const p = j.pick || {};
  let t = j.note && !isNum(j.total_min) ? String(j.note) : '已加入 ✓';
  if (isNum(p.kept)) t += '：留了 ' + p.kept + ' 句你自己唱的' + (isNum(p.dropped_bleed) && p.dropped_bleed > 0 ? '，' + p.dropped_bleed + ' 句混到喇叭聲沒收' : '') + (isNum(p.n_clips) ? '（切成 ' + p.n_clips + ' 段）' : '');
  if (isNum(j.total_min)) t += '。素材共 ' + (+j.total_min).toFixed(1) + ' 分鐘';
  return t;
}
// 檢查結果記在「這一次」（takeSeq）身上：先去練句子再回到唱完畫面也照樣顯示
ui.mv = null;
async function renderMyVoice(file){
  const box = $('mvCard');
  if (!file || !ktv.server){ ui.mv = null; drawMyVoice(); return; }
  const seq = ktv.takeSeq, M = ui.mv = {seq, file, c: null, tot: null, busy: false, msg: '', done: false};
  drawMyVoice();
  let c;
  try {
    const r = await fetch('/api/myvoice/check?file=' + encodeURIComponent(file)); if (!r.ok){ if (ui.mv === M) ui.mv = null; drawMyVoice(); return; }
    c = await r.json(); if (!c || c.error){ if (ui.mv === M) ui.mv = null; drawMyVoice(); return; }
  } catch(e){ if (ui.mv === M) ui.mv = null; drawMyVoice(); return; }
  try { const r = await fetch('/api/myvoice/needs'); if (r.ok){ const j = await r.json(); if (j && isNum(j.total_min)) M.tot = j.total_min; } } catch(e){}
  M.c = c; if (ui.mv === M) drawMyVoice();
}
function drawMyVoice(){
  const box = $('mvCard'), M = ui.mv; box.textContent = '';
  const show = !!(M && M.c && M.seq === ktv.takeSeq && !ktv.viewing && ui.state === 'review');
  ui.mvCap = null;
  if (!show){ renderCaps(); return; }
  const T = myVoiceText(M.c), file = M.file;
  const doRemove = async () => {
    M.busy = true; M.msg = '移出中…'; drawMyVoice();
    try {
      const r = await fetch('/api/myvoice/train_remove?file=' + encodeURIComponent(file), {method: 'POST'});
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error){ M.msg = '移出失敗：' + (j.error || r.status); }
      else {
        if (M.c){ M.c.in_list = false; M.c.ask = true; M.c.choice = null; }
        M.done = false; M.added = false;
        M.msg = '已移出 AI 素材清單（錄音檔保留不動）。';
        if (isNum(j.total_min)) M.tot = j.total_min;
      }
    } catch(e){ M.msg = '移出失敗：' + e; }
    M.busy = false; drawMyVoice();
  };
  if (!T.ask && !M.done){   // 已經在清單裡，或之前按過「不要」：不再問
    if (!T.inList){ renderCaps(); return; }
    const rowIn = el('div', 'row');
    rowIn.append(el('span', 'small', 'AI 訓練素材：這段已經在清單裡 ✓'), btn(M.busy ? '處理中…' : '✕ 移出 AI 素材', doRemove));
    box.appendChild(rowIn); box.dataset.seq = String(M.seq); ui.mvCap = 'AI 素材：已在清單 ✓'; renderCaps(); return;
  }
  ui.mvCap = M.done ? 'AI 素材：' + (M.msg ? '已處理' : '好') : '這次要加入 AI 素材嗎？';
  box.appendChild(el('b', null, '要不要加入 AI 訓練素材？'));
  box.appendChild(el('div', 'small', '（讓 AI 學你的聲音，之後可以用你的聲音唱示範）'));
  box.appendChild(el('div', 'mv-' + T.ok, T.head + (T.bits ? '：' + T.bits : '')));
  if (T.lines.length) box.appendChild(el('div', 'small', T.lines.join('；')));
  const row = el('div', 'row'), msg = el('span', 'small', M.msg || '');
  const add = btn(M.busy ? '處理中…' : '加入', async () => {
    if (T.ok === 'bad' && !confirm('檢查結果不建議加入（' + (T.bits || T.lines.join('、') || '品質不好') + '）。\n混到原唱或雜音的素材會讓 AI 學歪。還是要加入嗎？')) return;
    M.busy = true; M.msg = '處理中…只會挑你有唱、沒混到喇叭聲的句子，大約 20–60 秒'; drawMyVoice();
    try {
      const r = await fetch('/api/myvoice/train_add?file=' + encodeURIComponent(file) + '&by=practice' + (T.ok === 'bad' ? '&force=1' : ''), {method: 'POST'});
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error){ M.msg = '沒加成功：' + (j.error || r.status); }
      else { M.msg = myVoiceAddedTxt(j); M.done = true; M.added = true; if (isNum(j.total_min)) M.tot = j.total_min; }
    } catch(e){ M.msg = '沒加成功：' + e; }
    M.busy = false; drawMyVoice();
  }, T.ok === 'bad' ? null : 'primary');
  const no = btn('不要', async () => {
    M.busy = true; M.msg = '好，這段不加入。'; drawMyVoice();
    try {
      const r = await fetch('/api/myvoice/reject?file=' + encodeURIComponent(file), {method: 'POST'}); const j = await r.json().catch(() => ({}));
      if (j && j.in_list){ M.msg = j.note ? String(j.note) : '這段已經在素材清單裡，沒有改。'; }   // 已在清單裡：不是拒絕，照實說
      M.done = true;
    } catch(e){ M.done = true; }
    M.busy = false; drawMyVoice();
  });
  add.disabled = no.disabled = M.busy || M.done;
  row.append(add, no);
  if (M.added && !M.busy) row.append(btn('✕ 移出 AI 素材', doRemove));
  row.append(msg); box.appendChild(row);
  box.appendChild(el('div', 'small', (M.tot != null ? '目前素材共 ' + (+M.tot).toFixed(1) + ' 分鐘。' : '') + '建議累積 10–15 分鐘乾淨的歌聲再訓練。'));
  box.dataset.seq = String(M.seq); renderCaps();
}
// ===== MYVOICE-END =====
// ===== DEMO-V2-BEGIN =====
// AI 示範 v2（原唱唱法配您的音色）：只對老師挑的 3 句背景請求、1.5s 輪詢、支援 1x / 0.75x 慢速（保持音高）與 drill 先聽後唱
const demoSt = {
  take: '', semi: 0, lines: [], items: {}, hasRef: null,
  globalCode: '', globalWhy: '', timer: null, seq: 0,
  rate: 1, audio: null, playingLine: null
};
function demoTakeName(){
  if (ktv.viewing && ktv.viewing.file) return String(ktv.viewing.file);
  const lo = ktv.lastOut;
  if (lo && !lo.error){
    if (lo.file) return String(lo.file);
    if (lo.result && lo.result.file) return String(lo.result.file);
  }
  return '';
}
function demoSemi(){ return Number.isInteger(ktv.demoSemi) ? ktv.demoSemi : 0; }
function demoAudioUrl(take, line, semi, item){
  if (item && item.audio_url) return String(item.audio_url);
  return '/api/demo/audio?take=' + encodeURIComponent(String(take || '')) + '&line=' + encodeURIComponent(String(line)) + '&semi=' + encodeURIComponent(String(semi || 0));
}
function demoNeedsPoll(items, lines){
  items = items || {}; lines = Array.isArray(lines) ? lines : [];
  for (const k of lines){
    const it = items[k] || items[String(k)];
    if (it && (it.state === 'queued' || it.state === 'running')) return true;
  }
  return false;
}
function demoApplyRate(a, rate){
  if (!a) return;
  const r = rate === 0.75 ? 0.75 : 1;
  a.playbackRate = r;
  try { a.preservesPitch = true; } catch(e){}
  try { a.webkitPreservesPitch = true; } catch(e){}
  try { a.mozPreservesPitch = true; } catch(e){}
}
function demoWhyText(item, globalCode, globalWhy){
  if (item && item.why) return String(item.why);
  if (globalCode === 'no_ref') return globalWhy || '先戴耳機唱一次 20 秒以上，就能用您的聲音示範';
  if (globalWhy) return String(globalWhy);
  if (item && item.state === 'rejected') return '這句示範沒過關，先聽原唱';
  if (item && item.state === 'unavailable') return '這句暫時沒辦法用您的聲音示範，先聽原唱';
  return '';
}
function demoReadyItem(k){
  const tk = demoTakeName();
  if (!tk || demoSt.take !== tk) return null;
  const it = demoSt.items[k] || demoSt.items[String(k)];
  return it && it.state === 'ready' ? it : null;
}
function demoStopPoll(){
  if (demoSt.timer){ clearTimeout(demoSt.timer); demoSt.timer = null; }
}
function demoStopAudio(){
  const a = demoSt.audio;
  demoSt.audio = null;
  const had = demoSt.playingLine != null;
  demoSt.playingLine = null;
  if (a){
    try { a.onended = null; a.onerror = null; a.pause(); } catch(e){}
  }
  if (had) demoRefreshCards();
}
function demoReset(){
  demoSt.seq++;
  demoStopPoll();
  demoStopAudio();
  demoSt.take = ''; demoSt.semi = 0; demoSt.lines = []; demoSt.items = {}; demoSt.hasRef = null;
  demoSt.globalCode = ''; demoSt.globalWhy = '';
}
function demoMergeItems(raw){
  if (!raw) return;
  if (Array.isArray(raw)){
    for (const it of raw){
      if (it && it.line != null) demoSt.items[Number(it.line)] = Object.assign({}, demoSt.items[Number(it.line)] || {}, it);
    }
  } else if (typeof raw === 'object'){
    for (const [k, it] of Object.entries(raw)){
      if (it && typeof it === 'object'){
        const ln = it.line != null ? Number(it.line) : Number(k);
        if (Number.isFinite(ln)) demoSt.items[ln] = Object.assign({}, demoSt.items[ln] || {}, it, {line: ln});
      }
    }
  }
}
function demoSchedulePoll(seq, ms){
  demoStopPoll();
  demoSt.timer = setTimeout(() => demoPoll(seq), ms || 1500);
}
async function demoPoll(seq){
  if (seq !== demoSt.seq || !demoSt.take || (ui.state !== 'review' && ui.state !== 'drill')){ demoStopPoll(); return; }
  const q = 'take=' + encodeURIComponent(demoSt.take) + '&lines=' + encodeURIComponent(demoSt.lines.join(',')) + '&semi=' + encodeURIComponent(String(demoSt.semi));
  let r, j;
  try {
    r = await fetch('/api/demo/status?' + q, {__quiet: true});
    j = await r.json().catch(() => null);
  } catch(e){ demoStopPoll(); return; }
  if (seq !== demoSt.seq) return;
  if (!r || !r.ok || !j){ demoStopPoll(); return; }
  if (typeof j.has_ref === 'boolean') demoSt.hasRef = j.has_ref;
  demoMergeItems(j.items);
  const anyReady = demoSt.lines.some(k => { const it = demoSt.items[k]; return it && it.state === 'ready'; });
  if (j.has_ref === false && !anyReady){
    demoSt.globalCode = 'no_ref';
    demoSt.globalWhy = j.error || '先戴耳機唱一次 20 秒以上，就能用您的聲音示範';
  }
  demoRefreshCards();
  if (demoNeedsPoll(demoSt.items, demoSt.lines) && (ui.state === 'review' || ui.state === 'drill')) demoSchedulePoll(seq, 1500);
  else demoStopPoll();
}
async function demoStartMake(take, lines, semi){
  const ls = (Array.isArray(lines) ? lines : []).map(Number).filter(Number.isInteger).slice(0, 3);
  if (!ktv.server || !take || !ls.length) return;
  demoReset();
  demoSt.take = String(take); demoSt.semi = Number.isInteger(semi) ? semi : 0; demoSt.lines = ls;
  const seq = demoSt.seq;
  let r, j;
  try {
    r = await fetch('/api/demo/make', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({take: demoSt.take, lines: ls, semi: demoSt.semi, force: false}),
      __quiet: true
    });
    j = await r.json().catch(() => ({}));
  } catch(e){ return; }
  if (seq !== demoSt.seq) return;
  if (r.status === 409){
    demoSt.hasRef = false;
    demoSt.globalCode = (j && j.reason) || 'no_ref';
    demoSt.globalWhy = (j && j.error) || '先戴耳機唱一次 20 秒以上，就能用您的聲音示範';
    demoRefreshCards(); return;
  }
  if (!r.ok){
    if (r.status !== 404 && j && j.error){
      demoSt.globalCode = j.reason || 'unavailable';
      demoSt.globalWhy = String(j.error);
      demoRefreshCards();
    }
    return;
  }
  demoMergeItems(j && j.items);
  demoRefreshCards();
  if (demoNeedsPoll(demoSt.items, demoSt.lines)) demoSchedulePoll(seq, 1500);
}
async function demoCheckStatus(take, lines, semi){
  const ls = (Array.isArray(lines) ? lines : []).map(Number).filter(Number.isInteger).slice(0, 3);
  if (!ktv.server || !take || !ls.length) return;
  demoReset();
  demoSt.take = String(take); demoSt.semi = Number.isInteger(semi) ? semi : 0; demoSt.lines = ls;
  const seq = demoSt.seq;
  await demoPoll(seq);
}
function setDemoRate(rate){
  demoSt.rate = rate === 0.75 ? 0.75 : 1;
  if (demoSt.audio) demoApplyRate(demoSt.audio, demoSt.rate);
  demoRefreshCards();
}
function playDemoLine(k, opts){
  opts = opts || {};
  const it = demoReadyItem(k); if (!it) return false;
  if (!opts.force && demoSt.audio && demoSt.playingLine === k){
    demoStopAudio(); return true;
  }
  stopPlayback(); pauseSong();
  const url = demoAudioUrl(demoSt.take, k, demoSt.semi, it);
  const usePortalMedia = !!(window.__SING_IS_PORTAL__ && window.__SING_API_BASE__ && typeof window.vrResolveMediaUrl === 'function');
  const a = usePortalMedia ? new Audio() : new Audio(url);
  demoApplyRate(a, demoSt.rate);
  demoSt.audio = a; demoSt.playingLine = k;
  const fail = () => {
    if (demoSt.audio === a){
      demoSt.audio = null; demoSt.playingLine = null;
      demoRefreshCards();
      if (opts.onError) opts.onError();
    }
  };
  a.onended = () => {
    if (demoSt.audio === a){
      demoSt.audio = null; demoSt.playingLine = null;
      demoRefreshCards();
      if (opts.onEnded) opts.onEnded();
    }
  };
  a.onerror = fail;
  const startPlay = () => {
    if (demoSt.audio !== a) return;
    try {
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(fail);
    } catch(e){ fail(); }
  };
  if (usePortalMedia){
    const slot = demoSt.lines.indexOf(k);
    const ck = 'demo-' + (slot >= 0 ? slot : 0);
    window.vrResolveMediaUrl(url, ck).then(blobUrl => {
      if (demoSt.audio !== a) return;
      a.src = blobUrl;
      demoApplyRate(a, demoSt.rate);
      startPlay();
    }).catch(fail);
  } else {
    try {
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(fail);
    } catch(e){
      demoSt.audio = null; demoSt.playingLine = null; demoRefreshCards(); return false;
    }
  }
  demoRefreshCards();
  return a;
}
function makeDemoRateEl(){
  const wrap = el('span', 'demoRate');
  const b1 = btn('1x', () => setDemoRate(1), demoSt.rate === 1 ? 'on' : null);
  b1.setAttribute('aria-pressed', String(demoSt.rate === 1));
  const b2 = btn('0.75x 慢速', () => setDemoRate(0.75), demoSt.rate === 0.75 ? 'on' : null);
  b2.setAttribute('aria-pressed', String(demoSt.rate === 0.75));
  wrap.append(b1, b2);
  return wrap;
}
function renderDemoSlot(k, box){
  box = box || document.getElementById('demo-' + k);
  if (!box) return;
  box.textContent = '';
  const tk = demoTakeName();
  if (!tk || demoSt.take !== tk || !demoSt.lines.includes(k)){ box.hidden = true; return; }
  const it = demoSt.items[k] || demoSt.items[String(k)];
  if (it && it.state === 'ready'){
    const playing = !!(demoSt.audio && demoSt.playingLine === k);
    const playBtn = ibtn(playing ? 'stop' : 'play', playing ? '停' : '聽我的聲音唱對', () => playDemoLine(k), 'demoPlayBtn');
    const loopBtn = ibtn('repeat', '聽我的聲音練這句', () => enterDrillWithDemo(k));
    box.append(playBtn, makeDemoRateEl(), loopBtn, el('span', 'demoNote', 'AI 示範・原唱唱法配您的音色'));
    box.hidden = false; return;
  }
  if (it && (it.state === 'queued' || it.state === 'running')){
    const w = ibtn('clock', '我的聲音準備中…', null, 'demoWait'); w.disabled = true;
    box.append(w, el('span', 'demoNote', '原唱唱法配您的音色'));
    box.hidden = false; return;
  }
  const why = demoWhyText(it, demoSt.globalCode, demoSt.globalWhy);
  if (why){
    box.append(el('span', 'demoWhy', why));
    box.hidden = false; return;
  }
  if (!it && demoSt.hasRef === true){
    const mk = ibtn('spark', '產生我的聲音唱對', () => demoStartMake(demoSt.take, demoSt.lines, demoSt.semi), 'demoPlayBtn');
    box.append(mk, el('span', 'demoNote', '原唱唱法配您的音色'));
    box.hidden = false; return;
  }
  box.hidden = true;
}
function demoRefreshCards(){
  for (const k of demoSt.lines){
    const box = document.getElementById('demo-' + k);
    if (box) renderDemoSlot(k, box);
  }
  if (ui.state === 'drill' && ktv.drill) renderTransport();
}
function enterDrillWithDemo(k){
  // 手機瀏覽器規範：在同一次點擊手勢中同步啟動 AI 示範音訊播放，再取得麥克風進 drill
  const it = demoReadyItem(k);
  if (!it){ enterDrill(k); return; }
  const state = {done: false, onDone: null};
  const a = playDemoLine(k, {
    force: true,
    onEnded: () => { state.done = true; if (state.onDone) state.onDone(); },
    onError: () => { state.done = true; if (state.onDone) state.onDone(); }
  });
  enterDrill(k, {useDemo: true, preDemo: a ? {audio: a, state} : null});
}
// ===== DEMO-V2-END =====
// 「先練這幾句」（純函式）：rows＝[{k, r(在音上 0–1 或 null)}]；在音上低的先，沒有在音上數字的排最後；回傳句號（照歌的順序）
function pickWorkLines(rows, n){
  const rv = x => x.r == null || (x.n != null && x.n < 30) ? 2 : x.r;   // 判斷格不到 30 的句子：在音上數字不可信，當成沒有數字（排最後）
  return rows.slice().sort((a, b) => rv(a) - rv(b) || a.k - b.k).slice(0, n || 3).map(r => r.k).sort((a, b) => a - b);
}
function liveSummary(){
  // 在音上用「對好時間」的數字（慢一點點的句子不會因為每個音開頭對到上一個音被算成不準；見 03 ALIGN）
  const okn = ktv.stats.map((s, k) => lineOkN(k));
  const rows = ktv.stats.map((s,k)=>({k, heard:s.heard, n:okn[k].n, r: okn[k].n ? okn[k].ok/okn[k].n : null})).filter(x => x.heard >= 40 && !lineSilent(x.k));   // 影片沒唱的句子不分析、不進「先練」
  const tot = okn.reduce((a,x)=>a+x.n,0), ok = okn.reduce((a,x)=>a+x.ok,0);
  const sl = ktv.stats.reduce((a,s)=>a+s.onBad,0), sn = ktv.stats.reduce((a,s)=>a+s.onN,0);
  rows.forEach(r => r.diag = diagnoseLine(r.k));
  // 最多 3 句：在音上最低的優先（量得到的句子先，開口滑上來、句尾只排在量不到在音上的句子之後）；照歌的順序顯示
  const needWork = rows.filter(r => !['good','uncertain','quiet'].includes(r.diag.type));
  const cards = pickWorkLines(needWork, 3);
  const refUsed = ktv.stats.some(s => s.ref && s.n > 0);
  return {rows, tot, inZone: tot ? ok/tot : null, slide: sn ? sl/sn : null, cards, refUsed, solo: ktv.solo};
}

// =====================================================================
// review: take player, teacher card, line cards
// =====================================================================
function backToThisSong(){
  stopPlayback();
  pauseSong();
  demoStopAudio();
  ktv.viewing = null;
  ui.listenMode = true;
  // 12-18 驗收2：從「看這次」回來要落在「練唱」分頁（不是歌詞），不用再點一次練唱
  ui.listenMainTab = 'sing'; ui.listenTab = 'sing';
  sset('sing-listen-mode', true);
  setState('ready');
  if (typeof setListenTab === 'function') setListenTab('sing');
}
function openCurrentTakeReview(){
  if (!ktv.live && !ktv.lastOut){ toast('這首歌還沒錄過音，按「開始錄音練唱」唱完就能看分析'); return; }
  ktv.viewing = null;
  setState('review');
  renderReview(ktv.live || {rows: [], cards: [], solo: !!ktv.solo});
}
function toggleReviewPlay(){
  const tp = ui.tp;
  if (tp){
    if (tpPlayingMode()){
      stopPlayback();
      pauseSong();
      return true;
    }
    const mode = tp._lastMode || (tp.synced ? 'music' : 'voice');
    tpPlay(mode, tpStart());
    return true;
  }
  const au = $('takeRow') && $('takeRow').querySelector('audio');
  if (au){
    if (au.paused) au.play().catch(() => {});
    else au.pause();
    return true;
  }
  return false;
}
function renderReview(live){
  const capKey = ktv.takeSeq + '|' + (ktv.viewing ? ktv.viewing.label : '');
  if (ui.capKey !== capKey){ ui.capKey = capKey; ui.cap = {}; }   // 新的一次：膠囊都先收起來
  renderTakeRow(); renderTeacher(); renderCards(live); renderTransport();
  drawMyVoice();   // AI 素材的問題只給「這一次」（結果記在 ui.mv，練完句子回來也照樣顯示）
  $('review').scrollTop = 0;
}
// A browser recording (MediaRecorder webm) carries no length, so the browser's own <audio> bar is wrong and cannot
// seek. This bar uses the decoded audio instead: it knows the length, can be dragged, marks where each lyric line
// starts (coloured like the line's dot) and says which line is playing.
function renderTakeRow(){
  const tr = $('takeRow'); tr.textContent = ''; ui.tp = null;
  if (ktv.viewing){ const b = ICO.set(el('div'), 'hist', '這是 '+ktv.viewing.label+(ktv.viewing.song ? '〈'+ktv.viewing.song+'〉' : '')+' 的練習紀錄' + (ktv.viewing.full ? '' : '（改版前唱的：只有錄音和數字，沒有逐句結果）')); b.id = 'pastBanner'; tr.appendChild(b); }
  tr.appendChild(el('b', null, ktv.viewing ? '那次唱的' : '我這次唱的'));
  const tk = ktv.take;
  if (!tk || !tk.url){ tr.appendChild(el('span','small','錄音處理中…')); return; }
  if (!tk.buffer){
    if (!tk.decodeFailed){ tr.appendChild(el('span','small','準備播放條…')); return; }
    const au = el('audio'); au.controls = true; au.src = tk.url; au.onplay = () => { stopPlayback(au); pauseSong(); }; tr.appendChild(au);
    return;
  }
  const dur = tk.buffer.duration, synced = !!(tk.sync && tk.sync.length && ktv.times && !ktv.solo);
  const tp = ui.tp = {dur, pos: 0, mode: null, node: null, r0: 0, c0: 0, drag: false, synced};
  const bVoice = ibtn('play', '聽我的', () => { if (playingBtn === bVoice){ stopPlayback(); return; } tpPlay('voice', tpStart()); });
  tr.appendChild(bVoice); tp.bVoice = bVoice;
  if (synced){ const bMusic = ibtn('play', '我＋音樂', () => { if (playingBtn === bMusic){ stopPlayback(); pauseSong(); return; } tpPlay('music', tpStart()); }); tr.appendChild(bMusic); tp.bMusic = bMusic; }
  const bar = el('div'); bar.id = 'tpBar'; bar.setAttribute('role', 'slider'); bar.setAttribute('aria-label', '我這次唱的：拖曳換位置');
  bar.append(el('i', 'trk'), el('i', 'fill'));
  if (synced) ktv.times.forEach((_, k) => {
    const r = lineRec(k); if (r == null || r < 0 || r > dur) return;
    const t = el('i', 'tk ' + lineScore(k)); t.style.left = (r / dur * 100) + '%'; t.title = '第 '+(k+1)+' 句'; bar.appendChild(t);
  });
  bar.appendChild(el('i', 'head'));
  const at = e => { const b = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - b.left) / Math.max(1, b.width))) * dur; };
  bar.onpointerdown = e => { bar.setPointerCapture(e.pointerId); tp.drag = true; tp.pos = at(e); tpDraw(); };
  bar.onpointermove = e => { if (tp.drag){ tp.pos = at(e); tpDraw(); } };
  bar.onpointerup = bar.onpointercancel = e => {
    if (!tp.drag) return; tp.drag = false; tp.pos = at(e);
    const was = tpPlayingMode(); if (was) tpPlay(was, tp.pos); else tpDraw();   // keeps playing from the new place
  };
  tr.append(bar, el('span', null, '')); tr.lastChild.id = 'tpTime';
  // 檢討回放「自己人聲音量」調節閥（0–200%，即時套用不中斷播放）＋「人聲對齊微調」（±1000ms、1ms 精細單位）
  const adjRow = el('div', 'tpAdjRow');
  adjRow.id = 'tpAdjRow';
  const volLbl = el('span', 'small', '人聲音量');
  const volRng = el('input');
  volRng.type = 'range'; volRng.id = 'tpVolRng'; volRng.className = 'tpVolRng';
  volRng.min = '0'; volRng.max = '200'; volRng.step = '5';
  volRng.value = String(reviewVoiceVol());
  volRng.setAttribute('aria-label', '檢討回放自己人聲音量');
  const volVal = el('span', 'small tpVolVal', reviewVoiceVol() + '%');
  volRng.oninput = () => {
    const v = Math.max(0, Math.min(200, Math.round(Number(volRng.value)) || 0));
    sset('sing-rev-voice-vol', v);
    volVal.textContent = v + '%';
    if (srcGainNode) try { srcGainNode.gain.value = (v / 100) * 1.4; } catch(_){}
  };
  adjRow.append(volLbl, volRng, volVal);
  if (synced){
    const sep = el('span', 'tpAdjSep', ''); sep.setAttribute('aria-hidden', 'true');
    const adjLbl = el('span', 'small', '人聲對齊');
    const adjRng = el('input');
    adjRng.type = 'range'; adjRng.id = 'tpAdjRng'; adjRng.min = '-1000'; adjRng.max = '1000'; adjRng.step = '1';
    adjRng.value = String(playAdjMs());
    adjRng.setAttribute('aria-label', '我＋音樂人聲延遲微調（1 毫秒單位）');
    const adjVal = el('span', 'small tpAdjVal', '');
    const fmtAdj = ms => ms === 0 ? '預設 0ms' : (ms > 0 ? ('人聲提前 +' + ms + 'ms') : ('人聲延後 ' + ms + 'ms'));
    const applyAdj = ms => {
      const nv = Math.max(-1000, Math.min(1000, Math.round(Number(ms)) || 0));
      sset('sing-play-adj-ms', nv);
      adjRng.value = String(nv);
      adjVal.textContent = fmtAdj(nv);
      if (tpPlayingMode() === 'music' && ktv.playing){
        const curMusic = (typeof activePlayTime === 'function' ? activePlayTime() : null) ?? ytTime();
        if (isFinite(curMusic)) startVoiceAt(curMusic, null, true);
      }
      redrawLineCards();
    };
    const mkStep = (txt, delta, tip) => {
      const b = el('button', 'tpAdjBtn', txt); b.type = 'button'; b.title = tip;
      b.onclick = () => applyAdj(playAdjMs() + delta);
      return b;
    };
    const rstBtn = el('button', 'tpAdjBtn', '歸零'); rstBtn.type = 'button'; rstBtn.title = '恢復預設自動對齊';
    rstBtn.onclick = () => applyAdj(0);
    adjRng.oninput = () => applyAdj(adjRng.value);
    adjVal.textContent = fmtAdj(playAdjMs());
    adjRow.append(
      sep, adjLbl,
      mkStep('−10ms', -10, '覺得人聲太早：往後移 10ms'),
      mkStep('−1ms', -1, '往後微調 1ms'),
      adjRng,
      mkStep('+1ms', 1, '往前微調 1ms'),
      mkStep('+10ms', 10, '覺得人聲太慢：往前移 10ms'),
      adjVal, rstBtn
    );
  }
  tr.appendChild(adjRow);
  const ln = el('div'); ln.id = 'tpLine'; tr.appendChild(ln);
  tpDraw();
}
// recording time of line k's start (the voice is ui.lat behind the music it was sung to)
function lineRec(k){ const r = songToRec(ktv.times[k] + ktv.offset); return r == null ? null : r + takeLat(); }
// ===== SYNC-BEGIN（純函式，測試會抽出來）=====
// 錄音↔影片時間對照表 [[錄音秒, 影片秒], ...] 切成一段一段連續播放（跟小幫手 analyze._sync_segments 同規則）：
// 每一步「影片走的 − 速度×錄音走的」差 >0.15 秒就切（往回跳、往前跳、暫停、緩衝）。段：{r0, r1, k, c}，影片秒＝k×錄音秒＋c
const SYNC_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
function syncSnap(x){ let q = SYNC_RATES[0]; for (const r of SYNC_RATES) if (Math.abs(r - x) < Math.abs(q - x)) q = r; return Math.abs(q - x) <= 0.1 * q ? q : x; }
function syncMed(a){ const v = a.slice().sort((x, y) => x - y), h = v.length >> 1; return v.length % 2 ? v[h] : (v[h-1] + v[h]) / 2; }
function syncSegs(sync){
  let S = (sync || []).filter(p => p && isFinite(p[0]) && isFinite(p[1])).map(p => [+p[0], +p[1]]);
  S.sort((x, y) => x[0] - y[0]); S = S.filter((p, i) => i === 0 || p[0] - S[i-1][0] > 1e-6);
  if (S.length < 2) return [];
  const D = []; for (let i = 1; i < S.length; i++) D.push([S[i][0] - S[i-1][0], S[i][1] - S[i-1][1]]);
  const rat = D.filter(d => d[0] > 1e-6).map(d => d[1] / d[0]).filter(r => r >= 0.2 && r <= 2.5);
  const kAll = rat.length ? syncSnap(syncMed(rat)) : 1;
  const cuts = [0]; let segR = [];
  for (let i = 1; i < S.length; i++){
    const [dr, dl] = D[i-1], k = segR.length >= 3 ? syncMed(segR) : kAll;
    if (Math.abs(dl - k * dr) > 0.15){ cuts.push(i); segR = []; } else if (dr > 1e-6) segR.push(dl / dr);
  }
  cuts.push(S.length);
  const segs = [];
  for (let j = 0; j + 1 < cuts.length; j++){
    const Q = S.slice(cuts[j], cuts[j+1]); if (Q.length < 2) continue;
    const dd = []; for (let i = 1; i < Q.length; i++) dd.push((Q[i][1] - Q[i-1][1]) / (Q[i][0] - Q[i-1][0]));
    const k = Q.length >= 3 ? syncSnap(syncMed(dd)) : 1; if (!(k >= 0.2 && k <= 2.5)) continue;
    const c = syncMed(Q.map(q => q[1] - k * q[0]));
    segs.push({r0: Q[0][0] - 0.05, r1: Q[Q.length-1][0] + 0.3, k, c});
  }
  return segs;
}
// 錄音秒 → 影片秒：在哪一段裡就用那一段；在跳句／暫停的缺口裡回 null（不跨缺口內插）；第一段之前、最後一段之後照速度往外推
function segRecToSong(segs, r){
  if (!segs.length) return null;
  for (const g of segs) if (r >= g.r0 && r <= g.r1) return g.k * r + g.c;
  const f = segs[0], l = segs[segs.length-1];
  if (r < f.r0) return f.k * r + f.c;
  if (r > l.r1) return l.k * r + l.c;
  return null;
}
// 影片秒 → 錄音秒：同一段歌詞唱過好幾次用「最後一次」（跟小幫手一樣）。pref.vt＝用哪個影片時間挑段（一句的開頭，整句都用同一段）；
// pref.rec＝現在正在播錄音的哪裡（整首回放時優先留在同一段）。離每一段都超過 1.5 秒＝這次沒唱到 → null。只有一段就照速度往外推。
function segSongToRec(segs, vt, pref){
  if (!segs.length) return null;
  const lo = g => g.k * g.r0 + g.c, hi = g => g.k * g.r1 + g.c, map = g => (vt - g.c) / g.k;
  if (segs.length === 1) return map(segs[0]);
  if (pref && pref.rec != null){
    for (const g of segs) if (pref.rec >= g.r0 - 0.3 && pref.rec <= g.r1 + 0.3 && vt >= lo(g) - 1 && vt <= hi(g) + 1) return map(g);
  }
  const key = pref && pref.vt != null ? pref.vt : vt;
  for (let i = segs.length - 1; i >= 0; i--){ const g = segs[i]; if (key >= lo(g) && key <= hi(g)) return map(g); }
  let best = null, bd = 1.5;
  for (let i = segs.length - 1; i >= 0; i--){ const g = segs[i], d = key < lo(g) ? lo(g) - key : key - hi(g); if (d < bd){ bd = d; best = g; } }
  return best ? map(best) : null;
}
// ===== SYNC-END =====
function takeSegs(){
  const tk = ktv.take, sy = tk && tk.sync; if (!sy) return [];
  if (!tk._segs || tk._segsN !== sy.length){ tk._segs = syncSegs(sy); tk._segsN = sy.length; }
  return tk._segs;
}
// 回放「我＋音樂」用的延遲：錄的時候用的 lat，再加上分析端量到的整體錯位（align.fix，負＝人聲比設定的更晚）。
// 例：朋友的手機 lat 0.12、量到 fix −0.27 → 實際約 0.39 秒，不扣掉回放時人聲就落後音樂。
function takeAlignFix(out){
  const al = out && out.result && out.result.ref && out.result.ref.align;
  if (!al || al.method !== 'sync' || al.quality === 'unverified' || typeof al.fix !== 'number' || !isFinite(al.fix) || Math.abs(al.fix) > 1.5) return 0;
  return al.fix;
}
function playAdjMs(){
  const v = Number(sget('sing-play-adj-ms', 0));
  return isFinite(v) ? Math.max(-1000, Math.min(1000, Math.round(v))) : 0;
}
function reviewVoiceVol(){
  const v = Number(sget('sing-rev-voice-vol', 100));
  return isFinite(v) ? Math.max(0, Math.min(200, Math.round(v))) : 100;
}
function takeLat(){
  const base = ktv.take && typeof ktv.take.lat === 'number' && isFinite(ktv.take.lat) ? ktv.take.lat : ui.lat;
  const adj = playAdjMs() / 1000;
  return Math.max(-1.2, Math.min(2.0, base - takeAlignFix(ktv.lastOut) + adj));
}
// 「自動」延遲補償：每次唱完用分析端量到的錯位學這台裝置的延遲（最近 5 次中位數），下一次錄音、即時線、上傳對時都用它
function learnLat(out, usedLat){
  const al = out && out.result && out.result.ref && out.result.ref.align;
  if (!al || al.method !== 'sync' || al.quality !== 'ok' || typeof al.fix !== 'number' || !isFinite(al.fix) || Math.abs(al.fix) > 0.8) return;
  const m = Math.max(0.03, Math.min(0.8, (+usedLat || 0) - al.fix));
  const hist = (sget('sing-lat-hist', []) || []).filter(v => typeof v === 'number' && isFinite(v)).slice(-4);
  hist.push(Math.round(m * 1000) / 1000); sset('sing-lat-hist', hist);
  if ((ui.latMode || 'auto') === 'auto') ui.lat = latAutoValue();
}
function latAutoValue(){
  const h = (sget('sing-lat-hist', []) || []).filter(v => typeof v === 'number' && isFinite(v));
  if (!h.length) return 0.12;
  const s = h.slice().sort((a, b) => a - b), n = s.length;
  return Math.round((n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) * 1000) / 1000;
}
function recToSong(r){
  const s = ktv.take && ktv.take.sync; if (!s || !s.length) return null;
  const segs = takeSegs(); if (segs.length) return segRecToSong(segs, r);
  return s[0][1] + (r - s[0][0]);   // 只有一個對照點
}
function tpLineAt(r){   // the lyric line being sung at recording time r
  if (!ui.tp || !ui.tp.synced) return -1;
  const vt = recToSong(r - takeLat()); if (vt == null) return -1;
  const lt = vt - ktv.offset, T = ktv.times; let k = -1;
  for (let j=0;j<T.length;j++){ if (T[j] - 0.3 <= lt) k = j; else break; }
  return k >= 0 && lt <= lineEnd(k) + 2.5 ? k : (k >= 0 ? -2 - k : -1);   // -2-k: in the gap after line k
}
function tpPlayingMode(){ const tp = ui.tp; if (!tp || !playingBtn) return null; return playingBtn === tp.bVoice ? 'voice' : (playingBtn === tp.bMusic ? 'music' : null); }
function tpStart(){ const tp = ui.tp; return tp.pos >= tp.dur - 0.3 ? 0 : tp.pos; }
function tpPlay(mode, from){
  const tp = ui.tp; if (!tp) return;
  stopPlayback(); tp.pos = from; tp.mode = mode; tp._lastMode = mode;
  const b = mode === 'voice' ? tp.bVoice : tp.bMusic;
  if (mode === 'voice'){
    pauseSong(); playBuffer(from, Math.max(0.3, tp.dur - from)); tp.node = srcNode; tp.r0 = from; tp.c0 = st.ctx.currentTime + 0.05;
  } else {
    const vt = recToSong(from - takeLat()); if (vt == null) return;
    ktv.voicePending = {until: null, whole: true, rec: from}; seekPlay(Math.max(0, vt), true);
  }
  playingBtn = b; playingLabel = b.innerHTML; ICO.set(b, 'stop', '停');
}
function tpNow(){
  const tp = ui.tp; if (!tp || tp.drag) return tp ? tp.pos : 0;
  const mode = tpPlayingMode();
  if (mode === 'voice' && srcNode && srcNode === tp.node) return Math.min(tp.dur, tp.r0 + Math.max(0, st.ctx.currentTime - tp.c0));
  if (mode === 'music' && ktv.playing){ const L = takeLat(), t = (typeof activePlayTime === 'function' ? activePlayTime() : null) ?? ytTime(), r = t != null ? songToRec(t, {rec: tp.pos - L}) : null; if (r != null) return Math.max(0, Math.min(tp.dur, r + L)); }
  return tp.pos;
}
function tpDraw(){
  const tp = ui.tp, bar = $('tpBar'); if (!tp || !bar || !bar.isConnected) return;
  const p = tp.pos = tpNow(), f = (p / tp.dur * 100) + '%';
  bar.querySelector('.fill').style.width = f; bar.querySelector('.head').style.left = f;
  bar.setAttribute('aria-valuetext', mmss(p));
  $('tpTime').textContent = mmss(p) + ' / ' + mmss(tp.dur);
  const ln = $('tpLine'); if (!ln) return;
  if (!tp.synced){ ln.textContent = ''; return; }
  const k = tpLineAt(p); ln.textContent = '';
  if (k >= 0){ ln.append(el('b', null, '第 '+(k+1)+' 句　'), document.createTextNode(ktv.lines[k] || ''));
    // voice only: the video stays paused, so point the lyric list at this line by hand
    if ((tp.drag || tpPlayingMode() === 'voice') && ktv.i !== k){ ktv.hold = k; ktv.i = k; renderKtv(); } }
  else if (k <= -2) ln.appendChild(el('span', 'small', '（第 '+(-1-k)+' 句之後的間奏）'));
  else ln.appendChild(el('span', 'small', '（前奏）'));
}
setInterval(() => { if (!document.hidden && ui.state === 'review' && ui.tp && !ui.other && (tpPlayingMode() || ui.tp.drag)) tpDraw(); }, 100);
function renderKlineStatement(tc, curTune, prevTune, r, live){
  if (!ui.klineMode) return;
  const pct = curTune != null ? Math.round(curTune * 100) : null;
  const roi = pct != null ? ((pct - 60) * 0.25) : null;   // 60% 損益兩平，80%＝+5.0%，100%＝+10.0% 漲停，40%＝-5.0%
  const isUp = roi == null ? true : roi >= 0;
  const idx = pct != null ? Math.round(22500 + (pct - 60) * 25) : 22500;
  const tagTxt = pct == null ? '盤後結算中…' : pct >= 85 ? '漲停鎖死 🔥' : pct >= 70 ? '站穩均線 ▲' : pct >= 60 ? '紅盤小賺' : pct >= 45 ? '回測季線 ▼' : '套牢深水區 ⚠';
  const card = el('div', 'kline-stmt');
  const hd = el('div', 'kline-stmt-hd');
  hd.append(el('b', null, '📑 本次台股練唱對帳單'), el('span', 'kline-stmt-tag ' + (isUp ? 'up' : 'dn'), tagTxt));
  card.appendChild(hd);
  const grid = el('div', 'kline-stmt-grid');
  const addCell = (k, v, cls) => {
    const c = el('div', 'kline-stmt-cell');
    c.append(el('div', 'k', k), el('div', 'v' + (cls ? ' ' + cls : ''), v));
    grid.appendChild(c);
  };
  addCell('收盤練唱指數', idx.toLocaleString(), isUp ? 'up' : 'dn');
  addCell('當沖勝率（在音上）', pct != null ? pct + '%' : '結算中', pct != null ? (pct >= 60 ? 'up' : 'dn') : '');
  const roiTxt = roi == null ? '—' : ((roi >= 0 ? '+' : '') + roi.toFixed(2) + '%');
  addCell('預估報酬率', roiTxt, roi == null ? '' : (isUp ? 'up' : 'dn'));
  card.appendChild(grid);
  const slide = r && r.slide_in_frac != null ? r.slide_in_frac : (live && live.slide != null ? live.slide : null);
  const fall = r && r.fall_frac != null ? r.fall_frac : null;
  let note = '盤勢解析：';
  if (pct == null) note += '正在等待交易所回傳完整成交明細…';
  else if (pct >= 85) note += '主力控盤極穩，整首一路拉抬收最高，明天繼續加碼！';
  else if (slide != null && slide >= 0.35) note += '開盤容易低開追高（開口滑上去），建議先抓準第一口音再進場。';
  else if (fall != null && fall >= 0.35) note += '尾盤殺低（句尾往下掉），最後一口氣要守住支撐位！';
  else if (pct >= 60) note += '整體維持紅盤格局，把下方套牢區幾句解套就能衝漲停。';
  else note += '震盪洗盤劇烈，先專心解套下方套牢區，別急著滿倉追高。';
  if (prevTune != null && curTune != null){
    const diff = Math.round((curTune - prevTune) * 100);
    note += '（較上筆交易 ' + (diff >= 0 ? '▲+' : '▼') + diff + '%）';
  }
  card.appendChild(el('p', 'kline-stmt-note', note));
  tc.appendChild(card);
}
function renderTeacher(){
  const out = ktv.lastOut, live = ktv.live, s = ktv.session;
  const tc = $('teacherCard'); tc.textContent = ''; ui.numEl = null;
  const p = (t, cls) => tc.appendChild(el('p', cls || null, t));
  const r = out && out.result;
  // (a) 核心指標標籤：大字「在音上 XX%」（若有上次則只附 上次 YY%）
  // 老師建議白話化：小幫手給的 coach.metric.in_tune 是唯一的大字（「這一段」或「整首」），畫面只留這一個百分比
  const cm = out && out.coach && out.coach.metric && isNum(out.coach.metric.in_tune) ? out.coach.metric : null;
  // 量不到／不算數（cant_measure、外放、原唱測試…）：大字不顯示任何百分比（複評：說「無法評分」卻大字寫 8%）
  // 新紀錄：metric.headline===true 才顯示；false＝不顯示任何百分比。舊紀錄（沒有 headline）：照原本邏輯，但不拿網頁即時估計（live.inZone）補大字
  const noHead = coachNoHeadline(out);
  const hasHL = !!(out && out.coach && out.coach.metric && typeof out.coach.metric.headline === 'boolean');
  const curTune = noHead ? null : hasHL ? (cm && cm.headline ? cm.in_tune : null) : (cm ? cm.in_tune : inTuneOf(r));
  const prevTune = out && out.previous ? inTuneOf(out.previous) : null;
  if (ui.klineMode) renderKlineStatement(tc, curTune, prevTune, r, live);
  if (curTune != null){
    const m = el('div', 'tc-metric');
    m.appendChild(el('span', 'tc-metric-val', (cm && cm.scope ? cm.scope + '在音上 ' : '在音上 ') + pctTxt(curTune)));
    if (prevTune != null && !(cm && cm.scope === '這一段')) m.appendChild(el('span', 'tc-metric-prev', '上次 ' + pctTxt(prevTune)));
    tc.appendChild(m);
  } else {
    tc.appendChild(el('h3', null, '老師說'));
    if (noHead === 'cant_measure' || noHead === 'short') tc.appendChild(el('p', 'tc-nohead', '這次量不到音準，所以不給百分比。'));
  }

  const detBox = el('div', 'tc-det-body');
  const addDet = node => { if (node) detBox.appendChild(node); };
  const addDetP = (t, cls) => { if (t) detBox.appendChild(el('p', cls || 'small', t)); };

  if (!ktv.viewing && s && s.step === 3 && s.firstLive && s.takes >= 2 && live){
    const same = s.firstLive.ref === live.refUsed && s.firstLive.tol === (live.refUsed ? st.tol : NOREF_TOL);
    const parts = [];
    if (same && s.firstLive.inZone != null && live.inZone != null) parts.push('在音上 '+pctTxt(s.firstLive.inZone)+' → '+pctTxt(live.inZone));
    if (s.firstLive.slide != null && live.slide != null) parts.push('開口滑上去 '+pctTxt(s.firstLive.slide)+' → '+pctTxt(live.slide));
    if (parts.length) addDetP('跟今天第一次比：' + parts.join('；') + '。' + (!same ? '（第一次還沒有標準音，在音上的數字不能直接比）' : ''));
  }

  if (!out && live && live.notStarted) p('這次在前奏就結束了，還沒唱到歌詞。準備好了再唱一次。');
  else if (!out) p('唱完了！先看下面幾句，老師分析中（約 15 秒）…', 'skeleton');
  else if (out.error && out.limited) p('小幫手這次沒收下錄音：'+out.error+'。');
  else if (out.error && out.gone) p('練唱小幫手斷線了，還沒分析：這次的錄音先留在這個頁面，接回後會自動補存並分析（先別關掉或重新整理這頁）。');
  else if (out.error) p('自動分析失敗：'+out.error+'。練唱小幫手可能停了，請再雙擊一次「開啟練唱調音器」。');
  else if (r && r.type === 'error') p('這次的錄音沒辦法分析' + (r.error ? '（'+r.error+'）' : '') + '。再唱一次試試看。');
  else if (r && r.type === 'empty') p('幾乎沒有錄到歌聲。檢查一下麥克風有沒有選對。');
  else if (r && r.type === 'test') p('這次聽起來像 1 分鐘測驗的長音，不是唱歌，所以沒有整首的建議。');
  else if (r && r.too_short) p('這次唱的音太少，沒辦法分析。唱完整一段再看結果。');
  else if (out.coach){
    const c = out.coach;
    // (b) 結構化完整教唱：直接展開核心重點、原因與流行歌練法步驟，不折疊藏起來
    if (c.focus){
      const titleInfo = avgTitleInfo(String(c.focus.title || (coachGray(c.focus.kind) ? '這次量不到，沒辦法說好或不好' : '')));
      const titleTxt = titleInfo.txt;
      const how = (c.focus.how || []).map(String).filter(Boolean);
      const doTxt = c.focus.do ? String(c.focus.do) : (how[0] || '');
      const steps = how.filter(h => h !== doTxt);
      if (coachGray(c.focus.kind)){
        const nb = el('div', 'card cm');
        if (titleTxt) nb.appendChild(el('b', null, titleTxt));
        if (c.focus.why) nb.appendChild(el('p', 'tc-why', String(c.focus.why)));
        if (doTxt) nb.appendChild(el('p', 'focusDo', doTxt));
        tc.appendChild(nb);
      } else {
        if (titleTxt) tc.appendChild(ICO.set(el('div', 'focusBig'), 'target', titleTxt));
        if (titleInfo.k != null){   // 標題點名第 N 句：一鍵把下面的音高圖與「我這次唱的」播放條帶到那一句（12-18 驗收2：標題說 12、播放條卻在 3）
          const jb = btn('看第 ' + (titleInfo.k + 1) + ' 句（音高圖＋聽我唱的）', () => onLineClick(titleInfo.k), 'worstJumpBtn');
          jb.title = '跳到這一句：看音高圖、聽我唱的'; tc.appendChild(jb);
        }
        if (c.focus.why){
          const secWhy = el('div', 'tc-sec');
          secWhy.appendChild(el('div', 'tc-sec-hd', '原因'));
          secWhy.appendChild(el('p', 'tc-why', String(c.focus.why)));
          tc.appendChild(secWhy);
        }
        if (doTxt || steps.length){
          const secHow = el('div', 'tc-sec');
          secHow.appendChild(el('div', 'tc-sec-hd', '流行歌怎麼練'));
          if (doTxt) secHow.appendChild(el('p', 'focusDo', doTxt));
          if (steps.length){
            const ol = el('ol', 'tc-how');
            steps.forEach(h => ol.appendChild(el('li', null, h)));
            secHow.appendChild(ol);
          }
          tc.appendChild(secHow);
        }
      }
      // 數字（音分、比例…）一律收進「看詳細數字」
      (Array.isArray(c.focus.detail) ? c.focus.detail : (c.focus.detail ? [c.focus.detail] : [])).forEach(d => addDetP(String(d)));
    }
    // 同一類問題的句子一起列（「這 3 句都是…」），預設折疊
    const lg = Array.isArray(c.line_groups) ? c.line_groups.filter(g0 => g0 && Array.isArray(g0.lines) && g0.lines.length) : [];
    if (lg.length){
      const gd = el('details', 'tc-groups');
      gd.appendChild(el('summary', null, '▸ 其他句子的問題（' + lg.length + ' 類）'));
      lg.forEach(g0 => {
        const ks = (Array.isArray(g0.t0s) && g0.t0s.length === g0.lines.length ? g0.t0s.map(t => lineOfT(t)) : g0.lines).map((k, i) => k >= 0 ? k : g0.lines[i]);
        const box = el('div', 'tc-group');
        box.appendChild(el('b', null, String(g0.issue || '') + '（' + ks.length + ' 句：' + ks.map(k => '第 ' + (k + 1) + ' 句').join('、') + '）'));
        if (g0.drill) box.appendChild(el('p', 'small', '練法：' + String(g0.drill)));
        gd.appendChild(box);
      });
      tc.appendChild(gd);
    }
    const q = (r && r.quality) || (ktv.viewing && ktv.viewing.quality);
    if (q && q.label && q.label !== '乾淨') addDetP('⚠ 這次標「' + q.label + '」：' + (q.detail ? String(q.detail) : q.curve === false ? '收到的大多不是你的聲音，數字不畫進進步曲線、也不跟其他次比。' : '數字只供參考，不跟戴耳機的那幾次比。'));
    if (c.better && c.better.length) addDetP('比上次好：' + c.better.join('；'));
    if (c.note) addDetP(c.note);
    if (Array.isArray(c.others) && c.others.length){
      c.others.forEach(o => {
        const txt = typeof o === 'string' ? o : (o && (o.title || o.text || o.do) ? [o.title, o.do || o.text].filter(Boolean).join('：') : '');
        if (txt) addDetP('其他觀察：' + txt);
      });
    }
    { const tl = transposeLine(refOf(out)); if (tl) addDetP(tl + '（逐句的在音上是移回去之後算的）'); }
    if (r && r.type === 'song'){
      const pv = out.previous, st0 = out.start, tb = el('table','cmp'), tr0 = el('tr'); ['','這次','上次','起點'].forEach(h=>tr0.appendChild(el('th',null,h))); tb.appendChild(tr0);
      if ([r, pv, st0].some(h => inTuneOf(h) != null)){ const row = el('tr'); row.appendChild(el('td', null, '整首音準（在音上）')); [r,pv,st0].forEach(h => row.appendChild(el('td', null, pctTxt(inTuneOf(h))))); tb.appendChild(row); }
      for (const [lab,k,f] of [['起音乾脆度','slide_in_frac',v=>pctTxt(Math.max(0,Math.min(1,1-v)))],['句尾收音穩度','fall_frac',v=>pctTxt(Math.max(0,Math.min(1,1-v)))],['音高穩定度','local_dev',v=>pctTxt(Math.max(0,Math.min(1,1-v/40)))],['最長的音（秒）','longest_note',v=>String(v)]]){ const row = el('tr'); row.appendChild(el('td',null,lab)); [r,pv,st0].forEach(h=>row.appendChild(el('td',null,h && h[k]!=null ? f(h[k]) : '–'))); tb.appendChild(row); }
      addDet(tb); if (r.duration && r.duration < 45) addDetP('這次比較短，數字僅供參考。');
    }
    const vq = (r && r.vocal) || (ktv.viewing && ktv.viewing.vocal);
    if (vq && Array.isArray(vq.items) && vq.items.length){
      const vc = el('div', 'vqCard');
      const vh = el('div', 'vqHead');
      vh.appendChild(el('span', 'vqTitle', '發聲與音色體檢'));
      const qNow = (r && r.quality) || (ktv.viewing && ktv.viewing.quality);
      if (qNow && qNow.label && qNow.label !== '乾淨'){
        vh.appendChild(el('span', 'vqWarn', '外放／混音僅供參考，戴耳機最準'));
      }
      vc.appendChild(vh);
      // 驗收第三批第 3 項：量不到音準（歌聲太短、老師說量不到）時，體檢不下紅／橘字判斷，只留一句
      const fk = c && c.focus && c.focus.kind, vs = r && isNum(r.voiced_s) ? r.voiced_s : null;
      if (fk === 'cant_measure' || fk === 'short' || (vs != null && vs < 20)){
        vc.appendChild(el('p', 'vqTip', '這次聲音太短' + (vs != null ? '（約 ' + vs + ' 秒）' : '') + '，體檢不準，先不判斷。'));
        tc.appendChild(vc);
      } else {
      const vg = el('div', 'vqGrid');
      vq.items.forEach(it => {
        const box = el('div', 'vqItem');
        box.appendChild(el('div', 'vqName', String(it.name || '')));
        const rw = el('div', 'vqRow');
        rw.appendChild(el('span', 'vqLbl ' + (it.status || 'good'), String(it.label || '')));
        if (it.detail) addDetP(String(it.name || '') + '：' + String(it.detail));   // 新版：數字放詳細
        else if (it.val) rw.appendChild(el('span', 'vqVal', String(it.val)));   // 舊紀錄沒有 detail：照舊顯示數字
        box.appendChild(rw);
        vg.appendChild(box);
      });
      vc.appendChild(vg);
      if (vq.tip) vc.appendChild(el('p', 'vqTip', '老師發聲建議：' + String(vq.tip)));
      if (vq.detail) addDetP(String(vq.detail));
      tc.appendChild(vc);
      }
    }
  }
  if (live && !live.refUsed && !live.solo && live.rows.length) addDetP(NOREF_NOTE);
  if (detBox.childNodes.length){
    const det = el('details', 'tc-details');
    det.appendChild(el('summary', null, '▸ 看詳細數字'));
    det.appendChild(detBox);
    tc.appendChild(det);
  }
  // done card after the confirming take
  if (!ktv.viewing && s && s.step === 3 && s.takes >= 2 && out && !out.error && okEntry(r) && !(out.coach && out.coach.focus && coachGray(out.coach.focus.kind))){
    const m = songMap(), nxt = ktv.lines.findIndex((t,k) => m[k] !== 'learned');
    const st0 = out.start || {};
    let txt = '今天練完了 🎉 今天學會 '+((s.learnedLines || []).length)+' 句';
    if (r.slide_in_frac != null && st0.slide_in_frac != null) txt += '；開口滑上去 '+pctTxt(st0.slide_in_frac)+' → '+pctTxt(r.slide_in_frac);
    txt += '。'; if (nxt >= 0) txt += '明天從「'+ktv.lines[nxt].slice(0, 6)+'…」開始。';
    const done = el('div', 'card'); done.style.borderColor = 'var(--good)'; done.appendChild(el('b', null, txt)); tc.appendChild(done);
  }
  renderRefCard(); renderNumCard();
}
function renderNumCard(){ const b = $('numCard'); b.textContent = ''; if (ui.numEl) b.appendChild(ui.numEl); renderCaps(); }
// =====================================================================
// 跟原唱比的六項（小幫手回傳的 result.ref；舊練習、沒有標準音、清唱、對不起來就沒有，這張卡片就不出現）
// =====================================================================
function refOf(out){ const r = out && !out.error && out.result; return r && r.ref && typeof r.ref === 'object' ? r.ref : null; }
function inTuneOf(h){ if (!h) return null; if (isNum(h.in_tune) && !(h.ref && (h.ref.comparable === false || h.ref.quality === 'unverified'))) return h.in_tune; return h.ref && h.ref.comparable !== false && isNum(h.ref.in_tune) ? h.ref.in_tune : null; }
// 進步曲線「整首音準」的點：整首的 → {v, part:false}；只因為「只唱一段」（覆蓋率不足）不可比的 → {v, part:true}（空心、不連線）；
// 外放、清唱等其他原因 → null（照舊不畫）
function inTunePoint(h){
  const v = inTuneOf(h); if (v != null) return {v, part: false};
  const r = h && h.ref; if (!r || r.comparable !== false || !isNum(r.in_tune)) return null;
  const why = Array.isArray(r.not_comparable) ? r.not_comparable : [];
  return why.length && why.every(k => k === 'partial') ? {v: r.in_tune, part: true} : null;
}
const NC_TXT = {leak: '外放的原唱收進來太多，數字可能偏高', partial: '只唱了這首的一部分', solo: '清唱，時間只能大概對',
  rough: '跟原唱只對得大概', unchecked: '這段錄音的位置只能大概確認', unverified: '照頁面的時間比、沒辦法確認時間有對準',
  transposed: '整首唱高或唱低了幾個半音（照原調比不準）', few: '可以比的音不到 30 個'};
// E4：不進曲線的原因（白話）；不認得的代號不列
function ncTxt(why){ return (Array.isArray(why) ? why : []).map(k => NC_TXT[k]).filter(Boolean).join('、'); }
// E4：逐句「在音上」要註明的條件（照頁面時間比／移回原調後算）
function refNote(ref){
  if (!ref || typeof ref !== 'object') return '';
  const a = [];
  if (ref.quality === 'unverified') a.push('照頁面的時間比，只供參考');
  if (isNum(ref.transposed) && ref.transposed !== 0) a.push('逐句的在音上是把你的音移回原調之後算的');
  return a.join('；');
}
// E4：整首唱高／唱低的一行（ref.transposed 負＝唱低幾個半音）
function transposeLine(ref){
  const t = ref && ref.transposed; if (!isNum(t) || t === 0) return '';
  return '你整首唱' + (t < 0 ? '低' : '高') + '約 ' + Math.abs(t) + ' 個半音' + (isNum(ref.in_tune_shifted) ? '（移回去後在音上 ' + pctTxt(ref.in_tune_shifted) + '）' : '') + '。';
}
// E4：老師卡用中性灰色的情況（量不到、錄太短）
const coachGray = k => k === 'cant_measure' || k === 'short';
// 大字百分比不顯示的情況：小幫手說 headline=false（新紀錄），或老師焦點是「量不到／不算數」那幾類（舊紀錄沒有 headline 欄位）
const COACH_NO_HEADLINE = ['cant_measure', 'short', 'leak', 'orig_test', 'transposed', 'unverified', 'rough', 'solo', 'pitch_noref'];
function coachNoHeadline(out){
  const c = out && out.coach; if (!c) return '';
  const k = c.focus && c.focus.kind ? String(c.focus.kind) : '';
  if (c.metric && c.metric.headline === false) return String(c.metric.no_headline || k || 'none');
  return COACH_NO_HEADLINE.includes(k) ? k : '';
}
// E4：比不了的原因：小幫手有 text 就照它說，沒有才用代號補
const FAIL_TXT = {short: '錄音太短', no_melody_file: '這首還沒有標準音', no_melody: '這首還沒有標準音', error: '分析時出了錯', too_short: '錄音太短', few_notes: '可以比的音太少', no_match: '對不到原唱的位置', leak_all: '收到的大多是原唱'};
function failTxt(f){ return !f || typeof f !== 'object' ? '' : (f.text ? String(f.text) : (FAIL_TXT[f.reason] || '')); }
// E4：外放猜測：分數 ≥0.5、而且紀錄還沒標品質的，列表標「可能外放」
function maybeLeak(h){ const q = h && h.quality; return !!(h && isNum(h.speaker_guess) && h.speaker_guess >= 0.5 && !(q && typeof q === 'object' && q.label)); }
// E4：每句地圖的起音說明（server onset：rounds、last_c）
function onsetTxt(o){
  if (!o || !isNum(o.rounds) || o.rounds <= 0) return '';
  const c = o.last_c;
  return '起音 ' + o.rounds + ' 次' + (isNum(c) ? '，最近 ' + (Math.abs(c) < 10 ? '幾乎剛好' : (c < 0 ? '低 ' : '高 ') + Math.abs(c) + ' 音分') : '');
}
// 小幫手給的句子一律用「開始時間 t0」對回頁面自己的句子（歌詞版本換過時句號可能不一樣）；規則跟 remapNotes 一樣
function lineOfT(t){
  const T = ktv.times; if (!T || !isNum(t)) return -1;
  for (let j = 0; j < T.length; j++) if (Math.abs(T[j] - t) < 0.06) return j;
  let k = -1; for (let j = 0; j < T.length; j++){ if (T[j] - 0.3 <= t) k = j; else break; }
  return k;
}
function refLineInfo(ref, x){
  const line = x && typeof x === 'object' ? x.line : x;
  const L = ref && Array.isArray(ref.lines) ? ref.lines.find(l => l && l.line === line) : null;
  return L || (x && typeof x === 'object' ? x : {});
}
function refLineIdx(ref, x){   // x：小幫手的句號，或 {line, t0}
  if (x == null) return -1;
  const L = refLineInfo(ref, x);
  if (isNum(L.t0)) return lineOfT(L.t0);
  const n = x && typeof x === 'object' ? x.line : x;
  return Number.isInteger(n) && n >= 0 && n < ktv.lines.length ? n : -1;   // 只有句號（沒有 t0）：當成頁面的句號
}
// 老師建議的 focus.lines：小幫手給的是每句的開始時間 t0（歌詞秒），不是句號；也接受 {line, t0}
function focusLine(ref, x){
  if (x && typeof x === 'object') return refLineIdx(ref, x);
  return isNum(x) ? lineOfT(x) : -1;
}
function lineChip(k, note, lookOnly){   // lookOnly：跟原唱比的六格裡只「點了看那句的圖」，不帶「🔁 練」（要練的只看「今天練這幾句」）
  if (k == null || k < 0 || k >= ktv.lines.length) return el('span', 'small', '（有一句對不到現在的歌詞）');
  const w = el('span', 'lchip'), txt = ktv.lines[k] || '';
  const b = btn('第 '+(k+1)+' 句' + (txt ? '「' + (txt.length > 8 ? txt.slice(0, 8) + '…' : txt) + '」' : ''), () => onLineClick(k), 'lc-go');
  b.title = '看這一句的音高圖'; w.appendChild(b);
  if (note) w.appendChild(el('span', 'small', note));
  if (ktv.times && !lookOnly){ const d = ibtn('repeat', '練', () => enterDrill(k)); d.title = '直接練這一句'; w.appendChild(d); }
  return w;
}
// 偏差（音分）換成白話：100 音分＝1 個半音
function semisTxt(c){ const q = Math.round(Math.abs(c) / 25) / 4; return q <= 0.25 ? '約 1/4 個半音' : q === 0.5 ? '約半個半音' : q === 0.75 ? '約 3/4 個半音' : '約 ' + (Math.round(q * 2) / 2) + ' 個半音'; }
function biasTxt(c){
  if (!isNum(c)) return '';
  const a = Math.abs(c), dir = c < 0 ? '偏低' : '偏高';
  if (a < 15) return '沒有固定偏高或偏低';   // 只是「平均」不偏；在音上幾 % 另外看（不要說「很準」）
  if (a < 30) return dir + '一點點';
  if (a < 60) return dir + '一點（' + semisTxt(c) + '）';
  return '明顯' + dir + '（' + semisTxt(c) + '）';
}
// 總評「整體偏低（低了一點點）」只是整首的平均，旁邊某一句卻差約 2 個半音，看起來互相矛盾（12-18 評審）
// → 寫清楚這是平均；找得到差最多的那一句就一起說（舊紀錄的標題也在顯示時改寫）
function worstOffLine(dir){
  let best = null;
  (ktv.stats || []).forEach((s, k) => {
    if (!s || s.heard < 30) return;
    const d = diagnoseLine(k);
    if (!d || d.type !== dir || !d.whole || !isNum(d.cents)) return;
    if (!best || Math.abs(d.cents) > Math.abs(best.cents)) best = {k, cents: d.cents};
  });
  return best && Math.abs(best.cents) >= 70 ? best : null;
}
function avgTitleInfo(title){   // {txt: 顯示的標題, k: 標題點名的「差最多」那一句（沒有就 null）}
  const m = /^整體(?:唱得|平均)(偏高|偏低)（(?:高|低)了(.+)）$/.exec(title);
  if (!m) return {txt: title, k: null};
  const dir = m[1] === '偏低' ? 'low' : 'high', small = /一點點|不到半個音/.test(m[2]);
  const avg = '整體平均' + (small ? '只' : '') + m[1] + m[2];
  let w = null; try { w = worstOffLine(dir); } catch (e) { w = null; }
  return w ? {txt: avg + '，但第 ' + (w.k + 1) + ' 句差最多（' + semisTxt(w.cents) + '）', k: w.k} : {txt: avg + '（各句不一定一樣）', k: null};
}
function avgTitleTxt(title){ return avgTitleInfo(title).txt; }
// 手機工具列一行橫滑：右邊還有東西就淡出右緣（只換遮罩，不改尺寸），看得出「還能滑」而不是被切掉（12-18 評審）
function barFadeInit(){
  const mark = bar => { const more = bar.scrollWidth - bar.clientWidth - bar.scrollLeft > 4; if (bar.classList.contains('moreR') !== more) bar.classList.toggle('moreR', more); };
  for (const id of ['lmSingRecBar', 'songJumpBar']){
    const bar = document.getElementById(id); if (!bar || bar._fade) continue; bar._fade = true;
    const f = () => mark(bar);
    bar.addEventListener('scroll', f, {passive: true});
    if (window.ResizeObserver) new ResizeObserver(f).observe(bar);
    if (window.MutationObserver) new MutationObserver(f).observe(bar, {childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class']});
    f();
  }
}
const msTxt = ms => (Math.round(Math.abs(ms) / 10) * 10) + ' 毫秒';
function renderRefCard(){
  const box = $('refCard'); if (!box) return; box.textContent = '';
  const out = ktv.lastOut, ref = refOf(out), rr = out && !out.error && out.result;
  ui.refCap = null;
  if (!ref){
    const fail = rr && rr.ref_fail && typeof rr.ref_fail === 'object' ? rr.ref_fail : null;   // 分析 B：為什麼比不了
    if (failTxt(fail)){ box.appendChild(el('h3', null, '跟原唱比（這次）')); box.appendChild(el('p', null, '這次沒辦法跟原唱比：' + failTxt(fail))); ui.refCap = '跟原唱比：這次比不了'; }
    renderCaps(); return;
  }
  const rough = ref.quality === 'rough', partOnly = ref.scope === 'lines', unv = ref.quality === 'unverified';
  const pv = out.previous, s0 = out.start;
  box.appendChild(el('h3', null, '跟原唱比（這次' + (partOnly ? '，只看這幾句' : '') + '）'));
  { const p0 = inTuneOf(pv);
    const nh0 = coachNoHeadline(ktv.lastOut);
    ui.refCap = rough ? '跟原唱比（這次只對得大概）' : (nh0 === 'cant_measure' || nh0 === 'short') ? '跟原唱比：這次量不到' : (isNum(ref.in_tune) ? '跟原唱比' + (partOnly ? '（只看這幾句）' : '') + '：在音上 ' + pctTxt(ref.in_tune) + (unv ? '（只供參考）' : p0 != null && !partOnly ? '（上次 ' + pctTxt(p0) + '）' : '') : '跟原唱比'); }
  if (unv) box.appendChild(el('p', 'small', '⚠ 這次是照頁面的時間比，沒辦法另外確認時間有沒有對準，數字只供參考：不畫進進步曲線、不跟其他次比。逐句的結果可以拿來挑要練的句子。'));
  { const tl = transposeLine(ref); if (tl) box.appendChild(el('p', 'small', tl + '下面逐句的在音上是把你的音移回原調之後算的。')); }
  if (rough) box.appendChild(el('p', 'small', '這次錄音跟原唱只對得「大概」，所以不給整首的百分比，只看哪幾句比較不準。'));
  if (!isNum(ref.in_tune) && ref.comparable === false){   // 例如大多是原唱：不畫六格（全是「量不到」只會讓人誤會），只說原因
    const why = ncTxt(ref.not_comparable), vq = ktv.viewing && ktv.viewing.quality;
    box.appendChild(el('p', 'small', '這次沒辦法跟原唱比' + (why ? '：' + why : '') + '。' + (vq && vq.detail ? vq.detail : (ktv.viewing && ktv.viewing.note ? ktv.viewing.note : '')) + '（不畫進進步曲線）'));
    ui.refCap = '跟原唱比：這次不能比'; renderCaps();
    return;
  }
  box.appendChild(el('p', 'small', '只算標準音有把握的音（實心框），每個音只看中段，跟原唱實際唱的音高比；差不到半個半音（±50 音分）算在音上。數字是這首歌要超越的起點，不是分數。'));
  const grid = el('div', 'refgrid'); box.appendChild(grid);
  const tile = title => { const d = el('div', 'rtile'); d.appendChild(el('h4', null, title)); grid.appendChild(d); return d; };
  const na = (d, why) => d.appendChild(el('div', 'na', '這次量不到' + (why ? '（' + why + '）' : '')));
  const chips = (d, arr, note, max) => {
    const list = el('div', 'lchips'), seen = new Set();
    for (const x of arr || []){ const k = refLineIdx(ref, x); if (k < 0 || seen.has(k)) continue; /* 對不到現在歌詞的句子就不列 */ if (seen.size >= (max || 3)) break; seen.add(k); list.appendChild(lineChip(k, note(refLineInfo(ref, x)), true)); }
    d.appendChild(list); return seen.size;
  };

  // 1. 整首音準（片段：這幾句的音準；對得大概：不給百分比）
  { const d = tile(partOnly ? '這幾句的音準' : '整首音準');
    const nh = coachNoHeadline(ktv.lastOut);
    if (rough) na(d, '這次只對得大概，不給百分比');
    else if (nh === 'cant_measure' || nh === 'short') na(d, '歌聲太弱或沒有固定音高，不給百分比');
    else if (isNum(ref.in_tune)){
      d.appendChild(el('div', 'big', '在音上 ' + pctTxt(ref.in_tune)));
      if (unv) d.appendChild(el('div', 'small', '照頁面的時間比，只供參考'));
      const cmp = [], p = inTuneOf(pv), s = inTuneOf(s0), nc = ref.comparable === false;
      if (nc) d.appendChild(el('div', 'small', '這次不畫進進步曲線：' + (ncTxt(ref.not_comparable) || '這次的數字不能跟整首比') + '。'));
      if (s != null && s0 && !(pv && pv.file === s0.file)) cmp.push('起點 ' + pctTxt(s));
      if (p != null) cmp.push('上次 ' + pctTxt(p));
      if (cmp.length && !nc) d.appendChild(el('div', null, cmp.join('　') + '　→　這次 ' + pctTxt(ref.in_tune)));
      const al = ref.align || {};
      d.appendChild(el('div', 'small', '比了 ' + (isNum(ref.n_notes) ? ref.n_notes : '–') + ' 個音' + (al.method === 'auto' ? '；這次沒有對時資料，用旋律自動對齊，可能差一點' : '')));
    } else na(d, '可以比的音太少');
  }
  // 2. 最不準的幾句
  { const d = tile('最不準的幾句');
    const ws = Array.isArray(ref.worst_lines) ? ref.worst_lines : [];
    if (ws.length){
      const hint = d.appendChild(el('div', 'small', '點句子看那句的音高圖'));
      if (!chips(d, ws, L => isNum(L.in_tune) ? '在音上 ' + pctTxt(L.in_tune) : '', 3)){ hint.remove(); d.lastChild.remove(); na(d, '對不到現在載入的歌詞'); }
      else if (refNote(ref)) d.appendChild(el('div', 'small', '（' + refNote(ref) + '）'));
    } else na(d, '每句可以比的音太少');
  }
  // 3. 低／中／高音區
  { const d = tile('低音・中音・高音');
    const rg = Array.isArray(ref.register) ? ref.register.filter(g => g && typeof g === 'object') : [];
    if (rg.some(g => isNum(g.in_tune))){
      for (const g of rg){
        const row = el('div', 'regrow'), ok = isNum(g.in_tune) && !(isNum(g.n) && g.n < 5);
        row.appendChild(el('b', null, g.name || ''));
        if (Array.isArray(g.range) && g.range.length === 2 && isNum(g.range[0]) && isNum(g.range[1])) row.appendChild(el('span', 'small', name(g.range[0]) + '–' + name(g.range[1])));
        row.appendChild(el('span', null, ok ? '在音上 ' + pctTxt(g.in_tune) + (isNum(g.bias_c) ? '・' + biasTxt(g.bias_c) : '') : '量不到（音太少）'));
        d.appendChild(row);
      }
      d.appendChild(el('div', 'small', '「偏低／偏高」是那個音區平均差多少，100 音分＝1 個半音。'));
    } else na(d);
  }
  // 4. 節奏
  { const d = tile('節奏（每個字開口的時間）');
    const R = ref.rhythm && typeof ref.rhythm === 'object' ? ref.rhythm : {};
    if (ref.solo) na(d, '清唱的速度是自己的，不跟原唱比時間');
    else if (isNum(R.median_ms) && !(isNum(R.n) && R.n < 8)){
      const m = R.median_ms, a = Math.abs(m);
      // 整體數字含頁面的延遲補償誤差（常常差幾十毫秒），差不到 0.1 秒都當成準時，不要嚇人
      d.appendChild(el('div', 'big', a < 100 ? '整體跟原唱差不多準時' : (m > 0 ? '整體可能有點拖拍' : '整體可能有點搶拍')));
      d.appendChild(el('div', null, a < 100 ? '整體差約 ' + msTxt(a) + '（0.1 秒內，算準時）' : '整體比原唱' + (m > 0 ? '晚' : '早') + '約 ' + msTxt(a)));
      // 逐句：有 onset_rel_ms（跟你自己整首的平均比，扣掉延遲）就用它，比較可靠
      const nt = L => { const v = isNum(L.onset_rel_ms) ? L.onset_rel_ms : L.onset_ms, rel = isNum(L.onset_rel_ms);
        return !isNum(v) ? '' : (Math.abs(v) < 10 ? '跟平常差不多' : (rel ? '比你平常' : '比原唱') + (v > 0 ? '晚 ' : '早 ') + msTxt(v)); };
      const ok = a => Array.isArray(a) && a.some(x => refLineIdx(ref, x) >= 0);   // 至少一句對得到現在的歌詞才列標題
      if (ok(R.early_lines)){ d.appendChild(el('div', 'small', '比較搶的句子：')); chips(d, R.early_lines, nt, 2); }
      if (ok(R.late_lines)){ d.appendChild(el('div', 'small', '比較拖的句子：')); chips(d, R.late_lines, nt, 2); }
      d.appendChild(el('div', 'small', '整體的數字會受 ⚙「聲音延遲補償」設定影響，看「哪幾句比較搶／比較拖」比較可靠。'));
    } else na(d, '開口清楚的字太少');
  }
  // 5. 氣長
  { const d = tile('氣長（句子有沒有唱完）');
    const B = ref.breath && typeof ref.breath === 'object' ? ref.breath : {};
    const cut = Array.isArray(B.cut_lines) ? B.cut_lines : null;
    if (ref.solo) na(d, '清唱的速度是自己的，不跟原唱比時間');
    else if (!isNum(B.longest_you) && !(cut && cut.length)) na(d);   // 什麼都沒量到，不要說「每一句都唱完了」
    else {
      if (cut){
        d.appendChild(el('div', 'big', cut.length ? '有 ' + cut.length + ' 句比原唱早停' : '每一句都唱完了'));
        if (cut.length){ const n = chips(d, cut, L => isNum(L.cut_s) && L.cut_s > 0 ? '早 ' + L.cut_s.toFixed(1) + ' 秒停' : '', 4); if (cut.length > n) d.appendChild(el('div', 'small', '還有 ' + (cut.length - n) + ' 句')); }
      }
      if (isNum(B.longest_you)) d.appendChild(el('div', null, '一口氣最長：你 ' + B.longest_you.toFixed(1) + ' 秒'));
      d.appendChild(el('div', 'small', '比原唱那句結束早 0.5 秒以上就停下來，算早停。原唱句尾常常很小聲、量不太到，這一項先參考就好。'));
    }
  }
  // 6. 開口滑上去（原唱自己有滑上去的字不算）
  { const d = tile('開口從下面滑上去（跟原唱同一個地方比）');
    const S = ref.slide_in_vs_orig && typeof ref.slide_in_vs_orig === 'object' ? ref.slide_in_vs_orig : {};
    const O = ref.onset && typeof ref.onset === 'object' ? ref.onset : null;   // 分析 B：每個開口跟原唱同一處比
    if (O && isNum(O.n) && O.n >= 8 && isNum(O.extra_c)){
      d.appendChild(el('div', 'big', O.extra_c <= -15 ? '開口比原唱低 ' + semisTxt(O.extra_c) : (O.extra_c >= 15 ? '開口比原唱高 ' + semisTxt(O.extra_c) : '開口跟原唱差不多')));
      d.appendChild(el('div', null, '比原唱滑得深的地方：' + (O.count || 0) + '／' + O.n + ' 處'));
      if (Array.isArray(O.lines) && O.lines.length) chips(d, O.lines, () => '', 3);
      d.appendChild(el('div', 'small', '原唱自己帶上來的地方已經一起比過：原唱有滑、你滑得一樣深就不算。目標是跟原唱一樣淺，不是完全不滑。'));
    } else if (isNum(S.frac) && !(isNum(S.n) && S.n < 3)){
      d.appendChild(el('div', 'big', pctTxt(S.frac) + (isNum(S.count) && isNum(S.n) ? '（' + S.count + '／' + S.n + ' 句）' : '')));
      const pS = pv && pv.ref && pv.ref.slide_in_vs_orig;
      if (pS && isNum(pS.frac)) d.appendChild(el('div', null, '上次 ' + pctTxt(pS.frac) + '　→　這次 ' + pctTxt(S.frac)));
      d.appendChild(el('div', 'small', '原唱標了 ╱（滑上去）的字已經扣掉；但原唱很快的帶音不一定標得出來，先聽原唱這幾句：原唱是直接落在音上的，才照這個練。'));
    } else na(d, '可以比的句首太少');
  }
}
// E2：整頁只留一份「今天練這幾句」：老師（小幫手）挑的為準；分析還沒回來、沒有，才用網頁邊唱邊挑的。主按鈕、下一句都照這一份
function workLines(){
  const out = ktv.lastOut, c = out && !out.error && out.coach, live = ktv.live;
  // 驗收第三批第 2 項：這次沒唱到的句子（跳前奏前、結束後、跳句缺口）不排進「今天練這幾句」
  const ok = k => Number.isInteger(k) && k >= 0 && k < ktv.lines.length && !lineSilent(k) && !allLineNotSung(k) && !lineCutOff(k);
  if (ktv.times && c && c.focus && c.focus.kind !== 'cant_measure' && c.focus.kind !== 'short' && Array.isArray(c.focus.lines) && c.focus.lines.length){
    const ref = refOf(out), seen = [];
    for (const x of c.focus.lines){ const k = focusLine(ref, x); if (ok(k) && !seen.includes(k)) seen.push(k); if (seen.length >= 3) break; }   // 對不到現在歌詞的句子就不列
    if (seen.length) return {lines: seen, src: 'coach'};
  }
  return {lines: (live && live.cards ? live.cards : []).filter(ok), src: 'live'};
}
// E3（RE2 M4）：這次的逐句結果不可信（混到原唱、量不到、外放標成不算）→ 不排「今天練這幾句」
function takeUnreliable(){
  const out = ktv.lastOut, c = out && !out.error && out.coach, r = out && !out.error && out.result, vw = ktv.viewing;
  if (c && c.focus && (c.focus.kind === 'leak' || c.focus.kind === 'cant_measure')) return c.focus.kind;
  if (vw && vw.quality && vw.quality.curve === false) return 'quality';
  if (r && typeof r === 'object' && notScored(r)) return 'quality';
  return null;
}
// 超出你音域的句子（/api/fit 的 out_lines）：不排進「先練」
const lineOut = k => !!(ktv.fitOut && ktv.fitOut.has(k));
// 這一句在小幫手的單句紀錄（或今天這輪）已經學會了
function lineLearned(k){
  const L = ktv.drillLog && ktv.drillLog[k]; if (L && L.done) return true;
  const m = ktv.dmap && ktv.dmap.byLine && ktv.dmap.byLine[k]; return !!(m && m.status === 'learned');
}
// 全頁用的「今天練這幾句」：workLines 再扣掉不可信、超出音域的
function workList(){
  if (takeUnreliable()) return {lines: [], src: 'none'};
  const W = workLines(); return {lines: W.lines.filter(k => !lineOut(k)), src: W.src};
}
// E5（RE3 M1／N12）：「今天練這幾句」的標題（純函式）。analyzed＝老師（小幫手）已經聽完回來了
function cardsHeadTxt(n, src, viewing, analyzed){
  return '今天練這 ' + n + ' 句' + (src === 'coach' ? '（老師挑的）' : viewing ? '（照那次唱的挑）' : analyzed ? '（照這次唱的挑）' : '（照這次唱的先挑，老師聽完可能會換）');
}
// E5（RE3 N2）：這次有沒有唱到歌詞（純函式）。sync＝[錄音秒, 影片秒]；歌詞秒＝影片秒 − offset；到第一句開始前 0.5 秒才算
function takeReachedLyrics(sync, offset, times){
  if (!Array.isArray(times) || !times.length || !isFinite(times[0])) return true;   // 沒有歌詞時間（清唱等）不管
  if (!Array.isArray(sync) || !sync.length) return false;
  const O = +offset || 0, t0 = times[0] - 0.5;
  return sync.some(p => p && isFinite(p[1]) && p[1] - O >= t0);
}
// E5（RE3 M3）：每週重測有沒有唱完（純函式）。rt＝{end: 自動停的影片秒, paused}；sync 最後一點＝結束時的影片秒
// 離自動停還差 3 秒以上（Esc／結束鈕提早停）或中途暫停過 → 不算
// E7（RE4 N5）：不算重測時的說明（純函式）
function retestMissMsg(paused){ return paused ? '中途暫停過，這次不算重測（重測要一次唱完）；錄音照樣存了。' : '這次沒唱完 8 句，不算重測；錄音照樣存了。想重測就從選歌畫面再按一次「每週重測」。'; }
function retestFinished(rt, sync){
  if (!rt || !isFinite(rt.end) || rt.paused) return false;
  const last = Array.isArray(sync) && sync.length ? sync[sync.length - 1] : null;
  const t = last && isFinite(last[1]) ? last[1] : null;
  return t != null && t >= rt.end - 3;
}
function renderCards(live, opts){
  opts = opts || {};
  // 分析回來時（ifChanged）：要練的句子和標題都沒變就不重畫，展開的卡片、捲動位置留著
  const analyzed = !!(ktv.lastOut && !ktv.lastOut.error);
  const ck = live && !live.past && !live.notStarted && live.rows.length ? JSON.stringify([workList(), takeUnreliable(), analyzed]) : String(live && (live.past ? 'past' : live.notStarted ? 'ns' : 'none'));
  if (opts.ifChanged && ck === ui.cardsKey) return;
  ui.cardsKey = ck;
  const box = $('cards'); box.textContent = ''; ui.rest = []; ui.lcDrillOwner = {};   // 卡片整批重畫：「哪張寫了練法」重新記
  const mb0 = $('moreBox'); if (mb0) mb0.textContent = '';
  if (live && live.notStarted){ box.appendChild(el('p','small', '這次還沒唱到歌詞（在前奏就結束了），所以沒有逐句結果。準備好了再唱一次。')); renderCaps(); return; }
  if (live && live.past){ box.appendChild(el('p','small', '這次是改版前唱的，當時沒有存逐句的結果。可以聽錄音、看上面的數字和老師的建議。')); renderCaps(); return; }
  if (!live || !live.rows.length){ box.appendChild(el('p','small', live && live.solo && !ktv.lines.length ? '清唱沒有歌詞，沒辦法逐句分析。' : '這次沒有收到足夠的聲音，沒辦法逐句分析。')); renderCaps(); return; }
  const W = workList(), bad = takeUnreliable();
  if (bad) box.appendChild(el('p', 'card cm', '這次的逐句結果不準，只供參考' + (bad === 'cant_measure' ? '（這次量不到）' : '（收到的大多不是你的聲音，或是外放）') + '。下方列出整首句子，點任一句即可展開音高圖，今天不排要練的句子。'));
  else if (!W.lines.length) box.appendChild(el('div','card', workLines().lines.length ? '老師挑的句子都超出你現在的音域，先不練；可以挑原調比較合適的歌。' : '每一句都很穩，不用練！可以到 ⚙ 把綠色帶調嚴一點，或升一階（把原唱音量調小）。'));
  else {
    const headTitle = ui.klineMode ? ('📉 套牢區（優先解套這 ' + W.lines.length + ' 句）') : cardsHeadTxt(W.lines.length, W.src, !!ktv.viewing, analyzed);
    box.appendChild(el('h3', 'cardsHead', headTitle));
    const pick = el('div', 'workPick');
    W.lines.forEach((k, i) => pick.appendChild(btn((i + 1) + '　第 ' + (k + 1) + ' 句', () => { const c = document.getElementById('card-' + k); if (c){ c.scrollIntoView({behavior: 'smooth', block: 'start'}); c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); } })));
    box.appendChild(pick);
    for (const k of W.lines) box.appendChild(lineCard(k));
  }
  // 整首其餘句子：預設直接顯示在 #cards 正下方，依診斷分 3 大類，每句極簡 1 行、點列原地展開 Canvas
  ui.rest = ktv.lines && ktv.lines.length
    ? ktv.lines.map((t, k) => String(t || '').trim() ? k : -1).filter(k => k >= 0 && !W.lines.includes(k))
    : live.rows.map(r => r.k).filter(k => !W.lines.includes(k));
  if (!ui.cap) ui.cap = {};
  if (ui.rest.length && ui.cap.more === undefined) ui.cap.more = true;
  if (ui.cap.more) fillMore();
  renderCaps();
}
// 唱完畫面「整首其他句子」分類（純函式）：need=需要加強、almost=差一點就穩、other=唱得很準／其他
// srv＝r 是老師（小幫手）的逐句數字：直接照 % 分（≥80% 跟小幫手「不算最不準」同一條線），不再混網頁當下的診斷
function classifyReviewLine(d, r, notSung, srv){
  if (notSung) return 'skip';
  if (srv) return r == null ? 'other' : r >= 0.8 ? 'other' : r >= 0.55 ? 'almost' : 'need';
  const t = d && d.type;
  if (t === 'good' || t === 'quiet' || t === 'uncertain') return 'other';
  if (t === 'line' || t === 'slide' || t === 'fall') return 'need';
  if (t === 'almost') return 'almost';
  if (t === 'low' || t === 'high') return d && d.mag !== '明顯' && r != null && r >= 0.55 ? 'almost' : 'need';
  if (t === 'late' || t === 'early') return 'almost';   // 音都對、只是慢／快：差一點
  if (t === 'shaky') return r != null && r >= 0.5 ? 'almost' : 'need';
  return r != null && r >= 0.55 ? 'almost' : 'need';
}
// 依診斷分 3 大類（純函式）：每類保持歌的順序，只回傳有句子的分類
function groupReviewLines(items){
  const buckets = {
    need:   {key: 'need',   icon: '🔴', label: '需要加強',       open: true,  items: []},
    almost: {key: 'almost', icon: '🟡', label: '差一點就穩',     open: true,  items: []},
    other:  {key: 'other',  icon: '🟢', label: '唱得很準／其他', open: false, items: []},
    skip:   {key: 'skip',   icon: '⚪', label: '這次沒唱到／沒唱完', open: false, items: []},
  };
  const sorted = (items || []).slice().sort((a, b) => a.k - b.k);
  for (const it of sorted){
    const key = classifyReviewLine(it.diag, it.r, !!(it.notSung || it.cut), !!it.srv);
    buckets[key].items.push(it);
  }
  const out = [buckets.need, buckets.almost, buckets.other, buckets.skip].filter(g => g.items.length > 0);
  if (out.length && !out.some(g => g.open)) out[0].open = true;
  return out;
}
// 第四批：這句只錄到前面一段（按結束、跳句把它切掉）＝「沒唱完」：不給 %、不排進要練的句子
function lineCutOff(k){
  if (allLineNotSung(k)) return false;
  const cv = ktv.take && ktv.take.sync && ktv.take.sync.length && ktv.times ? lineCoverage(k) : null;
  return cv != null && cv < 0.85;
}
// 第四批：逐句「在音上」只用一份來源。老師（小幫手）聽完、有逐句結果就全部用它（跟老師挑句同一份數字）；還沒回來才用網頁邊唱邊量的
function serverLineMap(){
  const ref = refOf(ktv.lastOut); if (!ref || !Array.isArray(ref.lines) || !ref.lines.length || !ktv.times) return null;
  if (ui._slmRef === ref) return ui._slm;
  const m = new Map();
  for (const L of ref.lines){
    if (!L || !isNum(L.in_tune) || !(L.n >= 3)) continue;   // 跟小幫手挑「最不準」一樣：至少 3 個能比的音
    const k = isNum(L.t0) ? lineOfT(L.t0) : L.line;
    if (Number.isInteger(k) && k >= 0 && !m.has(k)) m.set(k, L.in_tune);
  }
  ui._slmRef = ref; ui._slm = m; return m;
}
function lineRatio(k){
  const m = serverLineMap(); if (m) return m.has(k) ? m.get(k) : null;
  const s = ktv.stats && ktv.stats[k]; if (!s) return null;
  const v = lineOkN(k); return v.n >= 30 ? v.ok / v.n : null;   // 對好時間的數字（見 03 ALIGN）
}
function allLineNotSung(k){
  const ls = ktv.take && ktv.take.sync && ktv.take.sync.length && ktv.times ? lineSpan(k) : null;
  if (!ls) return false;
  if (songToRec(ls[0], {vt: ls[0]}) == null) return true;
  const cv = lineCoverage(k), s = ktv.stats && ktv.stats[k];
  return cv != null && cv < 0.6 && !(s && s.heard >= 30);   // 只錄到一部分、但那部分真的有唱（量得到）＝照常算
}
// 這一句（影片時間）有多少比例在這次錄音的播放範圍裡（0–1）；沒有對照表＝null。跳前奏前、按結束後、跳句的缺口都不算
function lineCoverage(k){
  const segs = takeSegs(); if (!segs.length || !ktv.times) return null;
  const [a, b] = lineSpan(k); if (!(isFinite(a) && isFinite(b) && b > a)) return null;
  const iv = segs.map(g => [g.k * g.r0 + g.c, g.k * g.r1 + g.c]).sort((x, y) => x[0] - y[0]);
  let cov = 0, cur = null;
  for (const [x0, x1] of iv){
    const lo = Math.max(a, x0), hi = Math.min(b, x1); if (hi <= lo) continue;
    if (cur && lo <= cur[1]) cur[1] = Math.max(cur[1], hi); else { if (cur) cov += cur[1] - cur[0]; cur = [lo, hi]; }
  }
  if (cur) cov += cur[1] - cur[0];
  return cov / (b - a);
}
function toggleAllRow(item, k){
  if (!item) return false;
  const exp = item.querySelector('.allExpand'), main = item.querySelector('.allRowMain');
  if (!exp) return false;
  const opening = exp.hidden;
  if (opening){
    const dup = document.getElementById('card-' + k);
    if (dup && !exp.contains(dup)) dup.remove();
    exp.textContent = '';
    exp.appendChild(lineCard(k));
    exp.hidden = false;
    item.classList.add('open');
    if (main) main.setAttribute('aria-expanded', 'true');
  } else {
    exp.hidden = true;
    exp.textContent = '';
    item.classList.remove('open');
    if (main) main.setAttribute('aria-expanded', 'false');
  }
  return opening;
}
function allLineRow(it){
  const k = it.k, d = it.diag, r = it.r, notSung = it.notSung;
  const item = el('div', 'allItem'); item.dataset.k = String(k);
  const row = el('div', 'allRow');
  const main = el('div', 'allRowMain');
  main.setAttribute('role', 'button'); main.tabIndex = 0; main.setAttribute('aria-expanded', 'false');
  main.appendChild(el('span', 'allChev', '▸'));
  main.appendChild(el('span', 'allNum', '第 ' + (k + 1) + ' 句'));
  main.appendChild(el('span', 'allTxt', (ktv.lines && ktv.lines[k]) || ''));
  let pctStr = '—', pctCls = 'dim';
  if (notSung){ pctStr = '沒唱到'; pctCls = 'dim'; }
  else if (it.cut){ pctStr = '沒唱完'; pctCls = 'dim'; }
  else if (d && d.type === 'quiet'){ pctStr = '太小聲'; pctCls = 'dim'; }
  else if (r != null){
    pctStr = pctTxt(r);
    pctCls = r >= 0.7 ? 'good' : (r >= 0.45 ? 'warn' : 'bad');
  }
  main.appendChild(el('span', 'allPct ' + pctCls, pctStr));
  row.appendChild(main);
  if (ktv.times){
    const acts = el('div', 'allActs');
    const bOrig = ibtn('play', '原唱', e => { e.stopPropagation(); toggle(e.currentTarget, () => playOriginal(k)); });
    acts.appendChild(bOrig);
    if (!notSung){
      const bMine = ibtn('play', '我的', e => { e.stopPropagation(); toggle(e.currentTarget, () => playMine(k, false)); });
      acts.appendChild(bMine);
    }
    row.appendChild(acts);
  }
  row.onclick = e => { if (e.target && e.target.closest && e.target.closest('.allActs')) return; toggleAllRow(item, k); };
  main.onkeydown = e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); toggleAllRow(item, k); } };
  const exp = el('div', 'allExpand'); exp.hidden = true;
  item.append(row, exp);
  return item;
}
function fillMore(){
  const mb = $('moreBox'); mb.textContent = '';
  if (!ui.rest || !ui.rest.length) return;
  const hd = el('div', 'allHead');
  hd.append(el('h3', null, '整首其他 ' + ui.rest.length + ' 句'), el('span', 'small', '點任一句展開音高圖與練法'));
  mb.appendChild(hd);
  const items = ui.rest.map(k => {
    const notSung = allLineNotSung(k);
    return {k, diag: diagnoseLine(k), r: lineRatio(k), notSung, cut: !notSung && lineCutOff(k), srv: !!serverLineMap()};
  });
  const dotCls = {need: 'red', almost: 'amber', other: 'green', skip: 'gray'};
  for (const g of groupReviewLines(items)){
    const det = el('details', 'allGrp'); det.dataset.grp = g.key; det.open = !!g.open;
    const sum = el('summary', 'allGrpSum');
    const gt = el('span', 'allGrpTitle');
    const dot = el('span', 'grpDot ' + (dotCls[g.key] || 'green')); dot.setAttribute('aria-hidden', 'true');
    gt.append(dot, document.createTextNode(g.label));
    sum.append(gt, el('span', 'allGrpCount', g.items.length + ' 句'), el('span', 'allGrpChev', '▸'));
    const list = el('div', 'allGrpList');
    for (const it of g.items) list.appendChild(allLineRow(it));
    det.append(sum, list);
    mb.appendChild(det);
  }
}
// 膠囊：跟原唱比、數字、其他句子、AI 素材；點了才展開，平常不佔位置
function renderCaps(){
  const row = $('capRow'); if (!row) return; row.textContent = '';
  if (!ui.cap) ui.cap = {};
  const out = ktv.lastOut, r = out && !out.error && out.result;
  const items = [];
  if (ui.refCap) items.push(['ref', ui.refCap, 'refCard']);
  if (ui.numEl) items.push(['num', '數字（這次／上次／起點）', 'numCard']);
  if (ui.rest && ui.rest.length) items.push(['more', '其他 ' + ui.rest.length + ' 句', 'moreBox']);
  if (ui.mvCap) items.push(['mv', ui.mvCap, 'mvCard']);
  for (const [key, label, id] of items){
    const open = !!ui.cap[key];
    const b = btn((open ? '▾ ' : '▸ ') + label, () => {
      ui.cap[key] = !ui.cap[key];
      if (key === 'more' && ui.cap.more) fillMore();
      renderCaps();
      if (ui.cap[key]){ const p = $(id); if (p) requestAnimationFrame(() => p.scrollIntoView({behavior: 'smooth', block: 'nearest'})); }
    });
    b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-controls', id); row.appendChild(b);
  }
  for (const [key, id] of [['ref', 'refCard'], ['num', 'numCard'], ['more', 'moreBox'], ['mv', 'mvCard']]){
    const avail = items.some(x => x[0] === key);
    $(id).hidden = !(avail && ui.cap[key]);
  }
  row.hidden = !items.length;
}
// 每句卡片用的提示（哪裡不準＋怎麼練）。新版小幫手給 coach.line_drills[type]＝{issue, drill}；舊紀錄沒有就用下面的白話預設（不用軟顎、笑肌、眉心這類術語）
const LINE_DRILL_DEFAULT = {
  low: {issue: '這句唱得比原唱低', drill: '先閉嘴用「嗯」跟原唱哼這句，哼到聽起來疊在一起再唱詞；做對時你的線會貼著藍框中間。'},
  high: {issue: '這句唱得比原唱高', drill: '音量收小一半、下巴放鬆，像跟旁邊的人說話那樣唱；做對時喉嚨不會覺得在用力。'},
  slide: {issue: '這句開口從下面滑上去', drill: '開口前先在心裡唱一次第一個字的音，一張嘴就落在音上；做對時音高線開頭是平的。'},
  fall: {issue: '這句句尾往下掉', drill: '最後一個字唱完前肚子別放鬆，要停時輕輕吸一口氣把聲音切掉；做對時尾音是平的。'},
  shaky: {issue: '這句音有點晃', drill: '吐氣想像成一條細線，從頭到尾一樣大；做對時長音聽起來像一條直線。'},
  line: {issue: '這句旋律還沒記熟', drill: '先聽原唱兩遍，再用「嗯」哼旋律，哼得出來再加歌詞。'},
  almost: {issue: '這句差一點就全對', drill: '找出偏掉的那個字，單獨唱那個字三次再放回整句。'},
  late: {issue: '這句音都對，只是比原唱慢了一點', drill: '前一句唱完就先吸好氣，看著歌詞變色的那一刻出聲：原唱一開口你就開口。'},
  early: {issue: '這句音都對，只是比原唱搶快了一點', drill: '先聽原唱這一句，等歌詞變色再出聲，不用急著唱。'},
  quiet: {issue: '這句聲音太小，量不到', drill: '嘴巴靠近麥克風一個拳頭，用比說話大一點的聲音唱。'},
  uncertain: {issue: '原唱這句滑音、輕聲比較多，只看開頭和結尾', drill: '先聽原唱怎麼開口、怎麼收，把第一個字和最後一個字唱穩就好。'},
  good: {issue: '這句唱得很穩', drill: '記住這句唱起來的感覺，當成整首的標準。'}
};
function lineCoachTip(d, notSung, wTxt){
  if (notSung) return {issue: '這次錄音還沒唱到這句', drill: '先按「▶ 先聽原唱」聽這句怎麼唱，再練這一句。'};
  const X = wTxt ? '「' + wTxt.slice(0, 3) + '」' : '';
  const t0 = (d && d.type) || 'line';
  const t = t0 === 'line' && d && d.dir ? d.dir : t0;   // 大部分的音都偏低／偏高（沒站穩）：說方向，練法照偏低／偏高
  const ld = ktv.lastOut && ktv.lastOut.coach && ktv.lastOut.coach.line_drills;
  const src = (ld && ld[t] && ld[t].issue) ? ld[t] : (LINE_DRILL_DEFAULT[t] || {issue: (d && d.short) || '這句音還不夠穩', drill: LINE_DRILL_DEFAULT.line.drill});
  let issue = String(src.issue || '');
  if (t !== t0) issue = '這句大部分的音都比原唱' + (t === 'low' ? '低' : '高') + '，音還沒站穩';
  else if (t0 === 'line' && d && d.mix) issue = '這句前面的字比原唱' + (d.mix.first === 'low' ? '低' : '高') + '、後面的字比原唱' + (d.mix.second === 'low' ? '低' : '高') + '，音還沒站穩';
  if (X && ['low', 'high', 'slide', 'fall', 'shaky'].includes(t)) issue += '（注意' + X + '）';
  else if (t === t0 && (t === 'low' || t === 'high') && d && d.whole && d.mag === '明顯' && isNum(d.cents)) issue += offAmt(d.cents).replace('（約', '（整句差約');   // 差多少：低 85 音分不是「一點點」
  const tm = d && d.timing;
  if (tm && (t === 'late' || t === 'early')) issue += '（約 ' + tm.sec + ' 秒）';
  // 音不準又慢／快：當成第二件事另外一行（跟唱歌中的結論、練這一句的回饋同一個判斷）
  const timing = tm && t !== 'late' && t !== 'early' ? (tm.dir === 'late' ? '每個字都比原唱慢了約 ' + tm.sec + ' 秒：原唱一開口你就開口。' : '每個字都比原唱早了約 ' + tm.sec + ' 秒：等歌詞變色再出聲。') : '';
  return {ok: t === 'good', type: t, issue, drill: String(src.drill || ''), timing};
}
// 同一種問題的練法只在第一張卡片寫（新手 12-04：好幾張卡片練法一字不差，看起來像罐頭）；回傳「寫了練法的那張」是第幾句
// 12-18 想學唱歌的人：老師挑句換掉（錄音對照表晚到、第 35 句被剔除）後，第 17 句唯一一張卡片卻寫「練法跟前面…一樣」
// → 記錄在 renderCards 重畫時清掉；記著的那張卡片已經不在畫面上（換掉、收起來）就由這張接手寫練法
function lineDrillOwner(type, k){
  const o = ui.lcDrillOwner || (ui.lcDrillOwner = {});
  const cur = o[type];
  if (cur == null || cur === k || !document.getElementById('card-' + cur)) o[type] = k;
  return o[type];
}
function lineCard(k){
  const d = diagnoseLine(k), r = lineRatio(k), cut = lineCutOff(k);
  const card = el('div', 'card'); card.id = 'card-'+k;
  const ls = ktv.take && ktv.take.sync && ktv.take.sync.length ? lineSpan(k) : null, notSung = !!(ls && songToRec(ls[0], {vt: ls[0]}) == null);
  // 頂部一行：句號＋時間＋在音上 %
  const metaTxt = lineMeta(k).replace(/（這句歌詞第 (\d+) 次出現，共 (\d+) 次）/,'（$1/$2）') + (notSung ? '' : cut ? '・沒唱完' : r != null && d.type !== 'quiet' ? '・在音上 ' + pctTxt(r) : '');
  card.appendChild(el('div', 'lc-meta', metaTxt));
  const ln = el('div', 'lc-line');
  if (ktv.words && ktv.words[k]) ktv.words[k].forEach((w,i) => ln.appendChild(el('span', i === d.w ? 'bad' : null, w[2])));
  else ln.textContent = ktv.lines[k];
  card.appendChild(ln);
  // 兩行：哪裡不準＋怎麼練（同一類的練法只在第一張寫，其他張只寫問題）
  const wTxt = d.w != null ? wordOf(k, d.w) : '';
  const tip = lineCoachTip(d, notSung, wTxt);
  const coachBox = el('div', 'lc-coach');
  const r1 = el('div', 'lc-row');
  r1.append(el('span', 'lc-tag ' + (tip.ok ? 'good' : 'issue'), tip.ok ? '表現' : '哪裡不準'), el('span', 'lc-txt', tip.issue));
  coachBox.append(r1);
  if (tip.timing){ const rt = el('div', 'lc-row'); rt.append(el('span', 'lc-tag issue', '時間'), el('span', 'lc-txt', tip.timing)); coachBox.append(rt); }
  const own = tip.drill && !notSung ? lineDrillOwner(tip.type, k) : k;
  if (tip.drill && own === k){
    const r2 = el('div', 'lc-row');
    r2.append(el('span', 'lc-tag drill', '怎麼練'), el('span', 'lc-txt', tip.drill));
    coachBox.append(r2);
  } else if (tip.drill){
    coachBox.append(el('div', 'small lc-same', '練法跟第 ' + (own + 1) + ' 句的卡片一樣'));
  }
  card.appendChild(coachBox);
  const pc = el('canvas', 'lc-pitch'); pc.setAttribute('aria-label', '這一句：格子＝標準音（實心框會判斷、虛線框不判斷），你的線：綠準、黃差一點、紅差很多、白不判斷'); card.appendChild(pc);
  requestAnimationFrame(() => drawLinePitch(pc, k, null));
  const row = el('div', 'row');
  if (ktv.times){
    row.append(ibtn('play', '先聽原唱', e => toggle(e.currentTarget, () => playOriginal(k))));
    if (!notSung) row.append(ibtn('play', '聽我的', e => toggle(e.currentTarget, () => playMine(k, false))));
    if (!notSung && !ktv.solo) row.append(ibtn('play', '我＋音樂', e => toggle(e.currentTarget, () => playMine(k, true))));
    if (!notSung && !ktv.solo) row.append(btn('⇄ 原唱→我的', e => toggle(e.currentTarget, () => playBoth(k))));
    if (d.type !== 'good') row.append(ibtn('repeat', '練這一句', () => enterDrill(k), 'primary'));
  }
  card.appendChild(row);
  const dbar = el('div', 'demoBar'); dbar.id = 'demo-' + k; dbar.hidden = true; card.appendChild(dbar);
  renderDemoSlot(k, dbar);
  const stt = el('div', 'small lc-status'); stt.id = 'cardst-'+k; card.appendChild(stt);
  updateCardStatus(k, stt);
  return card;
}

// one line of my take: the reference bars and the pitch I actually sang, coloured as it was judged; a playhead while listening
function drawLinePitch(cv, k, playLt){
  if (!cv || !cv.isConnected || !ktv.times) return;
  const dpr = window.devicePixelRatio || 1, W = Math.round((cv.clientWidth || 600) * dpr), H = Math.round((cv.clientHeight || 130) * dpr);
  if (cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'), font = cssVar('--font');
  g.clearRect(0, 0, W, H);
  const bgCol = cssVar('--bg');
  if (bgCol){ g.fillStyle = bgCol; g.fillRect(0, 0, W, H); }
  const a = ktv.times[k] - 0.4, b = lineEnd(k) + 0.5, KL = keyAt((ktv.times[k] + lineEnd(k)) / 2);   // 這一句的調（轉調段落會不同）
  // 檢討音高線與後端評分對齊：套用分析端量到的 align.fix 與使用者 1ms 微調，並對齊音高條重新著色，杜絕「100% 在音上但音高線錯位」
  const ltShift = takeAlignFix(ktv.lastOut) - playAdjMs() / 1000;
  const notes = ktv.melody && !ktv.solo ? ktv.melody.notes.filter(n => n.t + n.d >= a && n.t <= b) : [];
  const rawPts = (ktv.takePts || []).filter(p => p.m != null && (p.lt + ltShift) >= a && (p.lt + ltShift) <= b);
  const tolSemi = (st.tol || 50) / 100;
  const pts = rawPts.map(p => {
    const plt = p.lt + ltShift;
    let cls = p.cls;
    if (notes.length){
      const hit = notes.find(n => n.conf === 'high' && plt >= n.t - 0.04 && plt <= n.t + n.d + 0.04);
      if (hit){
        const diff = Math.abs(p.m - (hit.midi + ktv.melShift));
        cls = diff <= tolSemi ? 'good' : (diff <= tolSemi * 1.65 ? 'warn' : 'bad');
      } else if (Math.abs(ltShift) >= 0.02){
        cls = 'neutral';
      }
    }
    return { lt: plt, m: p.m, cls };
  });
  const own = notes.filter(n => n.line === k), ms = own.length ? own.map(n => n.midi + ktv.melShift) : pts.map(p => p.m).concat(notes.map(n => n.midi + ktv.melShift));   // 有標準音：範圍只看這一句的音
  if (!ms.length){ g.fillStyle = '#93a1b8'; g.font = (13*dpr)+'px '+font; g.textBaseline = 'middle'; g.fillText('這一句沒有錄到你的音高（或是之前的錄音）', 12*dpr, H/2); return; }
  let lo = Math.floor(Math.min(...ms)) - 2, hi = Math.ceil(Math.max(...ms)) + 2;
  if (hi - lo < 7){ const c = (hi + lo) / 2; lo = Math.floor(c - 3.5); hi = Math.ceil(c + 3.5); }
  const padL = 54*dpr, bot = 24*dpr, top = 6*dpr;
  const x = t => padL + (t - a) / (b - a) * (W - padL - 6*dpr), yRaw = m => top + (hi - m) / (hi - lo) * (H - bot - top), y = m => yRaw(Math.max(lo, Math.min(hi, m))), rowH = (H - bot - top) / (hi - lo);   // 超出的貼邊
  const octInfo = typeof laneSolfOctInfo === 'function' ? laneSolfOctInfo(lo, hi, KL) : null;
  g.textBaseline = 'middle';
  for (let m = lo; m <= hi; m++){
    if (!inScaleIn(m, KL)) continue;
    g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 1*dpr; g.beginPath(); g.moveTo(padL, y(m)); g.lineTo(W, y(m)); g.stroke();
    const rawLbl = solfIn(m, KL);
    const lbl = rawLbl ? (octInfo ? octInfo.format(m, rawLbl) : rawLbl) : name(m);
    g.fillStyle = '#c8d3e6'; g.font = '600 ' + (11.5*dpr)+'px '+font; g.fillText(lbl, 6*dpr, y(m), padL - 10*dpr);
  }
  if (ui.showPurple && ktv.melody && !ktv.solo) drawRefPitch(g, x, y, a, b, lo, hi, 2.5*dpr);   // 原唱音高線：預設不畫（設定「顯示原唱音高線」），跟技巧符號的開關無關
  notes.forEach((n, i) => {
    const m = n.midi + ktv.melShift;
    if (n.line !== k && (m < lo || m > hi)) return;   // 鄰句的音超出這句的範圍：不要貼邊畫（看起來像這句的音）
    const x0 = x(n.t), w = Math.max(3*dpr, x(n.t + n.d) - x0 - noteGap(n, notes[i+1])*dpr*0.5), h = Math.max(6*dpr, rowH * 0.7);
    g.beginPath(); g.rect(x0, y(m) - h/2, w, h);
    if (n.conf === 'high'){ g.fillStyle = 'rgba(125,156,255,.28)'; g.fill(); g.strokeStyle = '#7d9cff'; g.lineWidth = 1.5*dpr; g.stroke(); }
    else { g.fillStyle = 'rgba(159,176,204,.10)'; g.fill(); g.setLineDash([4*dpr, 3*dpr]); g.strokeStyle = 'rgba(180,195,220,.75)'; g.lineWidth = 1.2*dpr; g.stroke(); g.setLineDash([]); }   // 虛線框＝大概的音、不判斷
  });
  const col = {good:'#3ccf8a', warn:'#f0b43c', bad:'#ff7466', neutral:'#c9d3e3', tail:'#c9d3e3', slide:'#f0b43c'};   // tail＝音的收尾不判斷（跟其他不判斷一樣白灰，只留一種）、slide＝你開口滑上來（黃；紫色只給原唱）
  g.lineWidth = 3*dpr; g.lineCap = 'round';
  for (let i = 1; i < pts.length; i++){
    const p = pts[i-1], q = pts[i]; if (q.lt < p.lt || q.lt - p.lt > 0.15 || Math.abs(q.m - p.m) > 1.2) continue;
    g.strokeStyle = col[q.cls] || col.neutral; g.beginPath(); g.moveTo(x(p.lt), y(p.m)); g.lineTo(x(q.lt), y(q.m)); g.stroke();
  }
  if (ktv.words && ktv.words[k]){ g.fillStyle = '#eef2f8'; g.font = '600 '+(14*dpr)+'px '+font; g.textBaseline = 'bottom'; let right = -1e9;
    for (const w of ktv.words[k]){ const t = String(w[2]).trim(); if (!t) continue; const tw = g.measureText(t).width; const xw = Math.max(padL, Math.min(W - tw - 6*dpr, Math.max(x(w[0]), right + 2*dpr))); if (xw < right + 1*dpr) continue; g.fillText(t, xw, H - 4*dpr); right = xw + tw; } }
  if (playLt != null && playLt >= a && playLt <= b){ g.strokeStyle = '#fff'; g.lineWidth = 2*dpr; g.beginPath(); g.moveTo(x(playLt), 0); g.lineTo(x(playLt), H - bot); g.stroke(); }
}
// 設定改了（例如顯示原唱音高線）時，把唱完卡片上的音高圖全部重畫
function redrawLineCards(){
  document.querySelectorAll('canvas.lc-pitch').forEach(cv => { const c = cv.closest('[id^="card-"]'); const k = c ? +c.id.slice(5) : NaN; if (Number.isInteger(k)) drawLinePitch(cv, k, null); });
}
setInterval(() => {
  if (ui.state !== 'review' || ui.cardK == null) return;
  const cv = document.querySelector('#card-'+ui.cardK+' canvas.lc-pitch'); if (!cv) return;
  let lt = null;
  if (ui.vPlay && srcNode) lt = ui.vPlay.lt0 + (st.ctx.currentTime - ui.vPlay.c0);
  else if (ktv.playing){ const l = ltNow(); lt = l == null ? null : l - takeLat(); }
  drawLinePitch(cv, ui.cardK, lt);
  if (lt == null && !playingBtn && !ktv.voicePending) ui.cardK = null;
}, 50);
// 「第 23 句・2:39（這句歌詞第 2 次出現，共 3 次）」：次數只拿來顯示，不拿來找句子
function lineMeta(k){
  const L = ktv.lines || [], key = norm(L[k]);
  let nth = 0, tot = 0;
  if (key) L.forEach((t, j) => { if (norm(t) === key){ tot++; if (j <= k) nth++; } });
  const tm = ktv.times && ktv.times[k] != null ? '・' + mmss(ktv.times[k]) : '';
  return '第 ' + (k + 1) + ' 句' + tm + (tot > 1 ? '（這句歌詞第 ' + nth + ' 次出現，共 ' + tot + ' 次）' : '');
}
function showLineCard(k){
  const box = $('cards'); const old = document.getElementById('card-'+k);
  const c = lineCard(k); if (old) old.remove();
  const anchor = box.querySelector('.workPick') || box.querySelector('h3, p.card'); if (anchor) anchor.after(c); else box.prepend(c);   // RE2 M5：不要夾在標題和 1／2／3 按鈕中間
  // #cards 關掉捲動錨定（插卡片時瀏覽器不會把畫面推走）；版面排好的下一個畫面再捲過去，捲到後閃一下框
  requestAnimationFrame(() => {
    if (!c.isConnected) return;
    const rv = $('review'), top = c.getBoundingClientRect().top - rv.getBoundingClientRect().top + rv.scrollTop - 12;
    rv.scrollTo({top: Math.max(0, top), behavior: 'smooth'});
    c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
  });
}

// ---- listening back ----
let playingBtn = null, playingLabel = '';
function toggle(b, fn){
  if (playingBtn === b){ stopPlayback(); pauseSong(); return; }
  if (fn() === false) return;
  if (b && b.isConnected){ playingBtn = b; playingLabel = b.innerHTML; ICO.set(b, 'stop', '停'); }
}
function restorePlaying(){ if (playingBtn){ playingBtn.innerHTML = playingLabel; playingBtn = null; } }
// drop leading sync points the player reported from before its seek (time going backwards)
function cleanSync(s){ const a = (s || []).slice(); while (a.length > 1 && a[0][1] > a[1][1] + 1) a.shift(); return a; }
async function keepTake(blob, id, sync){
  if (id !== ktv.takeSeq) return;
  if (ktv.take && ktv.take.url) URL.revokeObjectURL(ktv.take.url);
  const take = ktv.take = { url: URL.createObjectURL(blob), sync: cleanSync(sync), buffer: null, lat: ui.lat };
  if (ui.state === 'review'){
    renderTakeRow();
    // 對照表到了才知道哪幾句「這次沒唱到」：要練的句子、整首其他句子的分類重排一次（看舊紀錄時錄音比畫面晚到）
    // 底部主按鈕「練第 N 句」跟著換（12-18：上面只剩第 17 句，底部還寫練第 35 句）
    if (ktv.live && take.sync.length){ renderCards(ktv.live, {ifChanged: true}); if (ui.cap && ui.cap.more) fillMore(); renderCaps(); renderTransport(); }
  }
  try { take.buffer = await ensureCtx().decodeAudioData(await blob.arrayBuffer()); } catch(e){ take.decodeFailed = true; }
  if (ktv.take === take && ui.state === 'review') renderTakeRow();   // now the bar knows the length
}
function songToRec(vt, pref){
  const s = ktv.take && ktv.take.sync; if (!s || !s.length) return null;
  const segs = takeSegs(); if (segs.length) return segSongToRec(segs, vt, pref);
  return Math.max(0, s[0][0] + (vt - s[0][1]));   // 只有一個對照點
}
let srcNode = null, srcGainNode = null, bothT = 0;
function quietStop(){ const n = srcNode; srcNode = null; srcGainNode = null; try { if (n) n.stop(); } catch(e){} }
function stopPlayback(except){
  quietStop(); ktv.voicePending = null; ktv.voiceSync = null; ui.vPlay = null;
  ktv.stop = null; clearTimeout(bothT); ktv.bothPending = false; restorePlaying();
  if (except !== demoSt.audio) demoStopAudio();
  document.querySelectorAll('#takeRow audio').forEach(a => { if (a !== except && !a.paused) a.pause(); });
}
function playBuffer(r0, dur){
  const ctx = ensureCtx(), src = ctx.createBufferSource(); src.buffer = ktv.take.buffer;
  const g = ctx.createGain(); g.gain.value = (reviewVoiceVol() / 100) * 1.4; src.connect(g).connect(ctx.destination);
  src.onended = () => { if (srcNode === src){ srcNode = null; srcGainNode = null; ktv.voiceSync = null; if (!ktv.bothPending) restorePlaying(); } };
  src.start(ctx.currentTime + 0.05, Math.max(0, r0), Math.max(0.05, dur)); srcNode = src; srcGainNode = g;
}
const takeReady = () => !!(ktv.take && ktv.take.buffer && ktv.take.sync && ktv.take.sync.length && ktv.times);
// my voice for line k: the recording is ui.lat behind what I heard, so start that much later in it
function voiceLine(k){ const [a, b] = lineSpan(k), q0 = songToRec(a - 0.5, {vt: a}), q1 = songToRec(b + 0.4, {vt: a}); if (q0 == null || q1 == null) return false;
  const L = takeLat(), r0 = Math.max(0, q0 + L), r1 = q1 + L; playBuffer(r0, Math.max(0.3, r1 - r0)); ui.vPlay = {lt0: a - 0.5 - ktv.offset - L, c0: st.ctx.currentTime + 0.05}; ui.cardK = k; }
// the voice waits for the music: it starts when the player really plays at the new position, and the whole take re-syncs every second
function startVoiceAt(t, until, whole, rec){
  if (!ktv.take || !ktv.take.buffer) return;
  // playBuffer 會在 ctx.currentTime + 0.05s 才開聲，預補 +0.05s 消除固定 50ms 人聲落後
  const L = takeLat(), pref = rec != null ? {rec: rec - L} : {vt: t + 0.05}, q = songToRec(t + 0.05, pref);
  if (q == null){ quietStop(); if (whole) ktv.voiceSync = {r0: 0, c0: 0, checked: performance.now(), paused: true}; return; }   // 這裡這次沒唱到（跳句的缺口）
  const r0 = Math.max(0, q + L);
  const qe = until != null ? songToRec(until, pref) : null, end = qe != null ? qe + L : ktv.take.buffer.duration;
  quietStop(); playBuffer(r0, Math.max(0.3, end - r0));
  ktv.voiceSync = whole ? {r0, c0: st.ctx.currentTime + 0.05, checked: performance.now(), paused: false} : null;
}
function voiceTick(t, nowMs){
  const vp = ktv.voicePending;
  if (vp && ktv.playing){   // start only once the music is really moving (its clock advanced since the last tick)
    if (vp.prevT != null && t > vp.prevT + 0.005){ ktv.voicePending = null; startVoiceAt(t, vp.until, vp.whole, vp.rec); }
    else vp.prevT = t;
    return;
  }
  const vs = ktv.voiceSync; if (!vs || !ktv.playing) return;
  if (vs.paused){ startVoiceAt(t, null, true); return; }
  if (srcNode && nowMs - vs.checked > 1000){
    vs.checked = nowMs;
    const L = takeLat(), have = vs.r0 + (st.ctx.currentTime - vs.c0), q = songToRec(t, {rec: have - L}), want = q == null ? null : q + L;
    if (want == null || Math.abs(want - have) > 0.08) startVoiceAt(t, null, true, have);
  }
}
function playOriginal(k){
  ui.cardK = k;
  if (!ktv.times || !ktv.player || !ktv.ready) return false;
  stopPlayback(); const [a, b] = lineSpan(k);
  ktv.hold = null; ktv.pin = {k, settled: 0};
  seekPlay(a - 0.5, true); stopAtTime(b + 0.4, k);
}
function playMine(k, withMusic){
  ui.cardK = k;
  const stt = document.getElementById('cardst-'+k);
  if (!takeReady()){ if (stt) stt.textContent = '這次的錄音還沒準備好（或是清唱），沒辦法單獨播一句。'; return false; }
  stopPlayback();
  const [a, b] = lineSpan(k);
  if (songToRec(a, {vt: a}) == null){ if (stt) stt.textContent = '這一句這次沒唱到（唱歌中跳過了）。'; return false; }
  if (withMusic && ktv.player && ktv.ready){ ktv.voicePending = {until: b + 0.4, whole: true}; seekPlay(a - 0.5, true); stopAtTime(b + 0.4, k); }
  else { pauseSong(); if (voiceLine(k) === false) return false; }
}
function playBoth(k){
  if (!takeReady()) return playOriginal(k);
  if (playOriginal(k) === false) return false;
  ktv.bothPending = true;
  const [a, b] = lineSpan(k);
  const then = () => { if (!ktv.bothPending) return; ktv.bothPending = false; clearTimeout(bothT); voiceLine(k); };
  ktv.stop.then = then;                                         // mine starts right when the original line stops
  bothT = setTimeout(() => { if (ktv.bothPending){ ktv.stop = null; pauseSong(); then(); } }, (b - a + 0.9 + 3) * 1000);
}
function playTakeWithMusic(){
  if (!takeReady()) return false;
  stopPlayback();
  ktv.voicePending = {until: null, whole: true};
  seekPlay(ktv.take.sync[0][1], true);
}

// =====================================================================
// drill one line: 先聽 → 換你唱，過關一次就算學會（使用者 11-28：「過關一次就好，不要兩次，太累了」）
// =====================================================================
function enterDrill(k, opts){
  opts = opts || {};
  // 複評：播放器還沒好時別說「沒有時間軸」（像歌壞掉）；只有真的沒有歌詞時間才那樣說
  if (!ktv.times){ demoStopAudio(); toast('這首歌沒有每句的歌詞時間，沒辦法自動重複一句。'); return; }
  if (!ktv.player || !ktv.ready || ktv.loading){ demoStopAudio(); toast('影片還在載入，等幾秒再按「練這一句」。', 3500); return; }
  if (ktv.rec || ktv.loading || ktv.beginning){ demoStopAudio(); return; }
  stopTracks(cancelQuick());
  const pre = opts.preDemo || null;
  const seq = ktv.loadSeq;
  start().then(ok => {
    if (!ok || ktv.rec || seq !== ktv.loadSeq || ui.other || ui.state === 'empty'){ demoStopAudio(); return; }
    syncMicEco(true);
    stopPlayback(pre ? pre.audio : null); drillRecStop(true); restoreDrillLine(); revokeDrillUrls();
    if (drillAudio) drillAudio.pause();
    applyPendingMelody();
    const useDemo = !!(opts.useDemo && demoReadyItem(k));
    const onlySing = useDemo ? false : (ktv.drill ? ktv.drill.onlySing : !!sget('sing-onlysing', false));
    const [a] = lineSpan(k);
    const d = ktv.drill = {k, a: Math.max(0, a - 1.0), b: lineEnd(k) + ktv.offset + 0.4, phase: onlySing ? 'sing' : 'listen', onlySing, useDemo, preDemo: pre,
      passes: [], sung: 0, silent: 0, cur: [], curPts: [], ghostPts: [], focusWord: null, done: false, capped: false, armed: false, paused: false, instr: true,
      lastUrl: null, urls: [], rec: null};
    const dg = ktv.stats[k] && ktv.stats[k].heard >= 30 ? diagnoseLine(k) : null;
    if (dg && dg.w != null) d.focusWord = wordOf(k, dg.w);
    ktv.i = k; ktv.pin = null; ktv.hold = null; renderKtv(); setState('drill');
    const cards = ktv.live ? workList().lines : [];
    $('kFocus').textContent = '練這一句（第 '+(k+1)+' 句' + (cards.includes(k) ? '／先練 '+cards.length+' 句' : '') + '）';
    drillMsg(phaseCopy(d));
    drillPhaseStart();
  });
}
function phaseCopy(d){
  const fw = d.focusWord ? '注意「'+d.focusWord+'」這個字。' : '';
  if (d.phase === 'listen') return '先聽，不用唱。' + fw;
  if (d.phase === 'hum') return '用「嗯～」跟著原唱哼一次（不唱歌詞、不算過關），把旋律先哼到格子上。';
  return (d.blind ? '盲唱：這一輪看不到線，唱完才揭曉。' : '換你唱！') + fw;
}
// 練這一句的流程：聽 → 哼（還沒過關前）→ 唱；過關一次＝學會。盲唱預設關，設定打開才在學會後加碼一輪（不影響學會）
const blindOn = () => !!sget('sing-blind', false);
function nextSingPhase(d){ return 'sing'; }
function drillPhaseStart(){
  const d = ktv.drill; if (!d) return;
  d.armed = false; d.paused = false; d.preroll = false;
  st.run = null; st.silentEdge = performance.now();          // a note held across the jump back belongs to no pass
  d.roundT0 = performance.now();
  if (d.phase !== 'listen'){
    if (!d.keep) d.keep = {s: ktv.stats[d.k], ws: ktv.wstats[d.k], fr: ktv.lfr && ktv.lfr[d.k]};   // the line's last real numbers, put back if this pass is cut off
    resetLine(d.k); d.cur = []; d.curPts = [];
    d.blind = d.phase === 'sing' && !!d.blindNext && !d.done;
    // 新手 12-04：麥克風沒開（被擋、拔掉）時不要停在「換你唱！」乾等：直接說要怎麼做
    if (d.phase === 'sing' && !micTrackLive(st.stream)){
      d.paused = true; d.instr = true; pauseSong();
      drillMsg('麥克風沒有開，聽不到你唱。點網址列左邊的鎖頭，把麥克風改成「允許」，再按「這句再練」。');
      renderDots(); renderTransport(); return;
    }
    if (d.phase === 'sing') drillRecStart();
    // 起始音＋預備：音樂停著，先播這句的第一個音，再從句首前 1 秒開始（倒數點照舊）
    const tg = sget('sing-starttone', true) ? onsetTarget0(d.k) : null;
    if (tg){
      d.preroll = true; const seq = d.prerollSeq = (d.prerollSeq || 0) + 1, ph = d.phase;
      pauseSong(); try { playTone(tg.midi, 0.9); } catch(e){}   // 起始音放不出來也照樣往下走（以前丟錯會卡在「換你唱！」）
      $('drillMsg').textContent = phaseCopy(d) + '（起始音：' + label(tg.midi) + '）';
      setTimeout(() => { if (ktv.drill === d && d.prerollSeq === seq && d.phase === ph && !d.paused && !d.onset){ d.preroll = false; d.roundT0 = performance.now(); seekPlay(d.a, true); drillWatch(d); } }, 1150);
      renderDots(); renderTransport(); return;
    }
  } else {
    d.blind = false;
    if (d.useDemo && demoReadyItem(d.k)){
      pauseSong();
      const pre = d.preDemo; d.preDemo = null;
      if (pre && pre.state.done){ drillPassEnd(); return; }
      if (pre && demoSt.audio === pre.audio){
        pre.state.onDone = () => { if (ktv.drill === d && d.phase === 'listen' && !d.paused) drillPassEnd(); };
        drillMsg('先聽我的聲音唱對，播完直接換你唱。');
        renderDots(); renderTransport(); return;
      }
      const a = playDemoLine(d.k, {
        force: true,
        onEnded: () => { if (ktv.drill === d && d.phase === 'listen' && !d.paused) drillPassEnd(); },
        onError: () => { if (ktv.drill === d && d.phase === 'listen' && !d.paused) seekPlay(d.a, true); }
      });
      if (a){ drillMsg('先聽我的聲音唱對，播完直接換你唱。'); renderDots(); renderTransport(); return; }
    }
  }
  seekPlay(d.a, true); drillWatch(d);
  renderDots(); renderTransport();
}
// 防卡死：這一輪開始 2.5 秒後音樂還沒在播 → 再叫一次播放；再 2.5 秒還是沒播 → 停下來說清楚，給「這句再練」（新手 12-04：停在「換你唱！」不動）
function drillWatch(d){
  const seq = d.watchSeq = (d.watchSeq || 0) + 1, ph = d.phase;
  const alive = () => ktv.drill === d && d.watchSeq === seq && d.phase === ph && !d.paused && !d.preroll && !d.onset && !(demoSt && demoSt.audio);
  const isPlaying = () => !!(ktv.playing || ktv.ytStateCode === 1 || ktv.ytStateCode === 3);
  setTimeout(() => {
    if (!alive() || isPlaying()) return;
    try { seekPlay(d.a, true); } catch(e){}
    setTimeout(() => {
      if (!alive() || ktv.playing || ktv.ytStateCode === 1) return;   // 第二次只認「真的在播」：一直緩衝（狀態 3）也算卡住，不要停在「換你唱！」
      drillRecStop(true); restoreDrillLine(); d.paused = true; d.userPaused = true; d.instr = true;
      drillMsg('音樂沒有開始播（可能被瀏覽器擋住了）。按「繼續練這句」再試一次。');
      renderTransport();
    }, 2500);
  }, 2500);
}
// 叫人按哪顆：觸控（手機、平板）沒有空白鍵 → 寫畫面上那顆按鈕的名字（12-18 想學唱歌的人複評：手機叫人「按空白鍵」）
function pressAgain(name){ return noKeys() ? '按「' + (name || '再唱一次') + '」' : '按空白鍵'; }
function drillPause(){   // 練這一句：空白鍵＝暫停（這一輪沒唱完的不算），再按一次從「先聽」接著練
  const d = ktv.drill; if (!d || d.paused) return;
  drillRecStop(true); restoreDrillLine(); d.cur = []; d.curPts = []; d.preroll = false; d.blind = false;
  d.paused = true; d.userPaused = true; d.armed = false; pauseSong(); demoStopAudio(); if (drillAudio) drillAudio.pause();
  clearLiveCues(); d.instr = true; drillMsg(noKeys() ? '暫停中。按「繼續練這句」接著練。' : '暫停中。按空白鍵或「▶ 繼續練這句」接著練。'); renderTransport();
}
function resumeDrill(){
  const d = ktv.drill; if (!d) return;
  const fromSing = !!d.afterSing;
  d.userPaused = false; d.afterSing = false; d.previewOrig = false;
  if (drillAudio) drillAudio.pause();
  d.silent = 0;
  d.phase = (fromSing && !d.forceListen) ? nextSingPhase(d) : (d.onlySing && !d.forceListen ? nextSingPhase(d) : 'listen');
  d.forceListen = false;
  d.instr = true; drillMsg(phaseCopy(d));
  drillPhaseStart();
}
function resetLine(k){ ktv.stats[k] = newStat(k); ktv.wstats[k] = []; if (ktv.lfr) ktv.lfr[k] = []; }
function restoreDrillLine(){ const d = ktv.drill; if (d && d.keep){ ktv.stats[d.k] = d.keep.s; ktv.wstats[d.k] = d.keep.ws; if (ktv.lfr) ktv.lfr[d.k] = d.keep.fr || []; d.keep = null; } }
function drillMsg(t){ $('drillMsg').textContent = t + (ktv.drill && !refLine(ktv.drill.k) && !lineHasNotes(ktv.drill.k) ? '（這一句還沒有標準音，現在只看音有沒有站穩。）' : ''); }
function drillPassEnd(){
  const d = ktv.drill; if (!d) return;
  d.armed = false;
  const durS = Math.max(0, (performance.now() - (d.roundT0 || performance.now())) / 1000);
  if (d.phase === 'hum'){   // 哼：量音高、不算過關，結果不蓋掉這句的數字
    const res = evalPass(d.k), fc = firstNoteC(d.k);
    d.ghostPts = d.curPts; d.curPts = []; d.cur = []; restoreDrillLine();
    d.humDone = true;
    drillLogRound(d, '哼', res, fc, durS);
    d.phase = 'sing'; d.instr = false;
    drillMsg(res.nosound ? '沒聽到哼的聲音也沒關係，換你唱歌詞。' : (res.ratio != null && !res.unmeasured ? '哼的時候在音上 ' + pctTxt(res.ratio) + '（不算過關）。' : '哼完了。') + '換你唱歌詞，跟剛剛哼的一樣高。');
    drillPhaseStart(); return;
  }
  if (d.phase === 'listen'){ drillLogRound(d, '聽', null, null, durS); }
  if (d.phase === 'sing'){
    const wasBlind = !!d.blind; d.blind = false;   // 盲唱：唱完揭曉（線變回看得到）
    drillRecStop(false);
    const res = evalPass(d.k), fc = firstNoteC(d.k); res.blind = wasBlind;
    if (!res.nosound) drillLogRound(d, wasBlind ? '盲唱' : '唱', res, fc, durS);
    d.ghostPts = d.curPts; d.curPts = []; d.cur = [];
    if (res.nosound) restoreDrillLine(); else d.keep = null;   // a finished, sung pass becomes the line's numbers
    let msg;
    if (res.nosound){
      d.silent++;
      if (d.silent >= 2){   // nobody is singing: stop instead of looping the line forever
        d.paused = true; pauseSong(); d.instr = true;
        drillMsg('沒聽到你的聲音，先停在這裡。準備好了按「🔁 這句再練」。'); renderTransport(); return;
      }
      msg = '沒聽到你的聲音。輪到你的時候直接唱出來，小聲也可以。';
    } else if (res.unmeasured){   // 量不到：不算過關也不算沒過，停下來讓使用者自己決定
      d.silent = 0; d.sung++; d.unmeasured = true;
      d.paused = true; pauseSong(); d.instr = true;
      drillMsg(res.why === 'quiet'
        ? '這次幾乎沒收到你的聲音（或聲音太小），量不到準不準。嘴巴靠近麥克風、大聲一點，按「🔁 這句再練」再唱一次。'
        : '這一句幾乎沒有電腦有把握的音（都是虛線框），量不到準不準。跟著原唱唱順了就按「下一句 →」，想再唱就按「🔁 這句再練」。');
      updateCardStatus(d.k); renderDots(); renderTransport(); return;
    } else {
      d.silent = 0; d.sung++;
      if (d.sung === 1 && ktv.session){ ktv.session.drilled = (ktv.session.drilled || 0) + 1; saveSession(); }
      const prev = d.passes[d.passes.length-1], same = !!(prev && prev.ref === res.ref);   // passes measured differently are not compared
      d.passes.push(res);
      if (res.blind){   // 加碼的盲唱（學會之後才有）：結果只是參考，不影響學會
        msg = (res.ok ? '盲唱揭曉：過關 ✓ 不看線也唱得到。' : '盲唱揭曉：這次沒過（在音上 ' + pctTxt(res.ratio) + '）。看著線唱得到、不看就跑掉是正常的，不影響學會。') + '這一句學會了，換下一句。';
        d.done = true; d.blindNext = false;
      }
      else if (res.ok){   // 學會＝過關一次
        setMapStates([d.k], 'learned'); d.learned = true;
        if (ktv.session){ const L = ktv.session.learnedLines = ktv.session.learnedLines || []; if (!L.includes(d.k)) L.push(d.k); ktv.session.learned = L.length; saveSession(); }
        if (blindOn()){ msg = '過關 ✓ 學會了！加碼一輪盲唱：看不到線，唱完才揭曉（不影響學會）。'; d.blindNext = true; }
        else { msg = '過關 ✓ 學會了，換下一句。'; d.done = true; }
      }
      else if (same && prev.ok) msg = '這次沒過，沒關係，剛剛那次的感覺是對的。再一次。';
      else if (same && res.diag.type === prev.diag.type && res.diag.w === prev.diag.w){
        const X = res.diag.w != null ? wordOf(d.k, res.diag.w) : '';
        msg = '同一個地方卡了兩次。下一輪先只聽不唱，專心聽'+(X ? '「'+X+'」那個字' : '這一句')+'，再試。'; d.forceListen = true;
      }
      else if (same && res.ratio != null && prev.ratio != null && res.ratio - prev.ratio >= 0.05) msg = '比上一次好（在音上 '+pctTxt(prev.ratio)+' → '+pctTxt(res.ratio)+'）。再一次。';
      else if (res.diag.type === 'slide' || res.diag.type === 'fall') msg = '在音上 ' + pctTxt(res.ratio) + '，還差一點（' + pctTxt(res.ref ? 0.6 : 0.65) + ' 就過關）。先聽原唱，把每個字的音唱到格子上。再一次。';   // 沒過是因為音不在格子上，不拿開口／句尾當理由
      else msg = res.diag.text + '再一次。';
      if (res.ok && !res.blind && (res.slide || res.fall)) msg += (res.slide ? '　小提醒：開口是從下面滑上來的，下次先在心裡哼到這個音再開口。' : '') + (res.fall ? '　小提醒：句尾往下掉了，音還在的時候就收。' : '');
      if (res.ok && !res.blind && res.timing) msg += res.timing.dir === 'late' ? '　小提醒：每個字都比原唱慢了約 ' + res.timing.sec + ' 秒，原唱一開口你就開口。' : '　小提醒：每個字都比原唱早了約 ' + res.timing.sec + ' 秒，等歌詞變色再出聲。';   // 過關後才提開口、句尾（整條判斷鏈之後才加，不蓋掉過關訊息）
      if (!res.ok && res.diag.w != null) d.focusWord = wordOf(d.k, res.diag.w);
    }
    d.instr = !!d.forceListen;
    // 18A：每唱完一遍自動暫停，先讓你按「聽我剛剛唱的」跟「聽原唱這一句」對比，不再逼你連續狂重唱
    d.paused = true; d.afterSing = true; d.previewOrig = false; pauseSong();
    if (!d.done && !d.learned && d.sung >= 6){
      d.capped = true; setMapStates([d.k], 'tomorrow');
      drillMsg('這一句今天先練到這裡（可點「聽我剛剛唱的」聽回放）。練太多次喉嚨會累，明天再唱通常會更順。');
    } else if (!d.done && !res.nosound){
      drillMsg(msg.replace(/再一次。$/, '') + '可以先點「聽我剛剛唱的」對比「聽原唱這一句」，抓到感覺再' + pressAgain('再唱一次') + '重唱。');
    } else {
      drillMsg(msg);
    }
    updateCardStatus(d.k); renderDots(); renderTransport(); return;
  } else {
    d.phase = nextSingPhase(d);
    if (d.instr){ drillMsg(phaseCopy(d)); d.instr = false; }   // replace 先聽 instructions; keep real feedback on screen
  }
  drillPhaseStart();
}
function evalPass(k){
  const s = ktv.stats[k], ws = ktv.wstats[k] || [];
  if (!s || s.heard < 30) return {nosound:true};
  const noW = !s.wt;
  const sung = ws.map((w,i)=>({w,i})).filter(x => x.w && (x.w.h > 0 || x.w.slide || x.w.fall));
  const w0 = sung.length && ktv.words && ktv.words[k] && ktv.words[k][sung[0].i] ? ktv.words[k][sung[0].i][0] : null;
  const slide = (noW ? s.firstOn === true : !!(sung.length && sung[0].w.slide)) && !origSlideAt(noW ? ktv.times[k] : w0);   // 原唱這裡也帶上來：不提醒
  const fall = noW ? s.lastOff === true : !!(sung.length && sung[sung.length-1].w.fall);
  const dg = diagnoseLine(k);
  // 過關只看「在音上」（原唱自己也常帶滑音、句尾放掉，拿它們當過關條件會冤枉人）；開口、句尾改成過關後的提示（slide／fall）
  if (s.ref && s.n < 30){   // 量不到準不準，不判過關。第四批：分清楚是「這句幾乎都是虛線框」還是「實心框夠多、但沒收到你的聲音」
    const own = ktv.melody && !ktv.solo ? ktv.melody.notes.filter(n => n.line === k) : [];
    const solid = own.filter(n => n.conf === 'high').length;
    return {ok: false, unmeasured: true, why: own.length && solid * 2 >= own.length ? 'quiet' : 'dashed', ratio: null, diag: dg, ref: s.ref, slide, fall};
  }
  const v = lineOkN(k), ratio = v.n ? v.ok / v.n : 0;   // 對好時間的數字：音都對、只是慢 0.15 秒也算過關（慢了另外提醒）
  return {ok: v.n >= 30 && ratio >= (s.ref ? 0.60 : 0.65), ratio, diag: dg, ref: s.ref, slide, fall, timing: dg.timing || null};
}
function renderDots(){
  const box = $('rdDots'); box.textContent = ''; const d = ktv.drill; if (!d) return;
  box.appendChild(document.createTextNode('第 '+Math.min(6, d.sung + (d.done || d.capped ? 0 : 1))+' 次'));
  d.passes.forEach(p => box.appendChild(el('i', p.ok ? 'pass' : 'fail')));
}
function updateCardStatus(k, e){
  e = e || document.getElementById('cardst-'+k); if (!e) return;
  const log = ktv.drillLog, d = ktv.drill && ktv.drill.k === k ? ktv.drill : null;
  if (d) log[k] = {passes: d.passes.map(p => ({ok:p.ok, r:p.ratio})), done: d.done, capped: d.capped};
  const L = log[k]; if (!L || !L.passes.length){ e.textContent = ''; return; }
  e.textContent = '跟唱：' + L.passes.map((p,i)=>'第'+(i+1)+'次 '+(p.r != null ? pctTxt(p.r) : '')+(p.ok?' ✓':'')).join('・') + (L.done ? '　✓ 今天學會了' : L.capped ? '　明天再練' : '');
}
function drillRecStart(){
  const d = ktv.drill; if (!d || !st.stream || !window.MediaRecorder) return;
  try {
    const mime = pickMime(), r = new MediaRecorder(micRecStream(), mime ? {mimeType:mime} : undefined), ch = [];
    r.ondataavailable = e => { if (e.data && e.data.size) ch.push(e.data); };
    r.onstop = () => {
      const u = URL.createObjectURL(new Blob(ch, {type: r.mimeType || 'audio/webm'}));
      d.urls.push(u); d.lastUrl = u;
      if (ui.state === 'drill' && ktv.drill === d) renderTransport();
    };
    r.start(); d.rec = r;
  } catch(e){}
}
// discard: a pass cut off in the middle is thrown away, so 「聽我剛剛唱的」 keeps the last whole pass
function drillRecStop(discard){ const d = ktv.drill; if (d && d.rec){ const r = d.rec; d.rec = null; if (discard) r.onstop = null; try { if (r.state !== 'inactive') r.stop(); } catch(e){} } }
function revokeDrillUrls(){ const d = ktv.drill; if (d && d.urls){ d.urls.forEach(u => URL.revokeObjectURL(u)); d.urls = []; d.lastUrl = null; } }
let drillAudio = null;
function drillPlayMine(){
  const d = ktv.drill;
  if (!d || !d.lastUrl){ toast('還沒有你唱的這一句。輪到「換你唱」時唱一次，就可以聽。'); return; }
  drillRecStop(true); d.paused = true; d.previewOrig = false; pauseSong();
  if (drillAudio) drillAudio.pause();
  drillAudio = new Audio(d.lastUrl); drillAudio.play().catch(()=>{});
  d.instr = true; drillMsg('正在播你剛剛唱的。可以再點「聽原唱這一句」A/B 對比，或' + pressAgain('再唱一次') + '再唱。');
  renderTransport();
}
function drillPlayOriginal(){
  const d = ktv.drill; if (!d) return;
  drillRecStop(true);
  if (drillAudio) drillAudio.pause();
  d.paused = true; d.previewOrig = true;
  seekPlay(d.a, true);
  d.instr = true; drillMsg('正在播原唱這一句（播完自動停）。可再點「聽我剛剛唱的」對比，或' + pressAgain('再唱一次') + '再唱。');
  renderTransport();
}
function nextDrillLine(k){
  const cards = ktv.live ? workList().lines : [];   // 跟唱完畫面「今天練這幾句」同一份
  const i = cards.indexOf(k);
  const nk = i >= 0 ? (i + 1 < cards.length ? cards[i+1] : null) : (k + 1 < ktv.lines.length ? k + 1 : null);
  if (nk == null){ exitDrill(); return; }
  enterDrill(nk);
}
function exitDrill(){
  drillRecStop(true); restoreDrillLine(); demoStopAudio(); if (drillAudio) drillAudio.pause(); revokeDrillUrls();
  syncMicEco(false);
  pauseSong(); const k = ktv.drill ? ktv.drill.k : null; ktv.drill = null;
  if (ktv.live){ setState('review'); renderReview(ktv.live); if (k != null) showLineCard(k); }
  else setState('ready');
}
