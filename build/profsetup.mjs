import fs from 'fs';
const k = process.argv[2] ?? 'P';
const rig = { R: 'rig-pc4', P: 'rig-pc2', C: 'rig-pcbase2', base: '../../lest-c64-hbase/build/rig-hbase' }[k];
const s = JSON.parse(fs.readFileSync(`${rig}.syms.json`, 'utf8'));
const L = Object.entries(s).filter(([n, a]) => typeof a === 'number' && /^[A-Za-z_]\w*$/.test(n)).map(([n, a]) => [a, n]).sort((a, b) => a[0] - b[0]);
const near = a => { let r = null; for (const [x, n] of L) { if (x <= a) r = n; else break; } return r; };
for (const W of ['walkf', 'spinf']) {
  const agg = {}, seen = new Set(); const lo = s.hfSplit ?? s.interpSpan, hi = s.isHdE;
  for (const l of fs.readFileSync(`prof-${k}-${W}.txt`, 'utf8').split('\n')) {
    const m = /^\s*([\d,]+)\s+[\d.]+%\s+([\d,]+)\s+(?:[\d.]+%?\s+)*\.C:([0-9a-f]{4})\s/.exec(l); if (!m) continue;
    const a = parseInt(m[3], 16); if (a < Math.min(lo, s.isRt ?? lo) || a >= hi) continue;
    const key = near(a); agg[key] = (agg[key] ?? 0) + +m[1].replace(/,/g, '') / 300; }
  console.log(`\n${k} ${W}: setup cycles per frame by label (sums ${Object.values(agg).reduce((x, y) => x + y, 0).toFixed(0)})`);
  for (const [n, c] of Object.entries(agg).sort((a, b) => s[a[0]] - s[b[0]])) console.log('  ' + n.padEnd(12), c.toFixed(1).padStart(8));
}
