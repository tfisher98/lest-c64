import * as M from './hmodel.mjs';
import { hfxBuild, hfxLook } from './e8model.mjs';
const rep = (off) => { const X = hfxBuild(off); let w = 0, s = 0, sb = 0, n = 0, wb = 0;
  for (let d = 256; d < 24 * 256; d++) for (let c = 0; c < M.NLOG; c += 2) { const ex = 2816 * 8 / (d * M.hCos[c]); if (ex < 6 || ex > 100) continue;
    const r = hfxLook(X, d, c); if (r.k > 255) throw new Error('k ' + r.k); const e = (8 * r.px + r.a - 4) / 8 - ex; s += Math.abs(e); sb += e; n++; w = Math.max(w, Math.abs(e)); }
  return { off, worst: w, mean: s / n, bias: sb / n }; };
for (const off of [-3, -2, -1, 0, 1, 2, 3]) { const r = rep(off); console.log('HFOFF', off, ' worst', r.worst.toFixed(3), ' mean|e|', r.mean.toFixed(4), ' signed', r.bias.toFixed(4)); }
