// Nightjar core: ChordPro parsing, transposition, chord shapes, JustChords import. No DOM.
'use strict';
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const MAJ_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MIN_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mod12 = i => ((i % 12) + 12) % 12;
const ascii = s => s.replace(/♭/g, 'b').replace(/♯/g, '#');
const pretty = s => s.replace(/([A-G])b/g, '$1♭').replace(/([A-G])#/g, '$1♯');

function noteIndex(n) {
  const m = /^([A-G])([#b]?)/.exec(ascii(n || ''));
  return m ? mod12(LETTER[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)) : -1;
}
const spell = (i, flats) => (flats ? FLATS : SHARPS)[mod12(i)];

const CHORD_RE = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/;
const QUAL_RE = /^(?:maj|min|mi|ma|m|M|dim|aug|sus|add|alt|no|o|°|ø|Δ|\+|-|\d+|b|#|\(|\)|,|\*)*$/;
function parseChord(s) {
  const m = CHORD_RE.exec(ascii(String(s).trim()));
  if (!m || !QUAL_RE.test(m[2])) return null; // N.C., "Chorus", riff markers etc. are left as written
  return { root: noteIndex(m[1]), qual: m[2], bass: m[3] ? noteIndex(m[3]) : null,
    flat: m[1].includes('b') || (m[3] || '').includes('b') };
}

// flats: true/false to force spelling, null to keep the chord's own sharp/flat style
function transposeChord(s, n, flats = null) {
  const p = parseChord(s);
  if (!p) return s;
  const f = flats === null ? p.flat : flats;
  return spell(p.root + n, f) + p.qual + (p.bass !== null ? '/' + spell(p.bass + n, f) : '');
}

// ---- keys --------------------------------------------------------------
function parseKey(s) {
  const r = noteIndex(s);
  return r < 0 ? null : { root: r, minor: /^[A-G][#b♭♯]?m(?!aj)/.test(String(s).trim()) };
}
const keyName = k => k ? (k.minor ? MIN_KEYS[mod12(k.root)] + 'm' : MAJ_KEYS[mod12(k.root)]) : '';
const shiftKey = (k, n) => k ? { root: mod12(k.root + n), minor: k.minor } : null;
function keyFlats(k) {
  if (!k) return null;
  const r = mod12(k.root);
  return keyName(k).includes('b') || (!k.minor && r === 5) || (k.minor && [0, 2, 5, 7].includes(r));
}

// Song model: written chords in `text`, `key` = key the text is written in,
// `shift` = semitones to the sounding key, `capo` = fret. Shapes shown = written + shift - capo.
const soundingKey = song => shiftKey(song.key, song.shift || 0);
const shapeKey = song => shiftKey(song.key, (song.shift || 0) - (song.capo || 0));
const displayShift = song => (song.shift || 0) - (song.capo || 0);
const shapeChord = (song, c) => displayShift(song) ? pretty(transposeChord(c, displayShift(song), keyFlats(shapeKey(song)))) : c; // untouched = exactly as written

// Save chords as shown: the text becomes the shapes on screen; capo and sounding key are kept
function rewriteSong(song) {
  const n = displayShift(song), fl = keyFlats(shapeKey(song));
  const text = song.text.replace(/\[([^\]]*)\]/g, (_, c) => '[' + transposeChord(c, n, fl) + ']');
  return Object.assign({}, song, { text, key: shapeKey(song), shift: song.capo || 0 });
}

// ---- ChordPro ----------------------------------------------------------
const ALIAS = { t: 'title', st: 'subtitle', a: 'artist', c: 'comment', ci: 'comment', cb: 'comment',
  comment_italic: 'comment', comment_box: 'comment', highlight: 'comment',
  soc: 'start_of_chorus', eoc: 'end_of_chorus', sov: 'start_of_verse', eov: 'end_of_verse',
  sob: 'start_of_bridge', eob: 'end_of_bridge', sot: 'start_of_tab', eot: 'end_of_tab',
  sog: 'start_of_grid', eog: 'end_of_grid' };
const SECTION_WORDS = /^(verse|chorus|pre[- ]?chorus|bridge|intro|outro|instrumental|solo|interlude|tag|coda|break|refrain|hook|ending|riff|middle ?8|post[- ]?chorus)\b[\w\s()#.x-]*:?$/i;
function isSectionLabel(t) {
  t = t.trim();
  return t.length < 40 && (SECTION_WORDS.test(t) || (/:$/.test(t) && t.split(/\s+/).length <= 4));
}

function parseSong(text) {
  const meta = {}, defines = {}, lines = [];
  let section = null;
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (/^#/.test(line)) continue;
    const d = /^\s*\{\s*([\w-]+)\s*(?:[: ]\s*(.*?))?\s*\}\s*$/.exec(line);
    if (d) {
      const k = ALIAS[d[1].toLowerCase()] || d[1].toLowerCase(), v = d[2] || '';
      if (k === 'comment') lines.push({ type: 'comment', text: v });
      else if (k.startsWith('start_of_')) {
        section = k.slice(9);
        const label = v.replace(/^label\s*=\s*["']?|["']$/g, '') || (section === 'chorus' ? 'Chorus' : '');
        if (label) lines.push({ type: 'section', text: label });
      } else if (k.startsWith('end_of_')) section = null;
      else if (k === 'chorus') lines.push({ type: 'section', text: v || 'Chorus' });
      else if (k === 'define') {
        const m = /^(\S+)\s+base-fret\s+(\d+)\s+frets\s+([\dxXN\s-]+)/.exec(v);
        if (m) {
          const base = +m[2];
          defines[m[1]] = m[3].trim().split(/\s+/).map(f => /^\d+$/.test(f) ? (+f === 0 ? 0 : +f + base - 1) : -1);
        }
      } else meta[k] = v;
      continue;
    }
    if (section === 'tab' || section === 'grid') { lines.push({ type: 'tab', text: line }); continue; }
    if (!line.trim()) { lines.push({ type: 'blank' }); continue; }
    const parts = [], re = /\[([^\]]*)\]/g;
    let last = 0, chord = null, m;
    while ((m = re.exec(line))) {
      if (m.index > last || chord !== null) parts.push({ chord, text: line.slice(last, m.index) });
      chord = m[1]; last = re.lastIndex;
    }
    parts.push({ chord, text: line.slice(last) });
    const hasChord = parts.some(p => p.chord !== null);
    if (!hasChord && isSectionLabel(line)) { lines.push({ type: 'section', text: line.trim().replace(/:$/, '') }); continue; }
    lines.push({ type: 'lyrics', parts, hasChord, chorus: section === 'chorus' });
  }
  return { meta, defines, lines };
}

function songChords(text) {
  const seen = new Set();
  for (const m of String(text || '').matchAll(/\[([^\]]+)\]/g)) if (parseChord(m[1])) seen.add(m[1].trim());
  return [...seen];
}

// ---- chord tones -------------------------------------------------------
const MAJ = [0, 4, 7], MIN = [0, 3, 7];
const QUAL = { '': MAJ, maj: MAJ, M: MAJ, m: MIN, min: MIN, '-': MIN, '5': [0, 7],
  '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], min7: [0, 3, 7, 10], '-7': [0, 3, 7, 10],
  maj7: [0, 4, 7, 11], M7: [0, 4, 7, 11], ma7: [0, 4, 7, 11], 'Δ': [0, 4, 7, 11], 'Δ7': [0, 4, 7, 11],
  mmaj7: [0, 3, 7, 11], mM7: [0, 3, 7, 11], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9],
  '9': [0, 4, 7, 10, 2], m9: [0, 3, 7, 10, 2], maj9: [0, 4, 7, 11, 2], '69': [0, 4, 7, 9, 2],
  add9: [0, 4, 7, 2], add2: [0, 4, 7, 2], madd9: [0, 3, 7, 2], add11: [0, 4, 7, 5],
  '2': [0, 2, 7], sus: [0, 5, 7], sus4: [0, 5, 7], sus2: [0, 2, 7],
  '7sus': [0, 5, 7, 10], '7sus4': [0, 5, 7, 10], '7sus2': [0, 2, 7, 10], '9sus4': [0, 5, 7, 10, 2],
  dim: [0, 3, 6], 'o': [0, 3, 6], '°': [0, 3, 6], dim7: [0, 3, 6, 9], 'o7': [0, 3, 6, 9], '°7': [0, 3, 6, 9],
  aug: [0, 4, 8], '+': [0, 4, 8], m7b5: [0, 3, 6, 10], 'ø': [0, 3, 6, 10], 'ø7': [0, 3, 6, 10],
  '11': [0, 7, 10, 5], m11: [0, 3, 7, 10, 5], '13': [0, 4, 10, 9], '7b9': [0, 4, 7, 10, 1], '7#9': [0, 4, 7, 10, 3] };

function chordTones(name) {
  const p = parseChord(name);
  if (!p) return null;
  let iv = QUAL[p.qual];
  if (!iv) { // ponytail: unknown qualities fall back to triad (+7th if written); add to QUAL when one shows up
    const minor = /^m(?!aj)|^min|^-/.test(p.qual);
    iv = (minor ? MIN : MAJ).slice();
    if (/maj7|M7/.test(p.qual)) iv.push(11); else if (/7|9|11|13/.test(p.qual)) iv.push(10);
  }
  return { root: p.root, bass: p.bass, iv };
}

// ---- fretted shapes (search, works for any tuning) ---------------------
const TUNINGS = { guitar: [40, 45, 50, 55, 59, 64], ukulele: [67, 60, 64, 69] };

function voicings(name, inst = 'guitar', max = 8) {
  const ct = chordTones(name), tun = TUNINGS[inst];
  if (!ct || !tun) return [];
  const guitar = inst === 'guitar';
  const pcs = new Set(ct.iv.map(i => mod12(ct.root + i)));
  if (ct.bass !== null) pcs.add(ct.bass);
  let req = [...new Set(ct.iv)];
  if (req.length >= 4) req = req.filter(i => i !== 7); // fifth is optional in 4+ note chords
  const reqPcs = req.slice(0, tun.length).map(i => mod12(ct.root + i));
  if (ct.bass !== null && !reqPcs.includes(ct.bass)) reqPcs.push(ct.bass);
  const bassPc = ct.bass !== null ? ct.bass : ct.root;
  const best = new Map();

  const evaluate = fr => {
    const sounding = fr.map((f, i) => f < 0 ? null : tun[i] + f).filter(x => x !== null);
    if (sounding.length < Math.min(4, req.length + 1)) return;
    const lo = fr.findIndex(f => f >= 0), hi = fr.length - 1 - [...fr].reverse().findIndex(f => f >= 0);
    if (lo > 2 || fr.length - 1 - hi > 2 || fr.slice(lo, hi + 1).includes(-1)) return; // mutes only at the edges
    if (guitar && mod12(sounding[0]) !== bassPc) return; // lowest guitar string sets the bass
    const have = new Set(sounding.map(mod12));
    if (!reqPcs.every(p => have.has(p))) return;
    const fretted = fr.filter(f => f > 0);
    const mx = fretted.length ? Math.max(...fretted) : 0, mn = fretted.length ? Math.min(...fretted) : 0;
    if (mx - mn > 3) return;
    const first = fr.indexOf(mn);
    const barre = fretted.filter(f => f === mn).length >= 2 && fr.slice(first).every(f => f !== 0);
    const fingers = barre ? 1 + fretted.filter(f => f > mn).length : fretted.length;
    if (fingers > 4) return;
    const mutes = fr.filter(f => f < 0).length + (fr.length - 1 - hi) * 0.7; // treble mutes cost more
    const score = mx + mutes * 1.5 + fingers * 0.5 + (barre ? 1 : 0) + (!barre && fingers === 4 ? 1.5 : 0) + (have.has(mod12(ct.root + 7)) ? 0 : 0.5);
    const key = fr.join(',');
    if (!best.has(key) || best.get(key).score > score) best.set(key, { frets: fr, score });
  };

  for (let start = 0; start <= 12; start++) {
    const opts = tun.map((open, si) => {
      const o = [];
      if (guitar) o.push(-1);
      if (pcs.has(mod12(open))) o.push(0);
      for (let f = Math.max(1, start); f <= start + 3; f++) if (pcs.has(mod12(open + f))) o.push(f);
      return o;
    });
    const cur = [];
    (function rec(si) {
      if (si === tun.length) return evaluate(cur.slice());
      for (const f of opts[si]) {
        cur[si] = f; rec(si + 1);
      }
    })(0);
  }
  return [...best.values()].sort((a, b) => a.score - b.score).slice(0, max).map(v => v.frets);
}

// Piano: MIDI notes, bass below for slash chords
function pianoNotes(name) {
  const ct = chordTones(name);
  if (!ct) return [];
  const many = ct.iv.length >= 4;
  const up = ct.iv.map(i => (many && i > 0 && i < 7 && i !== 3 && i !== 4 && i !== 6) ? i + 12 : i).sort((a, b) => a - b);
  const base = 48 + ct.root;
  const notes = up.map(i => base + 12 * (ct.bass !== null ? 1 : 0) + i);
  if (ct.bass !== null) notes.unshift(48 + ct.bass);
  return notes;
}

// ---- chords-over-lyrics (Ultimate Guitar and most chord sites) -> ChordPro --
const isChordToken = t => !!parseChord(t) || /^(\||x\d+|\(x?\d+x?\)|N\.?C\.?|\(|\)|-+|\/+|%)$/i.test(t);
function isChordLine(line) {
  const toks = line.trim().split(/\s+/);
  return line.trim() !== '' && toks.every(isChordToken) && toks.some(t => parseChord(t));
}
const isTabLine = l => /^\s*[a-gA-G]?[#b]?\s*\|/.test(l) && /-{3,}/.test(l); // notes may trail the staff

function fromChordSheet(text) {
  const lines = String(text).replace(/\r/g, '').replace(/ /g, ' ').split('\n');
  const out = [];
  let inTab = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].replace(/\s+$/, '');
    if (isTabLine(l)) { if (!inTab) out.push('{sot}'); inTab = true; out.push(l); continue; }
    if (inTab) { out.push('{eot}'); inTab = false; }
    const sec = /^\s*\[([^\]]+)\]\s*$/.exec(l);
    if (sec && !parseChord(sec[1])) { out.push(sec[1].trim() + ':'); continue; }
    if (!isChordLine(l)) { out.push(l); continue; }
    const next = lines[i + 1] !== undefined ? lines[i + 1].replace(/\s+$/, '') : '';
    const chords = [...l.matchAll(/\S+/g)].map(m => ({ c: m[0], at: m.index }));
    if (next.trim() && !isChordLine(next) && !isTabLine(next) && !/^\s*\[[^\]]+\]\s*$/.test(next)) {
      let lyric = next.replace(/ /g, ' ');
      for (const { c, at } of chords.slice().reverse()) {
        if (lyric.length < at) lyric = lyric.padEnd(at);
        lyric = lyric.slice(0, at) + (parseChord(c) ? '[' + c + ']' : '') + lyric.slice(at);
      }
      out.push(lyric.replace(/\s+$/, ''));
      i++;
    } else out.push(chords.map(({ c }) => parseChord(c) ? '[' + c + ']' : c).join(' '));
  }
  if (inTab) out.push('{eot}');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// Page grabbed from the in-app browser: {title, text, page}
function songFromWebPage(o) {
  const m = /^(.*?)\s+(?:chords|tab|tabs|ukulele chords|ukulele|bass|official)\b.*?\bby\s+(.*?)\s*(?:@|\||$)/i.exec(o.title || '');
  const titleCase = s => s.toLowerCase().replace(/(^|[\s(-])(\S)/g, (_, a, b) => a + b.toUpperCase());
  const text = fromChordSheet(o.text || '');
  const capo = /Capo:\s*(\d+)/i.exec(o.page || ''), key = /Key:\s*([A-G][#b]?m?)\b/.exec(o.page || '');
  return { id: 'u-' + Math.random().toString(36).slice(2), title: m ? titleCase(m[1].trim()) : (o.title || 'New song'),
    artist: m ? m[2].trim() : '', key: (key && parseKey(key[1])) || firstChordKey(text), capo: capo ? +capo[1] : 0, shift: capo ? +capo[1] : 0, text, source: o.url || '' };
}

// ---- Ultimate Guitar pages fetched by the app (search + chords) ------------
function ugData(html) {
  const m = /class="js-store"\s+data-content="([^"]*)"/.exec(html || '');
  if (!m) return null;
  const json = m[1].replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
  try { return JSON.parse(json).store.page.data; } catch (e) { return null; }
}
// Chord charts only (not tabs, bass, Pro), most-voted first
function ugResults(html) {
  const d = ugData(html);
  return ((d && d.results) || []).filter(r => /^(Chords|Ukulele Chords)$/.test(r.type || '') && /^https:\/\/tabs\.ultimate-guitar\.com\//.test(r.tab_url || ''))
    .map(r => ({ title: r.song_name, artist: r.artist_name, type: r.type, version: r.version || 1, key: r.tonality_name || '',
      rating: r.rating || 0, votes: r.votes || 0, url: r.tab_url }))
    .sort((a, b) => b.votes - a.votes);
}
// Lyrics only: no chords, no tab blocks, no chord-only lines
function lyricsOnly(text) {
  const out = [];
  let tab = false;
  for (const l of String(text).split('\n')) {
    if (/^\s*\{\s*(sot|start_of_tab)/.test(l)) { tab = true; continue; }
    if (/^\s*\{\s*(eot|end_of_tab)/.test(l)) { tab = false; continue; }
    if (tab) continue;
    const words = l.replace(/\[[^\]]*\]/g, '');
    if (/\[[^\]]*\]/.test(l) && !/[A-Za-z]{2,}/.test(words.replace(/\b(x\d+|N\.?C\.?)\b/gi, ''))) continue; // chord-only line
    const line = words.replace(/\s+$/, '').replace(/ {2,}/g, ' ').replace(/^ /, '');
    if (line.trim() && line.trim().split(/\s+/).every(w => /^[*(]/.test(w))) continue; // tab notes like "*quick *quick"
    out.push(line);
  }
  // drop headings left with nothing under them (e.g. an Intro that was only chords)
  const kept = out.filter((l, i) => {
    if (!isSectionLabel(l) || /\S/.test(l) === false) return true;
    const next = out.slice(i + 1).find(x => x.trim());
    return next !== undefined && !isSectionLabel(next);
  });
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
function ugSong(html, url, lyrics) {
  const d = ugData(html), t = d && d.tab, tv = d && d.tab_view;
  const raw = tv && tv.wiki_tab && tv.wiki_tab.content;
  if (!raw) return null;
  let text = fromChordSheet(raw.replace(/\[\/?(tab|ch)\]/g, ''));
  const capo = lyrics ? 0 : (parseInt((tv.meta && tv.meta.capo) || t.capo, 10) || 0);
  if (lyrics) text = lyricsOnly(text);
  return { id: 'u-' + Math.random().toString(36).slice(2), title: t.song_name || 'New song', artist: t.artist_name || '',
    key: lyrics ? null : (parseKey(t.tonality_name || '') || firstChordKey(text)), capo, shift: capo, text, source: url || '' };
}

// ---- import ------------------------------------------------------------
function firstChordKey(text) {
  const c = songChords(text)[0], p = c && parseChord(c);
  return p ? { root: p.root, minor: /^m(?!aj)/.test(p.qual) } : null;
}

function songFromChordPro(text, filename) {
  const { meta } = parseSong(text);
  const key = parseKey(meta.key || '') || firstChordKey(text);
  return { id: 'f-' + Math.random().toString(36).slice(2), title: meta.title || String(filename || 'Untitled').replace(/\.[^.]+$/, ''),
    artist: meta.artist || meta.subtitle || '', key, capo: parseInt(meta.capo, 10) || 0, shift: parseInt(meta.capo, 10) || 0, text };
}

function importJustChords(obj) {
  const songs = (obj.songs || []).map(s => {
    const key = s.keyChord && s.keyChord.key ? { root: noteIndex(s.keyChord.key), minor: !!s.keyChord.minor } : firstChordKey(s.rawData);
    // the chords in the backup text are exactly what the band plays. Show them as written,
    // with the capo from the backup; JustChords' transpose setting is kept for reference only.
    const shift = mod12(s.capo || 0);
    return { id: s.id, title: s.title || 'Untitled', artist: s.artist || '', key, capo: s.capo || 0,
      shift: shift > 6 ? shift - 12 : shift, time: s.timeSignature || '', text: s.rawData || '', jcTranspose: s.transpose || '' };
  });
  const ids = new Set(songs.map(s => s.id));
  let missing = 0;
  // ponytail: per-entry capo/transpose overrides in setlists are dropped; songs use their own settings
  const setlists = (obj.playlists || []).map(p => ({ id: p.id, name: p.title || 'Setlist',
    items: (p.arrangement || []).flatMap(a => {
      if (a.type === 'divider') return [{ divider: a.title || 'Break' }];
      if (a.type === 'song' && ids.has(a.index)) return [{ song: a.index }];
      if (a.type === 'song') missing++;
      return [];
    }) }));
  return { songs, setlists, missing };
}

const Core = { SHARPS, FLATS, ascii, pretty, noteIndex, parseChord, transposeChord, parseKey, keyName, shiftKey,
  keyFlats, soundingKey, shapeKey, displayShift, shapeChord, rewriteSong, parseSong, songChords, chordTones,
  TUNINGS, voicings, pianoNotes, songFromChordPro, fromChordSheet, songFromWebPage, ugData, ugResults, ugSong, lyricsOnly, importJustChords, isSectionLabel };
if (typeof module !== 'undefined') module.exports = Core;
