// =====================================================================
// 多使用者（MU-P3）：誰在用這個頁面
//  - localStorage 個人的鍵加前綴 u:<id>:（共用的不加）；第一次把舊的 sing-* 複製給 me（原本的不刪）
//  - fetch 包一層：自己的 /api/ 帶 X-User（本機過渡期）＋ credentials；401 need_login → 登入畫面；413／429／403 白話說
//  - 開網站：GET /api/auth/me → 外部沒登入＝登入／註冊；本機＝選人（選過的記在 localStorage 'sing-user'，下次直接進）
//  - 主程式（下一個 script）一開始 await window.__singReady，等知道是誰才開始跑
// =====================================================================
(() => {
'use strict';
// ---------- 記住這台裝置（換網址免重新登入，2026-12-04）：最先跑，把入口頁交過來的東西從網址拿掉 ----------
// 固定入口頁（GitHub Pages）轉過來時在網址 # 後面放 vr_n（一次性暗號）和 vr_dev（裝置權杖）；# 後面不會送到伺服器、不進 log。
// 權杖只留在記憶體（用完就丟）；暗號放這個分頁的 sessionStorage（登入後重新整理還要用它跳回入口頁存新權杖）。
const IS_PORTAL_MODE = !!document.querySelector('meta[name="vr-portal"][content="1"]') || location.hostname.toLowerCase() === 'vocal-room.github.io';
window.__SING_IS_PORTAL__ = IS_PORTAL_MODE;
if (typeof window.__SING_API_BASE__ !== 'string') window.__SING_API_BASE__ = '';
const VR_PORTAL_REPO = 'vocal-room/vocal-room.github.io';
const VR_SESS_KEY = 'vr_sess_tok';
const VR_DEV_KEY = 'vr-dev';
const VR_TOK_RE = /^[A-Za-z0-9_-]{12,32}\.[A-Za-z0-9_-]{40,128}$/, VR_N_RE = /^[A-Za-z0-9_-]{20,64}$/;
const VR = { tok: null, n: null, ref: '' };
(() => {
  try {
    const h = location.hash || '';
    if (!/(^#|&)vr_(n|dev)=/.test(h)) return;
    const p = new URLSearchParams(h.slice(1));
    const t = p.get('vr_dev'), n = p.get('vr_n');
    if (t && VR_TOK_RE.test(t)) VR.tok = t;
    if (n && VR_N_RE.test(n)) VR.n = n;
    VR.ref = document.referrer || '';
    p.delete('vr_dev'); p.delete('vr_n');
    const rest = p.toString();
    history.replaceState(history.state, '', location.pathname + location.search + (rest ? '#' + rest : ''));
  } catch(e){}
})();
// ---------- 共用極簡單色細線內嵌 SVG 圖示庫（兩段 script 共用，零外部請求） ----------
const ICO_MAP = {
  music:     '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  search:    '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
  clock:     '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>',
  flame:     '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  spark:     '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/>',
  play:      {f:1, d:'<path d="M7 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 7 5.2z"/>'},
  pause:     {f:1, d:'<rect x="6" y="4.5" width="4" height="15" rx="1.2"/><rect x="14" y="4.5" width="4" height="15" rx="1.2"/>'},
  stop:      {f:1, d:'<rect x="6" y="6" width="12" height="12" rx="2"/>'},
  home:      '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6h5v6"/>',
  heart:     '<path d="M12 20.5s-7.5-4.7-9.2-9.1C1.7 8.4 3.5 5 6.8 5c2 0 3.5 1 4.2 2.4.7-1.4 2.2-2.4 4.2-2.4 3.3 0 5.1 3.4 4 6.4-1.7 4.4-9.2 9.1-9.2 9.1z"/>',
  heartOn:   {c:'heart-on', d:'<path d="M12 20.5s-7.5-4.7-9.2-9.1C1.7 8.4 3.5 5 6.8 5c2 0 3.5 1 4.2 2.4.7-1.4 2.2-2.4 4.2-2.4 3.3 0 5.1 3.4 4 6.4-1.7 4.4-9.2 9.1-9.2 9.1z"/>'},
  prev:      '<path d="M6 5v14"/><path d="M18 6l-9 6 9 6V6z"/>',
  next:      '<path d="M18 5v14"/><path d="M6 6l9 6-9 6V6z"/>',
  hist:      '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M8.5 10h2l1.5-3 2 6 1.5-3h1.5"/>',
  gear:      '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  volOff:    '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/>',
  volOn:     '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.8a9 9 0 0 1 0 12.4"/>',
  flag:      '<path d="M5 21V4"/><path d="M5 4h11.5l-2 4.5 2 4.5H5"/>',
  list:      '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
  mic:       '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><path d="M12 18v4M8 22h8"/>',
  micOff:    '<line x1="2" y1="2" x2="22" y2="22"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><path d="M12 19v3M8 22h8"/>',
  user:      '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>',
  repeat:    '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  target:    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  key:       '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.8 12.2 20 3"/><path d="m17 6 2 2"/><path d="m14.5 8.5 2 2"/>',
  headphone: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"/><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>',
  edit:      '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  logout:    '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  chevronDown:'<path d="m6 9 6 6 6-6"/>',
  tag:       '<path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.2"/>',
  grip:      '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
  folder:    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  plus:      '<path d="M12 5v14M5 12h14"/>',
  restart:   '<path d="M4 4v6h6"/><path d="M4.6 15a8 8 0 1 0 .9-8.2L4 10"/>',
  shield:    '<path d="M12 3l7.5 3v5.5c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V6z"/>',
  trash:     '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/>',
};
function icoSvg(name, extra){
  const spec = ICO_MAP[name]; if (!spec) return '';
  const body = typeof spec === 'string' ? spec : spec.d;
  const cls = ['ico', spec.f ? 'fill' : '', spec.c || '', extra || ''].filter(Boolean).join(' ');
  return '<svg class="' + cls + '" viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>';
}
function icoNode(name, extra){
  const t = document.createElement('template');
  t.innerHTML = icoSvg(name, extra);
  return t.content.firstChild;
}
function icoSet(el, name, text, after){
  el.textContent = '';
  const hasTxt = text != null && text !== '';
  if (after){
    if (hasTxt) el.appendChild(document.createTextNode(text));
    const n = icoNode(name, hasTxt ? 'ml' : ''); if (n) el.appendChild(n);
  } else {
    const n = icoNode(name, hasTxt ? 'mr' : ''); if (n) el.appendChild(n);
    if (hasTxt) el.appendChild(document.createTextNode(text));
  }
  return el;
}
window.__singIco = {svg: icoSvg, node: icoNode, set: icoSet};
// ---------- 純函式（tools/design/網頁P3_純函式測試.js 會測） ----------
function uShared(k){
  k = String(k);
  return k.startsWith('u:') || ['sing-artists', 'sing-user', 'sing-users-migrated', 'sing-current-user'].includes(k)
    || k.startsWith('sing-off:') || k.startsWith('sing-off2:');
}
function uKey(uid, k){ k = String(k); return uShared(k) ? k : 'u:' + (uid || 'me') + ':' + k; }
function uParseId(raw){
  if (raw == null) return null;
  let v = raw; try { v = JSON.parse(raw); } catch(e){}
  if (v && typeof v === 'object') v = v.id;
  v = typeof v === 'string' ? v.trim() : '';
  return /^[a-z0-9_-]{1,32}$/.test(v) ? v : null;
}
// 舊的 sing-* 個人鍵複製成 u:me:sing-*（原本的不刪）；複製完逐一確認才寫旗標。回傳：複製幾個；-1＝之前搬過；-2＝沒搬完（下次再試）
function uMigrate(store, stamp){
  if (store.get('sing-users-migrated') != null) return -1;
  const ks = store.keys().filter(k => k.startsWith('sing-') && !uShared(k));
  let n = 0;
  for (const k of ks){ const t = 'u:me:' + k; if (store.get(t) == null){ store.set(t, store.get(k)); n++; } }
  if (!ks.every(k => store.get('u:me:' + k) != null)) return -2;
  store.set('sing-users-migrated', JSON.stringify(stamp || 'done'));
  return n;
}
// 新使用者第一次進來：耳機延遲、音量、分離人聲、外放、技巧符號從 me 複製當起點（練習紀錄、看過的提示不複製）
const SEED_KEYS = ['sing-lat', 'sing-vol', 'sing-sep', 'sing-speaker', 'sing-tech'];
function uSeed(store, uid){
  if (!uid || uid === 'me') return 0;
  const flag = 'u:' + uid + ':sing-seeded';
  if (store.get(flag) != null) return 0;
  let n = 0;
  for (const k of SEED_KEYS){
    const v = store.get('u:me:' + k);
    if (v != null && store.get('u:' + uid + ':' + k) == null){ store.set('u:' + uid + ':' + k, v); n++; }
  }
  store.set(flag, '1');
  return n;
}
function authErrMsg(status, b){
  b = b || {};
  const mins = s => Math.max(1, Math.ceil((+s || 0) / 60));
  const left = x => (typeof x === 'number' && isFinite(x) && x > 0) ? '，還可以試 ' + x + ' 次' : '';
  if (status === 401 && b.need_login) return '請先登入（可能是登入過期了）';
  if (b.locked) return '錯太多次了，先鎖住 ' + mins(b.retry_after) + ' 分鐘，之後再試';
  if (b.bad_invite) return '邀請碼不對' + left(b.left) + '（請跟主人確認）';
  if (b.closed) return '現在沒有開放註冊（請跟主人要新的邀請碼）';
  if (b.used_up) return '這個邀請碼可以註冊的人數已經滿了，請跟主人要新的邀請碼（或請主人把次數調多一點）';
  if (b.reg_limit) return '這一個小時裡註冊的人太多了，先暫停註冊，過一個小時再試';
  if (b.need_login_name) return '第一次要先取一個登入帳號（英文字母、數字、底線，3–20 個字；取了不能改）';
  if (status === 401) return (b.error || '帳號或密碼不對') + left(b.left);
  // E11：容量／每天新歌上限／影片太長／硬碟空間（小幫手帶 reason；不認得的 reason 照小幫手的 error 說）
  const rsn = errReason(b);
  if (rsn === 'too_long'){ const mx = +(b.max_min || b.limit_min || b.max_minutes) || 10; return '這個影片超過 ' + mx + ' 分鐘，不能抓（換一個比較短的版本，例如官方 MV 或音源）'; }
  if (rsn === 'daily_limit') return '今天新歌的上限到了，明天再來（已經抓過的歌照常能唱）';
  if (rsn === 'disk_full') return '主人電腦的硬碟空間不夠了，先存不了新東西（請跟主人說一聲）';
  if (rsn === 'quota') return '你的空間滿了：先到「設定 → 已刪除的檔案」永久刪掉一些舊的，再試一次';
  if (status === 413) return b.quota ? '你的空間滿了：先到「設定 → 已刪除的檔案」永久刪掉一些舊的，再試一次' : (b.error || '檔案太大了，傳不上去');
  if (status === 429){
    if (b.slow) return '太頻繁了，等一下再試';
    if (b.busy) return b.error || b.reason || '現在同時在處理的太多了，等一下再試';
    return b.error || '太頻繁了，等一下再試';
  }
  if (status === 403){
    if (b.owner_only) return '這個功能只有主人能用';
    if (b.local_only) return '這個只能在主人的電腦上設定';
    return b.error || '沒有權限做這件事';
  }
  if (status === 400 && b.need_user) return '還沒選使用者，請重新選一次';
  return b.error || ('出錯了（' + status + '）');
}
// E12：邀請碼可以用幾次（max_uses：null＝不限）
function inviteUsesTxt(j){
  j = j || {};
  const used = Math.max(0, +j.uses || 0), mx = j.max_uses;
  if (mx == null) return '已經用了 ' + used + ' 次（不限次數）';
  const left = Math.max(0, mx - used);
  return '已經用了 ' + used + ' 次／上限 ' + mx + ' 次' + (left ? '（還可以註冊 ' + left + ' 人）' : '（名額滿了，朋友現在不能用它註冊）');
}
// 「可以用幾次」輸入 → {ok, v}；v=null＝不限；1–1000 的整數
function parseMaxUses(mode, s){
  if (mode !== 'n') return {ok: true, v: null};
  const t = String(s == null ? '' : s).trim();
  if (!/^\d+$/.test(t)) return {ok: false, msg: '次數要填 1–1000 的整數'};
  const v = +t;
  if (v < 1 || v > 1000) return {ok: false, msg: '次數要填 1–1000 的整數'};
  return {ok: true, v};
}
// 管理區：朋友連線用的外部埠（/api/auth/me 本機才有 ext_port；null＝沒開）
function extPortTxt(me){
  if (!me || !('ext_port' in me)) return '';
  const p = me.ext_port;
  if (typeof p === 'number' && p > 0) return '✓ 朋友連線用的外部埠開著（' + p + '）：通道要指到 http://127.0.0.1:' + p;
  return '✗ 朋友連線用的外部埠沒開：朋友現在連不進來（重開小幫手；還是不行就是這個埠被別的程式佔走了）';
}
// 管理區：朋友連線通道（cloudflared 臨時網址；只有主人在自己電腦上能開關）
let tunnelPoll = null;
async function renderTunnel(box, portOk, msg){
  if (tunnelPoll){ clearTimeout(tunnelPoll); tunnelPoll = null; }
  const r = await getJ('/api/tunnel');
  const t = (r.ok && r.j) ? r.j : {};
  box.textContent = '';
  const can = portOk && t.available !== false && r.ok;
  const btns = uMk('div', {cls: 'uBtns'});
  if (t.running){
    if (t.url){
      const inp = uMk('input', {type: 'text', readonly: 'readonly', value: t.url, 'aria-label': '朋友連線網址'});
      inp.onclick = () => inp.select();
      const cp = uMk('button', {type: 'button', text: '複製網址'});
      cp.onclick = async () => {
        let ok = false;
        try { await navigator.clipboard.writeText(t.url); ok = true; } catch(e){}
        if (!ok){ try { inp.select(); ok = document.execCommand('copy'); } catch(e){} }
        uNote(ok ? '網址複製好了' : '複製不了，請直接選取網址自己複製');
      };
      box.appendChild(uMk('p', {cls: 'small', text: '✓ 通道開著（' + (t.started || '').replace('T', ' ') + ' 開的）'}));
      box.appendChild(uMk('div', {cls: 'uBtns'}, [inp, cp]));
      box.appendChild(uMk('p', {cls: 'small', text: '把這個網址和邀請碼傳給朋友；每次重開通道網址都會變（舊網址就連不到了）。通道會持續常駐，直到你關掉管理視窗或按「關通道」才會關閉。'}));
    } else {
      box.appendChild(uMk('p', {cls: 'small', text: '通道開啟中…（通常 5–15 秒）'}));
      tunnelPoll = setTimeout(() => { if (box.isConnected) renderTunnel(box, portOk); }, 2000);
    }
    btns.appendChild(uMk('button', {type: 'button', cls: 'uDanger', text: '關通道', onclick: async ev => {
      ev.target.disabled = true;
      const x = await postJ('/api/tunnel/stop', {});
      renderTunnel(box, portOk, x.ok ? '通道關掉了：朋友現在連不進來' : authErrMsg(x.status, x.j));
    }}));
  } else {
    const b = uMk('button', {type: 'button', text: '開通道（給朋友從外面連）'});
    b.disabled = !can;
    b.onclick = async () => {
      b.disabled = true; b.textContent = '開啟中…（通常 5–15 秒）';
      const x = await postJ('/api/tunnel/start', {});
      renderTunnel(box, portOk, x.ok ? '' : ((x.j && x.j.error) || authErrMsg(x.status, x.j)));
    };
    btns.appendChild(b);
    if (!portOk) box.appendChild(uMk('p', {cls: 'uWarn', text: '外部埠沒開，不能開通道（見上面那行）'}));
    else if (t.available === false) box.appendChild(uMk('p', {cls: 'uWarn', text: '找不到通道程式（runtime/cloudflared/cloudflared.exe）'}));
    else if (!r.ok) box.appendChild(uMk('p', {cls: 'uWarn', text: (t && t.error) || '問不到通道狀態（小幫手要重開才有這個功能）'}));
    else box.appendChild(uMk('p', {cls: 'small', text: '通道關著：朋友現在連不進來。按「開通道」會得到一個 https 網址。'}));
    if (t.error && !msg) box.appendChild(uMk('p', {cls: 'uErr', text: t.error}));
  }
  box.appendChild(btns);
  if (msg) box.appendChild(uMk('p', {cls: t.running || /關掉了/.test(msg) ? 'small' : 'uErr', text: msg}));
}
// 主人：原唱聲音的總量快滿（小幫手只對主人帶 storage_warn，內容已是白話）
function storageWarnTxt(j){
  const w = j && j.storage_warn;
  if (!w) return '';
  return '⚠ ' + (typeof w === 'string' ? w : '下載的原唱聲音快把空間用完了：朋友暫時不能抓新歌，可以清一些不唱的歌');
}
const ERR_REASONS = ['too_long', 'daily_limit', 'disk_full', 'quota'];
function errReason(b){
  b = b || {};
  if (ERR_REASONS.includes(b.reason)) return b.reason;
  for (const k of ERR_REASONS) if (b[k] === true) return k;
  return '';
}
// 選人畫面等：觸控裝置／窄螢幕不提鍵盤（跟主程式 noKeys 同規則）
function uTouch(mm){
  mm = mm || (q => !!(window.matchMedia && window.matchMedia(q).matches));
  return mm('(max-width:700px)') || mm('(hover:none) and (pointer:coarse)');
}
function loginOk(s){ return /^[A-Za-z0-9_]{3,20}$/.test(String(s == null ? '' : s).trim()); }
function pwCheck(pw, pw2){
  if (String(pw == null ? '' : pw).length < 8) return '密碼至少要 8 個字';
  if (pw !== pw2) return '兩次輸入的密碼不一樣';
  return '';
}
function regCheck(f){
  f = f || {};
  if (!loginOk(f.login)) return '帳號要 3–20 個字，只能用英文字母、數字、底線（例如 lin_2026）';
  if (String(f.name || '').trim().length > 30) return '暱稱最多 30 個字';
  const p = pwCheck(f.pw, f.pw2); if (p) return p;
  if (!String(f.invite || '').trim()) return '請輸入邀請碼（跟主人要）';
  return '';
}
function lastTxt(u, now){
  if (!u || !u.takes) return '還沒練過';
  const d0 = now || new Date();
  const f = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const y = new Date(d0.getTime() - 864e5);
  const d = String(u.last_recorded || '').slice(0, 10);
  const when = d === f(d0) ? '今天' : d === f(y) ? '昨天' : (d || '');
  return '上次：' + when + (u.last_song ? '〈' + u.last_song + '〉' : '') + '・共 ' + u.takes + ' 次';
}

// ---------- 狀態 ----------
const ls = {
  keys(){ const out = []; try { for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); } catch(e){} return out; },
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k, v){ try { localStorage.setItem(k, v); } catch(e){} },
};
const ss = { get(k){ try { return sessionStorage.getItem(k); } catch(e){ return null; } }, set(k, v){ try { sessionStorage.setItem(k, v); } catch(e){} } };
let release; window.__singReady = new Promise(r => { release = r; });
const U = window.__singUser = { id: null, external: false, me: null, user: null, booted: false, uploading: 0, key: k => uKey(U.id, k) };
const $u = id => document.getElementById(id);
function uMk(tag, props, kids){
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})){
    if (v == null || v === false) continue;
    if (k === 'text') e.textContent = v; else if (k === 'cls') e.className = v;
    else if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(kids || [])) if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return e;
}
const todayStr = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();

// ---------- fetch 包一層 + Portal 跨網域自動探索 / Bearer Token / Blob 媒體 ----------
const rawFetch = window.fetch.bind(window);
function _normApiBase(u){ return String(u || '').trim().replace(/\/+$/, ''); }
function _isValidApiBase(u){
  const s = _normApiBase(u);
  if (!s) return false;
  if (/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(s)) return true;
  const host = (location.hostname || '').toLowerCase();
  if (location.protocol === 'http:' && (host === '127.0.0.1' || host === 'localhost')){
    if (/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/i.test(s)) return true;
  }
  return false;
}
function _getSessTok(){
  const t = ss.get(VR_SESS_KEY);
  return (typeof t === 'string' && t.trim()) ? t.trim() : '';
}
function _setSessTok(t){
  const s = typeof t === 'string' ? t.trim() : '';
  if (s) ss.set(VR_SESS_KEY, s);
}
function _clearSessTok(){
  try { sessionStorage.removeItem(VR_SESS_KEY); } catch(e){}
}
function _getLocalDevTok(){
  const t = ls.get(VR_DEV_KEY);
  return (t && VR_TOK_RE.test(t)) ? t : '';
}
function _setLocalDevTok(t){
  if (t && VR_TOK_RE.test(String(t))) ls.set(VR_DEV_KEY, String(t));
}
function _clearLocalDevTok(){
  try { localStorage.removeItem(VR_DEV_KEY); } catch(e){}
}
function _b64ToUtf8(b64){
  const bin = atob(String(b64 || '').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return typeof TextDecoder === 'function' ? new TextDecoder('utf-8').decode(bytes) : bin;
}
async function _fetchTimeout(url, opts, ms){
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const tid = ac ? setTimeout(() => ac.abort(), ms || 4500) : 0;
  try {
    const o = Object.assign({}, opts || {});
    if (ac) o.signal = ac.signal;
    return await rawFetch(url, o);
  } finally {
    if (tid) clearTimeout(tid);
  }
}
function _extractApiBase(obj){
  if (!obj || typeof obj !== 'object') return '';
  const raw = _normApiBase(obj.url);
  return _isValidApiBase(raw) ? raw : '';
}
let _vrDiscoverP = null;
async function vrDiscoverApiBase(forceRefresh){
  if (!IS_PORTAL_MODE) return window.__SING_API_BASE__ || '';
  if (!forceRefresh && window.__SING_API_BASE__ && _isValidApiBase(window.__SING_API_BASE__)) return window.__SING_API_BASE__;
  if (_vrDiscoverP) return _vrDiscoverP;
  _vrDiscoverP = (async () => {
    const host = (location.hostname || '').toLowerCase();
    const isLocalHost = location.protocol === 'http:' && (host === '127.0.0.1' || host === 'localhost');
    let found = '';
    if (isLocalHost){
      try {
        const r = await _fetchTimeout('./url.json?t=' + Date.now(), { cache: 'no-store' }, 4500);
        if (r && r.ok) found = _extractApiBase(await r.json());
      } catch(e){}
    } else {
      try {
        const r = await _fetchTimeout('https://api.github.com/repos/' + VR_PORTAL_REPO + '/contents/url.json', {
          cache: 'no-store',
          headers: { 'Accept': 'application/vnd.github.raw+json' }
        }, 4500);
        if (r && r.ok){
          const txt = await r.text();
          let j = null;
          try { j = JSON.parse(txt); } catch(e){}
          if (j && typeof j.url === 'string') found = _extractApiBase(j);
          else if (j && typeof j.content === 'string'){
            try { found = _extractApiBase(JSON.parse(_b64ToUtf8(j.content))); } catch(e){}
          }
        }
      } catch(e){}
      if (!found){
        try {
          const r = await _fetchTimeout('https://raw.githubusercontent.com/' + VR_PORTAL_REPO + '/main/url.json?t=' + Date.now(), { cache: 'no-store' }, 4500);
          if (r && r.ok) found = _extractApiBase(await r.json());
        } catch(e){}
      }
      if (!found){
        try {
          const r = await _fetchTimeout('./url.json?t=' + Date.now(), { cache: 'no-store' }, 4500);
          if (r && r.ok) found = _extractApiBase(await r.json());
        } catch(e){}
      }
    }
    if (found) window.__SING_API_BASE__ = found;
    return found;
  })().finally(() => { _vrDiscoverP = null; });
  return _vrDiscoverP;
}
window.vrDiscoverApiBase = vrDiscoverApiBase;

function _parseOwnApi(input){
  const raw = (typeof input === 'string') ? input : (input instanceof URL ? input.href : (input && typeof input.url === 'string' ? input.url : ''));
  if (!raw) return null;
  try {
    const x = new URL(raw, location.href);
    if (x.origin === location.origin && x.pathname.startsWith('/api/')){
      return { pathname: x.pathname, pathAndQuery: x.pathname + x.search };
    }
  } catch(e){}
  return null;
}
function ownApi(url){
  const p = _parseOwnApi(url);
  return p ? p.pathname : '';
}
function _apiRawFetch(input, parsed, init, isRaw){
  const base = (IS_PORTAL_MODE && window.__SING_API_BASE__) ? window.__SING_API_BASE__ : '';
  if (!base){
    const opts = Object.assign({}, init || {});
    if (typeof input === 'string' || input instanceof URL){
      opts.credentials = opts.credentials || 'same-origin';
      if (!isRaw && U.id && !U.external){
        const h = new Headers(opts.headers || {});
        if (!h.has('X-User')) h.set('X-User', U.id);
        opts.headers = h;
      }
    }
    return rawFetch(input, opts);
  }
  const targetUrl = base + parsed.pathAndQuery;
  const opts = Object.assign({}, init || {});
  if (typeof input !== 'string' && !(input instanceof URL) && input && typeof input === 'object'){
    if (!opts.method && input.method) opts.method = input.method;
    if (!opts.headers && input.headers) opts.headers = input.headers;
  }
  opts.credentials = 'omit';
  const h = new Headers(opts.headers || {});
  const tok = _getSessTok();
  if (tok && !h.has('Authorization')) h.set('Authorization', 'Bearer ' + tok);
  opts.headers = h;
  return rawFetch(targetUrl, opts);
}
async function _apiFetchWithRecovery(input, parsed, init, isRaw){
  const prevBase = (IS_PORTAL_MODE && window.__SING_API_BASE__) ? window.__SING_API_BASE__ : '';
  if (!prevBase) return _apiRawFetch(input, parsed, init, isRaw);
  let res = null, netErr = null;
  try {
    res = await _apiRawFetch(input, parsed, init, isRaw);
  } catch(e){
    netErr = e;
  }
  const shouldRecover = (netErr && (netErr instanceof TypeError || netErr.name === 'TypeError')) || (res && res.status === 530);
  if (shouldRecover){
    let nextBase = '';
    try { nextBase = await vrDiscoverApiBase(true); } catch(e){}
    if (nextBase && nextBase !== prevBase){
      return _apiRawFetch(input, parsed, init, isRaw);
    }
  }
  if (netErr) throw netErr;
  return res;
}
const _vrBlobCache = new Map();
window.vrRevokeMediaUrl = function(keyOrUrl){
  if (!keyOrUrl) return;
  const s = String(keyOrUrl);
  if (_vrBlobCache.has(s)){
    const prev = _vrBlobCache.get(s);
    _vrBlobCache.delete(s);
    try { if (prev && prev.blobUrl) URL.revokeObjectURL(prev.blobUrl); } catch(e){}
    return;
  }
  if (s.startsWith('blob:')){
    for (const [k, v] of _vrBlobCache.entries()){
      if (v && v.blobUrl === s){ _vrBlobCache.delete(k); break; }
    }
    try { URL.revokeObjectURL(s); } catch(e){}
  }
};
window.vrResolveMediaUrl = async function(apiPath, cacheKey){
  const s = String(apiPath || '');
  if (!s || s.startsWith('blob:') || s.startsWith('data:')) return s;
  if (!IS_PORTAL_MODE || !window.__SING_API_BASE__) return s;
  if (!_parseOwnApi(s)) return s;
  const ck = cacheKey ? String(cacheKey) : '';
  if (ck && _vrBlobCache.has(ck)){
    const hit = _vrBlobCache.get(ck);
    if (hit && hit.apiPath === s && hit.blobUrl) return hit.blobUrl;
  }
  const r = await window.fetch(s, { __quiet: true });
  if (!r || !r.ok) throw new Error('media_http_' + (r ? r.status : 0));
  const blob = await r.blob();
  const blobUrl = URL.createObjectURL(blob);
  if (ck){
    const prev = _vrBlobCache.get(ck);
    if (prev && prev.blobUrl && prev.blobUrl !== blobUrl){
      try { URL.revokeObjectURL(prev.blobUrl); } catch(e){}
    }
    _vrBlobCache.set(ck, { apiPath: s, blobUrl });
  }
  return blobUrl;
};
let lastNote = ['', 0];
let gateNote = ['', 0];   // 主程式還沒開始（選人畫面）時的確認訊息：顯示在蓋住整頁的畫面上
function uNote(msg){
  if (!msg) return;
  const t = Date.now(); if (lastNote[0] === msg && t - lastNote[1] < 5000) return;
  lastNote = [msg, t];
  const h = window.__singHooks;
  if (h && h.toast){ h.toast(msg, 7000, 'now'); return; }
  gateNote = [msg, t];
  const g = $u('uGate'), box = $u('uBox');
  if (g && !g.hidden && box) showGateNote(box);
  else console.warn(msg);
}
function showGateNote(box){
  if (!gateNote[0] || Date.now() - gateNote[1] > 20000) return;
  const old = box.querySelector('.uOk'); if (old) old.remove();
  const p = uMk('p', {cls: 'uOk', role: 'status', text: gateNote[0]});
  const h2 = box.querySelector('h2');
  if (h2 && h2.textContent !== '誰要唱？') return;   // 只在選人畫面（設好密碼後回來的那一頁）顯示，別的表單不混進來
  if (h2 && h2.nextSibling) box.insertBefore(p, h2.nextSibling); else box.insertBefore(p, box.firstChild);
}
window.__singErrMsg = (status, b) => authErrMsg(status, b || {});
window.__singStorageWarn = storageWarnTxt;
window.fetch = function(input, init){
  const parsed = _parseOwnApi(input);
  if (!parsed) return rawFetch(input, init);
  const path = parsed.pathname;
  const quiet = !!(init && init.__quiet);
  init = Object.assign({}, init || {}); delete init.__quiet;
  const upl = path === '/api/recording' && String(init.method || '').toUpperCase() === 'POST';
  if (upl) U.uploading++;
  const p = _apiFetchWithRecovery(input, parsed, init, false).then(r => {
    if (r.status >= 400 && !path.startsWith('/api/auth/')){
      r.clone().json().then(b => {
        if (r.status === 401 && b && b.need_login){
          _clearSessTok();
          if (U.booted || U.external) showLogin('登入過期了（或在別的地方被登出），請再登入一次');
        }
        else if (!quiet && [403, 413, 429, 507].includes(r.status)) uNote(authErrMsg(r.status, b));
      }).catch(() => {});
    }
    return r;
  });
  if (upl) p.then(() => { U.uploading--; }, () => { U.uploading--; });
  return p;
};
const _SESS_CAPTURE_PATHS = ['/api/auth/login', '/api/auth/register', '/api/auth/resume', '/api/auth/set_password'];
async function postJ(url, body){
  let r, j = {};
  try { r = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body || {}), __quiet: true}); }
  catch(e){ return {ok: false, status: 0, j: {error: '連不上小幫手，等一下再試'}}; }
  try { j = await r.json(); } catch(e){}
  const p = ownApi(url);
  if (p === '/api/auth/logout') _clearSessTok();
  else if (r.ok && j && typeof j.session_token === 'string' && j.session_token && _SESS_CAPTURE_PATHS.includes(p)){
    _setSessTok(j.session_token);
  }
  return {ok: r.ok && !(j && j.error), status: r.status, j: j || {}};
}
async function getJ(url){
  try { const r = await fetch(url, {__quiet: true}); const j = await r.json().catch(() => ({})); return {ok: r.ok, status: r.status, j}; }
  catch(e){ return {ok: false, status: 0, j: {error: '連不上小幫手'}}; }
}

// ---------- 蓋住整頁的畫面 ----------
let gateClosable = false;
function gateOpen(nodes, closable){
  const app = $u('app'); if (app) app.classList.remove('booting');
  const box = $u('uBox'); box.textContent = '';
  for (const n of [].concat(nodes)) if (n) box.appendChild(n);
  showGateNote(box);
  gateClosable = !!closable;
  $u('uGate').hidden = false; $u('uMenu').hidden = true;
  setTimeout(() => { const f = box.querySelector('[data-focus]') || box.querySelector('input,button'); if (f) f.focus(); }, 30);
}
function gateClose(){ $u('uGate').hidden = true; }
$u('uGate').addEventListener('keydown', e => {
  e.stopPropagation();          // 不要穿過去按到練唱頁的快捷鍵（空白鍵、Esc 會結束錄音）
  if (e.key === 'Escape' && gateClosable){ e.preventDefault(); gateClose(); }
});
window.addEventListener('keydown', e => {   // 畫面開著、焦點在外面：鍵盤不給練唱頁
  if ($u('uGate').hidden || $u('uGate').contains(e.target)) return;
  if (e.key === 'Tab') return;
  e.stopPropagation(); e.preventDefault();
  if (e.key === 'Escape' && gateClosable) gateClose();
}, true);

// 一般表單：fields [{name,label,type,ac,hint,value,hidden}]；onSubmit(vals) → 錯誤字串（沒有＝成功）
function formView(cfg){
  const err = uMk('div', {cls: 'uErr', role: 'alert'});
  const inputs = {};
  const f = uMk('form', {method: 'post', action: '#', novalidate: true});
  for (const x of cfg.fields){
    const inp = uMk('input', {type: x.type || 'text', name: x.name, id: 'uf_' + x.name, autocomplete: x.ac || null,
      autocapitalize: (x.type === 'password' || x.raw) ? 'none' : null, spellcheck: x.raw || x.type === 'password' ? 'false' : null,
      inputmode: x.inputmode || null, maxlength: x.max || null, value: x.value != null ? x.value : null, 'data-focus': x.focus || null,
      readonly: x.hidden || null, 'aria-describedby': x.hint ? 'ufh_' + x.name : null, 'aria-label': x.hidden ? null : (x.label || null)});
    inputs[x.name] = inp;
    if (x.type === 'checkbox'){
      inp.checked = x.checked !== false;
      f.appendChild(uMk('label', {cls: 'uChk', for: 'uf_' + x.name}, [inp, uMk('span', {}, [x.label, x.hint ? uMk('span', {cls: 'small', id: 'ufh_' + x.name, text: x.hint}) : null])]));
      continue;
    }
    if (x.hidden){ inp.hidden = true; inp.tabIndex = -1; f.appendChild(inp); continue; }
    f.appendChild(uMk('label', {for: 'uf_' + x.name}, [uMk('span', {text: x.label}), inp, x.hint ? uMk('span', {cls: 'small', id: 'ufh_' + x.name, text: x.hint}) : null]));
  }
  f.appendChild(err);
  const go = uMk('button', {type: 'submit', cls: 'uPrimary', text: cfg.submit || '確定'});
  const row = uMk('div', {cls: 'uBtns'}, [go]);
  if (cfg.cancel) row.appendChild(uMk('button', {type: 'button', text: cfg.cancelText || '取消', onclick: cfg.cancel}));
  f.appendChild(row);
  f.onsubmit = async e => {
    e.preventDefault();
    const vals = {}; for (const k in inputs) vals[k] = inputs[k].type === 'checkbox' ? inputs[k].checked : inputs[k].value;
    err.textContent = ''; go.disabled = true; const t0 = go.textContent; go.textContent = '處理中…';
    let msg = '';
    try { msg = await cfg.onSubmit(vals); } catch(ex){ msg = '出錯了：' + (ex && ex.message || ex); }
    go.disabled = false; go.textContent = t0;
    if (msg){ err.textContent = msg; if (inputs[cfg.focusOnErr]) inputs[cfg.focusOnErr].select(); }
  };
  return [uMk('h2', {text: cfg.title}), cfg.note ? uMk('p', {cls: 'small', text: cfg.note}) : null, f].concat(cfg.extra || []);
}

// ---------- 記住這台裝置：跟固定入口頁交接權杖 ----------
// 練唱頁只跟小幫手設定的那一個入口頁網址（/api/auth/me 的 portal）交接；跳回去時帶入口頁發的一次性暗號，入口頁對得上才收。
function vrPortal(){
  const p = U.me && U.me.external ? String(U.me.portal || '') : '';
  return (/^https:\/\/[A-Za-z0-9.-]+(\/[A-Za-z0-9._~\/-]*)?$/.test(p) || /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}(\/[A-Za-z0-9._~\/-]*)?$/.test(p)) ? p : '';
}
function vrNonce(){ const n = ss.get('vr-n'); return n && VR_N_RE.test(n) ? n : ''; }
// 只收「真的從入口頁轉過來」的權杖／暗號（入口頁送 Referer 來源）。擋：別人直接丟「練唱網址#vr_dev=他的權杖」給你，
// 你一點就被登入成他的帳號（之後唱的都存到他那邊）。瀏覽器不送來源就當沒有：只是要自己登入，不會出錯。
function vrAdopt(){
  if (IS_PORTAL_MODE){ VR.tok = null; VR.n = null; return; }
  const portal = vrPortal();
  let from = false;
  try { from = !!(portal && VR.ref && new URL(VR.ref).origin === new URL(portal).origin); } catch(e){}
  if (from && VR.n) ss.set('vr-n', VR.n);
  if (!from) VR.tok = null;
  VR.n = null;
}
function vrCan(){ return IS_PORTAL_MODE ? true : !!(vrPortal() && vrNonce()); }
function vrHand(extra){            // 跳回入口頁：{vr_save: 新權杖} 或 {vr_forget: '1'}；入口頁存好會自己轉回這頁
  if (IS_PORTAL_MODE){
    if (extra && extra.vr_save && VR_TOK_RE.test(String(extra.vr_save))) _setLocalDevTok(extra.vr_save);
    if (extra && extra.vr_forget === '1') _clearLocalDevTok();
    return false;
  }
  const portal = vrPortal(), n = vrNonce();
  if (!portal || !n) return false;
  const q = new URLSearchParams(Object.assign({vr_n: n}, extra, {vr_next: location.pathname + location.search}));
  try { sessionStorage.removeItem('vr-n'); sessionStorage.removeItem('vr-forget'); } catch(e){}
  location.replace(portal + '#' + q.toString());
  return true;
}
function vrAfterAuth(j, reload){   // 登入／註冊／換密碼成功：有新權杖交給入口頁；之前記住的失效了叫入口頁忘掉；都沒有就照舊
  if (IS_PORTAL_MODE){
    if (j && VR_TOK_RE.test(String(j.device_token || ''))) _setLocalDevTok(j.device_token);
    if (ss.get('vr-forget')){
      _clearLocalDevTok();
      try { sessionStorage.removeItem('vr-forget'); } catch(e){}
    }
    if (reload) location.reload();
    return false;
  }
  if (j && VR_TOK_RE.test(String(j.device_token || '')) && vrHand({vr_save: j.device_token})) return true;
  if (ss.get('vr-forget') && vrHand({vr_forget: '1'})) return true;
  if (reload) location.reload();
  return false;
}
function vrField(){
  return vrCan() ? [{name: 'remember', type: 'checkbox', label: '記住這台裝置（之後網址換了也不用重新登入）', hint: '公用或別人的電腦請不要勾'}] : [];
}
async function vrResume(){         // 換了網址、cookie 不見了：拿入口頁交過來的權杖換一張新的登入
  const t = IS_PORTAL_MODE ? _getLocalDevTok() : VR.tok;
  VR.tok = null;
  if (!t){ showLogin(); return; }
  gateOpen([uMk('h2', {text: '練唱：登入'}), uMk('p', {cls: 'small', text: IS_PORTAL_MODE ? '正在用記住的登入幫你自動登入…' : '網址換了，正在用記住的登入幫你接回來…'})], false);
  const r = await postJ('/api/auth/resume', {token: t});
  if (r.ok){
    if (IS_PORTAL_MODE){
      if (VR_TOK_RE.test(String(r.j.device_token || ''))) _setLocalDevTok(r.j.device_token);
      let me2 = null; try { me2 = await fetchMeOnce(5000, {}); } catch(e){}
      if (me2 && me2.user && !me2.need_login){ uStart(me2.user.id, me2); return; }
      location.reload();
      return;
    }
    if (VR_TOK_RE.test(String(r.j.device_token || ''))){ if (!vrHand({vr_save: r.j.device_token})) location.reload(); return; }
  }
  if (r.j && r.j.resume === 'stale'){       // 另一個分頁剛換過（cookie 是共用的）：等一下再看是不是已經登入了
    await new Promise(res => setTimeout(res, 1500));
    let me2 = null; try { me2 = await fetchMeOnce(5000, {}); } catch(e){}
    if (me2 && me2.user && !me2.need_login){ uStart(me2.user.id, me2); return; }
  } else if (r.status === 401){
    if (IS_PORTAL_MODE) _clearLocalDevTok();
    else ss.set('vr-forget', '1');   // 入口頁那張沒用了：下次登入時順便叫入口頁忘掉
  }
  showLogin(r.status === 401 ? '記住的登入失效了（登出過、換過密碼、被撤銷或太久沒用），請再登入一次。' : authErrMsg(r.status, r.j));
}

// ---------- 登入／註冊（外部） ----------
function showLogin(msg){
  const me = U.me || {};
  const v = formView({
    title: '練唱：登入', note: msg || '用主人給你的帳號登入。', submit: '登入', focusOnErr: 'password',
    fields: [
      {name: 'login', label: '帳號', ac: 'username', raw: true, max: 20, focus: true},
      {name: 'password', label: '密碼', type: 'password', ac: 'current-password', max: 200},
    ].concat(vrField()),
    onSubmit: async x => {
      if (!String(x.login).trim() || !x.password) return '請輸入帳號和密碼';
      const r = await postJ('/api/auth/login', {login: String(x.login).trim(), password: x.password, remember: x.remember === true});
      if (!r.ok){ if (!U.external) delete r.j.left; return authErrMsg(r.status, r.j); }
      vrAfterAuth(r.j, true); return '';
    },
    extra: [uMk('div', {cls: 'uAlt'}, [
      uMk('button', {type: 'button', cls: 'uLink', text: '有邀請碼？註冊新帳號', onclick: () => showRegister()}),
      me.register_open === false ? uMk('span', {cls: 'small', text: '（主人現在沒有開放註冊）'}) : null,
    ])],
  });
  gateOpen(v, false);
}
function showRegister(){
  const v = formView({
    title: '用邀請碼註冊', note: '帳號是登入用的（只有你和主人看得到，取了不能改）；暱稱是大家看得到的名字，之後隨時能改。', submit: '註冊並登入',
    fields: [
      {name: 'login', label: '帳號', ac: 'username', raw: true, max: 20, focus: true, hint: '英文字母、數字、底線，3–20 個字（例如 lin_2026）'},
      {name: 'name', label: '暱稱', ac: 'nickname', max: 30, hint: '大家看得到；可以中文，空白就用帳號'},
      {name: 'pw', label: '密碼', type: 'password', ac: 'new-password', max: 200, hint: '至少 8 個字'},
      {name: 'pw2', label: '再輸入一次密碼', type: 'password', ac: 'new-password', max: 200},
      {name: 'invite', label: '邀請碼', ac: 'off', raw: true, max: 64, hint: '跟主人要'},
    ].concat(vrField()),
    onSubmit: async x => {
      const bad = regCheck({login: x.login, name: x.name, pw: x.pw, pw2: x.pw2, invite: x.invite}); if (bad) return bad;
      const r = await postJ('/api/auth/register', {login: x.login.trim(), name: x.name.trim(), password: x.pw, invite: x.invite.trim(), remember: x.remember === true});
      if (!r.ok){ if (!U.external) delete r.j.left; return authErrMsg(r.status, r.j); }
      vrAfterAuth(r.j, true); return '';
    },
    extra: [uMk('button', {type: 'button', cls: 'uLink', text: '← 已經有帳號？回去登入', onclick: () => showLogin()})],
  });
  gateOpen(v, false);
}

// ---------- 選人（本機） ----------
function rememberUser(id){ ls.set('sing-user', id); ss.set('sing-user', id); }   // 純代號字串（錄AI素材.html 也讀這個）
async function pickUser(id){
  rememberUser(id);
  if (U.booted){ location.reload(); return; }
  let me = null;
  try { const x = await _apiFetchWithRecovery('/api/auth/me', { pathname: '/api/auth/me', pathAndQuery: '/api/auth/me' }, {credentials: 'same-origin', headers: {'X-User': id}}, true); if (x.ok) me = await x.json(); } catch(e){}
  uStart(id, me || U.me);
}
async function showPicker(switching){
  gateOpen([uMk('h2', {text: '誰要唱？'}), uMk('p', {cls: 'small', text: '讀取中…'})], !!switching);
  const r = await getJ('/api/users');
  const me = U.me || {};
  const list = ((r.j && r.j.users) || []).filter(u => !u.disabled);
  const last = uParseId(ss.get('sing-user')) || uParseId(ls.get('sing-user'));
  // 排序：上次選的 → 主人 → 有練過的（最近的在前）→ 還沒練過的（依加入時間）；不動任何使用者資料，只改顯示順序
  const rank = u => (u.id === last ? 0 : u.role === 'owner' ? 1 : u.takes ? 2 : 3);
  list.sort((a, b) => (rank(a) - rank(b)) || (rank(a) === 2 ? String(b.last_recorded || '').localeCompare(String(a.last_recorded || '')) : 0) || String(a.created || '').localeCompare(String(b.created || '')));
  // 同暱稱的人：只在這個本機選人畫面加「・MM/DD 加入」讓人分得出來
  const nameCnt = {}; list.forEach(u => { const k = String(u.name || u.id).trim().toLowerCase(); nameCnt[k] = (nameCnt[k] || 0) + 1; });
  const nmKey = u => String(u.name || u.id).trim().toLowerCase();
  const day = u => (String(u.created || '').match(/^\d{4}-(\d\d)-(\d\d)/) || []);
  const dayCnt = {}; list.forEach(u => { const k = nmKey(u) + '|' + day(u).slice(1).join('/'); dayCnt[k] = (dayCnt[k] || 0) + 1; });
  const dispName = u => {
    const n = u.name || u.id; if (nameCnt[nmKey(u)] < 2) return n;
    const d = day(u); if (!d[1]) return n + '（' + String(u.id).slice(-4) + '）';
    const t = (String(u.created).match(/(\d\d:\d\d)/) || [])[1];
    return n + '（' + Number(d[1]) + '/' + Number(d[2]) + (dayCnt[nmKey(u) + '|' + d.slice(1).join('/')] > 1 && t ? ' ' + t : '') + '）';
  };
  const dupNote = u => (nameCnt[nmKey(u)] > 1 && /^\d{4}-/.test(String(u.created || ''))) ? '同名・' + String(u.created).slice(0, 16) + ' 加入・' : '';
  const owner = list.find(u => u.role === 'owner');
  const nodes = [uMk('h2', {text: '誰要唱？'})];
  if (me.owner_needs_setup && owner){
    nodes.push(uMk('div', {cls: 'uSetup'}, [
      uMk('b', {text: '先幫自己（' + owner.name + '）設帳號密碼，朋友才能從手機連'}),
      uMk('p', {cls: 'small', text: '朋友從自己的手機連進來要登入；你要先有帳號密碼，之後才能在「設定 → 管理」設邀請碼給朋友註冊。'}),
      uMk('button', {type: 'button', onclick: () => showSetPw(owner, () => showPicker(switching), true)}, [icoNode('key', 'mr'), '設帳號密碼']),
    ]));
  }
  if (!r.ok) nodes.push(uMk('p', {cls: 'uErr', text: authErrMsg(r.status, r.j)}));
  const cards = uMk('div', {cls: 'uCards'});
  list.forEach((u, i) => cards.appendChild(uMk('button', {type: 'button', cls: 'uCard' + (u.id === last ? ' last' : ''), 'data-focus': i === 0 || null,
    'aria-label': dispName(u) + '：' + lastTxt(u) + (u.role === 'owner' ? '・主人' : '') + (u.id === last ? '（上次選的）' : ''),
    onclick: () => pickUser(u.id)}, [uMk('b', {text: dispName(u)}), uMk('span', {cls: 'small', text: (u.id === last ? '上次選的・' : '') + dupNote(u) + lastTxt(u) + (u.role === 'owner' ? '・主人' : '')})])));
  nodes.push(cards);
  if (list.length) nodes.push(uMk('p', {cls: 'small', text: uTouch() ? '點你的名字開始（有外框的是上次選的）' : '按 Enter／空白鍵＝選第一個（有外框的是上次選的）'}));
  const row = uMk('div', {cls: 'uBtns'}, [uMk('button', {type: 'button', text: '＋ 新增使用者', onclick: () => showAddUser(id => pickUser(id), () => showPicker(switching))})]);
  if (switching) row.appendChild(uMk('button', {type: 'button', text: '取消', onclick: gateClose}));
  nodes.push(row);
  gateOpen(nodes, !!switching);
}
function showAddUser(done, back){
  gateOpen(formView({
    title: '新增使用者', note: '只要取個暱稱（大家看得到，之後能改）。要從自己手機連的朋友，請改用邀請碼自己註冊。', submit: '新增',
    fields: [{name: 'name', label: '暱稱', ac: 'off', max: 30, focus: true}],
    onSubmit: async x => {
      if (!x.name.trim()) return '請取個暱稱';
      const r = await postJ('/api/users', {name: x.name.trim()});
      if (!r.ok) return authErrMsg(r.status, r.j);
      done(r.j.user.id); return '';
    },
    cancel: back,
  }), true);
}

// ---------- 改暱稱／密碼 ----------
function showRename(u, done, back){
  gateOpen(formView({
    title: u.id === U.id ? '改我的暱稱' : '改「' + (u.name || u.id) + '」的暱稱', note: '暱稱是大家看得到的名字，隨時能改（帳號不會變）。', submit: '改好了',
    fields: [{name: 'name', label: '暱稱', ac: 'nickname', max: 30, value: u.name || '', focus: true}],
    onSubmit: async x => {
      if (!x.name.trim()) return '暱稱不能空白';
      const body = {name: x.name.trim()}; if (u.id !== U.id) body.id = u.id;
      const r = await postJ('/api/users/rename', body);
      if (!r.ok) return authErrMsg(r.status, r.j);
      if (u.id === U.id && U.user){ U.user.name = r.j.user.name; renderChip(); }
      gateClose(); uNote(r.j.dup_name ? '改好了。提醒：有別人也叫這個名字（可以，只是容易搞混）' : '改好了');
      if (done) done(); return '';
    },
    cancel: back || gateClose,
  }), true);
}
// u＝要設密碼的人；self＝自己（外部要舊密碼）
function showSetPw(u, done, isSelf){
  const ext = U.external, needLogin = !u.has_login && !ext;
  const fields = [];
  if (needLogin) fields.push({name: 'login', label: '登入帳號', ac: 'username', raw: true, max: 20, focus: true, hint: '英文字母、數字、底線，3–20 個字；取了不能改'});
  else fields.push({name: 'login', hidden: true, value: u.login || '', ac: 'username'});   // 給手機密碼管理員知道是哪個帳號
  if (ext) fields.push({name: 'old', label: '舊密碼', type: 'password', ac: 'current-password', max: 200, focus: true});
  fields.push({name: 'pw', label: needLogin ? '密碼' : '新密碼', type: 'password', ac: 'new-password', max: 200, hint: '至少 8 個字', focus: !ext && !needLogin});
  fields.push({name: 'pw2', label: '再輸入一次', type: 'password', ac: 'new-password', max: 200});
  const who = isSelf ? '我' : '「' + (u.name || u.id) + '」';
  gateOpen(formView({
    title: needLogin ? '幫' + who + '設帳號密碼' : (isSelf ? '改我的密碼' : '幫' + who + '重設密碼'),
    note: ext ? '要先打舊密碼。改了之後，其他裝置上的登入都會被登出。'
      : (isSelf ? '這台是主人的電腦，不用舊密碼。' : '設好後把新密碼告訴他；他其他裝置上的登入會被登出。') + (needLogin ? '帳號是登入用的，只有本人和主人看得到。' : ''),
    submit: '設定',
    fields,
    onSubmit: async x => {
      if (needLogin && !loginOk(x.login)) return '帳號要 3–20 個字，只能用英文字母、數字、底線';
      if (ext && !x.old) return '請輸入舊密碼';
      const p = pwCheck(x.pw, x.pw2); if (p) return p;
      const body = {password: x.pw};
      if (ext) body.old = x.old; else { if (needLogin) body.login = x.login.trim(); if (u.id !== U.id || !U.id) body.id = u.id; }
      const r = await postJ('/api/auth/set_password', body);
      if (!r.ok) return authErrMsg(r.status, r.j);
      if (r.j.user && U.user && r.j.user.id === U.user.id) Object.assign(U.user, r.j.user);
      if (U.me && u.role === 'owner') U.me.owner_needs_setup = false;
      if (ext && r.j.device_token && vrAfterAuth(r.j, false)) return '';   // 換密碼會讓舊的記住失效；這台本來有記住 → 新權杖交給入口頁
      renderChip(); gateClose();
      uNote(needLogin ? '設好了。帳號：' + (r.j.user && r.j.user.login || x.login.trim()) + '（密碼請記好，網頁不會再顯示）' : '密碼改好了');
      if (done) done(); return '';
    },
    cancel: done || gateClose,
  }), true);
}

// ---------- 頂列右上角 ----------
function renderChip(){
  const c = $u('userChip'); if (!c) return;
  if (!U.user){ c.hidden = true; return; }
  const warn = U.me && U.me.owner_needs_setup && U.user.role === 'owner';
  c.hidden = false;
  icoSet(c, 'user', '');
  c.classList.toggle('uNeedSetup', !!warn);
  c.setAttribute('aria-label', '使用者：' + (U.user.name || U.user.id));
  c.title = warn ? ('目前：' + (U.user.name || U.user.id) + '（還沒設帳號密碼，點此設定）') : ('目前：' + (U.user.name || U.user.id) + '（點擊改暱稱、密碼' + (U.external ? '、登出' : '、換人') + '）');
  if (typeof initDesktopLyrics === 'function') initDesktopLyrics();
  if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod) DesktopMiniMod.init();
}
function uBusy(){ const h = window.__singHooks; return U.uploading > 0 || !!(h && h.busy && h.busy()); }
function openMenu(){
  const m = $u('uMenu'); if (!m.hidden){ m.hidden = true; return; }
  const u = U.user; if (!u) return;
  m.textContent = '';
  m.appendChild(uMk('div', {cls: 'small', text: '現在：' + (u.name || u.id) + (u.login ? '（帳號 ' + u.login + '）' : '（還沒有登入帳號）')}));
  const item = (ic, t, fn, cls) => m.appendChild(uMk('button', {type: 'button', role: 'menuitem', cls: cls || null, onclick: () => { m.hidden = true; fn(); }}, [icoNode(ic, 'mr'), t]));
  item('edit', '改暱稱', () => showRename(u));
  if (!U.external && !u.has_login) item('key', '設帳號密碼（才能從手機登入）', () => showSetPw(u, null, true), U.me && U.me.owner_needs_setup && u.role === 'owner' ? 'uWarnBtn' : null);
  else item('key', '改密碼', () => showSetPw(u, null, true));
  if (U.external && (IS_PORTAL_MODE || vrPortal())) item('key', '記住的裝置', () => showDevices());
  if (U.external) item('logout', '登出', async () => {
    if (uBusy()){ uNote('唱完（或上傳完）再登出'); return; }
    const h = window.__singHooks; if (h && h.flush) { try { await h.flush(); } catch(e){} }
    await postJ('/api/auth/logout', {});
    if (!vrHand({vr_forget: '1'})) location.reload();   // 登出＝這台的記住也作廢：叫入口頁把權杖丟掉
  });
  else item('repeat', '換人', async () => {
    if (uBusy()){ uNote('唱完（或上傳完）再換人'); return; }
    const h = window.__singHooks; if (h && h.flush) { try { await h.flush(); } catch(e){} }   // 還沒送出去的單句紀錄先送完
    showPicker(true);
  });
  m.hidden = false;
}
// 記住的裝置：看／撤銷（手機掉了、在別人電腦登入過）
async function showDevices(){
  gateOpen([uMk('h2', {text: '記住的裝置'}), uMk('p', {cls: 'small', text: '讀取中…'})], true);
  const r = await getJ('/api/auth/devices');
  const j = r.j || {}, list = j.devices || [];
  const when = t => { try { return new Date(t * 1000).toLocaleString('zh-TW', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'}); } catch(e){ return ''; } };
  const nodes = [uMk('h2', {text: '記住的裝置'}),
    uMk('p', {cls: 'small', text: '這些裝置換網址時不用重新登入（' + (j.idle_days || 30) + ' 天沒用、或記住滿 ' + (j.max_days || 90) + ' 天會自動失效）。看到不認得的就撤銷；手機掉了按「全部撤銷」。'})];
  if (!r.ok) nodes.push(uMk('p', {cls: 'uErr', text: authErrMsg(r.status, j)}));
  else if (!list.length) nodes.push(uMk('p', {cls: 'small', text: '目前沒有記住的裝置。'}));
  const revoke = async body => {
    const x = await postJ('/api/auth/devices/revoke', body);
    if (!x.ok){ uNote(authErrMsg(x.status, x.j)); return; }
    if (x.j.self_out){ _clearSessTok(); if (!vrHand({vr_forget: '1'})) location.reload(); return; }   // 撤到這台自己：已經登出了
    showDevices();
  };
  for (const d of list) nodes.push(uMk('div', {cls: 'uAdm'}, [
    uMk('b', {text: (d.label || '裝置') + (d.id === j.current ? '（這台）' : '')}),
    uMk('span', {cls: 'small', text: '上次用：' + when(d.last)}),
    uMk('button', {type: 'button', text: '撤銷', onclick: () => revoke({id: d.id})}),
  ]));
  nodes.push(uMk('div', {cls: 'uBtns'}, [list.length ? uMk('button', {type: 'button', text: '全部撤銷', onclick: () => revoke({all: true})}) : null,
    uMk('button', {type: 'button', text: '關閉', onclick: gateClose})]));
  gateOpen(nodes, true);
}
document.addEventListener('click', e => { const m = $u('uMenu'); if (!m.hidden && !e.target.closest('#uMenu') && !e.target.closest('#userChip')) m.hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$u('uMenu').hidden){ $u('uMenu').hidden = true; e.stopPropagation(); } }, true);

// ---------- 設定「管理（只有主人看得到）」 ----------
async function renderAdmin(newCode){   // newCode：剛產生的邀請碼（畫完新畫面才顯示，只顯示這一次）
  const box = $u('adminBox'); if (!box) return;
  box.textContent = '讀取中…';
  const nodes = [];
  // 邀請碼
  const inv = uMk('div', {cls: 'uAdm'});
  inv.appendChild(uMk('b', {text: '邀請碼'}));
  inv.appendChild(uMk('span', {cls: 'small', text: '（朋友用它在自己手機上註冊）'}));
  const ir = await getJ('/api/auth/invite');
  inv.appendChild(uMk('p', {cls: 'small', text: ir.ok ? (ir.j.set ? '已設定・' + inviteUsesTxt(ir.j) + '。' : '還沒設定＝朋友現在不能註冊。') : authErrMsg(ir.status, ir.j)}));
  if (ir.ok && ir.j.reg_per_hour) inv.appendChild(uMk('p', {cls: 'small', text: '（為了安全，全站每小時最多 ' + ir.j.reg_per_hour + ' 個人註冊）'}));
  const codeBox = uMk('div');
  if (U.external){
    inv.appendChild(uMk('p', {cls: 'small', text: '邀請碼只能在主人的電腦上設定（帳號被盜也換不了）。'}));
  } else {
    // 可以用幾次：不限／自訂 N（產生新碼時套用；已經有碼時可以只改次數、不換碼）
    const curMax = ir.ok && ir.j.max_uses != null ? ir.j.max_uses : null;
    const muSel = uMk('select', {id: 'admMaxMode', 'aria-label': '邀請碼可以用幾次'});
    muSel.appendChild(uMk('option', {value: 'all', text: '不限次數'}));
    muSel.appendChild(uMk('option', {value: 'n', text: '最多幾次（自訂）'}));
    muSel.value = curMax == null ? 'all' : 'n';
    const muNum = uMk('input', {type: 'number', id: 'admMaxUses', min: 1, max: 1000, step: 1, inputmode: 'numeric', 'aria-label': '最多可以註冊幾個人', placeholder: '例如 5'});
    muNum.value = curMax == null ? '' : String(curMax);
    muNum.hidden = muSel.value !== 'n';
    muSel.onchange = () => { muNum.hidden = muSel.value !== 'n'; if (!muNum.hidden) muNum.focus(); };
    const maxUses = () => { const p = parseMaxUses(muSel.value, muNum.value); if (!p.ok){ muNum.hidden = false; muNum.focus(); uNote(p.msg); } return p; };
    const setCode = async body => {
      if (!body.clear){ const p = maxUses(); if (!p.ok) return; if (p.v != null) body.max_uses = p.v; else if (body.keep) body.max_uses = null; }
      const r = await postJ('/api/auth/invite', body);
      if (!r.ok){ codeBox.textContent = ''; codeBox.appendChild(uMk('p', {cls: 'uErr', text: authErrMsg(r.status, r.j)})); return; }
      if (body.clear){ uNote('註冊關掉了（已經註冊的朋友照常能登入）'); renderAdmin(); return; }
      if (body.keep){ uNote('改好了：邀請碼沒換，' + inviteUsesTxt(r.j)); renderAdmin(); return; }
      if (!r.j.code){ codeBox.textContent = ''; codeBox.appendChild(uMk('p', {cls: 'uErr', text: '小幫手沒有回邀請碼，請再按一次'})); return; }
      await renderAdmin(r.j.code);
    };
    inv.appendChild(uMk('div', {cls: 'uBtns'}, [uMk('span', {cls: 'small', text: '可以用幾次：'}), muSel, muNum,
      ir.j && ir.j.set ? uMk('button', {type: 'button', text: '只改次數（碼不換）', onclick: () => setCode({keep: true})}) : null]));
    const own = uMk('input', {type: 'text', id: 'admInvite', placeholder: '自己取一個（10–64 字）', autocomplete: 'off', maxlength: 64, 'aria-label': '自己取的邀請碼'});
    inv.appendChild(uMk('div', {cls: 'uBtns'}, [
      uMk('button', {type: 'button', text: ir.j && ir.j.set ? '換一個新的（隨機）' : '產生邀請碼（隨機）', onclick: () => setCode({})}),
      ir.j && ir.j.set ? uMk('button', {type: 'button', text: '關掉註冊', onclick: () => setCode({clear: true})}) : null,
    ]));
    inv.appendChild(uMk('div', {cls: 'uBtns'}, [own, uMk('button', {type: 'button', text: '用這個', onclick: () => {
      const v = own.value.trim(); if (v.length < 10){ own.focus(); uNote('自己取的邀請碼至少 10 個字（太短容易被猜到）'); return; } setCode({code: v});
    }})]));
    inv.appendChild(uMk('p', {cls: 'small', text: '換新的之後，舊的邀請碼就不能用了、用過的次數從 0 算起（已經註冊的朋友不受影響）。「可以用幾次」換新碼時也會套用。'}));
  }
  inv.appendChild(codeBox);
  nodes.push(inv);
  // 朋友連線用的外部埠（只有主人的電腦看得到）
  if (!U.external){
    let me2 = U.me;
    try { const mr = await getJ('/api/auth/me'); if (mr.ok && mr.j) me2 = mr.j; } catch(e){}
    const et = extPortTxt(me2);
    if (et){
      const portOk = me2 && typeof me2.ext_port === 'number' && me2.ext_port > 0;
      const sec = uMk('div', {cls: 'uAdm', id: 'admExtPort'}, [uMk('b', {text: '朋友從外面連線'}),
        uMk('p', {cls: portOk ? 'small' : 'uWarn', text: et})]);
      const tbox = uMk('div', {id: 'admTunnel'});
      sec.appendChild(tbox);
      nodes.push(sec);
      renderTunnel(tbox, portOk);
    }
  }
  // 使用者清單
  const ul = uMk('div', {cls: 'uAdm'}, [uMk('b', {text: '使用者'})]);
  const r = await getJ('/api/users');
  if (!r.ok) ul.appendChild(uMk('p', {cls: 'uErr', text: authErrMsg(r.status, r.j)}));
  for (const u of (r.j.users || [])){
    const row = uMk('div', {cls: 'uRow'});
    row.appendChild(uMk('div', {cls: 'uName'}, [uMk('b', {text: u.name || u.id}),
      uMk('span', {cls: 'small', text: '　帳號：' + (u.login || '還沒有') + (u.role === 'owner' ? '・主人' : '') + (u.disabled ? '・停用中' : '') + '・' + lastTxt(u)})]));
    row.appendChild(uMk('button', {type: 'button', text: '改暱稱', onclick: () => showRename(u, () => renderAdmin())}));
    if (!U.external) row.appendChild(uMk('button', {type: 'button', text: u.has_login ? '重設密碼' : '設帳號密碼',
      onclick: () => showSetPw(u, () => { gateClose(); renderAdmin(); }, u.id === U.id)}));
    if (u.role !== 'owner'){
      const b = uMk('button', {type: 'button', cls: u.disabled ? null : 'uDanger', text: u.disabled ? '恢復' : '停用'});
      b.onclick = async () => {
        if (!u.disabled && b.dataset.sure !== '1'){ b.dataset.sure = '1'; b.textContent = '確定停用？（馬上登出，資料留著）'; setTimeout(() => { b.dataset.sure = ''; b.textContent = '停用'; }, 5000); return; }
        const x = await postJ('/api/users/disable', {id: u.id, disabled: !u.disabled});
        if (!x.ok){ uNote(authErrMsg(x.status, x.j)); return; }
        uNote(u.disabled ? '恢復了' : '停用了：他馬上被登出、不能登入；資料都還在'); renderAdmin();
      };
      row.appendChild(b);
    }
    ul.appendChild(row);
  }
  if (!U.external) ul.appendChild(uMk('div', {cls: 'uBtns'}, [uMk('button', {type: 'button', text: '＋ 新增使用者（坐在這台電腦用的）', onclick: () => showAddUser(() => { gateClose(); renderAdmin(); }, gateClose)})]));
  nodes.push(ul);
  box.textContent = ''; nodes.forEach(n => box.appendChild(n));
  if (typeof newCode === 'string' && newCode && !U.external){ showCode(newCode); try { codeBox.scrollIntoView({block: 'nearest'}); } catch(e){} }
  function showCode(code){
    codeBox.textContent = '';
    const cp = uMk('button', {type: 'button', text: '複製'});
    const c = uMk('div', {cls: 'uCode', text: code});
    cp.onclick = () => {
      const ok = () => { cp.textContent = '已複製 ✓'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(ok, () => selectIt());
      else selectIt();
      function selectIt(){ const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(c); s.removeAllRanges(); s.addRange(rg); cp.textContent = '已選起來，按 Ctrl+C 複製'; }
    };
    codeBox.appendChild(uMk('div', {cls: 'uCodeBox'}, [uMk('b', {text: '新的邀請碼：'}), c, cp,
      uMk('p', {cls: 'uWarn', text: '⚠ 只顯示這一次：關掉或重新整理就看不到了（存的是加密過的）。忘了就再換一個新的。'})]));
  }
}
const REPORT_KIND_LABEL = {melody: '標準音不準', lyrics: '歌詞時間對不上', other: '其他問題'};
async function renderReports(){
  const box = $u('reportsBox'); if (!box) return;
  box.textContent = '讀取中…';
  const r = await getJ('/api/reports');
  if (r.status === 404){
    box.textContent = '';
    box.appendChild(uMk('p', {cls: 'uWarn', text: '小幫手還沒有更新回報清單功能，請重新開啟練唱小幫手。'}));
    return;
  }
  if (!r.ok){
    box.textContent = '';
    box.appendChild(uMk('p', {cls: 'uErr', text: authErrMsg(r.status, r.j)}));
    return;
  }
  const items = Array.isArray(r.j) ? r.j : ((r.j && (r.j.reports || r.j.items)) || []);
  const wrap = uMk('div', {cls: 'uAdm'});
  const unresolved = items.filter(it => it && !it.resolved && !it.done && it.status !== 'resolved').length;
  wrap.appendChild(uMk('div', {cls: 'uBtns'}, [
    uMk('span', {cls: 'small', text: items.length ? ('共 ' + items.length + ' 筆（未處理 ' + unresolved + ' 筆）') : '目前沒有回報紀錄。'}),
    uMk('button', {type: 'button', text: '↻ 重新整理', onclick: () => renderReports()})
  ]));
  for (const it of items){
    if (!it || typeof it !== 'object') continue;
    const isDone = !!(it.resolved || it.done || it.status === 'resolved');
    const when = String(it.time || it.at || it.created_at || it.ts || '').replace('T', ' ').slice(0, 16);
    const who = it.user_name || it.user || it.by || '未知';
    const song = it.song || '（未指定歌曲）';
    const kindTxt = REPORT_KIND_LABEL[it.kind] || it.kind || '其他問題';
    const note = String(it.note || '').trim();
    const fixNote = String(it.fix_note || '').trim();
    const row = uMk('div', {cls: 'uRow'});
    const info = uMk('div', {cls: 'uName'});
    info.appendChild(uMk('b', {text: song + '・' + kindTxt}));
    info.appendChild(uMk('span', {cls: 'small', text: '　' + (when ? when + '・' : '') + '回報人：' + who + (isDone ? '・已處理 ✓' : '')}));
    if (note) info.appendChild(uMk('div', {cls: 'small', text: '備註：' + note}));
    if (isDone && fixNote) info.appendChild(uMk('div', {cls: 'small', text: '已處理：' + fixNote}));
    row.appendChild(info);
    if (!isDone){
      const af = uMk('button', {type: 'button', text: '自動換版修復'});
      const b = uMk('button', {type: 'button', text: '✓ 標記已處理'});
      af.onclick = async () => {
        af.disabled = true; b.disabled = true; af.textContent = '修復中…';
        const x = await postJ('/api/reports/autofix', {id: it.id});
        if (x.status === 404){ af.disabled = false; b.disabled = false; af.textContent = '自動換版修復'; uNote('小幫手還沒有更新自動修復功能，請重新開啟練唱小幫手。'); return; }
        if (!x.ok || (x.j && x.j.ok === false)){ af.disabled = false; b.disabled = false; af.textContent = '自動換版修復'; uNote((x.j && (x.j.error || x.j.note)) || authErrMsg(x.status, x.j)); return; }
        uNote((x.j && x.j.note) || '已自動換版修復 ✓');
        renderReports();
      };
      b.onclick = async () => {
        b.disabled = true; af.disabled = true;
        const x = await postJ('/api/reports/resolve', {id: it.id});
        if (x.status === 404){ b.disabled = false; af.disabled = false; uNote('小幫手還沒有更新回報功能，請重新開啟練唱小幫手。'); return; }
        if (!x.ok){ b.disabled = false; af.disabled = false; uNote(authErrMsg(x.status, x.j)); return; }
        uNote('已標記為已處理 ✓');
        renderReports();
      };
      row.appendChild(af);
      row.appendChild(b);
    }
    wrap.appendChild(row);
  }
  box.textContent = '';
  box.appendChild(wrap);
}
function setupAdmin(){
  const d = $u('adminDet');
  const rd = $u('reportsDet');
  const show = !!(U.me && U.me.owner && U.me.can_admin && U.user && U.user.role === 'owner');
  if (d){
    d.hidden = !show;
    if (show && !d.dataset.wired){ d.dataset.wired = '1'; d.addEventListener('toggle', () => { if (d.open) renderAdmin(); }); }
    if (!show){ d.open = false; const b = $u('adminBox'); if (b) b.textContent = ''; }   // 朋友身分：管理區不顯示、也不留舊內容
  }
  if (rd){
    rd.hidden = !show;
    if (show && !rd.dataset.wired){ rd.dataset.wired = '1'; rd.addEventListener('toggle', () => { if (rd.open) renderReports(); }); }
    if (!show){ rd.open = false; const rb = $u('reportsBox'); if (rb) rb.textContent = ''; }
  }
}

// ---------- 開始 ----------
function uWhenReady(fn){ if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, {once: true}); else fn(); }
function uStart(uid, me){
  U.id = uid;
  if (me){ U.me = me; U.external = !!me.external; U.user = me.user || null; }
  if (!U.user && U.me && Array.isArray(U.me.users)){
    U.user = U.me.users.find(x => x && x.id === uid) || null;
  }
  window.__singUserTourDone = !!(U.user && U.user.tour_done);
  if (!U.external) rememberUser(uid);
  uSeed(ls, uid);
  uWhenReady(() => {
    renderChip(); setupAdmin();
    const a = document.querySelector('a[href^="錄AI素材.html"]');
    if (a && !U.external) a.setAttribute('href', '錄AI素材.html?user=' + encodeURIComponent(uid));
    gateClose();
    if (!U.booted){
      U.booted = true; release();
      window.__singReady.then(() => setTimeout(() => {
        if (!window.__sing) return;
        Object.defineProperty(window.__sing, 'user', {get: () => U.id, configurable: true});
        window.__sing.setUser = id => { rememberUser(id); location.reload(); };
        window.__sing.userInfo = U;
      }, 0));
    }
  });
}
// ---------- Portal 啟動連線遮罩（極簡 OLED 深黑，零版面位移） ----------
let _bootOv = null, _bootOvTimer = null;
function _portalOvEnsure(){
  if (_bootOv && _bootOv.isConnected) return _bootOv;
  const ov = document.createElement('div');
  ov.id = 'vrPortalBootOverlay';
  ov.setAttribute('role', 'status');
  ov.setAttribute('aria-live', 'polite');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0a0a0d;color:#f2f4f8;display:flex;align-items:center;justify-content:center;padding:24px;font-family:"Noto Sans TC","Microsoft JhengHei","PingFang TC",system-ui,sans-serif;transition:opacity .22s ease';
  const card = document.createElement('div');
  card.style.cssText = 'width:min(380px,100%);padding:30px 24px 26px;border-radius:18px;background:#12131a;border:1px solid rgba(255,255,255,.10);box-shadow:0 24px 60px rgba(0,0,0,.65);display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center';
  const title = document.createElement('div');
  title.style.cssText = 'font-size:19px;font-weight:700;letter-spacing:-.01em;color:#f5f7fb';
  title.textContent = 'VocalRoom';
  const msg = document.createElement('div');
  msg.className = 'vrBootMsg';
  msg.style.cssText = 'font-size:14px;line-height:1.6;color:#a0a8ba';
  msg.textContent = '正在連線 VocalRoom 伺服器…';
  const sub = document.createElement('div');
  sub.className = 'vrBootSub';
  sub.style.cssText = 'font-size:12.5px;color:#7d8699;min-height:18px';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vrBootRetry';
  btn.textContent = '立即重試';
  btn.hidden = true;
  btn.style.cssText = 'margin-top:4px;min-height:38px;padding:0 20px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#f2f4f8;font:600 13.5px inherit;cursor:pointer';
  card.append(title, msg, sub, btn);
  ov.appendChild(card);
  (document.body || document.documentElement).appendChild(ov);
  _bootOv = ov;
  return ov;
}
function _portalOvConnecting(){
  if (_bootOvTimer){ clearInterval(_bootOvTimer); _bootOvTimer = null; }
  const ov = _portalOvEnsure();
  ov.querySelector('.vrBootMsg').textContent = '正在連線 VocalRoom 伺服器…';
  ov.querySelector('.vrBootSub').textContent = '';
  ov.querySelector('.vrBootRetry').hidden = true;
}
function _portalOvOffline(onRetry){
  if (_bootOvTimer){ clearInterval(_bootOvTimer); _bootOvTimer = null; }
  const ov = _portalOvEnsure();
  ov.querySelector('.vrBootMsg').textContent = 'VocalRoom 主機目前休息中（尚未開機或重連中）';
  const sub = ov.querySelector('.vrBootSub');
  const btn = ov.querySelector('.vrBootRetry');
  let left = 8;
  sub.textContent = left + ' 秒後自動重試…';
  btn.hidden = false;
  let fired = false;
  const go = () => {
    if (fired) return;
    fired = true;
    if (_bootOvTimer){ clearInterval(_bootOvTimer); _bootOvTimer = null; }
    onRetry();
  };
  btn.onclick = go;
  _bootOvTimer = setInterval(() => {
    left--;
    if (left <= 0) go();
    else sub.textContent = left + ' 秒後自動重試…';
  }, 1000);
}
function _portalOvRemove(){
  if (_bootOvTimer){ clearInterval(_bootOvTimer); _bootOvTimer = null; }
  const ov = _bootOv;
  _bootOv = null;
  if (!ov) return;
  ov.style.opacity = '0';
  ov.style.pointerEvents = 'none';
  setTimeout(() => { try { ov.remove(); } catch(e){} }, 240);
}

async function fetchMeOnce(timeoutMs, headers){
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const tid = ac ? setTimeout(() => ac.abort(), timeoutMs) : 0;
  try {
    const r = await _apiFetchWithRecovery('/api/auth/me', { pathname: '/api/auth/me', pathAndQuery: '/api/auth/me' }, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      signal: ac ? ac.signal : undefined,
    }, true);
    if (!r.ok) return null;
    const j = await r.json();
    return (j && typeof j === 'object') ? j : null;
  } finally {
    if (tid) clearTimeout(tid);
  }
}
function _finishInit(me, remembered){
  U.me = me; U.external = !!me.external;
  vrAdopt();
  uWhenReady(() => {
    if (me.external){
      if (me.need_login || !me.user){
        _clearSessTok();
        if (IS_PORTAL_MODE && _getLocalDevTok()) vrResume();
        else if (!IS_PORTAL_MODE && VR.tok && vrPortal()) vrResume();
        else showLogin();
      } else {
        uStart(me.user.id, me);
      }
      return;
    }
    if (remembered && me.user && me.user.id === remembered) uStart(remembered, me);
    else showPicker(false);
  });
}
async function _portalBootConnect(remembered){
  _portalOvConnecting();
  let base = '';
  try { base = await vrDiscoverApiBase(true); } catch(e){}
  let me = null;
  if (base){
    try { me = await fetchMeOnce(5000, {}); } catch(e){}
    if (!me){
      try { me = await fetchMeOnce(4000, {}); } catch(e){}
    }
  }
  if (!base || !me || typeof me !== 'object'){
    _portalOvOffline(() => _portalBootConnect(remembered));
    return;
  }
  _portalOvRemove();
  _finishInit(me, remembered);
}
async function init(){
  uMigrate(ls, todayStr);
  // 保底機制：最慢 4 秒若 #app 仍帶 booting 則自動移除，防止慢網或異常造成全頁被 pointer-events:none 鎖死
  setTimeout(() => {
    const a = $u('app');
    if (a && a.classList.contains('booting')) a.classList.remove('booting');
  }, 4000);
  const remembered = uParseId(ss.get('sing-user')) || uParseId(ls.get('sing-user'));
  if (IS_PORTAL_MODE){
    await _portalBootConnect(remembered);
    return;
  }
  const hdrs = remembered ? {'X-User': remembered} : {};
  let me = null;
  try { me = await fetchMeOnce(5000, hdrs); } catch(e){}
  if (!me){
    try { me = await fetchMeOnce(4000, hdrs); } catch(e){}
  }
  if (!me || typeof me !== 'object'){ uStart(remembered || 'me', null); return; }   // 直接開檔案、或舊版小幫手：照舊當 me
  _finishInit(me, remembered);
}
uWhenReady(() => { const c = $u('userChip'); if (c) c.onclick = openMenu; });
init();
})();
