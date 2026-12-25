// =====================================================================
// E3 教學功能：單句紀錄、今天的功課、每週重測、選歌適合度、起音模式、外放提醒、耳機裡聽到自己
// 小幫手 API 格式：tools/design/小幫手S3進度.md
// =====================================================================
async function postJSON(url, body){
  const r = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j && j.error)) throw new Error(errTxt(r.status, j));
  return j;
}
// ---- 1. 練這一句：每輪記到小幫手（離線先存在這台電腦，下次補送）----
const DRILLQ = 'sing-drillq';
// 第一個有把握的字，平均差幾音分（負＝低）
function firstNoteC(k){
  const ws = ktv.wstats[k] || [];
  for (let i = 0; i < ws.length; i++){ const w = ws[i]; if (w && w.conf && w.n >= 4) return Math.round(w.err / w.n); if (w && w.n >= 4) return null; }
  return null;
}
function drillLogRound(d, mode, res, fc, durS, passOv){
  if (!d || !ktv.song || !ktv.times) return;
  d.round = (d.round || 0) + 1;
  const e = {song: ktv.song, vid: ktv.videoId || '', line: d.k, line_t0: Math.round(ktv.times[d.k] * 100) / 100, attempt: d.round,
    in_tune: res && isNum(res.ratio) && !res.unmeasured ? Math.round(res.ratio * 1000) / 1000 : null, first_note_c: isNum(fc) ? fc : null,
    pass: typeof passOv === 'boolean' ? passOv : !!(res && res.ok && (mode === '唱' || mode === '盲唱')), mode, speed: ktv.rate || 1, guide: ktv.mode === 'orig' && ktv.vol > 0,
    ts: Date.now(), dur_s: Math.round(durS * 10) / 10, blind_on: blindOn(), key_shift: (typeof mix !== 'undefined' && mix) ? (Math.round(mix.keyShift || 0) || 0) : 0};
  sendDrill([e]);
}
async function sendDrill(entries){
  if (!entries.length) return;
  if (!ktv.server){ queueDrill(entries); return; }
  try { await postJSON('/api/drilllog', entries.length === 1 ? entries[0] : {entries}); ktv.todayStale = true; flushDrillQ(); }
  catch(e){ queueDrill(entries); }
}
function queueDrill(entries){ const q = sget(DRILLQ, []); sset(DRILLQ, q.concat(entries).slice(-500)); }
let drillQBusy = false;
async function flushDrillQ(){
  const q = sget(DRILLQ, []); if (!q.length || drillQBusy || !ktv.server) return;
  drillQBusy = true;
  try { await postJSON('/api/drilllog', {entries: q.slice(0, 500)}); const rest = sget(DRILLQ, []).slice(q.length); sset(DRILLQ, rest); }
  catch(e){} finally { drillQBusy = false; }
}
// ---- 2. 起音模式：聽第一個音 → 停 1 秒 → 唱 1 秒 → 唱完才看落點（半個半音內＝過，3 次過 2 次）----
function onsetTarget0(k){
  if (!(k >= 0) || !ktv.melody || ktv.solo) return null;
  const ns = ktv.melody.notes.filter(n => n.line === k); if (!ns.length) return null;
  const n = ns.find(x => x.conf === 'high' && x.t <= ns[0].t + 0.6) || ns[0];
  return {midi: n.midi + ktv.melShift, t: n.t, sure: n.conf === 'high'};
}
function onsetStart(){
  const d = ktv.drill; if (!d) return; const tg = onsetTarget0(d.k); if (!tg) return;
  drillRecStop(true); restoreDrillLine(); pauseSong(); stopPlayback();
  d.paused = true; d.preroll = false; d.blind = false; d.cur = []; d.curPts = [];
  d.onset = {tries: [], phase: 'tone', frames: [], tg, done: false, seq: 0};
  onsetRun();
}
function onsetRun(){
  const d = ktv.drill, O = d && d.onset; if (!O || O.done) return;
  const seq = ++O.seq, alive = () => ktv.drill === d && d.onset === O && O.seq === seq;
  O.phase = 'tone'; O.frames = []; clearLiveCues();
  $('drillMsg').textContent = '起音模式（第 ' + (O.tries.length + 1) + ' 次）：先聽第一個音「' + label(O.tg.midi) + '」' + (O.tg.sure ? '' : '（這個音電腦不太確定）') + '。';
  playTone(O.tg.midi, 1.0); renderTransport();
  setTimeout(() => { if (!alive()) return; O.phase = 'wait'; $('drillMsg').textContent = '停 1 秒：心裡唱這個音，不出聲。'; }, 1100);
  setTimeout(() => { if (!alive()) return; O.phase = 'sing'; O.t0 = performance.now(); $('drillMsg').textContent = '唱！（「啊」或這句的第一個字，唱 1 秒）'; }, 2100);
  setTimeout(() => { if (alive()) onsetJudge(); }, 3500);
}
function onsetFrame(midi, now){
  const O = ktv.drill.onset;
  if (O.phase === 'sing' && midi != null && now >= st.mutedUntil) O.frames.push([now, midi]);
  if (O.phase !== 'show'){ const rd = $('rdMain'); if (rd.textContent){ rd.textContent = ''; rd.className = ''; } }
}
// 落點：開口後 0.05–0.35 秒的中位數，摺到目標的八度（純函式）
function onsetLanding(frames, target){
  if (!frames || !frames.length) return null;
  const t0 = frames[0][0], v = frames.filter(f => f[0] - t0 >= 50 && f[0] - t0 <= 350).map(f => f[1]);
  const use = v.length >= 3 ? v : frames.slice(0, 8).map(f => f[1]);
  if (use.length < 3) return null;
  use.sort((a, b) => a - b); const med = use[use.length >> 1];
  const folded = med - 12 * Math.round((med - target) / 12);
  return Math.round((folded - target) * 100);
}
function onsetJudge(){
  const d = ktv.drill, O = d && d.onset; if (!O) return;
  const c = onsetLanding(O.frames, O.tg.midi); O.phase = 'show';
  const rd = $('rdMain');
  if (c == null){ rd.textContent = '沒聽到'; rd.className = ''; $('drillMsg').textContent = '沒聽到你的聲音（這次不算）。按「再一次」。'; renderTransport(); return; }
  const ok = Math.abs(c) <= 50; O.tries.push({c, ok});
  drillLogRound(d, '起音', null, Math.round(c), 3.5, ok);   // E4：每次起音都記到小幫手（落點＝first_note_c）
  const nOk = O.tries.filter(x => x.ok).length, n = O.tries.length;
  rd.textContent = (ok ? '在音上・' : '') + (Math.abs(c) < 10 ? '幾乎剛好' : (c < 0 ? '低 ' : '高 ') + Math.abs(c) + ' 音分'); rd.className = ok ? 'good long' : 'warn long';
  let msg = '第 ' + n + ' 次：落點' + (ok ? '在半個半音內 ✓' : (c < 0 ? '偏低' : '偏高') + '（' + semisTxt(c) + '）') + '。3 次裡過 2 次就算過。';
  if (nOk >= 2){ O.done = true; msg = '起音過關 ✓（' + n + ' 次過 ' + nOk + ' 次）。回到整句練習，開口時就照這個感覺。'; }
  else if (n >= 3){ O.done = true; msg = '這次 3 次過 ' + nOk + ' 次。沒關係，先回整句練，明天再來練起音（不會退關）。'; }
  else if (!ok) msg += c < 0 ? '　下次先在心裡把音「聽」高一點再開口。' : '　下次放鬆一點，不要往上頂。';
  $('drillMsg').textContent = msg; renderTransport();
}
function onsetNext(){ const O = ktv.drill && ktv.drill.onset; if (O && !O.done) onsetRun(); }
function onsetExit(){ const d = ktv.drill; if (!d) return; d.onset = null; $('rdMain').textContent = ''; resumeDrill(); }
// ---- 3. 今天的功課、每句地圖、今天練幾分鐘 ----
function mapLine(line, t0){
  const T = ktv.times; if (!T || !Number.isInteger(line)) return null;
  if (line >= 0 && line < T.length && (!isNum(t0) || Math.abs(T[line] - t0) <= 1.5)) return line;
  if (!isNum(t0)) return null;
  let best = null, bd = 1.5; T.forEach((t, k) => { const dd = Math.abs(t - t0); if (dd < bd){ bd = dd; best = k; } });
  return best;
}
function todayFor(song){ const td = ktv.today; return td && td.ok !== false && norm(td.song) === norm(song) ? td : null; }
function todayLine(td){
  for (const x of (td && td.lines) || []){ const k = mapLine(x.line, x.line_t0); if (k != null && !lineSilent(k) && !lineOut(k)) return k; }
  return null;
}
// 小幫手的錯誤 → 白話（容量滿、每天新歌上限、影片太長、硬碟空間…；不認得就用小幫手的 error）
function isLimitCode(s){ return [403, 413, 429, 507].includes(s); }   // 函式宣告（會提前可用，不怕還沒跑到這行就被呼叫）
// 連不到小幫手（沒回應＝0；朋友通道還在但小幫手停了＝Cloudflare 5xx）：跟「小幫手回了錯誤」分開，網頁才不會把斷線說成別的原因
function helperGone(s){ return !s || [502, 503, 504, 520, 521, 522, 523, 524, 530].includes(s); }
// E12：主人從外面抓歌時，小幫手提醒原唱聲音的總量快滿（一頁只說一次，不擋）
let storageWarned = '';
function noteStorageWarn(j){
  const t = window.__singStorageWarn ? window.__singStorageWarn(j) : ''; if (!t || storageWarned === t) return;
  storageWarned = t; toast(t, 12000, 'info');
}
function errTxt(status, j){
  j = j || {};
  if (window.__singErrMsg && (isLimitCode(status) || j.reason)) return window.__singErrMsg(status, j);
  return j.error || ('HTTP ' + status);
}
async function fetchJSON(url){ try { const r = await fetch(url); if (!r.ok) return null; return await r.json(); } catch(e){ return null; } }
async function loadTeachData(my){
  if (!ktv.server || !ktv.song) return;
  const song = ktv.song, q = 'song=' + encodeURIComponent(song), bl = blindOn() ? '' : '&blind=0';
  const [td, fit, dl] = await Promise.all([fetchJSON('/api/today?' + q + bl), fetchJSON('/api/fit?' + q + (ktv.videoId ? '&vid=' + encodeURIComponent(ktv.videoId) : '')), fetchJSON('/api/drilllog?' + q + bl)]);
  if (my !== ktv.loadSeq || song !== ktv.song) return;
  ktv.today = td && td.ok !== false ? td : null; ktv.todayStale = false;
  setFit(fit); setDmap(dl);
  buildList();
  restHint(td);
  if (ui.state === 'ready') renderTransport();
  const af = ktv.afterLoad; ktv.afterLoad = null;
  if (af && norm(af.song) === norm(song)){
    if (af.drill){ const k = mapLine(af.drill.line, af.drill.t0); if (k != null) whenReady(() => enterDrill(k)); }
    else if (af.retest){ ktv.retestReady = af.retest; if (ui.state === 'ready') renderTransport(); }
    else if (af.full){ ktv.preferFull = norm(song); if (ui.state === 'ready') renderTransport(); }
  }
}
function whenReady(fn, n){ n = n || 0; if (ktv.player && ktv.ready && !ktv.loading){ fn(); return; } if (n < 40) setTimeout(() => whenReady(fn, n + 1), 250); }
async function refreshToday(){
  if (!ktv.server || !ktv.song) return;
  const td = await fetchJSON('/api/today?song=' + encodeURIComponent(ktv.song) + (blindOn() ? '' : '&blind=0'));
  if (td && td.ok !== false && norm(td.song) === norm(ktv.song)){ ktv.today = td; ktv.todayStale = false; restHint(td); if (ui.state === 'ready') renderTransport(); }
}
function restHint(td){
  if (!td || !td.rest_hint) return;
  const k = 'sing-rest:' + today; if (sget(k, false)) return; sset(k, true);
  toast(td.rest_text || '今天已經練了 30 分鐘以上，喝口水休息 5 分鐘。喉嚨累了再練，效果反而差。', 12000);
}
function setDmap(dl){
  ktv.dmap = null; if (!dl || !Array.isArray(dl.lines)) return;
  const byLine = {}; for (const x of dl.lines){ const k = mapLine(x.line, x.line_t0); if (k != null) byLine[k] = x; }
  ktv.dmap = {raw: dl, byLine};
}
const DSTAT = {learned: ['st-learned', '學會了'], learning: ['st-learning', '練習中'], review: ['st-review', '要複習']};
async function renderDrillMap(song){
  const box = $('dmapPanel'), grid = $('dmapGrid'), txt = $('dmapTxt'); if (!box) return;
  box.hidden = true; grid.textContent = '';
  if (!ktv.server || !song || /原唱測試/.test(song)) return;
  const dl = await fetchJSON('/api/drilllog?song=' + encodeURIComponent(song) + (blindOn() ? '' : '&blind=0'));
  if (!dl || !Array.isArray(dl.lines) || ui.histSong !== song) return;
  const same = norm(song) === norm(ktv.song || '') && ktv.times;
  const n = same ? ktv.lines.length : Math.max(0, ...dl.lines.map(x => (x.line || 0) + 1));
  const by = {}; for (const x of dl.lines){ const k = same ? mapLine(x.line, x.line_t0) : x.line; if (k != null) by[k] = x; }
  if (!n){ return; }
  box.hidden = false;
  // 老師建議先練的句子（最近一次有老師建議的練習）：整片灰的時候，新手才知道先按哪一格（12-18 想學唱歌的人）
  const sug = new Set(), takes0 = ui.hist && ui.hist.takes ? ui.hist.takes : [];
  { const t0 = takes0.find(h => h && h.coach && h.coach.focus && Array.isArray(h.coach.focus.lines) && h.coach.focus.lines.length) || takes0.find(h => h && h.ref && Array.isArray(h.ref.worst_lines) && h.ref.worst_lines.length);
    if (t0){
      const fl = t0.coach && t0.coach.focus && Array.isArray(t0.coach.focus.lines) ? t0.coach.focus.lines : [];
      if (fl.length && same){ fl.forEach(t => { const k = mapLine(-1, +t); if (k != null) sug.add(k); }); }
      else (t0.ref && t0.ref.worst_lines || []).forEach(k => { if (Number.isInteger(k) && k >= 0 && k < n) sug.add(k); });
    }
    [...sug].filter(k => (by[k] && by[k].status === 'learned') || (same && lineOut(k))).forEach(k => sug.delete(k));   // 學會了、超出你的音域的不推薦
    [...sug].slice(3).forEach(k => sug.delete(k)); }
  const sugTxt = [...sug].sort((a, b) => a - b).map(k => '第 ' + (k + 1) + ' 句').join('、');
  txt.textContent = (sug.size ? '老師建議先練：' + sugTxt + '（亮框「從這裡開始」），點一句就直接練那句。' : '點任何一句就直接練那句，練過會變色。') + ' 綠＝學會了、黃＝練習中、紅＝要複習、灰＝還沒練。' + (isNum(dl.today_minutes) ? '今天單句練了 ' + Math.round(dl.today_minutes) + ' 分鐘。' : '');
  for (let k = 0; k < n; k++){
    const x = by[k], stt = x && DSTAT[x.status], go = sug.has(k), b = el('button', [stt ? stt[0] : (lineOut(k) && same ? 'st-out' : null), go ? 'st-start' : null].filter(Boolean).join(' ') || null);
    b.append(el('b', null, '第 ' + (k + 1) + ' 句'), el('small', null, x ? (x.status_text || (stt ? stt[1] : '')) : (same && lineOut(k) ? '超出音域' : go ? '從這裡開始' : '還沒練')));
    b.title = (same && ktv.lines[k] ? ktv.lines[k] + '\n' : '') + (x && x.to_learn ? '還差：' + x.to_learn : '') + (x && x.due ? '\n下次複習：' + x.due : '') + (x && onsetTxt(x.onset) ? '\n' + onsetTxt(x.onset) : '');
    b.onclick = () => drillFromMap(song, k, x ? x.line_t0 : null);
    grid.appendChild(b);
  }
}
function drillFromMap(song, k, t0){
  if (norm(song) === norm(ktv.song || '') && ktv.times){ closeOther(); whenReady(() => enterDrill(k)); return; }
  ktv.afterLoad = {song, drill: {line: k, t0}}; closeOther(); practiceSong(song, '');
}
// 選歌畫面：「接著練第 N 句」、整首、今天練了幾分鐘、每週重測
async function refreshHome(last){
  const cb = $('contBtn'), fb = $('fullBtn'), tm = $('todayMin'); fb.hidden = true; tm.hidden = true;
  renderRetestBtn();
  if (!last || !ktv.server) return;
  const td = await fetchJSON('/api/today?song=' + encodeURIComponent(last.song) + (blindOn() ? '' : '&blind=0'));
  if (ui.state !== 'empty' || ui.other || cb.disabled) return;
  if (td && td.minutes_today && isNum(td.minutes_today.total) && td.minutes_today.total >= 1){ tm.textContent = '今天練了 ' + Math.round(td.minutes_today.total) + ' 分鐘' + (td.minutes_today.total >= 30 ? '：夠了，休息一下也很好' : ''); tm.hidden = false; }
  restHint(td);
  if (!td || td.ok === false) return;
  const first = (td.lines || [])[0];
  if (!td.need_full && first){
    ICO.set(cb, 'play', '接著練〈' + last.song + '〉第 ' + (first.line + 1) + ' 句');
    cb.appendChild(el('small', null, (td.text ? String(td.text) : '今天的功課') + (noKeys() ? '' : '　（空白鍵）')));
    cb.onclick = () => { if (typeof leaveListenForSing === 'function') leaveListenForSing(); ktv.afterLoad = {song: last.song, drill: {line: first.line, t0: first.line_t0}}; openRecent(last); };
    fb.textContent = '整首唱〈' + last.song + '〉'; fb.hidden = false; fb.onclick = () => { if (typeof leaveListenForSing === 'function') leaveListenForSing(); ktv.afterLoad = {song: last.song, full: true}; openRecent(last); };
  } else if (td.need_full){
    const sm = cb.querySelector('small'); if (sm) sm.textContent = '今天的功課：先唱一次整首' + (noKeys() ? '' : '　（空白鍵）');
  }
}
// ---- 4. 每週重測 ----
// 主人（me）照舊；其他人要先練過歌才問，而且小幫手回的段落要是他自己練過的歌（有自己的主練歌再說）
function retestAsk(uid, nRecent){ return !uid || uid === 'me' || nRecent > 0; }
function retestShow(j, uid, songsNorm){
  if (!j || !j.ok || !j.segment || !(j.segment.lines || []).length) return false;
  if (!uid || uid === 'me') return true;
  return (songsNorm || []).includes(recentNorm(j.song));
}
async function renderRetestBtn(){
  const b = $('retestBtn'); b.hidden = true; if (!ktv.server) return;
  const uid = (window.__singUser && window.__singUser.id) || 'me';
  const recent = loadRecent();
  if (!retestAsk(uid, recent.length)) return;   // 新朋友還沒練過任何歌：不問（小幫手會挑主人的那首，還會寫檔）
  const j = await fetchJSON('/api/retest'); if (!retestShow(j, uid, recent.map(r => recentNorm(r.song))) || ui.state !== 'empty') return;
  const due = !!j.due;
  b.className = due ? 'due' : ''; b.hidden = false;
  b.textContent = '';
  b.appendChild(el('span', 'rtDot', ''));
  const statusTxt = j.days_since != null ? (due ? '該測了' : j.days_since + ' 天前') : '未測';
  b.appendChild(document.createTextNode('每週重測〈' + j.song + '〉· ' + statusTxt));
  b.title = j.text || '每週同一段 8 句、戴耳機、只錄一次（約 1 分鐘），追蹤真正的進步';
  b.onclick = () => startRetest(j);
  if (typeof syncHomeRangeToggle === 'function') syncHomeRangeToggle();
}
function startRetest(j){
  const rec = loadRecent().find(r => recentNorm(r.song) === recentNorm(j.song) && r.mode !== 'kara');
  if (typeof leaveListenForSing === 'function') leaveListenForSing(); 
  ktv.afterLoad = {song: j.song, retest: j};
  if (rec && (!j.vid || rec.v.id === j.vid)){ openRecent(rec); return; }
  if (j.vid){
    ui.backTo = '';
    $('kSong').value = j.song; $('kArtist').value = ''; setVersionUI('orig');
    ktv.searchSong = j.song; ktv.searchArtist = ''; ktv.searchLrc = null; ktv.searchWl = null; ktv.results = [];
    pickVersion({id: j.vid, title: '', duration: null}, 'orig', {keepRetest: true});
    return;
  }
  practiceSong(j.song, '');
}
async function retestDone(song, file){
  try { await postJSON('/api/retest/done', {song, file}); toast('每週重測記好了 ✓ 下週同一天再測一次。', 6000); }
  catch(e){ toast('重測的紀錄沒記成功（' + e.message + '），錄音照樣存了。', 9000); }
}
// 改練另一首（紀錄裡看的那首）：最近唱過有就直接載入，沒有就搜尋
function practiceSong(song, artist){
  const r = loadRecent().find(x => recentNorm(x.song) === recentNorm(song) && x.v);
  ktv.viewing = null;
  if (typeof leaveListenForSing === 'function') leaveListenForSing(); 
  if (r){ openRecent(r); return; }
  $('kSong').value = song; $('kArtist').value = artist || ''; setVersionUI('orig'); ktvSearch({mode: 'orig'});
}
// ---- 5. 選歌適合度 ----
const FIT_LAB = {good: '音域合適', ok: '音域適中', high: '音域偏高', out: '超出音域'};
const FIT_PARTS = {
  good: [['音域合適', false]],
  ok: [['音域適中', false]],
  high: [['音域偏高', false]],
  out: [['超出音域', false]]
};
function setFit(j){
  ktv.fit = j && j.ok ? j : null; ktv.fitOut = null;
  if (ktv.fit && Array.isArray(j.out_lines)){ ktv.fitOut = new Set(); for (const x of j.out_lines){ const k = mapLine(x.line, x.t0); if (k != null) ktv.fitOut.add(k); } }
  renderFit();
}
function renderFit(){
  const c = $('fitChip'); if (!c) return;
  const f = ktv.fit;
  if (!f || !ktv.song || ui.other){ c.hidden = true; return; }
  c.className = 'chip fit-' + (f.verdict || 'ok');
  c.textContent = FIT_LAB[f.verdict] || '音域';
  c.title = String(f.text || '') + (f.follow_only ? '（適合跟唱）' : ''); c.hidden = false;
  c.onclick = e => { e.stopPropagation(); toast(String(f.text || c.textContent), 12000, 'now'); };
  if (typeof syncSingMetaUI === 'function') syncSingMetaUI();
}
// 準備畫面固定一行：「戴耳機唱，分數才準」（新手 12-04：整個畫面沒有一句請戴耳機）；上次偵測到外放（3 天內）就變黃字。不擋任何操作
// 第四批：「防錄伴奏」開關（瀏覽器麥克風的回音消除）直接搬進這一行，跟提示合成一個控制：同一顆按鈕，準備畫面在這裡、其他時候回音高條頂列（不會同時出現兩處）
function renderEarTip(){
  const e = $('earTip'); if (!e) return;
  const sp = $('topSpeakerBtn');
  const last = +sget('sing-lastleak', 0) || 0, leak = !!(ktv.leakGuess || (last && Date.now() - last < 3 * 86400e3));
  const spOn = typeof speakerOn === 'function' ? speakerOn() : false;
  // 減法優化：平常不佔一整條文字橫幅，把垂直空間還給音高條；只有真的偵測到外放漏音且未開防錄伴奏時才跳出黃色警示條
  const on = ui.state === 'ready' && !ui.other && !!ktv.song && !ktv.quick && (!ui.listenMode || ui.listenSingTab) && leak && !spOn;
  const stage = $('app').classList.contains('singStage');   // 寬版：防錄伴奏一直在下面那排，不搬走（搬走整排會移位）
  if (sp && !stage){
    if (on){ if (sp.parentElement !== e) e.appendChild(sp); }
    else if (sp.parentElement === e) $('laneTop').insertBefore(sp, $('axisModeBtn').parentElement === $('laneTop') ? $('axisModeBtn') : null);
  }
  e.hidden = !on; if (!on) return;
  e.classList.toggle('warn', true);
  const txt = stage ? '偵測到外放：建議戴耳機，或打開下面的「防錄伴奏」' : '偵測到外放：建議戴耳機，或打開';
  if (e.dataset.txt !== txt){
    e.dataset.txt = txt;
    e.querySelectorAll(':scope > .ico, :scope > .etTxt').forEach(n => n.remove());
    const ic = ICO.node('headphone'); if (ic) e.insertBefore(ic, e.firstChild);
    const s = el('span', 'etTxt', txt); e.insertBefore(s, sp && sp.parentElement === e ? sp : null);
    e.title = '防錄伴奏開：喇叭的音樂比較不會被麥克風錄進去（用喇叭外放時開）。戴耳機時關掉，你的聲音收得最原汁原味，分數最準。打開後聲音可能會斷斷續續。';
  }
}
// ---- 6. 外放提醒：開唱後、前奏時，麥克風音量跟著音樂一起變大＝音樂從喇叭出來 ----
// base＝音樂還沒動之前的音量；play＝音樂開始後、第一句之前（還沒開口）的音量。純函式（測試會抽）
function leakJudge(base, play){
  if (!play || play.length < 30) return null;
  const med = a => { const v = a.slice().sort((x, y) => x - y); return v.length ? v[v.length >> 1] : 0; };
  const b = Math.max(0.0018, base && base.length >= 5 ? med(base) : 0.0018), p = med(play);
  return p >= 0.0085 && p >= b * 4.0;   // 約大 12 dB 以上才判外放，大幅減少戴耳機／環境音誤報
}
function leakTick(now){
  const P = ktv.leakProbe; if (!P || !ktv.rec || ui.state !== 'singing' || ktv.paused || ui.leakMuted) return;
  const r = st.rms || 0;
  if (!ktv.playing){ if (!P.playT0) P.base.push(r); if (P.base.length > 120) P.base.shift(); return; }
  if (!P.playT0) P.playT0 = now;
  const lt = ltNow(), firstLine = ktv.times && ktv.times.length ? ktv.times[0] : 99, nextLine = ktv.times ? ktv.times.find(t => t > (lt == null ? -1 : lt)) : null;
  const quiet = lt != null && nextLine != null && nextLine - lt > 0.8;   // 還沒到開口的地方（你還沒唱）
  if (now - P.playT0 > 400 && quiet) P.play.push(r);
  const elapsed = now - P.playT0;
  if ((elapsed >= 3800 && P.play.length >= 30) || (!quiet && P.play.length >= 45) || elapsed > 12000){
    ktv.leakProbe = null;
    const g = leakJudge(P.base, P.play); ktv.leakGuess = g;
    if (g === true) sset('sing-lastleak', Date.now()); else if (g === false) sset('sing-lastleak', 0);   // 準備畫面的「戴耳機唱」提示：上次聽起來是外放就變明顯
    if (g){
      const c = $('leakChip');
      ICO.set(c, 'headphone', '聽起來像喇叭外放：戴耳機較準（點此關閉本回提醒）');
      c.hidden = false; c.style.cursor = 'pointer';
      c.onclick = () => { ui.leakMuted = true; c.hidden = true; };
      setTimeout(() => { c.hidden = true; }, 6000);
      sset('sing-mon-ok', false);   // 下次開耳返再問一次有沒有戴耳機
      if (monitor.on) monitorSet(false, '聽起來是喇叭外放，耳返會嘯叫，已自動關掉。');
    }
  }
}
// ---- 7. 耳返（耳機裡聽到自己）：麥克風 → 音量 → 耳機。只建議有線耳機 ----
// want＝這次開著網頁時要不要；故意不跨重新整理記住：下次可能沒戴耳機，一開麥克風就嘯叫
const monitor = {want: false, on: false, src: null, gain: null};
function monitorOn(){
  const ctx = ensureCtx(); if (!st.stream) return false;
  monitorOff();
  monitor.src = ctx.createMediaStreamSource(st.stream); monitor.gain = ctx.createGain();
  monitor.gain.gain.value = monGain();
  monitor.src.connect(monitor.gain).connect(ctx.destination);   // 唯一接到喇叭的麥克風：使用者自己打開才會有聲音
  monitor.on = true; syncMonUI(); return true;
}
function monitorOff(){
  try { if (monitor.src) monitor.src.disconnect(); } catch(e){} try { if (monitor.gain) monitor.gain.disconnect(); } catch(e){}
  monitor.src = null; monitor.gain = null; monitor.on = false; syncMonUI();
}
function monVol(){ const v = +sget('sing-monvol', 60); return isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 60; }
function monGain(){ return 2 * (monVol() / 100) ** 2; }   // 60 → 0.72 倍、100 → 2 倍（小聲的麥克風也聽得到）
function setMonVol(v){ sset('sing-monvol', +v); if (monitor.gain) monitor.gain.gain.value = monGain(); syncMonUI(); }
// 三個地方（下面那排、設定、各軌音量）都只照這裡的狀態顯示
function syncMonUI(){
  const b = $('lmEarBtn');
  if (b){
    b.classList.toggle('on', monitor.on); b.setAttribute('aria-pressed', monitor.on ? 'true' : 'false');
    b.querySelector('.swSt').textContent = monitor.on ? '：開' : '：關';
    b.title = monitor.on ? '耳返開著：耳機裡聽得到自己（點擊關閉；音量在「更多 → 各軌音量」）' : '耳返：在耳機裡聽到自己唱歌（要戴有線耳機）';
  }
  $('optMonitor').checked = monitor.on;
  $('monVol').value = monVol(); $('monVolTxt').textContent = monVol();
}
// 開耳返＝你戴著耳機，不需要防錄伴奏（兩個一起開會互相打架）→ 自動關掉，關耳返時恢復
async function monitorSet(want, why){
  const note = $('monNote'), say = t => { note.textContent = t || ''; note.hidden = !t; };
  monitor.want = !!want;
  if (!want){
    monitorOff(); say(why);
    if (sget('sing-mon-eco-v2', false)){ sset('sing-mon-eco-v2', false); if (!speakerOn()) await setSpeakerMode(true); }
    toast(why || '耳返已關閉', 9000, 'now'); return;
  }
  if (!(await start())){ monitor.want = false; syncMonUI(); say('麥克風還沒開，開了才能聽到自己。'); return; }
  if (speakerOn()){ sset('sing-mon-eco-v2', true); await setSpeakerMode(false); }
  if (!monitor.want) return;   // 等麥克風重開時又被關掉
  if (!monitor.on && !monitorOn()){ await monitorSet(false, '麥克風沒開成功，耳返沒有打開。'); return; }
  say(''); toast('耳返已打開：耳機裡聽得到自己', 1800, 'now');
  try {
    const outs = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'audiooutput'), def = outs.find(x => x.deviceId === 'default') || outs[0];
    if (def && /bluetooth|藍牙|airpods|buds|hands-free|wf-|wh-/i.test(def.label || '')){
      const t = '你用的像是藍牙耳機，聽到的自己會慢半拍；換有線耳機會好很多。';
      say(t); toast(t, 9000, 'err');
    }
  } catch(e){}
}
// 按鈕：第一次（或上次聽起來是喇叭外放）先問有沒有戴耳機，之後一按就開
function monitorToggle(anchor){
  if (monitor.on || monitor.want){ monitorSet(false); return; }
  if (sget('sing-mon-ok', false)){ monitorSet(true); return; }
  const a = anchor.getBoundingClientRect(), p = $('monPop'); closeFloats(); p.textContent = '';
  const ok = btn('戴好了，打開', () => { p.hidden = true; sset('sing-mon-ok', true); monitorSet(true); });
  p.append(el('span', null, '先戴上耳機，用喇叭會嘯叫'), ok);
  p.hidden = false;
  const r = p.getBoundingClientRect();
  p.style.left = Math.round(Math.max(8, Math.min(a.left + a.width / 2 - r.width / 2, innerWidth - r.width - 8))) + 'px';
  p.style.top = Math.round(a.top - r.height - 8 > 8 ? a.top - r.height - 8 : a.bottom + 8) + 'px';
  ok.focus({preventScroll: true});
}
$('lmEarBtn').addEventListener('click', e => { e.stopPropagation(); monitorToggle(e.currentTarget); });
$('monPop').addEventListener('click', e => e.stopPropagation());
document.addEventListener('click', () => { $('monPop').hidden = true; });
_onReady(() => { if (sget('sing-mon-eco-v2', false)){ sset('sing-mon-eco-v2', false); sset(SPEAKER_KEY, true); $('optSpeaker').checked = true; } syncMonUI(); });   // 上次開著耳返就關網頁：防錄伴奏恢復


// =====================================================================
// boot
// =====================================================================
const NO_SERVER = '現在是直接打開檔案，不能搜尋、播歌和自動分析。請改用資料夾裡的「開啟練唱調音器」打開。';
function bootPing(attempt){
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch(e){} }, 5000) : 0;
  fetch('/api/ping', Object.assign({cache: 'no-store'}, ctrl ? {signal: ctrl.signal} : {})).then(r=>r.ok?r.json():null).then(j=>{
    if (tid) clearTimeout(tid);
    ktv.server = !!(j && j.ok);
    if (!ktv.server){
      if ((attempt || 0) < 2){ setTimeout(() => bootPing((attempt || 0) + 1), 1200); return; }
      toast(NO_SERVER, 15000);
      return;
    }
    flushDrillQ();
    ensureFavLoaded();
    if (typeof loadUserRange === 'function') loadUserRange();
    if (typeof initDesktopLyrics === 'function') initDesktopLyrics();
    if (typeof DesktopMiniMod !== 'undefined') DesktopMiniMod.init();
    if (ui.state === 'empty' && !ui.other) renderRecent();
    // 同分頁按重新整理：精準留在剛剛所在的頁面（歌單／紀錄／AI素材／聽歌／練唱／首頁），並續接原本正在播的歌與秒數
    try {
      const raw = sessionStorage.getItem(UK('sing-tab-cur'));
      const cur = raw ? JSON.parse(raw) : null;
      if (cur){
        const hasSong = !!(cur.song && cur.v && cur.v.id);
        let wantView = cur.view || (cur.listen ? 'listen' : (hasSong ? 'sing' : 'home'));
        // 驗收第三批第 7 項：手機重新整理不掉進練唱頁／聽歌，回首頁（底部播放條停在那首歌）
        if (narrow() && (wantView === 'sing' || wantView === 'listen')) wantView = 'home';
        const stayInSub = (wantView === 'pl' || wantView === 'hist' || wantView === 'mv' || wantView === 'home');
        if (wantView === 'pl'){
          if (cur.plCat){ pl.list = cur.plCat; ui.plCatFilter = cur.plCat; }
          openPl();
        } else if (wantView === 'hist'){
          openHist();
        } else if (wantView === 'mv'){
          openMvList();
        } else if (wantView === 'listen'){
          ui.listenMode = true;
          if (cur.listenTab) ui.listenTab = cur.listenTab;
          if (cur.listenSingTab){
            ui.listenMainTab = 'sing';
            ui.listenSingTab = true;
            if (!ui.listenTab || ui.listenTab === 'lyrics') ui.listenTab = 'sing';   // 練唱面板開著、分頁卻亮「歌詞」（12-18 評審）
          }
        } else if (wantView === 'sing'){
          ui.listenMode = true;
          ui.listenMainTab = 'sing';
          ui.listenSingTab = true;
          ui.listenTab = 'sing';
        }
        // 同分頁 F5 重整：原封不動還原剛才正在聽的探索隊列與本趟剛剛播過紀錄
        if (cur.exploreQueue && Array.isArray(cur.exploreQueue.items) && cur.exploreQueue.items.length){
          const eq = cur.exploreQueue;
          ui.lmExploreCat = eq.exploreCat || 'mix_all';
          ui.quickQueue = {
            source: 'explore',
            exploreCat: ui.lmExploreCat,
            isBgm: !!eq.isBgm,
            label: eq.label || '探索',
            items: eq.items,
          };
        }
        if (Array.isArray(cur.listenNavHist) && cur.listenNavHist.length && typeof listenNavHistory !== 'undefined' && Array.isArray(listenNavHistory) && !listenNavHistory.length){
          listenNavHistory.push(...cur.listenNavHist.slice(-15));
        }
        if (hasSong){
          const fresh = !cur.savedAt || (Date.now() - Number(cur.savedAt)) < 600000;
          if (fresh && Number(cur.pos) > 1.5){
            // 重整前正在播就自動從原秒數續播；原本暫停就維持暫停
            ktv.resumePos = { vid: String(cur.v.id), t: Number(cur.pos), play: !!cur.playing };
            if (cur.playing) ui.listenAutoPlay = true;
          }
          if (!stayInSub && (cur.v.duration || 0) > 480 && (cur.mode || 'orig') === 'orig'){
            $('kSong').value = cur.song; $('kArtist').value = cur.artist || ''; setVersionUI('orig');
            ktvSearch();
          } else {
            openRecent(cur, stayInSub ? { keepView: true } : undefined);
          }
          if (cur.gtrOpen && !stayInSub && window.__singChords){
            setTimeout(() => {
              if (!window.__singChords) return;
              if (wantView === 'listen' && typeof window.__singChords.open === 'function') window.__singChords.open();
              else if (wantView === 'sing' && typeof window.__singChords.toggle === 'function') window.__singChords.toggle('sing');
            }, 80);
          }
        }
      } else {
        // 新分頁／關閉瀏覽器重開：自動在底部播放列帶出上次聽到哪一首與秒數（暫停待命，點一下播放立即無縫續聽）
        const last = sget('sing-last-play', null);
        if (last && last.song && last.v && last.v.id){
          const ageOk = !last.savedAt || (Date.now() - Number(last.savedAt)) < 30 * 86400e3;
          if (ageOk){
            const pos = Number(last.pos) || 0;
            if (pos > 1.5) ktv.resumePos = { vid: String(last.v.id), t: pos, play: false };
            openRecent(last, { keepView: true });
          }
        }
      }
    } catch(e){}
  }).catch(()=>{
    if (tid) clearTimeout(tid);
    if ((attempt || 0) < 2){ setTimeout(() => bootPing((attempt || 0) + 1), 1200); return; }
    toast(NO_SERVER, 15000);
  });
}

_onReady(() => {
fillSelects(); const hs = sget('sing-'+today, null); if (hs){ st.hits = hs.hits||0; st.hitTimes = hs.hitTimes||[]; } renderStats(); renderTarget(); renderTestHistory();
ktv.vol = Math.max(0, Math.min(100, +sget('sing-vol', 80))); if (!isFinite(ktv.vol)) ktv.vol = 80; $('kVol').value = ktv.vol; $('kVolTxt').textContent = ktv.vol;
// iOS Safari 系統鎖死網頁音量 API（setVolume 無效）：不放假滑桿，直接提示用手機側邊鍵調音量
{
  const cdArt = $('cdArt');
  if (cdArt) cdArt.onerror = () => { cdArt.hidden = true; };
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS){
    $('app').classList.add('ios-mob');
    const ch = $('cdHint'); if (ch) ch.textContent = '側邊鍵調音量';
    const vr = $('volRow');
    if (vr){ [...vr.children].forEach(c => c.hidden = true); vr.style.display = 'flex'; const sp = ICO.set(el('span', 'small'), 'volOn', '側邊鍵調音量'); sp.style.whiteSpace = 'nowrap'; vr.appendChild(sp); }
  }
}
{ // 延遲補償：預設「自動」（唱完用分析量到的錯位學這台裝置）；以前自己選過的人照舊用他選的
  let mode = sget('sing-lat-mode', null); if (mode !== 'auto' && mode !== 'manual') mode = sget('sing-lat', null) != null ? 'manual' : 'auto';
  ui.latMode = mode;
  if (mode === 'auto'){ ui.lat = latAutoValue(); $('latSel').value = 'auto'; }
  else { const l = +sget('sing-lat', 0.12); ui.lat = isFinite(l) && l >= 0 && l < 1 ? l : 0.12; const o = [...$('latSel').options].find(x => x.value !== 'auto' && +x.value === ui.lat); if (o) $('latSel').value = o.value; }
}
// the previous version of this page remembered only the last song: carry it over so it still opens straight away
try {
  if (!sget('sing-recent', []).length){
    const o = sget('sing-ktv-last', null);
    if (o && o.song && o.v && o.v.id) sset('sing-recent', [{song: o.song, artist: o.artist || '', mode: IS_KARAOKE.test(o.v.title || '') ? 'kara' : 'orig', v: {id: o.v.id, title: o.v.title, duration: o.v.duration, channel: o.v.channel}, d: today}]);
  }
} catch(e){}
try { barFadeInit(); } catch(e){}
setState('empty');
renderRecent();
$('app').classList.remove('booting');
});
