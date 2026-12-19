// profpc: where the interpolator's cycles go, by code region, per frame, for main (base), Stage C (C) and HFPC (P)
import fs from 'fs';
const rigs = { base: 'D:/retro/lest-c64-hbase/build/rig-hbase.syms.json', C: 'build/rig-pcbase2.syms.json', P: 'build/rig-pc2.syms.json', Q: 'build/rig-pc3.syms.json', R: 'build/rig-pc4.syms.json' };
const FR = 300;
for (const W of ['walkf', 'spinf']) {
  console.log(`\n${W}: cycles per frame in interpSpan's code, by region`);
  const out = {};
  for (const k of Object.keys(rigs)) {
    const s = JSON.parse(fs.readFileSync(rigs[k], 'utf8'));
    const seen = new Map();
    for (const l of fs.readFileSync(`build/prof-${k}-${W}.txt`, 'utf8').split('\n')) {
      const m = /^\s*([\d,]+)\s+[\d.]+%\s+([\d,]+)\s+(?:[\d.]+%?\s+)*\.C:([0-9a-f]{4})\s/.exec(l); if (!m) continue;
      { const a = parseInt(m[3], 16), o = seen.get(a) ?? [0, 0]; seen.set(a, [o[0] + +m[1].replace(/,/g, ''), o[1] + +m[2].replace(/,/g, '')]); } }
    const first = Math.min(...['isA1', 'isRt', 'hfSplit', 'interpSpan'].map(n => s[n]).filter(x => x !== undefined));
    const sub = s.isSub ?? s.interpSpan, hd = s.isHdE, dn = s.isDn + 3;
    const reg = [['before setup (tail/split)', first, s.interpSpan], ['setup (interpSpan..isHdE)', s.interpSpan, hd], ['loops (isHdE..isDn)', hd, dn]];
    const o = {}; let tot = 0;
    for (const [n, lo, hi] of reg) { let cy = 0; for (const [a, [c]] of seen) if (a >= lo && a < hi) cy += c; o[n] = cy / FR; tot += cy / FR; }
    o.total = tot; o.entries = (seen.get(s.interpSpan)?.[1] ?? 0) / FR;
    out[k] = o;
  }
  console.log('region'.padEnd(32), ...Object.keys(rigs).map(k => k.padStart(9)));
  for (const n of Object.keys(out.base)) console.log(n.padEnd(32), ...Object.keys(rigs).map(k => out[k][n].toFixed(n === 'entries' ? 2 : 0).padStart(9)));
  console.log('cycles per entry'.padEnd(32), ...Object.keys(rigs).map(k => (out[k].total / out[k].entries).toFixed(0).padStart(9)));
}
