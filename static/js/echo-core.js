// 防錄伴奏的運算：用「正在播的歌」當對照，從麥克風聲音裡扣掉喇叭聲，只給即時音高線看（錄音完全不經過這裡）。
// 同一份檔案三個地方載入：① 音訊執行緒（只轉送聲音，不運算）② Worker（真正運算，跑不動也不會讓錄音或歌聲卡住）③ Node（離線對數字）。
// 作法與數字：tools/design/防錄伴奏試做/（Python 原型 echo_ref.py cancel()、s3.py mask()）
(() => {
'use strict';
const N = 256, M = 2 * N, K = N + 1, P = 16;                 // 約 16 kHz：一塊 16 ms、抵銷器涵蓋 256 ms
const SCAN = 80, PRE = 3;                                     // 找延遲的範圍 1.28 秒；找到後讓喇叭聲落在抵銷器的第 3 塊（48 ms），前後都有餘裕
const BIN0 = 5, BIN1 = 160;                                   // 找延遲只看 150～5000 Hz
const MM = 1024, KM = MM / 2 + 1;                             // 重壓那一步的窗
const A = .999, BETA = 3, FLOOR = .05, WARM = 16;

function makeFFT(n){
  const rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), bits = Math.log2(n);
  for (let i = 0; i < n; i++){ let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < n / 2; i++){ cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  // 正轉（不縮放）；反轉＝把實部虛部對調丟進來，再除以 n
  return (re, im) => {
    for (let i = 0; i < n; i++){ const j = rev[i]; if (j > i){ let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let i = 0; i < n; i += 2){ const a = re[i + 1], b = im[i + 1]; re[i + 1] = re[i] - a; im[i + 1] = im[i] - b; re[i] += a; im[i] += b; }
    for (let s = 4; s <= n; s <<= 1){
      const h = s >> 1, step = n / s;
      for (let k = 0, w = 0; k < h; k++, w += step){
        const c = cos[w], d = -sin[w];
        for (let i = k; i < n; i += s){
          const j = i + h, a = re[j] * c - im[j] * d, b = re[j] * d + im[j] * c;
          re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b;
        }
      }
    }
  };
}
// 低通（Kaiser 5，跟原型用的 scipy resample_poly 同一組）
function lowpass(R){
  const h = 10 * R, f = new Float64Array(2 * h + 1); let sum = 0;
  const i0 = x => { let s = 1, t = 1; for (let k = 1; k < 30; k++){ t *= (x / (2 * k)) ** 2; s += t; } return s; };
  for (let i = -h; i <= h; i++){ const v = (i ? Math.sin(Math.PI * i / R) / (Math.PI * i / R) : 1) * i0(5 * Math.sqrt(1 - (i / h) ** 2)); f[i + h] = v; sum += v; }
  for (let i = 0; i < f.length; i++) f[i] /= sum;
  return f;
}
// 只留人聲的頻段（跟一般麥克風那條路同樣的 80～2600 Hz）
function biquad(type, f0, sr){
  const w = 2 * Math.PI * f0 / sr, c = Math.cos(w), al = Math.sin(w) / (2 * 10 ** (.7 / 20)), a0 = 1 + al, k = type === 'hp' ? 1 + c : 1 - c;   // Q＝0.7 dB，跟 BiquadFilterNode 同一個算法
  const b0 = k / 2 / a0, b1 = (type === 'hp' ? -k : k) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => { for (let i = 0; i < x.length; i++){ const v = x[i], y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } };
}

class EchoCore {
  // chans：對照有幾個聲道；band=false 只在離線對原型時用
  constructor(sr, chans = 3, band = true){
    this.R = Math.max(1, Math.round(sr / 16000)); this.fs = sr / this.R; this.C = chans; this.block = N * this.R;
    this.fft = makeFFT(M); this.fftM = makeFFT(MM); this.H = lowpass(this.R);
    this.inTail = Array.from({ length: chans + 1 }, () => new Float64Array(this.H.length - 1));
    this.outTail = new Float64Array(20);
    this.filt = band ? [biquad('hp', 80, sr), biquad('lp', 2600, sr)] : [];
    this.L = SCAN + P + 2;
    this.Xr = new Float64Array(chans * this.L * K); this.Xi = new Float64Array(chans * this.L * K); this.Xp = new Float64Array(chans * this.L * K);
    this.live = new Int32Array(chans).fill(-1e9);              // 每個聲道最後一次有聲音是第幾塊
    this.prev = Array.from({ length: chans }, () => new Float64Array(N));
    this.delay = (MM - N + 20) / this.fs;                    // 輸出比輸入晚多少秒（重壓要看完整個窗，加上兩次濾波）
    this.win = Float64Array.from({ length: MM }, (_, i) => Math.sqrt(.5 - .5 * Math.cos(2 * Math.PI * i / MM)));
    this.a = new Float64Array(MM); this.b = new Float64Array(MM);
    this.reset();
  }
  // 對照重新對過時（換歌、跳句、暫停後繼續）：全部重學。keep＝沿用上次的延遲馬上開始扣（差不多就好，找延遲會再修正）
  reset(keep){
    this.n = 0; if (!keep){ this.ok = false; this.lag = null; this.d = 0; } this.cand = null; this.hits = this.miss = 0; this.peak = 0;
    this.Xr.fill(0); this.Xi.fill(0); this.Xp.fill(0); this.live.fill(-1e9); this.prev.forEach(p => p.fill(0));
    this.Sr = new Float64Array(SCAN * K); this.Si = new Float64Array(SCAN * K); this.pX = new Float64Array(K); this.pD = new Float64Array(K); this.ns = 0; this.scanP = 0; this.best = null;
    this.clearFilter();
  }
  clearFilter(){
    const z = this.C * P * K;
    this.Wr = new Float64Array(z); this.Wi = new Float64Array(z); this.V = new Float64Array(z).fill(1);
    this.psi = null; this.eta = new Float64Array(KM); this.ne = 0; this.Z = new Float64Array(KM);
    this.eh = new Float64Array(MM); this.yh = new Float64Array(MM); this.ola = new Float64Array(MM);
  }
  down(ch, x){
    const R = this.R, H = this.H, t = this.inTail[ch], T = t.length, o = new Float64Array(N), all = new Float64Array(T + x.length); all.set(t); all.set(x, T);
    for (let i = 0; i < N; i++){ let s = 0; const p = i * R; for (let k = 0; k <= T; k++) s += H[k] * all[p + k]; o[i] = s; }
    t.set(all.subarray(all.length - T)); return o;
  }
  up(x){
    const R = this.R, H = this.H, T = this.outTail.length, all = new Float64Array(T + N), o = new Float32Array(N * R); all.set(this.outTail); all.set(x, T);
    for (let i = 0; i < o.length; i++){ let s = 0; const q = (i / R | 0) + T; for (let k = i % R; k < H.length; k += R) s += H[k] * all[q - (k - i % R) / R]; o[i] = s * R; }
    this.outTail.set(all.subarray(N)); return o;
  }
  idx(c, back){ return (c * this.L + ((this.n - back) % this.L + this.L) % this.L) * K; }
  // mic、refs 每個都是一塊（this.block 個樣本，原本的取樣率）→ 扣掉喇叭聲的一塊；還沒對準就回 null
  process(mic, refs){
    const m = this.down(0, mic), r = refs.map((x, c) => this.down(c + 1, x));
    return this.step(m, r);
  }
  step(m, r){
    this.pushRef(r); this.findLag(m);
    if (!this.ok){ this.n++; return null; }
    const o = this.mask(...this.cancel(m)); this.n++;
    const y = this.up(o); for (const f of this.filt) f(y);
    return y;
  }
  pushRef(r){
    const { a, b, fft } = this, one = a.subarray(0, M), two = b.subarray(0, M);
    for (let c = 0; c < this.C; c++){
      one.set(this.prev[c]); one.set(r[c], N); two.fill(0); let e = 0; for (let i = 0; i < M; i++) e += one[i] * one[i];
      if (e > 1e-7) this.live[c] = this.n;
      fft(one, two);
      const q = this.idx(c, 0); for (let k = 0; k < K; k++){ const x = one[k], y = two[k]; this.Xr[q + k] = x; this.Xi[q + k] = y; this.Xp[q + k] = x * x + y * y; }
      this.prev[c].set(r[c]);
    }
  }
  silent(c){ return this.n - this.live[c] > this.d + P; }
  // 找喇叭聲比對照晚多少：每塊累積各種延遲的互相關，每塊檢查四格，轉完一圈（0.32 秒）比一次
  findLag(m){
    if (Math.max(...this.live) !== this.n) return;             // 對照沒聲音的時候什麼都學不到
    const { a, b, fft, pX, pD, Sr, Si } = this, re = a.subarray(0, M), im = b.subarray(0, M);
    re.fill(0, 0, N); re.set(m, N); im.fill(0); fft(re, im);
    const g = Math.max(1 / ++this.ns, 1 / 190);                // 約看最近 3 秒
    const xr = new Float64Array(K), xi = new Float64Array(K);
    for (let p = 0; p < SCAN; p++){
      xr.fill(0); xi.fill(0);
      for (let c = 0; c < this.C; c++){ if (this.n - this.live[c] > SCAN) continue; const q = this.idx(c, p); for (let k = BIN0; k <= BIN1; k++){ xr[k] += this.Xr[q + k]; xi[k] += this.Xi[q + k]; } }
      const s = p * K;
      for (let k = BIN0; k <= BIN1; k++){
        Sr[s + k] += g * (re[k] * xr[k] + im[k] * xi[k] - Sr[s + k]); Si[s + k] += g * (im[k] * xr[k] - re[k] * xi[k] - Si[s + k]);
        if (!p){ pX[k] += g * (xr[k] ** 2 + xi[k] ** 2 - pX[k]); pD[k] += g * (re[k] ** 2 + im[k] ** 2 - pD[k]); }
      }
    }
    if (this.ns < 40) return;
    if (!this.best) this.best = { v: 0, at: 0, sum: 0, cnt: 0 };
    const B = this.best;
    for (const end = this.scanP + 4; this.scanP < end; this.scanP++){
      const s = this.scanP * K; re.fill(0); im.fill(0);
      for (let k = BIN0; k <= BIN1; k++){ const w = 1 / Math.sqrt(pX[k] * pD[k] + 1e-30); im[k] = Sr[s + k] * w; re[k] = Si[s + k] * w; }   // 對調＝反轉
      fft(re, im);
      for (let i = 0; i < N; i++){ const v = im[i] * im[i]; B.sum += v; B.cnt++; if (v > B.v){ B.v = v; B.at = this.scanP * N + i; } }
    }
    if (this.scanP < SCAN) return;
    this.scanP = 0; this.best = null; this.peak = Math.sqrt(B.v / (B.sum / B.cnt + 1e-30));
    this.miss = this.peak < 7 ? this.miss + 1 : 0;
    if (this.miss >= 20 && this.ok){ this.ok = false; this.lag = null; }   // 6 秒都找不到喇叭聲（戴上耳機、關小聲）→ 不處理，免得把你的聲音當成喇叭聲壓掉
    this.hits = this.peak >= 10 && this.cand != null && Math.abs(B.at - this.cand) < N ? this.hits + 1 : 0; this.cand = B.at;
    if (this.hits < 2) return;                                 // 沒有喇叭聲時大約 5～7 倍、有的時候中位 9～23 倍；連續三圈都在同一處才算
    this.lag = B.at; const slot = Math.floor(B.at / N) - this.d;
    if (!this.ok){ this.d = Math.max(0, Math.floor(B.at / N) - PRE); this.clearFilter(); this.ok = true; }
    else if (slot < Math.min(1, this.d) || slot > 8) this.shift(Math.max(0, Math.floor(B.at / N) - PRE));
  }
  // 延遲慢慢飄走：把學好的抵銷器整個搬過去，不用重學
  shift(d){
    const by = d - this.d; this.d = d;
    for (const [w, z] of [[this.Wr, 0], [this.Wi, 0], [this.V, 1]]) for (let c = 0; c < this.C; c++){
      const o = w.slice(c * P * K, (c + 1) * P * K);
      for (let p = 0; p < P; p++){ const q = (c * P + p) * K, f = p + by; if (f >= 0 && f < P) w.set(o.subarray(f * K, (f + 1) * K), q); else w.fill(z, q, q + K); }
    }
  }
  // 頻域分段 Kalman（原型的 cancel()）→ [剩下的聲音, 算出來的喇叭聲]
  cancel(m){
    const { a, b, fft, Wr, Wi, V, Xr, Xi, Xp } = this, re = a.subarray(0, M), im = b.subarray(0, M), use = [];
    const Yr = new Float64Array(K), Yi = new Float64Array(K), pw = new Float64Array(K);
    for (let c = 0; c < this.C; c++) if (!this.silent(c)) for (let p = 0; p < P; p++) use.push([(c * P + p) * K, this.idx(c, p + this.d)]);
    for (const [w, x] of use) for (let k = 0; k < K; k++){
      Yr[k] += Wr[w + k] * Xr[x + k] - Wi[w + k] * Xi[x + k]; Yi[k] += Wr[w + k] * Xi[x + k] + Wi[w + k] * Xr[x + k]; pw[k] += Xp[x + k] * V[w + k];
    }
    for (let k = 0; k < K; k++){ im[k] = Yr[k]; re[k] = Yi[k]; if (k && k < N){ im[M - k] = Yr[k]; re[M - k] = -Yi[k]; } }
    fft(re, im);
    const y = new Float64Array(N), e = new Float64Array(N);
    for (let i = 0; i < N; i++){ y[i] = im[N + i] / M; e[i] = m[i] - y[i]; }
    re.fill(0, 0, N); re.set(e, N); im.fill(0); fft(re, im);
    const Er = re.slice(0, K), Ei = im.slice(0, K), first = !this.psi; if (first) this.psi = new Float64Array(K);
    const psi = this.psi, den = new Float64Array(K);
    for (let k = 0; k < K; k++){ const pe = Er[k] * Er[k] + Ei[k] * Ei[k]; psi[k] = first ? pe + 1e-8 : Math.max(.8 * psi[k] + .2 * pe, 1e-8); den[k] = 1 / (.5 * pw[k] + psi[k]); }
    // 兩段一起轉（一段放實部、一段放虛部），省一半
    for (let u = 0; u < use.length; u += 2){
      const two = use[u + 1]; re.fill(0); im.fill(0);
      for (let h = 0; h < (two ? 2 : 1); h++){
        const [w, x] = use[u + h];
        for (let k = 0; k < K; k++){
          const mu = V[w + k] * den[k], gr = mu * (Xr[x + k] * Er[k] + Xi[x + k] * Ei[k]), gi = (k && k < N) ? mu * (Xr[x + k] * Ei[k] - Xi[x + k] * Er[k]) : 0;
          V[w + k] = A * A * Math.max(1 - .5 * mu * Xp[x + k], 0) * V[w + k];          // 後半（加上 |W|²）等 W 更新完
          // 要反轉 → 先對調：第一段 (gi, gr)、第二段乘 i 後 (gr, -gi)
          if (!h){ re[k] += gi; im[k] += gr; if (k && k < N){ re[M - k] -= gi; im[M - k] += gr; } }
          else { re[k] += gr; im[k] -= gi; if (k && k < N){ re[M - k] += gr; im[M - k] += gi; } }
        }
      }
      fft(re, im);
      for (let i = 0; i < N; i++){ const t = re[i] / M; re[i] = im[i] / M; im[i] = t; } re.fill(0, N); im.fill(0, N);
      fft(re, im);
      for (let h = 0; h < (two ? 2 : 1); h++){
        const w = use[u + h][0];
        for (let k = 0; k < K; k++){
          const j = (M - k) & (M - 1), ar = re[k], ai = im[k], br = re[j], bi = im[j];
          const gr = h ? (ai + bi) / 2 : (ar + br) / 2, gi = h ? (br - ar) / 2 : (ai - bi) / 2;
          const wr = Wr[w + k] = A * (Wr[w + k] + gr), wi = Wi[w + k] = A * (Wi[w + k] + gi);
          V[w + k] += (1 - A * A) * (wr * wr + wi * wi) + 1e-12;
        }
      }
    }
    return [e, y];
  }
  // 重壓（原型的 mask()，倍率 3）：喇叭聲可能的大小＝算出來的喇叭聲 × 每個頻率慢慢學到的倍率，比它大得多的才留
  mask(e, y){
    const { eh, yh, ola, a, b, win, Z } = this, r = new Float64Array(KM), G = new Float64Array(KM);
    eh.copyWithin(0, N); eh.set(e, MM - N); yh.copyWithin(0, N); yh.set(y, MM - N);
    for (let i = 0; i < MM; i++){ a[i] = win[i] * eh[i]; b[i] = win[i] * yh[i]; }
    this.fftM(a, b);                                           // 一次轉兩個：實部＝剩下的、虛部＝喇叭聲
    const Er = new Float64Array(KM), Ei = new Float64Array(KM); let loud = 0;
    for (let k = 0; k < KM; k++){
      const j = (MM - k) & (MM - 1), er = (a[k] + a[j]) / 2, ei = (b[k] - b[j]) / 2, yr = (b[k] + b[j]) / 2, yi = (a[j] - a[k]) / 2;
      Er[k] = er; Ei[k] = ei; const pw = er * er + ei * ei, Y = yr * yr + yi * yi; loud += Y;
      Z[k] = Math.max(Y, .7 * Z[k]); G[k] = pw; r[k] = 10 * Math.log10((pw + 1e-9) / (Z[k] + 1e-9));
    }
    const learn = loud > 1e-6, warm = this.ne < WARM; if (learn) this.ne++;         // 歌沒聲音時不學
    for (let k = 0; k < KM; k++){
      if (learn) this.eta[k] += warm ? (r[k] - this.eta[k]) / this.ne : r[k] > this.eta[k] ? .15 : -.15;   // 先取平均當起點，再慢慢追中位數（dB）
      const g = warm ? 1 : Math.max(Math.sqrt(Math.max(1 - BETA * 10 ** (this.eta[k] / 10) * Z[k] / (G[k] + 1e-12), 0)), FLOOR), x = g * Er[k], z = g * Ei[k];
      b[k] = x; a[k] = z; if (k && k < MM / 2){ b[MM - k] = x; a[MM - k] = -z; }
    }
    this.fftM(a, b);
    for (let i = 0; i < MM; i++) ola[i] += win[i] * b[i] / MM / 2;
    const o = ola.slice(0, N); ola.copyWithin(0, N); ola.fill(0, MM - N); return o;
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { EchoCore, N, P };
else if (typeof AudioWorkletGlobalScope !== 'undefined'){
  // 音訊執行緒：只把麥克風和對照收成一塊寄給 Worker。輸入 0＝麥克風、1＝對照（雙聲道）、2＝對照人聲（單聲道）；沒有輸出聲音
  registerProcessor('echo-tap', class extends AudioWorkletProcessor {
    constructor(){ super(); this.size = N * Math.max(1, Math.round(sampleRate / 16000)); this.fresh(); this.on = false;
      this.port.onmessage = e => { const d = e.data; if (d.out) this.out = d.out; if (d.end) this.end = true; if ('on' in d){ this.on = d.on; this.fresh(); } }; }
    fresh(){ this.i = 0; this.buf = new Float32Array(this.size * 4); }
    process(ins){
      if (this.end) return false;
      if (!this.on || !this.out) return true;
      const L = ins[1][0], src = [ins[0][0], L, ins[1][1] || L, ins[2][0]];
      for (let i = 0; i < 128; i++){
        for (let c = 0; c < 4; c++) if (src[c]) this.buf[c * this.size + this.i] = src[c][i];
        if (++this.i === this.size){ this.out.postMessage({ x: this.buf, t: currentTime + (i + 1) / sampleRate }, [this.buf.buffer]); this.fresh(); }
      }
      return true;
    }
  });
} else if (typeof WorkerGlobalScope !== 'undefined'){
  let core = null, busy = 0, blocks = 0;
  const feed = e => {
    if (!core) return; const { x, t } = e.data, n = core.block, t0 = performance.now(), was = core.ok;
    const y = core.process(x.subarray(0, n), [x.subarray(n, 2 * n), x.subarray(2 * n, 3 * n), x.subarray(3 * n, 4 * n)]);
    busy += performance.now() - t0;
    if (y) postMessage({ y, t: t - core.delay }, [y.buffer]);
    if (++blocks === 125 || was !== core.ok){                  // 每 2 秒回報：用掉多少時間（1＝剛好跟得上）
      postMessage({ load: blocks === 125 ? busy / (blocks * n / core.fs / core.R * 1000) : null, ok: core.ok, lag: core.lag == null ? null : core.lag / core.fs });
      if (blocks === 125) busy = blocks = 0;
    }
  };
  onmessage = e => { const d = e.data; if (d.sr) core = new EchoCore(d.sr); if (d.from) d.from.onmessage = feed; if (d.reset && core) core.reset(d.keep); };
}
})();
