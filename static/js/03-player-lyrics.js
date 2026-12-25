// =====================================================================
// KTV: search, versions, lyrics
// =====================================================================
const LY_CREDIT = /^(作詞|作曲|編曲|監製|製作人|製作|演唱|原唱|詞|曲|和聲|混音|Lyricist|Lyrics by|Composer|Composed by|Arranger|Arranged by|Producer|Produced by)\s*[：:／/]/i;
const LY_SITE = /魔鏡|mojim|更多更詳盡|歌詞網|www\.|https?:|\.com|Source:|Lyrics provided|LyricFind|Musixmatch/i;
const NOT_ORIGINAL = /(live|現場|现场|演唱會|演唱会|cover|翻唱|純享|纯享|合唱|remix|dj|抖音|女聲|女声|男聲|片段|小時|小时|piano|鋼琴|钢琴|教學|教学|reaction|舞台|我是歌手|我想和你唱|ep\.|第.期)/i;
const IS_KARAOKE = /(伴奏|伴唱|純音樂|纯音乐|instrumental|karaoke|off ?vocal|消音|去人聲|去人声|\binst\b|\bmr\b)/i;
function parseLRC(lrc){
  const out = [];
  for (const raw of String(lrc).split(/\r?\n/)){
    const tags = [...raw.matchAll(/\[(\d{1,2}):(\d{2}(?:[.:]\d{1,3})?)\]/g)];
    const text = raw.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
    if (!tags.length || !text || LY_CREDIT.test(text) || LY_SITE.test(text)) continue;
    for (const m of tags) out.push({ t: (+m[1])*60 + parseFloat(m[2].replace(':', '.')), text });
  }
  return out.sort((a,b)=>a.t-b.t);
}
function cleanLyrics(text){
  return String(text).split(/\r?\n/)
    .filter(line => !/^\s*\[(ti|ar|al|by|offset|length|re|ve|au):.*\]\s*$/i.test(line))
    .map(line => line.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, '').replace(/\s+/g, ' ').trim())
    .filter(line => line && !LY_CREDIT.test(line) && !LY_SITE.test(line)).join('\n');
}
// lrclib 結果裡歌名對得上的才用（用「周杰倫」去搜，會搜出他的〈印地安老斑鳩〉，不能拿來配）
// lrclib 的歌名：「歌名 - 歌手」「歌手 - 歌名」只留歌名那一半（「背叛 - 曹格」「PK - 梁靜茹 / 曹格」不是一首叫「曹格」的歌），括號拿掉
function lrcTitle(x){
  let t0 = String(x.trackName || '').replace(/[（(【\[].*?[）)】\]]/g, '');
  const parts = t0.split(/\s[-–]\s/);
  if (parts.length >= 2){ const a = norm(x.artistName || ''); t0 = (a && norm(parts[0]).includes(a)) ? parts.slice(1).join(' ') : parts[0]; }
  return t0.trim();
}
// 串燒／組曲／Live 合輯（例：「楓+退後+擱淺 (Live)」119 秒 13 行）不能拿來配單曲：歌名本身沒寫這些字就排除；
// 有影片長度時，長度差超過 max(45 秒, 25%) 的也排除，剩下的照長度最接近影片排（lrc[0] 就是最像的那份）
const LRC_MEDLEY = /[+＋]|串燒|串烧|組曲|组曲|medley|mashup|\blive\b|現場|现场|演唱會|演唱会|concert/i, LRC_MEDLEY_ALBUM = /[+＋]|串燒|串烧|組曲|组曲|medley|mashup/i;
const _CJK_CH = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/;
function _cleanArtistNorm(a){
  return norm(String(a || '').replace(/\s*[-–—]\s*(topic|主題|主题|official.*|channel|頻道|频道)\s*$/i, ''));
}
// 防止 2 字短歌名誤配成完全不同的歌（例：「白日」不該硬配「白日世界/0」，但允許「白日」配「白日 - Hakujitsu」）
function _cjkTitleMatch(a, b){
  if (!a || !b) return false;
  if (a === b) return true;
  const checkSub = (big, sub) => {
    if (sub.length < 2) return false;
    const idx = big.indexOf(sub);
    if (idx < 0) return false;
    const pre = idx > 0 ? big[idx - 1] : '';
    const nxt = idx + sub.length < big.length ? big[idx + sub.length] : '';
    // 若緊鄰前後是中日韓字元、且短字串 < 4 字，多半是截然不同的詞（白日 vs 白日世界）
    if (sub.length < 4 && (_CJK_CH.test(pre) || _CJK_CH.test(nxt))) return false;
    return true;
  };
  return checkSub(a, b) || checkSub(b, a);
}
function lrcFor(list, song, dur, artist){
  const ns = norm(song), na = _cleanArtistNorm(artist), songMedley = LRC_MEDLEY.test(String(song || ''));
  const D = +dur > 0 ? +dur : 0;
  return (list || []).filter(x => {
    const t = norm(lrcTitle(x));
    if (!_cjkTitleMatch(t, ns)) return false;
    if (na.length >= 2 && x.artistName){
      const xa = _cleanArtistNorm(x.artistName);
      if (xa && !xa.includes(na) && !na.includes(xa)) return false;
    }
    if (!songMedley && (LRC_MEDLEY.test(String(x.trackName || '')) || LRC_MEDLEY_ALBUM.test(String(x.albumName || '')))) return false;
    if (D && +x.duration > 0 && Math.abs(+x.duration - D) > Math.max(45, D * 0.25)) return false;
    return true;
  }).sort((p, q) => D ? Math.abs((+p.duration || 0) - D) - Math.abs((+q.duration || 0) - D) : 0);
}
const IS_BGM_TRACK_RE = /\bbgm\b|純音樂|背景音樂|作業用|輕音樂|咖啡廳音樂|放鬆音樂|助眠|八音盒|鋼琴曲|無歌詞|lo-?fi\b|cafe\s*&?\s*jazz|\binstrumental\b|music\s*box|\b(?:study|sleep|relax|ambient)\s*music\b/i;
function isBgmTrack(song, artist, hint){
  return IS_BGM_TRACK_RE.test([song || '', artist || '', hint || ''].join(' '));
}
async function fetchLRC(song, artist){
  if (isBgmTrack(song, artist, '')) return [];
  const url = 'https://lrclib.net/api/search?' + (artist ? 'track_name='+encodeURIComponent(song)+'&artist_name='+encodeURIComponent(artist) : 'q='+encodeURIComponent(song));
  try { const r = await fetch(url); if (!r.ok) return []; return (await r.json()).filter(x => x && (x.syncedLyrics || x.plainLyrics)); } catch(e){ return []; }
}
// hint＝YouTube 影片標題＋頻道：歌手欄空白時，小幫手用它判斷是誰唱的（網易雲常常只有翻唱）
// 影片標題裡的歌名候選（最可能的在前）：拆法只有小幫手那一套，跟歌單匯入一樣
async function titleSongs(v){
  if (!v || !v.title || !ktv.server) return [];
  try { const j = await (await fetch('/api/title_songs?title=' + encodeURIComponent(v.title) + '&channel=' + encodeURIComponent(v.channel || ''))).json(); return Array.isArray(j.songs) ? j.songs : []; }
  catch(e){ return []; }
}
async function fetchWordLyrics(song, artist, dur, hint, vid){
  if (!ktv.server) return null;
  const useVid = vid || ktv.videoId || '';
  try { const r = await fetch('/api/lyrics?song='+encodeURIComponent(song)+'&artist='+encodeURIComponent(artist||'')+(dur ? '&dur='+dur : '')+(hint ? '&hint='+encodeURIComponent(hint.slice(0, 300)) : '')+(useVid ? '&vid='+encodeURIComponent(useVid) : ''));
        if (!r.ok) return null; const j = await r.json(); return j && j.lines && j.lines.length ? j : null; } catch(e){ return null; }
}
// the 原唱/伴奏 switch shows what the next search will look for; ktv.mode is what is actually loaded
function setVersionUI(m){ ktv.uiMode = m; for (const [id, mm] of [['kModeOrig','orig'],['kModeKara','kara']]){ $(id).classList.toggle('on', m===mm); $(id).setAttribute('aria-pressed', String(m===mm)); } }
// one spelling per song everywhere (history, files, local progress): the server's cleaning rule, then any label the history already uses
async function canonSong(s){
  s = String(s||'').replace(/[\\/:*?"<>|\r\n\t]/g, ' ').trim().slice(0, 40);
  if (!ktv.server || !s) return s;
  try {
    if (!ktv.songLabels){ const j = await (await fetch('/api/history')).json(); ktv.songLabels = j.songs || [...new Set((j.history||[]).map(h => h.song).filter(Boolean))]; }
    return ktv.songLabels.find(x => norm(x) === norm(s)) || s;
  } catch(e){ return s; }
}

function withTimeout(p, ms, fallback){
  return Promise.race([p, new Promise(res => setTimeout(() => res(fallback), ms))]);
}
let _ktvSearchSeq = 0;
function _extractYtUrlVid(q){
  const s = String(q || '').trim();
  if (!/^https?:\/\//i.test(s) && !/(?:youtube\.com|youtu\.be)\//i.test(s)) return '';
  const m = s.match(/(?:[?&]v=|youtu\.be\/|youtube\.com\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i);
  return m ? m[1] : '';
}
async function ktvSearchYtFallback(song, artist, opts = {}){
  const mySearchSeq = opts._seq != null ? opts._seq : (++_ktvSearchSeq);
  const loadSeq = opts._loadSeq != null ? opts._loadSeq : ktv.loadSeq;
  const mode = opts.mode || ktv.uiMode, kara = mode === 'kara';
  if (opts.showList){
    const p = $('pop');
    if (p){ p.textContent = ''; p.appendChild(el('div', 'small', '正在搜尋〈' + song + '〉的其他影片版本…')); p.hidden = false; }
  } else {
    toast(kara ? '搜尋伴奏版中…' : '搜尋更多 YouTube 版本中…', 6000);
  }
  const q = (song + ' ' + artist).trim() + (kara ? ' 伴奏' : '');
  const yt = await fetch('/api/yt?q=' + encodeURIComponent(q) + '&song=' + encodeURIComponent(song)).then(r => r.json()).catch(e => ({error: String(e)}));
  if (mySearchSeq !== _ktvSearchSeq || loadSeq !== ktv.loadSeq) return;
  if (!yt || !yt.results){ if ($('pop')) $('pop').hidden = true; setVersionUI(ktv.mode); toast('YouTube 搜尋失敗：' + ((yt && yt.error) || '沒有回應') + '。請確認有網路再試一次。', 9000); return; }
  const scored = scoreYtResults(yt.results, song, artist, null, null, mode);
  $('toast').hidden = true;
  if (!scored.length){ setVersionUI(ktv.mode); toast('YouTube 上找不到。換個寫法試試看（例如加上歌手）。'); return; }
  ktv.results = scored.slice(0, 10); ktv.searchSong = song; ktv.searchArtist = artist; ktv.searchLrc = null; ktv.searchWl = null;
  const top = scored[0];
  const auto = !opts.showList && top.score > 0 && !top.tags.includes('合輯') && (top.has_melody || top.score >= 3 || (kara && top.tags.includes('伴奏')));
  ui.backTo = '';
  if (auto) pickVersion(top, mode);
  else openPop(auto ? '' : '選一個版本開始練：');
}
async function ktvSearch(opts = {}){
  let song = $('kSong').value.trim(), artist = $('kArtist').value.trim();
  if (!song && artist){ song = artist; artist = ''; }
  if (!song){ toast('請輸入歌名或歌手。'); return; }
  if (!ktv.server){ toast('要用「開啟練唱調音器」打開，才能搜尋和播歌。', 8000); return; }
  if (ktv.beginning) return;
  if (ktv.rec && typeof saveTakeInBackgroundIfRec === 'function') saveTakeInBackgroundIfRec();
  const mySearchSeq = ++_ktvSearchSeq;
  const loadSeq = ktv.loadSeq;
  const mode = opts.mode || ktv.uiMode, kara = mode === 'kara';
  // 伴奏版或強制列 YouTube 多版本時直接走 YouTube 搜尋
  if (kara || opts.forceYt){
    return ktvSearchYtFallback(song, artist, Object.assign({}, opts, { _seq: mySearchSeq, _loadSeq: loadSeq }));
  }
  const q = (song + ' ' + artist).trim();
  const directVid = _extractYtUrlVid(q);
  if (directVid){
    let v = { id: directVid, title: '', duration: null, channel: '', has_melody: false, tags: [], score: 10, mode };
    try {
      const yt = await fetch('/api/yt?q=' + encodeURIComponent(directVid) + '&song=').then(r => r.json()).catch(() => null);
      if (mySearchSeq !== _ktvSearchSeq || loadSeq !== ktv.loadSeq) return;
      const hit = yt && Array.isArray(yt.results) ? yt.results.find(x => x && x.id === directVid) : null;
      if (hit) v = Object.assign({}, hit, { mode, tags: hit.has_melody ? ['✓ 有標準音'] : [], score: 10 });
    } catch(e){}
    if (mySearchSeq !== _ktvSearchSeq || loadSeq !== ktv.loadSeq) return;
    const pickedSong = (await titleSongs(v))[0] || v.title || directVid;
    $('toast').hidden = true;
    if (typeof sugHide === 'function') sugHide();
    if (typeof setSearchOpen === 'function') setSearchOpen(false);
    if (typeof sugListenHere === 'function' && sugListenHere() && typeof openRecent === 'function'){
      $('kSong').value = '';
      if (typeof sugSyncClearBtn === 'function') sugSyncClearBtn();
      ui.listenAutoPlay = true;
      openRecent({ song: pickedSong, artist: v.channel || '', mode, v }, { keepView: true });
      return;
    }
    ktv.searchSong = pickedSong; ktv.searchArtist = v.channel || '';
    ktv.searchLrc = null; ktv.searchWl = null; ktv.results = [v];
    ui.backTo = '';
    pickVersion(v, mode);
    return;
  }
  const qs = await sugQueryOnline(q);
  if (mySearchSeq !== _ktvSearchSeq || loadSeq !== ktv.loadSeq) return;
  const artists = (qs && Array.isArray(qs.artists)) ? qs.artists : [];
  const songs = (qs && Array.isArray(qs.songs)) ? qs.songs : [];
  // 若使用者點搜尋鈕且輸入精準歌手名（非 Enter 直接開清單模式）且沒有完全同名歌曲 → 直接秒開完整歌手頁
  if (!artist && artists.length && !opts.showList && !opts.fromEnter){
    const nq = norm(song);
    const hasExactSong = songs.some(s => s && norm(s.song) === nq);
    const exactArt = !hasExactSong && artists.find(a => a && a.name && (a.name.trim().toLowerCase() === song.toLowerCase() || norm(a.name) === nq));
    if (exactArt){
      const aName = exactArt.name;
      { const ka = sget('sing-artists', []); if (aName && !ka.includes(aName)){ ka.unshift(aName); sset('sing-artists', ka.slice(0, 50)); } loadRecent(); }
      setVersionUI(ktv.mode); $('toast').hidden = true;
      sugHide(); setSearchOpen(false);
      openArtistPage(aName);
      return;
    }
  }
  // 有快速搜尋結果：保持／打開下拉清單讓使用者一眼點選，絕不按 Enter 盲播第一筆
  if (artists.length || songs.length){
    $('toast').hidden = true;
    const merged = sugMergeLocalAndOnline(q, artists, songs);
    sugShowRich(merged.artists, merged.songs, q, '', false);
    return;
  }
  // 查無結果（冷門或特殊關鍵字）才退回完整 YouTube 搜尋（Enter 觸發時列清單不盲播）
  return ktvSearchYtFallback(song, artist, Object.assign({}, opts, { _seq: mySearchSeq, _loadSeq: loadSeq, showList: !!(opts.showList || opts.fromEnter) }));
}
// 避開加長劇情版 MV：目前影片比歌詞長超過 35 秒時，從候選清單改選非合輯且與歌詞差距 <= 35 秒的原唱／歌詞版
function pickBetterDurationAlt(cur, results, lrcDur, mode, badIds){
  const curDur = cur && +cur.duration || 0;
  const targetDur = +lrcDur || 0;
  if (!(curDur > 0 && targetDur > 0) || (curDur - targetDur) <= 35) return null;
  const kara = mode === 'kara';
  const bad = badIds || new Set();
  const cands = (results || []).filter(v => {
    if (!v || !v.id || (cur && v.id === cur.id) || bad.has(v.id)) return false;
    const d = +v.duration || 0;
    if (!(d > 0) || Math.abs(d - targetDur) > 35) return false;
    const title = String(v.title || '');
    const isComp = (Array.isArray(v.tags) && v.tags.includes('合輯')) || d > 720 || (/\d+\s*首|精選|精选|合輯|合辑|串燒|串烧|playlist|歌單|歌单/i.test(title) && d > 420);
    if (isComp) return false;
    const isKara = IS_KARAOKE.test(title);
    if (kara ? !isKara : isKara) return false;
    return true;
  });
  if (!cands.length) return null;
  cands.sort((a, b) => {
    const hm = (b.has_melody ? 1 : 0) - (a.has_melody ? 1 : 0);
    if (hm) return hm;
    const noA = NOT_ORIGINAL.test(a.title || '') ? 1 : 0;
    const noB = NOT_ORIGINAL.test(b.title || '') ? 1 : 0;
    if (noA !== noB) return noA - noB;
    const diffA = Math.abs((+a.duration || 0) - targetDur);
    const diffB = Math.abs((+b.duration || 0) - targetDur);
    if (Math.abs(diffA - diffB) > 3) return diffA - diffB;
    return (+b.score || 0) - (+a.score || 0);
  });
  return cands[0];
}
function scoreYtResults(results, song, artist, lrc, wl, mode){
  const kara = mode === 'kara';
  const durs = (lrc || []).filter(x=>x.syncedLyrics && x.duration).map(x=>x.duration);
  if (wl && wl.duration) durs.push(wl.duration);
  const normQ = typeof normSearch === 'function' ? normSearch : norm;
  const ns = norm(song), na = _cleanArtistNorm(artist);
  const rawQuery = (String(song || '') + ' ' + String(artist || '')).trim();
  const qToks = typeof _sugQueryTokens === 'function'
    ? _sugQueryTokens(rawQuery)
    : rawQuery.split(/[\s/／,，、+＋&＆×|｜]+/).map(x => normQ(x)).filter(Boolean);
  const explicitVariant = /(cover|翻唱|合唱|live|現場|现场|acoustic|unplugged|\bver\.?\b|版本|×|\bft\.?|\bfeat\.?|duet|對唱|对唱|remix|piano|鋼琴|钢琴)/i.test(rawQuery);
  const multiWord = qToks.length >= 2;
  const wantsVariant = explicitVariant || multiWord || na.length >= 2;
  return (results || []).map(v => {
    const rawTitle = String(v.title || ''), rawChan = String(v.channel || '');
    const t = norm(rawTitle), c = _cleanArtistNorm(rawChan); let s = 0; const tags = [];
    const combNorm = normQ(rawTitle) + ' ' + normQ(rawChan);
    const combLower = (rawTitle + ' ' + rawChan).toLowerCase();
    let tokHits = 0;
    if (qToks.length){
      for (const tk of qToks){
        const hit = typeof _sugTokMatches === 'function' ? _sugTokMatches(tk, combNorm, combLower) : combNorm.includes(tk);
        if (hit) tokHits++;
      }
    }
    const allTokHit = qToks.length >= 2 && tokHits === qToks.length;
    const mostTokHit = qToks.length >= 2 && tokHits >= Math.ceil(qToks.length * 0.7);
    if (allTokHit) s += 6;
    else if (mostTokHit) s += 3;
    else if (multiWord && tokHits <= 1) s -= 3;
    if (ns && _cjkTitleMatch(t, ns)) s += 3;
    else if (ns && t.includes(ns) && !allTokHit) s -= 2;
    const artHit = !!(na && (t.includes(na) || c.includes(na) || (typeof _sugTokMatches === 'function' && _sugTokMatches(normQ(artist || ''), combNorm, combLower))));
    if (artHit) s += 2;
    else if (na.length >= 2){ s -= 5; tags.push('歌手不同'); }
    const dd = v.duration && durs.length ? Math.min(...durs.map(d => Math.abs(d - v.duration))) : 99;
    const longest = durs.length ? Math.max(...durs) : 0;
    const comp = v.duration && (v.duration > 720 || (longest && v.duration > longest * 1.8 + 30) || /\d+\s*首|精選|精选|合輯|合辑|串燒|串烧|playlist|歌單|歌单/i.test(rawTitle) && v.duration > 420);
    const exact = !comp && dd <= 1.5, isKara = IS_KARAOKE.test(rawTitle);
    if (comp){ s -= 12; tags.push('合輯'); }
    if (kara){ if (isKara){ s += 4; tags.push('伴奏'); } else { s -= 4; tags.push('有人聲'); } }
    else if (isKara){ s -= 5; tags.push('伴奏'); }
    if (NOT_ORIGINAL.test(rawTitle)){
      if (wantsVariant){
        if (allTokHit || mostTokHit || explicitVariant || artHit) s += 2;
      } else {
        s -= exact ? 1 : 4;
        if (!exact) tags.push('現場/翻唱');
      }
    }
    if (exact){ s += 5; tags.push('歌詞對得上'); } else if (dd <= 3){ s += 2; tags.push('歌詞大致對得上'); } else if (dd < 99) tags.push('長度差 '+Math.round(dd)+' 秒');
    if (!kara && /official|官方|lyric|歌詞|歌词|audio|動態|完整版/i.test(rawTitle)) s += 1;
    if (v.has_melody && !kara && (artHit || na.length < 2)){
      if (!multiWord || allTokHit) s += 4;
      tags.unshift('✓ 有標準音');
    }   // 已經抓好標準音的版本：多詞精準搜尋時不讓別的版本壓過全詞命中結果
    if (/music video|\bmv\b/i.test(rawTitle)) s -= 1;
    return {...v, score:s, tags, exact, exactQueryHit: !!allTokHit, mode};
  }).sort((a,b)=>b.score-a.score);
}
function openPop(msg){
  const p = $('pop'); p.textContent = '';
  const r = $('search').getBoundingClientRect(), kv = $('kVer').getBoundingClientRect(), anchor = r.width ? r : kv;
  if (narrow()){
    p.style.left = '8px'; p.style.right = '8px';
    p.style.top = Math.max(8, Math.min(anchor.bottom + 6, Math.round(window.innerHeight * 0.35))) + 'px';
  } else {
    p.style.right = '';
    p.style.left = Math.max(8, Math.min(anchor.left, window.innerWidth - Math.min(640, window.innerWidth - 16) - 8))+'px';
    p.style.top = (anchor.bottom + 6)+'px';
  }
  if (msg) p.appendChild(el('div','small', msg));
  // E2：第一列固定是「現在用的」；有標準音的版本排前面；標籤放在標題前面自己一行（標題長也不會被吃掉）
  const curHas = !!(ktv.melody && !needsMelody()), same = !!(ktv.videoId && ktv.song && norm(ktv.searchSong || ktv.song) === norm(ktv.song));   // 換的是同一首的版本
  const row = (v, tags, onPick, cur) => {
    const b = el('button', 'ri' + (cur ? ' cur' : ''));
    b.type = 'button';
    if (v && v.id){
      const cov = document.createElement('img');
      cov.className = 'riCov'; cov.alt = ''; cov.loading = 'lazy'; cov.decoding = 'async';
      cov.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(v.id) + '/mqdefault.jpg';
      cov.onerror = () => { cov.style.visibility = 'hidden'; };
      b.appendChild(cov);
    }
    const main = el('span', 'riMain');
    main.appendChild(el('span', 't', v.title || '（現在這個影片）'));
    const metaTxt = [v.channel || '', v.duration ? mmss(v.duration) : ''].filter(Boolean).join(' · ');
    if (metaTxt) main.appendChild(el('span', 'riMeta', metaTxt));
    b.appendChild(main);
    const tg = el('span', 'tags');
    for (const [t, cls] of tags) tg.appendChild(el('span', 'tag' + (cls ? ' ' + cls : ''), t));
    if (tg.childElementCount) b.appendChild(tg);
    b.onclick = onPick; p.appendChild(b);
  };
  if (same){
    const cv = ktv.results.find(v => v.id === ktv.videoId) || {id: ktv.videoId, title: ktv.vtitle, duration: ktv.videoDur};
    row(cv, [['現在用的', 'cur']].concat(curHas ? [['✓ 有標準音', 'rec']] : []), () => closeFloats(), true);
  }
  const list = ktv.results.filter(v => v.id !== ktv.videoId).map((v, k) => ({v, k}))
    .sort((a, b) => {
      const ea = a.v.exactQueryHit ? 1 : 0, eb = b.v.exactQueryHit ? 1 : 0;
      if (eb !== ea) return eb - ea;
      const sa = +a.v.score || 0, sb = +b.v.score || 0;
      if (Math.abs(sb - sa) > 2) return sb - sa;
      const ma = a.v.has_melody ? 1 : 0, mb = b.v.has_melody ? 1 : 0;
      if (mb !== ma) return mb - ma;
      return a.k - b.k;
    });
  for (const {v, k} of list){
    const tags = [];
    if (k === 0 && v.score > 0) tags.push(['推薦', 'rec']);
    for (const tg of v.tags) tags.push([tg, /有標準音/.test(tg) ? 'rec' : (/現場|有人聲|長度差|合輯/.test(tg) ? 'warn' : '')]);
    row(v, tags, () => {
      const ask = isExtFriend() ? '這個版本還沒有標準音，換過去後按「開始唱」才會自動重新抓，大約 1 分鐘。要換嗎？' : '這個版本還沒有標準音，換過去會自動重新抓，大約 1 分鐘（這段時間可以先練）。要換嗎？';
      if (same && curHas && v.mode !== 'kara' && !v.has_melody && !confirm(ask)) return;
      $('pop').hidden = true; pickVersion(v, v.mode, { manualPick: true });
    });
  }
  if (!ktv.results.length) p.appendChild(el('div', 'small', '（還沒搜尋：在歌名欄按 Enter 會列出其他版本）'));
  p.hidden = false;
}
// 使用者正在頂部搜尋框打字（游標在歌名／歌手欄）：自動換歌時不要改寫、不要搶游標（12-18 評審 D20）
function searchBoxInUse(){
  const ae = document.activeElement;
  return !!(ae && (ae.id === 'kSong' || ae.id === 'kArtist'));
}
async function pickVersion(v, mode, opts){
  opts = opts || {};
  if (ktv.beginning) return;
  if (ktv.rec && typeof saveTakeInBackgroundIfRec === 'function') saveTakeInBackgroundIfRec();
  if (ui.other && !opts.keepView) closeOther();
  if (ui.state === 'drill') exitDrill();
  stopPlayback(); stopTracks(cancelQuick()); demoReset();
  if (typeof stopMvPreview === 'function') stopMvPreview();
  const my = ++ktv.loadSeq;
  const mySeq = ktv._loadSeq = (ktv._loadSeq || 0) + 1;
  const myVid = v.id;
  const isAlive = () => my === ktv.loadSeq && mySeq === ktv._loadSeq && myVid === ktv.videoId;
  ktv.loading = true;
  if (!opts.autoFallback){ ktv.ytAutoTry = 0; ktv.ytAutoSeq++; }
  hideYtAltBox();
  let song0 = ktv.searchSong || ktv.song; let artist = ktv.searchArtist != null ? ktv.searchArtist : ktv.artist;
  ktv.mode = mode || ktv.uiMode || ktv.mode; setVersionUI(ktv.mode);
  if (ktv.resumePos && String(ktv.resumePos.vid) !== String(v.id)) ktv.resumePos = null;
  if (typeof rememberQueueAnchor === 'function') rememberQueueAnchor(v.id);   // 臨時插播一首：記住插歌前聽到哪（播完接回去，見 08）
  ktv.song = song0; ktv.artist = artist; ktv.videoId = v.id; ktv.videoDur = v.duration || null; ktv.vtitle = v.title; ktv.vchan = v.channel || '';
  if (typeof mixResetForVideo === 'function') mixResetForVideo(v.id);
  ktv.melFail = null;   // E7（RE4 M1）：上一首「這次沒抓到」不能留到新的歌
  ktv.melBusy = false; ktv.melDlTried = null;
  ktv.lyricsRefetching = false; ktv.lyricsRefetched = false;
  ktv.userNudged = false;
  ktv.lyricsId = null; ktv.lyricsSynced = false; ktv.lyricsPending = null;
  ktv.pendingSyncOffset = null; ktv.pendingSyncOffsetVid = null; ktv.pendingSyncOffsetSeq = null;
  ktv.today = null; ktv.dmap = null; ktv.fit = null; ktv.preferFull = null; ktv.fitOut = null; if (!opts.keepRetest) ktv.retestReady = null; renderFit();
  ktv.live = null; ktv.take = null; ktv.lastOut = null; ktv.pts = []; ktv.drillLog = {}; ktv.takeSeq++;
  ktv.melody = null; ktv.melLines = null; ktv.melAny = null; ktv.pendingMelody = null; ktv.audioCached = false; ktv.pendingAutoSync = null; ktv.syncBusy = false; ktv.hold = null; ktv.seeking = null; ktv.pin = null; ui.pendingVerdict = null; ui.melCardDismissed = null;
  // 自動換歌（播完接下一首、影片不能嵌入自動換版本）時使用者正在搜尋框打字：不搶走游標、不收搜尋框、不改寫他打的字（12-18 評審 D20）
  const keepSearch = !!((opts.auto || opts.autoFallback) && searchBoxInUse());
  if (!keepSearch){
    const ae = document.activeElement; if (ae && (ae.id === 'kSong' || ae.id === 'kArtist')) ae.blur();   // so Space reaches the page
    if (typeof setSearchOpen === 'function') setSearchOpen(false);
  }
  loadVideo(v.id);
  updCdDeck(v.id);
  if (typeof syncPlPlayingRow === 'function') syncPlPlayingRow(v.id);
  ensureFavLoaded();
  if (ktv.server && typeof mixCheckStems === 'function'){
    setTimeout(() => { if (isAlive()){ mixCheckStems(v.id, true); mixCheckAi(v.id, true); } }, 220);
  }
  // 若由背景自動連播／歌單切歌帶 keepView 且目前停在首頁或其他分頁，不強拉進練唱頁
  const stayHere = !!(opts.keepView && (ui.state === 'empty' || ui.other));
  ktv.lyFetchT = performance.now();   // 歌詞還在抓：畫面寫「歌詞載入中…」，不先寫「沒有同步歌詞」（lyLoadingNow）
  setLyrics([], null, null);
  if (!stayHere){ setState('ready'); placeLyView(); renderTitle(); }
  else {
    if (ui.other) setState('ready');   // ui.other=true 時 setState 只更新狀態不切畫面，確保左欄黑膠 CD 與歌曲資訊正常顯示
    updCdDeck(v.id);
    renderTitle();
    if (typeof syncMiniDock === 'function') syncMiniDock();
    if (ui.state === 'empty' && !ui.other && typeof renderHomeGrid === 'function'){
      requestAnimationFrame(() => { if (isAlive() && ui.state === 'empty' && !ui.other) renderHomeGrid(); });
    }
  }
  if (typeof DesktopMiniMod !== 'undefined' && DesktopMiniMod.isOpen()) DesktopMiniMod.syncState(true);
  if (dlOpen && typeof syncDesktopLyrics === 'function') syncDesktopLyrics(true);
  if (!opts.autoFallback && !stayHere) toast('載入歌詞中…', 2500);
  // 快速連切歌時等 100ms 防抖，只讓最後一次選中的歌曲去抓歌詞與標準音，零無效頻寬競爭
  await new Promise(res => setTimeout(res, 100));
  if (!isAlive()) return;
  let song = await canonSong(song0); if (!isAlive()) return;
  ktv.song = song; if (song !== song0 && !stayHere && !(keepSearch && searchBoxInUse())) $('kSong').value = song;
  // 先抓逐字歌詞並完成歌名／歌手清洗與 lyricsId 鎖定，再查標準音（杜絕並行搶跑塞進別支影片的錯標準音）
  const isBgmNow = isBgmTrack(song0, artist, (v.title||'')+' '+(v.channel||''));
  let wl = isBgmNow ? null : await fetchWordLyrics(song0, artist, v.duration, (v.title||'')+' '+(v.channel||''), v.id); if (!isAlive()) return;
  if (!isBgmNow && !wl && ktv.searchWl && ktv.searchSong === song0) wl = ktv.searchWl;
  // 換成另一個歌名（小幫手拆開的、lrclib 的、影片標題的）：歌名欄／歌手欄、ktv.song 都跟著改（紀錄、最近唱過、標準音都用同一個名字）
  const useName = async (s2, a2) => {
    song0 = s2; ktv.searchSong = s2; ktv.searchWl = null; ktv.searchLrc = null;
    const typing = keepSearch && searchBoxInUse();
    if (a2 && !String(artist || '').trim()){ artist = a2; ktv.searchArtist = a2; if (!typing) $('kArtist').value = a2; }
    song = await canonSong(s2); if (!isAlive()) return;
    ktv.song = song; ktv.artist = artist; if (!stayHere && !(keepSearch && searchBoxInUse())) $('kSong').value = song;
  };
  if (wl && wl.split && wl.split.song && norm(wl.split.song) !== norm(song0)){ await useName(wl.split.song, wl.split.artist); if (!isAlive()) return; }
  // 歌手欄是猜的（影片頻道、歌單欄位，例如〈特別的人〉寫成「大寶」）而小幫手認定原唱是別人（記住的原唱／標準音用的版本）：
  // 換成小幫手認定的原唱，之後抓標準音（/api/melody_dl）、紀錄都用正確的歌手（防單字垃圾歌手如 "a" 或時長差 >12s 的同名異曲誤蓋原歌手）
  const _fbArtistSafe = !!(wl && wl.artist && String(wl.artist).trim().length >= 2 && !(wl.artist_fallback && v.duration && wl.duration && Math.abs(wl.duration - v.duration) > 12));
  if (_fbArtistSafe && (wl.artist_fallback || (!String(artist || '').trim() && (wl.artist_how === 'lock' || wl.artist_how === 'melody'))) && norm(wl.artist) !== norm(artist || '')){
    artist = String(wl.artist); ktv.artist = artist; ktv.searchArtist = artist;
    if (!stayHere && !(keepSearch && searchBoxInUse())) $('kArtist').value = artist;
    renderTitle();
  }
  let lrc = (!isBgmNow && ktv.searchSong === song0 && ktv.searchLrc) ? ktv.searchLrc : null;
  if (!isBgmNow && !wl && !(lrc && lrc.length)){ lrc = lrcFor(await fetchLRC(song0, artist), song0, v.duration, artist); if (!isAlive()) return; }
  if (!isBgmNow && !wl){
    // 安全網：只拿到整句歌詞（或完全沒有）就放棄的話，逐字變色和標準音都不會有。換幾種寫法再要一次逐字：
    // (1) 對得上的 lrclib 歌詞的歌名＋歌手（長度最接近這個影片的優先）；(2) 影片標題裡的歌名（例如選到「周杰倫專輯」這種不是歌名的字）
    const hint = (v.title||'')+' '+(v.channel||''), tried = new Set([norm(song0)+'|'+norm(artist)]), cands = [];
    const normArt = norm(artist || ''), normCh = norm(v.channel || ''), normSong0 = norm(song0 || '');
    const isSameAsArtist = c => {
      const nc = norm(c || '');
      if (!nc) return true;
      if (normArt && nc === normArt) return true;
      if (normCh && nc === normCh) return true;
      return false;
    };
    const syn = (lrc || []).filter(x => x.syncedLyrics).sort((p, q) => Math.abs((p.duration||0)-(v.duration||0)) - Math.abs((q.duration||0)-(v.duration||0)));
    for (const x of syn.slice(0, 2)){
      const lt0 = lrcTitle(x);
      if (!isSameAsArtist(lt0)) cands.push([lt0, x.artistName || '']);
    }
    const fromTitle = await titleSongs(v); if (!isAlive()) return;
    for (const c of fromTitle){
      if (!isSameAsArtist(c)) cands.push([c, '']);
    }
    let n = 0;
    for (const [c, a] of cands){
      const useA = String(artist || '').trim() || a, key = norm(c)+'|'+norm(useA);
      if (!c || tried.has(key) || n >= 4) continue; tried.add(key); n++;
      const w2 = await fetchWordLyrics(c, useA, v.duration, hint, v.id); if (!isAlive()) return;
      if (w2){
        // 若是無歌手備援且原歌名已明確，禁止以毫不相干的候選標題覆蓋歌名或硬套別首歌的歌詞（如「因為單身的緣故（鳥屎）」誤變歌名「鳥屎」）
        const nc = norm(c);
        const titleRel = !normSong0 || nc.includes(normSong0) || normSong0.includes(nc);
        if (w2.artist_fallback && !titleRel) continue;
        wl = w2; const sp = w2.split;
        const nextTitle = (sp && sp.song) ? sp.song : c;
        if (!normSong0 || norm(nextTitle).includes(normSong0) || normSong0.includes(norm(nextTitle))){
          await useName(nextTitle, sp && sp.artist ? sp.artist : (w2.artist || a)); if (!isAlive()) return;
        }
        break;
      }
    }
  }
  // 避開加長劇情版 MV：拿到歌詞參考時長後，若目前自動選到的影片比歌詞長超過 75 秒，改選候選裡時長吻合（<= 45 秒）的原唱／歌詞版
  if (!opts.manualPick && !opts.avoidedLongMv && !opts.autoFallback && v.duration && ktv.results && ktv.results.length > 1){
    let lrcDur = (wl && +wl.duration > 0) ? +wl.duration : 0;
    if (!lrcDur && lrc && lrc.length){
      const dlist = lrc.filter(x => x && x.syncedLyrics && +x.duration >= 60 && +x.duration <= 600).map(x => +x.duration).sort((a, b) => a - b);
      if (dlist.length) lrcDur = dlist[Math.floor(dlist.length / 2)];
    }
    const better = pickBetterDurationAlt(v, ktv.results, lrcDur, ktv.mode, ktv.badYtIds);
    if (better){
      ktv.searchWl = wl || ktv.searchWl;
      ktv.searchLrc = lrc || ktv.searchLrc;
      toast('偵測到加長劇情版 MV，已自動改選原曲長度版本…', 2800);
      return pickVersion(better, better.mode || ktv.mode, Object.assign({}, opts, { avoidedLongMv: true }));
    }
  }
  let src = '', diff = null;
  ktv.lyFetchT = 0;   // 抓完了（有或沒有）：下面的 setLyrics 重畫時照實寫
  ktv.lyricsId = wl && wl.id != null ? wl.id : null; ktv.lyricsSynced = !!(wl && wl.synced); ktv.lyricsPending = null; ktv.pendingSyncOffset = null; ktv.pendingSyncOffsetVid = null; ktv.pendingSyncOffsetSeq = null;
  if (wl){ setLyrics(wl.lines.map(l=>l.text), wl.lines.map(l=>l.t), wl.lines.map(l=>l.words)); setLineMeta(wl); src = 'word'; diff = v.duration && wl.duration ? Math.abs(wl.duration - v.duration) : null; }
  else if (lrc && lrc.length){
    const synced = lrc.filter(x => x.syncedLyrics);
    const chosen = synced.length ? synced.slice().sort((a,b)=>Math.abs((a.duration||0)-(v.duration||0)) - Math.abs((b.duration||0)-(v.duration||0)))[0] : null;
    if (chosen){ const p = parseLRC(chosen.syncedLyrics); setLyrics(p.map(q=>q.text), p.map(q=>q.t), null); src = 'line'; diff = v.duration ? Math.abs(chosen.duration - v.duration) : null; }
    else { setLyrics(cleanLyrics(lrc[0].plainLyrics||'').split('\n').filter(Boolean), null, null); src = 'plain'; }
  } else setLyrics([], null, null);
  // 歌詞與正確歌名／歌手／lyricsId 皆就緒後才查標準音，杜絕搶跑塞錯別支影片的標準音
  await loadMelody(); if (!isAlive()) return;
  const k = SONG_KEYS[norm(song)], mk = ktv.melody && Number.isInteger(ktv.melody.key) && ktv.melody.key >= 0 && ktv.melody.key < 12 ? ktv.melody.key : null;
  if (k != null) setKey(k, false); else if (mk != null) setKey(mk, false); else setKey(null, true);
  const rg = SONG_RANGES[norm(song)] || [48, 69]; ktv.laneLo = rg[0]; ktv.laneHi = rg[1]; ktv.laneView = null;
  // 校正後的歌詞（server 用原唱人聲逐句對過）跟原本的時間不同，手動調整分開記
  ktv.offKey = (wl && wl.synced ? 'sing-off2:' : 'sing-off:') + v.id;
  ktv.offset = +sget(ktv.offKey, 0) || 0; ktv.lenDiff = diff || 0; renderOffset();
  if (wl && sget(ktv.offKey, null) == null) ktv.pendingAutoSync = {v, my, mySeq, myVid, song0: song, artist};
  const n = ktv.lines.length;
  // 精簡進歌提示：正常載入直接隱藏載入中橫幅，只在無時間軸或找不到歌詞時給極短提示
  if (src === 'plain') toast('歌詞無時間軸，唱完停一下會換句', 1800);
  else if (!n) toast('找不到歌詞，可在 ⋯ 自己貼歌詞', 1800);
  else { clearTimeout(toastT); $('toast').hidden = true; }
  // 同一首歌只留一筆：以前「中國話 she」這種歌名混歌手的舊紀錄也一起換掉
  if (!opts.noRecent) rememberRecent();   // RE2 M2：只是「看這次」舊紀錄不排到「繼續練」
  ktv.session = sget('sing-session:'+norm(song), null);
  if (!ktv.session || ktv.session.d !== today) ktv.session = {d: today, step: 1, takes: 0, drilled: 0, learned: 0, learnedLines: [], firstLive: null};
  saveSession();
  saveTabCur();
  buildMap(); renderLadder(); renderTitle();
  loadHistory();
  ktv.loading = false;
  if ((!stayHere || ui.other) && ui.state !== 'review' && !ktv.viewing) setState('ready');
  if (stayHere){
    updCdDeck(v.id);
    if (typeof syncSongMetaUI === 'function') syncSongMetaUI();
    if (typeof syncMiniDock === 'function') syncMiniDock();
    // 首頁：「繼續〈…〉」換成剛點的這首；搜尋框不留歌名（不像搜過一樣）
    if (ui.state === 'empty' && !ui.other){
      if (typeof renderRecent === 'function' && !opts.noRecent) renderRecent();
      const ks = $('kSong'); if (ks && document.activeElement !== ks){ ks.value = ''; if (typeof sugSyncClearBtn === 'function') sugSyncClearBtn(); }
    }
  }
  loadTeachData(my);
  if (isAlive() && !deferAutoSync() && ktv.pendingAutoSync && ktv.pendingAutoSync.my === my && ktv.pendingAutoSync.mySeq === mySeq){
    const pas = ktv.pendingAutoSync; ktv.pendingAutoSync = null;
    autoSync(pas.v, pas.my, pas.song0, pas.artist, pas.mySeq);
  }
  if (isAlive() && !deferMelodyDownload()) autoMelody();   // 沒有標準音或是舊版：自動下載原唱聲音、在背景抓（不用等唱完）   // refresh the capture hint and the no-reference chip
  if (!noKeys() && !sget('sing-keyhint', false)){ sset('sing-keyhint', true); setTimeout(()=>toast('快捷鍵：空白鍵＝主按鈕、Esc＝結束／返回、← →＝上一句／下一句、L＝聽原唱、M＝聽我的', 9000), 7500); }
}
function currentTabView(){
  if (ui.other){
    if ($('plView') && !$('plView').hidden) return 'pl';
    if ($('histView') && !$('histView').hidden) return 'hist';
    if ($('mvListView') && !$('mvListView').hidden) return 'mv';
    return 'other';
  }
  if (ui.state === 'empty') return 'home';
  if (typeof isListenActive === 'function' && isListenActive()) return 'listen';
  return 'sing';
}
function saveTabCur(extra){
  try {
    const view = currentTabView();
    const plCat = (typeof pl !== 'undefined' && pl && pl.list) ? String(pl.list) : String(ui.plCatFilter || '');
    const listenTab = ui.listenTab || 'lyrics';
    let existing = null;
    try { const raw = sessionStorage.getItem(UK('sing-tab-cur')); existing = raw ? JSON.parse(raw) : null; } catch(e){}
    if (!ktv.song || !ktv.videoId){
      // 尚未完成開機還原前被 pagehide／F5 觸發：絕不覆蓋原本存好的歌曲狀態，避免連按 F5 掉進空畫面
      const hasOldSong = !!(existing && existing.song && existing.v && existing.v.id);
      if (!extra && hasOldSong && (!existing.savedAt || Date.now() - Number(existing.savedAt) < 600000)) return;
      const base = (hasOldSong && extra && extra.view)
        ? Object.assign({}, existing, { view, plCat, listenTab, savedAt: Date.now() }, extra)
        : Object.assign({ view, plCat, listenTab, savedAt: Date.now() }, extra || {});
      sessionStorage.setItem(UK('sing-tab-cur'), JSON.stringify(base));
      return;
    }
    const gtrSt = window.__singChords && window.__singChords.state;
    const gtrOpen = !!(gtrSt && (view === 'listen' ? gtrSt.openListen : (view === 'sing' ? gtrSt.openSing : false)));
    const sameVid = !!(existing && existing.v && String(existing.v.id) === String(ktv.videoId));
    const hasResume = !!(ktv.resumePos && String(ktv.resumePos.vid) === String(ktv.videoId));
    const tNow = typeof ytTime === 'function' ? ytTime() : null;
    let pos = 0;
    if (tNow != null && isFinite(tNow) && tNow > 0.5) pos = Math.round(tNow * 10) / 10;
    else if (hasResume) pos = Number(ktv.resumePos.t) || 0;
    else if (sameVid && ktv.loading && typeof existing.pos === 'number') pos = existing.pos;
    let playing = typeof pipIsPlaying === 'function' ? pipIsPlaying() : !!(ktv.playing || ktv.ytStateCode === 1);
    if (hasResume && !playing && ktv.resumePos.play) playing = true;
    const exploreQueue = (ui.quickQueue && (ui.quickQueue.source === 'explore' || ui.quickQueue.source === 'unheard_hot') && Array.isArray(ui.quickQueue.items) && ui.quickQueue.items.length)
      ? {
          exploreCat: ui.quickQueue.exploreCat || ui.lmExploreCat || 'mix_all',
          isBgm: !!ui.quickQueue.isBgm,
          label: ui.quickQueue.label || '探索',
          items: ui.quickQueue.items.slice(0, 80),
        }
      : null;
    const listenNavHist = (typeof listenNavHistory !== 'undefined' && Array.isArray(listenNavHistory) && listenNavHistory.length)
      ? listenNavHistory.slice(-15)
      : null;
    const payload = Object.assign({
      song: ktv.song,
      artist: ktv.artist || '',
      mode: ktv.mode || 'orig',
      v: { id: ktv.videoId, title: ktv.vtitle || '', duration: ktv.videoDur || null, channel: ktv.vchan || '' },
      pos,
      playing,
      listen: view === 'listen',
      view,
      plCat,
      listenTab,
      listenSingTab: !!ui.listenSingTab,
      gtrOpen,
      exploreQueue,
      listenNavHist,
      savedAt: Date.now()
    }, extra || {});
    sessionStorage.setItem(UK('sing-tab-cur'), JSON.stringify(payload));
    // 跨分頁／重開瀏覽器也能在底部播放列一鍵從上次秒數續播（存 localStorage，不寫歌詞）
    try {
      sset('sing-last-play', {
        song: payload.song, artist: payload.artist, mode: payload.mode,
        v: payload.v, pos: payload.pos, listenTab: payload.listenTab, savedAt: payload.savedAt
      });
    } catch(_){}
  } catch(e){}
}
if (typeof window !== 'undefined'){
  window.addEventListener('pagehide', () => saveTabCur());
  window.addEventListener('beforeunload', () => saveTabCur());
  document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveTabCur();
  if (typeof PerfSched !== 'undefined') PerfSched.syncPowerClass();
});
  setInterval(() => {
    if (ktv.song && ktv.videoId && !ktv.loading && (ktv.playing || ktv.ytStateCode === 1)) saveTabCur();
    countPlay();
  }, 2000);
}
// 同一支影片真的播滿 30 秒才算「聽過」，告訴小幫手（探索用來推類似的歌；每次載入只送一次；伴奏版不算）
const PLAY_COUNT_S = 30;
const playCount = { vid: '', sec: 0, at: 0, sent: false };
function countPlay(){
  const vid = String(ktv.videoId || ''), now = performance.now();
  if (vid !== playCount.vid) Object.assign(playCount, { vid, sec: 0, at: 0, sent: false });
  const on = !!(vid && ktv.song && !ktv.loading && ktv.mode !== 'kara' && ktv.ytStateCode !== 3 && pipIsPlaying());
  if (on && playCount.at) playCount.sec += (now - playCount.at) / 1000;
  playCount.at = on ? now : 0;
  if (playCount.sent || playCount.sec < PLAY_COUNT_S) return;
  playCount.sent = true;
  ExploreMod.sendFeedback('played', { vid, song: ktv.song, artist: ktv.artist || '' });
}
function rememberRecent(){
  const song = ktv.song, artist = ktv.artist; if (!song || !ktv.videoId) return;
  const rec = sget('sing-recent', []);
  rec.unshift({song, artist, mode: ktv.mode, v: {id: ktv.videoId, title: ktv.vtitle, duration: ktv.videoDur, channel: ktv.vchan}, d: today});
  sset('sing-recent', cleanRecent(rec, sget('sing-artists', [])).slice(0, 6));   // E8：同一首只留最新一筆（歌名混歌手、S.H.E／she 都算同一首）
  if (typeof recordPlayHistory === 'function') recordPlayHistory();
}
// ---- 最近播放紀錄（保留最近 50 首，含精確時間，供聽歌分頁／首頁封面卡／歌單「最近播放」共用）----
function loadPlayHistory(){
  let raw = sget('sing-play-history', null);
  if (!Array.isArray(raw) || !raw.length){
    const seed = loadRecent();
    if (seed.length){
      raw = seed.map((r, i) => ({
        vid: r.v && r.v.id ? String(r.v.id) : '',
        song: r.song || '',
        artist: r.artist || '',
        mode: r.mode || 'orig',
        dur: (r.v && r.v.duration) || null,
        v: r.v || null,
        d: r.d || today,
        ts: Date.now() - (i + 1) * 60000
      })).filter(x => x.vid && x.song);
      if (raw.length) sset('sing-play-history', raw);
    } else {
      raw = [];
    }
  }
  return raw.filter(x => x && x.vid && x.song);
}
function recordPlayHistory(){
  const song = ktv.song, vid = String(ktv.videoId || '').trim();
  if (!song || !vid) return;
  const artist = ktv.artist || '';
  const list = loadPlayHistory().filter(x => String(x.vid) !== vid);
  list.unshift({
    vid, song, artist,
    mode: ktv.mode || 'orig',
    dur: ktv.videoDur || ytDur() || null,
    v: {id: vid, title: ktv.vtitle || song, duration: ktv.videoDur || ytDur() || null, channel: ktv.vchan || artist},
    d: today,
    ts: Date.now()
  });
  sset('sing-play-history', list.slice(0, 50));
  if (typeof renderListenRecent === 'function') renderListenRecent();
}
function removePlayHistoryItem(vid, song){
  const v = String(vid || '').trim();
  const ns = song ? recentNorm(song) : '';
  if (!v && !ns) return;
  const hist = loadPlayHistory().filter(x => {
    const xv = String(x.vid || (x.v && x.v.id) || '').trim();
    if (v && xv === v) return false;
    if (!v && ns && recentNorm(x.song) === ns) return false;
    return true;
  });
  sset('sing-play-history', hist);
  if (v) ExploreMod.sendFeedback('forget', { vid: v });
  const rec = loadRecent().filter(x => {
    const xv = String((x.v && x.v.id) || '').trim();
    if (v && xv === v) return false;
    if (!v && ns && recentNorm(x.song) === ns) return false;
    return true;
  });
  sset('sing-recent', rec);
  if (typeof renderListenRecent === 'function') renderListenRecent();
  if (ui.state === 'empty' && !ui.other && typeof renderRecent === 'function') renderRecent();
  if ($('plView') && !$('plView').hidden && typeof renderPl === 'function') renderPl();
  toast('已從最近播放移除' + (song ? '〈' + song + '〉' : ''), 1500, 'now');
}
function clearPlayHistory(){
  sset('sing-play-history', []);
  ExploreMod.sendFeedback('forget_all');
  sset('sing-recent', []);
  if (typeof renderListenRecent === 'function') renderListenRecent();
  if (ui.state === 'empty' && typeof renderRecent === 'function') renderRecent();
  if ($('plView') && !$('plView').hidden && typeof renderPl === 'function') renderPl();
  toast('已清空最近播放紀錄', 1600, 'now');
}
function fmtPlayAgo(ts, fallbackD){
  const n = Number(ts);
  if (isFinite(n) && n > 0){
    const diffSec = Math.max(0, Math.round((Date.now() - n) / 1000));
    if (diffSec < 60) return '剛剛';
    const diffMin = Math.round(diffSec / 60);
    if (diffMin < 60) return diffMin + ' 分鐘前';
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 24) return diffHr + ' 小時前';
    const d = new Date(n);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  return fallbackD ? String(fallbackD).slice(5).replace('-', '/') : '';
}
// ---- E8「最近唱過」整理（純函式）：去重、拆掉歌名後面的歌手、不是歌的不列 ----
// 比對用：全形→半形、小寫、拿掉空白和 . · ・ ' - 這類符號（S.H.E＝she）
function recentNorm(s){ return String(s || '').normalize('NFKC').toLowerCase().replace(/[\s.·・'’`\-_]+/g, ''); }
// 歌名後面混了歌手 →［歌名, 歌手］；拆不出來回 null
function recentSplit(song, artist, artists, songs){
  const s = String(song || '').trim(), m = s.match(/^(.+?)\s+(.+)$/); if (!m) return null;
  const head = m[1].trim(), tail = m[2].trim(), nt = recentNorm(tail);
  if (artist && nt === recentNorm(artist)) return [head, artist];                              // 結尾就是這筆存的歌手
  if (artists.some(a => a && recentNorm(a) === nt)) return [head, tail];                        // 結尾是已知的歌手
  if (songs.some(x => recentNorm(x) === recentNorm(head))) return [head, tail];                 // 前半段本身就是另一筆的歌名
  if (/[぀-ヿ㐀-鿿]/.test(head) && /^[a-z0-9 .&'’\-]+$/i.test(tail)) return [head, tail];   // 中日文歌名＋英文歌手（心絵 triplane）
  return null;
}
// 整理 sing-recent：只留載入過影片、有歌名、不是歌手名字／合輯的；同一首只留最新一筆（list 是新→舊）
function cleanRecent(list, knownArtists){
  const raw = (Array.isArray(list) ? list : []).filter(r => r && typeof r === 'object' && r.song && String(r.song).trim() && r.v && r.v.id);
  const artists = [...(knownArtists || []), ...raw.map(r => r.artist).filter(Boolean)];
  const songs = raw.map(r => String(r.song).trim());
  const artistKeys = new Set(artists.map(recentNorm).filter(Boolean));
  const comp = r => { const v = r.v || {}, d = +v.duration || 0;
    return d > 720 || (d > 420 && /\d+\s*首|精選|精选|合輯|合辑|串燒|串烧|playlist|歌單|歌单/i.test(v.title || '')); };
  const seen = new Set(), out = [];
  for (const r of raw){
    let song = String(r.song).trim(), artist = String(r.artist || '').trim();
    const sp = recentSplit(song, artist, artists, songs.filter(x => x !== song));
    if (sp){ song = sp[0]; if (!artist) artist = sp[1]; }
    const k = recentNorm(song);
    if (!k || artistKeys.has(k) || comp(r) || seen.has(k)) continue;   // 歌手名字（周杰倫）、合輯影片、重複的都不列
    seen.add(k); out.push(Object.assign({}, r, {song, artist}));
  }
  return out;
}
// 讀「最近唱過」：讀時就清掉舊的髒資料並寫回
function loadRecent(){
  const raw = sget('sing-recent', []), rec = cleanRecent(raw, sget('sing-artists', []));
  if (JSON.stringify(rec) !== JSON.stringify(raw)) sset('sing-recent', rec.slice(0, 6));
  return rec;
}
function saveSession(){ if (ktv.song && ktv.session) sset('sing-session:'+norm(ktv.song), ktv.session); }
function sanitizeWordTimings(words){
  // 根治強制對齊（full_fa）偶發將句尾 1–3 字吸進後方 5–70 秒間奏尾端的通用問題（如〈我落淚．情緒零碎〉）
  if (!Array.isArray(words)) return words;
  return words.map(lineW => {
    if (!Array.isArray(lineW) || lineW.length < 3) return lineW;
    const steps = [];
    for (let i = 0; i < lineW.length - 1; i++){
      const g = Number(lineW[i + 1][0]) - Number(lineW[i][0]);
      if (isFinite(g) && g > 0.04 && g < 3.0) steps.push(g);
    }
    if (!steps.length) return lineW;
    steps.sort((a, b) => a - b);
    const med = Math.max(0.24, Math.min(0.85, steps[steps.length >> 1]));
    const gapThr = Math.max(4.0, med * 6.5);
    let cutAt = -1;
    for (let i = 0; i < lineW.length - 1; i++){
      const g = Number(lineW[i + 1][0]) - Number(lineW[i][0]);
      if (g > gapThr){ cutAt = i; break; }
    }
    if (cutAt < 0) return lineW;
    const out = lineW.map(w => Array.isArray(w) ? w.slice() : w);
    const prevD = Math.min(Number(out[cutAt][1]) || med, Math.max(0.65, med * 2.2));
    out[cutAt][1] = +prevD.toFixed(3);
    let curT = Number(out[cutAt][0]) + prevD;
    for (let j = cutAt + 1; j < out.length; j++){
      const origD = Number(out[j][1]) || med;
      const d = Math.max(0.28, Math.min(1.2, origD, med * 1.6));
      out[j][0] = +curT.toFixed(3);
      out[j][1] = +d.toFixed(3);
      curT += d;
    }
    return out;
  });
}
function setLyrics(lines, times, words){
  ktv.lines = lines; ktv.times = times && times.length===lines.length ? times.slice() : null;
  if (ktv.times) for (let i = 1; i < ktv.times.length; i++) if (ktv.times[i] < ktv.times[i-1]) ktv.times[i] = ktv.times[i-1];   // 保證由小到大（lastLE 靠這個）：逐句校正偶爾會讓相鄰兩句前後顛倒
  ktv.words = ktv.times && words && words.length===lines.length ? sanitizeWordTimings(words) : null;
  ktv.i = ktv.times ? -1 : (lines.length ? 0 : -1); ktv.sing = -1;
  ktv.lineRel = null; ktv.lineSil = null; ktv.syncInfo = null;   // 對時可信度：setLineMeta 再填
  lyTrustSet(null);   // 頁面自己拿的整句歌詞（lrclib、沒逐字）＝不可信；小幫手的歌詞由 setLineMeta 換成 sync_ok
  ktv.lyLoop = {set: new Set(), locked: false, lastJump: 0, segIdx: 0};
  resetStats(); buildList(); renderKtv(); renderSyncWarn(); placeLyView();
  if (typeof renderListenLyrics === 'function') renderListenLyrics();
  syncLyFullUI();
}
// E2：小幫手 /api/lyrics 的對時可信度（A2）：每句 reliable（0＝時間可能不準）、silent（這個影片多半沒唱這句）、整首 sync.score
function setLineMeta(wl){
  const L = wl && Array.isArray(wl.lines) && wl.lines.length === ktv.lines.length ? wl.lines : null;
  const known = !(wl && wl.sync && (wl.sync.reliable_known === false || wl.sync.score == null));   // 舊對時檔＝「不知道」：不標不準、也不整首提示
  ktv.lineRel = L && ktv.times && known ? L.map(l => l && l.reliable === 0 ? 0 : 1) : null;
  ktv.lineSil = L && ktv.times ? L.map(l => !!(l && l.silent)) : null;
  ktv.syncInfo = wl && wl.sync && typeof wl.sync === 'object' ? wl.sync : null;
  lyTrustSet(wl);
  resetStats(); buildList(); renderKtv(); renderSyncWarn(); placeLyView();
  if (typeof renderListenLyrics === 'function') renderListenLyrics();
  syncLyFullUI();
}
// ===== 全部歌詞模式（歌詞時間不可信時）=====
// 小幫手 /api/lyrics 回 sync_ok=false（有人回報這份歌詞對不上還沒處理、對時檔過期或不可信、只有整句時間、
// 還沒對過時間而影片跟歌詞長度差 ≥3 秒…，原因在 sync_why）或頁面自己拿到的是沒逐字的整句歌詞：
// 歌詞區不跟著時間跑（不逐字變色、不亮目前這句、不自動捲動），整首照樣亮度顯示、可以捲。
// 「全部歌詞／跟唱」切換每首歌記住（sing-lyfull:<歌名>，sget 會加使用者前綴）。音高判斷完全不受影響（照樣用歌詞時間對標準音）。
const LY_TRUST_LINE_ONLY = {ok: false, reason: 'line_only', why: ['只有整句的時間，還沒用原唱對過']};
function lyTrustSet(wl){
  const t = wl && typeof wl.sync_ok === 'boolean'
    ? {ok: wl.sync_ok, reason: String(wl.sync_reason || ''), why: Array.isArray(wl.sync_why) ? wl.sync_why.map(String) : []}
    : (ktv.times && !ktv.words ? LY_TRUST_LINE_ONLY : null);
  ktv.lyTrust = t;
  lyFullRecalc();
  ktv.lyBarOn = lyFullTimed() && (!!(t && t.ok === false) || lyFullPref() === 'full');   // 這首要不要有那一行提示（換歌才變，切換時不跑位）
}
function lyFullKey(){ return 'sing-lyfull:' + norm(ktv.song || ''); }
function lyFullPref(){ const p = ktv.song ? sget(lyFullKey(), null) : null; return p === 'full' || p === 'follow' ? p : null; }
function lyFullTimed(){ return !!(ktv.times && !ktv.solo && ktv.lines && ktv.lines.length); }
function lyFullRecalc(){
  const p = lyFullPref();
  ktv.lyFullOn = lyFullTimed() && (p === 'full' || (p !== 'follow' && !!(ktv.lyTrust && ktv.lyTrust.ok === false)));
  return ktv.lyFullOn;
}
// 每一格都會問（逐字變色、換句、捲動）：只讀記住的結果，狀態改變時才 lyFullRecalc
function lyFull(){ return !!ktv.lyFullOn && lyFullTimed(); }
const _lyFullBars = {};
function makeLyFullBar(id){
  let b = $(id) || _lyFullBars[id];   // 聽歌模式重畫歌詞會清空容器：同一個元件拿回來用
  if (b) return b;
  b = el('div', 'lyFullBar'); b.id = id; b.hidden = true;
  const tx = el('span', 'lfTxt');
  const seg = el('div', 'lfSeg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', '歌詞顯示方式');
  const mk = (m, txt, tip) => { const x = el('button', 'lfBtn', txt); x.type = 'button'; x.dataset.m = m; x.title = tip; x.setAttribute('aria-pressed', 'false'); x.onclick = e => { e.stopPropagation(); setLyFullPref(m); }; return x; };
  seg.append(mk('full', '全部歌詞', '整首歌詞一次列出來，不跟著時間跑'), mk('follow', '跟唱', '照時間逐字變色、自動捲到現在這句'));
  b.append(tx, seg);
  _lyFullBars[id] = b;
  return b;
}
// 左欄（電腦）／播放條下（手機）的提示列永遠緊貼在 #lyView 上面（#lyView 會被搬來搬去）
// 手機全部歌詞模式：整首歌詞改用音高條下面的大框（#lyBigList），提示列跟著貼在大框上面
function lyBigMob(){ const a = $('app'); return !!(a && !ui.listenSingTab && a.classList.contains('lyBarMode') && window.matchMedia && window.matchMedia('(max-width:700px)').matches); }
function placeLyFullBar(){
  const b = makeLyFullBar('lyFullBar');
  const big = $('lyBigList'), lv = $('lyView');
  const anchor = lyBigMob() && big && big.parentNode ? big : lv;
  if (!anchor || !anchor.parentNode) return;
  if (b.parentNode !== anchor.parentNode || b.nextSibling !== anchor) anchor.parentNode.insertBefore(b, anchor);
}
// 12-18 想學唱歌的人（複評）：手機全部歌詞模式，音高條下面一塊空白、整首歌詞在播放條下面，要往下捲半個畫面才看得到。
// 改成：大框直接接在音高條下面，高度補滿到畫面底（底部播放條上面）。只在換歌／換狀態／轉向時算，唱歌中不動
function fitBigList(){
  const v = $('lyBigList'); if (!v) return;
  const on = lyBigMob() && !ui.other && (ui.state === 'ready' || ui.state === 'singing') && !v.closest('#lmSingHost');
  if (!on){ if (v.style.getPropertyValue('--lyBigH')) v.style.removeProperty('--lyBigH'); return; }
  const r = v.getBoundingClientRect(); if (!r.height) return;
  // 以「音高條那張卡（含開始／結束鈕那排）捲到畫面最上面」為準：那時音高條＋整首歌詞剛好一個畫面，唱歌中不用上下捲
  const stage = $('stripRow'), sr = stage && !stage.hidden ? stage.getBoundingClientRect() : null;
  let top;
  if (sr && sr.height && sr.top < r.top) top = r.top - sr.top;
  else {
    top = r.top + (window.scrollY || 0);   // 沒有音高條卡：用捲到最上面時大框的上緣
    for (let p = v.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) top += p.scrollTop || 0;
  }
  let bottom = window.innerHeight;
  const dock = $('miniDock');
  if (dock && !dock.hidden && dock.offsetParent !== null && getComputedStyle(dock).position === 'fixed'){
    const dr = dock.getBoundingClientRect(); if (dr.height && dr.top > window.innerHeight / 2) bottom = Math.min(bottom, dr.top);
  }
  const h = Math.max(160, Math.round(bottom - top - 8));
  const old = parseFloat(v.style.getPropertyValue('--lyBigH')) || 0;
  if (Math.abs(old - h) >= 2) v.style.setProperty('--lyBigH', h + 'px');
}
function renderLyFullBars(){
  const on = !!ktv.lyBarOn && lyFullTimed(), full = lyFull(), tr = ktv.lyTrust;
  const txt = full ? (tr && tr.ok === false ? '歌詞時間不準，先顯示全部' : '已改成顯示全部歌詞') : '歌詞時間可能不準，僅供參考';
  const tip = (tr && tr.why && tr.why.length ? tr.why.join('；') : txt);
  for (const id of ['lyFullBar', 'lmFullBar']){
    const b = $(id); if (!b) continue;
    if (b.hidden !== !on) b.hidden = !on;
    if (!on) continue;
    const t = b.querySelector('.lfTxt'); if (t){ if (t.textContent !== txt) t.textContent = txt; t.title = tip; }
    for (const x of b.querySelectorAll('.lfBtn')){
      const isOn = (x.dataset.m === 'full') === full;
      x.classList.toggle('on', isOn); x.setAttribute('aria-pressed', String(isOn));
    }
  }
}
// 只換外觀狀態（setLyrics／setLineMeta 已經重畫過清單）
function syncLyFullUI(){
  const full = lyFull(), bar = !!ktv.lyBarOn && lyFullTimed();
  const lv = $('lyView'); if (lv) lv.classList.toggle('lyFull', full);
  const app = $('app'); if (app){ app.classList.toggle('lyFullMode', full); app.classList.toggle('lyBarMode', bar); }
  const lb = $('listenLyrics'); if (lb) lb.classList.toggle('lmFull', full);
  placeLyFullBar(); renderLyFullBars();
  const bl = $('lyBigList'); if (bl){ if (bar && !bl.childElementCount) buildBigList(); else if (!bar && bl.childElementCount) buildBigList(); else markBigList(true); }
  requestAnimationFrame(fitBigList);
}
// ===== 練唱時音高條下面的「整首歌詞」大框（只有歌詞時間不可信、出現「全部歌詞／跟唱」那一行的歌才有）=====
// 12-18 想學唱歌的人：全部歌詞模式練唱時，中間大框空白、整首擠在左下小框（只看得到兩句）、聽歌模式的練唱分頁完全沒有歌詞。
// 改成：這種歌在音高條下面固定一塊可捲動的整首歌詞（有沒有這塊、多大，換歌時就決定；「全部歌詞／跟唱」切換只換亮法，不跑版）。
//  全部歌詞：整首一樣亮、不逐字變色，只把「大約唱到這裡」那句稍微提亮（時間不準，只是大概）；跟唱：亮目前這句。
//  兩種都會輕輕捲到那句附近；自己捲過或點過，4 秒內不搶。點一句＝從那句開始唱（跟左邊歌詞清單一樣）。
let bigListHold = 0;
function buildBigList(){
  const v = $('lyBigList'); if (!v) return;
  v.textContent = ''; v.dataset.cur = '-1';
  if (!(ktv.lyBarOn && lyFullTimed())) return;
  const rmOn = typeof romajiActive === 'function' && romajiActive();
  const rmSub = rmOn && typeof romajiIsSubMode === 'function' && romajiIsSubMode();
  ktv.lines.forEach((t, k) => {
    const orig = String(t || ''), rm = rmOn && typeof romajiLineText === 'function' ? romajiLineText(k) : '';
    const swap = !!(rm && rm !== orig);
    const d = el('button', 'lbRow' + (lineSilent(k) ? ' silent' : ''));
    d.type = 'button'; d.dataset.k = String(k); d.title = '從這句開始唱';
    d.appendChild(el('span', 'lbTxt', swap && !rmSub ? rm : orig));
    if (swap) d.appendChild(el('span', 'lbSub', rmSub ? rm : orig));
    d.onclick = () => { bigListHold = performance.now() + 4000; onLineClick(k); };
    v.appendChild(d);
  });
  if (!v._holdBound){
    v._holdBound = true;
    const hold = () => { bigListHold = performance.now() + 4000; };
    v.addEventListener('wheel', hold, {passive: true}); v.addEventListener('touchstart', hold, {passive: true});
    v.addEventListener('pointerdown', e => { if (e.target === v) hold(); });   // 拖捲軸
  }
  markBigList(true);
}
function markBigList(force){
  const v = $('lyBigList'); if (!v || !v.firstChild) return;
  const k = ktv.i, prev = +(v.dataset.cur || -1);
  if (k === prev && !force) return;
  const full = lyFull();
  if (prev >= 0 && v.children[prev]) v.children[prev].classList.remove('cur', 'near');
  const row = k >= 0 ? v.children[k] : null;
  if (row) row.classList.add(full ? 'near' : 'cur');
  v.dataset.cur = String(k);
  if (!row || performance.now() < bigListHold || !v.clientHeight) return;
  const top = row.offsetTop, h = v.clientHeight, st0 = v.scrollTop;
  if (top < st0 + h * 0.12 || top + row.offsetHeight > st0 + h * 0.82) v.scrollTo({top: Math.max(0, top - h * 0.3), behavior: force ? 'auto' : 'smooth'});
}
// 切換或狀態改變：重畫所有會跟著時間跑的歌詞面
function applyLyFull(){
  lyFullRecalc();
  syncLyFullUI();
  renderSyncWarn();
  markList(true);
  if (!lyFull()){ listHold = 0; scrollListTo(ktv.i); }
  if (typeof renderListenLyrics === 'function') renderListenLyrics();
  if (typeof _miniLastLySig !== 'undefined') _miniLastLySig = '';
  if (typeof syncMiniDockLyric === 'function') syncMiniDockLyric();
  if (typeof pipSig !== 'undefined') pipSig = '';
  if (typeof syncPipLyrics === 'function') syncPipLyrics();
  if (typeof dlOpen !== 'undefined' && dlOpen && typeof syncDesktopLyrics === 'function') syncDesktopLyrics(true);
}
function setLyFullPref(m){
  if (!ktv.song || (m !== 'full' && m !== 'follow')) return;
  sset(lyFullKey(), m);
  applyLyFull();
}
// 使用者剛送出「歌詞」類的回報不準：這首立刻改成顯示全部歌詞（小幫手之後的回應也會帶 reported，直到回報處理完）
function lyFullOnReport(){
  if (!lyFullTimed()) return;
  ktv.lyTrust = {ok: false, reason: 'reported', why: ['你剛回報這首歌詞時間對不上']};
  if (ktv.song && lyFullPref() === 'follow') sset(lyFullKey(), null);
  ktv.lyBarOn = true;
  applyLyFull();
}
_onReady(() => {
  let fitT = 0;
  const refit = () => { clearTimeout(fitT); fitT = setTimeout(() => { placeLyFullBar(); fitBigList(); }, 120); };
  window.addEventListener('resize', refit, {passive: true});
  window.addEventListener('orientationchange', refit, {passive: true});
});
const lineSilent = k => !!(ktv.lineSil && ktv.lineSil[k]);
const lineUnsure = k => !!(ktv.lineRel && ktv.lineRel[k] === 0 && !lineSilent(k));
const UNSURE_TXT = '這句歌詞時間可能不準';   // 只當清單的滑鼠提示；畫面上整首只留 #syncWarn 一個小提示
// 第四批：歌詞時間不準的提示整首最多一個（歌詞列下方），就地可按「太快／太慢」；
// 調過這個影片（存過歌詞時間）或按 ✕（不再提醒）就不再出現；在提示上按過調整的這首留著讓人繼續按，按「好了」收起
function renderSyncWarn(){
  const e = $('syncWarn'); if (!e) return;
  const sc = ktv.syncInfo && isNum(ktv.syncInfo.score) ? ktv.syncInfo.score : null;
  const nUn = ktv.lineRel && ktv.times ? ktv.lineRel.reduce((a, v, k) => a + (v === 0 && !lineSilent(k) ? 1 : 0), 0) : 0;
  const vid = ktv.videoId || '', live = !!vid && ui.syncHintVid === vid;
  const adjusted = !!vid && sget(ktv.offKey || ('sing-off:' + vid), null) != null;
  const autoShow = ((sc != null && sc < 0.8) || nUn > 0) && !sget('sing-syncwarn-off', false) && !adjusted;
  // 歌詞時間不可信（有「全部歌詞／跟唱」那一行）：不再自動跳出 ±0.5 秒微調（版本對不上調秒數救不了，兩種說法也會打架）；
  // 全部歌詞模式連「歌詞對時」打開的也不顯示（歌詞本來就不跟時間跑）
  const show = !!ktv.times && !ktv.solo && !!vid && (live ? !lyFull() : (autoShow && !ktv.lyBarOn));
  e.hidden = !show; e.textContent = '';
  if (!show) return;
  const off = ktv.offset ? '歌詞' + (ktv.offset > 0 ? '晚' : '早') + ' ' + Math.abs(ktv.offset).toFixed(1) + 's' : '目前 0.0s';
  e.appendChild(el('span', 'swTxt', live ? ('歌詞對時（' + off + '）') : (nUn > 0 ? '有 ' + nUn + ' 句歌詞時間可能不準' : '歌詞時間可能不準')));
  const nb = (txt, d, tip) => { const b = el('button', 'swBtn', txt); b.type = 'button'; b.title = tip; b.onclick = () => { ui.syncHintVid = vid; nudgeOffset(d); }; return b; };
  e.append(
    nb('早 0.5s', -0.5, '字比歌聲晚出現：往前調 0.5 秒（鍵盤 ]）'),
    nb('−0.1s', -0.1, '往前微調 0.1 秒'),
    nb('+0.1s', 0.1, '往後微調 0.1 秒'),
    nb('晚 0.5s', 0.5, '字比歌聲早出現：往後調 0.5 秒（鍵盤 [）')
  );
  if (ktv.offset){
    const rb = el('button', 'swBtn', '歸零'); rb.type = 'button'; rb.title = '恢復預設對時';
    rb.onclick = () => { ui.syncHintVid = vid; resetOffset(); };
    e.appendChild(rb);
  }
  const x = el('button', 'swBtn swX', live ? '好了' : '✕'); x.type = 'button';
  x.title = live ? '調好了，收起提示（隨時可點下方「歌詞對時」再打開）' : '不再提醒（隨時可點「歌詞對時」再打開）'; x.setAttribute('aria-label', x.title);
  x.onclick = () => { if (live) ui.syncHintVid = null; else sset('sing-syncwarn-off', true); renderSyncWarn(); };
  e.appendChild(x);
}
// each line's numbers remember which yardstick they were measured with, so a reference melody that arrives later never mixes them
function refLine(k){ return !!(ktv.melody && !ktv.solo && k >= 0 && ktv.melLines && ktv.melLines.has(k)); }
// 這句有標準音的格子（實心或虛線都算）：整句都是虛線框的句子也要走「不判斷＋摺到格子八度」，不能退回音階判斷說「站在音上 ✓」
function lineHasNotes(k){ return !!(ktv.melody && !ktv.solo && k >= 0 && ktv.melAny && ktv.melAny.has(k)); }
// wt: this take is measured word by word (word timing and the song's clock); otherwise slides/falls are counted per line
function newStat(k){ return {n:0, ok:0, heard:0, onN:0, onBad:0, offN:0, offBad:0, firstOn:null, lastOff:null, ref: refLine(k) || lineHasNotes(k),
  wt: !!(ktv.times && !ktv.solo && ktv.words && ktv.words[k] && ktv.words[k].length)}; }
// 換歌後歌詞還在抓（最多等 20 秒；被別的換歌蓋掉也不會一直寫「載入中」）
function lyLoadingNow(){ return !!(ktv.lyFetchT && performance.now() - ktv.lyFetchT < 20000); }
function resetStats(){ ktv.stats = ktv.lines.map((_, k) => newStat(k)); ktv.wstats = []; ktv.lfr = []; ktv.lfrAt = []; ktv.lfrCalc = []; }

// ---- YouTube player ----
function ytApi(){
  return new Promise(res => {
    if (window.YT && window.YT.Player) return res();
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(); };
    if (!document.getElementById('ytapi')){ const s=document.createElement('script'); s.id='ytapi'; s.src='https://www.youtube.com/iframe_api'; document.head.appendChild(s); }
  });
}
function patchYtIframe(){
  try {
    const f = (ktv.player && ktv.player.getIframe) ? ktv.player.getIframe() : ($('ytBox') && $('ytBox').querySelector('iframe'));
    if (!f) return;
    f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
    f.referrerPolicy = 'strict-origin-when-cross-origin';
  } catch(e){}
}
let builtWith = null, cdDeckVid = null, lastCdBarsOn = null;
function updCdBars(){
  const bars = $('cdBars'); if (!bars) return;
  const on = !!(ktv.playing || (st.rms > 0.01));
  if (on === lastCdBarsOn) return;
  lastCdBarsOn = on;
  bars.classList.toggle('on', on);
}
function updCdDeck(vid){
  const deck = $('cdDeck'), disc = $('cdDisc'), art = $('cdArt');
  if (!deck) return;
  const show = !!(ktv.song && !ui.other && ui.state !== 'empty');
  deck.hidden = !show;
  if (typeof syncRailCtrl === 'function') syncRailCtrl();
  const useVid = vid !== undefined ? vid : ktv.videoId;
  if (art && useVid !== cdDeckVid){
    cdDeckVid = useVid || null;
    if (cdDeckVid){
      art.hidden = false;
      art.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(cdDeckVid) + '/mqdefault.jpg';
    } else {
      art.hidden = true;
      art.removeAttribute('src');
    }
  }
  if (disc) disc.classList.toggle('spin', !!(show && ktv.playing));
  const yCov = $('ytCdCover'), yDisc = $('ytCdDisc'), yArt = $('ytCdArt'), yTog = $('ytCdToggle');
  const wantDeskCd = sget('sing-desk-cd', true) !== false;
  const hasLoadedSong = !!(ktv.song && (ui.state !== 'empty' || ktv.videoId));
  $('app').classList.toggle('hasSong', hasLoadedSong);
  const showDeskCd = hasLoadedSong;
  if (yCov){
    yCov.hidden = !(showDeskCd && wantDeskCd);
    yCov.classList.toggle('playing', !!(showDeskCd && ktv.playing));
  }
  if (yDisc) yDisc.classList.toggle('spin', !!(showDeskCd && ktv.playing));
  if (yArt){
    if (cdDeckVid){ yArt.hidden = false; yArt.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(cdDeckVid) + '/mqdefault.jpg'; yArt.onerror = () => { yArt.hidden = true; }; }
    else { yArt.hidden = true; yArt.removeAttribute('src'); }
  }
  if (yTog){ yTog.hidden = !showDeskCd; yTog.textContent = wantDeskCd ? '看影片' : '看 CD'; }
  updCdBars();
}
let _autoPlayRetryT = 0, _endWatchT = 0, _lastEndedKey = '', _lastEndedAt = 0;
function kickAutoPlay(vid, attempt){
  clearTimeout(_autoPlayRetryT);
  if (!ui.listenAutoPlay || ktv.rec) return;
  const n = attempt || 0;
  const delays = [350, 900, 1800, 3200];
  if (n >= delays.length){
    if (ktv.resumePos && String(ktv.resumePos.vid) === String(vid || ktv.videoId || '')){
      const rt = ktv.resumePos.t;
      ktv.resumePos = null;
      try { if (ktv.player && ktv.ready && rt > 1) ktv.player.seekTo(rt, true); } catch(e){}
      showPlayMusicBtn();
      toast('已回到 ' + mmss(rt) + (noKeys() ? '，點播放續播' : '，按空白鍵或點播放續播'), 2800, 'now');
    }
    return;
  }
  const targetVid = String(vid || ktv.videoId || '');
  _autoPlayRetryT = setTimeout(() => {
    if (!ui.listenAutoPlay || ktv.rec || !ktv.player || !ktv.ready) return;
    if (targetVid && String(ktv.videoId || '') !== targetVid) return;
    try {
      const s = typeof ktv.player.getPlayerState === 'function' ? ktv.player.getPlayerState() : -1;
      if (s === 1){ ui.listenAutoPlay = false; return; }
      if (s !== 3) ktv.player.playVideo();
    } catch(e){}
    kickAutoPlay(targetVid, n + 1);
  }, delays[n]);
}
function scheduleEndWatch(vid, dur){
  if (_endWatchT || !vid || !(dur > 10)) return;
  _endWatchT = setTimeout(() => {
    _endWatchT = 0;
    if (ktv.rec || ktv.quick || ktv.drill || ui.listenAutoPlay) return;
    if (String(ktv.videoId || '') !== String(vid)) return;
    if (!ktv.player || !ktv.ready) return;
    try {
      const s = typeof ktv.player.getPlayerState === 'function' ? ktv.player.getPlayerState() : -1;
      const t = ytTime();
      if (s === 0 || (t != null && t >= dur - 0.35 && s !== 1)){
        triggerAutoNextIfEnded();
      }
    } catch(e){}
  }, 700);
}
async function loadVideo(id){
  resetSmoothClock(null, performance.now());
  updCdDeck(id);
  const getResume = vid => (ktv.resumePos && String(ktv.resumePos.vid) === String(vid) && ktv.resumePos.t > 1) ? ktv.resumePos : null;
  // 若播放器已就緒，0ms 同步呼叫 loadVideoById 搶先啟動緩衝，不再額外 await microtask
  if (ktv.player && ktv.ready){
    patchYtIframe();
    const rp = getResume(id);
    if (ui.listenAutoPlay && !ktv.rec){
      ktv.playIntent = null;
      ktv._autoPlayVid = String(id || '');
      ktv._autoPlayAt = performance.now();
      try { ktv.player.loadVideoById(rp ? {videoId: id, startSeconds: rp.t} : id); } catch(e){ ktv.player.cueVideoById(rp ? {videoId: id, startSeconds: rp.t} : id); }
      kickAutoPlay(id);
    } else ktv.player.cueVideoById(rp ? {videoId: id, startSeconds: rp.t} : id);
    return;
  }
  await ytApi();
  if (!ktv.player){
    builtWith = id;
    const rp0 = getResume(id);
    const pv = { rel:0, playsinline:1, enablejsapi:1, modestbranding:1, disablekb:1, widget_referrer: location.href };   // disablekb: Space/M/L stay the page's shortcuts
    if (rp0) pv.start = Math.floor(rp0.t);
    if (location.origin && location.origin !== 'null') pv.origin = location.origin;
    ktv.player = new YT.Player('ytPlayer', { width:'100%', height:'100%', videoId:id,
      playerVars: pv,
      events:{ onReady:()=>{ ktv.ready = true; patchYtIframe(); applyVol(); const curId = ktv.videoId || builtWith; const rp = getResume(curId); if (ktv.videoId && ktv.videoId !== builtWith){ if (ui.listenAutoPlay && !ktv.rec){ try { ktv.player.loadVideoById(rp ? {videoId: ktv.videoId, startSeconds: rp.t} : ktv.videoId); } catch(e){ ktv.player.cueVideoById(rp ? {videoId: ktv.videoId, startSeconds: rp.t} : ktv.videoId); } kickAutoPlay(ktv.videoId); } else ktv.player.cueVideoById(rp ? {videoId: ktv.videoId, startSeconds: rp.t} : ktv.videoId); } else if (ui.listenAutoPlay && !ktv.rec){ try { if (rp) ktv.player.seekTo(rp.t, true); ktv.player.playVideo(); } catch(e){} kickAutoPlay(ktv.videoId); } else if (rp){ try { ktv.player.cueVideoById({videoId: curId, startSeconds: rp.t}); } catch(e){} } }, onStateChange: ytState, onError: ytError } });
    patchYtIframe();
  } else {
    patchYtIframe();
    if (ktv.ready){
      const rp = getResume(id);
      if (ui.listenAutoPlay && !ktv.rec){
        try { ktv.player.loadVideoById(rp ? {videoId: id, startSeconds: rp.t} : id); } catch(e){ ktv.player.cueVideoById(rp ? {videoId: id, startSeconds: rp.t} : id); }
        kickAutoPlay(id);
      }
      else ktv.player.cueVideoById(rp ? {videoId: id, startSeconds: rp.t} : id);
    }
  }
  // not ready yet: onReady cues whichever video was picked last
}
function showPlayMusicBtn(){
  const b = $('playMusicBtn'); if (b) b.hidden = false;
}
function hidePlayMusicBtn(){
  const b = $('playMusicBtn'); if (b) b.hidden = true;
}
function triggerAutoNextIfEnded(){
  const curVid = String(ktv.videoId || '');
  const now = performance.now();
  if (_lastEndedKey === curVid && now - _lastEndedAt < 2200) return;
  _lastEndedKey = curVid; _lastEndedAt = now;
  if (typeof onListenEnded === 'function') onListenEnded();
}
function ytState(e){
  const now = performance.now();
  let evVid = '';
  try {
    const src = (e && e.target && typeof e.target.getVideoData === 'function') ? e.target : ktv.player;
    const vd = src && typeof src.getVideoData === 'function' ? src.getVideoData() : null;
    evVid = String((vd && vd.video_id) || '');
  } catch(err){}
  // 切歌過期事件守衛：YT 播放器回報的 video_id 與目前目標 ktv.videoId 不一致時，直接忽略
  if (evVid && ktv.videoId && evVid !== String(ktv.videoId)) return;
  // 攔截剛按暫停後 600ms 內因先前非同步 playVideo 延遲觸發的幽靈 PLAYING(1)
  if (e.data === 1 && ktv.playIntent && ktv.playIntent.want === false && now < ktv.playIntent.until){
    try { if (ktv.player && typeof ktv.player.pauseVideo === 'function') ktv.player.pauseVideo(); } catch(err){}
    if (typeof mixPauseAll === 'function') mixPauseAll();
    ktv.playing = false;
    ktv.ytStateCode = 2;
    if (typeof syncRailCtrl === 'function') syncRailCtrl();
    if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
    updCdDeck();
    return;
  }
  if (ktv.playIntent){
    if ((e.data === 1 && ktv.playIntent.want === true) || ((e.data === 2 || e.data === 0) && ktv.playIntent.want === false)){
      ktv.playIntent = null;
    }
  }
  const was = ktv.playing;
  ktv.ytStateCode = e.data;
  ktv.playing = (e.data === 1);
  updCdDeck();
  if (typeof syncRailCtrl === 'function') syncRailCtrl();
  if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
  if (e.data === 1 || e.data === 5) hideYtAltBox();
  if (e.data === 1) ktv.ytSkipRun = 0;
  if ((e.data === 5 || e.data === -1) && ui.listenAutoPlay && !ktv.rec){
    try { ktv.player.playVideo(); } catch(err){}
    kickAutoPlay(ktv.videoId);
  }
  // 切歌瞬間若瀏覽器／YT 偶發短暫 PAUSED(2)，1.6 秒內自動重踢 playVideo，徹底消除「按歌不會自動播」
  if (e.data === 2 && ui.listenAutoPlay && !ktv.rec && (!ktv.playIntent || ktv.playIntent.want !== false) && (now - (ktv._autoPlayAt || 0)) < 1600){
    try { ktv.player.playVideo(); } catch(err){}
    kickAutoPlay(ktv.videoId);
  }
  if (e.data === 5 && !ui.listenAutoPlay && ktv.resumePos && String(ktv.resumePos.vid) === String(ktv.videoId)){
    // 保留 resumePos 直到按下播放真正跳到上次秒數，並先同步底部播放列顯示上次進度
    if (typeof syncMiniDock === 'function') syncMiniDock();
  }
  if (e.data === 1){
    // 切歌當下絕不讓「上一首殘留的 PLAYING(1)」提早關掉新歌的 listenAutoPlay！
    let playingVid = '';
    try { playingVid = String((ktv.player && typeof ktv.player.getVideoData === 'function' && ktv.player.getVideoData() && ktv.player.getVideoData().video_id) || ''); } catch(err){}
    const isStalePrevPlay = !!(ui.listenAutoPlay && ktv._autoPlayVid && ((playingVid && playingVid !== ktv._autoPlayVid) || (!playingVid && (now - (ktv._autoPlayAt || 0)) < 450)));
    if (!isStalePrevPlay){
      clearTimeout(_autoPlayRetryT); ui.listenAutoPlay = false; ktv._autoPlayVid = '';
    }
    hidePlayMusicBtn(); applyVol(); ktv.hold = null;
    if (ktv.resumePos && String(ktv.resumePos.vid) === String(ktv.videoId)){
      const rt = ktv.resumePos.t;
      ktv.resumePos = null;
      const ct = ytTime();
      if (rt > 1.5 && (ct == null || Math.abs(ct - rt) > 1.5)){
        try { ktv.player.seekTo(rt, true); } catch(err){}
      }
    }
    if (ktv.rec && ktv.paused) takeResume(true);
  }
  if (e.data === 1 || e.data === 2) saveTabCur();
  // 唱歌中直接在 YouTube 上按暫停：錄音跟著暫停（不然錄音一直錄、音樂停了，前後對不起來）
  if (e.data === 2 && ktv.rec && !ktv.paused && !ktv.ending && !ktv.solo && ui.state === 'singing') takePause();   // 暫停中直接按影片或點歌詞：錄音一起繼續
  // 某些瀏覽器／靜音分軌模式下 YT 播到最後 0.5 秒可能發 PAUSED(2) 而不發 ENDED(0)
  if (e.data === 2 && !ktv.rec && !ktv.quick && !ktv.drill && !ui.listenAutoPlay){
    const dur = ytDur(), cur = ytTime();
    if (dur > 10 && cur != null && cur >= dur - 0.65) triggerAutoNextIfEnded();
  }
  if (e.data === 0){
    if (ktv.rec){
      const wasListen = !!ui.listenMode;
      endTake(wasListen ? {keepPlaying: true} : undefined);
      if (wasListen) setTimeout(triggerAutoNextIfEnded, 120);
    }
    else if (ktv.quick) endQuick();
    else if (!ktv.drill) triggerAutoNextIfEnded();
  }
  // the whole-take playback follows the music: stop the voice while the video stalls or is paused
  if (ktv.voiceSync && (e.data === 2 || e.data === 0)){ quietStop(); ktv.voiceSync = null; }
  else if (ktv.voiceSync && e.data === 3){ quietStop(); ktv.voiceSync.paused = true; }
  const settled = e.data === 1 || e.data === 2 || e.data === 0;   // ignore buffering (3) and cued (5)
  if (settled && was !== ktv.playing && ui.state === 'ready') renderTransport();
  if ((e.data === 2 || e.data === 0) && !ktv.bothPending && !ktv.voicePending && !srcNode) restorePlaying();
}
function _fallbackTitleMatches(candTitle, targetSong){
  const t = String(targetSong || '').trim();
  if (!t) return true;
  const nt = norm(t);
  const nc = norm(candTitle || '');
  if (!nt || !nc) return false;
  if (nc.includes(nt)) return true;
  // 英文／日文多詞歌名：要求至少 60% 的核心字詞吻合，杜絕把〈紅蓮の弓矢〉錯換成〈憧憬と屍の道〉或〈Alone time〉
  const toks = t.toLowerCase().replace(/[\(\)\[\]【】「」『』《》]/g, ' ').split(/[\s\-_\/·・]+/).filter(w => w.length >= 2);
  if (toks.length >= 2){
    let hit = 0;
    for (const w of toks) if (nc.includes(norm(w))) hit++;
    if (hit / toks.length >= 0.6) return true;
  }
  return false;
}
function pickFallbackYt(results, badIds, curId, targetDur, mode, targetSong){
  const bad = badIds || new Set();
  const kara = mode === 'kara';
  const wantSong = targetSong != null ? targetSong : (ktv.song || '');
  const cands = (results || []).filter(v => {
    if (!v || !v.id || v.id === curId) return false;
    if (typeof bad.has === 'function' ? bad.has(v.id) : Array.isArray(bad) && bad.includes(v.id)) return false;
    const dur = +v.duration || 0;
    const comp = (Array.isArray(v.tags) && v.tags.includes('合輯')) || dur > 720 || (targetDur && dur > targetDur * 1.8 + 30) || (dur > 420 && /\d+\s*首|精選|精选|合輯|合辑|串燒|串烧|playlist|歌單|歌单/i.test(v.title || ''));
    if (comp) return false;
    if (wantSong && !_fallbackTitleMatches(v.title || '', wantSong)) return false;
    if (!kara && /\b(?:mad|amv|nightcore|8d|slowed|reverb|piano\s*ver|piano\s*cover|bgm)\b/i.test(v.title || '')) return false;
    return true;
  });
  if (!cands.length) return null;
  return cands.slice().sort((a, b) => {
    const ka = IS_KARAOKE.test(a.title || ''), kb = IS_KARAOKE.test(b.title || '');
    const modeMatchA = kara ? (ka ? 1 : 0) : (ka ? 0 : 1);
    const modeMatchB = kara ? (kb ? 1 : 0) : (kb ? 0 : 1);
    if (modeMatchA !== modeMatchB) return modeMatchB - modeMatchA;
    const da = a.duration && targetDur ? Math.abs(a.duration - targetDur) : 999;
    const db = b.duration && targetDur ? Math.abs(b.duration - targetDur) : 999;
    const nearA = da <= 5 ? 0 : da <= 20 ? 1 : 2;
    const nearB = db <= 5 ? 0 : db <= 20 ? 1 : 2;
    if (nearA !== nearB) return nearA - nearB;
    const sa = typeof a.score === 'number' ? a.score : 0;
    const sb = typeof b.score === 'number' ? b.score : 0;
    if (sa !== sb) return sb - sa;
    return da - db;
  })[0];
}
// 手機看這次：影片放不出來時，影片區縮成一行小字＋「換版本」，老師建議才不會被擠到兩個畫面以下（12-18 想學唱歌的人）
function reviewYtErr(vid){
  const rail = $('rail'), b = $('ytAltBox'); if (!rail || !b || !narrow()) return;
  b.textContent = '';
  b.appendChild(el('span', 'small', '這個版本不能在這裡播放'));
  b.appendChild(btn('換版本', e => { e.stopPropagation(); openVersionList(); }));
  b.hidden = false; rail.classList.add('ytErrCol');
}
function hideYtAltBox(){
  const rc = $('rail'); if (rc) rc.classList.remove('ytErrCol');
  const b = $('ytAltBox');
  if (b){ b.hidden = true; b.textContent = ''; }
  const t = $('toast');
  if (t && !t.hidden && t.dataset.ytErr === '1'){
    clearTimeout(toastT);
    t.hidden = true;
    delete t.dataset.ytErr;
  }
}
function openVersionList(){
  if (ktv.results && ktv.results.length > 1){ openPop(''); return; }
  if (ktv.song){
    ktvSearchYtFallback(ktv.song, ktv.artist || '', {showList: true, mode: ktv.mode});
  } else {
    openPop('');
  }
}
function showYtAltBox(vid){
  const b = $('ytAltBox'); if (!b) return;
  b.textContent = '';
  if (vid){
    const a = document.createElement('a');
    a.className = 'btnlink';
    a.target = '_blank';
    a.rel = 'noopener';
    a.href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(vid);
    ICO.set(a, 'play', '開 YouTube');
    b.appendChild(a);
  }
  b.appendChild(btn('換其他版本', e => { e.stopPropagation(); openVersionList(); }));
  b.hidden = false;
}
async function _tryRescueYtWithLocalStems(curId, seq){
  if (!curId || !ktv.server || typeof mix === 'undefined' || typeof mixActivateStems !== 'function') return false;
  try {
    if (typeof mixStemsPlayable === 'function' && mixStemsPlayable()){
      hideYtAltBox();
      return true;
    }
    if (mix.readyVid === curId && mix.vocEl && mix.instEl){
      mixActivateStems(true);
      hideYtAltBox();
      if (ktv.playing || ui.listenAutoPlay){
        try { if (mix.vocEl && mix.vocOn) mix.vocEl.play().catch(()=>{}); } catch(e){}
        try { if (mix.instEl && mix.instOn) mix.instEl.play().catch(()=>{}); } catch(e){}
      }
      return true;
    }
    const stRes = await fetchJSON('/api/stems/status?vid=' + encodeURIComponent(curId));
    if (seq !== ktv.ytAutoSeq || curId !== String(ktv.videoId || '')) return true;
    if (stRes && stRes.ok && stRes.ready && stRes.vocals_url && stRes.inst_url){
      if (typeof mixDbGain === 'function') mix.stemGain = mixDbGain(stRes.gain_db);
      if (typeof mixEnsureAudioEls === 'function') mixEnsureAudioEls(curId, stRes.vocals_url, stRes.inst_url);
      mixActivateStems(true);
      hideYtAltBox();
      if (ktv.playing || ui.listenAutoPlay){
        try { if (mix.vocEl && mix.vocOn) mix.vocEl.play().catch(()=>{}); } catch(e){}
        try { if (mix.instEl && mix.instOn) mix.instEl.play().catch(()=>{}); } catch(e){}
      }
      return true;
    }
  } catch(e){}
  return false;
}
async function handleYtEmbedError(code){
  const curId = ktv.videoId;
  if (curId){ ktv.badYtIds.add(curId); ktv.ytErrVid = curId; }   // 記住哪支影片壞了：看這次畫面開好時（setState review）也能照這個縮起來，不靠錯誤事件剛好在那一刻到
  const inReview = () => ui.state === 'review' || !!ktv.viewing || !!ui.openingPast;
  if (ktv.rec || ktv.beginning){
    if (typeof mixStemsPlayable === 'function' && mixStemsPlayable()) return;
    showYtAltBox(curId);
    toast('這個版本不能在這裡播放（YouTube 錯誤 ' + code + '）。', 9000, 'err');
    const t0 = $('toast');
    if (t0 && !t0.hidden) t0.dataset.ytErr = '1';
    return;
  }
  const embedBlocked = code === 150 || code === 101 || code === 153 || code === 100;
  const seq = ktv.ytAutoSeq;
  // 最高優先：若本機已有這首歌的分離音軌（原唱／伴奏），直接無縫切本機音軌播放，絕不把歌單原曲換成 YouTube 隨機別首歌！
  if (embedBlocked && curId && await _tryRescueYtWithLocalStems(curId, seq)){
    if (inReview()) reviewYtErr(curId);   // 本機音軌接手播了，但 YouTube 自己的「無法播放這部影片」框還在：手機看這次要縮成一行
    return;
  }
  if (seq !== ktv.ytAutoSeq || curId !== ktv.videoId) return;
  if (embedBlocked && ktv.ytAutoTry < 2 && ktv.song && ktv.server){
    ktv.ytAutoTry++;
    let alt = pickFallbackYt(ktv.results, ktv.badYtIds, curId, ktv.videoDur, ktv.mode, ktv.song);
    if (!alt){
      try {
        const kara = ktv.mode === 'kara';
        const q = (ktv.song + ' ' + (ktv.artist || '')).trim() + (kara ? ' 伴奏' : '');
        const r = await fetch('/api/yt?q=' + encodeURIComponent(q) + '&song=' + encodeURIComponent(ktv.song));
        if (seq !== ktv.ytAutoSeq) return;
        const j = r.ok ? await r.json() : null;
        if (j && Array.isArray(j.results) && j.results.length){
          const scored = scoreYtResults(j.results, ktv.song, ktv.artist || '', ktv.searchLrc, ktv.searchWl, ktv.mode);
          ktv.results = scored.slice(0, 6);
          if (!$('kVer').hidden) $('kVer').hidden = false;
          alt = pickFallbackYt(ktv.results, ktv.badYtIds, curId, ktv.videoDur, ktv.mode, ktv.song);
        }
      } catch(e){}
    }
    if (seq !== ktv.ytAutoSeq) return;
    if (alt){
      // 正在開啟或檢視歷史回顧頁時，只靜默換掉背景影片供「聽原唱」使用，絕不呼叫 pickVersion 洗掉回顧狀態！
      if (ui.state === 'review' || ktv.viewing || ui.openingPast){
        ktv.videoId = alt.id;
        ktv.vtitle = alt.title || ktv.vtitle;
        if (alt.duration) ktv.videoDur = alt.duration;
        loadVideo(alt.id);
        updCdDeck(alt.id);
        return;
      }
      toast('這個版本不允許在這裡播（錯誤 ' + code + '），已自動幫你換另一個版本…', 6000, 'now');
      pickVersion(alt, alt.mode || ktv.mode, { autoFallback: true, keepRetest: true, keepView: !!(ui.other || ui.state === 'empty') });
      return;
    }
  }
  // 正在看歷史回顧頁時（使用者在聽自己的錄音與卡片）靜默略過背景影片嵌入錯誤，避免紅框蓋住「回報不準」
  if (ui.state === 'review' || ktv.viewing || ui.openingPast){
    reviewYtErr(curId);   // 本機音軌能播也一樣縮：YouTube 的紅框還在 iframe 裡
    return;
  }
  // 若本機分離音軌（原唱／伴奏）已就緒，直接由本機音軌播放，不彈嚇人的 YouTube 150 紅框
  if (typeof mixStemsPlayable === 'function' && mixStemsPlayable()) return;
  showYtAltBox(curId);
  // 聽歌自動連播（非使用者剛手動點歌）時才跳下一首；使用者明確點的歌絕不亂跳成別首歌！
  const listening = !!(ui.other || ui.listenMode) && ui.state !== 'singing';
  const recentManualPick = !!(ktv._manualPickAt && (performance.now() - ktv._manualPickAt) < 12000);
  if (listening && ui.listenAutoPlay && !recentManualPick && (ktv.ytSkipRun || 0) < 3 && typeof pipStepSong === 'function'){
    ktv.ytSkipRun = (ktv.ytSkipRun || 0) + 1;
    toast('〈' + (ktv.song || '這首') + '〉YouTube 不讓這裡播，已跳下一首', 4000, 'now');
    pipStepSong(1);
    return;
  }
  ktv.ytSkipRun = 0;
  toast('這首在 YouTube 不讓這裡播放（錯誤 ' + code + '）', 9000, 'err');
  // 按鈕直接放在提示裡（聽歌頁看不到影片旁的按鈕）
  const t = $('toast');
  if (t && !t.hidden){
    t.dataset.ytErr = '1';
    const acts = el('span', 'tacts');
    acts.appendChild(btn('換版本', e => { e.stopPropagation(); t.hidden = true; openVersionList(); }));
    if (curId){
      const a = document.createElement('a');
      a.className = 'btnlink'; a.target = '_blank'; a.rel = 'noopener';
      a.href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(curId);
      a.textContent = '開 YouTube';
      a.onclick = e => e.stopPropagation();
      acts.appendChild(a);
    }
    t.insertBefore(acts, t.querySelector('.tclose'));
  }
}
function ytError(e){ handleYtEmbedError(e && e.data); }
function ytTime(){ try { return ktv.player && ktv.ready ? ktv.player.getCurrentTime() : null; } catch(e){ return null; } }
function activePlayTime(){
  if (typeof mixStemsPlayable === 'function' && mixStemsPlayable()){
    const refEl = (mix.instOn && mix.instEl && mix.instEl.readyState >= 2)
      ? mix.instEl
      : ((mix.vocEl && mix.vocEl.readyState >= 2) ? mix.vocEl : null);
    // 只有「正在播放且已和歌曲對齊過」的音軌才拿來當時鐘；剛載入／剛切換時還停在 0 秒，不能拿來帶歌詞
    if (refEl && !refEl.paused && refEl._synced && isFinite(refEl.currentTime)) return refEl.currentTime;
  }
  return ytTime();
}
function ytDur(){
  try {
    if (typeof mixStemsPlayable === 'function' && mixStemsPlayable() && typeof mix !== 'undefined'){
      const sd = (mix.instEl && mix.instEl.duration) || (mix.vocEl && mix.vocEl.duration) || 0;
      if (sd > 0 && isFinite(sd) && sd <= 43200) return sd;
    }
  } catch(e){}
  try { const d = ktv.player && ktv.ready && typeof ktv.player.getDuration === 'function' ? ktv.player.getDuration() : 0; if (d > 0 && isFinite(d) && d <= 43200) return d; } catch(e){}
  return (ktv.videoDur > 0 && isFinite(ktv.videoDur) && ktv.videoDur <= 43200) ? ktv.videoDur : 0;
}
function introFirstStart(){
  const off = isNum(ktv.offset) ? ktv.offset : 0;
  if (ktv.times && ktv.times.length){
    const lines = ktv.lines || [];
    for (let i = 0; i < ktv.times.length; i++){
      const t = ktv.times[i];
      if (!isNum(t)) continue;
      const txt = String(lines[i] || '').replace(/[\s\p{P}\p{S}♪♫🎵🎶～~—–\-·•・…]+/gu, '');
      if (lines.length && !txt) continue;
      return Math.max(0, t + off);
    }
  }
  const notes = ktv.melody && ktv.melody.notes;
  if (Array.isArray(notes) && notes.length){
    for (const n of notes){
      if (!n) continue;
      const t = Array.isArray(n) ? n[0] : (isNum(n.t0) ? n.t0 : (isNum(n.t) ? n.t : n.start));
      if (isNum(t) && t >= 0) return Math.max(0, t + off);
    }
  }
  return null;
}
function updateSkipIntroBtn(curSec){
  const b = $('skipIntroBtn'); if (!b) return;
  const inPlayState = (ui.state === 'ready' || ui.state === 'singing') && !ktv.solo && !!ktv.videoId;
  const firstStart = inPlayState ? introFirstStart() : null;
  const target = firstStart != null ? Math.max(0, firstStart - 5) : null;
  const cur = isNum(curSec) ? curSec : (ytTime() || 0);
  const hide = !(inPlayState && firstStart != null && firstStart > 6 && cur < target);
  if (b.hidden !== hide) b.hidden = hide;
}
function skipIntro(){
  const firstStart = introFirstStart();
  if (firstStart == null || firstStart <= 6) return;
  const target = Math.max(0, firstStart - 5);
  if (ui.state === 'singing'){ clearLiveCues(); $('kVerdict').hidden = true; ui.pendingVerdict = null; }
  ktv.hold = null; ktv.pin = null;
  if (ktv.rec) ktv.lastSync = 0;
  const sk = $('songSeek');
  if (sk) sk.value = String(Math.round(target * 2) / 2);
  if ($('songCurTxt')) $('songCurTxt').textContent = mmss(target) || '0:00';
  seekPlay(target, ktv.playing || !!ktv.rec);
  updateSkipIntroBtn(target);
  toast('已跳到第一句前 5 秒', 1800, 'now');
}
let songSeeking = false, railSeeking = false, lastSeekUiMs = 0;
function syncRailCtrl(){
  const rc = $('railCtrl'); if (!rc) return;
  const show = !!(ktv.videoId && ktv.song && !ktv.solo);
  rc.hidden = !show;
  if (!show) return;
  const recNow = !!(ktv.rec || ui.state === 'singing');
  rc.classList.toggle('recording', recNow);
  if ($('rcRecStart')) $('rcRecStart').hidden = recNow;
  if ($('rcRecStop')) $('rcRecStop').hidden = !recNow;
  if ($('rcRecCancel')) $('rcRecCancel').hidden = !recNow;
  const pb = $('rcPlay'), sb = $('rcShuf'), rb = $('rcRep');
  const playing = recNow ? (!ktv.paused && (ktv.solo || (typeof pipIsPlaying === 'function' ? pipIsPlaying() : !!(ktv.playing || ktv.ytStateCode === 1)))) : (typeof pipIsPlaying === 'function' ? pipIsPlaying() : !!(ktv.playing || ktv.ytStateCode === 1));
  if (pb){
    pb.innerHTML = playing
      ? '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg class="ico fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l11.2-6.8a.9.9 0 0 0 0-1.52l-11.2-6.8A.9.9 0 0 0 8 5.2z"/></svg>';
    pb.title = playing ? '暫停' : '播放';
  }
  if (sb) sb.classList.toggle('on', !!ui.listenShuffle);
  if (rb){
    const rep = ui.listenRepeat || 'all';
    rb.classList.toggle('on', rep !== 'off');
    rb.classList.toggle('repOne', rep === 'one');
    rb.title = rep === 'one' ? '單曲循環（點按切順序播放）' : rep === 'all' ? '列表循環連播（點按切單曲循環）' : '順序連播（播到最後一首停，點按切列表循環）';
  }
  const fb = $('rcFav');
  if (fb){
    const vid = ktv.videoId ? String(ktv.videoId) : '';
    const on = !!(vid && ui.favVids && ui.favVids.has(vid));
    ICO.set(fb, on ? 'heartOn' : 'heart', '');
    fb.classList.toggle('on', on);
    fb.setAttribute('aria-pressed', on ? 'true' : 'false');
    fb.title = on ? '已加入我的收藏（再點取消）' : '加入我的收藏';
  }
  if (typeof syncMiniDock === 'function') syncMiniDock();
  if (typeof syncMediaSession === 'function') syncMediaSession();
}
function paintRange(el){
  if (!el) return;
  const mn = Number(el.min) || 0, mx = Number(el.max) || 100, v = Number(el.value) || 0;
  const pct = mx > mn ? Math.max(0, Math.min(100, ((v - mn) / (mx - mn)) * 100)) : 0;
  el.style.setProperty('--pct', pct.toFixed(1) + '%');
}
function updateSongSeek(t, force){
  const row = $('songSeekRow'), sk = $('songSeek');
  const rc = $('railCtrl'), rsk = $('railSeek');
  const dock = $('miniDock');
  const mainOn = !!(row && sk && !row.hidden && !songSeeking);
  const railOn = !!(rc && rsk && !rc.hidden && !railSeeking);
  const dockOn = !!(dock && !dock.hidden);
  if (!mainOn && !railOn && !dockOn) return;
  const now = performance.now();
  if (!force && now - lastSeekUiMs < 200) return;
  lastSeekUiMs = now;
  if (typeof updStartLbl === 'function') updStartLbl(t);   // 主按鈕「從 0:31 開始唱」跟著播放時間走
  const dur = ytDur();
  const max = dur > 0 ? dur : Math.max(100, Number((sk || rsk || {max: 100}).max) || 100);
  const cur = (t != null && isFinite(t) && t >= 0) ? Math.min(t, max) : 0;
  const curStr = String(Math.round(cur * 2) / 2);
  const maxStr = String(Math.round(max * 2) / 2);
  const curTxt = mmss(cur) || '0:00', durTxt = dur > 0 ? mmss(dur) : '--:--';
  if (mainOn){
    if (Math.abs(Number(sk.max) - max) > 0.5) sk.max = maxStr;
    sk.value = curStr;
    paintRange(sk);
    setTxt($('songCurTxt'), curTxt);
    setTxt($('songDurTxt'), durTxt);
    updateSkipIntroBtn(cur);
  }
  if (railOn){
    if (Math.abs(Number(rsk.max) - max) > 0.5) rsk.max = maxStr;
    rsk.value = curStr;
    paintRange(rsk);
    setTxt($('railCurTxt'), curTxt);
    setTxt($('railDurTxt'), durTxt);
  }
  if (dockOn && (!ktv.playing || force) && typeof updateMiniDockSeek === 'function'){
    updateMiniDockSeek(cur, dur);
  }
}
function syncSeekBarsNow(t){
  const now = performance.now();
  lastSeekUiMs = now;
  if (typeof lmLastSeekMs !== 'undefined') lmLastSeekMs = now;
  const dur = ytDur();
  const max = dur > 0 ? dur : Math.max(100, Number(($('lmSeek') || $('songSeek') || $('railSeek') || {max: 100}).max) || 100);
  const cur = (t != null && isFinite(t) && t >= 0) ? Math.min(t, max) : 0;
  const curStr = String(Math.round(cur * 2) / 2);
  const maxStr = String(Math.round(max * 2) / 2);
  const curTxt = mmss(cur) || '0:00';
  const applyBar = (el, txtId, skip) => {
    if (!el || skip) return;
    if (Math.abs(Number(el.max) - max) > 0.5) el.max = maxStr;
    el.value = curStr;
    paintRange(el);
    if (txtId && $(txtId)) $(txtId).textContent = curTxt;
  };
  applyBar($('songSeek'), 'songCurTxt', songSeeking);
  applyBar($('railSeek'), 'railCurTxt', railSeeking);
  applyBar($('lmSeek'), 'lmCurTxt', typeof lmSeeking !== 'undefined' && lmSeeking);
  if (typeof updateMiniDockSeek === 'function') updateMiniDockSeek(cur, dur);
}
function previewSeekLine(val){
  const pv = $('seekPreview'); if (!pv) return -1;
  if (!ktv.times || !ktv.times.length){ pv.textContent = mmss(val) || '0:00'; pv.hidden = false; return -1; }
  const lt = val - ktv.offset;
  const k = Math.max(0, lastLE(ktv.times, lt + 0.5));
  const txt = (ktv.lines && ktv.lines[k]) ? ktv.lines[k] : '';
  pv.textContent = (mmss(val) || '0:00') + '・第 ' + (k + 1) + ' 句：' + txt;
  pv.hidden = false;
  return k;
}
function commitSongSeek(){
  const sk = $('songSeek'), pv = $('seekPreview'); if (!sk) return;
  const val = Math.max(0, Number(sk.value) || 0);
  songSeeking = false;
  if (pv) pv.hidden = true;
  if (ui.state === 'singing'){ clearLiveCues(); $('kVerdict').hidden = true; ui.pendingVerdict = null; }
  ktv.hold = null; ktv.pin = null;
  if (ktv.rec) ktv.lastSync = 0;
  if (ktv.times && ktv.times.length){
    const lt = val - ktv.offset;
    const k = lastLE(ktv.times, lt + 0.5);
    if (k >= 0){
      ktv.i = k; renderKtv();
    }
  }
  $('songCurTxt').textContent = mmss(val) || '0:00';
  paintRange(sk);
  lastSeekUiMs = performance.now();
  seekPlay(val, ktv.playing || !!ktv.rec);
}
{
  const sk = $('songSeek'), pv = $('seekPreview');
  const hidePv = () => { if (pv) pv.hidden = true; };
  if (sk){
    sk.addEventListener('pointerdown', () => { songSeeking = true; previewSeekLine(+sk.value || 0); });
    sk.addEventListener('touchstart', () => { songSeeking = true; previewSeekLine(+sk.value || 0); }, {passive: true});
    sk.addEventListener('input', () => { songSeeking = true; const v = +sk.value || 0; $('songCurTxt').textContent = mmss(v) || '0:00'; paintRange(sk); previewSeekLine(v); });
    sk.addEventListener('change', commitSongSeek);
    sk.addEventListener('pointercancel', () => { songSeeking = false; hidePv(); });
    sk.addEventListener('blur', () => { songSeeking = false; hidePv(); });
    sk.addEventListener('pointerup', () => { setTimeout(() => { songSeeking = false; hidePv(); }, 120); });
    sk.addEventListener('touchend', () => { setTimeout(() => { songSeeking = false; hidePv(); }, 120); }, {passive: true});
  }
  const rsk = $('railSeek');
  if (rsk){
    rsk.addEventListener('pointerdown', () => { railSeeking = true; });
    rsk.addEventListener('input', () => { railSeeking = true; const v = +rsk.value || 0; if ($('railCurTxt')) $('railCurTxt').textContent = mmss(v) || '0:00'; paintRange(rsk); });
    rsk.addEventListener('change', () => {
      railSeeking = false;
      const v = +rsk.value || 0;
      if ($('railCurTxt')) $('railCurTxt').textContent = mmss(v) || '0:00';
      paintRange(rsk);
      lastSeekUiMs = performance.now();
      seekPlay(v, ktv.playing || !!ktv.rec);
    });
    rsk.addEventListener('pointerup', () => { setTimeout(() => { railSeeking = false; }, 120); });
    rsk.addEventListener('blur', () => { railSeeking = false; });
  }
  if ($('rcRecStart')) $('rcRecStart').onclick = () => { if (!ktv.rec && ui.state !== 'singing' && ktv.song) beginTake(!ktv.videoId); setTimeout(syncRailCtrl, 60); };
  if ($('rcRecStop')) $('rcRecStop').onclick = () => { if (ktv.rec || ui.state === 'singing') endTake(ui.other || ui.listenMode ? {keepPlaying: true} : undefined); setTimeout(syncRailCtrl, 60); };
  if ($('rcRecCancel')) $('rcRecCancel').onclick = () => { if (ktv.rec || ui.state === 'singing') cancelTake(ui.other || ui.listenMode ? {keepPlaying: true} : undefined); setTimeout(syncRailCtrl, 60); };
  if ($('rcShuf')) $('rcShuf').onclick = () => { if (typeof toggleListenShuffle === 'function') toggleListenShuffle(); syncRailCtrl(); };
  if ($('rcPrev')) $('rcPrev').onclick = () => { if (typeof pipStepSong === 'function') pipStepSong(-1); };
  if ($('rcNext')) $('rcNext').onclick = () => { if (typeof pipStepSong === 'function') pipStepSong(1); };
  if ($('rcPlay')) $('rcPlay').onclick = () => { if (typeof lmTogglePlay === 'function') lmTogglePlay(); setTimeout(syncRailCtrl, 60); };
  if ($('rcRep')) $('rcRep').onclick = () => { if (typeof cycleListenRepeat === 'function') cycleListenRepeat(); syncRailCtrl(); };
  if ($('rcFav')) $('rcFav').onclick = () => { if (typeof toggleFav === 'function') toggleFav(); };
  const jumpBy = delta => {
    if (!ktv.lines || !ktv.lines.length) return;
    const cur = ktv.i >= 0 ? ktv.i : 0;
    const next = Math.max(0, Math.min(ktv.lines.length - 1, cur + delta));
    onLineClick(next);
    if (ktv.times && ktv.times[next] != null) updateSongSeek(Math.max(0, ktv.times[next] + ktv.offset - 2.0), true);
  };
  if ($('seekPrev')) $('seekPrev').onclick = () => jumpBy(-1);
  if ($('seekNext')) $('seekNext').onclick = () => jumpBy(1);
  if ($('skipIntroBtn')) $('skipIntroBtn').onclick = skipIntro;
}
function applyVol(){
  const useStems = !!(typeof mix !== 'undefined' && typeof mixStemsPlayable === 'function' && mixStemsPlayable());
  try { if (ktv.player && ktv.ready) ktv.player.setVolume(useStems ? 0 : ktv.vol); } catch(e){}
  if (typeof mixApplyVolumes === 'function') mixApplyVolumes();
  $('kVolTxt').textContent = ktv.vol;
  if ($('kVol')){ $('kVol').value = String(ktv.vol); paintRange($('kVol')); }
  if ($('lmVol')){ $('lmVol').value = String(ktv.vol); paintRange($('lmVol')); }
  if ($('miniVol')){ $('miniVol').value = String(ktv.vol); paintRange($('miniVol')); }
}
function pauseSong(){
  ui.listenAutoPlay = false;
  clearTimeout(_autoPlayRetryT);
  ktv.playIntent = { want: false, until: performance.now() + 900 };
  ktv.playing = false;
  if (ktv.ytStateCode === 1 || ktv.ytStateCode === 3) ktv.ytStateCode = 2;
  try { if (ktv.player && typeof ktv.player.pauseVideo === 'function') ktv.player.pauseVideo(); } catch(e){}
  if (typeof mixPauseAll === 'function') mixPauseAll();
  if (typeof mixStopGuide === 'function') mixStopGuide();
  if (typeof syncRailCtrl === 'function') syncRailCtrl();
  if (typeof syncListenPlayerUI === 'function') syncListenPlayerUI();
  if (typeof updCdDeck === 'function') updCdDeck();
}
// right after seekTo the player keeps reporting the old time for a moment; ktvTick ignores the clock until it reports the new one
function seekPlay(t, play){
  if (!ktv.player || !ktv.ready) return;
  t = Math.max(0, t);
  const nowMs = performance.now();
  ktv.seeking = {target: t, t0: nowMs};
  resetSmoothClock(t, nowMs);
  ktv.player.seekTo(t, true);
  if (play) ktv.player.playVideo();
  // 立即同步多音軌（原唱／伴奏／AI我唱）時間點，不等 800ms 同步冷卻
  if (typeof mix !== 'undefined' && mix.stemsActive && mix.readyVid === String(ktv.videoId || '')){
    const els = [mix.vocEl, mix.instEl];
    if (mix.aiReadyVid === mix.readyVid && mix.aiEl) els.push(mix.aiEl);
    for (const a of els){
      if (!a) continue;
      a._lastSeek = nowMs;
      try { if (a.readyState >= 1){ a.currentTime = t; a._synced = true; } } catch(e){}
      if (play && a.readyState >= 2 && a.paused){ a.play().catch(()=>{}); }
    }
  }
  syncSeekBarsNow(t);
  if (typeof PerfSched !== 'undefined') PerfSched.wake(true);
}
function stopAtTime(t, k){ ktv.stop = {at: t, armed: false, k}; }

// ---- lyric list: built once per song, afterwards only classes change ----
let listHold = 0;
function buildList(){
  const v = $('lyView'); v.textContent = '';
  ktv.lyListIdx = -1; ktv.lyListSpans = null;
  ktv.lines.forEach((t,k)=>{
    const d = el('div', 'lyline' + (lineSilent(k) ? ' silent' : '')); d.dataset.k = String(k); d.append(el('span','dot'), el('span', 'lyTxt', t));
    if (lineSilent(k)){ d.title = '這個影片多半沒唱這句（不判斷）'; d.appendChild(el('span', 'relNote', '沒唱')); }
    else if (lineUnsure(k)) d.title = UNSURE_TXT;   // 第四批：不再每句標字，整首只留歌詞列下的一個提示
    if (lineOut(k) && !lineSilent(k)){ d.title = (d.title ? d.title + '；' : '') + '這句有音超出你現在的音域（不排進今天練）'; const rn = el('span', 'relNote out', '超出音域'); rn.title = '超出音域'; d.appendChild(rn); }
    const pick = el('button', 'lyPick', '↻');
    pick.type = 'button';
    pick.title = '點擊選取／取消（按住上下拖曳可連選多句）';
    pick.setAttribute('aria-label', '選取第 ' + (k + 1) + ' 句重複練習');
    pick.onpointerdown = e => {
      if (e.button && e.button !== 0) return;
      e.stopPropagation(); e.preventDefault();
      const lp = lyLoopState();
      const val = !lp.set.has(k);
      lyPickDrag.active = true; lyPickDrag.val = val; lyPickDrag.lastK = k;
      setLyLoopLine(k, val);
    };
    pick.onclick = e => { e.stopPropagation(); };
    d.appendChild(pick);
    d.onclick = () => onLineClick(k); v.appendChild(d);
  });
  markList();
  renderLyLoopUI();
  buildBigList();   // 換歌／歌詞換版本：音高條下的整首歌詞一起換（沒有「全部歌詞／跟唱」那一行的歌會清空）
  if (typeof onLyricsLoadedRomaji === 'function') onLyricsLoadedRomaji();
}
// ---- 歌詞區間選取與固定重複練（支援單點不連續多選 ＋ 按住拖曳連續選）----
const lyPickDrag = {active: false, val: true, lastK: -1};
window.addEventListener('pointermove', e => {
  if (!lyPickDrag.active) return;
  const hit = document.elementFromPoint(e.clientX, e.clientY);
  const row = hit && hit.closest ? hit.closest('#lyView .lyline') : null;
  if (!row) return;
  const k = +row.dataset.k;
  if (k === lyPickDrag.lastK) return;
  const lo = Math.min(lyPickDrag.lastK, k), hi = Math.max(lyPickDrag.lastK, k);
  const lp = lyLoopState();
  for (let i = lo; i <= hi; i++){
    if (lyPickDrag.val) lp.set.add(i); else lp.set.delete(i);
  }
  lyPickDrag.lastK = k;
  if (!lp.set.size) lp.locked = false;
  renderLyLoopUI();
});
window.addEventListener('pointerup', () => { lyPickDrag.active = false; });
window.addEventListener('pointercancel', () => { lyPickDrag.active = false; });
function lyLoopState(){
  if (!ktv.lyLoop || !(ktv.lyLoop.set instanceof Set)) ktv.lyLoop = {set: new Set(), locked: false, lastJump: 0, segIdx: 0};
  const lp = ktv.lyLoop, n = ktv.lines ? ktv.lines.length : 0;
  for (const k of [...lp.set]){ if (k < 0 || k >= n) lp.set.delete(k); }
  if (!lp.set.size) lp.locked = false;
  return lp;
}
function lyLoopSegments(){
  const lp = lyLoopState();
  if (!lp.set.size) return [];
  const ks = [...lp.set].sort((x, y) => x - y);
  const segs = [];
  let a = ks[0], b = ks[0];
  for (let i = 1; i < ks.length; i++){
    if (ks[i] === b + 1) b = ks[i];
    else { segs.push([a, b]); a = b = ks[i]; }
  }
  segs.push([a, b]);
  const timed = !!(ktv.times && !ktv.solo);
  return segs.map(([sa, sb]) => {
    if (!timed || sa < 0 || sb >= ktv.times.length) return {a: sa, b: sb, startT: null, endT: null};
    const rawStart = ktv.times[sa] + ktv.offset;
    const prevEnd = sa > 0 ? (lineEnd(sa - 1) + ktv.offset + 0.05) : 0;
    const startT = Math.max(0, Math.min(rawStart - 0.35, Math.max(prevEnd, rawStart - 1.2)));
    const endT = lineEnd(sb) + ktv.offset + 0.45;
    return {a: sa, b: sb, startT: Math.max(0, startT), endT};
  });
}
function jumpToLyLoopSeg(idx, play){
  const segs = lyLoopSegments();
  if (!segs.length) return;
  const lp = lyLoopState();
  const i = ((idx % segs.length) + segs.length) % segs.length;
  const seg = segs[i];
  lp.segIdx = i;
  ktv.hold = null;
  ktv.i = seg.a;
  ktv.pin = {k: seg.a, settled: 0};
  renderKtv();
  if (typeof syncListenLyricsCur === 'function') syncListenLyricsCur(true);
  if (seg.startT != null && ktv.player && ktv.ready) seekPlay(seg.startT, play);
}
function setLyLoopLine(k, val){
  if (k < 0 || !ktv.lines || k >= ktv.lines.length) return;
  const lp = lyLoopState();
  if (val) lp.set.add(k); else lp.set.delete(k);
  if (!lp.set.size) lp.locked = false;
  renderLyLoopUI();
}
function setLyLoopLocked(on){
  const lp = lyLoopState();
  if (!lp.set.size){ lp.locked = false; renderLyLoopUI(); return; }
  lp.locked = !!on;
  lp.lastJump = 0;
  renderLyLoopUI();
  if (lp.locked){
    const segs = lyLoopSegments();
    if (segs.length && segs[0].startT != null){
      const curT = ytTime();
      const hitIdx = curT == null ? -1 : segs.findIndex(s => curT >= s.startT - 0.5 && curT < s.endT - 0.15);
      if (hitIdx >= 0){
        lp.segIdx = hitIdx;
        if (!ktv.playing) jumpToLyLoopSeg(hitIdx, true);
      } else {
        lp.lastJump = performance.now();
        jumpToLyLoopSeg(0, true);
      }
    }
    const v = $('lyView');
    if (v) v.scrollTop = 0;
  } else {
    listHold = 0;
    requestAnimationFrame(() => scrollListTo(ktv.i));
  }
}
function clearLyLoop(){
  ktv.lyLoop = {set: new Set(), locked: false, lastJump: 0, segIdx: 0};
  renderLyLoopUI();
  listHold = 0;
  requestAnimationFrame(() => scrollListTo(ktv.i));
}
function renderLyLoopUI(){
  const lp = lyLoopState();
  const v = $('lyView'), bar = $('lyLoopBar'), info = $('lyLoopInfo'), lockBtn = $('lyLoopLock');
  const has = lp.set.size > 0;
  if (v){
    const rows = [...v.children];
    rows.forEach((d, k) => {
      const inRange = has && lp.set.has(k);
      d.classList.toggle('inLoop', inRange);
      const pick = d.querySelector('.lyPick');
      if (pick){
        pick.textContent = inRange ? '✓' : '↻';
        pick.setAttribute('aria-pressed', inRange ? 'true' : 'false');
      }
    });
    v.classList.toggle('ly-loop-locked', has && lp.locked);
  }
  if (bar){
    bar.classList.toggle('none', !has);   // 沒選句：練唱左邊留著當說明列（不跑位），其他地方收起來
    if (!has) { setTxt(info, '點句跳轉，↻ 選重複'); info.title = '點一句就從那句開始；按 ↻（可按住上下拖曳）選起來重複練'; }
    else {
      const cnt = lp.set.size;
      const segs = lyLoopSegments();
      setTxt(info, '已選 ' + cnt + ' 句');
      info.title = '第 ' + segs.map(s => s.a === s.b ? s.a + 1 : (s.a + 1) + '–' + (s.b + 1)).join('、') + ' 句' + (lp.locked ? '，重複中' : '');
      if (lockBtn){
        lockBtn.classList.toggle('on', !!lp.locked);
        lockBtn.setAttribute('aria-pressed', lp.locked ? 'true' : 'false');
        lockBtn.innerHTML = lp.locked
          ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span>固定中</span>'
          : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg><span>固定重複</span>';
        lockBtn.title = lp.locked ? '點擊解除固定（保留選取範圍，顯示全部歌詞）' : '固定只看這幾句並自動重複循環播放';
      }
    }
  }
}
function markList(forceRebuild){
  const map = songMap();
  const rows = [...$('lyView').children];
  const rmOn = typeof romajiActive === 'function' && romajiActive();
  const rmSub = typeof romajiIsSubMode === 'function' && romajiIsSubMode();
  const rmMain = rmOn && !rmSub;
  const full = lyFull();   // 全部歌詞模式：不亮目前這句、不拆字掃色（整首同樣亮度）
  // 還原前一句的逐字 span，確保整份歌詞清單永遠只有當前 1 句拆字（零額外 DOM 負擔）
  const prevIdx = ktv.lyListIdx;
  if (prevIdx != null && prevIdx >= 0 && (prevIdx !== ktv.i || forceRebuild) && rows[prevIdx]){
    rows[prevIdx].classList.remove('lySweep');
    rows[prevIdx].style.removeProperty('--lp');
    const prevTxt = rows[prevIdx].children[1];
    if (prevTxt && ktv.lines[prevIdx] != null){
      prevTxt.textContent = rmMain ? romajiLineText(prevIdx) : ktv.lines[prevIdx];
    }
    ktv.lyListSpans = null;
  }
  rows.forEach((d,k)=>{
    const isCur = !full && k === ktv.i;
    d.classList.toggle('cur', isCur);
    d.classList.toggle('near', full && k === ktv.i);   // 時間不準：只微微標「大約唱到這裡」
    const s = lineScore(k);
    const dotCls = 'dot' + (s ? ' '+s : (map[k]==='learned' ? ' good' : ''));
    if (d.firstChild.className !== dotCls) d.firstChild.className = dotCls;   // 沒變就不寫（跟 syncLyDot 一樣；每換一句少 50 次屬性改寫）
    if (isCur && (k !== prevIdx || forceRebuild)){
      const txtEl = d.children[1];
      if (txtEl && ktv.words && ktv.words[k] && ktv.words[k].length){
        txtEl.textContent = '';
        ktv.lyListSpans = ktv.words[k].map((w, wi) => {
          const disp = rmMain ? romajiWordText(k, wi, w[2], true) : w[2];
          const sp = el('span', 'lyw', disp);
          txtEl.appendChild(sp);
          return sp;
        });
        d.classList.remove('lySweep');
      } else {
        ktv.lyListSpans = null;
        if (txtEl && ktv.lines[k] != null) txtEl.textContent = rmMain ? romajiLineText(k) : ktv.lines[k];
        if (ktv.times && !ktv.solo) d.classList.add('lySweep');
      }
    }
  });
  ktv.lyListIdx = ktv.i;
}
function lineScore(k){
  const s = ktv.stats[k]; if (!s || s.heard < 30) return '';
  return diagSev(diagnoseLine(k, true));   // 唱這句的途中：對時間最多每 0.5 秒重算一次
}
function syncLyDot(k){
  const v = $('lyView'); if (!v || k < 0) return;
  const row = v.children[k]; if (!row || !row.firstChild) return;
  const s = lineScore(k);
  const map = songMap();
  const cls = 'dot' + (s ? ' ' + s : (map[k] === 'learned' ? ' good' : ''));
  if (row.firstChild.className !== cls) row.firstChild.className = cls;
}
function scrollListTo(k, force){
  if ((!force && performance.now() < listHold) || (lyFull() && !ui.listenSingTab)) return;   // 全部歌詞模式不自動捲（讓人自己看整首）；練唱時沒空自己捲，照樣帶到大約的位置
  const v = $('lyView'), c = v.children[k]; if (!c) return;
  const top = c.offsetTop, bot = top + c.offsetHeight, vt = v.scrollTop, vb = vt + v.clientHeight;
  if (force || $('app').classList.contains('singStage') || top < vt || bot > vb - c.offsetHeight) v.scrollTo({top: Math.max(0, top - v.clientHeight/3), behavior:'smooth'});
}
function onLineClick(k){
  if (ktv.loading || k < 0 || k >= ktv.lines.length) return;
  if (narrow()) setLyDrawer(false);
  if (ui.state === 'drill'){ enterDrill(k); return; }
  listHold = performance.now() + 1500;    // the clicked row is on screen already: do not scroll
  if (ui.state === 'singing'){ clearLiveCues(); $('kVerdict').hidden = true; ui.pendingVerdict = null; }   // 跳句：沒唱的那句不要貼判定
  jumpTo(k, ui.state === 'ready' || ui.state === 'singing');   // while singing: keep going from that line
  if (ui.state === 'review'){
    showLineCard(k);
    const tp = ui.tp, r = tp && tp.synced ? lineRec(k) : null;   // my take's bar jumps to the same line
    if (r != null){ tp.pos = Math.max(0, Math.min(tp.dur, r - 0.25)); tpDraw(); }   // −0.3 剛好在 tpLineAt 的邊界上，會顯示成前一句
  }
}
function jumpTo(k, play){
  if (k<0 || k>=ktv.lines.length) return;
  stopPlayback(); if (!play) pauseSong();
  ktv.hold = null; ktv.i = k; renderKtv();
  if (ktv.times && ktv.player && ktv.ready){
    const inListen = typeof isListenActive === 'function' && isListenActive() && !ui.listenSingTab;
    const pre = inListen ? 0 : ((ui.state === 'singing' || ui.state === 'ready') ? 2.0 : 0.3);
    const target = Math.max(0, ktv.times[k] + ktv.offset - pre);
    ktv.pin = {k, settled: performance.now()};
    seekPlay(target, play);
  }
}
function renderKtv(){
  const L = ktv.lines, cur = $('kCur');
  const rmOn = typeof romajiActive === 'function' && romajiActive();
  const rmSub = typeof romajiIsSubMode === 'function' && romajiIsSubMode();
  const rmMain = rmOn && !rmSub;
  const lineDisp = idx => (idx >= 0 && L[idx]) ? (rmMain ? romajiLineText(idx) : L[idx]) : '';
  const i = ktv.i < 0 && ui.state !== 'singing' && L.length ? 0 : ktv.i;   // before the song starts, show line 1 big
  $('kPrev').textContent = i > 0 ? lineDisp(i - 1) : '';
  $('kPrevRow').classList.toggle('none', !(i > 0));
  $('app').classList.toggle('lanely', !!(ktv.times && !ktv.solo && L.length));
  cur.textContent = ''; ktv.spans = null; cur.classList.remove('has-tq');
  if (i>=0 && L[i]){
    if (ktv.words && ktv.words[i] && ktv.words[i].length) ktv.spans = ktv.words[i].map((w, wi) => {
      const disp = rmMain ? romajiWordText(i, wi, w[2], true) : w[2];
      const s = el('span','w', disp); cur.appendChild(s);
      const qs = techOn() && ktv.techByWord ? ktv.techByWord.get(i+':'+wi) : null;   // 原唱在這個字用的技巧
      if (qs && qs.length){ cur.classList.add('has-tq'); const tq = el('span', 'tq', [...new Set(qs.map(q => TECH_SYM[q.type]))].join('')); tq.title = qs.map(techTip).join('\n'); s.appendChild(tq); }
      return s; });
    else cur.textContent = lineDisp(i);
    if (rmOn && romajiLineText(i) !== L[i]){
      cur.appendChild(el('span', 'kCurOrigSub', rmSub ? romajiLineText(i) : L[i]));
    }
  } else if (!L.length) cur.textContent = ktv.song ? (lyLoadingNow() ? '歌詞載入中…' : '找不到歌詞') : '';
  const nk = ktv.i < 0 && ktv.times && !ktv.solo ? 0 : (i >= 0 ? i + 1 : 0);   // 還沒開始：大字歌詞不畫（在音高條底部），「下一句」就是第一句
  $('kNext').textContent = lineDisp(nk); $('kNextRow').classList.toggle('none', !L[nk]);
  $('kNextRel').hidden = !(L[nk] && lineSilent(nk)); $('kNextRel').textContent = '（影片沒唱這句）';   // 時間不準不再每句標（整首只留 #syncWarn）
  $('kBarWrap').hidden = !(ktv.times && !ktv.words && i>=0);
  markList(); scrollListTo(ktv.i); markBigList();
  if (typeof syncCurRomaji === 'function') syncCurRomaji(i);
  if (typeof syncPipLyrics === 'function') syncPipLyrics();
  if (typeof syncListenLyricsCur === 'function') syncListenLyricsCur();
  if (typeof dlOpen !== 'undefined' && dlOpen && typeof syncDesktopLyrics === 'function') syncDesktopLyrics(false);
}
function lineEnd(k){   // lyric time when line k's singing ends
  if (ktv.words && ktv.words[k] && ktv.words[k].length){ const w = ktv.words[k][ktv.words[k].length-1]; return w[0] + w[1]; }
  return k+1 < ktv.times.length ? ktv.times[k+1] - 0.2 : ktv.times[k] + 5;
}
function lineSpan(k){ return [ktv.times[k] + ktv.offset, lineEnd(k) + ktv.offset]; }

// ---- the clock: follows the YouTube player ----
let _ktvSubLastMs = 0;
function ktvTick(){
  // 首頁或歌單／紀錄等其他頁面且未播未錄時直接跳過，省下每秒 25 次跨 iframe 通訊與 DOM 檢查
  const inSubView = !!(ui.state === 'empty' || ui.other);
  if (!ktv.rec && !ktv.playing && inSubView) return;
  const listenActive = typeof isListenActive === 'function' && isListenActive();
  const nowMs = performance.now();
  // 透過統一 PerfSched 模組依目前狀態控頻：背景純播歌 450ms、逛子頁無歌詞 240ms、有可見 KTV 逐字歌詞（聽歌／左欄／>=820px 底列）全速更新
  const miniLyOn = !!(inSubView && !ktv.rec && $('miniLyric') && !$('miniLyric').hidden && (window.innerWidth || 0) >= 820);
  const railLyOn = inSubView && !ktv.rec && railLyricsVisible();
  const minGap = typeof PerfSched !== 'undefined' ? PerfSched.ktvTickMinMs(inSubView, listenActive, railLyOn, miniLyOn) : 0;
  if (minGap > 0){
    if (nowMs - _ktvSubLastMs < minGap) return;
    _ktvSubLastMs = nowMs;
  }
  if (!ktv.rec && (inSubView || (typeof PerfSched !== 'undefined' && PerfSched.isBgPowerSave()))){
    if (ktv.solo) return;
    const t = activePlayTime(); if (t == null) return;
    if (ktv.seeking){
      const near = Math.abs(t - ktv.seeking.target) <= 1.2;
      const playingTimeout = !!(ktv.playing && nowMs - ktv.seeking.t0 >= 2500);
      if (!near && !playingTimeout) return;
      ktv.seeking = null;
    }
    const lt = syncSmoothClock(t, nowMs);
    const ltLy = (typeof ltNow === 'function' ? ltNow({ micLag: false, visualLead: true }) : null) ?? lt;
    if (!ktv.quick && !ktv.drill && !ui.listenAutoPlay && ktv.player && ktv.ready && ktv.videoId){
      const sNow = typeof ktv.player.getPlayerState === 'function' ? ktv.player.getPlayerState() : -1;
      if (sNow === 0){ triggerAutoNextIfEnded(); return; }
      const dNow = ytDur();
      if (dNow > 10 && t >= dNow - 0.5) scheduleEndWatch(ktv.videoId, dNow);
      if (!document.hidden){
        const smoothT = (lt != null && isFinite(lt)) ? Math.max(0, lt + (ktv.offset || 0)) : t;
        if (typeof updateMiniDockSeek === 'function') updateMiniDockSeek(smoothT, dNow);
        if (ui.other && typeof updateSongSeek === 'function') updateSongSeek(smoothT);
      }
    }
    if (!document.hidden && typeof syncMiniDockLyric === 'function') syncMiniDockLyric();
    if (typeof mixSyncTick === 'function') mixSyncTick(t, lt);
    // 歌單／紀錄等頁電腦版左欄仍顯示歌詞清單：照練唱頁同一套換句（renderKtv）與逐字填色，不然只剩一列列灰字
    if (railLyOn && ktv.times && (ui.state === 'ready' || ui.state === 'review')){
      const show = lyShowAt(ltLy, nowMs);
      if (show !== ktv.i || ktv.lyListIdx !== show){ ktv.i = show; renderKtv(); }
      lyListFill(show, ltLy);
    }
    return;
  }
  if (typeof PerfSched !== 'undefined' && PerfSched.shouldRunLaneRaf()) PerfSched.wake();
  if (ktv.rec){
    const recTxt = ktv.paused ? '暫停中 '+mmss(recSecs(ktv.paused)) : '錄音中 '+mmss(recSecs(nowMs));
    setTxt($('recChip'), (ktv.paused ? '⏸ ' : '● ') + recTxt);
    setTxt($('lmSingRecChip'), $('app').classList.contains('singStage') ? (ktv.paused ? '已暫停' : recTxt.slice(4)) : recTxt);   // 寬版一格寬：紅點＋時間
  }
  if (ktv.solo) return;
  const t = activePlayTime(); if (t == null) return;
  if (!ktv.rec && !ktv.quick && !ktv.drill && !ui.listenAutoPlay && ktv.player && ktv.ready && ktv.videoId){
    const sNow = typeof ktv.player.getPlayerState === 'function' ? ktv.player.getPlayerState() : -1;
    if (sNow === 0){ triggerAutoNextIfEnded(); return; }
    const dNow = ytDur();
    if (dNow > 10 && t >= dNow - 0.5) scheduleEndWatch(ktv.videoId, dNow);
  }
  if (ktv.seeking){
    const near = Math.abs(t - ktv.seeking.target) <= 1.2;
    const playingTimeout = !!(ktv.playing && nowMs - ktv.seeking.t0 >= 2500);
    if (!near && !playingTimeout) return;
    ktv.seeking = null;
  }
  if (!listenActive || ui.listenSingTab) updateSongSeek(t);
  if (ktv.rec && ktv.playing && !ktv.paused && (!ktv.sync.length || nowMs - ktv.lastSync > 250)){ ktv.sync.push([recSecs(nowMs), t]); ktv.lastSync = nowMs; }   // 暫停中不記；錄音秒扣掉暫停的時間（錄音本身也停了），前後自然接起來
  if (ktv.capture) captureTick(t);
  if (ktv.rec && ktv.retestTake && ktv.playing && !ktv.paused && t >= ktv.retestTake.end){ endTake(); return; }
  const lt = syncSmoothClock(t, nowMs);
  const ltLy = (typeof ltNow === 'function' ? ltNow({ micLag: false, visualLead: true }) : null) ?? lt;
  if (listenActive){
    if (typeof tickListenMode === 'function') tickListenMode(t, lt);
  }
  if (typeof mixSyncTick === 'function') mixSyncTick(t, lt);
  voiceTick(t, nowMs);
  const s = ktv.stop;
  if (s && ktv.playing){
    if (!s.armed && t < s.at - 0.1) s.armed = true;
    else if (s.armed && t >= s.at){
      ktv.stop = null; pauseSong();
      if (s.k != null){ ktv.hold = s.k; if (ktv.i !== s.k){ ktv.i = s.k; renderKtv(); } }   // stay on the previewed line
      if (s.then) s.then(); else if (!srcNode) restorePlaying();
    }
  }
  const d = ui.state === 'drill' ? ktv.drill : null;
  // 歌詞區間固定重複練：聽歌模式（吉他譜）與練唱模式皆生效，播完這句自動跳回重播
  if (!d && !ktv.retestTake && ktv.playing && !ktv.paused && ktv.lyLoop && ktv.lyLoop.locked && ktv.times && (ui.state === 'ready' || ui.state === 'singing')){
    const segs = lyLoopSegments();
    if (segs.length && segs[0].startT != null){
      const lp = ktv.lyLoop;
      let idx = segs.findIndex(s => t >= s.startT - 0.5 && t < s.endT);
      if (idx >= 0){
        lp.segIdx = idx;
      } else if (nowMs - (lp.lastJump || 0) > 900){
        const curIdx = Math.max(0, Math.min(segs.length - 1, lp.segIdx || 0));
        const curSeg = segs[curIdx];
        const nextIdx = (t >= curSeg.endT) ? ((curIdx + 1) % segs.length) : curIdx;
        lp.lastJump = nowMs;
        jumpToLyLoopSeg(nextIdx, true);
        return;
      }
    }
  }
  // 聽歌模式非錄音且未切進框內「練唱」分頁：不重寫隱藏的練唱歌詞 DOM（#kCur / #lyView / #kHint）
  if (listenActive && !ktv.rec && !ui.listenSingTab) return;
  if (!ktv.times) return;
  if (d && ktv.playing){
    if (d.previewOrig){
      if (t >= d.b){ d.previewOrig = false; pauseSong(); }
    } else if (!d.paused){
      if (!d.armed && t >= d.a - 0.5 && t < d.b - 0.3) d.armed = true;
      // wait (up to 0.6 s) for a last note still sounding, so its ending can be judged as part of this pass
      if (d.armed && t >= d.b && !(d.phase !== 'listen' && st.run && st.run.lastK === d.k && t < d.b + 0.6)){ drillPassEnd(); return; }
    }
  }
  if (ktv.quick) quickTick(lt);
  const T = ktv.times;
  let show = lyShowAt(ltLy, nowMs);
  if (d) show = d.k;
  if (show !== ktv.i || ktv.lyListIdx !== show){
    const prev = ktv.i; ktv.i = show; renderKtv();
    if (ui.state === 'singing' && prev >= 0 && show > prev){ $('kVerdict').hidden = true; ui.pendingVerdict = {k: prev, t: nowMs}; }
  }
  // a line's verdict waits until its last note has really ended (and its ending was judged)
  const pv = ui.pendingVerdict;
  if (pv && ui.state === 'singing'){
    const open = st.run && st.run.lastK === pv.k;
    if ((!open && lt - micLag() > lineEnd(pv.k) + 0.15) || nowMs - pv.t > 2500){ ui.pendingVerdict = null; showVerdict(pv.k); }
  }
  // count-in dots before a line after a long gap; intro / interlude countdown
  let hint = '';
  if (d){
    if (d.phase !== 'listen' && lt < T[d.k]) hint = '●'.repeat(Math.max(1, Math.min(3, Math.ceil((T[d.k] - lt) * 3))));
  } else {
    const u = lastLE(T, lt) + 1;
    if (u < T.length){
      const gap = u > 0 ? T[u] - lySingEnd(u-1) : T[u], left = T[u] - lt;
      const inGap = u === 0 || lt > lySingEnd(u-1) + 0.5;
      if (gap >= (typeof KTV_COUNTIN_GAP !== 'undefined' ? KTV_COUNTIN_GAP : 3) && left <= 3) hint = $('app').classList.contains('singStage') && !lyFull() ? '' : '●'.repeat(Math.max(1, Math.ceil(left)));   // 寬版的大歌詞前面已經有倒數點
      else if (ktv.playing && inGap && gap >= 8 && left > 3) hint = (u === 0 ? '前奏 ' : '間奏 ') + Math.round(left) + ' 秒…';
    }
  }
  // 轉調前 5 秒到轉調後 1.5 秒：提醒「這裡開始升半音」（例如〈背叛〉最後副歌從 B 升到 C）
  const kc = !d && ktv.melody && ktv.melody.summary && ktv.melody.summary.key_changes;
  if (kc && kc.length){
    let prevK = ktv.melody.key;
    for (const [t, nm] of kc){
      const k = NAMES.indexOf(String(nm).split(' ')[0]); if (k < 0) continue;
      const up = mod12(k - prevK), n = up <= 6 ? up : 12 - up, size = n === 1 ? '半音' : n === 2 ? '一個全音' : n + ' 個半音';
      if (lt >= t - 5 && lt < t + 1.5) hint = (up <= 6 ? '↑ 這裡開始升' : '↓ 這裡開始降') + size + '（轉調）';
      prevK = k;
    }
  }
  setTxt($('kHint'), hint);
  if (show < 0) return;
  if (ktv.spans && ktv.words[show]){
    const ws = ktv.wstats[show] || [], marks = ui.state === 'singing' || ui.state === 'drill' || (ui.state === 'ready' && st.started), ref = ktv.stats[show] && ktv.stats[show].ref;
    ktv.words[show].forEach((w, k) => {
      const sp = ktv.spans[k]; if (!sp) return;
      const f = lyWordFrac(show, k, ltLy);
      if (f >= 1){
        let cls = 'w done', g = '';
        if (marks){
          const s = ws[k]; let mk = 'mk-none';
          if (s && s.n >= 8){
            const r = s.ok/s.n;
            if (s.conf){ mk = r>=0.6 ? 'mk-good' : (r>=0.35 ? 'mk-warn' : 'mk-bad'); const mean = s.err/s.n; if (r < 0.5) g = mean <= -35 ? '↑' : (mean >= 35 ? '↓' : '～'); }   // 箭頭＝該往哪邊修：唱太低 → ↑
            else if (!ref) mk = r >= 0.65 ? 'mk-good' : (r >= 0.4 ? 'mk-warn' : 'mk-bad');
          }
          if (s && s.slide) g = '滑'; if (s && s.fall) g = '掉';   // 開口滑上來／句尾掉：用字，不用箭頭
          cls += ' ' + mk;
        }
        setCls(sp, cls); lyWordMark(sp, g);
      }
      else { lyPaintWord(sp, 'w', f); lyWordMark(sp, ''); }
    });
  } else if (!ktv.words){
    $('kBar').style.width = lyLinePct(show, ltLy) + '%';
  }
  lyListFill(show, ltLy);
}
// 單一換句規則（聽歌／練唱／底列／子母小窗／桌面歌詞共用）：
// 絕不在上一句最後一個字還沒唱完時就提早切走；兩句間有空檔時僅在開唱前 0.06 秒柔順切入（與音聲實時 0ms 同步）。
function lyActiveLineAt(lt){
  const T = ktv.times;
  if (!T || !T.length || lt == null) return -1;
  // 切換點落在 [T[j]-0.06, T[j]]：先找句首已經到的最後一句，再看下一句（們）是不是提早切入
  let show = lastLE(T, lt);
  for (let j = show + 1; j < T.length; j++){
    let sw = T[j] - 0.06;
    if (j > 0){
      const pe = lineEnd(j - 1);
      if (isFinite(pe)) sw = Math.max(sw, Math.min(pe, T[j]));
    }
    if (sw <= lt) show = j;
    else break;
  }
  return show;
}
// 目前該亮哪一句（練唱頁與歌單頁左欄共用）：點句跳轉後 pin 住、單句試聽後 hold 住
function lyShowAt(lt, nowMs){
  const T = ktv.times; if (!T) return ktv.i;
  let show = lyActiveLineAt(lt);
  const pin = ktv.pin;
  if (pin){ if (!pin.settled) pin.settled = nowMs; show = Math.max(show, pin.k); if (nowMs - pin.settled > 2200) ktv.pin = null; }
  if (ktv.hold != null) show = ktv.hold;   // after a one-line preview, stay on that line (released when playback really starts again)
  return show;
}
// ===== KTV 逐字掃色：全站唯一時間公式（練唱大字、歌詞頁、左欄、子母小窗、迷你列、桌面歌詞、吉他譜、音高條底列共用） =====
// 第 k 句第 wi 個字在歌詞時間 lt 唱到幾成（0＝還沒唱、1＝唱完；字內依 [開始, 開始+長度] 線性掃過）。
// 沒有逐字時間的句子：整句從句首到 lineEnd(k) 線性掃過（wi 不論多少都回傳整句進度）。
function lyWordFrac(k, wi, lt){
  const T = ktv.times;
  if (!T || k == null || k < 0 || k >= T.length || lt == null || !isFinite(lt) || lyFull()) return 0;   // 全部歌詞模式：所有歌詞面都不掃色
  const ws = ktv.words && ktv.words[k];
  if (ws && ws.length){
    const w = ws[wi]; if (!w) return 0;
    const s = +w[0] || 0, d = +w[1] || 0;
    if (lt <= s) return 0;
    return d > 0 ? Math.min(1, (lt - s) / d) : 1;
  }
  return lyLineFrac(k, lt);
}
// 第 k 句「真正唱完」的時間：有逐字時間就是最後一個字結束；沒有逐字時間時依字數×拍速估算唱完長度，
// 絕不把句後 10–20 秒間奏一起掃進去（與吉他譜舊版 maxSingDur 同一公式，所有歌詞畫面共用）
function lySingEnd(k){
  const T = ktv.times;
  if (!T || k == null || k < 0 || k >= T.length) return 0;
  const e = lineEnd(k);
  if (ktv.words && ktv.words[k] && ktv.words[k].length) return e;
  const toks = String((ktv.lines && ktv.lines[k]) || '').match(/[A-Za-z0-9'’-]+|\s+|./gu) || [];
  let wSum = 0;
  for (const tk of toks) wSum += /\s/.test(tk) ? 0.15 : Math.min(3, Math.max(1, tk.length * 0.6));
  const bpm = (isFinite(ktv.sheetBpm) && ktv.sheetBpm > 30 && ktv.sheetBpmVid && ktv.sheetBpmVid === ktv.videoId) ? ktv.sheetBpm : 92;
  const perTok = Math.min(0.95, Math.max(0.42, (60 / bpm) * 0.90));
  return Math.min(e, T[k] + Math.max(2.6, Math.max(1, wSum) * perTok + 1.4));
}
function lyLineFrac(k, lt){
  const T = ktv.times;
  if (!T || k == null || k < 0 || k >= T.length || lt == null || !isFinite(lt) || lyFull()) return 0;
  const s0 = T[k], e = lySingEnd(k);
  if (lt <= s0) return 0;
  return e > s0 ? Math.min(1, (lt - s0) / (e - s0)) : 1;
}
// 沒逐字時間的句子拆成小段顯示時：整句進度 lf 換算成第 [a, b)（佔整句 0..1 的比例區間）這一段唱到幾成
function lyTokFrac(lf, a, b){ return b > a ? Math.max(0, Math.min(1, (lf - a) / (b - a))) : (lf >= b ? 1 : 0); }
// 一個字照唱到幾成上色（所有歌詞畫面共用）：base＋' done'／' now'（now 才有 --p）
function lyPaintWord(sp, base, f){
  setCls(sp, f >= 1 ? base + ' done' : (f > 0 ? base + ' now' : base));
  if (f > 0 && f < 1) sp.style.setProperty('--p', lyPctStr(f));
}
function lyWordMark(sp, g){ if ((sp.dataset.g || '') === g) return; if (g) sp.dataset.g = g; else delete sp.dataset.g; }
function lyPctStr(f){ return (Math.max(0, Math.min(1, f)) * 100).toFixed(1) + '%'; }
// 不改狀態的「現在亮哪一句」（音高條底列／子母小窗／迷你列／桌面歌詞共用；與 lyShowAt 同規則但不推進 pin 計時）
function lyCurLine(lt){
  if (ui.state === 'drill' && ktv.drill) return ktv.drill.k;
  if (ktv.hold != null) return ktv.hold;
  if (!ktv.times || !ktv.times.length || ktv.solo || lt == null) return ktv.i;
  let s = lyActiveLineAt(lt);
  const pin = ktv.pin;
  if (pin){
    // 與 lyShowAt 同一個 2.2 秒期限：只有吉他譜／子母小窗／迷你列在畫時也會自己解除，絕不卡在點過的那句
    const nowMs = performance.now();
    if (!pin.settled && !ktv.seeking) pin.settled = nowMs;   // 跳轉還沒落地前不開始計時（與 lyShowAt 一致）
    if (pin.settled && nowMs - pin.settled > 2200) ktv.pin = null;
    else if (s < pin.k) s = pin.k;
  }
  return s;
}
function lyLinePct(k, lt){ return lyLineFrac(k, lt) * 100; }
// 左欄歌詞清單當前句：有逐字時間就逐字填色（.lyw），只有逐句時間就整句掃色（.lySweep --lp）
function lyListFill(show, ltLy){
  if (document.hidden || show < 0 || !ktv.times || ltLy == null || lyFull()) return;
  const ws = ktv.words && ktv.words[show], lsps = ktv.lyListSpans;
  if (lsps && ws){
    ws.forEach((w, k) => {
      if (lsps[k]) lyPaintWord(lsps[k], 'lyw', lyWordFrac(show, k, ltLy));
    });
    return;
  }
  const curRow = $('lyView') ? $('lyView').children[show] : null;
  if (curRow && curRow.classList.contains('lySweep')) curRow.style.setProperty('--lp', lyPctStr(lyLineFrac(show, ltLy)));
}
// 歌單／紀錄等頁：電腦版左欄（封面＋歌名＋歌詞）有沒有真的在畫面上（手機與直式平板會把 #rail 移到畫面外）
function railLyricsVisible(){
  if (document.hidden || !ui.other || !ktv.lines || !ktv.lines.length) return false;
  const v = $('lyView'); if (!v || !v.firstChild) return false;
  const r = v.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth;
}
setInterval(ktvTick, 20);
// lyrics without timing (pasted, or singing alone): move on after a pause
function lyPauseTick(m, now){
  if ((ktv.times && !ktv.solo) || !ktv.lines.length || ui.state !== 'singing') return;
  if (m!=null){ if (!ktv.singStart) ktv.singStart = now; ktv.lastPause = now; if (now - ktv.singStart >= 1200) ktv.armed = true; ktv.sing = Math.max(0, ktv.i); }
  else if (ktv.lastPause && now - ktv.lastPause >= 700){
    if (ktv.armed && ktv.i < ktv.lines.length-1){ const done = ktv.i; ktv.i++; renderKtv(); showVerdict(done); }
    ktv.armed = false; ktv.singStart = 0; ktv.lastPause = 0;
  }
}

// =====================================================================
// judging while singing
// =====================================================================
function wstat(k, w){ if (!ktv.wstats[k]) ktv.wstats[k] = []; return ktv.wstats[k][w] || (ktv.wstats[k][w] = {n:0, ok:0, h:0, err:0, slide:0, fall:0, conf:false}); }
// 每句記下有聲的每一格（歌詞秒、你唱的音、這格是「開口滑上來」不判斷＝1）：這句唱完先小範圍對時間再判音準（見 ALIGN）
function lfrPush(fr, midi, slide){
  if (!fr || fr.k < 0 || fr.flt == null || midi == null || !isFinite(midi)) return;
  const L = ktv.lfr || (ktv.lfr = []);
  (L[fr.k] || (L[fr.k] = [])).push([fr.flt, midi, slide ? 1 : 0]);
  (ktv.lfrAt || (ktv.lfrAt = []))[fr.k] = performance.now();
}
// 沒按錄音（ready 待機跟唱）只要開了麥克風且音樂在播也即時評分、即時點亮左邊歌詞圓點（按「開始練唱」錄音時 beginTake 會自動 resetStats 不會互混）
function scoring(){ return (ui.state === 'singing' && !ktv.paused) || (ui.state === 'ready' && !ui.other && st.started && ktv.playing && !ktv.paused && !ktv.seeking) || (ui.state === 'drill' && ktv.drill && ktv.drill.phase !== 'listen' && !ktv.drill.paused && !ktv.drill.onset); }
// ===== 即時提示防閃（CUE-BEGIN：純函式，測試會抽出來）=====
// 實驗（tools/design/即時降噪實驗.md）：每格立刻換字＝連完美原唱每秒都換 7–13 次。
// 改成：判斷用最近 0.3 秒有聲格的中位數；「準」要連續成立 0.15 秒、「不準」0.4 秒才換；換上後至少顯示 1 秒；沒聲 0.5 秒才清
const CUE = {win: 300, okHold: 150, badHold: 400, minShow: 1000, clear: 500, dropGood: 300, settle: 80};
function cueMedian(buf, now, m){
  buf.push([now, m]); while (buf.length && now - buf[0][0] > CUE.win) buf.shift();
  const v = []; for (const p of buf) if (p[1] != null) v.push(p[1]);
  if (!v.length || v.length * 2 < buf.length) return null;   // 一半以上的格沒聲：不判斷
  v.sort((x, y) => x - y); const h = v.length >> 1; return v.length % 2 ? v[h] : (v[h-1] + v[h]) / 2;
}
// s＝{shown, shownAt, cand, candDur, lastT, silentSince}；key＝「提示字\u0001顏色」（null＝沒聲音或這裡不判斷）；回傳現在該顯示的 key
// 12-18 想學唱歌的人：整整 40 秒穩穩偏低，「偏低・往上」只跳 1～2 次。兩個原因一起修：
// (1) 同一句提示只是顏色在黃／紅之間換（低 60 和低 80 音分）以前被當成換提示、重新計時 → 現在只比提示字，顏色跟著換、不重新計時；
// (2) 每個音的收尾、虛線框、換字的空檔（不判斷）以前會把計時歸零，一個音只判得到 0.2～0.3 秒永遠湊不滿 0.4 秒
//     → 現在「連續成立」只算有判斷的時間，中間不判斷的空檔不到 0.5 秒（沒聲音清掉提示的同一條線）不打斷。
const cueTxt = k => k == null ? null : String(k).split('\u0001')[0];
function cueStep(s, now, key, bad){
  const dt = s.lastT ? Math.min(100, Math.max(0, now - s.lastT)) : 0; s.lastT = now;
  if (key == null){
    if (!s.silentSince) s.silentSince = now;
    if (s.lastBad && s.shown != null && s.shown.endsWith('\u0001good')){ s.shown = null; s.shownAt = now; }   // 停下來前最後唱的是偏的：空檔不能還掛著綠色「在音上」
    if (now - s.silentSince >= CUE.clear){ s.cand = null; s.candDur = 0; if (s.shown != null){ s.shown = null; s.shownAt = now; } }
    return s.shown;
  }
  s.silentSince = 0; s.lastBad = bad;
  if (cueTxt(key) === cueTxt(s.shown)){ s.shown = key; s.cand = null; s.candDur = 0; return s.shown; }   // 同一句提示：只跟著換顏色
  if (cueTxt(key) !== cueTxt(s.cand)){ s.cand = key; s.candDur = 0; } else { s.cand = key; s.candDur += dt; }
  // 線都紅了，綠色的「在音上」不能還掛著：先收掉，湊滿 0.4 秒再說偏低／偏高。0.3 秒是量出來的：照原唱唱每分鐘只多換 0.4 次字；改 0.15 秒會多閃 10 次
  if (bad && s.shown != null && s.shown.endsWith('\u0001good') && s.candDur >= CUE.dropGood){ s.shown = null; s.shownAt = now; }
  if (s.candDur >= (bad ? CUE.badHold : CUE.okHold) && (s.shown == null || now - s.shownAt >= CUE.minShow)){ s.shown = key; s.shownAt = now; s.cand = null; s.candDur = 0; }
  return s.shown;
}
// 你的線、圓點、彩帶變綠、提示的顏色都只看這一個判斷（跟算分同一個 ktvJudge）。新的判斷連續 0.08 秒才換色（一兩格的抖動不閃），
// 換色時把這段時間的線補回當下真正的判斷。以前線的顏色看「過去 0.3 秒的中位數」：線已經掉下去了還是綠的，跟提示、分數三個各說各話
function verdictStep(s, pts, now, raw){
  if (s.cls == null || raw === s.cls){ s.cls = raw; s.t0 = 0; return raw; }
  if (!s.t0) s.t0 = now;
  if (now - s.t0 < CUE.settle) return s.cls;
  for (let i = pts.length - 1; i >= 0 && pts[i].t >= s.t0 && pts[i].m != null; i--) pts[i].cls = raw;
  s.cls = raw; s.t0 = 0;
  return raw;
}
// ===== CUE-END =====
function cueNew(){ return {shown: null, shownAt: 0, cand: null, candDur: 0, lastT: 0, silentSince: 0, lastBad: false}; }
ui.cue = cueNew(); ui.cueBuf = []; ui.vd = {cls: null, t0: 0, m: 0, t: null}; ui.praise = {k: -1, until: 0, at: 0, streak: 0, ok: 0, n: 0, lv: -1};
// 唱完一句：八成以上在播放線上面寫「這句很準」1.6 秒；左欄上面的大數字是這次錄音到目前為止的總成績和連續唱準幾句（唱完的句子跟唱完分析同一個算法，正在唱的這句每半秒加進去，才不會明明唱偏了還寫 100%）
function linePraise(now, k){
  const p = ui.praise;
  if (ui.state !== 'singing'){ if (p.k >= 0){ p.k = -1; p.until = p.streak = p.ok = p.n = 0; setTxt($('lsPct'), '–'); setTxt($('lsRun'), ''); } return false; }
  const lv = Math.min(12, Math.round(Math.sqrt(Math.max(0, st.rms - .002) / .12) * 12));   // 麥克風音量：12 格，變了才寫
  if (lv !== p.lv){ p.lv = lv; $('lsMic').style.setProperty('--lv', lv); }
  if (k !== p.k){
    if (p.k >= 0){
      const {ok, n} = lineOkN(p.k), r = n ? ok / n : 0;
      if (n >= 40){   // 沒唱、或只唱一兩個字：不給分
        p.ok += ok; p.n += n; p.streak = r >= .8 ? p.streak + 1 : 0; if (p.streak) p.until = now + 1600;
      }
    }
    p.k = k; p.at = 0;
  }
  if (now - p.at >= 500){
    p.at = now;
    const c = k >= 0 ? ktv.stats[k] : null, on = !!c && c.n >= 40, n = p.n + (on ? c.n : 0), good = !on || c.ok / c.n >= .8;
    if (n){
      setTxt($('lsPct'), Math.round((p.ok + (on ? c.ok : 0)) / n * 100) + '%');
      setTxt($('lsRun'), good && p.streak > 1 ? '連續 ' + p.streak + ' 句唱準' : '');
    }
  }
  return now < p.until;
}
// 這一格（或平滑後的音高）該怎麼判：回傳 {judged, sliding, cls, err, shown, fold, txt, tc, tgtTxt, tgt}
function ktvJudge(midi, now, fr){
  const flt = fr ? fr.flt : null, k = fr ? fr.k : -1;
  // judge against the reference only where this line has one (and never when singing alone)
  const refMode = ktv.playing && !ktv.solo && !!ktv.melody && (k >= 0 ? (refLine(k) || lineHasNotes(k)) : true);
  const tgt = refMode && flt != null ? targetAt(flt) : null;
  let judged = true, sliding = false, cls, err = 0, shown = midi, fold = 0, txt = '…', tc = '', tgtTxt = '';
  if (refMode){
    // 只有真正差接近一整組八度（9～15 半音，或雙八度 21～27 半音）才折八度；只差 6～8 半音是偏低／偏高，絕不能亂 ±12 把線瞬移到對面！
    const safeFold = (m, tm) => {
      const diff = m - tm;
      if (Math.abs(diff) < 9) return 0;
      const k = Math.round(diff / 12);
      return Math.abs(diff - 12 * k) <= 3.5 ? k : 0;
    };
    if (tgt && tgt.conf === 'high'){
      const tm = tgt.midi + ktv.melShift; fold = safeFold(midi, tm); shown = midi - 12*fold;
      err = pitchErr(shown, tm, refSpanAt(flt, tm)); tgtTxt = '目標：' + label(tm);
      const run = st.run, wNow = fr ? fr.w : -1;
      if (inTail(tgt, flt)){ judged = false; cls = 'tail'; txt = '收尾'; }
      else if (slidingUp(run, tgt, err, run ? now - run.t0 : Infinity)){   // 滑的途中都不算分；原唱這裡沒滑才提示
        judged = false; sliding = true;
        if ((k >= 0 && wNow >= 0 && refHasTech('slide_in', k, wNow)) || origSlideAt(flt)) cls = 'neutral';
        else { cls = 'slide'; txt = '開口滑上來'; tc = 'warn'; }
      } else { cls = classify(err, st.tol); txt = cls==='good' ? '在音上' : (err < 0 ? '偏低・往上' : '偏高・往下'); tc = cls; }
    } else if (tgt){   // 虛線框：照樣不判斷，但只有在真唱高低八度時才折到目標八度
      judged = false; cls = 'neutral'; const tm = tgt.midi + ktv.melShift; fold = safeFold(midi, tm); shown = midi - 12 * fold; tgtTxt = '目標：不判斷';
    } else { judged = false; cls = 'neutral'; }
  } else {
    const ref = nearestRef(midi); err = (midi - ref)*100; cls = classify(err, NOREF_TOL);
    txt = cls==='good' ? '在音上' : (err < 0 ? '偏低・往上靠' : '偏高・往下靠'); tc = cls;
  }
  return {judged, sliding, cls, err, shown, fold, txt, tc, tgtTxt, tgt};
}
function ktvFrame(midi, now, fr){
  const d = ui.state === 'drill' ? ktv.drill : null, listen = d && d.phase === 'listen';
  const rd = $('rdMain'), flt = fr ? fr.flt : null;
  const klineCueTxt = t => {
    if (!ui.klineMode || !t || t === '…') return t;
    if (t === '在音上' || t === '準 ✓' || t === '站在音上 ✓' || t.includes('這句準') || t.startsWith('這句很準') || t === '準') return '漲停鎖死 🔥';
    if (t.includes('再高一點') || t.includes('偏低')) return '跌破季線 ▲ 拉起來';
    if (t.includes('再低一點') || t.includes('偏高')) return '追高過熱 ▼ 降溫';
    if (t.includes('開口滑上來')) return '低開追高 ↗';
    if (t.includes('句尾')) return '殺尾盤 ↘ 守住';
    if (t.includes('晃') || t.includes('中間')) return '區間洗盤 〰';
    if (t.includes('穩')) return '站穩均線 ▲';
    return t;
  };
  const setRd = (t, c) => {
    if (praised && (t === '…' || c === 'good')){ t = ui.praise.k >= 0 ? '上一句很準' : '這句很準'; c = 'good praise'; }
    else if (t !== '…' && (c === 'good' ? off : (c === 'warn' || c === 'bad') && vd === 'good')) c += ' stale';   // 字還沒換、但現在唱的已經不是這樣：先變灰
    const show = klineCueTxt(t); rd.textContent = show === '…' ? '' : show; rd.className = (c || '') + (show.length > 6 ? ' long' : ''); setCue(show, c);
  };
  let vd = null, off = false;
  const praised = !d && linePraise(now, fr ? fr.k : -1);
  if (d && d.onset){ onsetFrame(midi, now); return; }   // 起音模式：自己收音、自己顯示
  const sm = cueMedian(ui.cueBuf, now, midi);
  // E3（RE2 N1）：這一輪已經結束（暫停、學會、量不到、今天先到這裡）：不再出即時提示（拉長的尾音會被說「站在音上 ✓」）
  const frozen = !!(d && (d.paused || d.done || d.capped || d.unmeasured || d.preroll));
  if (midi == null){
    ktv.pts.push({t:now, lt: flt, m:null}); trimPts(now); ui.offSince = 0; ui.vd.cls = null; ui.vd.t0 = 0;
    // RE2 N2：只有句子開始前才顯示「換你唱」（一句唱完到出結果那 0.5 秒不要再閃一次）
    const before = d && flt != null && ktv.times && flt < ktv.times[d.k] + 0.2;
    if (d){ ui.cue = cueNew(); setRd(frozen ? '…' : (listen ? '先聽' : (before ? (d.phase === 'hum' ? '用「嗯」哼' : d.blind ? '盲唱' : '換你唱') : '…')), listen || frozen ? '' : 'accent'); }
    else { const key = cueStep(ui.cue, now, null, false); if (key == null) setRd('…'); }   // 沒聲 0.5 秒內照留著上一個提示
    $('rdYou').textContent = ''; return;
  }
  const near = Math.round(midi);
  if (st.keyAuto){ st.pc[mod12(near)] += 1; st.pcN++; if (++st.frame % 120 === 0) estimateKey(); }
  const J = ktvJudge(midi, now, fr);                                   // 這一格：算分、畫線的位置和顏色
  const S = sm == null ? null : (Math.abs(sm - midi) < 1e-6 ? J : ktvJudge(sm, now, fr));   // 0.3 秒中位數：只用在提示文字
  const {judged, cls, err, shown, fold, tgt} = J;
  vd = verdictStep(ui.vd, ktv.pts, now, listen ? 'neutral' : cls); off = vd === 'warn' || vd === 'bad';
  if (listen){ ui.cue = cueNew(); setRd('先聽'); }
  else if (frozen){ ui.cue = cueNew(); setRd('…'); }
  else if (d && d.blind){ ui.cue = cueNew(); setRd('盲唱中…', 'accent'); }   // 盲唱：唱完才揭曉
  else if (S){
    // 不判斷的地方（虛線框、音的收尾、間奏、不在任何一句）不出字：當成沒聲音，0.5 秒後清掉
    const gap = ui.state === 'singing' && ktv.times && !ktv.solo && !(fr && fr.k >= 0);
    const quiet = gap || (!S.judged && S.cls !== 'slide');
    const key = quiet ? null : S.txt + '\u0001' + S.tc, bad = S.tc === 'warn' || S.tc === 'bad';
    const on = cueStep(ui.cue, now, key, bad);
    if (on == null) setRd('…');
    else {
      const [t, c] = on.split('\u0001'); setRd(t, c);
      if (ui.showCents && on === key && S.judged){ rd.textContent += '  ' + (S.err>=0?'+':'') + Math.round(S.err); $('cueMain').textContent = rd.textContent; }
    }
  }
  // 「你：／目標：」兩行小字只在準備畫面顯示（唱歌中一秒換好幾次、沒人讀得了）
  if (ui.state === 'ready'){ $('rdYou').textContent = '你：' + label(near); $('rdTarget').textContent = S ? S.tgtTxt : ''; }
  else { $('rdYou').textContent = ''; $('rdTarget').textContent = ''; }
  if (off){ if (!ui.offSince) ui.offSince = now; } else ui.offSince = 0;
  // singing an octave below/above the target is fine: say so once it lasts 2 s
  if (fold && !listen){ if (ui.octSign !== fold){ ui.octSign = fold; ui.octSince = now; } if (now - ui.octSince > 2000){ const c = $('octChip'); c.textContent = fold < 0 ? '你唱低八度，沒問題 ✓' : '你唱高八度，沒問題 ✓'; c.hidden = false; } }
  else if (!fold){ if (ui.octSign !== 0){ ui.octSign = 0; ui.octSince = now; } if (now - ui.octSince > 1200) $('octChip').hidden = true; }
  // 線離彩帶多遠＝你跟原唱差多少（就是拿來判斷的那個 err），所以位置和顏色永遠一致：在彩帶上就是綠的，離開就是白的。
  // 彩帶畫在整數音上、原唱實際常差零點幾個音，直接畫你的音高會「離得遠卻是綠的」。只管畫面；下面的 takePts 和分數用原本的音高。換字換音時用 45 毫秒滑過去，跟彩帶的轉彎一樣，不會跳
  const tm = tgt && tgt.conf === 'high' ? tgt.midi + ktv.melShift : null, v = ui.vd, at = tm != null ? tm + err / 100 : shown;
  v.m = v.t == null || now - v.t > 150 ? at : v.m + (at - v.m) * (1 - Math.exp((v.t - now) / 45)); v.t = now;
  // mv＝正從一個音移到另一個音，那一小段畫成淡線
  ktv.pts.push({t:now, lt: flt, m: v.m, fold: fold || 0, cls: vd, mv: Math.abs(at - v.m) > .6, tgt: judged ? tm : null}); trimPts(now);
  if (ui.state === 'singing' && flt != null) (ktv.takePts || (ktv.takePts = [])).push({lt: flt, m: shown, cls: judged || cls === 'tail' || cls === 'slide' ? cls : 'neutral'});
  if (scoring()){ lfrPush(fr, midi, J.sliding); ktvScore(fr, judged, cls === 'good', err, !!(tgt && tgt.conf === 'high')); }
}
function trimPts(now){ while (ktv.pts.length && now - ktv.pts[0].t > 12000) ktv.pts.shift(); }
function ktvScore(fr, judged, ok, err, confWord){
  const k = fr ? fr.k : -1; if (k<0 || !ktv.stats[k]) return;
  const s = ktv.stats[k]; s.heard++;
  if (fr.w >= 0) wstat(k, fr.w).h++;
  if (!judged){
    if (s.heard === 30 || (s.heard > 30 && s.heard % 18 === 0)) syncLyDot(k);
    return;
  }
  s.n++; if (ok) s.ok++;
  // 整句偏多少的分布（每 25 音分一格、−300～+300）：唱完分得出「整句穩穩偏低」還是「音在晃」（只記有把握的音）
  if (confWord && isFinite(err)){ const eh = s.eh || (s.eh = new Array(25).fill(0)); eh[Math.max(0, Math.min(24, Math.round(err / 25) + 12))]++; }
  if (fr.w >= 0){ const w = wstat(k, fr.w); w.n++; if (ok) w.ok++; w.err += err; if (confWord) w.conf = true; }
  if (s.heard === 30 || (s.heard > 30 && s.heard % 12 === 0)) syncLyDot(k);
  if (ktv.drill && ktv.drill.phase !== 'listen') ktv.drill.cur.push({lt: fr.flt, ok});
}
// a slide-up belongs to the word the note started on; a fall to the line and word of the note's last sound
function ktvEdge(kind, bad, run){
  if (st.mode !== 'ktv' || !run) return;
  if (kind === 'on'){
    if (!run.scored0) return;
    const o = run.on; if (!o || !ktv.stats[o.k]) return;
    const s = ktv.stats[o.k]; s.onN++; if (s.onN === 1) s.firstOn = bad;
    if (bad){ s.onBad++; if (o.w >= 0) wstat(o.k, o.w).slide++; }
  } else {
    if (!run.scored || run.lastK < 0 || !ktv.stats[run.lastK]) return;
    const s = ktv.stats[run.lastK]; s.offN++; s.lastOff = bad;
    if (bad){ s.offBad++; if (run.lastW >= 0) wstat(run.lastK, run.lastW).fall++; }
  }
}

// =====================================================================
// the teacher: one diagnosis per line (rules and wording from the design)
// =====================================================================
function wordOf(k, i){ return ktv.words && ktv.words[k] && ktv.words[k][i] ? ktv.words[k][i][2].trim() : ''; }
const COPY = {
  quiet:  {short:'沒收到聲音', text:()=>'這一句幾乎沒有收到你的聲音。', fix:'可以再大聲一點點，或把麥克風靠近一點。'},
  uncertain:{short:'標準音不確定', text:()=>'這一句的標準音電腦抓得不太確定，先只看開口和收尾。', fix:''},
  line:   {short:'音在晃', text:()=>'這一句大部分的音都還沒站穩，通常是旋律還不夠熟。', fix:'先不要唱歌詞：聽一次 → 用「啦」跟著哼一次 → 再唱歌詞。慢慢來，這一步最值得花時間。'},
  slide:  {short:'開口滑上來', text:X=>(X ? '「'+X+'」' : '這一句的開頭')+'是從下面滑上去的，不是一開口就在音上。', fix:'開口前先在心裡把這個音哼出來，嘴巴一張開就要在那個音上。先用「嗯」哼這個字一次，再唱歌詞。'},
  fall:   {short:'句尾掉了', text:X=>(X ? '「'+X+'」' : '最後一個字')+'唱到最後，音往下掉了。', fix:'唱到最後一刻都維持一樣高。要停的時候直接吸氣把聲音收掉，不要讓聲音慢慢洩掉。'},
  // X 空白＝整句一起偏（線的高低走向對了，只是整句往下／往上移）：不是旋律不熟。size＝「一點點／有點／明顯」，明顯時後面帶「（約 3/4 個半音）」
  low:    {short:X=>X ? '『'+X+'』偏低' : '整句偏低', text:(X,size,amt)=>X ? '「'+X+'」唱得'+size+'偏低'+amt+'。' : '這一句旋律的高低走對了，只是整句都'+size+'偏低'+amt+'，'+(size === '明顯' ? '整句往上提，把音想高一點。' : '整句往上提一點。'),
           fix:X=>X ? '先按「聽原唱」只注意這個字，跟著哼一次。再唱的時候先在心裡聽到那個音再出聲；下巴放鬆、不要壓喉嚨。' : '先按「聽原唱」跟著哼這一句，第一個字就對準原唱的高度，再整句往上提一點唱；下巴放鬆、不要壓喉嚨。'},
  high:   {short:X=>X ? '『'+X+'』偏高' : '整句偏高', text:(X,size,amt)=>X ? '「'+X+'」唱得'+size+'偏高'+amt+'。' : '這一句旋律的高低走對了，只是整句都'+size+'偏高'+amt+'，'+(size === '明顯' ? '整句往下放，把音想低一點。' : '整句往下放一點。'),
           fix:X=>X ? '這個字不用用力推。肩膀和下巴放鬆，把聲音「放」在音上，不是往上頂。先小聲唱一次。' : '整句不用往上推。音量收小一點、肩膀和下巴放鬆，把聲音「放」在音上。先小聲唱一次。'},
  shaky:  {short:'音在晃', text:X=>(X ? '「'+X+'」這個字' : '這一句有一個地方')+'的音在晃，還沒站穩。', fix:'把這個字單獨拉長唱 3 秒，看著線變平再放掉。'},
  almost: {short:'再穩一點', text:()=>'這一句差一點就穩了，有幾個地方還在飄。', fix:'先聽原唱這一句，再用「嗯～」跟著哼一次，哼穩了再唱歌詞。'},
  // 音都對、只是整句比原唱慢／快（ALIGN 挪過時間才對上）：單獨一種結果，不算音不準
  late:   {short:'慢了一點', text:(X,size)=>'這一句的音都唱對了，只是每個字都比原唱慢了約 '+size+' 秒。', fix:'原唱一開口你就開口：前一句唱完就先吸好氣，看著歌詞變色的那一刻出聲。'},
  early:  {short:'搶快了一點', text:(X,size)=>'這一句的音都唱對了，只是每個字都比原唱早了約 '+size+' 秒。', fix:'先聽原唱這一句，等歌詞變色再出聲，不用急著唱。'},
  good:   {short:'✓ 穩', text:()=>'這一句很穩，開口和收尾都乾淨。記住剛剛唱的感覺。', fix:''}
};
// 偏多少的說法（音分；100＝1 個半音）：低 85 音分快一個半音了，不能說「一點點」（12-18 想學唱歌的人複評）
// <45 一點點、45～70 有點、≥70 明顯（明顯的另外寫大約幾個半音，讓人知道要把音想高多少）
function offSize(c){ const a = Math.abs(c); return a >= 70 ? '明顯' : a >= 45 ? '有點' : '一點點'; }
function offAmt(c){
  const a = Math.abs(c); if (!(a >= 70)) return '';
  const q = Math.round(a / 25) / 4;
  // 1.5 要寫「1.5 個半音」：以前寫「1 個半」再接「半音」變成「1 個半半音」（12-18 評審）
  return '（約 ' + (q === 0.75 ? '3/4 個' : q === 1 ? '1 個' : q === 1.25 ? '1 又 1/4 個' : (Math.round(q * 2) / 2) + ' 個') + '半音）';
}
function diag(type, w, k, size, off){
  const c = COPY[type], X = w != null ? wordOf(k, w) : '';
  const amt = (type === 'low' || type === 'high') && size === '明顯' && off && isFinite(off.c) ? offAmt(off.c) : '';
  return {type, w, short: typeof c.short === 'function' ? c.short(X) : c.short, text: c.text(X, size, amt), fix: typeof c.fix === 'function' ? c.fix(X) : c.fix,
    mag: size || null, whole: !!(off && off.whole !== false), cents: off ? Math.round(off.c) : null};
}
// 這一句的燈號（左邊歌詞圓點、上一句旁的結論共用）：整句明顯偏高／偏低跟「音在晃」一樣是紅燈
function diagSev(d){
  if (!d || d.type === 'quiet' || d.type === 'uncertain') return '';
  return d.type === 'good' ? 'good' : (d.type === 'line' || (d.whole && d.mag === '明顯')) ? 'bad' : 'warn';
}
// ===== OFFSET-BEGIN：整句穩穩偏高／偏低（純函式，測試會抽出來）=====
// 大部分有把握的音都在同一邊、而且彼此差不多（中間一半的音擠在一個半音內）＝線的形狀對了、只是整句移了，不是旋律不熟。
// eh＝每 25 音分一格的直方圖（−300～+300，第 12 格＝0）；舊紀錄沒有 eh 時用每個字的平均 words＝[[平均音分, 格數], ...]（至少 2 個字）。
// tol＝綠色帶（音分）。回傳 {c: 中位數（負＝低）, iqr: 中間一半的寬度, same: 在同一邊的比例} 或 null
// 12-18 複評：原唱有滑音／快音的句子，穩穩低 85 音分的人同一邊只有 74%（差 1% 就掉到「音在晃」）→ 同一邊 ≥65% 就算
// （真的亂跑的音，同一邊只有一半左右、中間一半也擠不進一個半音，照樣交給「音在晃」）
const OFFSET = {minN: 30, spread: 100, same: 0.65};
function steadyOffset(eh, words, tol){
  const pts = [], useEh = Array.isArray(eh) && eh.length === 25;
  if (useEh) eh.forEach((c, i) => { if (c > 0) pts.push([(i - 12) * 25, c]); });
  else if (Array.isArray(words)) for (const w of words) if (w && isFinite(w[0]) && w[1] > 0) pts.push([+w[0], +w[1]]);
  let tot = 0; for (const p of pts) tot += p[1];
  if (tot < OFFSET.minN || (!useEh && pts.length < 2)) return null;
  pts.sort((a, b) => a[0] - b[0]);
  const q = f => { let acc = 0; for (const p of pts){ acc += p[1]; if (acc >= f * tot) return p[0]; } return pts[pts.length - 1][0]; };
  const c = q(0.5), iqr = q(0.75) - q(0.25);
  if (!(Math.abs(c) >= (tol || 50)) || iqr > OFFSET.spread) return null;
  let same = 0; for (const p of pts) if (p[0] !== 0 && Math.sign(p[0]) === Math.sign(c)) same += p[1];
  same /= tot;
  return same >= OFFSET.same ? {c, iqr, same} : null;
}
// 不是「整句穩穩偏」（音散得開）、但綠色帶外的音大部分在同一邊：回傳 'low'／'high'，不然 null（真的沒有固定方向才說旋律不熟）
// 12-18 評審：在音上 29% 只寫「旋律還沒記熟」，其實大部分音都偏低
function errDirection(eh, words, tol){
  const t0 = tol || 50; let lo = 0, hi = 0;
  if (Array.isArray(eh) && eh.length === 25) eh.forEach((c, i) => { const e = (i - 12) * 25; if (e < -t0) lo += c; else if (e > t0) hi += c; });
  else if (Array.isArray(words)) for (const w of words) if (w && isFinite(w[0]) && w[1] > 0){ if (w[0] < -t0) lo += w[1]; else if (w[0] > t0) hi += w[1]; }
  const n = lo + hi;
  if (n < 15) return null;
  return lo / n >= 0.7 ? 'low' : hi / n >= 0.7 ? 'high' : null;
}
// 沒有「大部分同一邊」，但是前面的字偏低、後面的字偏高（或反過來），而且兩邊分得開（不是高低交錯）：回傳 {first, second}，不然 null
// 12-18 驗收2：第 8 句在音上 29%，前面一個長字低 80 音分、最後一個長字高 67 音分，卻只寫「旋律還沒記熟」＝沒有方向可練
// words＝依字的順序的 [這個字的平均誤差(音分), 格數]；每個字只看綠色帶外的
function errSplit(words, tol){
  if (!Array.isArray(words)) return null;
  const t0 = tol || 50; let lo = 0, hi = 0, loMax = -1, loMin = 1e9, hiMax = -1, hiMin = 1e9;
  words.forEach((w, i) => {
    if (!w || !isFinite(w[0]) || !(w[1] > 0)) return;
    if (w[0] < -t0){ lo += w[1]; loMax = Math.max(loMax, i); loMin = Math.min(loMin, i); }
    else if (w[0] > t0){ hi += w[1]; hiMax = Math.max(hiMax, i); hiMin = Math.min(hiMin, i); }
  });
  const n = lo + hi;
  if (n < 15 || lo / n < 0.3 || hi / n < 0.3) return null;
  if (loMax < hiMin) return {first: 'low', second: 'high'};
  if (hiMax < loMin) return {first: 'high', second: 'low'};
  return null;   // 高低交錯：真的沒固定模式
}
// ===== OFFSET-END =====
// ===== ALIGN-BEGIN：每句先小範圍對時間再判音準（純函式，測試會抽出來）=====
// 12-18 想學唱歌的人（複評）：音全對、只是慢 0.15 秒 → 每個音的開頭都對到上一個音，在音上掉到 3～51%，診斷混著「旋律沒記熟／偏高／偏低」；
// 低 85 音分＋慢 0.15 秒 → 8 句有 6 句說「音在晃」。
// 改成：一句唱完，把你的線前後挪 −0.3～+0.3 秒（每 0.03 秒試一次），挑「你的線跟標準音形狀最貼」的位置再判音準。
// 形狀用「有幾成的格，誤差離這句誤差的中位數不到綠色帶」量（fit）：整句一起低 85 音分不影響挑位置（偏低照樣說偏低）。
// 挑位置時連音的收尾（最後 25%，判音準時不算）也一起比：不然收尾那段空著，慢 0.15～0.25 秒看起來都一樣貼，會挑錯。
// 只有明顯更貼（對不上的格少掉兩成以上、而且 fit 多 5 個百分點）才挪，判得到的格不能少掉超過四分之一；挪了 ≥0.09 秒另外說「慢了／搶快了」。
const ALIGN = {max: 0.3, step: 0.03, gain: 0.8, minUp: 0.05, keep: 0.75, minFr: 30, timing: 0.09};
function alignMed(v){ if (!v.length) return 0; const a = v.slice().sort((x, y) => x - y), h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; }
// 唱的音 m 差多少音分（正＝偏高）：跟格子 tm 比，或跟原唱這一刻實際唱過的範圍 span＝[最低, 最高] 比（在範圍裡＝0），取比較近的。唱歌中每一格和唱完重算都用這一個
function pitchErr(m, tm, span){
  const e = m - tm; if (!span) return e * 100;
  const e2 = m < span[0] ? m - span[0] : m > span[1] ? m - span[1] : 0;
  return (Math.abs(e2) < Math.abs(e) ? e2 : e) * 100;
}
// fr＝[[歌詞秒, 你唱的音(midi), 開口滑上來不判斷(1/0)], ...]；refAt(t)＝null（沒有格子）／{conf:false}（虛線框）／{tm 目標音, span 原唱這一刻唱的範圍或 null, tail 收尾不判斷, past 已經過了這個音}；
// wAt(t)＝這一刻是第幾個字（-1＝不在字上）；tol＝綠色帶（音分）。挪 s 秒＝拿你在 t 唱的去比標準音在 t−s 的音（s＞0＝你比較慢）
// 判法跟唱歌中每一格一樣（ktvJudge）：真唱高低八度才折八度、跟目標音和原唱那一刻的音取比較近的
function alignJudge(fr, s, refAt, wAt, tol){
  const errs = [], shape = [], eh = new Array(25).fill(0), ws = [];
  let n = 0, ok = 0;
  for (const f of fr){
    if (f[2]) continue;
    const t = f[0] - s, r = refAt(t);
    if (!r || r.conf === false || r.past) continue;
    const m = f[1], diff = m - r.tm;
    let fold = 0; if (Math.abs(diff) >= 9){ const q = Math.round(diff / 12); if (Math.abs(diff - 12 * q) <= 3.5) fold = q; }
    const sh = m - 12 * fold, e = pitchErr(sh, r.tm, r.span), mid = r.span ? (r.span[0] + r.span[1]) / 2 : r.tm;
    shape.push(pitchErr(sh, r.tm, [mid, mid]));   // 挑位置跟範圍的正中間比：用整段範圍的話，前後挪幾格都一樣貼，「慢了幾秒」會不準
    if (r.tail) continue;   // 收尾：只拿來挑位置，不算音準
    const good = Math.abs(e) <= tol;
    n++; if (good) ok++; errs.push(e);
    eh[Math.max(0, Math.min(24, Math.round(e / 25) + 12))]++;
    const w = wAt ? wAt(t) : -1;
    if (w >= 0){ const x = ws[w] || (ws[w] = {n: 0, ok: 0, err: 0, conf: true}); x.n++; if (good) x.ok++; x.err += e; }
  }
  const med = alignMed(errs), sm = alignMed(shape);
  let fit = 0; for (const e of shape) if (Math.abs(e - sm) <= tol) fit++;
  return {shift: s, n, ok, eh, ws, med, fit: shape.length ? fit / shape.length : 0, spread: alignMed(shape.map(e => Math.abs(e - sm)))};
}
// 回傳最貼的位置（shift＝挪了幾秒，0＝不用挪）；判得到的格太少＝null
function alignLine(fr, refAt, wAt, tol){
  if (!fr || fr.length < ALIGN.minFr) return null;
  const base = alignJudge(fr, 0, refAt, wAt, tol);
  if (base.n < ALIGN.minFr) return null;
  let best = base;
  const steps = Math.round(ALIGN.max / ALIGN.step);
  for (let i = 1; i <= steps; i++){
    for (const sg of [1, -1]){
      const r = alignJudge(fr, +(sg * i * ALIGN.step).toFixed(3), refAt, wAt, tol);
      if (r.n < Math.max(ALIGN.minFr, base.n * ALIGN.keep)) continue;
      // 一樣貼的時候看誤差散得多開，再一樣就留比較小的挪動（迴圈由近到遠）
      if (r.fit > best.fit + 1e-9 || (Math.abs(r.fit - best.fit) <= 1e-9 && r.spread < best.spread - 1e-9)) best = r;
    }
  }
  return best !== base && (1 - best.fit) <= (1 - base.fit) * ALIGN.gain && best.fit - base.fit >= ALIGN.minUp ? best : base;
}
// 挪了多少才算「慢了／搶快了」：回傳 {dir:'late'|'early', sec} 或 null
function alignTiming(al){ return al && isFinite(al.shift) && Math.abs(al.shift) >= ALIGN.timing ? {dir: al.shift > 0 ? 'late' : 'early', sec: Math.abs(al.shift)} : null; }
// ===== ALIGN-END =====
// 唱歌中每一格怎麼判（ktvJudge）的同一套目標：給 alignLine 用
function alignRefAt(t){
  const n = targetAt(t); if (!n) return null;
  if (n.conf !== 'high') return {conf: false};
  const tm = n.midi + ktv.melShift;
  return {tm, span: refSpanAt(t, tm), tail: inTail(n, t), past: t > n.t + n.d};
}
// 這句對好時間的數字（存在 stats[k].al，跟著完整紀錄一起存，「看這次」也用同一份）。live＝唱這句的途中（左邊圓點）：最多每 0.5 秒重算一次
function lineAlign(k, live){
  const s = ktv.stats && ktv.stats[k]; if (!s) return null;
  const fr = ktv.lfr && ktv.lfr[k];
  if (!(s.al && s.al.h === s.heard) && fr && fr.length && s.ref && ktv.melody && !ktv.solo){
    const at = ktv.lfrCalc || (ktv.lfrCalc = []), now = performance.now();
    if (!(live && s.al && now - (at[k] || 0) < 500)){
      at[k] = now;
      const r = alignLine(fr, alignRefAt, ktv.words && ktv.words[k] && ktv.words[k].length ? t => wordAt(k, t) : null, st.tol);
      s.al = r ? {h: s.heard, shift: r.shift, n: r.n, ok: r.ok, med: Math.round(r.med), eh: r.eh,
                  ws: r.ws.map(x => x ? {n: x.n, ok: x.ok, err: Math.round(x.err), conf: true} : null)} : {h: s.heard, shift: 0};
    }
  }
  return s.al && s.al.n != null ? s.al : null;
}
// 判這句用的數字：有對過時間（挪過）就用對好的；字的開口滑上來／句尾往下掉、聽到幾格照原本
function lineView(k, live){
  const s = ktv.stats[k], ws = ktv.wstats[k] || [], al = s ? lineAlign(k, live) : null;
  if (!al) return {s, ws, al: null};
  if (!al.shift) return {s: Object.assign({}, s, {med: al.med}), ws, al};   // 不用挪：數字照唱歌中的，只多一個準確的「偏多少」
  const aw = al.ws || [], len = Math.max(ws.length, aw.length), ws2 = [];
  for (let i = 0; i < len; i++){
    const o = ws[i], a = aw[i];
    if (!o && !a) continue;
    ws2[i] = {h: o ? o.h : 0, slide: o ? o.slide : 0, fall: o ? o.fall : 0, n: a ? a.n : 0, ok: a ? a.ok : 0, err: a ? a.err : 0, conf: !!(a && a.conf)};
  }
  return {s: Object.assign({}, s, {n: al.n, ok: al.ok, eh: al.eh, med: al.med}), ws: ws2, al};
}
function lineOkN(k){ const v = lineView(k); return v.s ? {ok: v.s.ok, n: v.s.n} : {ok: 0, n: 0}; }
// 慢了／搶快了：音也有問題時當成第二件事接在後面（燈號照音準的）；音都對時自己就是這句的結果
function withTiming(d, tm){
  if (!tm || d.type === 'quiet' || d.type === 'uncertain') return d;
  const sec = (Math.round(tm.sec * 20) / 20).toFixed(2).replace(/0$/, '');
  if (d.type === 'good'){ const t = diag(tm.dir, null, -1, sec); t.timing = {dir: tm.dir, sec: +sec}; return t; }
  d.timing = {dir: tm.dir, sec: +sec};
  d.short += tm.dir === 'late' ? '・慢了一點' : '・搶快了一點';
  d.text += tm.dir === 'late' ? '另外每個字都比原唱慢了約 ' + sec + ' 秒，原唱一開口你就開口。' : '另外每個字都比原唱早了約 ' + sec + ' 秒，等歌詞變色再出聲。';
  return d;
}
function diagnoseLine(k, live){
  const V = lineView(k, live), s = V.s, ws = V.ws;
  if (!s || s.heard < 30) return diag('quiet');
  return withTiming(diagnoseCore(k, s, ws), alignTiming(V.al));
}
function diagnoseCore(k, s, ws){
  const noW = !s.wt;   // no word timing (or singing alone): use the line's own onset/ending counts
  const all = ws.map((w,i)=>({w,i})).filter(x => x.w);
  const sl = all.find(x => x.w.slide), fl = [...all].reverse().find(x => x.w.fall);
  const slide = () => sl ? diag('slide', sl.i, k) : (noW && s.onBad > 0 ? diag('slide', null, k) : null);
  const fall = () => fl ? diag('fall', fl.i, k) : (noW && s.offBad > 0 ? diag('fall', null, k) : null);
  if (s.ref && s.n < 30) return slide() || fall() || diag('uncertain');   // nearly all targets uncertain: only onsets and endings
  const ratio = s.n ? s.ok / s.n : 0;
  // 只拿足夠長度的字（≥14 幀 ≈ 0.23 秒）算走音，避免短過渡字或自然流行滑音把整句一票否決打成紅／黃燈
  const judged = all.filter(x => x.w.n >= 10), conf = judged.filter(x => x.w.conf);
  const majorOff = conf.filter(x => x.w.n >= 14 && x.w.ok / x.w.n < 0.4 && Math.abs(x.w.err / x.w.n) >= 45);
  const badPitchCnt = conf.filter(x => x.w.ok / x.w.n < 0.4).length;
  const goodCut = s.ref ? 0.65 : 0.70;
  // 0) 整句穩穩偏低／偏高（跟原唱比）先講：再差也是「整句偏低」，不能說成旋律不熟（12-18 想學唱歌的人：穩穩低 85 音分被說「旋律沒記熟」）
  if (s.ref && ratio < goodCut){
    const off = steadyOffset(s.eh, s.eh ? null : conf.map(x => [x.w.err / x.w.n, x.w.n]), st.tol);
    // 偏多少：有逐格紀錄就用真正的中位數（直方圖一格 25 音分，低 85 會被算成 75 或 100）
    if (off){ const c = isFinite(s.med) && Math.sign(s.med) === Math.sign(off.c) ? s.med : off.c; return diag(c < 0 ? 'low' : 'high', null, k, offSize(c), {c, iqr: off.iqr, same: off.same}); }
  }
  // 1) 紅燈：真的整句大面積偏離（<42% 或超過半數有把握字明顯不在音上）
  if (ratio < 0.42 || (conf.length >= 3 && badPitchCnt >= Math.ceil(conf.length * 0.6))){
    const d0 = diag('line'), dir = s.ref ? errDirection(s.eh, s.eh ? null : conf.map(x => [x.w.err / x.w.n, x.w.n]), st.tol) : null;
    if (dir){   // 有固定方向就直接說（還是紅燈：整句沒站穩）
      d0.dir = dir; d0.short = dir === 'low' ? '多半偏低' : '多半偏高';
      d0.text = '這一句大部分的音都' + (dir === 'low' ? '偏低' : '偏高') + '，音還沒站穩。';
      d0.fix = COPY[dir].fix('');
    } else if (s.ref){
      const sp = errSplit(conf.map(x => [x.w.err / x.w.n, x.w.n]), st.tol);
      if (sp){   // 前面偏一邊、後面偏另一邊：寫出來，不要只說「沒記熟」
        const nm = v => v === 'low' ? '偏低' : '偏高';
        d0.mix = sp; d0.short = '前面' + nm(sp.first) + '、後面' + nm(sp.second);
        d0.text = '這一句前面的字' + nm(sp.first) + '、後面的字' + nm(sp.second) + '，音還沒站穩。';
      }
    }
    return d0;
  }
  // 2) 綠燈：整體準度達標（有標準音 ≥65%、無標準音 ≥70%）且沒有明顯長字走音，大方給綠燈（流行歌自然微滑收尾不連坐否決）
  if (ratio >= goodCut && majorOff.length === 0) return diag('good');
  // 3) 黃燈：優先挑最明顯偏高／偏低的長字，再看開口滑／句尾掉／微晃
  const lhPool = majorOff.length ? majorOff : conf.filter(x => x.w.ok / x.w.n < 0.5 && Math.abs(x.w.err / x.w.n) >= 40);
  const lh = lhPool.slice().sort((a,b) => Math.abs(b.w.err / b.w.n) - Math.abs(a.w.err / a.w.n))[0];
  if (lh){ const mean = lh.w.err / lh.w.n; return diag(mean < 0 ? 'low' : 'high', lh.i, k, offSize(mean), {c: mean, whole: false}); }
  const e = slide() || fall(); if (e) return e;
  const un = conf.filter(x => x.w.ok / x.w.n < 0.5).sort((a,b) => (a.w.ok / a.w.n) - (b.w.ok / b.w.n))[0];
  if (un) return diag('shaky', un.i, k);
  return diag('almost');
}
function showVerdict(k){
  const e = $('kVerdict');
  if (k < 0 || !ktv.stats[k] || ktv.stats[k].heard < 30){ e.hidden = true; return; }
  const d = diagnoseLine(k);
  if (d.type === 'uncertain' || d.type === 'quiet'){ e.hidden = true; return; }
  let shortTxt = d.short;
  if (ui.klineMode){
    const km = { good: '漲停鎖死 🔥', low: '跌破季線 ⚠', high: '追高過熱', slide: '低開追高 ↗', fall: '殺尾盤 ↘', shaky: '區間洗盤 〰', almost: '站穩均線 ▲', line: '跌停熔斷 📉', late: '慢半拍進場 ⏱', early: '搶先進場 ⏱' };
    if (km[d.type]) shortTxt = km[d.type];
  }
  e.textContent = shortTxt; e.className = 'verdict ' + (diagSev(d) || 'warn'); e.hidden = false;
}

// =====================================================================
// focus reminder, progress
// =====================================================================
// 這一筆能不能畫進進步曲線、當「上次」：紀錄有 quality（D 標的）就照 quality.curve；沒有的話，ref 標了外放的原唱太多（leak）也不算
function notScored(x){
  if (!x) return false;
  const q = x.quality;
  if (q && typeof q === 'object' && typeof q.curve === 'boolean') return q.curve === false;
  const r = x.ref; return !!(r && r.comparable === false && Array.isArray(r.not_comparable) && r.not_comparable.includes('leak'));
}
// 列表上的說明：不算成績的寫原因（不讓它從列表消失）
function notScoredTxt(x){
  const q = x && x.quality, lb = q && q.label ? String(q.label) : '';
  return (lb && lb !== '乾淨' ? lb : '大多是原唱／外放') + '，不算成績';
}
const okEntry = x => x && x.type === 'song' && !x.too_short && (x.slide_in_frac != null || x.fall_frac != null || x.local_dev != null) && !notScored(x);
async function loadHistory(){
  const song = ktv.song;
  let h = [], start = null;
  if (ktv.server && song){ try { const j = await (await fetch('/api/history?song='+encodeURIComponent(song))).json(); h = (j.history||[]).filter(okEntry); start = okEntry(j.start) ? j.start : null; } catch(e){} }
  if (song !== ktv.song) return;
  ktv.hist = h; ktv.histStart = start;
  setFocusFrom(h[h.length-1] || null); renderTrio();
}
// 有「跟原唱比」的數字（result.ref）的練習：「這次專心練」用小幫手老師挑的那一件事（coach.focus），兩邊不會講不同的事。
// 老師挑的記在這台電腦（sing-focus:<歌>）；換電腦或清掉了，就去 /api/takes 拿那一次的老師建議。
function rememberCoachFocus(song, file, coach){
  const f = coach && coach.focus, t = f && (f.do || f.title);
  if (song && file && t) sset('sing-focus:' + norm(song), {file, title: String(t), do: !!(f && f.do), kind: f.kind || ''});
}
const focusTried = new Set();
async function fetchCoachFocus(r){
  const song = r.song || ktv.song; if (!ktv.server || !song || focusTried.has(r.file)) return;
  focusTried.add(r.file);
  try {
    const j = await (await fetch('/api/takes?song=' + encodeURIComponent(song))).json();
    const e = (j.takes || []).find(x => x.file === r.file);
    if (e && e.coach && e.coach.focus && e.coach.focus.title){
      rememberCoachFocus(song, r.file, e.coach);
      const last = ktv.hist && ktv.hist[ktv.hist.length-1];
      if (last && last.file === r.file && norm(song) === norm(ktv.song)) setFocusFrom(last);
    }
  } catch(e){}
}
function coachFocusTitle(r, coach){
  if (!r || !r.ref || !r.file) return null;
  const song = r.song || ktv.song;
  if (coach && coach.focus && (coach.focus.do || coach.focus.title)){ rememberCoachFocus(song, r.file, coach); return String(coach.focus.do || coach.focus.title); }
  const s = sget('sing-focus:' + norm(song), null);
  if (s && s.file === r.file && s.title) return s.title;
  fetchCoachFocus(r); return null;
}
// E10：唱歌中的大字提示＝「這次專心練」的動作版短句（最多 12 個字，眼睛一掃就懂）。純函式，測試會抽出來。
// 沒有對應的（原唱測試、外放、清唱這種「唱之前就要處理」的事）就不顯示，不在唱的時候講。
function focusCue(f){
  if (!f || typeof f !== 'object') return null;
  const MAP = {
    pitch: '一開口就在原唱的音上', unverified: '一開口就在原唱的音上', pitch_noref: '一開口就在原唱的音上',
    pitch_flat: '先在心裡哼到這個音', pitch_sharp: '下巴放鬆，音別推高', pitch_high_flat: '高音像說話一樣輕鬆',
    slide_in: '一開口就在音上', slide: '一開口就在音上', onset: '一開口就在音上',
    fall: '句尾穩住，別往下掉', breath: '先吸好氣，撐到句尾', rhythm: '原唱開口你就開口',
    stable: '這個音站穩，不要晃', transposed: '先對好第一個音', lines_ok: '用同樣的方法唱', none: '維持上次的唱法',
    first: '放輕鬆，跟著唱就好',
    leak: null, orig_test: null, solo: null, rough: null, short: null
  };
  const k = String(f.kind || '');
  if (k === 'cant_measure'){ const d = String(f.do || ''); return /長音/.test(d) ? '長音撐到原唱停' : '唱出聲音，別用唸的'; }
  if (Object.prototype.hasOwnProperty.call(MAP, k)) return MAP[k];
  // 舊紀錄沒存 kind：從文字猜；猜不到但老師的短句本來就夠短就照用
  const t = String(f.do || f.title || '').replace(/^這次專心練：/, '').replace(/\s*[（(][^（）()]*[）)]\s*$/, '').trim();
  if (!t) return null;
  if (/哼/.test(t)) return MAP.pitch_flat;
  if (/開口|滑/.test(t)) return MAP.slide_in;
  if (/句尾|往下掉/.test(t)) return MAP.fall;
  if (/站穩|晃/.test(t)) return MAP.stable;
  if (/音上|音準/.test(t)) return MAP.pitch;
  return Array.from(t).length <= 12 ? t : null;
}
// E10：下一句的大字提示該不該出現：回傳要提示的句號（-1＝不顯示）。
// 句子開始前 lead 秒內、上一句已經唱完（0.15 秒）才出現；能顯示的時間不到 minWin 秒（句子緊接著）就不顯示，免得一閃而過。
function bigCueLine(T, ends, lt, lead, minWin){
  if (!Array.isArray(T) || lt == null || !isFinite(lt)) return -1;
  lead = lead == null ? 2 : lead; minWin = minWin == null ? 0.8 : minWin;
  const u = lastLE(T, lt) + 1;
  if (u >= T.length) return -1;
  const from = Math.max(T[u] - lead, u > 0 && ends && isFinite(ends[u-1]) ? ends[u-1] + 0.15 : -1e9);
  if (T[u] - from < minWin || lt < from) return -1;
  return u;
}
function setFocusFrom(r, coach){
  let t, fo;
  const cf = coachFocusTitle(r, coach);
  if (cf){
    const sh = cf.replace(/\s*[（(][^（）()]*[）)]\s*$/, '').replace(/^這次專心練：/, '');
    const s = r && sget('sing-focus:' + norm(r.song || ktv.song), null);
    const k = coach && coach.focus ? coach.focus.kind : (s && s.file === r.file ? s.kind : '');
    fo = {kind: k || '', do: sh};
    t = '專心：' + (focusCue(fo) || sh);
  }
  else if (!r){ fo = {kind: 'first'}; t = '專心：' + focusCue(fo) + '（第一次唱，先不用管準不準）'; }
  else {
    const issues = [];
    if (r.slide_in_frac >= 0.35) issues.push([r.slide_in_frac, 'slide_in']);
    if (r.fall_frac >= 0.65) issues.push([r.fall_frac, 'fall']);
    if (r.local_dev != null && r.local_dev >= 21) issues.push([(r.local_dev-20)/10, 'stable']);
    issues.sort((a,b)=>b[0]-a[0]);
    fo = {kind: issues.length ? issues[0][1] : 'stable'}; t = '專心：' + focusCue(fo);
  }
  ktv.focusObj = fo; ktv.focusText = t; if (ui.state !== 'drill' && ui.state !== 'singing') $('kFocus').textContent = t;   // one focus per take: never change it mid-take
}
function songMap(){ return ktv.song ? sget('sing-map:'+norm(ktv.song), []) : []; }
function setMapStates(list, s){ const m = songMap(); for (const k of list){ if (m[k] === 'learned' && s !== 'learned') continue; if (m[k] === 'tomorrow' && s === 'sung') continue; m[k] = s; } sset('sing-map:'+norm(ktv.song), m); buildMap(); }
function buildMap(){
  const box = $('songMap'); box.textContent = ''; const m = songMap();
  ktv.lines.forEach((t,k) => { const i = el('i', m[k] || ''); i.title = '第 '+(k+1)+' 句'; i.onclick = () => onLineClick(k); box.appendChild(i); });
}
function renderTrio(){
  const box = $('trio'); box.textContent = '';
  // last 7 days: one rest day a week is part of the plan
  const days = sget('sing-days', []), wk = el('div', null); wk.id = 'week'; wk.appendChild(document.createTextNode('這 7 天：'));
  for (let i = 6; i >= 0; i--){ const d = new Date(); d.setDate(d.getDate() - i); const dot = el('i', days.includes(ymd(d)) ? 'on' : null); dot.title = ymd(d).slice(5); wk.appendChild(dot); }
  box.appendChild(wk);
  const h = ktv.hist || []; if (!h.length) return;
  const st0 = ktv.histStart, s = (st0 && h.find(x => x.file === st0.file)) || st0 || h.find(x => x.baseline) || h[0];
  const p = h.length > 2 ? h[h.length-2] : null, c = h[h.length-1];
  const seq = [s, p, c].filter(Boolean).filter((x,i,a)=>a.findIndex(y => y.file === x.file)===i);
  box.appendChild(el('div', null, (seq.length > 1 ? (seq.length === 3 ? '起點 → 上次 → 這次' : '起點 → 這次') : '起點') + '（皆 0–100%，越高越好）'));
  const invPct = v => v == null ? null : Math.max(0, Math.min(1, 1 - v));
  const stabPct = v => v == null ? null : Math.max(0, Math.min(1, 1 - v / 40));
  const addBarRow = (lab, vals, origVal, rawTip) => {
    const curV = vals[vals.length - 1], prevV = vals.length >= 2 ? vals[vals.length - 2] : null;
    const d = el('div');
    d.style.cssText = 'display:flex;flex-direction:column;gap:3px;margin:4px 0';
    if (rawTip) d.title = rawTip;
    const top = el('div');
    top.style.cssText = 'display:flex;align-items:baseline;justify-content:space-between;gap:6px;flex-wrap:wrap';
    const left = el('span');
    left.append(document.createTextNode(lab + '：'), el('b', null, vals.map(v => v == null ? '–' : pctTxt(v)).join(' → ')));
    if (curV != null && prevV != null){
      const diff = Math.round((curV - prevV) * 100);
      if (diff !== 0){
        const badge = el('span', null, (diff > 0 ? ' ↑ +' : ' ↓ ') + diff + '%');
        badge.style.cssText = 'font-size:11.5px;font-weight:700;color:' + (diff > 0 ? 'var(--good)' : 'var(--bad)');
        left.appendChild(badge);
      }
    }
    top.appendChild(left);
    if (origVal != null) top.appendChild(el('span', 'small', '原唱 ' + pctTxt(origVal)));
    d.appendChild(top);
    if (curV != null){
      const track = el('div');
      track.style.cssText = 'position:relative;height:5px;border-radius:999px;background:rgba(255,255,255,.08);overflow:visible';
      const fill = el('div');
      fill.style.cssText = 'height:100%;border-radius:999px;width:' + Math.round(curV * 100) + '%;background:' + (curV >= 0.75 ? 'var(--good)' : (curV >= 0.5 ? 'var(--accent)' : 'var(--warn)'));
      track.appendChild(fill);
      if (origVal != null){
        const mk = el('div');
        mk.title = '原唱基準：' + pctTxt(origVal);
        mk.style.cssText = 'position:absolute;top:-2px;bottom:-2px;width:2px;border-radius:2px;background:#c896ff;left:' + Math.round(origVal * 100) + '%';
        track.appendChild(mk);
      }
      d.appendChild(track);
    }
    box.appendChild(d);
  };
  if (seq.some(x => inTuneOf(x) != null)){
    addBarRow('整首音準', seq.map(x => inTuneOf(x)), null, '在原唱標準音上的比例（越高越準）');
  }
  addBarRow('起音乾脆度', seq.map(x => invPct(x.slide_in_frac)), invPct(origStat('slide_in_frac')), '100% 減去開口滑上去比例（越高越乾脆）');
  addBarRow('句尾收音穩度', seq.map(x => invPct(x.fall_frac)), invPct(origStat('fall_frac')), '100% 減去句尾往下掉比例（越高越穩）');
  addBarRow('音高穩定度', seq.map(x => stabPct(x.local_dev)), stabPct(origStat('local_dev')), '依音高晃動音分換算（0 音分=100%，40 音分=0%；原始值：' + (c.local_dev != null ? c.local_dev : '–') + ' 音分）');
  if (c.duration && c.duration < 45) box.appendChild(el('div', null, '這次比較短，數字僅供參考'));
}
// 標準音裡原唱自己的數字（分析 B：orig_stats，同一把尺量的）；沒有就不寫參考值
function origStat(k){ const o = ktv.melody && ktv.melody.orig_stats; return o && isNum(o[k]) ? o[k] : null; }
function ladderStep(){ return ktv.mode === 'kara' ? 3 : (ktv.vol <= 40 ? 2 : 1); }
function renderLadder(){
  const e = $('ladder'); e.textContent = ''; if (!ktv.song) return;
  const step = ladderStep(), names = ['跟著原唱','原唱小聲','伴奏版'];
  names.forEach((n, i) => { e.appendChild(i+1 === step ? el('b', null, (i+1)+' '+n) : document.createTextNode((i+1)+' '+n)); if (i < 2) e.appendChild(document.createTextNode(' → ')); });
  const days = sget('sing-green:'+norm(ktv.song)+':'+step, []);
  if (step < 3 && days.length >= 2) e.appendChild(el('div', 'sug', step === 1 ? '可以升一階了：把音樂音量調到 35 左右' : '可以升一階了：換成伴奏版（上面的「伴奏」）'));
  else if (step === 3 && days.length >= 2) e.appendChild(el('div', 'sug', '這首很熟了，可以挑一首新歌'));
}
function renderMelBuildCard(){
  const card = $('melBuildCard'); if (!card) return;
  const strip = ui.state === 'ready' || ui.state === 'singing' || ui.state === 'drill';
  const busy = !!(ktv.melBusy || ktv.syncBusy);
  const hasRef = !!(ktv.melody && ktv.melody.notes && ktv.melody.notes.length);
  const dismissed = ui.melCardDismissed && ui.melCardDismissed === (ktv.videoId || '__cur__');
  const show = !!(strip && !ui.other && !(typeof isListenActive === 'function' && isListenActive() && !ui.listenSingTab) && ktv.song && !ktv.solo && busy && !hasRef && !ktv.melFail && !dismissed);
  card.hidden = !show;
  renderNoRefChip();
}
// 頁面最上面一直顯示：這首歌的標準音現在是什麼狀態
function renderMelChip(){
  renderMelBuildCard();
  const c = $('melChip'); if (!c) return;
  if (!ktv.song || ui.other || !ktv.times || ktv.solo || ui.state === 'singing' || ui.state === 'empty'){ c.hidden = true; return; }   // 唱歌時頂列只留歌名、錄音中、麥克風
  const building = !!(ktv.melBusy || ktv.syncBusy);
  let t, cls, tip;
  if (ktv.helperDown && !ktv.melody){ t = '小幫手斷線'; cls = 'bad'; tip = HELPER_DOWN_TXT; }
  else if (building){ t = '準備音高線'; cls = 'busy'; tip = '第一次播這首歌，正在準備練唱用的音高線，約 1～2 分鐘，之後大家點開就秒出；現在也能先唱。'; }
  else if (ktv.melFail && needsMelody()){ t = '沒有音高線'; cls = 'bad'; tip = ktv.melFail; }
  else if (ktv.pendingMelody){ t = '音高線好了'; cls = 'ok'; tip = '新的音高線準備好了，這次唱完就會換上。'; }
  else if (ktv.capture){ t = '錄音高線中'; cls = 'busy'; tip = '正在跟著這次播放錄下原唱。唱到整首的 85% 以上，就會開始分析。'; }
  else if (!ktv.melody){
    if (ktv.mode === 'kara'){ t = '伴奏沒音高線'; cls = 'none'; tip = '伴奏版沒有人聲，抓不到標準音。先用「原唱」版唱完整首一次。'; }
    else if (!ktv.words){ t = '沒有音高線'; cls = 'none'; tip = '這首只有整句的歌詞時間，抓不到每個字的標準音。'; }
    else if (deferMelodyDownload()){ t = '開唱時建立'; cls = 'none'; tip = deferMelodyTip(); }
    else { t = '還沒音高線'; cls = 'none'; tip = '選「原唱」版時小幫手會自動下載原唱的聲音來抓，大約 1～2 分鐘；自動下載失敗時，唱完整首一次也會順便抓。'; }
  }
  else if (needsMelody()){
    if (deferMelodyDownload()){ t = '開唱時更新'; cls = 'old'; tip = '這份是舊方法抓的。' + deferMelodyTip(); }
    else { t = '音高線舊版'; cls = 'old'; tip = '這份是舊方法抓的，比較不準。選「原唱」版時會自動在背景換成新的（約 1～2 分鐘）。'; }
  }
  else {
    const ns = (ktv.melody && ktv.melody.notes) || [];
    const solid = ns.filter(x => x.conf === 'high').length;
    const pct = ns.length ? Math.round(100 * solid / ns.length) : 0;
    t = ns.length ? (window.matchMedia && window.matchMedia('(max-width:1380px)').matches ? (pct + '% 音可打分') : ('這首 ' + pct + '% 的音可以打分')) : '音高線好了';   // 新手 12-04：「標準音 76%」會被當成自己的分數；<=1380px 精簡字數讓頂列調性與升降半音不截斷
    cls = 'ok';
    tip = (ns.length ? ('這不是你的分數：這首歌有 ' + pct + '% 的音電腦有把握（實心框 ' + solid + ' / 共 ' + ns.length + ' 個音），只拿這些音給你打分；虛線框的音只給你參考。\n') : '') + '這是先分離人聲再抓的新標準音，之後唱不會再重抓。想重來可以點「重新抓標準音」。';
  }
  c.textContent = t;
  c.className = 'chip mel-' + cls; c.title = tip; c.onclick = e => { e.stopPropagation(); openMelPanel(tip); }; c.hidden = false;
  if (typeof syncSingMetaUI === 'function') syncSingMetaUI();
}
function renderTitle(){
  const stp = $('kSingTop');
  if (stp) {   // 練唱已整合進統一舞台「歌詞／練唱／吉他譜」三頁分頁，隱藏頂列重複的「練唱」鈕避免功能重疊與誤切舊版
    stp.hidden = true;
    stp.setAttribute('aria-pressed', 'false');
    stp.classList.remove('on');
  }
  const stEl = $('songTitle');
  if (stEl) stEl.dataset.vid = String(ktv.videoId || '');
  renderMelChip(); renderFit(); renderFavBtn();
  const topAdd = $('topAddPlBtn');
  if (topAdd) topAdd.hidden = !(ktv.song && ktv.videoId && ui.state !== 'singing' && ui.state !== 'empty' && !ktv.rec);
  const nb = $('navBackBtn');
  if (nb) nb.hidden = (!ui.other && ui.state === 'empty') || ui.state === 'singing' || !!ktv.rec;
  const sing = ui.state === 'singing';   // 唱歌時頂列只留歌名（調會轉，頂列不寫）
  // 驗收第三批第 10 項：「D# 調」只在練唱頁（準備／唱完）顯示，聽歌、歌單、紀錄、首頁都不寫
  const onPractice = !sing && !ui.other && !ui.listenMode && (ui.state === 'ready' || ui.state === 'review' || ui.state === 'drill');
  let keyTxt = '', ks = 0;
  if (st.keyKnown && st.key != null && onPractice){
    const KEY_DISP = ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
    ks = (typeof mix !== 'undefined' && mix && mix.keyShift) ? Math.round(mix.keyShift) : 0;
    if (ks !== 0){
      const shiftedName = KEY_DISP[(st.key + ks + 120) % 12];
      keyTxt = '・' + shiftedName + ' 調（' + (ks > 0 ? '+' + ks : ks) + '）';
    } else {
      keyTxt = '・' + KEY_DISP[st.key] + ' 調';
    }
  }
  stEl.textContent = '';
  if (ktv.song && ui.state !== 'empty'){
    stEl.appendChild(el('span', 'stName', ktv.song));
    if (keyTxt) stEl.appendChild(el('span', ks !== 0 ? 'stKey shifted' : 'stKey', keyTxt));
  }
  if (typeof syncSingMetaUI === 'function') syncSingMetaUI();
  const canArt = !!(ktv.artist && ktv.song && !sing && ui.state !== 'empty');
  stEl.classList.toggle('hasArt', canArt);
  stEl.title = canArt ? ('點擊查看「' + ktv.artist + '」熱門歌與專輯') : '';
  stEl.onclick = canArt ? (() => openArtistPage(ktv.artist, songMetaSt && songMetaSt.cur && songMetaSt.cur.artist_bid)) : null;
  if (typeof syncSongMetaUI === 'function') syncSongMetaUI();
  if (typeof syncVinylAmbient === 'function') syncVinylAmbient(ktv.videoId);
  if (typeof syncMiniDock === 'function') syncMiniDock();
  if (typeof syncMediaSession === 'function') syncMediaSession();
  const s = ktv.session, c = $('stepChip');
  if (!ktv.song || !s || ui.other || sing || ui.state === 'empty'){ c.hidden = true; return; }
  const steps = ['① 唱一次', '② 練 3 句', '③ 再唱一次'];
  c.textContent = ''; steps.forEach((t, i) => { c.appendChild(el(i+1 === s.step ? 'b' : 'span', null, t)); if (i < 2) c.appendChild(document.createTextNode(' → ')); });
  c.hidden = false;
}
