// hlooks.mjs -- height lookups as models: look(d, c) -> { px, a } (colH, colHF), d = the cast distance in 1/256 cells, c = the column.
//   node build/hlooks.mjs            prints each look's accuracy against the exact height (h 6..100, the part that shows)
// as-built HFRAC=2 (hfBuild / hzLg of src/build-iray.mjs), HFRAC=3 (hfLinBuild), and candidates for a cheaper lookup.
import * as M from './hmodel.mjs';
const NLOG = M.NLOG, hCos = M.hCos;
const nJofY = y => y < 64 ? y : y < 96 ? 64 + (y - 64) * 2 : y < 128 ? 128 + (y - 96) * 4 : y < 160 ? 256 + (y - 128) * 8 : 512 + (y - 160) * 16;
const nBinW = y => y < 64 ? 1 : y < 96 ? 2 : y < 128 ? 4 : y < 160 ? 8 : 16;
const nBASE = i => i < 2 ? i * 32 : i < 4 ? 64 + (i - 2) * 16 : i < 8 ? 96 + (i - 4) * 8 : i < 16 ? 128 + (i - 8) * 4 : 160 + (i - 16) * 2;
const nSHIFT = i => i < 2 ? 3 : i < 4 ? 4 : i < 8 ? 5 : i < 16 ? 6 : 7;
const H_SAT = Math.log2(2816 / 254), H_LC = Math.log2(Math.min(...hCos));
export const exactH = (d, c) => 2816 * 8 / (d * hCos[c]);

// ---- the perfect quarter pixel ----
export const lookPerf = (d, c) => { const V = Math.max(4, Math.min(1019, Math.round(4 * exactH(d, c)) + 2)); return { px: V >> 2, a: V & 3 }; };

// ---- as built: HFRAC=2 ----
export const hf2Build = (S, bias = -4) => {
  const k0 = H_SAT + H_LC - 1 / S, lgk = j => S * (Math.log2(j) - k0 + H_LC);
  const LF = [...Array(176)].map((_, y) => Math.max(0, Math.round(8 * lgk(nJofY(y) + nBinW(y) / 2)) + bias));
  const cof8 = hCos.map(v => Math.round(8 * S * (Math.log2(v) - H_LC)));
  const E4 = [...Array(257)].map((_, k) => Math.round(4 * Math.max(1, Math.min(254, 2816 / 2 ** (Math.min(k, 255) / S + k0)))));
  const dI = [...Array(256)].map((_, k) => E4[k] - E4[k + 1]);
  const NDI = Math.max(...dI) + 1;
  const dq = [...Array(NDI * 8)].map((_, i) => 18 - Math.round((i >> 3) * (i & 7) / 8));
  return { S, kI: LF.map(v => v >> 3), fy: LF.map(v => v & 7), cof8, eHi: E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4)), eLo: E4.slice(0, 256).map(v => v & 3), dI8: dI.map(d => d * 8), dq,
    top: Math.max(...LF.map(v => v >> 3)) + Math.max(...cof8.map(v => v >> 3)) + 2 };
};
let S2 = 60; { const HL = (await import('./hmodel.mjs')).HL; for (S2 = HL.S; ; S2 -= 0.05) if (hf2Build(S2).top <= 255) break; }
export const HF2 = hf2Build(S2);
export const lookHF2 = (d, c) => { const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7;
  const f = HF2.fy[y] + m + HF2.cof8[c], q = f & 7, k = Math.min(255, HF2.kI[y] + (f >> 3));
  const A = HF2.eLo[k] + HF2.dq[HF2.dI8[k] + q]; return { px: HF2.eHi[k] + (A >> 2), a: A & 3 }; };
// the clamp the asm has (px 1..254): the tables give eHi >= 0 and the build keeps k < 256

// ---- accuracy of a look against the exact height (in pixels; V = 4 px + a, the drawn height is (V - 2) / 4) ----
export const accuracy = look => { let n = 0, sa = 0, sg = 0, w = 0, sq = 0, bad = 0;
  for (let c = 0; c < NLOG; c += 1) for (let u = 0; u < 160; u++) { const hh = 6 * (100 / 6) ** (u / 159), d = Math.round(2816 * 8 / (hh * hCos[c])); if (d < 256 || d >= 24 * 256) continue;
    const L = look(d, c), got = (4 * L.px + L.a - 2) / 4, e = got - exactH(d, c); n++; sa += Math.abs(e); sg += e; sq += e * e; w = Math.max(w, Math.abs(e)); if (Math.abs(e) > 0.5) bad++; }
  return { mean: sa / n, bias: sg / n, rms: Math.sqrt(sq / n), worst: w, over: bad / n }; };
// diagnostics: which part of the as-built error is which. K8 = eighths of a table step as built; k0 as in hfBuild
const k0_2 = H_SAT + H_LC - 1 / S2;
const K8exact = (d, c) => 8 * S2 * (Math.log2(d / 8) - k0_2 + H_LC) + HF2.cof8[c];            // the fold exact, the column's cos as built
const K8cexact = (d, c) => 8 * S2 * (Math.log2(d / 8) - k0_2 + H_LC) + 8 * S2 * (Math.log2(hCos[c]) - H_LC);   // both exact
const expLook = K8 => { const h = 2816 / 2 ** (K8 / (8 * S2) + k0_2), V = Math.max(4, Math.min(1019, Math.round(4 * h) + 2)); return { px: V >> 2, a: V & 3 }; };
const tabLook = K8 => { const Ki = Math.round(K8), k = Math.min(255, Ki >> 3), q = Ki & 7; const A = HF2.eLo[k] + HF2.dq[HF2.dI8[k] + q]; return { px: HF2.eHi[k] + (A >> 2), a: A & 3 }; };
export const LOOKS = { perfect: lookPerf, 'HFRAC=2 (as built)': lookHF2,
  'diag: fold exact, table exp': (d, c) => tabLook(K8exact(d, c)), 'diag: fold exact, cos exact, table exp': (d, c) => tabLook(K8cexact(d, c)),
  'diag: as built K, exact exp': (d, c) => { const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7; return expLook(8 * HF2.kI[y] + HF2.fy[y] + m + HF2.cof8[c]); },
  'diag: fold exact, exact exp': (d, c) => expLook(K8exact(d, c)) };
// parametric: the position in the octave at R steps (the fold), the log in 1/Q octave, the cos in 1/Qc octave, then the exact exp
export const lookParam = (R, Q, Qc) => (d, c) => { const e = Math.floor(Math.log2(d)), ixq = Math.min(R - 1, Math.floor(R * (d / 2 ** e - 1))), pos = Math.log2(1 + (ixq + .5) / R);
  const K = Math.round(Q * (e + pos)), cq = Math.round(Qc * Math.log2(1 / hCos[c])) * (Q / Qc), h = 2816 * 8 / (2 ** (K / Q) * 2 ** (-cq / Q)), V = Math.max(4, Math.min(1019, Math.round(4 * h) + 2)); return { px: V >> 2, a: V & 3 }; };
// H2: S = 32 steps an octave, the log of d in eighths of a step (256 an octave) from an 8-bit octave position ix (T8, exact curve), the cos in the same
// units, then the exp table of step 1/32 with linear interpolation (the as-built back end). Octave 0 = d in [256, 512); d < 256 taken exact (tabled later).
export const h2Build = (S = 32, kofs = 0) => {
  const E4 = [...Array(300)].map((_, k) => Math.round(4 * Math.max(1, Math.min(254, 254 * 2 ** (-(k - kofs) / S)))));
  const dI = E4.map((v, k) => v - (E4[k + 1] ?? v)); const NDI = Math.max(...dI) + 1;
  return { S, E4, dI, dq: [...Array(NDI * 8)].map((_, i) => 18 - Math.round((i >> 3) * (i & 7) / 8)), NDI }; };
export const lookH2 = (opt = {}) => { const S = 32, B = h2Build(S, opt.kofs ?? 0), R = opt.R ?? 256, Q = opt.Q ?? 256;   // Q = eighths of a step an octave
  const cos8 = hCos.map(v => Math.round(Q * Math.log2(1 / v)));
  // the constant: h = 2816*8/(d cos) = 254 at d = 2816*8/254/256 cells... k = 0 where h = 254 (cos 1): K8(d) = Q * log2(d / d254)
  const d254 = 2816 * 8 / 254;
  return (d, c) => { const e = Math.floor(Math.log2(d)), ix = Math.min(R - 1, Math.floor(R * (d / 2 ** e - 1))), pos = Math.log2(1 + (ix + .5) / R);
    const K8 = Math.round(Q * (e - Math.log2(d254) + pos)) - cos8[c];
    const Ki = Math.max(0, K8), k = Math.min(255, Ki >> 3), q = Ki & 7; const e4 = B.E4, dIk = e4[k] - e4[k + 1];
    const A = (e4[k] & 3) + 18 - Math.round(dIk * q / 8); return { px: ((e4[k] >> 2) + (A >> 2)) - 4, a: A & 3 }; }; };
// HF2 retuned: the same code and table shapes, LF[y] fitted to the row's true log (mean of K_true - m over the row's own distances)
export const hf2Tuned = (S, wt = 'mean') => { const base = hf2Build(S); const k0 = H_SAT + H_LC - 1 / S; const acc = {};
  for (let d = 256; d < 24 * 256; d++) { const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7; const Kt = 8 * S * (Math.log2(d / 8) - k0 + H_LC); (acc[y] ??= []).push(Kt - m); }
  const LF = [...Array(176)].map((_, y) => { const a = acc[y]; if (!a) return 0; const mean = a.reduce((p, q) => p + q, 0) / a.length; return Math.max(0, Math.round(mean)); });
  return { ...base, kI: LF.map(v => v >> 3), fy: LF.map(v => v & 7), top: Math.max(...LF.map(v => v >> 3)) + Math.max(...base.cof8.map(v => v >> 3)) + 2 }; };
{ const T = hf2Tuned(S2); LOOKS['HFRAC=2 tables refit (same code)'] = (d, c) => { const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7;
  const f = T.fy[y] + m + T.cof8[c], q = f & 7, k = Math.min(255, T.kI[y] + (f >> 3)); const A = T.eLo[k] + T.dq[T.dI8[k] + q]; return { px: T.eHi[k] + (A >> 2), a: A & 3 }; }; }
if (process.env.REFIT) for (const [mode, bias] of [['mean', -1], ['mean', 0], ['mean', 1], ['mean', 2], ['median', 0]]) { const base = hf2Build(S2); const k0 = H_SAT + H_LC - 1 / S2; const acc = {};
  for (let d = 256; d < 24 * 256; d++) { const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7; (acc[y] ??= []).push(8 * S2 * (Math.log2(d / 8) - k0 + H_LC) - m); }
  const LF = [...Array(176)].map((_, y) => { const a = acc[y]; if (!a) return 0; const v = mode === 'mean' ? a.reduce((p, q) => p + q, 0) / a.length : a.sort((p, q) => p - q)[a.length >> 1]; return Math.max(0, Math.round(v) + bias); });
  const T = { ...base, kI: LF.map(v => v >> 3), fy: LF.map(v => v & 7) };
  LOOKS['refit ' + mode + ' bias ' + bias] = (d, c) => { const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), y = nBASE(H) | (Lo >> sh), m = (Lo >> (sh - 3)) & 7;
    const f = T.fy[y] + m + T.cof8[c], q = f & 7, k = Math.min(255, T.kI[y] + (f >> 3)); const A = T.eLo[k] + T.dq[T.dI8[k] + q]; return { px: T.eHi[k] + (A >> 2), a: A & 3 }; }; }
// ---- as built: HFRAC=3 (hfLinBuild / hfLinSigned) ----
const HZB = i => nBASE(i);
export const hf3Build = shift => { const S = 40, cofN = hCos.map(v => Math.round(4 * S * Math.log2(1 / v))), A4 = 85;
  const th = ix => { const u = (ix + .5) / 128; return 160 * u + 160 * (Math.log2(1 + u) - u); };
  const T = [...Array(256)].map((_, i) => i < 128 ? Math.max(41, Math.min(255, Math.round(4 * S * (Math.log2((i + .5) / 4) - H_SAT)))) : Math.round(th(i - 128) + shift) + (A4 & 3) + 44);
  const KB = [...Array(176)].map((_, y) => y < 32 ? 0 : 40 * (y >> 5) + (A4 >> 2) - 11);
  const ixb = [...Array(24)].map((_, H) => ((HZB(H) & 31) << 2) | (H >= 1 ? 128 : 0));
  const E4 = [...Array(260)].map((_, k) => Math.round(4 * Math.min(254, 254 * 2 ** (-k / S)))), DI = E4.map((v, k) => v - (E4[k + 1] ?? v));
  const rowOf = k => [0, 1, 2, 3].map(q => (E4[k] & 3) + 18 - Math.round(DI[k] * q / 4)).join(','); const rows = [...new Set([...Array(256)].map((_, k) => rowOf(k)))];
  const pt = [...Array(256)].map((_, k) => 4 * rows.indexOf(rowOf(k))), at = rows.flatMap(r => r.split(',').map(Number)), eHi = E4.slice(0, 256).map(v => Math.max(0, (v >> 2) - 4));
  return { look: (d, c) => { const H = d >> 8, Lo = d & 255, sh = nSHIFT(H), ix = (Lo >> (sh - 2)) | ixb[H], y = nBASE(H) | ((ix & 127) >> 2); const U = T[ix] - cofN[c]; const kI = Math.min(255, KB[y] + (Math.max(0, U) >> 2)); const A = at[pt[kI] | (Math.max(0, U) & 3)]; return { px: eHi[kI] + (A >> 2), a: A & 3 }; } }; };
{ let best = null; for (let sh = -1.5; sh <= 1.01; sh += 0.05) { const L = hf3Build(sh); let s = 0, n = 0;
    for (let c = 0; c < NLOG; c += 2) for (let u = 0; u < 400; u++) { const hh = 6 * (100 / 6) ** (u / 399), d = Math.round(2816 * 8 / (hh * hCos[c])); if (d < 256 || d >= 24 * 256) continue; const r = L.look(d, c); s += (4 * r.px + r.a - 2) / 4 - exactH(d, c); n++; }
    const e = Math.abs(s / n); if (!best || e < best.e) best = { e, sh, L }; }
  LOOKS['HFRAC=3 (as built)'] = best.L.look; }
{ const hx = await import('./hxtest.mjs'); const X = hx.hfxBuild(); LOOKS['HFRAC=4 (as built)'] = (d, c) => { const r = hx.hfxLook(X, d, c); return { px: r.px, a: r.a }; }; }
if (process.env.HXSCAN) { const hx = await import('./hxtest.mjs'); for (const [dl, tc] of [[-3, .5], [-2, .5], [-1, .5], [1, .5], [2, .5], [3, .5], [0, 0], [0, 1]]) { const X = hx.hfxBuild(dl, tc); LOOKS['HFX delta ' + dl + ' tc ' + tc] = (d, c) => { const r = hx.hfxLook(X, d, c); return { px: r.px, a: r.a }; }; } }
if (process.env.H2) { LOOKS['H2 (S32, R256, Q256, table exp)'] = lookH2(); LOOKS['H2 R512'] = lookH2({ R: 512 }); LOOKS['H2 Q512'] = lookH2({ Q: 512 }); }
if (process.env.PARAMS) for (const [R, Q, Qc] of [[256, 160, 160], [256, 320, 160], [256, 320, 320], [256, 480, 320], [256, 640, 320], [256, 640, 640], [512, 320, 320]]) LOOKS['param R' + R + ' Q' + Q + ' Qc' + Qc + ' exact exp'] = lookParam(R, Q, Qc);
if (process.argv[1].endsWith('hlooks.mjs')) {
  console.log('HFRAC=2 S =', S2.toFixed(2));
  for (const [nm, l] of Object.entries(LOOKS)) { const a = accuracy(l); console.log(nm.padEnd(26), 'mean|err| ' + a.mean.toFixed(3), 'bias ' + a.bias.toFixed(3), 'rms ' + a.rms.toFixed(3), 'worst ' + a.worst.toFixed(2), 'over .5px ' + (100 * a.over).toFixed(1) + '%'); }
}
