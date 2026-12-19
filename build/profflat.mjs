import fs from 'fs';
for (const W of ['walkf', 'spinf']) {
  const T = {};
  for (const k of ['base', 'C', 'P']) {
    T[k] = {};
    const t = fs.readFileSync(`prof-${k}-${W}.txt`, 'utf8').split('\n');
    for (const l of t) { const m = /^\s*([\d,]+)\s+[\d.]+%\s+([\d,]+)\s+[\d.]+%\s+\.(\w+)\s*$/.exec(l); if (m) T[k][m[3]] = +m[2].replace(/,/g, '') / 300; }
  }
  const names = [...new Set(Object.values(T).flatMap(o => Object.keys(o)))];
  const rows = names.map(n => [n, T.base[n] ?? 0, T.C[n] ?? 0, T.P[n] ?? 0]).sort((a, b) => Math.max(Math.abs(b[2] - b[1]), Math.abs(b[3] - b[1])) - Math.max(Math.abs(a[2] - a[1]), Math.abs(a[3] - a[1])));
  console.log(`\n${W}: self cycles per frame by routine (biggest movers; every routine the profile lists, ${rows.length})`);
  console.log('routine'.padEnd(20), 'base'.padStart(8), 'C'.padStart(8), 'dC'.padStart(7), 'P'.padStart(8), 'dP'.padStart(7));
  let tb = 0, tc = 0, tp = 0;
  for (const [n, b, c, p] of rows) { tb += b; tc += c; tp += p; console.log(n.padEnd(20), b.toFixed(0).padStart(8), c.toFixed(0).padStart(8), (c - b).toFixed(0).padStart(7), p.toFixed(0).padStart(8), (p - b).toFixed(0).padStart(7)); }
  console.log('TOTAL'.padEnd(20), tb.toFixed(0).padStart(8), tc.toFixed(0).padStart(8), (tc - tb).toFixed(0).padStart(7), tp.toFixed(0).padStart(8), (tp - tb).toFixed(0).padStart(7));
}
