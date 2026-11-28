// A pretend second tablet for testing band sync from a Mac on the same Wi-Fi.
//   node nightjar/test/sync-sim.mjs follow            -> finds a leading tablet, prints what it sends
//   node nightjar/test/sync-sim.mjs lead <backup.json> "<song title>"
//                                                        -> leads: sends that song, then walks down it a line every 1.5 s
import dgram from 'node:dgram';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';

const BEACON = 47231, TCP = 47232, [mode, backup, title] = process.argv.slice(2);
const log = (...a) => console.log(new Date().toISOString().slice(11, 23), ...a);

if (mode === 'follow') {
  const u = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  let connected = false;
  u.on('message', (msg, rinfo) => {
    let b; try { b = JSON.parse(msg); } catch { return; }
    if (b.app !== 'nightjar' || connected) return;
    connected = true; log(`beacon from "${b.name}" at ${rinfo.address}:${b.port} -> connecting`);
    const c = net.connect(b.port, rinfo.address);
    let buf = '';
    c.on('data', d => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        const m = JSON.parse(line);
        if (m.t === 'song') log(`SONG "${m.song.title}" (${m.song.artist}), ${m.song.text.length} chars`);
        else if (m.t === 'pos') log(`POS line ${m.line} off ${(+m.off).toFixed(2)}`);
        else if (m.t !== 'hb') log('other', line.slice(0, 80));
      }
    });
    c.on('close', () => { log('leader closed'); process.exit(0); });
  });
  u.bind(BEACON, () => log('listening for leading tablets…'));
} else if (mode === 'lead') {
  const d = JSON.parse(fs.readFileSync(backup, 'utf8'));
  const s = [...(d.songs || []), ...(d.songsTrash || [])].find(x => x.title === title);
  if (!s) { console.error('song not found'); process.exit(1); }
  const song = { id: s.id, title: s.title, artist: s.artist, key: null, capo: s.capo || 0, shift: s.capo || 0, text: s.rawData };
  const clients = new Set();
  let line = 0;
  const send = m => { const l = JSON.stringify(m) + '\n'; clients.forEach(c => c.write(l)); };
  net.createServer(c => {
    log('a tablet is following'); clients.add(c);
    c.write(JSON.stringify({ t: 'song', song }) + '\n');
    c.write(JSON.stringify({ t: 'pos', id: song.id, line, off: 0 }) + '\n');
    c.on('close', () => clients.delete(c)); c.on('error', () => clients.delete(c));
  }).listen(TCP, () => log('leading with', title));
  const u = dgram.createSocket('udp4'); u.bind(() => u.setBroadcast(true));
  const bcast = Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal)
    .map(a => a.address.split('.').slice(0, 3).join('.') + '.255');
  setInterval(() => {
    const b = Buffer.from(JSON.stringify({ app: 'nightjar', v: 1, id: 'macsim', name: 'Mac test leader', port: TCP }));
    bcast.forEach(addr => u.send(b, BEACON, addr));
    send({ t: 'hb' });
  }, 1000);
  setInterval(() => { if (clients.size) { line += 2; send({ t: 'pos', id: song.id, line, off: 0 }); log('sent line', line); } }, 1500);
}
