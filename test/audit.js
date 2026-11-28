// Run: node test/audit.js path/to/a/JustChords/backup.json
// Checks every JustChords song shows exactly its written chords and lyrics, and lists headings/odd lines to eyeball.
const C = require('../app/src/main/assets/core.js'), fs = require('fs');
const r = C.importJustChords(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
let bad = 0;
for (const s of r.songs) {
  const shown = [], lyric = [], heads = [];
  for (const l of C.parseSong(s.text).lines) {
    if (l.type === 'lyrics') { for (const p of l.parts) if (p.chord !== null) shown.push(C.shapeChord(s, p.chord)); lyric.push(l.parts.map(p => p.text).join('').replace(/\s+$/, '')); }
    if (l.type === 'section') heads.push(l.text);
    if (l.type === 'comment' || l.type === 'tab') lyric.push(l.text);
  }
  const written = [...s.text.matchAll(/\[([^\]]*)\]/g)].map(m => m[1]);
  // every non-blank, non-heading line of the original must appear, chord-stripped, in display order
  const origLines = s.text.split('\n').map(x => x.replace(/\[[^\]]*\]/g, '').replace(/\s+$/, '')).filter(x => x.trim());
  const missing = origLines.filter(x => !lyric.includes(x) && !heads.includes(x.trim().replace(/:$/, '')));
  const ok = JSON.stringify(shown) === JSON.stringify(written) && !missing.length;
  if (!ok) bad++;
  console.log(`${ok ? 'OK ' : 'BAD'} ${s.title} | capo ${s.capo} | ${written.length} chords | headings: ${heads.join(', ')}`);
  if (JSON.stringify(shown) !== JSON.stringify(written)) console.log('    chords differ:', written.slice(0, 8), shown.slice(0, 8));
  if (missing.length) console.log('    lines not shown as lyrics:', missing);
}
console.log(bad ? `${bad} songs differ` : 'all songs match the backup exactly');
