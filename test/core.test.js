// Run: node test/core.test.js [path/to/a/JustChords/backup.json]
const assert = require('assert');
const C = require('../app/src/main/assets/core.js');

assert.strictEqual(C.transposeChord('Bb', 2), 'C');
assert.strictEqual(C.transposeChord('F#m7/C#', -1, true), 'Fm7/C');
assert.strictEqual(C.transposeChord('E/G♯', 1, true), 'F/A');
assert.strictEqual(C.transposeChord('N.C.', 3), 'N.C.');
assert.strictEqual(C.transposeChord('A7sus', 5, false), 'D7sus');
assert.strictEqual(C.keyName(C.parseKey('Bbm')), 'Bbm');
assert.strictEqual(C.parseKey('Bmaj7').minor, false);

// Written in G, sounding Bb, capo 3 -> G shapes, flats key
const pr = { key: { root: 7, minor: false }, shift: 3, capo: 3, text: '[G]Open [Em7]road' };
assert.strictEqual(C.shapeChord(pr, 'G'), 'G');
assert.strictEqual(C.keyName(C.soundingKey(pr)), 'Bb');
assert.strictEqual(C.rewriteSong(pr).text, '[G]Open [Em7]road'); // shapes already as written
const up = C.rewriteSong({ key: { root: 7, minor: false }, shift: 3, capo: 0, text: '[G]Open [Em7]road' });
assert.deepStrictEqual([up.text, C.keyName(up.key), up.shift], ['[Bb]Open [Gm7]road', 'Bb', 0]);
// capo only: written B, capo 4 -> G shapes
assert.strictEqual(C.shapeChord({ key: { root: 11 }, shift: 0, capo: 4 }, 'F#'), 'D');

const p = C.parseSong('Verse 1:\n[Am]I feel so un[Dm]sure\n{soc}\nla [G]la\n{eoc}\n{c: Slow}\n{define: Q base-fret 3 frets x 1 3 3 3 1}');
assert.deepStrictEqual(p.lines.map(l => l.type), ['section', 'lyrics', 'section', 'lyrics', 'comment']);
assert.deepStrictEqual(p.lines[1].parts, [{ chord: 'Am', text: 'I feel so un' }, { chord: 'Dm', text: 'sure' }]);
assert.strictEqual(p.lines[3].chorus, true);
assert.deepStrictEqual(p.defines.Q, [-1, 3, 5, 5, 5, 3]);

const g = n => C.voicings(n, 'guitar')[0].map(f => f < 0 ? 'x' : f).join('');
const u = n => C.voicings(n, 'ukulele')[0].join('');
for (const [n, s] of [['C', 'x32010'], ['G', '320003'], ['Em', '022000'], ['Am', 'x02210'], ['D', 'xx0232'],
  ['E', '022100'], ['A', 'x02220'], ['F', '133211'], ['Bb', 'x13331'], ['B7', 'x21202'], ['G/B', 'x20003'], ['Em7', '020000']])
  assert.strictEqual(g(n), s, n + ' guitar ' + g(n));
for (const [n, s] of [['C', '0003'], ['Am', '2000'], ['F', '2010'], ['G', '0232']])
  assert.strictEqual(u(n), s, n + ' uke ' + u(n));
assert.deepStrictEqual(C.pianoNotes('C/E'), [52, 60, 64, 67]);

// chords-over-lyrics (Ultimate Guitar page text)
const sheet = '[Chorus]\nAm        C      G\nJolene, Jolene, Jolene\n\nAm  C  G  Em\ne|---0---|\nB|---1---|\nG\nShort';
assert.strictEqual(C.fromChordSheet(sheet), 'Chorus:\n[Am]Jolene, Jo[C]lene, J[G]olene\n\n[Am] [C] [G] [Em]\n{sot}\ne|---0---|\nB|---1---|\n{eot}\n[G]Short\n');
assert.ok(C.fromChordSheet('e|---0---|\nG|---2---| When they play\nE|---0---|').split('\n').filter(l => /[{]/.test(l)).length === 2, 'one tab block');
const ug = C.songFromWebPage({ title: 'JOLENE CHORDS (ver 4) by Dolly Parton @ Ultimate-Guitar.Com', text: 'Am C\nJo lene', page: 'Capo: 4 fret' });
assert.deepStrictEqual([ug.title, ug.artist, ug.capo, C.keyName(ug.key)], ['Jolene', 'Dolly Parton', 4, 'Am']);

// Ultimate Guitar page data (synthetic page, same shape as UG's js-store)
const page = d => `<div class="js-store" data-content="${JSON.stringify({ store: { page: { data: d } } }).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></div>`;
const res = C.ugResults(page({ results: [
  { song_name: 'Song', artist_name: 'A & B', type: 'Chords', votes: 5, rating: 4.5, version: 2, tab_url: 'https://tabs.ultimate-guitar.com/tab/x-2' },
  { song_name: 'Song', artist_name: 'A & B', type: 'Tabs', votes: 99, tab_url: 'https://tabs.ultimate-guitar.com/tab/x-t' },
  { song_name: 'Song', artist_name: 'A & B', type: 'Chords', votes: 50, version: 1, tab_url: 'https://tabs.ultimate-guitar.com/tab/x-1' }] }));
assert.deepStrictEqual(res.map(r => r.url.slice(-3)), ['x-1', 'x-2']); // chords only, most votes first
const tabPage = page({ tab: { song_name: 'Song', artist_name: 'A & B', tonality_name: 'G' }, tab_view: { meta: { capo: 2 },
  wiki_tab: { content: '[Verse]\r\n[tab][ch]G[/ch]     [ch]D[/ch]\r\nHello there friend[/tab]\r\n[ch]C[/ch] [ch]G[/ch]' } } });
const us = C.ugSong(tabPage, 'u');
assert.deepStrictEqual([us.title, us.artist, us.capo, C.keyName(us.key), us.text], ['Song', 'A & B', 2, 'G', 'Verse:\n[G]Hello [D]there friend\n[C] [G]\n']);
assert.strictEqual(C.shapeChord(us, 'G'), 'G'); // capo song still shows chords as written
assert.strictEqual(C.ugSong(tabPage, 'u', true).text, 'Verse:\nHello there friend\n');

const fs = require('fs'), path = process.argv[2];
if (path && fs.existsSync(path)) {
  const r = C.importJustChords(JSON.parse(fs.readFileSync(path, 'utf8')));
  for (const x of r.songs) for (const c of C.songChords(x.text))
    assert.ok(C.voicings(c, 'guitar').length && C.voicings(c, 'ukulele').length, 'no shape for ' + c);
  console.log('backup:', r.songs.length, 'songs,', r.setlists.length, 'setlists,', r.missing, 'setlist songs not in backup');
}
console.log('ok');
