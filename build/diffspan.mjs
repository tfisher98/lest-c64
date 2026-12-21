// diffspan.mjs: random spans through interpSpan of two rigs (each from its own memory dump); report the first differences
import { readFileSync } from 'fs';
import { runSpan } from './emurun.mjs';
const ld = (d, s) => ({ mem: new Uint8Array(readFileSync(d)), S: JSON.parse(readFileSync(s, 'utf8')) });
const A = ld(process.argv[2], process.argv[3]), B = ld(process.argv[4], process.argv[5]);
let seed = 12345; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
let bad = 0, N = +(process.argv[6] ?? 4000);
for (let t = 0; t < N; t++) {
  const L = rnd(150), R = Math.min(159, L + 2 + rnd(rnd(3) === 0 ? 120 : 30)), VL = 8 + rnd(1000), VR = 8 + rnd(1000);
  const vpb = rnd(3) === 0 ? 0 : (process.env.AOFF ? 1 + rnd(201) : 6 + rnd(244)), axis = rnd(2);
  let vl = VL, vr = VR; if (process.env.CONSIST && vpb) { const vp = process.env.AOFF ? vpb : vpb - 48; if (vp > R && vl < vr) [vl, vr] = [vr, vl]; if (vp < L && vr <= vl) vr = vl + 1; }
  const mk = (X) => { const m = Uint8Array.from(X.mem); m[X.S.faceIdT + R] = 0; m[X.S.runPFT] = axis ? 0x40 : 0; return m; };
  const run = (X, off = 0) => { const mm = mk(X);
    if (X.S.vpR !== undefined) { const vp = vpb - 48, ax = vpb ? (axis ? 0x40 : 0) : (axis ? 0 : 0x40);
      mm[X.S.vpAx] = ax; mm[X.S.vpR] = Math.max(vp, 0); mm[X.S.vpN] = (-vp) & 255; return runSpan(mm, X.S, L, R, vl, vr, {}); }
    const v = vpb ? vpb + off : 0; return runSpan(mm, X.S, L, R, vl, vr, { vpA: axis ? 0 : v, vpB: axis ? v : 0 }); };
  const a = run(A, +(process.env.AOFF ?? 0)), b = run(B, +(process.env.BOFF ?? 0));
  const da = [], hf = i => i;
  for (let c = L; c <= Math.min(159, R + 1); c++) if (a.out[c] !== b.out[c] || a.m[A.S.colHF + c] !== b.m[B.S.colHF + c]) da.push(c + ':' + a.out[c] + '/' + b.out[c]);
  if (da.length) { bad++; if (bad <= 10) console.log('DIFF L', L, 'R', R, 'VL', VL, 'VR', VR, 'vb', vpb, 'axis', axis, da.slice(0, 6).join(' ')); }
}
console.log('spans', N, 'differing', bad);
