// 聽歌的人（首頁、歌單、聽歌模式）不需要看到「音高線好了」這類練唱提示
function melToastOk(){ return !ui.other && ui.state !== 'empty' && !(typeof isListenActive === 'function' && isListenActive() && !ui.listenSingTab); }
// =====================================================================
// reference melody (learned from the original singer), target bars
// =====================================================================
function _melSnap(){ return { vid: ktv.videoId, seq: ktv.loadSeq, uSeq: ktv._loadSeq }; }
function _melAlive(snap){
  if (!snap) return true;
  if (snap.vid !== ktv.videoId) return false;
  if (snap.seq !== ktv.loadSeq) return false;
  if (ktv._loadSeq != null && snap.uSeq !== ktv._loadSeq) return false;
  return true;
}
async function loadMelody(){
  const snap = _melSnap(), myVid = snap.vid;
  ktv.melody = null; ktv.melLines = null; ktv.melAny = null; ktv.autoOct = 0; ktv.octShift = 0; ktv.melShift = 0; ktv.audioCached = false;
  if ($('autoOctBtn')) $('autoOctBtn').hidden = true;   // 換歌：舊歌的導唱鈕先關掉（下一行起要等新標準音）
  if (typeof mixUpdateBtn === 'function') mixUpdateBtn();
  if (ktv.server && myVid && ktv.song){
    const q = 'vid='+encodeURIComponent(myVid)+'&song='+encodeURIComponent(ktv.song) + (ktv.lyricsId != null ? '&lid='+encodeURIComponent(ktv.lyricsId) : '&artist='+encodeURIComponent(ktv.artist||'')+(ktv.videoDur ? '&dur='+ktv.videoDur : ''));
    try {
      const r = await fetch('/api/melody?'+q);
      if (!_melAlive(snap)) return;
      if (r.ok || r.status === 404){
        const j = await r.json().catch(() => null);
        if (!_melAlive(snap)) return;
        if (j && typeof j.audio_cached === 'boolean') ktv.audioCached = j.audio_cached;
        if (r.ok && j && j.notes && j.notes.length) setMelody(j);
      }
    } catch(e){}
  }
  if (!_melAlive(snap)) return;
  melodyInfo();
}
// ---- 原唱技巧（標準音 version 6：pitch＝原唱音高線、techniques＝滑上去／句尾下滑／顫音／轉音／長音）----
const TECH_SYM = {slide_in:'╱', fall:'╲', vibrato:'〰', melisma:'⌇', long:'━'};   // 原唱技巧（紫色）不用箭頭：箭頭全站只代表「你該往哪邊修」
function techTip(q){
  const c = Math.abs(Math.round(q.cents || 0));
  switch (q.type){
    case 'slide_in': return '原唱在這裡從下面滑上來' + (c ? '（約 '+c+' 音分）' : '');
    case 'fall': return '原唱收尾往下滑' + (c ? '（約 '+c+' 音分）' : '') + '：正常的收尾';
    case 'vibrato': return '顫音' + (q.rate ? '：每秒 '+Number(q.rate).toFixed(1)+' 次' : '') + (q.extent ? '、±'+Math.round(q.extent)+' 音分' : '');
    case 'melisma': return '轉音：這個字唱 '+(q.n || 2)+' 個音';
    case 'long': return '長音：約 '+Number(q.d || 0).toFixed(1)+' 秒';
  }
  return q.type || '';
}
function techOn(){ return !!(ui.showTech && ktv.melody && !ktv.solo); }
function techIndex(j){
  ktv.techByWord = new Map();
  const T = Array.isArray(j.techniques) ? j.techniques.filter(q => q && TECH_SYM[q.type] && isFinite(q.t)) : [];
  j.techniques = T; remapNotes(T);
  for (const q of T){ if (q.line < 0 || q.word < 0) continue; const k = q.line+':'+q.word; if (!ktv.techByWord.has(k)) ktv.techByWord.set(k, []); ktv.techByWord.get(k).push(q); }
}
// ===== LANE-BEGIN（純函式，測試會抽出來）=====
// 原唱音高線切成一段一段（沒聲、超出範圍、相鄰兩點跳超過 2.5 半音就斷開），每段用 [1,2,1] 輕微平滑（顫音還看得到，鋸齒變柔）
function refPitchSegs(midi, i0, i1, sh, lo, hi){
  const segs = []; let cur = null, prev = null;
  for (let i = i0; i <= i1; i++){
    const v = midi[i];
    const ok = v != null && isFinite(v) && v + sh >= lo - 1 && v + sh <= hi + 1;
    if (!ok || (prev != null && Math.abs(v - prev) > 2.5)){ if (cur && cur.length) segs.push(cur); cur = null; prev = null; if (!ok) continue; }
    if (!cur) cur = [];
    cur.push([i, v + sh]); prev = v;
  }
  if (cur && cur.length) segs.push(cur);
  for (const sg of segs){
    if (sg.length < 3) continue;
    const m = sg.map(p => p[1]);
    for (let j = 1; j < sg.length - 1; j++) sg[j][1] = (m[j-1] + 2*m[j] + m[j+1]) / 4;
  }
  return segs;
}
// 同一個字的技巧符號合在一起並排（以前全疊在字開頭同一點）。key＝句:字（沒有字就用時間）；回傳 [{key, t, tEnd, types:[...], q}]
const TECH_ORDER = ['slide_in', 'long', 'vibrato', 'melisma', 'fall'];
function techGroups(qs){
  const map = new Map(), out = [];
  for (const q of qs){
    const key = q.line >= 0 && q.word >= 0 ? q.line + ':' + q.word : 't' + Math.round(q.t * 20);
    let gp = map.get(key);
    if (!gp){ gp = {key, t: q.t, tEnd: q.t + (q.d || 0), types: [], q}; map.set(key, gp); out.push(gp); }
    if (q.t < gp.t){ gp.t = q.t; gp.q = q; }
    gp.tEnd = Math.max(gp.tEnd, q.t + (q.d || 0));
    if (!gp.types.includes(q.type)) gp.types.push(q.type);
  }
  for (const gp of out) gp.types.sort((a, b) => TECH_ORDER.indexOf(a) - TECH_ORDER.indexOf(b));
  return out.sort((a, b) => a.t - b.t);
}
// 音條的寬度：換字時留 6 像素的縫（兩個同音的字一看就是兩條），同一個字的幾個音之間 2 像素
function noteGap(n, nx){ return nx && nx.line === n.line && nx.word === n.word ? 2 : 6; }
// ===== LANE-END =====
// 原唱音高線：x(t)、y(midi) 是呼叫端的座標換算；只畫 t0～t1；柔和的紫色，畫在音條後面
function drawRefPitch(g, x, y, t0, t1, lo, hi, lw){
  const P = ktv.melody && ktv.melody.pitch; if (!P || !Array.isArray(P.midi) || !P.midi.length) return;
  const hop = P.hop || 0.05, base = +P.t0 || 0, sh = ktv.melShift || 0;
  const i0 = Math.max(0, Math.floor((t0 - base) / hop)), i1 = Math.min(P.midi.length - 1, Math.ceil((t1 - base) / hop));
  g.save(); g.strokeStyle = 'rgba(200,150,255,.40)'; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath();
  for (const sg of refPitchSegs(P.midi, i0, i1, sh, lo, hi)){
    const pt = sg.map(p => [x(base + p[0] * hop), y(p[1])]);
    g.moveTo(pt[0][0], pt[0][1]);
    if (pt.length === 1){ g.lineTo(pt[0][0] + 0.5, pt[0][1]); continue; }
    for (let j = 1; j < pt.length - 1; j++) g.quadraticCurveTo(pt[j][0], pt[j][1], (pt[j][0] + pt[j+1][0]) / 2, (pt[j][1] + pt[j+1][1]) / 2);
    g.lineTo(pt[pt.length-1][0], pt[pt.length-1][1]);
  }
  g.stroke(); g.restore();
}
// 音高條左上角的圖例（有標準音就顯示格子和你的線的顏色；技巧符號那段只在設定開著、這首有技巧時顯示）
function updTechLegend(){
  if (narrow() && !ui.legManual) ui.legOpen = false;
  const m = ktv.melody, has = !!(m && m.notes && m.notes.length);
  const strip = ['ready', 'singing', 'drill'].includes(ui.state);
  const b = $('legBtn');
  if (b){
    b.hidden = !strip || ui.state === 'singing';
    b.classList.toggle('on', !!ui.legOpen);
    b.setAttribute('aria-expanded', String(!!ui.legOpen));
    b.textContent = ui.legOpen ? '✕' : '？';
    b.setAttribute('aria-label', ui.legOpen ? '收起圖例說明' : '圖例說明');
  }
  // 減法優化：平常完全不佔音高條下方空間，點工具列「？」才展開圖例與說明
  $('techLegend').hidden = !(strip && ui.legOpen);
  const more = $('legMore'); if (more) more.hidden = !ui.legOpen;
  $('legBox').hidden = !(has && !ktv.solo);
  const lt = $('legTech'); if (lt) lt.hidden = !(ui.showTech && m && m.techniques && m.techniques.length && !ktv.solo);
}

// 標準音存的句／字能不能直接用：95% 以上的音落在它存的那個字的時間裡（±0.05 秒）。
// 不要求同一個歌詞 id：lrclib 常有好幾份一樣的歌詞（〈我只怪我自己〉33734246／33787281 字和時間幾乎一樣），
// 小幫手換一份給時用時間重找，每句開頭的字會被算到前一個字（實測漏 12/283 個字標）
function melodyFitsLyrics(j){
  const W = ktv.words; if (!W || !j || !j.notes || !j.notes.length) return false;
  let ok = 0;
  for (const n of j.notes){
    const k = n.line0 != null ? n.line0 : n.line, i = n.word0 != null ? n.word0 : n.word, w = W[k] && W[k][i];
    if (w && n.t >= w[0] - 0.05 && n.t <= w[0] + w[1] + 0.05) ok++;
  }
  return ok >= 0.95 * j.notes.length;
}
function sanitizeMelodyNotesToVoice(j){
  // 以原唱真實人聲軌（j.pitch）裁切每顆實／虛格子的頭尾靜音段，並剃除完全無人聲或極稀疏殘響的幽靈格（一次涵蓋所有 263 首已快取標準音與未來新歌）
  const P = j && j.pitch;
  if (!P || !Array.isArray(P.midi) || !P.midi.length || !Array.isArray(j.notes) || !j.notes.length) return;
  const pm = P.midi, pBase = Number(P.t0 || 0), pHop = Number(P.hop || P.dt || 0.05);
  if (!(pHop > 0)) return;
  const maxGapFr = Math.max(2, Math.ceil(0.35 / pHop));
  const out = [];
  for (let ni = 0; ni < j.notes.length; ni++){
    const n = j.notes[ni];
    if (!n || !(n.d > 0)) continue;
    const t0 = Number(n.t || 0), d = Number(n.d || 0), t1 = t0 + d;
    const isHi = n.conf === 'high';
    const i0 = Math.max(0, Math.floor((t0 - pBase) / pHop));
    const i1 = Math.min(pm.length - 1, Math.ceil((t1 - pBase) / pHop));
    if (i1 < i0) continue; // 整顆音已落在原唱音高軌範圍外（尾奏靜音／前奏靜音）→ 直接剔除
    const voiced = [];
    for (let idx = i0; idx <= i1; idx++) if (pm[idx] != null) voiced.push(idx);
    if (!voiced.length) continue; // 原唱這段完全無聲 → 不管實格或虛格都不畫
    const tot = Math.max(1, i1 - i0 + 1);
    const ratio = voiced.length / tot;
    if (!isHi && (voiced.length < 2 || (ratio < 0.22 && voiced.length < 6))) continue; // 稀疏雜訊虛格剔除
    // 找主要連續有聲段（忽略相隔 >0.35s 靜音的 1–2 格孤立雜訊點）
    const clusters = [];
    let cStart = voiced[0], cPrev = voiced[0], cCnt = 1;
    for (let k = 1; k < voiced.length; k++){
      if (voiced[k] - cPrev <= maxGapFr){ cPrev = voiced[k]; cCnt++; }
      else { clusters.push([cStart, cPrev, cCnt]); cStart = cPrev = voiced[k]; cCnt = 1; }
    }
    clusters.push([cStart, cPrev, cCnt]);
    let best = clusters[0];
    for (let k = 1; k < clusters.length; k++) if (clusters[k][2] > best[2]) best = clusters[k];
    // 僅保留與主段相近或具實質長度的有聲段（>= 3 格且不超過 0.6s 斷口）
    let firstIdx = best[0], lastIdx = best[1];
    for (let k = 0; k < clusters.length; k++){
      const cl = clusters[k];
      if (cl[2] >= 3){
        if (cl[0] < firstIdx && (firstIdx - cl[1]) * pHop <= 0.6) firstIdx = cl[0];
        if (cl[1] > lastIdx && (cl[0] - lastIdx) * pHop <= 0.6) lastIdx = cl[1];
      }
    }
    const vt0 = Math.max(t0, pBase + firstIdx * pHop - pHop * 0.5);
    const vt1 = Math.min(t1, pBase + lastIdx * pHop + pHop * 1.2);
    let newT = t0, newEnd = t1;
    if (vt0 - t0 > 0.18) newT = vt0;
    if (t1 - vt1 > 0.18) newEnd = vt1;
    const newD = newEnd - newT;
    if (newD < 0.06) continue;
    n.t = Math.round(newT * 1000) / 1000;
    n.d = Math.round(newD * 1000) / 1000;
    out.push(n);
  }
  // 尾音延展補償（即時涵蓋已快取標準音）：若原唱紫色音高線在藍條／虛條尾端仍連續發聲且音高落在 ±1.2 半音內，自動拉長音高條直到真正收聲或下一顆音前
  if (out.length){
    out.sort((a, b) => a.t - b.t);
    for (let i = 0; i < out.length; i++){
      const n = out[i], nxt = out[i + 1];
      const maxEnd = Math.min(n.t + n.d + 2.5, nxt ? (nxt.t - 0.05) : (pBase + pm.length * pHop));
      if (maxEnd <= n.t + n.d + pHop * 2) continue;
      let idx = Math.floor((n.t + n.d - pBase) / pHop);
      let gap = 0, lastOk = -1;
      const limIdx = Math.min(pm.length - 1, Math.floor((maxEnd - pBase) / pHop));
      while (idx <= limIdx){
        const mv = pm[idx];
        if (mv != null && Math.abs(mv - n.midi) <= 1.25){
          lastOk = idx; gap = 0;
        } else {
          gap++;
          if (gap * pHop > 0.14) break;
        }
        idx++;
      }
      if (lastOk >= 0){
        const extEnd = Math.min(maxEnd, pBase + (lastOk + 1) * pHop);
        if (extEnd - (n.t + n.d) >= 0.12){
          n.d = Math.round((extEnd - n.t) * 1000) / 1000;
        }
      }
    }
    j.notes = out;
  }
  // 順手把已快取歌詞中「第一字提早落進靜音／最後一字拖進尾隙」的邊界貼齊原唱發聲（即時修補〈湘女多情〉等舊快取）
  if (Array.isArray(ktv.words) && ktv.words.length){
    let lyricsChanged = false;
    const voicedFrac = (ta, tb) => {
      const a0 = Math.max(0, Math.floor((ta - pBase) / pHop));
      const a1 = Math.min(pm.length - 1, Math.ceil((tb - pBase) / pHop));
      if (a1 < a0) return 0;
      let vc = 0;
      for (let q = a0; q <= a1; q++) if (pm[q] != null) vc++;
      return vc / Math.max(1, a1 - a0 + 1);
    };
    for (let k = 0; k < ktv.words.length; k++){
      const lw = ktv.words[k];
      if (!Array.isArray(lw) || lw.length < 3) continue;
      const w0 = lw[0], w1 = lw[1];
      if (w0 && w1 && voicedFrac(w0[0], Math.min(w1[0], w0[0] + 0.30)) < 0.15){
        const a0 = Math.max(0, Math.floor((w0[0] - pBase) / pHop));
        const a1 = Math.min(pm.length - 1, Math.floor((Math.min(w1[0], w0[0] + 0.65) - pBase) / pHop));
        for (let q = a0; q <= a1; q++){
          if (pm[q] != null){
            const onset = pBase + q * pHop;
            if (onset > w0[0] + 0.06 && onset <= w1[0] - 0.06){
              w0[0] = Math.round(onset * 1000) / 1000;
              w0[1] = Math.max(0.06, Math.round((w1[0] - w0[0]) * 1000) / 1000);
              if (ktv.times && ktv.times[k] != null) ktv.times[k] = w0[0];
              lyricsChanged = true;
            }
            break;
          }
        }
      }
      const wl = lw[lw.length - 1], wp = lw[lw.length - 2];
      if (wl && wp && voicedFrac(wl[0], wl[0] + Math.max(0.25, wl[1] || 0.25)) < 0.15 && wl[0] > wp[0] + 0.18){
        const a0 = Math.max(0, Math.floor((wp[0] + 0.08 - pBase) / pHop));
        const a1 = Math.min(pm.length - 1, Math.floor((wl[0] - pBase) / pHop));
        for (let q = a1; q >= a0; q--){
          if (pm[q] != null){
            const endV = pBase + q * pHop;
            const nt = Math.max(wp[0] + 0.10, Math.min(wl[0] - 0.06, endV - 0.12));
            if (nt < wl[0] - 0.06){
              wl[0] = Math.round(nt * 1000) / 1000;
              wp[1] = Math.max(0.06, Math.round((wl[0] - wp[0]) * 1000) / 1000);
              lyricsChanged = true;
            }
            break;
          }
        }
      }
    }
    if (lyricsChanged && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function'){
      try { window.dispatchEvent(new CustomEvent('sing:lyrics-rebuilt', { detail: { videoId: ktv.videoId } })); } catch(e){}
    }
  }
}
function extractExtraVocalNotes(j){
  if (!j) return [];
  if (Array.isArray(j.extra_notes) && j.extra_notes.length) return j.extra_notes;
  const out = [];
  const p = j.pitch;
  if (!p || !Array.isArray(p.midi) || !(Number(p.hop) > 0) || !Array.isArray(j.notes) || j.notes.length < 4) return out;
  const pt0 = Number(p.t0) || 0, hop = Number(p.hop), ms = p.midi, np = ms.length;
  const hiOnly = j.notes.filter(z => z && z.conf === 'high').sort((a, b) => a.t - b.t);
  if (hiOnly.length < 4) return out;
  const firstT = hiOnly[0].t, lastT = hiOnly[hiOnly.length - 1].t + hiOnly[hiOnly.length - 1].d;
  const cov = new Uint8Array(np);
  for (const z of hiOnly){
    const a = Math.max(0, Math.round((z.t - 0.04 - pt0) / hop));
    const b = Math.min(np, Math.round((z.t + z.d + 0.04 - pt0) / hop) + 1);
    for (let k = a; k < b; k++) cov[k] = 1;
  }
  for (const z of j.notes){
    if (!z || z.conf === 'high') continue;
    const a = Math.max(0, Math.round((z.t - pt0) / hop));
    const b = Math.min(np, Math.round((z.t + z.d - pt0) / hop) + 1);
    let cut = b;
    if (z.d >= 0.35){
      let inV = false, unv = 0;
      for (let k = a; k < b; k++){
        if (ms[k] != null){ inV = true; unv = 0; }
        else if (inV){ unv++; if (unv * hop >= 0.12){ cut = k - unv + 1; break; } }
      }
    }
    for (let k = Math.max(0, a - 1); k < Math.min(np, cut + 1); k++) cov[k] = 1;
  }
  let ii = 0;
  while (ii < np){
    const ti = pt0 + ii * hop;
    if (ti < firstT || ti > lastT || cov[ii] || ms[ii] == null){ ii++; continue; }
    let jj = ii;
    const vals = [];
    while (jj < np && !cov[jj] && ms[jj] != null){ vals.push(Number(ms[jj])); jj++; }
    const dur = (jj - ii) * hop;
    if (dur >= 0.14 && vals.length >= 3){
      vals.sort((a, b) => a - b);
      const med = vals[Math.floor(vals.length / 2)];
      const iqr = vals[Math.floor(vals.length * 0.75)] - vals[Math.floor(vals.length * 0.25)];
      const rt0 = pt0 + ii * hop, rt1 = pt0 + jj * hop;
      let prevN = null, nextN = null;
      for (const z of hiOnly){
        if (z.t + z.d <= rt0 + 0.08) prevN = z;
        else if (!nextN && z.t >= rt1 - 0.08){ nextN = z; break; }
      }
      if (prevN && nextN && (rt0 - (prevN.t + prevN.d)) <= 1.8 && (nextN.t - rt1) <= 1.8 && iqr <= 1.8 && Math.abs(med - prevN.midi) <= 10){
        out.push({ t: rt0, d: dur, midi: Math.round(med), raw: med, line: prevN.line, extra: true });
      }
    }
    ii = jj + 1;
  }
  return out;
}
function setMelody(j){
  ktv.melody = j;
  // 先於裁切前偵測「歌詞沒寫的原唱加唱／重複音」（如〈晩餐歌〉「味気ない(ない・ない)んだよね」），避免低把握音被吸到加唱處吃掉空隙
  j._extraCache = extractExtraVocalNotes(j);
  sanitizeMelodyNotesToVoice(j);
  // 若有低把握虛格剛好被 sanitize 拉去重疊到原唱加唱段，優先顯示更清楚的紫虛線 ♪ 加唱框
  if (j._extraCache.length && Array.isArray(j.notes)){
    j.notes = j.notes.filter(n => {
      if (!n || n.conf === 'high') return true;
      return !j._extraCache.some(ex => n.t >= ex.t - 0.06 && n.t + n.d <= ex.t + ex.d + 0.08);
    });
  }
  ktv.melody.notes.sort((a,b)=>a.t-b.t);
  // 第一次拿到時記下存檔裡原本的句／字（remapNotes 會改 line/word，之後再判斷要用原本的）
  for (const n of j.notes){ if (n.line0 === undefined){ n.line0 = n.line; n.word0 = n.word; } }
  for (const q of (Array.isArray(j.techniques) ? j.techniques : [])){ if (q && q.line0 === undefined){ q.line0 = q.line; q.word0 = q.word; } }
  ktv.melFits = melodyFitsLyrics(j);
  // 同一個歌詞版本卻對不上＝頁面還是沒校正的歌詞時間；版本不同而且時間不可信＝小幫手一時拿不到原本那份、換了別份 → 重抓歌詞
  if (!ktv.melFits && ktv.words && j.lyrics_id != null && (String(j.lyrics_id) === String(ktv.lyricsId) || laneWordsOff())) refetchLyricsFor(ktv.loadSeq);
  remapNotes(j.notes); techIndex(j);
  ktv.melLines = new Set(j.notes.filter(n => n.conf === 'high' && n.line >= 0).map(n => n.line));
  ktv.melAny = new Set(j.notes.filter(n => n.line >= 0).map(n => n.line));
  if (Array.isArray(ktv.stats)) ktv.stats.forEach((s, k) => { if (s && !s.heard) s.ref = refLine(k) || lineHasNotes(k); });
  // the reference knows the song's key better than a guess from a beginner's singing
  if (st.keyAuto && Number.isInteger(j.key) && j.key >= 0 && j.key < 12) setKey(j.key, false);
  // 永遠預設顯示原唱真實八度（絕不偷偷升降藍條導致唱原 KEY 被標高 8 度）；需要時由使用者主動點上方按鈕切換八度
  const ms = j.notes.map(n=>n.midi).sort((a,b)=>a-b), med = ms[Math.floor(ms.length/2)];
  const rg = SONG_RANGES[norm(ktv.song)] || [48, 69], centre = (rg[0] + rg[1]) / 2;
  const autoOct = 12 * Math.round((centre - med) / 12);
  ktv.autoOct = autoOct;
  ktv.octShift = 0;
  ktv.melShift = (typeof mix !== 'undefined' ? (mix.keyShift || 0) : 0);
  const [lo, hi] = laneRangeOf(ms.map(m => m + ktv.melShift), 0.02, 2, 12, j.notes.filter(n => n.conf === 'high').map(n => n.midi + ktv.melShift));   // 去掉最高、最低各 2% 再各留 2 個半音；超出的音貼邊畫小箭頭
  ktv.laneLo = lo; ktv.laneHi = hi; ktv.laneView = null;
  updAutoOctBtn();
  $('noRefChip').hidden = true; updTechLegend(); renderMelBuildCard();
  if (ui.state === 'ready') renderTransport();
  // 標準音到了「導唱」才按得下去：混音列（左欄、聽歌模式）跟著亮起來（12-18：藍條出來了導唱還是灰的，要先動一下 Key 才亮）
  if (typeof mixUpdateBtn === 'function') mixUpdateBtn();
}
function updAutoOctBtn(){
  const b = $('autoOctBtn'); if (!b) return;
  const autoOct = ktv.autoOct || 0;
  if (!ktv.melody || !autoOct){ b.hidden = true; return; }
  b.hidden = false;
  const on = (ktv.octShift || 0) !== 0;
  const dir = autoOct < 0 ? '降八度' : '升八度';
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  b.textContent = on ? ('已' + dir + ' (' + (ktv.octShift > 0 ? '+' : '') + ktv.octShift + ')') : ('切' + dir + ' (' + (autoOct > 0 ? '+' : '') + autoOct + ')');
  b.title = on ? ('目前已手動切為' + dir + '版；點一下切回原唱真實八度（原調）') : ('目前為原唱真實八度（原調）；想唱低／高八度時點一下可切換');
}
function applyMelShiftRange(){
  ktv.melShift = (ktv.octShift || 0) + (typeof mix !== 'undefined' ? (mix.keyShift || 0) : 0);
  if (ktv.melody && Array.isArray(ktv.melody.notes) && ktv.melody.notes.length){
    const ms = ktv.melody.notes.map(n => n.midi).sort((a,b) => a - b);
    const [lo, hi] = laneRangeOf(ms.map(m => m + ktv.melShift), 0.02, 2, 12, ktv.melody.notes.filter(n => n.conf === 'high').map(n => n.midi + ktv.melShift));
    ktv.laneLo = lo; ktv.laneHi = hi;
  }
  ktv.laneView = null;
  if (typeof mixStopGuide === 'function') mixStopGuide();
  if (typeof updAutoOctBtn === 'function') updAutoOctBtn();
  if (typeof mixUpdateBtn === 'function') mixUpdateBtn();
}
function setOctaveShift(oct){
  const v = oct < 0 ? -12 : (oct > 0 ? 12 : 0);
  ktv.octShift = v;
  applyMelShiftRange();
  toast(v < 0 ? '已降一個八度（−12 半音，伴奏原音質）' : (v > 0 ? '已升一個八度（+12 半音，伴奏原音質）' : '已還原原本八度'), 1800, 'now');
}
function cycleOctaveShift(){
  const cur = ktv.octShift || 0;
  setOctaveShift(cur === 0 ? -12 : (cur < 0 ? 12 : 0));
}
if ($('autoOctBtn')) $('autoOctBtn').onclick = () => {
  if (!ktv.melody || !ktv.autoOct) return;
  setOctaveShift(ktv.octShift ? 0 : ktv.autoOct);
};
function syncAxisModeBtn(){
  const b = $('axisModeBtn'); if (!b) return;
  const isNote = ui.axisMode === 'note';
  b.textContent = isNote ? '音名：C4' : '音名：Do';
  b.classList.toggle('on', isNote);
  b.setAttribute('aria-pressed', isNote ? 'true' : 'false');
}
ui.axisMode = (typeof sget === 'function' && sget('sing-axis-mode', 'solf') === 'note') ? 'note' : 'solf';
syncAxisModeBtn();
if ($('axisModeBtn')) $('axisModeBtn').onclick = () => {
  ui.axisMode = ui.axisMode === 'note' ? 'solf' : 'note';
  if (typeof sset === 'function') sset('sing-axis-mode', ui.axisMode);
  syncAxisModeBtn();
  _pianoCache.key = '';
  if (typeof drawLane === 'function') drawLane(performance.now());
  toast(ui.axisMode === 'note' ? '已切換為絕對音名（C4／D#4）' : '已切換為首調唱名（Do Re Mi）', 1500, 'now');
};
if ($('railOctBtn')) $('railOctBtn').onclick = () => cycleOctaveShift();
if ($('lmOctBtn')) $('lmOctBtn').onclick = () => cycleOctaveShift();
// the line/word numbers saved with a melody belong to the lyric list of that day; the list can change (a header line
// dropped, another version), so every note is matched to the lyrics loaded now by its time instead
function remapNotes(notes){
  const T = ktv.times; if (!T) return;
  if (ktv.melFits){   // 同一套時間：照用標準音存的句／字（不會漏字、也不會標到前一個字）
    for (const n of notes){ if (n.line0 !== undefined){ n.line = n.line0; n.word = n.word0 != null ? n.word0 : -1; } }
    return;
  }
  // 歌詞版本不同才用時間找：所有句子一起找「開始時間 ≤ 音開頭＋0.02 秒」裡最晚開始的字（不用 0.3 秒提前量）
  const flat = [];
  (ktv.words || []).forEach((ws, k) => (ws || []).forEach((w, i) => { if (String(w[2]).trim()) flat.push([w[0], w[1], k, i]); }));
  flat.sort((a, b) => a[0] - b[0]);
  for (const n of notes){
    const t = n.t + 0.02; let lo = 0, hi = flat.length - 1, p = -1;
    while (lo <= hi){ const m = (lo + hi) >> 1; if (flat[m][0] <= t){ p = m; lo = m + 1; } else hi = m - 1; }
    if (p >= 0 && n.t <= flat[p][0] + flat[p][1] + 0.4){ n.line = flat[p][2]; n.word = flat[p][3]; continue; }
    const mid = n.t + Math.min(n.d || 0, 0.3) / 2;
    n.line = lastLE(T, mid + 0.3); n.word = -1;
  }
}
// 重抓歌詞：唱歌中不換（setLyrics 會清掉這次的統計），回到 READY 再換
const lyricsBusy = () => ktv.rec || ktv.beginning || ui.state === 'singing' || ui.state === 'drill' || ui.state === 'review';
async function refetchLyricsFor(my){
  const snap = _melSnap();
  const tag = my + ':' + ktv.lyricsId; if (ktv.lyricsRefetching || ktv.lyricsRefetched === tag) return;   // 一次載入只重抓一次（避免對不上時一直重抓）
  ktv.lyricsRefetching = true; ktv.lyricsRefetched = tag;
  try {
    const wl = await fetchWordLyrics(ktv.searchSong || ktv.song, ktv.artist, ktv.videoDur, ktv.vtitle || '');
    if (my !== ktv.loadSeq || !_melAlive(snap) || !wl || !wl.synced) return;
    if (lyricsBusy()){ ktv.lyricsPending = wl; return; }
    applyLyrics(wl);
  } finally { ktv.lyricsRefetching = false; }
}
function applyLyrics(wl){
  ktv.lyricsPending = null;
  ktv.lyricsId = wl.id != null ? wl.id : ktv.lyricsId;
  setLyrics(wl.lines.map(l=>l.text), wl.lines.map(l=>l.t), wl.lines.map(l=>l.words)); setLineMeta(wl);
  ktv.lyricsSynced = !!wl.synced; ktv.offKey = 'sing-off2:' + ktv.videoId; buildMap();
  if (ktv.melody && ktv.melody.notes) setMelody(ktv.melody);
  applyPendingOffset();
}
// 自動對時的結果在唱歌中到：整體位移也等唱完再套用（使用者自己按過「太快／太慢」就不蓋掉；切歌後過期自動丟棄）
function applyPendingOffset(seq, vid){
  const raw = ktv.pendingSyncOffset;
  const pVid = ktv.pendingSyncOffsetVid, pSeq = ktv.pendingSyncOffsetSeq;
  ktv.pendingSyncOffset = null; ktv.pendingSyncOffsetVid = null; ktv.pendingSyncOffsetSeq = null;
  if (raw == null || ktv.userNudged) return;
  if (vid != null && vid !== ktv.videoId) return;
  if (seq != null && ((ktv._loadSeq != null && seq !== ktv._loadSeq) || (ktv._loadSeq == null && seq !== ktv.loadSeq))) return;
  if (pVid != null && pVid !== ktv.videoId) return;
  if (pSeq != null && ((ktv._loadSeq != null && pSeq !== ktv._loadSeq) || (ktv._loadSeq == null && pSeq !== ktv.loadSeq))) return;
  let o = raw;
  if (typeof raw === 'object'){
    if (raw.vid != null && raw.vid !== ktv.videoId) return;
    if (raw.seq != null && ((ktv._loadSeq != null && raw.seq !== ktv._loadSeq) || (ktv._loadSeq == null && raw.seq !== ktv.loadSeq))) return;
    if (raw.uSeq != null && ktv._loadSeq != null && raw.uSeq !== ktv._loadSeq) return;
    o = raw.offset;
  }
  if (o == null || !isFinite(Number(o))) return;
  ktv.offset = Number(o); renderOffset(); renderKtv();
}
// 回到 READY：唱歌中收到的新歌詞時間這時才換上
function applyPendingLyrics(){
  const p = ktv.lyricsPending; if (!p){ if (ktv.pendingSyncOffset != null) applyPendingOffset(); return; }
  if (p === true){ ktv.lyricsPending = null; refetchLyricsFor(ktv.loadSeq); }
  else applyLyrics(p);
}
// a reference that arrives while singing or drilling waits, so one take or pass is never judged with two yardsticks
function applyPendingMelody(){ if (ktv.pendingMelody){ const j = ktv.pendingMelody; ktv.pendingMelody = null; setMelody(j); melodyInfo(); } }
function melodyInfo(){
  renderMelChip();
  const e = $('kMelInfo');
  if (ktv.melBusy || ktv.syncBusy){ e.textContent = '標準音：首次建立中…（約 1～2 分鐘，之後大家點開就秒出）'; return; }
  if (ktv.melody){
    const n = ktv.melody.notes, lo = n.filter(x=>x.conf!=='high').length;
    e.textContent = deferMelodyDownload() ? '標準音：有舊版（按開始唱才換新）。' + deferMelodyTip() : '標準音：有（'+n.length+' 個音'+(lo ? '，其中 '+lo+' 個比較不確定，畫成虛線' : '')+'）';
  }
  else if (ktv.pendingMelody) e.textContent = '標準音：抓好了，下一次唱就會用。';
  else if (ktv.capture) e.textContent = '標準音：正在跟著這次播放順便抓…';
  else if (!ktv.song) e.textContent = '';
  else if (ktv.helperDown) e.textContent = '標準音：練唱小幫手斷線了，暫時讀不到。';
  else if (ktv.times && !ktv.words) e.textContent = '標準音：這首只有整句的歌詞時間，抓不到每個字的標準音。';
  else if (ktv.mode === 'kara') e.textContent = '標準音：還沒有（伴奏版抓不到，先用原唱版唱一次）。';
  else if (deferMelodyDownload()) e.textContent = '標準音：按開始唱才抓。' + deferMelodyTip();
  else e.textContent = '標準音：還沒有。第一次唱完整首的時候會順便抓。';
}
// 某個時間點的調：標準音在轉調的段落會標 key（例如〈背叛〉4:01 起升到 C 大調），其他時候用這首歌的調
function keyAt(lt){
  const ns = ktv.melody && ktv.melody.notes; if (!ns || lt == null || !st.keyKnown) return st.key;
  let lo = 0, hi = ns.length - 1, ans = -1;
  while (lo <= hi){ const mid = (lo + hi) >> 1; if (ns[mid].t <= lt){ ans = mid; lo = mid + 1; } else hi = mid - 1; }
  const n = ns[Math.max(0, ans)]; return n && n.key != null ? n.key : st.key;
}
const solfIn = (m, K) => st.keyKnown ? (SOLF[mod12(Math.round(m) - K)] || '') : '';
const inScaleIn = (m, K) => !st.keyKnown || MAJOR.includes(mod12(Math.round(m) - K));
// 原唱在 t 這一刻唱的範圍 [最低, 最高]＝音高線上夾住 t 的左右兩點，移到跟目標音 tm 同一個八度；離 tm 超過 2 個半音的點（滑音的深處、雜訊）不算，都沒有就 null
// 用兩點之間不用最近的一點：音在滑的字，只比一點會把照原唱唱的判紅（2.3%→1.1%）。不要再放寬：前後各 0.05 秒沒有更準，只是更容易放過整句唱低的（12-22 用原唱錄音量的）
function refSpanAt(t, tm){
  const P = ktv.melody && ktv.melody.pitch; if (!P || !Array.isArray(P.midi) || t == null) return null;
  const x = (t - (+P.t0 || 0)) / (P.hop || 0.05);
  let lo = Infinity, hi = -Infinity;
  for (let j = Math.floor(x); j <= Math.ceil(x); j++){
    const v = P.midi[j]; if (v == null || !isFinite(v)) continue;
    const m = v + ktv.melShift, a = m + 12 * Math.round((tm - m) / 12);
    if (Math.abs(a - tm) > 2) continue;
    if (a < lo) lo = a; if (a > hi) hi = a;
  }
  return lo <= hi ? [lo, hi] : null;
}
// 這一刻是不是「音的收尾」：每個音最後 25%，或原唱在這裡有句尾下滑（fall）→ 不判斷（原唱自己收尾也常常不在音上）
function inTail(n, t){
  if (!n || t == null) return false;
  if (t > n.t + n.d || (t - n.t) > 0.75 * n.d) return true;
  for (const q of (ktv.melody && ktv.melody.techniques) || []){ if (q.type === 'fall' && t >= q.t - 0.03 && t <= q.t + (q.d || 0) + 0.1) return true; }
  return false;
}
// 分析 B（標準音 v8 onsets.list）：原唱在時間 t（歌詞秒）附近開口時是不是從下面帶上來（≤ −60 音分）；原唱有帶的不算你錯
function origSlideAt(t){
  const L = ktv.melody && ktv.melody.onsets && Array.isArray(ktv.melody.onsets.list) ? ktv.melody.onsets.list : null;
  if (!L || !isNum(t)) return false;
  for (const o of L){ if (o && isNum(o.t) && Math.abs(o.t - t) <= 0.25 && isNum(o.c) && o.c <= -60) return true; }
  return false;
}
function refHasTech(type, k, w){ const qs = ktv.techByWord && ktv.techByWord.get(k+':'+w); return !!(qs && qs.some(q => q.type === type)); }
// E9（純函式）：開口滑上來只認「出聲那一刻對到的音」
// 出聲那一刻的標準音：正在那個音上，或 0.4 秒內就要開始的下一個音（提早開口）
function onsetNoteAt(ns, t){
  if (!ns || !ns.length || t == null) return null;
  let ans = -1; for (let i = 0; i < ns.length; i++){ if (ns[i].t <= t) ans = i; else break; }
  if (ans >= 0 && t <= ns[ans].t + ns[ans].d + 0.12) return ns[ans];
  const nx = ns[ans + 1]; return nx && nx.t - t <= 0.4 ? nx : null;
}
function sameNote(a, b){ return a === b || !!(a && b && a.t === b.t && a.midi === b.midi); }
// 開口那 0.3 秒內對到別的音：記成「換音了」
function onsetTrack(run, n){ if (run && run.mel && n && !sameNote(n, run.onNote)) run.changed = true; }
// 這個 run 可不可以判開口：沒有標準音照舊；有標準音時，出聲那一刻要對到實心框、沒換過音、現在的目標（cur，null＝不看）就是它
function onsetNoteOk(run, cur){
  if (!run) return false;
  if (!run.mel) return true;
  const o = run.onNote;
  if (!o || o.conf !== 'high' || run.changed) return false;
  return cur == null || sameNote(cur, o);
}
// 正在從下面滑上來：出聲 250 ms 內、比目標低 60 音分以上、而且是開口那個實心框
function slidingUp(run, tgt, err, dtMs){ return !!(run && run.mel && dtMs <= 250 && err < -60 && onsetNoteOk(run, tgt)); }
function targetAt(lt){
  const ns = ktv.melody && ktv.melody.notes; if (!ns || lt == null) return null;
  let lo = 0, hi = ns.length - 1, ans = -1;
  while (lo <= hi){ const mid = (lo + hi) >> 1; if (ns[mid].t <= lt){ ans = mid; lo = mid + 1; } else hi = mid - 1; }
  if (ans < 0) return null; const n = ns[ans]; return lt <= n.t + n.d + 0.12 ? n : null;
}
function captureFrom(tracks){
  const mime = pickMime(), rec = new MediaRecorder(new MediaStream(tracks), mime ? {mimeType: mime} : undefined);
  const cap = { rec, chunks: [], t0: performance.now(), sync: [], last: 0, tracks };
  rec.ondataavailable = e => { if (e.data && e.data.size) cap.chunks.push(e.data); };
  rec.start(1000); return cap;
}
function dropCapture(c){ if (!c) return; c.rec.onstop = null; try { c.rec.stop(); } catch(e){} stopTracks(c.tracks); }
async function startCapture(){
  let s;
  try { s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation:false, noiseSuppression:false, autoGainControl:false }, preferCurrentTab: true, selfBrowserSurface: 'include', systemAudio: 'exclude', surfaceSwitching: 'exclude' }); }
  catch(e){ return null; }
  s.getVideoTracks().forEach(t => t.stop());
  const at = s.getAudioTracks();
  if (!at.length){ toast('這次沒有分享到聲音（要打開「分享分頁音訊」），先不抓標準音。', 8000); return null; }
  return captureFrom(at);
}
function captureTick(t){ const c = ktv.capture; if (!c || !ktv.playing) return; const now = performance.now(); if (!c.sync.length || now - c.last > 250){ c.sync.push([+((now - c.t0)/1000).toFixed(3), +t.toFixed(3)]); c.last = now; } }
// end a running 2x listen; returns its still-live tab tracks so a take can keep using them
function cancelQuick(){
  if (!ktv.quick) return null;
  ktv.quick = false; ktv.rate = 1; try { ktv.player.setPlaybackRate(1); } catch(e){}
  const c = ktv.capture; ktv.capture = null; melodyInfo();
  if (!c) return null;
  c.rec.onstop = null; try { c.rec.stop(); } catch(e){}
  const live = c.tracks.filter(t => t.readyState === 'live');
  return live.length ? live : null;
}
function finishCapture(){
  const c = ktv.capture; if (!c) return; ktv.capture = null; ktv.melFail = null;
  const sync = cleanSync(c.sync), T = ktv.times;
  // only a capture that reached most of the song becomes the reference; otherwise ask again next time
  const need = T && T.length ? lineEnd(Math.max(0, Math.ceil(T.length * 0.85) - 1)) : Infinity;
  const reached = sync.length ? sync[sync.length-1][1] - ktv.offset : -1;
  if (sync.length < 8 || reached < need){
    if (sync.length >= 8) ktv.melFail = '這次沒有唱到歌的大部分（要唱到 85% 以上），標準音等你下次唱完整首時再抓，舊的先繼續用。';
    dropCapture(c); melodyInfo();
    if (sync.length >= 8) toast(ktv.melFail, 8000);
    return;
  }
  const snap = _melSnap();
  const meta = { vid: ktv.videoId, song: ktv.song, artist: ktv.artist, dur: ktv.videoDur || '', offset: ktv.offset, key: st.keyAuto || !st.keyKnown ? '' : st.key };
  c.rec.onstop = async () => {
    stopTracks(c.tracks);
    const blob = new Blob(c.chunks, {type: c.rec.mimeType || 'audio/webm'});
    ktv.melBusy = true; melodyInfo(); $('kMelInfo').textContent = '標準音：抓好了，分析中…（先分離人聲，大約 2～3 分鐘）';
    try {
      const q = Object.entries(meta).map(([k,v]) => k+'='+encodeURIComponent(v)).join('&');
      const r = await fetch('/api/melody?'+q, { method:'POST', body: blob, headers: {'X-Sync': JSON.stringify(sync)} });
      if (!_melAlive(snap)) return;
      const j = await r.json().catch(() => ({}));
      if (!_melAlive(snap)) return;
      if (!r.ok || j.error) throw new Error(errTxt(r.status, j));
      if (!j.notes || !j.notes.length) throw new Error('沒有找到旋律');
      if (ui.state === 'singing' || ui.state === 'drill'){ ktv.pendingMelody = j; toast('練唱用的音高線準備好了 ✓ 下一次唱就會出現', 6000); }
      else { setMelody(j); if (melToastOk()) toast('練唱用的音高線準備好了 ✓', 6000); }
    } catch(e){
      if (_melAlive(snap)){
        ktv.melFail = '標準音沒抓成功：'+(e && e.message || e)+'。下次唱再試一次，舊的先繼續用。';
        $('kMelInfo').textContent = ktv.melFail;
      }
    } finally {
      ktv.melBusy = false;
      if (_melAlive(snap)) melodyInfo();
    }
  };
  c.rec.stop();
}
async function refreshDlQuota(){
  if (!isExtFriend()) return;
  try {
    const r = await fetch('/api/auth/me', {__quiet: true});
    if (r.ok){
      const j = await r.json().catch(() => null);
      if (j && j.dl_quota && window.__singUser && window.__singUser.me){
        window.__singUser.me.dl_quota = j.dl_quota;
        melodyInfo();
      }
    }
  } catch(e){}
}
// 下載原唱聲音 → 分離人聲 → 抓標準音（伺服器做，約 1～2 分鐘）。成功回傳 true，失敗 false，不需要時 null
async function autoMelody(opts = {}){
  if (!ktv.server || !ktv.videoId || !ktv.song || !ktv.words || ktv.melBusy) return null;
  if (ktv.mode === 'kara'){ if (opts.force) toast('伴奏版沒有人聲，抓不到標準音。請先切到「原唱」。'); return null; }
  if (!opts.force && (!needsMelody() || ktv.melDlTried === ktv.videoId)) return null;
  const snap = _melSnap(), vid = snap.vid;
  ktv.melDlTried = vid; ktv.melBusy = true; ktv.melFail = null; melodyInfo(); if (ui.state === 'ready') renderTransport();
  const key = st.keyAuto || !st.keyKnown ? '' : st.key;
  const q = 'vid='+encodeURIComponent(vid)+'&song='+encodeURIComponent(ktv.song)+'&artist='+encodeURIComponent(ktv.artist || '')+'&dur='+(ktv.videoDur || '')+'&offset='+ktv.offset+'&key='+key+(ktv.lyricsId != null ? '&lid='+encodeURIComponent(ktv.lyricsId) : '');   // lid：用頁面正在用的那份歌詞做標準音
  let ok = false;
  try {
    const r = await fetch('/api/melody_dl?'+q);
    if (!_melAlive(snap)) return false;
    const j = await r.json().catch(() => ({}));
    if (!_melAlive(snap)) return false;
    if (!r.ok || j.error) throw new Error(errTxt(r.status, j));
    noteStorageWarn(j);
    if (!j.notes || !j.notes.length) throw new Error('沒有找到旋律');
    ktv.audioCached = true;
    if (ui.state === 'singing' || ui.state === 'drill'){ ktv.pendingMelody = j; toast('練唱用的音高線準備好了 ✓ 下一次唱就會用', 6000); }
    else { setMelody(j); if (melToastOk()) toast('練唱用的音高線準備好了 ✓', 6000); }
    ok = true;
  } catch(e){
    if (_melAlive(snap)) ktv.melFail = '自動下載原唱沒成功（'+(e && e.message || e)+'）。' + (isExtFriend() ? '' : '可點「標準音」按鈕裡的手動「快速聽一遍抓音」。');
  } finally {
    ktv.melBusy = false;
    if (_melAlive(snap)){
      melodyInfo(); if (ui.state === 'ready') renderTransport();
    } else if (ktv.videoId && ktv.words && needsMelody() && ktv.melDlTried !== ktv.videoId && !deferMelodyDownload()){
      // 若使用者在前一首抓標準音途中切到新歌，前一首完成後立刻自動接續抓目前正在看的新歌（根治放半小時不動！）
      setTimeout(() => autoMelody(), 80);
    }
    refreshDlQuota();
  }
  return ok;
}
async function quickListen(opts = {}){
  if (ktv.quick || ktv.capture || ktv.rec || ktv.loading || ktv.beginning) return;
  if (!ktv.player || !ktv.ready || !ktv.times){ toast('先選好歌再按。'); return; }
  if (ktv.mode === 'kara'){ toast('伴奏版抓不到標準音，請先切到「原唱」。'); return; }
  if (ktv.helperDown){ toast(HELPER_DOWN_TXT); return; }
  if (!ktv.words){ toast('這首只有整句的歌詞時間，抓不到每個字的標準音。'); return; }
  if (!needsMelody() && !opts.force){ toast('這首已經有標準音了。要重抓請點上面的「標準音」標籤。'); return; }
  closeFloats();
  if (opts.force) toast('自動下載原唱沒成功，改用正常速度把原唱聽一遍（前奏、間奏跳過）。瀏覽器問的時候，選「這個分頁」並打開「分享分頁音訊」。', 9000);
  const cap = await startCapture(); if (!cap) return;
  if (ktv.rec || ui.state !== 'ready'){ dropCapture(cap); return; }
  stopPlayback();
  const rate = opts.force ? 1 : 2;
  ktv.capture = cap; ktv.quick = true; ktv.rate = rate; melodyInfo();
  try { ktv.player.setPlaybackRate(rate); } catch(e){}
  seekPlay(ktv.times[0] + ktv.offset - 1.5, true);
  renderTransport();
}
function quickTick(lt){
  if (!ktv.quick || !ktv.capture || !ktv.playing) return;
  const T = ktv.times, last = T.length - 1;
  if (lt > lineEnd(last) + 0.5){ endQuick(); return; }
  for (let j = 0; j < last; j++){ const e = lineEnd(j), nx = T[j+1]; if (lt > e + 0.4 && lt < nx - 1.2 && nx - e > 4){ seekPlay(nx + ktv.offset - 1.0, true); break; } }
}
function endQuick(){ ktv.quick = false; ktv.rate = 1; pauseSong(); try { ktv.player.setPlaybackRate(1); } catch(e){} finishCapture(); if (ui.state === 'ready') renderTransport(); }

// ---- the pitch strip ----
// 音高條上下範圍（純函式）：去掉最高和最低各 2% 的音（多半是抓歪的），再各留 2 個半音；至少 minRows 個半音寬
// 一個字唱得怎樣（跟歌詞框 ktvTick 的染色同規則）：'good'|'warn'|'bad'|null（沒量到／不判斷）
function wordMk(k, wi){
  const s = ktv.wstats[k] && ktv.wstats[k][wi]; if (!s || !s.n) return null;   // 有評到就上色，再短的字也跟彩帶同一個顏色
  const r = s.ok / s.n;
  if (s.conf) return r >= 0.6 ? 'good' : (r >= 0.35 ? 'warn' : 'bad');
  if (!(ktv.stats[k] && ktv.stats[k].ref)) return r >= 0.65 ? 'good' : (r >= 0.4 ? 'warn' : 'bad');
  return r >= 0.6 ? 'good' : null;   // 標準音不確定的字：唱對了照樣變綠（跟彩帶一致），沒對上不怪你
}
// E10：下一句的大字提示（唱歌中每句開口前約 2 秒、練這一句每輪開始前），放在「現在」線右邊、第一個格子上方，不蓋格子和現在線
// 驗收第三批第 4 項：即時提示（在音上／偏低・往上…）放大放在音高條頂端、「現在」線旁邊（眼睛在看的地方）；文字跟 setCue 同一份（已過不亂閃規則）
function placeLaneCue(xNowCss, Wc){
  const c = $('laneCue'); if (!c) return;
  const live = (ui.state === 'singing' && !ktv.paused) || ui.state === 'drill';
  if (!live){ if (c.classList.contains('show')) c.classList.remove('show'); return; }
  if (!c.classList.contains('show')) return;
  const w = c.offsetWidth || 120;
  // 現在線左邊放得下就放左邊（右邊是下一句的大字提示）；手機太窄就放在現在線右邊
  let left = xNowCss - 10 - w;
  if (left < 6) left = Math.min(xNowCss + 10, Math.max(6, Wc - w - 6));
  const L = Math.round(left) + 'px'; if (c.style.left !== L) c.style.left = L;
}
function hideBigCue(){ const c = $('cueBig'); if (c && c.classList.contains('show')) c.classList.remove('show'); }
function placeBigCue(o){
  const c = $('cueBig'); if (!c) return;
  const txt = ui.cueTxt, T = ktv.times;
  let u = -1;
  const live = ui.state === 'singing' ? !ktv.paused : ui.state === 'drill' ? !!(o.d && !o.d.paused && o.d.phase !== 'listen' && !o.blindNow) : false;
  if (txt && T && T.length && o.lt != null && live && !ktv.solo){
    if (o.d){ if (o.lt < T[o.d.k]) u = o.d.k; }   // 練這一句：這一輪開口前（預備 1 秒）
    else u = bigCueLine(T, T.map((_, k) => lineEnd(k)), o.lt, 2, 0.8);
  }
  const app = $('app'), sing = ui.state === 'singing' && !ktv.paused;
  if (app.classList.contains('singLive') !== sing) app.classList.toggle('singLive', sing);
  if (u < 0){ hideBigCue(); return; }
  if (c.textContent !== txt) c.textContent = txt;
  const dpr = o.dpr, Wc = o.W / dpr;
  // 第一個格子：這一句的第一個音；沒有標準音就用歌詞底部那句的開頭
  let x0, yTop;
  const n = o.refShown && ktv.melody ? ktv.melody.notes.find(q => q.line === u) : null;
  const m = n ? n.midi + ktv.melShift : null;
  if (n && m >= o.lo && m <= o.hi){
    x0 = o.x(n.t) / dpr;
    const lab = ui.wordLabels ? Math.max(13, Math.min(20, o.rowH/dpr*0.55)) + 4 : 0;   // 格子上方還有字標
    yTop = (o.y(m) - o.h/2) / dpr - lab - 6;    // 提示的底邊
  } else { x0 = o.x(T[u]) / dpr; yTop = (o.H - o.lyBand) / dpr - 8; }
  const minL = o.xNow / dpr + (Wc < 600 ? 14 : 24);   // 一定在現在線右邊
  let left = Math.max(x0, minL);
  const maxW = Math.max(90, Wc - left - 8);
  c.classList.toggle('wrap', c.scrollWidth > maxW + 1 || Wc < 600);
  c.style.maxWidth = Math.round(maxW) + 'px';
  if (left + c.offsetWidth > Wc - 8) left = Math.max(minL, Wc - 8 - c.offsetWidth);
  let top = yTop - c.offsetHeight;
  // 太靠上（被頂端擋住）或撞到現在線上方的即時提示 → 改放格子下方
  const rd = $('readout'), wrap = $('laneWrap');
  let rdB = 0;
  if (rd && wrap && rd.offsetHeight){ const a = rd.getBoundingClientRect(), b = wrap.getBoundingClientRect(); if (a.right - b.left > left - 4) rdB = a.bottom - b.top + 4; }
  if (top < Math.max(4, rdB)){
    if (n && m >= o.lo && m <= o.hi){ const below = (o.y(m) + o.h/2) / dpr + 22; top = Math.min(below, (o.H - o.lyBand) / dpr - c.offsetHeight - 4); }
    top = Math.max(top, Math.max(4, rdB));
  }
  const L = Math.round(left) + 'px', Tp = Math.round(top) + 'px';
  if (c.style.left !== L) c.style.left = L; if (c.style.top !== Tp) c.style.top = Tp;
  if (!c.classList.contains('show')) c.classList.add('show');
}
function placeCue(xCss){ const r = $('readout'); if (!r) return; const v = xCss == null ? '50%' : Math.round(xCss) + 'px'; if (r.style.left !== v) r.style.left = v; }
function laneRangeOf(ms, trim, pad, minRows, keep){
  trim = trim == null ? 0.02 : trim; pad = pad == null ? 2 : pad; minRows = minRows == null ? 12 : minRows;
  const v = (ms || []).filter(m => typeof m === 'number' && isFinite(m)).sort((a, b) => a - b);
  if (!v.length) return [48, 69];
  const q = f => v[Math.min(v.length - 1, Math.max(0, Math.round(f * (v.length - 1))))];
  let lo = Math.floor(q(trim)) - pad, hi = Math.ceil(q(1 - trim)) + pad;
  // keep＝實心框的音：去頭去尾只該切掉抓歪的虛線框，實心框要畫得到（各留 1 半音，最多再擴 3 半音；更遠的才貼邊 ▲▼）
  const kv = (keep || []).filter(m => typeof m === 'number' && isFinite(m));
  if (kv.length){
    const kl = Math.floor(Math.min(...kv)) - 1, kh = Math.ceil(Math.max(...kv)) + 1;
    if (kl < lo) lo = Math.max(kl, lo - 3);
    if (kh > hi) hi = Math.min(kh, hi + 3);
  }
  if (hi - lo < minRows){ const c = Math.round((lo + hi) / 2); lo = c - Math.floor(minRows / 2); hi = lo + minRows; }
  return [lo, hi];
}
// 練這一句：只取那一句用到的音
function drillRange(k){
  const ns = ktv.melody && !ktv.solo ? ktv.melody.notes.filter(n => n.line === k) : [];
  if (!ns.length) return [ktv.laneLo, ktv.laneHi];
  return laneRangeOf(ns.map(n => n.midi + ktv.melShift), 0, 2, 8);
}
// 唱名的高低八度箭頭：以 mid 所在的那個八度為準。即時音高條的 mid 用整首歌的範圍，不用當下看到的範圍（畫面上下移動時同一格才不會一下「Si」一下「↓Si」）
function laneSolfOctInfo(mid, K){
  const octOf = m => Math.floor((m - K) / 12), midOct = octOf(Math.round(mid));
  return {
    octOf,
    midOct,
    format(m, baseSf){
      const diff = octOf(m) - midOct;
      return baseSf ? (diff > 0 ? '↑' : '↓').repeat(Math.min(2, Math.abs(diff))) + baseSf : '';
    }
  };
}
const laneSongMid = () => (ktv.laneLo + ktv.laneHi) / 2;
function pickLaneLabels(lo, hi, keyKnown, K, yOf, minY, maxY, minGap, rowH, gridRelFn, solfFn, noteNameFn){
  const octInfo = keyKnown ? laneSolfOctInfo(laneSongMid(), K) : null;
  const candidates = [];
  for (let m = lo; m <= hi; m++){
    const rel = gridRelFn(m);
    if (!MAJOR.includes(rel)) continue;
    const yy = yOf(m);
    if (yy < minY || yy > maxY) continue;
    const cRel = keyKnown ? rel : mod12(m);
    const prio = cRel === 0 ? 0 : cRel === 7 ? 1 : cRel === 4 ? 2 : 3;
    if (rowH < minGap * 0.45 && prio > 1) continue;
    else if (rowH < minGap * 0.9 && prio > 2) continue;
    const rawSf = solfFn(m, K);
    const sf = octInfo ? octInfo.format(m, rawSf) : rawSf;
    candidates.push({ m, rel, yy, prio, tonic: keyKnown && rel === 0, sf, name: noteNameFn(m) });
  }
  candidates.sort((a, b) => a.prio - b.prio || a.m - b.m);
  const picked = [];
  for (const c of candidates){
    if (picked.some(p => Math.abs(p.yy - c.yy) < minGap)) continue;
    picked.push(c);
  }
  return picked.sort((a, b) => a.m - b.m);
}
function syncKlineUI(){
  const on = !!ui.klineMode;
  const mb = $('mKline');
  if (mb) mb.textContent = on ? '台股 K 棒模式：開（點此切回原版）' : '台股 K 棒模式：關';
  const ch = $('klineChip');
  if (ch){
    ch.classList.toggle('on', on);
    ch.setAttribute('aria-pressed', on ? 'true' : 'false');
    ch.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" style="width:13px;height:13px"><path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>' + (on ? 'K棒：開' : 'K棒');
    ch.title = on ? '目前為台股 K 棒模式，點此切回原版音高條' : '開啟台股 K 棒模式（獨立彩蛋皮膚，隨時可切回原版）';
  }
  if ($('app')) $('app').classList.toggle('klineMode', on);
}
function toggleKlineMode(want){
  ui.klineMode = (want === undefined) ? !ui.klineMode : !!want;
  sset('sing-kline-mode', ui.klineMode);
  syncKlineUI();
  if (ui.state === 'review'){
    renderTeacher();
    ui.cardsKey = '';
    renderCards(ktv.live);
  }
  toast(ui.klineMode ? '已開啟台股 K 棒模式（點頂列「K棒」隨時切回原版）' : '已切回原版音高條', 2600, 'now');
  return ui.klineMode;
}
// ===== 音高條底部 KTV 歌詞列（drawLane／drawLaneKline 共用，單一來源） =====
// 歌詞固定不捲動（音高條照常捲）：目前這句靜止排在左邊，字形依 lyWordFrac 由左至右掃色，
// 跟歌詞頁／左欄／子母小窗／迷你列／吉他譜同一個時鐘 ltNow({micLag:false})、同一條換句規則 lyCurLine；
// 同列右側淡淡預告下一句；空檔 ≥ KTV_COUNTIN_GAP 秒後的句子開唱前 3 秒在句首前出現 ●●● → ●● → ● 倒數點。
const KTV_COUNTIN_GAP = 3;   // 使用者需求：長空檔（約 3 秒以上）後才出 KTV 倒數點
function _ktvBandTxt(k, wi, origTxt, hasWords, rmOn, rmSub){
  if (!rmOn) return [origTxt, ''];
  const rt = hasWords ? romajiWordText(k, wi, origTxt, false) : romajiLineText(k);
  return rmSub ? [origTxt, rt] : [rt || origTxt, origTxt];
}
function drawLaneKtvBand(g, o){
  const T = ktv.times; if (!T || !T.length || !ktv.lines) return;
  if (typeof lyFull === 'function' && lyFull()) return;   // 全部歌詞模式：時間不可信，音高條底部不畫「目前這句」
  const { W, H, padL, lyBand, dpr, font, small, fs, origFs, yb, ltLy, rmOn, rmSub, marks, MK, col, cx } = o;
  const bandTop = H - lyBand;
  g.textBaseline = 'bottom';
  const hits = ui.laneWordHits;
  const drill = ui.state === 'drill' && ktv.drill;
  let k = typeof lyCurLine === 'function' ? lyCurLine(ltLy) : ktv.i;
  if (k == null || k < 0) k = 0;   // 前奏：第一句先靜靜排好（未唱顏色）等倒數
  // 暫停／剛載入預覽：直接顯示使用者選的那一句（不讓預覽時間 T[i]-0.6 退回上一句）
  const previewOnly = !ktv.playing && !drill && ktv.i != null && ktv.i >= 0 && ktv.i < T.length;
  if (previewOnly) k = ktv.i;
  // KTV 提前預讀：這句最後一個字唱完就把下一句移到主位置（全尺寸、未唱顏色＋倒數點），讓你間奏中就看得到要唱的詞；
  // 其他畫面的「亮哪一句」規則不變，掃色仍由 lyWordFrac 在開唱那一刻才開始；鎖定循環區段時不預讀（播放會跳回）
  const loopLocked = !!(ktv.lyLoop && ktv.lyLoop.locked);
  if (!drill && !previewOnly && !loopLocked && ktv.hold == null && k + 1 < T.length && ltLy != null && ltLy >= T[k] && ltLy >= lySingEnd(k)) k = k + 1;
  if (k >= T.length) return;
  const dotR = Math.max(2.5*dpr, fs * 0.12), dotGap = dotR * 1.1, dotsW = 6 * dotR + 2 * dotGap;
  const gapBefore = q => q > 0 ? T[q] - lySingEnd(q - 1) : T[q];
  const countIn = q => {
    if (q < 0 || q >= T.length || ltLy == null || gapBefore(q) < KTV_COUNTIN_GAP) return 0;
    const left = T[q] - ltLy;
    return (left > 0 && left <= 3) ? Math.max(1, Math.min(3, Math.ceil(left))) : 0;
  };
  const drawDots = (n, xr, cy) => {   // 右緣貼著句首，由右往左排
    g.fillStyle = col.dots;
    for (let i = 0; i < n; i++){ g.beginPath(); g.arc(xr - dotR - i * (2*dotR + dotGap), cy, dotR, 0, Math.PI*2); g.fill(); }
  };
  const xMin = Math.round(padL + dotsW + 14*dpr), xMax = W - (dotsW + 14*dpr);   // 兩邊一樣寬，整句才會在正中間；左邊留給倒數點，出現消失都 0 位移
  // ---- 目前這句：靜態排版 ----
  const hasWords = !!(ktv.words && ktv.words[k] && ktv.words[k].length);
  const rawWs = hasWords ? ktv.words[k] : [[T[k], lineEnd(k) - T[k], String(ktv.lines[k] || '')]];
  const items = [];
  rawWs.forEach((w, wi) => {
    const origTxt = String(w[2] == null ? '' : w[2]).trim(); if (!origTxt) return;
    const [mainTxt, subTxt] = _ktvBandTxt(k, wi, origTxt, hasWords, rmOn, rmSub);
    if (mainTxt) items.push({ w, wi, mainTxt, subTxt, origTxt, rx: 0, tw: 0 });
  });
  const romajiMain = rmOn && !rmSub;
  const gapFor = (prev, cur, fsz) => {
    if (!prev || /^[,.;:!?'"’)\-]$/.test(cur)) return 0;
    if (/[A-Za-z0-9'’]$/.test(prev) && /^[A-Za-z0-9]/.test(cur)) return Math.max(5*dpr, fsz * 0.28);
    return romajiMain ? 5*dpr : 1*dpr;
  };
  const layout = fsz => {
    const f = '700 ' + fsz + 'px ' + font;
    let x = 0, prev = '';
    for (const it of items){ x += gapFor(prev, it.mainTxt, fsz); it.rx = x; it.tw = _laneMeasure(g, f, it.mainTxt); x += it.tw; prev = it.mainTxt; }
    return x;
  };
  const avail = Math.max(40*dpr, xMax - xMin);
  let lineFs = fs, totW = layout(fs);
  if (totW > avail){
    lineFs = Math.max(Math.round((small ? 11 : 14) * dpr), Math.floor(fs * avail / totW));
    totW = layout(lineFs);
  }
  // cx＝舞台中線（寬版跟按鈕排對齊）；再長的句子也不超出兩邊
  const centerAt = (w, mid) => Math.round(Math.max(xMin, Math.min(xMax - w, mid - w * 0.5)));
  const lineW = Math.min(totW, avail), x0 = centerAt(lineW, cx == null ? (xMin + xMax) * 0.5 : cx);
  const fr = items.map(it => lyWordFrac(k, hasWords ? it.wi : 0, ltLy));
  // 最小字級仍放不下的超長句：跟著掃色點平移，掃到的位置永遠看得到
  let pan = 0;
  if (totW > avail){
    let wx = 0;
    items.forEach((it, i) => { if (fr[i] >= 1) wx = it.rx + it.tw; else if (fr[i] > 0) wx = it.rx + it.tw * fr[i]; });
    pan = Math.max(0, Math.min(totW - avail, wx - avail * 0.6));
  }
  const mainFont = '700 ' + lineFs + 'px ' + font, subFont = '500 ' + origFs + 'px ' + font;
  const sil = lineSilent(k);
  if (sil) g.globalAlpha = 0.35;
  let subRight = -1e9;
  items.forEach((it, i) => {
    const xw = Math.round(x0 + it.rx - pan), f = fr[i];
    if (xw > W || xw + it.tw < padL) return;
    if (it.subTxt && it.subTxt !== it.mainTxt){
      const xo = Math.max(xw, subRight + 3*dpr);
      if (xo <= W){
        if (g.font !== subFont) g.font = subFont;
        g.fillStyle = (f > 0 && f < 1) ? col.subNow : col.sub;
        g.fillText(it.subTxt, Math.round(xo), Math.round(yb - lineFs - 4*dpr));
        subRight = xo + _laneMeasure(g, subFont, it.subTxt);
      }
    }
    if (g.font !== mainFont) g.font = mainFont;
    let sungC = col.sung;
    if (f > 0 && marks && hasWords){   // 唱過的字：綠／橘＝你唱得怎樣，沒評分的留白；正在唱的字評滿 0.3 秒就先上色，不用等唱完
      const mk = wordMk(k, it.wi), s = ktv.wstats[k] && ktv.wstats[k][it.wi];
      if (mk && (f >= 1 || s.n >= 18)) sungC = MK[mk];
    }
    if (f >= 1){ g.fillStyle = sungC; g.fillText(it.mainTxt, xw, yb); }
    else {
      g.fillStyle = col.unsung; g.fillText(it.mainTxt, xw, yb);
      if (f > 0){   // 字形本身由左至右掃色：同一個字畫兩次，第二次只露出已唱到的寬度
        g.save(); g.beginPath(); g.rect(xw, yb - lineFs * 1.35, it.tw * f, lineFs * 1.7); g.clip();
        g.fillStyle = sungC; g.fillText(it.mainTxt, xw, yb);
        g.restore();
      }
    }
    if (hits) hits.push({ x0: xw / dpr, x1: (xw + it.tw) / dpr, y0: bandTop / dpr, y1: (yb + 4*dpr) / dpr, t: Math.max(0, (hasWords ? it.w[0] : T[k]) + ktv.offset), k, text: it.origTxt });
  });
  g.globalAlpha = 1;
  const lineRight = x0 + totW - pan;
  if (!drill){ const n = countIn(k); if (n) drawDots(n, x0 - 8*dpr, yb - lineFs * 0.36); }
  if (sil){
    const lab = '影片沒唱這句', lf = '600 ' + (12*dpr) + 'px ' + font, lw = _laneMeasure(g, lf, lab);
    g.font = lf; g.fillStyle = '#f0b43c';
    if (lineRight + 10*dpr + lw <= xMax) g.fillText(lab, Math.round(lineRight + 10*dpr), yb);
    else g.fillText(lab, x0, Math.round(yb - lineFs - (rmOn ? origFs + 10*dpr : 6*dpr)));
    return;
  }
  // ---- 正下方：下一句小字預告 ----
  const nk = k + 1;
  if (drill || nk >= T.length || !ktv.lines[nk]) return;
  const nFs = Math.round((small ? 13 : 19) * dpr), nFont = '500 ' + nFs + 'px ' + font, nyb = Math.round(H - (small ? 5 : 9)*dpr);
  let nTxt = romajiMain ? (romajiLineText(nk) || String(ktv.lines[nk])) : String(ktv.lines[nk]);
  if (_laneMeasure(g, nFont, nTxt) > avail){
    const chars = [...nTxt];
    while (chars.length > 1 && _laneMeasure(g, nFont, chars.join('') + '…') > avail) chars.pop();
    nTxt = chars.join('') + '…';
  }
  const nw = _laneMeasure(g, nFont, nTxt), xt = centerAt(nw, x0 + lineW * 0.5);
  g.font = nFont; g.fillStyle = col.next; g.fillText(nTxt, xt, nyb);
  if (hits) hits.push({ x0: xt / dpr, x1: (xt + nw) / dpr, y0: (nyb - nFs * 1.4) / dpr, y1: H / dpr, t: Math.max(0, T[nk] + ktv.offset), k: nk, text: String(ktv.lines[nk]) });
}
function drawLaneKline(now){
  const cv = $('lane'); if (!cv || !cv.offsetParent) return;
  if (ui.state === 'singing' && ktv.paused) now = ktv.paused;
  const blindNow = !!(ui.state === 'drill' && ktv.drill && (ktv.drill.blind || (ktv.drill.onset && ktv.drill.onset.phase !== 'show')));
  const bc = $('blindCover'); if (bc){ const tx = blindNow ? (ktv.drill.onset ? '起音模式：' + (ktv.drill.onset.phase === 'tone' ? '先聽第一個音' : ktv.drill.onset.phase === 'wait' ? '心裡唱這個音（不出聲）…' : '唱！（唱完才看落點）') : '盲唱：這一輪不看線，唱完才揭曉') : ''; if (bc.hidden === blindNow) bc.hidden = !blindNow; if (bc.textContent !== tx) bc.textContent = tx; }
  const dpr = window.devicePixelRatio || 1, W = Math.round(cv.clientWidth*dpr), H = Math.round(cv.clientHeight*dpr);
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  // 隨主題切換看盤背景（深藍／暖黑／純黑）
  g.fillStyle = cssVar('--bg') || '#090b10';
  g.fillRect(0, 0, W, H);
  const d0 = ui.state === 'drill' ? ktv.drill : null;
  const [lo, hi] = d0 ? drillRange(d0.k) : [ktv.laneLo, ktv.laneHi], rows = Math.max(1, hi - lo + 1);
  const cssW = W / dpr, small = cssW < 560, lyOn = !!(ktv.times && !ktv.solo) && !(typeof lyFull === 'function' && lyFull());   // 全部歌詞模式底部不畫目前這句：不留空白帶
  const lyFs = (small ? 18 : 26) * dpr, lyBand = lyOn ? lyFs + 18*dpr : 0;
  const volBand = Math.round(Math.max(24*dpr, (H - lyBand) * 0.16));
  const topPad = (small ? 28 : 32) * dpr;
  const chartH = Math.max(40*dpr, H - lyBand - volBand - topPad);
  const rowH = chartH / rows;
  const y = m => topPad + (hi - m + 0.5) * rowH;
  const yC = m => y(Math.max(lo, Math.min(hi, m)));
  const padL = (small ? 50 : 66) * dpr, font = _getLaneFont();
  const d = ui.state === 'drill' ? ktv.drill : null;
  // 音高條、標準音與播放頭一律跟著「耳朵聽到的音樂」0ms 走；你的麥克風聲音會晚 ui.lat 才收到，所以只把你的線條／圓點往左移 ui.lat 對齊音樂時間（評分本身不變）
  const meLagK = (st.analyser && st.started && isFinite(ui.lat)) ? ui.lat : 0;
  let lt = ltNow({ micLag: false });
  let ltLy = lt;
  if (ui.state === 'ready' && !ktv.playing && (lt == null || lt < 0.25) && ktv.times && ktv.times.length){
    lt = ktv.times[Math.max(0, ktv.i)] - 0.6;
    ltLy = lt;
  } else if (ltLy == null){
    ltLy = lt;
  }
  let x, xLy, t0, t1, xNow;
  const span = small ? 4.5 : 6, pps = (W - padL) / span;
  if (d){ t0 = d.a - ktv.offset; t1 = d.b - ktv.offset + 0.1; x = T => padL + (T - t0) / (t1 - t0) * (W - padL - 8*dpr); xLy = x; xNow = lt != null ? x(lt) : padL; }
  else { xNow = padL + (W - padL) * 0.28; x = T => xNow + (T - (lt ?? 0)) * pps; xLy = T => xNow + (T - (ltLy ?? lt ?? 0)) * pps; t0 = (lt ?? 0) - span * 0.28; t1 = (lt ?? 0) + span * 0.72; }
  placeCue(d ? null : (small ? Math.max(padL/dpr + 64, Math.min(cssW - 64, xNow / dpr)) : xNow / dpr));

  // 橫向價位格線＋左側台股加權點數刻度
  const midiToIdx = m => Math.round(21000 + (m - lo) * 200);
  const stepM = rows > 14 ? 3 : 2;
  g.textBaseline = 'middle';
  for (let m = lo; m <= hi; m += stepM){
    const yy = y(m);
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1*dpr;
    g.beginPath(); g.moveTo(padL, yy); g.lineTo(W, yy); g.stroke();
    g.fillStyle = '#7e8ba6'; g.font = '600 ' + ((small ? 10 : 11.5)*dpr) + 'px ui-monospace,Consolas,' + font;
    g.fillText(midiToIdx(m).toLocaleString(), 6*dpr, yy);
  }
  // 縱向每 1 秒時間格線
  g.strokeStyle = 'rgba(255,255,255,.045)'; g.lineWidth = 1*dpr;
  for (let ts = Math.ceil(t0); ts <= Math.floor(t1); ts++){
    const xt = x(ts);
    if (xt > padL && xt < W){ g.beginPath(); g.moveTo(xt, topPad); g.lineTo(xt, H - lyBand); g.stroke(); }
  }
  // 成交量分隔線
  const volTop = H - lyBand - volBand;
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1*dpr;
  g.beginPath(); g.moveTo(padL, volTop); g.lineTo(W, volTop); g.stroke();
  g.fillStyle = '#606d85'; g.font = '600 ' + (10*dpr) + 'px ui-monospace,Consolas,' + font;
  g.fillText('VOL', 8*dpr, volTop + 12*dpr);

  // 1. 原唱標準音退居背景：淡藍「合理價位支撐帶」＋金色 MA5 均線＋歌詞（主角讓給你唱的 K 棒！）
  const refShown = !!(ktv.melody && !ktv.solo && Array.isArray(ktv.melody.notes) && ktv.melody.notes.length);
  const maPts = [];
  g.save(); g.beginPath(); g.rect(padL, 0, W - padL, H); g.clip();
  if (refShown && lt != null){
    const ns = ktv.melody.notes, words = laneWords();
    const tolBand = Math.max(8*dpr, (st.tol / 100) * rowH * 2);
    // 歌詞貼在合理價位帶上方（開拼音時主字顯示拼音，緊貼上方加原台語／日語小字）
    const drawWord = (n, x0, yy, isNow) => {
      const cell = ktv.words && ktv.words[n.line] && ktv.words[n.line][n.word], origW = cell ? String(cell[2]).trim() : '';
      if (!origW) return;
      const rmOnK = typeof romajiActive === 'function' && romajiActive();
      const wordTxt = rmOnK ? (romajiWordText(n.line, n.word, origW, false) || origW) : origW;
      const wfs = Math.round(Math.max(12, Math.min(18, rowH/dpr * 0.62)) * dpr);
      const origWfs = Math.round(Math.max(10, Math.min(13, wfs / dpr * 0.74)) * dpr);
      const hasOrig = rmOnK && wordTxt !== origW;
      const minY = topPad + wfs + (hasOrig ? origWfs + 2*dpr : 0);
      const baseY = Math.max(minY, yy - tolBand/2 - 3*dpr);
      g.textBaseline = 'bottom';
      if (hasOrig){
        g.font = '500 ' + origWfs + 'px ' + font;
        g.fillStyle = isNow ? 'rgba(232,240,255,.92)' : 'rgba(176,192,218,.78)';
        g.fillText(origW, x0, baseY - wfs - 2*dpr);
      }
      g.font = (isNow ? '800 ' : '600 ') + wfs + 'px ' + font;
      g.fillStyle = isNow ? '#fff7d6' : '#a8b7d4';
      g.fillText(wordTxt, x0, baseY);
    };
    for (const gp of words.gaps) if (gp.t + gp.d >= t0 && gp.t <= t1 && !lineSilent(gp.line)) drawWord(gp, x(gp.t), yC(gp.midi + ktv.melShift), lt >= gp.t && lt < gp.t + gp.d);   // 沒有音條的字也要看得到
    let prevW = null;
    for (let i = 0; i < ns.length; i++){
      const n = ns[i];
      if (words.hide.has(n)) continue;
      const wkey = n.line + ':' + n.word, firstOfWord = wkey !== prevW; prevW = wkey;
      const m = n.midi + ktv.melShift;
      if (n.t + n.d < t0 - 1.5 || n.t > t1 + 1.5) continue;
      maPts.push({ x: x(n.t + n.d / 2), m });
      if (n.t + n.d < t0 || n.t > t1) continue;
      const x0 = x(n.t), w = Math.max(4*dpr, x(n.t + n.d) - x0 - 2*dpr), yy = yC(m);
      const isNow = lt >= n.t && lt < n.t + n.d;
      // 淡雅支撐／合理價位帶
      g.fillStyle = isNow ? 'rgba(245,197,66,.20)' : (n.conf === 'high' ? 'rgba(125,156,255,.14)' : 'rgba(159,176,204,.07)');
      if (g.roundRect){ g.beginPath(); g.roundRect(x0, yy - tolBand/2, w, tolBand, 3*dpr); g.fill(); }
      else g.fillRect(x0, yy - tolBand/2, w, tolBand);
      g.strokeStyle = isNow ? 'rgba(245,197,66,.65)' : (n.conf === 'high' ? 'rgba(125,156,255,.32)' : 'rgba(159,176,204,.20)');
      g.lineWidth = 1*dpr;
      if (n.conf !== 'high') g.setLineDash([4*dpr, 3*dpr]);
      g.stroke();
      g.setLineDash([]);
      if (firstOfWord && !words.off.has(n)) drawWord(n, x0, yy, isNow);
    }
    // 金色 MA5 均線穿過原唱標準音
    if (maPts.length >= 2){
      g.strokeStyle = 'rgba(245,197,66,.72)'; g.lineWidth = 1.8*dpr; g.beginPath();
      for (let i = 0; i < maPts.length; i++){
        let sum = 0, cnt = 0;
        for (let j = Math.max(0, i - 4); j <= i; j++){ sum += maPts[j].m; cnt++; }
        const ym = yC(sum / cnt);
        if (i === 0) g.moveTo(maPts[i].x, ym); else g.lineTo(maPts[i].x, ym);
      }
      g.stroke();
    }
  }

  // 2. 主角：把「你唱的音調」每 0.22 秒即時長成一根真實台股 K 棒（含上下影線、成交量、漲停鎖死／跌停！）
  const UP = '#ff4d4f', DN = '#22c55e', FLAT = '#f0b43c';
  const BUCKET_MS = 220;
  const userBuckets = new Map();
  const srcPts = d ? (d.curPts || []) : (ktv.pts || []);
  for (let k = 0; k < srcPts.length; k++){
    const pt = srcPts[k];
    if (!pt || pt.m == null || !isFinite(pt.m)) continue;
    const key = d ? Math.floor((pt.lt || 0) / 0.22) : Math.floor((pt.t || 0) / BUCKET_MS);
    let b = userBuckets.get(key);
    if (!b){
      b = { key, t0: pt.t, t1: pt.t, lt0: pt.lt, lt1: pt.lt, o: pt.m, c: pt.m, hi: pt.m, lo: pt.m, n: 0, good: 0, bad: 0, lowBad: 0 };
      userBuckets.set(key, b);
    }
    b.t1 = pt.t; b.lt1 = pt.lt; b.c = pt.m;
    if (pt.m > b.hi) b.hi = pt.m;
    if (pt.m < b.lo) b.lo = pt.m;
    b.n++;
    if (pt.cls === 'good') b.good++;
    else if (pt.cls === 'bad'){
      b.bad++;
      if (pt.tgt != null && pt.m < pt.tgt - 0.5) b.lowBad++;
    }
  }
  const myCandles = Array.from(userBuckets.values()).sort((a, b) => a.key - b.key);
  let lastBadgeX = -1e9, streakGood = 0;
  const barW = Math.max(7*dpr, Math.min(22*dpr, (BUCKET_MS / 1000) * pps * 0.72));
  for (let i = 0; i < myCandles.length; i++){
    const cd = myCandles[i];
    const cx = d ? x(((cd.lt0 || 0) + (cd.lt1 || 0)) / 2) : (xNow - ((now - (cd.t0 + cd.t1) / 2) / 1000 + meLagK) * pps);
    if (cx + barW < padL || cx - barW > W) continue;
    const prev = i > 0 ? myCandles[i - 1] : null;
    const openM = (prev && ((d ? (cd.lt0 - prev.lt1 < 0.35) : (cd.t0 - prev.t1 < 350)))) ? prev.c : cd.o;
    const closeM = cd.c;
    const hiM = Math.max(cd.hi, openM, closeM);
    const loM = Math.min(cd.lo, openM, closeM);
    const diff = closeM - openM;
    const goodFrac = cd.n ? cd.good / cd.n : 0;
    const badFrac = cd.n ? cd.bad / cd.n : 0;
    if (goodFrac >= 0.7) streakGood++; else streakGood = 0;

    // 漲停鎖死（連續站穩在音上）／跌停（大走音或殺低超過半音）／平盤（收盤持平 ±0.16 半音內）
    const limitUp = (goodFrac >= 0.75 && streakGood >= 2);
    const limitDown = (badFrac >= 0.65 && (diff < -0.25 || cd.lowBad >= Math.max(1, cd.n * 0.5)));
    const isFlat = !limitUp && !limitDown && Math.abs(diff) < 0.16;
    const col = limitUp ? '#ff3b3f' : limitDown ? '#16a34a' : (isFlat ? FLAT : (diff > 0 ? UP : DN));
    const isLiveBar = (i === myCandles.length - 1) && !d && (now - cd.t1 < 350);

    const yHi = yC(hiM), yLo = yC(loM), yO = yC(openM), yCl = yC(closeM);
    const topY = Math.min(yO, yCl), botY = Math.max(yO, yCl), bodyH = isFlat ? Math.max(2.5*dpr, botY - topY) : Math.max(4*dpr, botY - topY);

    // 漲停／跌停外光暈
    if (limitUp || limitDown){
      g.save();
      g.shadowColor = limitUp ? '#ff3b3f' : '#22c55e';
      g.shadowBlur = 12*dpr;
      g.fillStyle = col;
      if (g.roundRect){ g.beginPath(); g.roundRect(cx - barW/2, topY, barW, bodyH, 2*dpr); g.fill(); }
      else g.fillRect(cx - barW/2, topY, barW, bodyH);
      g.restore();
    }

    // 上下影線（音抖動／轉音甩尾直接現形）
    g.strokeStyle = col; g.lineWidth = (isLiveBar ? 2.4 : 1.6) * dpr;
    g.beginPath(); g.moveTo(cx, yHi); g.lineTo(cx, yLo); g.stroke();

    // K 棒實體
    g.fillStyle = col;
    g.globalAlpha = isLiveBar ? 1 : 0.92;
    if (g.roundRect){ g.beginPath(); g.roundRect(cx - barW/2, topY, barW, bodyH, 2*dpr); g.fill(); }
    else g.fillRect(cx - barW/2, topY, barW, bodyH);
    if (isLiveBar || limitUp || limitDown){
      g.strokeStyle = limitUp ? '#ffd6d6' : limitDown ? '#bbf7d0' : '#ffffff';
      g.lineWidth = 1.5*dpr;
      g.strokeRect(cx - barW/2, topY, barW, bodyH);
    }
    g.globalAlpha = 1;

    // 漲停／跌停小標籤（防重疊，至少間隔 54px）
    if ((limitUp || limitDown) && cx - lastBadgeX > 54*dpr){
      lastBadgeX = cx;
      const tag = limitUp ? '漲停' : '跌停';
      g.font = '800 ' + (10*dpr) + 'px ' + font;
      const tw = g.measureText(tag).width + 8*dpr, th = 15*dpr;
      const ty = limitUp ? Math.max(topPad + 2*dpr, yHi - th - 4*dpr) : Math.min(volTop - th - 2*dpr, yLo + 4*dpr);
      g.fillStyle = limitUp ? '#e11d48' : '#15803d';
      if (g.roundRect){ g.beginPath(); g.roundRect(cx - tw/2, ty, tw, th, 4*dpr); g.fill(); }
      else g.fillRect(cx - tw/2, ty, tw, th);
      g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
      g.fillText(tag, cx - tw/2 + 4*dpr, ty + th/2);
    }

    // 底部你的即時成交量柱（大聲唱爆量！）
    const volRatio = Math.min(1, 0.22 + (cd.n / 8) * 0.45 + (isLiveBar && st.rms ? Math.min(0.55, st.rms * 4.5) : 0) + (limitUp || limitDown ? 0.25 : 0));
    const vh = Math.max(4*dpr, (volBand - 6*dpr) * volRatio);
    g.fillStyle = col; g.globalAlpha = isLiveBar ? 0.92 : 0.55;
    g.fillRect(cx - barW * 0.42, H - lyBand - vh - 2*dpr, barW * 0.84, vh);
    g.globalAlpha = 1;
  }

  // 底部 KTV 歌詞列：靜態整句＋字形逐字掃色（與 drawLane 共用 drawLaneKtvBand；拼音開啟時主位羅馬拼音、上方極淡原歌詞）
  ui.laneWordHits = [];
  if (ktv.times && lt != null && !ktv.solo){
    const rmOn = typeof romajiActive === 'function' && romajiActive();
    const rmSub = rmOn && typeof romajiIsSubMode === 'function' && romajiIsSubMode();
    drawLaneKtvBand(g, { W, H, padL, lyBand, dpr, font, small, fs: rmOn ? Math.round(lyFs * 0.88) : lyFs, origFs: Math.round((small ? 10.5 : 11.5) * dpr),
      yb: Math.round(H - 10*dpr), ltLy: ltLy ?? lt, rmOn, rmSub, marks: ui.state === 'singing' || ui.state === 'drill' || (ui.state === 'ready' && st.started),
      MK: {good: '#3ccf8a', warn: '#f0b43c', bad: '#ff7466'},
      col: { bg: 'rgba(9,11,16,.94)', bgAlpha: 1, sung: '#ffffff', unsung: 'rgba(214,224,244,.5)', next: 'rgba(176,192,218,.5)', sub: 'rgba(176,192,218,.72)', subNow: 'rgba(232,240,255,.92)', dots: '#f5c542' } });
  }
  g.restore();

  // 現在時間十字游標線
  g.strokeStyle = 'rgba(245,197,66,.50)'; g.lineWidth = 1*dpr; g.setLineDash([4*dpr, 4*dpr]);
  g.beginPath(); g.moveTo(xNow, topPad); g.lineTo(xNow, H - lyBand); g.stroke(); g.setLineDash([]);

  // 當下音高圓點（跟最新一根盤中 K 棒連動；超出譜外時貼邊畫空心圈提醒）
  if (st.analyser){
    const last = ktv.pts[ktv.pts.length - 1];
    if (last && last.m != null && now - last.t < 150){
      const yy = yC(last.m);
      const xMeK = d ? (lt != null ? x(lt - meLagK) : xNow) : xNow - meLagK * pps;
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(xMeK, yy, 5.5*dpr, 0, Math.PI*2); g.fill();
      g.strokeStyle = '#f5c542'; g.lineWidth = 2*dpr; g.stroke();
      if (last.m > hi + 0.5 || last.m < lo - 0.5){
        g.strokeStyle = '#f5c542'; g.lineWidth = 2*dpr;
        g.beginPath(); g.arc(xMeK + 15*dpr, Math.max(topPad + 8*dpr, Math.min(volTop - 8*dpr, yy)), 6*dpr, 0, Math.PI*2); g.stroke();
      }
    }
  }

  // 右上角「台股練唱加權指數」看盤 HUD
  let goodN = 0, totN = 0;
  for (let k = Math.max(0, ktv.pts.length - 180); k < ktv.pts.length; k++){
    const c = ktv.pts[k] && ktv.pts[k].cls;
    if (c === 'good'){ goodN++; totN++; }
    else if (c === 'warn' || c === 'bad' || c === 'slide'){ totN++; }
  }
  const acc = totN >= 5 ? (goodN / totN) : 0.60;
  const delta = Math.round((acc - 0.60) * 1600);
  const idxVal = 22500 + delta;
  const pctChg = (delta / 22500 * 100);
  const isFlatHud = totN >= 5 && Math.abs(pctChg) < 0.55;
  const up = delta > 0;
  const status = totN < 5 ? '開盤觀望中' : acc >= 0.85 ? '漲停鎖死 🔥' : acc >= 0.70 ? '站穩均線' : isFlatHud ? '平盤整理 ━' : acc >= 0.50 ? '區間洗盤' : '跌破季線 ⚠';
  const hudTxt = '練唱加權 ' + idxVal.toLocaleString() + ' ' + (isFlatHud ? '━ 0' : ((up ? '▲+' : '▼') + delta)) + ' (' + (up ? '+' : '') + pctChg.toFixed(2) + '%) · ' + status;
  g.font = '700 ' + ((small ? 11 : 12.5)*dpr) + 'px ui-monospace,Consolas,' + font;
  const hw = g.measureText(hudTxt).width + 18*dpr, hh = 24*dpr;
  const hx = W - hw - 8*dpr, hy = 5*dpr;
  g.fillStyle = 'rgba(13,16,24,.88)';
  if (g.roundRect){ g.beginPath(); g.roundRect(hx, hy, hw, hh, 6*dpr); g.fill(); } else g.fillRect(hx, hy, hw, hh);
  g.strokeStyle = isFlatHud ? 'rgba(245,197,66,.55)' : (up ? 'rgba(255,77,79,.55)' : 'rgba(34,197,94,.55)'); g.lineWidth = 1*dpr;
  if (g.roundRect){ g.beginPath(); g.roundRect(hx, hy, hw, hh, 6*dpr); g.stroke(); } else g.strokeRect(hx, hy, hw, hh);
  g.fillStyle = isFlatHud ? '#f5c542' : (up ? '#ff6b6d' : '#4ade80');
  g.textBaseline = 'middle';
  g.fillText(hudTxt, hx + 9*dpr, hy + hh/2);
  // 左上角均線圖例
  if (!small){
    g.font = '600 ' + (11*dpr) + 'px ui-monospace,Consolas,' + font;
    g.fillStyle = '#f5c542'; g.fillText('MA5', padL + 8*dpr, hy + hh/2);
    g.fillStyle = '#ff6b6d'; g.fillText('■ 紅K漲', padL + 42*dpr, hy + hh/2);
    g.fillStyle = '#f5c542'; g.fillText('━ 平盤', padL + 96*dpr, hy + hh/2);
    g.fillStyle = '#4ade80'; g.fillText('■ 綠K跌', padL + 146*dpr, hy + hh/2);
  }
}
let _laneFontCache = '';
function _getLaneFont(){
  if (!_laneFontCache) _laneFontCache = cssVar('--font') || 'system-ui,sans-serif';
  return _laneFontCache;
}
const _laneTWCache = new Map();
function _laneMeasure(g, fontStr, txt){
  if (!txt) return 0;
  const k = fontStr + '\u0001' + txt;
  let w = _laneTWCache.get(k);
  if (w !== undefined) return w;
  if (g.font !== fontStr) g.font = fontStr;
  w = g.measureText(txt).width;
  if (_laneTWCache.size > 1500) _laneTWCache.clear();
  _laneTWCache.set(k, w);
  return w;
}
const _laneSize = { w: 0, h: 0, wired: false };
function _measureLane(cv, w, h){
  _laneSize.w = w; _laneSize.h = h;
  // 寬版：大歌詞跟下面那排按鈕對齊同一條中線（整個舞台的正中間），其他版面就在音高條正中間
  const wide = $('app').classList.contains('singStage'), s = wide && $('listenStage').getBoundingClientRect();
  _laneSize.cx = wide ? s.left + s.width / 2 - cv.getBoundingClientRect().left : null;
}
function _getLaneCssSize(cv){
  if (!_laneSize.wired && cv){
    _laneSize.wired = true;
    _measureLane(cv, cv.clientWidth || 0, cv.clientHeight || 0);
    if (typeof ResizeObserver !== 'undefined'){
      try {
        new ResizeObserver(entries => {
          for (const e of entries){
            const cr = e.contentRect;
            if (cr && cr.width > 0 && cr.height > 0) _measureLane(cv, cr.width, cr.height);
          }
        }).observe(cv);
      } catch(e){}
    }
    window.addEventListener('resize', () => _measureLane(cv, cv.clientWidth || 0, cv.clientHeight || 0));
  }
  if (!_laneSize.w || !_laneSize.h){
    _laneSize.w = cv.clientWidth || 0;
    _laneSize.h = cv.clientHeight || 0;
  }
  return _laneSize;
}
const _pianoCache = { cv: null, ctx: null, key: '' };
const _hitSrcBuf = [], HIT_INK = [['ok', '104,222,164', .44], ['off', '255,152,82', .46]];   // 音條上唱準／唱偏的顏色：半透明疊在音條上，你的亮線畫在上面才跳得出來
const _nowGlowCache = { key: '', grd: null };
// 音高條顯示範圍：跟著「畫面前後要唱的音＋你正在唱的音」平滑擴展／收縮。
// 動態鎖定 14～22 半音，讓每半音保底 16～26px 呼吸高度；離主音域一個八度以上或孤立離群虛線音不拉範圍（改用柔和 ▲▼ 提示）。
const LANE_VIEW = { past: 6, ahead: 9, maxSpan: 21, minRows: 11, pad: 1, w: 6, shrinkHold: 2500, shrinkMin: 4, grow: 0 };   // 12-23 整首模擬：留 1 格不多擴，晃動次數差不多、音大一成；把前後看的秒數縮短會多晃 5 倍，不要改
function laneCore(){
  const mel = ktv.melody && !ktv.solo ? ktv.melody : null, sh = ktv.melShift || 0;
  const key = (mel ? 'm' + mel.notes.length : 'n') + '|' + sh + '|' + ktv.laneLo + '|' + ktv.laneHi;
  const c = ktv._laneCore;
  if (c && c.key === key && c.mel === mel) return c;
  let lo = ktv.laneLo, hi = ktv.laneHi;
  if (mel && Array.isArray(mel.notes) && mel.notes.length){
    const v = mel.notes.map(n => n.midi + sh).filter(m => typeof m === 'number' && isFinite(m)).sort((a, b) => a - b);
    if (v.length){ const q = f => v[Math.round(f * (v.length - 1))]; lo = q(0.05); hi = q(0.95); }
  }
  return (ktv._laneCore = { key, mel, lo, hi });
}
// 效能（12-18）：音高條每一幀都要找「畫面附近的音」，以前每次把整首（最多 700 多個音）從頭掃 3 遍。
// 音符載入時就依開始時間排好、之後不再改時間，所以先算一次「到第 i 個音為止最晚的結束時間」，
// 用二分搜尋找出時間窗 [a, b] 可能碰到的那一段 [i0, i1)：前面的音一定在 a 之前就結束、後面的一定在 b 之後才開始，
// 原本的條件（n.t + n.d < a || n.t > b 就跳過）照樣在迴圈裡判斷，所以畫出來完全一樣。資料沒排好就退回整段掃。
const _noteWinCache = new WeakMap();
function _noteWinIdx(ns){
  const len = ns.length;
  let c = _noteWinCache.get(ns);
  if (c && c.len === len && c.first === ns[0] && c.last === ns[len - 1]) return c;
  const endMax = new Float64Array(len);
  let ok = true, mx = -Infinity, prevT = -Infinity;
  for (let i = 0; i < len; i++){
    const n = ns[i];
    if (!n || typeof n.t !== 'number' || typeof n.d !== 'number' || !isFinite(n.t) || !isFinite(n.d) || n.t < prevT){ ok = false; break; }
    prevT = n.t;
    const e = n.t + n.d; if (e > mx) mx = e;
    endMax[i] = mx;
  }
  c = { len, first: ns[0], last: ns[len - 1], ok, endMax };
  _noteWinCache.set(ns, c);
  return c;
}
function noteWin(ns, a, b){
  const len = ns ? ns.length : 0;
  if (!len) return [0, 0];
  const c = _noteWinIdx(ns);
  if (!c.ok || !isFinite(a) || !isFinite(b)) return [0, len];
  let lo = 0, hi = len;
  while (lo < hi){ const mid = (lo + hi) >> 1; if (c.endMax[mid] >= a) hi = mid; else lo = mid + 1; }
  const i0 = lo;
  hi = len;
  while (lo < hi){ const mid = (lo + hi) >> 1; if (ns[mid].t > b) hi = mid; else lo = mid + 1; }
  return [i0, lo];
}
function laneNeed(lt, now){
  const P = LANE_VIEW, core = laneCore(), okLo = core.lo - 12, okHi = core.hi + 12;
  let ms = [], near = [];
  const soft = [], mel = core.mel;
  if (mel && lt != null){
    const sh = ktv.melShift || 0, a = lt - P.past, b = lt + P.ahead;
    const [w0, w1] = noteWin(mel.notes, a, b);
    for (let wi = w0; wi < w1; wi++){
      const n = mel.notes[wi];
      if (!n || n.t + n.d < a || n.t > b) continue;
      const m = n.midi + sh;
      if (typeof m !== 'number' || !isFinite(m) || m <= okLo || m >= okHi) continue;   // 離主音域一個八度（含）以上：不拉範圍
      ms.push(m); if (n.t + n.d >= lt - 1.5 && n.t <= lt + 4.6) near.push(m);   // near＝畫面上看得到的這一段（現在線右邊約 4.3 秒）
      if (n.conf !== 'high') soft.push(m);
    }
    if (ms.length >= 3 && soft.length){   // 這一段裡孤零零的離群虛線音（不確定、離中位數 9 半音以上、同一側只有它）不拉範圍；實線音一律要看得到
      const s = ms.slice().sort((x, y) => x - y), med = s[s.length >> 1];
      const up = s.filter(m => m > med + 9), dn = s.filter(m => m < med - 9);
      if (up.length === 1 && soft.includes(up[0])){ ms = ms.filter(m => m !== up[0]); near = near.filter(m => m !== up[0]); }
      if (dn.length === 1 && soft.includes(dn[0])){ ms = ms.filter(m => m !== dn[0]); near = near.filter(m => m !== dn[0]); }
    }
  } else {   // 沒有標準音：至少保留這首的預設範圍
    ms.push(ktv.laneLo + P.pad, ktv.laneHi - P.pad);
  }
  let voice = null;
  const pts = ktv.pts;   // 你正在唱的音：最近 0.6 秒、至少 3 點的中位數（單一抖動不算）
  if (pts && pts.length && now != null){
    const vs = [];
    for (let i = pts.length - 1; i >= 0 && vs.length < 48; i--){
      const p = pts[i]; if (!p || now - p.t > 600) break;
      if (p.m != null && isFinite(p.m)) vs.push(p.m);
    }
    if (vs.length >= 3){
      vs.sort((x, y) => x - y); const vm = vs[vs.length >> 1];
      if (vm > okLo && vm < okHi){ ms.push(vm); near.push(vm); voice = vm; }
    }
  }
  if (!ms.length) return null;
  let lo = Math.floor(Math.min(...ms)) - P.pad, hi = Math.ceil(Math.max(...ms)) + P.pad, nearR = null;
  if (hi - lo > P.maxSpan){   // 太寬：以「現在前後」要唱的為中心切 2 個八度
    const src = near.length ? near : ms;
    const nl = Math.floor(Math.min(...src)) - P.pad, nh = Math.ceil(Math.max(...src)) + P.pad;
    nearR = [nl, nh];   // laneView 只在現在前後的音跑出畫面時才挪
    const c = (nl + nh) / 2;
    lo = Math.round(c - P.maxSpan / 2); hi = lo + P.maxSpan;
    if (nh - nl <= P.maxSpan){ if (nl < lo){ lo = nl; hi = lo + P.maxSpan; } if (nh > hi){ hi = nh; lo = hi - P.maxSpan; } }
  }
  if (hi - lo < P.minRows){ const c = Math.round((lo + hi) / 2); lo = c - Math.floor(P.minRows / 2); hi = lo + P.minRows; }
  return [lo, hi, nearR, voice];
}
// 平滑：要擴大立刻開始（多留 1 格）；用跟滾輪同一種彈簧慢慢起步、慢慢停（約 0.7 秒），途中換目標也接得順，不會一變就衝出去像卡一下；要縮小得持續 2.5 秒、而且至少縮 4 格才縮，避免一直跳
function laneView(lt, now){
  const P = LANE_VIEW;
  let lv = ktv.laneView;
  const need = laneNeed(lt, now);
  if (!lv || lv.lo == null){
    let [a, b] = need || [Math.floor(laneCore().lo) - P.pad, Math.ceil(laneCore().hi) + P.pad];
    if (b - a > P.maxSpan){ const c = (a + b) / 2; a = Math.round(c - P.maxSpan / 2); b = a + P.maxSpan; }
    if (b - a < P.minRows){ const c = Math.round((a + b) / 2); a = c - Math.floor(P.minRows / 2); b = a + P.minRows; }
    lv = ktv.laneView = { lo: a, hi: b, tLo: a, tHi: b, sLo: 0, sHi: 0, last: now };
    return [a, b];
  }
  if (need && need[2]){   // 已到 2 個八度上限：現在前後的音還在畫面裡就不動，跑出去才挪最少的格數（不來回滑）
    const [nl, nh] = need[2], span = Math.max(P.minRows, Math.min(P.maxSpan, lv.tHi - lv.tLo));
    let tl = lv.tLo, th = lv.tLo + span;
    if (span < P.maxSpan){ tl = need[0]; th = need[1]; }   // 原本比較窄：直接展開到需要的 2 個八度
    else { if (nh > th){ th = nh; tl = th - span; } if (nl < tl){ tl = nl; th = tl + span; } }
    lv.tLo = tl; lv.tHi = th; lv.sLo = lv.sHi = 0;
  } else if (need){
    const [nl, nh] = need;
    if (nl < lv.tLo){ lv.tLo = lv.tHi - (nl - P.grow) <= P.maxSpan ? nl - P.grow : nl; lv.sLo = 0; }
    else if (nl >= lv.tLo + P.shrinkMin){ if (!lv.sLo) lv.sLo = now; else if (now - lv.sLo > P.shrinkHold){ lv.tLo = nl; lv.sLo = 0; } }
    else lv.sLo = 0;
    if (nh > lv.tHi){ lv.tHi = (nh + P.grow) - lv.tLo <= P.maxSpan ? nh + P.grow : nh; lv.sHi = 0; }
    else if (nh <= lv.tHi - P.shrinkMin){ if (!lv.sHi) lv.sHi = now; else if (now - lv.sHi > P.shrinkHold){ lv.tHi = nh; lv.sHi = 0; } }
    else lv.sHi = 0;
    if (lv.tHi - lv.tLo > P.maxSpan){   // 一邊擴大讓總寬超過上限：另一邊直接收到需要的位置
      if (nh >= lv.tHi) lv.tLo = Math.max(lv.tLo, Math.min(nl, lv.tHi - P.maxSpan));
      if (lv.tHi - lv.tLo > P.maxSpan) lv.tHi = Math.min(lv.tHi, Math.max(nh, lv.tLo + P.maxSpan));
      if (lv.tHi - lv.tLo > P.maxSpan) lv.tLo = lv.tHi - P.maxSpan;
    }
  }
  if (need && need[3] != null){   // 你正在唱的音一定要在畫面裡（上下各留 1 格）
    const vm = need[3];
    if (vm + 1 > lv.tHi){ lv.tHi = Math.ceil(vm) + 1 + P.grow; if (lv.tHi - lv.tLo > P.maxSpan) lv.tLo = lv.tHi - P.maxSpan; lv.sHi = 0; }
    if (vm - 1 < lv.tLo){ lv.tLo = Math.floor(vm) - 1 - P.grow; if (lv.tHi - lv.tLo > P.maxSpan) lv.tHi = lv.tLo + P.maxSpan; lv.sLo = 0; }
  }
  if (lv.tHi - lv.tLo > P.maxSpan){   // 保險：無論哪條路都不超過 2 個八度（以這次需要的範圍為中心）
    const c = need ? (need[0] + need[1]) / 2 : (lv.tLo + lv.tHi) / 2;
    lv.tLo = Math.round(c - P.maxSpan / 2); lv.tHi = lv.tLo + P.maxSpan;
  }
  const dt = Math.min(0.25, Math.max(0, ((now || 0) - (lv.last || 0)) / 1000)); lv.last = now;
  const ex = Math.exp(-P.w * dt);
  for (const [at, to, sp] of [['lo', 'tLo', 'vLo'], ['hi', 'tHi', 'vHi']]){
    const v = lv[sp] || 0, e = lv[at] - lv[to], a = v + P.w * e;
    lv[at] = lv[to] + (e + a * dt) * ex; lv[sp] = (v - P.w * a * dt) * ex;
    if (Math.abs(lv[at] - lv[to]) < 0.005 && Math.abs(lv[sp]) < 0.02){ lv[at] = lv[to]; lv[sp] = 0; }
  }
  return [lv.lo, lv.hi];
}

let _lanePal = null;   // 每格都要用：只在換主題時重讀 CSS 變數
// 音條的亮度漸層只跟畫布寬、播放線位置、主題有關：算一次存起來，不必每一格重建
const _barGradCache = { key: '', fill: null, edge: null };
function _laneBarGrad(g, th, x0, xNow, x1, flat){
  const key = [th.theme, x0, Math.round(xNow), x1, flat ? 1 : 0].join('|');
  if (_barGradCache.key !== key){
    const at = x => Math.max(0, Math.min(1, (x - x0) / Math.max(1, x1 - x0))), n = at(xNow), w = 0.012;
    const mk = ([rgb, near, far, past]) => {
      const c = a => 'rgba(' + rgb + ',' + a + ')', grd = g.createLinearGradient(x0, 0, x1, 0);
      if (flat){ grd.addColorStop(0, c(near)); grd.addColorStop(1, c(near)); }   // 單句練習：整句同時看，不分前後
      else {
        grd.addColorStop(0, c(past)); grd.addColorStop(Math.max(0, n - w), c(past));
        grd.addColorStop(Math.min(1, n + w), c(near)); grd.addColorStop(Math.min(1, n + (1 - n) * .35), c(near)); grd.addColorStop(1, c(far));
      }
      return grd;
    };
    _barGradCache.key = key; _barGradCache.fill = mk(th.bar.fill); _barGradCache.edge = mk(th.bar.edge);
  }
  return _barGradCache;
}
function _laneThemePalette(){
  const theme = document.documentElement.dataset.theme || 'oled';
  if (!_lanePal || _lanePal.theme !== theme) _lanePal = _readLanePalette(theme);
  return _lanePal;
}
function _readLanePalette(theme){
  const bg = cssVar('--bg') || (theme === 'midnight' ? '#0a0f1a' : theme === 'warm' ? '#0d0c0a' : '#08090b');
  const panel = cssVar('--panel') || (theme === 'midnight' ? '#111827' : theme === 'warm' ? '#151310' : '#101116');
  if (theme === 'midnight'){
    return { theme, bg, panel, bar: { fill: ['112,132,196', .36, .22, .10], edge: ['178,194,240', .52, .30, .16] }, w0: '#162033', w1: '#23314c', b0: '#090e1a', b1: '#141e32', b2: '#070b14', blackRow: 'rgba(6,10,20,.34)' };
  }
  if (theme === 'warm'){
    return { theme, bg, panel, bar: { fill: ['232,206,166', .24, .14, .08], edge: ['246,230,204', .40, .23, .13] }, w0: '#1c1915', w1: '#2a251f', b0: '#0c0a08', b1: '#181410', b2: '#090806', blackRow: 'rgba(0,0,0,.28)' };
  }
  return { theme, bg, panel, bar: { fill: ['112,132,196', .36, .22, .10], edge: ['178,194,240', .52, .30, .16] }, w0: '#16161b', w1: '#212127', b0: '#060608', b1: '#121218', b2: '#050507', blackRow: 'rgba(0,0,0,.34)' };
}

const _FLAT_KEY_MAP = { Db: 1, Eb: 3, Gb: 6, Ab: 8, Bb: 10, Cb: 11, Fb: 4 };
function _parseKeyToken(val){
  if (Number.isInteger(val)) return mod12(val);
  const tok = String(val || '').trim().split(/\s+/)[0];
  if (!tok) return -1;
  const idx = NAMES.indexOf(tok);
  if (idx >= 0) return idx;
  if (_FLAT_KEY_MAP[tok] != null) return _FLAT_KEY_MAP[tok];
  return -1;
}
function _laneKeyChanges(ks){
  const mel = ktv.melody;
  const raw = mel && (Array.isArray(mel.key_changes) ? mel.key_changes : (mel.summary && Array.isArray(mel.summary.key_changes) ? mel.summary.key_changes : null));
  if (!raw || !raw.length || !st.keyKnown) return [];
  const out = [];
  for (const item of raw){
    let t = NaN, k = -1;
    if (Array.isArray(item)){
      t = Number(item[0]);
      k = _parseKeyToken(item[1]);
    } else if (item && typeof item === 'object'){
      t = Number(item.t != null ? item.t : item.time);
      k = _parseKeyToken(item.key != null ? item.key : item.name);
    }
    if (isFinite(t) && k >= 0) out.push({ t, key: mod12(k + ks) });
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

// 彩帶、你的線、字捲到兩邊時一起淡出，不被邊界切一刀。底是透明的，直接把兩條窄邊擦淡（每格兩個小矩形）
const _edgeFadeCache = { key: '', l: null, r: null };
function _laneEdgeFade(g, x0, x1, h, dpr){
  const c = _edgeFadeCache, wl = 44*dpr, wr = 72*dpr, key = x0 + '|' + x1 + '|' + dpr;
  if (c.key !== key){
    c.key = key;
    c.l = g.createLinearGradient(x0, 0, x0 + wl, 0); c.l.addColorStop(0, '#000'); c.l.addColorStop(1, 'rgba(0,0,0,0)');
    c.r = g.createLinearGradient(x1 - wr, 0, x1, 0); c.r.addColorStop(0, 'rgba(0,0,0,0)'); c.r.addColorStop(1, '#000');
  }
  g.save(); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out';
  g.fillStyle = c.l; g.fillRect(x0, 0, wl, h);
  g.fillStyle = c.r; g.fillRect(x1 - wr, 0, wr, h);
  g.restore();
}
const LANE_LINES = [['rgba(226,232,246,.13)', 1, [2, 5, 9, 11]], ['rgba(226,232,246,.22)', 1, [4, 7]], ['rgba(226,232,246,.42)', 1.5, [0]]];
// 音高條上的字以歌詞為準，一個都不能少；音條只決定字放多高。換標準音或換歌詞時算一次：
//   hide＝不畫的幽靈虛線格（同一個字已有實線音條、換氣殘響、原唱幾乎沒出聲、沒有字）
//   off＝音條上記的字跟歌詞時間差太遠（標準音做完後歌詞又對過時）：音條照畫、字以歌詞的時間為準
//   gaps＝沒有音條的字：原唱唱得太輕、量不到音高。這段有音高線就給虛線框（box，不判斷），沒有就只標字，高度跟旁邊的音一樣
// 歌詞跟標準音不是同一份、時間又不可信：字的位置是猜的，不要標在音條上（12-25〈誰〉配到別人的同名歌，字和音條整個錯開）
function laneWordsOff(){ return !ktv.melFits && !!(ktv.lyTrust && ktv.lyTrust.ok === false); }
const _laneWords = { notes: null, words: null, fits: null, hide: new Set(), off: new Set(), gaps: [] };
function laneWords(){
  const c = _laneWords, mel = ktv.melody, ns = mel.notes, W = laneWordsOff() ? null : ktv.words;
  if (c.notes === ns && c.words === W && c.fits === ktv.melFits) return c;
  Object.assign(c, { notes: ns, words: W, fits: ktv.melFits, hide: new Set(), off: new Set(), gaps: [] });
  const P = mel.pitch, pm = P && Array.isArray(P.midi) && P.midi.length ? P.midi : null, hop = pm ? (P.hop || 0.05) : 0.05, base = pm ? (+P.t0 || 0) : 0;
  const heard = (t, d) => {   // 這段時間原唱有聲音的格：[音高們, 總格數]
    const out = [], i0 = Math.max(0, Math.floor((t - base) / hop)), i1 = pm ? Math.min(pm.length - 1, Math.ceil((t + d - base) / hop)) : -1;
    for (let i = i0; i <= i1; i++) if (pm[i] != null) out.push(pm[i]);
    return [out, Math.max(0, i1 - i0 + 1)];
  };
  const hasTxt = w => !!w && w[2] != null && /[^\s\p{P}\p{S}]/u.test(String(w[2]));
  const key = n => n.line + ':' + n.word, solid = new Set(), shown = new Set(), vis = [];
  for (const n of ns) if (n.conf === 'high') solid.add(key(n));
  ns.forEach((n, i) => {
    if (n.conf !== 'high'){
      const [v, tot] = heard(n.t, n.d), voiced = !pm || v.length >= 2 || (tot <= 2 && v.length >= 1), first = !i || key(ns[i - 1]) !== key(n);
      if (solid.has(key(n)) || !voiced || (!first && n.d < 0.25) || (W && W.length && !hasTxt((W[n.line] || [])[n.word]))){ c.hide.add(n); return; }
    }
    const w = W && W[n.line] && W[n.line][n.word];
    if (!W || w && (n.t > +w[0] + +w[1] + 0.6 || n.t + n.d < +w[0] - 0.6)) c.off.add(n); else shown.add(key(n));
    vis.push(n);
  });
  if (!vis.length) return c;
  const lineOf = new Map(); for (const n of vis){ if (!lineOf.has(n.line)) lineOf.set(n.line, []); lineOf.get(n.line).push(n); }
  const away = (n, t) => t < n.t ? n.t - t : Math.max(0, t - n.t - n.d);
  (W || []).forEach((ws, line) => (ws || []).forEach((w, word) => {
    if (shown.has(line + ':' + word) || !hasTxt(w)) return;
    const t = +w[0], d = Math.max(0.08, +w[1] || 0), mid = t + d / 2;
    const near = (lineOf.get(line) || vis).reduce((a, n) => away(n, mid) < away(a, mid) ? n : a);
    const [v, tot] = heard(t, d), med = v.length ? v.sort((a, b) => a - b)[v.length >> 1] : null;
    const free = !vis.some(n => Math.min(n.t + n.d, t + d) - Math.max(n.t, t) > d * 0.3);   // 旁邊的音條已經拉到這個字上：不再疊一個框
    const box = free && v.length >= 3 && v.length >= tot * 0.4 && Math.abs(med - near.midi) <= 7;
    c.gaps.push({ line, word, t, d, midi: box ? Math.round(med) : near.midi, box, conf: 'low' });
  }));
  c.gaps.sort((a, b) => a.t - b.t);
  return c;
}
function drawLane(now){
  if (ui.klineMode){ drawLaneKline(now); return; }
  const cv = $('lane'); if (!cv) return;
  const sz = _getLaneCssSize(cv);
  if (!sz.w || !sz.h) return;
  if (ui.state === 'singing' && ktv.paused) now = ktv.paused;   // RE2 N7：暫停時你剛唱的線停在原地（不要捲出畫面）
  const blindNow = !!(ui.state === 'drill' && ktv.drill && (ktv.drill.blind || (ktv.drill.onset && ktv.drill.onset.phase !== 'show')));
  const bc = $('blindCover'); if (bc){ const tx = blindNow ? (ktv.drill.onset ? '起音模式：' + (ktv.drill.onset.phase === 'tone' ? '先聽第一個音' : ktv.drill.onset.phase === 'wait' ? '心裡唱這個音（不出聲）…' : '唱！（唱完才看落點）') : '盲唱：這一輪不看線，唱完才揭曉') : ''; if (bc.hidden === blindNow) bc.hidden = !blindNow; if (bc.textContent !== tx) bc.textContent = tx; }
  const dpr = window.devicePixelRatio || 1, W = Math.round(sz.w*dpr), H = Math.round(sz.h*dpr);
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; _pianoCache.key = ''; }
  const th = _laneThemePalette();
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);   // 底是透明的：後面舞台的封面微光直接透過來
  const d0 = ui.state === 'drill' ? ktv.drill : null;
  // 統一時間基準：音高條、標準音、播放頭與底部歌詞一律 0ms 跟著耳朵聽到的音樂（與歌詞頁同一個時鐘）；
  // 麥克風收音會晚 ui.lat，只把「你唱的線條／圓點」往左移 ui.lat 對齊音樂時間（評分仍用 lt − ui.lat，完全不變）
  const meLag = (st.analyser && st.started && isFinite(ui.lat)) ? ui.lat : 0;
  let lt = ltNow({ micLag: false });
  let ltLy = lt;
  if (ui.laneScrub && isFinite(ui.laneScrub.curT)){
    lt = typeof lyricClockTime === 'function' ? lyricClockTime(ui.laneScrub.curT) : (ui.laneScrub.curT - ktv.offset);
    ltLy = lt;
  } else if (ui.state === 'ready' && !ktv.playing && (lt == null || lt < 0.25) && ktv.times && ktv.times.length){
    lt = ktv.times[Math.max(0, ktv.i)] - 0.6;   // 剛載入還沒播時才預覽第一句；暫停中精準停在暫停秒數不跳回句首
    ltLy = lt;
  } else if (ltLy == null){
    ltLy = lt;
  }
  // 顯示範圍可以是小數（平滑緩動中）：y 用小數範圍，迴圈／判斷用完整看得到的整數格 lo～hi
  let [vLo, vHi] = d0 ? drillRange(d0.k) : laneView(lt, now), rows = vHi - vLo + 1;
  // E2：底部歌詞放大成主要歌詞（桌機 30 px、手機 20 px），留一條自己的位置，不蓋到最下面的格子
  const cssW = W / dpr, small = cssW < 560, lyOn = !!(ktv.times && !ktv.solo) && !(typeof lyFull === 'function' && lyFull());   // 全部歌詞模式底部不畫目前這句：不留空白帶
  const rmOnLane = typeof romajiActive === 'function' && romajiActive();
  const lyFs = (small ? 20 : 36) * dpr, lyBand = lyOn ? lyFs + ((rmOnLane ? 14 : 0) + (small ? 32 : 50))*dpr : 0;
  const topPad = (small && (H - lyBand) >= 140*dpr) ? 24*dpr : 0;
  const availH = Math.max(80 * dpr, H - lyBand - topPad);
  const availCssH = availH / dpr;
  // 依畫布高度動態限制可視半音數（最多 22 半音）：每半音 16～42px，要唱的音少時就放大，不留一大片空白
  if (!d0){
    const maxCapRows = Math.max(14, Math.min(22, Math.floor(availCssH / 16)));
    const minFloorRows = Math.min(maxCapRows, Math.ceil(availCssH / 42));
    if (rows < minFloorRows){
      const extra = (minFloorRows - rows) * 0.5;
      vLo -= extra; vHi += extra; rows = vHi - vLo + 1;
    } else if (rows > maxCapRows){
      const mid = (vLo + vHi) * 0.5;
      vLo = mid - (maxCapRows - 1) * 0.5;
      vHi = vLo + (maxCapRows - 1);
      rows = maxCapRows;
    }
  }
  const maxRowH = 42 * dpr;
  const lo = Math.ceil(vLo - 1e-6), hi = Math.floor(vHi + 1e-6);
  const rowH = Math.min(availH / rows, maxRowH), top = topPad + (availH - rowH*rows)/2;
  const y = m => top + (vHi - m + 0.5) * rowH;
  const padL = (small ? 48 : 58) * dpr, font = _getLaneFont();
  const d = ui.state === 'drill' ? ktv.drill : null;
  let x, xLy, t0, t1, xNow;
  // 音條上的字：先記下來，等你的線畫完才蓋上去，線穿過去時字照樣讀得到
  const topLbl = [], flushLbl = () => {
    g.textBaseline = 'bottom'; g.textAlign = 'left'; g.lineJoin = 'round'; g.lineWidth = 3*dpr; g.strokeStyle = 'rgba(14,14,18,.5)';
    for (const l of topLbl){ g.globalAlpha = l.a; g.font = l.f; g.strokeText(l.s, l.x, l.y); g.fillStyle = l.c; g.fillText(l.s, l.x, l.y); }
    g.globalAlpha = 1;
  };
  const span = small ? 4.5 : 6, pps = (W - padL) / span;   // 手機窄：畫面上少放一點秒數，字才不會擠成一團
  ui.lanePpsCss = pps / dpr;
  if (d){ t0 = d.a - ktv.offset; t1 = d.b - ktv.offset + 0.1; x = T => padL + (T - t0) / (t1 - t0) * (W - padL - 8*dpr); xLy = x; xNow = lt != null ? x(lt) : padL; }
  else { xNow = padL + (W - padL) * 0.28; x = T => xNow + (T - (lt ?? 0)) * pps; xLy = T => xNow + (T - (ltLy ?? lt ?? 0)) * pps; t0 = (lt ?? 0) - span * 0.28; t1 = (lt ?? 0) + span * 0.72; }
  placeCue(d ? null : (small ? Math.max(padL/dpr + 64, Math.min(cssW - 64, xNow / dpr)) : xNow / dpr));   // 即時提示固定在「現在」線正上方（手機防蓋左側標籤）
  const refShown = !!(ktv.melody && !ktv.solo);
  const tol = refShown ? st.tol : NOREF_TOL, band = (tol/100) * rowH;
  const useNoteName = ui.axisMode === 'note';   // 只有自己選「音名」才畫鋼琴鍵；還不知道調時（音高條還沒做好）長得跟平常一樣，唱名先用音名代替
  const isBlackKey = m => { const p = ((m % 12) + 12) % 12; return p===1||p===3||p===6||p===8||p===10; };
  const ks = (typeof mix !== 'undefined' && mix && isFinite(mix.keyShift)) ? Math.round(mix.keyShift) : 0;
  const K = st.keyKnown ? mod12(keyAt(lt) + ks) : 0;
  const gridRel = m => st.keyKnown ? mod12(m - K) : mod12(m);
  // 絕對音名模式（C4）才鋪極淡 C 大調黑鍵底紋；首調唱名模式（Do Re Mi）保持純淨深炭黑，讓三層調內音階線成為視覺主角
  if (useNoteName){
    g.fillStyle = th.blackRow;
    for (let m = lo; m <= hi; m++){
      if (isBlackKey(m)) g.fillRect(padL, y(m) - rowH * 0.5, W - padL, rowH);
    }
  }
  // 時間軸分段轉調格線：有 key_changes 時依時間分段繪製轉調前後各自的調性音階線，絕不在跨過轉調點時整張畫布閃跳
  const kcs = _laneKeyChanges(ks);
  const keySegs = [];
  if (st.keyKnown && kcs.length && isFinite(t0) && isFinite(t1) && t1 > t0){
    const baseK = (ktv.melody && Number.isInteger(ktv.melody.key)) ? mod12(ktv.melody.key + ks) : mod12(st.key + ks);
    let curK = baseK;
    for (let i = 0; i < kcs.length; i++){
      if (kcs[i].t <= t0) curK = kcs[i].key;
      else break;
    }
    let segX0 = padL;
    for (let i = 0; i < kcs.length; i++){
      const kc = kcs[i];
      if (kc.t <= t0) continue;
      if (kc.t >= t1) break;
      const xc = Math.max(padL, Math.min(W, x(kc.t)));
      if (xc > segX0 + 0.5) keySegs.push({ x0: segX0, x1: xc, key: curK, splitX: null });
      curK = kc.key;
      segX0 = xc;
      keySegs.push({ x0: xc, x1: xc, key: curK, splitX: xc, label: '轉 ' + NAMES[curK] + ' 調' });
    }
    if (W > segX0 + 0.5) keySegs.push({ x0: segX0, x1: W, key: curK, splitX: null });
  } else {
    keySegs.push({ x0: padL, x1: W, key: K, splitX: null });
  }
  for (let si = 0; si < keySegs.length; si++){
    const seg = keySegs[si];
    if (seg.splitX != null) continue;
    const sx0 = seg.x0, sx1 = seg.x1, sw = sx1 - sx0;
    if (sw <= 0.5) continue;
    const segRel = m => st.keyKnown ? mod12(m - seg.key) : mod12(m);
    // 像五線譜一樣看得清楚：Do 最亮最粗，Mi／Sol 次之，其他也看得到；都比彩帶暗
    for (const [ink, lw, on] of LANE_LINES){
      g.strokeStyle = ink; g.lineWidth = Math.max(1, Math.round(lw * dpr));
      g.beginPath();
      for (let m = lo; m <= hi; m++) if (on.includes(segRel(m))){ const ym = Math.round(y(m)) + (g.lineWidth % 2) * .5; g.moveTo(sx0, ym); g.lineTo(sx1, ym); }
      g.stroke();
    }
  }
  // 轉調時間點優雅細垂直虛線與小字提示（如「轉 C 調」）
  for (let si = 0; si < keySegs.length; si++){
    const seg = keySegs[si];
    if (seg.splitX == null) continue;
    const xc = seg.splitX;
    if (xc <= padL + 2*dpr || xc >= W - 2*dpr) continue;
    g.save();
    g.strokeStyle = 'rgba(165,188,255,0.42)';
    g.lineWidth = 1.1 * dpr;
    g.setLineDash([4*dpr, 4*dpr]);
    g.beginPath(); g.moveTo(xc, topPad); g.lineTo(xc, H - lyBand); g.stroke();
    g.setLineDash([]);
    const tag = seg.label || ('轉 ' + NAMES[seg.key] + ' 調');
    const kfs = (small ? 9.5 : 10.5) * dpr;
    g.font = '600 ' + kfs + 'px ' + font;
    const tw = g.measureText(tag).width;
    const pw = tw + 10*dpr, ph = 16*dpr;
    const px = Math.max(padL + 4*dpr, Math.min(W - pw - 6*dpr, xc + 4*dpr));
    const py = topPad + 5*dpr;
    g.fillStyle = 'rgba(14,18,28,0.86)';
    g.beginPath();
    if (g.roundRect) g.roundRect(px, py, pw, ph, 4*dpr); else g.rect(px, py, pw, ph);
    g.fill();
    g.strokeStyle = 'rgba(148,176,255,0.42)'; g.lineWidth = 0.9*dpr; g.stroke();
    g.fillStyle = '#d4e2ff';
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillText(tag, px + 5*dpr, py + ph * 0.5);
    g.restore();
  }
  // target bars, one per word (clipped to the right of the label gutter)
  g.save(); g.beginPath(); g.rect(padL, 0, W - padL, H); g.clip();
  if (refShown && lt != null){
    let hitSrc;
    if (d){
      hitSrc = d.cur;
    } else {
      _hitSrcBuf.length = 0;
      const pts = ktv.pts;
      for (let pi = 0; pi < pts.length; pi++){
        const p = pts[pi];
        const ok = p.cls === 'good', off = !p.mv && (p.cls === 'warn' || p.cls === 'bad');
        if ((ok || off) && p.lt != null && p.lt >= t0 - 0.6 && p.lt <= t1 + 0.6) _hitSrcBuf.push({lt: p.lt, ok, off});
      }
      hitSrc = _hitSrcBuf;
    }
    const ns = ktv.melody.notes, tech = techOn(), h = Math.max(10*dpr, band*2);
    // 連續等寬「流行樂容錯區光帶」：
    // 1) 光帶粗細 h = ±st.tol（預設 ±50 音分＝一般流行樂可接受音準誤差區間），全程 100% 恆定等寬、絕不突然細突然粗
    // 2) 同樂句內連續（間隔 < 0.14s）的音符無縫串成一條平滑連續光帶（同音高不切碎、不重疊；高低音圓滑過渡）
    const P = ktv.melody && ktv.melody.pitch;
    const hasP = !!(P && Array.isArray(P.midi) && P.midi.length);
    const pHop = hasP ? (P.hop || 0.05) : 0.05, pBase = hasP ? (+P.t0 || 0) : 0, pSh = ktv.melShift || 0;
    const halfH = h * 0.5;
    const edgeBend = (n, m, isHead) => {
      if (!hasP || n.d < 0.22) return 0;
      const ck = pSh + '|' + m;
      if (n._ebKey === ck) return isHead ? n._ebS : n._ebE;
      const calcOne = head => {
        const i0 = Math.max(0, Math.floor((n.t - pBase) / pHop));
        const i1 = Math.min(P.midi.length - 1, Math.ceil((n.t + n.d - pBase) / pHop));
        if (i1 - i0 < 4) return 0;
        const span = Math.max(1, Math.floor((i1 - i0) * 0.20));
        const arr = [];
        const a = head ? i0 : (i1 - span), b = head ? (i0 + span) : i1;
        for (let idx = a; idx <= b; idx++){
          const mv = P.midi[idx];
          if (mv != null){ const d = mv + pSh - m; if (Math.abs(d) <= 3.0) arr.push(d); }
        }
        if (!arr.length) return 0;
        arr.sort((u, v) => u - v);
        const dm = arr[Math.floor(arr.length / 2)];
        return Math.abs(dm) >= 0.55 ? Math.max(-0.9, Math.min(0.9, dm * 0.65)) : 0;
      };
      n._ebKey = ck;
      n._ebS = calcOne(true);
      n._ebE = calcOne(false);
      return isHead ? n._ebS : n._ebE;
    };
    if (ui.showPurple && ktv.melody && !ktv.solo) drawRefPitch(g, x, y, t0, t1, lo, hi, 2.4*dpr);

    // 收集畫面範圍內（含前後 0.6s 緩衝防切斷）的高把握音符，分組為連續樂句；同時記錄虛線參考音與字標
    const words = laneWords();
    const hiNotes = [], softNotes = [], wordLabels = [], labeledWords = new Set();
    const addLabel = (n, x0, yy) => {
      const wkey = n.line + ':' + n.word, cell = ktv.words && ktv.words[n.line] && ktv.words[n.line][n.word];
      if (!ui.wordLabels || !cell || words.off.has(n) || labeledWords.has(wkey) || n.t + n.d < t0 || n.t > t1) return;
      labeledWords.add(wkey);
      const rawW = String(cell[2]).trim(), lblW = rmOnLane ? (romajiWordText(n.line, n.word, rawW, false) || rawW) : rawW;
      wordLabels.push({ n, txt: lblW, orig: (rmOnLane && rawW && lblW !== rawW) ? rawW : '', x0, yy, past: n.t + n.d < (lt ?? 0) });
    };
    const [dw0, dw1] = noteWin(ns, t0 - 0.6, t1 + 0.6);
    for (let i = dw0; i < dw1; i++){
      const n = ns[i];
      if (n.t + n.d < t0 - 0.6 || n.t > t1 + 0.6 || words.hide.has(n)) continue;
      const isHi = n.conf === 'high';
      const m = n.midi + ktv.melShift;
      if (m < lo || m > hi){
        if (n.t + n.d >= t0 && n.t <= t1){
          const xa = x(n.t); g.fillStyle = isHi ? '#7d9cff' : 'rgba(180,195,220,.8)'; g.font = '700 '+(12*dpr)+'px '+font;
          g.textBaseline = m > hi ? 'top' : 'bottom'; g.fillText(m > hi ? '▲' : '▼', xa, m > hi ? top + 1*dpr : top + rowH*rows - 1*dpr);
          addLabel(n, xa + 14*dpr, y(m > hi ? hi : lo));
        }
        continue;
      }
      if (isHi) hiNotes.push({ n, m, i });
      else if (n.t + n.d >= t0 && n.t <= t1) softNotes.push({ n, m, i });
      const pv = ns[i - 1], slope = pv && pv.line === n.line && n.t - (pv.t + pv.d) < 0.14 && pv.midi - n.midi >= 1 && pv.midi - n.midi <= 2;   // 從高音滑下來：字往右讓開斜坡
      addLabel(n, x(n.t) + (slope ? Math.min(16*dpr, n.d * pps * 0.4) : 0), y(m));   // 一個字唱好幾個音時，字只標在第一個音上
    }
    for (const gp of words.gaps){
      if (gp.t + gp.d < t0) continue;
      if (gp.t > t1) break;
      if (lineSilent(gp.line)) continue;   // 影片整句沒唱：底部歌詞已經說了
      const m = Math.max(lo, Math.min(hi, gp.midi + ktv.melShift));
      if (gp.box) softNotes.push({ n: gp, m, i: ns.length });
      addLabel(gp, x(gp.t), y(m));
    }

    // 先畫虛線參考音（低對比退居底層，不干擾主光帶）
    const rad = Math.min(halfH, 9*dpr);
    for (const { n, m, i } of softNotes){
      const x0 = x(n.t), w = Math.max(4*dpr, x(n.t + n.d) - x0 - noteGap(n, ns[i+1])*dpr), yy = y(m);
      g.beginPath(); if (g.roundRect) g.roundRect(x0, yy - halfH, w, h, rad); else g.rect(x0, yy - halfH, w, h);
      g.fillStyle = 'rgba(159,176,204,.07)'; g.fill();
      g.setLineDash([4*dpr, 4*dpr]); g.strokeStyle = 'rgba(180,195,220,.34)'; g.lineWidth = 1*dpr; g.stroke(); g.setLineDash([]);
    }

    // 畫出「歌詞沒寫的原唱加唱／重複音」（如〈晩餐歌〉「味気ない(ない・ない)んだよね」）：淡紫虛線框＋♪ 標示，不計分但清楚告知原唱這裡有唱
    const extraList = (ktv.melody && Array.isArray(ktv.melody._extraCache)) ? ktv.melody._extraCache : [];
    if (extraList.length){
      const efs = Math.round(Math.max(10, Math.min(13, rowH/dpr * 0.42)) * dpr);
      g.font = '600 ' + efs + 'px ' + font;
      g.textBaseline = 'bottom';
      for (const en of extraList){
        if (en.t + en.d < t0 || en.t > t1) continue;
        const em = en.midi + ktv.melShift;
        if (em < lo || em > hi) continue;
        const x0 = x(en.t), w = Math.max(10*dpr, x(en.t + en.d) - x0), yy = y(em);
        g.beginPath(); if (g.roundRect) g.roundRect(x0, yy - halfH, w, h, rad); else g.rect(x0, yy - halfH, w, h);
        g.fillStyle = 'rgba(196,162,255,.15)'; g.fill();
        g.setLineDash([4*dpr, 3*dpr]); g.strokeStyle = 'rgba(212,180,255,.80)'; g.lineWidth = 1.35*dpr; g.stroke(); g.setLineDash([]);
        g.fillStyle = 'rgba(224,198,255,.94)';
        const eLbl = w >= 54*dpr ? '♪ 加唱' : '♪';
        g.fillText(eLbl, x0 + (w >= 54*dpr ? 2*dpr : Math.max(0, (w - 8*dpr) * 0.5)), Math.max(topPad + efs + 2*dpr, yy - halfH - 3*dpr));
      }
    }

    // 把高把握音符串成連續樂句：同句、間隔 < 0.14s 且音高相同或小步級進（<= 2 半音）才無縫連成一條等寬光帶；
    // 跨超過 2 半音的大跳（如「我→和→你」）自然分開成獨立圓角光帶，不畫生硬的 90 度垂直粗水管！
    const phrases = [];
    for (const item of hiNotes){
      const curP = phrases.length ? phrases[phrases.length - 1] : null;
      if (curP){
        const lastIt = curP[curP.length - 1];
        const gap = item.n.t - (lastIt.n.t + lastIt.n.d);
        if (item.n.line === lastIt.n.line && gap < 0.14 && Math.abs(item.m - lastIt.m) <= 2.0){
          curP.push(item);
          continue;
        }
      }
      phrases.push([item]);
    }

    const tracePhraseCenter = ph => {
      g.beginPath();
      const first = ph[0], lastIt = ph[ph.length - 1];
      const phX0 = x(first.n.t), phX1 = x(lastIt.n.t + lastIt.n.d);
      const inset = Math.min(halfH, Math.max(0, (phX1 - phX0) * 0.45));
      const rawS = (phX1 - phX0 > h + 22*dpr) ? edgeBend(first.n, first.m, true) : 0;
      const rawE = (phX1 - phX0 > h + 22*dpr) ? edgeBend(lastIt.n, lastIt.m, false) : 0;
      const dS = rawS < -0.55 ? Math.max(-0.75, rawS) : 0;
      const dE = rawE < -0.55 ? Math.max(-0.75, rawE) : 0;
      // 預先算好每一段交界的過渡留白，確保路徑 X 座標嚴格單調遞增（絕不超前畫完再倒車折返造成凸角！）
      const transL = new Array(ph.length).fill(0);
      const transR = new Array(ph.length).fill(0);
      for (let k = 0; k < ph.length - 1; k++){
        const yA = y(ph[k].m), yB = y(ph[k + 1].m);
        if (Math.abs(yB - yA) <= 0.5*dpr) continue;
        const axA = k === 0 ? (phX0 + inset) : x(ph[k].n.t);
        const bxA = x(ph[k].n.t + ph[k].n.d);
        const axB = x(ph[k + 1].n.t);
        const bxB = (k + 1 === ph.length - 1) ? Math.max(axB + 1*dpr, phX1 - inset) : x(ph[k + 1].n.t + ph[k + 1].n.d);
        const want = Math.min(14*dpr, Math.max(4*dpr, Math.abs(yB - yA) * 0.45));
        transR[k] = Math.min(want, Math.max(0, (bxA - axA) * 0.35));
        transL[k + 1] = Math.min(want, Math.max(0, (bxB - axB) * 0.35));
      }
      let curX = phX0 + inset;
      for (let k = 0; k < ph.length; k++){
        const it = ph[k], yy = y(it.m);
        const ax = k === 0 ? (phX0 + inset) : x(it.n.t);
        const bx = k === ph.length - 1 ? Math.max(ax + 1*dpr, phX1 - inset) : x(it.n.t + it.n.d);
        const segW = Math.max(1*dpr, bx - ax);
        if (k === 0){
          const yS = dS ? y(Math.max(lo, Math.min(hi, it.m + dS))) : yy;
          const inW = dS ? Math.min(segW * 0.30, 18*dpr) : 0;
          g.moveTo(ax, yS);
          curX = ax;
          if (inW){ g.quadraticCurveTo(ax + inW * 0.45, yy, ax + inW, yy); curX = ax + inW; }
        } else {
          const py = y(ph[k - 1].m);
          if (Math.abs(yy - py) > 0.5*dpr){
            const tx1 = Math.max(curX + 1*dpr, ax + transL[k]);
            const mx = (curX + tx1) * 0.5;
            g.bezierCurveTo(mx, py, mx, yy, tx1, yy);
            curX = tx1;
          }
        }
        const outW = (k === ph.length - 1 && dE) ? Math.min(segW * 0.30, 18*dpr) : 0;
        const endX = bx - Math.max(transR[k], outW);
        if (endX > curX){ g.lineTo(endX, yy); curX = endX; }
        if (outW && bx > curX){
          const yE = y(Math.max(lo, Math.min(hi, it.m + dE)));
          g.quadraticCurveTo(curX + (bx - curX) * 0.55, yy, bx, yE);
          curX = bx;
        }
      }
    };

    const coreH = Math.max(12*dpr, h + 5*dpr), barGrad = _laneBarGrad(g, th, padL, xNow, W, !!d);
    // 兩段彩帶中間的空檔：一條很淡的點線牽到下一個音，看得到下一口從多高開始。頭尾的鄰居可能在畫面外，各多找一個
    if (phrases.length || dw1 < ns.length){
      const nearHi = (i, step) => { while (i >= 0 && i < ns.length && ns[i].conf !== 'high') i += step; const n = ns[i]; return n ? { x0: x(n.t), x1: x(n.t + n.d), m: n.midi + ktv.melShift } : null; };
      const ends = phrases.map(ph => ({ x0: x(ph[0].n.t), x1: x(ph[ph.length-1].n.t + ph[ph.length-1].n.d), m: ph[0].m, m1: ph[ph.length-1].m }));
      const before = nearHi(dw0 - 1, -1), after = nearHi(dw1, 1);
      if (before) ends.unshift(before); if (after) ends.push(after);
      const yIn = m => y(Math.max(lo, Math.min(hi, m)));
      g.save(); g.strokeStyle = barGrad.edge; g.globalAlpha = .7; g.lineWidth = 2*dpr; g.lineCap = 'round'; g.setLineDash([.1, 9*dpr]);
      for (let i = 1; i < ends.length; i++){
        const a = ends[i-1], b = ends[i], xa = a.x1 + 12*dpr, xb = b.x0 - 12*dpr;
        if (xb - xa < 40*dpr || xb < padL || xa > W) continue;
        const ya = yIn(a.m1 ?? a.m), yb = yIn(b.m), bend = Math.min(90*dpr, (xb - xa) * .8);   // 從下一個音往回畫：平平牽過來，只在靠近上一個音時才轉
        g.beginPath(); g.moveTo(xb, yb); g.lineTo(xa + bend, yb); g.bezierCurveTo(xa + bend * .5, yb, xa + bend * .5, ya, xa, ya); g.stroke();
      }
      g.restore();
    }
    for (const ph of phrases){
      const phStart = ph[0].n.t, phEnd = ph[ph.length - 1].n.t + ph[ph.length - 1].n.d;
      if (phEnd < t0 || phStart > t1) continue;
      g.save();
      g.lineCap = 'round'; g.lineJoin = 'round';
      tracePhraseCenter(ph);
      // 彩帶的粗細＝唱在裡面都算準（±st.tol，再加你那條線自己的粗細）。顏色由 _laneBarGrad 決定：唱過的暗、現在最亮、越遠越淡
      // 先描滿整條當細邊，挖空中間（五線譜線也不會穿過音條），再填半透明的底
      const inH = coreH - 2.4*dpr;
      g.strokeStyle = barGrad.edge; g.lineWidth = coreH; g.stroke();
      g.globalCompositeOperation = 'destination-out'; g.strokeStyle = '#000'; g.lineWidth = inH; g.stroke();
      g.globalCompositeOperation = 'source-over'; g.strokeStyle = barGrad.fill; g.stroke();
      // 唱準變綠、唱偏變橘：合併成幾個區間，整條樂句每種顏色只重畫 1 次（取代原本逐點重畫 100+ 次造成嚴重掉幀）
      if (lt >= phStart && hitSrc.length) for (const [key, rgb, al] of HIT_INK){
        const segs = [];
        const halfW = 2.5 * dpr, joinW = Math.max(2*dpr, x(0.1) - x(0));   // 斷不到 0.1 秒的補起來（線的顏色照樣看得出來）
        for (let hiIdx = 0; hiIdx < hitSrc.length; hiIdx++){
          const p = hitSrc[hiIdx];
          if (p[key] && p.lt >= phStart && p.lt <= phEnd){
            const xL = x(p.lt) - halfW, xR = xL + halfW * 2;
            const prev = segs.length ? segs[segs.length - 1] : null;
            if (prev && xL <= prev[1] + joinW) prev[1] = Math.max(prev[1], xR);
            else segs.push([xL, xR]);
          }
        }
        if (segs.length){
          // 用一條水平漸層決定哪裡要上色：兩端柔和淡入淡出，同一條路徑直接再描一次，不用裁切
          const gx0 = segs[0][0], gw = Math.max(1, segs[segs.length - 1][1] - gx0), grd = g.createLinearGradient(gx0, 0, gx0 + gw, 0);
          for (const [a, b] of segs){
            const r = Math.min(9*dpr, (b - a) / 2), at = v => Math.max(0, Math.min(1, (v - gx0) / gw));
            grd.addColorStop(at(a), 'rgba(' + rgb + ',0)'); grd.addColorStop(at(a + r), 'rgba(' + rgb + ',' + al + ')');
            grd.addColorStop(at(b - r), 'rgba(' + rgb + ',' + al + ')'); grd.addColorStop(at(b), 'rgba(' + rgb + ',0)');
          }
          g.strokeStyle = grd; g.stroke();
        }
      }
      g.restore();
    }

    // 每個字的歌詞標在對應音高上方（開拼音時成對加上原本台語／日語小字；高音貼頂自動移至音條下方，並做矩形防撞避免疊字）
    const wfs = Math.round(Math.max(small ? 12 : 15, Math.min(24, rowH/dpr*0.76))*dpr);
    const origWfs = Math.round(Math.max(10, Math.min(13, wfs/dpr*0.74))*dpr);
    const origGap = 2*dpr;
    const mainFont = '700 ' + wfs + 'px ' + font;
    const origFont = '500 ' + origWfs + 'px ' + font;
    g.textBaseline = 'bottom';
    const minTopY = topPad + wfs + 2*dpr, maxBotY = H - lyBand - 3*dpr;
    const placedLbl = [];
    // 字放音條上方還是下方：第一次出現時決定，之後就不換邊。以前每格重選，左邊的字捲出去、位置空出來，還看得到的字就突然跳上跳下
    const sideKey = Math.round(pps) + '|' + (rmOnLane ? 1 : 0) + '|' + (ktv.melShift || 0);
    const pickLbl = (n, cands, xa, xb) => {
      const st0 = n._lblSide && n._lblSide.key === sideKey ? n._lblSide.side : null;
      const c = (st0 && cands.find(q => q.side === st0 && !hitLbl(xa, xb, q.top, q.bot))) || cands.find(q => !hitLbl(xa, xb, q.top, q.bot));
      if (c && c.side !== st0) n._lblSide = { key: sideKey, side: c.side };
      return c || null;
    };
    const hitLbl = (x0, x1, y0, y1) => placedLbl.some(b => x0 < b[1] && x1 > b[0] && y0 < b[3] && y1 > b[2]);
    wordLabels.sort((a, b) => a.x0 - b.x0);
    for (const wl of wordLabels){
      if (!wl.txt) continue;
      const tw = _laneMeasure(g, mainFont, wl.txt);
      const ow = wl.orig ? _laneMeasure(g, origFont, wl.orig) : 0;
      const lblW = Math.max(tw, ow);
      if (wl.x0 > W || wl.x0 + lblW < padL) continue;
      const x0 = d ? Math.max(padL + 2*dpr, Math.min(W - lblW - 6*dpr, wl.x0)) : wl.x0;   // 捲動中：字黏著自己的音走，到兩邊淡出，不卡在邊上
      const edgeA = d ? 1 : Math.max(0, Math.min(1, (x0 + lblW*0.5 - padL) / (30*dpr))) * Math.max(0, Math.min(1, (W - x0 - 30*dpr) / (70*dpr)));
      const x1 = x0 + lblW + 3*dpr;
      const aboveY = wl.yy - halfH - 7*dpr;
      const belowY = wl.yy + halfH + wfs + 2*dpr;
      let chosen = null;
      if (wl.orig){
        // 雙行配對：音條上方時「小原字在拼音正上方」；移到音條下方時「小原字在拼音正下方」
        const pairCands = [];
        const upOrigY = aboveY - wfs - origGap;
        const dnOrigY = belowY + origWfs + origGap;
        const upFit = (upOrigY - origWfs) >= topPad + 1*dpr && aboveY <= maxBotY;
        const dnFit = (belowY - wfs) >= topPad + 1*dpr && dnOrigY <= maxBotY;
        if (upFit) pairCands.push({ side: 'u', mainY: aboveY, origY: upOrigY, top: upOrigY - origWfs, bot: aboveY });
        if (dnFit) pairCands.push({ side: 'd', mainY: belowY, origY: dnOrigY, top: belowY - wfs, bot: dnOrigY });
        if (!upFit && !dnFit){
          const clampMain = topPad + origWfs + origGap + wfs + 1*dpr;
          if (clampMain <= maxBotY) pairCands.push({ side: 't', mainY: clampMain, origY: clampMain - wfs - origGap, top: topPad + 1*dpr, bot: clampMain });
        }
        chosen = pickLbl(wl.n, pairCands, x0, x1);
      }
      if (!chosen){
        const sx1 = x0 + tw + 3*dpr;
        const cands = [];
        for (const [side, cy] of [['u', aboveY], ['d', belowY], ['u2', aboveY - wfs - 2*dpr], ['d2', belowY + wfs + 2*dpr], ['t', minTopY]]){
          if (cy >= minTopY - 1 && cy <= maxBotY) cands.push({ side, mainY: cy, origY: null, top: cy - wfs, bot: cy, x1: sx1 });
        }
        chosen = pickLbl(wl.n, cands, x0, sx1);
      }
      if (!chosen) continue;
      const rx = Math.round(x0), ry = Math.round(chosen.mainY);
      if (wl.orig && chosen.origY != null){
        topLbl.push({ s: wl.orig, x: rx, y: Math.round(chosen.origY), f: origFont, w: ow, h: origWfs, c: 'rgba(196,210,234,.88)', a: edgeA });
      }
      topLbl.push({ s: wl.txt, x: rx, y: ry, f: mainFont, w: tw, h: wfs, c: wl.past ? 'rgba(241,245,252,.6)' : 'rgba(241,245,252,.94)', a: edgeA });
      placedLbl.push([x0, chosen.x1 || x1, chosen.top, chosen.bot]);
    }
    g.globalAlpha = 1;
    if (tech){
      // 技巧符號預設畫在音條下方；若高音歌詞字標被推到音條下方，動態錯開 Y 座標（絕不與字標重疊）
      const techFs = 14 * dpr, techH = 15 * dpr;
      const techFont = '700 ' + techFs + 'px ' + font;
      g.font = techFont; g.textBaseline = 'top'; g.fillStyle = '#c896ff';
      const vis = (ktv.melody.techniques || []).filter(q => !(q.t + (q.d || 0) < t0 || q.t > t1));
      for (const gp of techGroups(vis)){
        const q = gp.q;
        const nn = ns.find(n => q.t >= n.t - 0.05 && q.t < n.t + n.d) || ns.find(n => n.t >= q.t);
        if (!nn) continue;
        const m = nn.midi + ktv.melShift; if (m < lo || m > hi) continue;
        const xStart = gp.types.length === 1 && gp.types[0] === 'fall' ? x(gp.tEnd) - 10*dpr : x(gp.t);
        let techW = 0;
        for (const tp of gp.types) techW += _laneMeasure(g, techFont, TECH_SYM[tp]) + 2*dpr;
        const baseY = y(m) + halfH + 3*dpr;
        let chosenTy = baseY;
        const hitBoxes = (ax0, ax1, ay0, ay1) => placedLbl.filter(b => ax0 < b[1] && ax1 > b[0] && ay0 < b[3] && ay1 > b[2]);
        const col0 = hitBoxes(xStart, xStart + techW, chosenTy, chosenTy + techH);
        if (col0.length){
          let maxBot = chosenTy;
          for (const b of col0) if (b[3] > maxBot) maxBot = b[3];
          const candBelow = maxBot + 2*dpr;
          const candAbove = y(m) - halfH - techH - 3*dpr;
          if (candBelow + techH <= maxBotY && !hitLbl(xStart, xStart + techW, candBelow, candBelow + techH)){
            chosenTy = candBelow;
          } else if (candAbove >= topPad + 1*dpr && !hitLbl(xStart, xStart + techW, candAbove, candAbove + techH)){
            chosenTy = candAbove;
          } else {
            chosenTy = Math.min(maxBotY - techH, candBelow);
          }
        }
        if (chosenTy < topPad + 1*dpr) chosenTy = topPad + 1*dpr;
        let xs = xStart;
        for (const tp of gp.types){ const sy = TECH_SYM[tp]; g.fillText(sy, xs, chosenTy); xs += _laneMeasure(g, techFont, sy) + 2*dpr; }
        placedLbl.push([xStart, xStart + techW, chosenTy, chosenTy + techH]);
      }
    }
  }
  // 底部 KTV 歌詞列（全民K歌式）：音高條照常捲動，歌詞改成靜態整句、字形依 lyWordFrac 由左至右掃色；
  // 跟歌詞頁等所有歌詞面同一個時鐘與換句規則，點字一樣能跳轉（ui.laneWordHits）
  ui.laneWordHits = [];
  if (ktv.times && lt != null && !ktv.solo){
    const rmSubLane = rmOnLane && typeof romajiIsSubMode === 'function' && romajiIsSubMode();
    drawLaneKtvBand(g, { W, H, padL, lyBand, dpr, font, small, fs: rmOnLane ? Math.round((small ? 19 : 26) * dpr) : lyFs, origFs: Math.round((small ? 10.5 : 11.5) * dpr),
      yb: Math.round(H - (small ? 24 : 35)*dpr), cx: d || sz.cx == null ? null : sz.cx * dpr, ltLy: ltLy ?? lt, rmOn: rmOnLane, rmSub: rmSubLane, marks: ui.state === 'singing' || ui.state === 'drill' || (ui.state === 'ready' && st.started),
      MK: {good: '#8cebbd', warn: '#ffb070', bad: '#ffb070'},
      col: { sung: '#ffffff', unsung: 'rgba(226,232,246,.46)', next: 'rgba(226,232,246,.55)', sub: 'rgba(176,192,218,.78)', subNow: 'rgba(232,240,255,.94)', dots: '#f5c542' } });
  }
  g.restore();
  // 左側音階尺規（首調唱名用 Studio 極簡直式音階尺規、絕對音名才畫精準 C 大調黑白鋼琴鍵；離屏快取單次 drawImage <0.05ms）
  const keyAreaH = Math.max(1, Math.round(H - lyBand));
  const pW = Math.max(1, Math.ceil(padL));
  const kw = padL - 2*dpr;
  const bw = Math.round(kw * 0.50);
  const pingM = (ui.lanePing && now < ui.lanePing.until) ? ui.lanePing.m : null;
  let activeRefM = null;
  if (refShown && lt != null && ktv.playing){
    const tgtNow = targetAt(lt);
    if (tgtNow && tgtNow.midi != null) activeRefM = Math.round(tgtNow.midi + (ktv.melShift || 0));
  }
  const activeYouM = (useNoteName && st.disp != null && st.started) ? Math.round(st.disp) : null;
  const youCol = /^(warn|bad)$/.test(ui.vd.cls || '') ? '#ff9a4d' : '#3ccf8a';   // 鋼琴鍵邊的小色條跟音高線同一個判斷
  const pKey = [laneSongMid(), th.theme, pW, keyAreaH, lo, hi, Math.round(vHi * 100), K, st.keyKnown ? 1 : 0, useNoteName ? 0 : 1, Math.round(top), Math.round(rowH * 10), pingM, activeRefM, activeYouM, activeYouM == null ? '' : youCol, small ? 1 : 0].join('|');
  if (_pianoCache.key !== pKey || !_pianoCache.cv){
    const labelFs = (small ? 9.5 : 10.5) * dpr;
    const sharpFs = (small ? 8 : 8.8) * dpr;
    const minGap = Math.max(14*dpr, labelFs * 1.45);
    const labels = pickLaneLabels(lo, hi, !useNoteName && st.keyKnown, K, y, labelFs * 0.65, keyAreaH - labelFs * 0.65, minGap, rowH, gridRel, solfIn, name);
    ui.laneAxis = {
      mode: useNoteName ? 'note' : 'solf',
      padL: padL / dpr, kw: kw / dpr, bw: bw / dpr, maxY: keyAreaH / dpr,
      lo, hi, vHi, top: top / dpr, rowH: rowH / dpr,
      labels: labels.map(lb => ({ m: lb.m, y: lb.yy / dpr, name: lb.name, sf: lb.sf }))
    };
    const labelMidiSet = new Set(labels.map(lb => lb.m));
    if (!_pianoCache.cv){ _pianoCache.cv = document.createElement('canvas'); _pianoCache.ctx = _pianoCache.cv.getContext('2d'); }
    if (_pianoCache.cv.width !== pW || _pianoCache.cv.height !== keyAreaH){ _pianoCache.cv.width = pW; _pianoCache.cv.height = keyAreaH; }
    const pg = _pianoCache.ctx;
    pg.clearRect(0, 0, pW, keyAreaH);
    if (useNoteName){ pg.fillStyle = th.bg; pg.fillRect(0, 0, pW, keyAreaH); }
    pg.textBaseline = 'middle';
    if (!useNoteName){
      // Studio 極簡直式音階尺規（徹底解決 C 大調黑鍵壓扁非 C 調 Do/Fa 的視覺矛盾）
      const octInfo = laneSolfOctInfo(laneSongMid(), K);
      const rulerFs = Math.round(Math.max(small ? 9.5 : 10.5, Math.min(12, rowH / dpr * 0.56)) * dpr);
      const maxTxtW = Math.max(16*dpr, padL - 14*dpr);
      for (let m = lo; m <= hi; m++){
        const ym = y(m);
        if (ym < 6*dpr || ym > keyAreaH - 6*dpr) continue;
        const rel = gridRel(m);
        const inScale = MAJOR.includes(rel);
        const isTonic = rel === 0;
        const isAnchor = rel === 4 || rel === 7;
        const isPing = pingM === m, isRef = activeRefM === m;
        if (inScale){
          const sTxt = st.keyKnown ? octInfo.format(m, solfIn(m, K)) : name(m);
          if (sTxt && (rowH >= 11*dpr || isTonic || isAnchor || isPing || isRef || labelMidiSet.has(m))){
            // 目前要唱的音＝純白粗體，Do 次之，其他退到後面；只有自己點來試聽的音才有底色
            if (isPing){
              const pillH = Math.min(Math.max(13*dpr, rowH - 2*dpr), 18*dpr);
              pg.fillStyle = 'rgba(244,236,216,0.92)';
              pg.beginPath();
              if (pg.roundRect) pg.roundRect(3*dpr, ym - pillH * 0.5, padL - 8*dpr, pillH, 4*dpr);
              else pg.rect(3*dpr, ym - pillH * 0.5, padL - 8*dpr, pillH);
              pg.fill();
            }
            pg.fillStyle = isPing ? '#090b10' : isRef ? '#fff' : isTonic ? 'rgba(255,255,255,.72)' : 'rgba(255,255,255,.5)';
            pg.font = (isPing || isRef ? '700 ' : isTonic ? '600 ' : '500 ') + rulerFs + 'px ' + font;
            pg.textAlign = 'right';
            pg.fillText(sTxt, padL - 12*dpr, ym, maxTxtW);
          }
        } else if (isPing || isRef){
          const pillH = Math.min(Math.max(12*dpr, rowH - 3*dpr), 16*dpr);
          const pillW = padL - 10*dpr;
          pg.fillStyle = isPing ? 'rgba(244,236,216,0.88)' : 'rgba(255,255,255,0.18)';
          pg.beginPath();
          if (pg.roundRect) pg.roundRect(3*dpr, ym - pillH * 0.5, pillW, pillH, 4*dpr);
          else pg.rect(3*dpr, ym - pillH * 0.5, pillW, pillH);
          pg.fill();
          pg.fillStyle = isPing ? '#090b10' : '#eef3ff';
          pg.font = '600 ' + (small ? 8.5 : 9.5)*dpr + 'px ' + font;
          pg.textAlign = 'center';
          pg.fillText(name(m), 3*dpr + pillW * 0.5, ym, pillW - 4*dpr);
        }
      }
    } else {
      // 絕對音名模式（C4 / D#4）：繪製精準 C 大調黑白鋼琴鍵（黑白鍵與絕對音名 100% 吻合，預留充足寬度絕不壓扁字）
      const whiteGrad = pg.createLinearGradient(0, 0, kw, 0);
      whiteGrad.addColorStop(0, th.w0);
      whiteGrad.addColorStop(1, th.w1);
      const whiteLitGrad = pg.createLinearGradient(0, 0, kw, 0);
      whiteLitGrad.addColorStop(0, '#5a554b');
      whiteLitGrad.addColorStop(1, '#cfc6b4');
      for (let m = lo - 1; m <= hi + 1; m++){
        if (isBlackKey(m)) continue;
        const p = ((m % 12) + 12) % 12;
        const extUp = (p===0||p===2||p===5||p===7||p===9) ? 0.5 : 0;
        const extDn = (p===2||p===4||p===7||p===9||p===11) ? 0.5 : 0;
        const kTop = y(m) - (0.5 + extUp) * rowH;
        const kBot = y(m) + (0.5 + extDn) * rowH;
        const kh = kBot - kTop;
        if (kBot < 0 || kTop > keyAreaH) continue;
        const isPing = pingM === m, isRef = activeRefM === m, isYou = activeYouM === m;
        pg.fillStyle = (isPing || isRef) ? whiteLitGrad : whiteGrad;
        pg.beginPath();
        if (pg.roundRect) pg.roundRect(0, kTop + 0.6*dpr, kw, Math.max(1, kh - 1.2*dpr), [0, 2.5*dpr, 2.5*dpr, 0]);
        else pg.rect(0, kTop + 0.6*dpr, kw, Math.max(1, kh - 1.2*dpr));
        pg.fill();
        pg.strokeStyle = 'rgba(0,0,0,.78)';
        pg.lineWidth = 1*dpr;
        pg.stroke();
        if (isYou){
          pg.fillStyle = youCol;
          pg.fillRect(kw - 2.5*dpr, kTop + 2*dpr, 2.5*dpr, Math.max(2*dpr, kh - 4*dpr));
        }
      }
      // 白鍵絕對音名（右對齊印於白鍵右區，永不與黑鍵重疊）
      const whiteMaxW = Math.max(14*dpr, kw - bw - 3*dpr);
      pg.textAlign = 'right';
      const showAllWhite = rowH >= 12 * dpr;
      for (let m = lo; m <= hi; m++){
        if (isBlackKey(m)) continue;
        const p = ((m % 12) + 12) % 12;
        const isC = p === 0, isPing = pingM === m, isRef = activeRefM === m;
        const wTxt = name(m);
        if (!showAllWhite && !isC && !isPing && !isRef && !labelMidiSet.has(m)) continue;
        const ym = y(m);
        if (ym < labelFs * 0.5 || ym > keyAreaH - labelFs * 0.5) continue;
        const inScale = st.keyKnown && MAJOR.includes(gridRel(m));
        pg.fillStyle = (isPing || isRef) ? '#0a0a0d' : (isC ? '#f4f7ff' : (inScale ? '#d2dcf0' : '#93a1b8'));
        pg.font = ((isC || isPing || isRef) ? '700 ' : '600 ') + labelFs + 'px ' + font;
        pg.fillText(wTxt, kw - 2.5*dpr, ym, whiteMaxW);
      }
      // 第 2 層：浮於白鍵交界上的烤漆黑鍵（# 升記號絕對音名）
      const blackMaxW = Math.max(12*dpr, bw - 3.5*dpr);
      const blackGrad = pg.createLinearGradient(0, 0, bw, 0);
      blackGrad.addColorStop(0, th.b0);
      blackGrad.addColorStop(0.84, th.b1);
      blackGrad.addColorStop(1, th.b2);
      for (let m = lo; m <= hi; m++){
        if (!isBlackKey(m)) continue;
        const ym = y(m), kh = Math.max(5*dpr, rowH * 0.78), kTop = ym - kh * 0.5;
        if (kTop + kh < 0 || kTop > keyAreaH) continue;
        const isPing = pingM === m, isRef = activeRefM === m, isYou = activeYouM === m;
        pg.fillStyle = 'rgba(0,0,0,.58)';
        pg.fillRect(0, kTop + 1.4*dpr, bw + 1.4*dpr, kh + 0.8*dpr);
        pg.fillStyle = (isPing || isRef) ? '#c8bc9e' : blackGrad;
        pg.beginPath();
        if (pg.roundRect) pg.roundRect(0, kTop, bw, kh, [0, 2.2*dpr, 2.2*dpr, 0]);
        else pg.rect(0, kTop, bw, kh);
        pg.fill();
        pg.strokeStyle = (isPing || isRef) ? 'rgba(255,248,230,.65)' : 'rgba(255,255,255,.11)';
        pg.lineWidth = 0.8*dpr;
        pg.stroke();
        if (kh >= 10*dpr){
          const inScale = st.keyKnown && MAJOR.includes(gridRel(m));
          pg.fillStyle = (isPing || isRef) ? '#0a0a0d' : (inScale ? '#eef3ff' : '#c0cde4');
          pg.font = ((isPing || isRef || inScale) ? '600 ' : '500 ') + sharpFs + 'px ' + font;
          pg.fillText(name(m), bw - 2*dpr, ym, blackMaxW);
        }
        if (isYou){
          pg.fillStyle = youCol;
          pg.fillRect(bw - 2.2*dpr, kTop + 1.5*dpr, 2.2*dpr, Math.max(2*dpr, kh - 3*dpr));
        }
      }
      pg.fillStyle = 'rgba(255,255,255,.08)';
      pg.fillRect(padL - 1*dpr, 0, 1*dpr, keyAreaH);
    }
    _pianoCache.key = pKey;
  }
  g.drawImage(_pianoCache.cv, 0, 0);
  if (pingM != null && pingM >= lo && pingM <= hi){
    const py = y(pingM);
    g.save();
    g.fillStyle = 'rgba(244,236,216,.10)';
    g.fillRect(padL, py - rowH * 0.45, W - padL, rowH * 0.9);
    g.strokeStyle = 'rgba(244,236,216,.65)'; g.lineWidth = 1.5*dpr;
    g.beginPath(); g.moveTo(padL, py); g.lineTo(W, py); g.stroke();
    // 試音當下於導引線旁顯示高對比音名徽章（同時列出絕對音名與首調唱名，例如 C4 · Do）
    const sfPing = st.keyKnown ? solfIn(pingM, K) : '';
    const nmPing = name(pingM);
    const pTxt = useNoteName ? (sfPing ? (nmPing + ' · ' + sfPing) : nmPing) : (sfPing ? (sfPing + ' · ' + nmPing) : nmPing);
    g.font = '700 ' + (11.5 * dpr) + 'px ' + font;
    const tw = g.measureText(pTxt).width;
    const bx = padL + 8*dpr, bh = 20*dpr, bwPill = tw + 14*dpr;
    const by = Math.max(4*dpr, Math.min(keyAreaH - bh - 4*dpr, py - bh * 0.5));
    g.fillStyle = 'rgba(18,22,32,.92)';
    g.beginPath();
    if (g.roundRect) g.roundRect(bx, by, bwPill, bh, 6*dpr); else g.rect(bx, by, bwPill, bh);
    g.fill();
    g.strokeStyle = 'rgba(244,236,216,.55)'; g.lineWidth = 1*dpr; g.stroke();
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#f8f2e4';
    g.fillText(pTxt, bx + 7*dpr, by + bh * 0.5);
    g.restore();
  }
  placeBigCue({g, x, y, lo, hi, h: Math.max(10*dpr, band*2), lt, d, xNow, dpr, W, H, lyBand, refShown, rowH, blindNow});
  placeLaneCue(xNow / dpr, W / dpr);
  // 播放線：一條上下淡出的細線，只畫到歌詞上緣（漸層只跟高度有關，存起來重用）
  {
    const nowBot = H - lyBand, gKey = nowBot + '|' + (d ? 1 : 0);
    if (_nowGlowCache.key !== gKey){
      const grd = g.createLinearGradient(0, 0, 0, nowBot), a = d ? .95 : .8;
      grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(.12, 'rgba(255,255,255,' + a + ')');
      grd.addColorStop(.88, 'rgba(255,255,255,' + a + ')'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      _nowGlowCache.key = gKey; _nowGlowCache.grd = grd;
    }
    g.fillStyle = _nowGlowCache.grd;
    // 碰到字就斷開一小段，線不穿過字
    const lx = Math.round(xNow - dpr * 0.75), lw = Math.max(1, Math.round(1.5 * dpr));
    let ly = 0;
    for (const l of topLbl.filter(l => l.x - 4*dpr < xNow && l.x + l.w + 4*dpr > xNow).sort((a, b) => a.y - b.y)){
      g.fillRect(lx, ly, lw, Math.max(0, l.y - l.h - 3*dpr - ly)); ly = l.y + 1*dpr;
    }
    g.fillRect(lx, ly, lw, Math.max(0, nowBot - ly));
  }
  if (!st.analyser){ flushLbl(); if (!d) _laneEdgeFade(g, padL, W, H - lyBand, dpr); return; }
  const col = {good:'#b9ffdc', warn:'#ffc48f', bad:'#ffc48f', neutral:'#c9d3e3', tail:'#c9d3e3', slide:'#ff9a4d'};   // tail＝音的收尾不判斷（跟其他不判斷一樣白灰，只留一種）、slide＝你開口滑上來（黃；紫色只給原唱）
  const yC = m => y(Math.max(vLo, Math.min(vHi, m)));
  const clipTop = topPad, clipBot = H - lyBand;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const last = ktv.pts[ktv.pts.length-1];
  // 純視覺絲滑曲線繪製（完全不動評分音準）：唱出可視上下界時自然淡出並於邊緣畫柔和方向三角（▲／▼），不再畫成死黏頂邊／底邊的水平條
  const drawSmoothRuns = (rawPts, getX, getDt, maxDt, lw, ghost) => {
    const runs = [];
    let cur = [];
    for (let k = 0; k < rawPts.length; k++){
      const b = rawPts[k];
      if (!b || b.m == null) continue;
      const bx = getX(b);
      if (bx < padL - 20*dpr) continue;
      if (cur.length){
        const a = cur[cur.length - 1].pt;
        const dt = getDt(a, b);
        if (dt < 0 || dt > maxDt || Math.abs(b.m - a.m) > 2.5 || (a.fold || 0) !== (b.fold || 0)){
          if (cur.length >= 2) runs.push(cur);
          cur = [];
        }
      }
      cur.push({ pt: b, x: bx, m: b.m });
    }
    if (cur.length >= 2) runs.push(cur);
    g.save();
    g.beginPath();
    g.rect(padL, clipTop, Math.max(1, W - padL), Math.max(1, clipBot - clipTop));
    g.clip();
    let lastOutTopX = -1e9, lastOutBotX = -1e9;
    const edgeMarkFs = Math.round(9.5 * dpr);
    for (const run of runs){
      // 3 點加權平滑（0.25 / 0.5 / 0.25）抹掉微幅像素鋸齒，保留真實旋律起伏與滑音
      const sm = new Array(run.length);
      const sy = new Array(run.length);
      for (let i = 0; i < run.length; i++){
        const mPrev = i > 0 ? run[i - 1].m : run[i].m;
        const mNext = i + 1 < run.length ? run[i + 1].m : run[i].m;
        sm[i] = 0.25 * mPrev + 0.5 * run[i].m + 0.25 * mNext;
        sy[i] = y(sm[i]);
      }
      const oct = run[0].pt.fold || 0;
      const baseAlpha = oct !== 0 ? 0.72 : 1;
      g.save();
      g.lineWidth = lw;
      if (oct !== 0) g.setLineDash([6*dpr, 4*dpr]);
      for (let i = 1; i < run.length; i++){
        const x1 = Math.max(padL, run[i - 1].x), y1 = sy[i - 1];
        const x2 = Math.max(padL, run[i].x), y2 = sy[i];
        if (x2 <= padL && x1 <= padL) continue;
        const mMid = (sm[i - 1] + sm[i]) * 0.5;
        const overTop = mMid - vHi, overBot = vLo - mMid;
        const over = Math.max(0, overTop, overBot);
        if (over > 1.35){
          if (!ghost && x2 >= padL + 8*dpr && x2 <= W - 8*dpr){
            if (overTop > 0.35 && x2 - lastOutTopX >= 28*dpr){
              lastOutTopX = x2;
              g.save();
              g.setLineDash([]);
              g.globalAlpha = 0.48;
              g.fillStyle = col[run[i].pt.cls || 'neutral'];
              g.font = '700 ' + edgeMarkFs + 'px ' + font;
              g.textAlign = 'center'; g.textBaseline = 'top';
              g.fillText('▲', x2, clipTop + 2*dpr);
              g.restore();
            } else if (overBot > 0.35 && x2 - lastOutBotX >= 28*dpr){
              lastOutBotX = x2;
              g.save();
              g.setLineDash([]);
              g.globalAlpha = 0.48;
              g.fillStyle = col[run[i].pt.cls || 'neutral'];
              g.font = '700 ' + edgeMarkFs + 'px ' + font;
              g.textAlign = 'center'; g.textBaseline = 'bottom';
              g.fillText('▼', x2, clipBot - 2*dpr);
              g.restore();
            }
          }
          continue;
        }
        const edgeFade = over > 0 ? Math.max(0.08, 1 - over / 1.35) : 1;
        const xm = (x1 + x2) * 0.5, ym = (y1 + y2) * 0.5;
        const x0 = i > 1 ? Math.max(padL, (run[i - 2].x + run[i - 1].x) * 0.5) : x1;
        const y0 = i > 1 ? (sy[i - 2] + sy[i - 1]) * 0.5 : y1;
        const cls = run[i].pt.cls || 'neutral';
        const isMutedSeg = !ghost && (cls === 'neutral' || cls === 'tail' || run[i].pt.mv);
        g.globalAlpha = baseAlpha * edgeFade;
        g.lineWidth = isMutedSeg ? Math.max(1.8*dpr, lw * 0.6) : lw;
        g.strokeStyle = ghost ? 'rgba(201,211,227,.35)' : (isMutedSeg ? 'rgba(201,211,227,.34)' : col[cls]);
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(x1, y1, xm, ym);
        if (i === run.length - 1) g.lineTo(x2, y2);
        g.stroke();
      }
      g.restore();
    }
    g.restore();
  };
  if (d){
    if (d.phase !== 'listen' && !d.paused && last && last.m != null && last.lt != null && (!d.curPts.length || d.curPts[d.curPts.length-1].lt !== last.lt)) d.curPts.push(last);
    drawSmoothRuns(d.ghostPts, p => x(p.lt), (a, b) => b.lt - a.lt, 0.16, 2*dpr, true);
    drawSmoothRuns(d.curPts, p => x(p.lt), (a, b) => b.lt - a.lt, 0.16, 4*dpr, false);
  } else {
    drawSmoothRuns(ktv.pts, p => xNow - ((now - p.t)/1000 + meLag) * pps, (a, b) => b.t - a.t, 160, 4*dpr, false);
    _laneEdgeFade(g, padL, W, H - lyBand, dpr);
  }
  const xMe = d ? (lt != null ? x(lt - meLag) : xNow) : xNow - meLag * pps;
  if (last && last.m != null && now - last.t < 150){
    const effOct = last.fold || 0;
    const outDir = last.m > vHi + 0.35 ? 1 : (last.m < vLo - 0.35 ? -1 : 0);
    const outDist = outDir > 0 ? (last.m - vHi) : (outDir < 0 ? (vLo - last.m) : 0);
    const yy = outDir > 0 ? (clipTop + 11*dpr) : (outDir < 0 ? (clipBot - 11*dpr) : yC(last.m));
    const dotCol = col[last.cls || 'neutral'];
    const drawBadge = (tag, borderCol, txtCol) => {
      g.save(); g.font = '700 '+(11.5*dpr)+'px '+font; g.textBaseline = 'middle'; g.textAlign = 'left';
      const tw = g.measureText(tag).width + 10*dpr, thH = 18*dpr;
      const tx = Math.max(padL + 4*dpr, Math.min(W - tw - 6*dpr, xMe + 13*dpr));
      const ty = Math.max(clipTop + thH/2 + 4*dpr, Math.min(clipBot - thH/2 - 4*dpr, yy));
      g.fillStyle = th.panel; g.strokeStyle = borderCol; g.lineWidth = 1.2*dpr;
      if (g.roundRect){ g.beginPath(); g.roundRect(tx, ty - thH/2, tw, thH, 9*dpr); g.fill(); g.stroke(); }
      else { g.fillRect(tx, ty - thH/2, tw, thH); g.strokeRect(tx, ty - thH/2, tw, thH); }
      g.fillStyle = txtCol; g.fillText(tag, tx + 5*dpr, ty);
      g.restore();
    };
    const breath = Math.min(1, Math.max(0, ((st.rms || 0) - 0.004) / 0.075));
    if (outDir !== 0 && effOct === 0){
      // 唱出可視上下界：於畫布邊緣繪製柔和方向三角指示（▲／▼）並隨超出距離自然淡出
      const triFade = Math.max(0.38, 0.88 - Math.min(0.5, Math.max(0, outDist - 0.35) * 0.07));
      const triR = (6.2 + breath * 2.2) * dpr;
      g.save();
      g.fillStyle = dotCol;
      g.globalAlpha = triFade * 0.22;
      g.beginPath(); g.arc(xMe, yy, triR * 1.9, 0, Math.PI*2); g.fill();
      g.globalAlpha = triFade;
      g.beginPath();
      if (outDir > 0){
        g.moveTo(xMe, yy - triR);
        g.lineTo(xMe - triR * 0.95, yy + triR * 0.72);
        g.lineTo(xMe + triR * 0.95, yy + triR * 0.72);
      } else {
        g.moveTo(xMe, yy + triR);
        g.lineTo(xMe - triR * 0.95, yy - triR * 0.72);
        g.lineTo(xMe + triR * 0.95, yy - triR * 0.72);
      }
      g.closePath();
      g.fill();
      g.restore();
      drawBadge((outDir > 0 ? '▲ ' : '▼ ') + ((st.keyKnown && solfIn(Math.round(last.m), K)) || name(Math.round(last.m))), 'rgba(240,180,60,.55)', '#ffd166');
    } else {
      // 音量呼吸光暈：隨氣息與音量強弱微微擴散，直覺感受副歌強弱動態（零文字干擾）
      const haloR = (9.5 + breath * 8.5) * dpr;
      g.save();
      g.fillStyle = dotCol; g.globalAlpha = 0.16 + breath * 0.22;
      g.beginPath(); g.arc(xMe, yy, haloR, 0, Math.PI*2); g.fill();
      g.restore();
      if (effOct !== 0){
        g.save();
        g.strokeStyle = dotCol; g.lineWidth = 2.5*dpr; g.fillStyle = 'rgba(14,16,21,.85)';
        g.beginPath(); g.arc(xMe, yy, 7*dpr, 0, Math.PI*2); g.fill(); g.stroke();
        g.restore();
        drawBadge((effOct < 0 ? '−' : '+') + (Math.abs(effOct) * 8) + '度', 'rgba(125,156,255,.65)', '#dce6ff');
      } else {
        g.fillStyle = dotCol; g.beginPath(); g.arc(xMe, yy, 7.2*dpr, 0, Math.PI*2); g.fill();
      }
    }
    g.font = '700 '+(14*dpr)+'px '+font; g.textBaseline = 'middle'; g.textAlign = 'left';
    const glyphY = v => Math.max(clipTop + 9*dpr, Math.min(clipBot - 9*dpr, v));
    const cue = ui.cueTxt && !ui.cueCls.includes('stale') && /^(warn|bad)$/.test(ui.cueCls) ? ui.cueTxt : '';
    if ($('app').classList.contains('singStage')){
      // 寬版：要你往上還是往下，直接寫在圓點右邊、彩帶下緣（高度跟著彩帶，不跟著圓點抖），眼睛不用離開正在唱的地方
      if (cue && last.tgt != null){
        ui.cueM = last.tgt;
        const gap = Math.abs(last.tgt - last.m); ui.cueFar = gap > (ui.cueFar ? .9 : 1.2);   // 差超過一個半音才算差很多；兩個門檻，字才不會來回跳
      }
      if (cue && ui.cueM != null){
        const s = (cue.startsWith('偏低') ? '▲ ' : cue.startsWith('偏高') ? '▼ ' : '') + cue.split('・').pop() + (ui.cueFar ? '' : '一點'), tx = xMe + 24*dpr, ty = glyphY(yC(ui.cueM) + 36*dpr);
        g.font = '700 ' + (19*dpr) + 'px ' + font; g.lineJoin = 'round'; g.lineWidth = 5*dpr; g.strokeStyle = 'rgba(14,14,18,.9)'; g.strokeText(s, tx, ty); g.fillStyle = '#ffb27a'; g.fillText(s, tx, ty);
      }
    } else if (last.tgt != null && ui.offSince && now - ui.offSince > 300){   // off target for a while: an arrow toward the target
      const up = last.tgt > last.m; g.font = '700 '+(18*dpr)+'px '+font; g.textAlign = 'center'; g.fillStyle = dotCol; g.fillText(up ? '▲' : '▼', xMe, glyphY(yy + (up ? -22 : 23)*dpr)); g.textAlign = 'left';
    }
  }
  flushLbl();
}
// 按住音高條左側鋼琴鍵持續發聲（真實 2 層黑白鍵 12 半音含 # 精準命中），可上下滑鍵無縫切換，放開柔和淡出
(function wireLaneAxisTone(){
  const cv = $('lane'); if (!cv) return;
  let hold = null, holdM = null, holdPid = null;
  const isBk = m => { const p = ((m % 12) + 12) % 12; return p===1||p===3||p===6||p===8||p===10; };
  const pickPianoKey = (cx, cy) => {
    const ax = ui.laneAxis;
    if (!ax || ui.klineMode) return null;
    if (cy < 0 || cy > ax.maxY) return null;
    if (ax.lo != null && ax.hi != null && ax.rowH > 0){
      const axHi = ax.vHi != null ? ax.vHi : ax.hi, yOf = m => ax.top + (axHi - m + 0.5) * ax.rowH;
      if (ax.mode === 'solf'){
        const mf = Math.round(axHi - ((cy - ax.top) / ax.rowH - 0.5));
        const cm = Math.max(ax.lo, Math.min(ax.hi, mf));
        return { m: cm, y: yOf(cm), name: name(cm) };
      }
      const bw = ax.bw || (ax.padL * 0.50);
      // 先判上層烤漆黑鍵（# 升記號）
      if (cx <= bw + 2){
        let bestBk = null, bestD = ax.rowH * 0.44;
        for (let m = ax.lo; m <= ax.hi; m++){
          if (!isBk(m)) continue;
          const d = Math.abs(cy - yOf(m));
          if (d <= bestD){ bestD = d; bestBk = m; }
        }
        if (bestBk != null) return { m: bestBk, y: yOf(bestBk), name: name(bestBk) };
      }
      // 再判底層交錯白鍵
      for (let m = ax.lo - 1; m <= ax.hi + 1; m++){
        if (isBk(m)) continue;
        const p = ((m % 12) + 12) % 12;
        const extUp = (p===0||p===2||p===5||p===7||p===9) ? 0.5 : 0;
        const extDn = (p===2||p===4||p===7||p===9||p===11) ? 0.5 : 0;
        const kTop = yOf(m) - (0.5 + extUp) * ax.rowH;
        const kBot = yOf(m) + (0.5 + extDn) * ax.rowH;
        if (cy >= kTop && cy <= kBot){
          const cm = Math.max(ax.lo, Math.min(ax.hi, m));
          return { m: cm, y: yOf(cm), name: name(cm) };
        }
      }
      const mf = Math.round(axHi - ((cy - ax.top) / ax.rowH - 0.5));
      const cm = Math.max(ax.lo, Math.min(ax.hi, mf));
      return { m: cm, y: yOf(cm), name: name(cm) };
    }
    if (!ax.labels || !ax.labels.length) return null;
    let best = null, bestD = 28;
    for (const lb of ax.labels){
      const d = Math.abs(cy - lb.y);
      if (d < bestD){ bestD = d; best = lb; }
    }
    return best;
  };
  const hitAxis = e => {
    const ax = ui.laneAxis;
    if (!ax || ui.klineMode) return null;
    const r = cv.getBoundingClientRect();
    const cx = e.clientX - r.left, cy = e.clientY - r.top;
    if (cx < 0 || cx > ax.padL + 6 || cy < 0 || cy > ax.maxY) return null;
    return pickPianoKey(cx, cy);
  };
  const stopHold = () => {
    if (hold){ hold.stop(); hold = null; }
    holdM = null; holdPid = null;
    if (ui.lanePing && ui.lanePing.until === Infinity){
      ui.lanePing.until = performance.now() + 950;
      if (typeof PerfSched !== 'undefined') PerfSched.wake(true);
      setTimeout(() => { if (typeof drawLane === 'function') drawLane(performance.now()); }, 980);
    }
  };
  // 音高跑道滑鼠／觸控左右拖曳快轉：開始前、播放中與錄唱中皆可向左／右拉動時間軸，放開立刻跳轉！
  let scrubPid = null;
  const canScrubLane = e => {
    if (ktv.solo || !ktv.videoId || ui.state === 'drill' || ui.klineMode) return false;
    const ax = ui.laneAxis;
    const r = cv.getBoundingClientRect();
    const cx = e.clientX - r.left;
    return !ax || cx > ax.padL + 6;
  };
  const hitWord = e => {
    const hits = ui.laneWordHits;
    if (!hits || !hits.length || ktv.solo || !ktv.videoId || ui.state === 'drill') return null;
    const r = cv.getBoundingClientRect();
    const cx = e.clientX - r.left, cy = e.clientY - r.top;
    for (let i = 0; i < hits.length; i++){
      const h = hits[i];
      if (cx >= h.x0 - 3 && cx <= h.x1 + 3 && cy >= h.y0 && cy <= h.y1) return h;
    }
    return null;
  };
  const endScrub = (commit, upEvt) => {
    const sc = ui.laneScrub;
    ui.laneScrub = null;
    scrubPid = null;
    const chip = $('laneScrubChip');
    if (chip) chip.hidden = true;
    cv.style.cursor = '';
    if (commit && sc && sc.moved < 6 && upEvt && typeof seekPlay === 'function'){
      const wh = hitWord(upEvt);
      if (wh && isFinite(wh.t)){
        const targetT = Math.max(0, wh.t - 1.0);
        if (ui.state === 'singing'){
          if (typeof clearLiveCues === 'function') clearLiveCues();
          if ($('kVerdict')) $('kVerdict').hidden = true;
          ui.pendingVerdict = null;
        }
        ktv.hold = null; ktv.pin = null;
        if (ktv.rec) ktv.lastSync = 0;
        if (wh.k >= 0){ ktv.i = wh.k; if (typeof renderKtv === 'function') renderKtv(); }
        seekPlay(targetT, ktv.rec ? !ktv.paused : true);
        if (typeof toast === 'function') toast('跳至「' + wh.text + '」前 1 秒（' + mmss(targetT) + '）', 1300, 'now');
        if (typeof drawLane === 'function') drawLane(performance.now());
        return;
      }
    }
    if (commit && sc && sc.moved >= 6 && isFinite(sc.curT) && typeof seekPlay === 'function'){
      if (ui.state === 'singing'){
        if (typeof clearLiveCues === 'function') clearLiveCues();
        if ($('kVerdict')) $('kVerdict').hidden = true;
        ui.pendingVerdict = null;
      }
      ktv.hold = null; ktv.pin = null;
      if (ktv.rec) ktv.lastSync = 0;
      if (ktv.times && ktv.times.length){
        const lt2 = sc.curT - ktv.offset;
        const kk = lastLE(ktv.times, lt2 + 0.4);
        if (kk >= 0){ ktv.i = kk; if (typeof renderKtv === 'function') renderKtv(); }
      }
      seekPlay(Math.max(0, sc.curT), ktv.rec ? !ktv.paused : true);
    }
    if (typeof drawLane === 'function') drawLane(performance.now());
  };
  cv.addEventListener('pointerdown', e => {
    if (e.button && e.button > 0) return;
    const lb = hitAxis(e);
    if (lb){
      e.preventDefault();
      stopHold();
      hold = playTone(lb.m, 'hold', { vol: Math.max(0.22, st.vol), muteMic: !ktv.rec });
      holdM = lb.m;
      holdPid = e.pointerId;
      try { cv.setPointerCapture(e.pointerId); } catch(err){}
      ui.lanePing = { m: lb.m, until: Infinity };
      if (!ktv.rec) st.mutedUntil = performance.now() + 60000;
      if (typeof PerfSched !== 'undefined') PerfSched.wake(true);
      drawLane(performance.now());
      return;
    }
    if (canScrubLane(e)){
      e.preventDefault();
      const baseT = (typeof activePlayTime === 'function' ? activePlayTime() : null) ?? ytTime() ?? 0;
      const startT = (ui.state === 'ready' && !ktv.playing && baseT < 0.25 && ktv.times && ktv.times.length)
        ? Math.max(0, ktv.times[Math.max(0, ktv.i)] + ktv.offset - 0.6) : baseT;
      ui.laneScrub = { startX: e.clientX, startT, curT: startT, moved: 0, pps: Math.max(40, ui.lanePpsCss || 110) };
      scrubPid = e.pointerId;
      cv.style.cursor = 'grabbing';
      try { cv.setPointerCapture(e.pointerId); } catch(err){}
      if (typeof PerfSched !== 'undefined') PerfSched.wake(true);
    }
  });
  cv.addEventListener('pointermove', e => {
    if (hold && (holdPid == null || e.pointerId === holdPid)){
      const r = cv.getBoundingClientRect();
      const lb = pickPianoKey(e.clientX - r.left, e.clientY - r.top);
      if (lb && lb.m !== holdM){
        holdM = lb.m;
        hold.setMidi(lb.m);
        ui.lanePing = { m: lb.m, until: Infinity };
        drawLane(performance.now());
      }
      st.mutedUntil = performance.now() + 60000;
      return;
    }
    if (ui.laneScrub && (scrubPid == null || e.pointerId === scrubPid)){
      const dx = e.clientX - ui.laneScrub.startX;
      ui.laneScrub.moved = Math.max(ui.laneScrub.moved, Math.abs(dx));
      const maxD = Math.max(ktv.videoDur || 0, (ktv.times && ktv.times.length) ? (ktv.times[ktv.times.length - 1] + 15) : 300);
      ui.laneScrub.curT = Math.max(0, Math.min(maxD, ui.laneScrub.startT - dx / ui.laneScrub.pps));
      const chip = $('laneScrubChip');
      if (chip && ui.laneScrub.moved >= 6){
        chip.textContent = '跳至 ' + mmss(ui.laneScrub.curT) + (ktv.rec ? ' · 放開即跳轉' : ' · 放開即從這裡開唱');
        chip.hidden = false;
      }
      drawLane(performance.now());
      return;
    }
    if (!ktv.rec && hitAxis(e)) cv.style.cursor = 'pointer';
    else if (hitWord(e)) cv.style.cursor = 'pointer';
    else if (canScrubLane(e)) cv.style.cursor = 'grab';
    else cv.style.cursor = '';
  });
  cv.addEventListener('pointerup', e => { stopHold(); if (ui.laneScrub && (scrubPid == null || e.pointerId === scrubPid)) endScrub(true, e); });
  cv.addEventListener('pointercancel', () => { stopHold(); endScrub(false); });
  cv.addEventListener('lostpointercapture', () => { stopHold(); endScrub(false); });
  window.addEventListener('blur', () => { stopHold(); endScrub(false); });
})();

// =====================================================================
// 20A：3 軌混音台（🎤 原唱人聲 ＋ 🎸 背景伴奏 ＋ 🎹 音名導唱）
// =====================================================================
const mix = {
  vocOn: true, vocVol: 1.0,
  instOn: true, instVol: 1.0,
  guideOn: false, guideVol: 0.65,
  readyVid: '', busyVid: '', stage: '', err: '',
  stemsActive: false,
  vocEl: null, instEl: null,
  aiMode: false, aiHasModel: false, aiShared: false, aiVer: '', aiReadyVid: '', aiBusyVid: '', aiStage: '', aiErr: '', aiEl: null, aiPollTimer: 0, aiAutoPrepTimer: 0, aiAutoStarted: new Set(), _wantAiVid: '',
  keyShift: 0, pitchGraph: null, pitchReady: false,
  playRate: 1,
  guide: null, guideVoices: [], guideSched: new Set(), guideLastLt: -999,
  guideMidi: null, guideSounding: false, guideSilentAt: 0,
  autoStarted: new Set(),
  pollTimer: 0, lastVid: ''
};
function mixNeedStems(){
  return !!(mix.aiMode || mix.keyShift !== 0 || !mix.vocOn || !mix.instOn || mix.vocVol < 0.99 || mix.instVol < 0.99);
}
const MIX_RATE_MIN = 0.5, MIX_RATE_MAX = 1.5, MIX_RATE_STEP = 0.05;
const MIX_RATES = Array.from({ length: Math.round((MIX_RATE_MAX - MIX_RATE_MIN) / MIX_RATE_STEP) + 1 }, (_, i) => Math.round((MIX_RATE_MIN + i * MIX_RATE_STEP) * 20) / 20);
function mixClampRate(rate){
  const n = Number(rate);
  if (!isFinite(n)) return 1;
  const clamped = Math.max(MIX_RATE_MIN, Math.min(MIX_RATE_MAX, n));
  return Math.round(clamped * 20) / 20;
}
function mixFmtRateNum(r){
  const n = mixClampRate(r);
  return Math.abs(n - 1) < 0.001 ? '1' : n.toFixed(2);
}
function mixApplyYtRate(r){
  if (!ktv.player || typeof ktv.player.setPlaybackRate !== 'function') return;
  try {
    const avail = (typeof ktv.player.getAvailablePlaybackRates === 'function') ? ktv.player.getAvailablePlaybackRates() : null;
    if (!Array.isArray(avail) || !avail.length || avail.some(x => Math.abs(Number(x) - r) < 0.005)) {
      ktv.player.setPlaybackRate(r);
    } else {
      // 現代桌面 YouTube 常在 getAvailablePlaybackRates() 僅列 0.25 檔位時仍直接接受 0.05 步進；嘗試設目標倍率並防報錯
      ktv.player.setPlaybackRate(r);
    }
  } catch(e){}
}
function mixApplyRateToEl(a, r){
  if (!a) return;
  try {
    if ('preservesPitch' in a) a.preservesPitch = true;
    else if ('webkitPreservesPitch' in a) a.webkitPreservesPitch = true;
    if (Math.abs((a.playbackRate || 1) - r) > 0.005) a.playbackRate = r;
  } catch(e){}
}
function mixSetRate(rate){
  const r = mixClampRate(rate == null ? 1 : rate);
  mix.playRate = r;
  mix._ytRateSyncKey = '';
  if (!ktv.quick){
    ktv.rate = r;
    mixApplyYtRate(r);
  }
  mixApplyRateToEl(mix.vocEl, r);
  mixApplyRateToEl(mix.instEl, r);
  mixApplyRateToEl(mix.aiEl, r);
  mixUpdateBtn();
  if ($('mixPop') && !$('mixPop').hidden) renderMixPop();
  if (window.__singChords && typeof window.__singChords.syncRateUI === 'function') window.__singChords.syncRateUI();
}
function mixStepRate(delta){
  const cur = mixClampRate(mix.playRate || 1);
  const nxt = mixClampRate(cur + delta * MIX_RATE_STEP);
  if (Math.abs(nxt - cur) < 0.001) return;
  mixSetRate(nxt);
}
// ---- 升降 Key 即時變調器（AudioWorklet 雙重疊漢寧窗延遲線：不改速度、零爆音、semi===0 直通）----
const PITCH_WORKLET_CODE = `
class PitchShiftProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors(){ return [{ name:'semi', defaultValue:0, minValue:-12, maxValue:12 }]; }
  constructor(){
    super();
    this.N = 8192; this.M = this.N - 1; this.W = 2048;
    this.buf = [new Float32Array(this.N), new Float32Array(this.N)];
    this.wp = 0; this.ph = 0;
  }
  process(inputs, outputs, params){
    const inp = inputs[0], out = outputs[0];
    if (!inp || !inp.length || !out || !out.length) return true;
    const semi = params.semi[0] || 0;
    const chs = Math.min(inp.length, out.length, 2);
    const len = out[0].length;
    if (Math.abs(semi) < 0.01){
      for (let c = 0; c < chs; c++){
        const ic = inp[c], oc = out[c], bc = this.buf[c];
        let w = this.wp;
        for (let i = 0; i < len; i++){ const v = ic[i] || 0; bc[w] = v; oc[i] = v; w = (w + 1) & this.M; }
      }
      this.wp = (this.wp + len) & this.M;
      return true;
    }
    const rate = (1 - Math.pow(2, semi / 12)) / this.W;
    let w0 = this.wp, ph0 = this.ph;
    for (let c = 0; c < chs; c++){
      const ic = inp[c], oc = out[c], bc = this.buf[c];
      let w = w0, ph = ph0;
      for (let i = 0; i < len; i++){
        bc[w] = ic[i] || 0;
        let p1 = ph;
        let p2 = ph + 0.5; if (p2 >= 1) p2 -= 1;
        const d1 = p1 * this.W + 16, d2 = p2 * this.W + 16;
        const r1 = (w - d1 + this.N) & this.M;
        const i1 = Math.floor(r1), f1 = r1 - i1;
        const s1 = bc[i1] * (1 - f1) + bc[(i1 + 1) & this.M] * f1;
        const r2 = (w - d2 + this.N) & this.M;
        const i2 = Math.floor(r2), f2 = r2 - i2;
        const s2 = bc[i2] * (1 - f2) + bc[(i2 + 1) & this.M] * f2;
        const g1 = 0.5 * (1 - Math.cos(6.283185307179586 * p1));
        oc[i] = s1 * g1 + s2 * (1 - g1);
        w = (w + 1) & this.M;
        ph += rate;
        if (ph >= 1) ph -= 1; else if (ph < 0) ph += 1;
      }
      if (c === chs - 1){ w0 = w; ph0 = ph; }
    }
    this.wp = w0; this.ph = ph0;
    return true;
  }
}
registerProcessor('pitch-shifter', PitchShiftProcessor);
`;
async function mixEnsurePitchGraph(){
  const ctx = ensureCtx();
  if (ctx.state === 'suspended'){ try { ctx.resume(); } catch(e){} }
  if (!mix.pitchGraph){
    if (!ctx.audioWorklet) return null;
    try {
      if (!mix._pwLoaded){
        const blob = new Blob([PITCH_WORKLET_CODE], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        await ctx.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        mix._pwLoaded = true;
      }
      const node = new AudioWorkletNode(ctx, 'pitch-shifter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      const vocG = ctx.createGain(), instG = ctx.createGain(), aiG = ctx.createGain();
      vocG.connect(node); instG.connect(node); aiG.connect(node);
      // 總輸出加限幅器：人聲＋伴奏疊加偶爾超過 1（副歌劈），threshold −1 dB、ratio 20、attack 3 ms
      const lim = ctx.createDynamicsCompressor();
      try { lim.threshold.value = -1; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.1; } catch(e){}
      node.connect(lim); lim.connect(ctx.destination);
      mix.pitchGraph = { ctx, node, vocG, instG, aiG, lim, wired: new WeakMap() };
    } catch(e){
      return null;
    }
  }
  const pg = mix.pitchGraph;
  const attach = (elAudio, gainNode) => {
    if (!elAudio || pg.wired.has(elAudio)) return;
    try {
      const src = pg.ctx.createMediaElementSource(elAudio);
      src.connect(gainNode);
      pg.wired.set(elAudio, src);
      elAudio.volume = 1;
    } catch(e){}
  };
  if (mix.vocEl) attach(mix.vocEl, pg.vocG);
  if (mix.instEl) attach(mix.instEl, pg.instG);
  if (mix.aiEl) attach(mix.aiEl, pg.aiG);
  try { pg.node.parameters.get('semi').setTargetAtTime(mix.keyShift || 0, pg.ctx.currentTime, 0.02); } catch(e){}
  mix.pitchReady = true;
  return pg;
}
async function mixSetKey(semi){
  semi = Math.max(-12, Math.min(12, Math.round(semi || 0)));
  mix.keyShift = semi;
  if (typeof applyMelShiftRange === 'function') applyMelShiftRange();
  else ktv.melShift = (ktv.octShift || 0) + semi;
  if (mix.guideVoices && mix.guideVoices.length){
    for (const v of mix.guideVoices){ try { v.stop(); } catch(e){} }
    mix.guideVoices = [];
  }
  if (mix.guideSched) mix.guideSched.clear();
  const vid = String(ktv.videoId || '').trim();
  const needStems = mixNeedStems();
  if (semi !== 0 && vid){
    if (mix.readyVid === vid && mix.vocEl && mix.instEl){
      const pg = await mixEnsurePitchGraph();
      if (!pg){ toast('這個瀏覽器不支援即時升降 Key（請用 Chrome／Edge）', 2600, 'now'); }
      mixActivateStems(true);
    } else if (mix.busyVid !== vid && ktv.server){
      toast('正在背景拆軌（約 5 秒），完成自動套用 ' + (semi > 0 ? '+' + semi : semi) + ' 半音', 2600, 'now');
      mixStartSplit();
    }
  } else {
    if (mix.pitchGraph){
      try { mix.pitchGraph.node.parameters.get('semi').setTargetAtTime(0, mix.pitchGraph.ctx.currentTime, 0.02); } catch(e){}
    }
    mixActivateStems(needStems);
  }
  applyVol();
  mixUpdateBtn();
  if (window.__singChords && typeof window.__singChords.syncRateUI === 'function') window.__singChords.syncRateUI();
  if (window.__singChords && typeof window.__singChords.refresh === 'function') window.__singChords.refresh();
  if (typeof renderTitle === 'function') renderTitle();
  if ($('mixPop') && !$('mixPop').hidden) renderMixPop();
  if (semi === 0) toast('已回到原調', 1200, 'now');
  else if (mix.readyVid === vid && mix.vocEl && mix.instEl) toast((semi > 0 ? '升 ' + semi : '降 ' + Math.abs(semi)) + ' 半音', 1200, 'now');
}
function mixGuideGain(){
  return Math.max(0.015, Math.min(0.26, st.vol * 0.9 * mix.guideVol * (ktv.vol / 80)));
}
function mixStopGuide(){
  if (mix.guide){ mix.guide.stop(); mix.guide = null; }
  if (mix.guideVoices && mix.guideVoices.length){
    for (const v of mix.guideVoices){ try { v.stop(); } catch(e){} }
    mix.guideVoices = [];
  }
  if (mix.guideSched) mix.guideSched.clear();
  mix.guideLastLt = -999;
  mix.guideMidi = null;
  mix.guideNoteKey = '';
  mix.guideSounding = false;
  mix.guideSilentAt = 0;
}
function mixPauseAll(){
  mixStopGuide();
  try { if (mix.vocEl) mix.vocEl.pause(); } catch(e){}
  try { if (mix.instEl) mix.instEl.pause(); } catch(e){}
  try { if (mix.aiEl) mix.aiEl.pause(); } catch(e){}
}
function mixStemsPlayable(){
  if (!mix.stemsActive || !mix.readyVid || mix.readyVid !== ktv.videoId || !mix.vocEl || !mix.instEl) return false;
  const needVoc = !!(mix.vocOn && mix.vocVol > 0.01);
  const needInst = !!(mix.instOn && mix.instVol > 0.01);
  const useAi = !!(mix.aiMode && mix.aiReadyVid === ktv.videoId && mix.aiEl);
  if (needVoc && (useAi ? mix.aiEl.readyState < 2 : mix.vocEl.readyState < 2)) return false;
  if (needInst && mix.instEl.readyState < 2) return false;
  return true;
}
// 伺服器給的 gain_db（只會是 −9～0）→ 線性倍數；沒給就 1
function mixDbGain(db){ const v = Number(db); return isFinite(v) ? Math.pow(10, Math.max(-9, Math.min(0, v)) / 20) : 1; }
function mixApplyVolumes(){
  const master = Math.max(0, Math.min(1, (ktv.vol || 0) / 100));
  const playable = mixStemsPlayable();
  const useAi = !!(playable && mix.vocOn && mix.aiMode && mix.aiReadyVid === ktv.videoId && mix.aiEl);
  // 響度匹配（12-04）：切到拆軌播放時繞過了 YouTube 的響度正規化 → 乘上「疊加後對齊 −14 LUFS」的增益（AI＋伴奏用 AI 那組）
  const lg = useAi ? (mix.aiGain || 1) : (mix.stemGain || 1);
  const vVol = (playable && mix.vocOn && !useAi) ? Math.max(0, Math.min(1, mix.vocVol * master * lg)) : 0;
  const aVol = useAi ? Math.max(0, Math.min(1, mix.vocVol * master * lg)) : 0;
  const iVol = (playable && mix.instOn) ? Math.max(0, Math.min(1, mix.instVol * master * lg)) : 0;
  const pg = mix.pitchGraph;
  if (mix.vocEl){
    if (pg && pg.wired.has(mix.vocEl)){
      mix.vocEl.volume = 1;
      try { pg.vocG.gain.setTargetAtTime(vVol, pg.ctx.currentTime, 0.02); } catch(e){}
    } else {
      mix.vocEl.volume = vVol;
    }
  }
  if (mix.aiEl){
    if (pg && pg.wired.has(mix.aiEl)){
      mix.aiEl.volume = 1;
      try { pg.aiG.gain.setTargetAtTime(aVol, pg.ctx.currentTime, 0.02); } catch(e){}
    } else {
      mix.aiEl.volume = aVol;
    }
  }
  if (mix.instEl){
    if (pg && pg.wired.has(mix.instEl)){
      mix.instEl.volume = 1;
      try { pg.instG.gain.setTargetAtTime(iVol, pg.ctx.currentTime, 0.02); } catch(e){}
    } else {
      mix.instEl.volume = iVol;
    }
  }
  if (mix.guide && mix.guide.setVol && mix.guideSounding) mix.guide.setVol(mixGuideGain());
  if (mix.guideVoices && mix.guideVoices.length){
    const gv = mixGuideGain();
    for (const v of mix.guideVoices){ if (v && v.setVol) v.setVol(gv); }
  }
}
const MIX_ICO = {
  voc: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 14 0"/><path d="M17.5 5.5a4 4 0 0 1 0 5M20.3 3.4a8 8 0 0 1 0 9.2"/></svg>',
  vocOff: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.6 9.7A4 4 0 1 0 8.4 4.4M3 20a7 7 0 0 1 11.6-5.3M17 20a7 7 0 0 0-.4-2.3M3 3l18 18"/></svg>',
  music: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  musicOff: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V9M13 4.3 21 3v11M3 3l18 18"/><circle cx="6" cy="18" r="3"/></svg>',
  piano: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v8M15 5v8M7 13v6M12 13v6M17 13v6"/></svg>',
  spark: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>',
  sliders: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>',
  spin: '<svg class="ico spin" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.2-8.5"/></svg>'
};
function mixUpdateBtn(){
  const b = $('mixBtn');
  const pr = mix.playRate || 1;
  const custom = mix.aiMode || mix.guideOn || (mix.keyShift !== 0) || (pr !== 1) || (mix.stemsActive && (!mix.vocOn || !mix.instOn || mix.vocVol < 0.99 || mix.instVol < 0.99));
  if (b){
    b.classList.toggle('on', !!custom);
    const tags = [];
    if (mix.aiMode) tags.push('AI我唱');
    if (mix.keyShift !== 0) tags.push((mix.keyShift > 0 ? '+' : '') + mix.keyShift + 'Key');
    if (pr !== 1) tags.push(pr + 'x');
    if (mix.stemsActive && !mix.vocOn) tags.push('關人聲');
    if (mix.guideOn) tags.push('導唱');
    b.innerHTML = MIX_ICO.sliders + '<span>' + (tags.length ? tags.join('·') : '混音') + '</span>';
  }
  const vid = String(ktv.videoId || '').trim();
  const show = !!(vid && ktv.song && !ktv.solo);
  const ready = !!(show && mix.readyVid === vid && mix.vocEl && mix.instEl);
  const busy = !!(show && mix.busyVid === vid);
  const aiReady = !!(show && mix.aiReadyVid === vid && mix.aiEl);
  // 新手 12-04：背景自動預備（沒人按）不顯示轉圈「AI轉聲」，免得像是自己按到；只有使用者按了 AI 我唱才顯示轉圈
  const aiBusy = !!(show && mix.aiBusyVid === vid && mix._wantAiVid === vid);
  const hasMel = !!(ktv.melody && Array.isArray(ktv.melody.notes) && ktv.melody.notes.length);
  for (const [barId, vocId, instId, guideId, aiId] of [
    ['railMixBar', 'railMixVoc', 'railMixInst', 'railMixGuide', 'railMixAi'],
    ['lmMixBar', 'lmMixVoc', 'lmMixInst', 'lmMixGuide', 'lmMixAi']
  ]){
    const bar = $(barId);
    if (!bar) continue;
    bar.hidden = !show;
    if (!show) continue;
    const rv = $(vocId), ri = $(instId), rg = $(guideId), ra = $(aiId);
    if (rv){
      const vocCls = busy ? ' busy' : (ready ? (mix.vocOn ? (mix.aiMode ? '' : ' on') : ' muted') : ' on');
      rv.className = 'rmBtn' + vocCls;
      rv.innerHTML = busy ? (MIX_ICO.spin + '<span>拆軌中</span>') : ((ready && !mix.vocOn ? MIX_ICO.vocOff : MIX_ICO.voc) + '<span>原唱</span>');
      rv.title = mix.aiMode ? '點擊切回原唱人聲' : (ready ? (mix.vocOn ? '點擊關閉原唱人聲' : '點擊開啟原唱人聲') : '點擊自動拆出人聲與伴奏（約 4～6 秒）並關閉人聲');
    }
    if (ri){
      ri.className = 'rmBtn' + (ready ? (mix.instOn ? ' on' : ' muted') : ' on');
      ri.innerHTML = (ready && !mix.instOn ? MIX_ICO.musicOff : MIX_ICO.music) + '<span>伴奏</span>';
    }
    if (rg){
      rg.disabled = !hasMel;
      rg.className = 'rmBtn' + (mix.guideOn ? ' on' : '');
      // 12-18 想學唱歌的人（複評）：「導唱」→「導唱中」字變多、按鈕變寬，把整排擠成兩行 → 字不變，開著就亮（跟原唱／伴奏一樣）
      rg.innerHTML = MIX_ICO.piano + '<span>導唱</span>';
      rg.setAttribute('aria-pressed', mix.guideOn ? 'true' : 'false');
    }
    if (ra){
      ra.hidden = !mix.aiHasModel;
      if (mix.aiHasModel){
        const lbl = mix.aiShared ? 'AI試聽' : 'AI我唱';
        ra.className = 'rmBtn' + (aiBusy ? ' busy' : (mix.aiMode && aiReady && mix.vocOn ? ' ai' : ''));
        ra.innerHTML = aiBusy ? (MIX_ICO.spin + '<span>AI轉聲</span>') : (MIX_ICO.spark + '<span>' + lbl + '</span>');
        ra.title = aiBusy ? (mix.aiStage || '正在轉聲…') : (mix.aiShared
          ? (aiReady ? '用主人專屬 AI 聲音試聽（點擊與原唱切換；自己練好模型後會自動換成你的聲音）' : '點此用主人專屬 AI 聲音試聽這首歌（練好自己的模型後即換成你的聲音）')
          : (aiReady ? (mix.aiMode ? '正在播 AI 我唱，點擊切回原唱' : '點擊瞬間切換為你的專屬 AI 歌聲') : '用你的專屬 AI 聲音唱這首歌（約 12 秒，會存快取）'));
      }
    }
  }
  const ks = mix.keyShift || 0;
  const os = ktv.octShift || 0;
  const kTxt = ks === 0 ? '原調 (0)' : ((ks > 0 ? '升 ' + ks : '降 ' + Math.abs(ks)) + ' 半音');
  const oTxt = os < 0 ? '低八度' : (os > 0 ? '高八度' : '原八度');
  for (const [kbId, dnId, valId, upId, octId] of [
    ['railKeyBar', 'railKeyDn', 'railKeyVal', 'railKeyUp', 'railOctBtn'],
    ['lmKeyBar', 'lmKeyDn', 'lmKeyVal', 'lmKeyUp', 'lmOctBtn']
  ]){
    const kb = $(kbId); if (!kb) continue;
    kb.hidden = !show;
    if (!show) continue;
    const dn = $(dnId), vl = $(valId), up = $(upId), ob = $(octId);
    if (dn){ dn.disabled = ks <= -12; dn.classList.toggle('on', ks < 0); }
    if (up){ up.disabled = ks >= 12; up.classList.toggle('on', ks > 0); }
    if (vl){ vl.textContent = kTxt; vl.classList.toggle('on', ks !== 0); }
    if (ob){ ob.textContent = oTxt; ob.classList.toggle('on', os !== 0); ob.setAttribute('aria-pressed', os !== 0 ? 'true' : 'false'); }
  }
  const prNorm = mixClampRate(pr);
  // 八度收在「更多」裡：改過就寫在按鈕上，不會忘記自己調過
  setTxt($('lmTuneSum'), os ? (os > 0 ? '高 8 度' : '低 8 度') : '');
  const rTxt = Math.abs(prNorm - 1) < 0.001 ? '原速 (1x)' : (mixFmtRateNum(prNorm) + 'x');
  for (const [rbId, dnId, valId, upId] of [
    ['railRateBar', 'railRateDn', 'railRateVal', 'railRateUp'],
    ['lmRateBar', 'lmRateDn', 'lmRateVal', 'lmRateUp']
  ]){
    const rb = $(rbId); if (!rb) continue;
    rb.hidden = !show;
    if (!show) continue;
    rb.classList.toggle('on', Math.abs(prNorm - 1) > 0.001);
    const dn = $(dnId), vl = $(valId), up = $(upId);
    if (dn){ dn.disabled = prNorm <= MIX_RATE_MIN + 0.001; dn.classList.toggle('on', prNorm < 1 - 0.001); }
    if (up){ up.disabled = prNorm >= MIX_RATE_MAX - 0.001; up.classList.toggle('on', prNorm > 1 + 0.001); }
    if (vl){
      vl.style.fontVariantNumeric = 'tabular-nums';
      vl.textContent = rTxt;
      vl.classList.toggle('on', Math.abs(prNorm - 1) > 0.001);
      vl.setAttribute('aria-pressed', Math.abs(prNorm - 1) > 0.001 ? 'true' : 'false');
    }
  }
}
function mixDisposeAudioEl(old){
  if (!old) return;
  old._disposed = true;
  try {
    const wired = mix.pitchGraph && mix.pitchGraph.wired;
    const src = wired && wired.get(old);
    if (src){
      try { src.disconnect(); } catch(e){}
      wired.delete(old);
    }
  } catch(e){}
  try { old.pause(); old.removeAttribute('src'); old.load(); } catch(e){}
}
function mixResetForVideo(vid){
  const curVid = String(vid || '');
  mix.lastVid = curVid;
  mixPauseAll();
  mix.stemsActive = false;
  mix.readyVid = ''; mix.busyVid = ''; mix.err = ''; mix.stage = '';
  mix.aiMode = false; mix.aiReadyVid = ''; mix.aiBusyVid = ''; mix.aiStage = ''; mix.aiErr = ''; mix._wantAiVid = '';
  if (mix.autoStarted && typeof mix.autoStarted.clear === 'function') mix.autoStarted.clear();
  if (mix.aiAutoStarted && typeof mix.aiAutoStarted.clear === 'function') mix.aiAutoStarted.clear();
  clearTimeout(mix.pollTimer); clearTimeout(mix.aiPollTimer); clearTimeout(mix.aiAutoPrepTimer); clearTimeout(mix.autoPrepTimer);
  mixDisposeAudioEl(mix.vocEl); mix.vocEl = null;
  mixDisposeAudioEl(mix.instEl); mix.instEl = null;
  mixDisposeAudioEl(mix.aiEl); mix.aiEl = null;
  mix._lastPlayable = null;
  mix.vocOn = true; mix.vocVol = 1; mix.instOn = true; mix.instVol = 1; mix.keyShift = 0; mix.playRate = 1; mix._ytRateSyncKey = '';
  if (!ktv.quick){
    ktv.rate = 1;
    try { if (ktv.player && ktv.player.setPlaybackRate) ktv.player.setPlaybackRate(1); } catch(e){}
  }
  if (mix.pitchGraph){ try { mix.pitchGraph.node.parameters.get('semi').setValueAtTime(0, mix.pitchGraph.ctx.currentTime); } catch(e){} }
  applyVol();
  mixUpdateBtn();
  if (window.__singChords && typeof window.__singChords.syncRateUI === 'function') window.__singChords.syncRateUI();
  if (typeof renderTitle === 'function') renderTitle();
}
function _mixAttachMediaUrl(a, url, cacheKey){
  if (window.__SING_IS_PORTAL__ && window.__SING_API_BASE__ && typeof window.vrResolveMediaUrl === 'function'){
    window.vrResolveMediaUrl(url, cacheKey).then(blobUrl => {
      if (a._disposed) return;
      a.src = blobUrl;
      a._synced = false;
      try { a.load(); } catch(e){}
    }).catch(() => {});
  } else {
    a.src = url;
    try { a.load(); } catch(e){}
  }
}
function mixEnsureAudioEls(vid, vocUrl, instUrl){
  if (mix.readyVid === vid && mix.vocEl && mix.instEl) return;
  mixPauseAll();
  // 釋放上一首歌的音軌記憶體並先斷開 WebAudio 節點，避免切歌越久 RAM/節點越肥
  for (const old of [mix.vocEl, mix.instEl]) mixDisposeAudioEl(old);
  mix.vocEl = null; mix.instEl = null; mix._lastPlayable = null;
  const mk = (url, ck) => {
    const a = new Audio();
    a.preload = 'auto';
    a._lastSeek = 0;
    mixApplyRateToEl(a, mix.playRate || 1);
    // 音軌緩衝完成瞬間自動套用音量與靜音接管，絕不漏播其中一軌
    a.addEventListener('canplay', () => { if (mix.readyVid === vid) applyVol(); });
    _mixAttachMediaUrl(a, url, ck);
    return a;
  };
  mix.vocEl = mk(vocUrl, 'stem-voc');
  mix.instEl = mk(instUrl, 'stem-inst');
  mix.readyVid = vid;
  if (mix.keyShift !== 0 || mix.pitchGraph) mixEnsurePitchGraph().then(() => applyVol());
  applyVol();
}
function mixEnsureAiEl(vid, aiUrl){
  if (mix.aiReadyVid === vid && mix.aiEl) return;
  mixDisposeAudioEl(mix.aiEl);
  mix.aiEl = null; mix._lastPlayable = null;
  const a = new Audio();
  a.preload = 'auto';
  a._lastSeek = 0;
  mixApplyRateToEl(a, mix.playRate || 1);
  a.addEventListener('canplay', () => { if (mix.aiReadyVid === vid) applyVol(); });
  _mixAttachMediaUrl(a, aiUrl, 'stem-ai');
  mix.aiEl = a;
  mix.aiReadyVid = vid;
  if (mix.keyShift !== 0 || mix.pitchGraph) mixEnsurePitchGraph().then(() => applyVol());
  applyVol();
}
function mixActivateStems(on){
  const was = !!mix.stemsActive;
  mix.stemsActive = !!(on && mix.readyVid && mix.readyVid === ktv.videoId && mix.vocEl && mix.instEl);
  // 剛接管時音軌可能還停在舊位置：標記未對齊，先由 YouTube 時間帶到正確秒數
  if (mix.stemsActive && !was){ for (const a of [mix.vocEl, mix.instEl, mix.aiEl]) if (a) a._synced = false; }
  applyVol();
  if (!mix.stemsActive){
    try { if (mix.vocEl) mix.vocEl.pause(); } catch(e){}
    try { if (mix.instEl) mix.instEl.pause(); } catch(e){}
    try { if (mix.aiEl) mix.aiEl.pause(); } catch(e){}
  }
  mixUpdateBtn();
}
async function mixCheckAi(vid, silent, retry){
  vid = String(vid || ktv.videoId || '').trim();
  if (!ktv.server) return;
  const rtry = Number(retry || 0);
  const res = await fetchJSON('/api/stems/ai_status?vid=' + encodeURIComponent(vid));
  if (!res || !res.ok){
    // 伺服器重啟或短暫網路抖動：自動重試最多 6 次，超過則自動解鎖，絕不永久卡死轉圈
    if (vid && vid === String(ktv.videoId || '') && mix.aiBusyVid === vid){
      if (rtry < 6){
        clearTimeout(mix.aiPollTimer);
        mix.aiPollTimer = setTimeout(() => mixCheckAi(vid, silent, rtry + 1), 2000);
      } else {
        mix.aiBusyVid = ''; mix._wantAiVid = ''; mix.aiStage = '';
        mixUpdateBtn();
        if (!silent && $('mixPop') && !$('mixPop').hidden) renderMixPop();
      }
    }
    return;
  }
  mix.aiHasModel = !!res.has_model;
  mix.aiShared = !!res.shared;
  mix.aiVer = res.ver || '';
  if (vid && vid !== String(ktv.videoId || '')){ mixUpdateBtn(); return; }
  mix.aiErr = res.error || '';
  mix.aiStage = res.stage || '';
  if (res.ready && res.url){
    mix.aiBusyVid = '';
    clearTimeout(mix.aiPollTimer);
    mix.aiGain = mixDbGain(res.gain_db);
    mixEnsureAiEl(vid, res.url);
    if (mix._wantAiVid === vid){
      mix._wantAiVid = '';
      if (mix.readyVid !== vid) await mixCheckStems(vid, true);
      if (vid !== String(ktv.videoId || '')) return;
      mix.vocOn = true;
      mix.aiMode = true;
      mixActivateStems(true);
      mixApplyVolumes();
      toast('已切換為 ' + (mix.aiShared ? 'AI 試聽' : 'AI 我唱') + '（可隨時與原唱切換，也支援選句重複與升降 Key）', 2600, 'now');
    }
    mixUpdateBtn();
    if (!silent && $('mixPop') && !$('mixPop').hidden) renderMixPop();
  } else if (res.busy){
    mix.aiBusyVid = vid;
    mixUpdateBtn();
    clearTimeout(mix.aiPollTimer);
    mix.aiPollTimer = setTimeout(() => mixCheckAi(vid, false, 0), 1500);
    if (!silent && $('mixPop') && !$('mixPop').hidden) renderMixPop();
  } else {
    // 若使用者剛點過但中途伺服器重啟導致後端工作歸零，直接自動解鎖並清除殘留等待狀態
    mix.aiBusyVid = '';
    if (mix._wantAiVid === vid){
      mix._wantAiVid = '';
      if (mix.aiErr) toast(mix.aiErr, 3200, 'now');
    }
    mixUpdateBtn();
    // 該帳號有自己的專屬模型時：點進歌曲停留 5 秒後於背景靜默自動準備 AI 我唱（試聽他人模型不自動跑 GPU，已有快取仍直接秒載）
    if (silent && mix.aiHasModel && !mix.aiShared && vid && ktv.server && !mix.aiErr && !mix.aiAutoStarted.has(vid)){
      clearTimeout(mix.aiAutoPrepTimer);
      mix.aiAutoPrepTimer = setTimeout(() => {
        if (vid !== String(ktv.videoId || '') || mix.aiReadyVid === vid || mix.aiBusyVid === vid || mix.aiAutoStarted.has(vid)) return;
        if (ktv.viewing || ui.state === 'review' || ui.state === 'singing' || ui.state === 'drill') return;   // 看舊練習／唱歌中不在背景偷跑 GPU（新手 12-04：打開舊練習 AI 自己開始轉）
        mix.aiAutoStarted.add(vid);
        plPost('/api/stems/ai_prepare', { vid, song: ktv.song || '' }).then(r => {
          if (!r || !r.ok || vid !== String(ktv.videoId || '')) return;
          if (r.j && r.j.ready && r.j.url){ mix.aiGain = mixDbGain(r.j.gain_db);
            mixEnsureAiEl(vid, r.j.url);
            mixUpdateBtn();
          } else {
            mix.aiBusyVid = vid;
            clearTimeout(mix.aiPollTimer);
            mix.aiPollTimer = setTimeout(() => mixCheckAi(vid, true), 2500);
            mixUpdateBtn();
          }
        }).catch(()=>{});
      }, 5000);
    }
    if (!silent && $('mixPop') && !$('mixPop').hidden) renderMixPop();
  }
}
async function mixToggleAi(){
  const vid = String(ktv.videoId || '').trim();
  if (!vid || !ktv.server || !mix.aiHasModel) return;
  if (mix.aiReadyVid === vid && mix.aiEl){
    if (mix.readyVid !== vid) await mixCheckStems(vid, true);
    if (vid !== String(ktv.videoId || '')) return;
    if (mix.aiMode && mix.vocOn){
      mix.aiMode = false;
      mix.vocOn = true;
      mixActivateStems(mixNeedStems());
      mixApplyVolumes(); mixUpdateBtn();
      if ($('mixPop') && !$('mixPop').hidden) renderMixPop();
      toast('已切回原唱人聲', 1600, 'now');
    } else {
      mix.aiMode = true;
      mix.vocOn = true;
      mixActivateStems(true);
      mixApplyVolumes(); mixUpdateBtn();
      if ($('mixPop') && !$('mixPop').hidden) renderMixPop();
      toast('已切換為 AI 我唱', 1600, 'now');
    }
    return;
  }
  if (mix.aiBusyVid === vid){
    mix._wantAiVid = vid;
    toast((mix.aiStage || '正在用你的專屬聲音轉這首歌…') + '（好後自動切換）', 2200, 'now');
    return;
  }
  mix._wantAiVid = vid;
  mix.aiBusyVid = vid;
  mix.aiErr = '';
  mix.aiStage = '送出 AI 轉聲請求…';
  mixUpdateBtn();
  if ($('mixPop') && !$('mixPop').hidden) renderMixPop();
  toast('正在用你的專屬 AI 聲音唱這首歌（約 12～15 秒），完成後自動切換', 3200, 'now');
  const r = await plPost('/api/stems/ai_prepare', { vid, song: ktv.song || '' });
  if (vid !== String(ktv.videoId || '')) return;
  if (!r || !r.ok){
    mix._wantAiVid = '';
    mix.aiBusyVid = '';
    mix.aiErr = (r && r.j && r.j.error) || '無法啟動 AI 轉聲';
    mixUpdateBtn();
    if ($('mixPop') && !$('mixPop').hidden) renderMixPop();
    toast(mix.aiErr, 2800, 'now');
    return;
  }
  mix.aiStage = (r.j && r.j.stage) || 'AI 轉聲中…';
  if (r.j && r.j.ready && r.j.url){ mix.aiGain = mixDbGain(r.j.gain_db);
    mix.aiBusyVid = '';
    mix._wantAiVid = '';
    if (mix.readyVid !== vid) await mixCheckStems(vid, true);
    if (vid !== String(ktv.videoId || '')) return;
    mixEnsureAiEl(vid, r.j.url);
    mix.vocOn = true;
    mix.aiMode = true;
    mixActivateStems(true);
    mixApplyVolumes(); mixUpdateBtn();
    if ($('mixPop') && !$('mixPop').hidden) renderMixPop();
    toast('已切換為 AI 我唱', 2000, 'now');
    return;
  }
  mixUpdateBtn();
  clearTimeout(mix.aiPollTimer);
  mix.aiPollTimer = setTimeout(() => mixCheckAi(vid, false), 1500);
  if ($('mixPop') && !$('mixPop').hidden) renderMixPop();
}
async function mixCheckStems(vid, silent, retry){
  vid = String(vid || ktv.videoId || '').trim();
  if (!vid || !ktv.server) return;
  const rtry = Number(retry || 0);
  const stRes = await fetchJSON('/api/stems/status?vid=' + encodeURIComponent(vid));
  if (!stRes || !stRes.ok){
    if (vid === String(ktv.videoId || '') && mix.busyVid === vid){
      if (rtry < 6){
        clearTimeout(mix.pollTimer);
        mix.pollTimer = setTimeout(() => mixCheckStems(vid, silent, rtry + 1), 2000);
      } else {
        mix.busyVid = ''; mix.stage = '';
        mixUpdateBtn();
      }
    }
    return;
  }
  if (vid !== String(ktv.videoId || '')) return;
  mix.err = stRes.error || '';
  mix.stage = stRes.stage || '';
  if (stRes.ready){
    mix.busyVid = '';
    clearTimeout(mix.pollTimer);
    mix.stemGain = mixDbGain(stRes.gain_db);   // 響度對齊：拆軌疊加比 YouTube（約 −14 LUFS）大聲的歌要壓下來
    mixEnsureAudioEls(vid, stRes.vocals_url, stRes.inst_url);
    // 若使用者先前已調過人聲／伴奏／升降 Key／AI我唱，自動啟用多軌接管
    if (mixNeedStems()) mixActivateStems(true);
    mixUpdateBtn();
    if (!silent && $('mixPop') && !$('mixPop').hidden) renderMixPop();
  } else if (stRes.busy){
    mix.busyVid = vid;
    mixUpdateBtn();
    clearTimeout(mix.pollTimer);
    mix.pollTimer = setTimeout(() => mixCheckStems(vid, false), 1500);
    if (!silent && $('mixPop') && !$('mixPop').hidden) renderMixPop();
  } else {
    mix.busyVid = '';
    mixUpdateBtn();
    // 點進尚未拆軌的歌時，停留 4 秒以上才於背景靜默預拆軌（避免快速切歌把 GPU 排隊塞滿；手動點原唱／升降 Key 仍立即拆軌）
    if (silent && vid && ktv.server && !mix.autoStarted.has(vid)){
      clearTimeout(mix.autoPrepTimer);
      mix.autoPrepTimer = setTimeout(() => {
        if (vid !== String(ktv.videoId || '') || mix.readyVid === vid || mix.busyVid === vid || mix.autoStarted.has(vid)) return;
        mix.autoStarted.add(vid);
        plPost('/api/stems/prepare', { vid, song: ktv.song || '' }).then(r => {
          if (!r || !r.ok || vid !== String(ktv.videoId || '')) return;
          if (r.j && r.j.ready){
            mixEnsureAudioEls(vid, r.j.vocals_url, r.j.inst_url);
            if (!mix.vocOn || !mix.instOn || mix.vocVol < 0.99 || mix.instVol < 0.99) mixActivateStems(true);
            mixUpdateBtn();
          } else {
            mix.busyVid = vid;
            clearTimeout(mix.pollTimer);
            mix.pollTimer = setTimeout(() => mixCheckStems(vid, true), 2500);
            mixUpdateBtn();
          }
        }).catch(()=>{});
      }, 4000);
    }
    if (!silent && $('mixPop') && !$('mixPop').hidden) renderMixPop();
  }
}
async function mixStartSplit(){
  const vid = String(ktv.videoId || '').trim();
  if (!vid || !ktv.server) return;
  mix.busyVid = vid; mix.err = ''; mix.stage = '送出拆音軌請求…';
  mixUpdateBtn();
  renderMixPop();
  const r = await plPost('/api/stems/prepare', { vid, song: ktv.song || '' });
  if (vid !== String(ktv.videoId || '')) return;
  if (!r.ok){
    mix.busyVid = ''; mix.err = (r.j && r.j.error) || '無法拆音軌';
    mixUpdateBtn();
    renderMixPop();
    return;
  }
  mix.stage = (r.j && r.j.stage) || '分離中…';
  if (r.j && r.j.ready){
    mix.busyVid = '';
    mixEnsureAudioEls(vid, r.j.vocals_url, r.j.inst_url);
    mixActivateStems(true);
    mixUpdateBtn();
    toast('人聲與伴奏拆好了！可自由開關各音軌 ✓', 2200, 'now');
    renderMixPop();
    return;
  }
  mixUpdateBtn();
  clearTimeout(mix.pollTimer);
  mix.pollTimer = setTimeout(() => mixCheckStems(vid, false), 1500);
  renderMixPop();
}
function renderMixPop(){
  const pop = $('mixPop'); if (!pop) return;
  pop.textContent = '';
  const vid = String(ktv.videoId || '').trim();
  const hasReady = !!(vid && mix.readyVid === vid && mix.vocEl && mix.instEl);
  const isBusy = !!(vid && mix.busyVid === vid);

  const hd = el('div', 'mixHead');
  const mt = el('span', 'mixTitle');
  mt.innerHTML = MIX_ICO.sliders + '<span>3 軌混音台</span>';
  mt.style.display = 'inline-flex'; mt.style.alignItems = 'center'; mt.style.gap = '6px';
  hd.append(mt);
  const cls = el('button', 'mixClose', '✕');
  cls.type = 'button'; cls.title = '關閉'; cls.onclick = () => closeFloats();
  hd.appendChild(cls);
  pop.appendChild(hd);

  // 0. 升降 Key（±12 半音＝完整上下一個八度：原唱＋伴奏＋導唱＋音高條標準音 4 軌同步升降調，速度不變）
  const kr = el('div', 'mixKeyRow');
  kr.appendChild(el('span', 'mixKeyLbl', '升降 Key'));
  const bDn = el('button', 'mixKeyBtn' + (mix.keyShift < 0 ? ' on' : ''), '−'); bDn.type = 'button'; bDn.title = '降 1 個半音'; bDn.disabled = mix.keyShift <= -12;
  bDn.onclick = () => mixSetKey((mix.keyShift || 0) - 1);
  const kv = el('span', 'mixKeyVal' + (mix.keyShift ? ' on' : ''), mix.keyShift === 0 ? '原調 (0)' : ((mix.keyShift > 0 ? '升 ' + mix.keyShift : '降 ' + Math.abs(mix.keyShift)) + ' 半音'));
  const bUp = el('button', 'mixKeyBtn' + (mix.keyShift > 0 ? ' on' : ''), '+'); bUp.type = 'button'; bUp.title = '升 1 個半音'; bUp.disabled = mix.keyShift >= 12;
  bUp.onclick = () => mixSetKey((mix.keyShift || 0) + 1);
  const bRst = el('button', 'mixKeyRst', '原調'); bRst.type = 'button'; bRst.hidden = mix.keyShift === 0;
  bRst.onclick = () => mixSetKey(0);
  kr.append(bDn, kv, bUp, bRst);
  pop.appendChild(kr);

  // 0b. 播放倍速（0.50x ~ 1.50x，每格 0.05x 微調：YouTube＋人聲＋伴奏＋音高條與歌詞全軌同步變速不變調）
  const pr = mixClampRate(mix.playRate || 1);
  const rr = el('div', 'mixKeyRow');
  rr.appendChild(el('span', 'mixKeyLbl', '播放倍速'));
  const rDn = el('button', 'mixKeyBtn' + (pr < 1 - 0.001 ? ' on' : ''), '−'); rDn.type = 'button'; rDn.title = '放慢 0.05x'; rDn.disabled = pr <= MIX_RATE_MIN + 0.001;
  rDn.onclick = () => mixStepRate(-1);
  const rv = el('span', 'mixKeyVal' + (Math.abs(pr - 1) > 0.001 ? ' on' : ''), Math.abs(pr - 1) < 0.001 ? '原速 (1x)' : (mixFmtRateNum(pr) + 'x'));
  rv.style.fontVariantNumeric = 'tabular-nums';
  const rUp = el('button', 'mixKeyBtn' + (pr > 1 + 0.001 ? ' on' : ''), '+'); rUp.type = 'button'; rUp.title = '加快 0.05x'; rUp.disabled = pr >= MIX_RATE_MAX - 0.001;
  rUp.onclick = () => mixStepRate(1);
  const rRst = el('button', 'mixKeyRst', '原速'); rRst.type = 'button'; rRst.hidden = Math.abs(pr - 1) < 0.001;
  rRst.onclick = () => mixSetRate(1);
  rr.append(rDn, rv, rUp, rRst);
  pop.appendChild(rr);

  // 1. 音名導唱軌（所有有標準音的歌馬上秒開！）
  const hasMel = !!(ktv.melody && Array.isArray(ktv.melody.notes) && ktv.melody.notes.length);
  const rGuide = el('div', 'mixRow');
  const bGuide = el('button', 'mixTog' + (mix.guideOn ? ' on' : ''));
  bGuide.innerHTML = MIX_ICO.piano + '<span>' + (mix.guideOn ? '導唱：開' : '導唱：關') + '</span>';
  bGuide.type = 'button';
  bGuide.disabled = !hasMel;
  bGuide.title = hasMel ? '照標準音即時彈出乾淨的音名旋律，幫你對準發音' : '這首歌還在建立標準音，建好就能開導唱';
  bGuide.onclick = () => {
    mix.guideOn = !mix.guideOn;
    if (!mix.guideOn) mixStopGuide();
    if (mix.guideOn && speakerOn()) toast('提示：戴耳機開「音名導唱」最準，外放容易被麥克風收回', 3000, 'now');
    mixUpdateBtn();
    renderMixPop();
  };
  const sGuide = document.createElement('input');
  sGuide.type = 'range'; sGuide.min = '0'; sGuide.max = '100'; sGuide.value = String(Math.round(mix.guideVol * 100));
  sGuide.disabled = !hasMel;
  const pGuide = el('span', 'mixPct', Math.round(mix.guideVol * 100) + '%');
  sGuide.oninput = () => { mix.guideVol = (+sGuide.value || 0) / 100; pGuide.textContent = sGuide.value + '%'; mixApplyVolumes(); };
  rGuide.append(bGuide, sGuide, pGuide);
  pop.appendChild(rGuide);

  // 1b. 耳返（耳機裡聽到自己）
  const rEar = el('div', 'mixRow'), bEar = el('button', 'mixTog' + (monitor.on ? ' on' : ''));
  bEar.append(ICO.node('headphone'), el('span', null, monitor.on ? '耳返：開' : '耳返：關'));
  bEar.type = 'button'; bEar.title = '在耳機裡聽到自己唱歌（要戴有線耳機）';
  bEar.onclick = async () => { if (monitor.on || sget('sing-mon-ok', false)) { await monitorSet(!monitor.on); renderMixPop(); } else monitorToggle(_mixPopAnchor); };
  const sEar = document.createElement('input');
  sEar.type = 'range'; sEar.min = '0'; sEar.max = '100'; sEar.value = String(monVol()); sEar.setAttribute('aria-label', '耳返音量');
  const pEar = el('span', 'mixPct', monVol() + '%');
  sEar.oninput = () => { setMonVol(sEar.value); pEar.textContent = sEar.value + '%'; };
  rEar.append(bEar, sEar, pEar);
  pop.appendChild(rEar);

  // 2. 原唱人聲 ＋ 背景伴奏軌（拆過直接顯示雙軌開關與音量；沒拆過顯示一鍵拆軌）
  if (hasReady){
    const mkTrackRow = (icoOn, icoOff, labelOn, labelOff, isOn, volVal, onToggle, onVol) => {
      const rw = el('div', 'mixRow');
      const tb = el('button', 'mixTog' + (isOn ? ' on' : ''));
      tb.innerHTML = (isOn ? icoOn : icoOff) + '<span>' + (isOn ? labelOn : labelOff) + '</span>';
      tb.type = 'button';
      tb.onclick = () => { onToggle(); mixActivateStems(mixNeedStems()); mixApplyVolumes(); renderMixPop(); };
      const sl = document.createElement('input');
      sl.type = 'range'; sl.min = '0'; sl.max = '100'; sl.value = String(Math.round(volVal * 100));
      const pc = el('span', 'mixPct', Math.round(volVal * 100) + '%');
      sl.oninput = () => { onVol((+sl.value || 0) / 100); pc.textContent = sl.value + '%'; mixActivateStems(mixNeedStems()); mixApplyVolumes(); };
      rw.append(tb, sl, pc);
      return rw;
    };
    pop.appendChild(mkTrackRow(MIX_ICO.voc, MIX_ICO.vocOff, mix.aiMode ? 'AI人聲：開' : '原唱：開', '人聲：關', mix.vocOn, mix.vocVol, () => { mix.vocOn = !mix.vocOn; }, v => { mix.vocVol = v; }));
    pop.appendChild(mkTrackRow(MIX_ICO.music, MIX_ICO.musicOff, '伴奏：開', '伴奏：關', mix.instOn, mix.instVol, () => { mix.instOn = !mix.instOn; }, v => { mix.instVol = v; }));

    const pre = el('div', 'mixPresets');
    const addPre = (txt, fn) => { const b = el('button', 'mixPre', txt); b.type = 'button'; b.onclick = () => { fn(); mixActivateStems(mixNeedStems()); mixApplyVolumes(); mixUpdateBtn(); renderMixPop(); }; pre.appendChild(b); };
    addPre('還原原曲', () => { mix.aiMode = false; mix.vocOn = true; mix.vocVol = 1; mix.instOn = true; mix.instVol = 1; mix.guideOn = false; mixStopGuide(); if (mix.keyShift !== 0) mixSetKey(0); if (mix.playRate !== 1) mixSetRate(1); });
    addPre('關人聲+導唱', () => { mix.aiMode = false; mix.vocOn = false; mix.instOn = true; mix.instVol = 1; if (hasMel) mix.guideOn = true; });
    addPre('純伴奏', () => { mix.aiMode = false; mix.vocOn = false; mix.instOn = true; mix.instVol = 1; mix.guideOn = false; mixStopGuide(); });
    pop.appendChild(pre);
  } else {
    const sb = el('div', 'mixSplitBox');
    sb.appendChild(el('div', null, '拆開這首歌的「原唱人聲」與「純背景伴奏」，即可把人聲關掉、留伴奏＋開音名導唱對發音：'));
    const btn = el('button', 'mixSplitBtn', isBusy ? (mix.stage || 'AI 分離中…') : '拆出獨立人聲與伴奏（約 4～6 秒）');
    btn.type = 'button';
    btn.disabled = isBusy || !vid || !ktv.server;
    btn.onclick = () => mixStartSplit();
    sb.appendChild(btn);
    if (mix.err) sb.appendChild(el('div', null, '⚠ ' + mix.err));
    pop.appendChild(sb);
  }

  if (mix.aiHasModel && vid){
    const aiBusy = mix.aiBusyVid === vid;
    const aiReady = !!(mix.aiReadyVid === vid && mix.aiEl);
    const lbl = mix.aiShared ? 'AI 試聽' : 'AI 我唱';
    const ab = el('button', 'mixSplitBtn', aiBusy ? (mix.aiStage || 'AI 轉聲中…') : (mix.aiMode && aiReady ? ('正在播 ' + lbl + '（點此切回原唱）') : (aiReady ? ('切換為 ' + lbl + '（已快取秒切）') : (mix.aiShared ? '用主人專屬 AI 聲音試聽這首歌' : '用我的專屬 AI 聲音唱這首歌'))));
    ab.type = 'button';
    ab.disabled = aiBusy || !ktv.server;
    ab.onclick = () => mixToggleAi();
    pop.appendChild(ab);
  }

  pop.appendChild(el('p', 'mixNote', '拆好的音軌與 AI 歌聲會存快取，下次點開這首歌永遠秒用。'));
  if (!pop.hidden && _mixPopAnchor) placeMixPop(_mixPopAnchor);
}
let _mixPopAnchor = null;
function placeMixPop(anchorEl){
  const pop = $('mixPop'), btn = anchorEl || _mixPopAnchor || $('mixBtn');
  if (!pop || pop.hidden || !btn) return;
  const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
  const dockVis = !!($('miniDock') && !$('miniDock').hidden);
  const botPad = dockVis ? 86 : 16;
  const topPad = 56;
  const maxH = Math.max(220, vh - topPad - botPad);
  pop.style.maxHeight = maxH + 'px';
  pop.style.overflowY = 'auto';
  if (vw <= 700) return;
  const r = btn.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  const pw = Math.min(Math.max(pr.width || 330, 260), vw - 24);
  const mpH = Math.min(pr.height || pop.offsetHeight || 380, maxH);
  const bar = btn.closest('#lmMixBar, #railMixBar');
  let left, top;
  if (bar){
    const br = bar.getBoundingClientRect();
    // 優先展開在整個混音列的右側，絕不蓋住按鈕、黑膠或原唱／伴奏切換鍵
    if (br.right + 14 + pw <= vw - 12){
      left = br.right + 14;
      top = Math.max(topPad, Math.min(br.top - 24, vh - botPad - mpH));
    } else {
      left = Math.max(12, Math.min(br.left, vw - pw - 12));
      top = (br.bottom + 8 + mpH <= vh - botPad) ? (br.bottom + 8) : Math.max(topPad, br.top - mpH - 8);
    }
  } else {
    left = Math.max(12, Math.min(r.left, vw - pw - 12));
    top = (r.bottom + 8 + mpH <= vh - botPad) ? (r.bottom + 8) : Math.max(topPad, r.top - mpH - 8);
  }
  pop.style.left = Math.round(left) + 'px';
  pop.style.top = Math.round(Math.max(topPad, Math.min(top, vh - botPad - mpH))) + 'px';
}
if ($('mixPop')){
  $('mixPop').addEventListener('click', e => { e.stopPropagation(); });
}
function openMixPop(anchorEl){
  const pop = $('mixPop'), btn = anchorEl || $('mixBtn'); if (!pop || !btn) return;
  const wasOpen = !pop.hidden && _mixPopAnchor === btn;
  closeFloats();
  if (wasOpen){ _mixPopAnchor = null; return; }
  _mixPopAnchor = btn;
  if (ktv.videoId){ mixCheckStems(ktv.videoId, false); mixCheckAi(ktv.videoId, false); }
  renderMixPop();
  pop.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  if ($('mixBtn') && btn !== $('mixBtn')) $('mixBtn').setAttribute('aria-expanded', 'true');
  placeMixPop(btn);
}
if ($('mixBtn')) $('mixBtn').onclick = e => { e.stopPropagation(); openMixPop($('mixBtn')); };
if ($('railMixCfg')) $('railMixCfg').onclick = e => { e.stopPropagation(); openMixPop($('railMixCfg')); };
if ($('railMixVoc')) $('railMixVoc').onclick = () => {
  const vid = String(ktv.videoId || '').trim();
  if (!vid) return;
  if (mix.readyVid === vid && mix.vocEl && mix.instEl){
    if (mix.aiMode && mix.vocOn){
      mix.aiMode = false;
      mixActivateStems(mixNeedStems());
      mixApplyVolumes(); mixUpdateBtn();
      toast('已切回原唱人聲', 1600, 'now');
      return;
    }
    mix.vocOn = !mix.vocOn;
    if (!mix.vocOn) mix.aiMode = false;
    mixActivateStems(mixNeedStems());
    mixApplyVolumes(); mixUpdateBtn();
    toast(mix.vocOn ? '已開啟原唱人聲' : '已關閉原唱人聲（剩純伴奏）', 1600, 'now');
  } else if (mix.busyVid !== vid){
    mix.vocOn = false;
    toast('正在 AI 拆音軌（約 5 秒），拆完自動關掉原唱人聲', 2600, 'now');
    mixStartSplit();
    mixUpdateBtn();
  }
};
if ($('railMixInst')) $('railMixInst').onclick = () => {
  const vid = String(ktv.videoId || '').trim();
  if (!vid) return;
  if (mix.readyVid === vid && mix.vocEl && mix.instEl){
    mix.instOn = !mix.instOn;
    mixActivateStems(mixNeedStems());
    mixApplyVolumes(); mixUpdateBtn();
    toast(mix.instOn ? '已開啟背景伴奏' : '已關閉背景伴奏（純人聲）', 1600, 'now');
  } else if (mix.busyVid !== vid){
    mix.instOn = false;
    toast('正在 AI 拆音軌（約 5 秒），拆完自動關掉伴奏', 2600, 'now');
    mixStartSplit();
    mixUpdateBtn();
  }
};
if ($('railMixGuide')) $('railMixGuide').onclick = () => {
  const hasMel = !!(ktv.melody && Array.isArray(ktv.melody.notes) && ktv.melody.notes.length);
  if (!hasMel){ toast('這首歌標準音建好後就能開音名導唱', 2000, 'now'); return; }
  mix.guideOn = !mix.guideOn;
  if (!mix.guideOn) mixStopGuide();
  mixUpdateBtn();
  toast(mix.guideOn ? '已開啟音名導唱（戴耳機對音最準）' : '已關閉音名導唱', 1800, 'now');
};
if ($('railMixAi')) $('railMixAi').onclick = () => mixToggleAi();
if ($('lmMixVoc') && $('railMixVoc')) $('lmMixVoc').onclick = $('railMixVoc').onclick;
if ($('lmMixInst') && $('railMixInst')) $('lmMixInst').onclick = $('railMixInst').onclick;
if ($('lmMixGuide') && $('railMixGuide')) $('lmMixGuide').onclick = $('railMixGuide').onclick;
if ($('lmMixAi') && $('railMixAi')) $('lmMixAi').onclick = $('railMixAi').onclick;
if ($('lmMixCfg')) $('lmMixCfg').onclick = e => { e.stopPropagation(); openMixPop($('lmMixCfg')); };
for (const [dnId, valId, upId] of [['railKeyDn', 'railKeyVal', 'railKeyUp'], ['lmKeyDn', 'lmKeyVal', 'lmKeyUp']]){
  if ($(dnId)) $(dnId).onclick = () => mixSetKey((mix.keyShift || 0) - 1);
  if ($(upId)) $(upId).onclick = () => mixSetKey((mix.keyShift || 0) + 1);
  if ($(valId)) $(valId).onclick = () => { if (mix.keyShift !== 0) mixSetKey(0); };
}
for (const [rDnId, rValId, rUpId] of [['railRateDn', 'railRateVal', 'railRateUp'], ['lmRateDn', 'lmRateVal', 'lmRateUp']]){
  if ($(rDnId)) $(rDnId).onclick = () => mixStepRate(-1);
  if ($(rUpId)) $(rUpId).onclick = () => mixStepRate(1);
  if ($(rValId)) $(rValId).onclick = () => { if ((mix.playRate || 1) !== 1) mixSetRate(1); };
}
function mixSyncTick(t, lt){
  const curVid = String(ktv.videoId || '');
  if (curVid !== mix.lastVid){
    // 備援檢查：正常切歌已由 pickVersion 同步呼叫 mixResetForVideo；這裡絕不誤清剛啟動載入的新歌音軌
    if (mix.readyVid !== curVid && mix.busyVid !== curVid && mix.aiReadyVid !== curVid && mix.aiBusyVid !== curVid){
      mixResetForVideo(curVid);
      if (curVid && ktv.server){ mixCheckStems(curVid, true); mixCheckAi(curVid, true); }
    } else {
      mix.lastVid = curVid;
    }
  }
  const playing = !!(ktv.playing && !ktv.paused && !ktv.solo);
  const wantRate = ktv.quick ? (ktv.rate || 1) : mixClampRate(mix.playRate || 1);
  if (!ktv.quick && ktv.player && ktv.player.getPlaybackRate && ktv.player.setPlaybackRate){
    try {
      const yr = ktv.player.getPlaybackRate();
      const syncKey = curVid + '@' + wantRate.toFixed(2);
      if (yr && Math.abs(yr - wantRate) > 0.01){
        // 每個 (影片, 目標倍速) 僅補送一次，避免不支援非 0.25 檔位的影片每 100ms 重複呼叫 setPlaybackRate
        if (mix._ytRateSyncKey !== syncKey){
          mix._ytRateSyncKey = syncKey;
          mixApplyYtRate(wantRate);
        }
      } else if (yr){
        mix._ytRateSyncKey = syncKey;
      }
    } catch(e){}
  }
  // 1. 同步多音軌（原唱人聲＋AI我唱＋純伴奏）：已起播且為主音軌時由 master 音軌領跑（0ms 對齊耳聞與歌詞），不反被靜音 YT 節流拖慢
  if (mix.stemsActive && mix.readyVid === curVid && mix.vocEl && mix.instEl){
    const nowMs = performance.now();
    const els = [mix.vocEl, mix.instEl];
    if (mix.aiReadyVid === curVid && mix.aiEl) els.push(mix.aiEl);
    const stemsOn = mixStemsPlayable();
    const cand = stemsOn
      ? ((mix.instOn && mix.instEl && mix.instEl.readyState >= 2) ? mix.instEl : ((mix.vocEl && mix.vocEl.readyState >= 2) ? mix.vocEl : null))
      : null;
    // 主音軌必須「正在播且已對齊過」才領跑；否則先由 YouTube 時間把所有音軌拉到正確位置
    const master = (cand && !cand.paused && cand._synced) ? cand : null;
    const refT = (master && isFinite(master.currentTime)) ? master.currentTime : t;
    for (const a of els){
      mixApplyRateToEl(a, wantRate);
      if (playing){
        if (a.readyState >= 2){
          if (a !== master){
            const diff = Math.abs((a.currentTime || 0) - refT);
            const gap = master ? 0.06 : 0.28;
            const cooldown = master ? 200 : 800;
            if ((diff > gap && nowMs - (a._lastSeek || 0) > cooldown) || (diff > 1.2 && nowMs - (a._lastSeek || 0) > 200)){
              a._lastSeek = nowMs;
              try { a.currentTime = Math.max(0, refT); a._synced = true; } catch(e){}
            } else if (diff <= gap){
              a._synced = true;
            }
          }
          if (a.paused){ a.play().catch(()=>{}); }
        } else if (a.readyState === 1 && Math.abs((a.currentTime || 0) - refT) > 1.5 && nowMs - (a._lastSeek || 0) > 1200){
          a._lastSeek = nowMs;
          try { a.currentTime = Math.max(0, refT); } catch(e){}
        }
      } else {
        if (!a.paused){ try { a.pause(); } catch(e){} }
      }
    }
    // 若靜音中的 YouTube 播放器與實播音軌落差 > 2.5s 且目前非手動拖拉期間，背景補校一次 YouTube 確保片尾事件同步
    if (playing && master && !ktv.seeking && ktv.player && ktv.ready && nowMs - (mix._ytDriftSeek || 0) > 2500){
      const ytNow = ytTime();
      if (ytNow != null && Math.abs(ytNow - refT) > 2.5){
        mix._ytDriftSeek = nowMs;
        try { ktv.player.seekTo(Math.max(0, refT), true); } catch(e){}
      }
    }
    // 只在兩軌可播放狀態真的改變瞬間補觸發 applyVol，避免每 40ms 狂發跨 iframe setVolume
    const nowPlayable = mixStemsPlayable();
    if (nowPlayable !== mix._lastPlayable){ mix._lastPlayable = nowPlayable; applyVol(); }
  }
  // 2. 同步「音名導唱」：使用 1ms 平滑時鐘 + WebAudio 150ms 樣本級預排程（徹底修掉 YT 250ms 階梯掉拍問題）
  if (mix.guideOn && playing && ktv.melody && Array.isArray(ktv.melody.notes) && ktv.melody.notes.length){
    let smoothLt = null;
    if (mixStemsPlayable()){
      const refEl = (mix.instOn && mix.instEl && !mix.instEl.paused) ? mix.instEl : ((mix.vocEl && !mix.vocEl.paused) ? mix.vocEl : null);
      if (refEl) smoothLt = (refEl.currentTime || 0) - ktv.offset;
    }
    if (smoothLt == null){
      const ltn = typeof ltNow === 'function' ? ltNow() : lt;
      smoothLt = (ltn != null && isFinite(ltn)) ? ltn : lt;
    }
    if (smoothLt != null && isFinite(smoothLt)){
      // 偵測使用者拖拉進度條／跳句／循環回跳：清空已排程並淡出舊音
      if (mix.guideLastLt > -900 && (smoothLt < mix.guideLastLt - 0.15 || smoothLt > mix.guideLastLt + 0.8)){
        if (mix.guideVoices.length){
          for (const v of mix.guideVoices){ try { v.stop(); } catch(e){} }
          mix.guideVoices = [];
        }
        mix.guideSched.clear();
      }
      mix.guideLastLt = smoothLt;
      const ctx = ensureCtx();
      const nowCtx = ctx.currentTime;
      // 清理已結束的琴聲物件
      if (mix.guideVoices.length) mix.guideVoices = mix.guideVoices.filter(v => v && v.endAt > nowCtx);
      const notes = ktv.melody.notes;
      const shift = ktv.melShift || 0;
      const rate = Math.max(0.5, wantRate || 1);
      const winStart = smoothLt - 0.03 * rate, winEnd = smoothLt + 0.15 * rate;
      for (let i = 0; i < notes.length; i++){
        const n = notes[i];
        if (!n || n.midi == null) continue;
        if (n.t > winEnd) break;
        if (n.conf !== 'high') continue;   // 只彈有把握的音（實線）；虛線可能抓錯，彈出來會讓人以為自己對不上
        if (n.t < winStart) continue;
        const key = i + ':' + Math.round(n.t * 100);
        if (mix.guideSched.has(key)) continue;
        mix.guideSched.add(key);
        const delta = Math.max(0, n.t - smoothLt);
        const v = playTone(n.midi + shift, 'piano', {
          when: nowCtx + delta / rate,
          dur: Math.max(0.14, Math.min(2.4, (n.d || 0.35) / rate)),
          vol: mixGuideGain(),
          muteMic: false
        });
        if (v) mix.guideVoices.push(v);
        if (mix.guideVoices.length > 6){
          const old = mix.guideVoices.shift();
          try { if (old) old.stop(); } catch(e){}
        }
      }
    }
  } else if ((mix.guideVoices && mix.guideVoices.length) || mix.guide || (mix.guideSched && mix.guideSched.size)){
    mixStopGuide();
  }
}
