'use strict';
window.__singTasks = window.__singTasks || [];
function _onReady(fn){ if (window.__singBooted) fn(); else window.__singTasks.push(fn); }

// =====================================================================
// basics
// =====================================================================
const NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const SOLF = {0:'Do',2:'Re',4:'Mi',5:'Fa',7:'Sol',9:'La',11:'Si'};
const MAJOR = [0,2,4,5,7,9,11];
const KS_MAJ = [6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
const KS_MIN = [6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
const SONG_KEYS = { '背叛': 11, 'loveuu': 2 };
const SONG_RANGES = { '背叛': [51, 68], 'loveuu': [45, 68] };
const PRESETS = { w1:{key:11, low:59, high:63}, w2:{key:11, low:58, high:66}, song:{key:11, low:54, high:66} };
const TEST_NOTES = [59, 63, 61, 64, 59];
const NOREF_TOL = 30;     // with no reference melody, ±50 around any scale note is green ~58% of the time even for random singing
const NOREF_NOTE = '（只看有沒有站穩，還看不出旋律對不對）';
const $ = id => document.getElementById(id);
const name = m => NAMES[((Math.round(m)%12)+12)%12] + (Math.floor(Math.round(m)/12)-1);
const m2f = m => 440*Math.pow(2,(m-69)/12);
const f2m = f => 69 + 12*Math.log2(f/440);
const mod12 = x => ((x%12)+12)%12;
const mmss = s => (s==null||!isFinite(s)) ? '' : Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const norm = s => String(s||'').toLowerCase().replace(/\s+/g,'');
// 百分比取整跟小幫手（analyze.pct：Python round＝0.5 取偶數、99.5% 不顯示成 100%）一模一樣，大字和詳細數字才不會 63% vs 62%
const pyRound = x => { const f = Math.floor(x), d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); };
const pctTxt = v => { if (v == null) return '–'; let p = pyRound(v * 100); if (p >= 100 && v < 1) p = 99; if (p <= 0 && v > 0) p = 1; return p + '%'; };
const isNum = v => typeof v === 'number' && isFinite(v);
const ymd = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today = ymd(new Date());
function el(tag, cls, text){ const e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
// 每格都會跑到的地方用這兩個：內容真的變了才寫進畫面（寫一樣的值，瀏覽器照樣要重算）
function setTxt(node, t){ if (node.textContent !== t) node.textContent = t; }
function setCls(node, cls){ if (node.className !== cls) node.className = cls; }
// 由小到大的時間 T 裡，最後一個 ≤ t 的位置（都比 t 晚＝-1）。「現在唱到第幾句／第幾拍」全站都用它
function lastLE(T, t){ let lo = 0, hi = T.length; while (lo < hi){ const m = (lo + hi) >> 1; if (T[m] <= t) lo = m + 1; else hi = m; } return lo - 1; }
// 滑鼠滾輪滾一格，瀏覽器可能一次跳 100 多 px（看系統設定）；連續滾就變成一秒十幾個位置，看起來像掉格又糊。
// 這裡改成滑過去：臨界阻尼彈簧，速度連續、不過頭、跟螢幕更新率無關。總距離跟原本一樣。觸控板本來就連續，不接手。
const GLIDE_W = 18;   // 越大越跟手、越小越滑；18 ＝ 約 0.1 秒走一半、0.3 秒到位
function glideWheel(box){
  let pos = 0, goal = 0, vel = 0, last = 0, on = false;
  const step = now => {
    // 別的程式或拖捲軸改了位置：放手
    if (Math.abs(box.scrollTop - pos) > 2){ on = false; return; }
    goal = Math.min(goal, box.scrollHeight - box.clientHeight);
    const dt = Math.max(0, now - last) / 1000, d = pos - goal, k = vel + GLIDE_W * d, e = Math.exp(-GLIDE_W * dt);
    last = now; pos = goal + (d + k * dt) * e; vel = (vel - GLIDE_W * k * dt) * e;
    if (Math.abs(pos - goal) < 0.5 && Math.abs(vel) < 20){ pos = goal; on = false; }
    box.scrollTop = Math.round(pos * devicePixelRatio) / devicePixelRatio;   // 對齊螢幕像素，滑動中字和封面才不會糊
    if (on) requestAnimationFrame(step);
  };
  box.addEventListener('wheel', e => {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || e.deltaX || !e.deltaY || e.wheelDeltaY % 120) return;
    for (let n = e.target; n !== box; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return;   // 裡面還有自己會捲的小框
    const max = box.scrollHeight - box.clientHeight;
    if (!on || Math.abs(box.scrollTop - pos) > 2){ pos = goal = box.scrollTop; vel = 0; }
    if ((goal - pos) * e.deltaY < 0) goal = pos;   // 反方向滾：馬上回頭，不先滑完
    const to = Math.max(0, Math.min(max, goal + e.deltaY));
    if (to === goal && !on) return;   // 已經到頂／到底
    e.preventDefault(); goal = to;
    if (!on){ on = true; last = performance.now(); requestAnimationFrame(step); }
  }, { passive: false });
}
function btn(text, fn, cls){ const b = el('button', cls||null, text); b.onclick = fn; return b; }
const ICO = window.__singIco;
function ibtn(ic, text, fn, cls, after){ const b = btn('', fn, cls); return ICO.set(b, ic, text, after); }
const UK = k => (window.__singUser && window.__singUser.key) ? window.__singUser.key(k) : k;   // 個人的鍵加 u:<id>: 前綴（共用的不加）
function sget(k, d){ try{ const v = localStorage.getItem(UK(k)); return v ? JSON.parse(v) : d; }catch(e){ return d; } }
function sset(k, v){ try{ localStorage.setItem(UK(k), JSON.stringify(v)); }catch(e){} }
let toastT = 0; const toastQ = [];
// E2：錯誤＝紅框、要自己按 ✕ 關（不會自己消失）；唱歌中一律不跳，存起來唱完再說（kind 'now'＝馬上說，例如回應你剛按的東西）
const TOAST_ERR = /失敗|錯誤|不能播放|打不開|被封鎖|不支援|沒有回應|讀不到|沒加成功|沒辦法分析/;
function toast(msg, ms, kind){
  const err = kind === 'err' || (kind !== 'info' && kind !== 'now' && TOAST_ERR.test(String(msg)));
  if (kind !== 'now' && typeof ui !== 'undefined' && ui.state === 'singing'){ toastQ.push([msg, ms, err ? 'err' : 'info']); if (toastQ.length > 3) toastQ.shift(); return; }
  const t = $('toast'); t.textContent = ''; t.className = err ? 'err' : ''; delete t.dataset.ytErr;
  t.appendChild(el('span', null, msg));
  t.onclick = () => { clearTimeout(toastT); t.hidden = true; };   // 點橫幅任一處都能立刻關掉
  clearTimeout(toastT);
  if (err){ const x = btn('✕', e => { e.stopPropagation(); clearTimeout(toastT); t.hidden = true; }); x.className = 'tclose'; x.title = '關掉'; x.setAttribute('aria-label', '關掉'); t.appendChild(x); }
  t.hidden = false;
  if (!err){
    const busyMsg = /^🔍|搜尋中|搜尋伴奏|載入歌詞中|載入中/.test(String(msg));
    const dur = busyMsg ? Math.min(ms || 6000, 6000) : Math.min(ms || 1800, 1800);
    toastT = setTimeout(()=>{ t.hidden = true; }, dur);
  }
}
function flushToasts(){ if (!toastQ.length) return; const q = toastQ.splice(0); const e = q.find(x => x[2] === 'err'); const last = e || q[q.length - 1]; toast(last[0], last[1], last[2] === 'err' ? 'err' : 'info'); }
// 麥克風開不了：留一段不會消失的說明＋「再試一次」（不是跳一下就不見的提示）
function showMicErr(text, retry){
  const b = $('micErr'); if (!b) return;
  if (!text){ b.hidden = true; return; }
  b.textContent = ''; b.appendChild(ICO.set(el('span'), 'mic', text));
  b.appendChild(btn('再試一次', retry || (() => start())));
  const x = btn('✕', () => { b.hidden = true; }, 'tclose'); x.title = '關掉'; x.setAttribute('aria-label', '關掉這個提示'); b.appendChild(x);   // 新手 12-04：紅框要能關
  b.hidden = false;
}
// E5（RE3 N1）：麥克風音軌還活著嗎（純函式；拔掉麥克風、藍牙斷線時音軌會變 ended）
function micTrackLive(stream){
  const tr = stream && stream.getAudioTracks ? stream.getAudioTracks() : [];
  return tr.length > 0 && tr.some(t => t && t.readyState === 'live');
}
// 關掉舊的麥克風重開一次（跟切外放模式一樣的做法）
async function reopenMic(){
  if (st.stream) stopTracks(st.stream.getTracks());
  for (const n of ['srcNode', 'hpNode', 'lpNode', 'analyser', 'micGain', 'recComp', 'recDest']){
    try { if (st[n] && st[n].disconnect) st[n].disconnect(); } catch(e){}
    st[n] = null;
  }
  st.started = false; st.stream = null; startP = null; st.smooth.length = 0; st.missFrames = 0;
  return await start();
}
function micGainVal(){
  const v = Number(sget('sing-mic-gain', 100));
  return isFinite(v) ? Math.max(50, Math.min(200, Math.round(v))) : 100;
}
function applyMicGain(pct){
  const v = Math.max(50, Math.min(200, Math.round(Number(pct) || 100)));
  sset('sing-mic-gain', v);
  if (st.micGain && st.ctx){
    try { st.micGain.gain.setTargetAtTime(v / 100, st.ctx.currentTime, 0.02); } catch(e){ st.micGain.gain.value = v / 100; }
  }
  const inp = $('micGainVol'), txt = $('micGainTxt');
  if (inp && String(inp.value) !== String(v)) inp.value = String(v);
  if (txt) txt.textContent = v + '%';
  return v;
}
function micRecStream(){
  return (st.recDest && st.recDest.stream) ? st.recDest.stream : st.stream;
}
function cssVar(n){ return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
function stopTracks(tr){ if (tr) tr.forEach(t => { try { t.stop(); } catch(e){} }); }

// =====================================================================
// engine state
// =====================================================================
const st = { mode:'ktv', key:11, keyKnown:true, keyAuto:false, low:59, high:63, order:'scale', tol:50, hold:2, vol:0.16,
  target:null, seqIdx:0, win:[], silentSince:0, hitStart:0, hits:0, hitTimes:[],
  started:false, startTs:0, trace:[], ctx:null, analyser:null, stream:null, buf:null, smooth:[], disp:null, midi:null,
  mutedUntil:0, test:null, run:null, silentEdge:0, onOk:0, onN:0, offOk:0, offN:0,
  pc:new Float64Array(12), pcN:0, frame:0 };
const ui = { state:'empty', other:false, backTo:'', showCents:false, wordLabels:true, showTech:false, showPurple:false, edgeT:0, octSince:0, octSign:0, offSince:0, micSecs:0, restShown:false,
  lat: 0.12,            // seconds between the music the user hears and the pitch the page measures (output + mic + analysis)
  pendingVerdict:null,
  favVids: new Set(), favLoaded: false, favBusy: false,
  userRange: null, plDiffFilter: '',
  quickQueue: null,
  melCardDismissed: null,
  listenMode: false, listenRepeat: 'all', listenShuffle: false, listenTab: 'lyrics', listenAutoPlay: false,
  klineMode: false,
  homeTab: '', homeTabManual: false, homeRecentExpanded: false,
  charts: {data: null, tab: 'hot', lang: 'mix_all', langCache: {}, langLoading: '', expanded: false, loadedAt: 0, loading: false, retries: 0, retryTimer: 0, err: ''} };
const ktv = { server:/^https?:$/i.test(location.protocol || ''), player:null, ready:false, videoId:null, videoDur:null, song:'', artist:'', mode:'orig', uiMode:'orig', results:[],
  lines:[], times:null, words:null, lyricsId:null, i:-1, sing:-1, offset:0, playing:false, rate:1,
  stats:[], wstats:[], lt:null, ltPerf:0, pin:null, stop:null, seeking:null, hold:null,
  rec:null, chunks:[], recT0:0, sync:[], lastSync:0, solo:false, ending:false, take:null, live:null, lastOut:null, takeSeq:0,
  beginning:false, loading:false, loadSeq:0,
  badYtIds: new Set(), ytAutoTry:0, ytAutoSeq:0, ytStateCode:-1,
  lastPause:0, singStart:0, armed:false, spans:null, hist:[], histStart:null, songLabels:null, focusText:'',
  laneLo:48, laneHi:69, pts:[], melody:null, melLines:null, pendingMelody:null, melShift:0, audioCached:false, pendingAutoSync:null, syncBusy:false, capture:null, quick:false, noCap:false,
  drill:null, drillLog:{}, vol:80, session:null, bothPending:false, voicePending:null, voiceSync:null };

// =====================================================================
// key / scale
// =====================================================================
const inScale = m => !st.keyKnown || MAJOR.includes(mod12(Math.round(m) - st.key));
const solf = m => st.keyKnown ? (SOLF[mod12(Math.round(m) - st.key)] || '') : '';
const label = m => (solf(m) || name(m));
function setKey(k, auto){
  st.keyAuto = !!auto;
  if (k == null){ st.keyKnown = false; st.pc.fill(0); st.pcN = 0; }
  else { st.key = k; st.keyKnown = true; }
  $('keySel').value = st.keyAuto ? 'auto' : String(st.key);
  keyInfo();
}
function keyInfo(){
  $('kKeyInfo').textContent = st.keyKnown ? ('現在用 '+NAMES[st.key]+' 大調判斷' + (st.keyAuto ? '（從你唱的音自動判斷）' : '')) : '還在聽你唱，自動判斷調…';
  renderTitle();
}
function estimateKey(){
  if (!st.keyAuto || st.pcN < 600) return;
  let best=null;
  for (let t=0;t<12;t++) for (const [prof,minor] of [[KS_MAJ,false],[KS_MIN,true]]){
    const x = Array.from({length:12},(_,i)=>prof[mod12(i-t)]);
    const mx = x.reduce((a,b)=>a+b)/12, my = Array.from(st.pc).reduce((a,b)=>a+b)/12;
    let num=0, dx=0, dy=0; for (let i=0;i<12;i++){ num+=(x[i]-mx)*(st.pc[i]-my); dx+=(x[i]-mx)**2; dy+=(st.pc[i]-my)**2; }
    const r = num/Math.sqrt(dx*dy||1);
    if (!best || r>best.r) best={r, tonic: minor ? mod12(t+3) : t};
  }
  if (best && (!st.keyKnown || best.tonic !== st.key)){ st.key = best.tonic; st.keyKnown = true; keyInfo(); }
}
function fillSelects(){
  const k = $('keySel'); k.innerHTML='';
  const oa=document.createElement('option'); oa.value='auto'; oa.textContent='自動判斷（看你唱的音）'; k.appendChild(oa);
  NAMES.forEach((n,i)=>{ const o=document.createElement('option'); o.value=i; o.textContent=n+' 大調'; k.appendChild(o); });
  for (const id of ['lowSel','highSel']) { const s=$(id); s.innerHTML='';
    for (let m=40; m<=79; m++){ const o=document.createElement('option'); o.value=m; o.textContent=name(m); s.appendChild(o); } }
  $('lowSel').value = st.low; $('highSel').value = st.high;
  setKey(11, false);
}

// =====================================================================
// pitch matching / test (in the ⋯ menu)
// =====================================================================
function applyPreset(p){
  if (PRESETS[p]){ st.low = PRESETS[p].low; st.high = PRESETS[p].high; setKey(PRESETS[p].key, false); }
  $('lowSel').value = st.low; $('highSel').value = st.high;
  st.seqIdx = 0; if (st.mode==='match') newTarget(false);
}
function scaleNotes(){ const a=[]; for(let m=st.low;m<=st.high;m++) if(inScale(m)) a.push(m); return a; }
function sequence(){ const n = scaleNotes(); return n.length<2 ? n : n.concat(n.slice(1,-1).reverse()); }
function newTarget(play=true){
  const notes = scaleNotes();
  if (st.mode==='ktv' || !notes.length){ st.target=null; renderTarget(); return; }
  if (st.order==='scale'){ const seq=sequence(); st.target = seq[st.seqIdx % seq.length]; st.seqIdx++; }
  else { let t; do { t = notes[Math.floor(Math.random()*notes.length)]; } while (notes.length>1 && t===st.target); st.target=t; }
  st.win=[]; st.hitStart=performance.now(); renderTarget();
  if (play) playTone(st.target, 1.6);
}
function tolNow(){ return st.mode==='test' ? 50 : st.tol; }
function holdNow(){ return st.mode==='test' ? 1.5 : (st.hold===4 ? 4*60/66 : st.hold); }
function renderTarget(){
  $('targetRow').hidden = (st.mode==='ktv');
  $('targetName').textContent = st.target!=null ? name(st.target) : '–';
  $('targetSolf').textContent = st.target!=null ? solf(st.target) : '';
  $('holdBar').style.width='0%';
  const tol = tolNow(); $('zone').style.left = (50 - tol/2)+'%'; $('zone').style.width = tol+'%';
  $('tolNow').textContent = '綠色區：±'+tol+' 音分，要穩住 '+holdNow().toFixed(1).replace('.0','')+' 秒';
}

// =====================================================================
// audio out, mic, pitch detection
// =====================================================================
function ensureCtx(){ if(!st.ctx){ const AC = window.AudioContext||window.webkitAudioContext; try { st.ctx = new AC({latencyHint: 'interactive'}); } catch(e){ st.ctx = new AC(); } } if(st.ctx.state==='suspended') st.ctx.resume(); return st.ctx; }
let wave=null;
function voiceWave(ctx){ return wave || (wave = ctx.createPeriodicWave(new Float32Array([0,1,.45,.25,.12,.06]), new Float32Array(6))); }
function playTone(m, dur, opts){
  const ctx = ensureCtx();
  if (ctx.state === 'suspended'){ try { ctx.resume(); } catch(e){} }
  const now0 = ctx.currentTime;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, now0);
  g.connect(ctx.destination);
  // 電鋼琴（Rhodes）逐音敲擊模式：專供「音名導唱」使用，支援 WebAudio 樣本級精準排程（opts.when），零爆音、準拍不飄
  if (dur === 'piano'){
    const t0 = (opts && typeof opts.when === 'number') ? Math.max(now0, opts.when) : now0;
    const hz = m2f(m);
    const oVol = Math.max(0.01, Math.min(0.28, (opts && typeof opts.vol === 'number') ? opts.vol : 0.18));
    const noteDur = Math.max(0.14, Math.min(2.6, (opts && typeof opts.dur === 'number') ? opts.dur : 0.45));
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.setValueAtTime(hz, t0);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.setValueAtTime(hz * 2, t0);
    const o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.setValueAtTime(hz * 3, t0);
    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    const g3 = ctx.createGain();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2200, t0); lp.Q.setValueAtTime(0.5, t0);
    // 主基音包絡：8ms 柔和起音（防爆音）→ 自然琴弦衰減 → 音尾柔和收尾
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(1.0, t0 + 0.008);
    g1.gain.setTargetAtTime(0.42, t0 + 0.008, Math.min(0.35, noteDur * 0.55));
    g1.gain.setTargetAtTime(0.0001, t0 + noteDur, 0.032);
    // 2 倍泛音（琴鍵清脆顆粒，110ms 快速收斂）
    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.linearRampToValueAtTime(0.24, t0 + 0.006);
    g2.gain.setTargetAtTime(0.0001, t0 + 0.01, 0.055);
    // 3 倍泛音（極輕微敲擊點，40ms 即消失）
    g3.gain.setValueAtTime(0.0001, t0);
    g3.gain.linearRampToValueAtTime(0.08, t0 + 0.004);
    g3.gain.setTargetAtTime(0.0001, t0 + 0.006, 0.022);
    g.gain.setValueAtTime(oVol, t0);
    o1.connect(g1).connect(lp);
    o2.connect(g2).connect(lp);
    o3.connect(g3).connect(lp);
    lp.connect(g);
    const stopAt = t0 + noteDur + 0.22;
    o1.start(t0); o2.start(t0); o3.start(t0);
    o1.stop(stopAt); o2.stop(stopAt); o3.stop(stopAt);
    let stopped = false;
    return {
      endAt: stopAt,
      setVol(nv){
        if (stopped) return;
        try { g.gain.setTargetAtTime(Math.max(0, Math.min(0.28, nv)), ctx.currentTime, 0.02); } catch(e){}
      },
      stop(){
        if (stopped) return;
        stopped = true;
        try {
          const t = ctx.currentTime;
          g.gain.setTargetAtTime(0, t, 0.018);
          o1.stop(t + 0.12); o2.stop(t + 0.12); o3.stop(t + 0.12);
        } catch(e){}
      }
    };
  }
  const o = ctx.createOscillator(); o.setPeriodicWave(voiceWave(ctx)); o.frequency.setValueAtTime(m2f(m), now0);
  // 串接柔和低通濾波器，修圓高次諧波尖峰、避免高音刺耳與數位削波爆音
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1400, now0); lp.Q.setValueAtTime(0.5, now0);
  o.connect(lp).connect(g);
  if (dur === 'hold'){
    const oVol = (opts && typeof opts.vol === 'number') ? opts.vol : st.vol;
    const muteMic = !(opts && opts.muteMic === false);
    o.start(now0);
    // 全程使用 setTargetAtTime（原生一階指數平滑），絕不呼叫 cancelScheduledValues 硬切，徹底消除「啵/喀」爆音
    g.gain.setTargetAtTime(Math.max(0, oVol), now0, 0.022);
    let stopped = false;
    return {
      setMidi(nm, snap){
        if (stopped) return;
        try {
          const tNow = ctx.currentTime;
          if (snap) o.frequency.setValueAtTime(m2f(nm), tNow);
          else o.frequency.setTargetAtTime(m2f(nm), tNow, 0.018);
        } catch(e){}
        if (muteMic) st.mutedUntil = performance.now() + 350;
      },
      setVol(nv, tc){
        if (stopped) return;
        try { g.gain.setTargetAtTime(Math.max(0, nv), ctx.currentTime, tc || 0.022); } catch(e){}
      },
      stop(){
        if (stopped) return;
        stopped = true;
        try {
          const now = ctx.currentTime;
          g.gain.setTargetAtTime(0, now, 0.022);
          o.stop(now + 0.16);
        } catch(e){}
        if (muteMic){ st.mutedUntil = performance.now() + 260; st.win=[]; st.run=null; }
      }
    };
  }
  const t = now0 + .02;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(st.vol, t + .05);
  g.gain.setValueAtTime(st.vol, t + dur - .2);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.start(t); o.stop(t + dur + .05);
  st.mutedUntil = performance.now() + dur * 1000 + 250; st.win = []; st.run = null;
}
function yin(buf, sr, thresh = 0.15, maxF = 1100){
  // 48kHz 時自動 2 倍降採樣（等效 24kHz，遠高於人聲 1400Hz 所需），計算量直降 4 倍、零延遲且精度 0.0 cents 不降
  let x = buf, fs = sr;
  if (sr >= 36000 && buf.length >= 2048){
    const n2 = buf.length >> 1;
    x = new Float32Array(n2);
    for (let i = 0; i < n2; i++) x[i] = 0.5 * (buf[i * 2] + buf[i * 2 + 1]);
    fs = sr / 2;
  }
  const W = Math.min(1024, x.length >> 1), tauMin = Math.max(2, Math.floor(fs/maxF)), tauMax = Math.min(Math.floor(fs/70), x.length-W-1);
  if (tauMax <= tauMin) return null;
  const d = new Float32Array(tauMax+2);
  for (let tau=1; tau<=tauMax; tau++){ let s=0; for (let i=0;i<W;i++){ const v=x[i]-x[i+tau]; s+=v*v; } d[tau]=s; }
  let run=0; const c = new Float32Array(tauMax+2); c[0]=1;
  for (let tau=1; tau<=tauMax; tau++){ run+=d[tau]; c[tau] = run>0 ? d[tau]*tau/run : 1; }
  let tau=-1;
  for (let t=tauMin; t<=tauMax; t++){ if (c[t] < thresh){ while (t+1<=tauMax && c[t+1]<c[t]) t++; tau=t; break; } }
  if (tau<0) return null;
  // 反高八度／多倍泛音誤鎖：檢查 2*tau（高八度）、3*tau（3倍頻）、4*tau（雙八度），若更低倍數真基頻明顯更深則還原回真基頻
  if (c[tau] > 0.03){
    for (const mult of [4, 3, 2]){
      if (tau * mult > tauMax) continue;
      const loM = Math.max(tau + 2, Math.floor(tau * (mult - 0.06))), hiM = Math.min(tauMax, Math.ceil(tau * (mult + 0.06)));
      let bestM = loM;
      for (let t = loM + 1; t <= hiM; t++){ if (c[t] < c[bestM]) bestM = t; }
      if (c[bestM] < c[tau] * 0.65 && c[bestM] < 0.14){ tau = bestM; break; }
    }
  }
  const a=c[tau-1], b=c[tau], e=c[tau+1] ?? b; const den = a-2*b+e;
  return { f: fs/(tau + (den!==0 ? (a-e)/(2*den) : 0)), conf: 1-b };
}
function isIOSDevice(){
  try { return /iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); } catch(e){ return false; }
}
// 防錄伴奏（回音消除）：手機／觸控窄螢幕預設開啟，桌機預設關閉；使用者手動切換後寫入 localStorage 記住
function speakerDefault(){
  return true;
}
function speakerOn(){
  const saved = sget('sing-speaker', null);
  return saved == null ? speakerDefault() : !!saved;
}
async function setSpeakerMode(want){
  want = !!want;
  sset('sing-speaker', want);
  const box = $('optSpeaker'); if (box) box.checked = want;
  if (want && (monitor.on || sget('sing-monitor', false))) monitorSet(false, '防錄伴奏打開了：「耳機裡聽到自己」會嘯叫，已自動關掉。');
  const inTake = !!(ktv.rec || ui.state === 'singing');
  const iosHint = (want && isIOSDevice()) ? '（iPhone 若音樂變小聲可關防錄伴奏）' : '';
  if (inTake){
    let applied = false;
    try {
      const tr = st.stream && st.stream.getAudioTracks && st.stream.getAudioTracks()[0];
      if (tr && typeof tr.applyConstraints === 'function'){
        await tr.applyConstraints({ echoCancellation: want });
        const got = tr.getSettings ? tr.getSettings() : {};
        applied = (got.echoCancellation === undefined) ? true : (!!got.echoCancellation === want);
      }
    } catch(e){ applied = false; }
    if (applied){
      st.speakerOn = want;
      const chip = $('micChip');
      if (chip && st.started){ ICO.set(chip, 'mic', ''); chip.title = st.speakerOn ? '麥克風已開啟（防錄伴奏模式，點擊關閉）' : '麥克風已開啟（點擊關閉）'; }
      syncSingMicUI();
    }
    renderTransport();
    syncTopSpeakerBtn();
    toast(applied ? ('防錄伴奏已' + (want ? '開啟' : '關閉') + iosHint) : '已切換，下次開始練唱生效', 2500, 'now');
    return true;
  }
  if (st.started && st.stream){
    await reopenMic();
  }
  if (ui.state === 'ready' || ui.state === 'singing') renderTransport();
  syncTopSpeakerBtn();
  toast(want ? ('防錄伴奏已開啟：外放練唱不容易錄到伴奏' + iosHint) : '防錄伴奏已關閉：戴耳機練音質最準', 2500, 'now');
  return true;
}
function syncTopSpeakerBtn(){
  const b = $('topSpeakerBtn');
  if (!b) return;
  const spOn = speakerOn();
  b.classList.toggle('on', spOn);
  b.setAttribute('aria-pressed', spOn ? 'true' : 'false');
  b.title = spOn ? '防錄伴奏已開啟（點擊可關閉；iPhone 若音樂變小聲可關閉）' : '防錄伴奏已關閉（點擊可開啟，外放較不易錄到伴奏）';
  b.textContent = '';
  const ic = ICO.node('shield');
  if (ic) b.appendChild(ic);
  b.append(
    el('span', 'sp-full', '防錄伴奏'), el('span', 'sp-full sp-st', spOn ? '：開' : '：關'),
    el('span', 'sp-short', spOn ? '防伴奏：開' : '防伴奏：關')
  );
}
function appendSpeakerToggle(t){
  syncTopSpeakerBtn();
}
// the mic opens once; a second click while the permission prompt is up waits for the same request
let startP = null;
function start(){
  if (st.started) return Promise.resolve(true);
  if (!startP) startP = openMic().then(ok => { if (!ok) startP = null; return ok; });
  return startP;
}
function isPureListenMode(){
  return typeof isListenActive === 'function' && isListenActive() && !ui.listenSingTab;
}
function syncSingMicUI(){
  const btn = $('lmSingMicBtn');
  if (!btn) return;
  const chip = $('micChip');
  const isErr = !st.started && !!(chip && chip.classList.contains('err'));
  btn.classList.toggle('on', !!st.started);
  btn.classList.toggle('err', isErr);
  btn.setAttribute('aria-pressed', st.started ? 'true' : 'false');
  if (typeof ICO !== 'undefined' && ICO.set){
    ICO.set(btn, st.started ? 'mic' : 'micOff', '麥克風'); btn.append(el('span', 'swSt', st.started ? '：開' : '：關'));
  }
  btn.title = st.started
    ? (st.speakerOn ? '麥克風已開啟（防錄伴奏模式，點擊關閉）' : '麥克風已開啟（點擊關閉）')
    : (isErr ? '麥克風被封鎖（點擊檢視原因）' : '麥克風未開（點擊開啟，即可即時顯示音高線）');
}
function stopMic(opts){
  if (!st.started) return;
  if (ktv.rec || ui.state === 'singing'){
    if (!(opts && opts.silent)) toast('錄音中無法關閉麥克風，請先結束本次錄音', 2200, 'now');
    return;
  }
  try { if (typeof monitor !== 'undefined' && monitor.on && typeof monitorOff === 'function') monitorOff(); } catch(e){}
  try { if (st.srcNode) st.srcNode.disconnect(); } catch(e){}
  try { if (st.hpNode) st.hpNode.disconnect(); } catch(e){}
  try { if (st.lpNode) st.lpNode.disconnect(); } catch(e){}
  try { if (st.micGain) st.micGain.disconnect(); } catch(e){}
  try { if (st.recComp) st.recComp.disconnect(); } catch(e){}
  if (st.stream) stopTracks(st.stream.getTracks());
  st.srcNode = null; st.hpNode = null; st.lpNode = null; st.micGain = null; st.recComp = null; st.recDest = null;
  st.stream = null; st.analyser = null; st.buf = null;
  st.started = false; st.looping = false; st.disp = null; st.midi = null; st.rms = 0; st.smooth = [];
  startP = null;
  const chip = $('micChip');
  if (chip){ chip.className = 'chip topIcoBtn mHideTop'; ICO.set(chip, 'micOff', ''); chip.title = '麥克風未開（點擊開啟）'; }
  syncSingMicUI();
  if (!(opts && opts.silent)) toast('已關閉麥克風', 1400, 'now');
}
async function syncMicEco(activeSing){
  if (isIOSDevice() || !st.started || !st.stream) return;
  const wantActive = activeSing != null
    ? !!activeSing
    : !!(ktv.rec || ui.state === 'singing' || ui.state === 'drill' || (!ui.other && !isPureListenMode() && ui.state === 'ready'));
  const want = !!(speakerOn() && wantActive);
  const tr = st.stream.getAudioTracks && st.stream.getAudioTracks()[0];
  if (!tr || typeof tr.applyConstraints !== 'function') return;
  try {
    const cur = tr.getSettings ? tr.getSettings().echoCancellation : undefined;
    if (cur === want) return;
    await tr.applyConstraints({ echoCancellation: want });
    st.speakerOn = want;
  } catch(e){}
}
async function openMic(){
  const chip = $('micChip');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ chip.className='chip err'; ICO.set(chip, 'mic', '瀏覽器不支援'); syncSingMicUI(); showMicErr('這個瀏覽器不能用麥克風，請用 Chrome 或 Edge。'); return false; }
  try{
    const ctx = ensureCtx();
    // 防錄到音樂（回音消除）：只要在練唱頁／練唱分頁／錄音／單句練習且開著防錄伴奏，就立刻啟用回音消除避免外放伴奏灌入造成音高亂飄；只有純聽歌或逛歌單時才暫關保高音質
    const speaker = speakerOn();
    const activeSing = !!(ktv.rec || ui.state === 'singing' || ui.state === 'drill' || (!ui.other && !isPureListenMode() && ui.state === 'ready'));
    const initEco = isIOSDevice() ? speaker : !!(speaker && activeSing);
    const stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:initEco,noiseSuppression:false,autoGainControl:false}});
    const tr = stream.getAudioTracks()[0], got = tr && tr.getSettings ? tr.getSettings() : {};
    st.speakerOn = initEco && got.echoCancellation !== false;
    const src = ctx.createMediaStreamSource(stream);
    // 人聲帶通濾波（80Hz–2600Hz，僅接分析器不改動錄音原檔）：切掉低頻電扇／桌震與 3kHz+ 齒音雜訊，同時保留高音假音泛音
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 80; hp.Q.value = 0.7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.7;
    const an = ctx.createAnalyser(); an.fftSize = 2048;
    src.connect(hp); hp.connect(lp); lp.connect(an);
    // 獨立錄音增益支路（50%–200% ＋溫和防爆音限制器）：完全不影響音高／漏音分析門檻，又能直接從網頁調收音音量
    st.micGain = null; st.recComp = null; st.recDest = null;
    if (typeof ctx.createMediaStreamDestination === 'function'){
      try {
        const mg = ctx.createGain(); mg.gain.value = micGainVal() / 100;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -2; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.08;
        const rdest = ctx.createMediaStreamDestination();
        src.connect(mg); mg.connect(comp); comp.connect(rdest);
        st.micGain = mg; st.recComp = comp; st.recDest = rdest;
      } catch(e){}
    }
    st.srcNode = src; st.hpNode = hp; st.lpNode = lp;
    st.stream=stream; st.analyser=an; st.buf=new Float32Array(an.fftSize); st.started=true; st.startTs=performance.now();
    chip.className='chip topIcoBtn mHideTop on'; ICO.set(chip, 'mic', ''); chip.title = st.speakerOn ? '麥克風已開啟（防錄伴奏模式，點擊關閉）' : '麥克風已開啟（點擊關閉）'; syncSingMicUI(); showMicErr(null);
    if (initEco && !st.speakerOn) toast('這個瀏覽器沒有開啟回音消除，外放模式沒有作用。', 7000);
    if (st.mode==='match') newTarget(true);
    if (sget('sing-monitor', false) && !st.speakerOn) monitorOn(); else if (monitor.on) monitorOff();
    if (!st.looping){ st.looping = true; requestAnimationFrame(loop); }   // 重開麥克風（切外放模式）時不要多跑一個迴圈
    if (ui.state === 'ready'){ $('rdYou').textContent = ''; $('laneStartTip').hidden = true; }
    return true;
  }catch(e){
    chip.className='chip topIcoBtn mHideTop err'; ICO.set(chip, 'micOff', ''); chip.title = '麥克風被封鎖（點擊檢視原因）'; syncSingMicUI();
    showMicErr((e && e.name==='NotAllowedError') ? '麥克風被封鎖了。點網址列左邊的圖示，把「麥克風」改成「允許」，再按「再試一次」（不行就重新整理）。' : ('打不開麥克風：'+(e && e.message || e)+'。檢查麥克風有沒有插好、有沒有被別的程式占用。'));
    return false;
  }
}
function classify(err, tol){ const a=Math.abs(err), t = tol==null ? tolNow() : tol; return a<=t ? 'good' : (a<=t+20 ? 'warn' : 'bad'); }
function fmt(c){ return (c>=0?'+':'−')+Math.abs(Math.round(c))+' 音分'; }
function setHint(t,c){ const h=$('hint'); h.textContent=t; h.className='hint '+(c||''); }
function setNeedle(err){ st.disp = st.disp==null ? err : st.disp*0.8 + err*0.2; const x = Math.max(-100, Math.min(100, st.disp)); $('needle').style.left = (50 + x/2)+'%'; }
function nearestRef(midi){ const near = Math.round(midi); let best=near, bd=99; for (let m=near-2; m<=near+2; m++){ if(inScale(m) && Math.abs(midi-m)<bd){ bd=Math.abs(midi-m); best=m; } } return best; }

let lastLoop = 0, lastLoopRun = 0;
function loop(now){
  if (!st.looping) return;
  requestAnimationFrame(loop);
  loopBody(now);
}
// E3：視窗被藏起來時 requestAnimationFrame 每秒只剩 1～2 次（判斷、你的線都停擺）→ 計時器補推（僅錄音／練唱中執行，背景掛聽歌玩遊戲時零麥克風 FFT 耗能）
setInterval(() => {
  if (document.hidden && !ktv.rec && ui.state !== 'singing') return;
  const n = performance.now();
  if (st.looping && n - lastLoopRun > 120) loopBody(n);
}, 50);
function loopBody(now){
  // 144Hz/240Hz 高更新率螢幕鎖定最多 ~60fps 運算：避免重複白算、同時讓 3 幀中位數與起音確認在所有螢幕維持一致時間窗
  if (lastLoopRun && now - lastLoopRun < 14) return;
  lastLoopRun = now;
  const an = st.analyser; if(!an) return;
  const otherVis = !!($('other') && !$('other').hidden);
  const rangeVis = !!($('rangeModal') && !$('rangeModal').hidden);
  const listenNow = isPureListenMode();
  // 減法優化：在歌單／紀錄／AI素材／純聽歌（非練唱分頁）且未錄音、未測音域、未開對音練習時，直接跳過 60fps YIN 運算與隱藏畫布重繪
  const needPitch = !!(ktv.rec || ui.state === 'singing' || ui.state === 'drill' || otherVis || rangeVis || ktv.leakProbe || (!ui.other && !listenNow && ui.state === 'ready'));
  if (!needPitch){ st.rms = 0; st.midi = null; lastLoop = now; return; }
  an.getFloatTimeDomainData(st.buf);
  let rms=0; for (let i=0;i<st.buf.length;i++) rms+=st.buf[i]*st.buf[i]; rms=Math.sqrt(rms/st.buf.length);
  if (otherVis) $('lvl').style.width = Math.min(100, Math.max(0, (20*Math.log10(rms+1e-6)+60)/50*100))+'%';
  let midi=null;
  st.rms = rms;
  updCdBars();
  // 14A：錄音中連續 10 秒麥克風完全靜音（或音軌斷線 1.2 秒）立即警告，避免背景白唱一整首
  if (ktv.rec && !ktv.paused){
    const dead = !micTrackLive(st.stream);
    if (rms >= 0.0012 && !dead){
      ktv.micSilentSince = 0;
      if (ktv.micSilentWarn){ ktv.micSilentWarn = false; if (typeof syncDesktopLyrics === 'function') syncDesktopLyrics(true); }
    } else {
      if (!ktv.micSilentSince) ktv.micSilentSince = now;
      const pastIntro = !(ktv.lines && ktv.lines.length) || ktv.i >= 0 || (now - ktv.micSilentSince) > 15000;
      if (!ktv.micSilentWarn && (dead || pastIntro) && (now - ktv.micSilentSince) >= (dead ? 1200 : 10000)){
        ktv.micSilentWarn = true;
        toast('⚠ 麥克風沒收到聲音，請檢查耳麥靜音開關或輸入裝置', 5000, 'warn');
        if (typeof syncDesktopLyrics === 'function') syncDesktopLyrics(true);
      }
    }
  } else if (ktv.micSilentSince || ktv.micSilentWarn){
    ktv.micSilentSince = 0;
    if (ktv.micSilentWarn){ ktv.micSilentWarn = false; if (typeof syncDesktopLyrics === 'function') syncDesktopLyrics(true); }
  }
  const muted = now < st.mutedUntil;
  const fr = st.mode === 'ktv' ? frameInfo() : null;
  // 依音量＋頻段動態把關：明確大聲歌聲（rms > 0.015）或高音假音（>=370Hz）不因換字瞬間 conf=0.64~0.73 而無故斷線；小聲才用高門檻擋背景雜音
  const hiSens = !speakerOn();
  const rmsGate = hiSens ? 0.0025 : 0.0032, rmsMid = hiSens ? 0.0038 : 0.0055, maxF = 1400;
  if (rms > rmsGate){
    const r = yin(st.buf, st.ctx.sampleRate, 0.35, maxF);
    if (r && r.f > 70 && r.f < maxF){
      const isUltra = r.f > 780, isHi = r.f >= 370 && !isUltra, loud = rms > 0.015;
      // >780Hz（G5 以上）多半是咬字齒音／吸氣嘶聲，需極高信心度 0.88 才放行；370–780Hz 高音假音用 0.70 兼顧靈敏與防雜音
      const needConf = isUltra ? 0.88 : (isHi ? (hiSens ? 0.68 : 0.72) : (loud ? 0.64 : (hiSens ? 0.70 : 0.74)));
      const rmsOk = isHi ? (rms > rmsGate) : (rms > rmsMid);
      if (rmsOk && r.conf > needConf) midi = f2m(r.f);
    }
  }
  const raw = midi;
  if (midi!=null){
    st.missFrames = 0;
    if (st.smooth.length>=3){
      const sorted = [...st.smooth].sort((a,b)=>a-b);
      const med = sorted[Math.floor(sorted.length / 2)];
      const j = midi - med;
      if (Math.abs(Math.abs(j)-12)<1.5){
        const flipped = midi - Math.sign(j)*12;
        const tgtObj = (fr && fr.flt != null && ktv.melody && !ktv.solo) ? targetAt(fr.flt) : null;
        const tgtM = (tgtObj && tgtObj.midi != null) ? (tgtObj.midi + (ktv.melShift || 0)) : null;
        // 若標準音目標明顯更貼近目前八度（例如副歌真假音轉換上高音），放行不壓回；否則擋掉八度雜訊
        const keepOct = (tgtM != null && Math.abs(midi - tgtM) + 2 < Math.abs(flipped - tgtM));
        if (keepOct) st.smooth.length = 0;
        else midi = flipped;
      } else if (Math.abs(Math.abs(j)-24)<1.8){
        // 0.016 秒內瞬跳雙八度（4 倍頻泛音，如 52 -> 76）：直接還原回原八度
        midi -= Math.sign(j) * 24;
      } else if (j > 14){
        // 0.016 秒內瞬跳 >14 半音（3 倍頻 19 半音或爆音尖刺）：物理上不可能是連續歌聲，直接略過此幀
        midi = null;
      }
    } else if (st.lastGoodM != null && (now - (st.lastGoodAt || 0)) < 450){
      // 剛從短換氣回來（smooth 還沒滿 3 幀）：若突然比 0.45 秒前穩定音高跳 ±12 半音且離目標更遠，直接壓回防 2 幀八度毛刺
      const j = midi - st.lastGoodM;
      if (Math.abs(Math.abs(j) - 12) < 1.5){
        const flipped = midi - Math.sign(j) * 12;
        const tgtObj = (fr && fr.flt != null && ktv.melody && !ktv.solo) ? targetAt(fr.flt) : null;
        const tgtM = (tgtObj && tgtObj.midi != null) ? (tgtObj.midi + (ktv.melShift || 0)) : null;
        if (tgtM == null || Math.abs(flipped - tgtM) <= Math.abs(midi - tgtM) + 2) midi = flipped;
      }
    }
    st.smooth.push(midi); if(st.smooth.length>3) st.smooth.shift();
    // 1 幀（16ms）起音確認：剛開口第 1 幀常帶喉音爆裂或氣聲尖刺，至少連續 2 幀接近才送出，徹底消掉 0.01–0.05s 瞬時亂跳
    if (st.smooth.length < 2){
      midi = null;
    } else if (st.smooth.length === 2 && Math.abs(st.smooth[1] - st.smooth[0]) > 2.5){
      st.smooth.shift();
      midi = null;
    } else {
      const s=[...st.smooth].sort((a,b)=>a-b); midi=s[Math.floor(s.length/2)];
      st.lastGoodM = midi; st.lastGoodAt = now;
    }
  } else {
    st.missFrames = (st.missFrames || 0) + 1;
    if (st.missFrames >= 3) st.smooth.length = 0;
  }
  st.midi = midi;
  if (!(st.mode === 'ktv' && ui.state === 'singing' && ktv.paused)){   // 整首暫停中：不判斷、不換句、不記（提示在按暫停時已清掉）
    edges(raw, now, muted, fr);
    update(midi, now, muted, fr);
    if (st.mode==='ktv') lyPauseTick(raw, now);
  }
  if (otherVis){ draw(now); $('stMin').textContent = Math.floor((now-st.startTs)/60000)+' 分'; }
  if (lastLoop){ ui.micSecs += Math.min(0.2, (now - lastLoop)/1000); if (!ui.restShown && ui.micSecs > 30*60){ ui.restShown = true; toast('已經唱 30 分鐘了，喝口水休息 5 分鐘。今天到這裡也很好。', 12000); } }
  if (ktv.leakProbe) leakTick(now);
  lastLoop = now;
}
// ---- 統一效能與省電排程模組（背景聽歌極致省電、聽歌/子頁 0 rAF、練唱頁滿血原生 VSync 零殘影）----
var PerfSched = (() => {
  let rafId = 0, lastRun = 0, pendingOnce = false;
  function hasExternalOverlay(){
    return !!(
      (typeof dlOpen !== 'undefined' && dlOpen) ||
      (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod && DesktopMiniMod.isOpen()) ||
      (typeof pipWin !== 'undefined' && pipWin && !pipWin.closed)
    );
  }
  function isBgPowerSave(){ return !!(document.hidden && !ktv.rec); }
  function isCanvasVisible(){
    if (document.hidden || ui.other || ui.state === 'empty') return false;
    if (typeof isListenActive === 'function' && isListenActive()){
      if (!ui.listenSingTab) return false;
    }
    const app = $('app');
    if (app && app.classList.contains('gtrSingOn')) return false;
    return ui.state === 'ready' || ui.state === 'singing' || ui.state === 'drill';
  }
  function shouldRunLaneRaf(){
    return isCanvasVisible() && !!(ktv.playing || ktv.rec || st.started || ui.state === 'drill');
  }
  function ktvTickMinMs(inSubView, listenActive, railLyrics, miniLyrics){
    if (ktv.rec) return 0;
    if (document.hidden) return hasExternalOverlay() ? 120 : 450;
    if (inSubView) return (railLyrics || miniLyrics) ? 0 : 240;   // 有可見歌詞（左欄或寬螢幕底列，含純逐句 LRC）：全速滑順更新零 240ms 卡頓
    if (listenActive){
      if (ui.listenSingTab) return 0;
      const lyVis = !!($('listenLyrics') && !$('listenLyrics').hidden);
      return lyVis ? 0 : 240;
    }
    return 0;
  }
  function step(now){
    rafId = 0;
    if (!isCanvasVisible()){ pendingOnce = false; return; }
    const active = !!(ktv.playing || ktv.rec || st.started || ui.state === 'drill');
    lastRun = now;
    pendingOnce = false;
    drawLane(now);
    // 練唱頁動態播歌／錄音時 100% 跟隨原生螢幕 VSync（含 144Hz/240Hz），確保移動歌詞銳利零雙影；靜止時畫完這一幀即停掉 rAF 零空轉
    if (active && shouldRunLaneRaf()) rafId = requestAnimationFrame(step);
  }
  function wake(forceOnce){
    if (forceOnce) pendingOnce = true;
    if (!isCanvasVisible()){
      if (rafId){ cancelAnimationFrame(rafId); rafId = 0; }
      return;
    }
    if (!rafId && (shouldRunLaneRaf() || pendingOnce)) rafId = requestAnimationFrame(step);
  }
  function syncPowerClass(){
    const app = $('app');
    if (app) app.classList.toggle('bgIdle', !!document.hidden);
    if (document.hidden){
      if (rafId){ cancelAnimationFrame(rafId); rafId = 0; }
    } else {
      wake(true);
    }
  }
  return {
    hasExternalOverlay, isBgPowerSave, isCanvasVisible, shouldRunLaneRaf,
    ktvTickMinMs, wake, syncPowerClass,
    get lastRun(){ return lastRun; }
  };
})();
function laneTick(now){
  if (!PerfSched.isCanvasVisible()) return;
  drawLane(now);
}
PerfSched.wake(true);
setInterval(() => {
  if (!ktv.rec && ui.state !== 'singing') return;
  const n = performance.now();
  if (n - PerfSched.lastRun > 150) laneTick(n);
}, 150);   // 僅錄音／演唱切背景時補刷，平時零空轉

// Which line and word the sound measured right now belongs to. The pitch is ui.lat behind the music, so it is placed at lyric time minus ui.lat.
function frameInfo(){
  const d = ui.state === 'drill' ? ktv.drill : null;
  const lt = ltNow(), flt = lt == null ? null : lt - ui.lat;
  const timed = !!(ktv.times && !ktv.solo);
  let k = -1, w = -1;
  if (!timed) k = ui.state === 'singing' ? Math.max(0, ktv.i) : ktv.sing;   // lyrics without timing: the line on screen (moves on after a pause)
  else if (ktv.playing && !ktv.seeking && flt != null){
    if (d){ if (flt >= ktv.times[d.k] - 0.4 && flt <= lineEnd(d.k) + 0.6) k = d.k; }   // a drill counts only sound around its own line
    else {
      k = lineAt(flt);
      const r = st.run;   // a note already sounding keeps its line: a held ending into the next line's lead-in, or an early entry into the next line
      if (r && r.lastK >= 0 && r.lastK !== k){
        if (k > r.lastK && flt < lineStart(k)) k = r.lastK;
        else if (r.lastK > k && ktv.times[r.lastK] - flt <= 0.4) k = r.lastK;
      }
    }
  }
  if (k >= 0 && timed && !d && lineSilent(k)) k = -1;   // 這個影片沒唱這句（A2 silent）：不判斷，當成間奏
  if (k >= 0 && flt != null && timed && ktv.words && ktv.words[k]) w = wordAt(k, flt);
  return {lt, flt, k, w};
}
function lineStart(k){ return ktv.words && ktv.words[k] && ktv.words[k].length ? ktv.words[k][0][0] : ktv.times[k]; }
function lineAt(t){
  let k = lastLE(ktv.times, t + 0.15);
  if (k >= 0 && t > lineEnd(k) + 0.6) k = -1;     // interlude: humming there does not count for the last line
  return k;
}
function wordAt(k, t){ const ws = ktv.words[k]; let w = -1; for (let i=0;i<ws.length;i++){ if (t >= ws[i][0] - 0.08 && t < ws[i][0] + ws[i][1] + 0.15) w = i; } return w; }
// the word a sung note started on: the word under the onset, or the next one when the onset falls just before it
function onsetTarget(fr){
  if (!fr) return null;
  const timed = !!(ktv.times && !ktv.solo);
  if (!timed) return fr.k >= 0 ? {k: fr.k, w: -1} : null;          // no clock: the line only, never a word
  if (fr.flt == null) return null;
  const T = ktv.times, drill = ui.state === 'drill' && ktv.drill;
  let k = fr.k;
  if (drill && k >= 0 && fr.flt > lineEnd(k) + 0.1) return null;   // a new note after the drilled line belongs to the next line
  if (k < 0){ for (let j=0;j<T.length;j++){ const dt = T[j] - fr.flt; if (dt >= 0 && dt <= 0.4){ k = j; break; } } }
  else if (!drill && k + 1 < T.length && fr.flt >= lineEnd(k)){   // came in a little early on the next line
    const dt = T[k+1] - fr.flt; if (dt >= 0 && dt <= 0.4) return {k: k+1, w: 0};
  }
  if (k < 0 || (drill && k !== ktv.drill.k)) return null;
  let w = fr.k === k ? fr.w : -1;
  if (w < 0 && ktv.words && ktv.words[k] && ktv.words[k].length){ const ws = ktv.words[k]; w = ws.findIndex(x => x[0] + x[1] > fr.flt); if (w < 0) w = ws.length - 1; }
  return {k, w};
}

// start and end of each sung note (slide-up / fall)
function edges(m, now, muted, fr){
  const r = st.run;
  if (m!=null && !muted){
    if (!r){ const on = st.mode === 'ktv' ? onsetTarget(fr) : null;
      // 前面安靜不到 0.3 秒＝同一個音中間斷一下（咬字、換母音），不算新的開口
      const quiet = st.silentEdge ? now - st.silentEdge : Infinity;
      // E9：記下出聲那一刻對到的標準音（mel＝這裡有標準音可比）；開口滑上來只拿這個音判
      const mel = !!(st.mode === 'ktv' && fr && fr.flt != null && ktv.playing && !ktv.solo && ktv.melody && ktv.melody.notes && (fr.k >= 0 ? (refLine(fr.k) || lineHasNotes(fr.k)) : true));
      st.run = {t0:now, f:[], judged: quiet < 300, on, scored0: scoring(), scored: false, lastK: on ? on.k : -1, lastW: on ? on.w : -1,
        mel, onNote: mel ? onsetNoteAt(ktv.melody.notes, fr.flt) : null, changed: false}; }
    const rr = st.run; rr.f.push([now, m]); rr.last = now; rr.scored = scoring();
    if (rr.mel && now - rr.t0 <= 300 && fr && fr.flt != null && ktv.melody) onsetTrack(rr, targetAt(fr.flt));   // 開口判斷的那 0.3 秒內換到別的音＝連著唱下一個音，不是開口
    if (fr && fr.k >= 0){ if (fr.k !== rr.lastK){ rr.lastK = fr.k; rr.lastW = -1; } if (fr.w >= 0) rr.lastW = fr.w; }   // frameInfo already keeps a held note on its own line
    if (!rr.judged && now - rr.t0 >= 400 && !onsetNoteOk(rr, null)){ rr.judged = true; $('edgeTxt').textContent = ''; }   // E9：開頭是虛線框，或 0.3 秒內已換到下一個音：這個音不判開口（也不進句首統計、練一句的 slide）
    if (!rr.judged && now - rr.t0 >= 400){   // 這段要唱滿 0.4 秒才判開口
      rr.judged = true;
      const first = rr.f.filter(p => p[0]-rr.t0 <= 60).map(p=>p[1]);
      const settle = rr.f.filter(p => p[0]-rr.t0 >= 160 && p[0]-rr.t0 <= 300).map(p=>p[1]).sort((a,b)=>a-b);
      if (first.length && settle.length){
        const d = (first.reduce((a,b)=>a+b,0)/first.length - settle[Math.floor(settle.length/2)])*100;
        st.onN++; if (d >= -60) st.onOk++;
        ktvEdge('on', d < -60, rr);
        $('edgeTxt').textContent = d < -60 ? '開口時從下面滑上來（低了約 '+Math.round(-d)+' 音分）→ 先哼好，張嘴時音不要動' : '開口直接在音上 ✓';
        // 「開口很乾淨」不跳（每個音都跳很吵）；「開口滑上來」同一句最多提醒一次
        if (d < -60 && edgeOnce(rr)) edgeMsg('開口滑上來：先想好音再開口', true);
        renderEdges();
      }
    }
    st.silentEdge = 0;
  } else {
    if (!st.silentEdge) st.silentEdge = now;
    if (r && now - st.silentEdge >= 120){
      if (r.last - r.t0 >= 400 && !muted){
        const end = r.last;
        const tail = r.f.filter(p => end - p[0] <= 60).map(p=>p[1]);
        const body = r.f.filter(p => end - p[0] >= 100 && end - p[0] <= 300).map(p=>p[1]).sort((a,b)=>a-b);
        if (tail.length && body.length){
          // 原唱（林俊傑）餵進麥克風也有一半的句尾往下 40–60 音分：那是正常收尾，只有掉超過 100 音分（一個半音）才提醒
          const d = (tail.reduce((a,b)=>a+b,0)/tail.length - body[Math.floor(body.length/2)])*100;
          st.offN++; if (d >= -100) st.offOk++;
          ktvEdge('off', d < -100, r);
          $('edgeTxt').textContent += (d < -100 ? '　收尾往下掉了（約 '+Math.round(-d)+' 音分）→ 音還在的時候就用吸氣停住' : '　收尾很乾淨 ✓');
          if (d < -100) edgeMsg('句尾掉了：音還在時就收', true);
          renderEdges();
        }
      }
      st.run = null;
    }
  }
}
function edgeOnce(rr){
  const k0 = rr.on ? rr.on.k : rr.lastK, dd = ui.state === 'drill' ? ktv.drill : null;
  // 不知道在哪一句（清唱、沒有歌詞時間）：k 一直是 −1，會變成整次只提醒一次 → 改成每 4 秒最多一次
  const k = k0 >= 0 ? k0 : 'x' + Math.floor(rr.t0 / 4000);
  const tag =(dd ? 'd' + (dd.passes ? dd.passes.length : 0) : 't' + ktv.takeSeq) + ':' + k;
  if (ui.edgeTag === tag) return false; ui.edgeTag = tag; return true;
}
function edgeMsg(t, bad){
  if (ui.state === 'drill' && ktv.drill && ktv.drill.phase === 'listen') return;   // that is the original singer, not you
  const e = $('rdEdge'), c = $('cueEdge');   // the same cue right under the lyric line, where the eyes are
  for (const x of [e, c]){ x.textContent = t; x.style.color = bad ? 'var(--warn)' : 'var(--good)'; }
  clearTimeout(ui.edgeT); ui.edgeT = setTimeout(()=>{ e.textContent=''; c.textContent=''; }, 2000);
}
// the live verdict ("準 ✓", "再高一點 ↑", "換你唱") under the current lyric line; "…" (nothing heard) shows nothing
function setCue(t, c){
  const e = $('cueMain'), v = t === '…' ? '' : t; e.textContent = v; e.className = c || ''; ui.cueTxt = v; ui.cueCls = c || '';
  // 音高條上的放大版（只在唱歌中／練這一句時出現）
  const L = $('laneCue'); if (!L) return;
  const live = (ui.state === 'singing' && !ktv.paused) || ui.state === 'drill';
  const show = !!(v && live);
  if (L.textContent !== v) L.textContent = v;
  const cls = (show ? 'show ' : '') + (c || '');
  if (L.className !== cls) L.className = cls;
}
function renderEdges(){ $('stOn').textContent = st.onN ? st.onOk+' / '+st.onN : '–'; $('stOff').textContent = st.offN ? st.offOk+' / '+st.offN : '–'; }

function lyricClockTime(rawT, opts){
  const t = rawT == null ? null : Number(rawT);
  if (t == null || !isFinite(t)) return null;
  const off = (typeof ktv !== 'undefined' && ktv && isFinite(ktv.offset)) ? ktv.offset : 0;
  const lag = (opts && opts.micLag && typeof ui !== 'undefined' && ui && isFinite(ui.lat)) ? ui.lat : 0;
  const lead = 0;
  return t - off - lag + lead;
}
function isStemClockActive(){
  if (typeof mixStemsPlayable !== 'function' || !mixStemsPlayable() || typeof mix === 'undefined' || !mix) return false;
  const refEl = (mix.instOn && mix.instEl && mix.instEl.readyState >= 2)
    ? mix.instEl
    : ((mix.vocEl && mix.vocEl.readyState >= 2) ? mix.vocEl : null);
  return !!(refEl && !refEl.paused && refEl._synced && isFinite(refEl.currentTime));
}
function resetSmoothClock(t, nowMs){
  const now = nowMs || performance.now();
  const v = t == null ? null : t;
  const r = (ktv.rate && isFinite(ktv.rate)) ? ktv.rate : 1;
  const playing = !!(ktv.playing && !ktv.paused);
  // 透過 YouTube IFrame 播放起播／跳轉時僅帶入 +0.03s 保守傳輸補償，確保歌詞頁與音高條 0ms 基準精準對齊
  const initT = (playing && !isStemClockActive() && isNum(v) && v > 0.05) ? (v + 0.03) : v;
  ktv.rawYtT = v;
  ktv._lastYtRawT = v;
  ktv._lastYtPerf = now;
  ktv._estRate = r;
  ktv._effRate = r;
  ktv._wasPlaying = playing;
  ktv.smoothT = initT;
  ktv.smoothPerf = now;
  ktv.lt = lyricClockTime(initT);
  ktv.ltPerf = now;
}
function syncSmoothClock(t, nowMs){
  const now = nowMs || performance.now();
  const playing = !!(ktv.playing && !ktv.paused);
  if (!playing || ktv.smoothT == null || ktv.rawYtT == null || !ktv._wasPlaying){
    resetSmoothClock(t, now);
    return ktv.lt;
  }
  // 僅透過 YouTube IFrame 播放時保守補償 30ms IPC 滯後（不再超前 +120ms 導致歌詞頁搶快）；本機分軌 <audio> 維持零補償
  const isStemPlaying = isStemClockActive();
  const targetT = (!isStemPlaying && isNum(t) && t > 0.05) ? (t + 0.03) : t;
  const targetRate = (ktv.rate && isFinite(ktv.rate)) ? ktv.rate : 1;
  const nonUnit = Math.abs(targetRate - 1) > 0.02;
  let effRate = (nonUnit && isNum(ktv._estRate) && Math.abs(ktv._estRate - targetRate) > 0.15) ? ktv._estRate : targetRate;
  const dtPerf = Math.max(0, (now - ktv.smoothPerf) / 1000);
  const pred = ktv.smoothT + dtPerf * effRate;
  const lastRaw = ktv._lastYtRawT != null ? ktv._lastYtRawT : ktv.rawYtT;
  if (t === lastRaw || Math.abs(t - lastRaw) < 1e-4){
    // YouTube iframe 還沒回報新秒數：絕不把平滑時鐘拉回舊值倒車；
    // 在首頁／歌單／紀錄等頁時 #ytBox 移出視窗外（left:-10000px），Chromium 會將跨源 iframe 節流至 1~2 秒回報一次，
    // 若沿用 0.65s 上限會造成底部播放列歌詞「每 0.65 秒卡死再瞬跳 1.5 秒」；播放中（YT state===1）放寬至 2.6s 維持絲滑連續。
    ktv._effRate = effRate;
    const ytState = (ktv.player && typeof ktv.player.getPlayerState === 'function') ? ktv.player.getPlayerState() : -1;
    const maxCoast = (!isStemPlaying && ytState === 1) ? 2.6 : 0.65;
    let outT = pred;
    if (pred - targetT > maxCoast){
      ktv.smoothT = targetT + maxCoast;
      ktv.smoothPerf = now;
      outT = ktv.smoothT;
    }
    ktv.lt = lyricClockTime(ktv.smoothT);
    ktv.ltPerf = ktv.smoothPerf;
    return lyricClockTime(outT);
  }
  // 有效 YT 秒數更新：在非 1x 倍速時以連續兩次更新估測實測速率，避免 YT 尚未切速期間每 0.38s 抽動飄移
  const ytDtPerf = (now - (ktv._lastYtPerf || ktv.smoothPerf)) / 1000;
  const ytDt = t - lastRaw;
  if (Math.abs(ytDt) > 2.5){
    ktv._estRate = targetRate;
  } else if (ytDtPerf >= 0.08 && ytDtPerf <= 2.0 && ytDt > 0){
    const rawEst = Math.max(0.4, Math.min(2.2, ytDt / ytDtPerf));
    ktv._estRate = isNum(ktv._estRate) ? (ktv._estRate * 0.55 + rawEst * 0.45) : rawEst;
  }
  effRate = (nonUnit && isNum(ktv._estRate) && Math.abs(ktv._estRate - targetRate) > 0.15) ? ktv._estRate : targetRate;
  ktv._effRate = effRate;
  // 平滑比例阻尼鎖相（Smooth PLL）：大跳直接硬同步，落後 >30ms 加速 0.55 追趕、小誤差 0.32 柔順歸零且保證單調不倒車
  const drift = targetT - pred;
  if (Math.abs(drift) > 0.35){
    ktv.smoothT = targetT;
  } else {
    const gain = drift > 0.03 ? 0.55 : 0.32;
    ktv.smoothT = Math.max(ktv.smoothT, pred + drift * gain);
  }
  ktv.smoothPerf = now;
  ktv.rawYtT = t;
  ktv._lastYtRawT = t;
  ktv._lastYtPerf = now;
  ktv.lt = lyricClockTime(ktv.smoothT);
  ktv.ltPerf = now;
  return ktv.lt;
}
function ltNow(opts){
  if (ktv.smoothT != null){
    const playing = !!(ktv.playing && !ktv.paused);
    const effRate = (isNum(ktv._effRate) && ktv._effRate > 0) ? ktv._effRate : (ktv.rate || 1);
    const curT = playing ? (ktv.smoothT + Math.max(0, (performance.now() - ktv.smoothPerf) / 1000) * effRate) : ktv.smoothT;
    return lyricClockTime(curT, opts);
  }
  if (ktv.lt == null) return null;
  const rawT = ktv.lt + (ktv.offset || 0) + (ktv.playing ? (performance.now() - ktv.ltPerf)/1000 * (ktv.rate || 1) : 0);
  return lyricClockTime(rawT, opts);
}

function update(midi, now, muted, fr){
  st.trace.push({t:now, m:midi, ref:st.target}); while (st.trace.length && now - st.trace[0].t > 10000) st.trace.shift();
  if (st.mode==='test') testTick(now);
  if (st.mode==='ktv'){ ktvFrame(midi, now, fr); return; }
  if (midi==null){
    $('noteName').textContent='–'; $('solfName').textContent='';
    $('centsTxt').textContent = muted ? '正在播參考音，聽完再唱' : '沒聽到聲音（大聲一點，或靠近麥克風）';
    if (!muted) setHint('','');
    if (!st.silentSince) st.silentSince=now;
    if (now - st.silentSince > 300){ st.win=[]; $('holdBar').style.width='0%'; }
    return;
  }
  st.silentSince=0;
  const near = Math.round(midi);
  $('noteName').textContent = name(near); $('solfName').textContent = solf(near);
  if (st.target==null) return;
  const oct = Math.round((midi - st.target)/12), err = (midi - (st.target + 12*oct))*100;
  setNeedle(err);
  $('centsTxt').textContent = (oct!==0 ? '你唱的是'+(oct<0?'低':'高')+(Math.abs(oct)>1?Math.abs(oct)+' 個':'一個')+'八度的同一個音（也算對）。' : '') + '跟目標差 '+fmt(err);
  if (muted){ setHint('先聽完參考音',''); return; }
  const c = classify(err);
  if (c==='good') setHint('對了！穩住…','good');
  else { const far = Math.abs(err) > 100;
    setHint(far ? (err<0 ? '低很多：慢慢往上滑，變綠就停' : '高很多：慢慢往下滑，變綠就停') : (err<0 ? '偏低 ↑ 唱高一點點' : '偏高 ↓ 唱低一點點'), c==='warn'?(err<0?'low':'high'):'off'); }
  st.win.push({t:now, ok:c==='good'});
  const hold = holdNow()*1000;
  while (st.win.length && now - st.win[0].t > hold) st.win.shift();
  const span = st.win.length ? now - st.win[0].t : 0;
  const frac = st.win.length ? st.win.filter(w=>w.ok).length / st.win.length : 0;
  $('holdBar').style.width = Math.min(100, (span/hold)*Math.min(1, frac/0.7)*100)+'%';
  if (span >= hold*0.95 && frac >= 0.7) success(now);
}
function success(now){
  st.win=[]; st.mutedUntil = now + 900;
  if (st.mode==='test'){ testPass(); return; }
  st.hits++; st.hitTimes.push((now - st.hitStart)/1000); sset('sing-'+today, {hits:st.hits, hitTimes:st.hitTimes.slice(-200)}); renderStats();
  setHint('成功！下一個','good'); setTimeout(()=>newTarget(true), 800);
}
function renderStats(){ $('stHits').textContent = st.hits; const ts = st.hitTimes.slice(-20); $('stTime').textContent = ts.length ? (ts.reduce((a,b)=>a+b,0)/ts.length).toFixed(1)+' 秒' : '–'; }
function testBegin(){
  if (!st.started){ start().then(ok => { if (ok) testBegin(); }); return; }
  setKey(11, false); st.test = {i:-1, pass:0, deadline:0}; $('testStart').disabled = true; testNext();
}
function testNext(){
  const T = st.test; if (!T) return; T.i++;
  if (T.i >= TEST_NOTES.length){ testEnd(); return; }
  st.target = TEST_NOTES[T.i]; renderTarget(); playTone(st.target, 1.6);
  T.deadline = performance.now() + 1850 + 6000;
  $('testResult').textContent = '第 '+(T.i+1)+' / 5 個音：'+name(st.target)+'（'+solf(st.target)+'）';
}
function testPass(){ const T=st.test; if(!T) return; T.pass++; setHint('過了！','good'); T.deadline=Infinity; setTimeout(testNext, 700); }
function testTick(now){ const T=st.test; if (T && T.i>=0 && T.i<TEST_NOTES.length && now > T.deadline){ T.deadline=Infinity; setHint('這個先跳過','off'); setTimeout(testNext, 500); } }
function testEnd(){
  const T = st.test; st.test=null; $('testStart').disabled=false; st.target=null; renderTarget();
  const p = T.pass;
  const msg = p>=4 ? '單音對得很好！耳朵和嗓子已經會配合了。接下來多花時間把歌一句一句學熟。' : p===3 ? '對到一半以上。單音對音和學歌兩種練習都要做。' : '先多練「對音練習」，這是你最快會進步的地方。不用急，大家都是從這裡開始。';
  $('testResult').textContent = '結果：'+p+' / 5 個音。'+msg;
  const hist = sget('sing-tests', []); hist.push({d:today, p}); sset('sing-tests', hist.slice(-30)); renderTestHistory();
}
function renderTestHistory(){ const hist = sget('sing-tests', []); $('testHistory').textContent = hist.length ? '之前的測驗：' + hist.slice(-8).map(h=>h.d.slice(5)+' 對 '+h.p+' 個').join('、') : ''; }
function draw(now){   // 10-second trace for pitch matching / test
  const cv=$('trace'), g=cv.getContext('2d'); const W=cv.width, H=cv.height;
  g.clearRect(0,0,W,H);
  const lo = Math.min(st.low, st.target??st.low) - 3, hi = Math.max(st.high, st.target??st.high) + 3;
  const y = m => H - 20 - (m - lo)/(hi-lo)*(H-40), padL = 130, x = t => padL + (1 - (now - t)/10000)*(W - padL - 10);
  g.font = '26px '+cssVar('--font'); g.textBaseline='middle';
  for (let m=Math.ceil(lo); m<=Math.floor(hi); m++){ const sc = inScale(m), tonic = mod12(m-st.key)===0;
    g.strokeStyle = sc ? '#33425f' : '#24304a'; g.lineWidth = tonic?4:(sc?2:1); g.beginPath(); g.moveTo(padL,y(m)); g.lineTo(W-10,y(m)); g.stroke();
    if (sc){ g.fillStyle = tonic ? '#eef2f8' : '#93a1b8'; g.fillText(name(m)+' '+solf(m), 8, y(m)); } }
  if (st.target!=null){ const band = tolNow()/100; g.fillStyle = 'rgba(125,156,255,.18)'; g.fillRect(padL, y(st.target+band), W-padL-10, y(st.target-band)-y(st.target+band)); }
  const col = {good:'#3ccf8a', warn:'#f0b43c', bad:'#ff7466'};
  for (const p of st.trace){ if (p.m==null) continue; let pm = p.m, ref;
    if (p.ref!=null){ const oct=Math.round((pm-p.ref)/12); pm -= 12*oct; ref=p.ref; } else ref = nearestRef(pm);
    g.fillStyle = col[classify((pm-ref)*100)]; g.beginPath(); g.arc(x(p.t), y(Math.max(lo, Math.min(hi, pm))), 6, 0, Math.PI*2); g.fill(); }
}
