// =====================================================================
// 防錄伴奏：即時音高線不看喇叭放出來的歌（12-25 起的做法；運算在 echo-core.js 的 Worker 裡）
// 錄音完全不處理，所以聲音不會斷。拿正在播的歌當對照，從麥克風扣掉喇叭聲，只給音高線看。對照有兩種來源：
//   混音音軌在播（mix）→ 直接接網頁自己播出去的聲音，升降 Key、倍速、音量、導唱都已經算在裡面
//   YouTube 在播（yt）→ 同一首歌拆好的音軌照影片時間、提早半秒播進對照（不接喇叭），延遲由運算那邊自己找
// 拿不到對照、沒在播歌、跑不動、聽不到喇叭聲 → echoBuf() 回 null，音高線就看一般麥克風。
// =====================================================================
const ECHO_LEAD = 0.5;
const echo = { state: 'off', node: null, worker: null, mode: '', on: false, ok: false, slow: false, bad: false, opening: false, ring: null, fill: 0, t: 0, mixIn: null, instIn: null, vocIn: null, mic: null, seekAt: 0, told: '', load: 0, lag: null };
// iPhone 可能不讓影片和音軌同時播、變速後影片和音軌的聲音對不起來、導唱的琴聲跟影片不同步 → 這三種情況改由音軌出聲
function echoNeedStems(){ return !!(speakerOn() && st.started && (isIOSDevice() || mix.guideOn || Math.abs((mix.playRate || 1) - 1) > .01)); }
function echoTitle(){
  if (!speakerOn()) return '防錄伴奏關著。用喇叭唱時打開：音高線不會被喇叭的歌帶著跑；錄音不變';
  return '防錄伴奏開著：' + ({
    on: '音高線不看喇叭的歌；錄音不變', lock: '正在找喇叭的聲音，先看一般麥克風（戴耳機不用開）', wait: '這首歌還沒拆好音軌，先看一般麥克風',
    slow: '這台裝置跑不動，先看一般麥克風', none: '這個瀏覽器不支援，先看一般麥克風'
  }[echo.state] || '開麥克風、播歌就會開始');
}
function echoSet(s){
  if (echo.state === s) return;
  echo.state = s; syncTopSpeakerBtn();
  const key = s === 'wait' ? s + ktv.videoId : s;                 // 沒作用要老實說，但每首歌（或每種原因）只說一次
  if ((s === 'slow' || s === 'none' || (s === 'wait' && ui.state === 'singing')) && echo.told !== key){ echo.told = key; toast(echoTitle(), 4000, 'now'); }
}
async function echoOpen(){
  if (echo.opening) return; echo.opening = true;
  try {
    const ctx = ensureCtx(), url = document.querySelector('script[src*="echo-core.js"]').src;
    await ctx.audioWorklet.addModule(url);
    const node = new AudioWorkletNode(ctx, 'echo-tap', { numberOfInputs: 3, numberOfOutputs: 1, outputChannelCount: [1] }), pipe = new MessageChannel(), w = new Worker(url);
    const gain = mono => { const g = ctx.createGain(); if (mono){ g.channelCount = 1; g.channelCountMode = 'explicit'; } return g; };
    echo.mic = gain(true); echo.mixIn = gain(); echo.instIn = gain(); echo.vocIn = gain(true);
    echo.mic.connect(node, 0, 0); echo.mixIn.connect(node, 0, 1); echo.instIn.connect(node, 0, 1); echo.vocIn.connect(node, 0, 2);
    node.connect(ctx.destination);                                // 沒有聲音輸出，接著只是讓瀏覽器持續叫它收聲音
    w.onerror = e => { echo.bad = true; console.warn('防錄伴奏開不起來', e.message); };
    w.onmessage = e => {
      const d = e.data;
      if (d.y){ const n = d.y.length; echo.ring.copyWithin(0, n); echo.ring.set(d.y, echo.ring.length - n); echo.fill += n; echo.t = d.t; return; }
      if (d.load != null){ echo.load = d.load; if (d.load > .8) echo.slow = true; }   // 2 秒的聲音要算超過 1.6 秒：跟不上即時
      if (echo.ok !== d.ok) echo.fill = 0; echo.ok = d.ok; echo.lag = d.lag;
    };
    w.postMessage({ sr: ctx.sampleRate, from: pipe.port1 }, [pipe.port1]); node.port.postMessage({ out: pipe.port2 }, [pipe.port2]);
    echo.ring = new Float32Array(2048); echo.worker = w; echo.node = node; echo.mode = ''; echo.on = false;
  } catch(e){ echo.bad = true; console.warn('防錄伴奏開不起來', e); }
  echo.opening = false;
}
function echoClose(){
  echoFeed(false);
  if (echo.node){ echo.node.port.postMessage({ end: true }); echo.node.disconnect(); for (const g of [echo.mic, echo.mixIn, echo.instIn, echo.vocIn]) g.disconnect(); echo.worker.terminate(); }
  echo.node = echo.worker = echo.mic = echo.mixIn = echo.instIn = echo.vocIn = null; echo.ok = false; echo.mode = '';
}
// 開始／停止把聲音送去算。keep＝延遲跟上次差不多，沿用著先開始扣
function echoFeed(on, keep){
  if (on || echo.on){
    echo.fill = 0;
    if (echo.node){ echo.node.port.postMessage({ on }); if (on){ echo.worker.postMessage({ reset: true, keep: !!keep }); if (!keep) echo.ok = false; } }
  }
  if (!on && echo.on && !mix.stemsActive) for (const a of [mix.vocEl, mix.instEl]) if (a && !a.paused) a.pause();   // 只當對照用的音軌一起停
  echo.on = on;
}
// 每 0.2 秒照目前狀況決定要不要算、對照接哪裡
function echoTick(){
  if (!speakerOn()){ if (echo.node) echoClose(); echoSet('off'); return; }
  if (!st.started || !micWatching() || (document.hidden && !ktv.rec) || !(ktv.playing && !ktv.paused && !ktv.solo && !ktv.quick)){ echoFeed(false); echoSet('idle'); return; }
  if (echo.bad || echo.slow || !window.AudioWorkletNode || !window.Worker){ if (echo.node) echoClose(); echoSet(echo.slow ? 'slow' : 'none'); return; }
  // iPhone 唱到一半不換出聲的來源（影片和音軌同時播可能互相打斷），下次開始唱才生效
  if (mix.readyVid !== ktv.videoId || !mix.vocEl || !mix.instEl || (isIOSDevice() && !mix.stemsActive && ktv.rec)){ echoFeed(false); echoSet('wait'); return; }
  if (!mix.stemsActive && !ktv.rec && echoNeedStems()) mixActivateStems(true);
  const pg = mix.pitchGraph, voc = pg && pg.wired.get(mix.vocEl), inst = pg && pg.wired.get(mix.instEl);
  if (!voc || !inst){ mixEnsurePitchGraph().then(g => { if (g) applyVol(); else echo.bad = true; }); return; }
  if (!echo.node){ echoOpen(); return; }
  if (echo.src !== st.srcNode || !echo.on){ echo.src = st.srcNode; st.srcNode.connect(echo.mic); }
  pg.lim.connect(echo.mixIn); inst.connect(echo.instIn); voc.connect(echo.vocIn);   // 已經接著就不會重複接；換歌後是新的音軌
  const mode = mix.stemsActive ? 'mix' : 'yt', same = mode === echo.mode;
  if (!same){ echo.mode = mode; echo.mixIn.gain.value = mode === 'mix' ? 1 : 0; echo.instIn.gain.value = echo.vocIn.gain.value = mode === 'yt' ? 1 : 0; }
  const moved = mode === 'yt' && echoFollowVideo();
  if (!same || !echo.on || moved) echoFeed(true, same);
  echoSet(echo.ok ? 'on' : 'lock');
}
// YouTube 出聲時：讓兩軌跟著影片時間、提早半秒播。只求差不多（±0.3 秒），剩下的由運算那邊找。回傳有沒有重新對過
function echoFollowVideo(){
  const lt = ltNow(), now = performance.now(); if (lt == null || ktv.seeking || now - echo.seekAt < 1000) return false;
  const want = Math.max(0, lt + (ktv.offset || 0) + ECHO_LEAD), els = [mix.instEl, mix.vocEl];
  if (els.some(a => a.readyState < 2)) return false;
  const off = els.map(a => a.currentTime - want);
  if (!els.some(a => a.paused) && off.every(x => Math.abs(x) < .3) && Math.abs(off[0] - off[1]) < .12) return false;
  if (want > (mix.instEl.duration || 1e9) - 1) return false;
  echo.seekAt = now;
  for (const a of els){ a.currentTime = want; if (a.paused) a.play().catch(() => {}); }
  return true;
}
// 音高線要看的聲音（跟 analyser 給的一樣長、一樣的頻段）；沒在作用就回 null
function echoBuf(){ return echo.on && echo.ok && echo.fill >= echo.ring.length && st.ctx.currentTime - echo.t < .25 ? echo.ring : null; }
setInterval(echoTick, 200);
