// =====================================================================
// 電腦版「懸浮歌詞」（Document Picture-in-Picture 永遠置頂小視窗）
// =====================================================================
var pipWin = null, pipMode = '', pipTimer = null, pipRaf = 0, pipTimerHost = null, pipDom = null, pipSig = '';
var pipClk = { rawT: null, atMs: 0, rate: 1, vid: '' };
var PIP_FS_KEY = 'sing-pip-fs';
function canPipLyrics(){
  const apiOk = !!(typeof window !== 'undefined' && window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === 'function');
  if (!apiOk) return false;
  const isMob = (window.matchMedia && window.matchMedia('(max-width:700px)').matches) || (window.innerWidth > 0 && window.innerWidth <= 700);
  return !isMob;
}
function pipReadFs(){
  let v = 22;
  try { const n = Number(sget(PIP_FS_KEY, 22)); if (isFinite(n)) v = n; } catch(e){}
  return Math.max(16, Math.min(36, Math.round(v)));
}
function pipFitText(){
  if (!pipDom || !pipDom.body || !pipDom.cur) return;
  const body = pipDom.body, cur = pipDom.cur, nxt = pipDom.next;
  cur.style.fontSize = '';
  if (nxt){ nxt.style.fontSize = ''; nxt.style.display = ''; }
  const bodyH = body.clientHeight;
  if (!bodyH) return;
  // 若視窗極端矮（< 34px），暫時藏起下一句保住主歌詞完整
  if (nxt && bodyH < 34) nxt.style.display = 'none';
  if (body.scrollHeight <= bodyH) return;
  const cs = pipWin && pipWin.getComputedStyle ? pipWin.getComputedStyle(cur) : null;
  const ns = nxt && pipWin && pipWin.getComputedStyle ? pipWin.getComputedStyle(nxt) : null;
  let curFs = parseFloat((cs && cs.fontSize) || '20') || 20;
  let nxtFs = parseFloat((ns && ns.fontSize) || '12') || 12;
  for (let i = 0; i < 12 && body.scrollHeight > bodyH && curFs > 10; i++){
    const ratio = Math.min(0.9, Math.sqrt(bodyH / Math.max(bodyH + 1, body.scrollHeight)));
    curFs = Math.max(10, Math.floor(curFs * ratio));
    cur.style.fontSize = curFs + 'px';
    if (nxt && nxt.style.display !== 'none'){
      nxtFs = Math.max(9, Math.floor(Math.min(nxtFs * ratio, curFs * 0.72)));
      nxt.style.fontSize = nxtFs + 'px';
    }
  }
  if (nxt && body.scrollHeight > bodyH) nxt.style.display = 'none';
}
function pipSetFs(px){
  const v = Math.max(16, Math.min(36, Math.round(px)));
  sset(PIP_FS_KEY, v);
  if (pipDom){
    pipDom.root.style.setProperty('--pip-fs', v + 'px');
    pipDom.fsDec.disabled = v <= 16;
    pipDom.fsInc.disabled = v >= 36;
    pipFitText();
  }
  return v;
}
function updatePipBtn(){
  const ok = canPipLyrics();
  const open = !!(pipWin && !pipWin.closed);
  const openLy = open && pipMode === 'lyrics';
  const openMini = open && pipMode === 'mini';
  for (const id of ['pipLyBtn', 'lmPipBtn', 'miniPipBtn']){
    const b = $(id); if (!b) continue;
    b.hidden = !ok;
    b.classList.toggle('on', openLy);
    b.setAttribute('aria-pressed', openLy ? 'true' : 'false');
    b.title = openLy ? '關閉懸浮歌詞視窗' : '開啟黑膠懸浮歌詞視窗';
  }
  const pinB = $('miniPinBtn');
  if (pinB){
    const nativeAvail = !!(DesktopMiniMod && DesktopMiniMod.isAvail());
    const nativeOpen = !!(DesktopMiniMod && DesktopMiniMod.isOpen());
    const on = nativeAvail ? nativeOpen : openMini;
    pinB.hidden = !nativeAvail && !ok;
    pinB.classList.toggle('on', on);
    pinB.setAttribute('aria-pressed', on ? 'true' : 'false');
    pinB.title = nativeAvail
      ? (nativeOpen ? '關閉桌面無邊框置頂迷你播放條' : '釘選為桌面無邊框置頂迷你播放條（點歌名展開同款歌單）')
      : (openMini ? '收回桌面懸浮迷你播放器' : '釘選迷你播放器到桌面置頂懸浮');
  }
}
async function pipStepSong(delta){
  if (ktv.rec || ui.state === 'singing'){ toast('正在錄音中，請先結束或放棄再切歌', 2200, 'now'); return; }
  if (ui.state === 'review' || ui.state === 'drill'){ ktv.viewing = null; ktv.drill = null; stopPlayback(); }
  if (ktv.server && !ui.favLoaded && !ui._favLoading){ try { await ensureFavLoaded(); } catch(e){} }
  if (typeof listenStepSong === 'function') listenStepSong(delta, true);
  setTimeout(syncPipLyrics, 120);
}
function pipStepLine(delta){
  if (!ktv.lines || !ktv.lines.length) return;
  const cur = ktv.i >= 0 ? ktv.i : 0;
  const next = Math.max(0, Math.min(ktv.lines.length - 1, cur + delta));
  onLineClick(next);
  if (ktv.times && ktv.times[next] != null) updateSongSeek(Math.max(0, ktv.times[next] + ktv.offset - 2.0), true);
  syncPipLyrics();
}
function pipIsPlaying(){
  try {
    if (ktv.playIntent && performance.now() < ktv.playIntent.until){
      return !!ktv.playIntent.want;
    }
    if (typeof mix !== 'undefined' && mix.stemsActive){
      const els = [mix.vocEl, mix.instEl, mix.aiEl].filter(Boolean);
      if (els.some(a => !a.paused && !a.ended)) return true;
    }
    const p = ktv.player;
    if (p && typeof p.getPlayerState === 'function'){
      const s = p.getPlayerState();
      if (s === 1 || s === 3) return true;
      if (s === 2 || s === 0 || s === 5 || s === -1) return false;
    }
  } catch(e){}
  return !!ktv.playing;
}
function pipTogglePlay(){
  try {
    if (pipIsPlaying()){
      pauseSong();
    } else {
      const p = ktv.player;
      ktv.playIntent = { want: true, until: performance.now() + 1100 };
      if (typeof mixStemsPlayable === 'function' && mixStemsPlayable() && typeof mix !== 'undefined'){
        const useAi = !!(mix.aiMode && mix.aiReadyVid === ktv.videoId && mix.aiEl);
        try { if (mix.instEl && mix.instOn) mix.instEl.play().catch(()=>{}); } catch(e){}
        try { if (useAi && mix.vocOn) mix.aiEl.play().catch(()=>{}); else if (mix.vocEl && mix.vocOn) mix.vocEl.play().catch(()=>{}); } catch(e){}
      }
      if (p && typeof p.playVideo === 'function') p.playVideo();
      ktv.playing = true;
      if (typeof syncRailCtrl === 'function') syncRailCtrl();
      if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
      if (typeof renderTopActSlot === 'function') renderTopActSlot();
      if (typeof updCdDeck === 'function') updCdDeck();
      const seq = ktv.loadSeq;
      setTimeout(() => {
        if (ktv.loadSeq !== seq) return;
        if (ktv.playIntent && ktv.playIntent.want === true){
          ktv.playIntent = null;
          let stillStopped = true;
          try {
            if (typeof mix !== 'undefined' && mix.stemsActive){
              const els = [mix.vocEl, mix.instEl, mix.aiEl].filter(Boolean);
              if (els.some(a => !a.paused && !a.ended)) stillStopped = false;
            }
            const pl = ktv.player;
            if (pl && typeof pl.getPlayerState === 'function'){
              const s = pl.getPlayerState();
              if (s === 1 || s === 3) stillStopped = false;
            }
          } catch(e){}
          if (stillStopped){
            ktv.playing = false;
            if (typeof syncRailCtrl === 'function') syncRailCtrl();
            if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
            if (typeof updCdDeck === 'function') updCdDeck();
            if (typeof syncPipLyrics === 'function') syncPipLyrics();
          }
        }
      }, 1150);
    }
  } catch(e){}
  setTimeout(() => {
    if (typeof syncPipLyrics === 'function') syncPipLyrics();
    if (typeof syncRailCtrl === 'function') syncRailCtrl();
    if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
    if (typeof renderTopActSlot === 'function') renderTopActSlot();
  }, 60);
}
function closePipLyrics(fromPageHide){
  if (pipRaf){
    try { (pipTimerHost && typeof pipTimerHost.cancelAnimationFrame === 'function' ? pipTimerHost : window).cancelAnimationFrame(pipRaf); } catch(e){}
    pipRaf = 0;
  }
  if (pipTimer != null){
    try { (pipTimerHost && typeof pipTimerHost.clearInterval === 'function' ? pipTimerHost : window).clearInterval(pipTimer); } catch(e){}
    pipTimer = null;
    pipTimerHost = null;
  }
  pipClk = { rawT: null, atMs: 0, rate: 1, vid: '' };
  const w = pipWin;
  pipWin = null;
  pipMode = '';
  pipDom = null;
  pipSig = '';
  if (w && !fromPageHide){
    try { if (!w.closed && typeof w.close === 'function') w.close(); } catch(e){}
  }
  updatePipBtn();
}
function pipCoverMode(){
  const c = (document.documentElement && document.documentElement.dataset && document.documentElement.dataset.cover) || sget('sing-ui-cover', 'sleeve') || 'sleeve';
  return (c === 'cover' || c === 'sleeve' || c === 'vinyl') ? c : 'sleeve';
}
function pipCycleCover(){
  const order = ['sleeve', 'vinyl', 'cover'];
  const cur = pipCoverMode();
  const nxt = order[(order.indexOf(cur) + 1) % order.length];
  if (typeof applyCoverPref === 'function') applyCoverPref(nxt);
  else {
    document.documentElement.dataset.cover = nxt;
    sset('sing-ui-cover', nxt);
    for (const sid of ['prefCoverSeg', 'lmCoverSwitch']){
      const seg = $(sid);
      if (!seg) continue;
      seg.querySelectorAll('button[data-val]').forEach(b => {
        const on = b.dataset.val === nxt;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    }
  }
  if (pipDom && pipDom.root) pipDom.root.dataset.cover = nxt;
  if (pipDom && pipDom.covBtn){
    const nm = nxt === 'sleeve' ? '封套' : (nxt === 'vinyl' ? '黑膠' : '封面');
    pipDom.covBtn.textContent = nm;
    pipDom.covBtn.title = '切換封面樣式（目前：' + nm + '；點此輪切封套／黑膠／封面）';
  }
}
function pipSmoothTime(playing){
  let raw = (typeof activePlayTime === 'function') ? activePlayTime() : ytTime();
  if (raw == null){
    try {
      if (ktv.player && typeof ktv.player.getCurrentTime === 'function'){
        const v = ktv.player.getCurrentTime();
        if (typeof v === 'number' && isFinite(v)) raw = v;
      }
    } catch(e){}
  }
  const now = performance.now();
  // 與主頁共用同一套平滑鎖相時鐘（含 YT +120ms 傳輸補償與本機分軌精準秒數）
  if (typeof syncSmoothClock === 'function' && typeof raw === 'number' && isFinite(raw) && !ktv.seeking){
    syncSmoothClock(raw, now);
  }
  if (typeof ltNow === 'function'){
    const baseLt = ltNow({ micLag: false, visualLead: false });
    if (baseLt != null && isFinite(baseLt)){
      const off = isNum(ktv.offset) ? ktv.offset : 0;
      return Math.max(0, baseLt + off);
    }
  }
  const curVid = String(ktv.videoId || '');
  let rate = 1;
  try {
    if (typeof ktv.rate === 'number' && isFinite(ktv.rate) && ktv.rate > 0.2) rate = ktv.rate;
  } catch(e){}
  if (raw == null || !isFinite(raw)) return null;
  if (!playing || pipClk.vid !== curVid || pipClk.rawT == null || Math.abs(raw - pipClk.rawT) > 0.004){
    const pred = (playing && pipClk.vid === curVid && pipClk.rawT != null)
      ? (pipClk.rawT + Math.min(0.45, Math.max(0, (now - pipClk.atMs) / 1000)) * pipClk.rate)
      : raw;
    if (playing && pipClk.vid === curVid && pipClk.rawT != null && raw < pred && (pred - raw) < 0.09){
      return pred;
    }
    pipClk = { rawT: raw, atMs: now, rate, vid: curVid };
    return raw;
  }
  const dt = Math.min(0.32, Math.max(0, (now - pipClk.atMs) / 1000));
  return pipClk.rawT + dt * pipClk.rate;
}
function buildPipDom(w){
  const doc = w.document;
  doc.title = (ktv.song ? ktv.song + ' — ' : '') + '懸浮歌詞';
  if (doc.head) doc.head.textContent = '';
  if (doc.body) doc.body.textContent = '';
  const stEl = doc.createElement('style');
  stEl.textContent = [
    ':root{--pip-fs:20px;--bg:#08090d;--fg:#f4f6fb;--muted:#8f9bb3;--accent:#89a8ff;--line:rgba(255,255,255,.09)}',
    '*{box-sizing:border-box;margin:0;padding:0}',
    'html,body{width:100%;height:100%;overflow:hidden;background:var(--bg);color:var(--fg);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased;user-select:none}',
    '#pipRoot{position:relative;display:flex;flex-direction:column;width:100%;height:100%;background:var(--bg);overflow:hidden;box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}',
    /* 氛圍背景：極細膩封面流光色暈＋OLED 霧黑玻璃壓暗，高質感零混濁 */
    '#pipBg{position:absolute;inset:-28px;z-index:0;background-size:cover;background-position:center;filter:blur(34px) saturate(1.45) brightness(.32);opacity:0;pointer-events:none;transition:opacity .45s ease;transform:scale(1.08)}',
    '#pipBg.hasArt{opacity:.90}',
    '#pipBg::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 68% 95% at 14% 52%,rgba(var(--vinyl-rgb,124,155,255),.22),rgba(8,9,13,.76) 54%,rgba(8,9,13,.94) 100%)}',
    /* 懸浮控制條：靜謐隱身，移入才優雅浮現 */
    '#pipBar{position:absolute;left:0;right:0;top:0;z-index:8;display:flex;align-items:center;gap:6px;height:28px;padding:0 8px 0 12px;background:linear-gradient(180deg,rgba(8,9,13,.92) 0%,rgba(8,9,13,.56) 76%,transparent 100%);opacity:0;pointer-events:none;transition:opacity .18s ease}',
    '#pipRoot:hover #pipBar,#pipBar:focus-within{opacity:1;pointer-events:auto}',
    '@media (min-height:178px){#pipBar{position:relative;background:rgba(8,9,13,.52);border-bottom:1px solid rgba(255,255,255,.06);opacity:1;pointer-events:auto}}',
    '#pipSong{flex:1 1 auto;min-width:0;font-size:11.5px;font-weight:600;color:rgba(218,226,242,.82);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.01em}',
    '#pipCtrl{display:inline-flex;align-items:center;gap:2px;flex:none}',
    '#pipCtrl button{display:inline-flex;align-items:center;justify-content:center;height:22px;min-width:24px;padding:0 6px;border-radius:6px;border:none;background:transparent;color:rgba(214,224,242,.78);font-size:11px;font-weight:600;cursor:pointer;line-height:1;transition:background .12s,color .12s}',
    '#pipCtrl button[hidden]{display:none !important}',
    '#pipCtrl button:hover:not(:disabled){background:rgba(255,255,255,.12);color:#fff}',
    '#pipCtrl button.on{color:#f4f6fb;background:rgba(255,255,255,.16)}',
    '#pipCtrl button.recStart{color:#ff7b7b;background:rgba(255,107,107,.12)}',
    '#pipCtrl button.recStart:hover{background:rgba(255,107,107,.24);color:#fff}',
    '#pipCtrl button.recStop{color:#fff;background:rgba(125,156,255,.32)}',
    '#pipCtrl button.recCancel{color:#ffb3a8}',
    '#pipCtrl button:disabled{opacity:.35;cursor:default}',
    '#pipCtrl button svg{width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block}',
    '#pipCtrl button svg.fill{fill:currentColor;stroke:none}',
    /* 主舞台：支援三種封面樣式（封面／黑膠封套／黑膠唱片）＋右側無閃爍 60fps KTV 雙行歌詞 */
    '#pipStage{position:relative;z-index:2;flex:1 1 auto;min-height:0;display:flex;align-items:center;gap:16px;padding:12px 16px 18px 14px;overflow:hidden}',
    '#pipArtSlot{position:relative;flex:none;display:flex;align-items:center;cursor:pointer}',
    '#pipArtWrap{position:relative;z-index:2;flex:none;width:clamp(56px,56vh,82px);height:clamp(56px,56vh,82px);border-radius:11px;overflow:hidden;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 26px rgba(0,0,0,.68),0 0 28px rgba(var(--vinyl-rgb,124,155,255),.22);transition:transform .18s ease,border-color .18s ease,border-radius .2s ease}',
    '#pipArtSlot:hover #pipArtWrap{transform:scale(1.03);border-color:rgba(255,255,255,.28)}',
    '#pipDiscArt{width:100%;height:100%;object-fit:cover;display:block}',
    '#pipDiscArt[hidden]{display:none}',
    '#pipVinylHole{display:none;position:absolute;left:50%;top:50%;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:#090a0e;border:2px solid rgba(255,255,255,.28);box-shadow:0 0 0 4px rgba(10,12,18,.55);pointer-events:none;z-index:3}',
    /* 黑膠封套樣式：右側探出會旋轉的真實黑膠片 */
    '#pipVinylPeek{display:none;position:relative;z-index:1;width:clamp(50px,50vh,74px);height:clamp(50px,50vh,74px);margin-left:calc(clamp(50px,50vh,74px) * -0.56);border-radius:50%;background:radial-gradient(circle,#11131a 0 18%,rgba(var(--vinyl-rgb,124,155,255),.72) 19% 32%,#0d0f15 33% 36%,#1a1d27 37% 39%,#0e1017 40% 56%,#1b1f2a 57% 59%,#0d0f15 60% 78%,#1c202c 79% 81%,#0a0c11 82% 100%);border:1px solid rgba(255,255,255,.14);box-shadow:0 6px 18px rgba(0,0,0,.65);transition:transform .28s cubic-bezier(.22,1,.36,1)}',
    '#pipVinylPeek::after{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 30deg,transparent 0 28deg,rgba(255,255,255,.13) 42deg,transparent 62deg 208deg,rgba(255,255,255,.10) 224deg,transparent 244deg)}',
    '@keyframes pipSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}',
    '#pipRoot[data-cover="sleeve"] #pipVinylPeek{display:block;transform:translateX(-6px)}',
    '#pipRoot[data-cover="sleeve"].playing #pipVinylPeek{transform:translateX(0);animation:pipSpin 11s linear infinite}',
    '#pipRoot[data-cover="vinyl"] #pipArtWrap{border-radius:50%;padding:6px;background:radial-gradient(circle,#12141c 0 42%,#1d212d 43% 45%,#0f1118 46% 68%,#1d212d 69% 71%,#0c0e14 72% 100%)}',
    '#pipRoot[data-cover="vinyl"] #pipDiscArt{border-radius:50%}',
    '#pipRoot[data-cover="vinyl"] #pipVinylHole{display:block}',
    '#pipRoot[data-cover="vinyl"].playing #pipArtWrap{animation:pipSpin 14s linear infinite}',
    '#pipArtOverlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(7,9,14,.50);color:#fff;opacity:0;transition:opacity .15s ease;pointer-events:none;z-index:4;border-radius:inherit}',
    '#pipArtSlot:hover #pipArtOverlay{opacity:1}',
    '#pipArtOverlay svg{width:22px;height:22px;fill:currentColor}',
    '@media (max-width:300px),(max-height:76px){#pipArtSlot{display:none}#pipStage{padding:8px 14px 14px}}',
    '#pipBody{flex:1 1 auto;min-width:0;min-height:0;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:4px;text-align:left;overflow:hidden}',
    '#pipMetaEyebrow{width:100%;font-size:11px;font-weight:600;color:rgba(176,189,214,.58);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.02em;line-height:1.2}',
    '@media (max-height:112px){#pipMetaEyebrow{display:none}}',
    '#pipCur{width:100%;font-size:clamp(14px,min(var(--pip-fs,20px),22vh),24px);font-weight:800;line-height:1.30;color:#ffffff;letter-spacing:.012em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;overflow-wrap:anywhere}',
    '#pipCur.med{font-size:clamp(13px,min(calc(var(--pip-fs,20px) * 0.88),19vh),21px);line-height:1.30}',
    '#pipCur.long{font-size:clamp(12px,min(calc(var(--pip-fs,20px) * 0.78),16.5vh),18.5px);line-height:1.28}',
    '#pipCur.xlong{font-size:clamp(11.5px,min(calc(var(--pip-fs,20px) * 0.70),15vh),16.5px);line-height:1.26}',
    '#pipCur.empty,#pipCur.intro{color:#9aa7bf;font-weight:600;font-size:clamp(12px,min(calc(var(--pip-fs,20px) * 0.78),17vh),18.5px);-webkit-line-clamp:1}',
    /* 零閃爍 60fps GPU clip-path KTV 逐字掃描（徹底棄用 background-clip:text 與 transition:color） */
    '#pipCur .w{position:relative;display:inline-block;white-space:pre;color:rgba(202,213,234,.40)}',
    '#pipCur .w.done{color:#ffffff}',
    '#pipCur .w.now::after{content:attr(data-t);position:absolute;left:0;top:0;color:#ffffff;white-space:pre;pointer-events:none;clip-path:inset(0 calc(100% - var(--p,0%)) 0 0);will-change:clip-path}',
    '#pipNextLine{width:100%;font-size:clamp(11px,min(calc(var(--pip-fs,20px) * 0.56),12.5vh),14px);font-weight:500;line-height:1.3;color:rgba(164,178,204,.58);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:1.2em;flex:none}',
    /* 底部可點擊／拖曳進度條（14px 好點觸區＋平時 3px 極簡細條、移入展開 5px 並出現圓點與秒數氣泡） */
    '#pipProg{position:absolute;left:0;right:0;bottom:0;height:14px;display:flex;align-items:flex-end;cursor:pointer;z-index:9;touch-action:none}',
    '#pipProgTrack{position:relative;width:100%;height:3px;background:rgba(255,255,255,.10);transition:height .14s ease,background .14s ease}',
    '#pipProg:hover #pipProgTrack,#pipProg.dragging #pipProgTrack{height:5px;background:rgba(255,255,255,.18)}',
    '#pipProgFill{position:absolute;left:0;top:0;bottom:0;width:100%;transform-origin:left center;transform:scaleX(0);background:linear-gradient(90deg,rgba(var(--vinyl-rgb,124,155,255),.85),#dce7ff);will-change:transform}',
    '#pipProgHead{position:absolute;top:50%;left:0%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:#ffffff;box-shadow:0 0 8px rgba(255,255,255,.75);opacity:0;transform:scale(.6);transition:opacity .14s ease,transform .14s ease;pointer-events:none}',
    '#pipProg:hover #pipProgHead,#pipProg.dragging #pipProgHead{opacity:1;transform:scale(1)}',
    '#pipProgTip{position:absolute;bottom:14px;left:0;transform:translateX(-50%);padding:2px 7px;border-radius:6px;background:rgba(12,15,22,.94);border:1px solid rgba(255,255,255,.14);color:#f3f6fb;font-size:10.5px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .12s ease;box-shadow:0 4px 12px rgba(0,0,0,.6)}',
    '#pipProgTip.show{opacity:1}'
  ].join('\n');
  if (doc.head) doc.head.appendChild(stEl);
  const root = doc.createElement('div'); root.id = 'pipRoot';
  root.dataset.cover = pipCoverMode();
  const bg = doc.createElement('div'); bg.id = 'pipBg';
  const bar = doc.createElement('div'); bar.id = 'pipBar';
  const song = doc.createElement('div'); song.id = 'pipSong';
  const ctrl = doc.createElement('div'); ctrl.id = 'pipCtrl';
  const mkBtn = (id, title, txt) => {
    const b = doc.createElement('button'); b.id = id; b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
    if (txt) b.textContent = txt;
    return b;
  };
  const mkSvg = (paths, filled) => {
    const ns = 'http://www.w3.org/2000/svg';
    const s = doc.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    if (filled) s.setAttribute('class', 'fill');
    paths.forEach(d => { const p = doc.createElementNS(ns, 'path'); p.setAttribute('d', d); s.appendChild(p); });
    return s;
  };
  const recStart = mkBtn('pipRecStart', '開始錄音'); recStart.className = 'recStart'; recStart.appendChild(mkSvg(['M12 6a6 6 0 1 0 0 12 6 6 0 1 0 0-12z'], true));
  const recStop = mkBtn('pipRecStop', '結束錄音並分析'); recStop.className = 'recStop'; recStop.hidden = true; recStop.appendChild(mkSvg(['M6 6h12v12H6z'], true));
  const recCancel = mkBtn('pipRecCancel', '放棄這次錄音'); recCancel.className = 'recCancel'; recCancel.hidden = true; recCancel.appendChild(mkSvg(['M6 6l12 12', 'M18 6L6 18']));
  const covCur = pipCoverMode();
  const covLbl = covCur === 'sleeve' ? '封套' : (covCur === 'vinyl' ? '黑膠' : '封面');
  const covBtn = mkBtn('pipCoverBtn', '切換封面樣式（封套／黑膠／封面）', covLbl);
  const shufBtn = mkBtn('pipShuf', '隨機播放'); shufBtn.appendChild(mkSvg(['M16 3h5v5', 'M4 20L21 3', 'M21 16v5h-5', 'M15 15l6 6', 'M4 4l5 5']));
  const prevBtn = mkBtn('pipPrev', '上一首'); prevBtn.appendChild(mkSvg(['M6 6v12', 'M18 6l-9 6 9 6V6z']));
  const playBtn = mkBtn('pipPlay', '播放或暫停');
  const nextBtn = mkBtn('pipNext', '下一首'); nextBtn.appendChild(mkSvg(['M18 6v12', 'M6 6l9 6-9 6V6z']));
  const fsDec = mkBtn('pipFsDec', '縮小字體', 'A-');
  const fsInc = mkBtn('pipFsInc', '放大字體', 'A+');
  const miniBtn = mkBtn('pipToMini', '切換為置頂迷你播放條');
  miniBtn.appendChild(mkSvg(['M3 7h18v10H3z', 'M7 10v4', 'M11 12h6']));
  const togglePlayFromPip = () => {
    if (ktv.rec || ui.state === 'singing'){
      if (ktv.paused) takeResume(false); else takePause();
      setTimeout(syncPipLyrics, 60);
    } else {
      if (ui.state === 'review'){ ktv.viewing = null; stopPlayback(); setState('ready'); }
      pipTogglePlay();
    }
  };
  recStart.addEventListener('click', () => { if (!ktv.rec && ui.state !== 'singing' && ktv.song) beginTake(!ktv.videoId); setTimeout(syncPipLyrics, 80); });
  recStop.addEventListener('click', () => { if (ktv.rec || ui.state === 'singing') endTake({keepPlaying: true}); setTimeout(syncPipLyrics, 80); });
  recCancel.addEventListener('click', () => { if (ktv.rec || ui.state === 'singing') cancelTake({keepPlaying: true}); setTimeout(syncPipLyrics, 80); });
  covBtn.addEventListener('click', () => pipCycleCover());
  shufBtn.addEventListener('click', () => { if (typeof toggleListenShuffle === 'function') toggleListenShuffle(); setTimeout(syncPipLyrics, 40); });
  prevBtn.addEventListener('click', () => pipStepSong(-1));
  playBtn.addEventListener('click', togglePlayFromPip);
  nextBtn.addEventListener('click', () => pipStepSong(1));
  fsDec.addEventListener('click', () => pipSetFs(pipReadFs() - 2));
  fsInc.addEventListener('click', () => pipSetFs(pipReadFs() + 2));
  miniBtn.addEventListener('click', () => { if (pipWin && !pipWin.closed) mountPipMode(pipWin, 'mini', { resize: true }); else toggleMiniDockPip(); });
  ctrl.append(recStart, recStop, recCancel, covBtn, shufBtn, prevBtn, playBtn, nextBtn, fsDec, fsInc, miniBtn);
  bar.append(song, ctrl);
  const stage = doc.createElement('div'); stage.id = 'pipStage';
  const artSlot = doc.createElement('div'); artSlot.id = 'pipArtSlot'; artSlot.title = '點擊播放或暫停（右鍵切換封面樣式）';
  artSlot.addEventListener('click', togglePlayFromPip);
  artSlot.addEventListener('contextmenu', ev => { ev.preventDefault(); pipCycleCover(); });
  const artWrap = doc.createElement('div'); artWrap.id = 'pipArtWrap';
  const discArt = doc.createElement('img'); discArt.id = 'pipDiscArt'; discArt.alt = ''; discArt.hidden = true;
  const vinylHole = doc.createElement('span'); vinylHole.id = 'pipVinylHole';
  const artOv = doc.createElement('div'); artOv.id = 'pipArtOverlay';
  artWrap.append(discArt, vinylHole, artOv);
  const vinylPeek = doc.createElement('span'); vinylPeek.id = 'pipVinylPeek';
  artSlot.append(artWrap, vinylPeek);
  const body = doc.createElement('div'); body.id = 'pipBody';
  const eyebrow = doc.createElement('div'); eyebrow.id = 'pipMetaEyebrow';
  const cur = doc.createElement('div'); cur.id = 'pipCur';
  const next = doc.createElement('div'); next.id = 'pipNextLine';
  body.append(eyebrow, cur, next);
  stage.append(artSlot, body);
  // 底部可拖曳／點擊進度條
  const prog = doc.createElement('div'); prog.id = 'pipProg'; prog.title = '點擊或左右拖曳調整播放進度';
  const progTrack = doc.createElement('div'); progTrack.id = 'pipProgTrack';
  const progFill = doc.createElement('div'); progFill.id = 'pipProgFill';
  const progHead = doc.createElement('div'); progHead.id = 'pipProgHead';
  const progTip = doc.createElement('div'); progTip.id = 'pipProgTip';
  progTrack.append(progFill, progHead);
  prog.append(progTip, progTrack);
  let progDrag = false, progDragFrac = 0;
  const getProgDur = () => {
    const d1 = typeof ytDur === 'function' ? (ytDur() || 0) : 0;
    const d2 = (ktv.videoDur && isFinite(ktv.videoDur)) ? ktv.videoDur : 0;
    return Math.max(d1, d2);
  };
  const fracFromEv = ev => {
    const rc = prog.getBoundingClientRect();
    return Math.max(0, Math.min(1, (ev.clientX - rc.left) / Math.max(1, rc.width)));
  };
  const paintProg = (frac, showTip, dur) => {
    const f = Math.max(0, Math.min(1, frac));
    progFill.style.transform = 'scaleX(' + f.toFixed(4) + ')';
    progHead.style.left = (f * 100).toFixed(2) + '%';
    if (showTip && dur > 0){
      const sec = f * dur;
      progTip.textContent = mmss(sec) + ' / ' + mmss(dur);
      const rc = prog.getBoundingClientRect();
      const px = Math.max(36, Math.min(Math.max(36, rc.width - 36), f * rc.width));
      progTip.style.left = px.toFixed(1) + 'px';
      progTip.classList.add('show');
    } else {
      progTip.classList.remove('show');
    }
  };
  prog.addEventListener('pointerdown', ev => {
    if (ktv.rec || ui.state === 'singing') return;
    const dur = getProgDur();
    if (dur <= 0) return;
    ev.preventDefault();
    progDrag = true;
    prog.classList.add('dragging');
    try { prog.setPointerCapture(ev.pointerId); } catch(e){}
    progDragFrac = fracFromEv(ev);
    paintProg(progDragFrac, true, dur);
  });
  prog.addEventListener('pointermove', ev => {
    const dur = getProgDur();
    if (progDrag){
      progDragFrac = fracFromEv(ev);
      paintProg(progDragFrac, true, dur);
    } else if (dur > 0 && !ktv.rec){
      const f = fracFromEv(ev);
      const sec = f * dur;
      progTip.textContent = mmss(sec) + ' / ' + mmss(dur);
      const rc = prog.getBoundingClientRect();
      const px = Math.max(36, Math.min(Math.max(36, rc.width - 36), f * rc.width));
      progTip.style.left = px.toFixed(1) + 'px';
      progTip.classList.add('show');
    }
  });
  const finishProgDrag = commit => {
    if (!progDrag) return;
    progDrag = false;
    prog.classList.remove('dragging');
    progTip.classList.remove('show');
    const dur = getProgDur();
    if (commit && dur > 0 && typeof seekPlay === 'function'){
      const target = Math.max(0, Math.min(dur - 0.2, progDragFrac * dur));
      pipClk = { rawT: target, atMs: performance.now(), rate: 1, vid: String(ktv.videoId || '') };
      seekPlay(target, pipIsPlaying());
      syncPipLyrics();
    }
  };
  prog.addEventListener('pointerup', () => finishProgDrag(true));
  prog.addEventListener('pointercancel', () => finishProgDrag(false));
  prog.addEventListener('pointerleave', () => { if (!progDrag) progTip.classList.remove('show'); });
  root.append(bg, bar, stage, prog);
  doc.body.appendChild(root);
  pipDom = { doc, root, bg, body, disc: artWrap, discArt, artOv, eyebrow, prog, progFill, progHead, isProgDrag: () => progDrag, paintProg, covBtn, lastVid: '', song, recStart, recStop, recCancel, shufBtn, prevBtn, playBtn, nextBtn, fsDec, fsInc, cur, next, spans: null, lastPlaying: null, mkSvg };
  w.addEventListener('resize', pipFitText);
  pipSetFs(pipReadFs());
}
function syncPipLyrics(){
  if (!pipWin || !pipDom) return;
  if (pipWin.closed){ closePipLyrics(true); return; }
  const recNow = !!(ktv.rec || ui.state === 'singing');
  const playing = recNow ? !ktv.paused : pipIsPlaying();
  const t = pipSmoothTime(playing);
  const off = isNum(ktv.offset) ? ktv.offset : 0;
  const ltUni = (typeof ltNow === 'function') ? ltNow({ micLag: false, visualLead: true }) : null;
  const lt = (ltUni != null && isFinite(ltUni)) ? ltUni : ((typeof t === 'number' && isFinite(t)) ? (t - off) : (ktv.lt != null ? ktv.lt : null));
  const L = ktv.lines || [], T = ktv.times;
  const show = lyCurLine(lt);

  const songLabel = ktv.song ? (ktv.artist ? ktv.song + ' — ' + ktv.artist : ktv.song) : '尚未選擇歌曲';
  if (pipDom.song.textContent !== songLabel){
    pipDom.song.textContent = songLabel;
    pipDom.song.title = songLabel;
    if (pipDom.eyebrow) pipDom.eyebrow.textContent = songLabel;
    try { pipWin.document.title = (ktv.song ? ktv.song + ' — ' : '') + '懸浮歌詞'; } catch(e){}
  }

  if (pipDom.recStart) pipDom.recStart.hidden = recNow || !ktv.song;
  if (pipDom.recStop) pipDom.recStop.hidden = !recNow;
  if (pipDom.recCancel) pipDom.recCancel.hidden = !recNow;
  if (pipDom.shufBtn) pipDom.shufBtn.classList.toggle('on', !!ui.listenShuffle);
  // 同步封面樣式與旋轉狀態
  const wantCov = pipCoverMode();
  if (pipDom.root.dataset.cover !== wantCov){
    pipDom.root.dataset.cover = wantCov;
    if (pipDom.covBtn) pipDom.covBtn.textContent = wantCov === 'sleeve' ? '封套' : (wantCov === 'vinyl' ? '黑膠' : '封面');
  }
  pipDom.root.classList.toggle('playing', !!playing);
  if (pipDom.disc){
    const vRgb = getComputedStyle(document.documentElement).getPropertyValue('--vinyl-rgb').trim();
    if (vRgb && pipDom.lastRgb !== vRgb){
      pipDom.lastRgb = vRgb;
      pipDom.root.style.setProperty('--vinyl-rgb', vRgb);
    }
    const curVid = String(ktv.videoId || '');
    if (curVid !== pipDom.lastVid){
      pipDom.lastVid = curVid;
      const artUrl = curVid ? ('https://i.ytimg.com/vi/' + encodeURIComponent(curVid) + '/mqdefault.jpg') : '';
      if (pipDom.discArt){
        if (artUrl){
          pipDom.discArt.src = artUrl;
          pipDom.discArt.hidden = false;
        } else {
          pipDom.discArt.hidden = true;
          pipDom.discArt.removeAttribute('src');
        }
      }
      if (pipDom.bg){
        if (artUrl){
          pipDom.bg.style.backgroundImage = 'url("' + artUrl + '")';
          pipDom.bg.classList.add('hasArt');
        } else {
          pipDom.bg.style.backgroundImage = '';
          pipDom.bg.classList.remove('hasArt');
        }
      }
    }
  }
  if (pipDom.progFill && !(pipDom.isProgDrag && pipDom.isProgDrag())){
    const dur = Math.max(typeof ytDur === 'function' ? (ytDur() || 0) : 0, (ktv.videoDur && isFinite(ktv.videoDur)) ? ktv.videoDur : 0);
    const frac = (dur > 0 && typeof t === 'number' && isFinite(t)) ? Math.max(0, Math.min(1, t / dur)) : 0;
    pipDom.progFill.style.transform = 'scaleX(' + frac.toFixed(4) + ')';
    if (pipDom.progHead) pipDom.progHead.style.left = (frac * 100).toFixed(2) + '%';
  }
  if (pipDom.lastPlaying !== playing){
    pipDom.lastPlaying = playing;
    const svgPaths = playing ? ['M6 5h4v14H6z', 'M14 5h4v14h-4z'] : ['M7 5.2v13.6l11.2-6.8z'];
    pipDom.playBtn.textContent = '';
    pipDom.playBtn.appendChild(pipDom.mkSvg(svgPaths, true));
    if (pipDom.artOv){
      pipDom.artOv.textContent = '';
      pipDom.artOv.appendChild(pipDom.mkSvg(svgPaths, true));
    }
    pipDom.playBtn.title = playing ? '暫停' : '播放';
    pipDom.playBtn.setAttribute('aria-label', playing ? '暫停' : '播放');
    pipDom.playBtn.dataset.state = playing ? 'playing' : 'paused';
  }

  const rmOn = typeof romajiActive === 'function' && romajiActive();
  const rmSub = typeof romajiIsSubMode === 'function' && romajiIsSubMode();
  const rmMain = rmOn && !rmSub;
  const rmKey = rmOn ? (romajiEffMode() + ':' + (romajiSt.lines ? romajiSt.lines.length : 0)) : '0';
  const lyFullNow = typeof lyFull === 'function' && lyFull();   // 歌詞時間不準：小窗不顯示「現在這句」
  const hasWords = !lyFullNow && !!(show >= 0 && ktv.words && ktv.words[show] && ktv.words[show].length);
  const lineTxt = show >= 0 && L[show] ? (rmMain ? romajiLineText(show) : L[show]) : '';
  const sig = [ktv.videoId || '', ktv.song || '', L.length, lyFullNow ? 'full' : show, hasWords ? ktv.words[show].length : 0, rmKey, lyFullNow ? '' : lineTxt].join('|');
  const sigChanged = sig !== pipSig;
  if (sigChanged){
    pipSig = sig;
    pipDom.cur.textContent = '';
    pipDom.cur.className = '';
    pipDom.spans = null;
    if (!ktv.song && !L.length){
      pipDom.cur.className = 'empty';
      pipDom.cur.textContent = '尚未選擇歌曲';
    } else if (!L.length){
      pipDom.cur.className = 'empty';
      pipDom.cur.textContent = lyLoadingNow() ? '歌詞載入中…' : '找不到歌詞';
    } else if (lyFullNow){
      pipDom.cur.className = 'empty';
      pipDom.cur.textContent = '歌詞時間不準，請看網頁上的全部歌詞';
    } else if (show < 0){
      pipDom.cur.className = 'intro';
      pipDom.cur.textContent = ktv.song ? (ktv.artist ? ktv.song + ' — ' + ktv.artist : ktv.song) : '前奏中，準備進唱…';
    } else {
      const charLen = String(lineTxt || '').trim().length;
      if (charLen > 30) pipDom.cur.className = 'xlong';
      else if (charLen > 19) pipDom.cur.className = 'long';
      else if (charLen > 12) pipDom.cur.className = 'med';
      if (hasWords){
        pipDom.spans = ktv.words[show].map((w, wi) => {
          const sp = pipDom.doc.createElement('span');
          sp.className = 'w';
          const wt = rmMain ? romajiWordText(show, wi, w[2], true) : w[2];
          sp.textContent = wt;
          sp.dataset.t = wt;
          pipDom.cur.appendChild(sp);
          return sp;
        });
      } else if (T && T.length && !ktv.solo && lineTxt){
        // 沒逐字時間：拆成小段（英文以單字、其餘以字元），整句從句首到句尾線性掃過
        const toks = String(lineTxt).match(/[A-Za-z0-9'’-]+\s*|\s+|./gu) || [String(lineTxt)];
        const tot = toks.reduce((a, s) => a + s.length, 0) || 1;
        let acc = 0;
        pipDom.spans = toks.map(tk => {
          const sp = pipDom.doc.createElement('span');
          sp.className = 'w';
          sp.textContent = tk;
          sp.dataset.t = tk;
          sp._a = acc / tot; acc += tk.length; sp._b = acc / tot;
          pipDom.cur.appendChild(sp);
          return sp;
        });
      } else {
        pipDom.cur.textContent = lineTxt;
      }
    }
  }

  if (pipDom.spans && show >= 0 && lt != null){
    const lf = hasWords ? 0 : lyLineFrac(show, lt);
    for (let i = 0; i < pipDom.spans.length; i++){
      const sp = pipDom.spans[i]; if (!sp) continue;
      const f = hasWords ? lyWordFrac(show, i, lt) : lyTokFrac(lf, sp._a, sp._b);
      if (f >= 1){
        if (sp.className !== 'w done') sp.className = 'w done';
        if (sp.style.getPropertyValue('--p')) sp.style.removeProperty('--p');
      } else if (f > 0){
        if (sp.className !== 'w now') sp.className = 'w now';
        sp.style.setProperty('--p', lyPctStr(f));
      } else {
        if (sp.className !== 'w') sp.className = 'w';
        if (sp.style.getPropertyValue('--p')) sp.style.removeProperty('--p');
      }
    }
  }

  const nk = lyFullNow ? -1 : (show < 0 ? (L.length ? 0 : -1) : (show + 1 < L.length ? show + 1 : -1));
  const nextTxt = nk >= 0 && L[nk] ? (rmMain ? romajiLineText(nk) : L[nk]) : '';
  const nxtChanged = pipDom.next.textContent !== nextTxt;
  if (nxtChanged) pipDom.next.textContent = nextTxt;
  if (sigChanged || nxtChanged) pipFitText();
}
// 統一精準調整 Document PiP 視窗內容尺寸（自動補償 Chrome 標題列外框高度，保留使用者自訂寬度）
function resizePipContent(w, targetInnerW, targetInnerH, keepWidth){
  if (!w || w.closed || typeof w.resizeTo !== 'function') return false;
  try {
    const dw = (w.outerWidth && w.innerWidth) ? Math.max(0, w.outerWidth - w.innerWidth) : 16;
    const dh = (w.outerHeight && w.innerHeight) ? Math.max(0, w.outerHeight - w.innerHeight) : 38;
    const nextW = keepWidth && w.outerWidth ? Math.max(w.outerWidth, targetInnerW + dw) : (targetInnerW + dw);
    const nextH = targetInnerH + dh;
    w.resizeTo(Math.round(nextW), Math.round(nextH));
    return true;
  } catch(e){
    return false;
  }
}
// 在同一個 Document PiP 視窗內無縫熱切換模式（mini ⇄ lyrics），避免關閉重開閃爍與跨窗 user-activation 失敗
function mountPipMode(w, mode, opts){
  opts = opts || {};
  if (!w || w.closed) return false;
  if (pipRaf){
    try { (pipTimerHost || window).cancelAnimationFrame(pipRaf); } catch(e){}
    pipRaf = 0;
  }
  if (pipTimer){
    try { (pipTimerHost || window).clearInterval(pipTimer); } catch(e){}
    pipTimer = null;
  }
  pipWin = w;
  pipMode = mode;
  pipSig = '';
  pipDom = null;
  try { w.removeEventListener('resize', pipFitText); } catch(e){}
  if (w.document && w.document.head) w.document.head.textContent = '';
  if (w.document && w.document.body) w.document.body.textContent = '';
  pipTimerHost = (typeof w.setInterval === 'function') ? w : window;
  if (mode === 'lyrics'){
    if (opts.resize) resizePipContent(w, 520, 144, false);
    buildPipDom(w);
    const rafHost = (typeof w.requestAnimationFrame === 'function') ? w : window;
    const pipStep = () => {
      if (!pipWin || pipWin !== w || pipMode !== 'lyrics' || w.closed){ pipRaf = 0; return; }
      syncPipLyrics();
      pipRaf = rafHost.requestAnimationFrame(pipStep);
    };
    pipRaf = rafHost.requestAnimationFrame(pipStep);
    pipTimer = pipTimerHost.setInterval(syncPipLyrics, 250);
    syncPipLyrics();
  } else {
    if (opts.resize) resizePipContent(w, 520, 72, false);
    buildMiniPipDom(w);
    pipTimer = pipTimerHost.setInterval(syncMiniPip, 180);
    syncMiniPip();
  }
  updatePipBtn();
  return true;
}
const PIP_UNSUPPORTED_MSG = '目前瀏覽器不支援懸浮歌詞視窗，請改用「透明歌詞」或外部 Chrome 開啟';
async function requestPipWindowSafe(opts){
  if (typeof window === 'undefined' || !window.documentPictureInPicture || typeof window.documentPictureInPicture.requestWindow !== 'function') return null;
  let timer = null;
  try {
    const reqP = Promise.resolve(window.documentPictureInPicture.requestWindow(opts));
    const timeoutP = new Promise(resolve => { timer = setTimeout(() => resolve(null), 2500); });
    const w = await Promise.race([reqP, timeoutP]);
    if (timer){ clearTimeout(timer); timer = null; }
    if (!w || w.closed || !w.document){
      reqP.then(lateW => { try { if (lateW && !lateW.closed && lateW !== pipWin) lateW.close(); } catch(_e){} }).catch(() => {});
      return null;
    }
    return w;
  } catch(e){
    if (timer){ clearTimeout(timer); timer = null; }
    return null;
  }
}
async function togglePipLyrics(){
  if (pipWin && !pipWin.closed && pipMode === 'lyrics'){
    closePipLyrics(false);
    return false;
  }
  if (!canPipLyrics()){
    updatePipBtn();
    if (typeof toast === 'function') toast(PIP_UNSUPPORTED_MSG, 3600, 'now');
    return false;
  }
  try {
    if (pipWin && !pipWin.closed) closePipLyrics(false);
    const w = await requestPipWindowSafe({ width: 520, height: 136 });
    if (!w || w.closed){
      closePipLyrics(true);
      if (typeof toast === 'function') toast(PIP_UNSUPPORTED_MSG, 3600, 'now');
      return false;
    }
    w.addEventListener('pagehide', () => closePipLyrics(true), { once: true });
    if (!mountPipMode(w, 'lyrics')){
      closePipLyrics(true);
      if (typeof toast === 'function') toast(PIP_UNSUPPORTED_MSG, 3600, 'now');
      return false;
    }
    return true;
  } catch(e){
    closePipLyrics(true);
    if (typeof toast === 'function') toast(PIP_UNSUPPORTED_MSG, 3600, 'now');
    return false;
  }
}
function buildMiniPipDom(w){
  const doc = w.document;
  doc.title = 'VocalRoom';
  const stEl = doc.createElement('style');
  stEl.textContent = `
    :root{--vinyl-rgb:218,210,192}
    *{box-sizing:border-box;margin:0;padding:0;user-select:none}
    html,body{height:100%;width:100%;overflow:hidden;background:#0a0b0f;color:#f3f5fa;font-family:"Microsoft JhengHei","PingFang TC",system-ui,sans-serif}
    .mp{position:relative;height:100%;width:100%;display:flex;align-items:center;gap:12px;padding:0 12px 4px 12px;
      background:radial-gradient(circle at 12% 50%,rgba(var(--vinyl-rgb),.18),transparent 52%),linear-gradient(180deg,#12141c,#0b0c11);
      border-top:1px solid rgba(255,255,255,.06);transition:background .6s ease}
    .mpArtWrap{position:relative;width:42px;height:42px;border-radius:8px;flex:none;cursor:pointer;overflow:hidden;background:#151822;
      box-shadow:0 4px 14px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.10)}
    .mpArt{width:100%;height:100%;object-fit:cover;display:block}
    .mpMeta{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px;cursor:pointer;padding:4px 6px;border-radius:8px;transition:background .13s}
    .mpMeta:hover{background:rgba(255,255,255,.06)}
    .mpSong{font-size:13.5px;font-weight:700;color:#f7f8fc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25}
    .mpSub{font-size:11.5px;color:#93a0b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;line-height:1.25}
    .mpCtrl{display:inline-flex;align-items:center;gap:4px;flex:none}
    .mpBtn{width:30px;height:30px;border-radius:999px;border:none;background:transparent;color:#c5cfe3;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .13s,color .13s,transform .1s}
    .mpBtn:hover{background:rgba(255,255,255,.10);color:#fff}
    .mpBtn:active{transform:scale(.92)}
    .mpBtn.play{width:34px;height:34px;background:#f4f0e8;color:#0a0b10;box-shadow:0 3px 12px rgba(0,0,0,.55)}
    .mpBtn.play:hover{background:#fff;color:#0a0b10}
    .mpBtn.fav.on{color:#ff6b7a}
    .mpBtn svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
    .mpBtn svg.fill{fill:currentColor;stroke:none}
    .mpProg{position:absolute;left:0;right:0;bottom:0;height:4px;background:rgba(255,255,255,.08);cursor:pointer;transition:height .12s}
    .mpProg:hover{height:6px}
    .mpFill{height:100%;width:100%;transform-origin:left center;transform:scaleX(0);background:linear-gradient(90deg,rgba(var(--vinyl-rgb),.75),rgba(var(--vinyl-rgb),1));pointer-events:none}
  `;
  doc.head.appendChild(stEl);
  const root = doc.createElement('div'); root.className = 'mp';

  const artWrap = doc.createElement('div');
  artWrap.className = 'mpArtWrap'; artWrap.title = '回到主視窗';
  const art = doc.createElement('img');
  art.className = 'mpArt'; art.alt = ''; art.hidden = true;
  artWrap.appendChild(art);
  const focusMain = () => { try { window.focus(); } catch(e){} };
  artWrap.onclick = focusMain;

  const meta = doc.createElement('div');
  meta.className = 'mpMeta'; meta.title = '點擊回到主視窗並開啟歌單';
  meta.onclick = () => { try { window.focus(); } catch(e){} if (typeof toggleMiniQueuePop === 'function') toggleMiniQueuePop(true); };
  const songEl = doc.createElement('div'); songEl.className = 'mpSong'; songEl.textContent = '尚未播放';
  const subEl = doc.createElement('div'); subEl.className = 'mpSub';
  meta.append(songEl, subEl);

  const ctrl = doc.createElement('div'); ctrl.className = 'mpCtrl';
  const mkB = (cls, title, svg, fn) => {
    const b = doc.createElement('button');
    b.type = 'button'; b.className = 'mpBtn' + (cls ? ' ' + cls : ''); b.title = title; b.innerHTML = svg;
    b.onclick = fn; return b;
  };
  const bPrev = mkB('', '上一首', '<svg class="fill" viewBox="0 0 24 24"><rect x="4.5" y="5" width="2.4" height="14" rx="1"/><path d="M19 5.5v13L8.5 12z"/></svg>', () => { pipStepSong(-1); setTimeout(syncMiniPip, 100); });
  const bPlay = mkB('play', '播放／暫停', '<svg class="fill" viewBox="0 0 24 24"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>', () => { lmTogglePlay(); setTimeout(syncMiniPip, 80); });
  const bNext = mkB('', '下一首', '<svg class="fill" viewBox="0 0 24 24"><rect x="17.1" y="5" width="2.4" height="14" rx="1"/><path d="M5 5.5v13L15.5 12z"/></svg>', () => { pipStepSong(1); setTimeout(syncMiniPip, 100); });
  const bFav = mkB('fav', '收藏', '<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.7-9.2-9.1C1.7 8.4 3.5 5 6.8 5c2 0 3.5 1 4.2 2.4.7-1.4 2.2-2.4 4.2-2.4 3.3 0 5.1 3.4 4 6.4-1.7 4.4-9.2 9.1-9.2 9.1z"/></svg>', () => { if (typeof toggleFav === 'function') toggleFav(); setTimeout(syncMiniPip, 150); });
  const bLy = mkB('', '切換為黑膠懸浮歌詞', '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="14" rx="2"/><rect x="11" y="10" width="9" height="7" rx="1.5"/></svg>', () => { mountPipMode(w, 'lyrics', { resize: true }); });
  ctrl.append(bPrev, bPlay, bNext, bFav, bLy);

  const prog = doc.createElement('div'); prog.className = 'mpProg'; prog.title = '點擊跳轉進度';
  const fill = doc.createElement('div'); fill.className = 'mpFill';
  prog.appendChild(fill);
  prog.onclick = e => {
    const dur = ytDur();
    if (!(dur > 0)) return;
    const r = prog.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    seekPlay(dur * frac, pipIsPlaying());
    syncMiniPip();
  };
  root.append(artWrap, meta, ctrl, prog);
  doc.body.appendChild(root);
  pipDom = { doc, root, art, songEl, subEl, bPlay, bFav, fill, vid: '', playState: null, favState: null, rgb: '' };
}
function syncMiniPip(){
  if (!pipWin || pipWin.closed || pipMode !== 'mini' || !pipDom) return;
  const d = pipDom;
  const vid = String(ktv.videoId || '');
  if (vid !== d.vid){
    d.vid = vid;
    if (vid){ d.art.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg'; d.art.hidden = false; }
    else { d.art.hidden = true; d.art.removeAttribute('src'); }
  }
  const sTxt = ktv.song || '尚未播放';
  if (d.songEl.textContent !== sTxt) d.songEl.textContent = sTxt;
  const cur = ytTime() || 0, dur = ytDur() || 0;
  const parts = [];
  if (ktv.artist) parts.push(ktv.artist);
  if (dur > 0) parts.push((mmss(cur) || '0:00') + ' / ' + mmss(dur));
  const subTxt = parts.join(' · ');
  if (d.subEl.textContent !== subTxt) d.subEl.textContent = subTxt;
  const ratio = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
  d.fill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
  const playing = (ktv.rec || ui.state === 'singing') ? !ktv.paused : pipIsPlaying();
  if (d.playState !== playing){
    d.playState = playing;
    d.bPlay.innerHTML = playing
      ? '<svg class="fill" viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg class="fill" viewBox="0 0 24 24"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>';
  }
  const favOn = !!(vid && ui.favVids && ui.favVids.has(vid));
  if (d.favState !== favOn){
    d.favState = favOn;
    d.bFav.classList.toggle('on', favOn);
    d.bFav.innerHTML = favOn
      ? '<svg class="fill" viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.7-9.2-9.1C1.7 8.4 3.5 5 6.8 5c2 0 3.5 1 4.2 2.4.7-1.4 2.2-2.4 4.2-2.4 3.3 0 5.1 3.4 4 6.4-1.7 4.4-9.2 9.1-9.2 9.1z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.7-9.2-9.1C1.7 8.4 3.5 5 6.8 5c2 0 3.5 1 4.2 2.4.7-1.4 2.2-2.4 4.2-2.4 3.3 0 5.1 3.4 4 6.4-1.7 4.4-9.2 9.1-9.2 9.1z"/></svg>';
  }
  const vRgb = getComputedStyle(document.documentElement).getPropertyValue('--vinyl-rgb').trim();
  if (vRgb && vRgb !== d.rgb){ d.rgb = vRgb; d.doc.documentElement.style.setProperty('--vinyl-rgb', vRgb); }
}
async function toggleMiniDockPip(){
  if (pipWin && !pipWin.closed && pipMode === 'mini'){
    closePipLyrics(false);
    return false;
  }
  if (!canPipLyrics()){
    updatePipBtn();
    if (typeof toast === 'function') toast(PIP_UNSUPPORTED_MSG, 3600, 'now');
    return false;
  }
  try {
    if (pipWin && !pipWin.closed) closePipLyrics(false);
    const w = await requestPipWindowSafe({ width: 520, height: 72 });
    if (!w || w.closed){
      closePipLyrics(true);
      if (typeof toast === 'function') toast(PIP_UNSUPPORTED_MSG, 3600, 'now');
      return false;
    }
    w.addEventListener('pagehide', () => closePipLyrics(true), { once: true });
    if (!mountPipMode(w, 'mini')){
      closePipLyrics(true);
      if (typeof toast === 'function') toast(PIP_UNSUPPORTED_MSG, 3600, 'now');
      return false;
    }
    return true;
  } catch(e){
    closePipLyrics(true);
    if (typeof toast === 'function') toast(PIP_UNSUPPORTED_MSG, 3600, 'now');
    return false;
  }
}
if ($('pipLyBtn')) $('pipLyBtn').addEventListener('click', togglePipLyrics);
if ($('lmPipBtn')) $('lmPipBtn').addEventListener('click', togglePipLyrics);
if ($('miniPipBtn')) $('miniPipBtn').addEventListener('click', togglePipLyrics);
if ($('miniPinBtn')) $('miniPinBtn').addEventListener('click', () => {
  if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod.isAvail()) DesktopMiniMod.toggle();
  else toggleMiniDockPip();
});

// =====================================================================
// 本機／遠端跨電腦桌面懸浮橋接模組（LocalOverlayBridge）
// - 本機主機 (localhost)：直連伺服器 /api/desktop_lyrics/* 與 /api/desktop_mini/*
// - 另一台電腦 (Cloudflare)：按需透過 vocalroom-widget:// 喚醒手邊電腦 127.0.0.1:18788
//   （零背景常駐：視窗都關掉 12 秒、或網頁 25 秒沒消息就自己退出；重新整理後自動接回）
// =====================================================================
var LocalOverlayBridge = (() => {
  const BASE = 'http://127.0.0.1:18788';
  const WANT_VER = 12;   // v12：修復 CD 旋轉黑框閃爍、新增桌面播放條獨立一鍵解鎖透明歌詞鈕、全新極簡高質感透明歌詞設計
  const OK_KEY = 'vr-overlay-ok';          // 這個網址曾經連上過元件（換網址後要重新問一次瀏覽器權限）
  let active = false, needUpgrade = false, lastLna = '', resumeP = null;
  function isRemoteWin(){
    const h = (typeof location !== 'undefined' && location.hostname) ? location.hostname.toLowerCase() : '';
    const isLocal = (h === 'localhost' || h === '127.0.0.1' || h === '::1');
    const isWin = typeof navigator !== 'undefined' && /windows/i.test(navigator.userAgent || '');
    return !isLocal && isWin && window.innerWidth > 700;
  }
  function wasOk(){ try { return localStorage.getItem(OK_KEY) === '1'; } catch(e){ return false; } }
  function markOk(){ try { localStorage.setItem(OK_KEY, '1'); } catch(e){} }
  // Chrome「本機網路存取」權限：網頁（https）要連這台電腦上的元件（127.0.0.1）得先經使用者允許。
  // 權限跟著網址走，朋友通道一換網址就要重新允許；還沒回答前連線會一直卡著，所以要分開判斷。
  async function lnaState(){
    if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return '';
    for (const name of ['loopback-network', 'local-network-access']){
      try { const s = await navigator.permissions.query({ name }); if (s && s.state){ lastLna = s.state; return s.state; } } catch(e){}
    }
    return '';
  }
  function lbOpts(extra){
    return Object.assign({ mode: 'cors', credentials: 'omit', cache: 'no-store', targetAddressSpace: 'loopback' }, extra || {});
  }
  async function probe(ms){
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const tid = ctl ? setTimeout(() => ctl.abort(), ms || 600) : null;
    try {
      const r = await fetch(BASE + '/status', lbOpts({ signal: ctl ? ctl.signal : undefined }));
      if (tid) clearTimeout(tid);
      if (!r.ok) return null;
      const j = await r.json();
      if (j && j.ok){ active = true; markOk(); return j; }
    } catch(e){ if (tid) clearTimeout(tid); }
    return null;
  }
  function fireProtocol(mode){
    try {
      const a = document.createElement('a');
      a.href = 'vocalroom-widget://open?mode=' + encodeURIComponent(mode || 'mini');
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { try { a.remove(); } catch(e){} }, 1000);
    } catch(e){}
  }
  async function tryAutoUpdate(st, mode){
    const ver = Number((st && st.ver) || 1);
    if (ver >= WANT_VER){ needUpgrade = false; return 'ok'; }
    if (ver >= 2){
      toast('正在自動更新桌面懸浮元件…', 3200, 'now');
      try {
        await fetch(BASE + '/self_update', lbOpts({
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ url: (window.__SING_API_BASE__ || location.origin) + '/api/download/overlay', mode: mode || 'mini' })
        }));
      } catch(e){}
      for (let i = 0; i < 40; i++){
        await new Promise(res => setTimeout(res, 350));
        const st2 = await probe(500);
        if (st2 && Number(st2.ver || 1) >= WANT_VER){
          needUpgrade = false;
          toast('桌面懸浮元件已自動更新至 v' + WANT_VER, 2200, 'now');
          return 'ok';
        }
      }
      // 更新超時時關閉殘留舊視窗，避免停在「等待網頁播放歌曲…」
      try { await fetch(BASE + '/bye', lbOpts({ method: 'POST' })); } catch(e){}
      active = false;
      needUpgrade = true;
      return 'need_manual';
    }
    // 舊版 v1 尚未內建背景自動更新：先安全關掉舊視窗防覆蓋鎖檔，引導完成最後一次下載覆蓋
    try { await fetch(BASE + '/bye', lbOpts({ method: 'POST' })); } catch(e){}
    active = false;
    needUpgrade = true;
    return 'need_manual_v2';
  }
  async function ensureRunning(mode){
    const lna = await lnaState();
    if (lna === 'denied') return null;               // 被瀏覽器擋住：交給提示卡說明怎麼重新允許
    if (lna === 'prompt') toast('瀏覽器會問「要不要允許存取這台裝置上的應用程式」，請按「允許」', 6000, 'now');
    // 權限還沒回答時連線會卡住等使用者，給足時間；已允許時元件在跑 0.1 秒內就會回應
    let st = await probe(lna === 'prompt' ? 20000 : 1200);
    if (st){
      const ur = await tryAutoUpdate(st, mode);
      return ur === 'ok' ? (await probe(800) || st) : null;
    }
    if (lastLna === 'denied') return null;
    fireProtocol(mode);
    // 喚醒元件：大約 3 秒內沒連上就先跳提示卡（提示卡會繼續偵測，一連上自動關掉並接手）
    for (let i = 0; i < 6; i++){
      await new Promise(res => setTimeout(res, 300));
      st = await probe(800);
      if (st){
        const ur = await tryAutoUpdate(st, mode);
        return ur === 'ok' ? (await probe(800) || st) : null;
      }
    }
    return null;
  }
  function showInstallPrompt(mode, fallbackFn, onConnected){
    let box = $('overlayPrompt');
    if (box) box.remove();
    box = document.createElement('div');
    box.id = 'overlayPrompt';
    box.style.cssText = 'position:fixed;inset:0;z-index:120;background:rgba(4,5,9,.68);display:flex;align-items:center;justify-content:center;padding:16px';
    const card = document.createElement('div');
    card.style.cssText = 'width:min(440px,100%);border-radius:16px;border:1px solid rgba(255,255,255,.12);background:#101219;color:#f3f5fa;padding:18px 20px;box-shadow:0 24px 60px rgba(0,0,0,.8);display:flex;flex-direction:column;gap:12px;font-family:inherit';
    const ttl = document.createElement('div');
    ttl.style.cssText = 'font-size:15px;font-weight:700';
    const desc = document.createElement('div');
    desc.style.cssText = 'font-size:12.5px;line-height:1.7;color:#9aa7bf';
    const denied = lastLna === 'denied';
    const seen = wasOk();
    if (needUpgrade){
      ttl.textContent = '更新桌面懸浮元件 (v' + WANT_VER + ')';
      desc.innerHTML = '自動更新沒有成功，請點下方下載新版 <b>VocalRoomOverlay.exe</b>（約 70 KB）雙擊一次（舊視窗已幫你關掉）。之後會在背景自動更新。';
    } else if (denied){
      ttl.textContent = '瀏覽器擋住了桌面懸浮元件';
      desc.innerHTML = '這個網址被設成「不允許存取這台裝置上的應用程式」，所以網頁連不到懸浮元件。<br>點網址列左邊的圖示 → 網站設定 → 把「這台裝置上的應用程式／本機網路存取」改成<b>允許</b>，再點下方「再試一次」或圖釘。';
    } else {
      ttl.textContent = '還沒連上桌面懸浮元件';
      desc.innerHTML = (seen ? '' : '朋友連線的網址換過後，瀏覽器會重新詢問一次。') +
        '<br>• Chrome 問「要開啟 VocalRoomOverlay 嗎」→ 按<b>開啟</b>' +
        '<br>• 網址列問「允許存取這台裝置上的應用程式」→ 按<b>允許</b>' +
        '<br>• 這台電腦從沒裝過 → 下載下方的 <b>VocalRoomOverlay.exe</b>（約 70 KB）雙擊一次' +
        '<br>連上後這個視窗會自己關掉。';
    }
    const acts = document.createElement('div');
    acts.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px';
    let pollT = null, busy = false, updating = false;
    const cleanup = () => { if (pollT){ clearInterval(pollT); pollT = null; } if (box.parentNode) box.remove(); };
    const startPoll = () => {
      if (pollT) return;
      pollT = setInterval(async () => {
        if (!box.parentNode){ clearInterval(pollT); pollT = null; return; }
        if (busy || updating) return;
        busy = true;
        const ok = await probe(1500);
        busy = false;
        if (!ok || !box.parentNode) return;
        if (Number(ok.ver || 1) >= WANT_VER){
          needUpgrade = false;
          cleanup();
          if (typeof onConnected === 'function') onConnected();
        } else if (!updating){
          updating = true;
          const ur = await tryAutoUpdate(ok, mode);
          updating = false;
          if (!box.parentNode) return;
          if (ur === 'ok'){
            needUpgrade = false;
            cleanup();
            if (typeof onConnected === 'function') onConnected();
          }
        }
      }, 900);
    };
    // 權限被明確拒絕時不啟無效輪詢；其餘狀態在背景自動偵測元件上線或舊版自更
    if (!denied) startPoll();
    const bCancel = document.createElement('button');
    bCancel.type = 'button';
    bCancel.style.cssText = 'height:34px;padding:0 12px;border-radius:9px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#b8c4da;font-size:12.5px;cursor:pointer';
    bCancel.textContent = fallbackFn ? '先用 Chrome 浮窗' : '先不用';
    bCancel.onclick = () => { cleanup(); if (typeof fallbackFn === 'function') fallbackFn(); };
    const bRetry = document.createElement('button');
    bRetry.type = 'button';
    bRetry.style.cssText = bCancel.style.cssText;
    bRetry.textContent = '再試一次';
    bRetry.onclick = async () => {
      const stLna = await lnaState();
      if (stLna === 'denied'){
        toast('瀏覽器目前仍封鎖「本機網路存取」，請先在網址列左側網站設定改成「允許」', 3600, 'now');
        return;
      }
      startPoll();
      const ok = await probe(1200);
      if (ok){
        if (Number(ok.ver || 1) >= WANT_VER){
          needUpgrade = false;
          cleanup();
          if (typeof onConnected === 'function') onConnected();
          return;
        }
        const ur = await tryAutoUpdate(ok, mode);
        if (ur === 'ok'){
          needUpgrade = false;
          cleanup();
          if (typeof onConnected === 'function') onConnected();
          return;
        }
      }
      fireProtocol(mode);
    };
    const bDl = document.createElement('a');
    bDl.href = (window.__SING_API_BASE__ || location.origin) + '/api/download/overlay';
    bDl.download = 'VocalRoomOverlay.exe';
    bDl.style.cssText = 'height:34px;padding:0 14px;border-radius:9px;border:none;background:#f4f0e8;color:#0a0b10;font-size:12.5px;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;cursor:pointer';
    bDl.textContent = needUpgrade ? '下載新版元件 (約 70 KB)' : '下載元件 (約 70 KB)';
    bDl.onclick = () => {
      toast('下載後雙擊 VocalRoomOverlay.exe 一次；裝好後這裡會自動連上', 5600, 'now');
    };
    if (denied) acts.append(bCancel, bRetry);
    else if (needUpgrade) acts.append(bCancel, bDl);
    else acts.append(bCancel, bRetry, bDl);
    card.append(ttl, desc, acts);
    box.appendChild(card);
    box.onclick = e => { if (e.target === box) cleanup(); };
    document.body.appendChild(box);
  }
  // 網頁重新整理、小幫手重開或網址換過後：元件還開著就自動接回去（只在這個網址連過、權限已允許時才偵測，不會無故跳權限詢問）
  function resumeIfRunning(){
    if (!isRemoteWin() || !wasOk()) return Promise.resolve(null);
    if (resumeP) return resumeP;
    resumeP = (async () => {
      try {
        const lna = await lnaState();
        if (lna && lna !== 'granted') return null;
        const st = await probe(1500);
        if (!st || Number(st.ver || 1) < WANT_VER) return null;
        return st;
      } finally {
        resumeP = null;
      }
    })();
    return resumeP;
  }
  function fetchOpts(extra){
    return active ? lbOpts(extra) : Object.assign({}, extra || {});
  }
  function urlFor(kind, action){
    if (active) return BASE + '/' + kind + '/' + action;
    return '/api/desktop_' + kind + '/' + action;
  }
  // 不在關頁／重新整理時叫元件退出：重新整理後要能自動接回去；網頁真的關了，元件 25 秒沒收到消息會自己退出
  return {
    isRemoteWin,
    isActive: () => active,
    setActive: v => { active = !!v; },
    probe,
    ensureRunning,
    showInstallPrompt,
    resumeIfRunning,
    urlFor,
    fetchOpts
  };
})();

// =====================================================================
// 本機 Windows 原生無邊框透明桌面歌詞（12A：C# .exe + UDP / 本機橋接）
// =====================================================================
var dlAvail = false, dlOpen = false, dlLocked = false, dlSig = '', dlTimer = null, dlLoopSeq = 0, dlLastLt = null, dlLastSyncMs = 0;
function updateDlBtn(){
  const show = !!(dlAvail && window.innerWidth > 700);
  for (const id of ['dlBtn', 'lmDlBtn', 'miniDlBtn']){
    const b = $(id); if (!b) continue;
    b.hidden = !show;
    b.classList.toggle('on', dlOpen);
    b.setAttribute('aria-pressed', dlOpen ? 'true' : 'false');
    b.title = dlOpen ? '關閉 Windows 原生透明置頂歌詞' : '開啟 Windows 原生透明置頂歌詞（移到字上可直接拖曳，右鍵／鎖頭可鎖定完全穿透）';
  }
  const ub = $('dlUnlockBtn');
  if (ub){
    ub.hidden = !(show && dlOpen);
    ub.classList.toggle('on', dlLocked);
    ub.setAttribute('aria-pressed', dlLocked ? 'true' : 'false');
    ub.title = dlLocked ? '解除透明歌詞滑鼠穿透（恢復直接拖曳）' : '鎖定透明歌詞滑鼠穿透（連字體都穿透）';
  }
  if (DesktopMiniMod && DesktopMiniMod.isOpen()) DesktopMiniMod.syncState(true);
}
function syncDesktopLyrics(force){
  if (!dlOpen) return;
  let raw = (typeof activePlayTime === 'function') ? activePlayTime() : ytTime();
  if (raw == null){
    try { if (ktv.player && typeof ktv.player.getCurrentTime === 'function'){ const r = ktv.player.getCurrentTime(); if (typeof r === 'number' && isFinite(r)) raw = r; } } catch(e){}
  }
  if (typeof syncSmoothClock === 'function' && typeof raw === 'number' && isFinite(raw) && !ktv.seeking){
    syncSmoothClock(raw, performance.now());
  }
  let lt = (typeof ltNow === 'function') ? ltNow({ micLag: false, visualLead: true }) : null;
  if (lt == null || !isFinite(lt)){
    const off = isNum(ktv.offset) ? ktv.offset : 0;
    lt = (typeof raw === 'number' && isFinite(raw)) ? (raw - off) : (ktv.lt != null ? ktv.lt : null);
  }
  const L = ktv.lines || [], T = ktv.times;
  const show = lyCurLine(lt);
  const song = ktv.song ? (ktv.artist ? ktv.song + ' — ' + ktv.artist : ktv.song) : '';
  const lyFullNow = typeof lyFull === 'function' && lyFull();   // 歌詞時間不準：桌面歌詞不顯示「現在這句」
  const cur = !ktv.song && !L.length ? '等待網頁播放歌曲…' : !L.length ? (lyLoadingNow() ? '歌詞載入中…' : '找不到歌詞') : lyFullNow ? '歌詞時間不準，請看網頁上的全部歌詞' : show < 0 ? '前奏中，準備進唱…' : String(L[show] || '');
  const nk = lyFullNow ? -1 : (show < 0 ? (L.length ? 0 : -1) : (show + 1 < L.length ? show + 1 : -1));
  const next = nk >= 0 && L[nk] ? String(L[nk]) : '';
  const rec = !!(ktv.rec || ui.state === 'singing');
  const playing = rec ? !ktv.paused : pipIsPlaying();
  const shuffle = !!ui.listenShuffle;
  const hasWords = !lyFullNow && !!(show >= 0 && ktv.words && ktv.words[show] && ktv.words[show].length);
  const micWarn = !!(rec && ktv.micSilentWarn);
  const words = hasWords ? ktv.words[show].map(w => [Math.round((+w[0] || 0) * 1000) / 1000, Math.round((+w[1] || 0.1) * 1000) / 1000, String(w[2] || '')])
    // 沒逐字時間的句子：送一個涵蓋「真正唱完長度」（句首 → lySingEnd，不含後面間奏）的字，桌面歌詞照同一公式整句線性掃色
    : ((!lyFullNow && show >= 0 && T && T[show] != null && !ktv.solo && cur) ? [[Math.round(T[show] * 1000) / 1000, Math.round(Math.max(0.1, lySingEnd(show) - T[show]) * 1000) / 1000, cur]] : []);
  const sig = [song, show, cur, next, rec ? 1 : 0, playing ? 1 : 0, shuffle ? 1 : 0, micWarn ? 1 : 0, words.length].join('\u0001');
  const nowMs = performance.now();
  const jumped = (lt != null && dlLastLt != null && Math.abs((lt - dlLastLt) - (playing ? (nowMs - dlLastSyncMs) / 1000 : 0)) > 0.15);
  if (!force && sig === dlSig && !jumped) return;
  dlSig = sig; dlLastLt = lt; dlLastSyncMs = nowMs;
  fetch(LocalOverlayBridge.urlFor('lyrics', 'state'), LocalOverlayBridge.fetchOpts({
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({song, cur, next, rec, playing, shuffle, micWarn, lt: lt != null ? Math.round(lt * 1000) / 1000 : 0, words})
  })).then(r => r.ok ? r.json() : null).then(j => {
    if (j && j.running === false && dlOpen){
      dlOpen = false; dlLoopSeq++;
      if (dlTimer){ clearInterval(dlTimer); dlTimer = null; }
      updateDlBtn();
    }
  }).catch(() => {});
}
function handleDesktopLyricsCmd(cmd){
  if (cmd === 'locked:1'){ dlLocked = true; updateDlBtn(); if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.syncState) DesktopMiniMod.syncState(true); return; }
  if (cmd === 'locked:0'){ dlLocked = false; updateDlBtn(); if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.syncState) DesktopMiniMod.syncState(true); return; }
  if (cmd === 'rec_start'){ if (!ktv.rec && ui.state !== 'singing' && ktv.song) beginTake(!ktv.videoId); }
  else if (cmd === 'rec_stop'){ if (ktv.rec || ui.state === 'singing') endTake({keepPlaying: true}); }
  else if (cmd === 'rec_cancel'){ if (ktv.rec || ui.state === 'singing') cancelTake({keepPlaying: true}); }
  else if (cmd === 'shuffle'){ if (typeof toggleListenShuffle === 'function') toggleListenShuffle(); }
  else if (cmd === 'prev'){ pipStepSong(-1); }
  else if (cmd === 'next'){ pipStepSong(1); }
  else if (cmd === 'play_toggle'){
    if (ktv.rec || ui.state === 'singing'){
      if (ktv.paused) takeResume(false); else takePause();
    } else {
      if (ui.state === 'review'){ ktv.viewing = null; stopPlayback(); setState('ready'); }
      pipTogglePlay();
    }
  }
  setTimeout(() => syncDesktopLyrics(true), 40);
}
let _dlPollCtrl = null;
async function runDesktopLyricsCmdLoop(seq){
  while (dlOpen && seq === dlLoopSeq){
    try {
      _dlPollCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const opts = LocalOverlayBridge.fetchOpts(_dlPollCtrl ? { signal: _dlPollCtrl.signal } : {});
      const r = await fetch(LocalOverlayBridge.urlFor('lyrics', 'cmd') + '?wait=1500', opts);
      if (!dlOpen || seq !== dlLoopSeq) break;
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      if (!dlOpen || seq !== dlLoopSeq) break;
      if (j && j.running === false){
        dlOpen = false; dlLoopSeq++;
        if (dlTimer){ clearInterval(dlTimer); dlTimer = null; }
        updateDlBtn();
        break;
      }
      if (j && Array.isArray(j.cmds) && j.cmds.length){
        j.cmds.forEach(handleDesktopLyricsCmd);
      }
      if (!j) await new Promise(res => setTimeout(res, 450));
    } catch(e){
      if (!dlOpen || seq !== dlLoopSeq) break;
      await new Promise(res => setTimeout(res, 450));
    }
  }
}
window.addEventListener('pagehide', () => {
  dlLoopSeq++;
  if (_dlPollCtrl){ try { _dlPollCtrl.abort(); } catch(e){} _dlPollCtrl = null; }
});
function startDesktopLyricsLoops(){
  if (dlTimer) clearInterval(dlTimer);
  dlTimer = setInterval(() => syncDesktopLyrics(false), 250);
  const seq = ++dlLoopSeq;
  runDesktopLyricsCmdLoop(seq);
}
async function toggleDesktopLyrics(){
  if (!dlAvail) return;
  if (dlOpen){
    dlOpen = false; dlSig = ''; dlLocked = false; dlLoopSeq++;
    if (dlTimer){ clearInterval(dlTimer); dlTimer = null; }
    if (_dlPollCtrl){ try { _dlPollCtrl.abort(); } catch(e){} _dlPollCtrl = null; }
    updateDlBtn();
    try { await fetch(LocalOverlayBridge.urlFor('lyrics', 'stop'), LocalOverlayBridge.fetchOpts({method: 'POST'})); } catch(e){}
    return;
  }
  if (LocalOverlayBridge.isRemoteWin()){
    const st = await LocalOverlayBridge.ensureRunning('lyrics');
    if (!st){
      LocalOverlayBridge.showInstallPrompt('lyrics', canPipLyrics() ? () => togglePipLyrics() : null, () => toggleDesktopLyrics());
      return;
    }
  }
  try {
    const r = await fetch(LocalOverlayBridge.urlFor('lyrics', 'start'), LocalOverlayBridge.fetchOpts({method: 'POST'}));
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error){ toast('開啟透明歌詞失敗：' + (j.error || r.status), 4000); return; }
    dlOpen = true; dlSig = ''; dlLocked = (j.locked !== undefined) ? !!j.locked : false;
    updateDlBtn();
    setTimeout(() => syncDesktopLyrics(true), 120);
    startDesktopLyricsLoops();
    toast('已開啟透明桌面歌詞（滑鼠移到字上可直接按住拖曳、滾輪調大小；點小鎖頭或右鍵可鎖定完全穿透）', 3600, 'now');
  } catch(e){ toast('開啟透明歌詞失敗：' + (e && e.message || e), 4000); }
}
async function toggleDesktopLyricsLock(forceLocked){
  if (!dlOpen) return;
  if (forceLocked === undefined){
    // 透明歌詞自己（右鍵、快捷鍵、工作列圖示）也能切換，網頁記的狀態可能過時：先問真正的狀態再反過來
    try { const r = await fetch(LocalOverlayBridge.urlFor('lyrics', 'status'), LocalOverlayBridge.fetchOpts()); const j = r && r.ok ? await r.json() : null; if (j && j.locked !== undefined) dlLocked = !!j.locked; } catch(e){}
  }
  const wantLocked = forceLocked !== undefined ? !!forceLocked : !dlLocked;
  dlLocked = wantLocked;
  updateDlBtn();
  if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.syncState) DesktopMiniMod.syncState(true);
  try {
    await fetch(LocalOverlayBridge.urlFor('lyrics', 'state'), LocalOverlayBridge.fetchOpts({
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({locked: wantLocked})
    }));
    toast(wantLocked ? '已鎖定透明歌詞滑鼠穿透（連字體都完全穿透）' : '已解除穿透（滑鼠移到歌詞上可直接按住拖曳）', 2400, 'now');
  } catch(e){}
}
async function initDesktopLyrics(){
  if (LocalOverlayBridge.isRemoteWin()){
    dlAvail = true;
    updateDlBtn();
    const st = await LocalOverlayBridge.resumeIfRunning();
    if (st && st.lyrics && !dlOpen){
      dlOpen = true; dlSig = ''; dlLocked = !!st.locked;
      updateDlBtn();
      startDesktopLyricsLoops();
      syncDesktopLyrics(true);
    }
    return;
  }
  try {
    const r = await fetch('/api/desktop_lyrics/status');
    if (!r.ok) return;
    const j = await r.json();
    dlAvail = !!(j && j.available);
    dlOpen = !!(j && j.running);
    dlLocked = (j && j.locked !== undefined) ? !!j.locked : false;
    updateDlBtn();
    if (dlOpen){
      dlSig = '';
      startDesktopLyricsLoops();
      syncDesktopLyrics(true);
    }
  } catch(e){}
}
if ($('dlBtn')) $('dlBtn').addEventListener('click', toggleDesktopLyrics);
if ($('lmDlBtn')) $('lmDlBtn').addEventListener('click', toggleDesktopLyrics);
if ($('miniDlBtn')) $('miniDlBtn').addEventListener('click', toggleDesktopLyrics);

// =====================================================================
// 本機 Windows 原生無邊框置頂迷你播放條模組（DesktopMiniMod：支援長輪詢秒響應＋防音量回拉）
// =====================================================================
var _volSaveTimer = 0;
function commitVolShared(v, opts){
  opts = opts || {};
  const nv = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  ktv.vol = nv;
  if ($('kVol')){ $('kVol').value = String(nv); if (typeof paintRange === 'function') paintRange($('kVol')); }
  if ($('miniVol')){ $('miniVol').value = String(nv); if (typeof paintRange === 'function') paintRange($('miniVol')); }
  if ($('lmVol')){ $('lmVol').value = String(nv); if (typeof paintRange === 'function') paintRange($('lmVol')); }
  applyVol();
  clearTimeout(_volSaveTimer);
  _volSaveTimer = setTimeout(() => { try { sset('sing-vol', ktv.vol); } catch(e){} }, 250);
  if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && !opts.fromDesktop){
    if (DesktopMiniMod.isOpen()) DesktopMiniMod.syncState(true);
  }
  return nv;
}
var DesktopMiniMod = (() => {
  let avail = false, open = false, initBusy = false, timer = null, loopSeq = 0, lastSig = '', lastQSig = '', lastCurSent = -99, volCoolUntil = 0, pollCtrl = null;
  let searchQ = '', searchBusy = false, searchItems = [], searchSeq = 0;
  function setDmSessionFlag(on){ try { if (on) sessionStorage.setItem('sing-dm-open', '1'); else sessionStorage.removeItem('sing-dm-open'); } catch(e){} }
  function getDmSessionFlag(){ try { return sessionStorage.getItem('sing-dm-open') === '1'; } catch(e){ return false; } }
  window.addEventListener('pagehide', () => {
    loopSeq++;
    if (pollCtrl){ try { pollCtrl.abort(); } catch(e){} pollCtrl = null; }
  });
  const trackMap = new Map();

  function packTrack(it){
    if (!it) return null;
    const vid = String(it.vid || '').trim();
    if (!vid) return null;
    const song = String(it.song || it.title || vid);
    const artist = String(it.artist || it.channel || '');
    const durVal = it.dur != null ? it.dur : (it.duration != null ? it.duration : null);
    const rec = { vid, song, artist, title: String(it.title || song), dur: durVal };
    trackMap.set(vid, rec);
    return { vid, song, artist, dur: durVal ? mmss(durVal) : '' };
  }

  function buildQueuePayload(){
    trackMap.clear();
    const pn = (Array.isArray(playNextQueue) ? playNextQueue : []).map(packTrack).filter(Boolean);
    const q = typeof resolveListenQueue === 'function' ? resolveListenQueue() : { items: [] };
    const queue = (q.items || []).slice(0, 120).map(packTrack).filter(Boolean);
    const hist = (typeof loadPlayHistory === 'function' ? loadPlayHistory() : []).slice(0, 60).map(h => packTrack({
      vid: h.vid, song: h.song || h.vid, artist: h.artist || '', title: h.song || h.vid, dur: h.dur || null
    })).filter(Boolean);
    const playlists = [];
    if (typeof MiniQueueMod !== 'undefined'){
      const opts = MiniQueueMod.getPlaylistOptions();
      opts.forEach(o => {
        const lid = o.id === '__all__' ? '' : o.id;
        const rows = (pl.data && typeof plRowsFor === 'function') ? plRowsFor(pl.data, lid) : [];
        playlists.push({
          id: o.id,
          label: o.label,
          items: rows.slice(0, 160).map(packTrack).filter(Boolean)
        });
      });
    }
    const sItems = (Array.isArray(searchItems) ? searchItems : []).slice(0, 24).map(packTrack).filter(Boolean);
    return { curVid: String(ktv.videoId || ''), playNext: pn, queue, recent: hist, playlists, searchQ, searchBusy, searchItems: sItems };
  }

  function syncQueue(force){
    if (!open) return;
    if (!pl.data && ktv.server && typeof ensureFavLoaded === 'function'){
      ensureFavLoaded().then(() => { if (open) syncQueue(true); });
    }
    const payload = buildQueuePayload();
    const sig = payload.curVid + '|' + payload.playNext.length + '|' + payload.queue.length + '|' + payload.recent.length + '|shuf:' + (ui.listenShuffle ? (shuffleDeck ? shuffleDeck.seedRev : 1) : 0) + '|' + payload.playlists.map(p => p.id + ':' + p.items.length).join(',') + '|sq:' + payload.searchQ + ':' + (payload.searchBusy ? 1 : 0) + ':' + payload.searchItems.length + ':' + (payload.searchItems[0] ? payload.searchItems[0].vid : '');
    if (!force && sig === lastQSig) return;
    lastQSig = sig;
    fetch(LocalOverlayBridge.urlFor('mini', 'queue'), LocalOverlayBridge.fetchOpts({
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    })).catch(() => {});
  }

  function syncState(force){
    if (!open) return;
    const vid = String(ktv.videoId || '');
    const song = ktv.song || '尚未播放';
    const artist = ktv.artist || '';
    const cur = ytTime() || 0;
    const dur = ytDur() || 0;
    const playing = (ktv.rec || ui.state === 'singing') ? !ktv.paused : pipIsPlaying();
    const fav = !!(vid && ui.favVids && ui.favVids.has(vid));
    const vol = Math.round(Number(ktv.vol) || 0);
    const shuffle = !!ui.listenShuffle;
    const repeat = String(ui.listenRepeat || 'all');
    const rec = !!(ktv.rec || ui.state === 'singing');
    const sig = [vid, song, artist, Math.round(dur), playing ? 1 : 0, fav ? 1 : 0, dlOpen ? 1 : 0, dlLocked ? 1 : 0, vol, shuffle ? 1 : 0, repeat, rec ? 1 : 0].join('\u0001');
    const curJump = Math.abs(cur - lastCurSent) >= 1.0;
    if (!force && sig === lastSig && !curJump) return;
    lastSig = sig;
    lastCurSent = cur;
    const bodyObj = { vid, song, artist, cur: Math.round(cur * 10) / 10, dur: Math.round(dur * 10) / 10, playing, fav, lyrics: !!dlOpen, lyricsLocked: !!dlLocked, shuffle, repeat, rec };
    if (performance.now() >= volCoolUntil) bodyObj.vol = vol;
    fetch(LocalOverlayBridge.urlFor('mini', 'state'), LocalOverlayBridge.fetchOpts({
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(bodyObj)
    })).then(r => r.ok ? r.json() : null).then(j => {
      if (j && j.running === false && open){
        open = false; loopSeq++; setDmSessionFlag(false);
        if (timer){ clearInterval(timer); timer = null; }
        updatePipBtn();
      }
    }).catch(() => {});
  }

  function handleCmd(cmd){
    if (!cmd) return;
    if (cmd === 'ready'){ syncState(true); return; }
    if (cmd === 'prev'){ pipStepSong(-1); }
    else if (cmd === 'next'){ pipStepSong(1); }
    else if (cmd === 'play_toggle'){ lmTogglePlay(); }
    else if (cmd === 'shuffle'){ if (typeof toggleListenShuffle === 'function') toggleListenShuffle(); }
    else if (cmd === 'repeat'){ if (typeof cycleListenRepeat === 'function') cycleListenRepeat(); }
    else if (cmd === 'fav'){ if (typeof toggleFav === 'function') toggleFav(); }
    else if (cmd === 'rec_start'){
      if (!ktv.rec && ui.state !== 'singing' && ktv.song){
        Promise.resolve(beginTake(!ktv.videoId)).finally(() => syncState(true));
      } else {
        syncState(true);
      }
      setTimeout(() => syncState(true), 60);
    }
    else if (cmd === 'rec_stop'){ if (ktv.rec || ui.state === 'singing') endTake({keepPlaying: true}); setTimeout(() => syncState(true), 60); }
    else if (cmd === 'rec_cancel'){ if (ktv.rec || ui.state === 'singing') cancelTake({keepPlaying: true}); setTimeout(() => syncState(true), 60); }
    else if (cmd === 'toggle_lyrics'){ if (typeof toggleDesktopLyrics === 'function') toggleDesktopLyrics(); }
    else if (cmd === 'toggle_lyrics_lock'){ if (typeof toggleDesktopLyricsLock === 'function') toggleDesktopLyricsLock(); }
    else if (cmd.startsWith('seek:')){
      if (ktv.rec || ui.state === 'singing'){
        toast('錄音中不能拖拉進度條，避免對拍跑掉', 2200, 'now');
        setTimeout(() => syncState(true), 30);
        return;
      }
      const s = parseFloat(cmd.slice(5));
      if (isFinite(s) && s >= 0) seekPlay(s, pipIsPlaying());
    } else if (cmd.startsWith('vol:')){
      const v = parseInt(cmd.slice(4), 10);
      if (isFinite(v)){
        volCoolUntil = performance.now() + 900;
        commitVolShared(v, { fromDesktop: true });
      }
      return;
    } else if (cmd.startsWith('pick_upnext:')){
      const idx = parseInt(cmd.slice(12), 10);
      if (Array.isArray(playNextQueue) && idx >= 0 && idx < playNextQueue.length){
        const it = playNextQueue.splice(idx, 1)[0];
        if (it){ ui.listenAutoPlay = true; switchToQuickItem(it, { keepView: true }); }
        setTimeout(() => syncQueue(true), 120);
      }
    } else if (cmd.startsWith('del_upnext:')){
      const idx = parseInt(cmd.slice(11), 10);
      if (typeof removePlayNext === 'function') removePlayNext(idx);
      setTimeout(() => syncQueue(true), 80);
    } else if (cmd.startsWith('play_next:')){
      const vid = cmd.slice(10).trim();
      const it = trackMap.get(vid);
      if (it && typeof enqueuePlayNext === 'function') enqueuePlayNext(it);
      setTimeout(() => syncQueue(true), 80);
    } else if (cmd.startsWith('pick_pl:')){
      const rest = cmd.slice(8);
      const sp = rest.indexOf(':');
      if (sp > 0){
        const lid = rest.slice(0, sp), vid = rest.slice(sp + 1);
        ui.plCatFilter = lid === '__all__' ? '' : lid;
        ui.plArtistFilter = ''; ui.plDiffFilter = '';
        const it = trackMap.get(vid);
        if (it){ ui.listenAutoPlay = true; switchToQuickItem(it, { keepView: true }); }
      }
    } else if (cmd.startsWith('search:')){
      const q = cmd.slice(7).trim();
      const myS = ++searchSeq;
      searchQ = q;
      if (!q){
        searchBusy = false; searchItems = [];
        syncQueue(true);
        return;
      }
      const localHits = (typeof MiniQueueMod !== 'undefined' && MiniQueueMod.searchLocal) ? MiniQueueMod.searchLocal(q) : [];
      searchItems = localHits;
      searchBusy = !!ktv.server;
      syncQueue(true);
      if (ktv.server && typeof MiniQueueMod !== 'undefined' && MiniQueueMod.searchOnline){
        MiniQueueMod.searchOnline(q, localHits).then(merged => {
          if (myS !== searchSeq) return;
          searchItems = merged;
          searchBusy = false;
          syncQueue(true);
        }).catch(() => {
          if (myS !== searchSeq) return;
          searchBusy = false;
          syncQueue(true);
        });
      }
      return;
    } else if (cmd.startsWith('pick:')){
      const vid = cmd.slice(5).trim();
      const it = trackMap.get(vid);
      if (it){ ui.listenAutoPlay = true; switchToQuickItem(it, { keepView: true }); }
    }
    setTimeout(() => syncState(true), 30);
  }

  function processBatch(cmds){
    let lastVolCmd = null;
    const rest = [];
    for (const c of cmds){
      if (typeof c === 'string' && c.startsWith('vol:')) lastVolCmd = c;
      else rest.push(c);
    }
    rest.forEach(handleCmd);
    if (lastVolCmd) handleCmd(lastVolCmd);
  }

  async function runCmdLoop(mySeq){
    let fails = 0;
    while (open && mySeq === loopSeq){
      if (fails >= 6){
        // 連續 3 秒左右都連不到元件（元件被關掉、或瀏覽器權限被收回）：標成關閉，別讓網頁以為還開著
        open = false; loopSeq++;
        if (timer){ clearInterval(timer); timer = null; }
        updatePipBtn();
        toast('桌面迷你播放條斷線了，再按一次圖釘就會重新連上', 3600, 'now');
        break;
      }
      try {
        pollCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const r = await fetch(LocalOverlayBridge.urlFor('mini', 'cmd') + '?wait=1500', LocalOverlayBridge.fetchOpts(pollCtrl ? { signal: pollCtrl.signal } : {}));
        fails = r && r.ok ? 0 : fails + 1;
        if (!open || mySeq !== loopSeq) break;
        const j = r && r.ok ? await r.json().catch(() => null) : null;
        if (!open || mySeq !== loopSeq) break;
        if (j && j.running === false){
          open = false; loopSeq++; setDmSessionFlag(false);
          if (timer){ clearInterval(timer); timer = null; }
          updatePipBtn();
          break;
        }
        if (j && Array.isArray(j.cmds) && j.cmds.length){
          processBatch(j.cmds);
        }
        if (!j) await new Promise(res => setTimeout(res, 450));
      } catch(e){
        if (!open || mySeq !== loopSeq) break;
        fails++;
        await new Promise(res => setTimeout(res, 450));
      }
    }
  }

  function startTimers(){
    if (timer) clearInterval(timer);
    timer = setInterval(() => syncState(false), 900);
    const mySeq = ++loopSeq;
    runCmdLoop(mySeq);
  }

  async function toggle(){
    if (!avail) return toggleMiniDockPip();
    if (open){
      open = false; lastSig = ''; lastQSig = ''; loopSeq++; setDmSessionFlag(false);
      if (pollCtrl){ try { pollCtrl.abort(); } catch(e){} pollCtrl = null; }
      if (timer){ clearInterval(timer); timer = null; }
      updatePipBtn();
      try { await fetch(LocalOverlayBridge.urlFor('mini', 'stop'), LocalOverlayBridge.fetchOpts({ method: 'POST' })); } catch(e){}
      return false;
    }
    if (LocalOverlayBridge.isRemoteWin()){
      const st = await LocalOverlayBridge.ensureRunning('mini');
      if (!st){
        LocalOverlayBridge.showInstallPrompt('mini', canPipLyrics() ? () => toggleMiniDockPip() : null, () => toggle());
        return false;
      }
    }
    try {
      if (pipWin && !pipWin.closed) closePipLyrics(false);
      const r = await fetch(LocalOverlayBridge.urlFor('mini', 'start'), LocalOverlayBridge.fetchOpts({ method: 'POST' }));
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error){ toast('開啟原生迷你播放條失敗：' + (j.error || r.status), 3600); return false; }
      open = true; lastSig = ''; lastQSig = ''; setDmSessionFlag(true);
      updatePipBtn();
      syncState(true);
      syncQueue(true);
      setTimeout(() => syncState(true), 180);
      startTimers();
      toast('已開啟桌面無邊框置頂迷你條（左右拖邊縮放、點歌名展開歌單）', 3200, 'now');
      return true;
    } catch(e){
      toast('開啟原生迷你播放條失敗', 3000);
      return false;
    }
  }

  async function init(){
    if (open || initBusy) return;
    initBusy = true;
    try {
      if (LocalOverlayBridge.isRemoteWin()){
        avail = true;
        updatePipBtn();
        const st = await LocalOverlayBridge.resumeIfRunning();
        if (st && st.mini && !open){
          open = true; lastSig = ''; lastQSig = '';
          updatePipBtn();
          syncQueue(true);
          syncState(true);
          startTimers();
        }
        return;
      }
      const r = await fetch('/api/desktop_mini/status');
      if (!r.ok) return;
      const j = await r.json();
      avail = !!(j && j.available);
      const running = !!(j && j.running);
      if (running && !open){
        open = true; lastSig = ''; lastQSig = ''; setDmSessionFlag(true);
        updatePipBtn();
        syncQueue(true);
        syncState(true);
        startTimers();
      } else if (avail && !running && !open && getDmSessionFlag()){
        // 按 F5 重整或剛重開伺服器時若桌面條剛被收掉，自動無縫重連回來
        const sr = await fetch('/api/desktop_mini/start', { method: 'POST' }).catch(() => null);
        if (sr && sr.ok){
          open = true; lastSig = ''; lastQSig = '';
          updatePipBtn();
          syncQueue(true);
          syncState(true);
          startTimers();
        } else {
          updatePipBtn();
        }
      } else {
        updatePipBtn();
      }
    } catch(e){
    } finally {
      initBusy = false;
    }
  }

  return {
    init, toggle, syncState, syncQueue,
    isAvail: () => !!(avail && window.innerWidth > 700),
    isOpen: () => !!open
  };
})();
if ($('dlUnlockBtn')) $('dlUnlockBtn').addEventListener('click', () => toggleDesktopLyricsLock());
_onReady(() => { setTimeout(() => { initDesktopLyrics(); if (DesktopMiniMod) DesktopMiniMod.init(); }, 150); });

// =====================================================================
// 電腦版專屬：極簡黑膠 CD＋Apple Music 風格大字歌詞「聽歌模式」
// =====================================================================
var lmArtVid = null, lmSeeking = false, lmLastSeekMs = 0, lmScrollHold = 0, lmCurIdx = -1, lmWordSpans = [], lmLineRows = [];
var LM_REPEAT_MODES = ['all', 'one', 'off'];
var LM_REPEAT_LABEL = { all: '連播', one: '單曲', off: '順序' };
var LM_REPEAT_TITLE = {
  all: '目前：列表循環連播（點按切換為單曲循環）',
  one: '目前：單曲循環（點按切換為順序播放）',
  off: '目前：順序連播・播完最後一首停（點按切換為列表循環）'
};
function isDesktopListen(){
  return typeof window !== 'undefined' && window.innerWidth > 700;
}
function isListenActive(){
  return !!(ui.listenMode && (ui.state === 'ready' || ui.state === 'singing') && !ui.other && ktv.song);
}
// 頂列高亮的唯一依據（12-18 驗收2）：現在畫面是哪一個「檢視」，所有頂列按鈕與字都從這裡算，不再各處各自同步
//   home 首頁／pl 我的歌單／hist 練習紀錄（含看某一次）／mv AI 素材／other 對音測驗／listen 聽歌舞台（歌詞、吉他譜）／practice 練唱（練唱分頁、唱完、練單句）
function currentTopView(){
  if (ui.other){
    if ($('plView') && !$('plView').hidden) return 'pl';
    if ($('histView') && !$('histView').hidden) return 'hist';
    if ($('mvListView') && !$('mvListView').hidden) return 'mv';
    return 'other';
  }
  if (!ktv.song || ui.state === 'empty') return 'home';
  if (ui.state === 'review' && ktv.viewing) return 'hist';   // 從紀錄點「看這次」：算在紀錄裡
  if (ui.state === 'review' || ui.state === 'drill' || ui.state === 'singing') return 'practice';
  if (ui.listenMode){
    const app = $('app');
    if (app && app.classList.contains('gtrListenOn')) return 'listen';
    const mainT = isListenSplitView() ? ui.listenMainTab : ui.listenTab;
    return mainT === 'sing' ? 'practice' : 'listen';
  }
  return 'practice';
}
function syncTopNav(){
  const v = currentTopView();
  for (const [id, on] of [['kPlTop', v === 'pl'], ['kHist', v === 'hist'], ['kMvTop', v === 'mv']]){
    const b = $(id); if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  const b = $('listenModeBtn');
  if (b){
    const on = v === 'listen' || v === 'practice';
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    const tl = b.querySelector('.tl');   // 「聽歌」「練唱」同寬，換字不會讓頂列跑位
    const label = v === 'practice' ? '練唱' : '聽歌';
    if (tl && tl.textContent !== label) tl.textContent = label;
    b.title = v === 'practice' ? '回到練唱畫面' : (v === 'pl' ? '切回播放舞台（歌詞／練唱／吉他譜）' : '回到播放舞台（歌詞／練唱／吉他譜）');
  }
}
function syncListenBtn(){
  syncTopNav();
}
function syncListenPlayerUI(){
  const disc = $('lmDisc'), wrap = $('lmVinylWrap'), art = $('lmArt');
  const songEl = $('lmSong'), artistEl = $('lmArtist');
  const playBtn = $('lmPlayBtn'), shufBtn = $('lmShuffleBtn'), repBtn = $('lmRepeatBtn'), repLbl = $('lmRepeatLbl');
  const playing = (ktv.rec || ui.state === 'singing') ? !ktv.paused : pipIsPlaying();
  if ($('app')) $('app').classList.toggle('isPlaying', playing);
  if (disc) disc.classList.toggle('spin', playing);
  if (wrap) wrap.classList.toggle('playing', playing);
  if (songEl) songEl.textContent = ktv.song || '尚未選擇歌曲';
  if (artistEl){
    if (typeof renderSongMeta === 'function'){
      renderSongMeta(artistEl, { showAlbum: true, plainIfEmpty: true });
    } else {
      artistEl.textContent = ktv.artist || '';
    }
  }
  const vid = ktv.videoId || null;
  if (typeof syncVinylAmbient === 'function') syncVinylAmbient(vid);
  const artUrl = vid ? ('https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg') : '';
  if (art && vid !== lmArtVid){
    lmArtVid = vid;
    if (vid){
      art.hidden = false;
      art.src = artUrl;
    } else {
      art.hidden = true;
      art.removeAttribute('src');
    }
  }
  const bgArt = $('lmBgArt');
  if (bgArt && bgArt.dataset.vid !== (vid || '')){
    bgArt.dataset.vid = vid || '';
    if (vid){
      bgArt.style.backgroundImage = 'url("' + artUrl + '")';
      bgArt.classList.add('hasArt');
    } else {
      bgArt.style.backgroundImage = '';
      bgArt.classList.remove('hasArt');
    }
  }
  if (playBtn){
    playBtn.innerHTML = playing
      ? '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>';
    playBtn.title = playing ? '暫停' : '播放';
    playBtn.setAttribute('aria-label', playing ? '暫停' : '播放');
  }
  if (shufBtn){
    shufBtn.classList.toggle('on', !!ui.listenShuffle);
    shufBtn.setAttribute('aria-pressed', ui.listenShuffle ? 'true' : 'false');
    shufBtn.title = ui.listenShuffle ? '隨機播放：開' : '隨機播放：關';
  }
  const rep = LM_REPEAT_MODES.includes(ui.listenRepeat) ? ui.listenRepeat : 'all';
  if (repBtn){
    repBtn.classList.toggle('on', rep !== 'off');
    repBtn.dataset.mode = rep;
    repBtn.title = LM_REPEAT_TITLE[rep];
    repBtn.setAttribute('aria-label', LM_REPEAT_TITLE[rep]);
  }
  if (repLbl) repLbl.textContent = LM_REPEAT_LABEL[rep];
  if (typeof syncPlQuickCtrl === 'function') syncPlQuickCtrl();
  if ($('lmVol')) $('lmVol').value = String(ktv.vol);
  const recNow = !!(ktv.rec || ui.state === 'singing');
  if ($('lmRecStart')) $('lmRecStart').hidden = recNow;
  if ($('lmRecStop')) $('lmRecStop').hidden = !recNow;
  if ($('lmRecCancel')) $('lmRecCancel').hidden = !recNow;
  if ($('lmSingStart')) $('lmSingStart').hidden = recNow;
  if ($('lmSingStop')) $('lmSingStop').hidden = !recNow;
  if ($('lmSingPause')){
    $('lmSingPause').hidden = !recNow;
    $('lmSingPause').textContent = ktv.paused ? '▶ 繼續' : '⏸ 暫停';
  }
  if ($('lmSingCancel')) $('lmSingCancel').hidden = !recNow;
  if ($('lmSingRecChip')) $('lmSingRecChip').hidden = !recNow;
  if ($('lmSingReviewBtn')){
    const hasRev = !recNow && !!(ktv.live || (ktv.lastOut && !ktv.lastOut.error));
    $('lmSingReviewBtn').hidden = !hasRev;
  }
  if (typeof syncSingMicUI === 'function') syncSingMicUI();
  if (typeof syncSingMetaUI === 'function') syncSingMetaUI();
  const tDr = $('lmTuneDrawer'), tBtn = $('lmTuneBtn'), recRow = $('lmRecRow');
  const portraitDock = !!(window.matchMedia && window.matchMedia('(min-width:820px) and (orientation:portrait)').matches && !ui.lmShowVideo);
  const isMobView = window.innerWidth <= 700;
  if (recRow) recRow.hidden = !!(ui.listenSingTab || portraitDock);
  if (tDr && tBtn){
    // 手機練唱分頁：錄音按鈕在練唱面板裡（不在這個抽屜），混音／Key／倍速預設收起、按「混音 / 調音」展開／收起；
    // 開始錄音那一刻自動收起，音高條才有空間（12-18：錄音時被強制打開、收不起來，音高條只剩約 230 px）
    if (recNow && !ui._lmTuneRecWas) ui.lmSingTuneOpenM = false;
    ui._lmTuneRecWas = !!recNow;
    const open = ui.listenSingTab ? (isMobView ? !!ui.lmSingTuneOpenM : !ui.lmSingTuneDismissed) : (recNow || !!ui.lmTuneOpen);
    tDr.hidden = !open;
    tBtn.classList.toggle('on', open);
    tBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  renderFavBtn();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
  if (ui.lmShowVideo && typeof syncListenMvPos === 'function') requestAnimationFrame(syncListenMvPos);
}
var shuffleDeck = { sig: '', order: [], seedRev: 0 };
function fisherYates(arr){
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}
function computeQueueSig(baseQ){
  const vids = (baseQ && baseQ.items || []).map(x => String(x && x.vid || '').trim()).filter(Boolean).sort();
  return [baseQ.source || '', baseQ.listId || '', baseQ.artist || '', baseQ.diff || '', vids.length, vids.join(',')].join('|');
}
function syncShuffleDeck(baseItems, sig, curVid, opts){
  opts = opts || {};
  const byVid = new Map();
  (baseItems || []).forEach(it => {
    const v = String(it && it.vid || '').trim();
    if (v && !byVid.has(v)) byVid.set(v, it);
  });
  const allVids = [...byVid.keys()];
  if (!allVids.length){ shuffleDeck.sig = sig; shuffleDeck.order = []; return []; }
  const cur = String(curVid || '').trim();
  const isNew = shuffleDeck.sig !== sig || !shuffleDeck.order.length;
  if (isNew){
    if (cur && byVid.has(cur)){
      shuffleDeck.order = [cur, ...fisherYates(allVids.filter(v => v !== cur))];
    } else {
      shuffleDeck.order = fisherYates(allVids);
    }
    shuffleDeck.sig = sig;
    shuffleDeck.seedRev++;
  } else if (opts.forceReshuffle){
    if (opts.forceFullCycle){
      const nextOrd = fisherYates(allVids);
      if (opts.avoidFirstVid && nextOrd.length > 1 && nextOrd[0] === opts.avoidFirstVid){
        const tmp = nextOrd[0]; nextOrd[0] = nextOrd[1]; nextOrd[1] = tmp;
      }
      shuffleDeck.order = nextOrd;
    } else {
      const curIdx = cur ? shuffleDeck.order.indexOf(cur) : -1;
      const up = curIdx >= 0 ? shuffleDeck.order.slice(curIdx + 1).filter(v => byVid.has(v)) : [];
      if (curIdx >= 0 && up.length >= 2){
        const prefix = shuffleDeck.order.slice(0, curIdx + 1).filter(v => byVid.has(v));
        const seen = new Set(prefix);
        const rest = allVids.filter(v => !seen.has(v));
        shuffleDeck.order = [...prefix, ...fisherYates(rest)];
      } else if (cur && byVid.has(cur)){
        shuffleDeck.order = [cur, ...fisherYates(allVids.filter(v => v !== cur))];
      } else {
        shuffleDeck.order = fisherYates(allVids);
      }
    }
    shuffleDeck.sig = sig;
    shuffleDeck.seedRev++;
  } else {
    // 同歌單增刪歌曲時保留既有順序與已播歷史，新加的歌隨機安插在目前曲目之後
    const kept = shuffleDeck.order.filter(v => byVid.has(v));
    const keptSet = new Set(kept);
    const added = allVids.filter(v => !keptSet.has(v));
    if (added.length){
      const curIdx = cur ? kept.indexOf(cur) : -1;
      const basePos = curIdx >= 0 ? curIdx + 1 : 0;
      added.forEach(v => {
        const ins = basePos + Math.floor(Math.random() * Math.max(1, kept.length - basePos + 1));
        kept.splice(ins, 0, v);
      });
    }
    shuffleDeck.order = kept;
  }
  return shuffleDeck.order.map(v => byVid.get(v)).filter(Boolean);
}
// 12-18 愛聽音樂的人（複評）：聽歌時從搜尋臨時點一首不在清單裡的歌，播完卻從分類第一首重新開始（一直重播〈我們停損吧〉）。
// 換歌前（03 pickVersion）先記住「插歌前那首＋那份清單」；正在播的不在平常那份清單裡時，待播照插歌前那份、從那首的下一首接。
function rememberQueueAnchor(newVid){
  const cur = String(ktv.videoId || ''); if (!cur || cur === String(newVid || '')) return;
  try {
    const q = resolveListenQueue(), items = q.items || [];
    if (items.length >= 2 && listenCurIdx(items) >= 0) ui.lmQueueAnchor = {vid: cur, q: Object.assign({}, resolveBaseListenQueue())};
  } catch(e){}
}
// 「接下來」從清單第幾首開始：正在播的在清單裡＝它的下一首；臨時插播＝插歌前那首的下一首；都不是＝第一首
function listenNextStart(items, curIdx){
  if (curIdx >= 0) return curIdx + 1;
  const a = ui.lmQueueAnchor; if (!a || !a.vid || !items || !items.length) return 0;
  const i = items.findIndex(x => x && String(x.vid) === a.vid);
  return i >= 0 && i + 1 < items.length ? i + 1 : 0;
}
function resolveBaseListenQueue(){
  const q = resolveBaseListenQueue0(), a = ui.lmQueueAnchor;
  if (a && a.q && Array.isArray(a.q.items) && a.q.items.length >= 2 && ktv.videoId && listenCurIdx(q.items || []) < 0 && listenCurIdx(a.q.items) < 0) return a.q;
  return q;
}
function resolveBaseListenQueue0(){
  if (ui.plCatFilter === undefined) ui.plCatFilter = sget('sing-pl-cat', '') || '';
  if (ui.quickQueue && (ui.quickQueue.source === 'explore' || ui.quickQueue.source === 'unheard_hot' || ui.quickQueue.source === 'chart') && Array.isArray(ui.quickQueue.items) && ui.quickQueue.items.length){
    return ui.quickQueue;
  }
  // 歌單頁點歌時記下的清單：正在播的歌用同一套找法（含同一首的其他影片版本、同歌名），影片換源也不會突然改成整份歌單從第一首播
  { const pq = ui.plPageQueue, cv = String(ktv.videoId || ''); if (pq && Array.isArray(pq.items) && pq.items.length >= 2 && (!cv || listenCurIdx(pq.items) >= 0)) return pq; }
  const lid = String(ui.plCatFilter || ''), ak = plArtistKey(ui.plArtistFilter || ''), dk = String(ui.plDiffFilter || '');
  if (lid || ak || dk){
    const filtered = inlinePlaylistItems(pl.data, lid, ak, dk);
    if (filtered.length >= 2) return { source: 'playlist', listId: lid, artist: ak, diff: dk, label: activePlFilterLabel(pl.data, lid, ak, dk), items: filtered };
  }
  // 個人完整歌單優先於 6 首 recent，避免在聽探索歌後重整或切回「全部歌單」時被 recent 劫持成 6 首
  const plItems = inlinePlaylistItems(pl.data, '', '', '');
  if (plItems.length >= 2) return { source: 'playlist', label: '全部歌單', items: plItems };
  const q = resolveQuickQueue();
  if (q && q.items && q.items.length >= 2) return q;
  const recItems = dedupQuickItems(loadRecent());
  if (recItems.length >= 2) return { source: 'recent', label: '最近聽過', items: recItems };
  if (plItems.length) return { source: 'playlist', label: '全部歌單', items: plItems };
  if (q && q.items && q.items.length) return q;
  if (recItems.length) return { source: 'recent', label: '最近聽過', items: recItems };
  return { source: 'empty', label: '', items: [] };
}
// 正在播的這首在待播清單第幾首（找不到＝-1）。待播畫面的「正在播放／接下來」、播完自動接下一首、按下一首都用這一個，
// 不然畫面寫「接下來：蘭亭序」，播完卻跳回第一首（12-18 評審：從搜尋點的歌，影片 id 跟歌單裡那支不同）。
// 先比影片 id → 同一首歌的其他影片版本（歌單裡合併成一列的）→ 正規化歌名（優先同歌手；YouTube 換源、搜尋點的別支影片）
function listenCurIdx(items){
  const cv = String(ktv.videoId || '').trim();
  if (!cv || !Array.isArray(items) || !items.length) return -1;
  let i = items.findIndex(x => x && x.vid === cv);
  if (i >= 0) return i;
  if (pl.data && typeof plSongVids === 'function'){
    const alt = new Set(plSongVids(pl.data, cv));
    if (alt.size > 1){ i = items.findIndex(x => x && alt.has(String(x.vid))); if (i >= 0) return i; }
  }
  if (ktv.song && typeof norm === 'function'){
    const ns = norm(ktv.song), na = ktv.artist ? norm(ktv.artist) : '';
    if (ns){
      if (na) i = items.findIndex(x => x && norm(x.song || '') === ns && norm(x.artist || '') === na);
      if (i < 0) i = items.findIndex(x => x && norm(x.song || '') === ns);
    }
  }
  return i;
}
function resolveListenQueue(){
  const base = resolveBaseListenQueue();
  const dedup = dedupQuickItems(base.items || []);
  if (ui.listenShuffle && dedup.length >= 2){
    const sig = computeQueueSig(base);
    const ordered = syncShuffleDeck(dedup, sig, String(ktv.videoId || '').trim());
    return Object.assign({}, base, { items: ordered, shuffled: true, deckRev: shuffleDeck.seedRev });
  }
  return Object.assign({}, base, { items: dedup, shuffled: false, deckRev: 0 });
}
function reshuffleListenQueue(silent){
  const base = resolveBaseListenQueue();
  const dedup = dedupQuickItems(base.items || []);
  if (dedup.length < 2) return dedup;
  const sig = computeQueueSig(base);
  const curVid = silent ? '' : String(ktv.videoId || '').trim();
  const ordered = syncShuffleDeck(dedup, sig, curVid, { forceReshuffle: true, forceFullCycle: !!silent });
  if (typeof renderListenQueue === 'function') renderListenQueue();
  if ($('miniQueuePop') && !$('miniQueuePop').hidden && typeof renderMiniQueuePop === 'function') renderMiniQueuePop(true);
  if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.syncQueue) DesktopMiniMod.syncQueue(true);
  if (!silent) toast('已重新洗牌待播順序', 1400, 'now');
  return ordered;
}
var playNextQueue = [];
function enqueuePlayNext(it){
  if (!it || !it.vid) return;
  const vid = String(it.vid).trim();
  if (!vid) return;
  playNextQueue = playNextQueue.filter(x => x && String(x.vid) !== vid);
  playNextQueue.unshift({ vid, song: it.song || it.title || vid, artist: it.artist || '', title: it.title || it.song || vid, dur: it.dur || null, diff: it.diff || null });
  toast('已排在下一首播放：' + (it.song || it.title || vid), 1800, 'now');
  if (typeof renderListenQueue === 'function') renderListenQueue();
}
function removePlayNext(idx){
  if (idx < 0 || idx >= playNextQueue.length) return;
  playNextQueue.splice(idx, 1);
  if (typeof renderListenQueue === 'function') renderListenQueue();
}
function clearPlayNext(){
  playNextQueue = [];
  if (typeof renderListenQueue === 'function') renderListenQueue();
}
function makeLmQueueCover(vid, isCur, eager){
  const wrap = el('span', 'lmQCovWrap');
  const img = document.createElement('img');
  img.className = 'lmQCov'; img.alt = ''; img.loading = eager ? 'eager' : 'lazy'; img.decoding = 'async';
  if (vid) img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg';
  img.onerror = () => { img.style.visibility = 'hidden'; };
  wrap.appendChild(img);
  if (isCur){
    const ov = el('span', 'lmQEqOv');
    ov.setAttribute('aria-hidden', 'true');
    const eq = el('span', 'lmQEq');
    eq.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
    const playIc = document.createElement('span');
    playIc.className = 'lmQCurPlay';
    playIc.innerHTML = '<svg class="ico fill" viewBox="0 0 24 24"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>';
    const pauseIc = document.createElement('span');
    pauseIc.className = 'lmQCurPause';
    pauseIc.innerHTML = '<svg class="ico fill" viewBox="0 0 24 24"><rect x="6.5" y="5" width="4.2" height="14" rx="1.2"/><rect x="13.3" y="5" width="4.2" height="14" rx="1.2"/></svg>';
    ov.append(eq, playIc, pauseIc);
    wrap.appendChild(ov);
  }
  return wrap;
}
function buildLmNowDock(items){
  const curVidNow = String(ktv.videoId || '').trim();
  const nowDock = el('div', 'lmQNowDock');
  nowDock.id = 'lmQNowDock';
  const hdNow = el('div', 'lmQSecHead lmQNowHead');
  hdNow.append(el('span', null, curVidNow ? '正在播放' : '播放控制'));
  const orderActs = el('div', 'lmQOrderActs');
  orderActs.setAttribute('role', 'group');
  orderActs.setAttribute('aria-label', '隨機與循環設定');
  const qShuf = document.createElement('button'); qShuf.type = 'button'; qShuf.id = 'lmQShufBtn'; qShuf.className = 'lmQModeBtn';
  qShuf.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg><span>隨機</span>';
  qShuf.onclick = () => { toggleListenShuffle(); if (typeof syncPlQuickCtrl === 'function') syncPlQuickCtrl(); };
  const qRep = document.createElement('button'); qRep.type = 'button'; qRep.id = 'lmQRepBtn'; qRep.className = 'lmQModeBtn';
  qRep.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg><span class="lmQRepTxt">循環</span>';
  qRep.onclick = () => { cycleListenRepeat(); if (typeof syncPlQuickCtrl === 'function') syncPlQuickCtrl(); };
  orderActs.append(qShuf, qRep);
  hdNow.appendChild(orderActs);
  nowDock.appendChild(hdNow);
  if (curVidNow){
    const allBase = typeof inlinePlaylistItems === 'function' ? inlinePlaylistItems(pl.data || {}, '', '', '') : [];
    const curHit = (items || []).find(x => x.vid === curVidNow) || allBase.find(x => x.vid === curVidNow) || {
      vid: curVidNow,
      song: ktv.song || curVidNow,
      artist: ktv.artist || '',
      title: ktv.song || curVidNow,
      dur: ktv.dur || null,
      diff: null,
    };
    const curRow = document.createElement('div');
    curRow.className = 'lmQRow cur';
    curRow.setAttribute('role', 'button');
    curRow.tabIndex = 0;
    curRow.title = '點擊暫停或繼續播放';
    const cov = makeLmQueueCover(curHit.vid, true, true);
    const info = el('span', 'lmQInfo');
    info.append(el('span', 'lmQSong', curHit.song || curHit.title || curHit.vid));
    if (curHit.artist) info.append(makeArtistEl('lmQArtist', plArtistCanon(curHit.artist) || curHit.artist));
    const db = diffBadgeEl(curHit.diff) || el('span', 'lmQDiffEmpty');
    const dur = el('span', 'lmQDur', curHit.dur ? mmss(curHit.dur) : '');
    curRow.append(cov, info, db, dur);
    const toggleCur = () => {
      lmTogglePlay();
      setTimeout(() => { if (typeof syncPlQuickCtrl === 'function') syncPlQuickCtrl(); }, 60);
    };
    curRow.addEventListener('click', toggleCur);
    curRow.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); e.stopPropagation(); toggleCur(); } });
    nowDock.appendChild(curRow);
  }
  return nowDock;
}
var _lmQNextSvgTpl = null;
function _getLmQNextSvg(){
  if (!_lmQNextSvgTpl){
    const d = document.createElement('div');
    d.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12M4 11h12M4 16h8M17 14v6M14 17h6"/></svg>';
    _lmQNextSvgTpl = d.firstChild;
  }
  return _lmQNextSvgTpl.cloneNode(true);
}
function renderLmQueueScroll(scrollBox, q, pn){
  if (!scrollBox) return;
  const allItems = (q && q.items) || [];
  const isShuf = !!(q && q.shuffled);
  const isExp = !!(q && (q.source === 'explore' || q.source === 'unheard_hot'));
  const expCat = isExp ? (q.exploreCat || ui.lmExploreCat || 'mix_all') : '';
  const kw = String(ui.lmQSearch || '').trim().toLowerCase();
  const items = kw ? allItems.filter(it => textMatchesQuery([it.song, it.artist, it.title, it.tag], kw)) : allItems;   // 繁簡互通
  scrollBox.textContent = '';

  const curVid = String(ktv.videoId || '').trim();
  const makeTrackRow = (it, idx, extraCls) => {
    const isCur = it.vid === curVid;
    const row = document.createElement('div');
    row.className = 'lmQRow' + (isCur ? ' cur' : '') + (extraCls ? (' ' + extraCls) : '');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    const cov = makeLmQueueCover(it.vid, isCur, idx < 20);
    const info = el('span', 'lmQInfo');
    info.append(el('span', 'lmQSong', it.song || it.title || it.vid));
    const artNm = it.artist ? (plArtistCanon(it.artist) || it.artist) : '';
    const songTitleTip = (it.song || it.title || it.vid) + (artNm ? ' — ' + artNm : '');
    row.title = isCur ? (songTitleTip + '（點擊暫停或繼續）') : songTitleTip;
    if (artNm || (isExp && it.tag)){
      const subEl = artNm ? makeArtistEl('lmQArtist', artNm) : el('span', 'lmQArtist', '');
      if (isExp && it.tag) subEl.append(document.createTextNode((artNm ? ' · ' : '') + it.tag));
      info.append(subEl);
    }
    const dur = el('span', 'lmQDur', it.dur ? mmss(it.dur) : '');
    row.append(cov, info, dur);
    const acts = el('span', 'lmQRowActs');
    if (isExp){
      const inPl = (pl.data && typeof plMemberLists === 'function' && plMemberLists(pl.data, it.vid).size > 0) || (ui.favVids && ui.favVids.has(it.vid));
      const addB = document.createElement('button');
      addB.type = 'button';
      addB.className = 'lmQAdd' + (inPl ? ' inPl' : '');
      addB.title = inPl ? '管理所屬歌單' : '加入我的歌單';
      addB.setAttribute('aria-label', (inPl ? '管理歌單 ' : '加入歌單 ') + (it.song || it.vid));
      addB.innerHTML = inPl
        ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>'
        : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
      addB.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof openFavCatPop === 'function'){
          openFavCatPop(addB, { vid: it.vid, song: it.song || it.title || it.vid, artist: it.artist || '', title: it.title || it.song || it.vid, dur: it.dur || null });
        }
      });
      acts.appendChild(addB);
    }
    if (!isCur){
      const nxt = document.createElement('button');
      nxt.type = 'button'; nxt.className = 'lmQNext';
      nxt.title = '排在下一首播放'; nxt.setAttribute('aria-label', '下一首播放〈' + (it.song || it.vid) + '〉');
      nxt.appendChild(_getLmQNextSvg());
      nxt.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof enqueuePlayNext === 'function') enqueuePlayNext({ vid: it.vid, song: it.song || it.title || it.vid, artist: it.artist || '', title: it.title || it.song || it.vid, dur: it.dur || null, diff: it.diff || null });
      });
      acts.appendChild(nxt);
      if (isExp && typeof ExploreMod !== 'undefined'){
        const dis = document.createElement('button');
        dis.type = 'button'; dis.className = 'lmQDislike';
        dis.textContent = '✕';
        dis.title = '不想聽這首（以後少推）';
        dis.setAttribute('aria-label', '不想聽〈' + (it.song || it.vid) + '〉');
        dis.addEventListener('click', e => {
          e.stopPropagation();
          ExploreMod.sendFeedback('dislike', it, expCat);
        });
        acts.appendChild(dis);
      }
    } else {
      const skipB = document.createElement('button');
      skipB.type = 'button'; skipB.className = 'lmQNext';
      skipB.title = '切掉播下一首';
      skipB.setAttribute('aria-label', '切下一首');
      skipB.innerHTML = '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6.2v11.6a.8.8 0 0 0 1.24.67l8.76-5.8a.8.8 0 0 0 0-1.34L6.24 5.53A.8.8 0 0 0 5 6.2zM17 6h2v12h-2z"/></svg>';
      skipB.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof listenStepSong === 'function') listenStepSong(1, true);
      });
      acts.appendChild(skipB);
      if (isExp && typeof ExploreMod !== 'undefined'){
        const dis = document.createElement('button');
        dis.type = 'button'; dis.className = 'lmQDislike';
        dis.textContent = '✕';
        dis.title = '不好聽，切掉下一首並以後少推';
        dis.setAttribute('aria-label', '不想聽並切下一首');
        dis.addEventListener('click', e => {
          e.stopPropagation();
          if (typeof listenStepSong === 'function') listenStepSong(1, true);
          ExploreMod.sendFeedback('dislike', it, expCat);
        });
        acts.appendChild(dis);
      }
    }
    row.appendChild(acts);
    const playIt = () => {
      if (isCur){
        lmTogglePlay();
        setTimeout(() => { if (typeof syncPlQuickCtrl === 'function') syncPlQuickCtrl(); }, 60);
        return;
      }
      ui.listenAutoPlay = true;
      ktv._manualPickAt = performance.now();
      if (isExp && typeof ExploreMod !== 'undefined') ExploreMod.sendFeedback('like_implicit', it, expCat);
      switchToQuickItem(it, { keepView: true });
    };
    row.addEventListener('click', playIt);
    row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); e.stopPropagation(); playIt(); } });
    return row;
  };
  const appendUpNext = () => {
    if (!pn.length || kw) return;
    const hd = el('div', 'lmQSecHead');
    hd.append(el('span', null, '即將插播 · ' + pn.length));
    const clr = document.createElement('button'); clr.type = 'button'; clr.textContent = '清空';
    clr.onclick = () => clearPlayNext();
    hd.appendChild(clr);
    scrollBox.appendChild(hd);
    const pnWrap = el('div', 'lmQList lmQUpNext');
    pn.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'lmQRow upNext';
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      const cov = makeLmQueueCover(it.vid, false, true);
      const info = el('span', 'lmQInfo');
      info.append(el('span', 'lmQSong', it.song || it.title || it.vid));
      const pnArt = it.artist ? (plArtistCanon(it.artist) || it.artist) : '';
      if (pnArt) info.append(makeArtistEl('lmQArtist', pnArt));
      row.title = (it.song || it.title || it.vid) + (pnArt ? ' — ' + pnArt : '');
      const dur = el('span', 'lmQDur', it.dur ? mmss(it.dur) : '');
      const acts = el('span', 'lmQRowActs');
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'lmQDel'; del.title = '從插播移出'; del.setAttribute('aria-label', '從插播移出');
      del.textContent = '✕';
      del.addEventListener('click', e => { e.stopPropagation(); removePlayNext(idx); });
      acts.appendChild(del);
      row.append(cov, info, dur, acts);
      const playPn = () => {
        playNextQueue.splice(idx, 1);
        ui.listenAutoPlay = true;
        ktv._manualPickAt = performance.now();
        switchToQuickItem(it, {keepView: true});
        renderListenQueue();
      };
      row.addEventListener('click', playPn);
      row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); e.stopPropagation(); playPn(); } });
      pnWrap.appendChild(row);
    });
    scrollBox.appendChild(pnWrap);
  };
  const makeReshufBtn = () => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lmQReshufBtn';
    b.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>洗牌';
    b.title = '重新洗牌接下來順序';
    b.onclick = () => reshuffleListenQueue(false);
    return b;
  };

  if (!items.length){
    appendUpNext();
    const loadingExp = isExp && typeof ExploreMod !== 'undefined' && ExploreMod.isLoading(expCat);
    const emptyMsg = loadingExp
      ? ('正在為你整理「' + (q.label || '探索') + '」…')
      : (kw
        ? ('找不到包含「' + ui.lmQSearch.trim() + '」的歌')
        : ((ui.plCatFilter || ui.plArtistFilter || ui.plDiffFilter)
          ? '這個篩選條件下目前沒有歌曲，請重設或切換歌單。'
          : '目前沒有待播歌單，點上方來源切換探索或匯入歌單。'));
    scrollBox.appendChild(el('div', 'lm-empty', emptyMsg));
    return;
  }

  // 漸進式分批掛載（每次最多先掛 48 列，捲到底部自動無縫補載）
  const CHUNK = 48;
  const appendProgressive = (wrap, arr, startOffset, extraCls) => {
    let cursor = 0;
    const addBatch = () => {
      if (cursor >= arr.length) return false;
      const end = Math.min(arr.length, cursor + CHUNK);
      const frag = document.createDocumentFragment();
      for (let i = cursor; i < end; i++) frag.appendChild(makeTrackRow(arr[i], startOffset + i, extraCls));
      wrap.appendChild(frag);
      cursor = end;
      return cursor < arr.length;
    };
    addBatch();
    if (cursor < arr.length){
      const more = document.createElement('button');
      more.type = 'button'; more.className = 'lmQReshufBtn';
      more.style.width = '100%'; more.style.justifyContent = 'center'; more.style.margin = '6px 0';
      const updLbl = () => { more.textContent = '顯示更多待播歌曲（還有 ' + (arr.length - cursor) + ' 首）'; };
      updLbl();
      const loadMore = () => {
        if (!more.isConnected) return;
        const still = addBatch();
        if (still) updLbl();
        else more.remove();
      };
      more.onclick = loadMore;
      wrap.after(more);
      scrollBox._lmLoadMore = loadMore;
      if (!scrollBox._lmScrollHooked){
        scrollBox._lmScrollHooked = true;
        scrollBox.addEventListener('scroll', () => {
          if (scrollBox._lmLoadMore && scrollBox.scrollTop + scrollBox.clientHeight >= scrollBox.scrollHeight - 260){
            scrollBox._lmLoadMore();
          }
        }, { passive: true });
      }
    } else {
      scrollBox._lmLoadMore = null;
    }
  };

  // 跟真的切下一首（listenStepSong）用同一個找法：畫面寫的「接下來」就是真的下一首
  const curIdx = (!kw && curVid) ? listenCurIdx(items) : -1;
  // 本輪剛播過清單：優先取目前隊列中排在當前歌曲之前的項目；若剛切來源或仍在第 1 首，補上本趟剛聽過的 listenNavHistory（由舊到新，剛聽完的緊貼在正在播放上方）
  let playedItems = [];
  let playedStartIdx = 0;
  if (!kw){
    if (curIdx > 0){
      playedItems = items.slice(0, curIdx);
    } else if (typeof listenNavHistory !== 'undefined' && Array.isArray(listenNavHistory) && listenNavHistory.length){
      const seenH = new Set(curVid ? [curVid] : []);
      const rev = [];
      for (let i = listenNavHistory.length - 1; i >= 0 && rev.length < 12; i--){
        const h = listenNavHistory[i];
        if (!h || !h.vid || seenH.has(h.vid)) continue;
        seenH.add(h.vid);
        rev.push(h);
      }
      playedItems = rev.reverse();
    }
  }
  let nowAnchor = null;
  const appendCurSection = (curItem, playedCount) => {
    const hdN = el('div', 'lmQSecHead lmQNowHead');
    hdN.append(el('span', null, '正在播放'));
    if (playedCount > 0){
      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'lmQPlayedJump';
      upBtn.textContent = '↑ 剛剛播過 ' + playedCount + ' 首';
      upBtn.title = '往上滑看剛剛聽過的歌';
      upBtn.onclick = () => { try { scrollBox.scrollTo({ top: 0, behavior: 'smooth' }); } catch(_) { scrollBox.scrollTop = 0; } };
      hdN.appendChild(upBtn);
    }
    scrollBox.appendChild(hdN);
    const curWrap = el('div', 'lmQList lmQCurWrap');
    curWrap.appendChild(makeTrackRow(curItem, curIdx >= 0 ? curIdx : 0, ''));
    scrollBox.appendChild(curWrap);
    nowAnchor = hdN;
  };
  const appendPlayedSection = () => {
    if (!playedItems.length) return;
    const hdP = el('div', 'lmQSecHead dim');
    hdP.append(el('span', null, '剛剛播過 · ' + playedItems.length));
    scrollBox.appendChild(hdP);
    const playedWrap = el('div', 'lmQList lmQPlayed');
    playedStartIdx = Math.max(0, playedItems.length - 12);
    if (playedStartIdx > 0){
      const showEarlier = document.createElement('button');
      showEarlier.type = 'button'; showEarlier.className = 'lmQReshufBtn';
      showEarlier.style.width = '100%'; showEarlier.style.justifyContent = 'center'; showEarlier.style.margin = '4px 0';
      showEarlier.textContent = '展開更早播過的 ' + playedStartIdx + ' 首';
      showEarlier.onclick = () => {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < playedStartIdx; i++) frag.appendChild(makeTrackRow(playedItems[i], i, 'played'));
        playedWrap.insertBefore(frag, playedWrap.firstChild);
        showEarlier.remove();
      };
      playedWrap.appendChild(showEarlier);
    }
    const pFrag = document.createDocumentFragment();
    for (let i = playedStartIdx; i < playedItems.length; i++) pFrag.appendChild(makeTrackRow(playedItems[i], i, 'played'));
    playedWrap.appendChild(pFrag);
    scrollBox.appendChild(playedWrap);
  };

  if (!kw && curIdx >= 0){
    appendPlayedSection();
    // 確保當前列永遠命中 isCur（即使 YouTube 換源導致 vid 不同）
    const curRowItem = Object.assign({}, items[curIdx], curVid ? { vid: curVid } : {});
    appendCurSection(curRowItem, playedItems.length);
    appendUpNext();
    const upList = items.slice(curIdx + 1);
    const hdU = el('div', 'lmQSecHead');
    hdU.append(el('span', null, '接下來 · ' + upList.length));
    if (isShuf) hdU.appendChild(makeReshufBtn());
    scrollBox.appendChild(hdU);
    const listWrap = el('div', 'lmQList');
    scrollBox.appendChild(listWrap);
    appendProgressive(listWrap, upList, curIdx + 1, '');
  } else {
    appendPlayedSection();
    if (!kw && curVid){
      const liveCur = {
        vid: curVid,
        song: (ktv && ktv.song) || curVid,
        artist: (ktv && ktv.artist) || '',
        title: (ktv && ktv.song) || curVid,
        dur: (typeof ytDur === 'function' && ytDur() > 0) ? Math.round(ytDur()) : null,
      };
      appendCurSection(liveCur, playedItems.length);
    }
    appendUpNext();
    const st0 = !kw && curVid ? listenNextStart(items, -1) : 0;   // 臨時插播：「接下來」從插歌前那首的下一首（跟播完真的接的一樣）
    if (!kw){
      const hdU = el('div', 'lmQSecHead');
      hdU.append(el('span', null, '接下來 · ' + (items.length - st0)));
      if (isShuf) hdU.appendChild(makeReshufBtn());
      scrollBox.appendChild(hdU);
    }
    const listWrap = el('div', 'lmQList');
    scrollBox.appendChild(listWrap);
    appendProgressive(listWrap, st0 ? items.slice(st0) : items, st0, '');
  }
  if (!kw && isExp && typeof ExploreMod !== 'undefined'){
    const busyMore = ExploreMod.isLoading(expCat);
    const moreExplore = document.createElement('button');
    moreExplore.type = 'button';
    moreExplore.className = 'lmQReshufBtn lmQExpMoreBtn';
    moreExplore.disabled = busyMore;
    moreExplore.textContent = busyMore ? '正在補撈下一批新歌…' : '＋ 繼續探索更多（再補一批新歌）';
    moreExplore.onclick = () => { if (typeof openListenExplore === 'function') openListenExplore(expCat, { more: true }); };
    scrollBox.appendChild(moreExplore);
  }
  if (nowAnchor) lmQueueScrollToCur(scrollBox);
}
// 待播清單打開／重畫時，把「正在播放」那一列捲到清單中間（12-18 驗收2：打開停在分類開頭，看不到現在這首）。
// 清單藏著時（display:none）量不到高度，所以切到這個分頁時要再呼叫一次
function lmQueueScrollToCur(scrollBox){
  const sc = scrollBox || ($('lmQueuePanel') && $('lmQueuePanel').querySelector('.lmQScroll'));
  if (!sc) return;
  const go = () => {
    const row = sc.querySelector('.lmQCurWrap .lmQRow.cur') || sc.querySelector('.lmQRow.cur');
    if (!sc.isConnected || !row || !sc.clientHeight) return;
    const d = row.getBoundingClientRect().top - sc.getBoundingClientRect().top;
    sc.scrollTop = Math.max(0, sc.scrollTop + d - Math.max(0, (sc.clientHeight - row.offsetHeight) / 2));
  };
  if (!sc._lmUserBound){   // 自己滑過就不再自動捲（封面圖載入讓高度變動時會補捲幾次，只在沒動手時）
    sc._lmUserBound = true;
    for (const ev of ['wheel', 'touchstart', 'pointerdown']) sc.addEventListener(ev, () => { sc._lmUser = performance.now(); }, {passive: true});
  }
  const t0 = performance.now();
  go(); requestAnimationFrame(go);
  for (const ms of [200, 600]) setTimeout(() => { if (!(sc._lmUser > t0)) go(); }, ms);
}
// 「待播歌單」分頁上的首數：一進聽歌就算好（12-18 愛聽音樂的人複評：手機沒點開前寫 0，看起來像沒有待播）
function syncLmQueueBadge(){
  const badge = $('lmQueueBadge'); if (!badge) return;
  const q = resolveListenQueue(), pn = Array.isArray(playNextQueue) ? playNextQueue : [];
  badge.textContent = String((q.items || []).length + pn.length);
}
function renderListenQueue(forceRebuild){
  const box = $('lmQueuePanel'), badge = $('lmQueueBadge'), srcTag = $('lmSourceTag');
  if (!box) return;
  if (ui.plCatFilter === undefined) ui.plCatFilter = sget('sing-pl-cat', '') || '';
  const q = resolveListenQueue();
  const items = q.items || [];
  const pn = Array.isArray(playNextQueue) ? playNextQueue : [];
  if (badge) badge.textContent = String(items.length + pn.length);
  if (srcTag) srcTag.textContent = (pn.length ? ('插播 ' + pn.length + ' · ') : '') + (q.label ? (q.label + '（' + items.length + '）') : '');

  // 若搜尋輸入框正在輸入中且未要求強制重建或關閉搜尋，只局部刷新清單捲動區，避免注音 IME 失焦
  const existingInp = box.querySelector('#lmQSearchInp');
  const existingScroll = box.querySelector('.lmQScroll');
  if (!forceRebuild && existingInp && document.activeElement === existingInp && existingScroll && (ui.lmQSearchOpen || ui.lmQSearch)){
    renderLmQueueScroll(existingScroll, q, pn);
    return;
  }
  // 簽章快取：切分頁（歌詞↔吉他譜↔待播歌單）時內容未變直接 0ms 跳過整份重建！
  const plVer = (pl && pl.data && Array.isArray(pl.data.items)) ? pl.data.items.length : 0;
  const qSig = [
    String(ktv.videoId || ''),
    String(ktv.song || ''),
    items.length,
    items[0] ? items[0].vid : '',
    (typeof listenNavHistory !== 'undefined' && Array.isArray(listenNavHistory)) ? listenNavHistory.length : 0,
    pn.map(x => x.vid).join(','),
    ui.plCatFilter || '',
    ui.plArtistFilter || '',
    ui.plDiffFilter || '',
    ui.listenShuffle ? '1' : '0',
    q.deckRev || 0,
    ui.lmQFiltOpen ? '1' : '0',
    ui.lmQSrcPopOpen ? '1' : '0',
    ui.lmQSearchOpen ? '1' : '0',
    ui.lmQSearch ? String(ui.lmQSearch) : '',
    q.label || '',
    (q.source === 'explore' ? ('exp:' + (q.exploreCat || ui.lmExploreCat || '') + ':' + ((typeof ExploreMod !== 'undefined' && ExploreMod.isLoading(q.exploreCat || ui.lmExploreCat || '')) ? '1' : '0')) : ''),
    plVer,
  ].join('|');
  if (!forceRebuild && box.dataset.lastQRenderSig === qSig && box.childElementCount > 0){
    return;
  }
  box.dataset.lastQRenderSig = qSig;

  box.textContent = '';
  const plData = pl.data || {};
  const lists = typeof plSortedLists === 'function' ? plSortedLists(plData) : [];
  const allBase = typeof inlinePlaylistItems === 'function' ? inlinePlaylistItems(plData, '', '', '') : [];
  const curLid = String(ui.plCatFilter || '');
  const catBaseItems = typeof inlinePlaylistItems === 'function' ? inlinePlaylistItems(plData, curLid, '', '') : [];
  const aStats = typeof plArtistStats === 'function' ? plArtistStats(catBaseItems) : [];
  if (ui.plArtistFilter && !aStats.some(s => s.key === ui.plArtistFilter)){
    ui.plArtistFilter = ''; ui.plArtistName = '';
  }
  const curArtObj = ui.plArtistFilter ? aStats.find(s => s.key === ui.plArtistFilter) : null;
  const selArtName = (curArtObj && curArtObj.name) || ui.plArtistName || '';
  const activeFiltCnt = (ui.plArtistFilter ? 1 : 0) + (ui.plDiffFilter ? 1 : 0);

  const isExploreMode = !!(ui.quickQueue && (ui.quickQueue.source === 'explore' || ui.quickQueue.source === 'unheard_hot'));
  const curExpCat = isExploreMode ? (ui.quickQueue.exploreCat || ui.lmExploreCat || 'mix_all') : (ui.lmExploreCat || 'mix_all');
  const expBusy = isExploreMode && typeof ExploreMod !== 'undefined' && ExploreMod.isLoading(curExpCat);
  const curPlObj = (!isExploreMode && curLid) ? lists.find(p => plListId(p) === curLid) : null;
  const curSrcLabel = isExploreMode
    ? ('探索 · ' + ((typeof ExploreMod !== 'undefined' ? ExploreMod.getCatMeta(curExpCat).label : '') || q.label || '全部輪播'))
    : (q.source === 'recent'
      ? '最近聽過'
      : (q.source === 'artist'
        ? (q.label || '同歌手')
        : (curPlObj ? (curPlObj.title || curLid) : '全部歌單')));
  const searchOpen = !!(ui.lmQSearchOpen || ui.lmQSearch);
  box.classList.toggle('lmQKeepOpen', !!(ui.lmQSrcPopOpen || ui.lmQFiltOpen || searchOpen));

  const tools = el('div', 'lmQTools');
  const topBar = el('div', 'lmQTopBar');

  let sInp = null, sClr = null;
  if (searchOpen){
    // 原地搜尋模式（同高 34px，0px 垂直跳動！）
    const sm = el('div', 'lmQSearchMode');
    const sWrap = el('div', 'lmQSearchWrap');
    const sIco = document.createElement('span');
    sIco.className = 'lmQSearchIco'; sIco.setAttribute('aria-hidden', 'true');
    sIco.innerHTML = '<svg class="ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';
    sInp = document.createElement('input');
    sInp.type = 'search'; sInp.id = 'lmQSearchInp'; sInp.className = 'lmQSearchInp';
    sInp.placeholder = '搜歌名／歌手…'; sInp.autocomplete = 'off';
    sInp.setAttribute('aria-label', '搜尋待播清單');
    sInp.value = String(ui.lmQSearch || '');
    sClr = document.createElement('button');
    sClr.type = 'button'; sClr.className = 'lmQSearchClr'; sClr.textContent = '✕';
    sClr.hidden = !sInp.value; sClr.setAttribute('aria-label', '清除搜尋');
    sWrap.append(sIco, sInp, sClr);
    const closeS = document.createElement('button');
    closeS.type = 'button'; closeS.className = 'lmQSearchCancel'; closeS.textContent = '完成';
    closeS.onclick = () => {
      ui.lmQSearch = ''; ui.lmQSearchOpen = false;
      renderListenQueue(true);
    };
    sm.append(sWrap, closeS);
    topBar.appendChild(sm);
  } else {
    // 單行定高 34px 減法頭列：1 顆來源選擇器（全部／歌單／共用探索＆純音樂 BGM）＋極簡純圖示鈕
    const srcBtn = document.createElement('button');
    srcBtn.type = 'button';
    srcBtn.id = 'lmQSrcBtn';
    srcBtn.className = 'lmQSrcBtn' + (ui.lmQSrcPopOpen ? ' open' : '');
    srcBtn.setAttribute('aria-haspopup', 'true');
    srcBtn.setAttribute('aria-expanded', ui.lmQSrcPopOpen ? 'true' : 'false');
    srcBtn.title = '切換我的歌單、探索新歌與純音樂 BGM';
    srcBtn.append(
      el('span', 'lmQSrcLbl', curSrcLabel),
      el('span', 'lmQSrcCnt', String(items.length)),
      el('span', 'lmQSrcChev', '▾')
    );
    srcBtn.onclick = e => {
      e.stopPropagation();
      ui.lmQFiltOpen = false;
      ui.lmQSrcPopOpen = !ui.lmQSrcPopOpen;
      renderListenQueue(true);
    };
    topBar.appendChild(srcBtn);

    const acts = el('div', 'lmQTopActs');
    if (isExploreMode){
      const refBtn = document.createElement('button');
      refBtn.type = 'button';
      refBtn.id = 'lmQExpRefBtn';
      refBtn.className = 'lmQTopIco';
      refBtn.disabled = expBusy;
      refBtn.title = '換全新一批「' + curSrcLabel.replace(/^探索 · /, '') + '」';
      refBtn.setAttribute('aria-label', '換一批探索歌曲');
      refBtn.innerHTML = '<svg class="ico' + (expBusy ? ' spin' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>';
      refBtn.onclick = e => { e.stopPropagation(); openListenExplore(curExpCat, { refresh: true }); };
      acts.appendChild(refBtn);
    }
    const srchBtn = document.createElement('button');
    srchBtn.type = 'button';
    srchBtn.id = 'lmQSearchBtn';
    srchBtn.className = 'lmQTopIco';
    srchBtn.title = '在目前清單搜歌';
    srchBtn.setAttribute('aria-label', '搜尋待播清單');
    srchBtn.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';
    srchBtn.onclick = e => {
      e.stopPropagation();
      ui.lmQSrcPopOpen = false;
      ui.lmQFiltOpen = false;
      ui.lmQSearchOpen = true;
      renderListenQueue(true);
      requestAnimationFrame(() => { const inp = $('lmQSearchInp'); if (inp) inp.focus(); });
    };
    acts.appendChild(srchBtn);

    if (!isExploreMode){
      const fBtn = document.createElement('button');
      fBtn.type = 'button';
      fBtn.id = 'lmQFiltBtn';
      fBtn.className = 'lmQTopIco' + (ui.lmQFiltOpen ? ' open' : '') + (activeFiltCnt ? ' hasDot' : '');
      fBtn.setAttribute('aria-expanded', ui.lmQFiltOpen ? 'true' : 'false');
      fBtn.title = activeFiltCnt ? ('已套用 ' + activeFiltCnt + ' 項篩選（點擊調整）') : '依歌手或難易度篩選';
      fBtn.setAttribute('aria-label', '篩選待播歌單');
      fBtn.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>';
      fBtn.onclick = e => {
        e.stopPropagation();
        ui.lmQSrcPopOpen = false;
        ui.lmQFiltOpen = !ui.lmQFiltOpen;
        renderListenQueue(true);
      };
      acts.appendChild(fBtn);
    }
    topBar.appendChild(acts);
  }
  tools.appendChild(topBar);

  // 極簡毛玻璃來源浮層（脫離文流、0px 位移，涵蓋我的歌單＋與首頁 100% 共用的 ExploreMod 分組！）
  const srcPop = el('div', 'lmQSrcPop');
  srcPop.id = 'lmQSrcPop';
  srcPop.hidden = !ui.lmQSrcPopOpen;
  if (ui.lmQSrcPopOpen){
    const sPl = el('div', 'lmQPopSec');
    sPl.appendChild(el('div', 'lmQPopTitle', '我的歌單'));
    const plList = el('div', 'lmQPopList');
    const mkPlRow = (lid, label, cnt, active) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lmQPopItem' + (active ? ' on' : '');
      b.append(el('span', 'nm', label), el('span', 'ct', String(cnt)));
      b.onclick = () => {
        ui.lmQSrcPopOpen = false;
        ui.lmExploreCat = '';
        ui.quickQueue = null;
        ui.plPageQueue = null;
        setSharedPlFilter(lid, undefined, undefined, undefined);
        if (typeof saveTabCur === 'function') saveTabCur();
      };
      return b;
    };
    plList.appendChild(mkPlRow('', '全部歌單', allBase.length, !isExploreMode && !curLid));
    lists.forEach(p => {
      const lid = plListId(p);
      const cnt = inlinePlaylistItems(plData, lid, '', '').length;
      plList.appendChild(mkPlRow(lid, p.title || lid, cnt, !isExploreMode && curLid === lid));
    });
    sPl.appendChild(plList);
    srcPop.appendChild(sPl);

    if (typeof ExploreMod !== 'undefined'){
      ExploreMod.getGroupedCats().forEach(grp => {
        const sec = el('div', 'lmQPopSec');
        sec.appendChild(el('div', 'lmQPopTitle', grp.title));
        const grid = el('div', 'lmQPopGrid');
        grp.items.forEach(c => {
          const b = document.createElement('button');
          b.type = 'button';
          const isOn = isExploreMode && curExpCat === c.id;
          b.className = 'lmQPopChip' + (isOn ? ' on' : '') + (c.bgm ? ' bgm' : '');
          b.dataset.elang = c.id;
          b.textContent = c.label;
          b.onclick = () => {
            ui.lmQSrcPopOpen = false;
            openListenExplore(c.id);
          };
          grid.appendChild(b);
        });
        sec.appendChild(grid);
        srcPop.appendChild(sec);
      });
    }

    const foot = el('div', 'lmQPopFoot');
    const mgr = document.createElement('button');
    mgr.type = 'button'; mgr.className = 'lmQPopMgr';
    mgr.innerHTML = '<span>管理我的歌單（匯入／整理）</span><span>↗</span>';
    mgr.onclick = () => {
      ui.lmQSrcPopOpen = false;
      pl.list = ui.plCatFilter || '';
      pl.artist = ui.plArtistFilter || '';
      pl.diff = ui.plDiffFilter || '';
      if (typeof openPl === 'function') openPl();
    };
    foot.appendChild(mgr);
    srcPop.appendChild(foot);
    const panelH = box.clientHeight || 0;
    if (panelH > 120) srcPop.style.maxHeight = Math.max(180, Math.min(500, panelH - 44)) + 'px';
  }
  tools.appendChild(srcPop);

  // 絕對定位篩選浮層（脫離文流、0px 位移）
  const drawer = el('div', 'lmQFiltDrawer');
  drawer.hidden = !ui.lmQFiltOpen || isExploreMode;
  if (ui.lmQFiltOpen && !isExploreMode){
    if (aStats.length >= 2){
      const aRow = el('div', 'lmQFiltRow');
      const aSel = document.createElement('select');
      aSel.className = 'lmQArtistSel'; aSel.setAttribute('aria-label', '依歌手篩選');
      const ao0 = document.createElement('option'); ao0.value = ''; ao0.textContent = '全部歌手 (' + aStats.length + ')';
      aSel.appendChild(ao0);
      aStats.forEach(st => {
        const op = document.createElement('option');
        op.value = st.key; op.textContent = st.name + ' (' + st.count + ')';
        if (ui.plArtistFilter === st.key) op.selected = true;
        aSel.appendChild(op);
      });
      aSel.onchange = () => {
        const k = aSel.value || '';
        const found = aStats.find(s => s.key === k);
        setSharedPlFilter(undefined, k, found ? found.name : '', undefined);
      };
      aRow.appendChild(aSel);
      if (selArtName){
        const artLk = document.createElement('button');
        artLk.type = 'button'; artLk.className = 'lmQArtPageBtn';
        artLk.textContent = '歌手頁 ↗';
        artLk.title = '查看「' + selArtName + '」熱門歌與專輯';
        artLk.onclick = e => { e.stopPropagation(); openArtistPage(selArtName); };
        aRow.appendChild(artLk);
      }
      drawer.appendChild(aRow);
    }
    if (allBase.length >= 1 && typeof DIFF_OPTS !== 'undefined'){
      const dRow = el('div', 'lmQFiltRow diff');
      const curD = String(ui.plDiffFilter || '');
      DIFF_OPTS.forEach(opt => {
        const db = document.createElement('button');
        db.type = 'button';
        db.className = 'lmQDiffBtn' + (opt.key ? (' diff-' + opt.key) : '') + (curD === opt.key ? ' on' : '');
        db.textContent = opt.label;
        db.onclick = () => setSharedPlFilter(undefined, undefined, undefined, (curD === opt.key && opt.key) ? '' : opt.key);
        dRow.appendChild(db);
      });
      if (activeFiltCnt){
        const rst = document.createElement('button');
        rst.type = 'button'; rst.className = 'lmQRstBtn'; rst.textContent = '重設';
        rst.onclick = () => setSharedPlFilter(undefined, '', '', '');
        dRow.appendChild(rst);
      }
      drawer.appendChild(dRow);
    }
  }
  tools.appendChild(drawer);
  box.appendChild(tools);

  const scrollBox = el('div', 'lmQScroll');
  box.appendChild(scrollBox);
  renderLmQueueScroll(scrollBox, q, pn);

  if (!box._lmPopDismissHooked){
    box._lmPopDismissHooked = true;
    document.addEventListener('click', ev => {
      if (!ui.lmQSrcPopOpen && !ui.lmQFiltOpen) return;
      const t = ev.target;
      if (t && t.closest && (t.closest('#lmQSrcPop') || t.closest('#lmQSrcBtn') || t.closest('.lmQFiltDrawer') || t.closest('#lmQFiltBtn'))) return;
      ui.lmQSrcPopOpen = false;
      ui.lmQFiltOpen = false;
      renderListenQueue(true);
    });
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && (ui.lmQSrcPopOpen || ui.lmQFiltOpen)){
        ui.lmQSrcPopOpen = false;
        ui.lmQFiltOpen = false;
        renderListenQueue(true);
      }
    });
  }

  if (sInp && sClr){
    let qSearchTimer = 0, qComposing = false;
    const runQSearch = () => {
      clearTimeout(qSearchTimer);
      ui.lmQSearch = sInp.value;
      sClr.hidden = !sInp.value;
      const liveQ = typeof resolveListenQueue === 'function' ? resolveListenQueue() : q;
      const livePn = (typeof playNextQueue !== 'undefined' && Array.isArray(playNextQueue)) ? playNextQueue : pn;
      renderLmQueueScroll(scrollBox, liveQ, livePn);
    };
    sInp.addEventListener('compositionstart', () => { qComposing = true; });
    sInp.addEventListener('compositionend', () => { qComposing = false; runQSearch(); });
    sInp.addEventListener('input', () => {
      sClr.hidden = !sInp.value;
      if (qComposing) return;
      clearTimeout(qSearchTimer);
      qSearchTimer = setTimeout(runQSearch, 55);
    });
    sInp.addEventListener('keydown', e => {
      if (e.key === 'Escape'){
        e.preventDefault();
        e.stopPropagation();
        ui.lmQSearch = ''; ui.lmQSearchOpen = false;
        sInp.blur();
        renderListenQueue(true);
      }
    });
    sClr.onclick = () => {
      clearTimeout(qSearchTimer);
      ui.lmQSearch = ''; sInp.value = ''; sClr.hidden = true;
      const liveQ = typeof resolveListenQueue === 'function' ? resolveListenQueue() : q;
      const livePn = (typeof playNextQueue !== 'undefined' && Array.isArray(playNextQueue)) ? playNextQueue : pn;
      renderLmQueueScroll(scrollBox, liveQ, livePn);
      sInp.focus();
    };
  }
}
var _lmExploreReqSeq = 0;
function openListenExplore(cat, opts){
  const o = opts || {};
  const em = typeof ExploreMod !== 'undefined' ? ExploreMod : null;
  if (!em) return;
  const raw = String(cat || ui.lmExploreCat || 'mix_all').trim().toLowerCase();
  const k = em.isValidCat(raw) ? (raw === 'unheard' ? 'mix_all' : raw) : 'mix_all';
  ui.lmExploreCat = k;
  const reqSeq = ++_lmExploreReqSeq;
  const meta = em.getCatMeta(k);
  const applyItems = (items, addedCount) => {
    const arr = Array.isArray(items) ? items : [];
    ui.plPageQueue = null;
    ui.lmQSearch = '';
    ui.quickQueue = { source: 'explore', exploreCat: k, isBgm: !!meta.bgm, label: meta.label, items: arr };
    if (!o.more){
      ui.listenShuffle = true;
      try { sset('sing-listen-shuffle', true); } catch (_) {}
      if (typeof syncListenOrderBtns === 'function') syncListenOrderBtns();
      if (typeof syncMiniDock === 'function') syncMiniDock();
      reshuffleListenQueue(true);
    }
    renderListenQueue(true);
    if (typeof saveTabCur === 'function') saveTabCur();
    if (typeof toast === 'function'){
      if (o.more && addedCount > 0) toast('已再補進 ' + addedCount + ' 首「' + meta.label + '」（目前 ' + arr.length + ' 首）', 2000, 'now');
      else if (o.refresh && arr.length) toast('已換全新一批「' + meta.label + '」（' + arr.length + ' 首隨機待播）', 2000, 'now');
      else if (arr.length) toast('探索「' + meta.label + '」：' + arr.length + ' 首已洗牌待播', 1800, 'now');
    }
  };
  const existing = em.getItems(k);
  if (!o.more && !o.refresh && existing.length){
    applyItems(existing, 0);
    // 若是站內/華語初始預載少於 30 首，背景順手拉完整池
    em.load(k).then(res => {
      if (reqSeq !== _lmExploreReqSeq) return;
      if (ui.quickQueue && ui.quickQueue.source === 'explore' && ui.quickQueue.exploreCat === k && res && res.items && res.items.length > existing.length){
        ui.quickQueue.items = res.items;
        renderListenQueue(true);
      }
    });
    return;
  }
  // 先立刻切進探索分頁顯示載入中，不卡介面
  ui.plPageQueue = null;
  ui.quickQueue = { source: 'explore', exploreCat: k, isBgm: !!meta.bgm, label: meta.label, items: existing.length ? existing : [] };
  renderListenQueue(true);
  em.load(k, { more: !!o.more, refresh: !!o.refresh }).then(res => {
    if (reqSeq !== _lmExploreReqSeq || ui.lmExploreCat !== k) return;
    if (!ui.quickQueue || ui.quickQueue.source !== 'explore' || ui.quickQueue.exploreCat !== k) return;
    if (!res || !res.items || !res.items.length){
      if (typeof toast === 'function') toast('暫時撈不到「' + meta.label + '」，請再按一次換一批', 2000, 'err');
      renderListenQueue(true);
      return;
    }
    applyItems(res.items, res.added || 0);
  });
}
function openUnheardHotQueue(){ openListenExplore('mix_all'); }
function renderListenRecent(){
  const box = $('lmRecentPanel'), badge = $('lmRecentBadge');
  const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
  if (badge) badge.textContent = String(hist.length);
  if (!box) return;
  const prevScroll = box.scrollTop || 0;
  box.textContent = '';
  if (!hist.length){
    box.appendChild(el('div', 'lm-empty', '還沒有播放紀錄，播過的歌都會自動留在這裡方便回聽。'));
    return;
  }
  const hd = el('div', 'lmQSecHead');
  hd.append(el('span', null, '最近播放（共 ' + hist.length + ' 首，新到舊）'));
  const clr = el('button', null, '清空紀錄'); clr.type = 'button';
  clr.onclick = () => { if (typeof clearPlayHistory === 'function') clearPlayHistory(); };
  hd.appendChild(clr);
  box.appendChild(hd);
  const listWrap = el('div', 'lmQList');
  const curVid = String(ktv.videoId || '').trim();
  hist.forEach(h => {
    const vid = String(h.vid || (h.v && h.v.id) || '').trim();
    if (!vid) return;
    const isCur = vid === curVid;
    const row = document.createElement('div');
    row.className = 'lmQRow' + (isCur ? ' cur' : '');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    const cov = makeLmQueueCover(vid, isCur);
    const info = el('span', 'lmQInfo');
    info.append(el('span', 'lmQSong', h.song || vid));
    const recArt = h.artist ? (plArtistCanon(h.artist) || h.artist) : '';
    if (recArt) info.append(makeArtistEl('lmQArtist', recArt));
    const ago = el('span', 'lmQDur', typeof fmtPlayAgo === 'function' ? fmtPlayAgo(h.ts, h.d) : '');
    const nxt = document.createElement('button');
    nxt.type = 'button'; nxt.className = 'lmQNext'; nxt.title = '排在下一首播放'; nxt.setAttribute('aria-label', '下一首播放〈' + (h.song || vid) + '〉');
    nxt.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12M4 11h12M4 16h8M17 14v6M14 17h6"/></svg>';
    nxt.addEventListener('click', e => {
      e.stopPropagation();
      if (typeof enqueuePlayNext === 'function') enqueuePlayNext({ vid, song: h.song || vid, artist: h.artist || '', title: h.song || vid, dur: h.dur || null });
    });
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'lmQDel'; del.textContent = '✕'; del.title = '從最近播放移除這首'; del.setAttribute('aria-label', '從最近播放移除〈' + (h.song || vid) + '〉');
    del.addEventListener('click', e => {
      e.stopPropagation();
      if (typeof removePlayHistoryItem === 'function') removePlayHistoryItem(vid, h.song || '');
    });
    const acts = el('span', 'lmQRowActs');
    acts.append(nxt, del);
    row.append(cov, info, ago, acts);
    const recTip = (h.song || vid) + (recArt ? ' — ' + recArt : '');
    row.title = isCur ? (recTip + '（點擊暫停或繼續）') : recTip;
    const playIt = () => {
      if (isCur){
        lmTogglePlay();
        setTimeout(() => { if (typeof syncPlQuickCtrl === 'function') syncPlQuickCtrl(); }, 60);
        return;
      }
      ui.listenAutoPlay = true;
      ktv._manualPickAt = performance.now();
      switchToQuickItem({ vid, song: h.song || vid, artist: h.artist || '', title: h.song || vid, dur: h.dur || null }, {keepView: true});
    };
    row.addEventListener('click', playIt);
    row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); e.stopPropagation(); playIt(); } });
    listWrap.appendChild(row);
  });
  box.appendChild(listWrap);
  if (prevScroll > 0) box.scrollTop = prevScroll;
}
function isListenSplitView(){
  const app = $('app');
  if (!app || !app.classList.contains('listenMode')) return false;
  if (app.classList.contains('gtrListenOn') || app.classList.contains('lmMvLarge')) return false;
  const w = window.innerWidth, h = window.innerHeight;
  return (w >= 1120 && w > h) || (w >= 820 && h >= w);
}
function syncSingMetaUI(){
  const recNow = !!(ktv.rec || ui.state === 'singing');
  const drill = $('lmSingDrillBtn');
  if (drill) drill.hidden = !(!recNow && ui.state === 'ready' && !!ktv.videoId && !!ktv.times && !!(ktv.lines && ktv.lines.length));
  const fs = $('lmSingFromStart');
  if (fs){
    if (recNow){
      fs.textContent = '從頭重錄';
      fs.title = '放棄剛才那段並從歌曲開頭重新錄音';
      fs.hidden = !ktv.videoId;
    } else {
      const sec = typeof ytTime === 'function' ? (ytTime() || 0) : 0;
      fs.textContent = '從頭錄';
      fs.title = '從歌曲最開頭錄完整首';
      fs.hidden = !(ktv.videoId && sec > 1.5);
    }
  }
  const mb = $('lmSingMelBtn'), mc = $('melChip');
  if (mb){
    const showMel = !!(mc && !mc.hidden && mc.textContent && !recNow);
    mb.hidden = !showMel;
    if (showMel){
      mb.textContent = String(mc.textContent || '').replace(/^這首\s*/, '').replace(/的音可以打分$/, ' 可打分');
      mb.title = mc.title || '查看標準音狀態或重新抓標準音';
      mb.className = 'lmSingMeta' + (mc.classList.contains('mel-ok') ? ' ok' : mc.classList.contains('mel-busy') ? ' busy' : mc.classList.contains('mel-bad') ? ' bad' : mc.classList.contains('mel-old') ? ' warn' : '');
    }
  }
  const fb = $('lmSingFitBtn'), fc = $('fitChip');
  if (fb){
    let keyTxt = '';
    if (st.keyKnown && st.key != null && !recNow){
      const KEY_DISP = ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
      const ks = (typeof mix !== 'undefined' && mix && mix.keyShift) ? Math.round(mix.keyShift) : 0;
      keyTxt = ks !== 0 ? (KEY_DISP[(st.key + ks + 120) % 12] + ' 調（' + (ks > 0 ? '+' + ks : ks) + '）') : (KEY_DISP[st.key] + ' 調');
    }
    const fitTxt = (fc && !fc.hidden && fc.textContent && !recNow) ? fc.textContent : '';
    const joined = [keyTxt, fitTxt].filter(Boolean).join(' · ');
    fb.hidden = !joined;
    if (joined){
      fb.textContent = joined;
      fb.title = (fc && fc.title) || '這首歌的調性與音域適配度';
      fb.className = 'lmSingMeta' + (fc && fc.classList.contains('fit-good') ? ' ok' : fc && (fc.classList.contains('fit-high') || fc.classList.contains('fit-out')) ? ' warn' : '');
    }
  }
  if (typeof syncSingLoopBtnUI === 'function') syncSingLoopBtnUI();
}
function mountSingInListen(on){
  const app = $('app');
  const host = $('lmSingHost');
  const panel = $('lmSingPanel');
  const main = $('main');
  const listenStg = $('listenStage');
  const strip = $('stripRow');
  const ly = $('lyrics');
  const prevSing = !!ui.listenSingTab;
  const want = !!(on && host && panel && isListenActive());
  if (want && !prevSing) ui.lmSingTuneDismissed = false;
  ui.listenSingTab = want;
  if (app) app.classList.toggle('lmSingOn', want);
  if (want){
    if (strip && strip.parentElement !== host) host.appendChild(strip);
    if (ly && ly.parentElement !== host) host.appendChild(ly);
    panel.hidden = false;
    if (strip) strip.hidden = false;
    if (ly) ly.hidden = false;
    requestAnimationFrame(() => {
      if (typeof resizeLane === 'function') resizeLane();
      if (typeof renderKtv === 'function') renderKtv();
      if (typeof renderMelBuildCard === 'function') renderMelBuildCard();
      if (typeof updStartLbl === 'function') updStartLbl(typeof ytTime === 'function' ? (ytTime() || 0) : 0);
      if (typeof autoMelody === 'function' && typeof needsMelody === 'function' && needsMelody() && !ktv.melBusy && ktv.melDlTried !== ktv.videoId){
        autoMelody();
      }
      if (typeof PerfSched !== 'undefined' && PerfSched.wake) PerfSched.wake(true);
    });
  } else {
    if (typeof setSingLoopPopOpen === 'function') setSingLoopPopOpen(false);
    if (panel) panel.hidden = true;
    if (main && listenStg){
      if (strip && strip.parentElement !== main) main.insertBefore(strip, listenStg);
      if (ly && ly.parentElement !== main) main.insertBefore(ly, listenStg);
    }
    if (typeof PerfSched !== 'undefined' && PerfSched.wake) PerfSched.wake(true);
  }
  if (typeof syncMicEco === 'function') syncMicEco();
  syncListenPlayerUI();
  if (want){
    if (typeof syncLmFocusUI === 'function') syncLmFocusUI();
  } else {
    queueMicrotask(() => {
      if (typeof isLmFocusTabAllowed === 'function' && ui.lmFocusStage && !isLmFocusTabAllowed()){
        if (typeof setLmFocusStage === 'function') setLmFocusStage(false, { silent: true });
      } else if (typeof syncLmFocusUI === 'function'){
        syncLmFocusUI();
      }
    });
  }
}
function setListenTab(tab){
  const app = $('app');
  if (app && app.classList.contains('gtrListenOn')){
    if (tab === 'lyrics' || tab === 'sing'){
      if (window.__singChords && typeof window.__singChords.close === 'function') window.__singChords.close();
    } else {
      return;
    }
  }
  const next = (tab === 'queue' || tab === 'recent' || tab === 'sing') ? tab : 'lyrics';
  const split = isListenSplitView();
  if (next === 'lyrics' || next === 'sing') ui.listenMainTab = next;
  if (next === 'queue' || next === 'recent') ui.listenSideTab = next;
  ui.listenTab = next;
  const mainT = (ui.listenMainTab === 'sing') ? 'sing' : 'lyrics';
  const side = ui.listenSideTab === 'recent' ? 'recent' : 'queue';
  const isLy = split ? (mainT === 'lyrics') : (ui.listenTab === 'lyrics');
  const isSg = split ? (mainT === 'sing') : (ui.listenTab === 'sing');
  const folded = split && !!ui.lmQueueFolded;
  const isQ = split ? (!folded && side === 'queue') : (ui.listenTab === 'queue');
  const isR = split ? (!folded && side === 'recent') : (ui.listenTab === 'recent');
  if ($('lmTabLyrics')){ $('lmTabLyrics').classList.toggle('on', isLy); $('lmTabLyrics').setAttribute('aria-selected', isLy ? 'true' : 'false'); }
  if ($('lmTabSing')){ $('lmTabSing').classList.toggle('on', isSg); $('lmTabSing').setAttribute('aria-selected', isSg ? 'true' : 'false'); }
  if ($('lmTabQueue')){ $('lmTabQueue').classList.toggle('on', isQ); $('lmTabQueue').setAttribute('aria-selected', isQ ? 'true' : 'false'); $('lmTabQueue').title = isQ ? '再次點擊收合待播歌單' : '展開待播歌單'; }
  if ($('lmTabRecent')){ $('lmTabRecent').classList.toggle('on', isR); $('lmTabRecent').setAttribute('aria-selected', isR ? 'true' : 'false'); $('lmTabRecent').title = isR ? '再次點擊收合最近播放' : '展開最近播放'; }
  if ($('listenLyrics')) $('listenLyrics').hidden = !isLy;
  mountSingInListen(isSg);
  if (isLy && !(app && app.classList.contains('gtrListenOn'))){
    if (ui.lmFocusStage && typeof setLmFocusStage === 'function') setLmFocusStage(false, { silent: true });
    else if (typeof syncLmFocusUI === 'function') syncLmFocusUI();
  }
  if ($('lmQueuePanel')) $('lmQueuePanel').hidden = !(split ? (side === 'queue') : isQ);
  if ($('lmRecentPanel')) $('lmRecentPanel').hidden = !(split ? (side === 'recent') : isR);
  if (isQ){ renderListenQueue(); lmQueueScrollToCur(); } else syncLmQueueBadge();
  if (isR) renderListenRecent();
  if (isLy) syncListenLyricsCur(true);
  syncTopNav();
  if (typeof saveTabCur === 'function') saveTabCur();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
}
// ---- 共用黑膠封面主色氛圍光（純記憶體快取，練唱頁與聽歌模式同步連動 --vinyl-rgb）----
var vinylRgbCache = new Map();
var vinylRgbVid = '';
function applyVinylRgb(rgb){
  document.documentElement.style.setProperty('--vinyl-rgb', rgb || '108,140,255');
}
function syncVinylAmbient(vid){
  if (!vinylRgbCache) vinylRgbCache = new Map();
  const v = String(vid || '').trim();
  if (!v){ vinylRgbVid = ''; applyVinylRgb('108,140,255'); return; }
  if (v === vinylRgbVid) return;
  vinylRgbVid = v;
  const hit = vinylRgbCache.get(v);
  if (hit){ applyVinylRgb(hit); return; }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = 16; c.height = 16;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;
      let bestR = 108, bestG = 140, bestB = 255, sumR = 0, sumG = 0, sumB = 0, wSum = 0;
      for (let i = 0; i < data.length; i += 4){
        const r = data[i], g = data[i+1], b = data[i+2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), lum = (mx + mn) / 2;
        if (lum < 28 || lum > 230) continue;
        const sat = mx ? (mx - mn) / mx : 0;
        const w = 0.25 + sat * sat * 2.4;
        sumR += r * w; sumG += g * w; sumB += b * w; wSum += w;
      }
      if (wSum > 0.5){
        bestR = sumR / wSum; bestG = sumG / wSum; bestB = sumB / wSum;
        // 保持深夜黑膠溫潤質感：把過暗提亮、過白壓柔
        const avg = (bestR + bestG + bestB) / 3;
        const target = Math.max(105, Math.min(172, avg));
        const scale = avg > 1 ? (target / avg) : 1;
        bestR = Math.round(Math.min(235, Math.max(48, bestR * scale)));
        bestG = Math.round(Math.min(235, Math.max(48, bestG * scale)));
        bestB = Math.round(Math.min(235, Math.max(48, bestB * scale)));
      }
      const rgb = bestR + ',' + bestG + ',' + bestB;
      if (vinylRgbCache.size > 120) vinylRgbCache.clear();
      vinylRgbCache.set(v, rgb);
      if (vinylRgbVid === v) applyVinylRgb(rgb);
    } catch(e){
      if (vinylRgbVid === v) applyVinylRgb('108,140,255');
    }
  };
  img.onerror = () => { if (vinylRgbVid === v) applyVinylRgb('108,140,255'); };
  img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(v) + '/mqdefault.jpg';
}
function drillLineFromListen(k){
  if (k < 0 || !ktv.lines || k >= ktv.lines.length) return;
  ktv.lyLoop = { set: new Set([k]), locked: false, lastJump: 0, segIdx: 0 };
  if (isListenActive()){
    ui.listenMainTab = 'sing';
    setListenTab('sing');
    if (typeof setLyLoopLocked === 'function') setLyLoopLocked(true);
    else jumpTo(k, true);
    toast('已鎖定第 ' + (k + 1) + ' 句單句循環練唱', 2000, 'now');
    return;
  }
  if (typeof setListenMode === 'function') setListenMode(false);
  if (typeof setLyLoopLocked === 'function') setLyLoopLocked(true);
  else jumpTo(k, true);
  toast('已鎖定第 ' + (k + 1) + ' 句單句循環練唱', 2000, 'now');
}
// 手機一行工具列放不下四個字：「選句循環」被切成「選…」（12-18 驗收2）→ 手機寫「選句」，tooltip 還是完整說明
function singLoopIdleLabel(){ return (window.matchMedia && window.matchMedia('(max-width:700px)').matches) ? '選句' : '選句循環'; }
function ensureSingLoopBtn(){
  let btn = $('lmSingLoopBtn');
  if (btn) return btn;
  const bar = $('lmSingRecBar');
  if (!bar) return null;
  btn = document.createElement('button');
  btn.id = 'lmSingLoopBtn';
  btn.type = 'button';
  btn.hidden = true;
  btn.textContent = singLoopIdleLabel();
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-expanded', 'false');
  btn.title = '原地展開選取多句歌詞重複練習';
  btn.addEventListener('click', e => {
    if (e && e.target && e.target.closest && e.target.closest('.lmSingLoopX')){
      e.stopPropagation();
      if (typeof setLyLoopLocked === 'function') setLyLoopLocked(false);
      if (typeof toast === 'function') toast('已停止多句循環', 1500, 'now');
      return;
    }
    setSingLoopPopOpen(!ui.lmSingLoopOpen);
  });
  const drill = $('lmSingDrillBtn');
  if (drill && drill.parentElement === bar){
    drill.insertAdjacentElement('afterend', btn);
  } else {
    const rev = $('lmSingReviewBtn');
    if (rev && rev.parentElement === bar) bar.insertBefore(btn, rev);
    else bar.appendChild(btn);
  }
  return btn;
}
function ensureSingLoopPop(){
  let pop = $('lmSingLoopPop');
  const panel = $('lmSingPanel');
  if (!panel) return null;
  if (!pop){
    pop = document.createElement('div');
    pop.id = 'lmSingLoopPop';
    pop.className = 'lmSingLoopPop';
    pop.hidden = true;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '選句重複練');
    const sheet = document.createElement('div');
    sheet.className = 'lmSingLoopSheet';
    const head = document.createElement('div');
    head.className = 'lmSingLoopHead';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'lmSingLoopTitleWrap';
    const title = document.createElement('span');
    title.className = 'lmSingLoopTitle';
    title.textContent = '點選或拖曳想重複練的句子';
    const count = document.createElement('span');
    count.className = 'lmSingLoopCount';
    count.textContent = '已選 0 句';
    titleWrap.append(title, count);
    const acts = document.createElement('div');
    acts.className = 'lmSingLoopActs';
    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'lmSingLoopLockBtn';
    lockBtn.textContent = '固定重複';
    lockBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (typeof lyLoopState !== 'function' || typeof setLyLoopLocked !== 'function') return;
      const lp = lyLoopState();
      const cnt = lp.set.size;
      if (!cnt){
        if (typeof toast === 'function') toast('請先點選或拖曳想重複練的句子', 1800, 'now');
        return;
      }
      if (!lp.locked){
        setLyLoopLocked(true);
        setSingLoopPopOpen(false);
        if (typeof toast === 'function') toast('已固定循環重複 ' + cnt + ' 句', 1800, 'now');
      } else {
        setLyLoopLocked(false);
        if (typeof toast === 'function') toast('已停止多句循環', 1500, 'now');
      }
    });
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'lmSingLoopClearBtn';
    clearBtn.textContent = '清除';
    clearBtn.title = '清除所有已選句子';
    clearBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (typeof clearLyLoop === 'function') clearLyLoop();
      else syncListenLyLoopUI();
    });
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lmSingLoopCloseBtn';
    closeBtn.textContent = '✕';
    closeBtn.title = '關閉選句面板（Esc）';
    closeBtn.setAttribute('aria-label', '關閉選句面板');
    closeBtn.addEventListener('click', e => {
      e.stopPropagation();
      setSingLoopPopOpen(false);
    });
    acts.append(lockBtn, clearBtn, closeBtn);
    head.append(titleWrap, acts);
    const list = document.createElement('div');
    list.className = 'lmSingLoopList';
    sheet.append(head, list);
    pop.appendChild(sheet);
    pop.addEventListener('click', e => {
      if (e.target === pop) setSingLoopPopOpen(false);
    });
  }
  if (pop.parentElement !== panel){
    panel.appendChild(pop);
  }
  return pop;
}
function renderSingLoopPopList(force){
  const pop = ensureSingLoopPop();
  if (!pop) return;
  const list = pop.querySelector('.lmSingLoopList');
  if (!list) return;
  const L = ktv.lines || [];
  const rmOn = typeof romajiActive === 'function' && romajiActive();
  const rmSub = typeof romajiIsSubMode === 'function' && romajiIsSubMode();
  const rmMain = rmOn && !rmSub;
  const rmSig = rmOn ? (romajiEffMode() + ':' + (romajiSt.lines ? romajiSt.lines.length : 0)) : '0';
  const sig = [ktv.videoId || '', L.length, rmSig, L[0] || '', L[L.length - 1] || ''].join('|');
  if (!force && list.dataset.sig === sig) return;
  list.dataset.sig = sig;
  list.textContent = '';
  if (!L.length){
    list.appendChild(el('div', 'lmSingLoopEmpty', '這首歌目前沒有歌詞可選取'));
    return;
  }
  const frag = document.createDocumentFragment();
  L.forEach((txt, k) => {
    const row = document.createElement('div');
    row.className = 'lmSingLoopRow';
    row.dataset.k = String(k);
    row.setAttribute('role', 'checkbox');
    row.setAttribute('aria-checked', 'false');
    const num = document.createElement('span');
    num.className = 'lmSingLoopNum';
    num.textContent = String(k + 1);
    const chk = document.createElement('span');
    chk.className = 'lmSingLoopChk';
    chk.setAttribute('aria-hidden', 'true');
    chk.innerHTML = '<svg class="ico" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-6.5"/></svg>';
    const txtWrap = document.createElement('span');
    txtWrap.className = 'lmSingLoopTxtWrap';
    const mainTxt = document.createElement('span');
    mainTxt.className = 'lmSingLoopTxt';
    mainTxt.textContent = rmMain ? romajiLineText(k) : txt;
    txtWrap.appendChild(mainTxt);
    if (rmOn && romajiLineText(k) && romajiLineText(k) !== txt){
      const subTxt = document.createElement('span');
      subTxt.className = 'lmSingLoopSub';
      subTxt.textContent = rmSub ? romajiLineText(k) : txt;
      txtWrap.appendChild(subTxt);
    }
    row.append(num, chk, txtWrap);
    let _ptrHandled = false;
    const startDragPick = e => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      _ptrHandled = true;
      if (typeof lyLoopState === 'function' && typeof setLyLoopLine === 'function'){
        const lp = lyLoopState();
        const val = !lp.set.has(k);
        if (typeof lyPickDrag !== 'undefined'){
          lyPickDrag.active = true; lyPickDrag.val = val; lyPickDrag.lastK = k;
        }
        setLyLoopLine(k, val);
      }
    };
    chk.addEventListener('pointerdown', e => { e.stopPropagation(); startDragPick(e); });
    row.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') startDragPick(e);
    });
    row.addEventListener('click', e => {
      e.stopPropagation();
      if (_ptrHandled){ _ptrHandled = false; return; }
      if (typeof lyLoopState === 'function' && typeof setLyLoopLine === 'function'){
        const lp = lyLoopState();
        setLyLoopLine(k, !lp.set.has(k));
      }
    });
    frag.appendChild(row);
  });
  list.appendChild(frag);
}
function syncSingLoopPopCur(scrollToCur){
  const pop = $('lmSingLoopPop');
  if (!pop || pop.hidden) return;
  const list = pop.querySelector('.lmSingLoopList');
  if (!list) return;
  const rows = list.children;
  if (!rows.length) return;
  const cur = ktv.i >= 0 ? ktv.i : 0;
  const lyFullNow = typeof lyFull === 'function' && lyFull();   // 歌詞時間不準：不標「現在這句」、不捲過去
  for (let k = 0; k < rows.length; k++){
    if (rows[k].classList) rows[k].classList.toggle('cur', !lyFullNow && k === cur);
  }
  if (scrollToCur && rows[cur] && !lyFullNow){
    const target = rows[cur];
    const top = Math.max(0, target.offsetTop - list.clientHeight * 0.36);
    try { list.scrollTo({ top, behavior: 'auto' }); } catch(e){ list.scrollTop = top; }
  }
}
function setSingLoopPopOpen(on){
  const hasLines = !!(ktv.lines && ktv.lines.length);
  const want = !!(on && hasLines && ui.listenSingTab && isListenActive());
  ui.lmSingLoopOpen = want;
  const pop = want ? ensureSingLoopPop() : $('lmSingLoopPop');
  if (pop){
    if (want) renderSingLoopPopList(false);
    pop.hidden = !want;
  }
  syncSingLoopPopUI();
  syncSingLoopBtnUI();
  if (want){
    requestAnimationFrame(() => syncSingLoopPopCur(true));
  }
}
function syncSingLoopPopUI(){
  const pop = $('lmSingLoopPop');
  const hasLines = !!(ktv.lines && ktv.lines.length);
  if (!hasLines && ui.lmSingLoopOpen) ui.lmSingLoopOpen = false;
  if (!pop) return;
  const open = !!(ui.lmSingLoopOpen && hasLines && ui.listenSingTab && isListenActive());
  pop.hidden = !open;
  if (!open) return;
  renderSingLoopPopList(false);
  const lp = (typeof lyLoopState === 'function') ? lyLoopState() : { set: new Set(), locked: false };
  const cnt = lp.set.size;
  const has = cnt > 0;
  const segs = has && typeof lyLoopSegments === 'function' ? lyLoopSegments() : [];
  const countEl = pop.querySelector('.lmSingLoopCount');
  const lockBtn = pop.querySelector('.lmSingLoopLockBtn');
  const clearBtn = pop.querySelector('.lmSingLoopClearBtn');
  const list = pop.querySelector('.lmSingLoopList');
  if (countEl){
    countEl.classList.toggle('on', has);
    if (!has){
      countEl.textContent = '已選 0 句';
    } else if (lp.locked){
      countEl.textContent = '重複中 · ' + cnt + ' 句' + (segs.length > 1 ? (' · ' + segs.length + ' 段') : '');
    } else if (segs.length === 1){
      const s = segs[0];
      countEl.textContent = '已選 ' + cnt + ' 句（第 ' + (s.a + 1) + (cnt > 1 ? '–' + (s.b + 1) : '') + ' 句）';
    } else {
      countEl.textContent = '已選 ' + cnt + ' 句（' + segs.length + ' 段）';
    }
  }
  if (lockBtn){
    lockBtn.disabled = !has;
    lockBtn.classList.toggle('on', !!(has && lp.locked));
    lockBtn.setAttribute('aria-pressed', (has && lp.locked) ? 'true' : 'false');
    lockBtn.textContent = (has && lp.locked) ? '停止重複' : '固定重複';
    lockBtn.title = (has && lp.locked) ? '停止多句循環（保留已選句子）' : '固定循環播放所選句子並回到練唱畫布';
  }
  if (clearBtn){
    clearBtn.disabled = !has;
  }
  if (list){
    const cur = ktv.i >= 0 ? ktv.i : 0;
    const rows = list.children;
    for (let k = 0; k < rows.length; k++){
      const r = rows[k];
      if (!r || !r.classList) continue;
      const inLoop = has && lp.set.has(k);
      r.classList.toggle('sel', inLoop);
      r.classList.toggle('locked', inLoop && !!lp.locked);
      r.classList.toggle('cur', k === cur);
      r.setAttribute('aria-checked', inLoop ? 'true' : 'false');
    }
  }
}
function syncSingLoopBtnUI(){
  const btn = ensureSingLoopBtn();
  if (!btn) return;
  const lp = (typeof lyLoopState === 'function') ? lyLoopState() : { set: new Set(), locked: false };
  const hasLines = !!(ktv.lines && ktv.lines.length);
  const cnt = lp.set.size;
  const has = cnt > 0;
  const recNow = !!(ktv.rec || ui.state === 'singing');
  btn.hidden = !(hasLines && (!recNow || (has && lp.locked)));
  btn.classList.toggle('open', !!ui.lmSingLoopOpen);
  btn.setAttribute('aria-expanded', ui.lmSingLoopOpen ? 'true' : 'false');
  if (has && lp.locked){
    btn.innerHTML = '<span>循環 ' + cnt + ' 句</span><span class="lmSingLoopX" role="button" title="一鍵停止多句循環" aria-label="停止多句循環">✕</span>';
    btn.classList.add('on');
    btn.classList.remove('ready');
    btn.setAttribute('aria-pressed', 'true');
    btn.title = '點擊展開調整循環句子，或點右側 ✕ 停止循環';
  } else if (has){
    btn.textContent = '已選 ' + cnt + ' 句';
    btn.classList.remove('on');
    btn.classList.add('ready');
    btn.setAttribute('aria-pressed', 'false');
    btn.title = '展開選句面板，調整或開始循環這 ' + cnt + ' 句';
  } else {
    btn.textContent = singLoopIdleLabel();
    btn.classList.remove('on', 'ready');
    btn.setAttribute('aria-pressed', 'false');
    btn.title = '原地展開選取多句歌詞重複練習';
  }
}
function syncListenLyLoopUI(){
  syncSingLoopBtnUI();
  syncSingLoopPopUI();
}
function renderListenLyrics(){
  const box = $('listenLyrics'); if (!box) return;
  box.textContent = '';
  box.dataset.vid = String(ktv.videoId || '');
  lmWordSpans = [];
  lmLineRows = [];
  lmCurIdx = -1;
  const L = ktv.lines || [];
  if (!L.length){
    box.appendChild(el('div', 'lm-empty', !ktv.song ? '尚未選擇歌曲' : lyLoadingNow() ? '歌詞載入中…' : '這首歌目前沒有同步歌詞，請盡情享受音樂'));
    syncListenLyLoopUI();
    return;
  }
  const rmOn = typeof romajiActive === 'function' && romajiActive();
  const rmSub = typeof romajiIsSubMode === 'function' && romajiIsSubMode();
  const rmMain = rmOn && !rmSub;
  // 歌詞時間不準：最上面一行提示＋「全部歌詞／跟唱」（sticky），全部歌詞模式整首純文字、不拆字掃色
  const lyFullNow = typeof lyFull === 'function' && lyFull();
  box.classList.toggle('lmFull', lyFullNow);
  if (typeof makeLyFullBar === 'function'){ box.appendChild(makeLyFullBar('lmFullBar')); if (typeof renderLyFullBars === 'function') renderLyFullBars(); }
  L.forEach((txt, k) => {
    const row = document.createElement('div');
    row.className = 'lm-line';
    row.dataset.idx = String(k);
    const lineT0 = (ktv.times && ktv.times[k] != null) ? (ktv.times[k] + ktv.offset) : 0;
    if (lyFullNow){
      row.appendChild(document.createTextNode(rmMain ? romajiLineText(k) : txt));
      lmWordSpans[k] = null;
    } else if (ktv.words && ktv.words[k] && ktv.words[k].length){
      const spans = ktv.words[k].map((w, wi) => {
        const sp = document.createElement('span');
        sp.className = 'w';
        sp.textContent = rmMain ? romajiWordText(k, wi, w[2], true) : w[2];
        sp.dataset.wt = String((w[0] + ktv.offset).toFixed(2));
        row.appendChild(sp);
        return sp;
      });
      lmWordSpans[k] = spans;
    } else if (ktv.times && ktv.times[k] != null && !ktv.solo){
      // 沒逐字時間：整句包成一個 .w，由 lyWordFrac 整句從句首到句尾線性掃色
      const sp = document.createElement('span');
      sp.className = 'w';
      sp.textContent = rmMain ? romajiLineText(k) : txt;
      row.appendChild(sp);
      lmWordSpans[k] = [sp];
    } else {
      row.appendChild(document.createTextNode(rmMain ? romajiLineText(k) : txt));
      lmWordSpans[k] = null;
    }
    if (rmOn && romajiLineText(k) && romajiLineText(k) !== txt){
      row.appendChild(el('div', 'lm-orig-sub', rmSub ? romajiLineText(k) : txt));
    }
    const drillBtn = document.createElement('button');
    drillBtn.type = 'button';
    drillBtn.className = 'lm-drill-btn';
    drillBtn.textContent = '練這句';
    drillBtn.title = '切回練唱並鎖定這一句單句循環';
    drillBtn.addEventListener('click', e => { e.stopPropagation(); drillLineFromListen(k); });
    row.appendChild(drillBtn);
    row.addEventListener('click', ev => {
      lmScrollHold = performance.now() + 2200;
      const wSp = ev && ev.target && ev.target.closest ? ev.target.closest('.w[data-wt]') : null;
      const wt = wSp ? Number(wSp.dataset.wt) : NaN;
      if (isFinite(wt) && (wt - lineT0) > 1.8 && typeof seekPlay === 'function'){
        seekPlay(Math.max(0, wt - 1.8), true);
        syncListenLyricsCur(false);
        return;
      }
      jumpTo(k, true);
      syncListenLyricsCur(false);
    });
    lmLineRows[k] = row;
    box.appendChild(row);
  });
  syncListenLyricsCur(true);
  if (ui.lmSingLoopOpen) renderSingLoopPopList(true);
  syncListenLyLoopUI();
}
// ---- 日文／台語羅馬拼音主位逐字 KTV 模式（純記憶體即時轉換，不寫硬碟）----
var romajiSt = {
  mode: 'off',       // 使用者手動偏好：'off' | 'ja' | 'nan'
  autoNan: false,    // 偵測到台語歌時自動啟用台語拼音（切回國語歌自動恢復，不污染偏好）
  autoNanMutedSig: '', // 若使用者在本首台語歌手動切關，記住本首 sig 不再重複自動打開
  cache: new Map(),  // key: mode + ':' + sig -> { lines: string[], words: string[][] }
  lines: [],
  words: [],
  seq: 0,
};
_onReady(() => {
  const savedRm = sget('sing-romaji-mode', 'off');
  if (savedRm === 'ja' || savedRm === 'ja_hira' || savedRm === 'ja_hira_sub' || savedRm === 'nan' || savedRm === 'off') romajiSt.mode = savedRm;
  else romajiSt.mode = 'off';
  updRomajiBtns();
  if ((ktv.lines || []).length && romajiEffMode() !== 'off') ensureRomajiLoaded();
});
function romajiHasKana(){
  return Array.isArray(ktv.lines) && ktv.lines.some(s => /[\u3040-\u309f\u30a0-\u30ff]/.test(String(s || '')));
}
const _NAN_CHAR_RE = /[欲佇毋予阮恁遐佗咧啥攏袂嘛擱媠攑睏閣咁]/g;
const _NAN_WORD_RE = /(?:咱的|咱來|毋免|毋通|毋願|毋知|毋甘|毋敢|啥物|啥人|啥款|拍拚|袂曉|袂當|袂記|袂赴|講袂|看袂|想袂|攏總|攏是|攏無|佇這|佇遮|佇遐|遮爾|按怎|這馬|頭前|後擺|歸工|歸暝)/g;
function romajiLooksNan(){
  if (!Array.isArray(ktv.lines) || !ktv.lines.length || romajiHasKana()) return false;
  let hits = 0;
  for (const raw of ktv.lines){
    const s = String(raw || '');
    const m1 = s.match(_NAN_CHAR_RE);
    if (m1) hits += m1.length;
    const m2 = s.match(_NAN_WORD_RE);
    if (m2) hits += m2.length * 2;
    if (hits >= 3) return true;
  }
  return false;
}
function romajiEffMode(){
  if (romajiSt.mode === 'nan') return romajiHasKana() ? 'off' : 'nan';
  if (romajiSt.mode === 'ja' || romajiSt.mode === 'ja_hira' || romajiSt.mode === 'ja_hira_sub') return romajiHasKana() ? romajiSt.mode : (romajiSt.autoNan ? 'nan' : 'off');
  return romajiSt.autoNan ? 'nan' : 'off';
}
function romajiIsSubMode(){
  return romajiEffMode() === 'ja_hira_sub';
}
function romajiActive(){
  const eff = romajiEffMode();
  if (eff === 'off' || !romajiSt.lines.length) return false;
  return true;
}
function romajiLineText(k){
  const rm = (romajiSt.lines && romajiSt.lines[k]) ? String(romajiSt.lines[k]).trim() : '';
  return rm || (ktv.lines && ktv.lines[k] ? String(ktv.lines[k]) : '');
}
function romajiWordText(k, wi, fallback, withSpace){
  const lw = romajiSt.words && romajiSt.words[k];
  const hasMapped = Array.isArray(lw) && wi < lw.length && lw.some(x => x && String(x).trim());
  const txt = hasMapped ? String(lw[wi] || '').trim() : String(fallback || '').trim();
  if (!txt) return '';
  if (!withSpace) return txt;
  return /[A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF]$/.test(txt) ? (txt + ' ') : txt;
}
function romajiSig(){
  const L = ktv.lines || [];
  const hasW = !!(ktv.words && ktv.words.length);
  return String(ktv.videoId || '') + '|' + L.length + '|' + (hasW ? 'W' : 'L') + '|' + (L[0] || '').slice(0, 12) + '|' + (L[L.length - 1] || '').slice(0, 12);
}
function updRomajiBtns(){
  const eff = romajiEffMode();
  const isJaMode = romajiSt.mode === 'ja' || romajiSt.mode === 'ja_hira' || romajiSt.mode === 'ja_hira_sub';
  const pausedForZh = isJaMode && (ktv.lines || []).length > 0 && !romajiHasKana() && eff === 'off';
  const pausedForJa = romajiSt.mode === 'nan' && (ktv.lines || []).length > 0 && romajiHasKana();
  const showMode = eff !== 'off' ? eff : romajiSt.mode;
  // 新手 12-04：「拼音」被誤會成 Do Re Mi 切換 → 寫清楚是日文／台語拼音；中文歌沒開時練唱頁頂列那顆不顯示（左欄那顆保留，想手動開台語拼音還找得到）
  const lbl = showMode === 'ja' ? '日文拼音：開'
    : (showMode === 'ja_hira' ? '假名大＋日文小'
    : (showMode === 'ja_hira_sub' ? '日文大＋假名小'
    : (showMode === 'nan' ? '台語拼音：開' : '日文拼音：關')));
  const shortLbl = showMode === 'ja' ? '日文拼音：開'
    : (showMode === 'ja_hira' ? '假名大字'
    : (showMode === 'ja_hira_sub' ? '日文大＋小假名'
    : (showMode === 'nan' ? '台語拼音：開' : '日文拼音：關')));
  const on = eff !== 'off';
  const hideLane = !on && !romajiSt.autoNan && romajiSt.mode !== 'nan' && !romajiHasKana();
  const hasLyrics = !!((ktv.lines || []).length);
  for (const id of ['romajiBtn', 'lmRomajiBtn', 'railRomajiBtn']){
    const b = $(id); if (!b) continue;
    const isLm = id === 'lmRomajiBtn';
    b.textContent = (id === 'railRomajiBtn') ? shortLbl : (isLm && hideLane ? '拼音' : lbl);
    b.hidden = isLm ? !hasLyrics : hideLane;
    if (id === 'railRomajiBtn' && b.previousElementSibling && b.previousElementSibling.classList.contains('rkSep')){
      b.previousElementSibling.hidden = hideLane;
    }
    b.classList.toggle('on', on);
    b.title = pausedForZh ? '已開啟日文輔助（目前是中文歌故暫不套用，切回日文歌自動顯示）'
      : (pausedForJa ? '已開啟台語拼音（目前是日文歌故暫不套用）'
      : (romajiSt.autoNan && romajiSt.mode !== 'nan' ? '偵測到台語歌，已自動開啟台語拼音與原字對照（點此可切換或關閉）' : '切換日文羅馬拼音／平假名／台語拼音主位顯示'));
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}
function syncCurRomaji(idx){
  // 舊版孤單底部淡藍字已全面退役，改由音階表、左欄與聽歌模式直接主位逐字呈現
  const elR = $('kCurRomaji');
  if (elR){ elR.textContent = ''; elR.hidden = true; }
}
function applyRomajiToDOM(){
  updRomajiBtns();
  const on = romajiActive();
  const appEl = $('app');
  if (appEl) appEl.classList.toggle('romajiOn', on);
  // 1) 左欄全部歌詞：開拼音時主位 .lyTxt 顯示羅馬拼音，原日文／台語歌詞退居下方極淡小副標 .lyOrigSub
  const lv = $('lyView');
  const rmSub = romajiIsSubMode();
  if (lv){
    [...lv.children].forEach((row, k) => {
      const txtEl = row.children[1];
      const orig = (ktv.lines && ktv.lines[k]) ? String(ktv.lines[k]) : '';
      const rm = on ? romajiLineText(k) : '';
      const swap = !!(on && rm && rm !== orig);
      row.classList.toggle('hasRomaji', swap);
      if (txtEl && k !== ktv.i){
        txtEl.textContent = (swap && !rmSub) ? rm : orig;
      }
      let sub = row.querySelector('.lyOrigSub');
      if (swap){
        if (!sub){ sub = el('div', 'lyOrigSub', ''); row.appendChild(sub); }
        sub.textContent = rmSub ? rm : orig;
      } else if (sub){
        sub.remove();
      }
    });
  }
  // 2) 重建當前句左欄逐字 KTV span + 上下句 + 清唱大字
  if (typeof renderKtv === 'function' && (ktv.lines || []).length){
    renderKtv();
    if (typeof markList === 'function') markList(true);
  }
  // 2b) 練唱時音高條下的整首歌詞大框（歌詞時間不可信的歌才有）
  if (typeof buildBigList === 'function') buildBigList();
  // 3) 聽歌模式大歌詞同步重建（主位逐字 KTV 羅馬拼音 + 下方淡灰原歌詞）
  if (typeof renderListenLyrics === 'function' && (ktv.lines || []).length){
    renderListenLyrics();
  }
  // 4) 吉他和弦譜同步重建（即時反映日文拼音／平假名／台語拼音切換，不需等下一秒）
  if (window.__singChords && typeof window.__singChords.refresh === 'function'){
    window.__singChords.refresh();
  }
}
async function ensureRomajiLoaded(){
  updRomajiBtns();
  const eff = romajiEffMode();
  if (eff === 'off'){
    romajiSt.lines = [];
    romajiSt.words = [];
    applyRomajiToDOM();
    return;
  }
  const L = ktv.lines || [];
  if (!L.length || !ktv.server){
    romajiSt.lines = [];
    romajiSt.words = [];
    applyRomajiToDOM();
    return;
  }
  const apiMode = eff === 'ja_hira_sub' ? 'ja_hira' : eff;
  const key = apiMode + ':' + romajiSig();
  const hit = romajiSt.cache.get(key);
  if (hit){
    romajiSt.lines = hit.lines || [];
    romajiSt.words = hit.words || [];
    applyRomajiToDOM();
    return;
  }
  const my = ++romajiSt.seq;
  const wordTexts = (ktv.words && ktv.words.length === L.length)
    ? ktv.words.map(ws => Array.isArray(ws) ? ws.map(w => String((w && w[2]) || '')) : [])
    : null;
  try {
    const payload = { lines: L, mode: apiMode };
    if (wordTexts) payload.words = wordTexts;
    const r = await plPost('/api/romanize', payload);
    if (my !== romajiSt.seq) return;
    if (r && r.ok && r.j && Array.isArray(r.j.lines)){
      if (romajiSt.cache.size > 20) romajiSt.cache.clear();
      const entry = { lines: r.j.lines, words: Array.isArray(r.j.word_romaji) ? r.j.word_romaji : [] };
      romajiSt.cache.set(key, entry);
      romajiSt.lines = entry.lines;
      romajiSt.words = entry.words;
      applyRomajiToDOM();
    } else {
      toast((r && r.j && r.j.error) || '羅馬拼音轉換失敗', 2400, 'now');
    }
  } catch(e){}
}
function onLyricsLoadedRomaji(){
  romajiSt.lines = [];
  romajiSt.words = [];
  const sig = romajiSig();
  romajiSt.autoNan = romajiLooksNan() && romajiSt.autoNanMutedSig !== sig;
  if (romajiEffMode() !== 'off') ensureRomajiLoaded();
  else applyRomajiToDOM();
}
function cycleRomajiMode(){
  const isJa = romajiHasKana();
  const curEff = romajiEffMode();
  // 若目前是因偵測台語歌自動開啟台語拼音，點一下直接關閉本首（不強迫再按兩次）
  if (romajiSt.autoNan && romajiSt.mode !== 'nan' && curEff === 'nan'){
    romajiSt.autoNan = false;
    romajiSt.autoNanMutedSig = romajiSig();
    toast('本首已暫時關閉台語拼音', 1600, 'now');
    ensureRomajiLoaded();
    return;
  }
  const order = isJa ? ['off', 'ja', 'ja_hira', 'ja_hira_sub', 'nan'] : ['off', 'nan', 'ja', 'ja_hira', 'ja_hira_sub'];
  const idx = order.indexOf(romajiSt.mode);
  romajiSt.mode = order[(idx + 1) % order.length];
  if (romajiSt.mode === 'off' && romajiLooksNan()) romajiSt.autoNanMutedSig = romajiSig();
  else if (romajiSt.mode === 'nan') romajiSt.autoNanMutedSig = '';
  romajiSt.autoNan = romajiLooksNan() && romajiSt.autoNanMutedSig !== romajiSig();
  sset('sing-romaji-mode', romajiSt.mode);
  const msg = romajiSt.mode === 'ja'
    ? (isJa ? '已開啟日文羅馬拼音（主位逐字 KTV）' : '已開啟日文拼音（切到日文歌會自動啟用）')
    : (romajiSt.mode === 'ja_hira'
      ? (isJa ? '已開啟「假名大字＋日文小字」（新手好讀）' : '已開啟假名大字模式（切到日文歌自動啟用）')
      : (romajiSt.mode === 'ja_hira_sub'
        ? (isJa ? '已開啟「日文大字＋假名小字」（老手漢字主位）' : '已開啟日文大＋假名小（切到日文歌自動啟用）')
        : (romajiSt.mode === 'nan' ? '已開啟台語羅馬拼音（主位逐字＋原字對照）' : '已關閉拼音顯示')));
  toast(msg, 1800, 'now');
  ensureRomajiLoaded();
}
if ($('romajiBtn')) $('romajiBtn').onclick = () => cycleRomajiMode();
if ($('lmRomajiBtn')) $('lmRomajiBtn').onclick = () => cycleRomajiMode();
if ($('railRomajiBtn')) $('railRomajiBtn').onclick = () => cycleRomajiMode();
updRomajiBtns();
function syncListenLyricsCur(forceScroll){
  if (typeof syncSingLoopPopCur === 'function') syncSingLoopPopCur(false);
  const box = $('listenLyrics'); if (!box || box.hidden) return;
  const rows = lmLineRows.length ? lmLineRows : [...box.querySelectorAll('.lm-line')];
  if (!rows.length) return;
  const cur = ktv.i >= 0 ? ktv.i : 0;
  const lyFullNow = typeof lyFull === 'function' && lyFull();   // 全部歌詞模式：不亮目前這句、不自動捲
  if (cur !== lmCurIdx || forceScroll){
    lmCurIdx = cur;
    for (let k = 0; k < rows.length; k++){
      const elRow = rows[k];
      if (!elRow) continue;
      elRow.classList.toggle('cur', !lyFullNow && k === cur);
      elRow.classList.toggle('past', !lyFullNow && k < cur);
      if (k !== cur && lmWordSpans[k]){
        lmWordSpans[k].forEach(sp => {
          sp.className = k < cur ? 'w done' : 'w';
          sp.style.removeProperty('--p');
        });
      }
    }
    if (!lyFullNow && (forceScroll || performance.now() >= lmScrollHold)){
      const target = rows[cur];
      if (target){
        const top = target.offsetTop - box.clientHeight * 0.34;
        try { box.scrollTo({ top: Math.max(0, top), behavior: forceScroll ? 'auto' : 'smooth' }); } catch(e){ box.scrollTop = Math.max(0, top); }
      }
    }
    if (dlOpen) syncDesktopLyrics(false);
  }
}
let _lmCurTxt = '', _lmDurTxt = '';
function tickListenMode(t, lt){
  if (!isListenActive() || document.hidden) return;
  const now = performance.now();
  const sk = $('lmSeek');
  const durNow = ytDur();
  const smoothCur = (lt != null && isFinite(lt)) ? Math.max(0, lt + (ktv.offset || 0)) : ((t != null && isFinite(t)) ? t : 0);
  if (typeof updateMiniDockSeek === 'function') updateMiniDockSeek(smoothCur, durNow);
  if (sk && !lmSeeking && now - lmLastSeekMs >= 240){
    lmLastSeekMs = now;
    const dur = durNow;
    const max = dur > 0 ? dur : Math.max(100, Number(sk.max) || 100);
    if (Math.abs(Number(sk.max) - max) > 0.5) sk.max = String(Math.round(max * 2) / 2);
    const cur = (t != null && isFinite(t) && t >= 0) ? Math.min(t, max) : 0;
    const valStr = String(Math.round(cur * 2) / 2);
    if (sk.value !== valStr){ sk.value = valStr; paintRange(sk); }
    const ct = mmss(cur) || '0:00';
    if (ct !== _lmCurTxt && $('lmCurTxt')){ _lmCurTxt = ct; $('lmCurTxt').textContent = ct; }
    const dt = dur > 0 ? mmss(dur) : '--:--';
    if (dt !== _lmDurTxt && $('lmDurTxt')){ _lmDurTxt = dt; $('lmDurTxt').textContent = dt; }
  }
  // 只要 #listenLyrics 正在畫面上可見（含桌機左右雙欄同時看歌詞與右側歌單），就必須持續更新換句與逐字進度！
  const lmLyBox = $('listenLyrics');
  if (!lmLyBox || lmLyBox.hidden) return;
  const ltLy = (typeof ltNow === 'function' ? ltNow({ micLag: false, visualLead: false }) : null) ?? lt;
  if (ktv.times && ltLy != null){
    const ns = lyShowAt(ltLy, now);
    if (ns !== ktv.i || ns !== lmCurIdx){ ktv.i = ns; syncListenLyricsCur(); }
  }
  const show = ktv.i;
  if (show >= 0 && lmWordSpans[show] && ltLy != null){
    const spans = lmWordSpans[show];
    for (let i = 0; i < spans.length; i++){
      const sp = spans[i]; if (!sp) continue;
      const f = lyWordFrac(show, i, ltLy);
      if (f >= 1){
        if (sp.className !== 'w done') sp.className = 'w done';
        sp.style.removeProperty('--p');
      } else if (f > 0){
        if (sp.className !== 'w now') sp.className = 'w now';
        sp.style.setProperty('--p', lyPctStr(f));
      } else {
        if (sp.className !== 'w') sp.className = 'w';
        sp.style.removeProperty('--p');
      }
    }
  }
}
window.addEventListener('sing:lyrics-rebuilt', ev => {
  const detVid = (ev && ev.detail && ev.detail.videoId != null) ? String(ev.detail.videoId).trim() : '';
  const curVid = String(ktv.videoId || '').trim();
  if (detVid && detVid !== curVid) return;
  const box = $('listenLyrics');
  const boxVid = box ? String(box.dataset.vid || '').trim() : '';
  const hasRendered = !!(box && box.querySelector('.lm-line') && (!boxVid || !curVid || boxVid === curVid));
  const active = isListenActive();
  if (active || hasRendered){
    const curT = ktv.seeking ? ktv.seeking.target : ((typeof activePlayTime === 'function' ? activePlayTime() : ytTime()) || 0);
    const curLt = ktv.seeking
      ? (ktv.seeking.target - (ktv.offset || 0))
      : ((typeof ltNow === 'function' ? ltNow({ micLag: false, visualLead: true }) : null)
        ?? (ktv.lt != null ? ktv.lt : ((typeof curT === 'number' && isFinite(curT)) ? (curT - (ktv.offset || 0)) : null)));
    if (ktv.times && ktv.times.length && !ktv.solo && curLt != null){
      let ns = (typeof lyActiveLineAt === 'function') ? lyActiveLineAt(curLt) : -1;
      if (ktv.pin && ns < ktv.pin.k) ns = ktv.pin.k;
      ktv.i = ns;
    }
    renderListenLyrics();
    if (active) tickListenMode(curT, curLt);
  }
  if (pipWin && !pipWin.closed && pipMode === 'lyrics') syncPipLyrics();
  if (dlOpen) syncDesktopLyrics(true);
  if (typeof syncMiniDockLyric === 'function'){
    _miniLastLySig = '';
    syncMiniDockLyric();
  }
});
function listenStepSong(delta, autoPlay, opts){
  opts = opts || {};
  if (ktv.beginning) return false;
  if (ktv.rec && typeof saveTakeInBackgroundIfRec === 'function') saveTakeInBackgroundIfRec();
  // 優先消費使用者排入的「下一首插播」佇列
  if (delta > 0 && Array.isArray(playNextQueue) && playNextQueue.length){
    const nextUp = playNextQueue.shift();
    if (nextUp && nextUp.vid){
      ui.listenAutoPlay = !!autoPlay;
      switchToQuickItem(nextUp, {keepView: true, auto: !!opts.auto});
      if (typeof renderListenQueue === 'function') renderListenQueue();
      return true;
    }
  }
  const q = resolveListenQueue();
  const items = q.items || [];
  // 若歌單還沒載入（例如重整後直接按下一首）導致目前只有 0～1 首，立刻背景補載入歌單再自動切歌
  if (items.length < 2 && !opts._reloadedPl && ktv.server && typeof ensureFavLoaded === 'function' && (!pl.data || !Array.isArray(pl.data.items) || !pl.data.items.length)){
    ensureFavLoaded().then(() => { listenStepSong(delta, autoPlay, Object.assign({}, opts, {_reloadedPl: true})); }).catch(() => {});
    return true;
  }
  const curVid = String(ktv.videoId || '').trim();
  const curIdx = listenCurIdx(items);   // 跟待播畫面同一個找法（畫面寫的「接下來」＝真的下一首）
  // 按上一首：先沿著可視佇列（含已洗牌的「已播放」列）順暢往上走，絕不把上一首刪掉；已在第 0 首才退回跨頁歷史
  if (delta < 0){
    if (curIdx > 0){
      const prevRow = items[curIdx - 1];
      ui.listenAutoPlay = !!autoPlay;
      switchToQuickItem(prevRow, {keepView: true, fromBack: true});
      if (typeof renderListenQueue === 'function') renderListenQueue();
      return true;
    }
    if (Array.isArray(listenNavHistory) && listenNavHistory.length){
      const prev = listenNavHistory.pop();
      if (prev && prev.vid){
        ui.listenAutoPlay = !!autoPlay;
        switchToQuickItem(prev, {keepView: true, fromBack: true});
        if (typeof renderListenQueue === 'function') renderListenQueue();
        return true;
      }
    }
    if (!items.length){ toast('目前歌單裡沒有其他歌曲', 1800, 'now'); return false; }
    if (!opts.noWrap && items.length >= 2){
      ui.listenAutoPlay = !!autoPlay;
      switchToQuickItem(items[items.length - 1], {keepView: true, fromBack: true});
      if (typeof renderListenQueue === 'function') renderListenQueue();
      return true;
    }
    return false;
  }
  if (!items.length){ toast('目前歌單裡沒有其他歌曲', 1800, 'now'); return false; }
  let nx = null;
  if (items.length >= 2){
    if (curIdx >= 0 && curIdx + 1 < items.length){
      nx = items[curIdx + 1];
    } else if (curIdx === items.length - 1){
      if (opts.noWrap) return false;
      if (ui.listenShuffle){
        const base = resolveBaseListenQueue();
        const dedup = dedupQuickItems(base.items || []);
        const fresh = syncShuffleDeck(dedup, computeQueueSig(base), '', { forceReshuffle: true, forceFullCycle: true, avoidFirstVid: curVid });
        nx = fresh[0] || items[0];
      } else {
        nx = items[0];
      }
    } else {
      nx = items[listenNextStart(items, curIdx)];   // 臨時插播的歌播完：回到插歌前那首的下一首
    }
  } else {
    if (opts.noWrap) return false;
    nx = items[0];
  }
  if (!nx) return false;
  if (nx.vid === curVid){
    ui.listenAutoPlay = !!autoPlay;
    try { if (ktv.player && ktv.ready){ ktv.player.seekTo(0, true); if (autoPlay){ ktv.player.playVideo(); kickAutoPlay(curVid); } } } catch(e){}
    return true;
  }
  ui.listenAutoPlay = !!autoPlay;
  switchToQuickItem(nx, {keepView: true, auto: !!opts.auto});
  return true;
}
async function onListenEnded(){
  if (ktv.rec || ktv.quick || ktv.drill) return;
  clearTimeout(_endWatchT); _endWatchT = 0;
  const rep = LM_REPEAT_MODES.includes(ui.listenRepeat) ? ui.listenRepeat : 'all';
  if (rep === 'one'){
    ui.listenAutoPlay = true;
    try { if (ktv.player && ktv.ready){ ktv.player.seekTo(0, true); ktv.player.playVideo(); kickAutoPlay(ktv.videoId); } } catch(e){}
    return;
  }
  // 若使用者從首頁進歌還沒開過歌單，先補載入歌單確保有待播佇列可自動連播
  if ((!pl.data || !Array.isArray(pl.data.items) || !pl.data.items.length) && ktv.server && typeof ensureFavLoaded === 'function'){
    try { await ensureFavLoaded(); } catch(e){}
  }
  // 列表循環 (all) 播完接回第一首；順序不循環 (off) 仍自動播下一首，播到最後一首才停
  // auto：播完自動換歌（不是使用者按的）→ 使用者正在搜尋框打字時不要改寫、不要搶走游標
  const stepped = listenStepSong(1, true, rep === 'off' ? { noWrap: true, auto: true } : { auto: true });
  if (!stepped) syncListenPlayerUI();
}
function cycleListenRepeat(){
  const idx = LM_REPEAT_MODES.indexOf(ui.listenRepeat);
  ui.listenRepeat = LM_REPEAT_MODES[(idx + 1) % LM_REPEAT_MODES.length];
  sset('sing-listen-repeat', ui.listenRepeat);
  syncListenPlayerUI();
  if (typeof syncMiniDock === 'function') syncMiniDock();
  toast('循環模式：' + LM_REPEAT_LABEL[ui.listenRepeat], 1400, 'now');
  return ui.listenRepeat;
}
function toggleListenShuffle(){
  ui.listenShuffle = !ui.listenShuffle;
  sset('sing-listen-shuffle', ui.listenShuffle);
  if (ui.listenShuffle){
    const base = resolveBaseListenQueue();
    const dedup = dedupQuickItems(base.items || []);
    if (dedup.length >= 2){
      syncShuffleDeck(dedup, computeQueueSig(base), String(ktv.videoId || '').trim(), { forceReshuffle: true });
    }
  }
  syncListenPlayerUI();
  if (typeof renderListenQueue === 'function') renderListenQueue();
  if ($('miniQueuePop') && !$('miniQueuePop').hidden && typeof renderMiniQueuePop === 'function') renderMiniQueuePop(true);
  if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.syncQueue) DesktopMiniMod.syncQueue(true);
  if (typeof syncMiniDock === 'function') syncMiniDock();
  toast(ui.listenShuffle ? '已開啟隨機播放（已排好待播順序）' : '已關閉隨機播放（恢復原順序）', 1600, 'now');
  return ui.listenShuffle;
}
function syncListenStage(){
  const active = isListenActive();
  $('app').classList.toggle('listenMode', active);
  const stg = $('listenStage');
  if (stg) stg.hidden = !active;
  const mvBtn = $('lmMvBtn');
  if (mvBtn){
    mvBtn.classList.toggle('on', !!ui.lmShowVideo);
    mvBtn.setAttribute('aria-pressed', ui.lmShowVideo ? 'true' : 'false');
  }
  syncListenBtn();
  updatePipBtn();
  if (typeof updateDlBtn === 'function') updateDlBtn();
  if (active){
    syncListenPlayerUI();
    const lyBox = $('listenLyrics');
    if (lyBox && (ktv.lines || []).length){
      const curVid = String(ktv.videoId || '').trim();
      const boxVid = String(lyBox.dataset.vid || '').trim();
      if (!lyBox.querySelector('.lm-line') || (curVid && boxVid !== curVid)){
        renderListenLyrics();
      }
    }
    syncListenLyLoopUI();
    syncLmFocusUI();
    const gtrOn = !!($('app') && $('app').classList.contains('gtrListenOn'));
    if (gtrOn){
      mountSingInListen(false);
      const qp = $('lmQueuePanel');
      if (qp && !qp.hidden) renderListenQueue();
    } else {
      setListenTab(ui.listenSingTab || ui.listenMainTab === 'sing' ? 'sing' : (ui.listenTab || 'lyrics'));
    }
    const curT = ktv.seeking ? ktv.seeking.target : ((typeof activePlayTime === 'function' ? activePlayTime() : ytTime()) || 0);
    const curLt = ktv.seeking ? (ktv.seeking.target - ktv.offset) : ktv.lt;
    tickListenMode(curT, curLt);
  } else {
    mountSingInListen(false);
    if (ktv.song){
      if (typeof renderKtv === 'function') renderKtv();
      if (typeof markList === 'function') markList(true);
      if (ktv.seeking && typeof syncSeekBarsNow === 'function') syncSeekBarsNow(ktv.seeking.target);
      else if (typeof updateSongSeek === 'function') updateSongSeek((typeof activePlayTime === 'function' ? activePlayTime() : ytTime()) || 0, true);
    }
  }
  if (typeof syncMiniDock === 'function') syncMiniDock();
  const showMv = !!(active && ui.lmShowVideo);
  $('app').classList.toggle('lmShowVideo', showMv);
  $('app').classList.toggle('lmMvLarge', !!(showMv && ui.lmMvLarge));
  const mvSlot = $('lmMvSlot');
  if (mvSlot) mvSlot.hidden = !showMv;
  const zBtn = $('lmMvZoomBtn');
  if (zBtn){
    zBtn.hidden = !showMv;
    zBtn.setAttribute('aria-pressed', ui.lmMvLarge ? 'true' : 'false');
    zBtn.title = ui.lmMvLarge ? '還原標準 MV 比例' : '放大 MV 劇院畫面';
    zBtn.innerHTML = ui.lmMvLarge
      ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>'
      : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
  }
  syncListenMvPos();
  if (showMv){
    requestAnimationFrame(() => { syncListenMvPos(); requestAnimationFrame(syncListenMvPos); });
    setTimeout(syncListenMvPos, 160);
  }
  if (ktv.song && ktv.videoId && !ktv.loading && typeof saveTabCur === 'function') saveTabCur();
  if (typeof syncLmFocusUI === 'function') syncLmFocusUI();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
}
var _lmMvRo = null;
function syncListenMvPos(){
  const rail = $('rail');
  if (!rail) return;
  const appEl = $('app');
  const show = !!(appEl && appEl.classList.contains('listenMode') && appEl.classList.contains('lmShowVideo') && !appEl.classList.contains('other'));
  if (!show){
    if (rail.dataset.lmPos){
      rail.style.left = '';
      rail.style.top = '';
      rail.style.width = '';
      rail.style.height = '';
      rail.style.opacity = '';
      rail.style.visibility = '';
      rail.style.pointerEvents = '';
      delete rail.dataset.lmPos;
    }
    return;
  }
  const frame = $('lmMvFrame');
  if (!frame) return;
  const r = frame.getBoundingClientRect();
  if (r.width >= 60 && r.height >= 36 && r.bottom > 0 && r.top < window.innerHeight){
    rail.style.left = Math.round(r.left) + 'px';
    rail.style.top = Math.round(r.top) + 'px';
    rail.style.width = Math.round(r.width) + 'px';
    rail.style.height = Math.round(r.height) + 'px';
    rail.style.opacity = '';
    rail.style.visibility = '';
    rail.style.pointerEvents = '';
    rail.dataset.lmPos = '1';
  } else {
    delete rail.dataset.lmPos;
    rail.style.opacity = '0';
    rail.style.pointerEvents = 'none';
  }
}
(function bindListenMvObservers(){
  const frame = $('lmMvFrame');
  const left = $('lmLeft');
  const stage = $('listenStage');
  const tune = $('lmTuneDrawer');
  const meta = $('lmMeta');
  if (typeof ResizeObserver === 'function' && !_lmMvRo){
    _lmMvRo = new ResizeObserver(() => {
      if ($('app') && $('app').classList.contains('lmShowVideo')) syncListenMvPos();
    });
    if (frame) _lmMvRo.observe(frame);
    if (left) _lmMvRo.observe(left);
    if (stage) _lmMvRo.observe(stage);
    if (tune) _lmMvRo.observe(tune);
    if (meta) _lmMvRo.observe(meta);
  }
  if (left && !left._lmMvScrollBound){
    left._lmMvScrollBound = true;
    left.addEventListener('scroll', () => {
      if ($('app') && $('app').classList.contains('lmShowVideo')) syncListenMvPos();
    }, { passive: true });
  }
  const zBtn = $('lmMvZoomBtn');
  if (zBtn && !zBtn._lmZoomBound){
    zBtn._lmZoomBound = true;
    zBtn.addEventListener('click', ev => {
      ev.stopPropagation();
      ui.lmMvLarge = !ui.lmMvLarge;
      syncListenStage();
    });
  }
})();
// ---- 全站底部毛玻璃迷你播放條（逛首頁／歌單／紀錄／AI素材時不斷歌隨手控）----
var miniArtVid = '';
function syncMiniDock(){
  const dock = $('miniDock'); if (!dock) return;
  const hasSong = !!(ktv.videoId && ktv.song && !ktv.solo);
  const inSubView = !!(ui.other || ui.state === 'empty');
  const inListen = typeof isListenActive === 'function' && isListenActive();
  // 橫／直螢幕聽歌模式與所有子頁都共用底部播放列 #miniDock（含原地錄音中，絕不強制跳回練唱頁）；練唱頁維持原本的 transport
  const show = hasSong && (inListen || inSubView);
  dock.hidden = !show;
  $('app').classList.toggle('hasMiniDock', show);
  document.body.classList.toggle('hasMiniDock', show);
  if (!show){ if (typeof closeMiniQueuePop === 'function') closeMiniQueuePop(); return; }
  if ($('miniQueuePop') && !$('miniQueuePop').hidden && typeof renderMiniQueuePop === 'function') renderMiniQueuePop(false);
  const vid = String(ktv.videoId || '');
  // 確保任何自動連播或背景切歌都不會出現底部迷你條已換新歌、頂部/左欄仍停在舊歌名（以 dataset.vid 防重入）
  const stTitleEl = $('songTitle');
  if (vid && ktv.song && ui.state !== 'empty' && stTitleEl && stTitleEl.dataset.vid !== vid){
    stTitleEl.dataset.vid = vid;
    setTimeout(() => { if (String(ktv.videoId || '') === vid) renderTitle(); }, 0);
  }
  const art = $('miniArt');
  if (art && vid !== miniArtVid){
    miniArtVid = vid;
    art.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg';
    art.hidden = false;
  }
  if ($('miniSong')) $('miniSong').textContent = ktv.song || '';
  if ($('miniSub')){
    const dur = ytDur() || Number(ktv.videoDur) || 0;
    const hasRes = !!(ktv.resumePos && String(ktv.resumePos.vid) === vid && Number(ktv.resumePos.t) > 1);
    const cur = ytTime() || (hasRes ? Number(ktv.resumePos.t) : 0);
    const artEl = $('miniArtist');
    const timeEl = $('miniSubTime');
    const artTxt = String(ktv.artist || '').trim();
    const artBid = (typeof songMetaSt !== 'undefined' && songMetaSt && songMetaSt.cur && songMetaSt.cur.artist_bid) || '';
    if (artEl){
      const sig = artTxt + '|' + artBid;
      if (artEl.dataset.sig !== sig){
        artEl.dataset.sig = sig;
        artEl.textContent = '';
        if (artTxt){
          if (typeof makeArtistEl === 'function'){
            artEl.appendChild(makeArtistEl('', artTxt, { bid: artBid, onOpen: () => closeMiniQueuePop() }));
          } else {
            artEl.textContent = artTxt;
          }
        }
      }
    }
    const mobileTime = (dur > 0 && !isDesktopListen()) ? ((artTxt ? ' · ' : '') + (mmss(cur) || '0:00') + ' / ' + mmss(dur)) : '';
    if (timeEl) timeEl.textContent = mobileTime;
    else if (!artEl) $('miniSub').textContent = [artTxt, (dur > 0 && !isDesktopListen()) ? ((mmss(cur) || '0:00') + ' / ' + mmss(dur)) : ''].filter(Boolean).join(' · ');
    _miniLastTxt = mobileTime;
  }
  const playing = typeof pipIsPlaying === 'function' ? pipIsPlaying() : !!(ktv.playing || ktv.ytStateCode === 1);
  if ($('miniDisc')) $('miniDisc').classList.toggle('spin', playing);
  const pb = $('miniPlay');
  if (pb){
    pb.innerHTML = playing
      ? '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>';
    pb.title = playing ? '暫停' : '播放';
    pb.setAttribute('aria-label', playing ? '暫停' : '播放');
  }
  const sb = $('miniShuf');
  if (sb){
    sb.classList.toggle('on', !!ui.listenShuffle);
    sb.setAttribute('aria-pressed', ui.listenShuffle ? 'true' : 'false');
    sb.title = ui.listenShuffle ? '隨機播放：開' : '隨機播放：關';
  }
  const rb = $('miniRep');
  if (rb){
    const rep = LM_REPEAT_MODES.includes(ui.listenRepeat) ? ui.listenRepeat : 'all';
    rb.classList.toggle('on', rep !== 'off');
    rb.classList.toggle('repOne', rep === 'one');
    rb.title = LM_REPEAT_TITLE[rep];
    rb.setAttribute('aria-label', LM_REPEAT_TITLE[rep]);
  }
  const mr = $('miniRec');
  if (mr){
    const recOn = !!ktv.rec;
    mr.classList.toggle('recording', recOn);
    mr.setAttribute('aria-pressed', recOn ? 'true' : 'false');
    mr.innerHTML = recOn
      ? '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>'
      : '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5.5"/></svg>';
    mr.title = recOn ? '錄音中：再按一次結束並分析' : '開始錄音（停留在目前畫面）';
    mr.setAttribute('aria-label', recOn ? '結束錄音並分析' : '開始錄音');
  }
  const fb = $('miniFav');
  if (fb){
    const on = !!(vid && ui.favVids && ui.favVids.has(vid));
    ICO.set(fb, on ? 'heartOn' : 'heart', '');
    fb.classList.toggle('on', on);
    fb.setAttribute('aria-pressed', on ? 'true' : 'false');
    fb.title = on ? '已加入我的最愛（再點取消）' : '收藏到我的最愛';
  }
  if ($('miniQueueBtn')) $('miniQueueBtn').hidden = !!inListen;   // 聽歌模式已有「待播歌單」分頁，不放第二個入口
  if ($('miniExpand')) $('miniExpand').hidden = !!inListen;
  if ($('miniVol')){ $('miniVol').value = String(ktv.vol); paintRange($('miniVol')); }
  if (typeof updatePipBtn === 'function') updatePipBtn();
  if (typeof updateDlBtn === 'function') updateDlBtn();
  if (DesktopMiniMod && DesktopMiniMod.isOpen()){ DesktopMiniMod.syncState(false); DesktopMiniMod.syncQueue(false); }
  const durDock = ytDur() || Number(ktv.videoDur) || 0;
  const hasResDock = !!(ktv.resumePos && String(ktv.resumePos.vid) === vid && Number(ktv.resumePos.t) > 1);
  const curDock = ytTime() || (hasResDock ? Number(ktv.resumePos.t) : 0);
  updateMiniDockSeek(curDock, durDock);
  if (typeof syncPlQuickCtrl === 'function') syncPlQuickCtrl();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
}
let _miniLastTxt = '';
let _miniLastLySig = '';
let _miniLyWordSpans = null;
let _miniLyWordArr = null;
let miniSeeking = false;   // 迷你播放條拖曳中：播放時鐘不要把圓點拉回去
function syncMiniDockLyric(cur){
  try {
    const box = $('miniLyric'), cEl = $('miniLyCur'), nEl = $('miniLyNext');
    if (!box || !cEl || !nEl) return;
    const inListen = typeof isListenActive === 'function' && isListenActive();
    if (inListen || !ktv.song){
      if (!box.hidden) box.hidden = true;
      _miniLastLySig = ''; _miniLyWordSpans = null; _miniLyWordArr = null;
      return;
    }
    // 非聽歌模式且有播歌時永遠保留中間點擊區（沒歌詞就留白不把封面擠來擠去，點中間一樣直接進聽歌頁）
    if (box.hidden) box.hidden = false;
    const hasLines = !!(ktv.lines && ktv.lines.length);
    if (!hasLines){
      if (_miniLastLySig !== '__empty__'){
        _miniLastLySig = '__empty__';
        cEl.textContent = ''; nEl.textContent = '';
        _miniLyWordSpans = null; _miniLyWordArr = null;
      }
      return;
    }
    if (typeof lyFull === 'function' && lyFull()){
      // 歌詞時間不準：不顯示「現在這句」（會是錯的），提示點一下到聽歌頁看全部歌詞
      const sigF = '__full__' + String(ktv.videoId || '');
      if (_miniLastLySig !== sigF){
        _miniLastLySig = sigF;
        cEl.classList.add('plainLive'); cEl.textContent = '歌詞時間不準'; nEl.textContent = '點一下看全部歌詞';
        _miniLyWordSpans = null; _miniLyWordArr = null;
      }
      return;
    }
    const tLy = (typeof cur === 'number' && isFinite(cur))
      ? (cur - (ktv.offset || 0))
      : ((typeof ltNow === 'function' ? ltNow({ micLag: false, visualLead: true }) : null)
        ?? ((((typeof activePlayTime === 'function' ? activePlayTime() : ytTime()) || 0) - (ktv.offset || 0))));
    let idx = -1;
    if (ktv.times && ktv.times.length && !ktv.solo){
      idx = lyCurLine(tLy);
    } else if (ktv.lines.length){
      idx = ktv.i >= 0 ? ktv.i : 0;
    }
    const curTxt = idx >= 0 && ktv.lines[idx] ? String(ktv.lines[idx]).trim() : (ktv.lines[0] ? String(ktv.lines[0]).trim() : '');
    const nxtTxt = (idx >= 0 && idx + 1 < ktv.lines.length && ktv.lines[idx + 1]) ? String(ktv.lines[idx + 1]).trim() : '';
    if (!curTxt){
      if (_miniLastLySig !== '__empty__'){
        _miniLastLySig = '__empty__';
        cEl.textContent = ''; nEl.textContent = '';
        _miniLyWordSpans = null; _miniLyWordArr = null;
      }
      return;
    }
    const ws = (idx >= 0 && ktv.words && Array.isArray(ktv.words[idx]) && ktv.words[idx].length) ? ktv.words[idx] : null;
    const sig = String(ktv.videoId || '') + '|' + idx + '|' + curTxt + '|' + nxtTxt + '|' + (ws ? ws.length : 0);
    if (sig !== _miniLastLySig){
      _miniLastLySig = sig;
      nEl.textContent = nxtTxt;
      cEl.textContent = '';
      if (ws){
        cEl.classList.remove('plainLive');
        const spans = [];
        for (let j = 0; j < ws.length; j++){
          const sp = document.createElement('span');
          sp.className = 'mlw';
          sp.textContent = String(ws[j][2] || '');
          cEl.appendChild(sp);
          spans.push(sp);
        }
        _miniLyWordSpans = spans;
        _miniLyWordArr = ws;
      } else if (idx >= 0 && ktv.times && ktv.times[idx] != null && !ktv.solo){
        // 沒逐字時間：整句包成一個 .mlw，由 lyWordFrac 整句線性掃色
        cEl.classList.remove('plainLive');
        const sp = document.createElement('span');
        sp.className = 'mlw';
        sp.textContent = curTxt;
        cEl.appendChild(sp);
        _miniLyWordSpans = [sp];
        _miniLyWordArr = idx;
      } else {
        cEl.classList.add('plainLive');
        cEl.textContent = curTxt;
        _miniLyWordSpans = null;
        _miniLyWordArr = null;
      }
    }
    // KTV 逐字掃色（與所有歌詞面同一個 lyWordFrac）
    if (_miniLyWordSpans && _miniLyWordArr != null && idx >= 0){
      for (let j = 0; j < _miniLyWordSpans.length; j++){
        const sp = _miniLyWordSpans[j];
        if (!sp) continue;
        const f = lyWordFrac(idx, j, tLy);
        if (f >= 1){
          if (sp.className !== 'mlw done') sp.className = 'mlw done';
          sp.style.removeProperty('--p');
        } else if (f > 0){
          if (sp.className !== 'mlw now') sp.className = 'mlw now';
          sp.style.setProperty('--p', lyPctStr(f));
        } else {
          if (sp.className !== 'mlw') sp.className = 'mlw';
          sp.style.removeProperty('--p');
        }
      }
    }
    _ensureMiniLyRaf();
  } catch(_e){}
}
let _miniLyRafId = 0;
function _ensureMiniLyRaf(){
  if (_miniLyRafId) return;
  const box = $('miniLyric');
  const inListen = typeof isListenActive === 'function' && isListenActive();
  if (document.hidden || inListen || !ktv.playing || ktv.paused || !box || box.hidden || (window.innerWidth || 0) < 820) return;
  _miniLyRafId = requestAnimationFrame(function _miniLyStep(){
    _miniLyRafId = 0;
    const b = $('miniLyric');
    const il = typeof isListenActive === 'function' && isListenActive();
    if (document.hidden || il || !ktv.playing || ktv.paused || !b || b.hidden || (window.innerWidth || 0) < 820) return;
    syncMiniDockLyric();
  });
}
let _miniProgW = 0, _miniProgRaf = 0;
function _measureMiniProgW(){
  const pb = $('miniProgBar');
  _miniProgW = (pb && !pb.hidden) ? (pb.clientWidth || 0) : 0;
  return _miniProgW;
}
function _paintMiniProgVisual(ratio){
  const r = Math.max(0, Math.min(1, ratio || 0));
  const fill = $('miniProgFill');
  if (fill) fill.style.transform = 'scaleX(' + r.toFixed(6) + ')';
  const dot = $('miniProgDot');
  if (dot){
    const bw = _miniProgW || _measureMiniProgW();
    if (bw > 0) dot.style.transform = 'translate3d(' + (bw * r).toFixed(2) + 'px,-50%,0) translateX(-50%)';
    else dot.style.left = (r * 100).toFixed(4) + '%';
  }
}
function _stepMiniProgRaf(){
  _miniProgRaf = 0;
  const dock = $('miniDock');
  if (document.hidden || !dock || dock.hidden || miniSeeking || !ktv.playing || ktv.paused || ktv.seeking) return;
  const dur = ytDur() || Number(ktv.videoDur) || 0;
  if (dur > 0 && ktv.smoothT != null && ktv.smoothPerf){
    const now = performance.now();
    const dt = Math.max(0, Math.min(0.65, (now - ktv.smoothPerf) / 1000));
    const cur = Math.max(0, Math.min(dur, ktv.smoothT + dt * (ktv.rate || 1)));
    _paintMiniProgVisual(cur / dur);
  }
  _miniProgRaf = requestAnimationFrame(_stepMiniProgRaf);
}
function ensureMiniProgRaf(){
  if (_miniProgRaf || document.hidden || miniSeeking || !ktv.playing || ktv.paused) return;
  const dock = $('miniDock');
  if (!dock || dock.hidden) return;
  _miniProgRaf = requestAnimationFrame(_stepMiniProgRaf);
}
window.addEventListener('resize', () => { _miniProgW = 0; });
function updateMiniDockSeek(cur, dur, fromDrag){
  if (miniSeeking && !fromDrag) return;
  const ratio = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
  _paintMiniProgVisual(ratio);
  if (!fromDrag && ktv.playing && !ktv.paused) ensureMiniProgRaf();
  const sub = $('miniSub');
  if (sub && dur > 0){
    const timeTxt = (mmss(cur) || '0:00') + ' / ' + mmss(dur);
    const wide = isDesktopListen();
    const tm = $('miniTime');
    if (tm && wide && tm.textContent !== timeTxt) tm.textContent = timeTxt;
    const timeEl = $('miniSubTime');
    const nextTime = wide ? '' : ((ktv.artist ? ' · ' : '') + timeTxt);
    if (timeEl){
      if (nextTime !== _miniLastTxt){ _miniLastTxt = nextTime; timeEl.textContent = nextTime; }
    } else {
      const nextTxt = wide ? (ktv.artist || '') : (ktv.artist ? (ktv.artist + ' · ' + timeTxt) : timeTxt);
      if (nextTxt !== _miniLastTxt){ _miniLastTxt = nextTxt; sub.textContent = nextTxt; }
    }
  }
  // 只在手動拖曳進度條或尚未由平滑時鐘驅動時才由此更新歌詞，避免與 ktvTick 的平滑時鐘 lt 互相拉扯閃爍
  if (fromDrag || !ktv.playing) syncMiniDockLyric(cur);
}
// ---- 原生系統 Media Session API（鍵盤多媒體鍵、藍牙耳機、Windows 媒體浮窗）----
var mediaSessionBound = false;
var mediaSessionSig = '';
function syncMediaSession(){
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const ms = navigator.mediaSession;
    const playing = (ktv.rec || ui.state === 'singing') ? !ktv.paused : (typeof pipIsPlaying === 'function' ? pipIsPlaying() : !!ktv.playing);
    ms.playbackState = ktv.song ? (playing ? 'playing' : 'paused') : 'none';
    const vid = String(ktv.videoId || '');
    const metaCur = (typeof songMetaSt !== 'undefined' && songMetaSt && songMetaSt.cur) ? songMetaSt.cur : null;
    const album = (metaCur && metaCur.album) ? String(metaCur.album) : 'VocalRoom';
    const sig = vid + '|' + (ktv.song || '') + '|' + (ktv.artist || '') + '|' + album;
    if (ktv.song && sig !== mediaSessionSig && typeof MediaMetadata === 'function'){
      mediaSessionSig = sig;
      const art = vid ? [
        { src: 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg', sizes: '320x180', type: 'image/jpeg' },
        { src: 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/hqdefault.jpg', sizes: '480x360', type: 'image/jpeg' }
      ] : [];
      ms.metadata = new MediaMetadata({ title: String(ktv.song || ''), artist: String(ktv.artist || 'VocalRoom'), album, artwork: art });
    }
    if (!mediaSessionBound){
      mediaSessionBound = true;
      const bind = (act, fn) => { try { ms.setActionHandler(act, fn); } catch(e){} };
      bind('play', () => { if (typeof pipIsPlaying === 'function' && !pipIsPlaying()) lmTogglePlay(); });
      bind('pause', () => { if (typeof pipIsPlaying === 'function' && pipIsPlaying()) lmTogglePlay(); });
      bind('previoustrack', () => { if (typeof listenStepSong === 'function') listenStepSong(-1, true); });
      bind('nexttrack', () => { if (typeof listenStepSong === 'function') listenStepSong(1, true); });
      bind('seekbackward', d => { const step = (d && d.seekOffset) || 5; seekPlay(Math.max(0, (ytTime() || 0) - step), typeof pipIsPlaying === 'function' ? pipIsPlaying() : true); });
      bind('seekforward', d => { const step = (d && d.seekOffset) || 5; const dur = ytDur() || 0; const nxt = (ytTime() || 0) + step; seekPlay(dur > 0 ? Math.min(dur, nxt) : nxt, typeof pipIsPlaying === 'function' ? pipIsPlaying() : true); });
      bind('seekto', d => { if (d && isFinite(d.seekTime)) seekPlay(Math.max(0, d.seekTime), typeof pipIsPlaying === 'function' ? pipIsPlaying() : true); });
    }
  } catch(e){}
}
if ($('lmMvBtn')) $('lmMvBtn').addEventListener('click', () => {
  ui.lmShowVideo = !ui.lmShowVideo;
  syncListenStage();
});
// ---- 迷你播放條往上滑出式迷你歌單抽屜（原地秒切歌，所有歌單分類濃縮成 1 格下拉不佔版面）----
// ---- 共用迷你歌單模組（主網頁底部抽屜與桌面置頂 PiP 迷你條共用同一份資料、分類與點歌邏輯）----
var MiniQueueMod = (() => {
  function getPlaylistOptions(){
    const lists = pl.data ? plSortedLists(pl.data) : [];
    // 跟待播清單同一種算法（只算能播的、去重），下拉的數字才會跟列出來的首數一致
    const allCount = pl.data ? (typeof inlinePlaylistItems === 'function' ? inlinePlaylistItems(pl.data, '', '', '').length : (pl.data.items || []).length) : 0;
    const opts = [];
    const favLst = lists.find(plIsFavList);
    if (favLst) opts.push({ id: plListId(favLst), label: '我的收藏 (' + plListItemCount(favLst) + ')' });
    else opts.push({ id: 'fav', label: '我的收藏' });
    opts.push({ id: '__all__', label: '全部歌單' + (allCount ? (' (' + allCount + ')') : '') });
    lists.forEach(p => {
      if (plIsFavList(p)) return;
      const id = plListId(p);
      if (id) opts.push({ id, label: (p.title || id) + ' (' + plListItemCount(p) + ')' });
    });
    return opts;
  }
  function syncSelect(doc, sel, state){
    if (!sel) return;
    const opts = getPlaylistOptions();
    const sig = opts.map(o => o.id + ':' + o.label).join('|');
    if (sel.dataset.sig !== sig){
      sel.dataset.sig = sig;
      sel.textContent = '';
      const ph = doc.createElement('option');
      ph.value = ''; ph.textContent = '我的歌單'; ph.hidden = true;
      sel.appendChild(ph);
      opts.forEach(o => {
        const op = doc.createElement('option');
        op.value = o.id;
        op.textContent = o.label;
        sel.appendChild(op);
      });
    }
    if (!opts.some(o => o.id === state.listId)) state.listId = opts[0] ? opts[0].id : 'fav';
    sel.value = state.tab === 'pl' ? state.listId : '';
    sel.classList.toggle('on', state.tab === 'pl');
  }
  function ensureData(onReady){
    if (!pl.data && ktv.server && typeof ensureFavLoaded === 'function'){
      ensureFavLoaded().then(() => { if (typeof onReady === 'function') onReady(); });
    }
  }
  function render(doc, body, cnt, state, cb){
    if (!body) return;
    cb = cb || {};
    const onChanged = typeof cb.onChanged === 'function' ? cb.onChanged : () => {};
    const isMainDoc = doc === document;
    const mk = (tag, cls, txt) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (txt != null) n.textContent = txt;
      return n;
    };
    body.textContent = '';
    const curVid = String(ktv.videoId || '').trim();
    const mkRow = (it, opts) => {
      opts = opts || {};
      const vid = String(it.vid || '').trim();
      const isCur = opts.isCur != null ? !!opts.isCur : (!opts.isUpNext && vid && vid === curVid);
      const row = mk('div', 'mqRow' + (isCur ? ' cur' : ''));
      row.dataset.vid = vid;
      if (opts.isUpNext) row.dataset.upnext = '1';
      row.dataset.song = String(it.song || it.title || vid);
      row.setAttribute('role', 'button'); row.tabIndex = 0;
      const img = doc.createElement('img');
      img.className = 'mqCov'; img.alt = ''; img.loading = 'lazy';
      img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg';
      const info = mk('div', 'mqInfo');
      info.appendChild(mk('div', 'mqSong', (isCur ? '▶ ' : '') + (it.song || it.title || vid)));
      const artRaw = it.artist || it.channel || '';
      const artTxt = (typeof plArtistCanon === 'function' ? plArtistCanon(artRaw) : '') || artRaw;
      if (artTxt){
        if (isMainDoc && typeof makeArtistEl === 'function') info.appendChild(makeArtistEl('mqArt', artTxt));
        else info.appendChild(mk('div', 'mqArt', artTxt));
      }
      row.append(img, info);
      if (opts.onDel){
        const del = mk('button', 'mqAct', '✕'); del.type = 'button'; del.title = '移出插播';
        del.onclick = e => { e.stopPropagation(); opts.onDel(); };
        row.appendChild(del);
      } else if (!isCur){
        const nxt = mk('button', 'mqAct', '+'); nxt.type = 'button'; nxt.title = '排在下一首插播';
        nxt.onclick = e => {
          e.stopPropagation();
          if (typeof enqueuePlayNext === 'function') enqueuePlayNext({ vid, song: it.song || it.title || '', artist: artTxt, title: it.title || it.song || '', dur: it.dur || null, diff: it.diff || null });
          onChanged();
        };
        row.appendChild(nxt);
      }
      if (it.dur) row.appendChild(mk('span', 'mqDur', mmss(it.dur)));
      row.onclick = () => {
        if (opts.onPick){ opts.onPick(); return; }
        if (state.tab === 'pl'){
          ui.plCatFilter = state.listId === '__all__' ? '' : state.listId;
          ui.plArtistFilter = ''; ui.plDiffFilter = '';
        }
        ui.listenAutoPlay = true;
        switchToQuickItem({ vid, song: it.song || it.title || vid, artist: artTxt, title: it.title || it.song || vid, dur: it.dur || null }, { keepView: true });
        setTimeout(onChanged, 120);
      };
      return row;
    };
    let totalN = 0;
    if (state.tab === 'queue'){
      const pn = Array.isArray(playNextQueue) ? playNextQueue : [];
      const q = typeof resolveListenQueue === 'function' ? resolveListenQueue() : { items: [] };
      const items = q.items || [];
      totalN = pn.length + items.length;
      if (pn.length){
        const sh = mk('div', 'mqSecLbl');
        sh.append(mk('span', null, '即將插播 (' + pn.length + ')'));
        const clr = mk('button', null, '清空'); clr.type = 'button';
        clr.onclick = () => { clearPlayNext(); onChanged(); };
        sh.appendChild(clr);
        body.appendChild(sh);
        pn.forEach((it, idx) => {
          body.appendChild(mkRow(it, {
            isUpNext: true,
            onDel: () => { removePlayNext(idx); onChanged(); },
            onPick: () => {
              playNextQueue.splice(idx, 1);
              ui.listenAutoPlay = true;
              switchToQuickItem(it, { keepView: true });
              onChanged();
            }
          }));
        });
      }
      if (items.length){
        body.appendChild(mk('div', 'mqSecLbl', '正在播的清單：' + (q.label || '待播歌單') + '（' + items.length + ' 首）'));
        // 12-18 愛聽音樂的人（複評）：正在播的在第 70 首，打開卻停在第 1 首 → 用「正在播」那首（不同版本也認得）標出來，
        // 清單太長時從它前面 10 首開始列 80 首；打開時捲到它（renderMiniQueuePop 的 mqScrollToCur）
        const ci = typeof listenCurIdx === 'function' ? listenCurIdx(items) : -1, WIN = 80;
        const start = items.length > WIN && ci > 10 ? Math.min(ci - 10, items.length - WIN) : 0, end = Math.min(items.length, start + WIN);
        if (start > 0) body.appendChild(mk('div', 'mqEmpty', '前面還有 ' + start + ' 首（已經播過）'));
        items.slice(start, end).forEach((it, j) => body.appendChild(mkRow(it, ci >= 0 ? {isCur: start + j === ci} : null)));
        if (end < items.length) body.appendChild(mk('div', 'mqEmpty', '後面還有 ' + (items.length - end) + ' 首，照順序接著播'));
      }
      if (!totalN) body.appendChild(mk('div', 'mqEmpty', '目前沒有待播歌曲'));
    } else if (state.tab === 'pl'){
      if (!pl.data){
        body.appendChild(mk('div', 'mqEmpty', '載入歌單中…'));
      } else {
        const lid = state.listId === '__all__' ? '' : state.listId;
        // 同一首歌的不同版本只列一次，首數才會跟上面分類膠囊（plListItemCount）一樣（12-18 評審：114 對 118 首）
        const rows = typeof plRowsFor === 'function' ? plDedupRows(plRowsFor(pl.data, lid), pl.data) : [];
        totalN = rows.length;
        if (!rows.length) body.appendChild(mk('div', 'mqEmpty', '這個歌單裡還沒有歌曲'));
        else rows.slice(0, 120).forEach(it => body.appendChild(mkRow(it)));
      }
    } else {
      const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
      totalN = hist.length;
      if (!hist.length) body.appendChild(mk('div', 'mqEmpty', '還沒有最近播放紀錄'));
      else hist.slice(0, 60).forEach(h => body.appendChild(mkRow({ vid: h.vid, song: h.song || h.vid, artist: h.artist || '', title: h.song || h.vid, dur: h.dur || null })));
    }
    if (cnt) cnt.textContent = totalN ? (totalN + ' 首') : '';
  }
  function searchLocal(q){
    const raw = String(q || '').trim().toLowerCase();
    if (!raw) return [];
    const tokens = raw.split(/\s+/).filter(Boolean);
    const seen = new Set(), out = [];
    const addPool = arr => {
      for (const it of (arr || [])){
        if (!it) continue;
        const vid = String(it.vid || it.id || '').trim();
        if (!vid || seen.has(vid)) continue;
        const song = String(it.song || it.title || vid);
        const artist = String(it.artist || it.channel || '');
        if (textMatchesQuery([song, artist], raw)){   // 繁簡互通（間距／间距）
          seen.add(vid);
          out.push({ vid, song, artist, title: String(it.title || song), dur: it.dur != null ? it.dur : (it.duration || null), local: true });
          if (out.length >= 16) return;
        }
      }
    };
    if (pl.data && typeof plRowsFor === 'function') addPool(plRowsFor(pl.data, ''));
    if (out.length < 16 && typeof loadPlayHistory === 'function') addPool(loadPlayHistory());
    return out;
  }
  async function searchOnline(q, localHits){
    const raw = String(q || '').trim();
    const base = Array.isArray(localHits) ? localHits.slice() : searchLocal(raw);
    if (!raw || !ktv.server) return base;
    const seen = new Set(base.map(x => x.vid));
    try {
      const r = await fetch('/api/quick_search?q=' + encodeURIComponent(raw));
      if (!r.ok) return base;
      const j = await r.json().catch(() => null);
      const list = (j && Array.isArray(j.songs)) ? j.songs : [];
      for (const v of list){
        const vid = String((v && (v.id || v.vid)) || '').trim();
        if (!vid || seen.has(vid)) continue;
        seen.add(vid);
        base.push({
          vid,
          song: String(v.song || v.title || vid),
          artist: String(v.artist || v.channel || ''),
          title: String(v.title || v.song || vid),
          dur: v.duration != null ? v.duration : (v.dur || null)
        });
        if (base.length >= 22) break;
      }
    } catch(e){}
    return base;
  }
  function renderSearch(doc, body, cnt, q, items, busy, cb){
    if (!body) return;
    cb = cb || {};
    const onChanged = typeof cb.onChanged === 'function' ? cb.onChanged : () => {};
    const isMainDoc = doc === document;
    const mk = (tag, cls, txt) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (txt != null) n.textContent = txt;
      return n;
    };
    body.textContent = '';
    const curVid = String(ktv.videoId || '').trim();
    const list = Array.isArray(items) ? items : [];
    const lbl = busy ? ('搜尋「' + q + '」中…') : ('搜尋結果：「' + q + '」（' + list.length + ' 首）');
    body.appendChild(mk('div', 'mqSecLbl', lbl));
    if (!list.length){
      body.appendChild(mk('div', 'mqEmpty', busy ? '正在搜尋全網歌曲…' : '找不到符合的歌曲，換個關鍵字試試'));
    } else {
      list.forEach(it => {
        const vid = String(it.vid || '').trim();
        const isCur = !!(vid && vid === curVid);
        const row = mk('div', 'mqRow' + (isCur ? ' cur' : ''));
        row.dataset.vid = vid;
        row.dataset.song = String(it.song || it.title || vid);
        row.setAttribute('role', 'button'); row.tabIndex = 0;
        const img = doc.createElement('img');
        img.className = 'mqCov'; img.alt = ''; img.loading = 'lazy';
        img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/mqdefault.jpg';
        const info = mk('div', 'mqInfo');
        info.appendChild(mk('div', 'mqSong', (isCur ? '▶ ' : '') + (it.song || it.title || vid)));
        const artTxt = String(it.artist || it.channel || '');
        if (artTxt){
          if (isMainDoc && typeof makeArtistEl === 'function') info.appendChild(makeArtistEl('mqArt', artTxt));
          else info.appendChild(mk('div', 'mqArt', artTxt));
        }
        row.append(img, info);
        row.appendChild(mk('span', 'mqSrcTag' + (it.local ? ' local' : ''), it.local ? '歌單' : 'YouTube'));
        if (!isCur){
          const nxt = mk('button', 'mqAct', '+'); nxt.type = 'button'; nxt.title = '排在下一首插播';
          nxt.onclick = e => {
            e.stopPropagation();
            if (typeof enqueuePlayNext === 'function') enqueuePlayNext({ vid, song: it.song || it.title || '', artist: artTxt, title: it.title || it.song || '', dur: it.dur || null });
            onChanged();
          };
          row.appendChild(nxt);
        }
        if (it.dur) row.appendChild(mk('span', 'mqDur', mmss(it.dur)));
        row.onclick = () => {
          ui.listenAutoPlay = true;
          switchToQuickItem({ vid, song: it.song || it.title || vid, artist: artTxt, title: it.title || it.song || vid, dur: it.dur || null }, { keepView: true });
          setTimeout(onChanged, 120);
        };
        body.appendChild(row);
      });
    }
    if (cnt) cnt.textContent = busy ? '搜尋中…' : (list.length ? (list.length + ' 首') : '');
  }
  return { getPlaylistOptions, syncSelect, ensureData, render, searchLocal, searchOnline, renderSearch };
})();

let miniQueueTab = 'queue', miniQueueListId = 'fav', miniQueueSig = '', miniQueueCurVid = '';
let mqSearchQ = '', mqSearchBusy = false, mqSearchItems = [], mqSearchTimer = 0, mqSearchSeq = 0;
function triggerMqSearch(immediate){
  const inp = $('mqSearchInp'), clr = $('mqSearchClr');
  const q = inp ? String(inp.value || '').trim() : '';
  if (clr) clr.hidden = !q;
  mqSearchQ = q;
  clearTimeout(mqSearchTimer);
  const myS = ++mqSearchSeq;
  if (!q){
    mqSearchBusy = false; mqSearchItems = [];
    renderMiniQueuePop(true);
    return;
  }
  const localHits = MiniQueueMod.searchLocal(q);
  mqSearchItems = localHits;
  mqSearchBusy = !!ktv.server;
  renderMiniQueuePop(true);
  if (!ktv.server) return;
  const runOnline = () => {
    MiniQueueMod.searchOnline(q, localHits).then(merged => {
      if (myS !== mqSearchSeq) return;
      mqSearchItems = merged;
      mqSearchBusy = false;
      renderMiniQueuePop(true);
    }).catch(() => {
      if (myS !== mqSearchSeq) return;
      mqSearchBusy = false;
      renderMiniQueuePop(true);
    });
  };
  if (immediate) runOnline();
  else mqSearchTimer = setTimeout(runOnline, 280);
}
function closeMiniQueuePop(){
  const pop = $('miniQueuePop'), btn = $('miniQueueBtn');
  if (pop) pop.hidden = true;
  if (btn){ btn.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); }
}
function toggleMiniQueuePop(force){
  const pop = $('miniQueuePop'), btn = $('miniQueueBtn');
  if (!pop) return;
  const want = force !== undefined ? !!force : pop.hidden;
  pop.hidden = !want;
  if (btn){ btn.classList.toggle('on', want); btn.setAttribute('aria-expanded', want ? 'true' : 'false'); }
  if (want){
    if ($('mqBody')) mqWatchUserScroll($('mqBody'));
    renderMiniQueuePop(true, true);
    MiniQueueMod.ensureData(() => renderMiniQueuePop(true, true));
  }
}
// 待播清單捲到「正在播」那列（只捲清單自己，不動整個頁面）
// 用排版位置（offsetTop）算，不用螢幕座標：彈窗打開時有過場動畫，量螢幕座標會捲過頭
function mqScrollToCur(body){
  if (!body || !body.clientHeight) return;
  const row = body.querySelector('.mqRow.cur'); if (!row) return;
  const op = row.offsetParent;
  const y = op === body ? row.offsetTop : op && op === body.offsetParent ? row.offsetTop - body.offsetTop - body.clientTop : null;
  if (y == null) return;
  body.scrollTop = Math.max(0, y - Math.max(0, (body.clientHeight - row.offsetHeight) / 3));
}
function computeMiniQueueSig(tab, listId){
  const pn = Array.isArray(playNextQueue) ? playNextQueue.map(x => x && x.vid).join(',') : '';
  if (tab === 'queue'){
    const q = typeof resolveListenQueue === 'function' ? resolveListenQueue() : { items: [] };
    const firstVids = (q.items || []).slice(0, 6).map(x => x && x.vid).join(',');
    return `q|${(q.items || []).length}|shuf:${ui.listenShuffle ? shuffleDeck.seedRev : 0}|${firstVids}|pn:${pn}`;
  }
  if (tab === 'pl'){
    const lid = listId === '__all__' ? '' : listId;
    const rows = (pl.data && typeof plRowsFor === 'function') ? plRowsFor(pl.data, lid) : [];
    return `p|${listId}|${!!pl.data}|${rows.length}|pn:${pn}`;
  }
  const hist = typeof loadPlayHistory === 'function' ? loadPlayHistory() : [];
  return `r|${hist.length}|${hist[0] ? hist[0].vid : ''}|pn:${pn}`;
}
function renderMiniQueuePop(force, toCur){
  const pop = $('miniQueuePop'), body = $('mqBody'), cnt = $('mqCount'), sel = $('mqPlSel');
  if (!pop || pop.hidden || !body) return;
  const stObj = { tab: miniQueueTab, listId: miniQueueListId };
  pop.querySelectorAll('.mqTab').forEach(b => {
    const on = b.dataset.mqt === stObj.tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  MiniQueueMod.syncSelect(document, sel, stObj);
  miniQueueListId = stObj.listId;
  if (mqSearchQ){
    MiniQueueMod.renderSearch(document, body, cnt, mqSearchQ, mqSearchItems, mqSearchBusy, { onChanged: () => renderMiniQueuePop(true) });
    return;
  }
  const sig = computeMiniQueueSig(stObj.tab, stObj.listId);
  const curVid = String(ktv.videoId || '').trim();
  if (force !== true && sig === miniQueueSig && curVid === miniQueueCurVid) return;
  const songChanged = curVid !== miniQueueCurVid, keep = body.scrollTop;   // 換歌：重畫並捲到新的那首；其他重畫（按＋插播）留在原本捲到的地方
  miniQueueSig = sig;
  miniQueueCurVid = curVid;
  MiniQueueMod.render(document, body, cnt, stObj, { onChanged: () => renderMiniQueuePop(true) });
  // 打開後資料才到、清單重畫：你還沒自己捲過就再對準正在播的那首（實測：打開時先畫一次，資料到了又重畫一次，第二次會停在舊位置）
  if (toCur || songChanged || !body._mqUserScrolled) mqScrollToCur(body); else body.scrollTop = keep;
}
function mqWatchUserScroll(body){
  body._mqUserScrolled = false;
  if (body._mqWatch) return;
  body._mqWatch = true;
  const mark = () => { body._mqUserScrolled = true; };
  body.addEventListener('wheel', mark, {passive: true});
  body.addEventListener('touchstart', mark, {passive: true});
  body.addEventListener('pointerdown', mark);
  body.addEventListener('keydown', mark);
  // 彈窗打開時寬度有過場動畫：寬度變了每列換行高度跟著變，正在播那列會跑掉 → 寬高一變就再對一次（你捲過就不動）
  if (typeof ResizeObserver === 'function'){
    new ResizeObserver(() => { const pop = $('miniQueuePop'); if (pop && !pop.hidden && !body._mqUserScrolled) mqScrollToCur(body); }).observe(body);
  }
}
if ($('miniQueuePop')){
  $('miniQueuePop').querySelectorAll('.mqTab').forEach(b => {
    b.onclick = () => { miniQueueTab = b.dataset.mqt || 'queue'; if ($('mqBody')) mqWatchUserScroll($('mqBody')); renderMiniQueuePop(true, true); };
  });
}
if ($('mqPlSel')){
  const activatePlTab = () => {
    if (!$('mqPlSel').value) return;
    miniQueueListId = $('mqPlSel').value;
    miniQueueTab = 'pl';
    renderMiniQueuePop(true);
  };
  $('mqPlSel').addEventListener('change', activatePlTab);
  $('mqPlSel').addEventListener('click', () => {
    if (miniQueueTab !== 'pl'){ miniQueueTab = 'pl'; renderMiniQueuePop(true); }
  });
}
if ($('mqSearchInp')){
  $('mqSearchInp').addEventListener('input', () => triggerMqSearch(false));
  $('mqSearchInp').addEventListener('keydown', e => {
    if (e.key === 'Enter'){ e.preventDefault(); triggerMqSearch(true); }
    else if (e.key === 'Escape'){
      if ($('mqSearchInp').value){ e.stopPropagation(); $('mqSearchInp').value = ''; triggerMqSearch(false); }
    }
  });
}
if ($('mqSearchClr')) $('mqSearchClr').onclick = () => {
  if ($('mqSearchInp')){ $('mqSearchInp').value = ''; $('mqSearchInp').focus(); }
  triggerMqSearch(false);
};
if ($('mqCloseBtn')) $('mqCloseBtn').onclick = closeMiniQueuePop;
if ($('miniQueueBtn')) $('miniQueueBtn').onclick = e => { e.stopPropagation(); toggleMiniQueuePop(); };
// 捕獲階段監聽 pointerdown：就算其他分頁／導覽按鈕呼叫 stopPropagation()，點出去瞬間快速歌單也必關不卡住！
document.addEventListener('pointerdown', e => {
  const pop = $('miniQueuePop');
  if (!pop || pop.hidden) return;
  if (e.target && e.target.closest && (e.target.closest('#miniQueuePop') || e.target.closest('#miniDock'))) return;
  closeMiniQueuePop();
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('miniQueuePop') && !$('miniQueuePop').hidden) closeMiniQueuePop();
});
if ($('miniInfo')){
  $('miniInfo').addEventListener('click', () => {
    toggleMiniQueuePop();
  });
  $('miniInfo').addEventListener('keydown', e => {
    if (e.target !== $('miniInfo')) return;
    if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); toggleMiniQueuePop(); }
  });
}
if ($('miniLyric')) $('miniLyric').addEventListener('click', () => {
  closeMiniQueuePop();
  if ($('miniExpand')) $('miniExpand').click();
});
if ($('miniExpand')) $('miniExpand').addEventListener('click', () => {
  closeMiniQueuePop();
  ui.backTo = (ui.other && $('plView') && !$('plView').hidden) ? 'pl' : ((ui.other && $('histView') && !$('histView').hidden) ? 'hist' : '');
  ui.listenMode = true;
  $('app').classList.add('listenMode');
  if (ui.other && typeof closeOther === 'function') closeOther();
  else if (ui.state === 'empty' && ktv.song) setState('ready');
  if (typeof setListenMode === 'function') setListenMode(true);
  syncMiniDock();
});
window.addEventListener('resize', () => { if (typeof syncMiniDock === 'function') syncMiniDock(); });
if ($('miniShuf')) $('miniShuf').addEventListener('click', () => { if (typeof toggleListenShuffle === 'function') toggleListenShuffle(); });
if ($('miniRep')) $('miniRep').addEventListener('click', () => { if (typeof cycleListenRepeat === 'function') cycleListenRepeat(); });
if ($('miniPlay')) $('miniPlay').addEventListener('click', () => { lmTogglePlay(); setTimeout(syncMiniDock, 70); });
if ($('miniRec')) $('miniRec').addEventListener('click', () => {
  if (!ktv.song){ toast('先選一首歌再開始錄音'); return; }
  if (typeof closeMiniQueuePop === 'function') closeMiniQueuePop();
  if (ktv.rec){
    if (typeof endTake === 'function') endTake();
    syncMiniDock();
    return;
  }
  if (ui.state === 'empty'){ ui.listenMode = true; setState('ready'); }
  if (!ktv.rec && typeof beginTake === 'function') beginTake(!ktv.videoId, { stayHere: true });
  if (typeof syncRailCtrl === 'function') setTimeout(syncRailCtrl, 60);
  syncMiniDock();
});
if ($('miniPrev')) $('miniPrev').addEventListener('click', () => listenStepSong(-1, true));
if ($('miniNext')) $('miniNext').addEventListener('click', () => listenStepSong(1, true));
if ($('miniFav')) $('miniFav').addEventListener('click', () => { if (typeof toggleFav === 'function') toggleFav(); });
if ($('miniVol')) $('miniVol').addEventListener('input', e => commitVolShared(e.target.value));
if ($('miniProgBar')){
  const pb = $('miniProgBar');
  let _mpDrag = false;
  const _seekFromEvt = (e, apply) => {
    const dur = ytDur();
    if (!(dur > 0)) return;
    const r = pb.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    const sec = dur * frac;
    updateMiniDockSeek(sec, dur, true);
    if (apply) seekPlay(sec, typeof pipIsPlaying === 'function' ? pipIsPlaying() : true);
  };
  pb.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    _mpDrag = true; miniSeeking = true;
    pb.classList.add('dragging');
    try { pb.setPointerCapture(e.pointerId); } catch(_){}
    _seekFromEvt(e, false);
  });
  pb.addEventListener('pointermove', e => {
    if (!_mpDrag) return;
    _seekFromEvt(e, false);
  });
  const _endDrag = (e, apply) => {
    if (!_mpDrag) return;
    _mpDrag = false; miniSeeking = false;
    pb.classList.remove('dragging');
    try { pb.releasePointerCapture(e.pointerId); } catch(_){}
    if (apply) _seekFromEvt(e, true);   // 取消（例如手機被系統手勢搶走）只結束拖曳，不跳轉
  };
  pb.addEventListener('pointerup', e => _endDrag(e, true));
  pb.addEventListener('pointercancel', e => _endDrag(e, false));
}
function setListenMode(on, opts){
  opts = opts || {};
  const want = !!on;
  ui.listenMode = want;
  sset('sing-listen-mode', ui.listenMode);
  syncListenStage();
  if (typeof fitBigList === 'function') requestAnimationFrame(fitBigList);   // 整首歌詞大框換了位置（聽歌分頁↔練唱頁）：重算高度
  if (typeof syncNavAriaPressed === 'function') syncNavAriaPressed();
  if (typeof renderAppSidebar === 'function') renderAppSidebar();
  if (typeof renderTitle === 'function') renderTitle();   // 頂列「D# 調」只在練唱頁顯示（聽歌模式不寫）
  if (typeof PerfSched !== 'undefined') PerfSched.wake(true);
  if (typeof saveTabCur === 'function') saveTabCur();
  if (want && ui.state === 'empty' && !opts.silent){
    toast('已開啟聽歌模式，點選歌單或搜尋歌曲即可直接收聽', 2200, 'now');
  }
  return ui.listenMode;
}
// 任何「進練唱頁」的動作先關掉聽歌模式（不中斷音樂），免得黑膠畫面還蓋著練唱頁
function leaveListenForSing(){
  if (!ui.listenMode) return false;
  setListenMode(false, {silent: true});
  return true;
}
function toggleListenMode(){
  if (typeof closeMiniQueuePop === 'function') closeMiniQueuePop();
  if (typeof closeFloats === 'function') closeFloats();
  if (!ktv.song){
    if (typeof openPl === 'function') openPl();
    return;
  }
  if (ui.other){
    ui.listenMode = true; $('app').classList.add('listenMode');
    const keepState = (ui.state === 'review' || ui.state === 'drill' || ui.state === 'singing');
    closeOther(keepState);
    if (ui.state === 'singing'){
      setState('singing');
      return setListenMode(true);
    }
    if (ui.state !== 'review' && ui.state !== 'drill') return setListenMode(true);
  }
  if (ui.state === 'review'){
    const wantTab = currentTopView() === 'practice' ? 'sing' : 'lyrics';   // 頂列字寫「練唱」就回練唱分頁，寫「聽歌」就回歌詞
    if (typeof backToThisSong === 'function') backToThisSong();
    setListenMode(true);
    return setListenTab(wantTab);
  }
  if (ui.state === 'drill'){
    if (typeof exitDrill === 'function') exitDrill();
    ui.listenMode = true; $('app').classList.add('listenMode');
    setState('ready');
    return setListenMode(true);
  }
  if (ui.state === 'empty' && ktv.song){
    ui.listenMode = true; $('app').classList.add('listenMode');
    setState('ready');
    return setListenMode(true);
  }
  // 已在統一三頁舞台時，點頂列「聽歌」永遠維持在舞台內（絕不倒退回舊版版面）
  return setListenMode(true);
}
function setLmQueueFolded(on, opts){
  opts = opts || {};
  ui.lmQueueFolded = !!on;
  if (!opts.noSave) sset('sing-lm-q-folded', ui.lmQueueFolded);
  const app = $('app');
  if (app) app.classList.toggle('lmQueueFolded', ui.lmQueueFolded);
  if (isListenSplitView()){
    const side = ui.listenSideTab === 'recent' ? 'recent' : 'queue';
    const isQ = !ui.lmQueueFolded && side === 'queue';
    const isR = !ui.lmQueueFolded && side === 'recent';
    if ($('lmTabQueue')){ $('lmTabQueue').classList.toggle('on', isQ); $('lmTabQueue').setAttribute('aria-selected', isQ ? 'true' : 'false'); $('lmTabQueue').title = isQ ? '再次點擊收合待播歌單' : '展開待播歌單'; }
    if ($('lmTabRecent')){ $('lmTabRecent').classList.toggle('on', isR); $('lmTabRecent').setAttribute('aria-selected', isR ? 'true' : 'false'); $('lmTabRecent').title = isR ? '再次點擊收合最近播放' : '展開最近播放'; }
    if (isQ && $('lmQueuePanel') && !$('lmQueuePanel').children.length) renderListenQueue();
    if (isQ) lmQueueScrollToCur();
    if (isR && $('lmRecentPanel') && !$('lmRecentPanel').children.length) renderListenRecent();
  }
  requestAnimationFrame(() => {
    if (typeof PerfSched !== 'undefined' && PerfSched.wake) PerfSched.wake(true);
    if (typeof drawLane === 'function') drawLane(performance.now());
    if (ui.lmShowVideo && typeof syncListenMvPos === 'function') syncListenMvPos();
  });
}
if ($('listenModeBtn')) $('listenModeBtn').addEventListener('click', toggleListenMode);
if ($('plToListenBtn')) $('plToListenBtn').addEventListener('click', () => {
  if (ktv.song){
    toggleListenMode();
  } else {
    toast('先點一首歌就能進入聽歌模式', 1800, 'now');
  }
});
if ($('lmRecStart')) $('lmRecStart').addEventListener('click', () => beginTake(!ktv.videoId, { stayHere: true }));
if ($('lmRecStop')) $('lmRecStop').addEventListener('click', () => endTake({ showReview: true }));
if ($('lmRecCancel')) $('lmRecCancel').addEventListener('click', () => cancelTake());
if ($('lmSingMicBtn')) $('lmSingMicBtn').addEventListener('click', () => { if (st.started) stopMic(); else start(); });
if ($('lmSingStart')) $('lmSingStart').addEventListener('click', () => beginTake(!ktv.videoId, { stayHere: true }));
if ($('lmSingFromStart')) $('lmSingFromStart').addEventListener('click', () => {
  if (ktv.rec && ui.state === 'singing') restartTakeFromStart();
  else beginTake(!ktv.videoId, { fromStart: true, stayHere: true });
});
if ($('lmSingDrillBtn')) $('lmSingDrillBtn').addEventListener('click', () => {
  if (typeof enterDrill === 'function') enterDrill(Math.max(0, ktv.i));
});
if ($('lmSingReviewBtn')) $('lmSingReviewBtn').addEventListener('click', () => {
  if (typeof openCurrentTakeReview === 'function') openCurrentTakeReview();
});
if ($('lmSingMelBtn')) $('lmSingMelBtn').addEventListener('click', e => {
  e.stopPropagation();
  const mc = $('melChip');
  if (mc && typeof mc.onclick === 'function') mc.onclick(e);
});
if ($('lmSingFitBtn')) $('lmSingFitBtn').addEventListener('click', e => {
  e.stopPropagation();
  const fc = $('fitChip');
  if (fc && typeof fc.onclick === 'function') fc.onclick(e);
});
if ($('lmSingStop')) $('lmSingStop').addEventListener('click', () => endTake({ showReview: true }));
if ($('lmSingPause')) $('lmSingPause').addEventListener('click', () => {
  if (ktv.rec && ui.state === 'singing'){
    if (ktv.paused) takeResume(false); else takePause();
    syncListenPlayerUI();
  }
});
if ($('lmSingCancel')) $('lmSingCancel').addEventListener('click', () => cancelTake());
function lmTogglePlay(){
  if (ktv.rec && ui.state === 'singing'){
    if (ktv.paused) takeResume(false); else takePause();
  } else {
    pipTogglePlay();
  }
  setTimeout(() => {
    if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
    if (typeof syncRailCtrl === 'function') syncRailCtrl();
  }, 60);
}
if ($('lmPlayBtn')) $('lmPlayBtn').addEventListener('click', lmTogglePlay);
if ($('lmDisc')) $('lmDisc').addEventListener('click', lmTogglePlay);
if ($('lmPrevBtn')) $('lmPrevBtn').addEventListener('click', () => listenStepSong(-1, true));
if ($('lmNextBtn')) $('lmNextBtn').addEventListener('click', () => listenStepSong(1, true));
if ($('lmShuffleBtn')) $('lmShuffleBtn').addEventListener('click', toggleListenShuffle);
if ($('lmRepeatBtn')) $('lmRepeatBtn').addEventListener('click', cycleListenRepeat);
if ($('lmFavBtn')) $('lmFavBtn').addEventListener('click', toggleFav);
function isLmFocusSupported(){
  return window.innerWidth >= 1080 && window.innerWidth > window.innerHeight;
}
function isLmFocusTabAllowed(){
  const app = $('app');
  return !!(isListenActive() && (ui.listenSingTab || (app && app.classList.contains('gtrListenOn'))));
}
function ensureLmFocusBtn(){
  const tabs = $('lmTabs');
  if (!tabs) return null;
  let btn = $('lmFocusBtn');
  if (!btn){
    btn = document.createElement('button');
    btn.id = 'lmFocusBtn';
    btn.type = 'button';
    btn.className = 'lmFocusBtn';
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg><span>專注</span>';
    btn.title = '一鍵切換專注大舞台（縮窄左右欄、放大練唱／吉他譜，快捷鍵 F）';
    btn.addEventListener('click', () => setLmFocusStage(!ui.lmFocusStage));
    tabs.appendChild(btn);
  }
  return btn;
}
function syncLmFocusUI(){
  const btn = ensureLmFocusBtn();
  const app = $('app');
  const allowed = isLmFocusTabAllowed();
  if (ui.lmFocusStage && !allowed) ui.lmFocusStage = false;
  const active = !!(ui.lmFocusStage && isLmFocusSupported() && allowed);
  if (app) app.classList.toggle('lmFocusStage', active);
  if (btn){
    btn.classList.toggle('on', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.innerHTML = active
      ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg><span>還原</span>'
      : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg><span>專注</span>';
    btn.title = active ? '還原標準三欄舞台（快捷鍵 F 或 Esc）' : '一鍵切換專注大舞台（縮窄左右欄、放大練唱／吉他譜，快捷鍵 F）';
  }
}
function setLmFocusStage(on, opts){
  opts = opts || {};
  const want = !!on && isLmFocusSupported() && isLmFocusTabAllowed();
  const prev = !!ui.lmFocusStage;
  ui.lmFocusStage = want;
  if (want){
    if (ui.lmQueueFolded && typeof setLmQueueFolded === 'function') setLmQueueFolded(false);
    const qp = $('lmQueuePanel'), rp = $('lmRecentPanel');
    if (qp && !qp.hidden && !qp.querySelector('.lmQRow') && typeof renderListenQueue === 'function') renderListenQueue();
    if (rp && !rp.hidden && !rp.querySelector('.lmQRow') && typeof renderListenRecent === 'function') renderListenRecent();
  }
  syncLmFocusUI();
  if (want !== prev || !opts.silent){
    requestAnimationFrame(() => {
      if (typeof resizeLane === 'function') resizeLane();
      if (typeof drawLane === 'function') drawLane(performance.now());
      if (typeof syncListenMvPos === 'function') syncListenMvPos();
      if (typeof PerfSched !== 'undefined' && PerfSched.wake) PerfSched.wake(true);
      try { window.dispatchEvent(new Event('resize')); } catch(e){}
      requestAnimationFrame(() => {
        if (typeof resizeLane === 'function') resizeLane();
        if (typeof drawLane === 'function') drawLane(performance.now());
        if (typeof syncListenMvPos === 'function') syncListenMvPos();
      });
    });
  }
  if (!opts.silent && typeof toast === 'function'){
    toast(want ? '已開啟專注大舞台（按 F 或 Esc 還原）' : '已還原標準三欄舞台', 1500, 'now');
  }
  return want;
}
_onReady(() => {
  const app = $('app');
  if (!app || typeof MutationObserver === 'undefined') return;
  let prevGtr = app.classList.contains('gtrListenOn');
  let prevSing = app.classList.contains('lmSingOn');
  new MutationObserver(() => {
    const g = app.classList.contains('gtrListenOn');
    const s = app.classList.contains('lmSingOn');
    if (g === prevGtr && s === prevSing) return;
    prevGtr = g;
    prevSing = s;
    if (ui.lmFocusStage && !isLmFocusTabAllowed()){
      setLmFocusStage(false, { silent: true });
    } else {
      syncLmFocusUI();
    }
  }).observe(app, { attributes: true, attributeFilter: ['class'] });
});
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.isComposing) return;
  const uGate = $('uGate');
  if (uGate && !uGate.hidden) return;
  if (e.key === 'Escape'){
    if (ui.lmSingLoopOpen){
      e.preventDefault();
      setSingLoopPopOpen(false);
      return;
    }
    if (!ui.lmFocusStage || !isListenActive()) return;
    if (($('sug') && !$('sug').hidden)
      || ($('artistModal') && !$('artistModal').hidden)
      || ($('rangeModal') && !$('rangeModal').hidden)
      || ($('miniQueuePop') && !$('miniQueuePop').hidden)
      || ($('plRowMore') && !$('plRowMore').hidden)
      || ($('plSelPop') && !$('plSelPop').hidden)
      || (typeof floatOpen === 'function' && floatOpen())
      || ($('app') && ($('app').classList.contains('searchOpen') || $('app').classList.contains('lyOpen')))
      || ktv.rec
      || ui.lmQSrcPopOpen || ui.lmQFiltOpen || ui.lmQSearchOpen || ui.lmQSearch
      || ui.other
      || ui.state === 'drill'
      || document.querySelector('.gtrEditBar')) return;
    e.preventDefault();
    setLmFocusStage(false);
    return;
  }
  if ((e.key === 'f' || e.key === 'F') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey){
    const tag = (e.target && e.target.tagName) || '';
    const typing = tag === 'TEXTAREA' || tag === 'SELECT' || !!(e.target && e.target.isContentEditable) || (tag === 'INPUT' && !['range', 'checkbox', 'button'].includes(e.target.type));
    if (typing || ui.other || !isLmFocusTabAllowed() || !isLmFocusSupported()) return;
    if (($('artistModal') && !$('artistModal').hidden)
      || ($('rangeModal') && !$('rangeModal').hidden)
      || ($('miniQueuePop') && !$('miniQueuePop').hidden)
      || (typeof floatOpen === 'function' && floatOpen())
      || ($('app') && $('app').classList.contains('searchOpen'))) return;
    e.preventDefault();
    setLmFocusStage(!ui.lmFocusStage);
  }
}, true);
if ($('lmTabLyrics')) $('lmTabLyrics').addEventListener('click', () => setListenTab('lyrics'));
if ($('lmTabSing')) $('lmTabSing').addEventListener('click', () => setListenTab('sing'));
if ($('lmTabQueue')) $('lmTabQueue').addEventListener('click', () => {
  if (ui.lmFocusStage){
    setLmFocusStage(false, { silent: true });
    if (ui.lmQueueFolded) setLmQueueFolded(false);
    setListenTab('queue');
    return;
  }
  if (isListenSplitView() && !ui.lmQueueFolded && (ui.listenSideTab || 'queue') === 'queue'){
    setLmQueueFolded(true);
    return;
  }
  if (ui.lmQueueFolded) setLmQueueFolded(false);
  setListenTab('queue');
});
if ($('lmTabRecent')) $('lmTabRecent').addEventListener('click', () => {
  if (ui.lmFocusStage){
    setLmFocusStage(false, { silent: true });
    if (ui.lmQueueFolded) setLmQueueFolded(false);
    setListenTab('recent');
    return;
  }
  if (isListenSplitView() && !ui.lmQueueFolded && ui.listenSideTab === 'recent'){
    setLmQueueFolded(true);
    return;
  }
  if (ui.lmQueueFolded) setLmQueueFolded(false);
  setListenTab('recent');
});
if ($('homeShufBtn')) $('homeShufBtn').addEventListener('click', async () => {
  if ((!pl.data || !Array.isArray(pl.data.items) || !pl.data.items.length) && ktv.server && typeof ensureFavLoaded === 'function'){
    try { await ensureFavLoaded(); } catch(e){}
  }
  const cur = typeof getHomeCurrentItems === 'function' ? getHomeCurrentItems() : {items: []};
  let items = (cur && cur.items && cur.items.length) ? cur.items : [];
  let label = (cur && cur.label) || '隨機聽歌';
  if (!items.length){
    const q = typeof resolveListenQueue === 'function' ? resolveListenQueue() : {items: []};
    items = q.items || [];
    label = q.label || label;
  }
  if (!items.length){ toast('目前沒有可播放的歌曲，先到「探索」或搜尋一首歌吧', 2400, 'now'); return; }
  ui.quickQueue = { source: cur.source || 'playlist', label, items };
  ui.listenShuffle = true; sset('sing-listen-shuffle', true);
  const deck = syncShuffleDeck(items, computeQueueSig(ui.quickQueue), '', { forceReshuffle: true, forceFullCycle: true });
  const pick = deck[0] || items[0];
  ui.listenAutoPlay = true;
  switchToQuickItem(pick, { keepView: true });
});
if ($('miniArt')) $('miniArt').addEventListener('error', () => { $('miniArt').hidden = true; });
if ($('lmArt')) $('lmArt').addEventListener('error', () => { $('lmArt').hidden = true; });
if ($('listenLyrics')) $('listenLyrics').addEventListener('wheel', () => { lmScrollHold = performance.now() + 3500; }, { passive: true });
if ($('lmVol')) $('lmVol').addEventListener('input', e => commitVolShared(e.target.value));
function bindVolWheel(elTarget){
  if (!elTarget || elTarget._volWheelBound) return;
  elTarget._volWheelBound = true;
  elTarget.addEventListener('wheel', e => {
    if (!e || e.deltaY === 0) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 5 : -5;
    commitVolShared((Number(ktv.vol) || 0) + step);
  }, { passive: false });
}
bindVolWheel($('volRow'));
bindVolWheel($('lmVolWrap'));
bindVolWheel($('miniVolWrap'));
// 區域音量滾輪委派（僅掛載於指定容器，撤除 document 級 non-passive wheel 避免阻塞全站合成捲動）
function bindScopedVolWheel(root){
  if (!root || root._scopedVolWheelBound) return;
  root._scopedVolWheelBound = true;
  root.addEventListener('wheel', e => {
    if (!e || e.deltaY === 0 || e.defaultPrevented) return;
    const t = e.target;
    if (!t || typeof t.closest !== 'function') return;
    if (t.closest('#volRow, #lmVolWrap, #miniVolWrap')) return;
    let inp = (t.tagName === 'INPUT' && t.type === 'range') ? t : null;
    if (!inp) {
      const wrap = t.closest('.gtrVolWrap, .monRow, .mixRow');
      if (wrap) inp = wrap.querySelector('input[type="range"]');
    }
    if (!inp || inp.disabled) return;
    const id = String(inp.id || '');
    if (id === 'railSeek' || id === 'songSeek' || id === 'lmSeek' || id === 'tpAdjRng') return;
    const al = String(inp.getAttribute('aria-label') || '');
    const isVolSlider = (
      id === 'monVol' || id === 'micGainVol' || id === 'gtrAccompVol'
      || al.includes('音量')
      || !!inp.closest('.gtrVolWrap, .monRow, .mixRow')
    );
    if (!isVolSlider) return;
    e.preventDefault();
    const minV = isFinite(Number(inp.min)) && inp.min !== '' ? Number(inp.min) : 0;
    const maxV = isFinite(Number(inp.max)) && inp.max !== '' ? Number(inp.max) : 100;
    const rawStep = Number(inp.step);
    const step = (isFinite(rawStep) && rawStep >= 5) ? rawStep : ((maxV - minV) <= 2 ? 0.05 : 5);
    const curV = Number(inp.value);
    const nxtV = Math.max(minV, Math.min(maxV, (isFinite(curV) ? curV : minV) + (e.deltaY < 0 ? step : -step)));
    const rounded = step < 1 ? Math.round(nxtV * 100) / 100 : Math.round(nxtV);
    if (rounded === curV) return;
    inp.value = String(rounded);
    if (typeof paintRange === 'function') paintRange(inp);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }, { passive: false });
}
window.bindScopedVolWheel = bindScopedVolWheel;
bindScopedVolWheel($('drawer'));
bindScopedVolWheel($('mixPop'));
if (typeof paintRange === 'function'){
  paintRange($('kVol')); paintRange($('lmVol')); paintRange($('miniVol'));
  paintRange($('railSeek')); paintRange($('lmSeek'));
}
if ($('lmTuneBtn')) $('lmTuneBtn').addEventListener('click', () => {
  if (ui.listenSingTab){ if (window.innerWidth <= 700) ui.lmSingTuneOpenM = !ui.lmSingTuneOpenM; else ui.lmSingTuneDismissed = !ui.lmSingTuneDismissed; }
  else ui.lmTuneOpen = !ui.lmTuneOpen;
  syncListenPlayerUI();
});
if ($('lmSeek')){
  const sk = $('lmSeek');
  sk.addEventListener('input', () => {
    lmSeeking = true;
    const v = Math.max(0, Number(sk.value) || 0);
    if (typeof paintRange === 'function') paintRange(sk);
    if ($('lmCurTxt')) $('lmCurTxt').textContent = mmss(v) || '0:00';
    if (typeof updateMiniDockSeek === 'function') updateMiniDockSeek(v, ytDur());
  });
  sk.addEventListener('change', () => {
    const v = Math.max(0, Number(sk.value) || 0);
    lmSeeking = false;
    lmLastSeekMs = performance.now();
    if (typeof paintRange === 'function') paintRange(sk);
    if ($('lmCurTxt')) $('lmCurTxt').textContent = mmss(v) || '0:00';
    seekPlay(v, pipIsPlaying());
  });
  sk.addEventListener('pointerup', () => { setTimeout(() => { lmSeeking = false; }, 120); });
}
{
  const savedRep = sget('sing-listen-repeat', 'all');
  ui.listenRepeat = LM_REPEAT_MODES.includes(savedRep) ? savedRep : 'all';
  ui.listenShuffle = !!sget('sing-listen-shuffle', false);
  ui.listenMode = true;
  setLmQueueFolded(!!sget('sing-lm-q-folded', false), { noSave: true });
}
let _lmResizeRaf = 0;
window.addEventListener('resize', () => {
  if (_lmResizeRaf) return;
  _lmResizeRaf = requestAnimationFrame(() => {
    _lmResizeRaf = 0;
    updatePipBtn();
    if (typeof updateDlBtn === 'function') updateDlBtn();
    syncListenStage();
    if (typeof isListenActive === 'function' && isListenActive()){
      const app = $('app');
      if (app && !app.classList.contains('gtrListenOn')) setListenTab(ui.listenTab || 'lyrics');
    }
  });
});
updatePipBtn();
if (typeof updateDlBtn === 'function') updateDlBtn();
syncListenStage();

// =====================================================================
// 30 秒測我的音域（#rangeModal）與個人音域狀態
// =====================================================================
const RM_CIRC = 2 * Math.PI * 50;
const RM_MIN_MIDI = 38, RM_MAX_MIDI = 88;
const rm = {
  open: false,
  autoMic: false,
  step: 1,          // 1 = 低音, 2 = 高音, 3 = 完成
  low: null,
  high: null,
  comfortHigh: null,
  samples: [],      // [{t, m}]
  lastValidMidi: null,
  locked: false,
  saving: false,
  timer: 0,
  nextTimer: 0
};
function normUserRange(r){
  if (!r || typeof r !== 'object') return null;
  const rawLo = r.low != null ? r.low : r.lo;
  const rawHi = r.high != null ? r.high : r.hi;
  if (rawLo == null || rawLo === '' || rawHi == null || rawHi === '') return null;
  const low = Number(rawLo), high = Number(rawHi);
  if (!isFinite(low) || !isFinite(high) || low < 20 || low > 110 || high < 20 || high > 110 || high <= low) return null;
  const rawCh = r.comfort_high;
  const ch = (rawCh != null && rawCh !== '') ? Number(rawCh) : NaN;
  const rLo = Math.round(low), rHi = Math.round(high);
  return {
    low: rLo,
    high: rHi,
    comfort_high: (isFinite(ch) && ch >= rLo && ch <= rHi) ? Math.round(ch) : Math.max(rLo + 4, rHi - 2),
    source: r.source || 'measured',
    updated_at: r.updated_at || null
  };
}
function applyUserRange(r){
  ui.userRange = normUserRange(r);
  renderRangeEntry();
  if ($('plView') && !$('plView').hidden) renderPlDiffBar();
}
function renderRangeEntry(){
  const wrap = $('homeRangeWrap');
  if (!wrap) return;
  wrap.textContent = '';
  const r = ui.userRange;
  if (r && isNum(r.low) && isNum(r.comfort_high != null ? r.comfort_high : r.high)){
    const hi = r.comfort_high != null ? r.comfort_high : r.high;
    const info = el('div', '');
    info.id = 'homeRangeInfo';
    info.appendChild(document.createTextNode('舒適音域'));
    info.appendChild(el('span', 'hrVal', name(r.low) + '–' + name(hi)));
    info.appendChild(el('span', 'hrSep', '·'));
    const reBtn = el('button', 'hrRetest', '重測');
    reBtn.type = 'button';
    reBtn.title = '重新測量你的舒適音域（30 秒）';
    reBtn.onclick = () => openRangeModal();
    info.appendChild(reBtn);
    wrap.appendChild(info);
  } else {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'homeRangeBtn';
    b.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg><span>測我的音域（30 秒）</span>';
    b.appendChild(el('span', 'hrSub', '標出好唱／偏難的歌'));
    b.onclick = () => openRangeModal();
    wrap.appendChild(b);
  }
  if (typeof syncHomeRangeToggle === 'function') syncHomeRangeToggle();
}
async function loadUserRange(){
  const canFetch = ktv.server || /^https?:$/i.test(location.protocol || '');
  if (!canFetch) return null;
  try {
    const r = await fetch('/api/range', {cache: 'no-store'});
    if (!r.ok) return null;
    const j = await r.json();
    if (j && j.ok) applyUserRange(j.range || null);
    return ui.userRange;
  } catch(e){
    return null;
  }
}
async function saveUserRange(payload){
  const r = await plPost('/api/range', payload);
  if (r.ok && r.j && r.j.ok){
    applyUserRange(r.j.range || payload);
    // 立刻重新整理歌單與熱門榜的難易度標籤
    if (ktv.server || /^https?:$/i.test(location.protocol || '')){
      Promise.allSettled([
        plLoad(),
        loadCharts(true)
      ]);
    }
    return {ok: true, range: ui.userRange};
  }
  return {ok: false, error: (r.j && r.j.error) || '儲存音域失敗'};
}
function rmPitchPct(m){
  return Math.max(0, Math.min(100, ((m - RM_MIN_MIDI) / (RM_MAX_MIDI - RM_MIN_MIDI)) * 100));
}
function rmSetRing(frac, locked){
  const fg = $('rmRingFg'), wrap = $('rmRingWrap');
  const f = Math.max(0, Math.min(1, Number(frac) || 0));
  if (fg){
    fg.setAttribute('stroke-dasharray', RM_CIRC.toFixed(2));
    fg.setAttribute('stroke-dashoffset', (RM_CIRC * (1 - f)).toFixed(2));
  }
  if (wrap) wrap.classList.toggle('locked', !!locked);
}
function rmSyncStepUI(){
  const s = rm.step;
  const s1 = $('rmStep1'), s2 = $('rmStep2'), s3 = $('rmStep3');
  if (s1){ s1.className = 'rmStepChip' + (s === 1 ? ' on' : ' done'); }
  if (s2){ s2.className = 'rmStepChip' + (s === 2 ? ' on' : (s > 2 ? ' done' : '')); }
  if (s3){ s3.className = 'rmStepChip' + (s === 3 ? ' on done' : ''); }
  if ($('rmActivePane')) $('rmActivePane').hidden = (s === 3);
  if ($('rmDonePane')) $('rmDonePane').hidden = (s !== 3);

  const guide = $('rmGuide'), lRow = $('rmLockedRow'), lTxt = $('rmLockedTxt'), cBtn = $('rmConfirmBtn'), zEl = $('rmPitchZone');
  if (s === 1){
    if (guide) guide.innerHTML = '像平常聊天一樣，慢慢往下滑到<b>最低但不卡喉</b>的音，穩住約 1 秒';
    if (lRow) lRow.hidden = true;
    if (cBtn){ cBtn.textContent = '確認這個低音'; cBtn.disabled = (rm.lastValidMidi == null); }
    if (zEl){
      const p1 = rmPitchPct(38), p2 = rmPitchPct(67);
      zEl.style.left = p1 + '%';
      zEl.style.width = Math.max(4, p2 - p1) + '%';
    }
  } else if (s === 2){
    if (guide) guide.innerHTML = '用輕輕的「嗚（u）」從中音往上滑，停在<b>還沒擠喉嚨、不用硬喊</b>的最高音，穩住約 1 秒';
    if (lRow && lTxt){
      lRow.hidden = false;
      lTxt.textContent = '已鎖定最低音：' + (rm.low != null ? name(rm.low) : '–');
    }
    if (cBtn){ cBtn.textContent = '確認這個高音'; cBtn.disabled = (rm.lastValidMidi == null); }
    if (zEl){
      const minHi = (rm.low != null ? rm.low + 6 : 56);
      const p1 = rmPitchPct(minHi), p2 = rmPitchPct(84);
      zEl.style.left = p1 + '%';
      zEl.style.width = Math.max(4, p2 - p1) + '%';
    }
  } else if (s === 3){
    const lo = rm.low != null ? rm.low : 52;
    const ch = rm.comfortHigh != null ? rm.comfortHigh : Math.max(lo + 4, (rm.high || (lo + 12)) - 2);
    if ($('rmDoneRange')) $('rmDoneRange').textContent = name(lo) + ' – ' + name(ch);
    if ($('rmDoneSub')) $('rmDoneSub').textContent = rm.saving
      ? '正在儲存你的音域並更新全站歌曲難易度…'
      : '已自動扣除 2 半音緩衝，幫你標出全站好唱／適中／偏難的歌';
  }
}
function rmResetStep(step){
  clearTimeout(rm.nextTimer);
  rm.nextTimer = 0;
  rm.step = step;
  rm.samples = [];
  rm.lastValidMidi = null;
  rm.locked = false;
  if (step === 1){ rm.low = null; rm.high = null; rm.comfortHigh = null; }
  if (step === 2){ rm.high = null; rm.comfortHigh = null; }
  if ($('rmNote')) $('rmNote').textContent = '–';
  if ($('rmHoldTxt')){
    $('rmHoldTxt').textContent = '偵測中…發出聲音後穩住約 1 秒';
    $('rmHoldTxt').classList.remove('good');
  }
  if ($('rmPitchDot')) $('rmPitchDot').classList.remove('on');
  rmSetRing(0, false);
  rmSyncStepUI();
}
function rmLockMidi(lockedMidi){
  if (!rm.open || rm.locked) return;
  const m = Math.round(lockedMidi);
  rm.locked = true;
  rmSetRing(1, true);
  if ($('rmNote')) $('rmNote').textContent = name(m);
  if ($('rmConfirmBtn')) $('rmConfirmBtn').disabled = true;
  if (rm.step === 1){
    rm.low = m;
    if ($('rmHoldTxt')){
      $('rmHoldTxt').textContent = '已鎖定最低音 ' + name(m) + ' ✓，準備測高音…';
      $('rmHoldTxt').classList.add('good');
    }
    clearTimeout(rm.nextTimer);
    rm.nextTimer = setTimeout(() => {
      if (!rm.open) return;
      rmResetStep(2);
    }, 450);
  } else if (rm.step === 2){
    rm.high = m;
    rm.comfortHigh = Math.max((rm.low != null ? rm.low : 48) + 4, m - 2);
    if ($('rmHoldTxt')){
      $('rmHoldTxt').textContent = '已鎖定最高音 ' + name(m) + ' ✓，整理結果中…';
      $('rmHoldTxt').classList.add('good');
    }
    clearTimeout(rm.nextTimer);
    rm.nextTimer = setTimeout(() => {
      if (!rm.open) return;
      rmFinish();
    }, 350);
  }
}
async function rmFinish(){
  if (!rm.open) return;
  clearInterval(rm.timer);
  rm.timer = 0;
  rm.step = 3;
  rm.saving = true;
  rmSyncStepUI();
  const payload = {
    low: rm.low != null ? rm.low : 52,
    high: rm.high != null ? rm.high : 68,
    comfort_high: rm.comfortHigh != null ? rm.comfortHigh : Math.max((rm.low || 52) + 4, (rm.high || 68) - 2)
  };
  const res = await saveUserRange(payload);
  rm.saving = false;
  if (!rm.open) return;
  rmSyncStepUI();
  if (!res.ok){
    if ($('rmDoneSub')) $('rmDoneSub').textContent = '已測出你的音域，但暫時無法存到伺服器（' + (res.error || '請稍後再試') + '）';
  }
}
function rmTick(){
  if (!rm.open || rm.step === 3 || rm.locked) return;
  const m = st.midi;
  const now = performance.now();
  const dot = $('rmPitchDot'), noteEl = $('rmNote'), holdTxt = $('rmHoldTxt'), cBtn = $('rmConfirmBtn');
  if (m == null || !isFinite(m)){
    // 超過 220ms 沒聲音就清掉穩定樣本窗
    if (rm.samples.length && (now - rm.samples[rm.samples.length - 1].t) > 220){
      rm.samples = [];
      rmSetRing(0, false);
      if (holdTxt){ holdTxt.textContent = '偵測中…發出聲音後穩住約 1 秒'; holdTxt.classList.remove('good'); }
    }
    if (dot) dot.classList.remove('on');
    return;
  }
  if (noteEl) noteEl.textContent = name(m);
  if (dot){
    dot.style.left = rmPitchPct(m) + '%';
    dot.classList.add('on');
  }
  const minOk = rm.step === 1 ? 38 : ((rm.low != null ? rm.low : 48) + 6);
  const maxOk = rm.step === 1 ? 67 : 88;
  const inRange = m >= minOk && m <= maxOk;
  if (!inRange){
    rm.samples = [];
    rmSetRing(0, false);
    if (holdTxt){
      holdTxt.classList.remove('good');
      holdTxt.textContent = rm.step === 1
        ? (m > maxOk ? '音還偏高，再慢慢往下滑一點' : '超出常見低音範圍，放輕鬆唱自然低音')
        : (m < minOk ? ('再往上滑一點（需高於低音 ' + name(rm.low) + ' 至少 6 半音）') : '太高了，用輕鬆的最高音就好');
    }
    return;
  }
  rm.lastValidMidi = m;
  if (cBtn) cBtn.disabled = false;
  rm.samples.push({t: now, m});
  // 只保留最近 600ms
  const cutoff = now - 600;
  while (rm.samples.length && rm.samples[0].t < cutoff) rm.samples.shift();
  // 從最新往前找波幅 <= 1.2 半音的最長連續穩定區段
  let mn = m, mx = m, stableStart = now;
  const stableVals = [];
  for (let i = rm.samples.length - 1; i >= 0; i--){
    const v = rm.samples[i].m;
    const nMin = Math.min(mn, v), nMax = Math.max(mx, v);
    if (nMax - nMin <= 1.2){
      mn = nMin; mx = nMax;
      stableStart = rm.samples[i].t;
      stableVals.push(v);
    } else break;
  }
  const dur = now - stableStart;
  const needMs = 400;
  const frac = Math.min(1, dur / needMs);
  rmSetRing(frac, false);
  if (holdTxt){
    holdTxt.classList.toggle('good', frac >= 0.4);
    holdTxt.textContent = frac >= 0.4 ? ('穩住 ' + name(m) + ' 中…') : ('偵測到 ' + name(m) + '，再穩住一下');
  }
  if (dur >= needMs && stableVals.length >= 3){
    stableVals.sort((a, b) => a - b);
    const med = stableVals[Math.floor(stableVals.length / 2)];
    rmLockMidi(med);
  }
}
function rmConfirmCurrent(){
  if (!rm.open || rm.locked || rm.step === 3) return;
  if (rm.lastValidMidi == null) return;
  rmLockMidi(rm.lastValidMidi);
}
async function openRangeModal(){
  const modal = $('rangeModal');
  if (!modal) return;
  closeFloats();
  rm.open = true;
  rm.autoMic = !st.started;
  modal.hidden = false;
  rmResetStep(1);
  if ($('rmMicWarn')) $('rmMicWarn').hidden = true;
  clearInterval(rm.timer);
  rm.timer = setInterval(rmTick, 50);
  if (!st.started){
    const ok = await start();
    if (!rm.open){
      if (ok && rm.autoMic && !ktv.rec && ui.state !== 'singing' && typeof stopMic === 'function') stopMic({ silent: true });
      rm.autoMic = false;
      return;
    }
    if (!ok && $('rmMicWarn')) $('rmMicWarn').hidden = false;
  }
}
function closeRangeModal(){
  clearInterval(rm.timer);
  clearTimeout(rm.nextTimer);
  rm.timer = 0;
  rm.nextTimer = 0;
  rm.open = false;
  rm.samples = [];
  rm.lastValidMidi = null;
  rm.locked = false;
  rm.saving = false;
  if ($('rangeModal')) $('rangeModal').hidden = true;
  const shouldRelease = rm.autoMic;
  rm.autoMic = false;
  if (shouldRelease && st.started && !ktv.rec && ui.state !== 'singing' && typeof stopMic === 'function'){
    stopMic({ silent: true });
  }
}
if ($('rangeClose')) $('rangeClose').addEventListener('click', closeRangeModal);
if ($('rangeModal')) $('rangeModal').addEventListener('click', e => { if (e.target === $('rangeModal')) closeRangeModal(); });
if ($('rmConfirmBtn')) $('rmConfirmBtn').addEventListener('click', rmConfirmCurrent);
if ($('rmRetryBtn')) $('rmRetryBtn').addEventListener('click', () => rmResetStep(rm.step === 2 ? 2 : 1));
if ($('rmBackStepBtn')) $('rmBackStepBtn').addEventListener('click', () => rmResetStep(1));
if ($('rmDoneClose')) $('rmDoneClose').addEventListener('click', closeRangeModal);
if ($('rmDoneAgain')) $('rmDoneAgain').addEventListener('click', () => {
  rmResetStep(1);
  clearInterval(rm.timer);
  rm.timer = setInterval(rmTick, 50);
});
if ($('rmMicRetry')) $('rmMicRetry').addEventListener('click', async () => {
  if (!st.started) rm.autoMic = true;
  const ok = await start();
  if (!rm.open){
    if (ok && rm.autoMic && !ktv.rec && ui.state !== 'singing' && typeof stopMic === 'function') stopMic({ silent: true });
    rm.autoMic = false;
    return;
  }
  if (ok && $('rmMicWarn')) $('rmMicWarn').hidden = true;
});
_onReady(() => {
  renderRangeEntry();
  bootPing(0);
});
window.__sing = {focusCue, bigCueLine, onsetNoteAt, onsetNoteOk, onsetTrack, slideCue, sameNote, ktv, st, ui, setState, diagnoseLine, liveSummary, renderReview, setMelody, evalPass, onsetTarget, frameInfo, cleanSync, songToRec, pickVersion, buildXSync, uploadHeaders, renderTeacher, renderRefCard, setFocusFrom, drawHistChart, renderHistList, lineOfT, ktvFrame, onLineClick, showLineCard, lineMeta, openPast, renderKtv, edges, renderMyVoice, drawMyVoice, renderTrash, laneRangeOf, drillRange, pickWorkLines, notScored, myVoiceText, myVoiceAddedTxt, takePause, takeResume, recSecs, drillPause, clearLiveCues, floatOpen, workLines, renderCaps, wordMk, origSlideAt, lineHasNotes, setLineMeta, lineSilent, lineUnsure, renderSyncWarn, goPickSong, placeSearch, setLyDrawer, openMelPanel, openPop, toast, flushToasts, showMicErr, histTipAt, updTechLegend, drawLane,
  workList, takeUnreliable, lineLearned, onsetStart, onsetLanding, onsetTarget0, leakJudge, drillLogRound, flushDrillQ, loadTeachData, setFit, setDmap, todayLine, mapLine, refreshHome, renderRetestBtn, startRetest, renderDrillMap, monitorSet, monitor, rememberRecent, practiceSong, keyHints, noKeys, drillPassEnd, drillPhaseStart, onsetJudge, onsetFrame, leakTick, renderTransport, ncTxt, refNote, transposeLine, coachGray, failTxt, maybeLeak, onsetTxt, scoreYtResults, pickFallbackYt, pickLaneLabels, beginTake, showPlayMusicBtn, hidePlayMusicBtn, speakerDefault, speakerOn, setSpeakerMode, lineCard, calcSugRect, sugPos, setSearchOpen, ktvSearch, placeLyView, updCdDeck,
  pl, syncFavVidsFromPlaylist, ensureFavLoaded, renderFavBtn, toggleFav, resolveQuickQueue, stepQuickQueue, quickSwitchSong, appendQuickNav, normChartItems, pickChartTab, loadCharts, renderCharts,
  plAllLists, plSortedLists, plCustomLists, plMemberLists, plArtistStats, plFilterByArtist, plFilterByDiff, diffBadgeEl, diffBadgeTitle, openFavCatPop, renderFavCatPop, renderPl, renderPlDiffBar, plCategoryAction, plAssignSong, plReorderList, setSharedPlFilter, resolveListenQueue,
  cancelTake, backToThisSong, buildReportPayload, openReportBox, submitReport, isIOSDevice, appendSpeakerToggle, introFirstStart, updateSkipIntroBtn, skipIntro, pickBetterDurationAlt, renderMelBuildCard,
  canPipLyrics, togglePipLyrics, syncPipLyrics,
  setListenMode, toggleListenMode, cycleListenRepeat, renderListenLyrics, toggleListenShuffle, listenStepSong, syncListenStage, renderListenQueue, syncListenLyLoopUI, setLmFocusStage,
  rm, applyUserRange, loadUserRange, saveUserRange, renderRangeEntry, openRangeModal, closeRangeModal, rmResetStep, rmTick, rmLockMidi, rmConfirmCurrent};   // for testing
// 多使用者：換人／登出前要知道是不是正在唱、先把單句紀錄送完
window.__singHooks = {busy: () => !!ktv.rec || ui.state === 'singing', flush: flushDrillQ, toast};

// 全站 YouTube 封面縮圖破圖自動降級（hq/maxres -> mqdefault -> 極簡黑膠預設圖）
const _FALLBACK_VINYL_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#141720"/><circle cx="60" cy="60" r="42" fill="#1b1f2b" stroke="#2b3142" stroke-width="2"/><circle cx="60" cy="60" r="14" fill="#2b3142"/><circle cx="60" cy="60" r="5" fill="#0d0f15"/></svg>');
document.addEventListener('error', e => {
  const img = e && e.target;
  if (!img || img.tagName !== 'IMG') return;
  const src = img.getAttribute('src') || img.src || '';
  if (img.dataset.fb === 'svg' || !src.includes('i.ytimg.com')) return;
  if (img.dataset.fb !== 'mq' && /\/(?:hq|sd|maxres)default\.jpg/i.test(src)){
    img.dataset.fb = 'mq';
    img.src = src.replace(/\/(?:hq|sd|maxres)default\.jpg/i, '/mqdefault.jpg');
    return;
  }
  img.dataset.fb = 'svg';
  img.src = _FALLBACK_VINYL_SVG;
}, true);

(async () => {
  await window.__singReady;
  window.__singBooted = true;
  for (const fn of window.__singTasks) fn();
})();
