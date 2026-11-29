<p align="center"><img src="brand/icon.png" width="128" alt="Nightjar icon"></p>

<h1 align="center">Nightjar</h1>
<p align="center"><b>Chord charts for bands, built for the stage.</b></p>
<p align="center">Free · Open source (MIT) · Android</p>

<p align="center"><img src="brand/screenshot.png" width="760" alt="Screenshot"></p>

Nightjar is a chord-chart app for tablets on music stands. Charts are big, readable and dark enough for a dim stage. Transpose or capo with one tap. When the band leader turns the page, every tablet in the band follows over Wi-Fi.

## Who it's for

- **Cover and function bands** with a large repertoire and a different set every night.
- **Singers and guitarists** who need clear chords above the lyrics at arm's length.
- **Worship teams, open-mic hosts and teachers** sharing charts with a group.

## What it does

- **Charts in plain text**: put chords in brackets before the syllable, `[G]Amazing [D]grace`, and it lays them out neatly.
- **Transpose, capo and key**: shows the shapes you play or the key that sounds, in sharps or flats as the key needs.
- **Guitar and ukulele chord diagrams** for every chord in a song.
- **Bands and setlists**: several bands, ordered sets and break dividers.
- **Band sync**: one tablet leads, and the others follow song and section over local Wi-Fi with no internet needed.
- **Imports** from JustChords backups and pasted chord sheets.
- **Stage mode**: dark theme, large type and no distractions.

## Why it's free

Musicians already pay for gear, rehearsal rooms and petrol. A chord chart is a text file with some formatting. Nightjar works offline on a tablet you already own, syncs over the venue's Wi-Fi or a phone hotspot, and needs no account or cloud, so there is nothing to charge for.

## Run

```bash
./gradlew assembleDebug
node test/core.test.js          # chart engine tests
sh test/mkpreview.sh            # optional: build a desktop preview with sample songs
```

## Licence

MIT. Use it, change it, sell it, ship it. See [LICENSE](LICENSE).
