// Nightjar UI. State lives in `db`, saved through the Android bridge (or localStorage in a browser).
(function () {
'use strict';
const C = Core, Native = window.Native; // Core is a global const from core.js, not a window property
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Icons: one 24px stroke family (2px, round). I('name') = icon; I('name', 'Label') = icon + label
const ICONS = {
  back: '<path d="M15 18l-6-6 6-6"/>', next: '<path d="M9 18l6-6-6-6"/>', chevDown: '<path d="M6 9.5l6 6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M18 13l-6 6-6-6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', pause: '<path d="M9 5.5v13M15 5.5v13"/>',
  import: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>', backup: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 20h14"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  shapes: '<rect x="6.5" y="3.5" width="11" height="17" rx="1.5"/><path d="M6.5 9h11M6.5 14.5h11M10.2 3.5v17M13.8 3.5v17"/>',
  music: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.3 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.3-3.8-8.5s1.2-6.1 3.8-8.5z"/>',
  band: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.6-3.3 2.8-5.2 5.5-5.2s4.9 1.9 5.5 5.2"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.6c2.6-.5 4.5 1.2 5 4.4"/>',
  text: '<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
  wifi: '<path d="M2.5 9.2a14 14 0 0 1 19 0M5.6 12.5a9.5 9.5 0 0 1 12.8 0M8.7 15.7a5 5 0 0 1 6.6 0"/><circle cx="12" cy="19.2" r="1.3" fill="currentColor" stroke="none"/>',
  save: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>',
};
const I = (n, label) => `<svg class=i viewBox="0 0 24 24" aria-hidden=true>${ICONS[n]}</svg>${label ? `<span>${label}</span>` : ''}`;
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const PREFS = { inst: 'guitar', light: false, font: 22, fontTwo: 30, strip: true, stripTwo: false, fullTwo: true, shapes: {}, syncName: '', singer: false };
const MIN_FONT = 18; // smallest size we auto-fit down to: still readable on a stand

let db = { songs: [], setlists: [], bands: [], prefs: {} };
try {
  const raw = Native ? Native.load() : localStorage.getItem('nightjar');
  if (raw) db = Object.assign(db, JSON.parse(raw));
} catch (e) { console.error(e); }
db.prefs = Object.assign({}, PREFS, db.prefs);
db.bands = db.bands || [];
const save = () => { const s = JSON.stringify(db); Native ? Native.save(s) : localStorage.setItem('nightjar', s); };
const getSong = id => db.songs.find(s => s.id === id) || (sync.song && sync.song.id === id ? sync.song : null); // a led song this tablet doesn't have
const getSet = id => db.setlists.find(s => s.id === id);
// Bands: a song can be in several bands (song.bands = [ids]); a setlist belongs to one (set.band)
const curBand = () => db.bands.find(b => b.id === db.prefs.band) || null;
const bandName = id => (db.bands.find(b => b.id === id) || {}).name || '';
const songInBand = (x, b) => !b || (x.bands || []).includes(b.id);
function joinBand(song, b = curBand()) { if (b && !(song.bands || []).includes(b.id)) song.bands = [...(song.bands || []), b.id]; return song; }

// In-app dialog (Android's own confirm/prompt show an ugly "file://" header). value !== null asks for text.
function ask(title, { value = null, ok = 'OK', danger = false } = {}) {
  return new Promise(res => {
    const old = $('#pop'); if (old) old.remove();
    const p = document.createElement('div'); p.id = 'pop';
    p.innerHTML = `<div class="card dlg">
      <div class=dlgt>${esc(title)}</div>
      ${value !== null ? `<input id=askv value="${esc(value)}" autocomplete=off>` : ''}
      <div class=ctl style="justify-content:flex-end;margin:0"><button data-r=0 class=quiet>Cancel</button>
      <button data-r=1 class="${danger ? 'primary warn' : 'primary'}">${esc(ok)}</button></div></div>`;
    const done = v => { p.remove(); res(v); };
    p.onclick = e => {
      e.stopPropagation();
      const b = e.target.closest('[data-r]');
      if (b) done(b.dataset.r === '1' ? (value !== null ? $('#askv').value.trim() : true) : null);
      else if (!e.target.closest('.card')) done(null);
    };
    document.body.appendChild(p);
    const inp = $('#askv');
    if (inp) { inp.focus(); inp.select(); inp.onkeydown = e => { if (e.key === 'Enter') done(inp.value.trim()); }; }
  });
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 3500);
}

// ---- navigation ----------------------------------------------------------
const stack = [{ v: 'lib', tab: 'songs' }];
const cur = () => stack[stack.length - 1];
let actions = {};
function keepScroll() { const sh = $('#sheet'); if (sh) { cur().scroll = sh.scrollTop; cur().scrollX = sh.scrollLeft; } }
function show(st) { keepScroll(); stack.push(st); render(); }
function replace(st) { stack[stack.length - 1] = st; render(); }
function refresh() { keepScroll(); render(); }
function render() {
  document.body.classList.toggle('light', !!db.prefs.light);
  if (Native && Native.immersive && cur().v !== 'song') Native.immersive(false);
  cancelAnimationFrame(scroller.raf); clearTimeout(scroller.timer);
  closePop();
  const s = cur();
  ({ lib: viewLib, song: viewSong, edit: viewEdit, set: viewSet, find: viewFind })[s.v](s);
}
window.goBack = function () {
  if ($('#pop')) { closePop(); return true; }
  if ($('.modal')) { $('.modal').remove(); refresh(); return true; }
  scroller.state = null;
  if (stack.length > 1) { stack.pop(); render(); return true; }
  return false;
};

document.addEventListener('click', e => {
  const chord = e.target.closest('b[data-c]');
  if (chord) return openChord(chord.dataset.c);
  const menu = $('.menu');
  if (menu && !e.target.closest('[data-a=menu],[data-a=bands]')) menu.remove();
  const el = e.target.closest('[data-a]');
  if (el && actions[el.dataset.a]) return actions[el.dataset.a](el);
  if (e.target.closest('#sheet') && isTwo()) { // landscape tap zones: left third back, right third forward
    const x = e.clientX / innerWidth;
    if (x < 1 / 3) return turn(-1);
    if (x > 2 / 3) return turn(1);
    db.prefs.fullTwo = !db.prefs.fullTwo; save(); return refresh(); // middle: show / hide the controls
  }
  if (e.target.closest('#sheet') && scroller.state) toggleScroll();
});

// ---- library -------------------------------------------------------------
function viewLib(s) {
  const songsTab = s.tab !== 'sets';
  const keyPill = x => { const k = C.pretty(C.keyName(C.shapeKey(x))); return k ? `<div class=key>${esc(k)}</div>` : ''; };
  const b = curBand(), bandSongs = db.songs.filter(x => songInBand(x, b));
  app.innerHTML = `<div class=view><div class=bar><button data-a=bands class=bandbtn aria-label="Choose band"><span>${esc(b ? b.name : db.bands.length ? 'All bands' : 'Nightjar')}</span>${I('chevDown')}</button>
    <div class=tabs><button data-a=tabSongs class="${songsTab ? 'on' : ''}">Songs</button><button data-a=tabSets class="${songsTab ? '' : 'on'}">Setlists</button></div>
    <div class=grow></div>
    <button data-a=create class=primary>${I('plus', songsTab ? 'Song' : 'Setlist')}</button>
    <button data-a=menu class=ib aria-label="More">${I('more')}</button></div>
    <div class=searchrow><label class="search grow">${I('search')}<input id=q placeholder="Search ${songsTab ? bandSongs.length + ' songs' : 'setlists'}" value="${esc(s.q || '')}" autocomplete=off></label>
      ${b && songsTab ? `<button data-a=choose>${I('check', 'Choose songs')}</button>` : ''}
      ${songsTab ? `<button data-a=online>${I('globe', 'Ultimate Guitar')}</button>` : ''}</div>
    <div class=list><div class=grid id=list></div></div></div>`;
  const fill = () => {
    const q = (s.q || '').toLowerCase();
    if (songsTab) {
      const rows = bandSongs.filter(x => (x.title + ' ' + x.artist).toLowerCase().includes(q))
        .sort((a, b) => a.title.localeCompare(b.title));
      const tags = x => !b && db.bands.length > 1 && (x.bands || []).length ? `<span class=tags> · ${esc(x.bands.map(bandName).filter(Boolean).join(', '))}</span>` : '';
      $('#list').innerHTML = rows.map(x => `<div class=card data-a=open data-id="${esc(x.id)}"><div class=grow><div class=t>${esc(x.title)}</div>
        <div class=a>${esc(x.artist) || '&nbsp;'}${tags(x)}</div></div>${keyPill(x)}</div>`).join('')
        || `<div class=empty>${b && !bandSongs.length && !q ? `No songs in ${esc(b.name)} yet.<br><br><button data-a=choose class=primary>${I('check', 'Choose songs from your library')}</button><br><br>or add new ones from Ultimate Guitar.`
          : bandSongs.length ? `Not in ${b ? esc(b.name) : 'your library'}.<br><br><button data-a=online class=primary>${I('globe', `Search Ultimate Guitar for “${esc(s.q)}”`)}</button>` : 'No songs yet.<br>Tap Ultimate Guitar to add songs,<br>or More (top right) › Import file for your JustChords backup (.json) or ChordPro files.'}</div>`;
    } else {
      const rows = db.setlists.filter(x => (!b || x.band === b.id) && x.name.toLowerCase().includes(q));
      $('#list').innerHTML = rows.map(x => `<div class=card data-a=openSet data-id="${esc(x.id)}"><div class=grow><div class=t>${esc(x.name)}</div>
        <div class=a>${x.items.filter(i => i.song).length} songs${!b && x.band ? ' · ' + esc(bandName(x.band)) : ''}</div></div></div>`).join('')
        || `<div class=empty>No setlists${b ? ' for ' + esc(b.name) : ''} yet. Tap + Setlist.</div>`;
    }
  };
  fill();
  $('#q').oninput = e => { s.q = e.target.value; fill(); };
  actions = {
    tabSongs: () => { s.tab = 'songs'; render(); },
    tabSets: () => { s.tab = 'sets'; render(); },
    open: el => show({ v: 'song', id: el.dataset.id }),
    openSet: el => show({ v: 'set', id: el.dataset.id }),
    create: () => {
      if (songsTab) {
        const song = { id: uid('s'), title: '', artist: '', key: null, capo: 0, shift: 0, text: 'Verse 1:\n[C]First line of the [G]song\n\nChorus:\n' };
        db.songs.push(joinBand(song)); show({ v: 'edit', id: song.id, isNew: true });
      } else {
        const set = { id: uid('l'), name: 'New setlist', items: [], band: b ? b.id : undefined };
        db.setlists.push(set); save(); show({ v: 'set', id: set.id });
      }
    },
    import: () => Native ? Native.pick() : $('#filein').click(),
    backup: () => {
      const text = JSON.stringify({ nightjar: 1, songs: db.songs, setlists: db.setlists, bands: db.bands }, null, 1);
      const fn = 'stage-charts-' + new Date().toISOString().slice(0, 10) + '.json';
      if (Native) return Native.saveFile(fn, text);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text])); a.download = fn; a.click();
    },
    theme: () => { db.prefs.light = !db.prefs.light; save(); render(); },
    online: () => show({ v: 'find', q: s.q || '' }),
    sync: () => syncPanel(),
    singer: () => { db.prefs.singer = !db.prefs.singer; save(); render(); toast(db.prefs.singer ? 'Singer mode on: songs show lyrics only.' : 'Singer mode off: chords are back.'); },
    bands: () => {
      if ($('.menu')) return $('.menu').remove();
      const m = document.createElement('div'); m.className = 'menu'; m.style.left = '16px'; m.style.right = 'auto';
      const tick = on => `<span class=tick>${on ? I('check') : ''}</span>`;
      m.innerHTML = [`<button data-a=pickBand data-id="">${tick(!b)}<span>All bands</span></button>`,
        ...db.bands.map(x => `<button data-a=pickBand data-id="${esc(x.id)}">${tick(b && b.id === x.id)}<span>${esc(x.name)}</span></button>`),
        `<div class=gapm></div><button data-a=newBand>${I('plus', 'New band…')}</button>`,
        b ? `<button data-a=renameBand>${I('edit', `Rename ${esc(b.name)}…`)}</button><button data-a=delBand class=danger>${I('trash', `Delete ${esc(b.name)}…`)}</button>` : ''].join('');
      app.appendChild(m);
    },
    pickBand: el => { db.prefs.band = el.dataset.id; save(); render(); },
    newBand: async () => {
      const name = await ask('Name of the band', { value: '', ok: 'Create' });
      if (!name) return;
      const nb = { id: uid('b'), name };
      db.bands.push(nb); db.prefs.band = nb.id; save(); render();
      const loose = db.setlists.filter(l => !l.band).length;
      if (db.songs.length && await ask(`Put all ${db.songs.length} songs in your library into ${name}${loose ? ` (and the ${loose} setlist${loose > 1 ? 's' : ''} with no band)` : ''}? You can change this any time with Choose songs.`, { ok: 'Yes, add them all' })) {
        db.songs.forEach(x => joinBand(x, nb)); db.setlists.forEach(l => { if (!l.band) l.band = nb.id; });
        save(); render();
      }
    },
    renameBand: async () => { const name = await ask('Rename band', { value: b.name, ok: 'Rename' }); if (name) { b.name = name; save(); render(); } },
    delBand: async () => {
      if (!await ask(`Delete the band "${b.name}"? Its songs and setlists stay in your library.`, { ok: 'Delete band', danger: true })) return;
      db.songs.forEach(x => { x.bands = (x.bands || []).filter(i => i !== b.id); });
      db.setlists.forEach(l => { if (l.band === b.id) delete l.band; });
      db.bands = db.bands.filter(x => x !== b); db.prefs.band = ''; save(); render();
    },
    choose: () => songPicker({ title: `Songs in ${b.name}`, list: () => db.songs, on: x => songInBand(x, b), onLabel: '✓ in band',
      tap: x => { if (songInBand(x, b)) x.bands = x.bands.filter(i => i !== b.id); else joinBand(x, b); } }),
    menu: () => {
      if ($('.menu')) return $('.menu').remove();
      const m = document.createElement('div'); m.className = 'menu';
      m.innerHTML = `<button data-a=import>${I('import', 'Import file…')}</button><button data-a=backup>${I('backup', 'Back up library')}</button>
        <button data-a=theme>${db.prefs.light ? I('moon', 'Dark theme') : I('sun', 'Light theme')}</button>
        <button data-a=singer>${I('text', `Singer mode: ${db.prefs.singer ? 'on' : 'off'}`)}</button>
        <button data-a=sync>${I('wifi', 'Band sync…')}</button>`;
      app.appendChild(m);
    },
  };
}

// ---- add songs from Ultimate Guitar ------------------------------------------
const UG_SEARCH = 'https://www.ultimate-guitar.com/search.php?search_type=title&value=';
const pending = {};
function fetchUG(url) { // the app fetches (no browser, no cookie banners); returns '' on failure
  return new Promise(res => {
    if (!Native || !Native.fetch) return fetch(url).then(r => r.text()).then(res, () => res(''));
    const id = uid('f'); pending[id] = res; Native.fetch(id, url);
  });
}
window.onFetched = (id, body) => { const f = pending[id]; delete pending[id]; if (f) f(body || ''); };

function viewFind(s) {
  const r = s.results;
  const list = s.busy ? '<div class=empty>Searching Ultimate Guitar…</div>'
    : !r ? '<div class=empty>Type a song title or artist, then tap Search.</div>'
    : !r.length ? '<div class=empty>No chord charts found. Try just the title, or the artist name.</div>'
    : r.map((x, i) => `<div class=card><div class=grow><div class=t>${esc(x.title)}</div>
        <div class=a>${esc(x.artist)} · ${x.type === 'Ukulele Chords' ? 'Ukulele chords' : 'Chords'}${x.version > 1 ? ' · version ' + x.version : ''}${x.key ? ' · key ' + esc(x.key) : ''}${x.votes ? ` · rated ${x.rating.toFixed(1)} by ${x.votes.toLocaleString()}` : ''}</div></div>
        <button data-a=lyr data-i=${i}>${I('text', 'Lyrics only')}</button><button data-a=add data-i=${i} class=primary>${I('plus', 'Add')}</button></div>`).join('');
  app.innerHTML = `<div class=view><div class=bar><button data-a=back class=ib aria-label="Back">${I('back')}</button>
    <label class="search grow">${I('search')}<input id=fq placeholder="Song or artist on Ultimate Guitar" value="${esc(s.q || '')}" enterkeyhint=search autocomplete=off></label>
    <button data-a=go class=primary>Search</button></div>
    <div class=list><div class="grid one">${list}</div>
    <div class=empty style="padding:30px"><button data-a=browse class=quiet>${I('globe', 'Browse the Ultimate Guitar website instead')}</button></div></div></div>`;
  const q = $('#fq');
  q.onkeydown = e => { if (e.key === 'Enter') actions.go(); };
  if (!r && !s.busy) q.focus();
  const add = lyrics => async el => {
    const x = s.results[+el.dataset.i];
    const label = el.innerHTML; el.disabled = true; el.innerHTML = '<span>Adding…</span>';
    const song = C.ugSong(await fetchUG(x.url), x.url, lyrics);
    if (!song) { el.disabled = false; el.innerHTML = label; return toast("Couldn't read that chart. Try another version."); }
    db.songs.push(joinBand(song)); save();
    replace({ v: 'song', id: song.id });
    toast(`Added "${song.title}"${lyrics ? ' (lyrics only)' : ''}. Tap Edit to tidy anything.`);
  };
  actions = {
    back: () => window.goBack(),
    go: async () => {
      s.q = q.value.trim();
      if (!s.q) return q.focus();
      s.busy = true; s.results = null; render();
      const html = await fetchUG(UG_SEARCH + encodeURIComponent(s.q));
      s.busy = false; s.results = html ? C.ugResults(html) : null;
      if (!html) toast("Couldn't reach Ultimate Guitar. Check the Wi-Fi and try again.");
      if (cur() === s) render();
    },
    add: add(false),
    lyr: add(true),
    browse: () => { const url = UG_SEARCH + encodeURIComponent(q.value.trim()); Native ? Native.openWeb(url) : window.open(url); },
  };
}

// ---- import --------------------------------------------------------------
function merge(list, into) {
  for (const x of list) { const i = into.findIndex(y => y.id === x.id); i >= 0 ? into[i] = x : into.push(x); }
}
window.onFiles = function (files) {
  let ns = 0, nl = 0, miss = 0, bad = 0, kept = 0;
  for (const f of files) {
    const t = (f.text || '').trim();
    if (t.startsWith('{"') || t.startsWith('{\n')) {
      let o = null;
      try { o = JSON.parse(t); } catch (e) { /* not JSON: treat as ChordPro below */ }
      if (o) {
        const r = o.nightjar ? { songs: o.songs || [], setlists: o.setlists || [], missing: 0 } : C.importJustChords(o);
        // JustChords re-imports only add songs that aren't here yet, so edits made on the tablet survive
        const fresh = o.nightjar ? r.songs : r.songs.filter(x => !getSong(x.id)).map(x => joinBand(x));
        if (o.nightjar && o.bands) merge(o.bands, db.bands);
        if (!o.nightjar && curBand()) r.setlists.forEach(l => { if (!l.band) l.band = curBand().id; });
        merge(fresh, db.songs); merge(r.setlists, db.setlists);
        kept += r.songs.length - fresh.length;
        ns += fresh.length; nl += r.setlists.length; miss += r.missing;
        continue;
      }
    }
    if (/\[[A-G]|\{\s*(t|title)\s*:/.test(t) || /\.(cho|chopro|chordpro|crd|pro|txt)$/i.test(f.name)) {
      db.songs.push(joinBand(C.songFromChordPro(f.text, f.name))); ns++;
    } else bad++;
  }
  save(); render();
  toast(`Imported ${ns} song${ns === 1 ? '' : 's'}${nl ? ` and ${nl} setlist${nl === 1 ? '' : 's'}` : ''}.${kept ? ` ${kept} already here were left as they are.` : ''}${miss ? ` ${miss} setlist songs weren't in the file.` : ''}${bad ? ` Skipped ${bad} files.` : ''}`);
};
$('#filein').onchange = async e => {
  const files = await Promise.all([...e.target.files].map(async f => ({ name: f.name, text: await f.text() })));
  e.target.value = ''; window.onFiles(files);
};
window.toast = toast;
window.onWebImport = function (json) {
  const song = C.songFromWebPage(JSON.parse(json));
  if (!C.songChords(song.text).length) return toast('No chords found on that page.');
  db.songs.push(joinBand(song)); save();
  stack.length = 1; show({ v: 'song', id: song.id });
  toast(`Imported "${song.title}". Check it over, and tap Edit to tidy anything.`);
};

// ---- song view -----------------------------------------------------------
const INST = ['guitar', 'ukulele', 'piano'];
const INST_LABEL = { guitar: 'Guitar', ukulele: 'Ukulele', piano: 'Piano' };
const scroller = { state: null, raf: 0, acc: 0, last: 0 };

const singer = () => !!db.prefs.singer;
function sheetHtml(song) {
  let inCho = false;
  const lines = C.parseSong(song.text).lines, sing = singer();
  // singers: drop a heading whose section has no words (Intro, Solo, Lead…)
  const wordsAfter = i => { for (let j = i + 1; j < lines.length && lines[j].type !== 'section'; j++) if (lyricLine(lines[j]).startsWith('<div class=ly')) return true; return false; };
  return lines.map((l, i) => {
    const open = l.chorus && !inCho, close = !l.chorus && inCho;
    inCho = !!l.chorus;
    if (sing && l.type === 'section' && !wordsAfter(i)) return close ? '</div>' : '';
    const h = (sing ? lyricLine(l) : lineHtml(song, l)).replace(/^<(div|pre)\b/, `<$1 data-l=${i}`); // chart position, for band sync
    return (close ? '</div>' : '') + (open ? '<div class=chorus>' : '') + h;
  }).join('') + (inCho ? '</div>' : '');
}
// Singer mode: words only. Chord rows, bar lines and tab disappear; chord spacing inside lyrics collapses.
function lyricLine(l) {
  if (l.type === 'section') return `<div class=sec>${esc(l.text)}</div>`;
  if (l.type === 'comment') return `<div class=cmt>${esc(l.text)}</div>`;
  if (l.type === 'blank') return '<div class=gap></div>';
  if (l.type !== 'lyrics') return '';
  const text = l.parts.map(p => p.text).join('');
  if (!/[A-Za-z]{2,}/.test(text)) return '';
  return `<div class=ly>${esc(text.replace(/\s+/g, ' ').trim())}</div>`;
}
function lineHtml(song, l) {
  {
    if (l.type === 'section') return `<div class=sec>${esc(l.text)}</div>`;
    if (l.type === 'comment') return `<div class=cmt>${esc(l.text)}</div>`;
    if (l.type === 'tab') return `<pre class=tab>${esc(l.text)}</pre>`;
    if (l.type === 'blank') return '<div class=gap></div>';
    const cls = 'ln' + (l.parts.every(p => !p.text.trim()) ? ' co' : '');
    if (!l.hasChord) return `<div class="${cls}">${esc(l.parts.map(p => p.text).join(''))}</div>`;
    // Chord rows (no words, maybe bar lines like | Am | C |): chords inline with their bars, on one line
    if (!/[A-Za-z]{2,}/.test(l.parts.map(p => p.text).join(''))) {
      return `<div class=ci>` + l.parts.map(p => {
        const ch = p.chord !== null ? C.shapeChord(song, p.chord) : '';
        return (ch ? `<b data-c="${esc(ch)}">${esc(ch)}</b>` : '') + esc(p.text || (ch ? ' ' : ''));
      }).join('') + '</div>';
    }
    // Lyric lines: text stays continuous (like JustChords); each chord floats above its syllable, see unclash()
    if (l.parts.some(p => p.text.trim())) {
      return `<div class=lc>` + l.parts.map(p => {
        const ch = p.chord !== null ? C.shapeChord(song, p.chord) : '';
        return (p.chord !== null ? `<span class=k><b data-c="${esc(ch)}">${esc(ch)}</b></span>` : '') + esc(p.text);
      }).join('') + '</div>';
    }
    // chord-only lines: one .c per piece; pieces of one word share a .w so a word never wraps apart
    let out = '', grp = '';
    for (const p of l.parts) {
      (p.text.match(/\S+\s*|\s+/g) || ['']).forEach((t, i) => {
        const ch = i === 0 && p.chord !== null ? C.shapeChord(song, p.chord) : '';
        grp += `<span class="c${t.trim() ? '' : ' e'}"><b${ch ? ` data-c="${esc(ch)}"` : ''}>${esc(ch)}</b><i>${esc(t)}</i></span>`;
        if (/\s$/.test(t)) { out += `<span class=w>${grp}</span>`; grp = ''; }
      });
    }
    return `<div class="${cls}">${out}${grp ? `<span class=w>${grp}</span>` : ''}</div>`;
  }
}

// Chords that would overlap the previous chord on the same visual line slide right; lyrics never move
function unclash() {
  for (const line of document.querySelectorAll('#sheet .lc')) {
    let prevRight = -1e9, prevTop = null;
    for (const b of line.querySelectorAll('.k b')) {
      b.style.transform = '';
      const r = b.getBoundingClientRect(), gap = r.height * 0.3;
      if (prevTop !== null && Math.abs(r.top - prevTop) < 4 && r.left < prevRight + gap) {
        const dx = prevRight + gap - r.left;
        b.style.transform = `translateX(${dx}px)`; prevRight = r.right + dx;
      } else prevRight = r.right;
      prevTop = r.top;
    }
  }
}

function setNav(s) {
  const set = s.set && getSet(s.set);
  if (!set) return null;
  const find = dir => { for (let i = s.idx + dir; i >= 0 && i < set.items.length; i += dir) if (set.items[i].song && getSong(set.items[i].song)) return i; return -1; };
  return { set, prev: find(-1), next: find(1) };
}
function goSong(s, i) {
  if (i < 0) return;
  scroller.state = null;
  const set = getSet(s.set);
  replace({ v: 'song', id: set.items[i].song, set: s.set, idx: i });
}

function viewSong(s) {
  const song = getSong(s.id);
  if (!song) return window.goBack();
  const sk = C.soundingKey(song), shk = C.shapeKey(song);
  const keyLabel = shk ? C.pretty(C.keyName(shk)) : (C.displayShift(song) ? (C.displayShift(song) > 0 ? '+' : '') + C.displayShift(song) : '–');
  const inst = db.prefs.inst;
  const chords = [...new Set(C.songChords(song.text).map(c => C.shapeChord(song, c)))];
  const nav = setNav(s);
  const title = i => esc(getSong(nav.set.items[i].song).title);
  const sing = singer();
  const sub = [song.artist, sing ? (sk ? 'key ' + C.pretty(C.keyName(sk)) : '') : song.capo ? `capo ${song.capo}${sk ? ' · sounds in ' + C.pretty(C.keyName(sk)) : ''}` : '', nav ? nav.set.name : '', syncStatus()].filter(Boolean).join(' · ');
  const shared = !db.songs.some(x => x.id === song.id); // opened from the leader, not in this library
  const seg = (dn, up, label, val) => `<div class=seg><button data-a=${dn} aria-label="${label} down">${I('minus')}</button><div class=v><small>${label}</small>${val}</div><button data-a=${up} aria-label="${label} up">${I('plus')}</button></div>`;
  const two = landscape(), showStrip = !singer() && (two ? db.prefs.stripTwo : db.prefs.strip); // landscape hides shapes by default: more room for the song
  const full = two && db.prefs.fullTwo;
  if (Native && Native.immersive) Native.immersive(full);
  app.innerHTML = `<div class="view${full ? ' full' : ''}"><div class="bar sv">
    <button data-a=back class=ib aria-label="Back">${I('back')}</button>
    <div class="grow ttl"><div class="t st">${esc(song.title)}</div><div class=a>${esc(sub)}</div></div>
    <div class=ctrls>
      ${sing ? '' : seg('keyDn', 'keyUp', 'Key', keyLabel) + seg('capoDn', 'capoUp', 'Capo', song.capo || 0)}
      ${seg('fontDn', 'fontUp', two ? 'Max text' : 'Text', two ? db.prefs.fontTwo : db.prefs.font)}
      <div class=seg><button data-a=scroll class="${scroller.state === 'run' ? 'on' : ''}" aria-label="${scroller.state === 'run' ? 'Pause scrolling' : 'Start scrolling'}">${I(scroller.state === 'run' ? 'pause' : 'play')}</button>
        <button data-a=slower aria-label="Slower">${I('minus')}</button><div class=v><small>${two ? 'Page' : 'Scroll'}</small>${song.speed || 20}</div><button data-a=faster aria-label="Faster">${I('plus')}</button></div>
      <div class="grow spacer"></div>
      ${sing ? '' : `<div class=seg><button data-a=inst class=txt>${INST_LABEL[inst]}</button><button data-a=strip class="${showStrip ? 'on' : ''}" aria-label="Chord shapes">${I('shapes')}</button></div>`}
      <button data-a=singer class="${sing ? 'on' : ''}" aria-label="Lyrics only (singer mode)">${I('text', sing ? 'Lyrics' : '')}</button>
    </div>
    ${C.displayShift(song) ? `<button data-a=rewrite>${I('check', 'Keep this key')}</button>` : ''}
    ${shared ? `<button data-a=keep>${I('save', 'Save to library')}</button>` : `<button data-a=edit class=ib aria-label="Edit song">${I('edit')}</button>`}</div>
    <div class=sheetwrap><div id=sheet class="${two ? 'two' : ''}" style="--fs:${two ? db.prefs.fontTwo : db.prefs.font}px">${sheetHtml(song)}</div><div id=pg></div></div>
    ${showStrip && chords.length ? `<div id=strip>${chords.map(c => `<div class=cd data-a=chord data-c2="${esc(c)}">${diagram(c, inst, two ? 46 : 62)}<span>${esc(c)}</span></div>`).join('')}</div>` : ''}
    ${nav ? `<div class=nav><button data-a=prev ${nav.prev < 0 ? 'disabled' : ''}>${I('back')}<span>${nav.prev < 0 ? 'Start of set' : title(nav.prev)}</span></button>
      <button data-a=next ${nav.next < 0 ? 'disabled' : ''}><span>${nav.next < 0 ? 'End of set' : title(nav.next)}</span>${I('next')}</button></div>` : ''}</div>`;
  const sh = $('#sheet');
  if (two) fitTwo(sh);
  unclash();
  sh.scrollTop = s.scroll || 0;
  if (two) sh.scrollLeft = s.scrollX || 0;
  sh.onscroll = () => { pageLabel(); syncPos(); }; pageLabel();
  if (scroller.state === 'run') runScroll();
  if (sync.role === 'lead') { if (sync.sentId !== song.id) { sync.sentId = song.id; Native.syncSend(JSON.stringify({ t: 'song', song })); } syncPos(true); }
  if (sync.role === 'follow' && sync.pos && sync.pos.id === song.id && !s.scroll && !s.scrollX) goAnchor(sync.pos);
  let tx = 0, ty = 0;
  sh.ontouchstart = e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; };
  sh.ontouchend = e => {
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 80 && Math.abs(dy) < 60) {
      if (isTwo()) turn(dx < 0 ? 1 : -1); // swipe = page turn in two-page view
      else if (nav && Math.abs(dx) > 120) goSong(s, dx < 0 ? nav.next : nav.prev);
    }
  };
  const upd = fn => () => { fn(); save(); refresh(); };
  actions = {
    back: () => window.goBack(),
    keyUp: upd(() => song.shift = wrap((song.shift || 0) + 1)),
    keyDn: upd(() => song.shift = wrap((song.shift || 0) - 1)),
    capoUp: upd(() => song.capo = Math.min(11, (song.capo || 0) + 1)),
    capoDn: upd(() => song.capo = Math.max(0, (song.capo || 0) - 1)),
    fontUp: upd(() => { const k = two ? 'fontTwo' : 'font'; db.prefs[k] = Math.min(48, db.prefs[k] + 2); }),
    fontDn: upd(() => { const k = two ? 'fontTwo' : 'font'; db.prefs[k] = Math.max(two ? MIN_FONT : 12, db.prefs[k] - 2); }),
    faster: upd(() => song.speed = (song.speed || 20) + 5),
    slower: upd(() => song.speed = Math.max(5, (song.speed || 20) - 5)),
    inst: upd(() => db.prefs.inst = INST[(INST.indexOf(inst) + 1) % INST.length]),
    strip: upd(() => { const k = two ? 'stripTwo' : 'strip'; db.prefs[k] = !db.prefs[k]; }),
    scroll: () => toggleScroll(true),
    rewrite: async () => {
      if (!await ask(`Rewrite the chords of "${song.title}" as they're shown now? The capo stays at ${song.capo || 0}.`, { ok: 'Rewrite' })) return;
      Object.assign(song, C.rewriteSong(song)); save(); refresh();
    },
    edit: () => { scroller.state = null; show({ v: 'edit', id: song.id }); },
    singer: () => { db.prefs.singer = !db.prefs.singer; save(); refresh(); toast(db.prefs.singer ? 'Singer mode: lyrics only.' : 'Chords are back.'); },
    keep: () => { db.songs.push(joinBand(JSON.parse(JSON.stringify(song)))); save(); refresh(); toast(`Saved "${song.title}" to this tablet.`); },
    chord: el => openChord(el.dataset.c2),
    prev: () => goSong(s, nav.prev),
    next: () => goSong(s, nav.next),
  };
}
const wrap = n => ((n + 6) % 12 + 12) % 12 - 6; // keep transpose in -6..+5

// ---- band sync: one tablet leads, the others follow its song and position ------------
// Position is sent as "which line is at the top (and how far into it)", not pixels, so tablets with
// different text sizes, orientations or one/two-page layouts all land on the same lyric.
const sync = { role: '', leader: '', lost: false, song: null, pos: null, sentId: null, sentAt: 0, timer: 0, pendingId: null };
const hasSync = () => !!(Native && Native.syncInfo);
function syncInfo() { try { return JSON.parse(Native.syncInfo()); } catch (e) { return { role: '', followers: 0, leaders: [] }; } }
function syncStatus() {
  if (sync.role === 'lead') { const n = syncInfo().followers; return `leading ${n} tablet${n === 1 ? '' : 's'}`; }
  if (sync.role === 'follow') return sync.lost ? `reconnecting to ${sync.leader}…` : `following ${sync.leader}`;
  return '';
}
const anchorEls = () => [...document.querySelectorAll('#sheet [data-l]:not(.gap)')];
function currentAnchor() {
  const sh = $('#sheet'); if (!sh) return null;
  const R = sh.getBoundingClientRect(), els = anchorEls();
  if (isTwo()) { // first line on the left-hand page
    const st = pageStep(sh), x0 = R.left + parseFloat(getComputedStyle(sh).paddingLeft);
    let best = null;
    els.forEach(el => { const r = el.getBoundingClientRect(); if (r.left > x0 - st / 4 && r.left < x0 + st / 2 && (!best || r.top < best.top)) best = { i: +el.dataset.l, top: r.top }; });
    return best && { line: best.i, off: 0 };
  }
  for (const el of els) { const r = el.getBoundingClientRect(); if (r.bottom > R.top) return { line: +el.dataset.l, off: (R.top - r.top) / (r.height || 1) }; }
  return null;
}
function goAnchor(a) {
  const sh = $('#sheet'), el = anchorEls().find(e => +e.dataset.l >= a.line); if (!sh || !el) return; // a singer may not have that exact line
  if (+el.dataset.l > a.line) a = { ...a, off: 0 };
  const R = sh.getBoundingClientRect(), r = el.getBoundingClientRect();
  if (isTwo()) {
    const st = pageStep(sh), x = r.left - R.left - parseFloat(getComputedStyle(sh).paddingLeft) + sh.scrollLeft;
    const left = Math.max(0, Math.min(sh.scrollWidth - sh.clientWidth, Math.floor((x + 4) / st) * st));
    if (Math.abs(left - sh.scrollLeft) > 2) sh.scrollTo({ left, behavior: 'smooth' });
  } else sh.scrollTop = r.top - R.top + sh.scrollTop + (a.off || 0) * r.height;
}
function syncPos(now) { // leader: at most ~8 position messages a second
  if (sync.role !== 'lead' || cur().v !== 'song') return;
  const send = () => { const a = currentAnchor(); if (a) { sync.sentAt = Date.now(); Native.syncSend(JSON.stringify({ t: 'pos', id: cur().id, ...a })); } };
  clearTimeout(sync.timer);
  if (now || Date.now() - sync.sentAt > 120) send(); else sync.timer = setTimeout(send, 130);
}
function openSynced(id) {
  if (cur().v === 'edit' || cur().v === 'find' || $('.modal')) { sync.pendingId = id; return; } // never yank someone out of editing
  sync.pendingId = null;
  if (cur().v === 'song' && cur().id === id) return;
  scroller.state = null; keepScroll(); stack.length = 1; show({ v: 'song', id });
}
window.onSync = line => {
  let m; try { m = JSON.parse(line); } catch (e) { return; }
  if (m.t === 'hb') return;
  if (m.t === 'lost' || m.t === 'connected') { sync.lost = m.t === 'lost'; pageLabel(); const a = $('.bar.sv .a'); if (a && cur().v === 'song') refresh(); return; }
  if (sync.role !== 'follow') return;
  if (m.t === 'song') { sync.song = m.song; openSynced(m.song.id); }
  else if (m.t === 'pos') { sync.pos = m; if (cur().v === 'song' && cur().id === m.id) goAnchor(m); else if (getSong(m.id)) openSynced(m.id); }
};

function syncPanel() {
  if (!hasSync()) return toast('Band sync works in the Android app.');
  if (!db.prefs.syncName) { db.prefs.syncName = Native.deviceName ? Native.deviceName() : 'Tablet'; save(); }
  const m = document.createElement('div'); m.className = 'modal';
  const draw = () => {
    const info = syncInfo(); sync.role = info.role;
    const leaders = info.leaders.map(l => `<div class="card sync"><div class=grow><div class=t>${esc(l.name)}</div><div class=a>${esc(l.ip)}</div></div>
      <button data-s=follow data-ip="${esc(l.ip)}" data-port=${+l.port} data-name="${esc(l.name)}" class=primary>${I('wifi', 'Follow')}</button></div>`).join('');
    m.innerHTML = `<div class=bar><h1 class=grow>Band sync</h1><button data-s=done class=primary>${I('check', 'Done')}</button></div>
      <div class=list><div class=syncwrap>
      <p class=hint>Put every tablet on the same Wi-Fi (a phone hotspot works). One tablet leads: the others open the song it opens and follow its scrolling and page turns. Each tablet keeps its own key, capo and text size.</p>
      <label class=field><span>This tablet's name</span><input id=sname value="${esc(db.prefs.syncName)}" autocomplete=off></label>
      ${info.role === 'lead' ? `<div class="card sync on"><div class=grow><div class=t>Leading the band</div><div class=a>${info.followers} tablet${info.followers === 1 ? '' : 's'} following</div></div>
          <button data-s=stop class="primary warn">Stop leading</button></div>`
      : info.role === 'follow' ? `<div class="card sync on"><div class=grow><div class=t>Following ${esc(sync.leader)}</div><div class=a>${sync.lost ? 'Reconnecting…' : 'Connected'}</div></div>
          <button data-s=stop>Stop following</button></div>`
      : `<button data-s=lead class="primary wide">${I('wifi', 'Lead the band from this tablet')}</button>
         <div class=caption style="margin:26px 0 10px">Leading tablets on this Wi-Fi</div>
         ${leaders || '<div class=empty style="padding:26px">Looking for a leading tablet… On the band leader’s tablet, tap Lead the band.</div>'}`}
      </div></div>`;
    const n = $('#sname'); if (n) n.onchange = () => { db.prefs.syncName = n.value.trim() || 'Tablet'; save(); };
  };
  draw(); document.body.appendChild(m);
  const tick = setInterval(() => { if (!document.body.contains(m)) return clearInterval(tick); if (document.activeElement !== $('#sname')) draw(); }, 1200);
  m.onclick = e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    const a = b.dataset.s;
    if (a === 'done') { m.remove(); if (sync.pendingId) openSynced(sync.pendingId); else render(); return; }
    if (a === 'lead') { if (!Native.syncLead(db.prefs.syncName || 'Tablet')) return toast("Couldn't start leading. Is Wi-Fi on?"); sync.role = 'lead'; sync.sentId = null; }
    if (a === 'follow') { Native.syncFollow(b.dataset.ip, +b.dataset.port); sync.role = 'follow'; sync.leader = b.dataset.name; sync.lost = false; }
    if (a === 'stop') { Native.syncStop(); sync.role = ''; sync.song = null; sync.pos = null; }
    draw();
  };
}
setInterval(() => { if (sync.role && cur().v === 'song') pageLabel(); }, 2000); // keep "leading 3 tablets" fresh

// ---- landscape: two pages side by side ---------------------------------------
const landscape = () => innerWidth > innerHeight;
const isTwo = () => !!document.querySelector('#sheet.two');
function pageStep(sh) { // one page = one column + the gap
  const cs = getComputedStyle(sh), gap = parseFloat(cs.columnGap) || 0;
  return (sh.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + gap) / 2;
}
const pageCount = sh => Math.max(2, Math.round((sh.scrollWidth - parseFloat(getComputedStyle(sh).paddingLeft) - parseFloat(getComputedStyle(sh).paddingRight) + (parseFloat(getComputedStyle(sh).columnGap) || 0)) / pageStep(sh)));
// Largest text size (up to the Max text setting) that fits the song on the two pages, never below MIN_FONT
function fitTwo(sh) {
  let lo = MIN_FONT, hi = Math.max(MIN_FONT, db.prefs.fontTwo), best = lo;
  const fits = px => { sh.style.setProperty('--fs', px + 'px'); return sh.scrollWidth <= sh.clientWidth + 2; };
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (fits(mid)) { best = mid; lo = mid + 1; } else hi = mid - 1; }
  sh.style.setProperty('--fs', best + 'px');
  sh.dataset.fs = best;
}
function pageLabel() {
  const sh = $('#sheet'), pg = $('#pg');
  if (!sh || !pg) return;
  if (!sh.classList.contains('two')) { pg.textContent = ''; return; }
  const n = pageCount(sh), first = Math.round(sh.scrollLeft / pageStep(sh)) + 1;
  pg.textContent = (syncStatus() ? syncStatus() + ' · ' : '') + (n > 2 ? `Pages ${first}–${Math.min(n, first + 1)} of ${n} · ` : '') + `text ${sh.dataset.fs}` +
    (document.querySelector('.view.full') ? ' · tap the middle for controls' : '');
}
// dir +1 / -1: one page in landscape (right page slides left), most of a screen in portrait; past the end = next song in the set
function turn(dir) {
  const sh = $('#sheet'), s = cur(), nav = setNav(s);
  if (!sh) return;
  if (isTwo()) {
    const st = pageStep(sh), max = sh.scrollWidth - sh.clientWidth;
    if (dir > 0 && sh.scrollLeft >= max - 2) return nav && nav.next >= 0 && goSong(s, nav.next);
    if (dir < 0 && sh.scrollLeft <= 2) return nav && nav.prev >= 0 && goSong(s, nav.prev);
    sh.scrollTo({ left: Math.max(0, Math.min(max, (Math.round(sh.scrollLeft / st) + dir) * st)), behavior: 'smooth' });
    return;
  }
  const end = sh.scrollHeight - sh.clientHeight * 1.5 - 4;
  if (dir > 0 && sh.scrollTop >= end) return nav && nav.next >= 0 && goSong(s, nav.next);
  if (dir < 0 && sh.scrollTop <= 2) return nav && nav.prev >= 0 && goSong(s, nav.prev);
  sh.scrollBy({ top: dir * sh.clientHeight * 0.8, behavior: 'smooth' });
}
window.addEventListener('resize', () => { if (cur().v === 'song') refresh(); }); // rotation re-lays out the song

function toggleScroll(fromButton) {
  if (scroller.state === 'run') scroller.state = 'pause';
  else if (scroller.state === 'pause' || fromButton) scroller.state = 'run';
  refresh();
}
function runScroll() {
  const sh = $('#sheet'), song = getSong(cur().id);
  if (isTwo()) { // landscape: turn one page each time a page's worth of text would have scrolled by
    scroller.timer = setTimeout(() => {
      if (scroller.state !== 'run' || !document.body.contains(sh)) return;
      if (sh.scrollLeft >= sh.scrollWidth - sh.clientWidth - 2) { scroller.state = null; return refresh(); }
      turn(1); runScroll();
    }, sh.clientHeight / (song.speed || 20) * 1000);
    return;
  }
  scroller.acc = sh.scrollTop; scroller.last = 0;
  const step = t => {
    if (scroller.state !== 'run' || !document.body.contains(sh)) return;
    if (Math.abs(sh.scrollTop - scroller.acc) > 3) scroller.acc = sh.scrollTop; // finger moved it
    if (scroller.last) {
      scroller.acc += (song.speed || 20) * (t - scroller.last) / 1000;
      sh.scrollTop = scroller.acc;
      if (sh.scrollTop + sh.clientHeight >= sh.scrollHeight - 2) { scroller.state = null; return refresh(); }
    }
    scroller.last = t;
    scroller.raf = requestAnimationFrame(step);
  };
  scroller.raf = requestAnimationFrame(step);
}

// Bluetooth page-turn pedals and keyboards send these keys
document.addEventListener('keydown', e => {
  if (cur().v !== 'song' || (e.target.matches && e.target.matches('input,textarea'))) return;
  if (['PageDown', 'ArrowDown', 'ArrowRight', ' '].includes(e.key)) { e.preventDefault(); turn(1); }
  else if (['PageUp', 'ArrowUp', 'ArrowLeft'].includes(e.key)) { e.preventDefault(); turn(-1); }
});

// ---- chord diagrams + sound ----------------------------------------------
function shapesFor(name, inst) {
  const list = C.voicings(name, inst);
  const song = cur().v === 'song' && getSong(cur().id);
  if (inst === 'guitar' && song && !C.displayShift(song)) { // {define:} from the song wins when chords are as written
    const d = C.parseSong(song.text).defines[C.ascii(name)] || C.parseSong(song.text).defines[name];
    if (d) list.unshift(d);
  }
  return list;
}
const shapeKeyOf = (inst, name) => inst + ':' + C.ascii(name);
function chosen(name, inst) {
  const list = shapesFor(name, inst);
  return { list, i: Math.min(db.prefs.shapes[shapeKeyOf(inst, name)] || 0, Math.max(0, list.length - 1)) };
}

function diagram(name, inst, w) {
  if (inst === 'piano') return pianoSvg(C.pianoNotes(name), w * 2.2);
  const { list, i } = chosen(name, inst);
  return list.length ? fretSvg(list[i], w) : `<svg width="${w}" height="${w}"></svg>`;
}
function fretSvg(fr, w) {
  const n = fr.length, x0 = 14, H = 70, W = x0 + (n - 1) * 10 + 8, y0 = 16, gy = 12;
  const fretted = fr.filter(f => f > 0), mx = Math.max(0, ...fretted), mn = fretted.length ? Math.min(...fretted) : 1;
  const base = mx <= 4 ? 1 : mn;
  let g = '';
  for (let j = 0; j <= 4; j++) g += `<line class=fr x1=${x0} x2=${x0 + (n - 1) * 10} y1=${y0 + j * gy} y2=${y0 + j * gy} />`;
  for (let i = 0; i < n; i++) g += `<line class=str x1=${x0 + i * 10} x2=${x0 + i * 10} y1=${y0} y2=${y0 + 4 * gy} />`;
  g += base === 1 ? `<line class=nut stroke-width=3 x1=${x0} x2=${x0 + (n - 1) * 10} y1=${y0} y2=${y0} />` : `<text x=0 y=${y0 + 9}>${base}</text>`;
  const first = fr.indexOf(mn);
  if (fretted.filter(f => f === mn).length >= 2 && fr.slice(first).every(f => f !== 0)) {
    const last = fr.lastIndexOf(mn), y = y0 + (mn - base + 0.5) * gy;
    g += `<line x1=${x0 + first * 10} x2=${x0 + last * 10} y1=${y} y2=${y} stroke="var(--chord)" stroke-width=8 stroke-linecap=round />`;
  }
  fr.forEach((f, i) => {
    const x = x0 + i * 10;
    if (f < 0) g += `<text x=${x - 3} y=${y0 - 5}>x</text>`;
    else if (f === 0) g += `<circle cx=${x} cy=${y0 - 8} r=3 fill=none stroke="var(--dim)" />`;
    else g += `<circle class=dot cx=${x} cy=${y0 + (f - base + 0.5) * gy} r=4.2 />`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width=${w} height=${w * H / W}>${g}</svg>`;
}
function pianoSvg(notes, w) {
  const start = 48, hits = new Set(notes.map(m => m - start)), WH = [0, 2, 4, 5, 7, 9, 11];
  let whites = '', blacks = '', x = 0;
  for (let i = 0; i < 37; i++) {
    const pc = i % 12;
    if (WH.includes(pc)) { whites += `<rect class="${hits.has(i) ? 'hit' : 'wk'}" x=${x} y=0 width=10 height=40 stroke="#555" />`; x += 10; }
    else blacks += `<rect class="${hits.has(i) ? 'hit' : 'bk'}" x=${x - 3} y=0 width=6 height=25 />`;
  }
  return `<svg viewBox="0 0 ${x} 40" width=${w} height=${w * 40 / x}>${whites}${blacks}</svg>`;
}

let ac;
function play(notes, strum) {
  ac = ac || new (window.AudioContext || window.webkitAudioContext)();
  const t0 = ac.currentTime + 0.03;
  notes.forEach((m, i) => {
    const t = t0 + i * strum, f = 440 * Math.pow(2, (m - 69) / 12);
    const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
    o.type = db.prefs.inst === 'piano' ? 'triangle' : 'sawtooth'; o.frequency.value = f;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(3000, t); lp.frequency.exponentialRampToValueAtTime(500, t + 1.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    o.connect(lp).connect(g).connect(ac.destination); o.start(t); o.stop(t + 2.5);
  });
}
function playChord(name) {
  const inst = db.prefs.inst;
  if (inst === 'piano') return play(C.pianoNotes(name), 0);
  const { list, i } = chosen(name, inst);
  if (list.length) play(list[i].map((f, s) => f < 0 ? null : C.TUNINGS[inst][s] + f).filter(x => x !== null), 0.035);
}

function closePop() { const p = $('#pop'); if (p) p.remove(); }
function openChord(name) {
  closePop();
  const inst = db.prefs.inst;
  const draw = () => {
    const { list, i } = chosen(name, inst);
    const p = document.createElement('div'); p.id = 'pop';
    p.innerHTML = `<div class=card><div class=nm>${esc(name)}</div>${diagram(name, inst, 150)}
      <div class=ctl>${inst !== 'piano' && list.length > 1 ? `<button data-p=-1 class=ib aria-label="Previous shape">${I('back')}</button><span class=lab>Shape ${i + 1} of ${list.length}</span><button data-p=1 class=ib aria-label="Next shape">${I('next')}</button>` : ''}
      <button data-p=play class=primary>${I('play', 'Play')}</button></div></div>`;
    p.onclick = e => {
      const b = e.target.closest('[data-p]');
      if (!b) { if (!e.target.closest('.card')) closePop(); return; }
      e.stopPropagation();
      if (b.dataset.p === 'play') return playChord(name);
      db.prefs.shapes[shapeKeyOf(inst, name)] = (i + +b.dataset.p + list.length) % list.length;
      save(); closePop(); draw(); playChord(name);
      const strip = $('#strip'); if (strip) { keepScroll(); const keep = $('#pop'); render(); document.body.appendChild(keep); }
    };
    document.body.appendChild(p);
  };
  draw(); playChord(name);
}

// ---- editor --------------------------------------------------------------
function viewEdit(s) {
  const song = getSong(s.id);
  if (!song) return window.goBack();
  app.innerHTML = `<div class=view><div class=bar><button data-a=cancel class=ib aria-label="Cancel">${I('x')}</button><h1 class=grow>${s.isNew ? 'New song' : 'Edit song'}</h1>
    ${s.isNew ? '' : `<button data-a=del class="ib danger" aria-label="Delete song">${I('trash')}</button>`}<button data-a=save class=primary>${I('check', 'Save')}</button></div>
    <div class=edit><div class=meta>
      <label class="field grow2"><span>Title</span><input id=et placeholder="Song title" value="${esc(song.title)}"></label>
      <label class="field grow2"><span>Artist</span><input id=ea placeholder="Artist" value="${esc(song.artist)}"></label>
      <label class=field style="width:110px"><span>Key</span><input id=ek placeholder="Am" value="${esc(C.keyName(song.key))}"></label>
      <label class=field style="width:96px"><span>Capo</span><input id=ec type=number min=0 max=11 placeholder="0" value="${song.capo || ''}"></label></div>
      ${db.bands.length ? `<div class=chips><span class=caption>Bands</span>${db.bands.map(b => `<button data-a=chip data-id="${esc(b.id)}" class="chip ${(song.bands || []).includes(b.id) ? 'on' : ''}">${I('check')}<span>${esc(b.name)}</span></button>`).join('')}</div>` : ''}
      <textarea id=ex spellcheck=false aria-label="Chart">${esc(song.text)}</textarea>
      <div class=hint>Chords go in square brackets before the syllable: [G]Amazing [D]grace. A short line ending in a colon (Chorus:) is a section heading. ChordPro directives like {c: Slow} and {soc}…{eoc} work too.</div></div></div>`;
  if (s.isNew) $('#et').focus();
  const sel = new Set(song.bands || []);
  actions = {
    chip: el => { const id = el.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); el.classList.toggle('on'); },
    cancel: () => { if (s.isNew) db.songs = db.songs.filter(x => x !== song); window.goBack(); },
    save: () => {
      const keyText = $('#ek').value.trim();
      Object.assign(song, { title: $('#et').value.trim() || 'Untitled', artist: $('#ea').value.trim(),
        key: C.parseKey(keyText), capo: Math.max(0, Math.min(11, parseInt($('#ec').value, 10) || 0)), text: $('#ex').value, bands: [...sel] });
      save();
      if (s.isNew) replace({ v: 'song', id: song.id }); else window.goBack();
    },
    del: async () => {
      if (!await ask(`Delete "${song.title}" from every band? This can't be undone.`, { ok: 'Delete song', danger: true })) return;
      db.songs = db.songs.filter(x => x !== song);
      db.setlists.forEach(l => l.items = l.items.filter(i => i.song !== song.id));
      save(); stack.length = 1; render();
    },
  };
}

// ---- setlists ------------------------------------------------------------
function viewSet(s) {
  const set = getSet(s.id);
  if (!set) return window.goBack();
  let n = 0;
  app.innerHTML = `<div class=view><div class=bar><button data-a=back class=ib aria-label="Back">${I('back')}</button>
    <input id=sn class="grow setname" value="${esc(set.name)}" aria-label="Setlist name">
    <button data-a=add>${I('plus', 'Songs')}</button><button data-a=brk>${I('plus', 'Break')}</button>
    <button data-a=del class="ib danger" aria-label="Delete setlist">${I('trash')}</button><button data-a=play class=primary>${I('play', 'Play')}</button></div>
    <div class=list>${set.items.map((it, i) => {
      const song = it.song && getSong(it.song);
      const btns = `<div class=rowbtns><button data-a=up data-i=${i} class=ib aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${I('up')}</button><button data-a=dn data-i=${i} class=ib aria-label="Move down" ${i === set.items.length - 1 ? 'disabled' : ''}>${I('down')}</button><button data-a=rm data-i=${i} class="ib danger" aria-label="Remove">${I('x')}</button></div>`;
      if (it.divider !== undefined) return `<div class="row div"><div class=grow>${esc(it.divider)}</div>${btns}</div>`;
      return `<div class=row data-a=go data-i=${i}><div class=num>${++n}</div><div class=grow><div class=t>${song ? esc(song.title) : 'Missing song'}</div>
        <div class=a>${song ? esc(song.artist) : ''}</div></div><div class=key>${song ? esc(C.pretty(C.keyName(C.shapeKey(song)))) : ''}</div>${btns}</div>`;
    }).join('') || '<div class=empty>Empty setlist. Tap Songs to add some.</div>'}</div></div>`;
  $('#sn').onchange = e => { set.name = e.target.value.trim() || 'Setlist'; save(); };
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= set.items.length) return; [set.items[i], set.items[j]] = [set.items[j], set.items[i]]; save(); render(); };
  const first = set.items.findIndex(it => it.song && getSong(it.song));
  actions = {
    back: () => window.goBack(),
    play: () => first >= 0 && show({ v: 'song', id: set.items[first].song, set: set.id, idx: first }),
    go: el => { const i = +el.dataset.i, it = set.items[i]; if (getSong(it.song)) show({ v: 'song', id: it.song, set: set.id, idx: i }); },
    up: el => move(+el.dataset.i, -1),
    dn: el => move(+el.dataset.i, 1),
    rm: el => { set.items.splice(+el.dataset.i, 1); save(); render(); },
    brk: async () => { const n = await ask('Name this break', { value: 'Break', ok: 'Add' }); if (n === null) return; set.items.push({ divider: n || 'Break' }); save(); render(); },
    del: async () => { if (await ask(`Delete setlist "${set.name}"? The songs stay in your library.`, { ok: 'Delete setlist', danger: true })) { db.setlists = db.setlists.filter(x => x !== set); save(); window.goBack(); } },
    add: () => {
      const sb = set.band && db.bands.find(x => x.id === set.band);
      songPicker({ title: sb ? `Add ${sb.name} songs` : 'Add songs', list: () => db.songs.filter(x => songInBand(x, sb)),
        on: x => set.items.some(i => i.song === x.id), onLabel: '✓ in set',
        tap: x => { set.items.push({ song: x.id }); toast('Added ' + x.title); } });
    },
  };
}

// Song list with ticks: tap calls tap(song); used for "Add songs" (setlists) and "Choose songs" (bands)
function songPicker({ title, list, on, tap, onLabel }) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class=bar><h1>${esc(title)}</h1><label class="search grow">${I('search')}<input id=pq placeholder="Search" autocomplete=off></label><button id=pd class=primary>${I('check', 'Done')}</button></div><div class=list id=pl></div>`;
  document.body.appendChild(m);
  const fill = () => {
    const q = $('#pq').value.toLowerCase();
    $('#pl').innerHTML = list().filter(x => (x.title + ' ' + x.artist).toLowerCase().includes(q)).sort((a, b) => a.title.localeCompare(b.title))
      .map(x => `<div class=row data-id="${esc(x.id)}"><div class=grow><div class=t>${esc(x.title)}</div><div class=a>${esc(x.artist)}</div></div>
        <div class="tickpill${on(x) ? ' on' : ''}">${I('check')}<span>${onLabel.replace('✓ ', '')}</span></div></div>`).join('') || '<div class=empty>No songs here yet.</div>';
  };
  fill();
  $('#pq').oninput = fill;
  $('#pd').onclick = () => { m.remove(); render(); };
  $('#pl').onclick = e => { const r = e.target.closest('.row'); if (!r) return; tap(getSong(r.dataset.id)); save(); fill(); };
}

render();
})();
