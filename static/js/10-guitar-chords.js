// ===== VocalRoom 獨立插件：吉他彈唱和弦譜＋互動 SVG 六弦按法圖＋刷弦試聽 =====
// 零侵入設計：頂層只宣告白名單試聽函式 guitarStrumChord，其餘全封裝於 IIFE，絕不污染既有大檔。

let _gtrAudioCtx = null;
let _gtrAudioIdleTimer = 0;
let _gtrBusIn = null;
const _gtrBufCache = new Map();
const _gtrActiveVoices = [];
// 真實錄音鋼弦木吉他多點取樣（FluidR3_GM CC-BY 3.0，每 3 半音 1 個真實錄音檔，全指板移調 <= ±1 半音零失真）
const _GTR_SAMPLE_MIDIS = [40, 43, 46, 49, 52, 55, 58, 61, 64, 67, 70, 73, 76, 79];
const _gtrRawSamples = new Map();
const _gtrDecodedSamples = new Map();
let _gtrFetchStarted = false;
let _gtrDecodeCtx = null;

function _gtrPrefetchRawSamples() {
  if (_gtrFetchStarted || typeof fetch !== 'function') return;
  _gtrFetchStarted = true;
  _GTR_SAMPLE_MIDIS.forEach(m => {
    fetch('/static/audio/guitar/' + m + '.mp3?v=1')
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(ab => {
        if (!ab || ab.byteLength < 1024) return;
        _gtrRawSamples.set(m, ab);
        if (_gtrAudioCtx && _gtrAudioCtx.state !== 'closed') _gtrDecodeOneSample(_gtrAudioCtx, m, ab);
      })
      .catch(() => {});
  });
}

function _gtrDecodeOneSample(ctx, midi, ab) {
  if (!ctx || !ab || _gtrDecodedSamples.has(midi)) return;
  try {
    ctx.decodeAudioData(ab.slice(0), buf => {
      try {
        // 精準裁去 MP3 開頭靜音並採前 0.35s 均方根（RMS）響度平衡（消除 E2 低音先天比 E4/G5 高音大 +7.5 dB 的轟隆失衡！）
        const ch0 = buf.getChannelData(0);
        const len = ch0.length;
        let pk = 0.001;
        for (let i = 0; i < len; i++) {
          const a = Math.abs(ch0[i]);
          if (a > pk) pk = a;
        }
        const thr = pk * 0.12;
        let hit = 0;
        const maxTrim = Math.min(len - 1, Math.floor(buf.sampleRate * 0.055));
        while (hit < maxTrim && Math.abs(ch0[hit]) < thr) hit++;
        const start = Math.max(0, hit - Math.floor(buf.sampleRate * 0.0025));
        const outLen = Math.max(256, len - start);
        const rmsWin = Math.min(outLen, Math.floor(buf.sampleRate * 0.35));
        let sqSum = 0;
        for (let i = 0; i < rmsWin; i++) {
          const v0 = ch0[i + start];
          sqSum += v0 * v0;
        }
        const curRms = Math.sqrt(sqSum / Math.max(1, rmsWin));
        const gain = Math.min(0.85 / pk, 0.24 / Math.max(0.015, curRms));
        const nCh = Math.min(2, buf.numberOfChannels || 1);
        const normBuf = ctx.createBuffer(nCh, outLen, buf.sampleRate);
        const fadeN = Math.min(24, outLen);
        const tailN = Math.min(Math.floor(buf.sampleRate * 0.018), Math.floor(outLen * 0.2));
        for (let c = 0; c < nCh; c++) {
          const srcD = buf.getChannelData(c);
          const dstD = normBuf.getChannelData(c);
          for (let i = 0; i < outLen; i++) {
            let v = srcD[i + start] * gain;
            if (i < fadeN) v *= i / fadeN;
            else if (tailN > 0 && i >= outLen - tailN) v *= (outLen - 1 - i) / tailN;
            dstD[i] = v;
          }
        }
        _gtrDecodedSamples.set(midi, normBuf);
      } catch (_) {
        _gtrDecodedSamples.set(midi, buf);
      }
    }, () => {});
  } catch (_) {}
}

function _gtrEnsureSamplesDecoded(ctx) {
  _gtrPrefetchRawSamples();
  if (_gtrDecodeCtx !== ctx) {
    _gtrDecodeCtx = ctx;
    _gtrDecodedSamples.clear();
  }
  _gtrRawSamples.forEach((ab, m) => _gtrDecodeOneSample(ctx, m, ab));
}

function _gtrPickNearestSample(mi) {
  if (!_gtrDecodedSamples.size) return null;
  let bestM = -1, bestDist = 999;
  for (let i = 0; i < _GTR_SAMPLE_MIDIS.length; i++) {
    const sm = _GTR_SAMPLE_MIDIS[i];
    if (!_gtrDecodedSamples.has(sm)) continue;
    const d = Math.abs(mi - sm);
    if (d < bestDist) { bestDist = d; bestM = sm; }
  }
  const maxDist = _gtrDecodedSamples.size >= 10 ? 3 : 7;
  if (bestM < 0 || bestDist > maxDist) return null;
  return { buf: _gtrDecodedSamples.get(bestM), rate: Math.pow(2, (mi - bestM) / 12) };
}

function _gtrSmoothFade(v, tAt, tauSec, stopPad) {
  try {
    const g = v.g.gain;
    // 尚未啟動的預排音符（v.start > tAt）：直接清零並立即停掉，徹底消滅暫停／跳轉／切歌後的鬼影和弦！
    if (v.start > tAt) {
      g.cancelScheduledValues(0);
      g.setValueAtTime(0.00001, tAt);
      if (!v.stopped) {
        v.stopped = true;
        v.src.stop(tAt);
      }
      return;
    }
    if (typeof g.cancelAndHoldAtTime === 'function') {
      g.cancelAndHoldAtTime(tAt);
    } else {
      const hEnd = v.holdEnd || v.start;
      let est = v.peak;
      if (tAt > hEnd) {
        const decDur = Math.max(0.05, (v.start + (v.durS || 1.5)) - hEnd);
        const frac = Math.max(0, Math.min(1, (tAt - hEnd) / decDur));
        est = Math.max(0.0005, v.peak * Math.pow(0.0008 / Math.max(0.001, v.peak), frac));
      }
      g.cancelScheduledValues(tAt);
      g.setValueAtTime(est, tAt);
    }
    g.setTargetAtTime(0.0001, tAt, tauSec);
    if (!v.stopped) {
      v.stopped = true;
      v.src.stop(tAt + stopPad);
    }
  } catch (_) {}
}

function guitarStrumChord(midis, opts) {
  // 僅使用者點擊試聽或主動開啟刷法／指法音軌時觸發；
  // 物理建模鋼弦木吉他（Thiran 全通分數延遲精準音準＋溫潤實木諧波激發＋桶身共振 EQ＋共同音延續 Legato 收弦；閒置 4.5 秒自動休眠）
  if (typeof window !== 'undefined' && window.__muteTest) return;
  const o = opts || {};
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (o.stopAll) {
      if (_gtrAudioCtx) {
        const tStop = _gtrAudioCtx.currentTime;
        const keepPrev = !!o.keepPreview;
        for (let i = _gtrActiveVoices.length - 1; i >= 0; i--) {
          if (keepPrev && _gtrActiveVoices[i].isPreview) continue;
          _gtrSmoothFade(_gtrActiveVoices[i], tStop, 0.045, 0.22);
          _gtrActiveVoices.splice(i, 1);
        }
      } else if (!o.keepPreview) {
        _gtrActiveVoices.length = 0;
      }
      return;
    }
    if (o.setVol != null && isFinite(o.setVol)) {
      if (_gtrBusIn && _gtrAudioCtx && _gtrAudioCtx.state === 'running') {
        try { _gtrBusIn.gain.setTargetAtTime(Math.max(0, Math.min(1.8, o.setVol)), _gtrAudioCtx.currentTime, 0.02); } catch (_) {}
      }
      return;
    }
    if (!Array.isArray(midis) || !midis.length) return;
    if (!_gtrAudioCtx || _gtrAudioCtx.state === 'closed') {
      _gtrAudioCtx = new AC();
      _gtrBufCache.clear();
      _gtrBusIn = null;
      _gtrActiveVoices.length = 0;
    }
    if (_gtrAudioCtx.state === 'suspended') _gtrAudioCtx.resume().catch(() => {});
    if (_gtrAudioIdleTimer) clearTimeout(_gtrAudioIdleTimer);
    _gtrAudioIdleTimer = setTimeout(() => {
      _gtrAudioIdleTimer = 0;
      if (_gtrAudioCtx && _gtrAudioCtx.state === 'running') _gtrAudioCtx.suspend().catch(() => {});
    }, 5500);

    const ctx = _gtrAudioCtx;
    _gtrEnsureSamplesDecoded(ctx);
    if (!_gtrBusIn) {
      // 乾淨錄音室原木吉他總線：保留鋼弦空氣感與自然動態呼吸、微暖木房空間感（去白噪嘶聲、不壓扁起音；單一 destination 出口）
      const busIn = ctx.createGain();
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 68; hp.Q.value = 0.7;
      const bodyAir = ctx.createBiquadFilter(); bodyAir.type = 'peaking'; bodyAir.frequency.value = 115; bodyAir.Q.value = 1.4; bodyAir.gain.value = 0.8;
      const bodyWood = ctx.createBiquadFilter(); bodyWood.type = 'peaking'; bodyWood.frequency.value = 210; bodyWood.Q.value = 1.3; bodyWood.gain.value = 1.1;
      const boxCut = ctx.createBiquadFilter(); boxCut.type = 'peaking'; boxCut.frequency.value = 410; boxCut.Q.value = 1.3; boxCut.gain.value = -1.6;
      const steelAir = ctx.createBiquadFilter(); steelAir.type = 'peaking'; steelAir.frequency.value = 3800; steelAir.Q.value = 0.85; steelAir.gain.value = 1.5;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 12800; lp.Q.value = 0.65;
      const dryG = ctx.createGain(); dryG.gain.value = 0.90;
      // 溫潤近場原木空間 IR（12ms pre-delay 分離清晰起音 ＋ 固定種子低通柔化反射，完全沒有白噪嘶聲）
      const srBus = ctx.sampleRate || 44100;
      const irLen = Math.floor(srBus * 0.42);
      const preN = Math.floor(srBus * 0.012);
      const irBuf = ctx.createBuffer(2, irLen, srBus);
      const irA = Math.exp(-2 * Math.PI * 1550 / srBus);
      for (let ch = 0; ch < 2; ch++) {
        const d = irBuf.getChannelData(ch);
        let y1 = 0, y2 = 0;
        let seed = ch === 0 ? 133791 : 948723;
        for (let i = preN; i < irLen; i++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const rnd = (seed / 2147483648) - 1;
          const tIr = (i - preN) / srBus;
          const env = Math.exp(-tIr / 0.115) * Math.min(1, tIr / 0.008);
          const n = rnd * env;
          y1 = (1 - irA) * n + irA * y1;
          y2 = (1 - irA) * y1 + irA * y2;
          d[i] = y2;
        }
      }
      const conv = ctx.createConvolver();
      conv.buffer = irBuf;
      const wetG = ctx.createGain(); wetG.gain.value = 0.095;
      // 柔和保護限幅（保留撥弦瞬態與強弱層次，不把真實動態壓死）
      const shaper = ctx.createWaveShaper();
      const sCurve = new Float32Array(2048);
      for (let i = 0; i < 2048; i++) {
        const x = (i / 1024) - 1;
        sCurve[i] = Math.tanh(x * 1.05) / Math.tanh(1.05);
      }
      shaper.curve = sCurve;
      shaper.oversample = '2x';
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -2; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = 0.005; comp.release.value = 0.11;
      busIn.connect(hp); hp.connect(bodyAir); bodyAir.connect(bodyWood); bodyWood.connect(boxCut); boxCut.connect(steelAir); steelAir.connect(lp);
      lp.connect(dryG); dryG.connect(shaper);
      lp.connect(conv); conv.connect(wetG); wetG.connect(shaper);
      shaper.connect(comp);
      comp.connect(ctx.destination);
      _gtrBusIn = busIn;
    }

    const sr = ctx.sampleRate || 44100;
    const dir = o.dir || 'down';
    const isPreview = !!o.isPreview;
    const isMute = dir === 'mute';
    const isPluck = dir === 'pluck';
    const isUp = dir === 'up';
    const bpmArg = (isFinite(o.bpm) && o.bpm > 30) ? Number(o.bpm) : 92;
    const capoArg = (isFinite(o.capo) && o.capo > 0) ? Math.min(11, Number(o.capo)) : 0;
    // 變調夾有效弦長物理：Capo 越高弦長越短，延音自然收緊、高頻清亮、低頻箱體渾厚感微降
    const capoDecayMul = Math.max(0.74, 1.0 - capoArg * 0.032);
    const capoBrightMul = 1.0 + Math.min(0.26, capoArg * 0.036);
    const styleKey = isMute ? 'm' : (isPluck ? 'p' : (isUp ? 'u' : 'd'));
    // 依曲速自適應擬人刷弦速度與延音：手動試聽採 22–28ms 舒展刷弦與 2.4–3.0s 自然木吉他共鳴；跟播維持俐落節拍
    const defDownSp = isPreview ? 25 : (bpmArg >= 118 ? 7.6 : (bpmArg <= 75 ? 13.5 : 10.6));
    const defUpSp = bpmArg >= 118 ? 6.8 : (bpmArg <= 75 ? 11.4 : 9.2);
    const humanSpread = 0.90 + Math.random() * 0.20;
    const spreadS = ((o.spreadMs != null ? o.spreadMs : (isPluck ? (midis.length > 1 ? 3.8 : 0) : (isUp ? defUpSp : (isMute ? 3.2 : defDownSp)))) * humanSpread) / 1000;
    const durS = isPreview
      ? Math.min(3.0, Math.max(2.45, 2.90 * capoDecayMul))
      : ((isMute
        ? 0.032
        : (isPluck
          ? (o.isBass ? Math.min(3.1, Math.max(2.0, 225 / bpmArg)) : Math.min(2.8, Math.max(1.75, 195 / bpmArg)))
          : (isUp ? Math.min(1.65, Math.max(0.88, 120 / bpmArg)) : Math.min(2.7, Math.max(1.35, 175 / bpmArg))))) * (isMute ? 1.0 : capoDecayMul));
    const baseNow = (o.when != null && isFinite(o.when))
      ? Math.max(ctx.currentTime + 0.004, o.when)
      : (ctx.currentTime + (isFinite(o.delaySec) ? Math.max(0.004, o.delaySec) : 0.008));

    // 清理已結束的發聲物件；手動試聽換新和弦採 ~45ms 柔和淡出防連點糊音；跟播換和弦採共同音延續＋平滑 Legato 收弦
    const curT = ctx.currentTime;
    for (let i = _gtrActiveVoices.length - 1; i >= 0; i--) {
      if (_gtrActiveVoices[i].end < curT) _gtrActiveVoices.splice(i, 1);
    }
    const chokeMode = o.chokeMode || (isPreview ? 'preview' : (isMute ? 'mute' : (o.chokeAll ? 'legato' : 'none')));
    if (chokeMode === 'preview') {
      // 連點試聽時：對所有前一次預聽弦（含尚未起音的未來弦）做 ~45ms 柔和指數淡出，零爆音也不糊在一起
      for (let i = _gtrActiveVoices.length - 1; i >= 0; i--) {
        const v = _gtrActiveVoices[i];
        if (v.isPreview) {
          _gtrSmoothFade(v, baseNow, 0.015, 0.068);
          _gtrActiveVoices.splice(i, 1);
        }
      }
    } else if (chokeMode !== 'none') {
      const nextSet = o.nextMidis instanceof Set ? o.nextMidis : null;
      const tauS = chokeMode === 'mute' ? 0.018 : (isPluck ? 0.105 : 0.082);
      const padS = chokeMode === 'mute' ? 0.09 : (isPluck ? 0.38 : 0.30);
      for (let i = _gtrActiveVoices.length - 1; i >= 0; i--) {
        const v = _gtrActiveVoices[i];
        if (v.isPreview) continue;
        if (v.start <= baseNow + 0.002) {
          if (chokeMode === 'legato' && nextSet && nextSet.has(v.midi)) continue;
          _gtrSmoothFade(v, baseNow, tauS, padS);
          _gtrActiveVoices.splice(i, 1);
        }
      }
    }

    const masterGain = 0.42 * (isFinite(o.gain) ? o.gain : 1);
    const scale = 1 / Math.pow(Math.max(1, midis.length), 0.48);
    const strIds = Array.isArray(o.stringIds) ? o.stringIds : null;
    // 依力度動態決定音色明暗（輕掃／指彈溫潤柔暗、重拍下刷渾厚、上刷清脆輕盈）
    const velNorm = Math.max(0.22, Math.min(1.30, isFinite(o.vel) ? o.vel : (isUp ? 0.68 : (isPluck ? 0.72 : 0.92))));

    // 擬真撥片刷弦擦弦氣流：真實錄音取樣已帶原生撥弦瞬態，僅在悶音切弦（×）或未載入取樣備援時疊加擦弦氣流，告別人工白噪感！
    if (!isPluck && midis.length >= 2 && (isMute || _gtrDecodedSamples.size < 6)) {
      const brushDur = isMute ? 0.030 : Math.min(0.068, Math.max(0.022, spreadS * (midis.length - 0.5) + 0.012));
      const bCk = sr + ':brush:' + styleKey + ':' + Math.round(brushDur * 1000);
      let bBuf = _gtrBufCache.get(bCk);
      if (!bBuf) {
        const bN = Math.max(256, Math.floor(sr * brushDur));
        bBuf = ctx.createBuffer(1, bN, sr);
        const bd = bBuf.getChannelData(0);
        const a1 = Math.exp(-2 * Math.PI * (isUp ? 4800 : (isMute ? 3200 : 2500)) / sr);
        const a2 = Math.exp(-2 * Math.PI * (isUp ? 2200 : (isMute ? 900 : 650)) / sr);
        let y1 = 0, y2 = 0;
        for (let i = 0; i < bN; i++) {
          const u = i / bN;
          const env = isUp
            ? Math.sin(Math.PI * Math.pow(u, 0.75)) * (1.0 - 0.35 * u)
            : (isMute ? Math.exp(-u * 4.5) * Math.min(1, u * 16) : Math.sin(Math.PI * u) * (0.75 + 0.45 * u));
          const rn = Math.random() * 2 - 1;
          y1 = (1 - a1) * rn + a1 * y1;
          y2 = (1 - a2) * y1 + a2 * y2;
          bd[i] = (y1 - y2) * env;
        }
        _gtrBufCache.set(bCk, bBuf);
      }
      const bSrc = ctx.createBufferSource();
      bSrc.buffer = bBuf;
      const bGain = ctx.createGain();
      const hasRealS = _gtrDecodedSamples.size >= 6;
      const bAmt = masterGain * (isMute ? 0.34 : (isUp ? (hasRealS ? 0.14 : 0.24) : (hasRealS ? 0.09 : 0.16))) * (0.65 + 0.45 * velNorm);
      bGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      bGain.gain.setValueAtTime(Math.min(0.28, bAmt), baseNow);
      bSrc.connect(bGain);
      bGain.connect(_gtrBusIn);
      bSrc.start(baseNow);
      _gtrActiveVoices.push({ src: bSrc, g: bGain, sid: -99, midi: 0, start: baseNow, holdEnd: baseNow, durS: 0.08, end: baseNow + 0.10, peak: Math.min(0.28, bAmt), isPreview, stopped: false });
    }

    midis.forEach((m, idx) => {
      if (!isFinite(m)) return;
      const mi = Math.round(m);
      const realPick = _gtrPickNearestSample(mi);
      let buf = realPick ? realPick.buf : null;
      const playRate = realPick ? realPick.rate : 1.0;
      const usingReal = !!realPick;
      if (!buf) {
        const ck = sr + ':' + mi + ':' + styleKey + ':v3';
        buf = _gtrBufCache.get(ck);
        if (!buf) {
        const nSamp = Math.floor(sr * (isMute ? 0.10 : 3.10));
        const freq = 440 * Math.pow(2, (mi - 69) / 12);
        // 真實鋼弦物理阻尼迴路：↑ 上刷靠近琴橋泛音清脆輕盈、↓ 下刷飽滿溫潤
        let fcLoop = isMute ? 1800 : (isPluck ? 5400 : (isUp ? 7800 : 6800));
        fcLoop *= Math.max(0.58, Math.min(1.12, 1 - (mi - 48) * 0.012));
        const aLp = Math.exp(-2 * Math.PI * fcLoop / sr);
        const w0 = 2 * Math.PI * freq / sr;
        const lpDelay = Math.atan2(aLp * Math.sin(w0), 1 - aLp * Math.cos(w0)) / w0;
        const exactP = sr / freq;
        const pRem = exactP - lpDelay;
        let N = Math.max(12, Math.floor(pRem));
        let frac = pRem - N;
        if (frac < 0.15) { N -= 1; frac += 1; }
        const apC = (1 - frac) / (1 + frac);

        buf = ctx.createBuffer(1, nSamp, sr);
        const out = buf.getChannelData(0);
        // 1) 真實物理撥弦位移三角波（相位對齊、樣本 0 必歸零絕無爆裂聲，天生具備木吉他撥點梳狀泛音結構！）
        const ring = new Float32Array(N);
        const beta = isPluck ? 0.23 : (isUp ? 0.13 : (isMute ? 0.12 : 0.18));
        const peakIdx = Math.max(1, Math.min(N - 2, Math.round(N * beta)));
        for (let i = 0; i < N; i++) {
          ring[i] = i <= peakIdx ? (i / peakIdx) : ((N - i) / (N - peakIdx));
        }
        // 撥片／指腹寬度柔化（2-pass 零相位平滑，保留清脆鋼弦泛音同時去掉硬折角）
        const smPasses = isPluck ? 3 : (isMute ? 1 : (isUp ? 1 : 2));
        for (let p = 0; p < smPasses; p++) {
          const prev0 = ring[N - 1];
          let prev = prev0;
          for (let i = 0; i < N; i++) {
            const nxt = ring[(i + 1) % N];
            const sm = 0.25 * prev + 0.50 * ring[i] + 0.25 * nxt;
            prev = ring[i];
            ring[i] = sm;
          }
        }
        // 混合極細微撥片／指腹擦弦紋理（帶通質感，讓起音一聽就是真實木吉他而非電子合成器）
        const nfA = Math.exp(-2 * Math.PI * (isPluck ? 2600 : (isUp ? 4600 : 3500)) / sr);
        let ny1 = 0, rSum = 0;
        const nMix = isMute ? 0.58 : (isPluck ? 0.10 : (isUp ? 0.22 : 0.18));
        for (let i = 0; i < N; i++) {
          ny1 = (1 - nfA) * (Math.random() * 2 - 1) + nfA * ny1;
          const envW = Math.sin(Math.PI * i / N);
          ring[i] = ring[i] * (1 - nMix) + ny1 * envW * nMix * 1.4;
          rSum += ring[i];
        }
        const rMean = rSum / N;
        let mx = 0.001;
        for (let i = 0; i < N; i++) { ring[i] -= rMean; const a = Math.abs(ring[i]); if (a > mx) mx = a; }
        for (let i = 0; i < N; i++) ring[i] /= mx;

        // 2) Karplus-Strong 琴橋低通阻尼 ＋ Thiran 精準音準 ＋ 極短撥片觸弦瞬態 ＋ 零點擊淡入
        const t60 = isMute ? 0.050 : (isUp ? Math.max(1.0, Math.min(2.0, 1.85 - (mi - 48) * 0.025)) : Math.max(1.5, Math.min(3.0, 2.75 - (mi - 40) * 0.035)));
        const lpMagF0 = (1 - aLp) / Math.sqrt(1 - 2 * aLp * Math.cos(w0) + aLp * aLp);
        const damp = Math.min(0.9993, Math.pow(10, -3 / (t60 * freq)) / Math.max(0.85, lpMagF0));
        let ptr = 0, lpY = 0, apX = 0, apY = 0;
        const clickLen = Math.floor(0.0055 * sr);
        const fadeInN = Math.max(24, Math.floor((isPluck ? 0.0030 : (isUp ? 0.0014 : 0.0018)) * sr));
        let cLp = 0, cHp = 0;
        const cA = Math.exp(-2 * Math.PI * (isUp ? 4800 : 3200) / sr);
        const cH = Math.exp(-2 * Math.PI * (isUp ? 1900 : 1000) / sr);
        let pkOut = 0.001;
        for (let i = 0; i < nSamp; i++) {
          const cur = ring[ptr];
          lpY = (1 - aLp) * cur + aLp * lpY;
          const val = lpY * damp;
          const apOut = apC * (val - apY) + apX;
          apX = val;
          apY = apOut;
          ring[ptr] = apOut;
          let sVal = apOut;
          if (i < clickLen) {
            const tS = i / sr;
            const rn = (Math.random() * 2 - 1);
            cLp = (1 - cA) * rn + cA * cLp;
            cHp = (1 - cH) * cLp + cH * cHp;
            const pickBurst = (cLp - cHp) * Math.exp(-tS / 0.0016) * (isMute ? 0.34 : (isPluck ? 0.08 : (isUp ? 0.21 : 0.14)));
            sVal += pickBurst;
          }
          if (i < fadeInN) {
            const u = i / fadeInN;
            sVal *= 0.5 - 0.5 * Math.cos(Math.PI * u);
          }
          out[i] = sVal;
          const absV = Math.abs(sVal);
          if (absV > pkOut) pkOut = absV;
          ptr++;
          if (ptr >= N) ptr = 0;
        }
        // 正規化尖峰至 0.85，預留安全動態餘裕絕不削頂爆音
        const normGain = 0.85 / pkOut;
        for (let i = 0; i < nSamp; i++) out[i] *= normGain;
        if (_gtrBufCache.size > 220) _gtrBufCache.clear();
        _gtrBufCache.set(ck, buf);
        }
      }
      // 擬人手腕微加速（↓ 低弦到高弦越刷越快；↑ 反勾高弦起手俐落；手動試聽均勻自然刷開）
      const stepAccel = isPluck ? 1.0 : (isPreview ? (0.94 + 0.02 * idx) : (isUp ? (0.94 + 0.03 * idx) : (0.90 + 0.035 * idx)));
      const t0 = baseNow + idx * spreadS * stepAccel;
      const sid = strIds ? strIds[idx] : mi;
      // 同弦重撥時無爆音平滑收掉前一個音（手動試聽與跟播伴奏各自獨立，互不截斷）
      for (let i = _gtrActiveVoices.length - 1; i >= 0; i--) {
        const v = _gtrActiveVoices[i];
        if (v.sid === sid && !!v.isPreview === isPreview && v.start <= t0) {
          _gtrSmoothFade(v, t0, 0.018, 0.09);
          _gtrActiveVoices.splice(i, 1);
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      if (playRate !== 1.0) src.playbackRate.value = playRate;
      // 力度→明暗動態濾波（真實錄音保留鋼弦高頻泛音與空氣感；輕撥溫潤、重刷清亮）
      const vLp = ctx.createBiquadFilter();
      vLp.type = 'lowpass';
      const baseCut = (isMute ? 1600 : (usingReal ? (isPluck ? 8200 : (isUp ? 10200 : 8800)) : (isPluck ? 2900 : (isUp ? 4700 : 3900)))) * capoBrightMul;
      const hiSoft = (mi > 64 && !isUp && !usingReal) ? Math.max(0.76, 1 - (mi - 64) * 0.025) : 1;
      vLp.frequency.value = Math.max(1400, Math.min(usingReal ? 12800 : 7200, baseCut * (0.62 + 0.46 * velNorm) * hiSoft));
      vLp.Q.value = 0.65;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      const humanVel = 0.94 + Math.random() * 0.12;
      const noteGains = Array.isArray(o.noteGains) ? o.noteGains : null;
      const perNoteMul = (noteGains && isFinite(noteGains[idx])) ? noteGains[idx] : 1.0;
      // ↓ 低音先穩、中頻飽滿；↑ 第 1 弦起手清亮、往第 4 弦自然漸輕收尾
      const strWeight = isUp
        ? (1.06 - 0.16 * idx)
        : (mi < 52 ? 0.94 : (mi > 64 ? 0.86 : 0.96));
      const peak = Math.min(0.88, masterGain * scale * Math.max(0.42, strWeight) * perNoteMul * humanVel);
      let fadeEnd = t0 + durS;
      let holdEndAt = t0;
      if (usingReal && !isMute) {
        // 真實鋼弦錄音本身已有自然共鳴衰減，保留完整原木延音（Let Ring），僅於尾段平滑淡出（絕不硬切爆音！）
        const maxBufDur = buf ? Math.max(0.4, (buf.duration / playRate) - 0.025) : durS;
        const attS = isPreview ? 0.0024 : (isPluck ? 0.0024 : (isUp ? 0.0018 : 0.0022));
        if (isPreview) {
          const effDur = Math.min(durS, maxBufDur);
          const holdEnd = t0 + Math.max(0.45, effDur * 0.62);
          holdEndAt = holdEnd;
          fadeEnd = t0 + effDur;
          g.gain.setValueAtTime(0.0005, t0);
          g.gain.linearRampToValueAtTime(peak, t0 + attS);
          g.gain.setValueAtTime(peak, holdEnd);
          g.gain.exponentialRampToValueAtTime(0.0008, fadeEnd);
        } else {
          const holdEnd = t0 + Math.max(0.22, durS * 0.78);
          holdEndAt = holdEnd;
          fadeEnd = Math.max(t0 + durS, holdEnd + 0.24);
          g.gain.setValueAtTime(0.0005, t0);
          g.gain.linearRampToValueAtTime(peak, t0 + attS);
          g.gain.setValueAtTime(peak, holdEnd);
          g.gain.exponentialRampToValueAtTime(0.0008, fadeEnd);
        }
      } else if (isPreview && !isMute) {
        // 取樣尚未解碼完成前的物理弦備援：KS 波形本身已有自然衰減，前段保留共鳴、尾段平滑指數收尾，絕不 0.5s 急斷
        const effDur = Math.min(durS, 3.04);
        const attS = 0.0030;
        const holdEnd = t0 + Math.max(0.45, effDur * 0.58);
        holdEndAt = holdEnd;
        fadeEnd = t0 + effDur;
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(peak, t0 + attS);
        g.gain.exponentialRampToValueAtTime(Math.max(0.002, peak * 0.62), holdEnd);
        g.gain.exponentialRampToValueAtTime(0.0008, fadeEnd);
      } else {
        const attS = isPluck ? 0.005 : (isUp ? 0.0022 : 0.0030);
        holdEndAt = t0 + attS;
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(peak, t0 + attS);
        g.gain.exponentialRampToValueAtTime(0.0008, fadeEnd);
      }
      if (isMute || isUp || capoArg >= 2) {
        const vHp = ctx.createBiquadFilter();
        vHp.type = 'highpass';
        vHp.frequency.value = isMute ? 420 : (isUp ? (250 + capoArg * 18) : (78 + capoArg * 16));
        vHp.Q.value = 0.7;
        src.connect(vHp);
        vHp.connect(vLp);
      } else {
        src.connect(vLp);
      }
      vLp.connect(g);
      g.connect(_gtrBusIn);
      src.start(t0);
      // 不預先呼叫 src.stop()（有限長度取樣淡出後自動釋放），讓 _gtrSmoothFade 呼叫唯一的 src.stop() 避免 InvalidStateError！
      _gtrActiveVoices.push({ src, g, sid, midi: mi, start: t0, holdEnd: holdEndAt, durS: fadeEnd - t0, end: fadeEnd + 0.06, peak, isPreview, stopped: false });
      while (_gtrActiveVoices.length > 36) {
        const oldV = _gtrActiveVoices.shift();
        if (oldV && !oldV.stopped) _gtrSmoothFade(oldV, ctx.currentTime, 0.025, 0.10);
      }
    });
  } catch (e) {}
}

(() => {
  'use strict';
  const $g = id => document.getElementById(id);

  // 標準吉他六弦空弦 MIDI：E2(40), A2(45), D3(50), G3(55), B3(59), E4(64)
  const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
  const STR_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
  const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT_NAMES  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  // 降號調（F, Bb, Eb, Ab, Db）用降記號顯示，避免 A#m / D# 難以臨場閱讀
  const FLAT_KEYS = new Set([1, 3, 5, 8, 10]);

  // 開放把位真實木吉他常用指法表：[E, A, D, G, B, e]，-1 悶音 ×，0 空弦 ○；f = 手指編號 1-4；b = 橫按 {fr, s0, s1}
  const OPEN_VOICINGS = {
    '0:':     { p: [-1, 3, 2, 0, 1, 0], f: [0, 3, 2, 0, 1, 0] },
    '0:m':    { p: [-1, 3, 5, 5, 4, 3], f: [0, 1, 3, 4, 2, 1], b: { fr: 3, s0: 1, s1: 5 } },
    '0:7':    { p: [-1, 3, 2, 3, 1, 0], f: [0, 3, 2, 4, 1, 0] },
    '0:maj7': { p: [-1, 3, 2, 0, 0, 0], f: [0, 3, 2, 0, 0, 0] },
    '0:m7':   { p: [-1, 3, 5, 3, 4, 3], f: [0, 1, 3, 1, 2, 1], b: { fr: 3, s0: 1, s1: 5 } },
    '0:sus4': { p: [-1, 3, 3, 0, 1, 1], f: [0, 3, 4, 0, 1, 1], b: { fr: 1, s0: 4, s1: 5 } },

    '2:':     { p: [-1, -1, 0, 2, 3, 2], f: [0, 0, 0, 1, 3, 2] },
    '2:m':    { p: [-1, -1, 0, 2, 3, 1], f: [0, 0, 0, 2, 3, 1] },
    '2:7':    { p: [-1, -1, 0, 2, 1, 2], f: [0, 0, 0, 2, 1, 3] },
    '2:maj7': { p: [-1, -1, 0, 2, 2, 2], f: [0, 0, 0, 1, 1, 1], b: { fr: 2, s0: 3, s1: 5 } },
    '2:m7':   { p: [-1, -1, 0, 2, 1, 1], f: [0, 0, 0, 2, 1, 1], b: { fr: 1, s0: 4, s1: 5 } },
    '2:sus4': { p: [-1, -1, 0, 2, 3, 3], f: [0, 0, 0, 1, 3, 4] },

    '4:':     { p: [0, 2, 2, 1, 0, 0], f: [0, 2, 3, 1, 0, 0] },
    '4:m':    { p: [0, 2, 2, 0, 0, 0], f: [0, 2, 3, 0, 0, 0] },
    '4:7':    { p: [0, 2, 0, 1, 0, 0], f: [0, 2, 0, 1, 0, 0] },
    '4:maj7': { p: [0, 2, 1, 1, 0, 0], f: [0, 3, 1, 2, 0, 0] },
    '4:m7':   { p: [0, 2, 0, 0, 0, 0], f: [0, 2, 0, 0, 0, 0] },
    '4:sus4': { p: [0, 2, 2, 2, 0, 0], f: [0, 2, 3, 4, 0, 0] },

    '5:':     { p: [1, 3, 3, 2, 1, 1], f: [1, 3, 4, 2, 1, 1], b: { fr: 1, s0: 0, s1: 5 } },
    '5:m':    { p: [1, 3, 3, 1, 1, 1], f: [1, 3, 4, 1, 1, 1], b: { fr: 1, s0: 0, s1: 5 } },
    '5:7':    { p: [1, 3, 1, 2, 1, 1], f: [1, 3, 1, 2, 1, 1], b: { fr: 1, s0: 0, s1: 5 } },
    '5:maj7': { p: [-1, -1, 3, 2, 1, 0], f: [0, 0, 3, 2, 1, 0] },
    '5:m7':   { p: [1, 3, 1, 1, 1, 1], f: [1, 3, 1, 1, 1, 1], b: { fr: 1, s0: 0, s1: 5 } },
    '5:sus4': { p: [1, 3, 3, 3, 1, 1], f: [1, 2, 3, 4, 1, 1], b: { fr: 1, s0: 0, s1: 5 } },

    '7:':     { p: [3, 2, 0, 0, 0, 3], f: [2, 1, 0, 0, 0, 3] },
    '7:m':    { p: [3, 5, 5, 3, 3, 3], f: [1, 3, 4, 1, 1, 1], b: { fr: 3, s0: 0, s1: 5 } },
    '7:7':    { p: [3, 2, 0, 0, 0, 1], f: [3, 2, 0, 0, 0, 1] },
    '7:maj7': { p: [3, 2, 0, 0, 0, 2], f: [3, 1, 0, 0, 0, 2] },
    '7:m7':   { p: [3, 5, 3, 3, 3, 3], f: [1, 3, 1, 1, 1, 1], b: { fr: 3, s0: 0, s1: 5 } },
    '7:sus4': { p: [3, 3, 0, 0, 1, 3], f: [2, 3, 0, 0, 1, 4] },

    '9:':     { p: [-1, 0, 2, 2, 2, 0], f: [0, 0, 1, 2, 3, 0] },
    '9:m':    { p: [-1, 0, 2, 2, 1, 0], f: [0, 0, 2, 3, 1, 0] },
    '9:7':    { p: [-1, 0, 2, 0, 2, 0], f: [0, 0, 2, 0, 3, 0] },
    '9:maj7': { p: [-1, 0, 2, 1, 2, 0], f: [0, 0, 2, 1, 3, 0] },
    '9:m7':   { p: [-1, 0, 2, 0, 1, 0], f: [0, 0, 2, 0, 1, 0] },
    '9:sus4': { p: [-1, 0, 2, 2, 3, 0], f: [0, 0, 1, 2, 3, 0] },

    '11:':     { p: [-1, 2, 4, 4, 4, 2], f: [0, 1, 2, 3, 4, 1], b: { fr: 2, s0: 1, s1: 5 } },
    '11:m':    { p: [-1, 2, 4, 4, 3, 2], f: [0, 1, 3, 4, 2, 1], b: { fr: 2, s0: 1, s1: 5 } },
    '11:7':    { p: [-1, 2, 1, 2, 0, 2], f: [0, 2, 1, 3, 0, 4] },
    '11:maj7': { p: [-1, 2, 4, 3, 4, 2], f: [0, 1, 3, 2, 4, 1], b: { fr: 2, s0: 1, s1: 5 } },
    '11:m7':   { p: [-1, 2, 4, 2, 3, 2], f: [0, 1, 3, 1, 2, 1], b: { fr: 2, s0: 1, s1: 5 } },
    '11:sus4': { p: [-1, 2, 4, 4, 5, 2], f: [0, 1, 2, 3, 4, 1], b: { fr: 2, s0: 1, s1: 5 } },
  };

  // E 型 / A 型封閉和弦自動推導（涵蓋 C# / Eb / F# / Ab / Bb 全部 12 音）
  const E_BASE = {
    '':     { o: [0, 2, 2, 1, 0, 0], f: [1, 3, 4, 2, 1, 1] },
    'm':    { o: [0, 2, 2, 0, 0, 0], f: [1, 3, 4, 1, 1, 1] },
    '7':    { o: [0, 2, 0, 1, 0, 0], f: [1, 3, 1, 2, 1, 1] },
    'maj7': { o: [0, 2, 1, 1, 0, 0], f: [1, 4, 2, 3, 1, 1] },
    'm7':   { o: [0, 2, 0, 0, 0, 0], f: [1, 3, 1, 1, 1, 1] },
    'sus4': { o: [0, 2, 2, 2, 0, 0], f: [1, 2, 3, 4, 1, 1] },
  };
  const A_BASE = {
    '':     { o: [-1, 0, 2, 2, 2, 0], f: [0, 1, 2, 3, 4, 1] },
    'm':    { o: [-1, 0, 2, 2, 1, 0], f: [0, 1, 3, 4, 2, 1] },
    '7':    { o: [-1, 0, 2, 0, 2, 0], f: [0, 1, 3, 1, 4, 1] },
    'maj7': { o: [-1, 0, 2, 1, 2, 0], f: [0, 1, 3, 2, 4, 1] },
    'm7':   { o: [-1, 0, 2, 0, 1, 0], f: [0, 1, 3, 1, 2, 1] },
    'sus4': { o: [-1, 0, 2, 2, 3, 0], f: [0, 1, 2, 3, 4, 1] },
  };

  // 常用木吉他斜線低音開放指法（完整涵蓋後端辨識的開放轉位與華語流行 IV/V 屬掛留和弦）
  const SLASH_VOICINGS = {
    '7:/11':   { p: [-1, 2, 0, 0, 3, 3], f: [0, 1, 0, 0, 3, 4] }, // G/B
    '7:/2':    { p: [-1, -1, 0, 0, 0, 3], f: [0, 0, 0, 0, 0, 3] }, // G/D
    '7:/9':    { p: [-1, 0, 0, 0, 0, 3], f: [0, 0, 0, 0, 0, 3] }, // G/A (D調 IV/V)
    '7:7/11':  { p: [-1, 2, 0, 0, 0, 1], f: [0, 2, 0, 0, 0, 1] }, // G7/B
    '0:/4':    { p: [0, 3, 2, 0, 1, 0],  f: [0, 3, 2, 0, 1, 0] }, // C/E
    '0:/7':    { p: [3, 3, 2, 0, 1, 0],  f: [3, 4, 2, 0, 1, 0] }, // C/G
    '0:/2':    { p: [-1, -1, 0, 0, 1, 0], f: [0, 0, 0, 0, 1, 0] }, // C/D (G調 IV/V)
    '2:/6':    { p: [2, -1, 0, 2, 3, 2], f: [1, 0, 0, 2, 4, 3] }, // D/F#
    '2:/9':    { p: [-1, 0, 0, 2, 3, 2], f: [0, 0, 0, 1, 3, 2] }, // D/A
    '2:/4':    { p: [0, -1, 0, 2, 3, 2], f: [0, 0, 0, 1, 3, 2] }, // D/E (A調 IV/V)
    '2:7/6':   { p: [2, -1, 0, 2, 1, 2], f: [2, 0, 0, 3, 1, 4] }, // D7/F#
    '4:/8':    { p: [4, -1, 2, 1, 0, 0], f: [4, 0, 2, 1, 0, 0] }, // E/G#
    '4:7/8':   { p: [4, 2, 0, 1, 0, 0],  f: [4, 2, 0, 1, 0, 0] }, // E7/G#
    '4:m/2':   { p: [-1, -1, 0, 0, 0, 0], f: [0, 0, 0, 0, 0, 0] }, // Em/D
    '4:m7/2':  { p: [-1, -1, 0, 0, 3, 0], f: [0, 0, 0, 0, 3, 0] }, // Em7/D
    '9:/1':    { p: [-1, 4, 2, 2, 2, -1], f: [0, 4, 1, 1, 1, 0], b: { fr: 2, s0: 2, s1: 4 } }, // A/C#
    '9:/11':   { p: [-1, 2, 2, 2, 2, 0],  f: [0, 1, 1, 1, 1, 0], b: { fr: 2, s0: 1, s1: 4 } }, // A/B (E調 IV/V)
    '9:7/1':   { p: [-1, 4, 2, 2, 2, 3],  f: [0, 4, 1, 1, 1, 2], b: { fr: 2, s0: 2, s1: 4 } }, // A7/C#
    '11:7/3':  { p: [-1, -1, 1, 2, 0, 2], f: [0, 0, 1, 2, 0, 3] }, // B7/D#
    '9:m/7':   { p: [3, -1, 2, 2, 1, 0], f: [4, 0, 2, 3, 1, 0] }, // Am/G
    '9:m7/7':  { p: [3, -1, 2, 0, 1, 0], f: [3, 0, 2, 0, 1, 0] }, // Am7/G
    '5:/0':    { p: [-1, 3, 3, 2, 1, 1], f: [0, 3, 4, 2, 1, 1], b: { fr: 1, s0: 4, s1: 5 } }, // F/C
    '5:/7':    { p: [3, -1, 3, 2, 1, 1], f: [3, 0, 4, 2, 1, 1], b: { fr: 1, s0: 4, s1: 5 } }, // F/G (C調 IV/V)
    '5:/9':    { p: [-1, 0, 3, 2, 1, 1], f: [0, 0, 3, 2, 1, 1], b: { fr: 1, s0: 4, s1: 5 } }, // F/A
    '5:maj7/9':{ p: [-1, 0, 3, 2, 1, 0], f: [0, 0, 3, 2, 1, 0] }, // Fmaj7/A
    '10:/0':   { p: [-1, 3, 3, 3, 3, 1], f: [0, 3, 3, 3, 3, 1], b: { fr: 3, s0: 1, s1: 4 } }, // Bb/C (F調 IV/V)
    '2:m/0':   { p: [-1, 3, 0, 2, 3, 1], f: [0, 3, 0, 2, 4, 1] }, // Dm/C
    '2:m7/0':  { p: [-1, 3, 0, 2, 1, 1], f: [0, 3, 0, 2, 1, 1], b: { fr: 1, s0: 4, s1: 5 } }, // Dm7/C
  };

  // 新手簡易模式小 F（xx3211，免 6 弦全封閉大橫按）
  const SIMPLE_OPEN_F = { p: [-1, -1, 3, 2, 1, 1], f: [0, 0, 3, 2, 1, 1], b: { fr: 1, s0: 4, s1: 5 } };

  function getVoicing(rootPc, qual, bassPc, useSimple) {
    const r = ((rootPc % 12) + 12) % 12;
    const q = ['m', '7', 'maj7', 'm7', 'sus4'].includes(qual) ? qual : '';
    if (useSimple && r === 5 && q === '') return SIMPLE_OPEN_F;
    if (bassPc != null && isFinite(bassPc)) {
      const b = ((bassPc % 12) + 12) % 12;
      if (b !== r) {
        const sh = SLASH_VOICINGS[r + ':' + q + '/' + b];
        if (sh) return sh;
      }
    }
    const hit = OPEN_VOICINGS[r + ':' + q];
    if (hit) return hit;
    // 選比較低把位的 E 型或 A 型封閉
    const eFret = (r - 4 + 12) % 12;
    const aFret = (r - 9 + 12) % 12;
    const useA = aFret >= 1 && aFret <= 6 && (eFret === 0 || aFret < eFret);
    const fr = useA ? aFret : (eFret || 12);
    const tpl = useA ? A_BASE[q] : E_BASE[q];
    return {
      p: tpl.o.map(v => v < 0 ? -1 : v + fr),
      f: tpl.f.slice(),
      b: { fr, s0: useA ? 1 : 0, s1: 5 },
    };
  }

  function chordLabel(rootPc, qual, playKeyPc, bassPc) {
    const r = ((rootPc % 12) + 12) % 12;
    const pk = ((playKeyPc % 12) + 12) % 12;
    const useFlat = FLAT_KEYS.has(pk);
    const tbl = useFlat ? FLAT_NAMES : SHARP_NAMES;
    // 依調號與級數拼寫：調內和弦一律照調號（B 調的 III 寫 D#7、F# 調的 III 寫 A#，絕不寫成 Eb7／Bb）；
    // 只有調外借用的 bII／bIII／bVI／bVII 大三／屬七寫降記號（C 調 Ab → Bb7 → C、G 調 Bb），小三和弦維持調號拼法
    const isMajLike = !qual || qual === '7' || qual === 'maj7' || qual === 'sus4';
    const deg = (r - pk + 12) % 12;
    const rootNm = (isMajLike && (deg === 1 || deg === 3 || deg === 8 || deg === 10)) ? FLAT_NAMES[r] : tbl[r];
    let out = rootNm + (qual || '');
    if (bassPc != null && isFinite(bassPc)) {
      const b = ((bassPc % 12) + 12) % 12;
      if (b !== r) {
        // 大三度轉位低音依真實樂理拼寫（A/C#、B7/D#、D/F#、E/G#，絕不拼成 A/Db 或 B7/Eb）
        const isMaj3Inv = ((b - r + 12) % 12 === 4) && (r === 2 || r === 4 || r === 7 || r === 9 || r === 11);
        out += '/' + (isMaj3Inv ? SHARP_NAMES[b] : tbl[b]);
      }
    }
    return out;
  }

  // 民謠／流行／搖滾／6/8／華爾滋刷法與分解／拍弦指法庫（精簡實戰，涵蓋華語／歐美／日文／韓文主流拍號與曲風）
  const STRUM_PATTERNS = [
    { id: 'folk',    name: '民謠經典',   pat: '↓ ↓↑ ↑↓↑',   steps: ['D', '.', 'D', 'U', '.', 'U', 'D', 'U'], tip: '萬用流行民謠 8 拍刷法（↓往下、↑往上，適合每 4 拍換和弦）' },
    { id: 'ballad',  name: '抒情慢刷',   pat: '↓ ↓↑ ↓ ↓↑',   steps: ['D', '.', 'D', 'U', 'D', '.', 'D', 'U'], tip: '溫柔連貫 2+2 對稱抒情刷法，每 2 拍或 4 拍換和弦都流暢自然' },
    { id: 'strum68', name: '6/8 搖擺刷', pat: '↓ · ·↑ ↓ ↓↑', steps: ['D', '.', '.', 'U', 'D', '.', 'D', 'U'], tip: '6/8・12/8 拍抒情搖擺刷法（如〈Perfect〉〈魚仔〉），重拍沉穩、反拍輕勾' },
    { id: 'rock',    name: '輕快搖滾',   pat: '↓ ↓↑ ×↑↓↑',  steps: ['D', '.', 'D', 'U', 'X', 'U', 'D', 'U'], tip: '帶第 3 拍切音推進的輕快搖滾刷法' },
    { id: 'chuck',   name: '切音律動',   pat: '↓ × ↑↓ ×↑',  steps: ['D', '.', 'X', 'U', 'D', '.', 'X', 'U'], tip: '帶右手切音悶刷（×）的 R&B／流行中板律動刷法' },
    { id: 'jpop',    name: '快歌切拍',   pat: '↓↑×↑ ↓↑×↑',  steps: ['D', 'U', 'X', 'U', 'D', 'U', 'X', 'U'], tip: '116–145 BPM J-Pop／K-Pop／舞曲四拍切拍刷法，2、4 拍切音緊咬鼓點' },
    { id: 'drive',   name: '疾走搖滾',   pat: '↓ · ↓ · ↓↑↓↑', steps: ['D', '.', 'D', '.', 'D', 'U', 'D', 'U'], tip: '146+ BPM 超快動漫／搖滾疾走刷法，前兩拍穩重留白、後兩拍俐落掃弦不抽筋' },
    { id: 'waltz',   name: '華爾滋三拍', pat: '↓ · ↓ · ↓ ·', steps: ['D', '.', 'D', '.', 'D', '.', 'D', '.'], tip: '3/4 拍華爾滋圓舞曲強弱弱三拍刷法' },
  ];
  const PICK_PATTERNS = [
    { id: 'pick2',     name: '2拍抒情分解', pat: 'T 3 2 3 | T 3 2 3',         steps: ['T', '3', '2', '3', 'T', '3', '2', '3'],     tip: '每 2 拍回到根音 T，專為 2 拍換和弦木吉他抒情曲設計' },
    { id: 'classic',   name: '經典分解',   pat: 'T 3 2 3 1 3 2 3',           steps: ['T', '3', '2', '3', '1', '3', '2', '3'],     tip: '經典 8 拍民謠分解（T=根音弦，3/2/1=下三弦）' },
    { id: 'flow',      name: '抒情上行',   pat: 'T 3 2 1 2 3 2 1',           steps: ['T', '3', '2', '1', '2', '3', '2', '1'],     tip: '溫柔流水分解指法，適合慢板抒情主歌與韓劇 OST' },
    { id: 'pick68',    name: '6/8 圓弧分解', pat: 'T 3 2 1 | T 3 2 1',        steps: ['T', '3', '2', '1', 'T', '3', '2', '1'],     tip: '6/8・12/8 拍搖曳圓弧分解指法，每兩大拍回到根音溫柔流暢' },
    { id: 'fastpick',  name: '律動拍弦',   pat: 'T (123) × (123) T (123) × (123)', steps: ['T', '123', 'X', '123', 'T', '123', 'X', '123'], tip: '115+ BPM 快歌與 R&B 拍弦切音指法，2、4 拍悶音切拍超帶感' },
    { id: 'pinch',     name: '雙音抓弦',   pat: 'T 3 (12) 3 T 3 (12) 3',     steps: ['T', '3', '12', '3', 'T', '3', '12', '3'],   tip: '第 1、2 弦雙音同抓，節奏更立體' },
    { id: 'simple4',   name: '四拍簡抓',   pat: 'T (123) 3 (123)',           steps: ['T', '.', '123', '.', '3', '.', '123', '.'], tip: '新手最易上手的四拍穩抓指法（極快歌指法也好跟）' },
    { id: 'waltzpick', name: '華爾滋分解', pat: 'T · 3 · (12) ·',            steps: ['T', '.', '3', '.', '12', '.', '3', '.'],    tip: '3/4 拍華爾滋優雅三拍指法（1拍根音、2拍三弦、3拍高音雙弦）' },
  ];

  function stepDisplayText(tok) {
    if (tok === 'D') return '↓';
    if (tok === 'U') return '↑';
    if (tok === 'X') return '×';
    if (tok === '.') return '·';
    if (tok === '12') return '(12)';
    if (tok === '123') return '(123)';
    return String(tok || '');
  }

  function medianChordBeats(data, bpmNow) {
    const ch = (data && Array.isArray(data.chords)) ? data.chords : [];
    if (!ch.length) return 4;
    const bDur = 60 / (Number(bpmNow) || 92);
    const vals = [];
    for (let i = 0; i < Math.min(ch.length, 80); i++) {
      const d = Number(ch[i].d) || 0;
      if (d >= bDur * 0.6) vals.push(d / bDur);
    }
    if (!vals.length) return 4;
    vals.sort((a, b) => a - b);
    return vals[Math.floor(vals.length / 2)];
  }

  function recommendPatterns(bpm, data) {
    const b = Number(bpm) || 92;
    const d = data || gSt.data;
    const bpb = d ? getBeatsPerBar(d, getCleanBeats(d, b)) : 4;
    // 1) 3/4 拍華爾滋圓舞曲：專屬三拍華爾滋指法／刷法
    if (bpb === 3) return { mode: 'pick', strumId: 'waltz', pickId: 'waltzpick' };
    // 2) 6/8・12/8 複拍子（bpb === 2）：慢板抒情配 6/8 圓弧分解、中快板配 6/8 搖擺刷
    if (bpb === 2) return { mode: b < 72 ? 'pick' : 'strum', strumId: 'strum68', pickId: 'pick68' };
    const medB = medianChordBeats(d, b);
    const fastChanges = medB <= 2.65;
    // 3) 慢板抒情（<= 78 BPM）或中慢板 2 拍換和弦木吉他曲（<= 88 BPM）：優先推薦分解指法／對稱抒情慢刷
    const mode = (b <= 78 || (b <= 88 && fastChanges)) ? 'pick' : 'strum';
    // 4) 刷法適配：>=146 BPM 疾走搖滾（手不抽筋）| 116-145 BPM 快歌切拍 | 104-115 BPM 輕快搖滾 | 92-103 2拍換用切音律動 | 慢板抒情慢刷 | 中板民謠經典
    const strumId = b >= 146
      ? 'drive'
      : (b >= 116 ? 'jpop' : (b >= 104 ? 'rock' : ((b >= 90 && fastChanges) ? 'chuck' : ((b <= 88 || fastChanges) ? 'ballad' : 'folk'))));
    // 5) 指法適配：>=146 BPM 四拍簡抓好跟拍 | 116-145 BPM 律動拍弦 | <=96 且 2 拍換用 2 拍抒情分解 | <=72 抒情上行 | >=98 雙音抓弦 | 其他經典分解
    const pickId = b >= 146
      ? 'simple4'
      : (b >= 116 ? 'fastpick' : (fastChanges && b <= 96 ? 'pick2' : (b <= 72 ? 'flow' : (b >= 98 ? 'pinch' : 'classic'))));
    return { mode, strumId, pickId };
  }

  function sectionModeAt(data, idx) {
    const chs = (data && Array.isArray(data.chords)) ? data.chords : [];
    if (!chs.length) return 's';
    const c = chs[Math.max(0, Math.min(chs.length - 1, idx || 0))];
    if (c && (c.sec === 'p' || c.sec === 's')) return c.sec;
    const dur = Number(data && data.dur) || (chs[chs.length - 1].t + (chs[chs.length - 1].d || 2)) || 180;
    const frac = dur > 0 ? ((Number(c && c.t) || 0) / dur) : 0.5;
    // 舊快取無 sec 欄位時的平滑推估：前段主歌指法、中段副歌刷法、間奏回指法、尾副歌刷法
    if (frac < 0.24 || (frac >= 0.46 && frac < 0.60)) return 'p';
    return 's';
  }

  function getActivePattern(bpm, preferPick, strumId, pickId, hybridSec) {
    const rec = recommendPatterns(bpm, gSt.data);
    let usePick;
    if (preferPick === 'hybrid') usePick = (hybridSec === 'p');
    else usePick = (preferPick === true) ? true : (preferPick === false ? false : (rec.mode === 'pick'));
    if (usePick) {
      const hit = PICK_PATTERNS.find(p => p.id === pickId) || PICK_PATTERNS.find(p => p.id === rec.pickId) || PICK_PATTERNS[0];
      return { mode: 'pick', lbl: '指法', list: PICK_PATTERNS, recMode: rec.mode, recId: rec.pickId, hybrid: preferPick === 'hybrid', ...hit };
    }
    const hit = STRUM_PATTERNS.find(p => p.id === strumId) || STRUM_PATTERNS.find(p => p.id === rec.strumId) || STRUM_PATTERNS[0];
    return { mode: 'strum', lbl: '刷法', list: STRUM_PATTERNS, recMode: rec.mode, recId: rec.strumId, hybrid: preferPick === 'hybrid', ...hit };
  }

  function getSongBarPhase(data, cleanBeats, bpmNow) {
    if (!data || !Array.isArray(data.chords) || !data.chords.length) return 0;
    if (data._barPhaseRef === cleanBeats && data._barPhase != null) return data._barPhase;
    const bpb = getBeatsPerBar(data, cleanBeats);
    const modN = (bpb === 3) ? 3 : 4;
    // 優先使用 Beat This! 神經網路輸出的真實小節第一拍（downbeats / bar_phase），零相位猜測誤差！
    if (Array.isArray(data.downbeats) && data.downbeats.length >= 2 && cleanBeats && cleanBeats.length) {
      const votes = new Array(modN).fill(0);
      for (let i = 0; i < data.downbeats.length; i++) {
        const dt = Number(data.downbeats[i]);
        let bestJ = 0, bestD = 1e9;
        for (let j = 0; j < cleanBeats.length; j++) {
          const dd = Math.abs(cleanBeats[j] - dt);
          if (dd < bestD) { bestD = dd; bestJ = j; }
          else if (cleanBeats[j] > dt + 1.5) break;
        }
        if (bestD < 0.16) votes[((bestJ % modN) + modN) % modN] += 1;
      }
      if (votes.some(v => v > 0)) {
        let bestP = 0;
        for (let k = 1; k < modN; k++) if (votes[k] > votes[bestP]) bestP = k;
        data._barPhaseRef = cleanBeats;
        data._barPhase = bestP;
        return bestP;
      }
    }
    if (isFinite(data.bar_phase) && data.bar_phase >= 0 && data.bar_phase < modN) {
      data._barPhaseRef = cleanBeats;
      data._barPhase = data.bar_phase | 0;
      return data._barPhase;
    }
    const votes = new Array(modN).fill(0);
    const bDurEst = 60 / (Number(bpmNow) || 92);
    const minVotesDur = bDurEst * (bpmNow >= 110 ? 1.6 : 2.4);
    for (let i = 0; i < data.chords.length; i++) {
      const dSeg = Number(data.chords[i].d) || 0;
      if (dSeg < minVotesDur) continue;
      const ts = data.chords[i].t;
      let bi = 0;
      if (cleanBeats && cleanBeats.length) {
        let bestD = 1e9;
        for (let j = 0; j < cleanBeats.length; j++) {
          const dd = Math.abs(cleanBeats[j] - ts);
          if (dd < bestD) { bestD = dd; bi = j; }
          else if (cleanBeats[j] > ts + 1.8) break;
        }
      } else {
        bi = Math.max(0, Math.round(ts / bDurEst));
      }
      votes[((bi % modN) + modN) % modN] += Math.min(modN, dSeg / bDurEst);
    }
    let bestP = 0;
    for (let k = 1; k < modN; k++) if (votes[k] > votes[bestP]) bestP = k;
    data._barPhaseRef = cleanBeats;
    data._barPhase = bestP;
    return bestP;
  }

  // 取得全曲每小節拍數（2＝6/8複拍子每小節兩大拍、3＝3/4圓舞曲、4＝標準4/4），供前端避免 6/8 被 %4 截斷半小節！
  function getBeatsPerBar(data, cleanBeats) {
    if (!data) return 4;
    if (data._bpbRef === cleanBeats && data._bpb) return data._bpb;
    let bpb = (isFinite(data.beats_per_bar) && (data.beats_per_bar === 2 || data.beats_per_bar === 3 || data.beats_per_bar === 4))
      ? (data.beats_per_bar | 0) : 0;
    if (!bpb && Array.isArray(data.downbeats) && data.downbeats.length >= 4 && Array.isArray(cleanBeats) && cleanBeats.length >= 8) {
      const diffs = [];
      let prevIdx = -1;
      for (let i = 0; i < data.downbeats.length; i++) {
        const dt = Number(data.downbeats[i]);
        let bestJ = 0, bestD = 1e9;
        for (let j = 0; j < cleanBeats.length; j++) {
          const dd = Math.abs(cleanBeats[j] - dt);
          if (dd < bestD) { bestD = dd; bestJ = j; }
          else if (cleanBeats[j] > dt + 1.5) break;
        }
        if (bestD <= 0.18) {
          if (prevIdx >= 0 && bestJ > prevIdx) {
            const df = bestJ - prevIdx;
            if (df >= 2 && df <= 6) diffs.push(df);
          }
          prevIdx = bestJ;
        }
      }
      if (diffs.length >= 3) {
        diffs.sort((a, b) => a - b);
        const med = diffs[diffs.length >> 1];
        if (med === 2 || med === 3 || med === 4) bpb = med;
      }
    }
    if (!bpb) bpb = 4;
    data._bpbRef = cleanBeats;
    data._bpb = bpb;
    return bpb;
  }

  // 直接對齊 Beat This! 每小節真實第一拍（downbeats[]）：4/4 逐小節歸零、6/8（每小節 2 大拍）兩小節成對配齊 4 拍完整樂句不截斷、3/4 依 3 拍循環！
  function beatInBarAt(bi, cleanBeats, data, barPhase) {
    const bpb = getBeatsPerBar(data, cleanBeats);
    if (data && Array.isArray(data.downbeats) && data.downbeats.length >= 2 && Array.isArray(cleanBeats) && bi >= 0 && bi < cleanBeats.length) {
      const tB = cleanBeats[bi];
      const dbs = data.downbeats;
      if (tB >= Number(dbs[0]) - 0.14) {
        let lo = 0, hi = dbs.length - 1, idx = 0;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (Number(dbs[mid]) <= tB + 0.14) { idx = mid; lo = mid + 1; }
          else hi = mid - 1;
        }
        const anchorIdx = (bpb === 2) ? (idx & ~1) : idx;
        const dbT = Number(dbs[anchorIdx]);
        let dbBi = bi, bestD = Math.abs(cleanBeats[bi] - dbT);
        const minWalk = Math.max(0, bi - 10);
        for (let k = bi - 1; k >= minWalk; k--) {
          const dd = Math.abs(cleanBeats[k] - dbT);
          if (dd < bestD) { bestD = dd; dbBi = k; }
          else if (cleanBeats[k] < dbT - 0.5) break;
        }
        if (bestD <= 0.18) {
          const modN = (bpb === 3) ? 3 : 4;
          return (((bi - dbBi) % modN) + modN) % modN;
        }
      }
    }
    const modN = (bpb === 3) ? 3 : 4;
    return (((bi - (barPhase | 0)) % modN) + modN) % modN;
  }

  function beatTagForTime(ct, beats, bpm, barPhase, data) {
    const bp = isFinite(barPhase) ? (barPhase | 0) : 0;
    if (Array.isArray(beats) && beats.length >= 2) {
      let bi = 0;
      for (let i = 0; i < beats.length; i++) {
        if (beats[i] <= ct + 0.04) bi = i; else break;
      }
      const b0 = beats[bi];
      const bDur = (bi + 1 < beats.length) ? Math.max(0.2, beats[bi + 1] - b0) : (bi > 0 ? Math.max(0.2, b0 - beats[bi - 1]) : (60 / (Number(bpm) || 92)));
      const frac = Math.max(0, (ct - b0) / bDur);
      if (frac >= 0.70) return (beatInBarAt(Math.min(beats.length - 1, bi + 1), beats, data, bp) + 1) + '拍';
      if (frac >= 0.34) return (beatInBarAt(bi, beats, data, bp) + 1) + '.5拍';
      return (beatInBarAt(bi, beats, data, bp) + 1) + '拍';
    }
    const bDur = 60 / (Number(bpm) || 92);
    const bi = Math.max(0, Math.round(ct / bDur));
    const modN = (getBeatsPerBar(data, beats) === 3) ? 3 : 4;
    return ((((bi - bp) % modN) + modN) % modN + 1) + '拍';
  }
  function countCleanBeatsInSpan(beats, tStart, tEnd, bDurFallback) {
    if (Array.isArray(beats) && beats.length >= 2) {
      let cnt = 0;
      for (let i = 0; i < beats.length; i++) {
        const bt = beats[i];
        if (bt >= tStart - 0.08 && bt < tEnd - 0.08) cnt++;
        else if (bt >= tEnd) break;
      }
      if (cnt >= 1) return cnt;
    }
    return Math.max(1, Math.round(Math.max(0.1, tEnd - tStart) / Math.max(0.2, bDurFallback || 0.65)));
  }
  function formatSheetBeatBadge(si, ct, beats, bpm, barPhase, data, ks, playKeyPc, carryFromT) {
    const pos = beatTagForTime(ct, beats, bpm, barPhase, data);
    const run = chordRunInfo(si, ks, playKeyPc, bpm);
    const bDur = 60 / (Number(bpm) || 92);
    const durB = (run && run.beats >= 1) ? run.beats : Math.max(1, Math.round((Number(data && data.chords && data.chords[si] && data.chords[si].d) || 1) / bDur));
    // 延續前段／前奏的和弦：優先依真實 cleanBeats 計算從句首到結束的剩餘拍數，與跑道＆伴奏 100% 同拍同數！
    if (typeof carryFromT === 'number' && isFinite(carryFromT)) {
      const seg = data && data.chords && data.chords[si];
      const endT = (run && isFinite(run.t1)) ? run.t1 : (seg ? ((Number(seg.t) || 0) + (Number(seg.d) || 0.5)) : (carryFromT + bDur));
      const remB = Math.max(1, Math.min(durB, countCleanBeatsInSpan(beats, carryFromT, endT, bDur)));
      return {
        durText: '續彈' + remB + '拍',
        posText: '延續',
        title: '延續前段和弦，本句再彈約 ' + remB + ' 拍（整段共 ' + durB + ' 拍）',
      };
    }
    // 清楚分開兩件事，簡潔防撞版：和弦上方標「彈幾拍」、下方切點標「幾拍進」
    return {
      durText: '彈' + durB + '拍',
      posText: pos + '進',
      title: '第 ' + pos + ' 進和弦，共彈 ' + durB + ' 拍',
    };
  }

  function voicingMidis(v, capo) {
    const out = [];
    for (let s = 0; s < 6; s++) {
      if (v.p[s] >= 0) out.push(OPEN_MIDI[s] + v.p[s] + (capo || 0));
    }
    return out;
  }

  function calcChordBaseFret(v) {
    const fretted = v.p.filter(x => x > 0);
    if (!fretted.length) return 1;
    const minF = Math.min(...fretted);
    const maxF = Math.max(...fretted);
    const hasOpen = v.p.some(x => x === 0);
    // 純封閉或所有按弦都在 >= 2 品（無空弦 0，如 Bm / F#m / B / F# / Cm / Gm / C#m / G#m），一律改以 minF 起畫並標把位
    if (minF >= 2 && !hasOpen) return minF;
    return maxF <= 4 ? 1 : minF;
  }

  function renderChordSvg(rootPc, qual, showNotes, bassPc, useSimple, playKeyPc) {
    const v = getVoicing(rootPc, qual, bassPc, useSimple);
    const baseFret = calcChordBaseFret(v);
    const left = 26, top = 19, sw = 12, fh = 16, numFrets = 4;
    const width = sw * 5;
    const rPc = ((rootPc % 12) + 12) % 12;
    const keyRef = isFinite(playKeyPc) ? ((playKeyPc % 12) + 12) % 12 : rPc;
    const noteTbl = FLAT_KEYS.has(keyRef) ? FLAT_NAMES : SHARP_NAMES;
    let svg = '<svg viewBox="0 0 100 106" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">';
    // 琴枕（第 1 把位粗線）或把位標記（如 2fr / 3fr / 10fr）
    if (baseFret === 1) {
      svg += `<rect x="${left - 1}" y="${top - 2}" width="${width + 2}" height="3.5" rx="1.5" fill="#e6ecf8"/>`;
    } else {
      const frFs = baseFret >= 10 ? '8.5' : '9.5';
      svg += `<text x="${left - 6.5}" y="${top + fh * 0.68}" text-anchor="end" fill="#d2e0ff" font-size="${frFs}" font-weight="800" font-family="system-ui">${baseFret}fr</text>`;
      svg += `<line x1="${left}" y1="${top}" x2="${left + width}" y2="${top}" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/>`;
    }
    // 4 條品格橫線
    for (let f = 1; f <= numFrets; f++) {
      const y = top + f * fh;
      svg += `<line x1="${left}" y1="${y}" x2="${left + width}" y2="${y}" stroke="rgba(255,255,255,.18)" stroke-width="1"/>`;
    }
    // 6 條弦直線（底部標出每條弦實際按下去發出的音名，根音亮藍標示，悶音顯示淡點）
    for (let s = 0; s < 6; s++) {
      const x = left + s * sw;
      const w = (1.55 - s * 0.14).toFixed(2);
      svg += `<line x1="${x}" y1="${top}" x2="${x}" y2="${top + numFrets * fh}" stroke="rgba(255,255,255,.34)" stroke-width="${w}"/>`;
      const pos = v.p[s];
      if (pos < 0) {
        svg += `<text x="${x}" y="${top - 6}" text-anchor="middle" fill="#8b91a0" font-size="10" font-weight="700" font-family="system-ui">×</text>`;
      } else if (pos === 0) {
        svg += `<circle cx="${x}" cy="${top - 9.5}" r="3.1" fill="none" stroke="rgba(255,255,255,.88)" stroke-width="1.4"/>`;
      }
      if (showNotes) {
        if (pos < 0) {
          svg += `<text x="${x}" y="${top + numFrets * fh + 13}" text-anchor="middle" fill="rgba(180,188,204,.38)" font-size="8.5" font-family="system-ui">·</text>`;
        } else {
          const pc = (OPEN_MIDI[s] + pos) % 12;
          const nm = noteTbl[pc];
          const isRoot = pc === rPc;
          const fs = nm.length > 1 ? '8.2' : '9.2';
          const fill = isRoot ? '#ffffff' : 'rgba(226,232,242,.88)';
          const fw = isRoot ? '800' : '600';
          svg += `<text x="${x}" y="${top + numFrets * fh + 13}" text-anchor="middle" fill="${fill}" font-size="${fs}" font-weight="${fw}" font-family="system-ui">${nm}</text>`;
        }
      }
    }
    // 橫按封閉條（barre）
    if (v.b && v.b.fr >= baseFret && v.b.fr <= baseFret + numFrets - 1) {
      const rf = v.b.fr - baseFret + 1;
      const y = top + (rf - 0.5) * fh;
      const x0 = left + v.b.s0 * sw;
      const x1 = left + v.b.s1 * sw;
      const bNum = (v.f && v.f[v.b.s0]) ? String(v.f[v.b.s0]) : '1';
      svg += `<rect x="${x0 - 5}" y="${y - 4.8}" width="${(x1 - x0) + 10}" height="9.6" rx="4.8" fill="#ffffff"/>`;
      svg += `<text x="${x0}" y="${y + 3}" text-anchor="middle" fill="#090b10" font-size="8.5" font-weight="800" font-family="system-ui">${bNum}</text>`;
    }
    // 按弦圓點與手指編號 1-4
    for (let s = 0; s < 6; s++) {
      const pos = v.p[s];
      if (pos <= 0) continue;
      if (v.b && pos === v.b.fr && s >= v.b.s0 && s <= v.b.s1) continue;
      const rf = pos - baseFret + 1;
      if (rf < 1 || rf > numFrets) continue;
      const x = left + s * sw;
      const y = top + (rf - 0.5) * fh;
      const fnum = v.f && v.f[s] ? String(v.f[s]) : '';
      svg += `<circle cx="${x}" cy="${y}" r="5.1" fill="#ffffff" stroke="rgba(255,255,255,.88)" stroke-width="0.9"/>`;
      if (fnum) {
        svg += `<text x="${x}" y="${y + 3}" text-anchor="middle" fill="#090b10" font-size="8.5" font-weight="800" font-family="system-ui">${fnum}</text>`;
      }
    }
    svg += '</svg>';
    return svg;
  }

  const _miniSvgDataCache = new Map();
  function makeMiniChordImg(rootPc, qual, bassPc, useSimple) {
    const k = rootPc + '|' + qual + '|' + (bassPc == null ? '' : bassPc) + '|' + (useSimple ? 1 : 0);
    let uri = _miniSvgDataCache.get(k);
    if (!uri) {
      uri = 'data:image/svg+xml;utf8,' + encodeURIComponent(renderMiniChordSvg(rootPc, qual, bassPc, useSimple));
      if (_miniSvgDataCache.size > 240) _miniSvgDataCache.clear();
      _miniSvgDataCache.set(k, uri);
    }
    const img = document.createElement('img');
    img.className = 'gtrMiniImg';
    img.src = uri;
    img.alt = '';
    img.width = 32;
    img.height = 21;
    img.decoding = 'async';
    return img;
  }

  function renderMiniChordSvg(rootPc, qual, bassPc, useSimple) {
    const v = getVoicing(rootPc, qual, bassPc, useSimple);
    const baseFret = calcChordBaseFret(v);
    const top = 7.5, fh = 5.4, numFrets = 4;
    const left = baseFret === 1 ? 10.5 : 19.5;
    const sw = baseFret === 1 ? 5.8 : 5.3;
    const width = sw * 5;
    let svg = '<svg viewBox="0 0 50 32" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">';
    if (baseFret === 1) {
      svg += `<rect x="${left - 0.8}" y="${top - 1.4}" width="${width + 1.6}" height="2.2" rx="1" fill="#edf2ff"/>`;
    } else {
      const frFs = baseFret >= 10 ? '7.2' : '8.4';
      svg += `<text x="${left - 3.3}" y="${top + fh * 0.96}" text-anchor="end" fill="#d6e4ff" font-size="${frFs}" font-weight="800" letter-spacing="-0.3" font-family="system-ui">${baseFret}fr</text>`;
      svg += `<line x1="${left}" y1="${top}" x2="${left + width}" y2="${top}" stroke="rgba(255,255,255,.38)" stroke-width="0.9"/>`;
    }
    for (let f = 1; f <= numFrets; f++) {
      const y = top + f * fh;
      svg += `<line x1="${left}" y1="${y}" x2="${left + width}" y2="${y}" stroke="rgba(255,255,255,.22)" stroke-width="0.8"/>`;
    }
    for (let s = 0; s < 6; s++) {
      const x = left + s * sw;
      svg += `<line x1="${x}" y1="${top}" x2="${x}" y2="${top + numFrets * fh}" stroke="rgba(255,255,255,.38)" stroke-width="0.9"/>`;
      const pos = v.p[s];
      if (pos < 0) {
        svg += `<path d="M${x - 1.5} ${top - 5.2}L${x + 1.5} ${top - 2.2}M${x + 1.5} ${top - 5.2}L${x - 1.5} ${top - 2.2}" stroke="#8c95a8" stroke-width="1.15" stroke-linecap="round"/>`;
      } else if (pos === 0) {
        svg += `<circle cx="${x}" cy="${top - 3.7}" r="1.65" fill="none" stroke="#c8d8ff" stroke-width="1.05"/>`;
      }
    }
    if (v.b && v.b.fr >= baseFret && v.b.fr <= baseFret + numFrets - 1) {
      const rf = v.b.fr - baseFret + 1;
      const y = top + (rf - 0.5) * fh;
      const x0 = left + v.b.s0 * sw;
      const x1 = left + v.b.s1 * sw;
      svg += `<rect x="${x0 - 2.2}" y="${y - 2.1}" width="${(x1 - x0) + 4.4}" height="4.2" rx="2.1" fill="#89a8ff"/>`;
    }
    for (let s = 0; s < 6; s++) {
      const pos = v.p[s];
      if (pos <= 0) continue;
      if (v.b && pos === v.b.fr && s >= v.b.s0 && s <= v.b.s1) continue;
      const rf = pos - baseFret + 1;
      if (rf < 1 || rf > numFrets) continue;
      const x = left + s * sw;
      const y = top + (rf - 0.5) * fh;
      svg += `<circle cx="${x}" cy="${y}" r="2.25" fill="#9bb7ff" stroke="#ffffff" stroke-width="0.65"/>`;
    }
    svg += '</svg>';
    return svg;
  }

  // 一鍵推薦最佳 Capo（掃描 0–7 格，依和弦時長加權：開放好按和弦加分、封閉扣分；並回傳 capo 0 封閉占比）
  const EASY_OPEN = new Set(['0:', '0:maj7', '2:', '2:m', '2:7', '2:m7', '4:', '4:m', '4:7', '4:m7', '5:maj7', '7:', '7:7', '9:', '9:m', '9:7', '9:m7']);
  function recommendCapo(chords, keyShift, simple) {
    if (!Array.isArray(chords) || !chords.length) return { capo: 0, score: 0, score0: 0, barre0Ratio: 0 };
    let bestCapo = 0, bestScore = -1e9, score0 = 0, barre0Dur = 0, totDur = 0;
    for (const seg of chords) totDur += Math.min(8, Math.max(0.5, Number(seg.d) || 1));
    for (let c = 0; c <= 7; c++) {
      // 實戰吉他手優先用 Capo 0–4（音色渾厚好聽）；Capo 5 以上指板過窄、音色偏尖，按總時長比例扣分（例：Db 調優先推 Capo 1 彈 C 調而非 Capo 6）
      let sc = c >= 5 ? -0.85 * (c - 4) * totDur : 0;
      for (const seg of chords) {
        const w = Math.min(8, Math.max(0.5, Number(seg.d) || 1));
        const shp = ((seg.r + keyShift - c) % 12 + 120) % 12;
        const q = simple ? (seg.sq || '') : (seg.q || '');
        const v = getVoicing(shp, q, null, simple);
        if (c === 0 && v.b) barre0Dur += w;
        if (EASY_OPEN.has(shp + ':' + q)) sc += 3.0 * w;
        else if (!v.b) sc += 1.6 * w;
        else sc -= 1.4 * w;
      }
      if (c === 0) score0 = sc;
      if (sc > bestScore) { bestScore = sc; bestCapo = c; }
    }
    return { capo: bestCapo, score: bestScore, score0, barre0Ratio: totDur > 0 ? (barre0Dur / totDur) : 0 };
  }

  function readPrefBool(key, defVal) {
    try {
      const v = typeof sget === 'function' ? sget(key, null) : localStorage.getItem(key);
      if (v === '1' || v === true) return true;
      if (v === '0' || v === false) return false;
    } catch (_) {}
    return defVal;
  }
  function savePrefBool(key, val) {
    try {
      if (typeof sset === 'function') sset(key, val ? '1' : '0');
      else localStorage.setItem(key, val ? '1' : '0');
    } catch (_) {}
  }

  // 每首歌個人預設 ★（刷法／指法／混合＋節奏型），跟著使用者紀錄檔 sget/sset 持久化保存
  function readSongPrefsMap() {
    try {
      const raw = typeof sget === 'function' ? sget('gtr-song-prefs', null) : localStorage.getItem('gtr-song-prefs');
      if (!raw) return {};
      if (typeof raw === 'object') return raw;
      const obj = JSON.parse(String(raw));
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (_) { return {}; }
  }
  function getSongPref(vid) {
    if (!vid) return null;
    const m = readSongPrefsMap();
    const p = m[String(vid)];
    return (p && typeof p === 'object') ? p : null;
  }
  function setSongPref(vid, prefOrNull) {
    if (!vid) return;
    const m = readSongPrefsMap();
    if (prefOrNull && typeof prefOrNull === 'object') m[String(vid)] = prefOrNull;
    else delete m[String(vid)];
    try {
      if (typeof sset === 'function') sset('gtr-song-prefs', m);
      else localStorage.setItem('gtr-song-prefs', JSON.stringify(m));
    } catch (_) {}
  }
  function applySongPref(vid) {
    const p = getSongPref(vid);
    if (!p) return false;
    if (p.mode === 'hybrid') gSt.preferPick = 'hybrid';
    else if (p.mode === 'pick') gSt.preferPick = true;
    else if (p.mode === 'strum') gSt.preferPick = false;
    gSt.strumPatId = typeof p.strumId === 'string' ? p.strumId : '';
    gSt.pickPatId = typeof p.pickId === 'string' ? p.pickId : '';
    return true;
  }

  // 狀態（純記憶體＋個人簡易/指板偏好走 sget/sset，絕不寫歌詞到硬碟）
  const ALLOWED_QUALS = new Set(['', 'm', '7', 'maj7', 'm7', 'sus4']);
  const gSt = {
    openListen: false,
    openSing: false,
    where: 'listen',   // 'listen' | 'sing'
    vid: '',
    userCapoVid: '',
    data: null,
    loading: false,
    err: '',
    capo: 0,
    simple: readPrefBool('gtr-simple', true),
    showPalette: false,
    showHud: readPrefBool('gtr-deck', true),
    accompTrack: '',     // '' | 'strum' | 'pick'（同步刷法／指法示範音軌，預設關閉零打擾）
    accompVol: (() => {
      try {
        const v = Number(typeof sget === 'function' ? sget('gtr-accomp-vol', 100) : (localStorage.getItem('gtr-accomp-vol') || 100));
        return (isFinite(v) && v >= 0 && v <= 150) ? Math.round(v) : 100;
      } catch (_) { return 100; }
    })(),
    preferPick: null,
    showDyn: readPrefBool('gtr-dyn-v2', true),
    strumPatId: '',
    pickPatId: '',
    lastAccompStep: '',
    lastAccompT: -1,
    schedKeys: new Set(),
    lastPlayedChordKey: '',
    ytClk: { raw: -1, t: 0, perf: 0 },
    curSegIdx: -1,
    lastSoon: false,
    lastBeatIdx: -1,
    lastRhStepIdx: -1,
    rhStepEls: [],
    rhProgEl: null,
    lastKeyShift: 0,
    lastLySig: '',
    lastPlaceKey: '',
    lastRenderSig: '',
    lastT: -1,
    rafId: 0,
    prewarmVid: '',
    prewarmTimer: 0,
    editOutFn: null,
    peekTimer: 0,
    jumpHint: null,
    host: null,
    sheetNodes: [],    // [{el, t0, t1, pills:[{el, segIdx}], words:[{el, t0, d}]}]
    cache: new Map(),
  };

  function curKeyShift() {
    try { return (typeof mix !== 'undefined' && mix && isFinite(mix.keyShift)) ? (mix.keyShift | 0) : 0; } catch (e) { return 0; }
  }
  const GTR_RATE_MIN = 0.5;
  const GTR_RATE_MAX = 1.5;
  const GTR_RATE_STEP = 0.05;
  function clampGtrRate(r) {
    const n = Number(r);
    if (!isFinite(n)) return 1;
    const clamped = Math.max(GTR_RATE_MIN, Math.min(GTR_RATE_MAX, n));
    return Math.round(clamped * 20) / 20;
  }
  function fmtGtrRate(r) {
    const n = clampGtrRate(r);
    return (Math.abs(n - 1) < 0.001 ? '1' : n.toFixed(2)) + '×';
  }
  function effBpmForRate(r) {
    const baseBpm = Number(gSt.data && gSt.data.bpm);
    if (!isFinite(baseBpm) || baseBpm <= 0) return 0;
    return Math.max(1, Math.round(baseBpm * clampGtrRate(r != null ? r : curRate())));
  }
  function applyGtrRate(r, opts) {
    const best = clampGtrRate(r);
    if (typeof mixSetRate === 'function') mixSetRate(best);
    else if (typeof ktv !== 'undefined' && ktv) {
      ktv.rate = best;
      try { if (ktv.player && ktv.player.setPlaybackRate) ktv.player.setPlaybackRate(best); } catch (_) {}
    }
    resetAccompSched(true, true);
    syncGtrRateUI();
    if (!(opts && opts.silentToast) && typeof toast === 'function') {
      const bpmNow = effBpmForRate(best);
      toast('播放倍速：' + fmtGtrRate(best) + (bpmNow ? ('（' + bpmNow + ' BPM）') : ''), 1400, 'now');
    }
    return best;
  }
  function stepGtrRate(delta, opts) {
    const cur = clampGtrRate(curRate());
    const nxt = clampGtrRate(cur + delta * GTR_RATE_STEP);
    if (Math.abs(nxt - cur) < 0.001) return false;
    applyGtrRate(nxt, opts);
    return true;
  }
  function stopRateHold() {
    if (gSt._rateHoldDelay) { clearTimeout(gSt._rateHoldDelay); gSt._rateHoldDelay = 0; }
    if (gSt._rateHoldRep) { clearInterval(gSt._rateHoldRep); gSt._rateHoldRep = 0; }
    if (gSt._rateHoldWinEnd) {
      window.removeEventListener('pointerup', gSt._rateHoldWinEnd, true);
      window.removeEventListener('pointercancel', gSt._rateHoldWinEnd, true);
      window.removeEventListener('blur', gSt._rateHoldWinEnd, true);
      gSt._rateHoldWinEnd = null;
    }
  }
  function bindRateHold(btn, delta) {
    let didRepeat = false;
    let toastPending = false;
    let resetTimer = 0;
    const finishHold = fromLeave => {
      stopRateHold();
      if (toastPending) {
        toastPending = false;
        if (typeof toast === 'function') {
          const rNow = clampGtrRate(curRate());
          const bpmNow = effBpmForRate(rNow);
          toast('播放倍速：' + fmtGtrRate(rNow) + (bpmNow ? ('（' + bpmNow + ' BPM）') : ''), 1200, 'now');
        }
      }
      if (fromLeave) {
        didRepeat = false;
      } else if (didRepeat) {
        if (resetTimer) clearTimeout(resetTimer);
        resetTimer = setTimeout(() => { resetTimer = 0; didRepeat = false; }, 120);
      }
    };
    const onWinEnd = () => finishHold(false);
    btn.addEventListener('pointerdown', ev => {
      if (btn.disabled) return;
      if (ev && ev.pointerType === 'mouse' && ev.button !== 0) return;
      stopRateHold();
      if (resetTimer) { clearTimeout(resetTimer); resetTimer = 0; }
      didRepeat = false;
      toastPending = false;
      gSt._rateHoldWinEnd = onWinEnd;
      window.addEventListener('pointerup', onWinEnd, true);
      window.addEventListener('pointercancel', onWinEnd, true);
      window.addEventListener('blur', onWinEnd, true);
      gSt._rateHoldDelay = setTimeout(() => {
        gSt._rateHoldDelay = 0;
        didRepeat = true;
        toastPending = true;
        if (!stepGtrRate(delta, { silentToast: true }) || btn.disabled) { finishHold(false); return; }
        gSt._rateHoldRep = setInterval(() => {
          if (!btn.isConnected || btn.disabled || !stepGtrRate(delta, { silentToast: true })) {
            finishHold(false);
          }
        }, 85);
      }, 350);
    });
    btn.addEventListener('pointerleave', () => finishHold(true));
    btn.addEventListener('pointerup', () => finishHold(false));
    btn.addEventListener('pointercancel', () => finishHold(true));
    btn.addEventListener('contextmenu', ev => ev.preventDefault());
    btn.onclick = () => {
      if (didRepeat) { didRepeat = false; return; }
      stepGtrRate(delta);
    };
  }
  function curRate() {
    try {
      const r = (typeof ktv !== 'undefined' && ktv && isFinite(ktv.rate) && ktv.rate > 0.25) ? Number(ktv.rate) : 1;
      return Math.round(r * 20) / 20;
    } catch (e) { return 1; }
  }
  function curAudioTime() {
    // 優先取實際發聲的硬體音軌時鐘（開「純原唱」拆軌時 mix.vocEl.currentTime 是零漂移精準時鐘，避開 smoothT ±180ms 歌詞盲區）
    try {
      if (typeof mixStemsPlayable === 'function' && mixStemsPlayable() && typeof activePlayTime === 'function') {
        const stT = activePlayTime();
        if (stT != null && isFinite(stT)) return stT;
      }
      if (typeof ytTime === 'function') {
        const raw = ytTime();
        if (raw != null && isFinite(raw)) {
          const nowMs = performance.now();
          const playing = isSongPlaying();
          const clk = gSt.ytClk;
          if (!playing || clk.raw < 0 || Math.abs(raw - clk.t) > 0.35) {
            clk.raw = raw; clk.t = raw; clk.perf = nowMs;
            return raw;
          }
          const rate = curRate();
          const pred = clk.t + Math.max(0, (nowMs - clk.perf) / 1000) * rate;
          if (Math.abs(raw - clk.raw) > 0.001) {
            const drift = raw - pred;
            clk.t = Math.abs(drift) > 0.12 ? raw : (pred + drift * 0.65);
            clk.raw = raw;
            clk.perf = nowMs;
            return clk.t;
          }
          return Math.min(raw + 0.32, pred);
        }
      }
    } catch (e) {}
    return curPlayTime();
  }
  function curPlayTime() {
    try {
      if (typeof mixStemsPlayable === 'function' && mixStemsPlayable() && typeof activePlayTime === 'function') {
        const stT = activePlayTime();
        if (stT != null && isFinite(stT)) return stT;
      }
      if (typeof ltNow === 'function' && typeof ktv !== 'undefined' && ktv && ktv.smoothT != null) {
        const lt = ltNow();
        if (lt != null && isFinite(lt)) return lt + curOffset();
      }
      if (typeof activePlayTime === 'function') {
        const t = activePlayTime();
        if (t != null && isFinite(t)) return t;
      }
      if (typeof ytTime === 'function') {
        const t = ytTime();
        if (t != null && isFinite(t)) return t;
      }
    } catch (e) {}
    return 0;
  }
  function getCleanBeats(data, bpmNow) {
    const raw = data && Array.isArray(data.beats) ? data.beats : null;
    if (!raw || raw.length < 2) return null;
    if (data._cleanBeatsRef === raw && Array.isArray(data._cleanBeats)) return data._cleanBeats;
    let arr = raw;
    const medDur = 60 / (Number(bpmNow) || 92);
    // 濾掉舊版快取開頭人工補的 0.0 秒，避免所有小節第一拍偏移半拍
    if (arr[0] <= 0.01 && arr[1] < medDur * 0.68) arr = arr.slice(1);
    data._cleanBeatsRef = raw;
    data._cleanBeats = arr;
    return arr;
  }
  function resetAccompSched(stopAudio, keepPreview) {
    gSt.lastAccompStep = '';
    gSt.lastAccompT = -1;
    gSt.schedKeys.clear();
    gSt.lastPlayedChordKey = '';
    gSt.needDownAccent = false;
    if (stopAudio) guitarStrumChord([], { stopAll: true, keepPreview: !!keepPreview });
  }
  function isSongPlaying() {
    try { return !!(typeof ktv !== 'undefined' && ktv && ktv.playing && !ktv.paused); } catch (e) { return false; }
  }
  function wakeKtvRaf() {
    if (gSt.rafId) return;
    if (document.hidden || !isGtrActiveHere() || !isSongPlaying()) return;
    const step = () => {
      gSt.rafId = 0;
      if (document.hidden || !isGtrActiveHere() || !isSongPlaying()) return;
      syncPlayhead(false);
      gSt.rafId = requestAnimationFrame(step);
    };
    gSt.rafId = requestAnimationFrame(step);
  }
  function stopKtvRaf(keepPreview) {
    if (gSt.rafId) { cancelAnimationFrame(gSt.rafId); gSt.rafId = 0; }
    resetAccompSched(true, keepPreview);
  }
  function curOffset() {
    try { return (typeof ktv !== 'undefined' && ktv && isFinite(ktv.offset)) ? Number(ktv.offset) : 0; } catch (e) { return 0; }
  }
  function calcLySig() {
    const L = (typeof ktv !== 'undefined' && ktv && Array.isArray(ktv.lines)) ? ktv.lines : [];
    const W = (typeof ktv !== 'undefined' && ktv && Array.isArray(ktv.words)) ? ktv.words : [];
    const rmOn = typeof romajiActive === 'function' && romajiActive();
    const rmMode = rmOn ? (typeof romajiEffMode === 'function' ? romajiEffMode() : '1') : '0';
    const rmLen = (rmOn && typeof romajiSt !== 'undefined' && romajiSt && Array.isArray(romajiSt.lines)) ? romajiSt.lines.length : 0;
    let wCnt = 0;
    for (let i = 0; i < W.length; i++) if (W[i] && W[i].length) wCnt += W[i].length;
    return L.length + '|' + wCnt + '|' + Math.round(curOffset() * 10) + '|' + rmMode + ':' + rmLen + '|' + (L[0] || '').slice(0, 8);
  }
  // 轉調相容的局部調性查表：支援〈夜に駆ける〉等轉調歌曲，絕不把轉調後和弦壓回原調
  function localKeyAt(data, t) {
    const base = (data && isFinite(data.key_pc)) ? (data.key_pc | 0) : 0;
    const kcs = data && Array.isArray(data.key_changes) ? data.key_changes : null;
    if (!kcs || !kcs.length || !isFinite(t)) return base;
    let kp = base;
    for (let i = 0; i < kcs.length; i++) {
      if (Number(kcs[i].t) <= t + 0.08) kp = Number(kcs[i].key_pc) | 0;
      else break;
    }
    return ((kp % 12) + 12) % 12;
  }
  const OPEN_DOM7_PCS = new Set([0, 2, 4, 7, 9, 11]); // C7, D7, E7, G7, A7, B7 皆為極好按開放指法
  const FUNC_DIATONIC_SIMPLE = new Set(['0:', '0:7', '1:', '2:m', '2:', '2:7', '3:', '4:m', '4:', '4:7', '5:', '5:m', '7:', '7:7', '7:m', '8:', '9:m', '9:', '9:7', '10:', '10:7']);
  const SIMPLE_DEG_MAP = [
    [0, ''], [2, 'm'], [2, 'm'], [4, 'm'], [4, 'm'], [5, ''],
    [7, ''], [7, ''], [9, 'm'], [9, 'm'], [10, ''], [7, ''],
  ];
  function chordAt(seg, ks, capo, simple, playKeyPc) {
    const sounding = ((seg.r + ks) % 12 + 120) % 12;
    let shapePc = ((sounding - capo) % 12 + 120) % 12;
    const origQ = String(seg.q || '');
    let q = ALLOWED_QUALS.has(origQ) ? origQ : '';
    let bassPc = null;
    const localBase = (gSt.data && isFinite(seg.t)) ? localKeyAt(gSt.data, seg.t) : null;
    const effPlayKeyPc = localBase != null ? (((localBase + ks - capo) % 12 + 120) % 12) : (((playKeyPc % 12) + 12) % 12);
    if (simple) {
      // 簡易模式：IV/V（如 G/A、F/G、C/D、Bb/C）屬掛留功能改顯示對應屬和弦 V7（開放好按優先）或 Vsus4，比降成 IV 準確
      const bShpSimp = (seg.b != null && isFinite(seg.b)) ? (((seg.b + ks - capo) % 12 + 120) % 12) : null;
      const isIvOverV = bShpSimp != null && (!q || q === 'maj7') && (((bShpSimp - shapePc) % 12 + 12) % 12 === 2);
      if (isIvOverV) {
        shapePc = bShpSimp;
        q = OPEN_DOM7_PCS.has(shapePc) ? '7' : 'sus4';
      } else {
        // 簡易模式：保留真實調內進行、轉調與開放副屬七和弦（如 B7/E7/G7/A7），僅簡化花俏七/掛留與過濾極端調外雜訊
        if (q === 'maj7' || q === 'sus4') q = '';
        else if (q === 'm7') q = 'm';
        else if (q === '7' && !OPEN_DOM7_PCS.has(shapePc)) q = '';
        const deg = ((shapePc - effPlayKeyPc) % 12 + 12) % 12;
        if (!FUNC_DIATONIC_SIMPLE.has(deg + ':' + q)) {
          const mapped = SIMPLE_DEG_MAP[deg];
          shapePc = (effPlayKeyPc + mapped[0]) % 12;
          q = mapped[1];
        }
      }
    } else if (seg.b != null && isFinite(seg.b)) {
      const bShp = ((seg.b + ks - capo) % 12 + 120) % 12;
      if (bShp !== shapePc && SLASH_VOICINGS[shapePc + ':' + q + '/' + bShp]) bassPc = bShp;
    }
    const key = shapePc + ':' + q + (bassPc != null ? ('/' + bassPc) : '');
    return { shapePc, q, bassPc, key, name: chordLabel(shapePc, q, effPlayKeyPc, bassPc), sounding };
  }
  function maybeAutoCapo(vid, data) {
    if (!vid || !data || !Array.isArray(data.chords) || !data.chords.length) return;
    if (gSt.userCapoVid === vid) return;
    const ks = curKeyShift();
    const rec = recommendCapo(data.chords, ks, gSt.simple);
    let totDur = 0;
    for (let i = 0; i < data.chords.length; i++) totDur += Math.max(0.2, Number(data.chords[i].d) || 0.5);
    const scoreGainPerSec = (rec.score - rec.score0) / Math.max(1, totDur);
    // 涵蓋所有高封閉調性（含 F、B、Eb、Bb、Ab、Db、F#）：封閉占比 >= 22% 或單位時間按法省力提升 >= 0.15 才自動套用
    if (rec.capo > 0 && (rec.barre0Ratio >= 0.22 || scoreGainPerSec >= 0.15)) {
      gSt.capo = rec.capo;
    } else {
      gSt.capo = 0;
    }
  }
  function getPlayKeyPc() {
    const base = (gSt.data && isFinite(gSt.data.key_pc)) ? gSt.data.key_pc : 0;
    return ((base + curKeyShift() - gSt.capo) % 12 + 120) % 12;
  }

  function closePeekPop() {
    if (gSt.peekTimer) { clearTimeout(gSt.peekTimer); gSt.peekTimer = 0; }
    const old = $g('gtrPeekPop');
    if (old) old.remove();
  }
  function showPeekPop(ch, anchorEl) {
    closePeekPop();
    const pop = document.createElement('div');
    pop.id = 'gtrPeekPop';
    pop.className = 'gtrPeekPop';
    const nm = document.createElement('span'); nm.className = 'gtrPeekName'; nm.textContent = ch.name;
    const svg = document.createElement('div'); svg.className = 'gtrPeekSvg'; svg.innerHTML = renderChordSvg(ch.shapePc, ch.q, true, ch.bassPc, gSt.simple, getPlayKeyPc());
    pop.append(nm, svg);
    pop.onclick = closePeekPop;
    ($g('app') || document.body).appendChild(pop);
    const rc = anchorEl.getBoundingClientRect();
    const pw = 108;
    pop.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, rc.left - 18)) + 'px';
    pop.style.top = (rc.top > 136 ? (rc.top - 126) : (rc.bottom + 8)) + 'px';
    gSt.peekTimer = setTimeout(closePeekPop, 2400);
    if (!gSt.peekOutBound) {
      gSt.peekOutBound = true;
      document.addEventListener('mousedown', ev => {
        const p = $g('gtrPeekPop');
        if (!p) return;
        const t = ev && ev.target;
        if (t && t.closest && (t.closest('#gtrPeekPop') || t.closest('.gtrTlBlk') || t.closest('.gtrChPill'))) return;
        closePeekPop();
      }, true);
    }
  }
  function closeRatePop() {
    if (gSt.rateOutFn) {
      document.removeEventListener('mousedown', gSt.rateOutFn, true);
      gSt.rateOutFn = null;
    }
    if (gSt.rateKeyFn) {
      window.removeEventListener('keydown', gSt.rateKeyFn, true);
      gSt.rateKeyFn = null;
    }
    const old = $g('gtrRatePop');
    if (old) old.remove();
    const rv = $g('gtrRateVal');
    if (rv) rv.setAttribute('aria-expanded', 'false');
  }
  function positionRatePop(pop, anchorEl) {
    if (!pop || !anchorEl || !anchorEl.isConnected) return;
    const rc = anchorEl.getBoundingClientRect();
    if (!rc.width && !rc.height) return;
    const pw = Math.min(238, window.innerWidth - 16);
    pop.style.width = pw + 'px';
    const popH = Math.min(pop.offsetHeight || 116, window.innerHeight - 16);
    const left = Math.max(8, Math.min(window.innerWidth - pw - 8, Math.round(rc.left + rc.width / 2 - pw / 2)));
    const spaceBelow = window.innerHeight - rc.bottom - 10;
    const spaceAbove = rc.top - 10;
    let top = (spaceBelow >= popH + 6)
      ? Math.round(rc.bottom + 6)
      : (spaceAbove >= popH + 6 ? Math.round(rc.top - popH - 6) : Math.round(window.innerHeight - popH - 10));
    top = Math.max(8, Math.min(window.innerHeight - popH - 8, top));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }
  function openRatePop(anchorEl) {
    if (!anchorEl) return;
    if ($g('gtrRatePop')) { closeRatePop(); return; }
    closeEditPop();
    const pop = document.createElement('div');
    pop.id = 'gtrRatePop';
    pop.className = 'gtrRatePop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '調整吉他練習倍速');

    const rNow = clampGtrRate(curRate());
    const bpmNow = effBpmForRate(rNow);

    const hd = document.createElement('div');
    hd.className = 'gtrRatePopHd';
    const title = document.createElement('span');
    title.className = 'gtrRatePopLbl';
    title.textContent = '練習倍速';
    const read = document.createElement('span');
    read.className = 'gtrRatePopRead';
    const readVal = document.createElement('b');
    readVal.id = 'gtrRatePopVal';
    readVal.textContent = fmtGtrRate(rNow);
    const readBpm = document.createElement('span');
    readBpm.id = 'gtrRatePopBpm';
    readBpm.className = 'gtrRatePopBpm';
    readBpm.textContent = bpmNow ? ('· ' + bpmNow + ' BPM') : '';
    readBpm.hidden = !bpmNow;
    read.append(readVal, readBpm);
    hd.append(title, read);

    const rngWrap = document.createElement('div');
    rngWrap.className = 'gtrRatePopRngWrap';
    const loLbl = document.createElement('span'); loLbl.className = 'gtrRatePopEdge'; loLbl.textContent = '0.5×';
    const rng = document.createElement('input');
    rng.type = 'range';
    rng.id = 'gtrRatePopRng';
    rng.className = 'gtrRatePopRng';
    rng.min = String(GTR_RATE_MIN);
    rng.max = String(GTR_RATE_MAX);
    rng.step = String(GTR_RATE_STEP);
    rng.value = rNow.toFixed(2);
    rng.setAttribute('aria-label', '播放倍速滑桿（0.50 至 1.50，步進 0.05）');
    rng.oninput = () => applyGtrRate(Number(rng.value), { silentToast: true });
    const hiLbl = document.createElement('span'); hiLbl.className = 'gtrRatePopEdge'; hiLbl.textContent = '1.5×';
    rngWrap.append(loLbl, rng, hiLbl);

    const presets = document.createElement('div');
    presets.className = 'gtrRatePopPresets';
    [
      [0.7, '0.7×'],
      [0.8, '0.8×'],
      [0.9, '0.9×'],
      [1.0, '1× 還原'],
    ].forEach(([val, lbl]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gtrRatePreset' + (Math.abs(rNow - val) < 0.001 ? ' on' : '');
      b.dataset.rate = val.toFixed(2);
      b.textContent = lbl;
      b.onclick = ev => {
        ev.stopPropagation();
        applyGtrRate(val);
      };
      presets.appendChild(b);
    });

    pop.append(hd, rngWrap, presets);
    ($g('app') || document.body).appendChild(pop);
    anchorEl.setAttribute('aria-expanded', 'true');
    positionRatePop(pop, anchorEl);

    gSt.rateOutFn = ev => {
      const t = ev && ev.target;
      if (t && (pop.contains(t) || (t.closest && t.closest('#gtrRateGrp')))) return;
      closeRatePop();
    };
    gSt.rateKeyFn = ev => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
        closeRatePop();
      }
    };
    window.addEventListener('keydown', gSt.rateKeyFn, true);
    setTimeout(() => { if (gSt.rateOutFn) document.addEventListener('mousedown', gSt.rateOutFn, true); }, 0);
  }
  function closeEditPop() {
    closePeekPop();
    closeRatePop();
    stopRateHold();
    if (gSt.editOutFn) {
      document.removeEventListener('mousedown', gSt.editOutFn, true);
      gSt.editOutFn = null;
    }
    if (gSt.editKeyFn) {
      window.removeEventListener('keydown', gSt.editKeyFn, true);
      gSt.editKeyFn = null;
    }
    const old = $g('gtrEditPop');
    if (old) old.remove();
  }

  function ensureHost() {
    if (gSt.host) return gSt.host;
    const d = document.createElement('div');
    d.id = 'gtrHost';
    d.hidden = true;
    d.setAttribute('aria-label', '吉他彈唱和弦譜');
    gSt.host = d;
    if (typeof window.bindScopedVolWheel === 'function') window.bindScopedVolWheel(d);
    if (typeof ResizeObserver === 'function') {
      let roRaf = 0;
      const ro = new ResizeObserver(() => {
        if (roRaf || d.hidden) return;
        roRaf = requestAnimationFrame(() => {
          roRaf = 0;
          if (d.hidden) return;
          const sh = $g('gtrSheet');
          const curW = sh ? Math.round(sh.clientWidth || 0) : 0;
          refreshAllHScrollFades();
          if (!curW || curW === gSt._lastSheetW) return;
          gSt._lastSheetW = curW;
          layoutAllRowMinis(sh);
          if (!(gSt.userScrollUntil && performance.now() < gSt.userScrollUntil)) {
            syncPlayhead(true);
          }
        });
      });
      gSt._sheetRo = ro;
      ro.observe(d);
    }
    if (document.fonts && document.fonts.ready && !gSt._fontsBound) {
      gSt._fontsBound = true;
      document.fonts.ready.then(() => {
        if (gSt.host && !gSt.host.hidden) {
          layoutAllRowMinis($g('gtrSheet'));
          refreshAllHScrollFades();
        }
      }).catch(() => {});
    }
    return d;
  }

  function bindHScrollFade(el) {
    if (!el) return;
    const upd = () => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      const hasOv = maxScroll > 2;
      el.classList.toggle('fadeL', hasOv && el.scrollLeft > 2);
      el.classList.toggle('fadeR', hasOv && el.scrollLeft < maxScroll - 2);
    };
    el._updHScrollFade = upd;
    el.addEventListener('scroll', upd, { passive: true });
    if (!Array.isArray(gSt._hScrollEls)) gSt._hScrollEls = [];
    gSt._hScrollEls.push(el);
  }

  function refreshAllHScrollFades() {
    const list = gSt._hScrollEls;
    if (!Array.isArray(list) || !list.length) return;
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if (el && el.isConnected && typeof el._updHScrollFade === 'function') el._updHScrollFade();
    }
  }

  function isGtrActiveHere() {
    const inListen = typeof isListenActive === 'function' && isListenActive();
    if (inListen) return gSt.openListen;
    const inSubView = typeof ui !== 'undefined' && ui && (!!ui.other || ui.state === 'empty');
    if (inSubView) return false;
    return gSt.openSing;
  }

  function mountButtons() {
    // 1) 練唱頁頂列 #laneTop：緊鄰 #axisModeBtn 放一顆低調「吉他譜」開關
    const lt = $g('laneTop');
    if (lt && !$g('gtrSingBtn')) {
      const b = document.createElement('button');
      b.id = 'gtrSingBtn';
      b.type = 'button';
      b.className = 'chip';
      b.textContent = '吉他譜';
      b.title = '切換吉他彈唱和弦譜與六弦按法圖（同步升降 Key 與變調夾）';
      b.setAttribute('aria-pressed', 'false');
      b.onclick = () => toggleGuitar('sing');
      const anc = $g('romajiBtn') || $g('topActSlot');
      if (anc && anc.parentElement === lt) lt.insertBefore(b, anc);
      else lt.appendChild(b);
    }
    // 2) 聽歌模式 #lmTabs：在「歌詞」旁加「吉他譜」分頁
    const tabs = $g('lmTabs');
    if (tabs && !$g('lmTabGuitar')) {
      const tb = document.createElement('button');
      tb.id = 'lmTabGuitar';
      tb.type = 'button';
      tb.className = 'lmTab';
      tb.setAttribute('role', 'tab');
      tb.setAttribute('aria-selected', 'false');
      tb.textContent = '吉他譜';
      tb.title = '開啟吉他彈唱和弦譜與六弦按法圖';
      tb.onclick = () => openGuitarInListen();
      const qTab = $g('lmTabQueue');
      if (qTab && qTab.parentElement === tabs) tabs.insertBefore(tb, qTab);
      else tabs.appendChild(tb);
      // 點「歌詞」才離開吉他譜；在吉他譜中點「待播歌單／最近播放」改開無縫側抽屜切歌，和弦不中斷、版面不跳動！
      const lyTab = $g('lmTabLyrics');
      if (lyTab && !lyTab._gtrHooked) {
        lyTab._gtrHooked = true;
        lyTab.addEventListener('click', () => {
          if (gSt.openListen) {
            if (typeof ui !== 'undefined' && ui) {
              ui.listenMainTab = 'lyrics';
              ui.listenTab = 'lyrics';
              if (gSt.sideTab === 'queue' || gSt.sideTab === 'recent') ui.listenSideTab = gSt.sideTab;
            }
            gSt.sideTab = '';
            gSt.openListen = false;
            placeHost(true);
          }
        });
      }
      const sgTab = $g('lmTabSing');
      if (sgTab && !sgTab._gtrHooked) {
        sgTab._gtrHooked = true;
        sgTab.addEventListener('click', () => {
          if (gSt.openListen) {
            if (typeof ui !== 'undefined' && ui) {
              ui.listenMainTab = 'sing';
              ui.listenTab = 'sing';
              if (gSt.sideTab === 'queue' || gSt.sideTab === 'recent') ui.listenSideTab = gSt.sideTab;
            }
            gSt.sideTab = '';
            gSt.openListen = false;
            placeHost(true);
          }
        });
      }
      for (const [tid, tabKey] of [['lmTabQueue', 'queue'], ['lmTabRecent', 'recent']]) {
        const ob = $g(tid);
        if (ob && !ob._gtrHooked) {
          ob._gtrHooked = true;
          ob.addEventListener('click', () => {
            if (!gSt.openListen) return;
            // 雙欄常駐模式（寬橫屏／大直屏）：右側歌單常駐不收合，點待播／最近僅切換右側清單，杜絕整欄消失造成的版面失焦！
            if (isGtrWideDock()) {
              gSt.sideTab = tabKey;
              gSt.userClosedSide = false;
              if (typeof ui !== 'undefined' && ui) ui.listenSideTab = tabKey;
            } else {
              const closing = gSt.sideTab === tabKey;
              gSt.sideTab = closing ? '' : tabKey;
              gSt.userClosedSide = closing;
              if (!closing && typeof ui !== 'undefined' && ui) ui.listenSideTab = tabKey;
            }
            syncGuitarSideDrawer();
          });
        }
      }
      for (const pid of ['lmQueuePanel', 'lmRecentPanel']) {
        const pnl = $g(pid);
        if (pnl && !pnl._gtrPickHooked) {
          pnl._gtrPickHooked = true;
          pnl.addEventListener('click', ev => {
            if (!gSt.openListen || !gSt.sideTab) return;
            // 僅窄版手機切歌後自動收起覆蓋清單；桌機寬屏／直屏歌單常駐分欄，切歌不收起、零跳動！
            if (!isGtrDesktopDock() && ev.target && ev.target.closest && ev.target.closest('.lmQRow:not(.cur), .lmRecRow, .mqRow') && !ev.target.closest('button')) {
              setTimeout(() => { gSt.sideTab = ''; syncGuitarSideDrawer(); }, 80);
            }
          });
        }
      }
    }
  }

  function isGtrWideDock() {
    try { return window.matchMedia('(min-width: 1120px) and (orientation: landscape), (min-width: 820px) and (orientation: portrait)').matches; } catch (_) { return false; }
  }
  function isGtrDesktopDock() {
    return isGtrWideDock();
  }
  function syncGuitarSideDrawer() {
    const app = $g('app');
    const inGtr = !!(gSt.openListen && typeof isListenActive === 'function' && isListenActive());
    if (inGtr && isGtrWideDock() && !gSt.sideTab) {
      gSt.sideTab = (typeof ui !== 'undefined' && ui && ui.listenSideTab === 'recent') ? 'recent' : 'queue';
      gSt.userClosedSide = false;
    }
    const tab = inGtr ? (gSt.sideTab || '') : '';
    if (app) {
      app.classList.toggle('gtrSideOpen', !!tab);
      app.classList.remove('gtrPortDocked');
    }
    if (!inGtr) return;
    const qp = $g('lmQueuePanel'), rp = $g('lmRecentPanel');
    if (qp) qp.hidden = (tab !== 'queue');
    if (rp) rp.hidden = (tab !== 'recent');
    if ($g('lmTabLyrics')) {
      $g('lmTabLyrics').classList.remove('on');
      $g('lmTabLyrics').setAttribute('aria-selected', 'false');
    }
    if ($g('lmTabSing')) {
      $g('lmTabSing').classList.remove('on');
      $g('lmTabSing').setAttribute('aria-selected', 'false');
    }
    if ($g('lmTabGuitar')) {
      $g('lmTabGuitar').classList.add('on');
      $g('lmTabGuitar').setAttribute('aria-selected', 'true');
    }
    if ($g('lmTabQueue')) {
      $g('lmTabQueue').classList.toggle('on', tab === 'queue');
      $g('lmTabQueue').setAttribute('aria-selected', tab === 'queue' ? 'true' : 'false');
    }
    if ($g('lmTabRecent')) {
      $g('lmTabRecent').classList.toggle('on', tab === 'recent');
      $g('lmTabRecent').setAttribute('aria-selected', tab === 'recent' ? 'true' : 'false');
    }
    if (tab === 'queue' && typeof renderListenQueue === 'function') renderListenQueue();
    if (tab === 'recent' && typeof renderListenRecent === 'function') renderListenRecent();
  }

  function placeHost(force) {
    const h = ensureHost();
    const app = $g('app');
    const inListen = typeof isListenActive === 'function' && isListenActive();
    const inSubView = typeof ui !== 'undefined' && ui && (!!ui.other || ui.state === 'empty');
    const nextKey = inListen
      ? (gSt.openListen ? 'listen' : 'closed')
      : (inSubView ? 'paused' : (gSt.openSing ? 'sing' : 'closed'));
    if (!force && nextKey === gSt.lastPlaceKey) return;
    const prevKey = gSt.lastPlaceKey;
    gSt.lastPlaceKey = nextKey;

    if (nextKey === 'closed') {
      stopKtvRaf();
      closeEditPop();
      h.hidden = true;
      gSt.sideTab = '';
      if (app) { app.classList.remove('gtrSingOn'); app.classList.remove('gtrListenOn'); app.classList.remove('gtrSideOpen'); app.classList.remove('gtrPortDocked'); }
      if (inListen && prevKey === 'listen') {
        if (typeof setListenTab === 'function') {
          setListenTab((typeof ui !== 'undefined' && ui && ui.listenTab) || 'lyrics');
        } else {
          const lyr = $g('listenLyrics');
          const qp = $g('lmQueuePanel');
          const rp = $g('lmRecentPanel');
          const anyOther = (qp && !qp.hidden) || (rp && !rp.hidden);
          if (lyr && !anyOther) {
            lyr.hidden = false;
            const lt = $g('lmTabLyrics');
            if (lt) { lt.classList.add('on'); lt.setAttribute('aria-selected', 'true'); }
          }
        }
      }
      if (typeof PerfSched !== 'undefined' && PerfSched.wake) PerfSched.wake(true);
      if (typeof syncListenMvPos === 'function') syncListenMvPos();
      syncToggleBtns();
      return;
    }
    if (nextKey === 'paused') {
      stopKtvRaf();
      closeEditPop();
      h.hidden = true;
      gSt.sideTab = '';
      if (app) { app.classList.remove('gtrSingOn'); app.classList.remove('gtrListenOn'); app.classList.remove('gtrSideOpen'); app.classList.remove('gtrPortDocked'); }
      syncToggleBtns();
      return;
    }
    if (nextKey === 'listen') {
      gSt.where = 'listen';
      if (typeof mountSingInListen === 'function') mountSingInListen(false);
      if (app) { app.classList.remove('gtrSingOn'); app.classList.add('gtrListenOn'); }
      const r = $g('lmRight');
      if (r && h.parentElement !== r) r.appendChild(h);
      if ($g('listenLyrics')) $g('listenLyrics').hidden = true;
      if (isGtrWideDock() && !gSt.sideTab) {
        gSt.sideTab = (typeof ui !== 'undefined' && ui && ui.listenSideTab === 'recent') ? 'recent' : 'queue';
        gSt.userClosedSide = false;
      }
      if (!gSt.sideTab) {
        if ($g('lmQueuePanel')) $g('lmQueuePanel').hidden = true;
        if ($g('lmRecentPanel')) $g('lmRecentPanel').hidden = true;
      }
      h.hidden = false;
      syncGuitarSideDrawer();
      if (typeof syncListenMvPos === 'function') syncListenMvPos();
    } else {
      gSt.where = 'sing';
      const sr = $g('stripRow');
      const lw = $g('laneWrap');
      if (sr && h.parentElement !== sr) sr.insertBefore(h, lw ? lw.nextSibling : null);
      if (app) { app.classList.remove('gtrListenOn'); app.classList.add('gtrSingOn'); }
      h.hidden = false;
    }
    syncToggleBtns();
  }

  function syncToggleBtns() {
    const sb = $g('gtrSingBtn');
    const lt = $g('lmTabGuitar');
    const inListen = typeof isListenActive === 'function' && isListenActive();
    if (sb) {
      const on = !!gSt.openSing;
      sb.classList.toggle('on', on);
      sb.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (lt) {
      const on = !!(gSt.openListen && inListen);
      lt.classList.toggle('on', on);
      lt.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) {
        const lyOb = $g('lmTabLyrics');
        if (lyOb) { lyOb.classList.remove('on'); lyOb.setAttribute('aria-selected', 'false'); }
        for (const [tid, tk] of [['lmTabQueue', 'queue'], ['lmTabRecent', 'recent']]) {
          const ob = $g(tid);
          if (ob) {
            const act = gSt.sideTab === tk;
            ob.classList.toggle('on', act);
            ob.setAttribute('aria-selected', act ? 'true' : 'false');
          }
        }
      }
    }
  }

  function openGuitarInListen() {
    const alreadyOpen = !!gSt.openListen;
    gSt.openListen = true;
    gSt.where = 'listen';
    // 在 1440px／非寬屏並排模式下，若正蓋著「待播歌單／最近播放」浮層，再點「吉他譜」分頁即直接收合浮層回到和弦譜！
    if (alreadyOpen && gSt.sideTab && !isGtrDesktopDock()) {
      gSt.sideTab = '';
      gSt.userClosedSide = true;
      syncGuitarSideDrawer();
      syncToggleBtns();
      return;
    }
    // 桌機雙欄常駐：進吉他譜繼承歌詞模式原本的右側分頁（待播歌單或最近播放），0px 無縫不失焦！
    if (isGtrWideDock()) {
      const wantSide = (typeof ui !== 'undefined' && ui && ui.listenSideTab === 'recent') ? 'recent' : 'queue';
      gSt.sideTab = gSt.sideTab || wantSide;
      gSt.userClosedSide = false;
    }
    _gtrPrefetchRawSamples();
    if (gSt.wakePoll) gSt.wakePoll();
    placeHost(true);
    ensureChordsForCur(true);
    renderHost();
    if (typeof saveTabCur === 'function') saveTabCur();
  }

  function closeGuitar() {
    const inListen = typeof isListenActive === 'function' && isListenActive();
    if (inListen) gSt.openListen = false;
    else gSt.openSing = false;
    placeHost(true);
    if (typeof saveTabCur === 'function') saveTabCur();
  }

  function toggleGuitar(where) {
    if (where === 'listen') {
      gSt.openListen = !gSt.openListen;
      gSt.where = 'listen';
      if (gSt.openListen && isGtrWideDock()) {
        const wantSide = (typeof ui !== 'undefined' && ui && ui.listenSideTab === 'recent') ? 'recent' : 'queue';
        gSt.sideTab = gSt.sideTab || wantSide;
        gSt.userClosedSide = false;
      } else if (!gSt.openListen && (gSt.sideTab === 'queue' || gSt.sideTab === 'recent') && typeof ui !== 'undefined' && ui) {
        ui.listenSideTab = gSt.sideTab;
      }
    } else {
      gSt.openSing = !gSt.openSing;
      gSt.where = 'sing';
    }
    placeHost(true);
    if (isGtrActiveHere()) {
      _gtrPrefetchRawSamples();
      if (gSt.wakePoll) gSt.wakePoll();
      ensureChordsForCur(true);
      renderHost();
    }
    if (typeof saveTabCur === 'function') saveTabCur();
  }

  function cacheSetBounded(vid, data) {
    if (!vid || !data) return;
    if (gSt.cache.has(vid)) gSt.cache.delete(vid);
    gSt.cache.set(vid, data);
    while (gSt.cache.size > 60) {
      const oldest = gSt.cache.keys().next().value;
      if (oldest != null) gSt.cache.delete(oldest); else break;
    }
  }
  function resetSongState(vid) {
    gSt.vid = vid || '';
    gSt.data = null;
    gSt.capo = 0;
    gSt.userCapoVid = '';
    gSt.ytClk = { raw: -1, t: 0, perf: 0 };
    gSt.lastBeatIdx = -1;
    gSt.lastRhStepIdx = -1;
    gSt.curSegIdx = -1;
    gSt.lastChordT = null;
    gSt.lastT = -1;
    gSt.lastLyT = -1;
    gSt._lastScrollRow = null;
    gSt._lastAutoScrollAt = 0;
    gSt.prefLoadedVid = '';
    gSt.preferPick = null;
    gSt.strumPatId = '';
    gSt.pickPatId = '';
    resetAccompSched(true);
  }

  function applyDefaultPatternForSong(vid, data) {
    if (!vid || !data) return;
    if (gSt.prefLoadedVid === vid) return;
    gSt.prefLoadedVid = vid;
    let effMode = 'strum';
    if (applySongPref(vid)) {
      effMode = (gSt.preferPick === 'hybrid') ? 'hybrid' : (gSt.preferPick ? 'pick' : 'strum');
    } else {
      gSt.preferPick = null;
      gSt.strumPatId = '';
      gSt.pickPatId = '';
      const rec = recommendPatterns(data.bpm, data);
      effMode = rec.mode === 'pick' ? 'pick' : 'strum';
    }
    // 換歌時若使用者正開著吉他示範音軌，自動同步切換成適合這首歌的預設 ★（刷法／指法／混合），絕不延續上一首！
    if (gSt.accompTrack && gSt.accompTrack !== effMode) {
      gSt.accompTrack = effMode;
      resetAccompSched(true);
    }
  }

  async function ensureChordsForCur(autoAnalyze, force) {
    const vid = (typeof ktv !== 'undefined' && ktv && ktv.videoId) ? String(ktv.videoId).trim() : '';
    if (!vid) { resetSongState(''); gSt.loading = false; gSt.forceLoading = false; gSt.err = ''; renderHost(); return; }
    const songChanged = vid !== gSt.vid;
    if (songChanged) resetSongState(vid);
    if (!force && !songChanged && gSt.data && gSt.data.chords && gSt.data.chords.length) {
      if (gSt.loading) { gSt.loading = false; gSt.forceLoading = false; renderHost(); }
      return;
    }
    if (!force && gSt.cache.has(vid)) {
      gSt.vid = vid; gSt.data = gSt.cache.get(vid); gSt.loading = false; gSt.forceLoading = false; gSt.err = '';
      applyDefaultPatternForSong(vid, gSt.data);
      maybeAutoCapo(vid, gSt.data);
      renderHost();
      return;
    }
    const reqSeq = (gSt.reqSeq = (gSt.reqSeq || 0) + 1);
    gSt.vid = vid;
    gSt.data = null;
    gSt.loading = true;
    gSt.forceLoading = !!force;
    gSt.err = '';
    resetAccompSched(true);
    renderHost();
    try {
      const url = '/api/chords?vid=' + encodeURIComponent(vid) + (autoAnalyze ? '&auto=1' : '') + (force ? '&force=1' : '');
      const r = await fetch(url);
      const j = await r.json().catch(() => null);
      if (gSt.vid !== vid || gSt.reqSeq !== reqSeq) return;
      gSt.loading = false;
      gSt.forceLoading = false;
      if (r.ok && j && Array.isArray(j.chords) && j.chords.length) {
        gSt.data = j;
        cacheSetBounded(vid, j);
        gSt.err = '';
        applyDefaultPatternForSong(vid, j);
        maybeAutoCapo(vid, j);
      } else {
        gSt.data = j || null;
        gSt.err = (j && j.error) ? j.error : '這首歌暫時無法分析吉他和弦';
      }
      renderHost();
    } catch (e) {
      if (gSt.vid !== vid || gSt.reqSeq !== reqSeq) return;
      gSt.loading = false;
      gSt.forceLoading = false;
      gSt.err = '讀取吉他和弦失敗，請稍後重試';
      renderHost();
    }
  }

  function isVocalOnlyAccomp() {
    try { return typeof mix !== 'undefined' && mix && mix.vocOn && !mix.instOn; } catch (e) { return false; }
  }

  function toggleVocalOnlyAccomp() {
    try {
      if (typeof mix === 'undefined' || typeof ktv === 'undefined') return;
      const vid = String(ktv.videoId || '').trim();
      if (!vid) return;
      const wantVocOnly = !isVocalOnlyAccomp();
      const ready = !!(mix.readyVid === vid && mix.vocEl && mix.instEl);
      if (wantVocOnly) {
        mix.vocOn = true;
        mix.instOn = false;
        if (ready) {
          if (typeof mixActivateStems === 'function' && typeof mixNeedStems === 'function') mixActivateStems(mixNeedStems());
          if (typeof mixApplyVolumes === 'function') mixApplyVolumes();
          if (typeof mixUpdateBtn === 'function') mixUpdateBtn();
          if (typeof toast === 'function') toast('已切為「純原唱去伴奏」，你可以直接拿吉他幫原唱伴奏！', 2400, 'now');
        } else if (mix.busyVid !== vid) {
          if (typeof mixStartSplit === 'function') mixStartSplit();
          if (typeof mixUpdateBtn === 'function') mixUpdateBtn();
          if (typeof toast === 'function') toast('正在 AI 拆音軌（約 5 秒），拆完自動關掉伴奏留純原唱！', 2600, 'now');
        }
      } else {
        mix.vocOn = true;
        mix.instOn = true;
        if (ready) {
          if (typeof mixActivateStems === 'function' && typeof mixNeedStems === 'function') mixActivateStems(mixNeedStems());
          if (typeof mixApplyVolumes === 'function') mixApplyVolumes();
        }
        if (typeof mixUpdateBtn === 'function') mixUpdateBtn();
        if (typeof toast === 'function') toast('已恢復原唱＋伴奏', 1600, 'now');
      }
      const vb = $g('gtrVocOnlyBtn');
      if (vb) { const on = isVocalOnlyAccomp(); vb.classList.toggle('on', on); vb.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    } catch (e) {}
  }

  function strumChordObj(ch, pulseEl) {
    const v = getVoicing(ch.shapePc, ch.q, ch.bassPc, gSt.simple);
    const midis = [];
    const stringIds = [];
    for (let s = 0; s < 6; s++) {
      if (v.p[s] >= 0) {
        midis.push(OPEN_MIDI[s] + v.p[s] + (gSt.capo || 0));
        stringIds.push(s);
      }
    }
    guitarStrumChord(midis, {
      dir: 'down',
      capo: gSt.capo,
      isPreview: true,
      spreadMs: 25,
      chokeMode: 'preview',
      stringIds,
    });
    if (pulseEl && pulseEl.classList) {
      pulseEl.classList.remove('gtrStrumPulse');
      void pulseEl.offsetWidth;
      pulseEl.classList.add('gtrStrumPulse');
      setTimeout(() => pulseEl.classList.remove('gtrStrumPulse'), 240);
    }
  }

  function renderHost(forceRebuild) {
    const h = ensureHost();
    if (!isGtrActiveHere() || gSt._rendering) return;
    const ksNow = curKeyShift();
    const lyNow = calcLySig();
    const chArr = (gSt.data && Array.isArray(gSt.data.chords)) ? gSt.data.chords : [];
    const ovCnt = (gSt.data && gSt.data.overrides) ? Object.keys(gSt.data.overrides).length : 0;
    const rSig = [gSt.vid, gSt.loading ? 1 : 0, gSt.err, chArr.length, gSt.data ? gSt.data.updated_at : 0, ksNow, gSt.capo, gSt.simple ? 1 : 0, lyNow, ovCnt].join('|');
    gSt.lastKeyShift = ksNow;
    gSt.lastLySig = lyNow;
    if (!forceRebuild && rSig === gSt.lastRenderSig && h.childElementCount > 0) {
      const vb = $g('gtrVocOnlyBtn');
      if (vb) { const on = isVocalOnlyAccomp(); vb.classList.toggle('on', on); vb.setAttribute('aria-pressed', on ? 'true' : 'false'); }
      syncPlayhead(true);
      return;
    }
    gSt._rendering = true;
    let keepScrollPos = false;
    let scrollAnchor = null;
    try {
    gSt.lastRenderSig = rSig;
    const sameVidRender = gSt.lastRenderedVid === gSt.vid;
    const isUserHoldingNow = !!(sameVidRender && ((gSt.userScrollUntil && performance.now() < gSt.userScrollUntil) || (!isSongPlaying() && $g('gtrSheet') && $g('gtrSheet').scrollTop > 0)));
    const oldSheetEl = sameVidRender ? $g('gtrSheet') : null;
    if (isUserHoldingNow && oldSheetEl && gSt.sheetNodes && gSt.sheetNodes.length) {
      const oldShRc = oldSheetEl.getBoundingClientRect();
      let bestIdx = -1, bestDist = 1e9, bestOff = 0;
      for (let i = 0; i < gSt.sheetNodes.length; i++) {
        const ndEl = gSt.sheetNodes[i] && gSt.sheetNodes[i].el;
        if (!ndEl) continue;
        const offTop = ndEl.getBoundingClientRect().top - oldShRc.top;
        const dist = Math.abs(offTop);
        if (dist < bestDist) { bestDist = dist; bestIdx = i; bestOff = offTop; }
        if (offTop > oldShRc.height) break;
      }
      if (bestIdx >= 0) scrollAnchor = { idx: bestIdx, offset: bestOff };
    }
    closeEditPop();
    h.textContent = '';
    gSt.sheetNodes = [];
    gSt._hScrollEls = [];
    gSt._lastScrollRow = null;
    gSt.rowBeatsEl = null;
    gSt.rhStepEls = [];
    gSt.rhProgEl = null;
    gSt.tlPage = null;
    gSt.rwRuns = null;
    gSt.rwSig = '';
    gSt.lastRhStepIdx = -1;
    gSt.lastBeatIdx = -1;
    gSt.curSegIdx = -1;
    const frag = document.createDocumentFragment();

    if (gSt.loading) {
      const em = document.createElement('div');
      em.className = 'gtrEmpty';
      em.textContent = '正在分析吉他和弦與節拍（首次約 2 秒，之後秒出）…';
      h.appendChild(em);
      return;
    }

    const chords = (gSt.data && Array.isArray(gSt.data.chords)) ? gSt.data.chords : [];
    if (chords.length && !(typeof window !== 'undefined' && window.__muteTest)) _gtrPrefetchRawSamples();
    if (!chords.length) {
      const em = document.createElement('div');
      em.className = 'gtrEmpty';
      const p = document.createElement('div');
      p.textContent = gSt.err || '這首歌尚未產生吉他和弦譜';
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'primary';
      b.textContent = '立即分析這首歌的和弦';
      b.onclick = () => ensureChordsForCur(true, true);
      em.append(p, b);
      h.appendChild(em);
      return;
    }

    const ks = curKeyShift();
    gSt.lastKeyShift = ks;
    const origKeyPc = isFinite(gSt.data.key_pc) ? gSt.data.key_pc : 0;
    const soundingKeyPc = ((origKeyPc + ks) % 12 + 120) % 12;
    const playKeyPc = ((soundingKeyPc - gSt.capo) % 12 + 120) % 12;
    const rec = recommendCapo(chords, ks, gSt.simple);
    const recKeyName = chordLabel(((soundingKeyPc - rec.capo) % 12 + 120) % 12, '', ((soundingKeyPc - rec.capo) % 12 + 120) % 12);

    // 1. 頂部極簡 2 列定高控制列（全部按鈕一目了然、徹底告別隱藏捲動箭頭；每列鎖定 30px 定高，開關音軌與音量條 0px 不抖動）
    const bar = document.createElement('div');
    bar.className = 'gtrBar';
    const barRow1 = document.createElement('div');
    barRow1.className = 'gtrBarRow';
    const barRow2 = document.createElement('div');
    barRow2.className = 'gtrBarRow';

    const capoGrp = document.createElement('div');
    capoGrp.className = 'gtrCapoGrp';
    const cLbl = document.createElement('span'); cLbl.className = 'gtrCapoLbl'; cLbl.textContent = 'Capo';
    const cDn = document.createElement('button'); cDn.type = 'button'; cDn.className = 'gtrCapoBtn'; cDn.textContent = '−'; cDn.title = '降 1 格變調夾'; cDn.setAttribute('aria-label', '降 1 格變調夾');
    cDn.onclick = () => { gSt.userCapoVid = gSt.vid; gSt.capo = Math.max(0, gSt.capo - 1); resetAccompSched(true); renderHost(); };
    const cVal = document.createElement('span'); cVal.className = 'gtrCapoVal'; cVal.id = 'gtrCapoVal'; cVal.textContent = String(gSt.capo);
    const cUp = document.createElement('button'); cUp.type = 'button'; cUp.className = 'gtrCapoBtn'; cUp.textContent = '+'; cUp.title = '升 1 格變調夾'; cUp.setAttribute('aria-label', '升 1 格變調夾');
    cUp.onclick = () => { gSt.userCapoVid = gSt.vid; gSt.capo = Math.min(11, gSt.capo + 1); resetAccompSched(true); renderHost(); };
    capoGrp.append(cLbl, cDn, cVal, cUp);
    barRow1.appendChild(capoGrp);

    // 吉他練習倍速控制（0.05× 微調步進＋長按連發＋點擊開滑桿快跳小氣泡＋雙擊還原 1×）
    const rateGrp = document.createElement('div');
    rateGrp.className = 'gtrCapoGrp gtrRateGrp';
    rateGrp.id = 'gtrRateGrp';
    const rLbl = document.createElement('span'); rLbl.className = 'gtrCapoLbl'; rLbl.textContent = '倍速';
    const curR0 = clampGtrRate(curRate());
    const rDn = document.createElement('button'); rDn.type = 'button'; rDn.className = 'gtrCapoBtn'; rDn.textContent = '−'; rDn.title = '放慢 0.05×（長按連續微調，保調不降 Key）'; rDn.setAttribute('aria-label', '放慢倍速');
    rDn.disabled = curR0 <= GTR_RATE_MIN + 0.001;
    bindRateHold(rDn, -1);
    const rVal = document.createElement('button'); rVal.type = 'button'; rVal.className = 'gtrRateVal'; rVal.id = 'gtrRateVal';
    rVal.style.minWidth = '44px';
    rVal.textContent = fmtGtrRate(curR0);
    rVal.classList.toggle('on', Math.abs(curR0 - 1) > 0.001);
    rVal.title = '點擊開啟倍速滑桿與快跳（雙擊直接還原 1×）';
    rVal.setAttribute('aria-label', '調整倍速（雙擊重設為原速 1 倍）');
    rVal.setAttribute('aria-haspopup', 'dialog');
    rVal.setAttribute('aria-expanded', 'false');
    rVal.onclick = () => openRatePop(rVal);
    rVal.ondblclick = ev => {
      ev.preventDefault();
      closeRatePop();
      applyGtrRate(1);
    };
    const rUp = document.createElement('button'); rUp.type = 'button'; rUp.className = 'gtrCapoBtn'; rUp.textContent = '+'; rUp.title = '加快 0.05×（長按連續微調）'; rUp.setAttribute('aria-label', '加快倍速');
    rUp.disabled = curR0 >= GTR_RATE_MAX - 0.001;
    bindRateHold(rUp, 1);
    rateGrp.append(rLbl, rDn, rVal, rUp);

    const kInfo = document.createElement('span');
    kInfo.className = 'gtrKeyInfo';
    const sKeyNm = chordLabel(soundingKeyPc, '', soundingKeyPc);
    const pKeyNm = chordLabel(playKeyPc, '', playKeyPc);
    kInfo.innerHTML = (gSt.capo === 0)
      ? ('彈 <b>' + pKeyNm + '</b> 調')
      : ('彈 <b>' + pKeyNm + '</b>調（原 ' + sKeyNm + '）');
    kInfo.title = (gSt.capo === 0)
      ? ('目前沒夾變調夾，彈 ' + pKeyNm + ' 原調')
      : ('夾第 ' + gSt.capo + ' 格，用 ' + pKeyNm + ' 調指法彈出原曲 ' + sKeyNm + ' 調');
    barRow1.appendChild(kInfo);

    // 推薦變調夾與原調雙態分段切換
    if (rec.capo > 0) {
      const capoSeg = document.createElement('span');
      capoSeg.className = 'gtrBarSeg';
      capoSeg.id = 'gtrRecCapoBtn';
      capoSeg.setAttribute('role', 'group');
      capoSeg.setAttribute('aria-label', '推薦變調夾或原調切換');
      const bRec = document.createElement('button');
      bRec.type = 'button';
      bRec.className = 'gtrSegBtn' + (gSt.capo === rec.capo ? ' on' : '');
      bRec.textContent = '推薦 ' + rec.capo + '格';
      bRec.title = '一鍵套用推薦 Capo ' + rec.capo + '（改彈 ' + recKeyName + ' 調開放指法，封閉和弦最少）';
      bRec.setAttribute('aria-pressed', gSt.capo === rec.capo ? 'true' : 'false');
      bRec.onclick = () => {
        if (gSt.capo === rec.capo) return;
        gSt.userCapoVid = gSt.vid;
        gSt.capo = rec.capo;
        resetAccompSched(true);
        renderHost();
      };
      const bOrig = document.createElement('button');
      bOrig.type = 'button';
      bOrig.className = 'gtrSegBtn' + (gSt.capo === 0 ? ' on' : '');
      bOrig.textContent = '原調 0格';
      bOrig.title = '不夾變調夾（Capo 0），直接彈 ' + sKeyNm + ' 原調指法';
      bOrig.setAttribute('aria-pressed', gSt.capo === 0 ? 'true' : 'false');
      bOrig.onclick = () => {
        if (gSt.capo === 0) return;
        gSt.userCapoVid = gSt.vid;
        gSt.capo = 0;
        resetAccompSched(true);
        renderHost();
      };
      capoSeg.append(bRec, bOrig);
      barRow1.appendChild(capoSeg);
    } else if (gSt.capo !== 0) {
      const recBtn = document.createElement('button');
      recBtn.type = 'button';
      recBtn.id = 'gtrRecCapoBtn';
      recBtn.className = 'gtrPill';
      recBtn.textContent = '回推薦 0格（' + recKeyName + '）';
      recBtn.title = '這首歌原調就很好按，點此切回 Capo 0';
      recBtn.onclick = () => {
        gSt.userCapoVid = gSt.vid;
        gSt.capo = 0;
        resetAccompSched(true);
        renderHost();
      };
      barRow1.appendChild(recBtn);
    }

    // 原版／簡易和弦雙態分段切換
    const simpSeg = document.createElement('span');
    simpSeg.className = 'gtrBarSeg';
    simpSeg.id = 'gtrSimpleBtn';
    simpSeg.setAttribute('role', 'group');
    simpSeg.setAttribute('aria-label', '原版或簡易和弦切換');
    const setSimpleMode = toSimple => {
      if (gSt.simple === toSimple) return;
      gSt.simple = toSimple;
      savePrefBool('gtr-simple', gSt.simple);
      if (gSt.simple && gSt.userCapoVid !== gSt.vid) {
        const best = recommendCapo(chords, ks, true);
        if (best.capo !== gSt.capo && best.barre0Ratio >= 0.22) {
          gSt.capo = best.capo;
          const bKey = chordLabel(((soundingKeyPc - best.capo) % 12 + 120) % 12, '', ((soundingKeyPc - best.capo) % 12 + 120) % 12);
          if (typeof toast === 'function') toast('已切簡易和弦＋套用 Capo ' + best.capo + '（彈 ' + bKey + ' 調）', 2200, 'now');
        }
      }
      resetAccompSched(true);
      renderHost();
    };
    const bFullCh = document.createElement('button');
    bFullCh.type = 'button';
    bFullCh.className = 'gtrSegBtn' + (!gSt.simple ? ' on' : '');
    bFullCh.textContent = '原版';
    bFullCh.title = '顯示完整原版和弦（含七和弦、掛留與斜線低音）';
    bFullCh.setAttribute('aria-pressed', !gSt.simple ? 'true' : 'false');
    bFullCh.onclick = () => setSimpleMode(false);
    const bSimpCh = document.createElement('button');
    bSimpCh.type = 'button';
    bSimpCh.className = 'gtrSegBtn' + (gSt.simple ? ' on' : '');
    bSimpCh.textContent = '簡易';
    bSimpCh.title = '簡化為基礎三和弦（新手好按、大幅減少複雜指法）';
    bSimpCh.setAttribute('aria-pressed', gSt.simple ? 'true' : 'false');
    bSimpCh.onclick = () => setSimpleMode(true);
    simpSeg.append(bFullCh, bSimpCh);
    barRow1.appendChild(simpSeg);

    const palBtn = document.createElement('button');
    palBtn.type = 'button'; palBtn.id = 'gtrPalToggle';
    palBtn.className = 'gtrPill gtrBarPushR' + (gSt.showPalette ? ' on' : '');
    palBtn.textContent = '指法總覽';
    palBtn.title = '展開或收合這首歌所有用到的吉他和弦按法圖';
    palBtn.onclick = () => {
      gSt.showPalette = !gSt.showPalette;
      palBtn.classList.toggle('on', gSt.showPalette);
      const palEl = $g('gtrPalette');
      if (palEl) {
        if (gSt.showPalette && palEl.dataset.built !== '1' && typeof gSt._buildPaletteFn === 'function') {
          gSt._buildPaletteFn(palEl);
        }
        palEl.hidden = !gSt.showPalette;
      }
      if (gSt.showPalette) syncPlayhead(true, { preserveScroll: true });
    };
    barRow1.appendChild(palBtn);

    // Row 2：純原唱 ＋ 示範音軌分段（刷法／指法／混合）＋ 音量 ＋ 倍速 ＋ BPM（全部攤開一目了然！）
    const vocBtn = document.createElement('button');
    vocBtn.type = 'button'; vocBtn.id = 'gtrVocOnlyBtn';
    const vocOn0 = isVocalOnlyAccomp();
    vocBtn.className = 'gtrPill' + (vocOn0 ? ' on' : '');
    vocBtn.textContent = '純原唱';
    vocBtn.setAttribute('aria-pressed', vocOn0 ? 'true' : 'false');
    vocBtn.title = '關掉原曲伴奏、只留原唱人聲，讓你直接用吉他替原唱伴奏';
    vocBtn.onclick = toggleVocalOnlyAccomp;
    barRow2.appendChild(vocBtn);

    const trkSeg = document.createElement('span');
    trkSeg.className = 'gtrBarSeg';
    trkSeg.setAttribute('role', 'group');
    trkSeg.setAttribute('aria-label', '吉他示範音軌切換');

    const strumTrkBtn = document.createElement('button');
    strumTrkBtn.type = 'button'; strumTrkBtn.id = 'gtrStrumTrackBtn';
    strumTrkBtn.className = 'gtrSegBtn' + (gSt.accompTrack === 'strum' ? ' on' : '');
    strumTrkBtn.textContent = '刷法音軌';
    strumTrkBtn.title = '同步播放木吉他刷法示範音軌（再點一次關閉）';
    strumTrkBtn.setAttribute('aria-pressed', gSt.accompTrack === 'strum' ? 'true' : 'false');
    strumTrkBtn.onclick = () => {
      gSt.accompTrack = (gSt.accompTrack === 'strum') ? '' : 'strum';
      resetAccompSched(true);
      if (gSt.accompTrack === 'strum') gSt.preferPick = false;
      if (typeof toast === 'function') {
        toast(gSt.accompTrack === 'strum' ? '已開啟「刷法音軌」（可搭「純原唱」邊聽怎麼刷邊跟彈）' : '已關閉刷法音軌', 2000, 'now');
      }
      renderHost(true);
    };

    const pickTrkBtn = document.createElement('button');
    pickTrkBtn.type = 'button'; pickTrkBtn.id = 'gtrPickTrackBtn';
    pickTrkBtn.className = 'gtrSegBtn' + (gSt.accompTrack === 'pick' ? ' on' : '');
    pickTrkBtn.textContent = '指法音軌';
    pickTrkBtn.title = '同步播放木吉他分解指法示範音軌（再點一次關閉）';
    pickTrkBtn.setAttribute('aria-pressed', gSt.accompTrack === 'pick' ? 'true' : 'false');
    pickTrkBtn.onclick = () => {
      gSt.accompTrack = (gSt.accompTrack === 'pick') ? '' : 'pick';
      resetAccompSched(true);
      if (gSt.accompTrack === 'pick') gSt.preferPick = true;
      if (typeof toast === 'function') {
        toast(gSt.accompTrack === 'pick' ? '已開啟「指法音軌」（可搭「純原唱」邊聽怎麼彈邊跟彈）' : '已關閉指法音軌', 2000, 'now');
      }
      renderHost(true);
    };

    const hybridTrkBtn = document.createElement('button');
    hybridTrkBtn.type = 'button'; hybridTrkBtn.id = 'gtrHybridTrackBtn';
    hybridTrkBtn.className = 'gtrSegBtn' + (gSt.accompTrack === 'hybrid' ? ' on' : '');
    hybridTrkBtn.textContent = '混合音軌';
    hybridTrkBtn.title = '同步播放刷彈混合示範音軌：主歌安靜自動分解指法、副歌自動切換刷弦';
    hybridTrkBtn.setAttribute('aria-pressed', gSt.accompTrack === 'hybrid' ? 'true' : 'false');
    hybridTrkBtn.onclick = () => {
      gSt.accompTrack = (gSt.accompTrack === 'hybrid') ? '' : 'hybrid';
      resetAccompSched(true);
      if (gSt.accompTrack === 'hybrid') gSt.preferPick = 'hybrid';
      if (typeof toast === 'function') {
        toast(gSt.accompTrack === 'hybrid' ? '已開啟「刷彈混合音軌」（主歌自動指法分解、副歌自動切刷弦）' : '已關閉混合音軌', 2200, 'now');
      }
      renderHost(true);
    };
    trkSeg.append(strumTrkBtn, pickTrkBtn, hybridTrkBtn);
    barRow2.appendChild(trkSeg);

    if (gSt.accompTrack) {
      const volWrap = document.createElement('label');
      volWrap.className = 'gtrVolWrap';
      volWrap.id = 'gtrAccompVolWrap';
      volWrap.title = '調整刷法／指法木吉他示範音軌音量（0%–150%，滾輪上下可調）';
      const vRng = document.createElement('input');
      vRng.type = 'range';
      vRng.id = 'gtrAccompVol';
      vRng.className = 'gtrVolRng';
      vRng.min = '0'; vRng.max = '150'; vRng.step = '5';
      vRng.value = String(gSt.accompVol);
      vRng.setAttribute('aria-label', '吉他示範音軌音量');
      const vPct = document.createElement('span');
      vPct.className = 'gtrVolPct';
      vPct.textContent = gSt.accompVol + '%';
      vRng.oninput = () => {
        const nv = Math.max(0, Math.min(150, Number(vRng.value) || 0));
        gSt.accompVol = nv;
        vPct.textContent = nv + '%';
        if (nv <= 0) guitarStrumChord([], { stopAll: true, keepPreview: true });
        try { if (typeof sset === 'function') sset('gtr-accomp-vol', nv); else localStorage.setItem('gtr-accomp-vol', String(nv)); } catch (_) {}
      };
      volWrap.append(vRng, vPct);
      barRow2.appendChild(volWrap);
    }

    rateGrp.classList.add('gtrBarPushR');
    barRow2.appendChild(rateGrp);

    const metaR = document.createElement('span');
    metaR.className = 'gtrMetaR';
    metaR.id = 'gtrMetaR';
    const rHint = getActivePattern(gSt.data.bpm, gSt.preferPick, gSt.strumPatId, gSt.pickPatId);
    const srcRaw = String(gSt.data.source || '');
    const srcTxt = srcRaw.startsWith('stems') ? '伴奏分析' : (srcRaw.startsWith('audio') ? '音訊分析' : '旋律推算');
    const baseTip = srcTxt + (rHint && rHint.tip ? (' · ' + rHint.tip) : '');
    metaR.dataset.baseTip = baseTip;
    const initEffBpm = effBpmForRate(curR0);
    const isScaled0 = !!initEffBpm && Math.abs(curR0 - 1) > 0.001;
    metaR.textContent = initEffBpm ? (initEffBpm + ' BPM') : srcTxt;
    metaR.classList.toggle('isScaled', isScaled0);
    metaR.title = initEffBpm
      ? ((isScaled0 ? ('原速 ' + Math.round(gSt.data.bpm) + ' BPM × ' + fmtGtrRate(curR0) + ' = ' + initEffBpm + ' BPM') : ('原速 ' + Math.round(gSt.data.bpm) + ' BPM')) + ' · ' + baseTip)
      : baseTip;
    barRow2.appendChild(metaR);

    bindHScrollFade(barRow1);
    bindHScrollFade(barRow2);
    bar.append(barRow1, barRow2);
    frag.appendChild(bar);

    // 2. 本首和弦指法總覽（延遲建立：僅展開時才生成完整指板 SVG，預設隱藏零 DOM 負擔！）
    const pal = document.createElement('div');
    pal.className = 'gtrPalette';
    pal.id = 'gtrPalette';
    pal.hidden = !gSt.showPalette;
    const buildPaletteInto = targetPal => {
      if (!targetPal || targetPal.dataset.built === '1') return;
      targetPal.dataset.built = '1';
      targetPal.textContent = '';
      const seen = new Map();
      chords.forEach(seg => {
        const ch = chordAt(seg, ks, gSt.capo, gSt.simple, playKeyPc);
        const k = ch.shapePc + ':' + ch.q + (ch.bassPc != null ? ('/' + ch.bassPc) : '');
        if (!seen.has(k)) seen.set(k, ch);
      });
      const pf = document.createDocumentFragment();
      seen.forEach((ch, key) => {
        const it = document.createElement('button');
        it.type = 'button';
        it.className = 'gtrPalItem';
        it.dataset.ckey = key;
        it.title = '點擊試聽 ' + ch.name + ' 和弦刷弦聲';
        const nm = document.createElement('span'); nm.className = 'gtrPalName'; nm.textContent = ch.name;
        const svgW = document.createElement('div'); svgW.className = 'gtrPalSvg'; svgW.innerHTML = renderChordSvg(ch.shapePc, ch.q, true, ch.bassPc, gSt.simple, playKeyPc);
        it.append(nm, svgW);
        it.onclick = () => strumChordObj(ch, it);
        pf.appendChild(it);
      });
      targetPal.appendChild(pf);
    };
    gSt._buildPaletteFn = buildPaletteInto;
    if (gSt.showPalette) buildPaletteInto(pal);
    frag.appendChild(pal);

    // 3. 無側欄單一視線彈唱舞台（頂部極簡橫向節奏帶 ＋ 4 格等寬和弦跑道 ＋ 全寬同步歌詞和弦譜）
    const stage = document.createElement('div');
    stage.className = 'gtrStage';
    stage.id = 'gtrStage';

    const topHud = document.createElement('div');
    topHud.className = 'gtrTopHud';
    topHud.id = 'gtrTopHud';
    const bpbRender = getBeatsPerBar(gSt.data, getCleanBeats(gSt.data, gSt.data.bpm));
    const beatDotsHtml = (bpbRender === 3) ? '<i class="b1"></i><i></i><i></i>' : '<i class="b1"></i><i></i><i></i><i></i>';
    const rowBeatsEl = document.createElement('span');
    rowBeatsEl.className = 'gtrBeats gtrRowBeats';
    rowBeatsEl.id = 'gtrRowBeats';
    rowBeatsEl.setAttribute('aria-hidden', 'true');
    rowBeatsEl.innerHTML = beatDotsHtml;
    gSt.rowBeatsEl = rowBeatsEl;
    const timeline = document.createElement('div');
    timeline.className = 'gtrTimeline';
    timeline.id = 'gtrTimeline';
    timeline.setAttribute('aria-label', '當前樂句和弦與刷指節奏合一動態跑道');

    const mainCol = document.createElement('div');
    mainCol.className = 'gtrMainCol';

    const rhBar = document.createElement('div');
    rhBar.className = 'gtrRhythmStrip';
    rhBar.id = 'gtrRhythmDock';
    const rhTop = document.createElement('div');
    rhTop.className = 'gtrRhCtrls';
    const rhSeg = document.createElement('span');
    rhSeg.className = 'gtrRhSeg';
    rhSeg.setAttribute('role', 'group');
    rhSeg.setAttribute('aria-label', '切換刷法或分解指法');
    const btnStrum = document.createElement('button');
    btnStrum.type = 'button'; btnStrum.className = 'gtrRhOpt'; btnStrum.textContent = '刷法';
    const btnPick = document.createElement('button');
    btnPick.type = 'button'; btnPick.className = 'gtrRhOpt'; btnPick.textContent = '指法';
    const btnHybrid = document.createElement('button');
    btnHybrid.type = 'button'; btnHybrid.className = 'gtrRhOpt'; btnHybrid.textContent = '混合';
    btnHybrid.title = '刷彈混合：主歌安靜段落自動用指法分解，進副歌自動切刷法';
    rhSeg.append(btnStrum, btnPick, btnHybrid);

    const rhDiv1 = document.createElement('span'); rhDiv1.className = 'gtrRhDiv'; rhDiv1.setAttribute('aria-hidden', 'true');
    const rhDiv2 = document.createElement('span'); rhDiv2.className = 'gtrRhDiv'; rhDiv2.setAttribute('aria-hidden', 'true');

    const patSel = document.createElement('select');
    patSel.className = 'gtrPatSel';
    patSel.id = 'gtrPatSel';
    patSel.setAttribute('aria-label', '選擇刷法或指法節奏型');

    const btnStarDef = document.createElement('button');
    btnStarDef.type = 'button';
    btnStarDef.className = 'gtrStarBtn';
    btnStarDef.id = 'gtrStarDefBtn';
    btnStarDef.textContent = '☆';
    btnStarDef.title = '將目前模式與節奏型設為這首歌的個人預設 ★（存在自己的紀錄檔）';
    btnStarDef.setAttribute('aria-label', '設為這首歌的個人預設');

    const hybridTag = document.createElement('span');
    hybridTag.className = 'gtrHybridTag';
    hybridTag.id = 'gtrHybridTag';
    hybridTag.hidden = true;

    const rhPat = document.createElement('span');
    rhPat.className = 'gtrRhPat';
    rhPat.id = 'gtrRhPat';

    const beatsEl = document.createElement('span');
    beatsEl.className = 'gtrBeats';
    beatsEl.id = 'gtrBeats';
    beatsEl.innerHTML = beatDotsHtml;

    const btnDyn = document.createElement('button');
    btnDyn.type = 'button';
    btnDyn.className = 'gtrDynBtn' + (gSt.showDyn ? ' on' : '');
    btnDyn.id = 'gtrDynBtn';
    btnDyn.textContent = '力道';
    btnDyn.title = '開關各拍刷弦／撥弦強弱力道提示（高＝重音、中＝自然、低＝輕帶）';
    btnDyn.setAttribute('aria-pressed', gSt.showDyn ? 'true' : 'false');
    btnDyn.onclick = () => {
      gSt.showDyn = !gSt.showDyn;
      savePrefBool('gtr-dyn-v2', gSt.showDyn);
      btnDyn.classList.toggle('on', gSt.showDyn);
      btnDyn.setAttribute('aria-pressed', gSt.showDyn ? 'true' : 'false');
      rhPat.classList.toggle('showDyn', gSt.showDyn);
      const tlEl = $g('gtrTimeline');
      if (tlEl) tlEl.querySelectorAll('.gtrTlSteps').forEach(el => el.classList.toggle('showDyn', gSt.showDyn));
    };

    const buildRhStripInto = (container, steps, tip) => {
      container.textContent = '';
      container.title = tip;
      container.style.setProperty('--rh-steps', String(steps.length));
      container.dataset.steps = String(steps.length);
      container.classList.toggle('showDyn', !!gSt.showDyn);
      const is34 = steps.length === 6;
      const dynLv = is34 ? ['hi', 'lo', 'md', 'lo', 'lo', 'lo'] : ['hi', 'lo', 'md', 'lo', 'hi', 'lo', 'md', 'lo'];
      const els = [];
      steps.forEach((tok, idx) => {
        const sp = document.createElement('span');
        const lv = (tok === '.') ? 'off' : (tok === 'X' ? 'md' : (tok === 'U' ? 'lo' : dynLv[idx]));
        sp.className = 'gtrRhStep dyn-' + lv + (tok === '.' ? ' rest' : '') + (idx > 0 && idx % 2 === 0 ? ' beatStart' : '');
        sp.dataset.step = String(idx);
        const gl = document.createElement('span');
        gl.className = 'gtrRhGl';
        gl.textContent = stepDisplayText(tok);
        const bar = document.createElement('span');
        bar.className = 'gtrDynBar';
        bar.setAttribute('aria-hidden', 'true');
        sp.append(gl, bar);
        container.appendChild(sp);
        els.push(sp);
      });
      const prog = document.createElement('span');
      prog.className = 'gtrRhProg';
      prog.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('i');
      prog.appendChild(fill);
      container.appendChild(prog);
      return { els, fill };
    };

    const syncTrackBtns = () => {
      for (const [bid, modeKey] of [['gtrStrumTrackBtn', 'strum'], ['gtrPickTrackBtn', 'pick'], ['gtrHybridTrackBtn', 'hybrid']]) {
        const elB = $g(bid);
        if (elB) {
          const on = gSt.accompTrack === modeKey;
          elB.classList.toggle('on', on);
          elB.setAttribute('aria-pressed', on ? 'true' : 'false');
        }
      }
    };
    const syncRhBar = () => {
      syncTrackBtns();
      const hSec = sectionModeAt(gSt.data, gSt.curSegIdx >= 0 ? gSt.curSegIdx : 0);
      gSt.lastHybridSec = hSec;
      const rh = getActivePattern(gSt.data.bpm, gSt.preferPick, gSt.strumPatId, gSt.pickPatId, hSec);
      const isHyb = gSt.preferPick === 'hybrid';
      const isPick = rh.mode === 'pick';
      const curModeKey = isHyb ? 'hybrid' : (isPick ? 'pick' : 'strum');
      const uPref = getSongPref(gSt.vid);
      const starMode = (uPref && uPref.mode) ? uPref.mode : rh.recMode;
      const starPatId = isPick
        ? ((uPref && uPref.pickId) ? uPref.pickId : rh.recId)
        : ((uPref && uPref.strumId) ? uPref.strumId : rh.recId);
      const isUserStarMatch = !!(uPref && uPref.mode === curModeKey && (
        (curModeKey === 'pick' && uPref.pickId === rh.id)
        || (curModeKey === 'strum' && uPref.strumId === rh.id)
        || (curModeKey === 'hybrid' && (isPick ? uPref.pickId === rh.id : uPref.strumId === rh.id))
      ));
      btnStrum.classList.toggle('isDef', starMode === 'strum');
      btnPick.classList.toggle('isDef', starMode === 'pick');
      btnHybrid.classList.toggle('isDef', starMode === 'hybrid');
      btnStrum.title = starMode === 'strum' ? (uPref ? '你的此曲個人預設 ★' : '本首依速度推薦使用刷法') : '切換為刷法節奏';
      btnPick.title = starMode === 'pick' ? (uPref ? '你的此曲個人預設 ★' : '本首依速度推薦使用指法（慢板抒情最搭）') : '切換為分解指法';
      btnHybrid.title = starMode === 'hybrid' ? '你的此曲個人預設 ★（主歌指法、副歌刷法）' : '刷彈混合：主歌安靜段落自動用指法分解，進副歌自動切刷法';
      btnStrum.classList.toggle('on', !isHyb && !isPick);
      btnStrum.setAttribute('aria-pressed', (!isHyb && !isPick) ? 'true' : 'false');
      btnPick.classList.toggle('on', !isHyb && isPick);
      btnPick.setAttribute('aria-pressed', (!isHyb && isPick) ? 'true' : 'false');
      btnHybrid.classList.toggle('on', isHyb);
      btnHybrid.setAttribute('aria-pressed', isHyb ? 'true' : 'false');
      btnStarDef.textContent = isUserStarMatch ? '★' : '☆';
      btnStarDef.classList.toggle('on', isUserStarMatch);
      btnStarDef.setAttribute('aria-pressed', isUserStarMatch ? 'true' : 'false');
      btnStarDef.title = isUserStarMatch
        ? '目前就是這首歌的個人預設 ★（點擊可取消並還原 AI 推薦）'
        : '點此將目前的模式與節奏型設為這首歌的個人預設 ★（存入自己的紀錄檔）';
      hybridTag.hidden = !isHyb;
      if (isHyb) {
        hybridTag.textContent = isPick ? '主歌 · 指法' : '副歌 · 刷法';
        hybridTag.classList.toggle('strum', !isPick);
      }
      patSel.textContent = '';
      rh.list.forEach(it => {
        const opt = document.createElement('option');
        opt.value = it.id;
        opt.textContent = it.id === starPatId ? (it.name + ' ★') : it.name;
        if (it.id === rh.id) opt.selected = true;
        patSel.appendChild(opt);
      });
      const rawSteps = Array.isArray(rh.steps) && rh.steps.length === 8 ? rh.steps : ['D', '.', 'D', 'U', '.', 'U', 'D', 'U'];
      const steps = (bpbRender === 3) ? rawSteps.slice(0, 6) : rawSteps;
      const dRes = buildRhStripInto(rhPat, steps, rh.tip);
      gSt.rhStepEls = dRes.els;
      gSt.rhProgEl = dRes.fill;
      gSt.lastRhStepIdx = -1;
      const tlEl = $g('gtrTimeline');
      if (tlEl) tlEl.dataset.sig = '';
      if (typeof rhTop._updHScrollFade === 'function') rhTop._updHScrollFade();
    };
    gSt.syncRhBarFn = syncRhBar;
    patSel.onchange = () => {
      const hSec = sectionModeAt(gSt.data, gSt.curSegIdx >= 0 ? gSt.curSegIdx : 0);
      const rh = getActivePattern(gSt.data.bpm, gSt.preferPick, gSt.strumPatId, gSt.pickPatId, hSec);
      if (rh.mode === 'pick') gSt.pickPatId = patSel.value;
      else gSt.strumPatId = patSel.value;
      resetAccompSched(true);
      syncRhBar();
      syncPlayhead(true);
    };
    btnStrum.onclick = () => {
      const wasHyb = gSt.preferPick === 'hybrid';
      gSt.preferPick = false;
      if (gSt.accompTrack && gSt.accompTrack !== 'strum') gSt.accompTrack = 'strum';
      syncTrackBtns();
      resetAccompSched(true);
      if (wasHyb) renderHost(true);
      else { syncRhBar(); syncPlayhead(true); }
    };
    btnPick.onclick = () => {
      const wasHyb = gSt.preferPick === 'hybrid';
      gSt.preferPick = true;
      if (gSt.accompTrack && gSt.accompTrack !== 'pick') gSt.accompTrack = 'pick';
      syncTrackBtns();
      resetAccompSched(true);
      if (wasHyb) renderHost(true);
      else { syncRhBar(); syncPlayhead(true); }
    };
    btnHybrid.onclick = () => {
      gSt.preferPick = 'hybrid';
      if (gSt.accompTrack && gSt.accompTrack !== 'hybrid') gSt.accompTrack = 'hybrid';
      syncTrackBtns();
      resetAccompSched(true);
      renderHost(true);
      if (typeof toast === 'function') toast('已切換「刷彈混合」：主歌自動分解指法、副歌自動切刷弦', 2200, 'now');
    };
    btnStarDef.onclick = () => {
      if (!gSt.vid || !gSt.data) return;
      const hSec = sectionModeAt(gSt.data, gSt.curSegIdx >= 0 ? gSt.curSegIdx : 0);
      const rh = getActivePattern(gSt.data.bpm, gSt.preferPick, gSt.strumPatId, gSt.pickPatId, hSec);
      const isHyb = gSt.preferPick === 'hybrid';
      const curModeKey = isHyb ? 'hybrid' : (rh.mode === 'pick' ? 'pick' : 'strum');
      const curPref = getSongPref(gSt.vid);
      const alreadySaved = !!(curPref && curPref.mode === curModeKey && (
        (curModeKey === 'pick' && curPref.pickId === rh.id)
        || (curModeKey === 'strum' && curPref.strumId === rh.id)
        || (curModeKey === 'hybrid' && (rh.mode === 'pick' ? curPref.pickId === rh.id : curPref.strumId === rh.id))
      ));
      if (alreadySaved) {
        setSongPref(gSt.vid, null);
        gSt.preferPick = null;
        gSt.strumPatId = '';
        gSt.pickPatId = '';
        const recAll = recommendPatterns(gSt.data.bpm, gSt.data);
        if (gSt.accompTrack) gSt.accompTrack = (recAll.mode === 'pick' ? 'pick' : 'strum');
        resetAccompSched(true);
        syncRhBar();
        syncPlayhead(true);
        if (typeof toast === 'function') toast('已清除此曲個人預設，還原系統推薦 ★', 1800, 'now');
      } else {
        const recAll = recommendPatterns(gSt.data.bpm, gSt.data);
        const nextPref = {
          mode: curModeKey,
          strumId: rh.mode === 'strum' ? rh.id : (gSt.strumPatId || (curPref && curPref.strumId) || recAll.strumId),
          pickId: rh.mode === 'pick' ? rh.id : (gSt.pickPatId || (curPref && curPref.pickId) || recAll.pickId),
        };
        setSongPref(gSt.vid, nextPref);
        syncRhBar();
        const modeLbl = curModeKey === 'hybrid' ? '混合' : (curModeKey === 'pick' ? '指法' : '刷法');
        if (typeof toast === 'function') toast('已將「' + modeLbl + ' · ' + rh.name + '」設為此曲個人預設 ★', 2000, 'now');
      }
    };
    syncRhBar();

    rhTop.append(rhSeg, rhDiv1, patSel, btnStarDef, btnDyn, hybridTag, beatsEl);
    bindHScrollFade(rhTop);
    rhBar.append(rhTop, rhDiv2, rhPat);
    topHud.append(rhBar, timeline);

    // 同步和弦歌詞譜（精準對位每個字＋前奏／間奏過門條＋手動捲動鎖定不搶拉＋回到目前播放懸浮鍵）
    const sheet = document.createElement('div');
    sheet.className = 'gtrSheet';
    sheet.id = 'gtrSheet';
    const backNowBtn = document.createElement('button');
    backNowBtn.type = 'button';
    backNowBtn.id = 'gtrBackNowBtn';
    backNowBtn.className = 'gtrBackNowBtn';
    backNowBtn.hidden = true;
    backNowBtn.textContent = '回到目前播放';
    const holdUserScroll = () => {
      gSt.userScrollUntil = performance.now() + 8000;
      if (isSongPlaying()) backNowBtn.hidden = false;
    };
    sheet.addEventListener('wheel', holdUserScroll, { passive: true });
    sheet.addEventListener('touchstart', holdUserScroll, { passive: true });
    sheet.addEventListener('pointerdown', e => {
      if (e.target === sheet || (e.clientX > sheet.getBoundingClientRect().right - 16)) holdUserScroll();
    }, { passive: true });
    backNowBtn.onclick = () => {
      gSt.userScrollUntil = 0;
      gSt._lastScrollRow = null;
      backNowBtn.hidden = true;
      syncPlayhead(true);
    };
    mainCol.append(sheet, backNowBtn);

    const L = (typeof ktv !== 'undefined' && ktv && Array.isArray(ktv.lines)) ? ktv.lines : [];
    const T = (typeof ktv !== 'undefined' && ktv && Array.isArray(ktv.times)) ? ktv.times : [];
    const W = (typeof ktv !== 'undefined' && ktv && Array.isArray(ktv.words)) ? ktv.words : [];
    const rmOn = typeof romajiActive === 'function' && romajiActive();
    const off = curOffset();
    gSt.lastLySig = calcLySig();

    const openChordEditor = (segIdx, anchorEl) => {
      closeEditPop();
      if (!gSt.data || !gSt.vid) return;
      const pop = document.createElement('div');
      pop.id = 'gtrEditPop';
      pop.className = 'gtrEditPop';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', '微調這顆和弦');

      const hd = document.createElement('div');
      hd.className = 'gtrEditHead';
      const title = document.createElement('span');
      title.textContent = '微調和弦（自動記住你的版本）';
      const xBtn = document.createElement('button');
      xBtn.type = 'button'; xBtn.className = 'gtrEditX'; xBtn.textContent = '✕';
      xBtn.onclick = closeEditPop;
      hd.append(title, xBtn);
      pop.appendChild(hd);

      // 以目前段落局部調性（含轉調與 Capo）＋ 本曲實際出現的和弦合併去重，讓外調和弦也能一鍵修正
      const segObj = chords[segIdx] || null;
      const locBase = (segObj && isFinite(segObj.t)) ? localKeyAt(gSt.data, segObj.t) : null;
      const pk = locBase != null ? (((locBase + ks - gSt.capo) % 12 + 120) % 12) : playKeyPc;
      const candMap = new Map();
      const addCand = (shp, q, bShp) => {
        const useB = (bShp != null && SLASH_VOICINGS[shp + ':' + q + '/' + bShp]) ? bShp : null;
        const ck = shp + ':' + q + (useB != null ? ('/' + useB) : '');
        if (!candMap.has(ck)) candMap.set(ck, [shp, q, useB]);
      };
      // 先納入本首實際出現的和弦（最多前 12 個）
      for (let i = 0; i < chords.length && candMap.size < 12; i++) {
        const chObj = chordAt(chords[i], ks, gSt.capo, gSt.simple, playKeyPc);
        addCand(chObj.shapePc, chObj.q, chObj.bassPc);
      }
      const baseCands = [
        [pk, '', null], [pk, 'maj7', null], [pk, '', (pk + 4) % 12],
        [(pk + 2) % 12, 'm', null], [(pk + 2) % 12, 'm7', null], [(pk + 2) % 12, 'm', pk],
        [(pk + 4) % 12, 'm', null], [(pk + 4) % 12, 'm7', null], [(pk + 4) % 12, '7', null],
        [(pk + 5) % 12, '', null], [(pk + 5) % 12, 'maj7', null], [(pk + 5) % 12, 'm', null], [(pk + 5) % 12, '', (pk + 9) % 12],
        [(pk + 7) % 12, '', null], [(pk + 7) % 12, '7', null], [(pk + 7) % 12, 'sus4', null], [(pk + 7) % 12, '', (pk + 11) % 12],
        [(pk + 9) % 12, 'm', null], [(pk + 9) % 12, 'm7', null], [(pk + 9) % 12, 'm7', (pk + 7) % 12],
        [(pk + 2) % 12, '', (pk + 6) % 12],
      ];
      baseCands.forEach(([shp, q, bShp]) => { if (candMap.size < 24) addCand(shp, q, bShp); });
      const cands = Array.from(candMap.values());
      const grid = document.createElement('div');
      grid.className = 'gtrEditGrid';
      cands.forEach(([shp, q, bShp]) => {
        const useB = (bShp != null && SLASH_VOICINGS[shp + ':' + q + '/' + bShp]) ? bShp : null;
        const lbl = chordLabel(shp, q, pk, useB);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gtrEditOpt';
        btn.textContent = lbl;
        btn.onclick = async ev => {
          ev.stopPropagation();
          // 轉回真實音高（扣除目前移調與 Capo）存檔，之後換 Capo／升降 Key 仍準確移調
          const rawR = ((shp + gSt.capo - ks) % 12 + 120) % 12;
          const rawB = useB != null ? (((useB + gSt.capo - ks) % 12 + 120) % 12) : null;
          strumChordObj({ shapePc: shp, q, bassPc: useB });
          const reqVid = gSt.vid;
          closeEditPop();
          try {
            const resp = await fetch('/api/chords', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'patch', vid: reqVid, idx: segIdx, r: rawR, q, b: rawB }),
            });
            const j = await resp.json().catch(() => null);
            if (resp.ok && j && j.ok && Array.isArray(j.chords)) {
              cacheSetBounded(reqVid, j);
              if (gSt.vid === reqVid) {
                gSt.data = j;
                renderHost(true);
                if (typeof toast === 'function') toast('已改為 ' + lbl + ' 並記住你的版本', 1800, 'now');
              }
            } else if (j && j.error && typeof toast === 'function') {
              toast(j.error, 2200, 'warn');
            }
          } catch (_) {}
        };
        grid.appendChild(btn);
      });
      pop.appendChild(grid);

      if (gSt.data.overrides && Object.keys(gSt.data.overrides).length) {
        const rst = document.createElement('button');
        rst.type = 'button';
        rst.className = 'gtrEditReset';
        rst.textContent = '還原這首歌原本的自動辨識和弦';
        rst.onclick = async ev => {
          ev.stopPropagation();
          const reqVid = gSt.vid;
          closeEditPop();
          try {
            const resp = await fetch('/api/chords', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'reset', vid: reqVid }),
            });
            const j = await resp.json().catch(() => null);
            if (resp.ok && j && j.ok && Array.isArray(j.chords)) {
              cacheSetBounded(reqVid, j);
              if (gSt.vid === reqVid) {
                gSt.data = j;
                renderHost(true);
                if (typeof toast === 'function') toast('已還原這首歌原本的辨識和弦', 1800, 'now');
              }
            } else if (j && j.error && typeof toast === 'function') {
              toast(j.error, 2200, 'warn');
            }
          } catch (_) {}
        };
        pop.appendChild(rst);
      }

      ($g('app') || document.body).appendChild(pop);
      const rc = anchorEl.getBoundingClientRect();
      const pw = Math.min(300, window.innerWidth - 16);
      pop.style.width = pw + 'px';
      pop.style.maxHeight = Math.max(160, window.innerHeight - 24) + 'px';
      pop.style.overflowY = 'auto';
      const popH = Math.min(pop.offsetHeight || 220, window.innerHeight - 24);
      const left = Math.max(8, Math.min(window.innerWidth - pw - 8, rc.left));
      const spaceBelow = window.innerHeight - rc.bottom - 12;
      const spaceAbove = rc.top - 12;
      let top = (spaceBelow >= popH + 6)
        ? (rc.bottom + 6)
        : (spaceAbove >= popH + 6 ? (rc.top - popH - 6) : (window.innerHeight - popH - 12));
      top = Math.max(8, Math.min(window.innerHeight - popH - 12, top));
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
      gSt.editOutFn = ev => {
        if (!pop.contains(ev.target)) closeEditPop();
      };
      gSt.editKeyFn = ev => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          closeEditPop();
        }
      };
      window.addEventListener('keydown', gSt.editKeyFn, true);
      setTimeout(() => { if (gSt.editOutFn) document.addEventListener('mousedown', gSt.editOutFn, true); }, 0);
    };

    const makeChordPill = (segIdx, withMini) => {
      const ch = chordAt(chords[segIdx], ks, gSt.capo, gSt.simple, playKeyPc);
      const pill = document.createElement('button');
      pill.type = 'button';
      const isEd = !!(gSt.data && gSt.data.overrides && gSt.data.overrides[String(segIdx)]);
      pill.className = 'gtrChPill' + (isEd ? ' edited' : '') + (withMini ? ' hasMini' : '');
      pill.dataset.si = String(segIdx);
      const nm = document.createElement('span');
      nm.className = 'gtrChNm';
      nm.textContent = ch.name;
      pill.appendChild(nm);
      if (withMini) {
        const mn = document.createElement('span');
        mn.className = 'gtrChMini';
        mn.setAttribute('aria-hidden', 'true');
        mn.appendChild(makeMiniChordImg(ch.shapePc, ch.q, ch.bassPc, gSt.simple));
        pill.appendChild(mn);
      }
      pill.title = '播放中點擊直接從這個和弦重播；暫停時點可試聽指法（右鍵或長按可微調和弦）';
      let lpTimer = 0;
      pill.onpointerdown = ev => {
        if (ev && ev.button && ev.button !== 0) return;
        lpTimer = setTimeout(() => { lpTimer = 0; openChordEditor(segIdx, pill); }, 480);
      };
      pill.onpointerup = pill.onpointercancel = pill.onpointerleave = () => {
        if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; }
      };
      pill.oncontextmenu = ev => {
        ev.preventDefault();
        ev.stopPropagation();
        openChordEditor(segIdx, pill);
      };
      pill.onclick = ev => {
        ev.stopPropagation();
        if (ev.shiftKey) { openChordEditor(segIdx, pill); return; }
        const cSec = chords[segIdx] && isFinite(chords[segIdx].t) ? Math.max(0, chords[segIdx].t - 0.15) : null;
        const isPlaying = typeof ktv !== 'undefined' && !!ktv.playing;
        if (isPlaying && cSec != null && typeof seekPlay === 'function') {
          gSt.userScrollUntil = 0;
          if ($g('gtrBackNowBtn')) $g('gtrBackNowBtn').hidden = true;
          seekPlay(cSec, true);
          renderHudPair(segIdx, nextDiffChordIdx(segIdx), false);
          return;
        }
        strumChordObj(ch, pill);
        if (cSec != null && typeof seekPlay === 'function') {
          gSt.userScrollUntil = 0;
          seekPlay(cSec, false);
        }
        showPeekPop(ch, pill);
        renderHudPair(segIdx, nextDiffChordIdx(segIdx), false);
      };
      return pill;
    };

    const dedupSegIdxs = idxs => {
      const res = [];
      let prevKey = '';
      for (let i = 0; i < idxs.length; i++) {
        const si = idxs[i];
        const ck = chordAt(chords[si], ks, gSt.capo, gSt.simple, playKeyPc).key;
        if (ck === prevKey) continue;
        prevKey = ck;
        res.push(si);
      }
      return res;
    };

    const appendInterlude = (label, segIdxs) => {
      const cleanIdxs = dedupSegIdxs(segIdxs);
      if (!cleanIdxs.length) return;
      const box = document.createElement('div');
      box.className = 'gtrInterlude';
      const lb = document.createElement('span'); lb.className = 'gtrInterludeLbl'; lb.textContent = '[' + label + ']';
      box.appendChild(lb);
      const pills = [];
      cleanIdxs.slice(0, 16).forEach((si, idx) => {
        if (idx > 0) box.appendChild(document.createTextNode('→'));
        const p = makeChordPill(si);
        box.appendChild(p);
        pills.push({ el: p, segIdx: si });
      });
      bindHScrollFade(box);
      sheet.appendChild(box);
      gSt.sheetNodes.push({ el: box, t0: chords[cleanIdxs[0]].t, t1: chords[cleanIdxs[cleanIdxs.length - 1]].t + chords[cleanIdxs[cleanIdxs.length - 1]].d, pills, isInterlude: true });
    };

    if (!L.length || !T.length) {
      // 純音樂或無時間歌詞：按每 4 顆和弦分一小節列顯示
      for (let i = 0; i < chords.length; i += 4) {
        const grp = [];
        for (let j = i; j < Math.min(chords.length, i + 4); j++) grp.push(j);
        appendInterlude('第 ' + (Math.floor(i / 4) + 1) + ' 段', grp);
      }
    } else {
      // 前奏過門（第一句歌詞開始前 > 1.5s 的和弦）
      const firstT = T[0] + off;
      const introIdxs = [];
      for (let i = 0; i < chords.length; i++) {
        if (chords[i].t < firstT - 0.8) introIdxs.push(i);
        else break;
      }
      if (introIdxs.length && firstT > 1.5) appendInterlude('前奏', introIdxs);

      const bpmForSheet = Number(gSt.data.bpm) || 92;
      ktv.sheetBpm = bpmForSheet;   // 讓全站共用的 lySingEnd 用同一個拍速估算無逐字時間句子的唱完長度
      ktv.sheetBpmVid = gSt.vid;
      const cleanBeatsForSheet = getCleanBeats(gSt.data, bpmForSheet);
      const barPhaseForSheet = getSongBarPhase(gSt.data, cleanBeatsForSheet, bpmForSheet);
      const edgePad = Math.min(0.28, (60 / bpmForSheet) * 0.45);
      // 預計算每一句的實際收尾字時間，讓落在「兩句換氣間隙」且主要覆蓋下一句的新小節和弦直接歸屬下一句句首，絕不誤掛上一句句尾（→）害下一句前半段空窗！
      const lineWordEnds = L.map((_, idxL) => {
        const lt0 = (T[idxL] != null ? T[idxL] : 0) + off;
        return (W[idxL] && W[idxL].length)
          ? (W[idxL][W[idxL].length - 1][0] + W[idxL][W[idxL].length - 1][1] + off)
          : (lt0 + 3.5);
      });
      // 計算每句「自然起點」：若某和弦落在上一句唱完後、下一句開口前 <= 1.8s 且延續進本句 >= 0.7s，就由本句句首認領
      const lineClaimStart = L.map((_, idxL) => {
        const lt0 = (T[idxL] != null ? T[idxL] : 0) + off;
        let claim = lt0 - edgePad;
        if (idxL > 0) {
          const prevWE = lineWordEnds[idxL - 1];
          const gap = lt0 - prevWE;
          if (gap > 0.25 && gap < 6.5) {
            for (let i = 0; i < chords.length; i++) {
              const ct = chords[i].t;
              const ce = ct + Math.max(0.2, Number(chords[i].d) || 0.5);
              if (ct > prevWE + 0.18 && ct < lt0 - edgePad && (lt0 - ct) <= 1.85 && ce > lt0 + 0.65) {
                claim = Math.min(claim, ct - 0.02);
                break;
              }
            }
          }
        }
        return claim;
      });
      let prevLineKeyPc = localKeyAt(gSt.data, firstT);
      let prevHybridSec = '';

      for (let k = 0; k < L.length; k++) {
        const lineT0 = (T[k] != null ? T[k] : 0) + off;
        const lineT1 = (k + 1 < T.length && T[k + 1] != null) ? (T[k + 1] + off) : (lineT0 + 6.0);
        // 刷彈混合模式：在主歌指法／副歌刷法切換處插入極簡段落標記，讓吉他手提前一眼準備換右手技巧
        if (gSt.preferPick === 'hybrid') {
          let lineCi = 0;
          for (let i = 0; i < chords.length; i++) { if (chords[i].t <= lineT0 + 0.15) lineCi = i; else break; }
          const curSec = sectionModeAt(gSt.data, lineCi);
          if (curSec !== prevHybridSec) {
            prevHybridSec = curSec;
            const secEl = document.createElement('div');
            secEl.className = 'gtrSecTag' + (curSec === 's' ? ' strum' : '');
            secEl.textContent = curSec === 's' ? '▸ 建議改用刷法（副歌／情緒推進）' : '▸ 建議使用指法分解（安靜／主歌）';
            sheet.appendChild(secEl);
          }
        }
        // 轉調分隔提示（例：〈夜に駆ける〉降半音／升大調時清楚標出新調性）
        const lineKeyPc = localKeyAt(gSt.data, lineT0);
        if (k > 0 && lineKeyPc !== prevLineKeyPc) {
          const soundNew = ((lineKeyPc + ks) % 12 + 120) % 12;
          const playNew = ((soundNew - gSt.capo) % 12 + 120) % 12;
          const kcEl = document.createElement('div');
          kcEl.className = 'gtrKeyChange';
          kcEl.textContent = gSt.capo > 0
            ? ('轉調 → 彈 ' + chordLabel(playNew, '', playNew, null) + ' 調（實音 ' + chordLabel(soundNew, '', soundNew, null) + ' 調）')
            : ('轉調 → ' + chordLabel(soundNew, '', soundNew, null) + ' 調');
          sheet.appendChild(kcEl);
        }
        prevLineKeyPc = lineKeyPc;
        // 偵測本句開始前的間奏（>= 6.5s 無歌詞區間）
        if (k > 0) {
          const prevEnd = lineWordEnds[k - 1];
          if (lineT0 - prevEnd >= 6.5) {
            const interIdxs = [];
            for (let i = 0; i < chords.length; i++) {
              if (chords[i].t >= prevEnd + 0.5 && chords[i].t < lineT0 - 0.6) interIdxs.push(i);
            }
            if (interIdxs.length) appendInterlude('間奏', interIdxs);
          }
        }
        // 收集落在這一句時間內的和弦變化（若句後接 >=6.5s 間奏或尾奏，截斷在間奏開始前；否則對齊下一句認領起點，絕不搶走下一句句首和弦！）
        const curWordEnd = lineWordEnds[k];
        const hasFollowingInterlude = (k + 1 < T.length && T[k + 1] != null) && ((T[k + 1] + off) - curWordEnd >= 6.5);
        const isLastLyLine = (k === T.length - 1);
        const hasFollowingOutro = isLastLyLine && chords.some(c => c.t >= curWordEnd + 4.0);
        const lineSegStart = lineClaimStart[k];
        const lineSegEnd = (hasFollowingInterlude || hasFollowingOutro)
          ? (curWordEnd + 0.5)
          : (k + 1 < lineClaimStart.length ? lineClaimStart[k + 1] : (lineT1 - edgePad));
        const rawLineSegs = [];
        for (let i = 0; i < chords.length; i++) {
          const ct = chords[i].t;
          if (ct >= lineSegStart && ct < lineSegEnd) rawLineSegs.push(i);
        }
        const lineSegs = dedupSegIdxs(rawLineSegs);
        // 句首延續和弦保護：不只整句沒換和弦時補，只要本句第一顆和弦晚於句首 >= 0.55s（代表句首唱的是上一小節／前奏延續下來的和弦），必在句首帶出當前正在響的和弦，徹底根治歌詞前半段無和弦！
        let headCarrySi = -1;
        const needHeadCarry = !lineSegs.length || (chords[lineSegs[0]].t > lineT0 + 0.55);
        if (needHeadCarry) {
          let carry = -1;
          for (let i = 0; i < chords.length; i++) {
            if (chords[i].t <= lineT0 + 0.1) carry = i; else break;
          }
          if (carry >= 0) {
            const cEnd = chords[carry].t + Math.max(0.2, Number(chords[carry].d) || 0.5);
            const cKey = chordAt(chords[carry], ks, gSt.capo, gSt.simple, playKeyPc).key;
            const firstKey = lineSegs.length ? chordAt(chords[lineSegs[0]], ks, gSt.capo, gSt.simple, playKeyPc).key : '';
            if (cEnd > lineT0 + 0.35 && (!lineSegs.length || cKey !== firstKey)) {
              lineSegs.unshift(carry);
              if (chords[carry].t < lineT0 - 0.25) headCarrySi = carry;
            }
          }
        }

        const row = document.createElement('div');
        row.className = 'gtrRow';
        row.dataset.line = String(k);
        const pills = [];
        const wordEls = [];
        const isPunctOrSpace = s => /^[\s()（）「」『』【】\[\].,!?;:'"’”\-—–~、。，！？…っッー]+$/.test(String(s || ''));
        const ws = (W[k] && W[k].length) ? W[k] : null;
        const tailSegs = [];
        if (ws) {
          // 優先對位「包含和弦切入點 ct 的音節 [wt, wt+wd]」；落在最後一字之後的句尾過門和弦收進 tailSegs，絕不靜默丟棄！
          const slotMap = new Map();
          let lastPlacedWi = -99;
          const lastW = ws[ws.length - 1];
          const lastWordEnd = lastW ? (lastW[0] + off + Math.max(0.15, Number(lastW[1]) || 0.25)) : lineT0;
          lineSegs.forEach(si => {
            const ct = chords[si].t;
            if (ct > lastWordEnd + 0.18) {
              tailSegs.push(si);
              return;
            }
            let bestWi = -1, bestDist = 1e9;
            for (let wi = 0; wi < ws.length; wi++) {
              if (isPunctOrSpace(ws[wi][2])) continue;
              const wt = ws[wi][0] + off;
              const wd = Math.max(0.05, Number(ws[wi][1]) || 0.2);
              const d = (ct >= wt - 0.04 && ct <= wt + wd) ? (Math.abs(ct - wt) * 0.25) : Math.abs(wt - ct);
              if (d < bestDist) { bestDist = d; bestWi = wi; }
            }
            if (bestWi < 0) bestWi = 0;
            const minGap = 1;
            if (bestWi < lastPlacedWi + minGap) {
              let nudged = lastPlacedWi + minGap;
              while (nudged < ws.length && isPunctOrSpace(ws[nudged][2])) nudged++;
              if (nudged < ws.length) bestWi = nudged;
              else { tailSegs.push(si); return; }
            }
            slotMap.set(bestWi, si);
            lastPlacedWi = bestWi;
          });
          ws.forEach((w, wi) => {
            const cell = document.createElement('span');
            const si = slotMap.get(wi);
            const isCarry = (si != null && si === headCarrySi);
            cell.className = si != null ? ('gtrWord hasCh' + (isCarry ? ' isCarry' : '')) : 'gtrWord';
            if (si != null) {
              const cSlot = document.createElement('span');
              cSlot.className = 'gtrChSlot';
              const p = makeChordPill(si, true);
              if (isCarry) p.classList.add('carry');
              cSlot.appendChild(p);
              pills.push({ el: p, wordEl: cell, segIdx: si });
              cell.appendChild(cSlot);
              const bInfo = formatSheetBeatBadge(si, chords[si].t, cleanBeatsForSheet, bpmForSheet, barPhaseForSheet, gSt.data, ks, playKeyPc, isCarry ? lineT0 : NaN);
              const dTag = document.createElement('span');
              dTag.className = 'gtrDurTag';
              dTag.textContent = bInfo.durText;
              dTag.title = bInfo.title;
              cell.appendChild(dTag);
              const bTag = document.createElement('span');
              bTag.className = 'gtrBeatTag';
              bTag.textContent = bInfo.posText;
              bTag.title = bInfo.title;
              cell.appendChild(bTag);
            }
            const txt = document.createElement('span');
            txt.className = 'gtrTxt';
            const rawTxt = String(w[2] || '');
            const rmSub = typeof romajiIsSubMode === 'function' && romajiIsSubMode();
            txt.textContent = (rmOn && !rmSub && typeof romajiWordText === 'function') ? romajiWordText(k, wi, rawTxt, true) : rawTxt;
            const wtStart = w[0] + off;
            cell.dataset.wt = String(wtStart.toFixed(2));
            wordEls.push({ el: txt, t0: wtStart, d: Math.max(0.05, Number(w[1]) || 0.25), line: k, wi });
            cell.appendChild(txt);
            row.appendChild(cell);
          });
        } else {
          // 無逐字時間：按中文字元／英文單詞細切並均分整句時長，確保 100% 歌曲都有 KTV 逐字變色
          const rawLine = String(L[k] || '');
          const rmSub = typeof romajiIsSubMode === 'function' && romajiIsSubMode();
          const txtStr = (rmOn && !rmSub && typeof romajiLineText === 'function') ? (romajiLineText(k) || rawLine) : rawLine;
          const toks = txtStr.match(/[A-Za-z0-9'’-]+|\s+|./gu) || [txtStr];
          const rawLineDur = Math.max(0.5, lineT1 - lineT0);
          const weights = toks.map(tk => /\s/.test(tk) ? 0.15 : Math.min(3, Math.max(1, tk.length * 0.6)));
          const wSum = weights.reduce((a, b) => a + b, 0) || 1;
          // 防止句後接 10–20 秒間奏時把最後幾個字硬拉進間奏尾端
          const maxSingDur = Math.max(2.6, wSum * Math.min(0.95, Math.max(0.42, (60 / bpmForSheet) * 0.90)) + 1.4);
          const lineDur = Math.min(rawLineDur, maxSingDur);
          const tokStarts = [], tokA = [];
          let acc = 0;
          for (let ti = 0; ti < toks.length; ti++) {
            tokStarts.push(lineT0 + (acc / wSum) * lineDur);
            tokA.push(acc / wSum);
            acc += weights[ti];
          }
          const slotMap = new Map();
          let lastPlacedTi = -99;
          lineSegs.forEach(si => {
            const ct = chords[si].t;
            let bestTi = -1, bestDist = 1e9;
            for (let ti = 0; ti < toks.length; ti++) {
              if (isPunctOrSpace(toks[ti])) continue;
              const d = Math.abs(tokStarts[ti] - ct);
              if (d < bestDist) { bestDist = d; bestTi = ti; }
            }
            if (bestTi < 0) bestTi = 0;
            const minGap = 1;
            if (bestTi < lastPlacedTi + minGap) {
              let nudged = lastPlacedTi + minGap;
              while (nudged < toks.length && isPunctOrSpace(toks[nudged])) nudged++;
              if (nudged < toks.length) bestTi = nudged;
              else { tailSegs.push(si); return; }
            }
            slotMap.set(bestTi, si);
            lastPlacedTi = bestTi;
          });
          toks.forEach((tk, ti) => {
            const cell = document.createElement('span');
            const si = slotMap.get(ti);
            const isCarry = (si != null && si === headCarrySi);
            cell.className = si != null ? ('gtrWord hasCh' + (isCarry ? ' isCarry' : '')) : 'gtrWord';
            if (si != null) {
              const cSlot = document.createElement('span');
              cSlot.className = 'gtrChSlot';
              const p = makeChordPill(si, true);
              if (isCarry) p.classList.add('carry');
              cSlot.appendChild(p);
              pills.push({ el: p, wordEl: cell, segIdx: si });
              cell.appendChild(cSlot);
              const bInfo = formatSheetBeatBadge(si, chords[si].t, cleanBeatsForSheet, bpmForSheet, barPhaseForSheet, gSt.data, ks, playKeyPc, isCarry ? lineT0 : NaN);
              const dTag = document.createElement('span');
              dTag.className = 'gtrDurTag';
              dTag.textContent = bInfo.durText;
              dTag.title = bInfo.title;
              cell.appendChild(dTag);
              const bTag = document.createElement('span');
              bTag.className = 'gtrBeatTag';
              bTag.textContent = bInfo.posText;
              bTag.title = bInfo.title;
              cell.appendChild(bTag);
            }
            const txt = document.createElement('span');
            txt.className = 'gtrTxt';
            txt.textContent = tk;
            const td = Math.max(0.06, (weights[ti] / wSum) * lineDur);
            cell.dataset.wt = String(tokStarts[ti].toFixed(2));
            wordEls.push({ el: txt, t0: tokStarts[ti], d: td, line: k, tok: [tokA[ti], tokA[ti] + weights[ti] / wSum] });
            cell.appendChild(txt);
            row.appendChild(cell);
          });
        }
        // 句尾過門和弦（落在這句最後一字之後、下句之前的過渡和弦如 Bm -> C#m -> D）：完整顯示不遺漏，與右側駕駛艙 100% 一致！
        if (tailSegs.length) {
          const tWrap = document.createElement('span');
          tWrap.className = 'gtrTailWrap';
          tWrap.title = '句尾過門和弦';
          tailSegs.forEach(si => {
            const tCell = document.createElement('span');
            tCell.className = 'gtrWord hasCh gtrTailCh';
            const cSlot = document.createElement('span');
            cSlot.className = 'gtrChSlot';
            const p = makeChordPill(si, true);
            cSlot.appendChild(p);
            pills.push({ el: p, wordEl: tCell, segIdx: si });
            tCell.appendChild(cSlot);
            const bInfo = formatSheetBeatBadge(si, chords[si].t, cleanBeatsForSheet, bpmForSheet, barPhaseForSheet, gSt.data, ks, playKeyPc);
            const dTag = document.createElement('span');
            dTag.className = 'gtrDurTag';
            dTag.textContent = bInfo.durText;
            dTag.title = bInfo.title;
            tCell.appendChild(dTag);
            const bTag = document.createElement('span');
            bTag.className = 'gtrBeatTag';
            bTag.textContent = bInfo.posText;
            bTag.title = bInfo.title;
            tCell.appendChild(bTag);
            const dot = document.createElement('span');
            dot.className = 'gtrTailDot';
            dot.textContent = '→';
            tCell.appendChild(dot);
            tWrap.appendChild(tCell);
          });
          row.appendChild(tWrap);
        }
        // 開啟日文／台語拼音時，於下方補一行極淡副標對照（新手：大假名＋小原字；老手：大原字＋小假名）
        if (rmOn && typeof romajiLineText === 'function') {
          const rmLine = romajiLineText(k);
          const rmSub = typeof romajiIsSubMode === 'function' && romajiIsSubMode();
          if (rmLine && rmLine !== String(L[k] || '')) {
            const sub = document.createElement('div');
            sub.className = 'gtrOrigSub';
            sub.textContent = rmSub ? rmLine : String(L[k] || '');
            row.appendChild(sub);
          }
        }
        // 單句循環練換和弦快捷鈕（點擊鎖定／再點解除，亮起代表正在單句循環）
        const lpBtn = document.createElement('button');
        lpBtn.type = 'button';
        lpBtn.className = 'gtrRowLoop';
        lpBtn.textContent = '↻';
        lpBtn.title = '單句循環練習這一句的和弦轉換（再點一次解除）';
        lpBtn.setAttribute('aria-label', '單句循環第 ' + (k + 1) + ' 句');
        lpBtn.onclick = ev => {
          ev.stopPropagation();
          if (typeof ktv !== 'undefined') {
            const already = !!(ktv.lyLoop && ktv.lyLoop.locked && ktv.lyLoop.set && ktv.lyLoop.set.size === 1 && ktv.lyLoop.set.has(k));
            if (already) {
              if (typeof clearLyLoop === 'function') clearLyLoop();
              else ktv.lyLoop = { set: new Set(), locked: false, lastJump: 0, segIdx: 0 };
              if (typeof toast === 'function') toast('已解除單句循環', 1500, 'now');
            } else {
              ktv.lyLoop = { set: new Set([k]), locked: false, lastJump: 0, segIdx: 0 };
              if (typeof setLyLoopLocked === 'function') setLyLoopLocked(true);
              else if (typeof jumpTo === 'function') jumpTo(k, true);
              gSt.jumpHint = { line: k, until: performance.now() + 900 };
              if (typeof toast === 'function') toast('已鎖定第 ' + (k + 1) + ' 句單句循環（再按一次 ↻ 解除）', 2200, 'now');
            }
            syncPlayhead(true);
          }
        };
        row.appendChild(lpBtn);
        row.onclick = ev => {
          gSt.userScrollUntil = 0;
          if ($g('gtrBackNowBtn')) $g('gtrBackNowBtn').hidden = true;
          gSt.jumpHint = { line: k, until: performance.now() + 900 };
          // 點擊長句後半的某個字：直接回到該字前 1.8 秒開始播放，不必重聽整句開頭
          const wCell = ev && ev.target && ev.target.closest ? ev.target.closest('.gtrWord[data-wt]') : null;
          const wt = wCell ? Number(wCell.dataset.wt) : NaN;
          if (isFinite(wt) && (wt - lineT0) > 1.8 && typeof seekPlay === 'function') {
            seekPlay(Math.max(0, wt - 1.8), true);
            syncPlayhead(true);
            return;
          }
          if (typeof jumpTo === 'function') jumpTo(k, true);
          syncPlayhead(true);
        };
        sheet.appendChild(row);
        gSt.sheetNodes.push({ el: row, lpBtn, line: k, t0: lineT0, t1: lineT1, pills, words: wordEls, wasCur: false, isInterlude: false });
      }
      // 尾奏過門（最後一句歌詞結束後的所有尾奏和弦，完整呈現並同步掃亮，絕不消失！）
      if (T.length) {
        const lastK = T.length - 1;
        const lastEnd = (W[lastK] && W[lastK].length)
          ? (W[lastK][W[lastK].length - 1][0] + W[lastK][W[lastK].length - 1][1] + off)
          : ((T[lastK] != null ? (T[lastK] + off) : 0) + 4.0);
        const outroIdxs = [];
        for (let i = 0; i < chords.length; i++) {
          if (chords[i].t >= lastEnd + 0.5) outroIdxs.push(i);
        }
        if (outroIdxs.length) appendInterlude('尾奏', outroIdxs);
      }
    }

    stage.append(topHud, mainCol);
    // 僅窄版手機點回譜面自動收起抽屜；桌機寬屏／直屏歌單常駐分欄，點譜面絕不收掉歌單！
    stage.addEventListener('mousedown', () => {
      if (gSt.openListen && gSt.sideTab && !isGtrDesktopDock()) { gSt.sideTab = ''; syncGuitarSideDrawer(); }
    });
    frag.appendChild(stage);
    h.appendChild(frag);
    gSt.lastRenderedVid = gSt.vid;
    if (gSt._barRo) { try { gSt._barRo.disconnect(); } catch (_) {} gSt._barRo = null; }
    if (gSt.openListen && gSt.sideTab) syncGuitarSideDrawer();
    // 同步完成全譜 Read-All / Write-All 排版，確保所有行高與 offsetTop 在定位焦點前就已 100% 定型（零下一幀補跳！）
    gSt._lastSheetW = Math.round(sheet.clientWidth || 0);
    layoutAllRowMinis(sheet);
    refreshAllHScrollFades();
    if (gSt._sheetRo && sheet) {
      if (gSt._observedSheet && gSt._observedSheet !== sheet) {
        try { gSt._sheetRo.unobserve(gSt._observedSheet); } catch (_) {}
      }
      gSt._observedSheet = sheet;
      try { gSt._sheetRo.observe(sheet); } catch (_) {}
    }
    keepScrollPos = !!(scrollAnchor && gSt.sheetNodes[scrollAnchor.idx] && gSt.sheetNodes[scrollAnchor.idx].el);
    if (keepScrollPos) {
      const ancEl = gSt.sheetNodes[scrollAnchor.idx].el;
      const targetScroll = Math.max(0, Math.round(ancEl.offsetTop - scrollAnchor.offset));
      sheet.scrollTop = targetScroll;
      if ($g('gtrBackNowBtn') && isSongPlaying()) $g('gtrBackNowBtn').hidden = false;
    }
    } finally {
      gSt._rendering = false;
    }
    syncPlayhead(true, { preserveScroll: keepScrollPos });
  }

  // 全頁批次量測（嚴格 Read-All / Write-All 兩輪制：僅調整上方和弦標記帶 --ch-dx 與迷你圖，絕不拉寬或撐裂下方中文歌詞字距！）
  function layoutAllRowMinis(sheetEl) {
    if (!sheetEl) return;
    const rows = [...sheetEl.querySelectorAll('.gtrRow')];
    if (!rows.length) return;
    const rowData = [];
    // Pass 1 (WRITE ALL): 重置所有列的 noMini / compact / --ch-dx / hideBeat（絕不對歌詞字加 marginRight）
    for (let r = 0; r < rows.length; r++) {
      const rowEl = rows[r];
      const pills = [...rowEl.querySelectorAll('.gtrChPill')];
      if (!pills.length) continue;
      const entries = [];
      for (let i = 0; i < pills.length; i++) {
        const p = pills[i];
        p.classList.remove('noMini', 'compact');
        const w = p.closest('.gtrWord');
        if (w) {
          w.classList.remove('chShifted', 'hideBeat');
          w.style.removeProperty('--ch-dx');
          if (w.style.marginRight) w.style.marginRight = '';
        }
        entries.push({
          el: p,
          w,
          bt: w ? w.querySelector('.gtrBeatTag') : null,
          dt: w ? w.querySelector('.gtrDurTag') : null,
          hasMini: p.classList.contains('hasMini'),
          hideMini: false,
        });
      }
      rowData.push({ rowEl, entries, needPass2: false });
    }
    if (!rowData.length) return;

    const readEntryGeom = entry => {
      const pRc = entry.el.getBoundingClientRect();
      const wRc = entry.w ? entry.w.getBoundingClientRect() : pRc;
      const dtW = entry.dt ? entry.dt.getBoundingClientRect().width : 0;
      const btW = entry.bt ? entry.bt.getBoundingClientRect().width : 0;
      return {
        top: pRc.top,
        anchorX: wRc.left,
        pillW: pRc.width,
        dtW,
        btW,
      };
    };

    const groupByVisualLine = (ents, geoms) => {
      const lines = [];
      for (let i = 0; i < ents.length; i++) {
        const item = { e: ents[i], g: geoms[i] };
        const curLine = lines.length ? lines[lines.length - 1] : null;
        if (!curLine || Math.abs(item.g.top - curLine[0].g.top) >= 20) {
          lines.push([item]);
        } else {
          curLine.push(item);
        }
      }
      return lines;
    };

    // Pass 2 (READ ALL — 僅 1 次版面計算): 判定哪些膠囊超出右界或與下一顆碰撞需先收起內嵌指法迷你圖
    const toHide = [];
    for (let r = 0; r < rowData.length; r++) {
      const rd = rowData[r];
      const rowRc = rd.rowEl.getBoundingClientRect();
      if (!rowRc.width) continue;
      const maxRight = rowRc.right - (rowRc.width < 460 ? 34 : 40);
      const ents = rd.entries;
      const geoms = ents.map(readEntryGeom);
      const lines = groupByVisualLine(ents, geoms);
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        for (let i = 0; i < line.length; i++) {
          const a = line[i].e, ag = line[i].g;
          const spanW = Math.max(ag.pillW, ag.dtW);
          if (ag.anchorX + Math.max(spanW, ag.btW + 8) > maxRight) {
            if (a.hasMini && !a.hideMini) {
              a.hideMini = true;
              toHide.push(a.el);
            }
            rd.needPass2 = true;
          }
          if (i + 1 < line.length) {
            const bg = line[i + 1].g;
            if (ag.anchorX + Math.max(spanW, ag.btW + 8) > bg.anchorX - 5) {
              if (a.hasMini && !a.hideMini && ag.anchorX + spanW > bg.anchorX - 5) {
                a.hideMini = true;
                toHide.push(a.el);
              }
              rd.needPass2 = true;
            }
          }
        }
      }
    }

    // Pass 3 (WRITE ALL): 一次套用所有 noMini
    for (let i = 0; i < toHide.length; i++) toHide[i].classList.add('noMini');

    // Pass 4 (READ ONLY AFFECTED ROWS): 在上方和弦帶內進行 1D 零重疊排布（僅平移 --ch-dx／精簡膠囊／隱藏撞位拍點，完全不動歌詞字距！）
    const extraNoMini = [];
    const toCompact = [];
    const dxWrites = [];
    const beatHides = [];
    const GAP = 4;
    for (let r = 0; r < rowData.length; r++) {
      const rd = rowData[r];
      if (!rd.needPass2) continue;
      const rowRc = rd.rowEl.getBoundingClientRect();
      if (!rowRc.width) continue;
      const maxRight = rowRc.right - (rowRc.width < 460 ? 34 : 40);
      const minLeft = rowRc.left + 4;
      const ents = rd.entries;
      const geoms = ents.map(readEntryGeom);
      const lines = groupByVisualLine(ents, geoms);
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const m = line.length;
        const xs = new Array(m);
        const ws = new Array(m);
        for (let i = 0; i < m; i++) {
          xs[i] = line[i].g.anchorX;
          ws[i] = Math.max(line[i].g.pillW, line[i].g.dtW);
        }
        // 左→右防撞：若相鄰兩顆仍太近，先稍微往左借位再把後一顆往右微移，同時確保迷你指法圖絕不互蓋
        for (let i = 1; i < m; i++) {
          const minX = xs[i - 1] + ws[i - 1] + GAP;
          if (xs[i] < minX) {
            if (line[i - 1].e.hasMini && !line[i - 1].e.hideMini) {
              line[i - 1].e.hideMini = true;
              extraNoMini.push(line[i - 1].e.el);
              ws[i - 1] = Math.max(26, line[i - 1].g.pillW - 38, line[i - 1].g.dtW);
            }
            const minX2 = xs[i - 1] + ws[i - 1] + GAP;
            if (xs[i] < minX2) {
              const ov = minX2 - xs[i];
              const prevFloor = (i === 1) ? minLeft : (xs[i - 2] + ws[i - 2] + GAP);
              const pull = Math.min(ov * 0.45, 10, Math.max(0, xs[i - 1] - prevFloor));
              if (pull > 0.5) xs[i - 1] -= pull;
              xs[i] = xs[i - 1] + ws[i - 1] + GAP;
              toCompact.push(line[i - 1].e.el, line[i].e.el);
            }
          }
        }
        // 右→左邊界收束：最右側和弦絕不超出列寬或蓋住單句循環 ↻ 鈕
        if (xs[m - 1] + ws[m - 1] > maxRight) {
          if (line[m - 1].e.hasMini && !line[m - 1].e.hideMini) {
            line[m - 1].e.hideMini = true;
            extraNoMini.push(line[m - 1].e.el);
            ws[m - 1] = Math.max(26, line[m - 1].g.pillW - 38, line[m - 1].g.dtW);
          }
          if (xs[m - 1] + ws[m - 1] > maxRight) {
            xs[m - 1] = Math.max(minLeft, maxRight - ws[m - 1]);
          }
        }
        for (let i = m - 2; i >= 0; i--) {
          const maxX = xs[i + 1] - ws[i] - GAP;
          if (xs[i] > maxX) {
            if (line[i].e.hasMini && !line[i].e.hideMini) {
              line[i].e.hideMini = true;
              extraNoMini.push(line[i].e.el);
              ws[i] = Math.max(26, line[i].g.pillW - 38, line[i].g.dtW);
            }
            const maxX2 = xs[i + 1] - ws[i] - GAP;
            if (xs[i] > maxX2) xs[i] = Math.max(minLeft, maxX2);
          }
        }
        for (let i = 0; i < m; i++) {
          const it = line[i];
          const dx = Math.round(xs[i] - it.g.anchorX);
          if (it.e.w && Math.abs(dx) >= 1) dxWrites.push([it.e.w, dx]);
          if (it.e.w && it.e.bt && it.g.btW > 0) {
            const btRight = it.g.anchorX + 8 + it.g.btW;
            const nextAnchor = (i + 1 < m) ? (line[i + 1].g.anchorX - 2) : maxRight;
            if (btRight > nextAnchor) beatHides.push(it.e.w);
          }
        }
      }
    }

    // Pass 5 (WRITE ALL): 一次套用所有防撞結果（零讀寫交錯、歌詞字元零位移）
    for (let i = 0; i < extraNoMini.length; i++) extraNoMini[i].classList.add('noMini');
    for (let i = 0; i < toCompact.length; i++) toCompact[i].classList.add('compact');
    for (let i = 0; i < dxWrites.length; i++) {
      dxWrites[i][0].style.setProperty('--ch-dx', dxWrites[i][1] + 'px');
      dxWrites[i][0].classList.add('chShifted');
    }
    for (let i = 0; i < beatHides.length; i++) beatHides[i].classList.add('hideBeat');
  }

  function buildHudCard(cardEl, tagTxt, nameTxt, svgHtml, subBadgeText, badgeId) {
    cardEl.textContent = '';
    const txt = document.createElement('div');
    txt.className = 'gtrCardTxt';
    const hd = document.createElement('div');
    hd.className = 'gtrCardHd';
    const tEl = document.createElement('span'); tEl.className = 'gtrTag'; tEl.textContent = tagTxt;
    hd.appendChild(tEl);
    if (subBadgeText != null) {
      const bdg = document.createElement('span');
      bdg.className = 'gtrCdBadge';
      if (badgeId) bdg.id = badgeId;
      bdg.textContent = subBadgeText;
      hd.appendChild(bdg);
    }
    const nEl = document.createElement('span'); nEl.className = 'gtrName'; nEl.textContent = nameTxt;
    txt.append(hd, nEl);
    cardEl.appendChild(txt);
    if (svgHtml) {
      const svgW = document.createElement('div');
      svgW.className = 'gtrSvg';
      svgW.innerHTML = svgHtml;
      cardEl.appendChild(svgW);
    }
  }

  function nextDiffChordIdx(curIdx) {
    const chords = (gSt.data && gSt.data.chords) || [];
    if (curIdx < 0 || curIdx >= chords.length) return -1;
    const ks = curKeyShift();
    const pk = getPlayKeyPc();
    const curKey = chordAt(chords[curIdx], ks, gSt.capo, gSt.simple, pk).key;
    for (let j = curIdx + 1; j < chords.length; j++) {
      const prevEnd = (Number(chords[j - 1].t) || 0) + Math.max(0.1, Number(chords[j - 1].d) || 0);
      if (((Number(chords[j].t) || 0) - prevEnd) > 0.35) return j;
      if (chordAt(chords[j], ks, gSt.capo, gSt.simple, pk).key !== curKey) return j;
    }
    return -1;
  }

  function chordRunInfo(startIdx, ks, pk, bpmNow) {
    const chords = (gSt.data && gSt.data.chords) || [];
    if (startIdx < 0 || startIdx >= chords.length) return null;
    const ch = chordAt(chords[startIdx], ks, gSt.capo, gSt.simple, pk);
    let s0 = startIdx;
    while (s0 > 0) {
      const prevEnd = (Number(chords[s0 - 1].t) || 0) + Math.max(0.1, Number(chords[s0 - 1].d) || 0);
      if (((Number(chords[s0].t) || 0) - prevEnd) > 0.35) break;
      if (chordAt(chords[s0 - 1], ks, gSt.capo, gSt.simple, pk).key !== ch.key) break;
      s0--;
    }
    const nxt = nextDiffChordIdx(startIdx);
    const sEnd = nxt >= 0 ? (nxt - 1) : (chords.length - 1);
    const t0 = Number(chords[s0].t) || 0;
    const endSegT = (Number(chords[sEnd].t) || t0) + Math.max(0.1, Number(chords[sEnd].d) || 0.5);
    // 嚴格尊重後端 73 態 No-Chord (N) 空窗，絕不把純鼓／靜音間奏膨脹算進上一顆和弦拍數！
    const t1 = (nxt >= 0 && ((Number(chords[nxt].t) || endSegT) - endSegT) <= 0.35)
      ? (Number(chords[nxt].t) || endSegT)
      : endSegT;
    const durS = Math.max(0.25, t1 - t0);
    const bDur = 60 / (Number(bpmNow) || 92);
    // 優先以該和弦段內「實際拍點數」計算拍數，確保上方跑道格數（T 3 (12) 3）與實際 Web Audio 伴奏拍數 100% 吻合，絕不在慢拍前奏多印一拍造成「最後一拍斷掉」體感！
    const cb = getCleanBeats(gSt.data, Number(bpmNow) || 92);
    let beats = Math.max(1, Math.round(durS / bDur));
    if (Array.isArray(cb) && cb.length >= 2) {
      let cnt = 0;
      for (let i = 0; i < cb.length; i++) {
        if (cb[i] >= t0 - 0.08 && cb[i] < t1 - 0.08) cnt++;
        else if (cb[i] >= t1 - 0.08) break;
      }
      if (cnt >= 1) beats = cnt;
    }
    return { idx: s0, nextIdx: nxt, ch, t0, t1, durS, beats };
  }

  // 取得全曲和弦段序列（供頂部「固定 4 格等寬循環跑道」原地預填使用，全程 0px 格寬變動、換句絕不失焦！）
  function getRunwayRuns(ks, pk, bpmNow) {
    const chords = (gSt.data && gSt.data.chords) || [];
    const sig = [gSt.vid, gSt.data ? gSt.data.updated_at : 0, chords.length, ks, gSt.capo, gSt.simple ? 1 : 0].join('|');
    if (gSt.rwRuns && gSt.rwSig === sig) return gSt.rwRuns;
    const allRuns = [];
    let idx = 0;
    while (idx >= 0 && idx < chords.length) {
      const info = chordRunInfo(idx, ks, pk, bpmNow);
      if (!info) break;
      info.runIdx = allRuns.length;
      allRuns.push(info);
      idx = info.nextIdx;
    }
    gSt.rwRuns = allRuns;
    gSt.rwSig = sig;
    return allRuns;
  }

  function beatIndexForTime(ct, cleanBeats, bpmNow) {
    if (Array.isArray(cleanBeats) && cleanBeats.length) {
      let bestI = 0, bestD = 1e9;
      for (let i = 0; i < cleanBeats.length; i++) {
        const dd = Math.abs(cleanBeats[i] - ct);
        if (dd < bestD) { bestD = dd; bestI = i; }
        else if (cleanBeats[i] > ct + 1.5) break;
      }
      return bestI;
    }
    return Math.max(0, Math.round(ct / (60 / (Number(bpmNow) || 92))));
  }

  function fillTlBlock(b, run, isQueued, bpmNow, cleanBeats, barPhase) {
    if (!run) {
      if (b.curRunKey !== '__empty__') {
        b.curRunKey = '__empty__';
        b.tagEl.hidden = true;
        b.nameEl.textContent = '—';
        if (b.diagEl) b.diagEl.textContent = '';
        b.beatsEl.textContent = '';
        b.origBeats = 0;
        b.stepsBox.textContent = '';
        b.stepEls = [];
        b.nSteps = 0;
        b.lastIdx = -99;
        b.el.title = '';
        b.el.onclick = null;
        b.el.disabled = true;
      }
      return;
    }
    b.el.disabled = false;
    b.tagEl.hidden = !isQueued;
    b.el.title = (isQueued ? '下輪預填：' : '') + run.ch.name + '（約 ' + run.beats + ' 拍，點擊試聽）';
    const key = [
      run.idx, run.ch.name, run.ch.key, run.beats,
      gSt.capo, gSt.simple ? 1 : 0,
      String(gSt.preferPick), gSt.strumPatId, gSt.pickPatId,
      gSt.showDyn ? 1 : 0, barPhase
    ].join('|');
    if (b.curRunKey === key) return;
    b.curRunKey = key;
    b.nameEl.textContent = run.ch.name;
    if (b.diagEl) b.diagEl.innerHTML = renderMiniChordSvg(run.ch.shapePc, run.ch.q, run.ch.bassPc, gSt.simple, getPlayKeyPc());
    b.beatsEl.textContent = run.beats + '拍';
    b.origBeats = run.beats;
    b.el.onclick = () => {
      strumChordObj(run.ch, b.el);
      showPeekPop(run.ch, b.el);
    };

    const secR = sectionModeAt(gSt.data, run.idx);
    const rhR = getActivePattern(bpmNow, gSt.preferPick, gSt.strumPatId, gSt.pickPatId, secR);
    const patSteps = (Array.isArray(rhR.steps) && rhR.steps.length === 8) ? rhR.steps : ['D', '.', 'D', 'U', '.', 'U', 'D', 'U'];
    const bi0 = beatIndexForTime(run.t0, cleanBeats, bpmNow);
    const bpbR = getBeatsPerBar(gSt.data, cleanBeats);
    const dynLv = (bpbR === 3) ? ['hi', 'lo', 'md', 'lo', 'lo', 'lo'] : ['hi', 'lo', 'md', 'lo', 'hi', 'lo', 'md', 'lo'];
    const barBeats = (bpbR === 3) ? 3 : 4;
    const barSteps = barBeats * 2;
    const startStep0 = beatInBarAt(bi0, cleanBeats, gSt.data, barPhase) * 2;
    const loopBar = run.beats > barBeats;
    const nSteps = loopBar ? barSteps : Math.max(2, Math.min(barSteps, Math.round(run.beats * 2)));
    const hasGrp = patSteps.some(t => t === '12' || t === '123');
    b.stepsBox.textContent = '';
    b.stepsBox.className = 'gtrTlSteps' + (gSt.showDyn ? ' showDyn' : '') + (hasGrp ? ' hasGrp' : '');
    b.stepsBox.style.gridTemplateColumns = 'repeat(' + nSteps + ', minmax(0, 1fr))';
    const stepEls = [];
    for (let s = 0; s < nSteps; s++) {
      const barSlot = (startStep0 + s) % barSteps;
      let tok = patSteps[barSlot];
      if (!loopBar && s === 0 && (barSlot % 2 === 0)) {
        if (rhR.mode === 'pick') tok = 'T';
        else if (!tok || tok === '.') tok = 'D';
      }
      const lv = (tok === '.') ? 'off' : (tok === 'X' ? 'md' : (tok === 'U' ? 'lo' : dynLv[barSlot]));
      const stEl = document.createElement('span');
      stEl.className = 'gtrTlStep dyn-' + lv + (tok === '.' ? ' rest' : '') + (s > 0 && barSlot === 0 ? ' barSep' : '');
      const gl = document.createElement('span');
      gl.textContent = stepDisplayText(tok);
      const dBar = document.createElement('span');
      dBar.className = 'gtrDynBar';
      dBar.setAttribute('aria-hidden', 'true');
      stEl.append(gl, dBar);
      b.stepsBox.appendChild(stEl);
      stepEls.push(stEl);
    }
    b.stepEls = stepEls;
    b.nSteps = nSteps;
    b.barSteps = barSteps;
    b.startStep0 = startStep0;
    b.bi0 = bi0;
    b.loopBar = loopBar;
    b.lastIdx = -99;
  }

  function applyTlPageActiveState(curRunIdx, soon, allRuns, bpmNow, cleanBeats, barPhase) {
    const tp = gSt.tlPage;
    if (!tp || !tp.blocks || !tp.blocks.length) return;
    const runs = allRuns || tp.allRuns || [];
    const SLOTS = tp.blocks.length;
    const activePos = ((curRunIdx % SLOTS) + SLOTS) % SLOTS;
    const baseRun = curRunIdx - activePos;
    const nextPos = (activePos + 1) % SLOTS;
    const hasNext = curRunIdx + 1 < runs.length;
    const slotChanged = tp.activePos !== activePos || tp.curRunIdx !== curRunIdx;
    tp.curRunIdx = curRunIdx;
    tp.activePos = activePos;
    const bpmUse = bpmNow || tp.bpmNow || 92;
    const cbUse = cleanBeats !== undefined ? cleanBeats : tp.cleanBeats;
    const bpUse = barPhase !== undefined ? barPhase : (tp.barPhase || 0);

    for (let ri = 0; ri < SLOTS; ri++) {
      const b = tp.blocks[ri];
      const isPastSlot = ri < activePos;
      const isCur = ri === activePos;
      const isNxt = hasNext && ri === nextPos;
      const curCycleRun = (baseRun + ri < runs.length) ? runs[baseRun + ri] : null;
      const nextCycleRun = (isPastSlot && baseRun + SLOTS + ri < runs.length) ? runs[baseRun + SLOTS + ri] : null;

      if (nextCycleRun) {
        // 已彈完的格子原地即時換成下輪對應位置和弦（固定 25% 寬度、零位移，回頭第 1 格無縫接軌！）
        fillTlBlock(b, nextCycleRun, true, bpmUse, cbUse, bpUse);
        b.el.classList.remove('past', 'cur', 'empty');
        b.el.classList.add('queued');
        b.el.classList.toggle('nxt', isNxt);
        b.el.classList.toggle('soon', isNxt && !!soon);
        b.progEl.style.transform = 'scaleX(0)';
        b.progEl.classList.remove('soon');
        b.beatsEl.textContent = b.origBeats + '拍';
        for (let s = 0; s < b.stepEls.length; s++) b.stepEls[s].classList.remove('done', 'now');
        b.lastIdx = -99;
      } else if (curCycleRun) {
        fillTlBlock(b, curCycleRun, false, bpmUse, cbUse, bpUse);
        b.el.classList.remove('queued', 'empty');
        b.el.classList.toggle('past', isPastSlot);
        b.el.classList.toggle('cur', isCur);
        b.el.classList.toggle('nxt', isNxt);
        b.el.classList.toggle('soon', isNxt && !!soon);
        if (isPastSlot) {
          b.progEl.style.transform = 'scaleX(1)';
          b.progEl.classList.remove('soon');
          b.beatsEl.textContent = b.origBeats + '拍';
          for (let s = 0; s < b.stepEls.length; s++) {
            b.stepEls[s].classList.add('done');
            b.stepEls[s].classList.remove('now');
          }
          b.lastIdx = -99;
        } else if (!isCur) {
          b.progEl.style.transform = 'scaleX(0)';
          b.progEl.classList.remove('soon');
          b.beatsEl.textContent = b.origBeats + '拍';
          for (let s = 0; s < b.stepEls.length; s++) b.stepEls[s].classList.remove('done', 'now');
          b.lastIdx = -99;
        } else if (slotChanged) {
          b.lastIdx = -99;
        }
      } else {
        fillTlBlock(b, null, false, bpmUse, cbUse, bpUse);
        b.el.classList.remove('queued', 'past', 'cur', 'nxt', 'soon');
        b.el.classList.add('empty');
        b.progEl.style.transform = 'scaleX(0)';
        b.progEl.classList.remove('soon');
        b.lastIdx = -99;
      }
    }
  }

  function renderHudPair(curIdx, nextIdx, soon) {
    const chords = (gSt.data && gSt.data.chords) || [];
    if (!chords.length) return;
    const ks = curKeyShift();
    const playKeyPc = getPlayKeyPc();
    const bpmNow = Number(gSt.data.bpm) || 92;
    const allRuns = getRunwayRuns(ks, playKeyPc, bpmNow);
    let curRunIdx = 0;
    for (let ri = 0; ri < allRuns.length; ri++) {
      const rn = allRuns[ri];
      if (curIdx >= rn.idx && (rn.nextIdx < 0 || curIdx < rn.nextIdx)) {
        curRunIdx = ri;
        break;
      }
    }
    const r0 = allRuns[curRunIdx] || chordRunInfo(curIdx, ks, playKeyPc, bpmNow);
    const r1 = allRuns[curRunIdx + 1] || ((r0 && r0.nextIdx >= 0) ? chordRunInfo(r0.nextIdx, ks, playKeyPc, bpmNow) : null);
    const r2 = allRuns[curRunIdx + 2] || ((r1 && r1.nextIdx >= 0) ? chordRunInfo(r1.nextIdx, ks, playKeyPc, bpmNow) : null);

    // A) 頂部「固定 4 格等寬循環跑道」：全曲只建一次 4 格、永不重建或改變格寬，換句／回頭第 1 格 0px 零失焦！
    const tl = $g('gtrTimeline');
    if (tl && allRuns.length) {
      const cleanBeats = getCleanBeats(gSt.data, bpmNow);
      const barPhase = getSongBarPhase(gSt.data, cleanBeats, bpmNow);
      if (!gSt.tlPage || !gSt.tlPage.blocks || gSt.tlPage.blocks.length !== 4 || tl.childElementCount !== 4) {
        tl.textContent = '';
        const blocks = [];
        for (let si = 0; si < 4; si++) {
          const blk = document.createElement('button');
          blk.type = 'button';
          blk.className = 'gtrTlBlk';
          const prog = document.createElement('span');
          prog.className = 'gtrTlProg';
          blk.appendChild(prog);
          const inner = document.createElement('span');
          inner.className = 'gtrTlIn';
          const tag = document.createElement('span');
          tag.className = 'gtrTlQueueTag';
          tag.textContent = '下';
          tag.hidden = true;
          const nm = document.createElement('b');
          nm.className = 'gtrTlName';
          const diag = document.createElement('span');
          diag.className = 'gtrTlDiag';
          diag.setAttribute('aria-hidden', 'true');
          const bt = document.createElement('span');
          bt.className = 'gtrTlBeats';
          inner.append(tag, nm, diag, bt);
          blk.appendChild(inner);
          const stepsBox = document.createElement('span');
          stepsBox.className = 'gtrTlSteps';
          blk.appendChild(stepsBox);
          tl.appendChild(blk);
          blocks.push({
            el: blk, progEl: prog, tagEl: tag, nameEl: nm, diagEl: diag, beatsEl: bt, stepsBox,
            curRunKey: '', stepEls: [], nSteps: 0, startStep0: 0, bi0: 0, loopBar: false, origBeats: 0, lastIdx: -99
          });
        }
        gSt.tlPage = { curRunIdx: -1, activePos: -1, blocks, allRuns, bpmNow, cleanBeats, barPhase };
      } else {
        gSt.tlPage.allRuns = allRuns;
        gSt.tlPage.bpmNow = bpmNow;
        gSt.tlPage.cleanBeats = cleanBeats;
        gSt.tlPage.barPhase = barPhase;
      }
      applyTlPageActiveState(curRunIdx, soon, allRuns, bpmNow, cleanBeats, barPhase);
    }
  }

  function syncPlayhead(force, opts) {
    const preserveScroll = !!(opts && opts.preserveScroll);
    if (!isGtrActiveHere() || !gSt.data || !gSt.data.chords || !gSt.data.chords.length) return;
    const ks = curKeyShift();
    const lySig = calcLySig();
    if (ks !== gSt.lastKeyShift || lySig !== gSt.lastLySig) {
      renderHost(true);
      return;
    }
    const t = curPlayTime();
    const tAud = curAudioTime();
    if (!force && Math.abs(tAud - gSt.lastT) < 0.010 && Math.abs(t - (gSt.lastLyT || -1)) < 0.012) return;
    gSt.lastT = tAud;
    gSt.lastLyT = t;
    // 效能（12-18）：最後「這句是不是被捲出畫面」要量位置。以前是這一幀改完字色之後才量，逼瀏覽器當場把整頁重排（每幀 0.6～3 ms）；
    // 這一幀還沒改任何東西之前，上一幀的排版還是乾淨的，量起來不花時間。同一句時這一幀只改顏色、不移動位置，所以量到的一樣；
    // 先量的說「跑出去了」才在改完後再量一次確認（跟以前一模一樣的判斷）。
    let preRc = null;
    if (!force && !preserveScroll && gSt._lastScrollRow && gSt._lastScrollRow.isConnected
        && !(gSt.userScrollUntil && performance.now() < gSt.userScrollUntil)
        && (performance.now() - (gSt._lastAutoScrollAt || 0)) > 480) {
      const shPre = $g('gtrSheet');
      if (shPre) preRc = { row: gSt._lastScrollRow, shEl: shPre, sh: shPre.getBoundingClientRect(), r: gSt._lastScrollRow.getBoundingClientRect() };
    }

    const chords = gSt.data.chords;
    let ci = 0;
    for (let i = 0; i < chords.length; i++) {
      if (chords[i].t <= tAud + 0.04) ci = i; else break;
    }
    // 防止 YouTube 播放時鐘 ±50ms 微幅抖動導致換和弦瞬間回跳閃爍兩次
    if (!force && gSt.curSegIdx >= 0 && ci < gSt.curSegIdx && gSt.lastChordT != null && tAud >= gSt.lastChordT - 0.18 && tAud <= gSt.lastChordT + 0.18) {
      ci = gSt.curSegIdx;
    }
    gSt.lastChordT = tAud;
    const ni = nextDiffChordIdx(ci);
    const curEndT = (Number(chords[ci].t) || 0) + Math.max(0.1, Number(chords[ci].d) || 0.5);
    const preFirstGap = tAud < (Number(chords[0].t) || 0) - 0.12;
    const postCurGap = tAud > curEndT + 0.12;
    const inNoChordGap = preFirstGap || postCurGap;
    // 進入空窗時讓最後一顆木吉他和弦自然延音（Let Ring）散去，絕不用 stopAll 硬切斷弦造成斷點感！
    gSt._wasInGap = inNoChordGap;
    const activeRunEnd = (ni >= 0 && ((Number(chords[ni].t) || curEndT) - curEndT) <= 0.35)
      ? (Number(chords[ni].t) || curEndT)
      : curEndT;
    const remain = inNoChordGap
      ? (preFirstGap ? Math.max(0, (Number(chords[0].t) || 0) - tAud) : (ni >= 0 ? Math.max(0, (Number(chords[ni].t) || 0) - tAud) : 0))
      : Math.max(0, activeRunEnd - tAud);
    const elapsed = tAud - (chords[ci] ? chords[ci].t : 0);
    const bpmNow = Number(gSt.data.bpm) || 92;
    // 動態提前預告（至少播過 0.25s 才預告下一個，避免剛換和弦瞬間「下下一個」閃一下）
    const lookahead = Math.max(1.0, Math.min(1.6, 110 / bpmNow));
    const soon = ni >= 0 && (inNoChordGap || elapsed >= 0.25) && remain <= lookahead && remain >= -0.05;
    const chordChanged = force || ci !== gSt.curSegIdx || soon !== gSt.lastSoon;
    const vb = $g('gtrVocOnlyBtn');
    if (vb) {   // 每幀都會跑：只在真的變了才寫
      const on = isVocalOnlyAccomp(), ap = on ? 'true' : 'false';
      if (vb.classList.contains('on') !== on) vb.classList.toggle('on', on);
      if (vb.getAttribute('aria-pressed') !== ap) vb.setAttribute('aria-pressed', ap);
    }

    // 60fps 換指倒數（先切頁／高亮當前格，再同步驅動該格掃光與倒數，同一句內零跳格失焦！）
    const pkNow = getPlayKeyPc();
    const runNow = chordRunInfo(ci, ks, pkNow, bpmNow);
    const segDur = Math.max(0.25, runNow ? runNow.durS : (Number(chords[ci].d) || 2));
    const fracRem = inNoChordGap ? 0 : Math.max(0, Math.min(1, remain / segDur));
    const fracDone = inNoChordGap ? (preFirstGap ? 0 : 1) : (1 - fracRem);
    const bDurNow = 60 / bpmNow;
    const cleanBeatsPre = getCleanBeats(gSt.data, bpmNow);
    const remBeatsRaw = inNoChordGap
      ? Math.max(1, Math.ceil(Math.max(0.05, remain) / bDurNow))
      : countCleanBeatsInSpan(cleanBeatsPre, tAud, activeRunEnd, bDurNow);
    const remBeats = runNow && runNow.beats >= 1 ? Math.max(1, Math.min(runNow.beats, remBeatsRaw)) : Math.max(1, remBeatsRaw);
    const remTxt = preFirstGap
      ? '等待進拍'
      : (postCurGap ? (ni >= 0 ? '過門／靜音' : '尾奏收尾') : ('剩 ' + remBeats + ' 拍'));

    if (force || ci !== gSt.curSegIdx) {
      gSt.curSegIdx = ci;
      if (gSt.preferPick === 'hybrid' && typeof gSt.syncRhBarFn === 'function') {
        const hSecNow = sectionModeAt(gSt.data, ci);
        if (hSecNow !== gSt.lastHybridSec) gSt.syncRhBarFn();
      }
      renderHudPair(ci, ni, soon);
      const pal = $g('gtrPalette');
      if (pal && !pal.hidden) {
        const ch = chordAt(chords[ci], ks, gSt.capo, gSt.simple, getPlayKeyPc());
        const ckey = ch.shapePc + ':' + ch.q + (ch.bassPc != null ? ('/' + ch.bassPc) : '');
        pal.querySelectorAll('.gtrPalItem').forEach(el => el.classList.toggle('cur', el.dataset.ckey === ckey));
      }
    } else if (soon !== gSt.lastSoon) {
      if (gSt.tlPage) applyTlPageActiveState(gSt.tlPage.curRunIdx, soon, gSt.tlPage.allRuns);
    }
    gSt.lastSoon = soon;

    const curTlBlk = (gSt.tlPage && gSt.tlPage.blocks && gSt.tlPage.activePos >= 0) ? gSt.tlPage.blocks[gSt.tlPage.activePos] : null;
    if (curTlBlk) {
      curTlBlk.progEl.style.transform = 'scaleX(' + fracDone.toFixed(4) + ')';
      curTlBlk.progEl.classList.toggle('soon', soon);
      // 跑道拍數固定等寬純數字（4拍→3拍→2拍→1拍），絕不突然多塞「剩」字把和弦名與指法圖擠動失焦！
      const tlRemTxt = preFirstGap ? '等拍' : (postCurGap ? (ni >= 0 ? '休止' : '尾') : (remBeats + '拍'));
      if (curTlBlk.beatsEl.textContent !== tlRemTxt) curTlBlk.beatsEl.textContent = tlRemTxt;
    }

    // 4 拍點即時脈衝 ＋ 全曲一致小節第一拍相位（共用 getSongBarPhase）＋ KTV 節奏掃色 ＋ 零延遲 Web Audio 預排
    const cleanBeats = getCleanBeats(gSt.data, bpmNow);
    const pkForBar = getPlayKeyPc();
    const beatPosAt = (tQuery) => {
      if (cleanBeats && cleanBeats.length) {
        if (tQuery < cleanBeats[0] - 0.03) return null;
        let bi = 0;
        for (let i = 0; i < cleanBeats.length; i++) {
          if (cleanBeats[i] <= tQuery + 0.008) bi = i; else break;
        }
        const b0 = cleanBeats[bi];
        const bDur = (bi + 1 < cleanBeats.length) ? Math.max(0.22, cleanBeats[bi + 1] - b0) : (bi > 0 ? Math.max(0.22, b0 - cleanBeats[bi - 1]) : (60 / bpmNow));
        const frac = Math.max(0, Math.min(0.999, (tQuery - b0) / bDur));
        return { bi, b0, bDur, frac, half: frac >= 0.5 ? 1 : 0 };
      }
      if (tQuery < 0.02 && !isSongPlaying()) return null;
      const bDur = 60 / bpmNow;
      const fB = Math.max(0, tQuery / bDur);
      const bi = Math.floor(fB);
      const frac = fB - bi;
      return { bi, b0: bi * bDur, bDur, frac, half: frac >= 0.5 ? 1 : 0 };
    };

    const bpNow = beatPosAt(tAud);
    const hasBeat = !!bpNow;
    const barPhase = hasBeat ? getSongBarPhase(gSt.data, cleanBeats, bpmNow) : 0;
    const beatInBarNow = hasBeat ? beatInBarAt(bpNow.bi, cleanBeats, gSt.data, barPhase) : 0;

    if (hasBeat && bpNow.bi !== gSt.lastBeatIdx) {
      gSt.lastBeatIdx = bpNow.bi;
      for (const bBox of [$g('gtrBeats'), gSt.rowBeatsEl]) {
        if (bBox) {
          const dots = bBox.children;
          for (let d = 0; d < dots.length; d++) dots[d].classList.toggle('on', d === beatInBarNow);
        }
      }
    }

    const showKtvRh = hasBeat && (isSongPlaying() || tAud >= 0.05);
    const rhLen = (gSt.rhStepEls && gSt.rhStepEls.length) || 0;
    if (rhLen === 6 || rhLen === 8) {
      if (!showKtvRh) {
        if (gSt.lastRhStepIdx !== -2) {
          gSt.lastRhStepIdx = -2;
          for (let s = 0; s < rhLen; s++) {
            const el = gSt.rhStepEls[s];
            el.classList.remove('done', 'now');
            if (el._hadRp) { el.style.removeProperty('--rp'); el._hadRp = false; }
          }
          if (gSt.rhProgEl) gSt.rhProgEl.style.transform = 'scaleX(0)';
        }
      } else {
        const stepIdx = (beatInBarNow * 2) + bpNow.half;
        const subFrac = bpNow.half === 0 ? (bpNow.frac * 2) : ((bpNow.frac - 0.5) * 2);
        const subPct = Math.max(0, Math.min(100, Math.round(subFrac * 100)));
        const barBeatsNow = rhLen / 2;
        const barFrac = Math.max(0, Math.min(1, (beatInBarNow + bpNow.frac) / barBeatsNow));
        const stepChanged = stepIdx !== gSt.lastRhStepIdx;
        gSt.lastRhStepIdx = stepIdx;
        if (gSt.rhProgEl) gSt.rhProgEl.style.transform = 'scaleX(' + barFrac.toFixed(4) + ')';
        for (let s = 0; s < rhLen; s++) {
          const el = gSt.rhStepEls[s];
          if (s < stepIdx) {
            if (stepChanged || !el.classList.contains('done')) {
              el.classList.add('done');
              el.classList.remove('now');
            }
            if (el._hadRp) { el.style.removeProperty('--rp'); el._hadRp = false; }
          } else if (s === stepIdx) {
            if (stepChanged || !el.classList.contains('now')) {
              el.classList.remove('done');
              el.classList.add('now');
            }
            el.style.setProperty('--rp', subPct + '%');
            el._hadRp = true;
          } else {
            if (stepChanged) el.classList.remove('done', 'now');
            if (el._hadRp) { el.style.removeProperty('--rp'); el._hadRp = false; }
          }
        }
      }
    }
    // 頂部零跳格跑道當前格（activePos）內嵌八分音符步驟 60fps 精準掃亮
    if (curTlBlk && curTlBlk.stepEls && curTlBlk.stepEls.length) {
      if (!showKtvRh) {
        if (curTlBlk.lastIdx !== -2) {
          curTlBlk.lastIdx = -2;
          for (let s = 0; s < curTlBlk.stepEls.length; s++) curTlBlk.stepEls[s].classList.remove('done', 'now');
        }
      } else {
        const bStp = curTlBlk.barSteps || 8;
        const curStep = curTlBlk.loopBar
          ? ((((beatInBarNow * 2 + bpNow.half) - curTlBlk.startStep0) % bStp + bStp) % bStp)
          : Math.max(0, Math.min(curTlBlk.nSteps - 1, (bpNow.bi - curTlBlk.bi0) * 2 + bpNow.half));
        if (curStep !== curTlBlk.lastIdx) {
          curTlBlk.lastIdx = curStep;
          for (let s = 0; s < curTlBlk.stepEls.length; s++) {
            curTlBlk.stepEls[s].classList.toggle('done', s < curStep);
            curTlBlk.stepEls[s].classList.toggle('now', s === curStep);
          }
        }
      }
    }

    // 130ms Web Audio 精準預排：用硬體 AudioContext.currentTime 預排每個八分音符，徹底消除 60fps 幀抖動、誤掐音與硬切感
    // 嚴格比對目前播放歌曲 vid 與已載入和弦資料 vid，換歌載入中絕不先偷跑上一首歌的吉他聲！
    const _liveVidAc = (typeof ktv !== 'undefined' && ktv && ktv.videoId) ? String(ktv.videoId).trim() : '';
    const _dataVidAc = String((gSt.data && gSt.data.vid) || gSt.vid || '').trim();
    const _vidMatchedAc = !_liveVidAc || !_dataVidAc || _liveVidAc === _dataVidAc;
    if (!_vidMatchedAc && gSt.accompTrack) resetAccompSched(true);
    if (gSt.accompTrack && !force && !gSt.loading && _vidMatchedAc && !document.hidden && isSongPlaying() && hasBeat) {
      if (gSt.lastAccompT >= 0) {
        const dtSigned = tAud - gSt.lastAccompT;
        if (dtSigned < -0.35 || dtSigned > 1.25) resetAccompSched(true);
        else if (dtSigned > 0.45) gSt.schedKeys.clear();
      }
      gSt.lastAccompT = tAud;
      const rateNow = curRate();
      // 補償 Web Audio 硬體輸出延遲（baseLatency + outputLatency）與 YouTube 輪詢延遲，徹底消除「節拍慢半拍」體感！
      const isStemsLive = (typeof mixStemsPlayable === 'function' && mixStemsPlayable());
      const rawOutLat = _gtrAudioCtx ? ((Number(_gtrAudioCtx.baseLatency) || 0) + (Number(_gtrAudioCtx.outputLatency) || 0)) : 0;
      const outLat = rawOutLat > 0.002 ? Math.min(0.085, rawOutLat) : 0.024;
      const ytLatComp = isStemsLive ? 0 : 0.016;
      const totalLatComp = outLat + ytLatComp;
      const winEnd = tAud + (0.175 + totalLatComp) * rateNow;
      const winStart = tAud - 0.010 * rateNow;
      const volEl = $g('miniVol') || $g('lmVol') || $g('kVol');
      const masterVolFrac = volEl ? Math.max(0.15, Math.min(1, Number(volEl.value || 80) / 100)) : 0.8;
      const volFrac = masterVolFrac * (Math.max(0, Math.min(150, Number(gSt.accompVol))) / 100);
      if (volFrac > 0.005) {
      // 掃描當前拍與未來 2 拍（覆蓋 160 BPM 快歌與 1.5x 加速下的完整延遲補償預排視窗）
      const baseBi = bpNow.bi;
      for (let bi = baseBi; bi <= baseBi + 2; bi++) {
        let b0 = 0, bDur = 60 / bpmNow;
        if (cleanBeats && cleanBeats.length) {
          if (bi >= cleanBeats.length) break;
          b0 = cleanBeats[bi];
          bDur = (bi + 1 < cleanBeats.length) ? Math.max(0.22, cleanBeats[bi + 1] - b0) : (bi > 0 ? Math.max(0.22, b0 - cleanBeats[bi - 1]) : (60 / bpmNow));
        } else {
          b0 = bi * bDur;
        }
        if (b0 > winEnd + 0.02) break;
        for (let half = 0; half <= 1; half++) {
          const tStep = b0 + half * bDur * 0.5;
          if (tStep < winStart || tStep > winEnd) continue;
          // 單一拍位唯一鍵（不含 patObj.id），徹底杜絕「刷彈混合」主副歌交界 20ms 雙重發聲 Flam！
          const sk = bi + ':' + half;
          if (gSt.schedKeys.has(sk)) continue;
          // 嚴格遵守後端 73 態 No-Chord (N) 空窗：前奏未進拍、中段純鼓／休止 break 與曲尾淡出後絕不亂刷殭屍和弦！
          if (tStep < chords[0].t - 0.12) continue;
          let stepCi = ci;
          while (stepCi + 1 < chords.length && chords[stepCi + 1].t <= tStep + 0.05) stepCi++;
          while (stepCi > 0 && chords[stepCi].t > tStep + 0.05) stepCi--;
          const stepEndT = (Number(chords[stepCi].t) || 0) + Math.max(0.1, Number(chords[stepCi].d) || 0.5);
          if (tStep > stepEndT + 0.06 || tStep < (Number(chords[stepCi].t) || 0) - 0.12) continue;
          // 依該拍實際所屬段落 stepCi 決定刷／指模式，絕不用 150ms 前的主歌模式錯排副歌第一拍！
          const hSecStep = sectionModeAt(gSt.data, stepCi);
          const effPick = (gSt.accompTrack === 'hybrid' || gSt.preferPick === 'hybrid') ? (hSecStep === 'p') : (gSt.accompTrack === 'pick');
          const patObj = getActivePattern(bpmNow, effPick, gSt.strumPatId, gSt.pickPatId, hSecStep);
          const isFastDrive = patObj.id === 'jpop' || patObj.id === 'fastpick';
          const bpbAc = getBeatsPerBar(gSt.data, cleanBeats);
          const isWaltzAc = (bpbAc === 3);
          const dynCurve = gSt.showDyn
            ? (isWaltzAc
              ? [1.14, 0.70, 0.86, 0.70, 0.80, 0.68, 0.80, 0.68]
              : (isFastDrive
                ? [1.14, 0.72, 0.90, 0.76, 1.06, 0.72, 0.88, 0.74]
                : [1.14, 0.70, 0.88, 0.74, 1.04, 0.70, 0.84, 0.72]))
            : (isWaltzAc
              ? [0.96, 0.80, 0.86, 0.80, 0.84, 0.78, 0.84, 0.78]
              : (isFastDrive
                ? [0.96, 0.82, 0.88, 0.84, 0.92, 0.82, 0.88, 0.84]
                : [0.96, 0.82, 0.86, 0.82, 0.92, 0.82, 0.84, 0.80]));
          const bInBar = beatInBarAt(bi, cleanBeats, gSt.data, barPhase);
          const sIdx = (bInBar * 2) + half;
          let tok = patObj.steps[sIdx];
          const chStep = chordAt(chords[stepCi], ks, gSt.capo, gSt.simple, pkForBar);
          const chordSwitched = !!(gSt.lastPlayedChordKey && gSt.lastPlayedChordKey !== chStep.key);
          const needAccentNow = half === 0 && (chordSwitched || gSt.needDownAccent);
          if (chordSwitched && half === 1) gSt.needDownAccent = true;
          else if (half === 0) gSt.needDownAccent = false;
          // 真正吉他手語法：正拍換新和弦時，刷法休止補溫柔下刷、指法抓新和弦根音 T
          if (needAccentNow) {
            if (effPick) tok = 'T';
            else if (!tok || tok === '.') tok = 'D';
          }
          // 預估刷弦中心提前量並檢查是否已過期（超過 35ms 遲到直接跳過；3/4 華爾滋僅第 1 拍或換和弦全弦重刷，第 3 拍保持輕拍！）
          const isDownFull = (tok === 'D') && (sIdx === 0 || (!isWaltzAc && sIdx === 4) || needAccentNow);
          const isBackbeatD = (tok === 'D') && !isDownFull && (sIdx === 2 || sIdx === 6 || (isWaltzAc && sIdx === 4));
          const strumSp = tok === 'D'
            ? (isDownFull
              ? (bpmNow >= 118 ? 9.0 : (bpmNow <= 78 ? 16.0 : 12.6))
              : (bpmNow >= 118 ? 6.5 : 9.2))
            : (tok === 'U' ? (bpmNow >= 118 ? 6.2 : 8.5) : 0);
          const preRoll = tok === 'D' ? Math.min(0.022, (strumSp * 1.4) / 1000) : (tok === 'U' ? 0.008 : 0);
          const humanMicro = (half === 1 ? (bpmNow >= 115 ? 0.002 : 0.005) : 0) + (Math.random() - 0.5) * 0.005;
          const rawDelay = (tStep - tAud) / rateNow - totalLatComp - preRoll + humanMicro;
          if (rawDelay < -0.035) {
            gSt.schedKeys.add(sk);
            continue;
          }
          gSt.schedKeys.add(sk);
          if (gSt.schedKeys.size > 48) {
            const firstK = gSt.schedKeys.values().next().value;
            gSt.schedKeys.delete(firstK);
          }
          if (!tok || tok === '.') continue;
          gSt.lastPlayedChordKey = chStep.key;
          const v = getVoicing(chStep.shapePc, chStep.q, chStep.bassPc, gSt.simple);
          const strM = [];
          const activePairs = [];
          for (let s = 0; s < 6; s++) {
            const m = v.p[s] >= 0 ? (OPEN_MIDI[s] + v.p[s] + gSt.capo) : -1;
            strM.push(m);
            if (m >= 0) activePairs.push({ s, m });
          }
          if (!activePairs.length) continue;
          const nextMidiSet = new Set(activePairs.map(p => Math.round(p.m)));
          const barNum = Math.floor(Math.max(0, bi - barPhase) / (bpbAc === 3 ? 3 : 4));
          const phraseArc = [0.93, 0.99, 1.07, 0.96][barNum % 4];
          const delayS = Math.max(0.003, rawDelay);
          const whenAt = (_gtrAudioCtx && _gtrAudioCtx.state === 'running') ? (_gtrAudioCtx.currentTime + delayS) : undefined;
          const dyn = (dynCurve[sIdx] || 0.78) * phraseArc * (needAccentNow ? (gSt.showDyn ? 1.07 : 1.03) : 1.0);
          const velDyn = gSt.showDyn ? Math.max(0.52, Math.min(1.20, dyn)) : Math.max(0.66, Math.min(0.98, dyn));
          const chokeMode = chordSwitched ? 'legato' : 'none';
          if (tok === 'D') {
            // 真實民謠刷法「Boom-Chick」分層：第 1、3 拍／換和弦保留全弦根音；第 2、4 拍俐落掃中高弦（4弦和弦如D/Dm掃高3弦避開低音根音）
            const backCnt = activePairs.length <= 4 ? Math.min(3, activePairs.length) : 4;
            const downPairs = isBackbeatD ? activePairs.slice(-backCnt) : activePairs;
            const dGains = isBackbeatD
              ? downPairs.map((_, i) => (0.86 + 0.05 * i))
              : downPairs.map((_, i) => (i === 0 ? (sIdx === 0 || needAccentNow ? 1.00 : 0.92) : (i === downPairs.length - 1 ? 0.90 : 0.96)));
            guitarStrumChord(downPairs.map(p => p.m), {
              dir: 'down', bpm: bpmNow, capo: gSt.capo,
              spreadMs: strumSp, noteGains: dGains,
              gain: volFrac * (sIdx === 0 || needAccentNow ? 0.70 : (isBackbeatD ? 0.62 : 0.65)) * dyn,
              vel: velDyn, when: whenAt, delaySec: delayS,
              chokeMode, nextMidis: nextMidiSet, stringIds: downPairs.map(p => p.s)
            });
          } else if (tok === 'U') {
            // 上刷輕盈反勾高音前 3 弦（e→B→G），保留第 1 拍低音根音繼續共鳴，清脆透氣！
            const upPairs = activePairs.slice(-Math.min(3, activePairs.length)).reverse();
            guitarStrumChord(upPairs.map(p => p.m), {
              dir: 'up', bpm: bpmNow, capo: gSt.capo,
              spreadMs: strumSp,
              gain: volFrac * 0.62 * dyn, vel: Math.max(0.62, velDyn * 0.88), when: whenAt, delaySec: delayS,
              chokeMode, nextMidis: nextMidiSet, stringIds: upPairs.map(p => p.s)
            });
          } else if (tok === 'X') {
            const mPairs = activePairs.slice(-Math.min(4, activePairs.length));
            guitarStrumChord(mPairs.map(p => p.m), {
              dir: 'mute', bpm: bpmNow, capo: gSt.capo, gain: volFrac * 0.52 * dyn, vel: 0.68, when: whenAt, delaySec: delayS,
              chokeMode: 'mute', stringIds: mPairs.map(p => p.s)
            });
          } else {
            const pickPair = ch => {
              if (ch === 'T') return activePairs[0];
              if (ch === '3') return strM[3] >= 0 ? { s: 3, m: strM[3] } : activePairs[Math.min(1, activePairs.length - 1)];
              if (ch === '2') return strM[4] >= 0 ? { s: 4, m: strM[4] } : activePairs[Math.min(2, activePairs.length - 1)];
              if (ch === '1') return strM[5] >= 0 ? { s: 5, m: strM[5] } : activePairs[activePairs.length - 1];
              return null;
            };
            const picked = [];
            for (let c = 0; c < tok.length; c++) {
              const pr = pickPair(tok[c]);
              if (pr && !picked.some(x => x.s === pr.s)) picked.push(pr);
            }
            if (picked.length) {
              const isBass = tok === 'T';
              const isGrabPat = patObj.steps.includes('123');
              // 真實指彈語法：僅在分解指法（非 T→(123) 抓弦型）的第 1 拍或換和弦落根音 T 時，以大拇指＋高音弦平衡同抓（微滾指 7.5ms），低高音均衡自然！
              if (isBass && !isGrabPat && (needAccentNow || sIdx === 0) && activePairs.length >= 3) {
                const topChoice = (barNum % 2 === 1 && strM[5] >= 0 && strM[5] !== activePairs[0].m)
                  ? { s: 5, m: strM[5] }
                  : (strM[4] >= 0 && strM[4] !== activePairs[0].m ? { s: 4, m: strM[4] } : activePairs[activePairs.length - 1]);
                guitarStrumChord([activePairs[0].m, topChoice.m], {
                  dir: 'pluck', isBass: true, bpm: bpmNow, capo: gSt.capo,
                  spreadMs: 7.5, noteGains: [0.88, 0.96],
                  gain: volFrac * 0.70 * dyn, vel: Math.min(1.04, velDyn * 0.95),
                  when: whenAt, delaySec: delayS,
                  chokeMode, nextMidis: nextMidiSet,
                  stringIds: [activePairs[0].s, topChoice.s]
                });
              } else {
                // 配合 RMS 平衡後的取樣，各指音量均衡清晰（不再低音轟隆壓死單音 3/2/1！）
                const fingerGain = isBass ? 0.66
                  : (picked.length > 1 ? 0.66
                    : (tok === '1' ? 0.70 : (tok === '2' ? 0.64 : 0.60)));
                const fingerVel = isBass ? Math.min(1.02, velDyn * 0.94)
                  : (tok === '1' ? Math.min(1.02, velDyn * 0.96) : (tok === '2' ? velDyn * 0.90 : velDyn * 0.84));
                guitarStrumChord(picked.map(p => p.m), {
                  dir: 'pluck', isBass, bpm: bpmNow, capo: gSt.capo,
                  spreadMs: picked.length > 1 ? 5.5 : 0,
                  gain: volFrac * fingerGain * dyn,
                  vel: fingerVel,
                  when: whenAt, delaySec: delayS,
                  chokeMode, nextMidis: nextMidiSet,
                  stringIds: picked.map(p => p.s)
                });
              }
            }
          }
        }
      }
      }
    }

    // 同步歌詞列、KTV 逐字變色與和弦膠囊高亮（每幀嚴格只允許 1 句為 .cur，避免相鄰兩句同時亮起或捲動裁切）
    let activeRow = null;
    // KTV 逐字掃色與換句：跟所有歌詞面同一個時鐘 ltNow({micLag:false}) 與同一個 lyWordFrac
    const ltLy = (typeof ltNow === 'function' && typeof lyWordFrac === 'function') ? ltNow({ micLag: false }) : null;
    const jh = (gSt.jumpHint && performance.now() < gSt.jumpHint.until) ? gSt.jumpHint.line : -1;
    let curNodeIdx = -1;
    if (jh >= 0) {
      for (let i = 0; i < gSt.sheetNodes.length; i++) {
        if (!gSt.sheetNodes[i].isInterlude && gSt.sheetNodes[i].line === jh) { curNodeIdx = i; break; }
      }
    } else {
      for (let i = 0; i < gSt.sheetNodes.length; i++) {
        const nd = gSt.sheetNodes[i];
        if (t >= nd.t0 - 0.12 && t < nd.t1) curNodeIdx = i;
      }
      if (curNodeIdx < 0) {
        for (let i = 0; i < gSt.sheetNodes.length; i++) {
          if (t >= gSt.sheetNodes[i].t0 - 0.12) curNodeIdx = i; else break;
        }
      }
      // 歌詞句一律跟所有歌詞面同一個換句規則（lyCurLine）；只有落在純和弦間奏框時才保留間奏框高亮
      if (ltLy != null && typeof lyCurLine === 'function' && !(curNodeIdx >= 0 && gSt.sheetNodes[curNodeIdx].isInterlude)) {
        const kLy = lyCurLine(ltLy);
        if (kLy >= 0) {
          for (let i = 0; i < gSt.sheetNodes.length; i++) {
            if (!gSt.sheetNodes[i].isInterlude && gSt.sheetNodes[i].line === kLy) { curNodeIdx = i; break; }
          }
        }
      }
    }
    const lyFullNow = typeof lyFull === 'function' && lyFull();   // 全部歌詞模式：時間不可信，不亮目前這列、不自動捲
    for (let i = 0; i < gSt.sheetNodes.length; i++) {
      const nd = gSt.sheetNodes[i];
      const isCur = (i === curNodeIdx) && !lyFullNow;
      const isPast = (curNodeIdx >= 0) ? (i < curNodeIdx) : (t >= nd.t1);
      nd.el.classList.toggle('cur', isCur);
      nd.el.classList.toggle('past', isPast);
      if (nd.lpBtn) {
        const isLp = !!(typeof ktv !== 'undefined' && ktv && ktv.lyLoop && ktv.lyLoop.locked && ktv.lyLoop.set && ktv.lyLoop.set.has(nd.line));
        const ap = isLp ? 'true' : 'false';
        if (nd.lpBtn.classList.contains('on') !== isLp) nd.lpBtn.classList.toggle('on', isLp);
        if (nd.lpBtn.getAttribute('aria-pressed') !== ap) nd.lpBtn.setAttribute('aria-pressed', ap);
      }
      if (isCur) activeRow = nd.el;
      if (nd.words && nd.words.length) {
        if (isCur) {
          nd.wasCur = true;
          for (let j = 0; j < nd.words.length; j++) {
            const w = nd.words[j];
            const f = ltLy == null ? Math.max(0, Math.min(1, (t - w.t0) / w.d))
              : (w.tok ? lyTokFrac(lyLineFrac(w.line, ltLy), w.tok[0], w.tok[1]) : lyWordFrac(w.line, w.wi, ltLy));
            if (f >= 1) {
              if (w.el.className !== 'gtrTxt done') w.el.className = 'gtrTxt done';
              if (w.el._hadP) { w.el.style.removeProperty('--p'); w.el._hadP = false; }
            } else if (f > 0) {
              if (w.el.className !== 'gtrTxt now') w.el.className = 'gtrTxt now';
              w.el.style.setProperty('--p', lyPctStr(f));
              w.el._hadP = true;
            } else {
              if (w.el.className !== 'gtrTxt') w.el.className = 'gtrTxt';
              if (w.el._hadP) { w.el.style.removeProperty('--p'); w.el._hadP = false; }
            }
          }
        } else if (nd.wasCur) {
          nd.wasCur = false;
          for (let j = 0; j < nd.words.length; j++) {
            const w = nd.words[j];
            if (w.el.className !== 'gtrTxt') w.el.className = 'gtrTxt';
            if (w.el._hadP) { w.el.style.removeProperty('--p'); w.el._hadP = false; }
          }
        }
      }
      if (chordChanged) {
        for (let j = 0; j < nd.pills.length; j++) {
          const p = nd.pills[j];
          const isNowP = p.segIdx === ci;
          p.el.classList.toggle('cur', isNowP);
          p.el.classList.remove('soon');
          const pw = p.wordEl || (p.el.closest ? p.el.closest('.gtrWord') : null);
          if (pw && pw.classList.contains('gtrWord')) {
            pw.classList.toggle('cur', isNowP);
            pw.classList.remove('soon');
          }
        }
      }
    }
    if (gSt.rowBeatsEl) {
      if (activeRow && activeRow.classList.contains('gtrRow')) {
        if (gSt.rowBeatsEl.parentElement !== activeRow) activeRow.appendChild(gSt.rowBeatsEl);
      } else if (gSt.rowBeatsEl.parentElement) {
        gSt.rowBeatsEl.remove();
      }
    }
    const sh = $g('gtrSheet');
    const userHolding = preserveScroll || (!force && gSt.userScrollUntil && performance.now() < gSt.userScrollUntil);
    const backBtn = $g('gtrBackNowBtn');
    if (backBtn && !userHolding && !backBtn.hidden) backBtn.hidden = true;
    const alignSheetToRow = (sheetEl, rowEl, instant) => {
      if (!sheetEl || !rowEl) return;
      if (lyFullNow) return;
      const maxTop = Math.max(0, sheetEl.scrollHeight - sheetEl.clientHeight);
      const top = Math.max(0, Math.min(maxTop, Math.round(rowEl.offsetTop - 10)));
      gSt._lastAutoScrollAt = performance.now();
      if (instant) {
        sheetEl.scrollTop = top;
      } else {
        try { sheetEl.scrollTo({ top, behavior: 'smooth' }); } catch (e) { sheetEl.scrollTop = top; }
      }
    };
    if (preserveScroll) {
      if (activeRow) gSt._lastScrollRow = activeRow;
    } else if (sh && !activeRow && t < 0.8) {
      if (force) sh.scrollTop = 0;
    } else if (!userHolding && activeRow && sh) {
      const rowChanged = activeRow !== gSt._lastScrollRow;
      let driftedOut = false;
      if (!force && !rowChanged && (performance.now() - (gSt._lastAutoScrollAt || 0)) > 480) {
        const isOut = (shRc, rRc) => shRc.height > 80 && (rRc.top < shRc.top - 4 || rRc.bottom > shRc.bottom - 8);
        const pre = (preRc && preRc.row === activeRow && preRc.shEl === sh) ? preRc : null;
        if (!pre || isOut(pre.sh, pre.r)) {
          driftedOut = isOut(sh.getBoundingClientRect(), activeRow.getBoundingClientRect());
        }
      }
      if (force || rowChanged || driftedOut) {
        gSt._lastScrollRow = activeRow;
        alignSheetToRow(sh, activeRow, !!force);
      }
    }
  }

  function schedulePrewarm(vid) {
    if (!vid || gSt.cache.has(vid) || gSt.prewarmVid === vid || (gSt.loading && gSt.vid === vid)) return;
    gSt.prewarmVid = vid;
    if (gSt.prewarmTimer) clearTimeout(gSt.prewarmTimer);
    // 換歌後等 1.2 秒（讓播歌／歌詞／標準音先就緒），靜默在背景預先算好這首的和弦，點開吉他譜即 0ms 秒出
    gSt.prewarmTimer = setTimeout(() => {
      gSt.prewarmTimer = 0;
      if (gSt.cache.has(vid) || (gSt.loading && gSt.vid === vid)) return;
      const curVid = (typeof ktv !== 'undefined' && ktv && ktv.videoId) ? String(ktv.videoId).trim() : '';
      if (curVid !== vid) return;
      fetch('/api/chords?vid=' + encodeURIComponent(vid) + '&auto=1')
        .then(r => r.ok ? r.json() : null)
        .then(j => {
          if (j && Array.isArray(j.chords) && j.chords.length) {
            cacheSetBounded(vid, j);
            if (isGtrActiveHere() && gSt.vid === vid && !gSt.data && !gSt.forceLoading) {
              gSt.loading = false;
              gSt.err = '';
              gSt.data = j;
              applyDefaultPatternForSong(vid, j);
              maybeAutoCapo(vid, j);
              renderHost(true);
            }
          }
        })
        .catch(() => {});
    }, 1200);
  }

  function boot() {
    mountButtons();
    // 零耗能排程：分頁背景隱藏時徹底停掉定時器與 rAF；吉他譜沒開時只每秒做一次輕量預熱檢查，絕不白燒 CPU
    let pollId = 0;
    let pollMs = 0;
    let prewarmTick = 0;
    const tick = () => {
      if (document.hidden) { stopLoop(); return; }
      const curVid = (typeof ktv !== 'undefined' && ktv && ktv.videoId) ? String(ktv.videoId).trim() : '';
      const active = !!(gSt.openListen || gSt.openSing);
      if (++prewarmTick >= (active ? 8 : 2)) {
        prewarmTick = 0;
        if (curVid && !gSt.cache.has(curVid) && curVid !== gSt.prewarmVid) schedulePrewarm(curVid);
      }
      if (!active) {
        stopKtvRaf();
        ensureLoop(1000);
        return;
      }
      ensureLoop(120);
      placeHost(false);
      if (!isGtrActiveHere()) { stopKtvRaf(); return; }
      if (curVid && curVid !== gSt.vid) {
        ensureChordsForCur(true);
      }
      if (isSongPlaying()) {
        gSt._pauseSince = 0;
        gSt._pauseStopped = false;
        wakeKtvRaf();
      } else {
        if (!gSt._pauseSince) gSt._pauseSince = performance.now();
        // 僅於剛暫停穩定後清一次伴奏預排音符（保留手動點擊和弦試聽的自然延音，絕不每 120ms 重複腰斬試聽聲！）
        if (!gSt._pauseStopped && performance.now() - gSt._pauseSince >= 260) {
          gSt._pauseStopped = true;
          stopKtvRaf(true);
        }
        syncPlayhead(false);
      }
    };
    const ensureLoop = ms => {
      if (document.hidden) return;
      if (pollId && pollMs === ms) return;
      if (pollId) clearInterval(pollId);
      pollMs = ms;
      pollId = setInterval(tick, ms);
    };
    const stopLoop = () => {
      if (pollId) { clearInterval(pollId); pollId = 0; pollMs = 0; }
      stopKtvRaf();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoop();
      else { tick(); ensureLoop((gSt.openListen || gSt.openSing) ? 120 : 1000); }
    });
    let _gtrResizeRaf = 0;
    window.addEventListener('resize', () => {
      if (_gtrResizeRaf) return;
      _gtrResizeRaf = requestAnimationFrame(() => {
        _gtrResizeRaf = 0;
        if (gSt.openListen) syncGuitarSideDrawer();
        if (gSt.host && !gSt.host.hidden) {
          layoutAllRowMinis($g('gtrSheet'));
          refreshAllHScrollFades();
          const rPop = $g('gtrRatePop');
          if (rPop) {
            const rv = $g('gtrRateVal');
            if (rv && rv.isConnected) positionRatePop(rPop, rv);
            else closeRatePop();
          }
        } else if ($g('gtrRatePop')) {
          closeRatePop();
        }
      });
    }, { passive: true });
    gSt.wakePoll = () => ensureLoop(120);
    if (!document.hidden) ensureLoop(1000);
  }

  function syncGtrRateUI() {
    const r = clampGtrRate(curRate());
    const el = $g('gtrRateVal');
    if (el) {
      el.textContent = fmtGtrRate(r);
      el.classList.toggle('on', Math.abs(r - 1) > 0.001);
      const dn = el.previousElementSibling;
      const up = el.nextElementSibling;
      if (dn && dn.tagName === 'BUTTON') dn.disabled = r <= GTR_RATE_MIN + 0.001;
      if (up && up.tagName === 'BUTTON') up.disabled = r >= GTR_RATE_MAX - 0.001;
    }
    const metaR = $g('gtrMetaR');
    const bpmNow = effBpmForRate(r);
    if (metaR && bpmNow) {
      const scaled = Math.abs(r - 1) > 0.001;
      metaR.textContent = bpmNow + ' BPM';
      metaR.classList.toggle('isScaled', scaled);
      const baseBpm = Math.round(Number(gSt.data.bpm));
      const baseTip = metaR.dataset.baseTip || '';
      metaR.title = (scaled ? ('原速 ' + baseBpm + ' BPM × ' + fmtGtrRate(r) + ' = ' + bpmNow + ' BPM') : ('原速 ' + baseBpm + ' BPM')) + (baseTip ? (' · ' + baseTip) : '');
    }
    const pop = $g('gtrRatePop');
    if (pop) {
      const pv = $g('gtrRatePopVal');
      if (pv) pv.textContent = fmtGtrRate(r);
      const pb = $g('gtrRatePopBpm');
      if (pb) {
        pb.textContent = bpmNow ? ('· ' + bpmNow + ' BPM') : '';
        pb.hidden = !bpmNow;
      }
      const pr = $g('gtrRatePopRng');
      if (pr && Math.abs(Number(pr.value) - r) > 0.001) pr.value = r.toFixed(2);
      pop.querySelectorAll('.gtrRatePreset').forEach(b => {
        const rv = Number(b.dataset.rate);
        b.classList.toggle('on', isFinite(rv) && Math.abs(rv - r) < 0.001);
      });
    }
  }

  // 對外除錯／測試命名空間（零頂層污染）
  window.__singChords = {
    open: openGuitarInListen,
    close: closeGuitar,
    toggle: toggleGuitar,
    refresh: () => { if (isGtrActiveHere()) renderHost(true); },
    syncRateUI: syncGtrRateUI,
    setCapo: c => { gSt.capo = Math.max(0, Math.min(11, c | 0)); renderHost(); },
    setSimple: on => { gSt.simple = !!on; renderHost(); },
    recommendCapo,
    renderChordSvg,
    renderMiniChordSvg,
    getVoicing,
    state: gSt,
  };

  const _gtrReady = (typeof window.__singReady !== 'undefined' && window.__singReady && typeof window.__singReady.then === 'function')
    ? window.__singReady
    : Promise.resolve();
  _gtrReady.then(() => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
  });
})();
