import * as M from './hmodel.mjs';
import { hfxBuild, hfxLook } from './e8model.mjs';
const X = hfxBuild(0); const rows = [];
for (let d = 256; d < 24 * 256; d++) for (let c = 0; c < M.NLOG; c += 1) { const ex = 2816 * 8 / (d * M.hCos[c]); if (ex < 6 || ex > 100) continue;
  const r = hfxLook(X, d, c), e = (8 * r.px + r.a - 4) / 8 - ex; rows.push([Math.abs(e), e, d, c, ex, r.k]); }
rows.sort((a, b) => b[0] - a[0]); console.log('worst 8:', rows.slice(0, 8).map(r => `e=${r[1].toFixed(2)} d=${r[2]} c=${r[3]} h=${r[4].toFixed(1)} k=${r[5]}`).join('\n'));
const hist = {}; for (const r of rows) { const b = r[0] < .0625 ? '<1/16' : r[0] < .125 ? '<1/8' : r[0] < .25 ? '<1/4' : r[0] < .5 ? '<1/2' : '>=1/2'; hist[b] = (hist[b] ?? 0) + 1; } console.log(hist, 'of', rows.length);
